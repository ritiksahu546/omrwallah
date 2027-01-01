import {
  DecodedFirebaseIdToken,
  FetchLike,
  ServerProjectConfig,
  extractBearerToken,
  firestoreRequest,
  fromFirestoreDoc,
  verifyFirebaseIdToken,
} from './firebaseServerAuth.js';
import {
  RazorpayConfigResult,
  TEST_PASS_PLANS,
  TestPassPlanId,
  addCalendarMonthsUtc,
  buildRazorpayBasicAuthHeader,
  getRazorpayConfig,
  getTestPassPlan,
  getTestPassPlanByAmountPaise,
  isValidHexSignature,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  verifyRazorpayPaymentSignature,
} from './razorpay.js';
import {
  FetchSupabaseTestPassEntitlementsResult,
  SupabaseTestPassEntitlementRow,
  ensurePlayTesterEntitlement,
  fetchSupabaseTestPassEntitlements,
  isSupabaseBackendEnabled,
  isSupabaseServerConfigured,
  verifySupabaseAccessToken,
} from './supabaseServer.js';
import { isPlayTesterEmail } from './testerAccess.js';

export { addCalendarMonthsUtc };

export const TEST_PASS_DURATION_MONTHS = 6;

export const TEACHING_CATEGORY_IDS = new Set<string>(['cat-teaching']);

export const NON_TEACHING_CATEGORY_IDS = new Set<string>([
  'cat-ssc',
  'cat-railway',
  'cat-medical-engineering',
  'cat-state-government',
  'cat-other',
  'cat-banking',
  'cat-police',
  'cat-upsc',
  'cat-mppsc',
  'cat-neet-jee',
  'cat-defence',
]);

/**
 * Fallback allowlist used ONLY when a paper document lacks a recognized categoryId.
 * Never matches loose substrings like "state" or "exam".
 */
export const TEACHING_EXAM_SLUGS = new Set<string>([
  'ctet',
  'uptet',
  'mp-tet',
  'mptet',
  'mptet-varg-1',
  'mptet-varg-2',
  'mptet-varg-3',
  'reet',
  'bpsc-tre',
  'htet',
  'btet',
  'stet',
  'super-tet',
  'kvs',
  'nvs',
  'dsssb-prt',
  'dsssb-tgt',
]);

/**
 * Strict expiry check: access is valid strictly before the expiry instant (`nowMs < expiresAtMs`).
 */
export function isTestPassActiveAt(expiresAtIso: unknown, nowMs: number): boolean {
  if (typeof expiresAtIso !== 'string' || !expiresAtIso.trim()) return false;
  const expiresAtMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresAtMs)) return false;
  return nowMs < expiresAtMs;
}

export interface PaperClassificationInput {
  id?: unknown;
  examId?: unknown;
  examSlug?: unknown;
  categoryId?: unknown;
}

function normalizeSlug(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function normalizeExamIdToSlug(raw: unknown): string {
  const id = normalizeSlug(raw);
  if (!id) return '';
  return id.startsWith('exam-') ? id.slice(5) : id;
}

/**
 * Single authoritative teaching vs non-teaching classifier for Test Pass isolation.
 * Primary source: `categoryId === 'cat-teaching'` (from seedCatalog.ts / Firestore categories).
 * Fallback (only when categoryId is missing/unrecognized): exact `TEACHING_EXAM_SLUGS` allowlist.
 */
export function isTeachingPaper(paper: PaperClassificationInput | null | undefined): boolean {
  if (!paper) return false;
  const cat = normalizeSlug(paper.categoryId);
  if (TEACHING_CATEGORY_IDS.has(cat)) return true;
  if (NON_TEACHING_CATEGORY_IDS.has(cat)) return false;

  const slug = normalizeSlug(paper.examSlug);
  if (slug && TEACHING_EXAM_SLUGS.has(slug)) return true;

  const examIdSlug = normalizeExamIdToSlug(paper.examId);
  if (examIdSlug && TEACHING_EXAM_SLUGS.has(examIdSlug)) return true;

  return false;
}

export function getRequiredPassPlanForPaper(paper: PaperClassificationInput | null | undefined): TestPassPlanId {
  return isTeachingPaper(paper) ? 'teaching' : 'all-govt';
}

export function doesPlanCoverPaper(
  planId: TestPassPlanId | null | undefined,
  paper: PaperClassificationInput | null | undefined
): boolean {
  if (!planId || !paper) return false;
  if (planId === 'all-govt') return true;
  if (planId === 'teaching') return isTeachingPaper(paper);
  return false;
}

export interface DemoSelectionCandidate {
  id?: unknown;
  examId?: unknown;
  examSlug?: unknown;
  examMode?: unknown;
  mode?: unknown;
  paperType?: unknown;
  isDemonstration?: unknown;
  isFreeDemo?: unknown;
  is_demo?: unknown;
  status?: unknown;
  organizationId?: unknown;
  isPremium?: unknown;
  premium?: unknown;
  isPaid?: unknown;
  paid?: unknown;
  private?: unknown;
  isPrivate?: unknown;
  visibilityMode?: unknown;
  createdAt?: unknown;
  year?: unknown;
  slug?: unknown;
  title?: unknown;
  englishTitle?: unknown;
  title_en?: unknown;
}

export type DemoSelectionMode = 'omr' | 'cbt';

/**
 * Only explicit, unambiguous mode metadata may qualify a paper for a free demo.
 * `paperType` describes paper kind (PYQ/mock/demonstration), not exam mode.
 */
export function getDemoSelectionMode(paper: DemoSelectionCandidate): DemoSelectionMode | null {
  const readMode = (value: unknown): DemoSelectionMode | null | undefined => {
    if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
      return null;
    }
    if (typeof value !== 'string') return undefined;
    const mode = value.trim().toLowerCase();
    return mode === 'omr' || mode === 'cbt' ? mode : undefined;
  };

  const examMode = readMode(paper.examMode);
  const mode = readMode(paper.mode);
  if (examMode === undefined || mode === undefined) return null;
  if (examMode && mode && examMode !== mode) return null;
  return examMode || mode;
}

export function isEligiblePublicCatalogPaper(doc: Record<string, any> | null | undefined): boolean {
  if (!doc || typeof doc !== 'object') return false;
  if (typeof doc.id !== 'string' || !doc.id.trim()) return false;
  if (doc.status !== undefined && doc.status !== 'published') return false;
  if (doc.organizationId) return false;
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
    return false;
  }
  return true;
}

function getExamGroupKey(paper: DemoSelectionCandidate): string {
  const slug = normalizeSlug(paper.examSlug);
  if (slug) return slug;
  const examId = normalizeSlug(paper.examId);
  if (examId) return examId;
  return '';
}

