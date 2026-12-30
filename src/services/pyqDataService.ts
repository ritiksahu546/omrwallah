import {
  PYQPaperRecord,
  PYQValidationResult,
  PaperVersionSnapshot,
  PersistedPYQSession,
  UnifiedAttemptResult,
} from '../types/pyq';
import { DEMO_CTET_PAPER_RECORD } from '../data/demoPyqPaper';
import { validatePaperBeforePublish } from '../utils/unifiedScoringEngine';
import { appendAuditLog, slugifyText } from './adminDataService';
import {
  getCachedPYQPapers,
  setCachedPYQPapers,
  writePaperToFirestore,
  deletePaperFromFirestore,
} from './cmsFirestoreService';

const PYQ_STORAGE_KEYS = {
  papers: 'omrwallah_v23_isolated_pyq_papers',
  attempts: 'omrwallah_v23_isolated_pyq_attempts',
  completedAttemptIds: 'omrwallah_v23_pyq_completed_attempt_ids',
  activeSessionPrefix: 'omrwallah_v23_pyq_session_',
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('PYQ local storage write failed:', err);
  }
}

function ensureDemoPaperSeeded(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  if (!localStorage.getItem(PYQ_STORAGE_KEYS.papers)) {
    writeJson(PYQ_STORAGE_KEYS.papers, [DEMO_CTET_PAPER_RECORD]);
  }
}

function cloneDeep<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

/**
 * Lists all papers backed by Firestore + local cache (Draft, Published, Archived) for Admin CMS.
 */
