import {
  CBTPaperQuestionSnapshot,
  CBTPaperRecord,
  CBTPaperVersionSnapshot,
  CBTValidationResult,
  PersistedCBTSession,
  QuestionBankRecord,
} from '../types/cbt';
import { UnifiedAttemptResult } from '../types/pyq';
import { DEMO_SSC_CBT_PAPER_RECORD } from '../data/demoCbtPaper';
import { appendAuditLog, slugifyText } from './adminDataService';
import { validatePaperRightsAuthorization } from '../utils/unifiedScoringEngine';
import { resolveAnswerType } from '../utils/answerModel';
import {
  getCachedCBTPapers,
  setCachedCBTPapers,
  writePaperToFirestore,
  deletePaperFromFirestore,
} from './cmsFirestoreService';

export const CBT_STORAGE_KEYS = {
  papers: 'omrwallah_v23_isolated_cbt_papers',
  attempts: 'omrwallah_v23_isolated_cbt_attempts',
  completedAttemptIds: 'omrwallah_v23_cbt_completed_attempt_ids',
  activeSessionPrefix: 'omrwallah_v23_cbt_session_',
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
    console.warn('CBT local storage write failed:', err);
  }
}

function cloneDeep<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function ensureDemoCbtSeeded(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  if (!localStorage.getItem(CBT_STORAGE_KEYS.papers)) {
    writeJson(CBT_STORAGE_KEYS.papers, [DEMO_SSC_CBT_PAPER_RECORD]);
  }
}

/**
 * Converts a Question Bank record into a detached immutable snapshot for embedding in a CBT paper.
 */
export function snapshotQuestionForCBTPaper(
  q: QuestionBankRecord,
  questionNo: number,
  sectionId: string,
  overrideMarks?: { marks?: number; negativeMarks?: number }
): CBTPaperQuestionSnapshot {
  const neg =
    typeof overrideMarks?.negativeMarks === 'number'
      ? overrideMarks.negativeMarks
      : q.negativeMarks;
  const resolvedAnswerType = resolveAnswerType(q);
  const isBonus = resolvedAnswerType === 'bonus' || Boolean(q.isBonus);
  return {
    questionNo,
    sourceQuestionId: q.id,
    sectionId,
    subject: q.subject,
    topic: q.topic,
    chapter: q.chapter,
    questionEn: q.questionEn,
    questionHi: q.questionHi,
    questionType: q.questionType,
    answerType: resolvedAnswerType,
    isBonus,
    options: q.options.map((o) => ({ ...o })),
    correctAnswers: isBonus
      ? q.options.map((o) => o.label.toUpperCase())
      : [...q.correctAnswers],
    isDropped: false,
    explanationEn: q.explanationEn,
    explanationHi: q.explanationHi,
    difficulty: q.difficulty,
    marks: typeof overrideMarks?.marks === 'number' && overrideMarks.marks > 0 ? overrideMarks.marks : q.marks,
    negativeMarks: neg > 0 ? -Math.abs(neg) : neg,
  };
}

