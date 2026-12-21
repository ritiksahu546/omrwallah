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

export function sanitizeMockRecords(mocks: MockTestRecord[]): MockTestRecord[] {
  return mocks.map((m) => {
    if (
      m.id === DEMO_FULL_LENGTH_MOCK_RECORD.id ||
      m.slug === DEMO_FULL_LENGTH_MOCK_RECORD.slug ||
      (m.isDemonstration && m.title?.includes('Full-Length'))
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

// In-Memory Read Cache initialized with localStorage / bundled demo seeds
let cachedCategories: CategoryRecord[] = readStorage<CategoryRecord[]>(
  CMS_STORAGE_KEYS.categories,
  SEED_CATEGORIES
);
let cachedExams: ExamRecord[] = readStorage<ExamRecord[]>(
  CMS_STORAGE_KEYS.exams,
  SEED_EXAMS
);
let cachedPYQPapers: PYQPaperRecord[] = readStorage<PYQPaperRecord[]>(
  CMS_STORAGE_KEYS.pyqPapers,
  [DEMO_CTET_PAPER_RECORD]
);
let cachedCBTPapers: CBTPaperRecord[] = readStorage<CBTPaperRecord[]>(
  CMS_STORAGE_KEYS.cbtPapers,
  [DEMO_SSC_CBT_PAPER_RECORD]
);
let cachedQuestions: QuestionBankRecord[] = readStorage<QuestionBankRecord[]>(
  CMS_STORAGE_KEYS.questions,
  DEMO_SSC_QUESTION_BANK_SEED
);
let cachedMockTests: MockTestRecord[] = sanitizeMockRecords(
  readStorage<MockTestRecord[]>(CMS_STORAGE_KEYS.mockTests, [DEMO_FULL_LENGTH_MOCK_RECORD])
);
let cachedSettings: PlatformSettingsRecord = readStorage<PlatformSettingsRecord>(
  CMS_STORAGE_KEYS.settings,
  DEFAULT_PLATFORM_SETTINGS
);
let cachedAuditLogs: AuditLogEntry[] = readStorage<AuditLogEntry[]>(
  CMS_STORAGE_KEYS.auditLogs,
  []
);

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
  cachedCategories = categories;
  writeStorage(CMS_STORAGE_KEYS.categories, categories);
  notifyCMSListeners();
}

export function deduplicateExamsBySlug(exams: ExamRecord[]): ExamRecord[] {
  const seen = new Map<string, ExamRecord>();
  for (const e of exams) {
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
  const deduped = deduplicateExamsBySlug(exams);
  cachedExams = deduped;
  writeStorage(CMS_STORAGE_KEYS.exams, deduped);
  notifyCMSListeners();
}

export function setCachedPYQPapers(papers: PYQPaperRecord[]): void {
  cachedPYQPapers = papers;
  writeStorage(CMS_STORAGE_KEYS.pyqPapers, papers);
  notifyCMSListeners();
}

export function setCachedCBTPapers(papers: CBTPaperRecord[]): void {
  cachedCBTPapers = papers;
  writeStorage(CMS_STORAGE_KEYS.cbtPapers, papers);
  notifyCMSListeners();
}

export function setCachedQuestions(questions: QuestionBankRecord[]): void {
  cachedQuestions = questions;
  writeStorage(CMS_STORAGE_KEYS.questions, questions);
  notifyCMSListeners();
}

export function setCachedMockTests(mockTests: MockTestRecord[]): void {
  const sanitized = sanitizeMockRecords(mockTests);
  cachedMockTests = sanitized;
  writeStorage(CMS_STORAGE_KEYS.mockTests, sanitized);
  notifyCMSListeners();
}

export function setCachedSettings(settings: PlatformSettingsRecord): void {
  cachedSettings = settings;
  writeStorage(CMS_STORAGE_KEYS.settings, settings);
  notifyCMSListeners();
}

export function setCachedAuditLogs(logs: AuditLogEntry[]): void {
  cachedAuditLogs = logs;
  writeStorage(CMS_STORAGE_KEYS.auditLogs, logs);
  notifyCMSListeners();
}

// ============================================================================
// Firestore Fetchers (Public & Super Admin)
// ============================================================================

const CMS_PUBLIC_SYNC_TS_KEY = 'omrwallah_cms_public_last_sync_v1';
const CMS_QUESTIONS_SYNC_TS_KEY = 'omrwallah_cms_questions_last_sync_v1';
const CMS_PUBLIC_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours safe client cache TTL for public published CMS metadata (Spark Free Plan optimization)
let inFlightPublicFetch: Promise<void> | null = null;
let inFlightQuestionsFetch: Promise<void> | null = null;

function isBrowserPublicCacheFresh(tsKey = CMS_PUBLIC_SYNC_TS_KEY, requiredKey: string = CMS_STORAGE_KEYS.pyqPapers): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false;
  try {
    const rawTs = localStorage.getItem(tsKey);
    if (!rawTs) return false;
    const lastSync = Number(rawTs);
    if (!Number.isFinite(lastSync)) return false;
    const hasData = Boolean(localStorage.getItem(requiredKey));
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

/**
 * Lazily fetches published standalone Question Bank records ONLY when needed
 * (e.g. Custom Mock Builder or Daily Practice) instead of on every public landing page visit.
 */
export async function fetchPublishedQuestionsFromFirestore(options?: {
  force?: boolean;
}): Promise<void> {
  if (isFirestoreQuotaCooldownActive()) return;
  if (
    !options?.force &&
    typeof window !== 'undefined' &&
    isBrowserPublicCacheFresh(CMS_QUESTIONS_SYNC_TS_KEY, CMS_STORAGE_KEYS.questions)
  ) {
    return;
  }
  if (inFlightQuestionsFetch && !options?.force) {
    return inFlightQuestionsFetch;
  }

  const run = async () => {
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
      }
      recordBrowserPublicSyncTime(CMS_QUESTIONS_SYNC_TS_KEY);
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'questions');
      if (isQuotaExceededError(e)) {
        markFirestoreQuotaExceeded();
      }
    }
  };

  inFlightQuestionsFetch = run().finally(() => {
    inFlightQuestionsFetch = null;
  });
  return inFlightQuestionsFetch;
}

/**
 * Fetches published public CMS records from Firestore for public visitors.
 * Strictly caches ONLY published public metadata (never private student data).
 * Uses a 30-minute browser TTL cache, bounded queries (limit), lazy question-bank loading,
 * in-flight deduplication, and immediate quota-exceeded short-circuiting.
 */
export async function fetchPublishedCMSFromFirestore(options?: {
  force?: boolean;
  sitemapOnly?: boolean;
  includeQuestions?: boolean;
}): Promise<void> {
  if (isFirestoreQuotaCooldownActive()) return;
  if (!options?.force && typeof window !== 'undefined' && isBrowserPublicCacheFresh()) {
    return;
  }
  if (inFlightPublicFetch && !options?.force) {
    return inFlightPublicFetch;
  }

  const run = async () => {
    let fetchedAnyLive = false;
    const sitemapOnly = Boolean(options?.sitemapOnly);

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

      // 3. Papers (PYQ and CBT)
      try {
        const q = query(collection(db, 'papers'), where('status', '==', 'published'), limit(200));
        const snap = await getDocs(q);
        fetchedAnyLive = true;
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

        if (!pyqList.some((p) => p.id === DEMO_CTET_PAPER_RECORD.id || p.slug === DEMO_CTET_PAPER_RECORD.slug)) {
          pyqList.push(DEMO_CTET_PAPER_RECORD);
        }
        setCachedPYQPapers(pyqList);

        if (!cbtList.some((p) => p.id === DEMO_SSC_CBT_PAPER_RECORD.id || p.slug === DEMO_SSC_CBT_PAPER_RECORD.slug)) {
          cbtList.push(DEMO_SSC_CBT_PAPER_RECORD);
        }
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

  // 1. Categories
  try {
    const catSnap = await getDocs(collection(db, 'categories'));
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

  // 2. Exams
  try {
    const examSnap = await getDocs(collection(db, 'exams'));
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
        cleanForFirestore(DEMO_CTET_PAPER_RECORD)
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
        cleanForFirestore(DEMO_SSC_CBT_PAPER_RECORD)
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

  // 5. Questions (24 SSC bilingual demo questions)
  try {
    const qSnap = await getDocs(collection(db, 'questions'));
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

export async function runCMSRescueSync(actor: {
  uid: string;
  email: string;
}): Promise<RescueSyncResult> {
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

  // Refresh in-memory cache from Firestore
  try {
    await fetchAllCMSFromFirestoreForAdmin();
  } catch (refreshErr) {
    const msg = `Post-sync cache refresh failed: ${refreshErr instanceof Error ? refreshErr.message : String(refreshErr)}`;
    reportFirestoreAdminError('GET', 'cms_cache', refreshErr);
    errors.push(msg);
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

export async function writeCategoryToFirestore(
  cat: CategoryRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeFirestoreId(cat.id, 'cat');
  const payload = cleanForFirestore({ ...cat, id: safeId });
  try {
    await setDoc(doc(db, 'categories', safeId), payload);
  } catch (err) {
    reportFirestoreAdminError('WRITE', `categories/${safeId}`, err);
    throw err;
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(categoryId, 'cat');
  try {
    await deleteDoc(doc(db, 'categories', safeId));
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
  } catch (err) {
    reportFirestoreAdminError('WRITE', `exams/${safeId}`, err);
    throw err;
  }
}

export async function deleteExamFromFirestore(examId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(examId, 'exam');
  try {
    await deleteDoc(doc(db, 'exams', safeId));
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
  } catch (err) {
    reportFirestoreAdminError('WRITE', `papers/${safeId}`, err);
    throw err;
  }
}

export async function deletePaperFromFirestore(paperId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(paperId, 'paper');
  try {
    await deleteDoc(doc(db, 'papers', safeId));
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
  } catch (err) {
    reportFirestoreAdminError('WRITE', `questions/${safeId}`, err);
    throw err;
  }
}

export async function deleteQuestionFromFirestore(questionId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(questionId, 'qb');
  try {
    await deleteDoc(doc(db, 'questions', safeId));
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
  } catch (err) {
    reportFirestoreAdminError('WRITE', `mockTests/${safeId}`, err);
    throw err;
  }
}

export async function deleteMockTestFromFirestore(mockId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(mockId, 'mock');
  try {
    await deleteDoc(doc(db, 'mockTests', safeId));
  } catch (err) {
    reportFirestoreAdminError('DELETE', `mockTests/${safeId}`, err);
    throw err;
  }
}

export async function writeSettingsToFirestore(
  settings: PlatformSettingsRecord,
  actor: { uid: string; email: string }
): Promise<void> {
  const payload = cleanForFirestore(settings);
  try {
    await setDoc(doc(db, 'settings', 'platform'), payload);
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