function parseSortableCreatedAt(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

function parseSortableYear(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
}

function isExplicitDemo(paper: DemoSelectionCandidate): boolean {
  // Import/DB demo flag (Supabase is_demo -> catalog isFreeDemo) hi asal
  // demo hai; use ignore karke oldest paper demo ban raha tha (2026-12-30 bug).
  // isDemonstration/paperType='demonstration' yahan nahi: wo sample paper hai,
  // asal paper hote hue sample demo nahi banna chahiye (CTET OMR bug, 30 Dec).
  return paper.isFreeDemo === true || paper.is_demo === true;
}

/** Sample/demonstration paper — asal PYQ nahi. */
function isSamplePaper(paper: DemoSelectionCandidate): boolean {
  if (paper.isDemonstration === true || paper.paperType === 'demonstration') return true;
  const haystack = [paper.slug, paper.title, paper.englishTitle, paper.title_en]
    .filter((v): v is string => typeof v === 'string')
    .join(' ')
    .toLowerCase();
  return /\b(sample|demonstration)\b/.test(haystack);
}

function compareDemoCandidates(
  a: DemoSelectionCandidate,
  b: DemoSelectionCandidate
): number {
  const aExplicitDemo = isExplicitDemo(a);
  const bExplicitDemo = isExplicitDemo(b);
  if (aExplicitDemo !== bExplicitDemo) return aExplicitDemo ? -1 : 1;

  // Flagged ho ya na ho, demo latest asal paper: pehle latest year,
  // fir latest createdAt, fir id ascending (deterministic).
  const aYear = parseSortableYear(a.year);
  const bYear = parseSortableYear(b.year);
  const aYearVal = aYear === Number.POSITIVE_INFINITY ? -Infinity : aYear;
  const bYearVal = bYear === Number.POSITIVE_INFINITY ? -Infinity : bYear;
  if (aYearVal !== bYearVal) return bYearVal - aYearVal;
  const aCreated = parseSortableCreatedAt(a.createdAt);
  const bCreated = parseSortableCreatedAt(b.createdAt);
  const aCreatedVal = aCreated === Number.POSITIVE_INFINITY ? -Infinity : aCreated;
  const bCreatedVal = bCreated === Number.POSITIVE_INFINITY ? -Infinity : bCreated;
  if (aCreatedVal !== bCreatedVal) return bCreatedVal - aCreatedVal;
  const aId = typeof a.id === 'string' ? a.id : '';
  const bId = typeof b.id === 'string' ? b.id : '';
  if (aId < bId) return -1;
  if (aId > bId) return 1;
  return 0;
}

/**
 * Deterministic 1-free-demo-paper-per-exam-and-mode selector.
 * Rules (independent of pass ownership, request headers, or current time):
 *  1. Group eligible published PYQ+CBT papers by normalized examSlug || examId and explicit mode.
 *  2. Within each exam+mode group, choose EXACTLY 1 paper:
 *     - Sample/demonstration paper tabhi demo jab group me asal paper hi na ho.
 *     - Prefer explicit demo-flagged papers (`isFreeDemo/is_demo === true`);
 *       multiple flagged hon to latest `year` wala.
 *     - Koi flagged na ho to latest `year`, fir latest `createdAt` wala asal paper.
 *     - Finally lexicographical `id` ascending tie-breaker.
 *  3. Papers with missing or conflicting mode metadata are not eligible for a free demo.
 */
export function selectFreeDemoPaperIds(papers: DemoSelectionCandidate[]): Set<string> {
  const groups = new Map<string, DemoSelectionCandidate[]>();
  for (const paper of papers) {
    if (!isEligiblePublicCatalogPaper(paper as Record<string, any>)) continue;
    const examKey = getExamGroupKey(paper);
    const mode = getDemoSelectionMode(paper);
    if (!examKey || !mode) continue;
    const key = `${examKey}\u0000${mode}`;
    const arr = groups.get(key);
    if (arr) arr.push(paper);
    else groups.set(key, [paper]);
  }

  const demoIds = new Set<string>();
  for (const candidates of groups.values()) {
    if (candidates.length === 0) continue;
    // Asal paper hai to sample kabhi demo nahi; sample tabhi jab group me
    // sirf sample hi ho (jaise SSC CGL CBT, jahan asal paper abhi nahi hai).
    const realCandidates = candidates.filter((c) => !isSamplePaper(c));
    const pool = realCandidates.length > 0 ? realCandidates : candidates;
    pool.sort(compareDemoCandidates);
    const winnerId = typeof pool[0]?.id === 'string' ? pool[0].id.trim() : '';
    if (winnerId) demoIds.add(winnerId);
  }
  return demoIds;
}

export function applyTestPassAccessFlagsToSlimPaper(
  summary: Record<string, any>,
  isFreeDemo: boolean
): Record<string, any> {
  const requiredPassPlan = getRequiredPassPlanForPaper(summary);
  if (isFreeDemo) {
    return {
      ...summary,
      isFreeDemo: true,
      locked: false,
      accessTier: 'free_demo',
      requiredPassPlan: null,
    };
  }

  const redacted = { ...summary };
  delete redacted.pdfUrl;
  delete redacted.externalPdfUrl;
  delete redacted.pdfFileName;
  delete redacted.pdfSizeBytes;
  return {
    ...redacted,
    allowPdfDownload: false,
    isFreeDemo: false,
    locked: true,
    accessTier: 'pass',
    requiredPassPlan,
  };
}

/**
 * Returns metadata-only payload when an unentitled caller requests a locked paper.
 * Strictly omits questions, versions, answerKey, and PDF URLs/filenames.
 */
export function toLockedPaperMetadata(
  doc: Record<string, any>,
  isCbt: boolean
): Record<string, any> {
  const versions = Array.isArray(doc.versions) ? doc.versions : [];
  const activeSnap =
    doc.publishedVersionNumber && versions.length > 0
      ? versions.find((v: any) => v?.versionNumber === doc.publishedVersionNumber) ||
        versions[versions.length - 1]
      : null;
  const source = activeSnap ? { ...doc, ...activeSnap } : doc;
  const totalQuestions =
    typeof source.totalQuestions === 'number'
      ? source.totalQuestions
      : Array.isArray(source.questions)
        ? source.questions.length
        : 0;
  const requiredPassPlan = getRequiredPassPlanForPaper(doc);

  return {
    id: doc.id,
    slug: doc.slug,
    examId: doc.examId,
    examSlug: doc.examSlug,
    examName: doc.examName,
    categoryId: doc.categoryId,
    paperType: doc.paperType,
    examMode: isCbt ? 'cbt' : 'omr',
    mode: isCbt ? 'cbt' : 'omr',
    title: source.title,
    hindiTitle: source.hindiTitle,
    englishTitle: source.englishTitle,
    paperCode: source.paperCode,
    year: source.year,
    examDate: source.examDate,
    shift: source.shift,
    language: source.language,
    totalQuestions,
    totalMarks: source.totalMarks,
    durationMinutes: source.durationMinutes,
    marksPerCorrect: source.marksPerCorrect,
    negativeMarks: source.negativeMarks,
    optionsCount: source.optionsCount === 5 ? 5 : 4,
    optionLabels: Array.isArray(source.optionLabels)
      ? source.optionLabels
      : source.optionsCount === 5
        ? ['A', 'B', 'C', 'D', 'E']
        : ['A', 'B', 'C', 'D'],
    droppedPolicy: source.droppedPolicy,
    sections: Array.isArray(source.sections) ? source.sections : [],
    instructions: Array.isArray(source.instructions) ? source.instructions : [],
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    officialSourceUrl: source.officialSourceUrl,
    sourceAttribution: typeof source.sourceAttribution === 'string' ? source.sourceAttribution : '',
    allowPdfDownload: false,
    isDemonstration: Boolean(doc.isDemonstration),
    competitiveLocked: Boolean(doc.competitiveLocked),
    scoringMode: doc.scoringMode,
    status: 'published',
    publishedVersionNumber: doc.publishedVersionNumber,
    currentVersion: doc.currentVersion,
    canonicalPath: doc.canonicalPath,
    seoTitle: doc.seoTitle,
    metaDescription: doc.metaDescription,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    isFreeDemo: false,
    locked: true,
    accessTier: 'pass',
    requiredPassPlan,
    __catalogSummary: true,
  };
}

export interface TestPassEntitlement {
  orderId: string;
  paymentId: string;
  planId: TestPassPlanId;
  planName: string;
  userId: string | null;
  grantedAt: string;
  expiresAt: string;
  status: 'active';
}

export interface ExpiredTestPassInfo {
  orderId: string;
  paymentId: string;
  planId: TestPassPlanId;
  planName: string;
  grantedAt: string;
  expiresAt: string;
}

export type TestPassAuthResult =
  | { ok: true; hasActivePass: true; entitlement: TestPassEntitlement; authMethod: 'firebase_token' | 'supabase_token' | 'hmac_proof' | 'order_payment_recovery' }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      expiredPass?: ExpiredTestPassInfo;
    };

