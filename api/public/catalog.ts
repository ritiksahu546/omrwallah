import {
  extractBearerToken,
  firestoreBaseUrl,
  fromFirestoreDoc,
  getClientIp,
  getServerProjectConfig,
  checkRateLimit,
  verifyFirebaseIdToken,
  type FetchLike,
  type ServerProjectConfig,
} from '../_lib/firebaseServerAuth.js';
import {
  readPublicCatalogSnapshot,
  resetPublicCatalogSnapshotMemoForTests,
  sanitizePublicCatalogPayload,
  writePublicCatalogSnapshotIfNeeded,
  type PublicCatalogSnapshotOptions,
} from '../_lib/publicCatalogSnapshot.js';
import {
  getRequiredPassPlanForPaper,
  getDemoSelectionMode,
  selectFreeDemoPaperIds,
  toLockedPaperMetadata,
} from '../_lib/testPass.js';
import {
  fetchSupabaseCatalogRows,
  isSupabaseBackendEnabled,
  type SupabaseCatalogRows,
} from '../_lib/supabaseServer.js';
import testPassStatusHandler from '../_lib/testPassStatus.js';
import testPassPaperHandler from '../_lib/testPassPaper.js';
import testPassPaperPdfHandler from '../_lib/testPassPaperPdf.js';
import testPassPaperKeyHandler from '../_lib/testPassPaperKey.js';
import authBridgeHandler from '../_lib/authBridge.js';
import { createHealthHandler } from '../_lib/health.js';
import { pingSupabaseDb } from '../_lib/supabaseServer.js';

export interface VercelLikeRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  send?: (body: string) => void;
  write?: (chunk: Buffer | Uint8Array) => unknown;
  end?: (chunk?: Buffer | Uint8Array) => unknown;
  on?: (event: string, listener: (...args: any[]) => void) => unknown;
}

interface CacheEntry<T> {
  value: T;
  version: number;
  cachedAt: number;
  expiresAt: number;
  staleUntil: number;
}

export interface PublicCatalogServerOptions {
  fetchFn?: FetchLike;
  config?: ServerProjectConfig;
  nowFn?: () => number;
  catalogTtlMs?: number;
  paperTtlMs?: number;
  questionsTtlMs?: number;
  versionTtlMs?: number;
  swrWindowMs?: number;
  snapshot?: PublicCatalogSnapshotOptions;
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;
const MAX_PAPER_CACHE_ENTRIES = 250;

// Module-level shared in-memory caches (reused across warm serverless invocations)
let versionCache: CacheEntry<{ catalogVersion: number; catalogUpdatedAt: string | null }> | null = null;
let catalogCache: CacheEntry<PublicCatalogPayload> | null = null;
let questionsCache: CacheEntry<PublicQuestionsPayload> | null = null;
const paperCache = new Map<string, CacheEntry<Record<string, any> | null>>();
const examDemoIdsCache = new Map<string, CacheEntry<Set<string>>>();

let inFlightVersion: Promise<{ catalogVersion: number; catalogUpdatedAt: string | null }> | null = null;
let inFlightCatalog: Promise<PublicCatalogPayload> | null = null;
let inFlightQuestions: Promise<PublicQuestionsPayload> | null = null;
const inFlightPapers = new Map<string, Promise<Record<string, any> | null>>();

let lastKnownQuotaCooldownUntil = 0;
let forcedVersionFloor = 0;

export function resetPublicCatalogServerCacheForTests(): void {
  versionCache = null;
  catalogCache = null;
  questionsCache = null;
  paperCache.clear();
  examDemoIdsCache.clear();
  inFlightVersion = null;
  inFlightCatalog = null;
  inFlightQuestions = null;
  inFlightPapers.clear();
  lastKnownQuotaCooldownUntil = 0;
  forcedVersionFloor = 0;
  resetPublicCatalogSnapshotMemoForTests();
}

export interface PublicCatalogPayload {
  categories: Record<string, any>[];
  exams: Record<string, any>[];
  pyqPapers: Record<string, any>[];
  cbtPapers: Record<string, any>[];
  mockTests: Record<string, any>[];
  settings: Record<string, any> | null;
  catalogVersion: number;
  catalogUpdatedAt: string | null;
  generatedAt: string;
}

export interface PublicQuestionsPayload {
  questions: Record<string, any>[];
  total: number;
  catalogVersion: number;
  generatedAt: string;
}

class QuotaExhaustedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuotaExhaustedError';
  }
}

function isFirestoreQuotaResponse(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  const lower = bodyText.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('quota limit exceeded') ||
    lower.includes('free daily read units')
  );
}

function getQueryParam(req: VercelLikeRequest, key: string): string {
  if (req.query && req.query[key] !== undefined) {
    const val = req.query[key];
    return Array.isArray(val) ? String(val[0] || '') : String(val || '');
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://omrwallah.in');
      return parsed.searchParams.get(key) || '';
    } catch {
      return '';
    }
  }
  return '';
}

function parseBoundedInt(raw: string, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isValidSlugOrId(raw: string): boolean {
  return /^[a-zA-Z0-9_-]{1,160}$/.test(raw);
}

async function runPublicStructuredQuery(params: {
  config: ServerProjectConfig;
  fetchFn: FetchLike;
  collectionId: string;
  whereField?: string;
  whereValue?: string | boolean;
  extraFilters?: Array<{ field: string; value: string | boolean }>;
  selectFields?: string[];
  limitCount: number;
}): Promise<Record<string, any>[]> {
  const filters: Array<Record<string, unknown>> = [];
  if (params.whereField !== undefined && params.whereValue !== undefined) {
    filters.push({
      fieldFilter: {
        field: { fieldPath: params.whereField },
        op: 'EQUAL',
        value:
          typeof params.whereValue === 'boolean'
            ? { booleanValue: params.whereValue }
            : { stringValue: params.whereValue },
      },
    });
  }
  if (params.extraFilters) {
    for (const f of params.extraFilters) {
      filters.push({
        fieldFilter: {
          field: { fieldPath: f.field },
          op: 'EQUAL',
          value: typeof f.value === 'boolean' ? { booleanValue: f.value } : { stringValue: f.value },
        },
      });
    }
  }

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: params.collectionId }],
    limit: params.limitCount,
  };

  if (filters.length === 1) {
    structuredQuery.where = filters[0];
  } else if (filters.length > 1) {
    structuredQuery.where = {
      compositeFilter: {
        op: 'AND',
        filters,
      },
    };
  }

  if (params.selectFields && params.selectFields.length > 0) {
    structuredQuery.select = {
      fields: params.selectFields.map((fieldPath) => ({ fieldPath })),
    };
  }

  // Strictly unauthenticated REST call so Firestore security rules enforce public-only visibility.
  const url = `${firestoreBaseUrl(params.config)}/documents:runQuery`;
  const res = await params.fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (isFirestoreQuotaResponse(res.status, text)) {
      throw new QuotaExhaustedError(`Firestore quota reached while querying ${params.collectionId}`);
    }
    throw new Error(`Firestore query failed for ${params.collectionId} (${res.status}): ${text.slice(0, 180)}`);
  }

  const rows = (await res.json()) as Array<{ document?: Record<string, any> }>;
  if (!Array.isArray(rows)) return [];
  const docs: Record<string, any>[] = [];
  for (const row of rows) {
    if (row?.document) {
      const parsed = fromFirestoreDoc(row.document);
      if (!parsed.id && typeof row.document.name === 'string') {
        parsed.id = row.document.name.split('/').pop() || '';
      }
      docs.push(parsed);
    }
  }
  return docs;
}

async function getPublicDocument(
  config: ServerProjectConfig,
  fetchFn: FetchLike,
  relPath: string
): Promise<Record<string, any> | null> {
  const url = `${firestoreBaseUrl(config)}/documents/${relPath.replace(/^\/+/, '')}`;
  const res = await fetchFn(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (isFirestoreQuotaResponse(res.status, text)) {
      throw new QuotaExhaustedError(`Firestore quota reached while reading ${relPath}`);
    }
    throw new Error(`Firestore get failed for ${relPath} (${res.status}): ${text.slice(0, 180)}`);
  }
  const docJson = await res.json();
  return fromFirestoreDoc(docJson);
}

/**
 * Strips heavy question/version/key payloads after resolving published metadata
 * so list endpoints stay tiny (massive Enterprise 4 KiB read-unit + bandwidth savings).
 */
