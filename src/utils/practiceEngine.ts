import { SectionPerformance } from '../types/omr';

export interface MarkingSchemeOption {
  id: string;
  label: string;
  correct: number;
  wrong: number; // negative or 0, e.g. -1, -0.5, -(2/3), -0.25, 0
  /** Optional fractional penalty relative to question marks (e.g. 1/3 for UPSC Civil Services Prelims) */
  wrongFractionOfCorrect?: number;
}

export const MARKING_SCHEMES: MarkingSchemeOption[] = [
  { id: 'plus4-minus1', label: '+4 / -1 (NEET, JEE)', correct: 4, wrong: -1 },
  { id: 'plus5-minus1-cuet', label: '+5 / -1 (CUET — NTA)', correct: 5, wrong: -1 },
  { id: 'plus2-minus05-ssc', label: '+2 / -0.5 (SSC)', correct: 2, wrong: -0.5 },
  {
    id: 'upsc-prelims-one-third',
    label: '+2 / -1/3 (UPSC Prelims — minus 1/3 of question marks)',
    correct: 2,
    wrong: -(2 / 3),
    wrongFractionOfCorrect: 1 / 3,
  },
  {
    id: 'railway-rrb-one-third',
    label: '+1 / -1/3 (Railway / RRB)',
    correct: 1,
    wrong: -(1 / 3),
    wrongFractionOfCorrect: 1 / 3,
  },
  { id: 'plus1-minus025-banking', label: '+1 / -0.25 (Banking)', correct: 1, wrong: -0.25 },
  { id: 'plus1-zero', label: '+1 / 0 (CTET, TET, No Negative)', correct: 1, wrong: 0 },
];

export interface SectionRangeInput {
  name: string;
  startQ: number;
  endQ: number;
}

export interface PracticeEvaluationInput {
  answers: Record<number, string>;
  answerKey: Record<number, string>;
  totalQuestions: number;
  markingCorrect?: number;
  markingWrong?: number;
  /** Optional fractional penalty of question marks per wrong answer (e.g. 1/3 for UPSC Prelims) */
  wrongPenaltyFraction?: number;
  sections?: SectionRangeInput[];
  /** Optional allowed option labels (defaults to ['A','B','C','D','E'] to preserve existing scoring) */
  validOptions?: string[];
}

export interface PracticeEvaluationOutput {
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  score: number;
  maxScore: number;
  accuracy: number;
  percentage: number;
  markingCorrect: number;
  markingWrong: number;
  evaluatedQuestionsCount: number;
  notEvaluated: number;
  unkeyedAttempted: number;
  answerKeyStatus: 'complete' | 'partial' | 'missing';
  evaluationPending: boolean;
  sectionPerformance?: SectionPerformance[];
}