export function listAllCBTPapers(): CBTPaperRecord[] {
  ensureDemoCbtSeeded();
  const rows = getCachedCBTPapers();
  return [...rows].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

/**
 * Resolves a CBT paper strictly to its immutable published version snapshot so
 * working draft edits OR Central Question Bank edits NEVER mutate live public papers.
 */
export function resolveImmutablePublishedCBTPaper(paper: CBTPaperRecord): CBTPaperRecord | null {
  if (paper.status !== 'published') return null;
  if (
    (paper as CBTPaperRecord & { __catalogSummary?: boolean }).__catalogSummary === true &&
    paper.publishedVersionNumber
  ) {
    return paper;
  }
  // Supabase hydrated paper: questions RPC se aaye hain, versions snapshot
  // hota hi nahi. Bina is check ke hydrated paper null ho jata tha aur
  // workspace 'CBT Paper Not Found' dikhata tha.
  if (
    (paper as CBTPaperRecord & { __supabaseQuestionsHydrated?: boolean })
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
    examMode: 'cbt',
    totalQuestions: snap.totalQuestions,
    totalMarks: snap.totalMarks,
    durationMinutes: snap.durationMinutes,
    marksPerCorrect: snap.marksPerCorrect,
    negativeMarks: snap.negativeMarks,
    droppedPolicy: snap.droppedPolicy,
    sections: cloneDeep(snap.sections),
    instructions: [...snap.instructions],
    officialSourceUrl: snap.officialSourceUrl,
    sourceAttribution: snap.sourceAttribution,
    copyrightOwnership: snap.copyrightOwnership ?? paper.copyrightOwnership,
    permissionEvidence: snap.permissionEvidence ?? paper.permissionEvidence,
    licenseType: snap.licenseType ?? paper.licenseType,
    redistributionPermission: snap.redistributionPermission ?? paper.redistributionPermission,
    questions: cloneDeep(snap.questions),
  };
}

export function listPublishedCBTPapers(filters?: {
  examSlug?: string;
  year?: number;
  language?: string;
  search?: string;
}): CBTPaperRecord[] {
  const all = listAllCBTPapers();
  const published = all
    .map(resolveImmutablePublishedCBTPaper)
    .filter((p): p is CBTPaperRecord => p !== null);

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
      const squash = (s: string) => s.toLowerCase().replace(/[\s\-_]+/g, '');
      if (!(hay.includes(q) || squash(hay).includes(squash(q)))) return false;
    }
    return true;
  });
}

export function getPublishedCBTPaperBySlug(
  examSlug: string,
  paperSlug: string
): CBTPaperRecord | null {
  return listPublishedCBTPapers({ examSlug }).find((p) => p.slug === paperSlug) || null;
}

export function getCBTPaperById(id: string): CBTPaperRecord | null {
  return listAllCBTPapers().find((p) => p.id === id) || null;
}

export function validateCBTPaperBeforePublish(paper: CBTPaperRecord): CBTValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!(paper.title || '').trim()) errors.push('Paper title is required.');
  if (!(paper.examId || '').trim() || !(paper.examSlug || '').trim()) {
    errors.push('Exam selection is required.');
  }
  if (!Number.isFinite(paper.durationMinutes) || paper.durationMinutes < 1) {
    errors.push('Duration must be at least 1 minute.');
  }
  if (!Number.isFinite(paper.marksPerCorrect) || paper.marksPerCorrect <= 0) {
    errors.push('Marks per correct answer must be greater than 0.');
  }
  if (!Number.isFinite(paper.negativeMarks) || paper.negativeMarks > 0) {
    errors.push('Negative marks must be 0 or negative (e.g. -0.5).');
  }

  const questions = Array.isArray(paper.questions) ? paper.questions : [];
  if (questions.length === 0) {
    errors.push('CBT paper must contain at least 1 question.');
  }

  questions.forEach((q, idx) => {
    const qNo = idx + 1;
    if (!(q.questionEn || '').trim() && !(q.questionHi || '').trim()) {
      errors.push(`Q${qNo}: Question text (English or Hindi) is required.`);
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      errors.push(`Q${qNo}: At least 2 options are required.`);
    } else {
      const validLabels = q.options.map((o) => o.label.toUpperCase());
      const hasBlankOpt = q.options.some((o) => !o.textEn.trim() && !o.textHi.trim());
      if (hasBlankOpt) {
        errors.push(`Q${qNo}: All options must have English or Hindi text.`);
      }
      const isBonusQ = Boolean(q.isBonus) || resolveAnswerType(q) === 'bonus';
      if (!q.isDropped && !isBonusQ) {
        if (!Array.isArray(q.correctAnswers) || q.correctAnswers.length === 0) {
          errors.push(`Q${qNo}: Correct answer is required (or mark question Bonus / Dropped).`);
        } else {
          const invalidAns = q.correctAnswers.filter(
            (a) => !validLabels.includes(a.toUpperCase())
          );
          if (invalidAns.length > 0) {
            errors.push(`Q${qNo}: Correct answer(s) [${invalidAns.join(', ')}] do not match options.`);
          }
          if (
            q.questionType === 'single_correct' &&
            q.correctAnswers.length > 1 &&
            q.answerType !== 'multi'
          ) {
            warnings.push(
              `Q${qNo}: Question has multiple accepted answers (${q.correctAnswers.join(' | ')}); any selected one will be awarded full marks.`
            );
          }
        }
      }
    }
    if (!Number.isFinite(q.marks) || q.marks <= 0) {
      errors.push(`Q${qNo}: Positive marks must be > 0.`);
    }
    if (!Number.isFinite(q.negativeMarks) || q.negativeMarks > 0) {
      errors.push(`Q${qNo}: Negative marks must be <= 0.`);
    }
  });

  // Validate sections cover 1..N without overlaps
  if (Array.isArray(paper.sections) && paper.sections.length > 0 && questions.length > 0) {
    const sorted = [...paper.sections].sort((a, b) => a.startQ - b.startQ);
    let expectedStart = 1;
    for (const sec of sorted) {
      if (sec.startQ > sec.endQ) {
        errors.push(`Section "${sec.name}": Start Q (${sec.startQ}) exceeds End Q (${sec.endQ}).`);
      }
      if (sec.startQ < expectedStart) {
        errors.push(`Section "${sec.name}" overlaps a previous section at Q${sec.startQ}.`);
      }
      if (sec.endQ > questions.length) {
        errors.push(
          `Section "${sec.name}" ends at Q${sec.endQ} but paper only has ${questions.length} question(s).`
        );
      }
      expectedStart = Math.max(expectedStart, sec.endQ + 1);
    }
    if (expectedStart <= questions.length) {
      warnings.push(
        `Questions Q${expectedStart}–Q${questions.length} are outside defined sections and will use paper-level default marking.`
      );
    }
  }

  // Rights & Copyright Authorization Gate (Blocks unauthorized third-party publication)
  const rightsCheck = validatePaperRightsAuthorization({
    paperType: paper.paperType,
    isDemonstration: paper.isDemonstration,
    copyrightOwnership: paper.copyrightOwnership,
    officialSourceUrl: paper.officialSourceUrl,
    permissionEvidence: paper.permissionEvidence,
    licenseType: paper.licenseType,
    redistributionPermission: paper.redistributionPermission,
  });
  errors.push(...rightsCheck.errors);
  warnings.push(...rightsCheck.warnings);

  if (!(paper.seoTitle || '').trim()) {
    warnings.push('SEO title is empty; a default title will be generated.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    questionCount: questions.length,
  };
}

