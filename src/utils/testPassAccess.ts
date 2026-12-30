/**
 * Client-safe pure mirror of Test Pass classification, deterministic 1-demo-per-exam selection,
 * and non-demo payload stripping from `api/_lib/testPass.ts`.
 *
 * Parity between this module and `api/_lib/testPass.ts` is enforced by `scripts/verifyTestPass.ts`.
 * Never grants access when flags are missing — defaults to failing closed.
 */

export type ClientTestPassPlanId = 'teaching' | 'all-govt';

export const TEST_PASS_TEACHING_CATEGORY_IDS = new Set<string>(['cat-teaching']);

export const TEST_PASS_NON_TEACHING_CATEGORY_IDS = new Set<string>([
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
 * Fallback allowlist used ONLY when a paper lacks a recognized categoryId.
 * Matches `TEACHING_EXAM_SLUGS` in `api/_lib/testPass.ts` verbatim (including 'mp-tet').
 */
export const TEST_PASS_TEACHING_EXAM_SLUGS = new Set<string>([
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

export interface ClientPaperClassificationInput {
  id?: unknown;
  examId?: unknown;
  examSlug?: unknown;
  categoryId?: unknown;
}

export interface ClientDemoSelectionCandidate {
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

export type ClientDemoSelectionMode = 'omr' | 'cbt';

export interface ClientPaperAccessResult {
  isFreeDemo: boolean;
  locked: boolean;
  requiredPassPlan: ClientTestPassPlanId | null;
  badgeLabel: 'FREE DEMO' | 'TEACHING PASS' | 'ALL GOVT PASS' | 'UNLOCKED';
  hasServerFlags: boolean;
  /** Active pass ne unlock kiya hai (free demo nahi hai). */
  unlockedByPass?: boolean;
}

function normalizeSlug(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function normalizeExamIdToSlug(raw: unknown): string {
  const id = normalizeSlug(raw);
  if (!id) return '';
  return id.startsWith('exam-') ? id.slice(5) : id;
}

export function isTeachingPaperClient(
  paper: ClientPaperClassificationInput | null | undefined
): boolean {
  if (!paper) return false;
  const cat = normalizeSlug(paper.categoryId);
  if (TEST_PASS_TEACHING_CATEGORY_IDS.has(cat)) return true;
  if (TEST_PASS_NON_TEACHING_CATEGORY_IDS.has(cat)) return false;

  const slug = normalizeSlug(paper.examSlug);
  if (slug && TEST_PASS_TEACHING_EXAM_SLUGS.has(slug)) return true;

  const examIdSlug = normalizeExamIdToSlug(paper.examId);
  if (examIdSlug && TEST_PASS_TEACHING_EXAM_SLUGS.has(examIdSlug)) return true;

  return false;
}

export function getRequiredPassPlanClient(
  paper: ClientPaperClassificationInput | null | undefined
): ClientTestPassPlanId {
  return isTeachingPaperClient(paper) ? 'teaching' : 'all-govt';
}

export function isEligiblePublicCatalogPaperClient(
  doc: Record<string, any> | null | undefined
): boolean {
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

function getExamGroupKey(paper: ClientDemoSelectionCandidate): string {
  const slug = normalizeSlug(paper.examSlug);
  if (slug) return slug;
  const examId = normalizeSlug(paper.examId);
  if (examId) return examId;
  return '';
}

export function getDemoSelectionModeClient(
  paper: ClientDemoSelectionCandidate
): ClientDemoSelectionMode | null {
  const readMode = (value: unknown): ClientDemoSelectionMode | null | undefined => {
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

function parseSortableCreatedAt(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

function parseSortableYear(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
}

function isExplicitDemo(paper: ClientDemoSelectionCandidate): boolean {
  // Import/DB demo flag (Supabase is_demo -> catalog isFreeDemo) hi asal
  // demo hai; use ignore karke oldest paper demo ban raha tha (2026-12-30 bug).
  // isDemonstration/paperType='demonstration' yahan nahi: wo sample paper hai,
  // asal paper hote hue sample demo nahi banna chahiye (CTET OMR bug, 30 Dec).
  return paper.isFreeDemo === true || paper.is_demo === true;
}

/** Sample/demonstration paper — asal PYQ nahi. */
export function isSamplePaperClient(paper: ClientDemoSelectionCandidate): boolean {
  if (paper.isDemonstration === true || paper.paperType === 'demonstration') return true;
  const haystack = [paper.slug, paper.title, paper.englishTitle, paper.title_en]
    .filter((v): v is string => typeof v === 'string')
    .join(' ')
    .toLowerCase();
  return /\b(sample|demonstration)\b/.test(haystack);
}

function compareDemoCandidates(
  a: ClientDemoSelectionCandidate,
  b: ClientDemoSelectionCandidate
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
 * Deterministic 1-free-demo-paper-per-exam-and-mode selector mirroring the server.
 */
export function selectFreeDemoPaperIdsClient(papers: ClientDemoSelectionCandidate[]): Set<string> {
  const groups = new Map<string, ClientDemoSelectionCandidate[]>();
  for (const paper of papers) {
    if (!isEligiblePublicCatalogPaperClient(paper as Record<string, any>)) continue;
    const examKey = getExamGroupKey(paper);
    const mode = getDemoSelectionModeClient(paper);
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
    const realCandidates = candidates.filter((c) => !isSamplePaperClient(c));
    const pool = realCandidates.length > 0 ? realCandidates : candidates;
    pool.sort(compareDemoCandidates);
    const winnerId = typeof pool[0]?.id === 'string' ? pool[0].id.trim() : '';
    if (winnerId) demoIds.add(winnerId);
  }
  return demoIds;
}

/**
 * Resolves the honest display label & lock state for a PYQ/CBT card.
 * - Uses server-supplied flags (`isFreeDemo`, `locked`, `requiredPassPlan`) when present.
 * - When server flags are missing (fallback/preview), uses `demoIds` computed over the combined
 *   PYQ+CBT catalog if provided.
 * - If neither server flags nor `demoIds` confirm a demo, FAILS CLOSED to locked pass label.
 */
export function resolvePaperAccessBadge(
  paper: Record<string, any>,
  demoIds?: Set<string> | null,
  activePassPlan?: ClientTestPassPlanId | null
): ClientPaperAccessResult {
  const rawRequired =
    paper?.requiredPassPlan === 'teaching' || paper?.requiredPassPlan === 'all-govt'
      ? (paper.requiredPassPlan as ClientTestPassPlanId)
      : getRequiredPassPlanClient(paper);

  const hasExplicitServerFree =
    paper?.isFreeDemo === true && paper?.locked === false;
  const hasExplicitServerLocked = paper?.locked === true;
  // Cached catalog ka baked isFreeDemo flag sample par atka ho sakta hai
  // (CTET OMR demo bug re-test, 30 Dec): demoIds selector ne sample ko
  // demo nahi chuna to baked flag ko kabhi mat maano.
  const badgePaperId = typeof paper?.id === 'string' ? paper.id.trim() : '';
  const sampleNotSelected = Boolean(
    demoIds &&
      badgePaperId &&
      !demoIds.has(badgePaperId) &&
      isSamplePaperClient(paper as ClientDemoSelectionCandidate)
  );

  if (hasExplicitServerFree && !sampleNotSelected) {
    return {
      isFreeDemo: true,
      locked: false,
      requiredPassPlan: null,
      badgeLabel: 'FREE DEMO',
      hasServerFlags: true,
    };
  }

  if (hasExplicitServerLocked) {
    // Pass-aware card: active pass category cover kare to unlocked dikhao.
    // all-govt sab cover karta hai; teaching sirf teaching papers.
    const passCovers =
      activePassPlan === 'all-govt' ||
      (activePassPlan === 'teaching' && rawRequired === 'teaching');
    if (passCovers) {
      return {
        isFreeDemo: false,
        locked: false,
        requiredPassPlan: rawRequired,
        badgeLabel: 'UNLOCKED',
        hasServerFlags: true,
        unlockedByPass: true,
      };
    }
    return {
      isFreeDemo: false,
      locked: true,
      requiredPassPlan: rawRequired,
      badgeLabel: rawRequired === 'teaching' ? 'TEACHING PASS' : 'ALL GOVT PASS',
      hasServerFlags: true,
    };
  }

  // Fallback path when server flags are absent: check deterministic demo selection if provided
  const paperId = typeof paper?.id === 'string' ? paper.id.trim() : '';
  if (demoIds && paperId && demoIds.has(paperId)) {
    return {
      isFreeDemo: true,
      locked: false,
      requiredPassPlan: null,
      badgeLabel: 'FREE DEMO',
      hasServerFlags: false,
    };
  }

  if (
    activePassPlan === 'all-govt' ||
    (activePassPlan === 'teaching' && rawRequired === 'teaching')
  ) {
    return {
      isFreeDemo: false,
      locked: false,
      requiredPassPlan: rawRequired,
      badgeLabel: 'UNLOCKED',
      hasServerFlags: false,
      unlockedByPass: true,
    };
  }

  // Fail closed: never claim FREE when flags are missing or uncertain
  return {
    isFreeDemo: false,
    locked: true,
    requiredPassPlan: rawRequired,
    badgeLabel: rawRequired === 'teaching' ? 'TEACHING PASS' : 'ALL GOVT PASS',
    hasServerFlags: false,
  };
}

/**
 * Fail-closed unlock predicate for detail pages & practice/exam workspaces.
 * Unlocks ONLY when the paper is explicitly marked `isFreeDemo === true`
 * OR when the server-authorized Test Pass fetch returned `ok: true` in this session.
 * Never treats `locked === undefined` or `locked === false` alone as unlocked.
 */
export function isPaperDetailUnlocked(
  paper: Record<string, any> | null | undefined,
  serverAuthorized: boolean
): boolean {
  if (!paper) return false;
  if (serverAuthorized === true) return true;
  if (paper.isFreeDemo === true) return true;
  return false;
}

const SENSITIVE_NON_DEMO_FIELDS = [
  'questions',
  'answerKey',
  'versions',
  'pdfUrl',
  'externalPdfUrl',
  'privatePdfUrl',
  'privatePdfPathname',
  'privatePdfPath',
  'answerKeySourceUrl',
  'answerKeyPaperCode',
  'pdfFileName',
  'pdfSizeBytes',
] as const;

/**
 * Strips all sensitive question/answer-key/version/PDF payload fields from a non-demo paper
 * inside fallback mappings (before data enters memory, cache, or UI state).
 * Free demo papers retain their payload with explicit `isFreeDemo: true, locked: false`.
 */
export function stripNonDemoPaperPayload<T extends Record<string, any>>(
  paper: T,
  isFreeDemo: boolean
): Record<string, any> {
  const requiredPassPlan = getRequiredPassPlanClient(paper);
  if (isFreeDemo) {
    return {
      ...paper,
      isFreeDemo: true,
      locked: false,
      accessTier: 'free_demo',
      requiredPassPlan: null,
    };
  }

  const copy: Record<string, any> = { ...paper };
  for (const field of SENSITIVE_NON_DEMO_FIELDS) {
    delete copy[field];
  }
  const totalQuestions =
    typeof paper.totalQuestions === 'number'
      ? paper.totalQuestions
      : Array.isArray(paper.questions)
        ? paper.questions.length
        : 0;

  return {
    ...copy,
    totalQuestions,
    allowPdfDownload: false,
    hasAuthorizedPdf: false,
    __catalogSummary: true,
    isFreeDemo: false,
    locked: true,
    accessTier: 'pass',
    requiredPassPlan,
  };
}

/**
 * Allowlisted slim public metadata projection written to `publicPaperMeta/{paperId}`.
 * Guaranteed to contain ZERO `questions`, `answerKey`, `versions`, `pdfUrl`, `externalPdfUrl`,
 * or private PDF paths.
 */
export function toPublicPaperMetaProjection(
  paper: Record<string, any>,
  isFreeDemo: boolean
): Record<string, any> {
  const versions = Array.isArray(paper.versions) ? paper.versions : [];
  const activeSnap =
    paper.publishedVersionNumber && versions.length > 0
      ? versions.find((v: any) => v?.versionNumber === paper.publishedVersionNumber) ||
        versions[versions.length - 1]
      : null;
  const source = activeSnap ? { ...paper, ...activeSnap } : paper;
  const mode = getDemoSelectionModeClient(paper);
  const safeIsFreeDemo = isFreeDemo && mode !== null;
  const totalQuestions =
    typeof source.totalQuestions === 'number'
      ? source.totalQuestions
      : Array.isArray(source.questions)
        ? source.questions.length
        : 0;
  const requiredPassPlan = safeIsFreeDemo ? null : getRequiredPassPlanClient(paper);

  return {
    id: paper.id,
    slug: paper.slug,
    examId: paper.examId,
    examSlug: paper.examSlug,
    examName: paper.examName,
    categoryId: paper.categoryId,
    paperType: paper.paperType,
    isDemonstration: Boolean(paper.isDemonstration || paper.paperType === 'demonstration'),
    ...(mode ? { examMode: mode, mode } : {}),
    title: source.title ?? paper.title ?? '',
    hindiTitle: source.hindiTitle ?? paper.hindiTitle ?? '',
    englishTitle: source.englishTitle ?? paper.englishTitle ?? '',
    paperCode: source.paperCode ?? paper.paperCode ?? '',
    year: source.year ?? paper.year ?? 0,
    examDate: source.examDate ?? paper.examDate ?? '',
    shift: source.shift ?? paper.shift ?? '',
    language: source.language ?? paper.language ?? 'Bilingual',
    totalQuestions,
    totalMarks: source.totalMarks ?? paper.totalMarks ?? 0,
    durationMinutes: source.durationMinutes ?? paper.durationMinutes ?? 0,
    marksPerCorrect: source.marksPerCorrect ?? paper.marksPerCorrect ?? 1,
    negativeMarks: source.negativeMarks ?? paper.negativeMarks ?? 0,
    optionsCount: source.optionsCount ?? paper.optionsCount ?? 4,
    optionLabels: Array.isArray(source.optionLabels)
      ? source.optionLabels
      : Array.isArray(paper.optionLabels)
        ? paper.optionLabels
        : ['A', 'B', 'C', 'D'],
    droppedPolicy: source.droppedPolicy ?? paper.droppedPolicy ?? 'bonus_all',
    sections: Array.isArray(source.sections)
      ? source.sections
      : Array.isArray(paper.sections)
        ? paper.sections
        : [],
    instructions: Array.isArray(source.instructions)
      ? source.instructions
      : Array.isArray(paper.instructions)
        ? paper.instructions
        : [],
    pdfSourceType: safeIsFreeDemo ? (source.pdfSourceType ?? paper.pdfSourceType ?? 'none') : 'none',
    officialSourceUrl: source.officialSourceUrl ?? paper.officialSourceUrl ?? '',
    sourceAttribution: source.sourceAttribution ?? paper.sourceAttribution ?? '',
    redistributionPermission:
      source.redistributionPermission ?? paper.redistributionPermission ?? 'official_link_only',
    allowPdfDownload: false,
    pdfPageCount: source.pdfPageCount ?? paper.pdfPageCount ?? 0,
    seoTitle: paper.seoTitle ?? '',
    metaDescription: paper.metaDescription ?? '',
    tags: Array.isArray(paper.tags) ? paper.tags : [],
    featuredImage: paper.featuredImage ?? '',
    canonicalPath: paper.canonicalPath ?? '',
    status: paper.status ?? 'draft',
    organizationId: paper.organizationId ?? null,
    currentVersion: paper.currentVersion ?? 1,
    publishedVersionNumber: paper.publishedVersionNumber ?? 1,
    createdAt: paper.createdAt ?? '',
    updatedAt: paper.updatedAt ?? '',
    isFreeDemo: Boolean(safeIsFreeDemo),
    locked: !safeIsFreeDemo,
    accessTier: safeIsFreeDemo ? 'free_demo' : 'pass',
    requiredPassPlan,
    __catalogSummary: true,
  };
}