function toSlimPaperSummary(doc: Record<string, any>): Record<string, any> | null {
  if (doc.status !== 'published') return null;
  // Never surface organization-private, private, or paid/premium papers publicly
  if (doc.organizationId) return null;
  if (
    doc.isPremium === true ||
    doc.premium === true ||
    doc.isPaid === true ||
    doc.paid === true ||
    doc.private === true ||
    doc.isPrivate === true ||
    doc.visibilityMode === 'private' ||
    doc.visibilityMode === 'organization'
  ) {
    return null;
  }

  const versions = Array.isArray(doc.versions) ? doc.versions : [];
  const activeSnap =
    doc.publishedVersionNumber && versions.length > 0
      ? versions.find((v: any) => v?.versionNumber === doc.publishedVersionNumber) ||
        versions[versions.length - 1]
      : null;

  if (!activeSnap && !doc.publishedVersionNumber && doc.isFreeDemo === undefined) {
    return null;
  }

  const source = activeSnap ? { ...doc, ...activeSnap } : doc;
  const mode = getDemoSelectionMode(doc);
  const totalQuestions =
    typeof source.totalQuestions === 'number'
      ? source.totalQuestions
      : Array.isArray(source.questions)
        ? source.questions.length
        : 0;
  // Firestore fallback me bhi wahi safai jo Supabase path karta hai:
  // mojibake title repair, internal source marker strip, CTET sections
  // derivation — warna fallback serve hote hi galat title/sections wapas.
  const repairedTitle = repairMojibakeTitle(source.title) || repairMojibakeTitle(source.englishTitle);
  const repairedEnglishTitle = repairMojibakeTitle(source.englishTitle) || repairedTitle;
  // Key-only jaankari (2026-12-30): kharidne se pehle card/detail par saaf
  // label. Sirf KNOWN ho tab flag jata hai — Supabase path server-side
  // questions text se derive karke deta hai; Firestore fallback me flag
  // unknown ho to omit (galat label kabhi nahi). Full questions array
  // maujood ho (detail doc) to wahi se derive karo.
  let hasQuestionText: boolean | undefined;
  if (typeof source.hasQuestionText === 'boolean') {
    hasQuestionText = source.hasQuestionText;
  } else if (Array.isArray(source.questions) && source.questions.length > 0) {
    hasQuestionText = source.questions.some((q: any) =>
      [q?.questionEn, q?.questionHi, q?.text_en, q?.text_hi, q?.text].some(
        (value) => typeof value === 'string' && value.trim().length > 0
      )
    );
  }

  return {
    id: doc.id,
    slug: doc.slug,
    examId: doc.examId,
    examSlug: doc.examSlug,
    examName: typeof doc.examName === 'string' ? repairMojibakeTitle(doc.examName) : doc.examName,
    categoryId: doc.categoryId,
    paperType: doc.paperType,
    ...(mode ? { examMode: mode, mode } : {}),
    title: repairedTitle,
    hindiTitle: repairMojibakeTitle(source.hindiTitle),
    englishTitle: repairedEnglishTitle,
    paperCode: source.paperCode,
    year: source.year,
    examDate: source.examDate,
    shift: source.shift,
    language: source.language,
    totalQuestions,
    totalMarks: source.totalMarks,
    durationMinutes: source.durationMinutes,
    marksPerCorrect: source.marksPerCorrect,
    // Canonical sign: negativeMarks hamesha 0 ya negative (CBT display/scoring yahi samajhta hai).
    negativeMarks:
      typeof source.negativeMarks === 'number' ? -Math.abs(source.negativeMarks) : source.negativeMarks,
    optionsCount: source.optionsCount === 5 ? 5 : 4,
    optionLabels: Array.isArray(source.optionLabels)
      ? source.optionLabels
      : source.optionsCount === 5
        ? ['A', 'B', 'C', 'D', 'E']
        : ['A', 'B', 'C', 'D'],
    droppedPolicy: source.droppedPolicy,
    sections: deriveCtetSections({
      examSlug: String(doc.examSlug || ''),
      examName: typeof doc.examName === 'string' ? doc.examName : '',
      title: repairedTitle,
      slug: String(doc.slug || ''),
      totalQuestions,
      existingSections: source.sections,
      marksPerCorrect: typeof source.marksPerCorrect === 'number' ? source.marksPerCorrect : 1,
      negativeMarks:
        typeof source.negativeMarks === 'number' ? Math.abs(source.negativeMarks) : 0,
    }),
    instructions: Array.isArray(source.instructions) ? source.instructions : [],
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    ...(hasQuestionText !== undefined
      ? {
          hasQuestionText,
          contentType: hasQuestionText ? 'full' : 'key-only',
        }
      : {}),
    pdfSourceType: doc.isFreeDemo ? source.pdfSourceType : 'none',
    // Paid/locked paper ka asal PDF URL public catalog me kabhi nahi —
    // delivery entitlement check ke baad server stream se hoti hai.
    pdfUrl: doc.isFreeDemo ? source.pdfUrl : undefined,
    externalPdfUrl: doc.isFreeDemo ? source.externalPdfUrl : undefined,
    officialSourceUrl: source.officialSourceUrl,
    sourceAttribution: '',
    allowPdfDownload: source.allowPdfDownload,
    pdfFileName: source.pdfFileName,
    pdfPageCount: source.pdfPageCount,
    pdfSizeBytes: source.pdfSizeBytes,
    isDemonstration: Boolean(doc.isDemonstration),
    competitiveLocked: Boolean(doc.competitiveLocked),
    scoringMode: doc.scoringMode,
    status: 'published',
    publishedVersionNumber: doc.publishedVersionNumber,
    currentVersion: doc.currentVersion,
    canonicalPath: doc.canonicalPath,
    seoTitle: typeof doc.seoTitle === 'string' ? repairMojibakeTitle(doc.seoTitle) : doc.seoTitle,
    metaDescription: doc.metaDescription,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    __catalogSummary: true, isFreeDemo: Boolean(doc.isFreeDemo), locked: !doc.isFreeDemo, examMode: doc.examMode || doc.mode,
  };
}

function toSlimMockSummary(doc: Record<string, any>): Record<string, any> | null {
  if (doc.status !== 'published') return null;
  if (
    doc.organizationId ||
    doc.isPremium === true ||
    doc.premium === true ||
    doc.isPaid === true ||
    doc.paid === true ||
    doc.private === true ||
    doc.isPrivate === true ||
    doc.visibilityMode === 'private' ||
    doc.visibilityMode === 'organization'
  ) {
    return null;
  }
  const versions = Array.isArray(doc.versions) ? doc.versions : [];
  const activeSnap =
    doc.publishedVersionNumber && versions.length > 0
      ? versions.find((v: any) => v?.versionNumber === doc.publishedVersionNumber) ||
        versions[versions.length - 1]
      : null;

  if (!activeSnap && !doc.publishedVersionNumber && doc.isFreeDemo === undefined) {
    return null;
  }

  const source = activeSnap ? { ...doc, ...activeSnap } : doc;
  // Mock fallback par bhi wahi mojibake/source/sections safai (paper mapper jaisi).
  const repairedMockTitle =
    repairMojibakeTitle(source.title) || repairMojibakeTitle(source.englishTitle);
  const repairedMockEnglishTitle = repairMojibakeTitle(source.englishTitle) || repairedMockTitle;
  const questionCount =
    typeof source.questionCount === 'number'
      ? source.questionCount
      : Array.isArray(source.questions)
        ? source.questions.length
        : 0;

  return {
    id: doc.id,
    slug: doc.slug,
    examId: doc.examId,
    examSlug: doc.examSlug,
    examName: typeof doc.examName === 'string' ? repairMojibakeTitle(doc.examName) : doc.examName,
    categoryId: doc.categoryId,
    mockType: source.mockType || doc.mockType,
    title: repairedMockTitle,
    hindiTitle: repairMojibakeTitle(source.hindiTitle),
    englishTitle: repairedMockEnglishTitle,
    subjects: Array.isArray(source.subjects) ? source.subjects : [],
    chapters: Array.isArray(source.chapters) ? source.chapters : [],
    topics: Array.isArray(source.topics) ? source.topics : [],
    language: source.language || 'Bilingual',
    questionCount,
    totalMarks: typeof source.totalMarks === 'number' ? source.totalMarks : 0,
    durationMinutes: typeof source.durationMinutes === 'number' ? source.durationMinutes : 0,
    marksPerCorrect: typeof source.marksPerCorrect === 'number' ? source.marksPerCorrect : 1,
    negativeMarks: typeof source.negativeMarks === 'number' ? -Math.abs(source.negativeMarks) : 0,
    droppedPolicy: source.droppedPolicy,
    sections: deriveCtetSections({
      examSlug: String(doc.examSlug || ''),
      examName: typeof doc.examName === 'string' ? doc.examName : '',
      title: repairedMockTitle,
      slug: String(doc.slug || ''),
      totalQuestions: questionCount,
      existingSections: source.sections,
      marksPerCorrect: typeof source.marksPerCorrect === 'number' ? source.marksPerCorrect : 1,
      negativeMarks:
        typeof source.negativeMarks === 'number' ? Math.abs(source.negativeMarks) : 0,
    }),
    visibilityMode: source.visibilityMode,
    publishWindowStart: source.publishWindowStart,
    publishWindowEnd: source.publishWindowEnd,
    officialSourceUrl: source.officialSourceUrl,
    sourceAttribution: '',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    isDemonstration: Boolean(doc.isDemonstration),
    competitiveLocked: Boolean(doc.competitiveLocked),
    scoringMode: doc.scoringMode,
    status: 'published',
    publishedVersionNumber: doc.publishedVersionNumber,
    currentVersion: doc.currentVersion,
    seoTitle: typeof doc.seoTitle === 'string' ? repairMojibakeTitle(doc.seoTitle) : doc.seoTitle,
    metaDescription: doc.metaDescription,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    __catalogSummary: true, isFreeDemo: Boolean(doc.isFreeDemo), locked: !doc.isFreeDemo, examMode: doc.examMode || doc.mode,
  };
}

function setPaperCache(key: string, entry: CacheEntry<Record<string, any> | null>): void {
  if (paperCache.size >= MAX_PAPER_CACHE_ENTRIES && !paperCache.has(key)) {
    const oldestKey = paperCache.keys().next().value;
    if (oldestKey) paperCache.delete(oldestKey);
  }
  paperCache.set(key, entry);
}