export function listAllPYQPapers(): PYQPaperRecord[] {
  ensureDemoPaperSeeded();
  const rows = getCachedPYQPapers();
  return [...rows].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

/**
 * Resolves a paper record to its immutable published version snapshot so public
 * library and student attempts ALWAYS see the verified published snapshot even if
 * an admin later saves edits to the working draft.
 */
export function resolveImmutablePublishedPaper(paper: PYQPaperRecord): PYQPaperRecord | null {
  if (paper.status !== 'published') return null;
  if (
    (paper as PYQPaperRecord & { __catalogSummary?: boolean }).__catalogSummary === true &&
    paper.publishedVersionNumber
  ) {
    return paper;
  }
  if (
    (paper as PYQPaperRecord & { __supabaseQuestionsHydrated?: boolean })
      .__supabaseQuestionsHydrated === true
  ) {
    return paper;
  }
  if (!paper.publishedVersionNumber || !Array.isArray(paper.versions) || paper.versions.length === 0) {
    return null;
  }
  const snap =
    paper.versions.find((v) => v.versionNumber === paper.publishedVersionNumber) ||
    paper.versions[paper.versions.length - 1];
  if (!snap) return null;

  return {
    ...paper,
    title: snap.title,
    hindiTitle: snap.hindiTitle,
    englishTitle: snap.englishTitle,
    paperCode: snap.paperCode,
    year: snap.year,
    examDate: snap.examDate,
    shift: snap.shift,
    language: snap.language,
    examMode: snap.examMode,
    totalQuestions: snap.totalQuestions,
    totalMarks: snap.totalMarks,
    durationMinutes: snap.durationMinutes,
    marksPerCorrect: snap.marksPerCorrect,
    negativeMarks: snap.negativeMarks,
    optionsCount: snap.optionsCount === 5 ? 5 : 4,
    optionLabels:
      Array.isArray(snap.optionLabels) && snap.optionLabels.length >= 4
        ? [...snap.optionLabels]
        : snap.optionsCount === 5
        ? ['A', 'B', 'C', 'D', 'E']
        : ['A', 'B', 'C', 'D'],
    droppedPolicy: snap.droppedPolicy,
    sections: cloneDeep(snap.sections),
    instructions: [...snap.instructions],
    pdfSourceType: snap.pdfSourceType,
    pdfUrl: snap.pdfUrl,
    externalPdfUrl: snap.externalPdfUrl,
    officialSourceUrl: snap.officialSourceUrl,
    sourceAttribution: snap.sourceAttribution,
    copyrightOwnership: snap.copyrightOwnership ?? paper.copyrightOwnership,
    permissionEvidence: snap.permissionEvidence ?? paper.permissionEvidence,
    licenseType: snap.licenseType ?? paper.licenseType,
    redistributionPermission: snap.redistributionPermission ?? paper.redistributionPermission,
    allowPdfDownload: snap.allowPdfDownload,
    pdfFileName: snap.pdfFileName,
    pdfPageCount: snap.pdfPageCount,
    pdfSizeBytes: snap.pdfSizeBytes,
    answerKey: cloneDeep(snap.answerKey),
    answerKeySourceUrl: snap.answerKeySourceUrl,
    answerKeyPaperCode: snap.answerKeyPaperCode,
  };
}

/**
 * Public PYQ Library query — strictly returns ONLY published papers resolved to
 * their immutable published version snapshots.
 */
export function listPublishedPYQPapers(filters?: {
  examSlug?: string;
  year?: number;
  language?: string;
  search?: string;
}): PYQPaperRecord[] {
  const all = listAllPYQPapers();
  const published = all
    .map(resolveImmutablePublishedPaper)
    .filter((p): p is PYQPaperRecord => p !== null);

  return published.filter((p) => {
    if (filters?.examSlug && p.examSlug !== filters.examSlug) return false;
    if (filters?.year && p.year !== filters.year) return false;
    if (filters?.language && filters.language !== 'All' && p.language !== filters.language) {
      return false;
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      const hay = [
        p.title,
        p.hindiTitle,
        p.englishTitle,
        p.examName,
        p.paperCode,
        String(p.year),
        p.shift,
        ...(p.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getPublishedPYQPaperBySlug(
  examSlug: string,
  paperSlug: string
): PYQPaperRecord | null {
  const published = listPublishedPYQPapers({ examSlug });
  return published.find((p) => p.slug === paperSlug) || null;
}

export function getPYQPaperById(id: string): PYQPaperRecord | null {
  return listAllPYQPapers().find((p) => p.id === id) || null;
}

/**
 * Saves a paper as draft or updates its working fields safely WITHOUT mutating
 * any previously frozen immutable version snapshots.
 */
export function savePYQPaperDraft(
  input: Omit<PYQPaperRecord, 'id' | 'createdAt' | 'updatedAt' | 'versions' | 'currentVersion'> & {
    id?: string;
  },
  actor: { uid: string; email: string }
): PYQPaperRecord {
  const papers = listAllPYQPapers();
  const now = new Date().toISOString();
  const existing = input.id ? papers.find((p) => p.id === input.id) : undefined;
  const cleanSlug =
    slugifyText(input.slug || `${input.examSlug}-${input.title}`) ||
    `paper-${Date.now()}`;

  const canonicalPath =
    input.canonicalPath?.trim() || `/pyq/${input.examSlug}/${cleanSlug}`;

  const normalizedOptionsCount: 4 | 5 = input.optionsCount === 5 ? 5 : 4;
  const normalizedOptionLabels =
    normalizedOptionsCount === 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];

  const record: PYQPaperRecord = existing
    ? {
        ...existing,
        ...input,
        id: existing.id,
        optionsCount: normalizedOptionsCount,
        optionLabels: normalizedOptionLabels,
        slug: cleanSlug,
        canonicalPath,
        // Preserve existing status, immutable versions, and publishedVersionNumber safely
        status: existing.status,
        currentVersion: existing.currentVersion,
        publishedVersionNumber: existing.publishedVersionNumber,
        versions: existing.versions,
        publishedAt: existing.publishedAt,
        createdAt: existing.createdAt,
        updatedAt: now,
      }
    : {
        ...input,
        id: input.id || `paper-${cleanSlug}-${Date.now().toString(36).slice(-4)}`,
        optionsCount: normalizedOptionsCount,
        optionLabels: normalizedOptionLabels,
        slug: cleanSlug,
        canonicalPath,
        status: 'draft',
        currentVersion: 0,
        publishedVersionNumber: undefined,
        versions: [],
        createdAt: now,
        updatedAt: now,
      };

  const next = existing
    ? papers.map((p) => (p.id === record.id ? record : p))
    : [record, ...papers];

  setCachedPYQPapers(next);

  // Persist to Firestore backend
  writePaperToFirestore(record, actor).catch((err) => {
    console.warn('Firestore PYQ paper draft write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: existing ? 'paper.update' : 'paper.create',
    entityType: 'paper',
    entityId: record.id,
    summary: `${existing ? 'Updated working draft of' : 'Created draft'} paper "${record.title}" (${record.totalQuestions} Qs)`,
  });

  return record;
}

/**
 * Validates and publishes a new immutable version snapshot (vN = currentVersion + 1).
 * Strictly rejects invalid scoring configurations or incomplete answer keys.
 */
export function publishPYQPaper(
  paperId: string,
  actor: { uid: string; email: string }
): { ok: boolean; validation: PYQValidationResult; paper?: PYQPaperRecord } {
  const papers = listAllPYQPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) {
    return {
      ok: false,
      validation: {
        valid: false,
        errors: ['Paper not found.'],
        warnings: [],
        configuredCount: 0,
        missingAnswerQuestions: [],
      },
    };
  }

  const validation = validatePaperBeforePublish(target);
  if (!validation.valid) {
    return { ok: false, validation };
  }

  const now = new Date().toISOString();
  const nextVersionNum = (target.currentVersion || 0) + 1;

  const snapshot: PaperVersionSnapshot = {
    versionNumber: nextVersionNum,
    publishedAt: now,
    publishedByUid: actor.uid,
    publishedByEmail: actor.email,
    title: target.title,
    hindiTitle: target.hindiTitle,
    englishTitle: target.englishTitle,
    paperCode: target.paperCode,
    year: target.year,
    examDate: target.examDate,
    shift: target.shift,
    language: target.language,
    examMode: target.examMode,
    totalQuestions: target.totalQuestions,
    totalMarks: target.totalMarks,
    durationMinutes: target.durationMinutes,
    marksPerCorrect: target.marksPerCorrect,
    negativeMarks: target.negativeMarks,
    optionsCount: target.optionsCount === 5 ? 5 : 4,
    optionLabels:
      Array.isArray(target.optionLabels) && target.optionLabels.length >= 4
        ? [...target.optionLabels]
        : target.optionsCount === 5
        ? ['A', 'B', 'C', 'D', 'E']
        : ['A', 'B', 'C', 'D'],
    droppedPolicy: target.droppedPolicy,
    sections: cloneDeep(target.sections),
    instructions: [...target.instructions],
    pdfSourceType: target.pdfSourceType,
    pdfUrl: target.pdfUrl,
    externalPdfUrl: target.externalPdfUrl,
    officialSourceUrl: target.officialSourceUrl,
    sourceAttribution: target.sourceAttribution,
    copyrightOwnership: target.copyrightOwnership,
    permissionEvidence: target.permissionEvidence,
    licenseType: target.licenseType,
    redistributionPermission: target.redistributionPermission,
    allowPdfDownload: target.allowPdfDownload,
    pdfFileName: target.pdfFileName,
    pdfPageCount: target.pdfPageCount,
    pdfSizeBytes: target.pdfSizeBytes,
    answerKey: cloneDeep(target.answerKey),
    answerKeySourceUrl: target.answerKeySourceUrl,
    answerKeyPaperCode: target.answerKeyPaperCode,
  };

  const updated: PYQPaperRecord = {
    ...target,
    status: 'published',
    currentVersion: nextVersionNum,
    publishedVersionNumber: nextVersionNum,
    versions: [...(target.versions || []), snapshot],
    publishedAt: now,
    updatedAt: now,
  };

  const next = papers.map((p) => (p.id === paperId ? updated : p));
  setCachedPYQPapers(next);

  // Persist published paper and immutable version to Firestore
  writePaperToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore PYQ paper publish failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'paper.publish',
    entityType: 'paper',
    entityId: updated.id,
    summary: `Published immutable v${nextVersionNum} of "${updated.title}"`,
  });

  return { ok: true, validation, paper: updated };
}

export function unpublishPYQPaper(
  paperId: string,
  actor: { uid: string; email: string }
): PYQPaperRecord | null {
  const papers = listAllPYQPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) return null;

  const updated: PYQPaperRecord = {
    ...target,
    status: 'draft',
    updatedAt: new Date().toISOString(),
  };

  const next = papers.map((p) => (p.id === paperId ? updated : p));
  setCachedPYQPapers(next);

  // Persist unpublish to Firestore backend
  writePaperToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore PYQ paper unpublish failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'paper.unpublish',
    entityType: 'paper',
    entityId: updated.id,
    summary: `Unpublished paper "${updated.title}" back to draft (immutable versions preserved)`,
  });

  return updated;
}

export function archivePYQPaper(
  paperId: string,
  actor: { uid: string; email: string }
): PYQPaperRecord | null {
  const papers = listAllPYQPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) return null;

  const updated: PYQPaperRecord = {
    ...target,
    status: 'archived',
    updatedAt: new Date().toISOString(),
  };

  const next = papers.map((p) => (p.id === paperId ? updated : p));
  setCachedPYQPapers(next);

  // Persist archive to Firestore backend
  writePaperToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore PYQ paper archive failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'paper.archive',
    entityType: 'paper',
    entityId: updated.id,
    summary: `Archived paper "${updated.title}" (historical attempts preserved)`,
  });

  return updated;
}

