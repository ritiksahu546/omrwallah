import {
  AnswerKeyEntry,
  ContentLicenseType,
  CopyrightOwnership,
  DroppedQuestionPolicy,
  PYQPaperRecord,
  PYQValidationResult,
  PaperSectionConfig,
  PaperType,
  PdfSourceType,
  RedistributionPermission,
  UnifiedAttemptResult,
  UnifiedQuestionReview,
  UnifiedSectionScore,
  UnifiedSubjectScore,
} from '../types/pyq';
import { CBTPaperRecord } from '../types/cbt';
import { TestResult } from '../types/omr';
import { roundMarks } from './practiceEngine';
import { isBonusAnswerToken, resolveAnswerType } from './answerModel';
import { canonicalSubjectName, normalizeSubjectKey } from './subjectNormalization';

export interface UnifiedEvaluationInput {
  attemptId: string;
  paperId: string;
  paperVersion: number;
  paperSlug?: string;
  examId: string;
  examSlug: string;
  examName: string;
  examCategory: string;
  paperType: PYQPaperRecord['paperType'];
  examMode: PYQPaperRecord['examMode'];
  isDemonstration: boolean;
  isLocalStudentPdf?: boolean;
  paperTitle: string;
  totalQuestions: number;
  durationMinutes: number;
  timeTakenSeconds: number;
  marksPerCorrect: number;
  negativeMarks: number; // <= 0
  optionsCount?: 4 | 5 | 6;
  optionLabels?: string[];
  droppedPolicy: DroppedQuestionPolicy;
  sections?: PaperSectionConfig[];
  answers: Record<number, string>;
  answerKey: Record<number, AnswerKeyEntry>;
  submissionReason?: 'manual' | 'auto_timer';
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function describeDroppedPolicy(policy: DroppedQuestionPolicy): string {
  switch (policy) {
    case 'bonus_all':
      return 'Dropped questions award configured bonus marks to all candidates. Maximum marks stay unchanged, and dropped questions are excluded from the accuracy denominator.';
    case 'bonus_attempted':
      return 'Dropped questions award configured bonus marks only to candidates who attempted them. Maximum marks stay unchanged, and dropped questions are excluded from the accuracy denominator.';
    case 'exclude_from_max':
      return 'Dropped questions award 0 marks and are excluded from both maximum marks and the accuracy denominator.';
  }
}

export function normalizeOptionToken(raw: string | undefined | null): string {
  return String(raw || '').trim().toUpperCase();
}

function findSectionForQuestion(
  qNo: number,
  sections: PaperSectionConfig[] | undefined
): PaperSectionConfig | undefined {
  if (!sections || sections.length === 0) return undefined;
  return sections.find((sec) => qNo >= sec.startQ && qNo <= sec.endQ);
}

/**
 * Unified scoring engine for Phase 2 OMR PYQ attempts (designed as the shared
 * foundation for Phase 3 CBT and Phase 4 Mock Tests).
 *
 * Guarantees:
 * - Supports section-specific positive/negative marking overrides.
 * - Supports multiple accepted answers per question (e.g. ['A', 'C']).
 * - Supports dropped questions and configurable bonus marks under 3 explicit policies.
 * - Accuracy denominator is strictly evaluated attempted questions (correct + incorrect),
 *   preventing dropped questions from inflating or penalizing accuracy.
 * - Never divides by zero; handles partial attempts, zero attempts, and negative net scores safely.
 */
export function evaluateUnifiedAttempt(input: UnifiedEvaluationInput): UnifiedAttemptResult {
  const totalQuestions = Math.max(1, Math.round(input.totalQuestions));
  const defaultPositive =
    Number.isFinite(input.marksPerCorrect) && input.marksPerCorrect > 0
      ? input.marksPerCorrect
      : 1;
  // Magnitude (0.25) aaye to bhi penalty lage — purana cached catalog
  // positive bhejta tha aur CBT scoring me negative 0 ho jata tha.
  const defaultNegative = Number.isFinite(input.negativeMarks)
    ? -Math.abs(input.negativeMarks)
    : 0;
  const policy: DroppedQuestionPolicy = input.droppedPolicy || 'bonus_all';

  const effectiveSections: PaperSectionConfig[] =
    input.sections && input.sections.length > 0
      ? input.sections
      : [
          {
            id: 'sec-general',
            name: 'Full Paper',
            subject: input.examName || 'General',
            startQ: 1,
            endQ: totalQuestions,
            marksPerCorrect: defaultPositive,
            negativeMarks: defaultNegative,
          },
        ];

  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;
  let dropped = 0;
  let notEvaluated = 0;
  let evaluatedQuestionsCount = 0;

  let maximumMarks = 0;
  let positiveMarks = 0;
  let negativeMarksTotal = 0; // stored as non-negative magnitude for display (deducted from score)
  let bonusMarksTotal = 0;

  const questionReviews: UnifiedQuestionReview[] = [];

  for (let qNo = 1; qNo <= totalQuestions; qNo++) {
    const sec = findSectionForQuestion(qNo, effectiveSections);
    const secName = sec?.name || 'General';
    const entry = input.answerKey[qNo];
    const qMarksCorrect =
      typeof entry?.marks === 'number' && entry.marks > 0
        ? entry.marks
        : typeof sec?.marksPerCorrect === 'number' && sec.marksPerCorrect > 0
        ? sec.marksPerCorrect
        : defaultPositive;
    const qMarksWrong =
      typeof entry?.negativeMarks === 'number' && Number.isFinite(entry.negativeMarks)
        ? -Math.abs(entry.negativeMarks)
        : typeof sec?.negativeMarks === 'number' && Number.isFinite(sec.negativeMarks)
        ? -Math.abs(sec.negativeMarks)
        : defaultNegative;

    const subject = entry?.subject || sec?.subject || secName;
    const rawStudentTokens = String(input.answers[qNo] || '')
      .split(/[,|]+/)
      .map((t) => normalizeOptionToken(t))
      .filter(Boolean);
    const uniqueStudentTokens = Array.from(new Set(rawStudentTokens)).sort();
    const studentAns = uniqueStudentTokens.length > 0 ? uniqueStudentTokens.join(',') : null;
    const acceptedAnswers = Array.isArray(entry?.acceptedAnswers)
      ? Array.from(
          new Set(entry.acceptedAnswers.map((a) => normalizeOptionToken(a)).filter(Boolean))
        ).sort()
      : [];
    const isDropped = Boolean(entry?.isDropped);
    const resolvedAnswerType = resolveAnswerType(entry || {});
    const isBonusQuestion = !isDropped && (Boolean(entry?.isBonus) || resolvedAnswerType === 'bonus');
    const isExactSetMultipleCorrect =
      !isBonusQuestion &&
      entry?.questionType === 'multiple_correct' &&
      entry?.answerType !== 'multi';

    if (studentAns) {
      attempted++;
    }

    if (isBonusQuestion) {
      evaluatedQuestionsCount++;
      const configuredBonus =
        typeof entry?.bonusMarks === 'number' && Number.isFinite(entry.bonusMarks) && entry.bonusMarks >= 0
          ? entry.bonusMarks
          : qMarksCorrect;
      maximumMarks += qMarksCorrect;

      if (studentAns) {
        correct++;
        positiveMarks += configuredBonus;
        questionReviews.push({
          questionNo: qNo,
          sectionName: secName,
          subject,
          studentAnswer: studentAns,
          acceptedAnswers,
          answerType: 'bonus',
          isBonus: true,
          isDropped: false,
          status: 'correct',
          marksAwarded: roundMarks(configuredBonus),
          maxQuestionMarks: roundMarks(qMarksCorrect),
          explanation: entry?.explanation,
          explanationHi: entry?.explanationHi,
          questionText: entry?.questionText,
          questionTextHi: entry?.questionTextHi,
          options: entry?.options,
          questionType: entry?.questionType || 'single_correct',
        });
      } else {
        dropped++;
        bonusMarksTotal += configuredBonus;
        questionReviews.push({
          questionNo: qNo,
          sectionName: secName,
          subject,
          studentAnswer: null,
          acceptedAnswers,
          answerType: 'bonus',
          isBonus: true,
          isDropped: false,
          status: 'bonus',
          marksAwarded: roundMarks(configuredBonus),
          maxQuestionMarks: roundMarks(qMarksCorrect),
          explanation: entry?.explanation,
          explanationHi: entry?.explanationHi,
          questionText: entry?.questionText,
          questionTextHi: entry?.questionTextHi,
          options: entry?.options,
          questionType: entry?.questionType || 'single_correct',
        });
      }
      continue;
    }

    if (isDropped) {
      evaluatedQuestionsCount++;
      dropped++;
      const configuredBonus =
        typeof entry?.bonusMarks === 'number' && Number.isFinite(entry.bonusMarks) && entry.bonusMarks >= 0
          ? entry.bonusMarks
          : qMarksCorrect;

      let awarded = 0;
      let contributesToMax = qMarksCorrect;

      if (policy === 'bonus_all') {
        awarded = configuredBonus;
        bonusMarksTotal += awarded;
      } else if (policy === 'bonus_attempted') {
        if (studentAns) {
          awarded = configuredBonus;
          bonusMarksTotal += awarded;
        }
      } else if (policy === 'exclude_from_max') {
        awarded = 0;
        contributesToMax = 0;
      }

      maximumMarks += contributesToMax;

      questionReviews.push({
        questionNo: qNo,
        sectionName: secName,
        subject,
        studentAnswer: studentAns,
        acceptedAnswers,
        answerType: resolvedAnswerType,
        isBonus: false,
        isDropped: true,
        status: 'dropped',
        marksAwarded: roundMarks(awarded),
        maxQuestionMarks: roundMarks(contributesToMax),
        explanation: entry?.explanation,
        explanationHi: entry?.explanationHi,
        questionText: entry?.questionText,
        questionTextHi: entry?.questionTextHi,
        options: entry?.options,
        questionType: entry?.questionType || (isExactSetMultipleCorrect ? 'multiple_correct' : 'single_correct'),
      });
      continue;
    }

    // Questions without an answer key entry are NEVER counted as unattempted or added to maximumMarks
    if (acceptedAnswers.length === 0) {
      notEvaluated++;
      questionReviews.push({
        questionNo: qNo,
        sectionName: secName,
        subject,
        studentAnswer: studentAns,
        acceptedAnswers: [],
        answerType: resolvedAnswerType,
        isBonus: false,
        isDropped: false,
        status: 'not_evaluated',
        marksAwarded: 0,
        maxQuestionMarks: 0,
        explanation: entry?.explanation,
        explanationHi: entry?.explanationHi,
        questionText: entry?.questionText,
        questionTextHi: entry?.questionTextHi,
        options: entry?.options,
        questionType: entry?.questionType || (isExactSetMultipleCorrect ? 'multiple_correct' : 'single_correct'),
      });
      continue;
    }

    evaluatedQuestionsCount++;
    maximumMarks += qMarksCorrect;

    const isAnswerCorrect = (() => {
      if (!studentAns || acceptedAnswers.length === 0) return false;
      if (isExactSetMultipleCorrect) {
        return (
          uniqueStudentTokens.length === acceptedAnswers.length &&
          uniqueStudentTokens.every((tok, idx) => tok === acceptedAnswers[idx])
        );
      }
      return uniqueStudentTokens.length === 1 && acceptedAnswers.includes(uniqueStudentTokens[0]);
    })();

    if (!studentAns) {
      unattempted++;
      questionReviews.push({
        questionNo: qNo,
        sectionName: secName,
        subject,
        studentAnswer: studentAns,
        acceptedAnswers,
        answerType: resolvedAnswerType,
        isBonus: false,
        isDropped: false,
        status: 'unattempted',
        marksAwarded: 0,
        maxQuestionMarks: roundMarks(qMarksCorrect),
        explanation: entry?.explanation,
        explanationHi: entry?.explanationHi,
        questionText: entry?.questionText,
        questionTextHi: entry?.questionTextHi,
        options: entry?.options,
        questionType: entry?.questionType || (isExactSetMultipleCorrect ? 'multiple_correct' : 'single_correct'),
      });
    } else if (isAnswerCorrect) {
      correct++;
      positiveMarks += qMarksCorrect;
      questionReviews.push({
        questionNo: qNo,
        sectionName: secName,
        subject,
        studentAnswer: studentAns,
        acceptedAnswers,
        answerType: resolvedAnswerType,
        isBonus: false,
        isDropped: false,
        status: 'correct',
        marksAwarded: roundMarks(qMarksCorrect),
        maxQuestionMarks: roundMarks(qMarksCorrect),
        explanation: entry?.explanation,
        explanationHi: entry?.explanationHi,
        questionText: entry?.questionText,
        questionTextHi: entry?.questionTextHi,
        options: entry?.options,
        questionType: entry?.questionType || (isExactSetMultipleCorrect ? 'multiple_correct' : 'single_correct'),
      });
    } else {
      incorrect++;
      const penaltyMagnitude = Math.abs(qMarksWrong);
      negativeMarksTotal += penaltyMagnitude;
      questionReviews.push({
        questionNo: qNo,
        sectionName: secName,
        subject,
        studentAnswer: studentAns,
        acceptedAnswers,
        answerType: resolvedAnswerType,
        isBonus: false,
        isDropped: false,
        status: 'incorrect',
        marksAwarded: roundMarks(qMarksWrong),
        maxQuestionMarks: roundMarks(qMarksCorrect),
        explanation: entry?.explanation,
        explanationHi: entry?.explanationHi,
        questionText: entry?.questionText,
        questionTextHi: entry?.questionTextHi,
        options: entry?.options,
        questionType: entry?.questionType || (isExactSetMultipleCorrect ? 'multiple_correct' : 'single_correct'),
      });
    }
  }

  maximumMarks = roundMarks(maximumMarks);
  positiveMarks = roundMarks(positiveMarks);
  negativeMarksTotal = roundMarks(negativeMarksTotal);
  bonusMarksTotal = roundMarks(bonusMarksTotal);
  const finalScore = roundMarks(positiveMarks + bonusMarksTotal - negativeMarksTotal);

  const evaluatedAttempted = correct + incorrect;
  const accuracy =
    evaluatedAttempted > 0 ? roundMarks((correct / evaluatedAttempted) * 100) : 0;
  const percentage =
    maximumMarks > 0 ? roundMarks((finalScore / maximumMarks) * 100) : 0;

  // Build section-wise breakdown
  const sectionPerformance: UnifiedSectionScore[] = effectiveSections
    .filter((sec) => sec.startQ <= totalQuestions)
    .map((sec) => {
      const startQ = Math.max(1, sec.startQ);
      const endQ = Math.min(totalQuestions, sec.endQ);
      const reviews = questionReviews.filter(
        (r) => r.questionNo >= startQ && r.questionNo <= endQ
      );

      let sAttempted = 0;
      let sCorrect = 0;
      let sIncorrect = 0;
      let sUnattempted = 0;
      let sDropped = 0;
      let sNotEvaluated = 0;
      let sPos = 0;
      let sNeg = 0;
      let sBonus = 0;
      let sMax = 0;

      for (const r of reviews) {
        if (r.studentAnswer) sAttempted++;
        sMax += r.maxQuestionMarks;
        if (r.status === 'correct') {
          sCorrect++;
          sPos += r.marksAwarded;
        } else if (r.status === 'incorrect') {
          sIncorrect++;
          sNeg += Math.abs(r.marksAwarded);
        } else if (r.status === 'dropped' || r.status === 'bonus') {
          sDropped++;
          sBonus += r.marksAwarded;
        } else if (r.status === 'not_evaluated') {
          sNotEvaluated++;
        } else {
          sUnattempted++;
        }
      }

      const sScore = roundMarks(sPos + sBonus - sNeg);
      const sMaxRounded = roundMarks(sMax);
      const sEval = sCorrect + sIncorrect;
      const sAccuracy = sEval > 0 ? roundMarks((sCorrect / sEval) * 100) : 0;
      const sPct = sMaxRounded > 0 ? roundMarks((sScore / sMaxRounded) * 100) : 0;

      return {
        sectionName: sec.name,
        subject: sec.subject || sec.name,
        startQ,
        endQ,
        totalQuestions: reviews.length,
        attempted: sAttempted,
        correct: sCorrect,
        incorrect: sIncorrect,
        unattempted: sUnattempted,
        dropped: sDropped,
        ...(sNotEvaluated > 0 ? { notEvaluated: sNotEvaluated } : {}),
        positiveMarks: roundMarks(sPos),
        negativeMarks: roundMarks(sNeg),
        bonusMarks: roundMarks(sBonus),
        score: sScore,
        maxScore: sMaxRounded,
        accuracy: sAccuracy,
        percentage: sPct,
      };
    });

  // Aggregate subject-wise performance
  const subjectBuckets = new Map<
    string,
    { displayName: string; reviews: UnifiedQuestionReview[] }
  >();
  for (const rev of questionReviews) {
    const displayName = canonicalSubjectName(rev.subject || rev.sectionName || 'General');
    const key = normalizeSubjectKey(displayName) || 'general';
    const existing = subjectBuckets.get(key) || { displayName, reviews: [] };
    existing.reviews.push(rev);
    subjectBuckets.set(key, existing);
  }

  const subjectPerformance: UnifiedSubjectScore[] = Array.from(subjectBuckets.values()).map(
    ({ displayName: subject, reviews }) => {
      let subAttempted = 0;
      let subCorrect = 0;
      let subIncorrect = 0;
      let subUnattempted = 0;
      let subDropped = 0;
      let subNotEvaluated = 0;
      let subScore = 0;
      let subMax = 0;

      for (const r of reviews) {
        if (r.studentAnswer) subAttempted++;
        subMax += r.maxQuestionMarks;
        subScore += r.marksAwarded;
        if (r.status === 'correct') subCorrect++;
        else if (r.status === 'incorrect') subIncorrect++;
        else if (r.status === 'dropped' || r.status === 'bonus') subDropped++;
        else if (r.status === 'not_evaluated') subNotEvaluated++;
        else subUnattempted++;
      }

      const subScoreRounded = roundMarks(subScore);
      const subMaxRounded = roundMarks(subMax);
      const subEval = subCorrect + subIncorrect;
      const subAcc = subEval > 0 ? roundMarks((subCorrect / subEval) * 100) : 0;
      const subPct = subMaxRounded > 0 ? roundMarks((subScoreRounded / subMaxRounded) * 100) : 0;

      return {
        subject,
        totalQuestions: reviews.length,
        attempted: subAttempted,
        correct: subCorrect,
        incorrect: subIncorrect,
        unattempted: subUnattempted,
        dropped: subDropped,
        ...(subNotEvaluated > 0 ? { notEvaluated: subNotEvaluated } : {}),
        score: subScoreRounded,
        maxScore: subMaxRounded,
        accuracy: subAcc,
        percentage: subPct,
      };
    }
  );

  const nowIso = new Date().toISOString();
  const safeTimeTaken = Math.max(0, Math.round(input.timeTakenSeconds));

  return {
    id: `pyq-res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    attemptId: input.attemptId,
    paperId: input.paperId,
    paperVersion: input.paperVersion,
    paperSlug: input.paperSlug,
    examId: input.examId,
    examSlug: input.examSlug,
    examName: input.examName,
    examCategory: input.examCategory,
    paperType: input.paperType,
    examMode: input.examMode,
    isDemonstration: input.isDemonstration,
    isLocalStudentPdf: input.isLocalStudentPdf,
    paperTitle: input.paperTitle,
    date: new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    submittedAt: nowIso,
    submissionReason: input.submissionReason || 'manual',

    totalQuestions,
    attempted,
    correct,
    incorrect,
    unattempted,
    dropped,
    notEvaluated,
    evaluatedQuestionsCount,
    answerKeyStatus:
      evaluatedQuestionsCount === 0
        ? 'missing'
        : evaluatedQuestionsCount < totalQuestions
        ? 'partial'
        : 'complete',

    maximumMarks,
    positiveMarks,
    negativeMarks: negativeMarksTotal,
    bonusMarks: bonusMarksTotal,
    finalScore,
    percentage,
    accuracy,

    timeTakenSeconds: safeTimeTaken,
    timeTakenFormatted: formatDurationSeconds(safeTimeTaken),
    durationMinutes: input.durationMinutes,

    marksPerCorrect: defaultPositive,
    negativeMarkingPerWrong: defaultNegative,
    ...(input.optionsCount ? { optionsCount: input.optionsCount } : {}),
    ...(input.optionLabels && input.optionLabels.length > 0
      ? { optionLabels: [...input.optionLabels] }
      : {}),
    droppedPolicy: policy,
    droppedPolicyExplanation: describeDroppedPolicy(policy),

    answers: { ...input.answers },
    sectionPerformance,
    subjectPerformance,
    questionReviews,
    verifiedByServer: false,
    scoringSource: 'client_practice',
  };
}

/**
 * Convenience wrapper to evaluate a PYQPaperRecord directly using evaluateUnifiedAttempt.
 */
export function evaluatePaperAttempt(params: {
  attemptId: string;
  paper: PYQPaperRecord;
  answers: Record<number, string>;
  timeTakenSeconds: number;
  submissionReason?: 'manual' | 'auto_timer';
  paperVersion?: number;
  isLocalStudentPdf?: boolean;
}): UnifiedAttemptResult {
  const { paper } = params;
  return evaluateUnifiedAttempt({
    attemptId: params.attemptId,
    paperId: paper.id,
    paperVersion: params.paperVersion ?? paper.publishedVersionNumber ?? paper.currentVersion ?? 1,
    paperSlug: paper.slug,
    examId: paper.examId,
    examSlug: paper.examSlug,
    examName: paper.examName,
    examCategory: paper.categoryId,
    paperType: paper.paperType,
    examMode: paper.examMode,
    isDemonstration: Boolean(paper.isDemonstration || paper.paperType === 'demonstration'),
    isLocalStudentPdf: params.isLocalStudentPdf,
    paperTitle: paper.title,
    totalQuestions: paper.totalQuestions,
    durationMinutes: paper.durationMinutes,
    timeTakenSeconds: params.timeTakenSeconds,
    marksPerCorrect: paper.marksPerCorrect,
    negativeMarks: paper.negativeMarks,
    optionsCount:
      paper.optionsCount === 6 || paper.optionsCount === 5 ? paper.optionsCount : 4,
    optionLabels:
      Array.isArray(paper.optionLabels) && paper.optionLabels.length >= 4
        ? [...paper.optionLabels]
        : ['A', 'B', 'C', 'D', 'E', 'F'].slice(
            0,
            paper.optionsCount === 6 || paper.optionsCount === 5 ? paper.optionsCount : 4
          ),
    droppedPolicy: paper.droppedPolicy,
    sections: paper.sections,
    answers: params.answers,
    answerKey: paper.answerKey || {},
    submissionReason: params.submissionReason || 'manual',
  });
}

/**
 * Evaluates a CBT attempt by converting the CBT paper's snapshotted questions
 * into AnswerKeyEntry records and delegating 100% of scoring to evaluateUnifiedAttempt.
 * Zero duplicate scoring logic exists for CBT.
 */
export function evaluateCBTAttempt(params: {
  attemptId: string;
  paper: CBTPaperRecord;
  answers: Record<number, string>;
  timeTakenSeconds: number;
  submissionReason?: 'manual' | 'timeout';
  paperVersion?: number;
}): UnifiedAttemptResult {
  const { paper } = params;
  const answerKey: Record<number, AnswerKeyEntry> = {};

  const safePaperQuestions = Array.isArray(paper.questions) ? paper.questions : [];
  for (const q of safePaperQuestions) {
    const resolvedAnswerType = resolveAnswerType(q);
    const isBonus = !q.isDropped && (Boolean(q.isBonus) || resolvedAnswerType === 'bonus');
    const optionLabels = (q.options || []).map((opt) => opt.label.toUpperCase());
    answerKey[q.questionNo] = {
      questionNo: q.questionNo,
      acceptedAnswers: q.isDropped
        ? []
        : isBonus
        ? optionLabels
        : [...q.correctAnswers],
      answerType: resolvedAnswerType,
      isBonus,
      isDropped: Boolean(q.isDropped),
      bonusMarks: q.bonusMarks,
      questionType: q.questionType,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      subject: q.subject,
      topic: q.topic,
      questionText: q.questionEn,
      questionTextHi: q.questionHi,
      options: q.options?.map((opt) => ({
        label: opt.label,
        textEn: opt.textEn,
        textHi: opt.textHi,
      })),
      explanation: q.explanationEn,
      explanationHi: q.explanationHi,
    };
  }

  const hasFiveOptions = safePaperQuestions.some((q) => (Array.isArray(q.options) ? q.options.length : 0) >= 5);

  return evaluateUnifiedAttempt({
    attemptId: params.attemptId,
    paperId: paper.id,
    paperVersion: params.paperVersion ?? paper.publishedVersionNumber ?? paper.currentVersion ?? 1,
    paperSlug: paper.slug,
    examId: paper.examId,
    examSlug: paper.examSlug,
    examName: paper.examName,
    examCategory: paper.categoryId,
    paperType: paper.paperType,
    examMode: 'cbt',
    isDemonstration: Boolean(paper.isDemonstration || paper.paperType === 'demonstration'),
    paperTitle: paper.title,
    totalQuestions: safePaperQuestions.length || paper.totalQuestions,
    durationMinutes: paper.durationMinutes,
    timeTakenSeconds: params.timeTakenSeconds,
    marksPerCorrect: paper.marksPerCorrect,
    negativeMarks: paper.negativeMarks,
    optionsCount: hasFiveOptions ? 5 : 4,
    optionLabels: hasFiveOptions ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'],
    droppedPolicy: paper.droppedPolicy,
    sections: paper.sections,
    answers: params.answers,
    answerKey,
    submissionReason: params.submissionReason === 'timeout' ? 'auto_timer' : 'manual',
  });
}

/**
 * Converts a UnifiedAttemptResult to the shared TestResult format used by
 * DashboardPage, MyTestsPage, AnalyticsPage, ResultsPage, and Firestore sync.
 */
/**
 * Infers canonical answerKeyStatus for both new and legacy saved results.
 */
export function resolveAnswerKeyStatus(res: {
  totalQuestions: number;
  answerKeyStatus?: 'complete' | 'partial' | 'missing';
  evaluatedQuestionsCount?: number;
  notEvaluated?: number;
  verifiedByServer?: boolean;
  scoringSource?: 'server_verified' | 'client_practice';
  evaluationPending?: boolean;
  answerKey?: Record<number, string>;
  questionReviews?: Array<{
    acceptedAnswers?: string[];
    isDropped?: boolean;
    isBonus?: boolean;
    answerType?: string;
    status?: string;
  }>;
}): {
  status: 'complete' | 'partial' | 'missing';
  evaluatedCount: number;
  notEvaluatedCount: number;
} {
  const total = Math.max(0, res.totalQuestions || 0);
  const isVerifiedServer =
    res.verifiedByServer === true && res.scoringSource !== 'client_practice';

  if (Array.isArray(res.questionReviews) && res.questionReviews.length > 0) {
    let evaluatedCount = 0;
    let notEvaluatedCount = 0;
    for (const r of res.questionReviews) {
      const hasKey =
        r.status !== 'not_evaluated' &&
        ((Array.isArray(r.acceptedAnswers) && r.acceptedAnswers.length > 0) ||
          Boolean(r.isDropped) ||
          Boolean(r.isBonus) ||
          r.answerType === 'bonus' ||
          r.status === 'bonus' ||
          r.status === 'dropped');
      if (hasKey) evaluatedCount++;
      else notEvaluatedCount++;
    }
    // Reviews maujood hain aur ek bhi evaluated nahi = key sach me nahi
    // hai; server-verified label ke naam par score mat dikhao.
    const finalNotEvaluated = Math.max(notEvaluatedCount, Math.max(0, total - evaluatedCount));
    const status =
      evaluatedCount === 0 ? 'missing' : evaluatedCount < total ? 'partial' : 'complete';
    return { status, evaluatedCount, notEvaluatedCount: finalNotEvaluated };
  }

  if (isVerifiedServer) {
    return { status: 'complete', evaluatedCount: total, notEvaluatedCount: 0 };
  }

  if (res.answerKeyStatus) {
    const evalC =
      typeof res.evaluatedQuestionsCount === 'number'
        ? Math.max(0, Math.min(total, res.evaluatedQuestionsCount))
        : res.answerKeyStatus === 'missing'
        ? 0
        : total;
    const notEvalC =
      typeof res.notEvaluated === 'number'
        ? Math.max(0, Math.min(total, res.notEvaluated))
        : Math.max(0, total - evalC);
    return { status: res.answerKeyStatus, evaluatedCount: evalC, notEvaluatedCount: notEvalC };
  }

  if (typeof res.evaluatedQuestionsCount === 'number') {
    const evalC = Math.max(0, Math.min(total, res.evaluatedQuestionsCount));
    const notEvalC =
      typeof res.notEvaluated === 'number'
        ? Math.max(0, Math.min(total, res.notEvaluated))
        : Math.max(0, total - evalC);
    const status = evalC === 0 ? 'missing' : evalC < total ? 'partial' : 'complete';
    return { status, evaluatedCount: evalC, notEvaluatedCount: notEvalC };
  }

  if (res.evaluationPending === true) {
    const keyEntries = res.answerKey
      ? Object.values(res.answerKey).filter((v) => Boolean(v && String(v).trim())).length
      : 0;
    const evalC = Math.max(0, Math.min(total, keyEntries));
    const status = evalC === 0 ? 'missing' : evalC < total ? 'partial' : 'complete';
    return { status, evaluatedCount: evalC, notEvaluatedCount: Math.max(0, total - evalC) };
  }

  return { status: 'complete', evaluatedCount: total, notEvaluatedCount: 0 };
}

export function unifiedResultToTestResult(res: UnifiedAttemptResult): TestResult {
  const keyMeta = resolveAnswerKeyStatus(res);
  const flatKey: Record<number, string> = {};
  for (const rev of res.questionReviews) {
    if (rev.status === 'not_evaluated') continue;
    flatKey[rev.questionNo] =
      rev.isBonus || rev.answerType === 'bonus' || rev.status === 'bonus'
        ? 'ALL'
        : rev.isDropped
        ? 'DROP'
        : rev.acceptedAnswers.join('/');
  }

  return {
    id: res.id,
    attemptId: res.attemptId,
    sheetId: res.paperId,
    testName: res.isDemonstration
      ? `${res.paperTitle} [Demo Sample]`
      : res.paperTitle,
    date: res.date,
    totalQuestions: res.totalQuestions,
    attempted: res.attempted,
    correct: res.correct,
    wrong: res.incorrect,
    unattempted: res.unattempted,
    notEvaluated: keyMeta.notEvaluatedCount,
    evaluatedQuestionsCount: keyMeta.evaluatedCount,
    answerKeyStatus: keyMeta.status,
    evaluationPending: keyMeta.status === 'missing',
    score: res.finalScore,
    maxScore: res.maximumMarks,
    markingCorrect: res.marksPerCorrect,
    markingWrong: res.negativeMarkingPerWrong,
    accuracy: Math.round(res.accuracy),
    percentage: Math.round(res.percentage),
    timeTaken: res.timeTakenFormatted,
    answers: { ...res.answers },
    answerKey: flatKey,
    sectionPerformance: res.sectionPerformance.map((sec) => ({
      sectionName: sec.sectionName,
      startQ: sec.startQ,
      endQ: sec.endQ,
      totalQuestions: sec.totalQuestions,
      correct: sec.correct,
      wrong: sec.incorrect,
      unattempted: sec.unattempted,
      score: sec.score,
      maxScore: sec.maxScore,
      accuracy: Math.round(sec.accuracy),
    })),
    subjectWise: res.subjectPerformance.map((sub) => ({
      subject: sub.subject,
      score: sub.score,
      total: sub.maxScore,
      percentage: Math.round(sub.percentage),
    })),
    questionReviews: res.questionReviews,
    paperId: res.paperId,
    examMode: res.examMode === 'cbt' ? 'cbt' : 'omr',
    ...(res.optionsCount ? { optionsCount: res.optionsCount } : {}),
    verifiedByServer: res.verifiedByServer === true,
    ...(res.serverEvaluationId ? { serverEvaluationId: res.serverEvaluationId } : {}),
    scoringSource: res.verifiedByServer === true ? 'server_verified' : 'client_practice',
  };
}

export interface PaperRightsValidationInput {
  paperType: PaperType;
  isDemonstration: boolean;
  copyrightOwnership?: CopyrightOwnership;
  officialSourceUrl?: string;
  permissionEvidence?: string;
  licenseType?: ContentLicenseType;
  redistributionPermission?: RedistributionPermission;
  pdfSourceType?: PdfSourceType;
  allowPdfDownload?: boolean;
}

const HTTP_URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

/**
 * Shared rights & copyright publication gate for both OMR PYQ and CBT papers.
 * Strictly blocks public publication of third-party question papers without documented
 * source URL, license type, redistribution permission, and permission evidence.
 */
export function validatePaperRightsAuthorization(
  input: PaperRightsValidationInput
): { errors: string[]; warnings: string[]; isThirdParty: boolean } {
  const errors: string[] = [];
  const warnings: string[] = [];

  const ownership = input.copyrightOwnership;
  const isThirdParty =
    ownership === 'third_party_exam_body' ||
    ownership === 'third_party_publisher' ||
    (input.paperType === 'pyq' &&
      !input.isDemonstration &&
      ownership !== 'omrwallah_original');

  const cleanSourceUrl = (input.officialSourceUrl || '').trim();
  const cleanEvidence = (input.permissionEvidence || '').trim();

  if (cleanSourceUrl && !HTTP_URL_REGEX.test(cleanSourceUrl)) {
    errors.push('Official Source URL must be a valid http:// or https:// URL.');
  }

  if (input.redistributionPermission === 'not_permitted') {
    errors.push(
      'Publication blocked: Redistribution Permission is set to "Not Permitted". Third-party material without redistribution rights cannot be published publicly.'
    );
  }

  if (isThirdParty) {
    if (!cleanSourceUrl || !HTTP_URL_REGEX.test(cleanSourceUrl)) {
      errors.push(
        'Third-party publication blocked: A valid Official Source URL (https://...) is required.'
      );
    }
    if (!input.licenseType || input.licenseType === 'unverified') {
      errors.push(
        'Third-party publication blocked: Select a verified License Type (cannot be empty or Unverified).'
      );
    }
    if (!cleanEvidence || cleanEvidence.length < 8) {
      errors.push(
        'Third-party publication blocked: Document Permission Evidence (e.g., written authorization reference, official public release notice URL, or open-license citation).'
      );
    }
    if (!input.redistributionPermission) {
      errors.push(
        'Third-party publication blocked: Specify Redistribution Permission (Allowed with Attribution or Official Link Only).'
      );
    }
    if (
      input.redistributionPermission === 'official_link_only' &&
      input.pdfSourceType === 'hosted'
    ) {
      errors.push(
        'Third-party publication blocked: Cannot host or mirror a third-party PDF when Redistribution Permission is "Official Link Only". Switch PDF Source Mode to "Official Source Link Only (No PDF)" or record written redistribution permission.'
      );
    }
    if (
      input.redistributionPermission === 'official_link_only' &&
      input.allowPdfDownload
    ) {
      errors.push(
        'Third-party publication blocked: Disable "Allow students to download this PDF" when Redistribution Permission is "Official Link Only".'
      );
    }
  } else if (!ownership) {
    warnings.push(
      'Copyright Ownership metadata is unset; set it explicitly (e.g. OMRWallah Original) for clean rights tracking.'
    );
  }

  return { errors, warnings, isThirdParty };
}

/**
 * Validates a PYQPaperRecord before allowing publication.
 * Strictly blocks incomplete answer keys, invalid marking configs, overlapping
 * sections, mismatched paper codes, unauthorized third-party content, or missing PDF / source metadata.
 */
export function validatePaperBeforePublish(paper: PYQPaperRecord): PYQValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingAnswerQuestions: number[] = [];

  if (!(paper.title || '').trim()) errors.push('Paper title is required.');
  if (!(paper.examId || '').trim() || !(paper.examSlug || '').trim()) {
    errors.push('Exam selection is required.');
  }
  if (!(paper.slug || '').trim()) errors.push('URL slug is required.');
  if (!Number.isInteger(paper.year) || paper.year < 1990 || paper.year > 2035) {
    errors.push('Examination year must be a valid year between 1990 and 2035.');
  }
  if (!(paper.paperCode || '').trim()) {
    warnings.push('Paper code is empty (recommended for official paper matching).');
  }

  // Scoring & Configuration Validation
  if (!Number.isInteger(paper.totalQuestions) || paper.totalQuestions < 1 || paper.totalQuestions > 200) {
    errors.push('Total questions must be an integer between 1 and 200.');
  }
  if (!Number.isFinite(paper.durationMinutes) || paper.durationMinutes <= 0) {
    errors.push('Duration (minutes) must be greater than 0.');
  }
  if (!Number.isFinite(paper.marksPerCorrect) || paper.marksPerCorrect <= 0) {
    errors.push('Marks per correct answer must be strictly greater than 0.');
  }
  if (!Number.isFinite(paper.negativeMarks)) {
    errors.push('Negative marks must be a number (e.g., 0, -0.25, -0.5, -1).');
  }
  if (!Number.isFinite(paper.totalMarks) || paper.totalMarks <= 0) {
    errors.push('Total marks must be greater than 0.');
  }

  const validOptions =
    Array.isArray(paper.optionLabels) && paper.optionLabels.length >= 2
      ? paper.optionLabels.map((o) => normalizeOptionToken(o))
      : paper.optionsCount === 5
      ? ['A', 'B', 'C', 'D', 'E']
      : ['A', 'B', 'C', 'D'];

  // Sections validation
  const coveredQuestions = new Set<number>();
  if (Array.isArray(paper.sections) && paper.sections.length > 0) {
    for (const sec of paper.sections) {
      if (!sec.name.trim()) {
        errors.push('Every configured section must have a name.');
      }
      if (sec.startQ < 1 || sec.endQ < sec.startQ || sec.endQ > paper.totalQuestions) {
        errors.push(
          `Section "${sec.name || sec.id}" has invalid question range (${sec.startQ}–${sec.endQ}) for a ${paper.totalQuestions}-question paper.`
        );
      } else {
        for (let q = sec.startQ; q <= sec.endQ; q++) {
          if (coveredQuestions.has(q)) {
            errors.push(`Section question ranges overlap at Q.${q}.`);
            break;
          }
          coveredQuestions.add(q);
        }
      }
      if (sec.marksPerCorrect !== undefined && (!Number.isFinite(sec.marksPerCorrect) || sec.marksPerCorrect <= 0)) {
        errors.push(`Section "${sec.name}" has invalid marks per correct (${sec.marksPerCorrect}).`);
      }
      if (sec.negativeMarks !== undefined && !Number.isFinite(sec.negativeMarks)) {
        errors.push(`Section "${sec.name}" has invalid negative marks (${sec.negativeMarks}).`);
      }
    }
  }

  // PDF / Official Source validation for OMR papers
  if (paper.examMode === 'omr') {
    const hasHostedPdf = paper.pdfSourceType === 'hosted' && Boolean((paper.pdfUrl || '').trim());
    const hasExternalPdf =
      paper.pdfSourceType === 'external' && Boolean((paper.externalPdfUrl || '').trim());
    const hasOfficialSource = Boolean((paper.officialSourceUrl || '').trim());
    if (paper.pdfSourceType === 'none' && !hasOfficialSource) {
      errors.push(
        'Official Source URL (https://...) is required when using "Official Source Link Only (No PDF)" mode.'
      );
    } else if (!hasHostedPdf && !hasExternalPdf && !hasOfficialSource) {
      errors.push(
        'Provide an authorized Question Paper PDF, an authorized External PDF URL, or an Official Source URL before publishing.'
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
    pdfSourceType: paper.pdfSourceType,
    allowPdfDownload: paper.allowPdfDownload,
  });
  errors.push(...rightsCheck.errors);
  warnings.push(...rightsCheck.warnings);

  // Paper code matching check
  if (
    (paper.paperCode || '').trim() &&
    (paper.answerKeyPaperCode || '').trim() &&
    (paper.paperCode || '').trim().toUpperCase() !==
      (paper.answerKeyPaperCode || '').trim().toUpperCase()
  ) {
    errors.push(
      `Answer Key paper code ("${paper.answerKeyPaperCode}") does not match Question Paper code ("${paper.paperCode}").`
    );
  }

  // Answer Key completeness validation
  let configuredCount = 0;
  const maxQ = Math.max(0, Math.min(300, Math.round(paper.totalQuestions || 0)));
  for (let q = 1; q <= maxQ; q++) {
    const entry = paper.answerKey?.[q];
    if (!entry) {
      missingAnswerQuestions.push(q);
      continue;
    }
    if (entry.isDropped || entry.isBonus || entry.answerType === 'bonus') {
      if (entry.bonusMarks !== undefined && (!Number.isFinite(entry.bonusMarks) || entry.bonusMarks < 0)) {
        errors.push(`Q.${q} has invalid bonus marks (${entry.bonusMarks}).`);
      } else {
        configuredCount++;
      }
      continue;
    }

    const cleanAccepted = (entry.acceptedAnswers || [])
      .map((a) => normalizeOptionToken(a))
      .filter((a) => validOptions.includes(a));

    if (cleanAccepted.length === 0) {
      missingAnswerQuestions.push(q);
    } else {
      configuredCount++;
    }
  }

  if (missingAnswerQuestions.length > 0) {
    const preview = missingAnswerQuestions
      .slice(0, 8)
      .map((q) => `Q.${q}`)
      .join(', ');
    const more = missingAnswerQuestions.length > 8 ? ` (+${missingAnswerQuestions.length - 8} more)` : '';
    errors.push(
      `Incomplete Answer Key: ${missingAnswerQuestions.length} of ${maxQ} questions missing valid answers or Dropped flag (${preview}${more}).`
    );
  }

  // SEO warnings
  if (!(paper.seoTitle || '').trim()) warnings.push('SEO title is empty; a default will be derived.');
  if (!(paper.metaDescription || '').trim()) warnings.push('Meta description is empty; a default will be derived.');
  if (!(paper.sourceAttribution || '').trim()) warnings.push('Source attribution note is recommended for provenance clarity.');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    configuredCount,
    missingAnswerQuestions,
  };
}

/**
 * Bulk Answer Key Parser:
 * Supports formats:
 * - "1:A, 2:B, 3:A|C, 4:DROP"
 * - "1. A\n2. B,C\n3. DROPPED"
 * - Compact string: "ABCDABCD..."
 */
export function parseBulkAnswerKeyText(
  rawText: string,
  totalQuestions: number,
  validOptions: string[] = ['A', 'B', 'C', 'D']
): { entries: Record<number, AnswerKeyEntry>; errors: string[] } {
  const entries: Record<number, AnswerKeyEntry> = {};
  const errors: string[] = [];
  const trimmed = rawText.trim();
  if (!trimmed) return { entries, errors: ['Input is empty.'] };

  // Check compact single-line string like "ABCDABCD..."
  const compact = trimmed.replace(/\s+/g, '').toUpperCase();
  if (/^[A-E]+$/.test(compact)) {
    if (compact.length > totalQuestions) {
      errors.push(
        `Compact answer key has ${compact.length} answers, which exceeds total questions (${totalQuestions}).`
      );
      return { entries, errors };
    }
    for (let i = 0; i < compact.length; i++) {
      const opt = compact[i];
      if (validOptions.includes(opt)) {
        entries[i + 1] = { questionNo: i + 1, acceptedAnswers: [opt], isDropped: false };
      } else {
        errors.push(`Q.${i + 1}: Option "${opt}" is not in allowed options (${validOptions.join(', ')}).`);
      }
    }
    return { entries, errors };
  }

  const tokens = trimmed.split(/[\n,;]+/).map((t) => t.trim()).filter(Boolean);
  tokens.forEach((token, idx) => {
    const rowNo = idx + 1;
    const match = token.match(/^Q?\.?\s*(\d+)\s*[:.\-=)\s]*\s*(.+)$/i);
    if (!match) {
      errors.push(`Row ${rowNo}: Could not parse line/token "${token}".`);
      return;
    }
    const qNo = parseInt(match[1], 10);
    if (!Number.isInteger(qNo) || qNo < 1 || qNo > totalQuestions) {
      errors.push(`Row ${rowNo}: Question number ${qNo} is out of range (1–${totalQuestions}).`);
      return;
    }
    if (entries[qNo]) {
      errors.push(`Row ${rowNo}: Duplicate entry for Q.${qNo}. Keep only one answer per question.`);
      return;
    }
    const rawVal = match[2].trim().toUpperCase();
    if (
      rawVal === 'DROP' ||
      rawVal === 'DROPPED' ||
      rawVal === 'BONUS' ||
      rawVal === 'DELETED' ||
      rawVal === 'CANCELLED'
    ) {
      entries[qNo] = { questionNo: qNo, acceptedAnswers: [], isDropped: true };
      return;
    }
    if (rawVal === 'ALL' || rawVal === 'ALL_CORRECT' || rawVal === '*') {
      entries[qNo] = {
        questionNo: qNo,
        acceptedAnswers: [...validOptions],
        answerType: 'bonus',
        isBonus: true,
        isDropped: false,
      };
      return;
    }
    const opts = Array.from(
      new Set(
        rawVal
          .split(/[|/&\s]+/)
          .map((o) => o.trim())
          .filter(Boolean)
      )
    );
    if (opts.some((o) => isBonusAnswerToken(o))) {
      errors.push(`Row ${rowNo} (Q.${qNo}): Invalid option token "${rawVal}" — ALL cannot be mixed with options.`);
      return;
    }
    const invalid = opts.filter((o) => !validOptions.includes(o));
    if (invalid.length > 0 || opts.length === 0) {
      errors.push(
        `Row ${rowNo} (Q.${qNo}): Invalid option(s) "${rawVal}". Allowed: ${validOptions.join(', ')}, multi like A|B, ALL, or DROPPED/DELETED.`
      );
      return;
    }
    entries[qNo] = {
      questionNo: qNo,
      acceptedAnswers: opts,
      answerType: opts.length > 1 ? 'multi' : 'single',
      isBonus: false,
      isDropped: false,
    };
  });

  return { entries, errors };
}

/**
 * CSV Answer Key Parser:
 * Expected columns: questionNo,answer[,isDropped[,bonusMarks[,explanation]]]
 * Multiple answers in one cell separated by '|' or '/' (e.g. "A|C").
 */
export function parseAnswerKeyCsv(
  csvText: string,
  totalQuestions: number,
  validOptions: string[] = ['A', 'B', 'C', 'D']
): { entries: Record<number, AnswerKeyEntry>; errors: string[] } {
  const entries: Record<number, AnswerKeyEntry> = {};
  const errors: string[] = [];
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return { entries, errors: ['CSV is empty.'] };

  const hasSubjectColumn = lines.length > 0 && /question/i.test(lines[0]) && /subject/i.test(lines[0]);

  lines.forEach((line, idx) => {
    // Skip header row if detected
    if (idx === 0 && /question/i.test(line)) return;
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const qNo = parseInt(cols[0], 10);
    if (!Number.isInteger(qNo) || qNo < 1 || qNo > totalQuestions) {
      errors.push(`Row ${idx + 1}: Invalid questionNo "${cols[0]}".`);
      return;
    }
    const rawAns = (cols[1] || '').toUpperCase();
    const dropFlag =
      rawAns === 'DROP' ||
      rawAns === 'DROPPED' ||
      rawAns === 'BONUS' ||
      rawAns === 'DELETED' ||
      rawAns === 'CANCELLED' ||
      (cols[2] || '').toLowerCase() === 'true' ||
      (cols[2] || '') === '1';
    const bonusMarksRaw = cols[3] !== undefined && cols[3] !== '' ? Number(cols[3]) : undefined;
    const explanation = (hasSubjectColumn ? cols.slice(5) : cols.slice(4)).join(',').trim() || undefined;

    if (dropFlag) {
      entries[qNo] = {
        questionNo: qNo,
        acceptedAnswers: [],
        isDropped: true,
        bonusMarks:
          bonusMarksRaw !== undefined && Number.isFinite(bonusMarksRaw) && bonusMarksRaw >= 0
            ? bonusMarksRaw
            : undefined,
        explanation,
      };
      return;
    }

    if (rawAns === 'ALL' || rawAns === 'ALL_CORRECT' || rawAns === '*') {
      entries[qNo] = {
        questionNo: qNo,
        acceptedAnswers: [...validOptions],
        answerType: 'bonus',
        isBonus: true,
        isDropped: false,
        explanation,
      };
      return;
    }

    const opts = Array.from(
      new Set(
        rawAns
          .split(/[|/&\s]+/)
          .map((o) => o.trim())
          .filter(Boolean)
      )
    );
    const invalid = opts.filter((o) => !validOptions.includes(o));
    if (opts.length === 0 || invalid.length > 0) {
      errors.push(`Row ${idx + 1} (Q.${qNo}): Invalid answer "${cols[1] || ''}".`);
      return;
    }
    entries[qNo] = {
      questionNo: qNo,
      acceptedAnswers: opts,
      answerType: opts.length > 1 ? 'multi' : 'single',
      isBonus: false,
      isDropped: false,
      explanation,
    };
  });

  return { entries, errors };
}

/**
 * JSON Answer Key Parser:
 * Accepts either:
 * - Object map: { "1": "A", "2": ["A", "C"], "3": { "acceptedAnswers": ["B"], "explanation": "..." }, "4": { "isDropped": true, "bonusMarks": 1 } }
 * - Array: [ { "questionNo": 1, "answer": "A" }, ... ]
 */
export function parseAnswerKeyJson(
  jsonText: string,
  totalQuestions: number,
  validOptions: string[] = ['A', 'B', 'C', 'D']
): { entries: Record<number, AnswerKeyEntry>; errors: string[] } {
  const entries: Record<number, AnswerKeyEntry> = {};
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { entries, errors: ['Invalid JSON syntax.'] };
  }

  const processItem = (qNo: number, val: any, rowNo: number) => {
    if (!Number.isInteger(qNo) || qNo < 1 || qNo > totalQuestions) {
      errors.push(`Row ${rowNo}: Question ${qNo} out of range (1–${totalQuestions}).`);
      return;
    }
    if (typeof val === 'string') {
      const up = val.trim().toUpperCase();
      if (
        up === 'DROP' ||
        up === 'DROPPED' ||
        up === 'BONUS' ||
        up === 'DELETED' ||
        up === 'CANCELLED'
      ) {
        entries[qNo] = { questionNo: qNo, acceptedAnswers: [], isDropped: true };
        return;
      }
      if (up === 'ALL' || up === 'ALL_CORRECT' || up === '*') {
        entries[qNo] = {
          questionNo: qNo,
          acceptedAnswers: [...validOptions],
          answerType: 'bonus',
          isBonus: true,
          isDropped: false,
        };
        return;
      }
      const opts = Array.from(new Set(up.split(/[|/&\s]+/).filter(Boolean)));
      if (opts.length === 0 || opts.some((o) => !validOptions.includes(o))) {
        errors.push(`Row ${rowNo} (Q.${qNo}): Invalid answer "${val}".`);
        return;
      }
      entries[qNo] = {
        questionNo: qNo,
        acceptedAnswers: opts,
        answerType: opts.length > 1 ? 'multi' : 'single',
        isBonus: false,
        isDropped: false,
      };
      return;
    }
    if (Array.isArray(val)) {
      const opts = Array.from(
        new Set(val.map((v) => normalizeOptionToken(String(v))).filter(Boolean))
      );
      if (opts.length === 1 && isBonusAnswerToken(opts[0])) {
        entries[qNo] = {
          questionNo: qNo,
          acceptedAnswers: [...validOptions],
          answerType: 'bonus',
          isBonus: true,
          isDropped: false,
        };
        return;
      }
      if (opts.length === 0 || opts.some((o) => !validOptions.includes(o))) {
        errors.push(`Row ${rowNo} (Q.${qNo}): Invalid answers array.`);
        return;
      }
      entries[qNo] = {
        questionNo: qNo,
        acceptedAnswers: opts,
        answerType: opts.length > 1 ? 'multi' : 'single',
        isBonus: false,
        isDropped: false,
      };
      return;
    }
    if (val && typeof val === 'object') {
      const isDropped = Boolean(val.isDropped || val.dropped || val.deleted);
      const bonusMarks =
        typeof val.bonusMarks === 'number' && Number.isFinite(val.bonusMarks) && val.bonusMarks >= 0
          ? val.bonusMarks
          : undefined;
      const explanation = typeof val.explanation === 'string' ? val.explanation.trim() : undefined;
      if (isDropped) {
        entries[qNo] = {
          questionNo: qNo,
          acceptedAnswers: [],
          isDropped: true,
          bonusMarks,
          explanation,
        };
        return;
      }
      if (
        val.isBonus === true ||
        String(val.answerType || '').trim().toLowerCase() === 'bonus' ||
        (typeof val.answer === 'string' &&
          ['ALL', 'ALL_CORRECT', '*'].includes(val.answer.trim().toUpperCase()))
      ) {
        entries[qNo] = {
          questionNo: qNo,
          acceptedAnswers: [...validOptions],
          answerType: 'bonus',
          isBonus: true,
          isDropped: false,
          bonusMarks,
          explanation,
        };
        return;
      }
      const rawArr = Array.isArray(val.acceptedAnswers)
        ? val.acceptedAnswers
        : typeof val.answer === 'string'
        ? val.answer.split(/[|/&\s]+/)
        : [];
      const opts = Array.from(
        new Set(rawArr.map((v: unknown) => normalizeOptionToken(String(v))).filter(Boolean))
      ) as string[];
      if (opts.length === 0 || opts.some((o) => !validOptions.includes(o))) {
        errors.push(`Row ${rowNo} (Q.${qNo}): Invalid acceptedAnswers/answer value.`);
        return;
      }
      entries[qNo] = {
        questionNo: qNo,
        acceptedAnswers: opts,
        answerType: opts.length > 1 ? 'multi' : 'single',
        isBonus: false,
        isDropped: false,
        explanation,
      };
    }
  };

  if (Array.isArray(parsed)) {
    parsed.forEach((row, idx) => {
      if (row && typeof row === 'object') {
        const qNo = Number((row as any).questionNo ?? (row as any).qNo ?? (row as any).q);
        processItem(qNo, row, idx + 1);
      }
    });
  } else if (parsed && typeof parsed === 'object') {
    Object.entries(parsed as Record<string, unknown>).forEach(([key, val], idx) => {
      const qNo = Number(key.replace(/^Q\.?/i, ''));
      processItem(qNo, val, idx + 1);
    });
  } else {
    errors.push('JSON must be an object or array of question entries.');
  }

  return { entries, errors };
}