export function saveCBTPaperDraft(
  input: Omit<
    CBTPaperRecord,
    'id' | 'createdAt' | 'updatedAt' | 'versions' | 'currentVersion' | 'status'
  > & {
    id?: string;
    status?: CBTPaperRecord['status'];
  },
  actor: { uid: string; email: string }
): CBTPaperRecord {
  const papers = listAllCBTPapers();
  const now = new Date().toISOString();
  const existing = input.id ? papers.find((p) => p.id === input.id) : undefined;
  const cleanSlug =
    slugifyText(input.slug || `${input.examSlug}-${input.title}`) || `cbt-paper-${Date.now()}`;
  const canonicalPath = input.canonicalPath?.trim() || `/cbt/${input.examSlug}/${cleanSlug}`;

  const normalizedQuestions: CBTPaperQuestionSnapshot[] = (input.questions || []).map((q, idx) => ({
    ...cloneDeep(q),
    questionNo: idx + 1,
    negativeMarks: q.negativeMarks > 0 ? -Math.abs(q.negativeMarks) : q.negativeMarks,
  }));

  const computedTotalQuestions = normalizedQuestions.length;
  const computedTotalMarks = Number(
    normalizedQuestions.reduce((sum, q) => sum + (q.marks > 0 ? q.marks : input.marksPerCorrect), 0).toFixed(2)
  );

  const record: CBTPaperRecord = existing
    ? {
        ...existing,
        ...input,
        id: existing.id,
        examMode: 'cbt',
        slug: cleanSlug,
        canonicalPath,
        questions: normalizedQuestions,
        totalQuestions: computedTotalQuestions,
        totalMarks: computedTotalMarks,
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
        id: input.id || `cbt-${cleanSlug}-${Date.now().toString(36).slice(-4)}`,
        examMode: 'cbt',
        slug: cleanSlug,
        canonicalPath,
        questions: normalizedQuestions,
        totalQuestions: computedTotalQuestions,
        totalMarks: computedTotalMarks,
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

  setCachedCBTPapers(next);

  // Persist to Firestore backend
  writePaperToFirestore(record, actor).catch((err) => {
    console.warn('Firestore CBT paper draft write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: existing ? 'cbt_paper.update' : 'cbt_paper.create',
    entityType: 'cbt_paper',
    entityId: record.id,
    summary: `${existing ? 'Updated draft of' : 'Created draft'} CBT paper "${record.title}" (${record.totalQuestions} Qs, ${record.totalMarks} Marks)`,
  });

  return record;
}

export function publishCBTPaper(
  paperId: string,
  actor: { uid: string; email: string }
): { ok: boolean; validation: CBTValidationResult; paper?: CBTPaperRecord } {
  const papers = listAllCBTPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) {
    return {
      ok: false,
      validation: { valid: false, errors: ['CBT paper not found.'], warnings: [], questionCount: 0 },
    };
  }

  const validation = validateCBTPaperBeforePublish(target);
  if (!validation.valid) {
    return { ok: false, validation };
  }

  const now = new Date().toISOString();
  const nextVersionNum = (target.currentVersion || 0) + 1;

  const snapshot: CBTPaperVersionSnapshot = {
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
    examMode: 'cbt',
    totalQuestions: target.questions.length,
    totalMarks: target.totalMarks,
    durationMinutes: target.durationMinutes,
    marksPerCorrect: target.marksPerCorrect,
    negativeMarks: target.negativeMarks,
    droppedPolicy: target.droppedPolicy,
    sections: cloneDeep(target.sections),
    instructions: [...target.instructions],
    officialSourceUrl: target.officialSourceUrl,
    sourceAttribution: target.sourceAttribution,
    copyrightOwnership: target.copyrightOwnership,
    permissionEvidence: target.permissionEvidence,
    licenseType: target.licenseType,
    redistributionPermission: target.redistributionPermission,
    questions: cloneDeep(target.questions),
  };

  const updated: CBTPaperRecord = {
    ...target,
    status: 'published',
    currentVersion: nextVersionNum,
    publishedVersionNumber: nextVersionNum,
    versions: [...(target.versions || []), snapshot],
    publishedAt: now,
    updatedAt: now,
  };

  const next = papers.map((p) => (p.id === paperId ? updated : p));
  setCachedCBTPapers(next);

  // Persist published CBT paper and immutable version to Firestore
  writePaperToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore CBT paper publish failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'cbt_paper.publish',
    entityType: 'cbt_paper',
    entityId: updated.id,
    summary: `Published immutable CBT v${nextVersionNum} of "${updated.title}" (${updated.questions.length} snapshotted Qs)`,
  });

  return { ok: true, validation, paper: updated };
}