export function deleteDraftPYQPaper(
  paperId: string,
  actor: { uid: string; email: string }
): { ok: boolean; reason?: string } {
  const papers = listAllPYQPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) return { ok: false, reason: 'Paper not found.' };
  if (target.versions && target.versions.length > 0) {
    return {
      ok: false,
      reason:
        'Published/versioned papers cannot be hard-deleted to protect historical student results. Archive this paper instead.',
    };
  }

  const next = papers.filter((p) => p.id !== paperId);
  setCachedPYQPapers(next);

  // Persist delete to Firestore backend
  deletePaperFromFirestore(paperId).catch((err) => {
    console.warn('Firestore PYQ paper delete failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'paper.delete',
    entityType: 'paper',
    entityId: paperId,
    summary: `Deleted unpublished draft paper "${target.title}"`,
  });
  return { ok: true };
}

// ============================================================================
// Student PYQ Session Persistence & Completed Attempts Store (Per-UID Scoped)
// ============================================================================

function normalizePyqOwnerScope(ownerScope?: string): string {
  const raw = (ownerScope || '').trim();
  if (!raw || raw === 'guest') return 'guest';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getScopedPyqKey(baseKey: string, ownerScope?: string): string {
  const scope = normalizePyqOwnerScope(ownerScope);
  return scope === 'guest' ? baseKey : `${baseKey}_${scope}`;
}

function getScopedPyqSessionKey(paperId: string, ownerScope?: string): string {
  const scope = normalizePyqOwnerScope(ownerScope);
  return scope === 'guest'
    ? `${PYQ_STORAGE_KEYS.activeSessionPrefix}${paperId}`
    : `${PYQ_STORAGE_KEYS.activeSessionPrefix}${scope}_${paperId}`;
}

export function getCompletedPYQAttemptIds(ownerScope?: string): string[] {
  return readJson<string[]>(
    getScopedPyqKey(PYQ_STORAGE_KEYS.completedAttemptIds, ownerScope),
    []
  );
}

export function markPYQAttemptCompleted(attemptId: string, ownerScope?: string): void {
  const existing = getCompletedPYQAttemptIds(ownerScope);
  if (!existing.includes(attemptId)) {
    writeJson(
      getScopedPyqKey(PYQ_STORAGE_KEYS.completedAttemptIds, ownerScope),
      [attemptId, ...existing].slice(0, 300)
    );
  }
}

export function saveActivePYQSession(session: PersistedPYQSession, ownerScope?: string): void {
  writeJson(getScopedPyqSessionKey(session.paperId, ownerScope), session);
}

export function loadActivePYQSession(
  paperId: string,
  ownerScope?: string
): PersistedPYQSession | null {
  const session = readJson<PersistedPYQSession | null>(
    getScopedPyqSessionKey(paperId, ownerScope),
    null
  );
  if (!session) return null;
  if (session.status === 'completed') return null;
  const completedIds = getCompletedPYQAttemptIds(ownerScope);
  if (completedIds.includes(session.attemptId)) return null;
  return session;
}

export function clearActivePYQSession(paperId: string, ownerScope?: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getScopedPyqSessionKey(paperId, ownerScope));
  } catch {}
}