async function verifySuperAdminBearer(
  req: VercelLikeRequest,
  config: ServerProjectConfig,
  fetchFn: FetchLike
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const token = extractBearerToken(req.headers?.authorization ?? req.headers?.Authorization);
  if (!token) {
    return { ok: false, status: 401, error: 'Authorization Bearer token required.' };
  }
  let verified;
  try {
    verified = await verifyFirebaseIdToken(token, config.projectId, {
      fetchFn,
    });
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired Firebase ID token.' };
  }
  if (!verified?.uid) {
    return { ok: false, status: 401, error: 'Invalid or expired Firebase ID token.' };
  }

  // Verify admins/{uid} directly using the caller's ID token (enforced by firestore.rules)
  const adminUrl = `${firestoreBaseUrl(config)}/documents/admins/${encodeURIComponent(verified.uid)}`;
  const adminRes = await fetchFn(adminUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!adminRes.ok) {
    const errText = await adminRes.text().catch(() => '');
    if (isFirestoreQuotaResponse(adminRes.status, errText)) {
      return {
        ok: false,
        status: 503,
        error: 'Admin verification is temporarily unavailable due to daily database quota limit.',
      };
    }
    return { ok: false, status: 403, error: 'Super Admin access required.' };
  }
  const adminData = fromFirestoreDoc(await adminRes.json().catch(() => ({})));
  if (adminData?.role !== 'super_admin' || adminData?.active !== true) {
    return { ok: false, status: 403, error: 'Active Super Admin role required.' };
  }
  return { ok: true };
}

function setSecurityHeaders(res: VercelLikeResponse, cacheControl: string): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
}

const DEFAULT_PUBLIC_PROJECT_ID = 'omrwallah';
const DEFAULT_PUBLIC_DATABASE_ID = 'ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40';

function resolvePublicProjectConfig(explicit?: ServerProjectConfig): ServerProjectConfig {
  if (explicit) return explicit;
  const base = getServerProjectConfig();
  const envProjectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '';
  const envDbId =
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    '';
  const resolvedProjectId = envProjectId || base.projectId || DEFAULT_PUBLIC_PROJECT_ID;
  // On Vercel lambdas, firebase-applet-config.json may not sit at process.cwd(), causing
  // getServerProjectConfig() to default to '(default)'. Fall back to the public non-secret DB ID
  // unless an explicit env var overrides it.
  const resolvedDatabaseId =
    envDbId ||
    (base.firestoreDatabaseId && base.firestoreDatabaseId !== '(default)'
      ? base.firestoreDatabaseId
      : DEFAULT_PUBLIC_DATABASE_ID);

  return {
    ...base,
    projectId: resolvedProjectId,
    firestoreDatabaseId: resolvedDatabaseId,
  };
}

export async function loadPublishedPaperWithDemoStatus(params: {
  kind: 'pyq' | 'cbt';
  examSlug: string;
  slug: string;
  config?: ServerProjectConfig;
  fetchFn?: FetchLike;
  nowFn?: () => number;
  paperTtlMs?: number;
  swrWindowMs?: number;
}): Promise<{
  paper: Record<string, any> | null;
  isFreeDemo: boolean;
  requiredPassPlan: 'teaching' | 'all-govt' | null;
}> {
  const fetchFn = params.fetchFn || fetch;
  const nowFn = params.nowFn || (() => Date.now());
  const config = resolvePublicProjectConfig(params.config);
  const paperTtlMs = params.paperTtlMs ?? TWELVE_HOURS_MS;
  const swrWindowMs = params.swrWindowMs ?? TWENTY_FOUR_HOURS_MS;
  const normExamSlug = params.examSlug.trim().toLowerCase();

  // Supabase mode: paper meta Firestore publicPaperMeta se nahi, Supabase
  // catalog rows se. Questions/answerKey/pdf_path yahan kabhi nahi aate —
  // question content client ko get_paper_questions RPC se milta hai.
  // Rows unavailable (config absent/khaali/error) = neeche Firestore
  // fallback, catalog wale behaviour jaisa. Flag OFF = ye branch skip.
  if (isSupabaseBackendEnabled()) {
    const supa = await loadSupabasePaperDetail(
      params.kind,
      params.examSlug,
      params.slug,
      fetchFn,
      nowFn()
    );
    if (supa.status === 'ok') {
      return {
        paper: supa.paper,
        isFreeDemo: supa.isFreeDemo,
        requiredPassPlan: supa.requiredPassPlan,
      };
    }
    if (supa.status === 'not_found') {
      return { paper: null, isFreeDemo: false, requiredPassPlan: null };
    }
  }

  const docs = await runPublicStructuredQuery({
    config,
    fetchFn,
    collectionId: 'publicPaperMeta',
    whereField: 'status',
    whereValue: 'published',
    extraFilters: [
      { field: 'examSlug', value: params.examSlug },
      { field: 'slug', value: params.slug },
    ],
    limitCount: 1,
  });
  const doc = docs[0] || null;
  if (!doc || doc.organizationId) {
    return { paper: null, isFreeDemo: false, requiredPassPlan: null };
  }

  let demoIds: Set<string>;
  const now = nowFn();
  const cachedDemo = examDemoIdsCache.get(normExamSlug);
  if (cachedDemo && now < cachedDemo.expiresAt) {
    demoIds = cachedDemo.value;
  } else if (catalogCache && now < catalogCache.staleUntil) {
    const allForExam = [...catalogCache.value.pyqPapers, ...catalogCache.value.cbtPapers].filter(
      (p) => String(p.examSlug || '').trim().toLowerCase() === normExamSlug
    );
    demoIds = selectFreeDemoPaperIds(allForExam.length > 0 ? allForExam : [doc]);
  } else {
    try {
      const examPapers = await runPublicStructuredQuery({
        config,
        fetchFn,
        collectionId: 'publicPaperMeta',
        whereField: 'status',
        whereValue: 'published',
        extraFilters: [{ field: 'examSlug', value: params.examSlug }],
        selectFields: [
          'id',
          'examId',
          'examSlug',
          'paperType',
          'mode',
          'examMode',
          'isDemonstration',
          'status',
          'organizationId','isFreeDemo','examMode','mode',
          'isPremium',
          'premium',
          'isPaid',
          'paid',
          'private',
          'isPrivate',
          'visibilityMode',
          'createdAt',
          'year',
          'slug',
          'title',
        ],
        limitCount: 200,
      });
      demoIds = selectFreeDemoPaperIds(examPapers.length > 0 ? examPapers : [doc]);
      examDemoIdsCache.set(normExamSlug, {
        value: demoIds,
        version: 0,
        cachedAt: now,
        expiresAt: now + paperTtlMs,
        staleUntil: now + swrWindowMs,
      });
    } catch {
      // Fail closed when sibling listing cannot be confirmed; selection still requires a known mode.
      demoIds = selectFreeDemoPaperIds([doc]);
    }
  }

  const isFreeDemo = demoIds.has(String(doc.id || ''));
  return {
    paper: doc,
    isFreeDemo,
    requiredPassPlan: isFreeDemo ? null : getRequiredPassPlanForPaper(doc),
  };
}

/** Mojibake repair: UTF-8 punctuation mis-decoded as cp1252 (em/en dash, apostrophe). */
function repairMojibakeTitle(value: unknown): string {
  return typeof value === 'string'
    ? value
        .replace(/\u00e2\u20ac\u201d/g, '\u2014')
        .replace(/\u00e2\u20ac\u201c/g, '\u2013')
        .replace(/\u00e2\u20ac\u2122/g, "'")
        // Internal source note public title me leak hoti thi, jaise
        // "(CIZU-1-23 key booklet 2471441)" — display se hatao, data waisa hi.
        .replace(/\s*\([^)]*\bkey booklet\b[^)]*\)/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    : '';
}

/** Internal source markers ('none' / 'hosted') are not attribution text — never render them. */
function cleanSourceAttribution(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  return lower === '' || lower === 'none' || lower === 'hosted' ? '' : trimmed;
}

/** A Hindi title with no Devanagari is a fake duplicate of the English title — drop it. */
function cleanHindiTitle(value: unknown): string {
  const repaired = repairMojibakeTitle(value);
  return /[\u0900-\u097f]/.test(repaired) ? repaired : '';
}

/**
 * CTET-only section derivation for 150-question papers whose rows carry no
 * sections. Ranges follow the standard CTET Paper 1 / Paper 2 structure;
 * any other exam (or unknown paper/elective) gets no fabricated sections.
 */
function deriveCtetSections(params: {
  examSlug: string;
  examName: string;
  title: string;
  slug: string;
  totalQuestions: number;
  existingSections: unknown;
  marksPerCorrect: number;
  negativeMarks: number;
}): Record<string, any>[] {
  if (Array.isArray(params.existingSections) && params.existingSections.length > 0) {
    return params.existingSections;
  }
  if (params.totalQuestions !== 150) return [];
  const examHaystack = `${params.examSlug} ${params.examName}`.toLowerCase();
  if (!examHaystack.includes('ctet')) return [];
  const haystack = `${params.title} ${params.slug}`.toLowerCase();
  const isPaper1 = /paper[\s_-]*1\b/.test(haystack);
  const isPaper2 = /paper[\s_-]*2\b/.test(haystack);
  if (!isPaper1 && !isPaper2) return [];
  const make = (id: string, name: string, subject: string, startQ: number, endQ: number) => ({
    id,
    name,
    subject,
    startQ,
    endQ,
    marksPerCorrect: params.marksPerCorrect,
    negativeMarks: params.negativeMarks > 0 ? -params.negativeMarks : 0,
  });
  const cdp = make(
    'ctet-sec-cdp',
    'Part I: Child Development & Pedagogy',
    'Child Development & Pedagogy',
    1,
    30
  );
  if (isPaper1) {
    return [
      cdp,
      make('ctet-sec-mathematics', 'Part II: Mathematics', 'Mathematics', 31, 60),
      make(
        'ctet-sec-evs',
        'Part III: Environmental Studies (EVS)',
        'Environmental Studies',
        61,
        90
      ),
      make('ctet-sec-language-1', 'Part IV: Language I', 'Language I', 91, 120),
      make('ctet-sec-language-2', 'Part V: Language II', 'Language II', 121, 150),
    ];
  }
  const elective = haystack.includes('social')
    ? 'Social Science'
    : haystack.includes('math')
      ? 'Mathematics & Science'
      : 'Elective Subject';
  return [
    cdp,
    make('ctet-sec-language-1', 'Part II: Language I', 'Language I', 31, 60),
    make('ctet-sec-language-2', 'Part III: Language II', 'Language II', 61, 90),
    make('ctet-sec-elective', `Part IV: ${elective}`, elective, 91, 150),
  ];
}