export interface TestPassAuthBody {
  orderId?: unknown;
  paymentId?: unknown;
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
}

export function isTestPassRecoveryRequest(body: TestPassAuthBody | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false;
  const hasSig = typeof body.razorpay_signature === 'string' && body.razorpay_signature.trim().length > 0;
  if (hasSig) return false;
  const hasOrderId = typeof body.orderId === 'string' && body.orderId.trim().length > 0;
  const hasPaymentId = typeof body.paymentId === 'string' && body.paymentId.trim().length > 0;
  return hasPaymentId; // Payment ID akela kaafi hai (Order ID optional)
}

function readOptionalNoteString(notes: unknown, key: string): string | null {
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) return null;
  const val = (notes as Record<string, unknown>)[key];
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

function pickBestPass(
  passes: Array<{ ent: TestPassEntitlement; active: boolean }>
): { active: TestPassEntitlement | null; latestExpired: ExpiredTestPassInfo | null } {
  const activePasses = passes.filter((p) => p.active).map((p) => p.ent);
  if (activePasses.length > 0) {
    activePasses.sort((a, b) => {
      if (a.planId !== b.planId) {
        return a.planId === 'all-govt' ? -1 : 1;
      }
      return Date.parse(b.expiresAt) - Date.parse(a.expiresAt);
    });
    return { active: activePasses[0], latestExpired: null };
  }

  const expiredPasses = passes.filter((p) => !p.active).map((p) => p.ent);
  if (expiredPasses.length > 0) {
    expiredPasses.sort((a, b) => Date.parse(b.expiresAt) - Date.parse(a.expiresAt));
    const latest = expiredPasses[0];
    return {
      active: null,
      latestExpired: {
        orderId: latest.orderId,
        paymentId: latest.paymentId,
        planId: latest.planId,
        planName: latest.planName,
        grantedAt: latest.grantedAt,
        expiresAt: latest.expiresAt,
      },
    };
  }

  return { active: null, latestExpired: null };
}

function normalizeFirestoreTestPassDoc(
  doc: Record<string, any>
): { ent: TestPassEntitlement; ok: true } | { ok: false; revoked: boolean } {
  const productFamily =
    typeof doc.productFamily === 'string' ? doc.productFamily.trim().toLowerCase() : '';
  if (productFamily !== 'test-pass') return { ok: false, revoked: false };

  const status = typeof doc.status === 'string' ? doc.status.trim().toLowerCase() : '';
  const isRevoked =
    status === 'refunded' ||
    status === 'partially_refunded' ||
    status === 'revoked' ||
    status === 'cancelled' ||
    status === 'canceled' ||
    status === 'disputed' ||
    status === 'chargeback' ||
    status === 'failed';
  if (isRevoked) return { ok: false, revoked: true };
  if (status && status !== 'active' && status !== 'paid' && status !== 'captured') {
    return { ok: false, revoked: false };
  }

  const plan = getTestPassPlan(doc.planId);
  if (!plan) return { ok: false, revoked: false };

  const orderId = typeof doc.orderId === 'string' ? doc.orderId.trim() : typeof doc.id === 'string' ? doc.id.trim() : '';
  const paymentId = typeof doc.paymentId === 'string' ? doc.paymentId.trim() : '';
  const grantedAt = typeof doc.grantedAt === 'string' && doc.grantedAt.trim() ? doc.grantedAt.trim() : '';
  if (!orderId || !paymentId || !grantedAt) return { ok: false, revoked: false };

  const expiresAt =
    typeof doc.expiresAt === 'string' && doc.expiresAt.trim()
      ? doc.expiresAt.trim()
      : addCalendarMonthsUtc(grantedAt, TEST_PASS_DURATION_MONTHS);

  return {
    ok: true,
    ent: {
      orderId,
      paymentId,
      planId: plan.planId,
      planName: typeof doc.planName === 'string' && doc.planName ? doc.planName : plan.name,
      userId: typeof doc.userId === 'string' && doc.userId.trim() ? doc.userId.trim() : null,
      grantedAt,
      expiresAt,
      status: 'active',
    },
  };
}

async function fetchRazorpayJson(
  url: string,
  authHeader: string,
  fetchFn: FetchLike
): Promise<{ ok: true; data: Record<string, any> } | { ok: false; status: number }> {
  const res = await fetchFn(url, {
    method: 'GET',
    headers: { Authorization: authHeader },
  });
  if (!res.ok) return { ok: false, status: res.status };
  const data = (await res.json().catch(() => null)) as Record<string, any> | null;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, status: 502 };
  }
  return { ok: true, data };
}

async function crossCheckFirestoreTestPassRecord(params: {
  config: ServerProjectConfig;
  accessToken: string;
  orderId: string;
  paymentId: string;
  planId: TestPassPlanId;
  amountPaise: number;
  verifiedUid: string | null;
  fetchFn: FetchLike;
}): Promise<
  | { state: 'ok'; userId: string | null; grantedAt?: string; expiresAt?: string }
  | { state: 'not_found' }
  | { state: 'denied'; code: string; error: string }
  | { state: 'error' }
