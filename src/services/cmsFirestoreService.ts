import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import {
  OperationType,
  handleFirestoreError,
  isQuotaExceededError,
  isFirestoreQuotaCooldownActive,
  markFirestoreQuotaExceeded,
} from './omrFirebaseService';
import {
  clearAllPublicCacheEntries,
  readPublicCacheEntry,
  writePublicCacheEntry,
} from './publicCatalogCache';
import {
  AuditLogEntry,
  CategoryRecord,
  ExamRecord,
  PlatformSettingsRecord,
} from '../types/admin';
import { PYQPaperRecord } from '../types/pyq';
import { CBTPaperRecord, QuestionBankRecord } from '../types/cbt';
import { MockTestRecord } from '../types/mock';
import {
  DEFAULT_PLATFORM_SETTINGS,
  SEED_CATEGORIES,
  SEED_EXAMS,
} from '../data/seedCatalog';
import { DEMO_CTET_PAPER_RECORD } from '../data/demoPyqPaper';
import {
  DEMO_SSC_CBT_PAPER_RECORD,
  DEMO_SSC_QUESTION_BANK_SEED,
} from '../data/demoCbtPaper';
import { DEMO_FULL_LENGTH_MOCK_RECORD } from '../data/demoMockTest';
import { checkTestPassStatus, fetchAuthorizedTestPassPaper } from './testPassService';
import { sanitizePublicPaperTitle } from '../utils/publicTitle';
import {
  getRequiredPassPlanClient,
  selectFreeDemoPaperIdsClient,
  isSamplePaperClient,
  stripNonDemoPaperPayload,
  toPublicPaperMetaProjection,
} from '../utils/testPassAccess';
import {
  isSupabaseActive,
  supabaseGetPaperQuestions,
  SupabaseRpcError,
  type SupabasePaperQuestion,
} from '../lib/supabase';

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function sanitizeFirestoreId(rawId: string, fallbackPrefix: string): string {
  if (rawId && VALID_ID_REGEX.test(rawId)) {
    return rawId;
  }
  const cleaned = (rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export function cleanForFirestore<T>(data: T): Record<string, any> {
  const json = JSON.parse(JSON.stringify(data));
  if ('organizationId' in json && (!json.organizationId || json.organizationId === '')) {
    delete json.organizationId;
  }
  return json;
}

// Storage keys for cache and rescue sync
export const CMS_STORAGE_KEYS = {
  categories: 'omrwallah_v23_isolated_admin_categories',
  exams: 'omrwallah_v23_isolated_admin_exams',
  pyqPapers: 'omrwallah_v23_isolated_pyq_papers',
  cbtPapers: 'omrwallah_v23_isolated_cbt_papers',
  questions: 'omrwallah_v23_isolated_question_bank',
  mockTests: 'omrwallah_v23_isolated_mock_tests',
  settings: 'omrwallah_v23_isolated_admin_settings',
  auditLogs: 'omrwallah_v23_isolated_admin_audit_logs',

  // Legacy keys from earlier builds to inspect during rescue sync
  legacyPapers: 'omrwallah_papers_v1',
  legacyQuestions: 'omrwallah_question_bank_v1',
  legacyExams: 'omrwallah_exams_v1',
  legacyCategories: 'omrwallah_categories_v1',
  legacyMockTests: 'omrwallah_mock_tests_v1',
  legacySettings: 'omrwallah_website_settings_v1',
  legacyAuditLogs: 'omrwallah_audit_logs_v1',
} as const;

// Client catalog cache schema. Jab bhi catalog payload ka matlab badle
// (demo selection, pagination, naye flags) is number ko badhao — purane
// build ka localStorage/IndexedDB catalog naye bundle par khud ignore
// hokar fresh fetch hoga, user ko cache clear nahi karna padega.
// v3 (2026-12-30): demo-flag fix + full pagination ke baad stale cache
// (galat demo, 200-truncated list) Chrome me atka reh gaya tha.
// v4 (2026-12-30 re-test): sample-demo baked flag + stale CBT count
// (292 table) wala purana cache invalidate ho.
const CLIENT_CATALOG_CACHE_SCHEMA = 4;
const CMS_CACHE_SCHEMA_KEY = 'omrwallah_cms_cache_schema_v1';

function isClientCatalogCacheSchemaCurrent(): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return true;
  try {
    return Number(localStorage.getItem(CMS_CACHE_SCHEMA_KEY) || 0) === CLIENT_CATALOG_CACHE_SCHEMA;
  } catch {
    return false;
  }
}

function markClientCatalogCacheSchemaCurrent(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CMS_CACHE_SCHEMA_KEY, String(CLIENT_CATALOG_CACHE_SCHEMA));
  } catch {
    // Ignore storage quota errors
  }
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Local cache write failed for ${key}:`, err);
  }
}

const SEED_CATEGORY_BY_ID = new Map(SEED_CATEGORIES.map((c) => [c.id, c]));
const SEED_CATEGORY_BY_SLUG = new Map(SEED_CATEGORIES.map((c) => [c.slug, c]));
const SEED_EXAM_BY_ID = new Map(SEED_EXAMS.map((e) => [e.id, e]));
const SEED_EXAM_BY_SLUG = new Map(SEED_EXAMS.map((e) => [e.slug, e]));

export function normalizeCategoryRecord(raw: Partial<CategoryRecord> | null | undefined): CategoryRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const seed = (raw.id && SEED_CATEGORY_BY_ID.get(raw.id)) || (raw.slug && SEED_CATEGORY_BY_SLUG.get(raw.slug)) || undefined;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : seed?.id || '';
  if (!id) return null;
  const slug = typeof raw.slug === 'string' && raw.slug ? raw.slug : seed?.slug || id;
  const name = typeof raw.name === 'string' && raw.name ? raw.name : seed?.name || slug;
  return {
    id,
    name,
    hindiName: typeof raw.hindiName === 'string' ? raw.hindiName : seed?.hindiName || '',
    slug,
    description: typeof raw.description === 'string' ? raw.description : seed?.description || '',
    icon: typeof raw.icon === 'string' ? raw.icon : seed?.icon || 'BookOpen',
    displayOrder:
      typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
        ? raw.displayOrder
        : typeof (raw as any).order === 'number' && Number.isFinite((raw as any).order)
          ? (raw as any).order
          : seed?.displayOrder ?? 999,
    seoTitle: typeof raw.seoTitle === 'string' ? raw.seoTitle : seed?.seoTitle || `${name} | OMRWallah`,
    metaDescription: typeof raw.metaDescription === 'string' ? raw.metaDescription : seed?.metaDescription || '',
    status: raw.status === 'draft' || raw.status === 'archived' ? raw.status : 'published',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : seed?.createdAt || '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : seed?.updatedAt || '',
  };
}

export function normalizeExamRecord(raw: Partial<ExamRecord> | null | undefined): ExamRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const seed = (raw.id && SEED_EXAM_BY_ID.get(raw.id)) || (raw.slug && SEED_EXAM_BY_SLUG.get(raw.slug)) || undefined;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : seed?.id || '';
  if (!id) return null;
  const slug = typeof raw.slug === 'string' && raw.slug ? raw.slug : seed?.slug || id;
  const name = typeof raw.name === 'string' && raw.name ? raw.name : seed?.name || slug;
  const supportedModes: ExamRecord['supportedModes'] = Array.isArray(raw.supportedModes)
    ? raw.supportedModes.filter((m): m is ExamRecord['supportedModes'][number] =>
        m === 'omr' || m === 'cbt' || m === 'mock' || m === 'pyq'
      )
    : seed?.supportedModes
      ? [...seed.supportedModes]
      : ['pyq', 'omr', 'cbt', 'mock'];
  return {
    id,
    name,
    hindiName: typeof raw.hindiName === 'string' ? raw.hindiName : seed?.hindiName || '',
    englishName: typeof raw.englishName === 'string' && raw.englishName ? raw.englishName : seed?.englishName || name,
    shortName: typeof raw.shortName === 'string' && raw.shortName ? raw.shortName : seed?.shortName || name,
    slug,
    categoryId: typeof raw.categoryId === 'string' && raw.categoryId ? raw.categoryId : seed?.categoryId || '',
    description: typeof raw.description === 'string' ? raw.description : seed?.description || '',
    icon: typeof raw.icon === 'string' ? raw.icon : seed?.icon || 'GraduationCap',
    featuredImage: typeof raw.featuredImage === 'string' ? raw.featuredImage : seed?.featuredImage || '',
    supportedModes,
    subjects: Array.isArray(raw.subjects)
      ? raw.subjects.filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
      : seed?.subjects
        ? [...seed.subjects]
        : [],
    defaultDurationMinutes:
      typeof raw.defaultDurationMinutes === 'number' && Number.isFinite(raw.defaultDurationMinutes)
        ? raw.defaultDurationMinutes
        : seed?.defaultDurationMinutes ?? 60,
    defaultMarkingCorrect:
      typeof raw.defaultMarkingCorrect === 'number' && Number.isFinite(raw.defaultMarkingCorrect)
        ? raw.defaultMarkingCorrect
        : seed?.defaultMarkingCorrect ?? 1,
    defaultMarkingWrong:
      typeof raw.defaultMarkingWrong === 'number' && Number.isFinite(raw.defaultMarkingWrong)
        ? raw.defaultMarkingWrong
        : seed?.defaultMarkingWrong ?? 0,
    seoTitle: typeof raw.seoTitle === 'string' ? raw.seoTitle : seed?.seoTitle || `${name} | OMRWallah`,
    metaDescription: typeof raw.metaDescription === 'string' ? raw.metaDescription : seed?.metaDescription || '',
    displayOrder:
      typeof raw.displayOrder === 'number' && Number.isFinite(raw.displayOrder)
        ? raw.displayOrder
        : typeof (raw as any).order === 'number' && Number.isFinite((raw as any).order)
          ? (raw as any).order
          : seed?.displayOrder ?? 999,
    status: raw.status === 'draft' || raw.status === 'archived' ? raw.status : 'published',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : seed?.createdAt || '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : seed?.updatedAt || '',
  };
}

/** Canonical sign: negativeMarks hamesha 0 ya negative, chahe source magnitude (0.25) bheje. */
function signedNegativeMarks(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? -Math.abs(value) : 0;
}

function normalizeMarkingSections(sections: unknown): any[] {
  if (!Array.isArray(sections)) return [];
  return sections.map((sec) =>
    sec && typeof sec === 'object'
      ? { ...(sec as Record<string, any>), negativeMarks: signedNegativeMarks((sec as Record<string, any>).negativeMarks) }
      : sec
  );
}

function normalizeMarkingQuestions(questions: unknown): any[] {
  if (!Array.isArray(questions)) return [];
  return questions.map((q) =>
    q && typeof q === 'object'
      ? { ...(q as Record<string, any>), negativeMarks: signedNegativeMarks((q as Record<string, any>).negativeMarks) }
      : q
  );
}

export function normalizePYQPaperRecord(raw: Partial<PYQPaperRecord> | null | undefined): PYQPaperRecord | null {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const optionsCount: 4 | 5 = raw.optionsCount === 5 ? 5 : 4;
  return {
    ...(raw as PYQPaperRecord),
    title: sanitizePublicPaperTitle(raw.title),
    hindiTitle: typeof raw.hindiTitle === 'string' ? raw.hindiTitle : '',
    englishTitle: sanitizePublicPaperTitle(raw.englishTitle),
    examName: typeof raw.examName === 'string' ? raw.examName : '',
    examSlug: typeof raw.examSlug === 'string' ? raw.examSlug : '',
    slug: typeof raw.slug === 'string' ? raw.slug : raw.id,
    paperCode: typeof raw.paperCode === 'string' ? raw.paperCode : '',
    shift: typeof raw.shift === 'string' ? raw.shift : '',
    language: raw.language || 'Bilingual',
    examMode: raw.examMode || 'omr',
    totalQuestions: typeof raw.totalQuestions === 'number' && Number.isFinite(raw.totalQuestions) ? raw.totalQuestions : 0,
    totalMarks: typeof raw.totalMarks === 'number' && Number.isFinite(raw.totalMarks) ? raw.totalMarks : 0,
    durationMinutes: typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes) ? raw.durationMinutes : 60,
    marksPerCorrect: typeof raw.marksPerCorrect === 'number' && Number.isFinite(raw.marksPerCorrect) ? raw.marksPerCorrect : 1,
    negativeMarks: signedNegativeMarks(raw.negativeMarks),
    optionsCount,
    optionLabels:
      Array.isArray(raw.optionLabels) && raw.optionLabels.length >= 2
        ? raw.optionLabels
        : optionsCount === 5
          ? ['A', 'B', 'C', 'D', 'E']
          : ['A', 'B', 'C', 'D'],
    sections: normalizeMarkingSections(raw.sections),
    instructions: Array.isArray(raw.instructions) ? raw.instructions : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    sourceAttribution: typeof raw.sourceAttribution === 'string' ? raw.sourceAttribution : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

export function normalizeCBTPaperRecord(raw: Partial<CBTPaperRecord> | null | undefined): CBTPaperRecord | null {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  return {
    ...(raw as CBTPaperRecord),
    title: sanitizePublicPaperTitle(raw.title),
    hindiTitle: typeof raw.hindiTitle === 'string' ? raw.hindiTitle : '',
    englishTitle: sanitizePublicPaperTitle(raw.englishTitle),
    examName: typeof raw.examName === 'string' ? raw.examName : '',
    examSlug: typeof raw.examSlug === 'string' ? raw.examSlug : '',
    slug: typeof raw.slug === 'string' ? raw.slug : raw.id,
    paperCode: typeof raw.paperCode === 'string' ? raw.paperCode : '',
    shift: typeof raw.shift === 'string' ? raw.shift : '',
    language: raw.language || 'Bilingual',
    examMode: 'cbt',
    totalQuestions:
      typeof raw.totalQuestions === 'number' && Number.isFinite(raw.totalQuestions)
        ? raw.totalQuestions
        : Array.isArray(raw.questions)
          ? raw.questions.length
          : 0,
    totalMarks: typeof raw.totalMarks === 'number' && Number.isFinite(raw.totalMarks) ? raw.totalMarks : 0,
    durationMinutes: typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes) ? raw.durationMinutes : 60,
    marksPerCorrect: typeof raw.marksPerCorrect === 'number' && Number.isFinite(raw.marksPerCorrect) ? raw.marksPerCorrect : 1,
    negativeMarks: signedNegativeMarks(raw.negativeMarks),
    sections: normalizeMarkingSections(raw.sections),
    instructions: Array.isArray(raw.instructions) ? raw.instructions : [],
    questions: normalizeMarkingQuestions(raw.questions),
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    sourceAttribution: typeof raw.sourceAttribution === 'string' ? raw.sourceAttribution : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

export function normalizeMockTestRecord(raw: Partial<MockTestRecord> | null | undefined): MockTestRecord | null {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  return {
    ...(raw as MockTestRecord),
    title: sanitizePublicPaperTitle(raw.title),
    hindiTitle: typeof raw.hindiTitle === 'string' ? raw.hindiTitle : '',
    englishTitle: sanitizePublicPaperTitle(raw.englishTitle),
    examName: typeof raw.examName === 'string' ? raw.examName : '',
    examSlug: typeof raw.examSlug === 'string' ? raw.examSlug : '',
    slug: typeof raw.slug === 'string' ? raw.slug : raw.id,
    mockType: raw.mockType || 'full_length',
    subjects: Array.isArray(raw.subjects) ? raw.subjects.filter((s): s is string => typeof s === 'string') : [],
    chapters: Array.isArray(raw.chapters) ? raw.chapters.filter((s): s is string => typeof s === 'string') : [],
    topics: Array.isArray(raw.topics) ? raw.topics.filter((s): s is string => typeof s === 'string') : [],
    language: raw.language || 'Bilingual',
    questionCount:
      typeof raw.questionCount === 'number' && Number.isFinite(raw.questionCount)
        ? raw.questionCount
        : questions.length,
    totalMarks: typeof raw.totalMarks === 'number' && Number.isFinite(raw.totalMarks) ? raw.totalMarks : 0,
    durationMinutes: typeof raw.durationMinutes === 'number' && Number.isFinite(raw.durationMinutes) ? raw.durationMinutes : 60,
    marksPerCorrect: typeof raw.marksPerCorrect === 'number' && Number.isFinite(raw.marksPerCorrect) ? raw.marksPerCorrect : 1,
    negativeMarks: signedNegativeMarks(raw.negativeMarks),
    sections: normalizeMarkingSections(raw.sections),
    instructions: Array.isArray(raw.instructions) ? raw.instructions : [],
    questions: normalizeMarkingQuestions(questions),
    tags: Array.isArray(raw.tags) ? raw.tags.filter((s): s is string => typeof s === 'string') : [],
    versions: Array.isArray(raw.versions) ? raw.versions : [],
    sourceAttribution: typeof raw.sourceAttribution === 'string' ? raw.sourceAttribution : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

export function normalizeCategoryList(raw: unknown): CategoryRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => normalizeCategoryRecord(item as Partial<CategoryRecord>)).filter((c): c is CategoryRecord => c !== null);
}

export function normalizeExamList(raw: unknown): ExamRecord[] {
  if (!Array.isArray(raw)) return [];
  return deduplicateExamsBySlug(
    raw.map((item) => normalizeExamRecord(item as Partial<ExamRecord>)).filter((e): e is ExamRecord => e !== null)
  );
}

export function normalizePYQPaperList(raw: unknown): PYQPaperRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => normalizePYQPaperRecord(item as Partial<PYQPaperRecord>)).filter((p): p is PYQPaperRecord => p !== null);
}

export function normalizeCBTPaperList(raw: unknown): CBTPaperRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => normalizeCBTPaperRecord(item as Partial<CBTPaperRecord>)).filter((p): p is CBTPaperRecord => p !== null);
}

export function normalizeMockTestList(raw: unknown): MockTestRecord[] {
  if (!Array.isArray(raw)) return [];
  return sanitizeMockRecords(
    raw.map((item) => normalizeMockTestRecord(item as Partial<MockTestRecord>)).filter((m): m is MockTestRecord => m !== null)
  );
}

export function sanitizeMockRecords(mocks: MockTestRecord[]): MockTestRecord[] {
  if (!Array.isArray(mocks)) return [];
  return mocks
    .filter((m): m is MockTestRecord => Boolean(m && typeof m === 'object'))
    .map((m) => {
      if (
        m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id ||
        m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug ||
        (m.isDemonstration && typeof m.title === 'string' && m.title.includes('Full-Length'))
      ) {
        return {
          ...m,
          title: DEMO_FULL_LENGTH_MOCK_RECORD.title,
          hindiTitle: DEMO_FULL_LENGTH_MOCK_RECORD.hindiTitle,
          englishTitle: DEMO_FULL_LENGTH_MOCK_RECORD.englishTitle,
          seoTitle: DEMO_FULL_LENGTH_MOCK_RECORD.seoTitle,
          tags: DEMO_FULL_LENGTH_MOCK_RECORD.tags,
          versions: DEMO_FULL_LENGTH_MOCK_RECORD.versions,
        };
      }
      return m;
    });
}

// In-Memory Read Cache initialized with normalized localStorage / bundled demo seeds
let cachedCategories: CategoryRecord[] = (() => {
  const loaded = normalizeCategoryList(
    readStorage<CategoryRecord[]>(CMS_STORAGE_KEYS.categories, SEED_CATEGORIES)
  );
  if (loaded.length === 0) return SEED_CATEGORIES;
  const known = new Set(loaded.map((c) => c.slug));
  const knownIds = new Set(loaded.map((c) => c.id));
  return [
    ...loaded,
    ...SEED_CATEGORIES.filter((c) => !known.has(c.slug) && !knownIds.has(c.id)),
  ];
})();
let cachedExams: ExamRecord[] = (() => {
  const loaded = normalizeExamList(
    readStorage<ExamRecord[]>(CMS_STORAGE_KEYS.exams, SEED_EXAMS)
  );
  if (loaded.length === 0) return SEED_EXAMS;
  // Seed me baad me jude exams (jaise UPSC) purane cache wale users ko bhi
  // dikhne chahiye; cached/admin-edited record slug par jeetega.
  return deduplicateExamsBySlug([...loaded, ...SEED_EXAMS]);
})();
const BUNDLED_DEMO_PYQ_PAPER: PYQPaperRecord = {
  ...DEMO_CTET_PAPER_RECORD,
  ...( { isFreeDemo: true, locked: false, accessTier: 'free_demo', requiredPassPlan: null } as Record<string, any> ),
};
const BUNDLED_DEMO_CBT_PAPER: CBTPaperRecord = {
  ...DEMO_SSC_CBT_PAPER_RECORD,
  ...( { isFreeDemo: true, locked: false, accessTier: 'free_demo', requiredPassPlan: null } as Record<string, any> ),
};

/**
 * Memory-only registry of PYQ/CBT papers explicitly authorized by the server Test Pass API
 * in the current browser session. Never persisted to localStorage or IndexedDB.
 */
const authorizedPaperKeys = new Set<string>();

function getAuthorizedPaperKey(kind: 'pyq' | 'cbt', examSlug: string, paperSlug: string): string {
  return `${kind}:${String(examSlug || '').trim().toLowerCase()}:${String(paperSlug || '').trim().toLowerCase()}`;
}

export function isPaperServerAuthorized(
  kind: 'pyq' | 'cbt',
  examSlug: string,
  paperSlug: string
): boolean {
  if (!examSlug || !paperSlug) return false;
  return authorizedPaperKeys.has(getAuthorizedPaperKey(kind, examSlug, paperSlug));
}

function sanitizeStartupPapers<T extends Record<string, any>>(
  rawList: T[],
  bundledDemo: T
): T[] {
  const safeInput = Array.isArray(rawList) ? rawList.filter((p) => p && typeof p === 'object' && p.id) : [];
  if (safeInput.length === 0) return [bundledDemo];
  // Bundled sample ko zabardasti demo mat banao: asal paper usi
  // exam+mode me hai to sample demo kabhi nahi, chahe cached/baked
  // flag kuch bhi ho (CTET OMR demo re-test bug, 30 Dec). Sirf-sample
  // group (SSC CGL CBT) me flag bana rahega.
  const groupKey = (p: Record<string, any>) =>
    `${String(p.examSlug || '').toLowerCase()}|${String(p.examMode || p.mode || '').toLowerCase()}`;
  const realGroups = new Set(
    safeInput.filter((p) => !isSamplePaperClient(p as never)).map(groupKey)
  );
  const combined = safeInput.map((p) => {
    const sampleWithRealPaper =
      isSamplePaperClient(p as never) && realGroups.has(groupKey(p));
    const isExplicitFreeDemo = p.isFreeDemo === true && !sampleWithRealPaper;
    return stripNonDemoPaperPayload(p, isExplicitFreeDemo) as T;
  });
  // Ek hi slug ke do record (bundled sample id + catalog uuid) hon to
  // catalog wala rakho, bundled duplicate hatao — count/demo dono
  // bigadte the.
  const bySlug = new Map<string, T>();
  for (const p of combined) {
    const key = `${String((p as Record<string, any>).examSlug || '')}|${String((p as Record<string, any>).slug || p.id)}`;
    const existing = bySlug.get(key);
    if (!existing || (existing.id === bundledDemo.id && p.id !== bundledDemo.id)) {
      bySlug.set(key, p);
    }
  }
  return [...bySlug.values()];
}

// Schema mismatch = purane build ka catalog; stored list ignore karo,
// fresh fetch aate hi sahi list (demo/count) dikhegi.
const clientCacheSchemaCurrentAtBoot = isClientCatalogCacheSchemaCurrent();
let cachedPYQPapers: PYQPaperRecord[] = normalizePYQPaperList(
  sanitizeStartupPapers(
    clientCacheSchemaCurrentAtBoot
      ? readStorage<PYQPaperRecord[]>(CMS_STORAGE_KEYS.pyqPapers, [BUNDLED_DEMO_PYQ_PAPER])
      : [BUNDLED_DEMO_PYQ_PAPER],
    BUNDLED_DEMO_PYQ_PAPER
  )
);
let cachedCBTPapers: CBTPaperRecord[] = normalizeCBTPaperList(
  sanitizeStartupPapers(
    clientCacheSchemaCurrentAtBoot
      ? readStorage<CBTPaperRecord[]>(CMS_STORAGE_KEYS.cbtPapers, [BUNDLED_DEMO_CBT_PAPER])
      : [BUNDLED_DEMO_CBT_PAPER],
    BUNDLED_DEMO_CBT_PAPER
  )
);
let cachedQuestions: QuestionBankRecord[] = (() => {
  const raw = readStorage<QuestionBankRecord[]>(
    CMS_STORAGE_KEYS.questions,
    DEMO_SSC_QUESTION_BANK_SEED
  );
  return Array.isArray(raw) ? raw.filter((q) => Boolean(q && typeof q === 'object' && q.id)) : [];
})();
let cachedMockTests: MockTestRecord[] = normalizeMockTestList(
  clientCacheSchemaCurrentAtBoot
    ? readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.mockTests, [DEMO_FULL_LENGTH_MOCK_RECORD])
    : [DEMO_FULL_LENGTH_MOCK_RECORD]
);
let cachedSettings: PlatformSettingsRecord = (() => {
  const raw = readStorage<PlatformSettingsRecord>(
    CMS_STORAGE_KEYS.settings,
    DEFAULT_PLATFORM_SETTINGS
  );
  return raw && typeof raw === 'object' ? { ...DEFAULT_PLATFORM_SETTINGS, ...raw } : DEFAULT_PLATFORM_SETTINGS;
})();
let cachedAuditLogs: AuditLogEntry[] = (() => {
  const raw = readStorage<AuditLogEntry[]>(CMS_STORAGE_KEYS.auditLogs, []);
  return Array.isArray(raw) ? raw : [];
})();

const cmsListeners = new Set<() => void>();

export function subscribeToCMSUpdates(listener: () => void): () => void {
  cmsListeners.add(listener);
  return () => {
    cmsListeners.delete(listener);
  };
}

export function notifyCMSListeners(): void {
  cmsListeners.forEach((l) => {
    try {
      l();
    } catch (e) {
      console.error('Error in CMS listener:', e);
    }
  });
}

// Synchronous Cache Accessors (Instant load, zero layout shift)
export function getCachedCategories(): CategoryRecord[] {
  return cachedCategories;
}

export function getCachedExams(): ExamRecord[] {
  return cachedExams;
}

export function getCachedPYQPapers(): PYQPaperRecord[] {
  return cachedPYQPapers;
}

export function getCachedCBTPapers(): CBTPaperRecord[] {
  return cachedCBTPapers;
}

export function getCachedQuestions(): QuestionBankRecord[] {
  return cachedQuestions;
}

export function getCachedMockTests(): MockTestRecord[] {
  return cachedMockTests;
}

export function getCachedSettings(): PlatformSettingsRecord {
  return cachedSettings;
}

export function getCachedAuditLogs(): AuditLogEntry[] {
  return cachedAuditLogs;
}

// In-memory update helpers (updates memory + mirrors to localStorage cache)
export function setCachedCategories(categories: CategoryRecord[]): void {
  const normalized = normalizeCategoryList(categories);
  cachedCategories = normalized;
  writeStorage(CMS_STORAGE_KEYS.categories, normalized);
  notifyCMSListeners();
}

export function deduplicateExamsBySlug(exams: ExamRecord[]): ExamRecord[] {
  const seen = new Map<string, ExamRecord>();
  for (const e of exams) {
    if (!e || typeof e !== 'object') continue;
    const slug = (e.slug || e.id || '').trim().toLowerCase();
    if (!slug) {
      seen.set(e.id, e);
      continue;
    }
    if (!seen.has(slug)) {
      seen.set(slug, e);
    } else {
      const existing = seen.get(slug)!;
      // Prefer published or newer records
      if (existing.status !== 'published' && e.status === 'published') {
        seen.set(slug, e);
      }
    }
  }
  return Array.from(seen.values());
}

export function setCachedExams(exams: ExamRecord[]): void {
  const deduped = normalizeExamList(exams);
  cachedExams = deduped;
  writeStorage(CMS_STORAGE_KEYS.exams, deduped);
  notifyCMSListeners();
}

export function setCachedPYQPapers(papers: PYQPaperRecord[]): void {
  const normalized = normalizePYQPaperList(papers);
  cachedPYQPapers = normalized;
  publicCatalogLoadedFlag = true;
  writeStorage(CMS_STORAGE_KEYS.pyqPapers, normalized);
  notifyCMSListeners();
}

export function setCachedCBTPapers(papers: CBTPaperRecord[]): void {
  const normalized = normalizeCBTPaperList(papers);
  cachedCBTPapers = normalized;
  publicCatalogLoadedFlag = true;
  writeStorage(CMS_STORAGE_KEYS.cbtPapers, normalized);
  notifyCMSListeners();
}

export function setCachedQuestions(questions: QuestionBankRecord[]): void {
  const safe = Array.isArray(questions) ? questions.filter((q) => Boolean(q && typeof q === 'object' && q.id)) : [];
  cachedQuestions = safe;
  writeStorage(CMS_STORAGE_KEYS.questions, safe);
  notifyCMSListeners();
}

export function setCachedMockTests(mockTests: MockTestRecord[]): void {
  const sanitized = normalizeMockTestList(mockTests);
  cachedMockTests = sanitized;
  writeStorage(CMS_STORAGE_KEYS.mockTests, sanitized);
  notifyCMSListeners();
}

export function setCachedSettings(settings: PlatformSettingsRecord): void {
  const safe = settings && typeof settings === 'object' ? { ...DEFAULT_PLATFORM_SETTINGS, ...settings } : DEFAULT_PLATFORM_SETTINGS;
  cachedSettings = safe;
  writeStorage(CMS_STORAGE_KEYS.settings, safe);
  notifyCMSListeners();
}

export function setCachedAuditLogs(logs: AuditLogEntry[]): void {
  const safe = Array.isArray(logs) ? logs : [];
  cachedAuditLogs = safe;
  writeStorage(CMS_STORAGE_KEYS.auditLogs, safe);
  notifyCMSListeners();
}

// ============================================================================
// Firestore Fetchers (Public & Super Admin)
// ============================================================================

const CMS_PUBLIC_SYNC_TS_KEY = 'omrwallah_cms_public_last_sync_v1';
const CMS_PUBLIC_VERSION_KEY = 'omrwallah_cms_public_version_v1';
const CMS_VERSION_CHECK_TS_KEY = 'omrwallah_cms_version_check_ts_v1';
const CMS_QUESTIONS_SYNC_TS_KEY = 'omrwallah_cms_questions_last_sync_v1';
const CMS_PUBLIC_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours browser cache TTL (SWR refreshes in background)
const CMS_VERSION_CHECK_INTERVAL_MS = 180 * 1000; // 3-min throttle: CDN request kam, naya import phir bhi jaldi dikhe
let inFlightPublicFetch: Promise<void> | null = null;
let inFlightQuestionsFetch: Promise<void> | null = null;
let inFlightVersionCheck: Promise<number | null> | null = null;
const inFlightPaperFetches = new Map<string, Promise<boolean>>();

let publicCatalogVersionMem: number = (() => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return 0;
  try {
    const raw = Number(localStorage.getItem(CMS_PUBLIC_VERSION_KEY) || 0);
    return Number.isFinite(raw) ? raw : 0;
  } catch {
    return 0;
  }
})();
let lastCatalogQuotaDegraded = false;
let lastCatalogSnapshotFallback = false;
let lastCatalogSnapshotAt: string | null = null;
let hasHydratedPublicIdb = false;
let publicCatalogLoadedFlag = false;

/**
 * Asli catalog load ho chuka hai kya? First paint par cache me sirf
 * bundled demo seed hota hai (1 PYQ + 1 CBT) — tab count/empty state
 * dikhana galat hai ("1 Papers", "0 of 0 Koi paper nahi mila").
 * UI isse loading state dikhaye jab tak ye true na ho.
 */
export function hasLoadedPublicCatalog(): boolean {
  return (
    publicCatalogLoadedFlag ||
    publicCatalogVersionMem > 0 ||
    cachedPYQPapers.length > 1 ||
    cachedCBTPapers.length > 1
  );
}
let serverCatalogEndpointUnavailable = false;

export function isPublicCatalogQuotaDegraded(): boolean {
  // Supabase mode me catalog Supabase se aata hai; purani Firebase calls ka
  // Firestore cooldown (sessionStorage) Daily Limit nahi bolna chahiye.
  // Sirf asal catalog quotaFallback (lastCatalogQuotaDegraded) maano.
  if (isSupabaseActive()) return lastCatalogQuotaDegraded;
  return lastCatalogQuotaDegraded || isFirestoreQuotaCooldownActive();
}

export function getPublicCatalogSnapshotMeta(): {
  quotaDegraded: boolean;
  snapshotFallback: boolean;
  snapshotAt: string | null;
} {
  return {
    quotaDegraded: isPublicCatalogQuotaDegraded(),
    snapshotFallback: lastCatalogSnapshotFallback,
    snapshotAt: lastCatalogSnapshotAt,
  };
}

export function getLocalPublicCatalogVersion(): number {
  return publicCatalogVersionMem;
}

function setLocalPublicCatalogVersion(version: number): void {
  if (!Number.isFinite(version) || version < 0) return;
  publicCatalogVersionMem = Math.max(publicCatalogVersionMem, version);
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CMS_PUBLIC_VERSION_KEY, String(publicCatalogVersionMem));
    } catch {
      // Ignore storage quota errors
    }
  }
}

// Non-blocking IndexedDB hydration so large published catalogs survive browser reloads
// even when localStorage hits its ~5 MB quota.
if (typeof window !== 'undefined') {
  void (async () => {
    try {
      if (!isClientCatalogCacheSchemaCurrent()) {
        // Purane schema ka IndexedDB catalog (galat demo/count) kabhi
        // hydrate mat karo; saaf karke fresh fetch par chhodo.
        await clearAllPublicCacheEntries();
        return;
      }
      const entry = await readPublicCacheEntry<{
        categories?: CategoryRecord[];
        exams?: ExamRecord[];
        pyqPapers?: PYQPaperRecord[];
        cbtPapers?: CBTPaperRecord[];
        mockTests?: MockTestRecord[];
        settings?: PlatformSettingsRecord | null;
      }>('catalog');
      if (entry?.value && !hasHydratedPublicIdb) {
        hasHydratedPublicIdb = true;
        // Fresh fetch pehle aa gaya ho to purana IDB entry use overwrite
        // na kare; version peeche hai to entry stale hai, ignore karo.
        if (entry.version < publicCatalogVersionMem) return;
        if (entry.version > publicCatalogVersionMem) {
          setLocalPublicCatalogVersion(entry.version);
        }
        const v = entry.value;
        let changed = false;
        if (Array.isArray(v.categories) && v.categories.length > 0) {
          const normalized = normalizeCategoryList(v.categories);
          if (normalized.length > 0) {
            cachedCategories = normalized;
            changed = true;
          }
        }
        if (Array.isArray(v.exams) && v.exams.length > 0) {
          const normalized = normalizeExamList(v.exams);
          if (normalized.length > 0) {
            cachedExams = normalized;
            changed = true;
          }
        }
        // IDB ke baked demo flag par bharosa mat karo: selector se
        // recompute karo taaki sample demo bankar wapas na aaye.
        const idbDemoIds = selectFreeDemoPaperIdsClient([
          ...((v.pyqPapers ?? []) as Array<Record<string, any>>),
          ...((v.cbtPapers ?? []) as Array<Record<string, any>>),
        ] as never);
        if (Array.isArray(v.pyqPapers) && v.pyqPapers.length > 0) {
          cachedPYQPapers = normalizePYQPaperList(
            v.pyqPapers.map(
              (p) =>
                stripNonDemoPaperPayload(
                  p as Record<string, any>,
                  idbDemoIds.has(String((p as any).id || ''))
                ) as PYQPaperRecord
            )
          );
          changed = true;
        }
        if (Array.isArray(v.cbtPapers) && v.cbtPapers.length > 0) {
          cachedCBTPapers = normalizeCBTPaperList(
            v.cbtPapers.map(
              (p) =>
                stripNonDemoPaperPayload(
                  p as Record<string, any>,
                  idbDemoIds.has(String((p as any).id || ''))
                ) as CBTPaperRecord
            )
          );
          changed = true;
        }
        if (Array.isArray(v.mockTests) && v.mockTests.length > 0) {
          cachedMockTests = normalizeMockTestList(v.mockTests);
          changed = true;
        }
        if (v.settings && typeof v.settings === 'object') {
          cachedSettings = { ...DEFAULT_PLATFORM_SETTINGS, ...v.settings };
          changed = true;
        }
        if (changed) {
          publicCatalogLoadedFlag = true;
          notifyCMSListeners();
        }
      }
      const qEntry = await readPublicCacheEntry<QuestionBankRecord[]>('questions');
      if (qEntry?.value && Array.isArray(qEntry.value) && qEntry.value.length > 0) {
        cachedQuestions = qEntry.value.filter((q) => Boolean(q && typeof q === 'object' && q.id));
        notifyCMSListeners();
      }
    } catch {
      // Non-fatal IndexedDB hydration warning
    }
  })();
}

function isBrowserPublicCacheFresh(tsKey = CMS_PUBLIC_SYNC_TS_KEY, requiredKey: string = CMS_STORAGE_KEYS.pyqPapers): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false;
  try {
    const rawTs = localStorage.getItem(tsKey);
    if (!rawTs) return false;
    const lastSync = Number(rawTs);
    if (!Number.isFinite(lastSync)) return false;
    const hasData =
      requiredKey === CMS_STORAGE_KEYS.pyqPapers
        ? cachedPYQPapers.length > 0 || Boolean(localStorage.getItem(requiredKey))
        : requiredKey === CMS_STORAGE_KEYS.questions
          ? cachedQuestions.length > 0 || Boolean(localStorage.getItem(requiredKey))
          : Boolean(localStorage.getItem(requiredKey));
    return hasData && Date.now() - lastSync < CMS_PUBLIC_CACHE_TTL_MS;
  } catch {
    return false;
  }
}

function recordBrowserPublicSyncTime(tsKey = CMS_PUBLIC_SYNC_TS_KEY): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(tsKey, String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchJsonFromPublicCatalogApi<T>(
  queryString: string
): Promise<
  | { status: 'ok'; data: T }
  | { status: 'locked'; data: T }
  | { status: 'unavailable' }
  | { status: 'not_found' }
  | { status: 'quota' }
  | { status: 'error' }
> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined' || serverCatalogEndpointUnavailable) {
    return { status: 'unavailable' };
  }
  try {
    const res = await fetch(`/api/public/catalog?${queryString}`, { method: 'GET', signal: AbortSignal.timeout(12000) });
    if (res.status === 403) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const body = (await res.json().catch(() => ({}))) as T & { locked?: boolean };
        if (body && typeof body === 'object' && body.locked) {
          return { status: 'locked', data: body };
        }
      }
      return { status: 'error' };
    }
    if (res.status === 404) {
      // Distinguish genuine missing paper from missing serverless route (non-JSON Vite HTML fallback)
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) return { status: 'not_found' };
      serverCatalogEndpointUnavailable = true;
      return { status: 'unavailable' };
    }
    if (res.status === 503 || res.status === 429) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const body = await res.json().catch(() => ({}));
        if (body?.quotaExceeded) {
          lastCatalogQuotaDegraded = true;
          return { status: 'quota' };
        }
      }
      return { status: 'unavailable' };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      serverCatalogEndpointUnavailable = true;
      return { status: 'unavailable' };
    }
    const data = (await res.json()) as T & {
      quotaFallback?: boolean;
      snapshotFallback?: boolean;
      snapshotAt?: string;
    };
    if (data && typeof data === 'object' && data.quotaFallback) {
      lastCatalogQuotaDegraded = true;
      lastCatalogSnapshotFallback = Boolean(data.snapshotFallback);
      lastCatalogSnapshotAt =
        typeof data.snapshotAt === 'string' && data.snapshotAt ? data.snapshotAt : null;
    } else if (res.ok) {
      lastCatalogQuotaDegraded = false;
      lastCatalogSnapshotFallback = false;
      lastCatalogSnapshotAt = null;
    }
    return res.ok ? { status: 'ok', data } : { status: 'error' };
  } catch {
    return { status: 'unavailable' };
  }
}

async function checkRemoteCatalogVersion(force = false): Promise<number | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined' || serverCatalogEndpointUnavailable) {
    return null;
  }
  if (!force) {
    try {
      const lastCheck = Number(localStorage.getItem(CMS_VERSION_CHECK_TS_KEY) || 0);
      if (Number.isFinite(lastCheck) && Date.now() - lastCheck < CMS_VERSION_CHECK_INTERVAL_MS) {
        return publicCatalogVersionMem;
      }
    } catch {
      // Continue
    }
  }
  if (inFlightVersionCheck) return inFlightVersionCheck;

  inFlightVersionCheck = (async () => {
    const res = await fetchJsonFromPublicCatalogApi<{
      ok: boolean;
      catalogVersion?: number;
      quotaFallback?: boolean;
    }>('resource=version');
    if (res.status === 'ok' && typeof res.data?.catalogVersion === 'number') {
      try {
        localStorage.setItem(CMS_VERSION_CHECK_TS_KEY, String(Date.now()));
      } catch {
        // Ignore
      }
      return res.data.catalogVersion;
    }
    return null;
  })().finally(() => {
    inFlightVersionCheck = null;
  });
  return inFlightVersionCheck;
}

/**
 * Merges a freshly fetched full paper/mock document into the in-memory list cache
 * (replacing its slim summary placeholder if present) and persists it in IndexedDB.
 */
function upsertFullPaperInMemory<T extends { id: string; slug?: string }>(
  list: T[],
  record: T
): T[] {
  const idx = list.findIndex((item) => item.id === record.id || (record.slug && item.slug === record.slug));
  if (idx >= 0) {
    const next = [...list];
    next[idx] = record;
    return next;
  }
  return [record, ...list];
}


/**
 * Supabase mode paper hydration (flag ON only; flag OFF par ye kabhi call
 * nahi hota aur purana Firestore/resource=paper flow bilkul same rehta hai).
 *
 * Catalog summary (Supabase se, /api/public/catalog) ke upar question content
 * sirf get_paper_questions RPC se aata hai — correct_key/explanation kabhi
 * client par nahi. Access ka faisla RPC karta hai: demo sabko, paid paper
 * par bina active pass ke 42501 ('pass_required') -> locked.
 * Hydrated record sirf memory me rehta hai (localStorage/IndexedDB kabhi nahi),
 * taaki paid questions public cache me persist na hon.
 */
type SupabaseHydrateResult = {
  ok: boolean;
  locked?: boolean;
  code?: string;
  userMessage?: string;
  requiredPassPlan?: 'teaching' | 'all-govt';
};

function mapSupabaseQuestionsForPaper(
  kind: 'pyq' | 'cbt',
  paper: Record<string, any>,
  rows: SupabasePaperQuestion[]
): Record<string, any> {
  const marks = typeof paper.marksPerCorrect === 'number' && paper.marksPerCorrect > 0
    ? paper.marksPerCorrect
    : 1;
  const negative = typeof paper.negativeMarks === 'number'
    ? -Math.abs(paper.negativeMarks)
    : 0;
  const sorted = [...rows]
    .filter((row) => row && Number(row.q_no) > 0)
    .sort((a, b) => a.q_no - b.q_no);
  const hasFiveOptions = sorted.some((row) =>
    (row.options || []).some((opt) => String(opt.key || '').toUpperCase() === 'E')
  );
  const questions = sorted.map((row) => {
    const options = (Array.isArray(row.options) ? row.options : [])
      .filter((opt) => opt && String(opt.key || '').trim())
      .map((opt) => ({
        label: String(opt.key).trim().toUpperCase(),
        textEn: typeof opt.en === 'string' ? opt.en : '',
        textHi: typeof opt.hi === 'string' ? opt.hi : '',
      }));
    if (kind === 'cbt') {
      return {
        questionNo: row.q_no,
        sectionId: '',
        subject: '',
        topic: '',
        chapter: '',
        questionEn: typeof row.text_en === 'string' ? row.text_en : '',
        questionHi: typeof row.text_hi === 'string' ? row.text_hi : '',
        questionType: 'single_correct',
        options,
        // Answer key server par hi rehti hai; scoring /api/scoring/evaluate se.
        correctAnswers: [],
        explanationEn: '',
        explanationHi: '',
        difficulty: 'Medium',
        marks,
        negativeMarks: negative,
      };
    }
    return {
      questionNo: row.q_no,
      questionEn: typeof row.text_en === 'string' ? row.text_en : '',
      questionHi: typeof row.text_hi === 'string' ? row.text_hi : '',
      options,
      imagePath: typeof row.image_path === 'string' ? row.image_path : null,
    };
  });
  const catalogTotal = typeof paper.totalQuestions === 'number' ? paper.totalQuestions : 0;
  return {
    ...paper,
    __catalogSummary: false,
    __supabaseQuestionsHydrated: true,
    locked: false,
    isFreeDemo: paper.isFreeDemo === true,
    questions,
    // Key-only paper par question rows kam/zero ho sakte hain; OMR grid
    // catalog ke totalQuestions par hi chale, isliye max rakho.
    totalQuestions: Math.max(catalogTotal, questions.length),
    ...(kind === 'pyq'
      ? {
          // Client answer key Supabase mode me hai hi nahi; khaali rakho taaki
          // galti se client scoring authoritative na lage (server primary hai).
          answerKey: {},
          optionsCount: hasFiveOptions ? 5 : 4,
          optionLabels: hasFiveOptions ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'],
        }
      : {}),
  };
}

async function hydrateSupabasePaperQuestions(
  kind: 'pyq' | 'cbt',
  examSlug: string,
  paperSlug: string
): Promise<SupabaseHydrateResult> {
  const findPaper = (): Record<string, any> | null => {
    const list = kind === 'cbt' ? cachedCBTPapers : cachedPYQPapers;
    return (
      (list.find((item) => item.examSlug === examSlug && item.slug === paperSlug) as
        | Record<string, any>
        | undefined) || null
    );
  };

  let paper = findPaper();
  if (!paper) {
    // Deep-link par catalog abhi load nahi hua hoga, ya stale browser cache
    // (6h TTL) me naya imported paper nahi hoga. force:true fresh-cache
    // early-return bypass karke catalog ek baar sach me refresh karta hai;
    // workspace ka Try Again (retryNonce) bhi yahi path phir chalata hai.
    await fetchPublishedCMSFromFirestore({ force: true }).catch(() => undefined);
    paper = findPaper();
  }
  if (!paper) {
    return { ok: false, locked: true, code: 'PAPER_NOT_FOUND' };
  }
  if (paper.__supabaseQuestionsHydrated === true && paper.__catalogSummary !== true) {
    return { ok: true };
  }

  let rows: SupabasePaperQuestion[];
  try {
    try {
      rows = await supabaseGetPaperQuestions(String(paper.id));
    } catch (firstErr) {
      const firstRpcErr = firstErr instanceof SupabaseRpcError ? firstErr : null;
      const passRequired =
        firstRpcErr && (firstRpcErr.code === '42501' || /pass_required/i.test(firstRpcErr.message));
      if (!passRequired) throw firstErr;
      // Play tester ka pass API-layer par active hota hai, DB entitlement
      // status API pehli baar me banata hai (RPC sirf DB dekhta hai).
      // Status check karke ek baar RPC dobara try karo — asli paid buyer
      // aur non-tester par ye sirf ek extra status call hai, access
      // faisla phir bhi RPC hi karega (fail-closed).
      const status = await checkTestPassStatus().catch(() => null);
      if (!status || !status.ok || !status.hasActivePass) throw firstErr;
      rows = await supabaseGetPaperQuestions(String(paper.id));
    }
  } catch (err) {
    const rpcErr = err instanceof SupabaseRpcError ? err : null;
    if (rpcErr && (rpcErr.code === '42501' || /pass_required/i.test(rpcErr.message))) {
      return {
        ok: false,
        locked: true,
        code: 'TEST_PASS_REQUIRED',
        requiredPassPlan: getRequiredPassPlanClient(paper),
      };
    }
    return {
      ok: false,
      locked: true,
      code: 'TEST_PASS_UNAVAILABLE',
      requiredPassPlan: getRequiredPassPlanClient(paper),
      userMessage: 'Paper load nahi ho paaya. Kripya dobara koshish karein.',
    };
  }

  const hydrated = mapSupabaseQuestionsForPaper(kind, paper, rows);
  if (kind === 'cbt') {
    const normalized = normalizeCBTPaperRecord(hydrated as unknown as CBTPaperRecord);
    if (normalized) {
      cachedCBTPapers = normalizeCBTPaperList(upsertFullPaperInMemory(cachedCBTPapers, normalized));
    }
  } else {
    const normalized = normalizePYQPaperRecord(hydrated as unknown as PYQPaperRecord);
    if (normalized) {
      cachedPYQPapers = normalizePYQPaperList(upsertFullPaperInMemory(cachedPYQPapers, normalized));
    }
  }
  notifyCMSListeners();
  return { ok: true };
}

/**
 * Lazily hydrates ONE full published paper (PYQ, CBT, or Mock) from IndexedDB or the
 * cached server endpoint (`/api/public/catalog?resource=paper`), avoiding full-collection reads.
 * Returns true if a full record is available after the call.
 */
export async function fetchPublishedPaperDetailFromCacheOrServer(
  kind: 'pyq' | 'cbt' | 'mock',
  examSlug: string,
  paperSlug: string
): Promise<boolean> {
  if (!examSlug || !paperSlug || typeof window === 'undefined') return false;

  // Supabase mode: paper detail Firestore/resource=paper se nahi, catalog
  // summary + get_paper_questions RPC se hydrate hota hai. Mock unchanged.
  if (isSupabaseActive() && kind !== 'mock') {
    const res = await hydrateSupabasePaperQuestions(kind, examSlug, paperSlug);
    return res.ok;
  }

  const isFullRecord = (rec: any): boolean =>
    Boolean(rec && rec.__catalogSummary !== true && (Array.isArray(rec.versions) || rec.answerKey || rec.questions));

  const memMatch =
    kind === 'mock'
      ? cachedMockTests.find((m) => m.examSlug === examSlug && m.slug === paperSlug)
      : kind === 'cbt'
        ? cachedCBTPapers.find((p) => p.examSlug === examSlug && p.slug === paperSlug)
        : cachedPYQPapers.find((p) => p.examSlug === examSlug && p.slug === paperSlug);

  if (
    memMatch &&
    isFullRecord(memMatch) &&
    (kind === 'mock' ||
      (memMatch as any).isFreeDemo === true ||
      isPaperServerAuthorized(kind, examSlug, paperSlug))
  ) {
    return true;
  }

  const cacheKey = `paper:${kind}:${examSlug}:${paperSlug}`;
  if (inFlightPaperFetches.has(cacheKey)) {
    return inFlightPaperFetches.get(cacheKey)!;
  }

  const run = async (): Promise<boolean> => {
    // 1. Check IndexedDB persistent cache first (matching version if known).
    // Security: for PYQ/CBT, NEVER serve a non-demo full payload from public IndexedDB.
    const cachedEntry = await readPublicCacheEntry<Record<string, any>>(cacheKey);
    const cacheAllowed =
      kind === 'mock' || cachedEntry?.value?.isFreeDemo === true;
    if (cachedEntry?.value && isFullRecord(cachedEntry.value) && cacheAllowed) {
      const stale = Date.now() - cachedEntry.syncedAt > CMS_PUBLIC_CACHE_TTL_MS;
      const versionOutdated =
        publicCatalogVersionMem > 0 && cachedEntry.version < publicCatalogVersionMem;

      if (kind === 'mock') {
        const normalized = normalizeMockTestRecord(cachedEntry.value as MockTestRecord);
        if (normalized) {
          cachedMockTests = normalizeMockTestList(upsertFullPaperInMemory(cachedMockTests, normalized));
        }
      } else if (kind === 'cbt') {
        const normalized = normalizeCBTPaperRecord(cachedEntry.value as CBTPaperRecord);
        if (normalized) {
          cachedCBTPapers = normalizeCBTPaperList(upsertFullPaperInMemory(cachedCBTPapers, normalized));
        }
      } else {
        const normalized = normalizePYQPaperRecord(cachedEntry.value as PYQPaperRecord);
        if (normalized) {
          cachedPYQPapers = normalizePYQPaperList(upsertFullPaperInMemory(cachedPYQPapers, normalized));
        }
      }
      notifyCMSListeners();

      if (!stale && !versionOutdated) return true;
      // Stale-while-revalidate: continue below in background-friendly way
    }

    // 2. Fetch single paper from cached server API endpoint
    const vParam = publicCatalogVersionMem > 0 ? `&v=${encodeURIComponent(String(publicCatalogVersionMem))}` : '';
    const apiRes = await fetchJsonFromPublicCatalogApi<{
      ok: boolean;
      paper?: Record<string, any> | null;
      catalogVersion?: number;
    }>(
      `resource=paper&kind=${encodeURIComponent(kind)}&examSlug=${encodeURIComponent(examSlug)}&slug=${encodeURIComponent(paperSlug)}${vParam}`
    );

    if (apiRes.status === 'ok' && apiRes.data?.paper) {
      const paper = apiRes.data.paper;
      const ver = typeof apiRes.data.catalogVersion === 'number' ? apiRes.data.catalogVersion : publicCatalogVersionMem;
      if (kind === 'mock') {
        const normalized = normalizeMockTestRecord(paper as MockTestRecord);
        if (normalized) {
          cachedMockTests = normalizeMockTestList(upsertFullPaperInMemory(cachedMockTests, normalized));
        }
      } else if (kind === 'cbt') {
        const normalized = normalizeCBTPaperRecord(paper as CBTPaperRecord);
        if (normalized) {
          cachedCBTPapers = normalizeCBTPaperList(upsertFullPaperInMemory(cachedCBTPapers, normalized));
        }
      } else {
        const normalized = normalizePYQPaperRecord(paper as PYQPaperRecord);
        if (normalized) {
          cachedPYQPapers = normalizePYQPaperList(upsertFullPaperInMemory(cachedPYQPapers, normalized));
        }
      }
      if (kind === 'mock' || paper.isFreeDemo === true) {
        await writePublicCacheEntry(cacheKey, paper, ver);
      }
      notifyCMSListeners();
      return true;
    }

    if (apiRes.status === 'locked') {
      // Store ONLY the redacted locked metadata in memory — do NOT cache in public IndexedDB
      // and NEVER fall through to a direct unauthenticated Firestore read.
      const lockedPaper = apiRes.data?.paper;
      if (lockedPaper && typeof lockedPaper === 'object') {
        const redacted = {
          ...lockedPaper,
          __catalogSummary: true,
          locked: true,
          isFreeDemo: false,
        };
        if (kind === 'cbt') {
          const normalized = normalizeCBTPaperRecord(redacted as unknown as CBTPaperRecord);
          if (normalized) {
            cachedCBTPapers = normalizeCBTPaperList(upsertFullPaperInMemory(cachedCBTPapers, normalized));
          }
        } else if (kind === 'pyq') {
          const normalized = normalizePYQPaperRecord(redacted as unknown as PYQPaperRecord);
          if (normalized) {
            cachedPYQPapers = normalizePYQPaperList(upsertFullPaperInMemory(cachedPYQPapers, normalized));
          }
        }
        notifyCMSListeners();
      }
      return false;
    }

    if (apiRes.status === 'not_found') return false;
    if (apiRes.status === 'quota') return Boolean(cachedEntry?.value);

    // 3. Direct Firestore single-doc fallback (local Vite dev when /api is unmounted).
    // Security: NEVER deliver a non-demo paper's questions, answerKey, versions, or PDF fields.
    if (isFirestoreQuotaCooldownActive()) return Boolean(cachedEntry?.value && cacheAllowed);
    try {
      const colName = kind === 'mock' ? 'mockTests' : 'papers';
      const q = query(
        collection(db, colName),
        where('status', '==', 'published'),
        where('examSlug', '==', examSlug),
        where('slug', '==', paperSlug),
        limit(1)
      );
      const snap = await getDocs(q);
      if (snap.empty) return Boolean(cachedEntry?.value && cacheAllowed);
      const data = snap.docs[0].data() as Record<string, any>;
      if (kind === 'mock') {
        const normalized = normalizeMockTestRecord(data as MockTestRecord);
        if (normalized) {
          cachedMockTests = normalizeMockTestList(upsertFullPaperInMemory(cachedMockTests, normalized));
        }
        await writePublicCacheEntry(cacheKey, data, publicCatalogVersionMem);
        notifyCMSListeners();
        return true;
      }

      const isExplicitDemoDoc = data.isFreeDemo === true;
      const safePaper = stripNonDemoPaperPayload(data, isExplicitDemoDoc);
      if (kind === 'cbt') {
        const normalized = normalizeCBTPaperRecord(safePaper as unknown as CBTPaperRecord);
        if (normalized) {
          cachedCBTPapers = normalizeCBTPaperList(upsertFullPaperInMemory(cachedCBTPapers, normalized));
        }
      } else {
        const normalized = normalizePYQPaperRecord(safePaper as unknown as PYQPaperRecord);
        if (normalized) {
          cachedPYQPapers = normalizePYQPaperList(upsertFullPaperInMemory(cachedPYQPapers, normalized));
        }
      }
      if (isExplicitDemoDoc) {
        await writePublicCacheEntry(cacheKey, safePaper, publicCatalogVersionMem);
        notifyCMSListeners();
        return true;
      }
      // Non-demo: stripped metadata ONLY in memory, never cached in IndexedDB, return false (locked)
      notifyCMSListeners();
      return false;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, kind === 'mock' ? 'mockTests' : 'papers');
      if (isQuotaExceededError(e)) {
        markFirestoreQuotaExceeded();
        lastCatalogQuotaDegraded = true;
      }
      return Boolean(cachedEntry?.value && cacheAllowed);
    }
  };

  const p = run().finally(() => {
    inFlightPaperFetches.delete(cacheKey);
  });
  inFlightPaperFetches.set(cacheKey, p);
  return p;
}

/**
 * Hydrates a pass-locked PYQ/CBT paper using the server-verified Test Pass endpoint.
 * Stores the authorized full paper ONLY in memory (never in public IndexedDB cache).
 */
export async function hydratePaperWithTestPassAuth(
  kind: 'pyq' | 'cbt',
  examSlug: string,
  paperSlug: string
): Promise<{
  ok: boolean;
  locked?: boolean;
  requiredPassPlan?: 'teaching' | 'all-govt';
  code?: string;
  userMessage?: string;
}> {
  if (!examSlug || !paperSlug || typeof window === 'undefined') {
    return { ok: false, locked: true };
  }
  const authKey = getAuthorizedPaperKey(kind, examSlug, paperSlug);
  // Supabase mode: authorize + questions ek hi RPC se (pass check RPC ke
  // andar hai). Firestore test-pass paper endpoint yahan call nahi hota.
  if (isSupabaseActive()) {
    const res = await hydrateSupabasePaperQuestions(kind, examSlug, paperSlug);
    if (res.ok) {
      authorizedPaperKeys.add(authKey);
      return { ok: true };
    }
    authorizedPaperKeys.delete(authKey);
    return {
      ok: false,
      locked: res.locked,
      requiredPassPlan: res.requiredPassPlan,
      code: res.code,
      userMessage: res.userMessage,
    };
  }
  const res = await fetchAuthorizedTestPassPaper({ kind, examSlug, slug: paperSlug });
  if (!res.ok || !res.paper) {
    authorizedPaperKeys.delete(authKey);
    const failure = res as {
      ok: false;
      locked?: boolean;
      requiredPassPlan?: 'teaching' | 'all-govt';
      code?: string;
      userMessage?: string;
    };
    return {
      ok: false,
      locked: failure.locked,
      requiredPassPlan: failure.requiredPassPlan,
      code: failure.code,
      userMessage: failure.userMessage,
    };
  }
  authorizedPaperKeys.add(authKey);
  const hydrated = {
    ...res.paper,
    __catalogSummary: false,
    locked: false,
    isFreeDemo: Boolean(res.isFreeDemo),
    hasAuthorizedPdf: Boolean(res.hasAuthorizedPdf),
  };
  if (kind === 'cbt') {
    const normalized = normalizeCBTPaperRecord(hydrated as unknown as CBTPaperRecord);
    if (normalized) {
      cachedCBTPapers = normalizeCBTPaperList(upsertFullPaperInMemory(cachedCBTPapers, normalized));
    }
  } else {
    const normalized = normalizePYQPaperRecord(hydrated as unknown as PYQPaperRecord);
    if (normalized) {
      cachedPYQPapers = normalizePYQPaperList(upsertFullPaperInMemory(cachedPYQPapers, normalized));
    }
  }
  notifyCMSListeners();
  return { ok: true };
}

/**
 * Lazily fetches published standalone Question Bank records ONLY when needed
 * (e.g. Custom Mock Builder or Daily Practice) via cached server API + IndexedDB SWR.
 */
export async function fetchPublishedQuestionsFromFirestore(options?: {
  force?: boolean;
}): Promise<void> {
  if (!options?.force && typeof window !== 'undefined') {
    const isFresh = isBrowserPublicCacheFresh(CMS_QUESTIONS_SYNC_TS_KEY, CMS_STORAGE_KEYS.questions);
    if (isFresh) {
      const remoteVer = await checkRemoteCatalogVersion(false);
      if (remoteVer === null || remoteVer <= publicCatalogVersionMem) {
        return;
      }
    }
  }
  if (inFlightQuestionsFetch && !options?.force) {
    return inFlightQuestionsFetch;
  }

  const run = async () => {
    // 1. Try cached server API first (avoids per-student Firestore reads)
    if (typeof window !== 'undefined') {
      const vParam = publicCatalogVersionMem > 0 ? `&v=${encodeURIComponent(String(publicCatalogVersionMem))}` : '';
      const apiRes = await fetchJsonFromPublicCatalogApi<{
        ok: boolean;
        questions?: QuestionBankRecord[];
        catalogVersion?: number;
      }>(`resource=questions&limit=250${vParam}`);

      if (apiRes.status === 'ok' && Array.isArray(apiRes.data?.questions)) {
        const list = apiRes.data.questions.filter((item) => item && item.status === 'published');
        const ids = new Set(list.map((item) => item.id));
        const merged = [...list, ...DEMO_SSC_QUESTION_BANK_SEED.filter((item) => !ids.has(item.id))];
        cachedQuestions = merged;
        const ver = typeof apiRes.data.catalogVersion === 'number' ? apiRes.data.catalogVersion : publicCatalogVersionMem;
        await writePublicCacheEntry('questions', merged, ver);
        writeStorage(CMS_STORAGE_KEYS.questions, merged);
        recordBrowserPublicSyncTime(CMS_QUESTIONS_SYNC_TS_KEY);
        notifyCMSListeners();
        return;
      }
      if (apiRes.status === 'quota') {
        lastCatalogQuotaDegraded = true;
        return;
      }
    }

    // 2. Fallback to direct Firestore (Node builds or local Vite dev)
    if (isFirestoreQuotaCooldownActive()) return;
    try {
      const q = query(collection(db, 'questions'), where('status', '==', 'published'), limit(250));
      const snap = await getDocs(q);
      const list: QuestionBankRecord[] = [];
      snap.forEach((d) => {
        const data = d.data() as QuestionBankRecord;
        if (data && data.status === 'published') {
          list.push(data);
        }
      });
      if (list.length > 0) {
        const ids = new Set(list.map((item) => item.id));
        const merged = [...list, ...DEMO_SSC_QUESTION_BANK_SEED.filter((item) => !ids.has(item.id))];
        setCachedQuestions(merged);
        await writePublicCacheEntry('questions', merged, publicCatalogVersionMem);
      }
      recordBrowserPublicSyncTime(CMS_QUESTIONS_SYNC_TS_KEY);
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'questions');
      if (isQuotaExceededError(e)) {
        markFirestoreQuotaExceeded();
        lastCatalogQuotaDegraded = true;
      }
    }
  };

  inFlightQuestionsFetch = run().finally(() => {
    inFlightQuestionsFetch = null;
  });
  return inFlightQuestionsFetch;
}

/**
 * Fetches published public CMS records via the shared cached server API + IndexedDB SWR layer,
 * falling back to direct Firestore reads only in Node builds or local dev without serverless routes.
 * Strictly caches ONLY published public metadata (never private student data).
 */
export async function fetchPublishedCMSFromFirestore(options?: {
  force?: boolean;
  sitemapOnly?: boolean;
  includeQuestions?: boolean;
}): Promise<void> {
  let knownRemoteVersion = 0;
  const schemaStale =
    typeof window !== 'undefined' && !isClientCatalogCacheSchemaCurrent();
  if (!options?.force && !schemaStale && typeof window !== 'undefined') {
    const isFresh = isBrowserPublicCacheFresh();
    if (isFresh) {
      // Lightweight version check (60s browser throttle + 60s server/CDN)
      // Triggers background refresh immediately if admin published/edited content!
      const remoteVer = await checkRemoteCatalogVersion(false);
      if (remoteVer === null || remoteVer <= publicCatalogVersionMem) {
        return;
      }
      knownRemoteVersion = remoteVer;
    }
  }
  if (inFlightPublicFetch && !options?.force) {
    return inFlightPublicFetch;
  }

  const run = async () => {
    let fetchedAnyLive = false;
    const sitemapOnly = Boolean(options?.sitemapOnly);

    // 1. Browser fast-path: shared server/CDN-cached slim catalog endpoint
    if (typeof window !== 'undefined' && !sitemapOnly) {
      // v me hamesha sabse naya known version bhejo. Purana version
      // bhejne se CDN usi purane URL ka stale catalog (galat demo,
      // truncated list) 6h s-maxage tak deta rehta tha — naya version
      // URL distinct banata hai, CDN miss hokar fresh payload aata hai.
      const requestVersion = Math.max(publicCatalogVersionMem, knownRemoteVersion);
      const vParam =
        requestVersion > 0 ? `&v=${encodeURIComponent(String(requestVersion))}` : '';
      // force/schema-stale refresh par CDN ka purana catalog copy bhi
      // bypass ho; server is param ko ignore karta hai, sirf URL
      // distinct banta hai.
      const refreshParam = options?.force || schemaStale ? `&refresh=${Date.now()}` : '';
      const apiRes = await fetchJsonFromPublicCatalogApi<{
        ok: boolean;
        categories?: CategoryRecord[];
        exams?: ExamRecord[];
        pyqPapers?: PYQPaperRecord[];
        cbtPapers?: CBTPaperRecord[];
        mockTests?: MockTestRecord[];
        settings?: PlatformSettingsRecord | null;
        catalogVersion?: number;
        quotaFallback?: boolean;
        pagination?: { limit?: number; offset?: number; totalPyq?: number; totalCbt?: number; totalMocks?: number };
      }>(`resource=catalog&limit=500${vParam}${refreshParam}`);

      if (apiRes.status === 'ok' && apiRes.data) {
        const d = apiRes.data;
        // API ek page me max 200 deta hai; totals usse zyada hon to bache
        // pages offset se lao. Pehle sirf pehla page aata tha, isliye
        // 205 PYQ par admin/homepage count 200 (ya purana cache 167) dikhta tha.
        const totalPyq = d.pagination?.totalPyq ?? 0;
        const totalCbt = d.pagination?.totalCbt ?? 0;
        const totalMocks = d.pagination?.totalMocks ?? 0;
        const pageSize = d.pagination?.limit || 500;
        let offset = pageSize;
        while (
          offset < Math.max(totalPyq, totalCbt, totalMocks) &&
          ((d.pyqPapers?.length ?? 0) < totalPyq ||
            (d.cbtPapers?.length ?? 0) < totalCbt ||
            (d.mockTests?.length ?? 0) < totalMocks)
        ) {
          const pageRes = await fetchJsonFromPublicCatalogApi<typeof d>(
            `resource=catalog&limit=${pageSize}&offset=${offset}${vParam}${refreshParam}`
          );
          if (pageRes.status !== 'ok' || !pageRes.data) break;
          const mergeById = <T extends { id?: string }>(base: T[] | undefined, extra: T[] | undefined): T[] => {
            const seen = new Set((base ?? []).map((x) => x?.id));
            return [...(base ?? []), ...(extra ?? []).filter((x) => x?.id && !seen.has(x.id))];
          };
          d.pyqPapers = mergeById(d.pyqPapers, pageRes.data.pyqPapers);
          d.cbtPapers = mergeById(d.cbtPapers, pageRes.data.cbtPapers);
          d.mockTests = mergeById(d.mockTests, pageRes.data.mockTests);
          offset += pageSize;
        }
        if (typeof d.catalogVersion === 'number' && d.catalogVersion > 0) {
          setLocalPublicCatalogVersion(d.catalogVersion);
        }
        if (Array.isArray(d.categories) && d.categories.length > 0) {
          const normalizedCats = normalizeCategoryList(d.categories);
          if (normalizedCats.length > 0) {
            const ids = new Set(normalizedCats.map((c) => c.id));
            setCachedCategories([...normalizedCats, ...SEED_CATEGORIES.filter((c) => !ids.has(c.id))]);
          }
        }
        if (Array.isArray(d.exams) && d.exams.length > 0) {
          const normalizedExams = normalizeExamList(d.exams);
          if (normalizedExams.length > 0) {
            setCachedExams([...normalizedExams, ...SEED_EXAMS]);
          }
        }
        // Demo flag payload ke baked flag se nahi, selector se recompute
        // karo: sample asal paper ke hote demo kabhi nahi banega, chahe
        // server/cache flag kuch bhi bheje (30 Dec re-test bug).
        const catalogDemoIds = selectFreeDemoPaperIdsClient([
          ...((d.pyqPapers ?? []) as Array<Record<string, any>>),
          ...((d.cbtPapers ?? []) as Array<Record<string, any>>),
        ] as never);
        const hasRealPaper = (
          list: Array<Record<string, any>>,
          examSlug: string,
          mode: string
        ) =>
          list.some(
            (p) =>
              String(p.examSlug || '').toLowerCase() === examSlug &&
              String(p.examMode || p.mode || '').toLowerCase() === mode &&
              !isSamplePaperClient(p as never)
          );
        if (Array.isArray(d.pyqPapers)) {
          const pyqList = normalizePYQPaperList(
            d.pyqPapers.map((p) =>
              stripNonDemoPaperPayload(
                p as Record<string, any>,
                catalogDemoIds.has(String((p as any).id || ''))
              ) as PYQPaperRecord
            )
          );
          if (
            !pyqList.some((p) => p.id === BUNDLED_DEMO_PYQ_PAPER.id || p.slug === BUNDLED_DEMO_PYQ_PAPER.slug) &&
            !hasRealPaper(d.pyqPapers as Array<Record<string, any>>, 'ctet', 'omr')
          ) {
            pyqList.push(BUNDLED_DEMO_PYQ_PAPER);
          }
          setCachedPYQPapers(pyqList);
        }
        if (Array.isArray(d.cbtPapers)) {
          const cbtList = normalizeCBTPaperList(
            d.cbtPapers.map((p) =>
              stripNonDemoPaperPayload(
                p as Record<string, any>,
                catalogDemoIds.has(String((p as any).id || ''))
              ) as CBTPaperRecord
            )
          );
          if (
            !cbtList.some((p) => p.id === BUNDLED_DEMO_CBT_PAPER.id || p.slug === BUNDLED_DEMO_CBT_PAPER.slug) &&
            !hasRealPaper(d.cbtPapers as Array<Record<string, any>>, 'ssc-cgl', 'cbt')
          ) {
            cbtList.push(BUNDLED_DEMO_CBT_PAPER);
          }
          setCachedCBTPapers(cbtList);
        }
        if (Array.isArray(d.mockTests)) {
          const list = normalizeMockTestList(d.mockTests);
          if (!list.some((m) => m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id || m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug)) {
            list.push(DEMO_FULL_LENGTH_MOCK_RECORD);
          }
          setCachedMockTests(list);
        }
        if (d.settings && typeof d.settings === 'object') {
          setCachedSettings(d.settings);
        }

        publicCatalogLoadedFlag = true;
        // Payload known remote version se peeche hai = CDN stale copy.
        // Use fresh mat maano: sync time/schema mark nahi hoga, agli
        // load par dobara fresh fetch hoga.
        const payloadIsStale =
          knownRemoteVersion > 0 &&
          typeof d.catalogVersion === 'number' &&
          d.catalogVersion < knownRemoteVersion;
        if (!payloadIsStale) {
          await writePublicCacheEntry(
            'catalog',
            {
              categories: cachedCategories,
              exams: cachedExams,
              pyqPapers: cachedPYQPapers,
              cbtPapers: cachedCBTPapers,
              mockTests: cachedMockTests,
              settings: cachedSettings,
            },
            publicCatalogVersionMem
          );
          markClientCatalogCacheSchemaCurrent();
          hasHydratedPublicIdb = true;
        }
        if (!d.quotaFallback && !payloadIsStale) {
          recordBrowserPublicSyncTime();
        }
        if (options?.includeQuestions === true) {
          await fetchPublishedQuestionsFromFirestore({ force: options?.force });
        }
        return;
      }

      if (apiRes.status === 'quota') {
        lastCatalogQuotaDegraded = true;
        return;
      }
    }

    // 2. Direct Firestore fallback (Node SSG/sitemap build or local Vite dev without /api)
    if (isFirestoreQuotaCooldownActive()) return;

    try {
      // 1. Categories
      if (!sitemapOnly) {
        try {
          const q = query(collection(db, 'categories'), where('status', '==', 'published'), limit(50));
          const snap = await getDocs(q);
          fetchedAnyLive = true;
          const list: CategoryRecord[] = [];
          snap.forEach((d) => list.push(d.data() as CategoryRecord));
          if (list.length > 0) {
            const ids = new Set(list.map((c) => c.id));
            const merged = [...list, ...SEED_CATEGORIES.filter((c) => !ids.has(c.id))];
            setCachedCategories(merged);
          }
        } catch (e) {
          handleFirestoreError(e, OperationType.LIST, 'categories');
          if (isQuotaExceededError(e)) return;
        }
      }

      // 2. Exams
      if (!sitemapOnly) {
        try {
          const q = query(collection(db, 'exams'), where('status', '==', 'published'), limit(100));
          const snap = await getDocs(q);
          fetchedAnyLive = true;
          const list: ExamRecord[] = [];
          snap.forEach((d) => list.push(d.data() as ExamRecord));
          if (list.length > 0) {
            const merged = deduplicateExamsBySlug([...list, ...SEED_EXAMS]);
            setCachedExams(merged);
          }
        } catch (e) {
          handleFirestoreError(e, OperationType.LIST, 'exams');
          if (isQuotaExceededError(e)) return;
        }
      }

      // 3. Papers (PYQ and CBT) — prefer slim `publicPaperMeta` projection first;
      //    if falling back to `papers` (pre-backfill/dev), ALWAYS strip non-demo payloads
      //    immediately inside this mapping before entering memory or cache.
      try {
        let rawDocs: Array<Record<string, any>> = [];
        let loadedFromPublicMeta = false;
        try {
          const metaSnap = await getDocs(
            query(collection(db, 'publicPaperMeta'), where('status', '==', 'published'), limit(200))
          );
          if (!metaSnap.empty) {
            loadedFromPublicMeta = true;
            metaSnap.forEach((d) => rawDocs.push(d.data() as Record<string, any>));
          }
        } catch (metaErr) {
          if (isQuotaExceededError(metaErr)) throw metaErr;
          // publicPaperMeta not yet deployed/backfilled; fall back below with strict stripping
        }

        if (!loadedFromPublicMeta) {
          const q = query(collection(db, 'papers'), where('status', '==', 'published'), limit(200));
          const snap = await getDocs(q);
          snap.forEach((d) => rawDocs.push(d.data() as Record<string, any>));
        }

        fetchedAnyLive = true;

        // Ensure bundled free demo papers are included in deterministic demo selection
        const combinedForSelection: Array<Record<string, any>> = [...rawDocs];
        if (!combinedForSelection.some((p) => p.id === BUNDLED_DEMO_PYQ_PAPER.id || p.slug === BUNDLED_DEMO_PYQ_PAPER.slug)) {
          combinedForSelection.push(BUNDLED_DEMO_PYQ_PAPER as unknown as Record<string, any>);
        }
        if (!combinedForSelection.some((p) => p.id === BUNDLED_DEMO_CBT_PAPER.id || p.slug === BUNDLED_DEMO_CBT_PAPER.slug)) {
          combinedForSelection.push(BUNDLED_DEMO_CBT_PAPER as unknown as Record<string, any>);
        }
        const demoIds = selectFreeDemoPaperIdsClient(combinedForSelection);

        const pyqList: PYQPaperRecord[] = [];
        const cbtList: CBTPaperRecord[] = [];

        for (const data of combinedForSelection) {
          const isDemo = loadedFromPublicMeta
            ? data.isFreeDemo === true || demoIds.has(String(data.id || ''))
            : demoIds.has(String(data.id || ''));
          const safe = stripNonDemoPaperPayload(data, isDemo);
          const isCbt =
            data.examMode === 'cbt' ||
            (Array.isArray(data.questions) && data.questions.length > 0);
          if (isCbt) {
            cbtList.push(safe as unknown as CBTPaperRecord);
          } else {
            pyqList.push(safe as unknown as PYQPaperRecord);
          }
        }

        setCachedPYQPapers(pyqList);
        setCachedCBTPapers(cbtList);
      } catch (e) {
        handleFirestoreError(e, OperationType.LIST, 'papers');
        if (isQuotaExceededError(e)) return;
      }

      // 4. Questions (lazy-loaded on Custom Mock Builder / Daily Practice to avoid 250 wasted reads on every public landing visit)
      if (!sitemapOnly && options?.includeQuestions === true) {
        await fetchPublishedQuestionsFromFirestore({ force: options?.force });
      }

      // 5. Mock Tests
      try {
        const q = query(collection(db, 'mockTests'), where('status', '==', 'published'), limit(100));
        const snap = await getDocs(q);
        fetchedAnyLive = true;
        const list: MockTestRecord[] = [];
        snap.forEach((d) => list.push(d.data() as MockTestRecord));
        if (!list.some((m) => m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id || m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug)) {
          list.push(DEMO_FULL_LENGTH_MOCK_RECORD);
        }
        setCachedMockTests(list);
      } catch (e) {
        handleFirestoreError(e, OperationType.LIST, 'mockTests');
        if (isQuotaExceededError(e)) return;
      }

      // 6. Platform Settings
      if (!sitemapOnly) {
        try {
          const snap = await getDoc(doc(db, 'settings', 'platform'));
          fetchedAnyLive = true;
          if (snap.exists()) {
            setCachedSettings(snap.data() as PlatformSettingsRecord);
          }
        } catch (e) {
          handleFirestoreError(e, OperationType.GET, 'settings/platform');
          if (isQuotaExceededError(e)) return;
        }
      }

      if (fetchedAnyLive) {
        recordBrowserPublicSyncTime();
      }

      // In Node.js build environments, merge live published records into the lightweight published route manifest
      if (typeof window === 'undefined' && fetchedAnyLive) {
        try {
          const fsMod = await import('node:fs');
          const pathMod = await import('node:path');
          const manifestFile = pathMod.resolve(process.cwd(), 'src/data/publishedCmsRoutes.json');
          const routes: Array<{
            kind: 'pyq' | 'cbt' | 'mock';
            examSlug: string;
            slug: string;
            path: string;
            routeKey: string;
            title?: string;
            examName?: string;
            isFreeDemo?: boolean;
          }> = [];
          const seen = new Set<string>();

          // Preserve previously verified manifest routes first so quota-limited or partial fetches never drop routes
          if (fsMod.existsSync(manifestFile)) {
            try {
              const prevParsed = JSON.parse(fsMod.readFileSync(manifestFile, 'utf-8'));
              if (Array.isArray(prevParsed?.routes)) {
                for (const r of prevParsed.routes) {
                  if (r?.path && !seen.has(r.path)) {
                    seen.add(r.path);
                    routes.push(r);
                  }
                }
              }
            } catch {
              // Ignore malformed previous manifest
            }
          }

          for (const p of getCachedPYQPapers()) {
            if (p.status === 'published' && p.examSlug && p.slug) {
              const routePath = `/pyq/${p.examSlug}/${p.slug}`;
              if (!seen.has(routePath)) {
                seen.add(routePath);
                routes.push({
                  kind: 'pyq',
                  examSlug: p.examSlug,
                  slug: p.slug,
                  path: routePath,
                  routeKey: `pyq/${p.examSlug}/${p.slug}`,
                  title: p.title || '',
                  examName: p.examName || '',
                  isFreeDemo: (p as unknown as { isFreeDemo?: boolean }).isFreeDemo === true,
                });
              }
            }
          }
          for (const p of getCachedCBTPapers()) {
            if (p.status === 'published' && p.examSlug && p.slug) {
              const routePath = `/cbt/${p.examSlug}/${p.slug}`;
              if (!seen.has(routePath)) {
                seen.add(routePath);
                routes.push({
                  kind: 'cbt',
                  examSlug: p.examSlug,
                  slug: p.slug,
                  path: routePath,
                  routeKey: `cbt/${p.examSlug}/${p.slug}`,
                  title: p.title || '',
                  examName: p.examName || '',
                  isFreeDemo: (p as unknown as { isFreeDemo?: boolean }).isFreeDemo === true,
                });
              }
            }
          }
          for (const m of getCachedMockTests()) {
            if (m.status === 'published' && m.examSlug && m.slug) {
              const routePath = `/mock-tests/${m.examSlug}/${m.slug}`;
              if (!seen.has(routePath)) {
                seen.add(routePath);
                routes.push({
                  kind: 'mock',
                  examSlug: m.examSlug,
                  slug: m.slug,
                  path: routePath,
                  routeKey: `mock-tests/${m.examSlug}/${m.slug}`,
                  title: m.title || '',
                  examName: m.examName || '',
                  isFreeDemo: false,
                });
              }
            }
          }
          if (routes.length > 0) {
            fsMod.writeFileSync(
              manifestFile,
              JSON.stringify({ updatedAt: new Date().toISOString(), routes }, null, 2) + '\n',
              'utf-8'
            );
          }
        } catch {
          // Non-fatal if filesystem is read-only
        }
      }
    } catch (error) {
      if (isQuotaExceededError(error)) {
        markFirestoreQuotaExceeded();
      } else {
        console.warn('Public CMS fetch warning:', error);
      }
    }
  };

  inFlightPublicFetch = run().finally(() => {
    inFlightPublicFetch = null;
  });
  return inFlightPublicFetch;
}

/**
 * Fetches ALL CMS records (including drafts and archived) from Firestore for Super Admin.
 */
export async function fetchAllCMSFromFirestoreForAdmin(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isFirestoreQuotaCooldownActive()) return;

  try {
    // 1. Categories
    try {
      const snap = await getDocs(query(collection(db, 'categories'), limit(100)));
      if (!snap.empty) {
        const list: CategoryRecord[] = [];
        snap.forEach((d) => list.push(d.data() as CategoryRecord));
        setCachedCategories(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'categories');
      if (isQuotaExceededError(e)) return;
    }

    // 2. Exams
    try {
      const snap = await getDocs(query(collection(db, 'exams'), limit(150)));
      if (!snap.empty) {
        const list: ExamRecord[] = [];
        snap.forEach((d) => list.push(d.data() as ExamRecord));
        setCachedExams(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'exams');
      if (isQuotaExceededError(e)) return;
    }

    // 3. Papers (PYQ and CBT)
    try {
      const snap = await getDocs(query(collection(db, 'papers'), limit(250)));
      if (!snap.empty) {
        const pyqList: PYQPaperRecord[] = [];
        const cbtList: CBTPaperRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as any;
          if (data.examMode === 'cbt' || (Array.isArray(data.questions) && data.questions.length > 0)) {
            cbtList.push(data as CBTPaperRecord);
          } else {
            pyqList.push(data as PYQPaperRecord);
          }
        });
        setCachedPYQPapers(pyqList);
        setCachedCBTPapers(cbtList);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'papers');
      if (isQuotaExceededError(e)) return;
    }

    // 4. Questions
    try {
      const snap = await getDocs(query(collection(db, 'questions'), limit(300)));
      if (!snap.empty) {
        const list: QuestionBankRecord[] = [];
        snap.forEach((d) => list.push(d.data() as QuestionBankRecord));
        setCachedQuestions(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'questions');
      if (isQuotaExceededError(e)) return;
    }

    // 5. Mock Tests
    try {
      const snap = await getDocs(query(collection(db, 'mockTests'), limit(150)));
      if (!snap.empty) {
        const list: MockTestRecord[] = [];
        snap.forEach((d) => list.push(d.data() as MockTestRecord));
        setCachedMockTests(list);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'mockTests');
      if (isQuotaExceededError(e)) return;
    }

    // 6. Settings
    try {
      const snap = await getDoc(doc(db, 'settings', 'platform'));
      if (snap.exists()) {
        setCachedSettings(snap.data() as PlatformSettingsRecord);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, 'settings/platform');
      if (isQuotaExceededError(e)) return;
    }

    // 7. Audit Logs (non-blocking: permission errors stay silent)
    try {
      const snap = await getDocs(query(collection(db, 'auditLogs'), limit(100)));
      if (!snap.empty) {
        const list: AuditLogEntry[] = [];
        snap.forEach((d) => list.push(d.data() as AuditLogEntry));
        list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setCachedAuditLogs(list);
      }
    } catch (e) {
      if (isQuotaExceededError(e)) {
        markFirestoreQuotaExceeded();
        return;
      }
      console.warn('Non-blocking auditLogs fetch warning:', e);
    }
  } catch (error) {
    console.warn('Super Admin CMS fetch warning:', error);
  }
}

// ============================================================================
// Centralized Admin Firestore Error Reporting & Event Bus
// ============================================================================

export interface FirestoreAdminErrorEvent {
  id: string;
  timestamp: string;
  operation: string;
  collection: string;
  error: string;
  code?: string;
}

const adminErrorListeners = new Set<(event: FirestoreAdminErrorEvent) => void>();
let latestAdminErrors: FirestoreAdminErrorEvent[] = [];

export function subscribeToAdminErrors(
  listener: (event: FirestoreAdminErrorEvent) => void
): () => void {
  adminErrorListeners.add(listener);
  return () => {
    adminErrorListeners.delete(listener);
  };
}

export function reportFirestoreAdminError(
  operation: string,
  collectionName: string,
  error: unknown
): FirestoreAdminErrorEvent {
  const errMsg = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code;
  const event: FirestoreAdminErrorEvent = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    operation,
    collection: collectionName,
    error: errMsg,
    code,
  };
  // Audit log writes are strictly non-blocking and must never surface admin error banners
  if (collectionName === 'auditLogs' || collectionName.startsWith('auditLogs/')) {
    console.warn(`[Firestore Audit Log Ignored] [${operation} ${collectionName}]`, errMsg);
    return event;
  }
  console.error(`[Firestore Super Admin Error] [${operation} ${collectionName}]`, error);
  latestAdminErrors = [event, ...latestAdminErrors].slice(0, 50);
  adminErrorListeners.forEach((l) => {
    try {
      l(event);
    } catch (e) {
      console.error('Error notifying admin error listener:', e);
    }
  });
  return event;
}

export function getLatestAdminErrors(): FirestoreAdminErrorEvent[] {
  return latestAdminErrors;
}

export function clearAdminErrors(): void {
  latestAdminErrors = [];
}

// ============================================================================
// Seeding Bundled Demo Catalog to Firestore
// ============================================================================

export interface SeedBundledResult {
  seededCount: number;
  categoriesSeeded: number;
  examsSeeded: number;
  papersSeeded: number;
  questionsSeeded: number;
  mocksSeeded: number;
  settingsSeeded: number;
  errors: string[];
}

export async function seedBundledContentToFirestore(actor: {
  uid: string;
  email: string;
}): Promise<SeedBundledResult> {
  let seededCount = 0;
  let categoriesSeeded = 0;
  let examsSeeded = 0;
  let papersSeeded = 0;
  let questionsSeeded = 0;
  let mocksSeeded = 0;
  let settingsSeeded = 0;
  const errors: string[] = [];

  // 1. Categories (limit(1) empty check avoids reading entire collection)
  try {
    const catSnap = await getDocs(query(collection(db, 'categories'), limit(1)));
    if (catSnap.empty) {
      for (const cat of SEED_CATEGORIES) {
        try {
          await setDoc(doc(db, 'categories', cat.id), cleanForFirestore(cat));
          seededCount++;
          categoriesSeeded++;
        } catch (catErr) {
          const msg = `Category "${cat.name}" write failed: ${catErr instanceof Error ? catErr.message : String(catErr)}`;
          reportFirestoreAdminError('CREATE', `categories/${cat.id}`, catErr);
          errors.push(msg);
        }
      }
    }
  } catch (err) {
    const msg = `Categories collection inspection failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('LIST', 'categories', err);
    errors.push(msg);
  }

  // 2. Exams (limit(1) empty check avoids reading entire collection)
  try {
    const examSnap = await getDocs(query(collection(db, 'exams'), limit(1)));
    if (examSnap.empty) {
      for (const exam of SEED_EXAMS) {
        try {
          await setDoc(doc(db, 'exams', exam.id), cleanForFirestore(exam));
          seededCount++;
          examsSeeded++;
        } catch (examErr) {
          const msg = `Exam "${exam.name}" write failed: ${examErr instanceof Error ? examErr.message : String(examErr)}`;
          reportFirestoreAdminError('CREATE', `exams/${exam.id}`, examErr);
          errors.push(msg);
        }
      }
    }
  } catch (err) {
    const msg = `Exams collection inspection failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('LIST', 'exams', err);
    errors.push(msg);
  }

  // 3. Papers (CTET PYQ Demo)
  try {
    const ctetDoc = await getDoc(doc(db, 'papers', DEMO_CTET_PAPER_RECORD.id));
    if (!ctetDoc.exists()) {
      await setDoc(
        doc(db, 'papers', DEMO_CTET_PAPER_RECORD.id),
        cleanForFirestore({ ...DEMO_CTET_PAPER_RECORD, isFreeDemo: true })
      );
      await setDoc(
        doc(db, 'publicPaperMeta', DEMO_CTET_PAPER_RECORD.id),
        cleanForFirestore(toPublicPaperMetaProjection(DEMO_CTET_PAPER_RECORD as unknown as Record<string, any>, true))
      );
      seededCount++;
      papersSeeded++;

      if (
        Array.isArray(DEMO_CTET_PAPER_RECORD.versions) &&
        DEMO_CTET_PAPER_RECORD.versions.length > 0
      ) {
        for (const ver of DEMO_CTET_PAPER_RECORD.versions) {
          const verId = sanitizeFirestoreId(
            `${DEMO_CTET_PAPER_RECORD.id}_v${ver.versionNumber}`,
            'pv'
          );
          await setDoc(
            doc(db, 'paperVersions', verId),
            cleanForFirestore({
              id: verId,
              paperId: DEMO_CTET_PAPER_RECORD.id,
              versionNumber: ver.versionNumber,
              status: 'published',
              snapshot: ver,
              publishedAt: ver.publishedAt || new Date().toISOString(),
              publishedBy: ver.publishedByUid || actor.uid,
            })
          );
        }
      }
    }
  } catch (err) {
    const msg = `Demo CTET paper write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', `papers/${DEMO_CTET_PAPER_RECORD.id}`, err);
    errors.push(msg);
  }

  // 4. Papers (SSC CBT Demo)
  try {
    const sscDoc = await getDoc(doc(db, 'papers', DEMO_SSC_CBT_PAPER_RECORD.id));
    if (!sscDoc.exists()) {
      await setDoc(
        doc(db, 'papers', DEMO_SSC_CBT_PAPER_RECORD.id),
        cleanForFirestore({ ...DEMO_SSC_CBT_PAPER_RECORD, isFreeDemo: true })
      );
      await setDoc(
        doc(db, 'publicPaperMeta', DEMO_SSC_CBT_PAPER_RECORD.id),
        cleanForFirestore(toPublicPaperMetaProjection(DEMO_SSC_CBT_PAPER_RECORD as unknown as Record<string, any>, true))
      );
      seededCount++;
      papersSeeded++;

      if (
        Array.isArray(DEMO_SSC_CBT_PAPER_RECORD.versions) &&
        DEMO_SSC_CBT_PAPER_RECORD.versions.length > 0
      ) {
        for (const ver of DEMO_SSC_CBT_PAPER_RECORD.versions) {
          const verId = sanitizeFirestoreId(
            `${DEMO_SSC_CBT_PAPER_RECORD.id}_v${ver.versionNumber}`,
            'pv'
          );
          await setDoc(
            doc(db, 'paperVersions', verId),
            cleanForFirestore({
              id: verId,
              paperId: DEMO_SSC_CBT_PAPER_RECORD.id,
              versionNumber: ver.versionNumber,
              status: 'published',
              snapshot: ver,
              publishedAt: ver.publishedAt || new Date().toISOString(),
              publishedBy: ver.publishedByUid || actor.uid,
            })
          );
        }
      }
    }
  } catch (err) {
    const msg = `Demo SSC CBT paper write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', `papers/${DEMO_SSC_CBT_PAPER_RECORD.id}`, err);
    errors.push(msg);
  }

  // 5. Questions (24 SSC bilingual demo questions — limit(1) empty check saves up to 249 reads!)
  try {
    const qSnap = await getDocs(query(collection(db, 'questions'), limit(1)));
    if (qSnap.empty) {
      for (const q of DEMO_SSC_QUESTION_BANK_SEED) {
        try {
          await setDoc(doc(db, 'questions', q.id), cleanForFirestore(q));
          seededCount++;
          questionsSeeded++;
        } catch (qErr) {
          const msg = `Question "${q.id}" write failed: ${qErr instanceof Error ? qErr.message : String(qErr)}`;
          reportFirestoreAdminError('CREATE', `questions/${q.id}`, qErr);
          errors.push(msg);
        }
      }
    }
  } catch (err) {
    const msg = `Questions collection inspection failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('LIST', 'questions', err);
    errors.push(msg);
  }

  // 6. Mock Tests (Demo mini/demonstration mock)
  try {
    const mockDoc = await getDoc(doc(db, 'mockTests', DEMO_FULL_LENGTH_MOCK_RECORD.id));
    if (!mockDoc.exists()) {
      await setDoc(
        doc(db, 'mockTests', DEMO_FULL_LENGTH_MOCK_RECORD.id),
        cleanForFirestore(DEMO_FULL_LENGTH_MOCK_RECORD)
      );
      seededCount++;
      mocksSeeded++;
    } else {
      const existingData = mockDoc.data();
      if (existingData?.title?.includes('Full-Length') || !existingData?.title?.includes('Mini')) {
        await setDoc(
          doc(db, 'mockTests', DEMO_FULL_LENGTH_MOCK_RECORD.id),
          cleanForFirestore(DEMO_FULL_LENGTH_MOCK_RECORD),
          { merge: true }
        );
        mocksSeeded++;
      }
    }
  } catch (err) {
    const msg = `Demo mock test write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', `mockTests/${DEMO_FULL_LENGTH_MOCK_RECORD.id}`, err);
    errors.push(msg);
  }

  // 7. Platform Settings
  try {
    const setDocRef = await getDoc(doc(db, 'settings', 'platform'));
    if (!setDocRef.exists()) {
      await setDoc(doc(db, 'settings', 'platform'), cleanForFirestore(DEFAULT_PLATFORM_SETTINGS));
      seededCount++;
      settingsSeeded++;
    }
  } catch (err) {
    const msg = `Platform settings write failed: ${err instanceof Error ? err.message : String(err)}`;
    reportFirestoreAdminError('WRITE', 'settings/platform', err);
    errors.push(msg);
  }

  // 8. Record audit log for initial seeding
  if (seededCount > 0) {
    try {
      await writeAuditLogToFirestore({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'system.seed_initial',
        entityType: 'catalog',
        entityId: 'seed-v23',
        summary: `Seeded ${seededCount} bundled demo catalog records into Firestore (${categoriesSeeded} categories, ${examsSeeded} exams, ${papersSeeded} papers, ${questionsSeeded} questions, ${mocksSeeded} mocks, ${settingsSeeded} settings)`,
      });
    } catch (logErr) {
      console.warn('Non-blocking initial seed audit log skipped:', logErr);
    }
  }

  return {
    seededCount,
    categoriesSeeded,
    examsSeeded,
    papersSeeded,
    questionsSeeded,
    mocksSeeded,
    settingsSeeded,
    errors,
  };
}

// ============================================================================
// Rescue Sync for Super Admin (Initial Seeding + Local Drafts Migration)
// ============================================================================

export interface RescueSyncResult {
  performed: boolean;
  seededCount: number;
  rescuedPapers: number;
  rescuedQuestions: number;
  rescuedExams: number;
  rescuedCategories: number;
  rescuedMocks: number;
  rescuedLogs: number;
  totalUploaded: number;
  details: string[];
  errors: string[];
}

export async function runCMSRescueSync(
  actor: {
    uid: string;
    email: string;
  },
  options?: { skipTrailingRefresh?: boolean }
): Promise<RescueSyncResult> {
  const details: string[] = [];
  const errors: string[] = [];
  let rescuedPapers = 0;
  let rescuedQuestions = 0;
  let rescuedExams = 0;
  let rescuedCategories = 0;
  let rescuedMocks = 0;
  let rescuedLogs = 0;

  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return {
      performed: false,
      seededCount: 0,
      rescuedPapers: 0,
      rescuedQuestions: 0,
      rescuedExams: 0,
      rescuedCategories: 0,
      rescuedMocks: 0,
      rescuedLogs: 0,
      totalUploaded: 0,
      details: ['Window/localStorage unavailable'],
      errors: ['Window/localStorage unavailable'],
    };
  }

  // 1. Seed bundled demo catalog into Firestore first
  const seedRes = await seedBundledContentToFirestore(actor);
  if (seedRes.errors.length > 0) {
    errors.push(...seedRes.errors);
  }
  if (seedRes.seededCount > 0) {
    details.push(
      `Seeded ${seedRes.seededCount} bundled demo catalog records (${seedRes.categoriesSeeded} categories, ${seedRes.examsSeeded} exams, ${seedRes.papersSeeded} papers, ${seedRes.questionsSeeded} questions, ${seedRes.mocksSeeded} mocks, ${seedRes.settingsSeeded} settings).`
    );
  }

  // 2. Fetch existing IDs from Firestore to deduplicate local rescue writes
  const existingCatIds = new Set<string>();
  const existingCatSlugs = new Set<string>();
  const existingExamIds = new Set<string>();
  const existingExamSlugs = new Set<string>();
  const existingPaperIds = new Set<string>();
  const existingPaperSlugs = new Set<string>();
  const existingQIds = new Set<string>();
  const existingMockIds = new Set<string>();
  const existingMockSlugs = new Set<string>();

  try {
    const [catSnap, examSnap, paperSnap, qSnap, mockSnap] = await Promise.all([
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'exams')),
      getDocs(collection(db, 'papers')),
      getDocs(collection(db, 'questions')),
      getDocs(collection(db, 'mockTests')),
    ]);

    catSnap.forEach((d) => {
      existingCatIds.add(d.id);
      const s = d.data().slug;
      if (s) existingCatSlugs.add(s);
    });

    examSnap.forEach((d) => {
      existingExamIds.add(d.id);
      const s = d.data().slug;
      if (s) existingExamSlugs.add(s);
    });

    paperSnap.forEach((d) => {
      existingPaperIds.add(d.id);
      const s = d.data().slug;
      if (s) existingPaperSlugs.add(s);
    });

    qSnap.forEach((d) => existingQIds.add(d.id));

    mockSnap.forEach((d) => {
      existingMockIds.add(d.id);
      const s = d.data().slug;
      if (s) existingMockSlugs.add(s);
    });
  } catch (inspectErr) {
    const msg = `Catalog deduplication fetch failed: ${inspectErr instanceof Error ? inspectErr.message : String(inspectErr)}`;
    reportFirestoreAdminError('LIST', 'catalog', inspectErr);
    errors.push(msg);
  }

  // 3. Rescue Categories
  const localCategories = [
    ...readStorage<CategoryRecord[]>(CMS_STORAGE_KEYS.categories, []),
    ...readStorage<CategoryRecord[]>(CMS_STORAGE_KEYS.legacyCategories, []),
  ];
  for (const cat of localCategories) {
    if (!cat?.id) continue;
    const safeId = sanitizeFirestoreId(cat.id, 'cat');
    if (!existingCatIds.has(safeId) && !existingCatSlugs.has(cat.slug)) {
      try {
        await setDoc(doc(db, 'categories', safeId), cleanForFirestore({ ...cat, id: safeId }));
        existingCatIds.add(safeId);
        if (cat.slug) existingCatSlugs.add(cat.slug);
        rescuedCategories++;
      } catch (err) {
        const msg = `Rescue category "${cat.name}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `categories/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 4. Rescue Exams
  const localExams = [
    ...readStorage<ExamRecord[]>(CMS_STORAGE_KEYS.exams, []),
    ...readStorage<ExamRecord[]>(CMS_STORAGE_KEYS.legacyExams, []),
  ];
  for (const exam of localExams) {
    if (!exam?.id) continue;
    const safeId = sanitizeFirestoreId(exam.id, 'exam');
    if (!existingExamIds.has(safeId) && !existingExamSlugs.has(exam.slug)) {
      try {
        await setDoc(doc(db, 'exams', safeId), cleanForFirestore({ ...exam, id: safeId }));
        existingExamIds.add(safeId);
        if (exam.slug) existingExamSlugs.add(exam.slug);
        rescuedExams++;
      } catch (err) {
        const msg = `Rescue exam "${exam.name}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `exams/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 5. Rescue PYQ Papers
  const localPyqPapers = [
    ...readStorage<PYQPaperRecord[]>(CMS_STORAGE_KEYS.pyqPapers, []),
    ...readStorage<PYQPaperRecord[]>(CMS_STORAGE_KEYS.legacyPapers, []),
  ];
  for (const p of localPyqPapers) {
    if (!p?.id) continue;
    const safeId = sanitizeFirestoreId(p.id, 'paper');
    if (!existingPaperIds.has(safeId) && !existingPaperSlugs.has(p.slug)) {
      try {
        const payload = cleanForFirestore({ ...p, id: safeId, examMode: 'omr', mode: 'omr' });
        await setDoc(doc(db, 'papers', safeId), payload);
        existingPaperIds.add(safeId);
        if (p.slug) existingPaperSlugs.add(p.slug);
        rescuedPapers++;

        if (Array.isArray(p.versions)) {
          for (const ver of p.versions) {
            const verId = sanitizeFirestoreId(`${safeId}_v${ver.versionNumber}`, 'pv');
            await setDoc(
              doc(db, 'paperVersions', verId),
              cleanForFirestore({
                id: verId,
                paperId: safeId,
                versionNumber: ver.versionNumber,
                status: 'published',
                snapshot: ver,
                publishedAt: ver.publishedAt || new Date().toISOString(),
                publishedBy: ver.publishedByUid || actor.uid,
              })
            );
          }
        }
      } catch (err) {
        const msg = `Rescue PYQ paper "${p.title}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `papers/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 6. Rescue CBT Papers
  const localCbtPapers = readStorage<CBTPaperRecord[]>(CMS_STORAGE_KEYS.cbtPapers, []);
  for (const p of localCbtPapers) {
    if (!p?.id) continue;
    const safeId = sanitizeFirestoreId(p.id, 'paper');
    if (!existingPaperIds.has(safeId) && !existingPaperSlugs.has(p.slug)) {
      try {
        const payload = cleanForFirestore({ ...p, id: safeId, examMode: 'cbt', mode: 'cbt' });
        await setDoc(doc(db, 'papers', safeId), payload);
        existingPaperIds.add(safeId);
        if (p.slug) existingPaperSlugs.add(p.slug);
        rescuedPapers++;

        if (Array.isArray(p.versions)) {
          for (const ver of p.versions) {
            const verId = sanitizeFirestoreId(`${safeId}_v${ver.versionNumber}`, 'pv');
            await setDoc(
              doc(db, 'paperVersions', verId),
              cleanForFirestore({
                id: verId,
                paperId: safeId,
                versionNumber: ver.versionNumber,
                status: 'published',
                snapshot: ver,
                publishedAt: ver.publishedAt || new Date().toISOString(),
                publishedBy: ver.publishedByUid || actor.uid,
              })
            );
          }
        }
      } catch (err) {
        const msg = `Rescue CBT paper "${p.title}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `papers/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 7. Rescue Question Bank
  const localQuestions = [
    ...readStorage<QuestionBankRecord[]>(CMS_STORAGE_KEYS.questions, []),
    ...readStorage<QuestionBankRecord[]>(CMS_STORAGE_KEYS.legacyQuestions, []),
  ];
  for (const q of localQuestions) {
    if (!q?.id) continue;
    const safeId = sanitizeFirestoreId(q.id, 'qb');
    if (!existingQIds.has(safeId)) {
      try {
        await setDoc(doc(db, 'questions', safeId), cleanForFirestore({ ...q, id: safeId }));
        existingQIds.add(safeId);
        rescuedQuestions++;
      } catch (err) {
        const msg = `Rescue question "${safeId}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `questions/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 8. Rescue Mock Tests
  const localMocks = [
    ...readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.mockTests, []),
    ...readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.legacyMockTests, []),
  ];
  for (const m of localMocks) {
    if (!m?.id) continue;
    const safeId = sanitizeFirestoreId(m.id, 'mock');
    if (!existingMockIds.has(safeId) && !existingMockSlugs.has(m.slug)) {
      try {
        await setDoc(doc(db, 'mockTests', safeId), cleanForFirestore({ ...m, id: safeId }));
        existingMockIds.add(safeId);
        if (m.slug) existingMockSlugs.add(m.slug);
        rescuedMocks++;
      } catch (err) {
        const msg = `Rescue mock test "${m.title}" failed: ${err instanceof Error ? err.message : String(err)}`;
        reportFirestoreAdminError('CREATE', `mockTests/${safeId}`, err);
        errors.push(msg);
      }
    }
  }

  // 9. Rescue Settings
  const localSettings =
    readStorage<PlatformSettingsRecord | null>(CMS_STORAGE_KEYS.settings, null) ||
    readStorage<PlatformSettingsRecord | null>(CMS_STORAGE_KEYS.legacySettings, null);
  if (localSettings && localSettings.siteTitle) {
    try {
      await setDoc(doc(db, 'settings', 'platform'), cleanForFirestore(localSettings));
    } catch (err) {
      const msg = `Rescue settings failed: ${err instanceof Error ? err.message : String(err)}`;
      reportFirestoreAdminError('WRITE', 'settings/platform', err);
      errors.push(msg);
    }
  }

  // 10. Rescue Audit Logs
  const localLogs = [
    ...readStorage<AuditLogEntry[]>(CMS_STORAGE_KEYS.auditLogs, []),
    ...readStorage<AuditLogEntry[]>(CMS_STORAGE_KEYS.legacyAuditLogs, []),
  ];
  for (const log of localLogs.slice(0, 50)) {
    if (!log?.id) continue;
    const safeId = sanitizeFirestoreId(log.id, 'log');
    try {
      await setDoc(
        doc(db, 'auditLogs', safeId),
        cleanForFirestore({
          ...log,
          id: safeId,
          actorUid: actor.uid,
        })
      );
      rescuedLogs++;
    } catch (err) {
      // Non-fatal & silent if individual old audit log write is rejected
      console.warn(`Non-blocking audit log rescue skipped (${safeId}):`, err);
    }
  }

  const totalUploaded =
    seedRes.seededCount +
    rescuedPapers +
    rescuedQuestions +
    rescuedExams +
    rescuedCategories +
    rescuedMocks;

  if (totalUploaded > 0) {
    const summaryText = `Rescue sync completed: ${totalUploaded} total records saved to Firestore (${seedRes.seededCount} initial seed records, ${rescuedPapers} papers, ${rescuedQuestions} questions, ${rescuedExams} exams, ${rescuedCategories} categories, ${rescuedMocks} mock tests).`;
    details.push(summaryText);
    try {
      await writeAuditLogToFirestore({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'rescue_sync.completed',
        entityType: 'cms',
        entityId: 'rescue-sync',
        summary: summaryText,
      });
    } catch (logErr) {
      console.warn('Non-blocking rescue sync audit log skipped:', logErr);
    }
  } else {
    details.push(
      'All local CMS records were already present in Firestore. Cloud database is up to date.'
    );
  }

  // Refresh in-memory cache from Firestore unless caller already handles refresh
  if (!options?.skipTrailingRefresh) {
    try {
      await fetchAllCMSFromFirestoreForAdmin();
    } catch (refreshErr) {
      const msg = `Post-sync cache refresh failed: ${refreshErr instanceof Error ? refreshErr.message : String(refreshErr)}`;
      reportFirestoreAdminError('GET', 'cms_cache', refreshErr);
      errors.push(msg);
    }
  }

  return {
    performed: errors.length === 0,
    seededCount: seedRes.seededCount,
    rescuedPapers,
    rescuedQuestions,
    rescuedExams,
    rescuedCategories,
    rescuedMocks,
    rescuedLogs,
    totalUploaded,
    details,
    errors,
  };
}

// ============================================================================
// Direct Firestore CMS Mutation Functions
// ============================================================================

// ============================================================================
// Immediate Public Cache Invalidation (called after Admin publish/edit/delete)
// ============================================================================

let lastVersionBumpPromise: Promise<void> | null = null;

export async function bumpPublicCatalogVersion(): Promise<void> {
  if (lastVersionBumpPromise) return lastVersionBumpPromise;
  const run = async () => {
    const nextVersion = Date.now();
    const nowIso = new Date(nextVersion).toISOString();
    setLocalPublicCatalogVersion(nextVersion);

    // 1. Clear browser public cache timestamps & IndexedDB entries
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(CMS_PUBLIC_SYNC_TS_KEY);
        localStorage.removeItem(CMS_QUESTIONS_SYNC_TS_KEY);
        localStorage.removeItem(CMS_VERSION_CHECK_TS_KEY);
      } catch {
        // Ignore storage errors
      }
      void clearAllPublicCacheEntries();
    }

    // 2. Persist new catalogVersion on publicly readable settings/platform doc (1 tiny write)
    try {
      await setDoc(
        doc(db, 'settings', 'platform'),
        { catalogVersion: nextVersion, catalogUpdatedAt: nowIso },
        { merge: true }
      );
    } catch (err) {
      console.warn('Non-blocking catalogVersion bump warning:', err);
    }

    // 3. Notify warm server cache endpoint to purge immediately (authenticated Super Admin only)
    if (typeof window !== 'undefined' && typeof fetch !== 'undefined' && auth.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken();
        if (idToken) {
          await fetch('/api/public/catalog', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'Content-Type': 'application/json',
            },
          });
        }
      } catch {
        // Non-blocking in local dev or offline environments
      }
    }
  };
  lastVersionBumpPromise = run().finally(() => {
    lastVersionBumpPromise = null;
  });
  return lastVersionBumpPromise;
}

export async function writeCategoryToFirestore(
  cat: CategoryRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(cat.id, 'cat');
  const payload = cleanForFirestore({ ...cat, id: safeId });
  try {
    await setDoc(doc(db, 'categories', safeId), payload);
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('WRITE', `categories/${safeId}`, err);
    throw err;
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(categoryId, 'cat');
  try {
    await deleteDoc(doc(db, 'categories', safeId));
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('DELETE', `categories/${safeId}`, err);
    throw err;
  }
}

export async function writeExamToFirestore(
  exam: ExamRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(exam.id, 'exam');
  const payload = cleanForFirestore({ ...exam, id: safeId });
  try {
    await setDoc(doc(db, 'exams', safeId), payload);
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('WRITE', `exams/${safeId}`, err);
    throw err;
  }
}

export async function deleteExamFromFirestore(examId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(examId, 'exam');
  try {
    await deleteDoc(doc(db, 'exams', safeId));
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('DELETE', `exams/${safeId}`, err);
    throw err;
  }
}

export async function writePaperToFirestore(
  paper: PYQPaperRecord | CBTPaperRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(paper.id, 'paper');
  const payload = cleanForFirestore({ ...paper, id: safeId });
  try {
    await setDoc(doc(db, 'papers', safeId), payload);

    // Sync slim public metadata projection (zero questions/answerKey/versions/PDF URLs)
    const combinedPublished = [...cachedPYQPapers, ...cachedCBTPapers]
      .filter((p) => p.status === 'published' && p.id !== safeId)
      .concat(paper.status === 'published' ? [paper as any] : []);
    const demoIds = selectFreeDemoPaperIdsClient(combinedPublished);
    const isFreeDemo = paper.status === 'published' && demoIds.has(safeId);
    await setDoc(
      doc(db, 'publicPaperMeta', safeId),
      cleanForFirestore(toPublicPaperMetaProjection({ ...paper, id: safeId }, isFreeDemo))
    );

    // If published and has versions, store immutable version snapshot in paperVersions
    if (
      paper.status === 'published' &&
      paper.publishedVersionNumber &&
      Array.isArray(paper.versions)
    ) {
      const activeVersion = paper.versions.find(
        (v) => v.versionNumber === paper.publishedVersionNumber
      );
      if (activeVersion) {
        const verId = sanitizeFirestoreId(
          `${safeId}_v${paper.publishedVersionNumber}`,
          'pv'
        );
        await setDoc(
          doc(db, 'paperVersions', verId),
          cleanForFirestore({
            id: verId,
            paperId: safeId,
            versionNumber: paper.publishedVersionNumber,
            status: 'published',
            snapshot: activeVersion,
            publishedAt: activeVersion.publishedAt || new Date().toISOString(),
            publishedBy: activeVersion.publishedByUid || actor.uid,
          })
        );
      }
    }
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('WRITE', `papers/${safeId}`, err);
    throw err;
  }
}

export async function deletePaperFromFirestore(paperId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(paperId, 'paper');
  try {
    await deleteDoc(doc(db, 'papers', safeId));
    try {
      await deleteDoc(doc(db, 'publicPaperMeta', safeId));
    } catch {
      // Non-fatal if projection doc didn't exist yet
    }
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('DELETE', `papers/${safeId}`, err);
    throw err;
  }
}

export async function writeQuestionToFirestore(
  question: QuestionBankRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(question.id, 'qb');
  const payload = cleanForFirestore({ ...question, id: safeId });
  try {
    await setDoc(doc(db, 'questions', safeId), payload);
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('WRITE', `questions/${safeId}`, err);
    throw err;
  }
}

export async function deleteQuestionFromFirestore(questionId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(questionId, 'qb');
  try {
    await deleteDoc(doc(db, 'questions', safeId));
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('DELETE', `questions/${safeId}`, err);
    throw err;
  }
}

export async function writeMockTestToFirestore(
  mock: MockTestRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(mock.id, 'mock');
  const payload = cleanForFirestore({ ...mock, id: safeId });
  try {
    await setDoc(doc(db, 'mockTests', safeId), payload);
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('WRITE', `mockTests/${safeId}`, err);
    throw err;
  }
}

export async function deleteMockTestFromFirestore(mockId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(mockId, 'mock');
  try {
    await deleteDoc(doc(db, 'mockTests', safeId));
    void bumpPublicCatalogVersion();
  } catch (err) {
    reportFirestoreAdminError('DELETE', `mockTests/${safeId}`, err);
    throw err;
  }
}

export async function writeSettingsToFirestore(
  settings: PlatformSettingsRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const nextVersion = Date.now();
  const payload = cleanForFirestore({
    ...settings,
    catalogVersion: nextVersion,
    catalogUpdatedAt: new Date(nextVersion).toISOString(),
  });
  try {
    await setDoc(doc(db, 'settings', 'platform'), payload);
    setLocalPublicCatalogVersion(nextVersion);
    if (typeof window !== 'undefined') {
      void clearAllPublicCacheEntries();
      if (typeof fetch !== 'undefined' && auth.currentUser) {
        auth.currentUser
          .getIdToken()
          .then((t) =>
            fetch('/api/public/catalog', {
              method: 'POST',
              headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
            })
          )
          .catch(() => {});
      }
    }
  } catch (err) {
    reportFirestoreAdminError('WRITE', 'settings/platform', err);
    throw err;
  }
}

export async function writeAuditLogToFirestore(
  log: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
): Promise<AuditLogEntry> {
  const nowMs = Date.now();
  const safeId = sanitizeFirestoreId(
    log.id || `log_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    'log'
  );
  const fullLog: AuditLogEntry = {
    ...log,
    id: safeId,
    timestamp: log.timestamp || new Date(nowMs).toISOString(),
  };

  try {
    const payload = cleanForFirestore(fullLog);
    await setDoc(doc(db, 'auditLogs', safeId), payload);
  } catch (err) {
    // Audit logs are best-effort and must never surface red admin banners or block save/publish
    console.warn(`[Firestore Audit Log Skipped] auditLogs/${safeId}:`, err);
  }

  return fullLog;
}