/**
 * Supabase import par catalogVersion apne aap badhe, isliye version data se
 * derive hota hai: latest paper updated_at (epoch-seconds) * 1000 + paper
 * count. Firestore settings/platform ka catalogVersion Supabase import se
 * bump nahi hota tha, isliye client ka stale cache (6h TTL + version check)
 * naya paper kabhi refresh nahi karta tha. Derived value hamesha purane
 * Firestore version (live = 1) se bada aur har import/update par badhne
 * wala hai; client use max() se store karta hai.
 */
function deriveSupabaseCatalogVersion(latestUpdatedAt: string | null, paperCount: number): number {
  const latestMs = latestUpdatedAt ? Date.parse(latestUpdatedAt) : NaN;
  if (!Number.isFinite(latestMs) || latestMs <= 0) return 0;
  const countPart = Math.min(Math.max(Math.floor(paperCount) || 0, 0), 999);
  // Schema bumps: +1_000_000 (2026-12-30) hasQuestionText/contentType flag;
  // +1_000_000 aur (2026-12-30) demo-flag fix + full pagination — client ka
  // purana catalog cache (galat demo, 200-truncated list, stale counts)
  // invalidate ho. +1_000_000 aur (2026-12-30) contentType derivation
  // pagination fix — galat 'key-only' label wala cached catalog invalidate
  // ho. +1_000_000 aur (2026-12-31) negativeMarks canonical sign +
  // MP TET Varg 3 duplicate exam row hatao — purana cached catalog
  // (CBT me negative 0, khali Varg 3 category) invalidate ho.
  // Constant permanent hai, version hamesha monotonic rehta hai.
  return Math.floor(latestMs / 1000) * 1000 + countPart + 4_000_000;
}

/**
 * Supabase rows -> wahi PublicCatalogPayload shape jo Firestore path deta hai
 * (Phase 2 step 6). pdf_path select hi nahi hota; locked/demo flags slim
 * summary se hi aate hain. mode='both' paper dono list (OMR + CBT) me jata hai.
 * Papers khaali hon (migration se pehle) to null — caller Firestore/snapshot
 * fallback lega, khaali catalog kabhi serve nahi hoga.
 */
function mapSupabaseCatalogRows(
  rows: SupabaseCatalogRows,
  targetVersion: number,
  nowMs: number
): PublicCatalogPayload | null {
  if (!rows.papers.length) return null;
  const examById = new Map(rows.exams.map((e) => [String(e.id), e]));
  // MP TET Varg 3 papers canonical 'mp-tet' slug par hain; alag
  // 'mptet-varg-3' exam row khali hai to use student list se hatao
  // (SEO paper URL /pyq/mp-tet/... bilkul waisa hi rahega).
  const paperCountByExamSlug = new Map<string, number>();
  for (const paper of rows.papers) {
    const slug = examById.get(String(paper.exam_id))?.slug;
    if (slug) paperCountByExamSlug.set(slug, (paperCountByExamSlug.get(slug) || 0) + 1);
  }
  const mpTetVarg3AliasActive =
    (paperCountByExamSlug.get('mp-tet') || 0) > 0 &&
    (paperCountByExamSlug.get('mptet-varg-3') || 0) === 0;
  const exams = rows.exams
    .filter((e) => !(mpTetVarg3AliasActive && e.slug === 'mptet-varg-3'))
    .map((e) => ({
    id: `exam-${e.slug}`,
    name: mpTetVarg3AliasActive && e.slug === 'mp-tet' ? 'MP TET Varg 3' : e.name_en,
    englishName: e.name_en,
    hindiName: e.name_hi || undefined,
    slug: e.slug,
    categoryId: e.category === 'teaching' ? 'cat-teaching' : 'cat-other',
    status: 'published',
    order: typeof e.sort_order === 'number' ? e.sort_order : 0,
    displayOrder: typeof e.sort_order === 'number' ? e.sort_order : 0,
    }));
  const categories = [
    { id: 'cat-teaching', name: 'Teaching Exams', slug: 'teaching', status: 'published', order: 1 },
    { id: 'cat-other', name: 'Government Exams', slug: 'government', status: 'published', order: 2 },
  ];
  const pyqPapers: Record<string, any>[] = [];
  const cbtPapers: Record<string, any>[] = [];
  let latestUpdatedAt: string | null = null;
  // null = question-text jaankari uplabdh nahi; flag omit hoga (galat
  // label nahi). Set mile to har paper full/key-only pakka derive hota hai.
  const questionTextPaperIds =
    rows.questionTextPaperIds === null
      ? null
      : new Set(rows.questionTextPaperIds.map((id) => String(id)));
  for (const paper of rows.papers) {
    const exam = examById.get(String(paper.exam_id));
    if (!exam) continue;
    if (typeof paper.updated_at === 'string' && (!latestUpdatedAt || paper.updated_at > latestUpdatedAt)) {
      latestUpdatedAt = paper.updated_at;
    }
    const marking = paper.marking && typeof paper.marking === 'object' ? paper.marking : {};
    const marksPerCorrect =
      Number(marking.marks_per_question ?? marking.correct_marks ?? marking.correct ?? marking.per_question) || 1;
    const negativeMarks = Math.abs(
      Number(marking.negative_marks ?? marking.negative ?? marking.wrong_marks ?? marking.wrong) || 0
    );
    const rawMode = String(paper.mode || 'omr').toLowerCase();
    const modes: Array<'omr' | 'cbt'> =
      rawMode === 'both' ? ['omr', 'cbt'] : rawMode === 'cbt' ? ['cbt'] : ['omr'];
    for (const mode of modes) {
      const slim = toSlimPaperSummary({
        id: String(paper.id),
        slug: paper.slug,
        examId: `exam-${exam.slug}`,
        examSlug: exam.slug,
        examName: mpTetVarg3AliasActive && exam.slug === 'mp-tet' ? 'MP TET Varg 3' : exam.name_en,
        categoryId: exam.category === 'teaching' ? 'cat-teaching' : 'cat-other',
        paperType: 'pyq',
        examMode: mode,
        mode,
        title: repairMojibakeTitle(paper.title_en),
        hindiTitle: cleanHindiTitle(paper.title_hi),
        englishTitle: repairMojibakeTitle(paper.title_en),
        year: paper.year ?? undefined,
        totalQuestions: Number(paper.question_count) || 0,
        totalMarks: (Number(paper.question_count) || 0) * marksPerCorrect,
        durationMinutes: paper.duration_minutes ?? undefined,
        marksPerCorrect,
        negativeMarks: negativeMarks ? -negativeMarks : 0,
        sections: deriveCtetSections({
          examSlug: String(exam.slug || ''),
          examName: String(exam.name_en || ''),
          title: repairMojibakeTitle(paper.title_en),
          slug: String(paper.slug || ''),
          totalQuestions: Number(paper.question_count) || 0,
          existingSections: paper.sections,
          marksPerCorrect,
          negativeMarks,
        }),
        sourceAttribution: '',
        ...(questionTextPaperIds
          ? { hasQuestionText: questionTextPaperIds.has(String(paper.id)) }
          : {}),
        // Supabase mode me source PDF intentionally public nahi hai;
        // 'none' se workspace branded-PDF card dikhata hai, khaali viewer nahi.
        pdfSourceType: 'none',
        isFreeDemo: Boolean(paper.is_demo),
        status: 'published',
        publishedVersionNumber: 1,
        createdAt: paper.created_at,
        updatedAt: paper.updated_at,
      });
      if (!slim) continue;
      if (mode === 'cbt') cbtPapers.push(slim);
      else pyqPapers.push(slim);
    }
  }
  if (!pyqPapers.length && !cbtPapers.length) return null;
  return sanitizePublicCatalogPayload({
    categories,
    exams,
    pyqPapers,
    cbtPapers,
    mockTests: [],
    settings: null,
    catalogVersion: Math.max(
      targetVersion,
      forcedVersionFloor,
      deriveSupabaseCatalogVersion(latestUpdatedAt, rows.papers.length),
      1
    ),
    catalogUpdatedAt: latestUpdatedAt,
    generatedAt: new Date(nowMs).toISOString(),
  });
}


type SupabasePaperDetailResult =
  | { status: 'unavailable' }
  | { status: 'not_found' }
  | {
      status: 'ok';
      paper: Record<string, any>;
      isFreeDemo: boolean;
      requiredPassPlan: 'teaching' | 'all-govt' | null;
    };

/**
 * Ek paper ki slim detail Supabase catalog rows se (resource=paper +
 * test-pass paper/PDF authorize dono ke liye). Sirf wahi safe summary jo
 * catalog deta hai — questions, answerKey, pdf_path kabhi nahi.
 * 'unavailable' = Supabase config absent / rows khaali / read error;
 * caller Firestore fallback lega. Rows mile par paper na mile to
 * 'not_found' (Firestore ka purana paper Supabase mode me serve nahi hoga).
 */