export function listUnifiedPYQResults(ownerScope?: string): UnifiedAttemptResult[] {
  return readJson<UnifiedAttemptResult[]>(
    getScopedPyqKey(PYQ_STORAGE_KEYS.attempts, ownerScope),
    []
  );
}

export function saveUnifiedPYQResult(result: UnifiedAttemptResult, ownerScope?: string): void {
  const existing = listUnifiedPYQResults(ownerScope);
  const next = [result, ...existing.filter((r) => r.attemptId !== result.attemptId)].slice(0, 150);
  writeJson(getScopedPyqKey(PYQ_STORAGE_KEYS.attempts, ownerScope), next);
  markPYQAttemptCompleted(result.attemptId, ownerScope);
  clearActivePYQSession(result.paperId, ownerScope);
}

export function getUnifiedPYQResultById(
  id: string,
  ownerScope?: string
): UnifiedAttemptResult | null {
  return listUnifiedPYQResults(ownerScope).find((r) => r.id === id || r.attemptId === id) || null;
}

export function getPYQPaperStatsSummary() {
  const all = listAllPYQPapers();
  return {
    totalPapers: all.length,
    publishedPapers: all.filter((p) => p.status === 'published').length,
    draftPapers: all.filter((p) => p.status === 'draft').length,
    omrPapers: all.filter((p) => p.examMode === 'omr').length,
    cbtPapers: all.filter((p) => p.examMode === 'cbt').length,
    mockTests: all.filter((p) => p.paperType === 'mock').length,
  };
}