> {
  const paths = [
    `documents/plannerEntitlements/${encodeURIComponent(params.orderId)}`,
    `documents/plannerOrders/${encodeURIComponent(params.orderId)}`,
  ];

  let matchedUserId: string | null = null;
  let matchedGrantedAt: string | undefined;
  let matchedExpiresAt: string | undefined;
  let sawAnyDoc = false;

  for (const relPath of paths) {
    let res: Response;
    try {
      res = await firestoreRequest(
        params.config,
        params.accessToken,
        relPath,
        { method: 'GET' },
        params.fetchFn
      );
    } catch {
      return { state: 'error' };
    }

    if (res.status === 404) continue;
    if (!res.ok) return { state: 'error' };

    sawAnyDoc = true;
    const doc = fromFirestoreDoc(await res.json());

    if (typeof doc.productFamily === 'string' && doc.productFamily.trim().toLowerCase() !== 'test-pass') {
      return {
        state: 'denied',
        code: 'PRODUCT_MISMATCH',
        error: 'Yeh order Test Pass product ka nahi hai.',
      };
    }

    const status = typeof doc.status === 'string' ? doc.status.trim().toLowerCase() : '';
    const isEntDoc = relPath.startsWith('documents/plannerEntitlements/');
    const isActiveOrPaid = status === 'active' || status === 'paid' || status === 'captured';
    const isRevoked =
      status === 'refunded' ||
      status === 'partially_refunded' ||
      status === 'revoked' ||
      status === 'cancelled' ||
      status === 'canceled' ||
      status === 'disputed' ||
      status === 'chargeback' ||
      status === 'failed';
    if (isRevoked || (isEntDoc && status && !isActiveOrPaid)) {
      return {
        state: 'denied',
        code: 'ORDER_NOT_ACTIVE',
        error: 'Yeh Test Pass order ab active nahi hai (refund ya cancel ho chuka ho sakta hai).',
      };
    }

    if (typeof doc.paymentId === 'string' && doc.paymentId.trim() && doc.paymentId.trim() !== params.paymentId) {
      return {
        state: 'denied',
        code: 'PAYMENT_PROOF_MISMATCH',
        error: 'Payment ID is order ke record se match nahi hua.',
      };
    }

    if (doc.planId !== undefined && doc.planId !== null && doc.planId !== '') {
      const docPlan = getTestPassPlan(doc.planId);
      if (!docPlan || docPlan.planId !== params.planId) {
        return {
          state: 'denied',
          code: 'PLAN_ACCESS_DENIED',
          error: 'Order ka plan record payment se match nahi karta.',
        };
      }
    }

    const docAmount = Number(doc.amountPaise);
    if (Number.isFinite(docAmount) && docAmount > 0 && docAmount !== params.amountPaise) {
      return {
        state: 'denied',
        code: 'PAYMENT_AMOUNT_MISMATCH',
        error: 'Order ka amount record payment se match nahi karta.',
      };
    }

    if (typeof doc.userId === 'string' && doc.userId.trim()) {
      const docUid = doc.userId.trim();
      if (!params.verifiedUid || docUid !== params.verifiedUid) {
        return {
          state: 'denied',
          code: 'ORDER_OWNERSHIP_MISMATCH',
          error: 'Yeh Test Pass order ek signed-in account se juda hai. Kripya usi account se sign in karein.',
        };
      }
      matchedUserId = docUid;
    }

    if (isEntDoc && typeof doc.grantedAt === 'string' && doc.grantedAt.trim()) {
      matchedGrantedAt = doc.grantedAt.trim();
      matchedExpiresAt =
        typeof doc.expiresAt === 'string' && doc.expiresAt.trim()
          ? doc.expiresAt.trim()
          : addCalendarMonthsUtc(matchedGrantedAt, TEST_PASS_DURATION_MONTHS);
    }
  }

  if (!sawAnyDoc) return { state: 'not_found' };
  return {
    state: 'ok',
    userId: matchedUserId,
    grantedAt: matchedGrantedAt,
    expiresAt: matchedExpiresAt,
  };
}

function unixSecondsToIso(val: unknown, fallbackIso: string): string {
  const num = Number(val);
  if (Number.isFinite(num) && num > 0) {
    return new Date(num * 1000).toISOString();
  }
  return fallbackIso;
}


/**
 * Supabase entitlements row -> TestPassEntitlement.
 * Manual grant (orderRowId null, koi Razorpay order nahi) VALID hai —
 * orderId/paymentId khaali string aayenge, reject kabhi nahi.
 * Order juda hai to product + status + owner teeno match hone chahiye
 * (refund/cancel wala order unlock nahi karega).
 */
function normalizeSupabaseTestPassRow(
  row: SupabaseTestPassEntitlementRow,
  verifiedUid: string
): { ent: TestPassEntitlement; startsAtMs: number } | null {
  if (!row || row.userId !== verifiedUid) return null;
  const passType = String(row.passType || '').trim().toLowerCase();
  const planId: TestPassPlanId | null =
    passType === 'teaching' ? 'teaching' : passType === 'all_govt' || passType === 'all-govt' ? 'all-govt' : null;
  if (!planId) return null;
  const startsAtMs = Date.parse(row.startsAt);
  const expiresAtMs = Date.parse(row.expiresAt);
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(expiresAtMs) || expiresAtMs <= startsAtMs) {
    return null;
  }
  if (row.orderRowId) {
    const expectedProduct = planId === 'teaching' ? 'teaching_pass' : 'all_govt_pass';
    if (row.orderProduct !== expectedProduct) return null;
    if (row.orderStatus !== 'paid' && row.orderStatus !== 'captured' && row.orderStatus !== 'active') {
      return null;
    }
    if (row.orderUserId && row.orderUserId !== verifiedUid) return null;
    if (!row.razorpayOrderId || !row.razorpayPaymentId) return null;
  }
  const plan = TEST_PASS_PLANS[planId];
  return {
    startsAtMs,
    ent: {
      orderId: row.razorpayOrderId || '',
      paymentId: row.razorpayPaymentId || '',
      planId,
      planName: plan.name,
      userId: verifiedUid,
      grantedAt: new Date(startsAtMs).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      status: 'active',
    },
  };
}

type SupabasePassLookup =
  | { state: 'active'; entitlement: TestPassEntitlement }
  | { state: 'expired'; expiredPass: ExpiredTestPassInfo }
  | { state: 'none' }
  | { state: 'unavailable' };

async function lookupSupabaseTestPass(params: {
  verifiedUid: string;
  fetchFn: FetchLike;
  nowMs: number;
  fetchEntitlements?: (p: {
    userId: string;
    fetchFn?: typeof fetch;
  }) => Promise<FetchSupabaseTestPassEntitlementsResult>;
}): Promise<SupabasePassLookup> {
  const fetchEntitlements = params.fetchEntitlements || fetchSupabaseTestPassEntitlements;
  let result: FetchSupabaseTestPassEntitlementsResult;
  try {
    result = await fetchEntitlements({
      userId: params.verifiedUid,
      fetchFn: params.fetchFn as typeof fetch,
    });
  } catch {
    return { state: 'unavailable' };
  }
  if (!result.ok) return { state: 'unavailable' };
  const candidates: Array<{ ent: TestPassEntitlement; active: boolean }> = [];
  for (const row of result.rows) {
    const normalized = normalizeSupabaseTestPassRow(row, params.verifiedUid);
    if (!normalized) continue;
    // Future-dated grant (starts_at aage) abhi active nahi, expired bhi nahi.
    if (normalized.startsAtMs > params.nowMs) continue;
    candidates.push({
      ent: normalized.ent,
      active: isTestPassActiveAt(normalized.ent.expiresAt, params.nowMs),
    });
  }
  const { active, latestExpired } = pickBestPass(candidates);
  if (active) return { state: 'active', entitlement: active };
  if (latestExpired) return { state: 'expired', expiredPass: latestExpired };
  return { state: 'none' };
}

export interface AuthorizeTestPassRequestParams {
  headers: Record<string, string | string[] | undefined>;
  body: TestPassAuthBody;
  projectConfig: ServerProjectConfig;
  getRazorpayConfig?: () => RazorpayConfigResult;
  getAccessToken: () => Promise<string | null>;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  fetchFn: FetchLike;
  nowMs?: number;
  /** Test/override ke liye; default env flag (VITE_BACKEND/BACKEND=supabase). */
  backendMode?: 'firebase' | 'supabase';
  verifySupabaseToken?: (token: string) => Promise<{ id: string; email: string } | null>;
  fetchSupabaseEntitlements?: (p: {
    userId: string;
    fetchFn?: typeof fetch;
  }) => Promise<FetchSupabaseTestPassEntitlementsResult>;
  /** Test override; default asal DB grant (ensurePlayTesterEntitlement). */
  ensureTesterEntitlement?: (p: {
    userId: string;
    email: string | null;
    fetchFn?: typeof fetch;
    nowMs?: number;
  }) => Promise<{ ok: boolean; granted?: boolean; reason?: string }>;
}