export function unpublishCBTPaper(
  paperId: string,
  actor: { uid: string; email: string }
): CBTPaperRecord | null {
  const papers = listAllCBTPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) return null;

  const updated: CBTPaperRecord = {
    ...target,
    status: 'draft',
    updatedAt: new Date().toISOString(),
  };

  const next = papers.map((p) => (p.id === paperId ? updated : p));
  setCachedCBTPapers(next);

  // Persist unpublish to Firestore backend
  writePaperToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore CBT paper unpublish failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'cbt_paper.unpublish',
    entityType: 'cbt_paper',
    entityId: paperId,
    summary: `Unpublished CBT paper "${updated.title}" back to draft`,
  });

  return updated;
}

export function archiveCBTPaper(
  paperId: string,
  actor: { uid: string; email: string }
): CBTPaperRecord | null {
  const papers = listAllCBTPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) return null;

  const updated: CBTPaperRecord = {
    ...target,
    status: 'archived',
    updatedAt: new Date().toISOString(),
  };

  const next = papers.map((p) => (p.id === paperId ? updated : p));
  setCachedCBTPapers(next);

  // Persist archive to Firestore backend
  writePaperToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore CBT paper archive failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'cbt_paper.archive',
    entityType: 'cbt_paper',
    entityId: paperId,
    summary: `Archived CBT paper "${updated.title}" (immutable snapshots preserved)`,
  });

  return updated;
}