async function loadSupabasePaperDetail(
  kind: 'pyq' | 'cbt',
  examSlug: string,
  slug: string,
  fetchFn: FetchLike,
  nowMs: number
): Promise<SupabasePaperDetailResult> {
  if (!isSupabaseBackendEnabled()) return { status: 'unavailable' };
  try {
    const rows = await fetchSupabaseCatalogRows(fetchFn as typeof fetch);
    if (!rows) return { status: 'unavailable' };
    const payload = mapSupabaseCatalogRows(rows, 0, nowMs);
    if (!payload) return { status: 'unavailable' };
    const list = kind === 'cbt' ? payload.cbtPapers : payload.pyqPapers;
    const wantExam = examSlug.trim().toLowerCase();
    const wantSlug = slug.trim().toLowerCase();
    const paper =
      list.find(
        (item) =>
          String(item.examSlug || '').trim().toLowerCase() === wantExam &&
          String(item.slug || '').trim().toLowerCase() === wantSlug
      ) || null;
    if (!paper) return { status: 'not_found' };
    const isFreeDemo = paper.isFreeDemo === true;
    return {
      status: 'ok',
      paper,
      isFreeDemo,
      requiredPassPlan: isFreeDemo ? null : getRequiredPassPlanForPaper(paper),
    };
  } catch (err) {
    console.warn('Supabase paper detail read failed; falling back to Firestore:', err);
    return { status: 'unavailable' };
  }
}