export function roundMarks(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMarksLabel(correct: number, wrong: number): string {
  let wrongPart = '0 Wrong';
  if (wrong !== 0) {
    const isRepeatingOneThird =
      correct > 0 &&
      Math.abs(wrong - roundMarks(wrong)) > 1e-4 &&
      Math.abs(wrong + correct / 3) < 1e-4;
    wrongPart = isRepeatingOneThird
      ? `${roundMarks(wrong)} (-1/3) Wrong`
      : `${roundMarks(wrong)} Wrong`;
  }
  return `+${roundMarks(correct)} Correct, ${wrongPart}`;
}

export function evaluatePracticeAttempt(input: PracticeEvaluationInput): PracticeEvaluationOutput {
  const totalQuestions = Math.max(1, Math.round(input.totalQuestions));
  const markingCorrect =
    typeof input.markingCorrect === 'number' && Number.isFinite(input.markingCorrect) && input.markingCorrect > 0
      ? input.markingCorrect
      : 4;
  const markingWrong =
    typeof input.wrongPenaltyFraction === 'number' &&
    Number.isFinite(input.wrongPenaltyFraction) &&
    input.wrongPenaltyFraction >= 0
      ? input.wrongPenaltyFraction === 0
        ? 0
        : -(markingCorrect * input.wrongPenaltyFraction)
      : typeof input.markingWrong === 'number' &&
          Number.isFinite(input.markingWrong) &&
          input.markingWrong <= 0
        ? input.markingWrong
        : -1;

  let correct = 0;
  let wrong = 0;
  let unattempted = 0;
  let attempted = 0;
  let evaluatedQuestionsCount = 0;
  let notEvaluated = 0;
  let unkeyedAttempted = 0;

  const allowedOptionsSet = new Set(
    (input.validOptions && input.validOptions.length >= 2
      ? input.validOptions
      : ['A', 'B', 'C', 'D', 'E']
    ).map((opt) => opt.trim().toUpperCase())
  );

  for (let q = 1; q <= totalQuestions; q++) {
    const studentAns = input.answers[q]?.trim().toUpperCase();
    const keyAns = input.answerKey[q]?.trim().toUpperCase();
    const hasValidKey = Boolean(keyAns && allowedOptionsSet.has(keyAns));

    if (studentAns) {
      attempted++;
    }

    if (!hasValidKey) {
      notEvaluated++;
      if (studentAns) {
        unkeyedAttempted++;
      }
      continue;
    }

    evaluatedQuestionsCount++;
    if (!studentAns) {
      unattempted++;
    } else if (studentAns === keyAns) {
      correct++;
    } else {
      wrong++;
    }
  }

  const answerKeyStatus: 'complete' | 'partial' | 'missing' =
    evaluatedQuestionsCount === 0
      ? 'missing'
      : evaluatedQuestionsCount < totalQuestions
      ? 'partial'
      : 'complete';
  const evaluationPending = answerKeyStatus !== 'complete';
  const maxScore =
    evaluatedQuestionsCount === 0 ? 0 : roundMarks(evaluatedQuestionsCount * markingCorrect);
  const score =
    evaluatedQuestionsCount === 0
      ? 0
      : roundMarks(correct * markingCorrect + wrong * markingWrong);
  const evaluatedAttempted = correct + wrong;
  const accuracy =
    evaluatedQuestionsCount > 0 && evaluatedAttempted > 0
      ? Math.round((correct / evaluatedAttempted) * 100)
      : 0;
  const percentage = maxScore > 0 ? Math.max(0, Math.round((score / maxScore) * 100)) : 0;

  let sectionPerformance: SectionPerformance[] | undefined;
  if (input.sections && input.sections.length > 0) {
    sectionPerformance = input.sections
      .filter((sec) => sec.startQ <= totalQuestions)
      .map((sec) => {
        const startQ = Math.max(1, sec.startQ);
        const endQ = Math.min(totalQuestions, sec.endQ);
        let sCorrect = 0;
        let sWrong = 0;
        let sUnattempted = 0;
        let sEvaluated = 0;
        let sNotEvaluated = 0;

        for (let q = startQ; q <= endQ; q++) {
          const sAns = input.answers[q]?.trim().toUpperCase();
          const kAns = input.answerKey[q]?.trim().toUpperCase();
          const hasKey = Boolean(kAns && allowedOptionsSet.has(kAns));
          if (!hasKey) {
            sNotEvaluated++;
            continue;
          }
          sEvaluated++;
          if (!sAns) {
            sUnattempted++;
          } else if (sAns === kAns) {
            sCorrect++;
          } else {
            sWrong++;
          }
        }

        const sTotalQ = Math.max(1, endQ - startQ + 1);
        const sScore =
          sEvaluated === 0 ? 0 : roundMarks(sCorrect * markingCorrect + sWrong * markingWrong);
        const sMax = sEvaluated === 0 ? 0 : roundMarks(sEvaluated * markingCorrect);
        const sEval = sCorrect + sWrong;
        const sAcc = sEvaluated > 0 && sEval > 0 ? Math.round((sCorrect / sEval) * 100) : 0;

        return {
          sectionName: sec.name,
          startQ,
          endQ,
          totalQuestions: sTotalQ,
          correct: sCorrect,
          wrong: sWrong,
          unattempted: sUnattempted,
          notEvaluated: sNotEvaluated,
          score: sScore,
          maxScore: sMax,
          accuracy: sAcc,
        };
      });
  }

  return {
    totalQuestions,
    attempted,
    correct,
    wrong,
    unattempted,
    score,
    maxScore,
    accuracy,
    percentage,
    markingCorrect,
    markingWrong,
    evaluatedQuestionsCount,
    notEvaluated,
    unkeyedAttempted,
    answerKeyStatus,
    evaluationPending,
    sectionPerformance,
  };
}

/**
 * Reconstruct section ranges from an existing SectionPerformance array
 * (handles legacy saved results that lacked explicit startQ/endQ by summing totalQuestions sequentially).
 */
export function inferSectionRanges(
  sections: SectionPerformance[] | undefined,
  totalQuestions: number
): SectionRangeInput[] | undefined {
  if (!sections || sections.length === 0) return undefined;
  let cursor = 1;
  return sections.map((sec) => {
    const startQ = typeof sec.startQ === 'number' && sec.startQ >= 1 ? sec.startQ : cursor;
    const endQ =
      typeof sec.endQ === 'number' && sec.endQ >= startQ
        ? Math.min(totalQuestions, sec.endQ)
        : Math.min(totalQuestions, startQ + Math.max(1, sec.totalQuestions) - 1);
    cursor = endQ + 1;
    return {
      name: sec.sectionName,
      startQ,
      endQ,
    };
  });
}

/**
 * Wall-clock deadline helper: computes remaining seconds strictly from deadlineAt - nowMs.
 */
export function computeRemainingSecondsFromDeadline(
  deadlineAt: number,
  nowMs: number = Date.now(),
  maxDurationSeconds?: number
): number {
  if (!Number.isFinite(deadlineAt)) return 0;
  const remaining = Math.ceil((deadlineAt - nowMs) / 1000);
  if (remaining <= 0) return 0;
  if (typeof maxDurationSeconds === 'number' && maxDurationSeconds > 0) {
    return Math.min(maxDurationSeconds, remaining);
  }
  return remaining;
}

export function getDefaultPracticeDurationMinutes(questionsCount: number): number {
  const q = Number.isFinite(questionsCount) ? Math.max(1, Math.round(questionsCount)) : 25;
  if (q <= 10) return q;
  if (q <= 20) return 15;
  if (q <= 25) return 25;
  if (q <= 30) return 30;
  if (q <= 50) return 45;
  if (q <= 75) return 75;
  if (q <= 100) return 90;
  if (q <= 120) return 120;
  if (q <= 150) return 150;
  return 180;
}

export const ALL_ALPHA_OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function normalizeOptionsCount(count?: number): 2 | 3 | 4 | 5 | 6 {
  if (typeof count !== 'number' || !Number.isFinite(count)) return 4;
  const clamped = Math.max(2, Math.min(6, Math.round(count)));
  return clamped as 2 | 3 | 4 | 5 | 6;
}

export function getOptionLabelsForCount(count?: number): string[] {
  return ALL_ALPHA_OPTION_LABELS.slice(0, normalizeOptionsCount(count));
}

export interface PracticeSessionResumeCheck {
  attemptId?: string;
  status?: 'in_progress' | 'completed';
}

/**
 * Ensures completed attempts are NEVER resumed as incomplete after reload or back-navigation.
 */
export function isSessionResumable(
  session: PracticeSessionResumeCheck | null | undefined,
  completedAttemptIds: ReadonlySet<string> | readonly string[]
): boolean {
  if (!session) return false;
  if (session.status === 'completed') return false;
  if (session.attemptId) {
    if (Array.isArray(completedAttemptIds)) {
      if (completedAttemptIds.includes(session.attemptId)) return false;
    } else if ((completedAttemptIds as ReadonlySet<string>).has(session.attemptId)) {
      return false;
    }
  }
  return true;
}

export function createAttemptId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `att_${Date.now()}_${rand}`;
}