export function deleteDraftCBTPaper(
  paperId: string,
  actor: { uid: string; email: string }
): { ok: boolean; reason?: string } {
  const papers = listAllCBTPapers();
  const target = papers.find((p) => p.id === paperId);
  if (!target) return { ok: false, reason: 'CBT paper not found.' };
  if (target.versions && target.versions.length > 0) {
    return {
      ok: false,
      reason:
        'Published/versioned CBT papers cannot be hard-deleted to protect historical student attempts. Archive instead.',
    };
  }

  const next = papers.filter((p) => p.id !== paperId);
  setCachedCBTPapers(next);

  // Persist delete to Firestore backend
  deletePaperFromFirestore(paperId).catch((err) => {
    console.warn('Firestore CBT paper delete failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'cbt_paper.delete',
    entityType: 'cbt_paper',
    entityId: paperId,
    summary: `Deleted unpublished draft CBT paper "${target.title}"`,
  });

  return { ok: true };
}

// ============================================================================
// Student CBT Session Persistence & Completed Attempts Store (Per-UID Scoped)
// ============================================================================

function normalizeCbtOwnerScope(ownerScope?: string): string {
  const raw = (ownerScope || '').trim();
  if (!raw || raw === 'guest') return 'guest';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getScopedCbtKey(baseKey: string, ownerScope?: string): string {
  const scope = normalizeCbtOwnerScope(ownerScope);
  return scope === 'guest' ? baseKey : `${baseKey}_${scope}`;
}

function getScopedCbtSessionKey(paperId: string, ownerScope?: string): string {
  const scope = normalizeCbtOwnerScope(ownerScope);
  return scope === 'guest'
    ? `${CBT_STORAGE_KEYS.activeSessionPrefix}${paperId}`
    : `${CBT_STORAGE_KEYS.activeSessionPrefix}${scope}_${paperId}`;
}

export function getCompletedCBTAttemptIds(ownerScope?: string): string[] {
  return readJson<string[]>(
    getScopedCbtKey(CBT_STORAGE_KEYS.completedAttemptIds, ownerScope),
    []
  );
}

export function markCBTAttemptCompleted(attemptId: string, ownerScope?: string): void {
  const existing = getCompletedCBTAttemptIds(ownerScope);
  if (!existing.includes(attemptId)) {
    writeJson(
      getScopedCbtKey(CBT_STORAGE_KEYS.completedAttemptIds, ownerScope),
      [attemptId, ...existing].slice(0, 300)
    );
  }
}

export function saveActiveCBTSession(session: PersistedCBTSession, ownerScope?: string): void {
  writeJson(getScopedCbtSessionKey(session.paperId, ownerScope), session);
}

export function loadActiveCBTSession(
  paperId: string,
  ownerScope?: string
): PersistedCBTSession | null {
  const session = readJson<PersistedCBTSession | null>(
    getScopedCbtSessionKey(paperId, ownerScope),
    null
  );
  if (!session) return null;
  if (session.status === 'completed') return null;
  if (getCompletedCBTAttemptIds(ownerScope).includes(session.attemptId)) return null;
  return session;
}

export function clearActiveCBTSession(paperId: string, ownerScope?: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getScopedCbtSessionKey(paperId, ownerScope));
  } catch {}
}

export function listUnifiedCBTResults(ownerScope?: string): UnifiedAttemptResult[] {
  return readJson<UnifiedAttemptResult[]>(
    getScopedCbtKey(CBT_STORAGE_KEYS.attempts, ownerScope),
    []
  );
}

export function saveUnifiedCBTResult(result: UnifiedAttemptResult, ownerScope?: string): void {
  const existing = listUnifiedCBTResults(ownerScope);
  const next = [result, ...existing.filter((r) => r.attemptId !== result.attemptId)].slice(0, 150);
  writeJson(getScopedCbtKey(CBT_STORAGE_KEYS.attempts, ownerScope), next);
  markCBTAttemptCompleted(result.attemptId, ownerScope);
  clearActiveCBTSession(result.paperId, ownerScope);
}