/**
 * Authorizes a Test Pass request via:
 *  1. Guest Order ID + Payment ID recovery (validated against Razorpay Orders/Payments APIs + Firestore cross-check)
 *  2. Guest HMAC proof (razorpay_order_id, razorpay_payment_id, razorpay_signature)
 *  3. Signed-in token: Firebase mode me Firebase ID token + Firestore entitlement;
 *     Supabase mode (VITE_BACKEND=supabase) me Supabase access token + Supabase
 *     entitlements table (manual grant order_id NULL bhi valid, Firestore/
 *     FIREBASE_SERVICE_ACCOUNT_JSON bilkul nahi chahiye).
 *
 * Guest-to-signed-in policy:
 *  - If a signed-in user recovers an unowned guest order (no userId on record), access is allowed for the request
 *    without silently mutating ownership.
 *  - If an order already belongs to another userId, recovery/access is strictly rejected (403 ORDER_OWNERSHIP_MISMATCH).
 */
export async function authorizeTestPassRequest(
  params: AuthorizeTestPassRequestParams
): Promise<TestPassAuthResult> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const body = params.body || {};

  const supabaseMode = params.backendMode
    ? params.backendMode === 'supabase'
    : isSupabaseBackendEnabled();

  // Optional signed-in token verification. Supabase mode me bearer Supabase
  // access token hai (client getIdToken wahi deta hai) — Firebase se verify
  // karne par har paid user 401 khayega, isliye mode ke hisaab se verify karo.
  let verifiedUid: string | null = null;
  let verifiedEmail: string | null = null;
  const rawBearer = extractBearerToken(params.headers?.authorization ?? params.headers?.Authorization);
  if (rawBearer && supabaseMode) {
    if (!params.verifySupabaseToken && !isSupabaseServerConfigured()) {
      return {
        ok: false,
        status: 503,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Pass record abhi check nahi ho paa raha. Kripya thodi der baad dobara try karein.',
      };
    }
    const supabaseUser = params.verifySupabaseToken
      ? await params.verifySupabaseToken(rawBearer).catch(() => null)
      : await verifySupabaseAccessToken(rawBearer, params.fetchFn as typeof fetch).catch(() => null);
    if (!supabaseUser?.id) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_AUTH_TOKEN',
        error: 'Aapka login session expire ho gaya hai. Kripya dobara sign in karein.',
      };
    }
    verifiedUid = supabaseUser.id;
    verifiedEmail = supabaseUser.email || null;
  } else if (rawBearer) {
    try {
      const decoded = params.verifyIdToken
        ? await params.verifyIdToken(rawBearer, params.projectConfig.projectId)
        : await verifyFirebaseIdToken(rawBearer, params.projectConfig.projectId, { fetchFn: params.fetchFn });
      verifiedUid = decoded.uid;
      // Firebase email tabhi maano jab verified ho — unverified email se
      // koi tester bankar free access na le le.
      verifiedEmail = decoded.emailVerified ? decoded.email || null : null;
    } catch {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_AUTH_TOKEN',
        error: 'Aapka login session expire ho gaya hai. Kripya dobara sign in karein.',
      };
    }
  }

  // Play closed-test tester: server-verified login email allowlist me ho to
  // All Govt Pass milta hai — koi fake payment/order record nahi banta.
  // Supabase mode me asal DB entitlement bhi ensure karo, kyunki paper
  // questions/can_access/scoring RPC sirf entitlements table dekhte hain;
  // bina DB row ke pass ACTIVE dikhta tha par paid paper lock rehta tha
  // (1 Jan 2027 bug). Grant fail ho to fail-closed 503, jhootha ACTIVE nahi.
  // Non-tester / signed-out par iska zero asar hai.
  if (verifiedUid && isPlayTesterEmail(verifiedEmail)) {
    if (supabaseMode) {
      const ensure = params.ensureTesterEntitlement || ensurePlayTesterEntitlement;
      const ensured = await ensure({
        userId: verifiedUid,
        email: verifiedEmail,
        fetchFn: params.fetchFn as typeof fetch,
        nowMs,
      }).catch(() => ({ ok: false, reason: 'network_error' }));
      if (!ensured.ok) {
        return {
          ok: false,
          status: 503,
          code: 'ENTITLEMENT_STORE_UNAVAILABLE',
          error: 'Pass record abhi check nahi ho paa raha. Kripya thodi der baad dobara try karein.',
        };
      }
    }
    return {
      ok: true,
      hasActivePass: true,
      entitlement: {
        orderId: '',
        paymentId: '',
        planId: 'all-govt',
        planName: TEST_PASS_PLANS['all-govt'].name,
        userId: verifiedUid,
        grantedAt: nowIso,
        expiresAt: addCalendarMonthsUtc(nowMs, TEST_PASS_DURATION_MONTHS),
        status: 'active',
      },
      authMethod: supabaseMode ? 'supabase_token' : 'firebase_token',
    };
  }

  // Supabase mode me Firestore service-account token bilkul mat mango:
  // Vercel me FIREBASE_SERVICE_ACCOUNT_JSON hai hi nahi (wahi 503 ki jad thi).
  // HMAC/recovery path Razorpay ko authoritative manega (accessToken null).
  let accessToken: string | null = null;
  if (!supabaseMode) {
    try {
      accessToken = await params.getAccessToken();
    } catch {
      accessToken = null;
    }
  }

  // Supabase mode + signed-in: entitlements table hi sach hai. Active pass
  // mile to wahi return karo — manual grant (bina Razorpay order) purane
  // saved order-ref/recovery check se reject/expire na ho, isliye proof
  // fields ke bawjud active entitlement pehle jeet-ta hai jab wo sab cover
  // karta ho (all-govt), manual ho, ya proof fields hain hi nahi.
  let supabaseExpiredPass: ExpiredTestPassInfo | null = null;
  let supabaseActiveFallback: TestPassEntitlement | null = null;
  if (supabaseMode && verifiedUid) {
    const lookup = await lookupSupabaseTestPass({
      verifiedUid,
      fetchFn: params.fetchFn,
      nowMs,
      fetchEntitlements: params.fetchSupabaseEntitlements,
    });
    const hasProofFields =
      body.razorpay_order_id !== undefined ||
      body.razorpay_payment_id !== undefined ||
      body.razorpay_signature !== undefined ||
      (body.paymentId !== undefined && body.paymentId !== null && String(body.paymentId).trim() !== '');
    if (lookup.state === 'active') {
      const ent = lookup.entitlement;
      if (!hasProofFields || ent.planId === 'all-govt' || !ent.orderId) {
        return { ok: true, hasActivePass: true, entitlement: ent, authMethod: 'supabase_token' };
      }
      // Teaching pass + guest recovery proof: recovery ko mauka do (shayad
      // all-govt guest order ho); wo fail ho to neeche Path C2 yahi active
      // teaching pass dega, user lock nahi hoga.
      supabaseActiveFallback = ent;
    } else if (lookup.state === 'expired') {
      supabaseExpiredPass = lookup.expiredPass;
      if (!hasProofFields) {
        return {
          ok: false,
          status: 403,
          code: 'TEST_PASS_EXPIRED',
          error: 'Aapka Test Pass expire ho chuka hai. Dobara access ke liye naya pass lein.',
          expiredPass: lookup.expiredPass,
        };
      }
    } else if (lookup.state === 'none' && !hasProofFields) {
      return {
        ok: false,
        status: 403,
        code: 'TEST_PASS_REQUIRED',
        error: 'Is paper ke liye active Test Pass zaroori hai.',
      };
    } else if (lookup.state === 'unavailable' && !hasProofFields) {
      return {
        ok: false,
        status: 503,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Pass record check karne mein dikkat aayi.',
      };
    }
    // none/expired/unavailable + proof fields: HMAC/recovery path chalega.
  }

  const rawProofOrderId = body.razorpay_order_id;
  const rawProofPaymentId = body.razorpay_payment_id;
  const rawProofSignature = body.razorpay_signature;
  const hasAnyHmacField =
    rawProofOrderId !== undefined || rawProofPaymentId !== undefined || rawProofSignature !== undefined;

  // Path A: HMAC proof
  if (hasAnyHmacField) {
    if (
      !isValidRazorpayOrderId(rawProofOrderId) ||
      !isValidRazorpayPaymentId(rawProofPaymentId) ||
      !isValidHexSignature(rawProofSignature)
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PAYMENT_PROOF',
        error: 'Payment proof format sahi nahi hai.',
      };
    }

    const rzpConfig = params.getRazorpayConfig ? params.getRazorpayConfig() : getRazorpayConfig();
    if (!rzpConfig.configured || !rzpConfig.keySecret) {
      if (supabaseActiveFallback) {
        return { ok: true, hasActivePass: true, entitlement: supabaseActiveFallback, authMethod: 'supabase_token' };
      }
      return {
        ok: false,
        status: 503,
        code: 'PAYMENTS_NOT_CONFIGURED',
        error: 'Payment verification abhi uplabdh nahi hai.',
      };
    }

    const sigOk = verifyRazorpayPaymentSignature({
      orderId: rawProofOrderId,
      paymentId: rawProofPaymentId,
      signature: rawProofSignature,
      keySecret: rzpConfig.keySecret,
    });
    if (!sigOk) {
      return {
        ok: false,
        status: 403,
        code: 'INVALID_PAYMENT_SIGNATURE',
        error: 'Payment signature verify nahi ho saka.',
      };
    }

    // Look up authoritative entitlement in Firestore first
    if (accessToken) {
      try {
        const res = await firestoreRequest(
          params.projectConfig,
          accessToken,
          `documents/plannerEntitlements/${encodeURIComponent(rawProofOrderId)}`,
          { method: 'GET' },
          params.fetchFn
        );
        if (res.ok) {
          const doc = fromFirestoreDoc(await res.json());
          const normalized = normalizeFirestoreTestPassDoc(doc);
          if (!normalized.ok) {
            const fail = normalized as { ok: false; revoked: boolean };
            return {
              ok: false,
              status: 403,
              code: fail.revoked ? 'ORDER_NOT_ACTIVE' : 'PRODUCT_MISMATCH',
              error: 'Yeh order ek active Test Pass se match nahi karta.',
            };
          }
          if (normalized.ent.paymentId !== rawProofPaymentId.trim()) {
            return {
              ok: false,
              status: 403,
              code: 'PAYMENT_PROOF_MISMATCH',
              error: 'Payment ID is order ke record se match nahi hua.',
            };
          }
          if (normalized.ent.userId && (!verifiedUid || normalized.ent.userId !== verifiedUid)) {
            return {
              ok: false,
              status: 403,
              code: 'ORDER_OWNERSHIP_MISMATCH',
              error: 'Yeh Test Pass order ek signed-in account se juda hai. Kripya usi account se sign in karein.',
            };
          }
          if (!isTestPassActiveAt(normalized.ent.expiresAt, nowMs)) {
            return {
              ok: false,
              status: 403,
              code: 'TEST_PASS_EXPIRED',
              error: 'Aapka Test Pass expire ho chuka hai. Naye papers unlock karne ke liye renew karein.',
              expiredPass: {
                orderId: normalized.ent.orderId,
                paymentId: normalized.ent.paymentId,
                planId: normalized.ent.planId,
                planName: normalized.ent.planName,
                grantedAt: normalized.ent.grantedAt,
                expiresAt: normalized.ent.expiresAt,
              },
            };
          }
          return { ok: true, hasActivePass: true, entitlement: normalized.ent, authMethod: 'hmac_proof' };
        }
      } catch {
        // Fall through to Razorpay check below if keyId exists
      }
    }

    // Fallback to Razorpay authoritative check when Firestore record isn't present yet
    if (rzpConfig.keyId) {
      const recovered = await verifyOrderAndPaymentWithRazorpay({
        orderId: rawProofOrderId.trim(),
        paymentId: rawProofPaymentId.trim(),
        keyId: rzpConfig.keyId,
        keySecret: rzpConfig.keySecret,
        projectConfig: params.projectConfig,
        accessToken,
        verifiedUid,
        fetchFn: params.fetchFn,
        nowMs,
        nowIso,
      });
      if (recovered.ok) {
        return {
          ok: true,
          hasActivePass: true,
          entitlement: recovered.entitlement,
          authMethod: 'hmac_proof',
        };
      }
      if (supabaseActiveFallback) {
        return { ok: true, hasActivePass: true, entitlement: supabaseActiveFallback, authMethod: 'supabase_token' };
      }
      return recovered as Exclude<TestPassAuthResult, { ok: true }>;
    }

    return {
      ok: false,
      status: 403,
      code: 'ENTITLEMENT_NOT_FOUND',
      error: 'Test Pass record verify nahi ho saka.',
    };
  }

  // Path B: Guest Order ID + Payment ID recovery
  const hasOrderIdField = body.orderId !== undefined && body.orderId !== null && String(body.orderId).trim() !== '';
  const hasPaymentIdField = body.paymentId !== undefined && body.paymentId !== null && String(body.paymentId).trim() !== '';

  if (hasPaymentIdField || (hasOrderIdField && !verifiedUid)) {
    // Payment ID akela kaafi hai: usse Order ID Razorpay se server par
    // nikal aata hai. Order ID akela nahi chalega (wo zyada exposed hai). Dono diye hon to
    // dono sahi format me hone chahiye.
    const orderIdOk = !hasOrderIdField || isValidRazorpayOrderId(body.orderId);
    const paymentIdOk = hasPaymentIdField && isValidRazorpayPaymentId(body.paymentId);
    if (!orderIdOk || !paymentIdOk) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_RECOVERY_IDS',
        error: 'Kripya sahi Payment ID (pay_...) dalein. Order ID optional hai.',
      };
    }

    const rzpConfig = params.getRazorpayConfig ? params.getRazorpayConfig() : getRazorpayConfig();
    if (!rzpConfig.configured || !rzpConfig.keyId || !rzpConfig.keySecret) {
      if (supabaseActiveFallback) {
        return { ok: true, hasActivePass: true, entitlement: supabaseActiveFallback, authMethod: 'supabase_token' };
      }
      return {
        ok: false,
        status: 503,
        code: 'PAYMENTS_NOT_CONFIGURED',
        error: 'Order verification abhi uplabdh nahi hai. Madad ke liye omrwallah@gmail.com par sampark karein.',
      };
    }

    const recovered = await verifyOrderAndPaymentWithRazorpay({
      orderId: hasOrderIdField ? String(body.orderId).trim() : '',
      paymentId: hasPaymentIdField ? String(body.paymentId).trim() : '',
      keyId: rzpConfig.keyId,
      keySecret: rzpConfig.keySecret,
      projectConfig: params.projectConfig,
      accessToken,
      verifiedUid,
      fetchFn: params.fetchFn,
      nowMs,
      nowIso,
    });
    if (recovered.ok) {
      return {
        ok: true,
        hasActivePass: true,
        entitlement: recovered.entitlement,
        authMethod: 'order_payment_recovery',
      };
    }
    if (supabaseActiveFallback) {
      return { ok: true, hasActivePass: true, entitlement: supabaseActiveFallback, authMethod: 'supabase_token' };
    }
    if (supabaseExpiredPass && (recovered as { code?: string }).code !== 'TEST_PASS_EXPIRED') {
      // Recovery bhi fail aur account ka pass expired hai: expired hi sach hai.
      return {
        ok: false,
        status: 403,
        code: 'TEST_PASS_EXPIRED',
        error: 'Aapka Test Pass expire ho chuka hai. Dobara access ke liye naya pass lein.',
        expiredPass: supabaseExpiredPass,
      };
    }
    return recovered as Exclude<TestPassAuthResult, { ok: true }>;
  }

  // Path C: Signed-in Firebase ID token lookup
  if (verifiedUid) {
    if (!accessToken) {
      return {
        ok: false,
        status: 503,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Pass record abhi check nahi ho paa raha. Kripya thodi der baad dobara try karein.',
      };
    }

    const requestedOrderId = hasOrderIdField && isValidRazorpayOrderId(body.orderId) ? body.orderId.trim() : null;
    if (requestedOrderId) {
      try {
        const res = await firestoreRequest(
          params.projectConfig,
          accessToken,
          `documents/plannerEntitlements/${encodeURIComponent(requestedOrderId)}`,
          { method: 'GET' },
          params.fetchFn
        );
        if (res.ok) {
          const doc = fromFirestoreDoc(await res.json());
          const normalized = normalizeFirestoreTestPassDoc(doc);
          if (!normalized.ok) {
            const fail = normalized as { ok: false; revoked: boolean };
            return {
              ok: false,
              status: 403,
              code: fail.revoked ? 'ORDER_NOT_ACTIVE' : 'PRODUCT_MISMATCH',
              error: 'Yeh order ek active Test Pass se match nahi karta.',
            };
          }
          if (!normalized.ent.userId || normalized.ent.userId !== verifiedUid) {
            return {
              ok: false,
              status: 403,
              code: 'ORDER_OWNERSHIP_MISMATCH',
              error: 'Yeh Test Pass order kisi aur account se juda hai.',
            };
          }
          if (!isTestPassActiveAt(normalized.ent.expiresAt, nowMs)) {
            return {
              ok: false,
              status: 403,
              code: 'TEST_PASS_EXPIRED',
              error: 'Aapka Test Pass expire ho chuka hai.',
              expiredPass: {
                orderId: normalized.ent.orderId,
                paymentId: normalized.ent.paymentId,
                planId: normalized.ent.planId,
                planName: normalized.ent.planName,
                grantedAt: normalized.ent.grantedAt,
                expiresAt: normalized.ent.expiresAt,
              },
            };
          }
          return { ok: true, hasActivePass: true, entitlement: normalized.ent, authMethod: 'firebase_token' };
        }
      } catch {
        // Fall through to structured query below
      }
    }

    try {
      const queryRes = await firestoreRequest(
        params.projectConfig,
        accessToken,
        'documents:runQuery',
        {
          method: 'POST',
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'plannerEntitlements' }],
              where: {
                compositeFilter: {
                  op: 'AND',
                  filters: [
                    {
                      fieldFilter: {
                        field: { fieldPath: 'userId' },
                        op: 'EQUAL',
                        value: { stringValue: verifiedUid },
                      },
                    },
                    {
                      fieldFilter: {
                        field: { fieldPath: 'productFamily' },
                        op: 'EQUAL',
                        value: { stringValue: 'test-pass' },
                      },
                    },
                  ],
                },
              },
              limit: 25,
            },
          }),
        },
        params.fetchFn
      );
      if (!queryRes.ok) {
        return {
          ok: false,
          status: 503,
          code: 'ENTITLEMENT_STORE_UNAVAILABLE',
          error: 'Pass record check karne mein dikkat aayi.',
        };
      }

      const rows = (await queryRes.json().catch(() => [])) as Array<{ document?: Record<string, any> }>;
      const candidates: Array<{ ent: TestPassEntitlement; active: boolean }> = [];
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!row?.document) continue;
        const parsed = fromFirestoreDoc(row.document);
        const normalized = normalizeFirestoreTestPassDoc(parsed);
        if (!normalized.ok) continue;
        if (normalized.ent.userId !== verifiedUid) continue;
        candidates.push({
          ent: normalized.ent,
          active: isTestPassActiveAt(normalized.ent.expiresAt, nowMs),
        });
      }

      const { active, latestExpired } = pickBestPass(candidates);
      if (active) {
        return { ok: true, hasActivePass: true, entitlement: active, authMethod: 'firebase_token' };
      }
      if (latestExpired) {
        return {
          ok: false,
          status: 403,
          code: 'TEST_PASS_EXPIRED',
          error: 'Aapka Test Pass expire ho chuka hai. Dobara access ke liye naya pass lein.',
          expiredPass: latestExpired,
        };
      }
      return {
        ok: false,
        status: 403,
        code: 'TEST_PASS_REQUIRED',
        error: 'Is paper ke liye active Test Pass zaroori hai.',
      };
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'ENTITLEMENT_STORE_UNAVAILABLE',
        error: 'Pass record check karne mein dikkat aayi.',
      };
    }
  }

  return {
    ok: false,
    status: 401,
    code: 'AUTH_REQUIRED',
    error: 'Kripya sign in karein ya apna Order ID aur Payment ID daal kar Test Pass verify karein.',
  };
}