export function createPublicCatalogHandler(options: PublicCatalogServerOptions = {}) {
  const fetchFn = options.fetchFn || fetch;
  const nowFn = options.nowFn || (() => Date.now());
  const catalogTtlMs = options.catalogTtlMs ?? SIX_HOURS_MS;
  const paperTtlMs = options.paperTtlMs ?? TWELVE_HOURS_MS;
  const questionsTtlMs = options.questionsTtlMs ?? SIX_HOURS_MS;
  const versionTtlMs = options.versionTtlMs ?? ONE_MINUTE_MS;
  const swrWindowMs = options.swrWindowMs ?? TWENTY_FOUR_HOURS_MS;
  const snapshotOpts: PublicCatalogSnapshotOptions = {
    ...(options.snapshot || {}),
    nowFn: options.snapshot?.nowFn || nowFn,
  };

  const getConfig = () => resolvePublicProjectConfig(options.config);

  const fetchVersionFresh = async (): Promise<{
    catalogVersion: number;
    catalogUpdatedAt: string | null;
  }> => {
    // Supabase mode me version Firestore settings/platform par nirbhar nahi:
    // wahi derived version jo catalog payload deta hai (latest paper
    // updated_at + count), taaki import ke baad client stale cache refresh
    // kare. versionCache ka 1-min TTL hi is read ko cache karta hai.
    // Supabase rows na milein / read fail ho to purana Firestore path.
    if (isSupabaseBackendEnabled()) {
      try {
        const rows = await fetchSupabaseCatalogRows(fetchFn as typeof fetch);
        const payload = rows ? mapSupabaseCatalogRows(rows, 0, nowFn()) : null;
        if (payload) {
          const now = nowFn();
          const version = Math.max(
            payload.catalogVersion,
            versionCache?.version || 0,
            catalogCache?.version || 0
          );
          versionCache = {
            value: { catalogVersion: version, catalogUpdatedAt: payload.catalogUpdatedAt },
            version,
            cachedAt: now,
            expiresAt: now + versionTtlMs,
            staleUntil: now + swrWindowMs,
          };
          return versionCache.value;
        }
        console.warn('Supabase catalog empty/unconfigured; version Firestore fallback.');
      } catch (err) {
        console.warn('Supabase catalog version read failed; Firestore fallback:', err);
      }
    }
    const config = getConfig();
    let doc: Record<string, any> | null = null;
    try {
      doc = await getPublicDocument(config, fetchFn, 'settings/platform');
    } catch (err) {
      // Supabase mode me catalog version Firestore par nirbhar nahi rehna chahiye
      if (!isSupabaseBackendEnabled()) throw err;
      console.warn('Catalog version Firestore read failed; Supabase mode default version:', err);
    }
    const remoteVer =
      typeof doc?.catalogVersion === 'number' && Number.isFinite(doc.catalogVersion)
        ? doc.catalogVersion
        : 0;
    const version = Math.max(remoteVer, forcedVersionFloor);
    const updatedAt =
      typeof doc?.catalogUpdatedAt === 'string' && doc.catalogUpdatedAt
        ? doc.catalogUpdatedAt
        : null;
    const now = nowFn();
    versionCache = {
      value: { catalogVersion: version, catalogUpdatedAt: updatedAt },
      version,
      cachedAt: now,
      expiresAt: now + versionTtlMs,
      staleUntil: now + swrWindowMs,
    };
    return versionCache.value;
  };

  const resolveVersion = async (): Promise<{
    value: { catalogVersion: number; catalogUpdatedAt: string | null };
    cached: boolean;
    stale: boolean;
    quotaFallback: boolean;
  }> => {
    const now = nowFn();
    if (versionCache && now < versionCache.expiresAt) {
      return { value: versionCache.value, cached: true, stale: false, quotaFallback: false };
    }
    if (versionCache && now < versionCache.staleUntil) {
      if (now < lastKnownQuotaCooldownUntil) {
        return { value: versionCache.value, cached: true, stale: true, quotaFallback: true };
      }
      if (!inFlightVersion) {
        inFlightVersion = fetchVersionFresh()
          .catch((err) => {
            if (err instanceof QuotaExhaustedError) {
              lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
            }
            return versionCache!.value;
          })
          .finally(() => {
            inFlightVersion = null;
          });
      }
      return { value: versionCache.value, cached: true, stale: true, quotaFallback: false };
    }
    if (inFlightVersion) {
      const value = await inFlightVersion;
      return { value, cached: false, stale: false, quotaFallback: false };
    }
    inFlightVersion = fetchVersionFresh().finally(() => {
      inFlightVersion = null;
    });
    try {
      const value = await inFlightVersion;
      return { value, cached: false, stale: false, quotaFallback: false };
    } catch (err) {
      if (err instanceof QuotaExhaustedError) {
        lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
      }
      if (versionCache) {
        return {
          value: versionCache.value,
          cached: true,
          stale: true,
          quotaFallback: err instanceof QuotaExhaustedError,
        };
      }
      throw err;
    }
  };

  const fetchCatalogFresh = async (targetVersion: number): Promise<PublicCatalogPayload> => {
    if (isSupabaseBackendEnabled()) {
      try {
        const rows = await fetchSupabaseCatalogRows(fetchFn as typeof fetch);
        const payload = rows ? mapSupabaseCatalogRows(rows, targetVersion, nowFn()) : null;
        if (payload) {
          const now = nowFn();
          catalogCache = {
            value: payload,
            version: payload.catalogVersion,
            cachedAt: now,
            expiresAt: now + catalogTtlMs,
            staleUntil: now + swrWindowMs,
          };
          versionCache = {
            value: { catalogVersion: payload.catalogVersion, catalogUpdatedAt: payload.catalogUpdatedAt },
            version: payload.catalogVersion,
            cachedAt: now,
            expiresAt: now + versionTtlMs,
            staleUntil: now + swrWindowMs,
          };
          await writePublicCatalogSnapshotIfNeeded(payload, snapshotOpts);
          return payload;
        }
        console.warn('Supabase catalog empty/unconfigured; falling back to Firestore/snapshot.');
      } catch (err) {
        console.warn('Supabase catalog read failed; falling back to Firestore/snapshot:', err);
      }
    }
    const config = getConfig();
    const [categories, exams, papersRaw, mocksRaw, settingsDoc] = await Promise.all([
      runPublicStructuredQuery({
        config,
        fetchFn,
        collectionId: 'categories',
        whereField: 'status',
        whereValue: 'published',
        selectFields: [
          'id',
          'name',
          'hindiName',
          'slug',
          'description',
          'icon',
          'color',
          'order',
          'displayOrder',
          'seoTitle',
          'metaDescription',
          'status',
          'createdAt',
          'updatedAt',
        ],
        limitCount: 50,
      }),
      runPublicStructuredQuery({
        config,
        fetchFn,
        collectionId: 'exams',
        whereField: 'status',
        whereValue: 'published',
        selectFields: [
          'id',
          'name',
          'englishName',
          'hindiName',
          'shortName',
          'slug',
          'categoryId',
          'description',
          'status',
          'order',
          'displayOrder',
          'icon',
          'featuredImage',
          'badge',
          'tags',
          'supportedModes',
          'subjects',
          'defaultDurationMinutes',
          'defaultMarkingCorrect',
          'defaultMarkingWrong',
          'totalQuestions',
          'seoTitle',
          'metaDescription',
          'createdAt',
          'updatedAt',
        ],
        limitCount: 100,
      }),
      runPublicStructuredQuery({
        config,
        fetchFn,
        collectionId: 'publicPaperMeta',
        whereField: 'status',
        whereValue: 'published',
        selectFields: [
          'id',
          'slug',
          'examId',
          'examSlug',
          'examName',
          'categoryId',
          'paperType',
          'mode',
          'examMode',
          'title',
          'hindiTitle',
          'englishTitle',
          'paperCode',
          'year',
          'examDate',
          'shift',
          'language',
          'totalQuestions',
          'totalMarks',
          'durationMinutes',
          'marksPerCorrect',
          'negativeMarks',
          'optionsCount',
          'optionLabels',
          'droppedPolicy',
          'sections',
          'tags',
          'pdfSourceType',
          'pdfUrl',
          'externalPdfUrl',
          'officialSourceUrl',
          'sourceAttribution',
          'allowPdfDownload',
          'pdfFileName',
          'pdfPageCount',
          'pdfSizeBytes',
          'isDemonstration',
          'competitiveLocked',
          'scoringMode',
          'organizationId','isFreeDemo','examMode','mode',
          'isPremium',
          'premium',
          'isPaid',
          'paid',
          'private',
          'isPrivate',
          'visibilityMode',
          'status',
          'publishedVersionNumber',
          'currentVersion',
          'canonicalPath',
          'seoTitle',
          'metaDescription',
          'createdAt',
          'updatedAt',
        ],
        limitCount: 200,
      }),
      runPublicStructuredQuery({
        config,
        fetchFn,
        collectionId: 'mockTests',
        whereField: 'status',
        whereValue: 'published',
        selectFields: [
          'id',
          'slug',
          'examId',
          'examSlug',
          'examName',
          'categoryId',
          'mockType',
          'title',
          'hindiTitle',
          'englishTitle',
          'subjects',
          'chapters',
          'topics',
          'language',
          'questionCount',
          'totalMarks',
          'durationMinutes',
          'marksPerCorrect',
          'negativeMarks',
          'droppedPolicy',
          'sections',
          'visibilityMode',
          'publishWindowStart',
          'publishWindowEnd',
          'officialSourceUrl',
          'sourceAttribution',
          'tags',
          'isDemonstration',
          'competitiveLocked',
          'scoringMode',
          'organizationId','isFreeDemo','examMode','mode',
          'isPremium',
          'premium',
          'isPaid',
          'paid',
          'private',
          'isPrivate',
          'status',
          'publishedVersionNumber',
          'currentVersion',
          'seoTitle',
          'metaDescription',
          'createdAt',
          'updatedAt',
        ],
        limitCount: 100,
      }),
      getPublicDocument(config, fetchFn, 'settings/platform'),
    ]);

    const pyqPapers: Record<string, any>[] = [];
    const cbtPapers: Record<string, any>[] = [];
    for (const p of papersRaw) {
      const isCbt = getDemoSelectionMode(p) === 'cbt';
      const slim = toSlimPaperSummary(p);
      if (!slim) continue;
      if (isCbt) cbtPapers.push(slim);
      else pyqPapers.push(slim);
    }

    const mockTests: Record<string, any>[] = [];
    for (const m of mocksRaw) {
      const slim = toSlimMockSummary(m);
      if (slim) mockTests.push(slim);
    }

    const remoteVer =
      typeof settingsDoc?.catalogVersion === 'number' && Number.isFinite(settingsDoc.catalogVersion)
        ? settingsDoc.catalogVersion
        : 0;
    const effectiveVersion = Math.max(targetVersion, remoteVer, forcedVersionFloor);
    const updatedAt =
      typeof settingsDoc?.catalogUpdatedAt === 'string' ? settingsDoc.catalogUpdatedAt : null;

    const payload: PublicCatalogPayload = sanitizePublicCatalogPayload({
      categories,
      exams,
      pyqPapers,
      cbtPapers,
      mockTests,
      settings: settingsDoc,
      catalogVersion: effectiveVersion,
      catalogUpdatedAt: updatedAt,
      generatedAt: new Date(nowFn()).toISOString(),
    });

    const now = nowFn();
    catalogCache = {
      value: payload,
      version: effectiveVersion,
      cachedAt: now,
      expiresAt: now + catalogTtlMs,
      staleUntil: now + swrWindowMs,
    };
    versionCache = {
      value: { catalogVersion: effectiveVersion, catalogUpdatedAt: updatedAt },
      version: effectiveVersion,
      cachedAt: now,
      expiresAt: now + versionTtlMs,
      staleUntil: now + swrWindowMs,
    };
    // Throttled private permanent snapshot update; never throws or fails the user request.
    await writePublicCatalogSnapshotIfNeeded(payload, snapshotOpts);
    return payload;
  };

  const fetchPaperFresh = async (
    kind: 'pyq' | 'cbt' | 'mock',
    examSlug: string,
    slug: string,
    version: number
  ): Promise<Record<string, any> | null> => {
    const config = getConfig();
    const collectionId = kind === 'mock' ? 'mockTests' : 'publicPaperMeta';
    const docs = await runPublicStructuredQuery({
      config,
      fetchFn,
      collectionId,
      whereField: 'status',
      whereValue: 'published',
      extraFilters: [
        { field: 'examSlug', value: examSlug },
        { field: 'slug', value: slug },
      ],
      limitCount: 1,
    });
    let doc = docs[0] || null;
    if (doc && kind !== 'mock' && doc.organizationId) {
      return null;
    }
    if (doc && kind !== 'mock' && doc.isFreeDemo) { const full = await getPublicDocument(config, fetchFn, 'papers/' + doc.id); if (full) doc = { ...doc, ...full }; }
    const cacheKey = `${kind}:${examSlug}:${slug}`;
    const now = nowFn();
    setPaperCache(cacheKey, {
      value: doc,
      version,
      cachedAt: now,
      expiresAt: now + paperTtlMs,
      staleUntil: now + swrWindowMs,
    });
    return doc;
  };

  const fetchQuestionsFresh = async (version: number): Promise<PublicQuestionsPayload> => {
    const config = getConfig();
    const allDocs = await runPublicStructuredQuery({
      config,
      fetchFn,
      collectionId: 'questions',
      whereField: 'status',
      whereValue: 'published',
      limitCount: 250,
    });
    const docs = allDocs.filter((doc) => doc.competitiveLocked !== true);
    const payload: PublicQuestionsPayload = {
      questions: docs,
      total: docs.length,
      catalogVersion: version,
      generatedAt: new Date(nowFn()).toISOString(),
    };
    const now = nowFn();
    questionsCache = {
      value: payload,
      version,
      cachedAt: now,
      expiresAt: now + questionsTtlMs,
      staleUntil: now + swrWindowMs,
    };
    return payload;
  };

  const healthHandler = createHealthHandler({
    pingDb: () => pingSupabaseDb(fetchFn),
    checkRateLimit,
    getClientIp,
    now: nowFn,
  });

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
    // Health check (catalog function par dispatch, nayi function nahi).
    if (getQueryParam(req, '__health') || (req.url && new URL(req.url, 'https://omrwallah.in').pathname === '/api/health')) {
      return healthHandler({ ...req, headers: req.headers || {} }, res);
    }
    // Firebase -> Supabase session bridge (test-pass jaisa hi catalog
    // function par rewrite, alag serverless function nahi badhta).
    if (getQueryParam(req, '__authBridge') || (req.url && new URL(req.url, 'https://omrwallah.in').pathname === '/api/auth/bridge')) {
      return authBridgeHandler({ ...req, headers: req.headers || {} }, res);
    }
    let testPassAction = getQueryParam(req, '__testPass');
    if (!testPassAction && req.url) {
      const pathname = new URL(req.url, 'https://omrwallah.in').pathname;
      if (pathname === '/api/test-pass/status') testPassAction = 'status';
      if (pathname === '/api/test-pass/paper') testPassAction = 'paper';
      if (pathname === '/api/test-pass/paper-pdf') testPassAction = 'paper-pdf';
      if (pathname === '/api/test-pass/paper-key') testPassAction = 'paper-key';
    }
    if (testPassAction) {
      const testPassReq = { ...req, headers: req.headers || {} };
      if (testPassAction === 'status') {
        return testPassStatusHandler(testPassReq, res);
      }
      if (testPassAction === 'paper') {
        return testPassPaperHandler(testPassReq, res);
      }
      if (testPassAction === 'paper-pdf') {
        return testPassPaperPdfHandler(testPassReq, res);
      }
      if (testPassAction === 'paper-key') {
        return testPassPaperKeyHandler(testPassReq, res);
      }
    }

    const method = String(req.method || 'GET').toUpperCase();

    // Admin-authenticated immediate cache invalidation endpoint
    if (method === 'POST') {
      const ip = getClientIp(req.headers || {});
      const rl = checkRateLimit(`catalog-invalidate:${ip}`, 30, 60_000, nowFn());
      if (!rl.allowed) {
        setSecurityHeaders(res, 'no-store');
        return res.status(429).json({ ok: false, error: 'Too many invalidation requests.' });
      }
      try {
        const config = getConfig();
        const authCheck = await verifySuperAdminBearer(req, config, fetchFn);
        if (!authCheck.ok) {
          setSecurityHeaders(res, 'no-store');
          return res.status(authCheck.status || 403).json({ ok: false, error: authCheck.error });
        }
        const nextVersion = nowFn();
        forcedVersionFloor = Math.max(forcedVersionFloor + 1, nextVersion);
        versionCache = null;
        catalogCache = null;
        questionsCache = null;
        paperCache.clear();
        examDemoIdsCache.clear();
        lastKnownQuotaCooldownUntil = 0;

        setSecurityHeaders(res, 'no-store');
        return res.status(200).json({
          ok: true,
          invalidated: true,
          catalogVersion: forcedVersionFloor,
        });
      } catch (err) {
        setSecurityHeaders(res, 'no-store');
        return res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Cache invalidation failed.',
        });
      }
    }

    if (method !== 'GET') {
      setSecurityHeaders(res, 'no-store');
      return res.status(405).json({ ok: false, error: 'Method not allowed.' });
    }

    const resource = getQueryParam(req, 'resource') || 'catalog';
    const requestedVersion = Number(getQueryParam(req, 'v') || 0);
    const hasExplicitVersion = Number.isFinite(requestedVersion) && requestedVersion > 0;
    const now = nowFn();

    try {
      // 1. Lightweight catalog version endpoint (1 tiny doc read cached 60s on server + CDN)
      if (resource === 'version') {
        try {
          const result = await resolveVersion();
          setSecurityHeaders(
            res,
            result.quotaFallback
              ? 'public, max-age=15, s-maxage=30, stale-while-revalidate=300'
              : 'public, max-age=120, s-maxage=300, stale-while-revalidate=600'
          );
          return res.status(200).json({
            ok: true,
            ...result.value,
            cached: result.cached,
            stale: result.stale,
            quotaFallback: result.quotaFallback,
          });
        } catch (err) {
          if (err instanceof QuotaExhaustedError) {
            lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
            const snap = await readPublicCatalogSnapshot(snapshotOpts);
            if (snap) {
              setSecurityHeaders(res, 'public, max-age=15, s-maxage=30, stale-while-revalidate=300');
              res.setHeader('X-OMRWallah-Catalog-Source', 'snapshot-stale');
              res.setHeader('X-OMRWallah-Snapshot-At', snap.snapshotAt);
              return res.status(200).json({
                ok: true,
                catalogVersion: snap.catalogVersion,
                catalogUpdatedAt: snap.payload.catalogUpdatedAt,
                cached: true,
                stale: true,
                quotaFallback: true,
                snapshotFallback: true,
                snapshotAt: snap.snapshotAt,
              });
            }
            setSecurityHeaders(res, 'public, max-age=15, s-maxage=30');
            return res.status(503).json({
              ok: false,
              quotaExceeded: true,
              error: 'Public catalog version temporarily unavailable due to daily database quota limit.',
            });
          }
          throw err;
        }
      }

      // 2. Public slim catalog endpoint (categories, exams, slim paper/mock summaries, settings)
      if (resource === 'catalog') {
        const limitParam = parseBoundedInt(getQueryParam(req, 'limit'), 500, 1, 500);
        const offsetParam = parseBoundedInt(getQueryParam(req, 'offset'), 0, 0, 1000);
        const sliceCatalog = (payload: PublicCatalogPayload) => ({
          ...payload,
          pyqPapers: payload.pyqPapers.slice(offsetParam, offsetParam + limitParam),
          cbtPapers: payload.cbtPapers.slice(offsetParam, offsetParam + limitParam),
          mockTests: payload.mockTests.slice(offsetParam, offsetParam + limitParam),
          pagination: {
            limit: limitParam,
            offset: offsetParam,
            totalPyq: payload.pyqPapers.length,
            totalCbt: payload.cbtPapers.length,
            totalMocks: payload.mockTests.length,
          },
        });

        const versionMatches = !hasExplicitVersion || (catalogCache && catalogCache.version >= requestedVersion);
        if (catalogCache && versionMatches && now < catalogCache.expiresAt) {
          setSecurityHeaders(res, 'public, max-age=300, s-maxage=21600, stale-while-revalidate=86400');
          return res.status(200).json({
            ok: true,
            ...sliceCatalog(catalogCache.value),
            cached: true,
            stale: false,
            quotaFallback: false,
          });
        }

        // SWR: return stale cache immediately and refresh in background (unless version explicitly bumped)
        if (catalogCache && versionMatches && now < catalogCache.staleUntil) {
          if (now >= lastKnownQuotaCooldownUntil && !inFlightCatalog) {
            inFlightCatalog = fetchCatalogFresh(catalogCache.version)
              .catch((err) => {
                if (err instanceof QuotaExhaustedError) {
                  lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
                }
                return catalogCache!.value;
              })
              .finally(() => {
                inFlightCatalog = null;
              });
          }
          setSecurityHeaders(res, 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
          return res.status(200).json({
            ok: true,
            ...sliceCatalog(catalogCache.value),
            cached: true,
            stale: true,
            quotaFallback: now < lastKnownQuotaCooldownUntil,
          });
        }

        if (now < lastKnownQuotaCooldownUntil) {
          if (catalogCache) {
            setSecurityHeaders(res, 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
            return res.status(200).json({
              ok: true,
              ...sliceCatalog(catalogCache.value),
              cached: true,
              stale: true,
              quotaFallback: true,
            });
          }
          const snap = await readPublicCatalogSnapshot(snapshotOpts);
          if (snap) {
            setSecurityHeaders(res, 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
            res.setHeader('X-OMRWallah-Catalog-Source', 'snapshot-stale');
            res.setHeader('X-OMRWallah-Snapshot-At', snap.snapshotAt);
            return res.status(200).json({
              ok: true,
              ...sliceCatalog(snap.payload),
              cached: true,
              stale: true,
              quotaFallback: true,
              snapshotFallback: true,
              snapshotAt: snap.snapshotAt,
            });
          }
        }

        if (!inFlightCatalog) {
          inFlightCatalog = fetchCatalogFresh(hasExplicitVersion ? requestedVersion : 0).finally(
            () => {
              inFlightCatalog = null;
            }
          );
        }
        try {
          const fresh = await inFlightCatalog;
          setSecurityHeaders(res, 'public, max-age=300, s-maxage=21600, stale-while-revalidate=86400');
          return res.status(200).json({
            ok: true,
            ...sliceCatalog(fresh),
            cached: false,
            stale: false,
            quotaFallback: false,
          });
        } catch (err) {
          if (err instanceof QuotaExhaustedError) {
            lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
          }
          if (catalogCache) {
            setSecurityHeaders(res, 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
            return res.status(200).json({
              ok: true,
              ...sliceCatalog(catalogCache.value),
              cached: true,
              stale: true,
              quotaFallback: err instanceof QuotaExhaustedError,
            });
          }
          if (err instanceof QuotaExhaustedError || isSupabaseBackendEnabled()) {
            const snap = await readPublicCatalogSnapshot(snapshotOpts);
            if (snap) {
              setSecurityHeaders(res, 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
              res.setHeader('X-OMRWallah-Catalog-Source', 'snapshot-stale');
              res.setHeader('X-OMRWallah-Snapshot-At', snap.snapshotAt);
              return res.status(200).json({
                ok: true,
                ...sliceCatalog(snap.payload),
                cached: true,
                stale: true,
                quotaFallback: err instanceof QuotaExhaustedError,
                snapshotFallback: true,
                snapshotAt: snap.snapshotAt,
              });
            }
          }
          setSecurityHeaders(res, 'no-store');
          return res.status(err instanceof QuotaExhaustedError ? 503 : 500).json({
            ok: false,
            quotaExceeded: err instanceof QuotaExhaustedError,
            error:
              err instanceof QuotaExhaustedError
                ? 'Public catalog is temporarily unavailable due to daily database quota limit.'
                : 'Failed to load public catalog.',
          });
        }
      }

      // 3. Single full paper detail endpoint (cached individually in memory & CDN)
      if (resource === 'paper') {
        const rawKind = getQueryParam(req, 'kind');
        const kind: 'pyq' | 'cbt' | 'mock' =
          rawKind === 'cbt' ? 'cbt' : rawKind === 'mock' ? 'mock' : 'pyq';
        const examSlug = getQueryParam(req, 'examSlug').trim();
        const slug = getQueryParam(req, 'slug').trim();

        if (!isValidSlugOrId(examSlug) || !isValidSlugOrId(slug)) {
          setSecurityHeaders(res, 'no-store');
          return res.status(400).json({ ok: false, error: 'Invalid examSlug or paper slug.' });
        }

        // Supabase mode: paper detail Firestore se nahi. Demo par slim
        // summary, paid par locked metadata hi milega; questions client
        // get_paper_questions RPC se leta hai (pass check RPC ke andar).
        // Mock unchanged. Rows unavailable = neeche purana Firestore flow.
        if (kind !== 'mock' && isSupabaseBackendEnabled()) {
          const supa = await loadSupabasePaperDetail(kind, examSlug, slug, fetchFn, now);
          if (supa.status === 'not_found') {
            setSecurityHeaders(res, 'public, max-age=60, s-maxage=120');
            return res.status(404).json({
              ok: false,
              kind,
              paper: null,
              catalogVersion: hasExplicitVersion ? requestedVersion : 0,
              cached: false,
              stale: false,
              quotaFallback: false,
            });
          }
          if (supa.status === 'ok') {
            if (!supa.isFreeDemo) {
              setSecurityHeaders(res, 'private, no-store, max-age=0');
              return res.status(403).json({
                ok: false,
                locked: true,
                code: 'TEST_PASS_REQUIRED',
                kind,
                requiredPassPlan: supa.requiredPassPlan,
                paper: toLockedPaperMetadata(supa.paper, kind === 'cbt'),
                catalogVersion: hasExplicitVersion ? requestedVersion : 0,
              });
            }
            setSecurityHeaders(res, 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
            return res.status(200).json({
              ok: true,
              kind,
              paper: {
                ...supa.paper,
                isFreeDemo: true,
                locked: false,
                accessTier: 'free_demo',
                requiredPassPlan: null,
              },
              catalogVersion: hasExplicitVersion ? requestedVersion : 0,
              cached: false,
              stale: false,
              quotaFallback: false,
            });
          }
        }

        const resolveIsFreeDemoForPaper = async (paperDoc: Record<string, any>): Promise<boolean> => {
          if (kind === 'mock') return true;
          const normExamSlug = examSlug.toLowerCase();
          const paperId = String(paperDoc.id || '');
          const tNow = nowFn();
          const cachedDemo = examDemoIdsCache.get(normExamSlug);
          if (cachedDemo && tNow < cachedDemo.expiresAt) {
            return cachedDemo.value.has(paperId);
          }
          if (catalogCache && tNow < catalogCache.staleUntil) {
            const allForExam = [...catalogCache.value.pyqPapers, ...catalogCache.value.cbtPapers].filter(
              (p) => String(p.examSlug || '').trim().toLowerCase() === normExamSlug
            );
            if (allForExam.length > 0) {
              const ids = selectFreeDemoPaperIds(allForExam);
              return ids.has(paperId);
            }
          }
          try {
            const config = getConfig();
            const examPapers = await runPublicStructuredQuery({
              config,
              fetchFn,
              collectionId: 'publicPaperMeta',
              whereField: 'status',
              whereValue: 'published',
              extraFilters: [{ field: 'examSlug', value: examSlug }],
              selectFields: [
                'id',
                'examId',
                'examSlug',
                'paperType',
                'mode',
                'examMode',
                'isDemonstration',
                'status',
                'organizationId','isFreeDemo','examMode','mode',
                'isPremium',
                'premium',
                'isPaid',
                'paid',
                'private',
                'isPrivate',
                'visibilityMode',
                'createdAt',
                'year',
                'slug',
                'title',
              ],
              limitCount: 200,
            });
            const ids = selectFreeDemoPaperIds(examPapers.length > 0 ? examPapers : [paperDoc]);
            examDemoIdsCache.set(normExamSlug, {
              value: ids,
              version: hasExplicitVersion ? requestedVersion : 0,
              cachedAt: tNow,
              expiresAt: tNow + paperTtlMs,
              staleUntil: tNow + swrWindowMs,
            });
            return ids.has(paperId);
          } catch {
            // Fail closed if siblings cannot be listed; mode must still be explicit.
            return selectFreeDemoPaperIds([paperDoc]).has(paperId);
          }
        };

        const sendPaperResponse = async (
          paperDoc: Record<string, any> | null,
          meta: { version: number; cached: boolean; stale: boolean; quotaFallback: boolean; cacheHeader: string }
        ) => {
          if (!paperDoc) {
            setSecurityHeaders(res, meta.cached ? 'public, max-age=60, s-maxage=300' : 'public, max-age=60, s-maxage=120');
            return res.status(404).json({
              ok: false,
              kind,
              paper: null,
              catalogVersion: meta.version,
              cached: meta.cached,
              stale: meta.stale,
              quotaFallback: meta.quotaFallback,
            });
          }

          if (kind !== 'mock') {
            const isFreeDemo = await resolveIsFreeDemoForPaper(paperDoc);
            if (!isFreeDemo) {
              const requiredPassPlan = getRequiredPassPlanForPaper(paperDoc);
              setSecurityHeaders(res, 'private, no-store, max-age=0');
              return res.status(403).json({
                ok: false,
                locked: true,
                code: 'TEST_PASS_REQUIRED',
                kind,
                requiredPassPlan,
                paper: toLockedPaperMetadata(paperDoc, kind === 'cbt'),
                catalogVersion: meta.version,
              });
            }
          }

          setSecurityHeaders(res, meta.cacheHeader);
          return res.status(200).json({
            ok: true,
            kind,
            paper:
              kind === 'mock'
                ? paperDoc
                : { ...paperDoc, isFreeDemo: true, locked: false, accessTier: 'free_demo', requiredPassPlan: null },
            catalogVersion: meta.version,
            cached: meta.cached,
            stale: meta.stale,
            quotaFallback: meta.quotaFallback,
          });
        };

    const cacheKey = `${kind}:${examSlug}:${slug}`;
        const existing = paperCache.get(cacheKey) || null;
        const versionMatches = !hasExplicitVersion || (existing && existing.version >= requestedVersion);

        if (existing && versionMatches && now < existing.expiresAt) {
          return sendPaperResponse(existing.value, {
            version: existing.version,
            cached: true,
            stale: false,
            quotaFallback: false,
            cacheHeader: 'public, max-age=300, s-maxage=43200, stale-while-revalidate=86400',
          });
        }

        if (existing && versionMatches && now < existing.staleUntil) {
          if (now >= lastKnownQuotaCooldownUntil && !inFlightPapers.has(cacheKey)) {
            const p = fetchPaperFresh(kind, examSlug, slug, existing.version)
              .catch((err) => {
                if (err instanceof QuotaExhaustedError) {
                  lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
                }
                return existing.value;
              })
              .finally(() => {
                inFlightPapers.delete(cacheKey);
              });
            inFlightPapers.set(cacheKey, p);
          }
          return sendPaperResponse(existing.value, {
            version: existing.version,
            cached: true,
            stale: true,
            quotaFallback: now < lastKnownQuotaCooldownUntil,
            cacheHeader: 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
          });
        }

        if (now < lastKnownQuotaCooldownUntil && existing) {
          return sendPaperResponse(existing.value, {
            version: existing.version,
            cached: true,
            stale: true,
            quotaFallback: true,
            cacheHeader: 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400',
          });
        }

        let pending = inFlightPapers.get(cacheKey);
        if (!pending) {
          pending = fetchPaperFresh(kind, examSlug, slug, hasExplicitVersion ? requestedVersion : 0).finally(
            () => {
              inFlightPapers.delete(cacheKey);
            }
          );
          inFlightPapers.set(cacheKey, pending);
        }

        try {
          const paper = await pending;
          return sendPaperResponse(paper, {
            version: hasExplicitVersion ? requestedVersion : 0,
            cached: false,
            stale: false,
            quotaFallback: false,
            cacheHeader: 'public, max-age=300, s-maxage=43200, stale-while-revalidate=86400',
          });
        } catch (err) {
          if (err instanceof QuotaExhaustedError) {
            lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
          }
          if (existing) {
            return sendPaperResponse(existing.value, {
              version: existing.version,
              cached: true,
              stale: true,
              quotaFallback: err instanceof QuotaExhaustedError,
              cacheHeader: 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400',
            });
          }
          setSecurityHeaders(res, 'no-store');
          return res.status(err instanceof QuotaExhaustedError ? 503 : 500).json({
            ok: false,
            quotaExceeded: err instanceof QuotaExhaustedError,
            error:
              err instanceof QuotaExhaustedError
                ? 'Paper temporarily unavailable due to database quota limit.'
                : 'Failed to load paper.',
          });
        }
      }

      // 4. Lazy public Question Bank endpoint (for Custom Mock Builder & Daily Practice)
      if (resource === 'questions') {
        const limitParam = parseBoundedInt(getQueryParam(req, 'limit'), 250, 1, 250);
        const offsetParam = parseBoundedInt(getQueryParam(req, 'offset'), 0, 0, 2000);
        const sliceQuestions = (payload: PublicQuestionsPayload) => ({
          questions: payload.questions.slice(offsetParam, offsetParam + limitParam),
          total: payload.total,
          limit: limitParam,
          offset: offsetParam,
          catalogVersion: payload.catalogVersion,
          generatedAt: payload.generatedAt,
        });

        const versionMatches =
          !hasExplicitVersion || (questionsCache && questionsCache.version >= requestedVersion);
        if (questionsCache && versionMatches && now < questionsCache.expiresAt) {
          setSecurityHeaders(res, 'public, max-age=300, s-maxage=21600, stale-while-revalidate=86400');
          return res.status(200).json({
            ok: true,
            ...sliceQuestions(questionsCache.value),
            cached: true,
            stale: false,
            quotaFallback: false,
          });
        }

        if (questionsCache && versionMatches && now < questionsCache.staleUntil) {
          if (now >= lastKnownQuotaCooldownUntil && !inFlightQuestions) {
            inFlightQuestions = fetchQuestionsFresh(questionsCache.version)
              .catch((err) => {
                if (err instanceof QuotaExhaustedError) {
                  lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
                }
                return questionsCache!.value;
              })
              .finally(() => {
                inFlightQuestions = null;
              });
          }
          setSecurityHeaders(res, 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
          return res.status(200).json({
            ok: true,
            ...sliceQuestions(questionsCache.value),
            cached: true,
            stale: true,
            quotaFallback: now < lastKnownQuotaCooldownUntil,
          });
        }

        if (!inFlightQuestions) {
          inFlightQuestions = fetchQuestionsFresh(hasExplicitVersion ? requestedVersion : 0).finally(
            () => {
              inFlightQuestions = null;
            }
          );
        }

        try {
          const fresh = await inFlightQuestions;
          setSecurityHeaders(res, 'public, max-age=300, s-maxage=21600, stale-while-revalidate=86400');
          return res.status(200).json({
            ok: true,
            ...sliceQuestions(fresh),
            cached: false,
            stale: false,
            quotaFallback: false,
          });
        } catch (err) {
          if (err instanceof QuotaExhaustedError) {
            lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
          }
          if (questionsCache) {
            setSecurityHeaders(res, 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
            return res.status(200).json({
              ok: true,
              ...sliceQuestions(questionsCache.value),
              cached: true,
              stale: true,
              quotaFallback: err instanceof QuotaExhaustedError,
            });
          }
          setSecurityHeaders(res, 'no-store');
          return res.status(err instanceof QuotaExhaustedError ? 503 : 500).json({
            ok: false,
            quotaExceeded: err instanceof QuotaExhaustedError,
            error:
              err instanceof QuotaExhaustedError
                ? 'Question bank temporarily unavailable due to database quota limit.'
                : 'Failed to load published questions.',
          });
        }
      }

      setSecurityHeaders(res, 'no-store');
      return res.status(400).json({ ok: false, error: `Unknown resource: ${resource}` });
    } catch (err) {
      if (err instanceof QuotaExhaustedError) {
        lastKnownQuotaCooldownUntil = nowFn() + 10 * 60 * 1000;
        setSecurityHeaders(res, 'public, max-age=15, s-maxage=30');
        return res.status(503).json({
          ok: false,
          quotaExceeded: true,
          error: 'Public catalog is temporarily unavailable due to daily database quota limit.',
        });
      }
      setSecurityHeaders(res, 'no-store');
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error.',
      });
    }
  };
}

export default createPublicCatalogHandler();