export const COMPLETED_ATTEMPTS_STORAGE_KEY = 'omrwallah_completed_attempt_ids';
const ATTEMPT_SUBMIT_LOCK_PREFIX = 'omrwallah_attempt_submit_lock_';

export function getCompletedAttemptIdsFromStorage(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(COMPLETED_ATTEMPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function isAttemptCompletedAnywhere(attemptId: string): boolean {
  if (!attemptId) return false;
  return getCompletedAttemptIdsFromStorage().includes(attemptId);
}

/**
 * Cross-tab submission lock to prevent duplicate attempt submissions across browser tabs.
 */
export function acquireAttemptSubmitLock(
  attemptId: string,
  ownerToken: string,
  ttlMs = 15000
): boolean {
  if (!attemptId) return false;
  if (isAttemptCompletedAnywhere(attemptId)) return false;
  if (typeof localStorage === 'undefined') return true;

  const lockKey = `${ATTEMPT_SUBMIT_LOCK_PREFIX}${attemptId}`;
  const now = Date.now();
  try {
    const existingRaw = localStorage.getItem(lockKey);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw) as { owner?: string; expiresAt?: number };
      if (
        existing &&
        existing.owner &&
        existing.owner !== ownerToken &&
        typeof existing.expiresAt === 'number' &&
        existing.expiresAt > now
      ) {
        return false;
      }
    }
    localStorage.setItem(lockKey, JSON.stringify({ owner: ownerToken, expiresAt: now + ttlMs }));
    const verifyRaw = localStorage.getItem(lockKey);
    if (!verifyRaw) return false;
    const verified = JSON.parse(verifyRaw) as { owner?: string };
    return verified.owner === ownerToken;
  } catch {
    return true;
  }
}

export function releaseAttemptSubmitLock(attemptId: string, ownerToken?: string): void {
  if (!attemptId || typeof localStorage === 'undefined') return;
  const lockKey = `${ATTEMPT_SUBMIT_LOCK_PREFIX}${attemptId}`;
  try {
    if (ownerToken) {
      const existingRaw = localStorage.getItem(lockKey);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as { owner?: string };
        if (existing.owner && existing.owner !== ownerToken) return;
      }
    }
    localStorage.removeItem(lockKey);
  } catch {
    // ignore storage errors
  }
}