async function verifyOrderAndPaymentWithRazorpay(params: {
  orderId: string;
  paymentId: string;
  keyId: string;
  keySecret: string;
  projectConfig: ServerProjectConfig;
  accessToken: string | null;
  verifiedUid: string | null;
  fetchFn: FetchLike;
  nowMs: number;
  nowIso: string;
}): Promise<
  | { ok: true; entitlement: TestPassEntitlement }
  | { ok: false; status: number; code: string; error: string; expiredPass?: ExpiredTestPassInfo }
> {
  const authHeader = buildRazorpayBasicAuthHeader(params.keyId, params.keySecret);
  let resolvedOrderId = params.orderId;
  let resolvedPaymentId = params.paymentId;
  try {
    if (!resolvedOrderId && resolvedPaymentId) {
      const payRes = await fetchRazorpayJson(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(resolvedPaymentId)}`,
        authHeader,
        params.fetchFn
      );
      if (payRes.ok) resolvedOrderId = String(payRes.data.order_id || '').trim();
    } else if (resolvedOrderId && !resolvedPaymentId) {
      const listRes = await fetchRazorpayJson(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(resolvedOrderId)}/payments`,
        authHeader,
        params.fetchFn
      );
      if (listRes.ok) {
        const items = Array.isArray(listRes.data.items) ? listRes.data.items : [];
        const captured = items.find(
          (it: Record<string, any>) => String(it.status || '').trim().toLowerCase() === 'captured'
        );
        if (captured) resolvedPaymentId = String(captured.id || '').trim();
      }
    }
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'GATEWAY_UNAVAILABLE',
      error: 'Razorpay se order verify nahi ho saka. Kripya thodi der baad dobara try karein.',
    };
  }
  if (!resolvedOrderId || !resolvedPaymentId) {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_RECOVERY_NOT_FOUND',
      error: 'Diya gaya ID verify nahi hua. Kripya ID sahi check karein.',
    };
  }

  let orderRes: { ok: true; data: Record<string, any> } | { ok: false; status: number };
  let paymentRes: { ok: true; data: Record<string, any> } | { ok: false; status: number };
  try {
    [orderRes, paymentRes] = await Promise.all([
      fetchRazorpayJson(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(resolvedOrderId)}`,
        authHeader,
        params.fetchFn
      ),
      fetchRazorpayJson(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(resolvedPaymentId)}`,
        authHeader,
        params.fetchFn
      ),
    ]);
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'GATEWAY_UNAVAILABLE',
      error: 'Razorpay se order verify nahi ho saka. Kripya thodi der baad dobara try karein.',
    };
  }

  if (!orderRes.ok || !paymentRes.ok) {
    const orderFail = orderRes as { ok: false; status: number };
    const paymentFail = paymentRes as { ok: false; status: number };
    if (
      (!orderRes.ok && (orderFail.status === 400 || orderFail.status === 404)) ||
      (!paymentRes.ok && (paymentFail.status === 400 || paymentFail.status === 404))
    ) {
      return {
        ok: false,
        status: 403,
        code: 'PAYMENT_RECOVERY_NOT_FOUND',
        error: 'Diya gaya Order ID ya Payment ID verify nahi hua. Kripya dono IDs sahi check karein.',
      };
    }
    return {
      ok: false,
      status: 502,
      code: 'GATEWAY_UNAVAILABLE',
      error: 'Razorpay se order verify nahi ho saka. Kripya thodi der baad dobara try karein.',
    };
  }

  const order = orderRes.data;
  const payment = paymentRes.data;

  if (String(order.id || '').trim() !== resolvedOrderId || String(payment.id || '').trim() !== resolvedPaymentId) {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_RECOVERY_MISMATCH',
      error: 'Order ID aur Payment ID match nahi hue.',
    };
  }

  if (String(payment.order_id || '').trim() !== resolvedOrderId) {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_ORDER_MISMATCH',
      error: 'Yeh Payment ID is Order ID se nahi juda hai.',
    };
  }

  if (String(payment.status || '').trim().toLowerCase() !== 'captured') {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_NOT_CAPTURED',
      error: 'Yeh payment abhi captured/completed nahi hai (ya refund ho chuka hai).',
    };
  }

  const amountRefunded = Number(payment.amount_refunded ?? 0);
  if (!Number.isFinite(amountRefunded) || amountRefunded > 0) {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_REFUNDED',
      error: 'Is payment ka refund ho chuka hai, isliye Test Pass access nahi diya ja sakta.',
    };
  }

  const paymentCurrency = String(payment.currency || '').trim().toUpperCase();
  const orderCurrency = String(order.currency || '').trim().toUpperCase();
  const paymentAmount = Number(payment.amount);
  const orderAmount = Number(order.amount);

  if (
    paymentCurrency !== 'INR' ||
    orderCurrency !== 'INR' ||
    !Number.isInteger(paymentAmount) ||
    !Number.isInteger(orderAmount) ||
    paymentAmount !== orderAmount
  ) {
    return {
      ok: false,
      status: 403,
      code: 'PAYMENT_AMOUNT_MISMATCH',
      error: 'Payment amount ya currency order se match nahi karta.',
    };
  }

  // Strictly require notes.product === 'test-pass' so ₹149 Exam Planner orders NEVER unlock Teaching Pass!
  const orderProductNote = readOptionalNoteString(order.notes, 'product');
  const paymentProductNote = readOptionalNoteString(payment.notes, 'product');
  if (
    (orderProductNote && orderProductNote.toLowerCase() !== 'test-pass') ||
    (paymentProductNote && paymentProductNote.toLowerCase() !== 'test-pass') ||
    (!orderProductNote && !paymentProductNote)
  ) {
    return {
      ok: false,
      status: 403,
      code: 'PRODUCT_MISMATCH',
      error: 'Yeh order Test Pass product ka nahi hai.',
    };
  }

  const plan = getTestPassPlanByAmountPaise(paymentAmount, 'INR');
  if (!plan) {
    return {
      ok: false,
      status: 403,
      code: 'NOT_TEST_PASS_ORDER',
      error: 'Yeh payment Test Pass plans (₹149 / ₹299, New Year Offer me ₹99 / ₹199) se match nahi karta.',
    };
  }

  const orderPlanNote = readOptionalNoteString(order.notes, 'planId');
  const paymentPlanNote = readOptionalNoteString(payment.notes, 'planId');
  if (orderPlanNote) {
    const np = getTestPassPlan(orderPlanNote);
    if (!np || np.planId !== plan.planId) {
      return {
        ok: false,
        status: 403,
        code: 'PLAN_ACCESS_DENIED',
        error: 'Order ka plan payment amount se match nahi karta.',
      };
    }
  }
  if (paymentPlanNote) {
    const np = getTestPassPlan(paymentPlanNote);
    if (!np || np.planId !== plan.planId) {
      return {
        ok: false,
        status: 403,
        code: 'PLAN_ACCESS_DENIED',
        error: 'Payment ka plan amount se match nahi karta.',
      };
    }
  }

  const noteUserId =
    readOptionalNoteString(order.notes, 'userId') || readOptionalNoteString(payment.notes, 'userId');
  if (noteUserId && (!params.verifiedUid || noteUserId !== params.verifiedUid)) {
    return {
      ok: false,
      status: 403,
      code: 'ORDER_OWNERSHIP_MISMATCH',
      error: 'Yeh Test Pass order ek signed-in account se juda hai. Kripya usi account se sign in karein.',
    };
  }

  let grantedAt = unixSecondsToIso(payment.created_at ?? order.created_at, params.nowIso);
  let expiresAt = addCalendarMonthsUtc(grantedAt, TEST_PASS_DURATION_MONTHS);
  let effectiveUserId = noteUserId;

  if (params.accessToken) {
    const crossCheck = await crossCheckFirestoreTestPassRecord({
      config: params.projectConfig,
      accessToken: params.accessToken,
      orderId: resolvedOrderId,
      paymentId: resolvedPaymentId,
      planId: plan.planId,
      amountPaise: paymentAmount,
      verifiedUid: params.verifiedUid,
      fetchFn: params.fetchFn,
    });
    if (crossCheck.state === 'denied') {
      return {
        ok: false,
        status: 403,
        code: crossCheck.code,
        error: crossCheck.error,
      };
    }
    if (crossCheck.state === 'ok') {
      effectiveUserId = crossCheck.userId || effectiveUserId;
      if (crossCheck.grantedAt) grantedAt = crossCheck.grantedAt;
      if (crossCheck.expiresAt) expiresAt = crossCheck.expiresAt;
    }
  }

  if (!isTestPassActiveAt(expiresAt, params.nowMs)) {
    return {
      ok: false,
      status: 403,
      code: 'TEST_PASS_EXPIRED',
      error: 'Aapka Test Pass expire ho chuka hai. Dobara access ke liye naya pass lein.',
      expiredPass: {
        orderId: resolvedOrderId,
        paymentId: resolvedPaymentId,
        planId: plan.planId,
        planName: TEST_PASS_PLANS[plan.planId].name,
        grantedAt,
        expiresAt,
      },
    };
  }

  return {
    ok: true,
    entitlement: {
      orderId: resolvedOrderId,
      paymentId: resolvedPaymentId,
      planId: plan.planId,
      planName: plan.name,
      userId: effectiveUserId || null,
      grantedAt,
      expiresAt,
      status: 'active',
    },
  };
}
