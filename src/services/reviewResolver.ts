import { TestResult } from '../types/omr';
import { AnswerType, UnifiedAttemptResult, UnifiedQuestionReview, PYQPaperRecord } from '../types/pyq';
import { CBTPaperRecord } from '../types/cbt';
import { resolveAnswerType } from '../utils/answerModel';
import { findUnifiedResultById } from './studentWorkspaceService';
import { getCBTPaperById, listAllCBTPapers } from './cbtDataService';
import {
  customTestToCBTPaper,
  getMockTestById,
  getPrivateCustomTestById,
  listAllMockTests,
  mockTestToCBTPaper,
} from './mockTestService';
import { getPYQPaperById, listAllPYQPapers } from './pyqDataService';
import { DEMO_SSC_CBT_PAPER_RECORD } from '../data/demoCbtPaper';
import { DEMO_FULL_LENGTH_MOCK_RECORD } from '../data/demoMockTest';
import { DEMO_CTET_PAPER_RECORD, DEMO_CTET_SAMPLE_QUESTIONS } from '../data/demoPyqPaper';
import { getOptionLabelsForCount } from '../utils/practiceEngine';

export interface ResolvedQuestionOption {
  label: string; // 'A'..'F'
  textEn?: string;
  textHi?: string;
}

export interface ResolvedQuestionReview {
  questionNo: number;
  sectionName?: string;
  subject?: string;
  topic?: string;
  chapter?: string;
  questionText?: string;
  questionTextHi?: string;
  questionType?: 'single_correct' | 'multiple_correct' | 'true_false';
  answerType?: AnswerType;
  isBonus?: boolean;
  options: ResolvedQuestionOption[];
  studentAnswer: string | null;
  acceptedAnswers: string[];
  status: 'correct' | 'incorrect' | 'unattempted' | 'dropped' | 'bonus' | 'not_evaluated';
  isDropped?: boolean;
  marksAwarded?: number;
  maxQuestionMarks?: number;
  explanation?: string;
  explanationHi?: string;
}

function splitAnswerTokens(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/[,|/;]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function cleanExplanationText(text: string | undefined | null): string | undefined {
  if (!text) return undefined;
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function hasExplicitOptionsCount(value: unknown): value is 2 | 3 | 4 | 5 | 6 {
  return typeof value === 'number' && Number.isInteger(value) && value >= 2 && value <= 6;
}

function buildDefaultOptionLabels(
  accepted: string[],
  studentAns: string | null,
  defaultLabels?: string[],
  strictAllowedLabels?: string[]
): ResolvedQuestionOption[] {
  const baseLabels =
    defaultLabels && defaultLabels.length >= 2
      ? defaultLabels.map((l) => l.trim().toUpperCase()).filter(Boolean)
      : ['A', 'B', 'C', 'D'];
  const strictSet =
    strictAllowedLabels && strictAllowedLabels.length >= 2
      ? new Set(strictAllowedLabels.map((l) => l.trim().toUpperCase()).filter(Boolean))
      : null;
  const labels = new Set(baseLabels);
  accepted.forEach((a) => {
    const clean = a.trim().toUpperCase();
    if (
      clean &&
      clean !== 'DROP' &&
      clean !== 'BONUS' &&
      clean !== 'DELETED' &&
      clean !== 'ALL' &&
      clean !== 'ALL_CORRECT' &&
      (!strictSet || strictSet.has(clean))
    ) {
      labels.add(clean);
    }
  });
  splitAnswerTokens(studentAns).forEach((tok) => {
    if (!strictSet || strictSet.has(tok)) {
      labels.add(tok);
    }
  });

  const sorted = Array.from(labels).sort();
  return sorted.map((label) => ({ label }));
}

function getExpectedOptionLabels(
  optionsCount?: number,
  explicitLabels?: string[]
): string[] {
  if (explicitLabels && explicitLabels.length >= 2) {
    return explicitLabels.map((l) => l.trim().toUpperCase()).filter(Boolean);
  }
  if (hasExplicitOptionsCount(optionsCount)) {
    return getOptionLabelsForCount(optionsCount);
  }
  return ['A', 'B', 'C', 'D'];
}

function mapUnifiedReviews(
  reviews: UnifiedQuestionReview[],
  fallbackAnswers: Record<number, string>,
  defaultLabels?: string[]
): ResolvedQuestionReview[] {
  return reviews
    .map((r) => {
      const studentAnswer =
        r.studentAnswer !== undefined && r.studentAnswer !== null && String(r.studentAnswer).trim() !== ''
          ? String(r.studentAnswer).trim().toUpperCase()
          : fallbackAnswers[r.questionNo]
            ? String(fallbackAnswers[r.questionNo]).trim().toUpperCase()
            : null;
      const acceptedAnswers = Array.isArray(r.acceptedAnswers) ? r.acceptedAnswers : [];
      const isBonus = Boolean(r.isBonus || r.answerType === 'bonus' || r.status === 'bonus');
      const answerType = r.answerType || resolveAnswerType({ isBonus, acceptedAnswers });
      return {
        questionNo: r.questionNo,
        sectionName: r.sectionName,
        subject: r.subject,
        questionText: r.questionText,
        questionTextHi: r.questionTextHi,
        questionType: r.questionType || 'single_correct',
        answerType,
        isBonus,
        options:
          r.options && r.options.length > 0
            ? r.options.map((o) => ({
                label: o.label,
                textEn: o.textEn,
                textHi: o.textHi,
              }))
            : buildDefaultOptionLabels(acceptedAnswers, studentAnswer, defaultLabels),
        studentAnswer,
        acceptedAnswers,
        status: r.status,
        isDropped: Boolean(r.isDropped),
        marksAwarded: r.marksAwarded,
        maxQuestionMarks: r.maxQuestionMarks,
        explanation: cleanExplanationText(r.explanation),
        explanationHi: cleanExplanationText(r.explanationHi),
      };
    })
    .sort((a, b) => a.questionNo - b.questionNo);
}

function hasOptionText(reviews: UnifiedQuestionReview[] | undefined): boolean {
  if (!reviews || reviews.length === 0) return false;
  return reviews.some(
    (r) => r.options && r.options.length > 0 && r.options.some((opt) => Boolean(opt.textEn || opt.textHi))
  );
}

/**
 * Resolves question-by-question review data for ANY test result (CBT, Mock, PYQ, or OMR).
 * Works reliably from:
 * 1. Saved attempt snapshots in Firestore / localStorage (`result.questionReviews`).
 * 2. Locally cached UnifiedAttemptResult (`findUnifiedResultById`).
 * 3. Matching CBT paper / Mock test / Custom test / PYQ paper catalog snapshots (including bundled demo papers).
 * 4. Partial snapshot fallback (when questionText/explanations exist without option texts).
 * 5. Clean fallback for manual OMR answer keys.
 *
 * Explanations are strictly included ONLY when they exist in the question data; never invented.
 */
export function resolveAttemptQuestionReviews(
  result: TestResult | null | undefined,
  ownerScope = 'guest'
): ResolvedQuestionReview[] {
  if (!result || !result.totalQuestions || result.totalQuestions <= 0) {
    return [];
  }

  const answersMap = result.answers || {};

  const defaultOptionLabels = getExpectedOptionLabels(result.optionsCount);

  // 1. Saved snapshot directly embedded on TestResult (persisted in Firestore test_results)
  if (hasOptionText(result.questionReviews)) {
    return mapUnifiedReviews(result.questionReviews!, answersMap, defaultOptionLabels);
  }

  // 2. Stored UnifiedAttemptResult (local cache for CBT / Mock / PYQ attempts)
  const unifiedKey = result.attemptId || result.id;
  const unifiedResult: UnifiedAttemptResult | null = unifiedKey
    ? findUnifiedResultById(unifiedKey, ownerScope)
    : null;
  const unifiedOptionLabels = getExpectedOptionLabels(
    unifiedResult?.optionsCount ?? result.optionsCount,
    unifiedResult?.optionLabels
  );

  if (hasOptionText(unifiedResult?.questionReviews)) {
    return mapUnifiedReviews(unifiedResult!.questionReviews, answersMap, unifiedOptionLabels);
  }

  // 2b. Saved reviews me server ki accepted answers hain to wahi sach hai;
  // catalog paper ke questions me key nahi hoti (server-only scoring),
  // usse review banega to Accepted khaali dikhega. Text/options ke liye
  // catalog se enrich karo, status/accepted saved review se rakho.
  const savedReviews =
    result.questionReviews && result.questionReviews.length > 0
      ? result.questionReviews
      : unifiedResult?.questionReviews;
  const savedHasAccepted = Boolean(
    savedReviews?.some(
      (r) =>
        (Array.isArray(r.acceptedAnswers) && r.acceptedAnswers.length > 0) ||
        r.isBonus ||
        r.status === 'bonus'
    )
  );
  if (savedReviews && savedReviews.length > 0 && savedHasAccepted) {
    const enrichPaper = findMatchingCBTPaper(result, ownerScope);
    const enrichByQ = new Map(
      (enrichPaper?.questions || []).map((q) => [q.questionNo, q])
    );
    const enriched = savedReviews.map((r) => {
      const q = enrichByQ.get(r.questionNo);
      if (!q) return r;
      const sec = enrichPaper?.sections?.find(
        (secRow) => r.questionNo >= secRow.startQ && r.questionNo <= secRow.endQ
      );
      return {
        ...r,
        sectionName: r.sectionName || sec?.name || q.subject || '',
        subject: r.subject || q.subject || '',
        questionText: r.questionText || q.questionEn,
        questionTextHi: r.questionTextHi || q.questionHi,
        options:
          r.options && r.options.length > 0
            ? r.options
            : (q.options || []).map((opt) => ({
                label: opt.label,
                textEn: opt.textEn,
                textHi: opt.textHi,
              })),
      };
    });
    return mapUnifiedReviews(enriched, answersMap, unifiedOptionLabels);
  }

  // 3. Look up matching CBT / Mock / Custom paper from catalog or bundled demo seeds
  const cbtPaper = findMatchingCBTPaper(result, ownerScope);
  if (cbtPaper && cbtPaper.questions && cbtPaper.questions.length > 0) {
    const defaultPositive = result.markingCorrect ?? cbtPaper.marksPerCorrect ?? 2;
    const defaultNegative = result.markingWrong ?? cbtPaper.negativeMarks ?? -0.5;

    return cbtPaper.questions
      .map((q) => {
        const qNum = q.questionNo;
        const rawStudent = answersMap[qNum];
        const studentTokens = splitAnswerTokens(rawStudent);
        const studentAnswer = studentTokens.length > 0 ? Array.from(new Set(studentTokens)).sort().join(',') : null;
        const isDropped = Boolean(q.isDropped);
        const answerType = resolveAnswerType(q);
        const isBonus = !isDropped && (Boolean(q.isBonus) || answerType === 'bonus');
        const acceptedAnswers = isDropped
          ? []
          : isBonus
          ? (q.options || []).map((o) => o.label.toUpperCase())
          : Array.from(new Set((q.correctAnswers || []).map((a) => a.trim().toUpperCase()).filter(Boolean))).sort();

        const isExactSetMulti =
          !isBonus && q.questionType === 'multiple_correct' && q.answerType !== 'multi';

        let status: 'correct' | 'incorrect' | 'unattempted' | 'dropped' | 'bonus' = 'unattempted';
        if (isBonus) {
          status = studentAnswer ? 'correct' : 'bonus';
        } else if (isDropped) {
          status = 'dropped';
        } else if (!studentAnswer) {
          status = 'unattempted';
        } else if (isExactSetMulti) {
          const uniqueStudent = Array.from(new Set(studentTokens)).sort();
          const isExact =
            uniqueStudent.length === acceptedAnswers.length &&
            uniqueStudent.every((tok, idx) => tok === acceptedAnswers[idx]);
          status = isExact ? 'correct' : 'incorrect';
        } else {
          status =
            studentTokens.length === 1 && acceptedAnswers.includes(studentTokens[0])
              ? 'correct'
              : 'incorrect';
        }

        const sec = cbtPaper.sections?.find((s) => qNum >= s.startQ && qNum <= s.endQ);
        const qPositive =
          typeof q.marks === 'number' && q.marks > 0
            ? q.marks
            : (sec?.marksPerCorrect ?? defaultPositive);
        const qNegative =
          typeof q.negativeMarks === 'number' && q.negativeMarks <= 0
            ? q.negativeMarks
            : (sec?.negativeMarks ?? defaultNegative);

        let marksAwarded = 0;
        if (isBonus) {
          marksAwarded = typeof q.bonusMarks === 'number' ? q.bonusMarks : qPositive;
        } else if (status === 'correct') {
          marksAwarded = qPositive;
        } else if (status === 'incorrect') {
          marksAwarded = qNegative;
        } else if (status === 'dropped') {
          marksAwarded = typeof q.bonusMarks === 'number' ? q.bonusMarks : qPositive;
        }

        const options: ResolvedQuestionOption[] = (q.options || []).map((opt) => ({
          label: opt.label,
          textEn: opt.textEn,
          textHi: opt.textHi,
        }));

        return {
          questionNo: qNum,
          sectionName: sec?.name || q.subject || 'General',
          subject: q.subject,
          topic: q.topic,
          chapter: q.chapter,
          questionText: q.questionEn,
          questionTextHi: q.questionHi,
          questionType: q.questionType,
          answerType,
          isBonus,
          options:
            options.length > 0
              ? options
              : buildDefaultOptionLabels(acceptedAnswers, studentAnswer),
          studentAnswer,
          acceptedAnswers,
          status,
          isDropped,
          marksAwarded,
          maxQuestionMarks: qPositive,
          explanation: cleanExplanationText(q.explanationEn),
          explanationHi: cleanExplanationText(q.explanationHi),
        };
      })
      .sort((a, b) => a.questionNo - b.questionNo);
  }

  // 4. Look up matching PYQ paper (e.g. Demo CTET or published PYQ paper with answer key explanations)
  const pyqPaper = findMatchingPYQPaper(result);
  if (pyqPaper) {
    const isDemoCtet = pyqPaper.id === DEMO_CTET_PAPER_RECORD.id;
    const defaultPositive = result.markingCorrect ?? pyqPaper.marksPerCorrect ?? 1;
    const defaultNegative = result.markingWrong ?? pyqPaper.negativeMarks ?? 0;
    const pyqOptionLabels = getExpectedOptionLabels(
      pyqPaper.optionsCount ?? result.optionsCount,
      pyqPaper.optionLabels
    );
    const rows: ResolvedQuestionReview[] = [];

    for (let qNum = 1; qNum <= (pyqPaper.totalQuestions || result.totalQuestions); qNum++) {
      const demoQ = isDemoCtet
        ? DEMO_CTET_SAMPLE_QUESTIONS.find((dq) => dq.questionNo === qNum)
        : undefined;
      const entry = pyqPaper.answerKey?.[qNum];
      const studentTokens = splitAnswerTokens(answersMap[qNum]);
      const studentAnswer = studentTokens.length > 0 ? Array.from(new Set(studentTokens)).sort().join(',') : null;
      const isDropped = Boolean(entry?.isDropped);
      const answerType = resolveAnswerType(entry || {});
      const isBonus = !isDropped && (Boolean(entry?.isBonus) || answerType === 'bonus');
      const acceptedAnswers = isDropped
        ? []
        : isBonus
          ? pyqOptionLabels
          : entry?.acceptedAnswers && entry.acceptedAnswers.length > 0
            ? entry.acceptedAnswers.map((a) => a.trim().toUpperCase())
            : demoQ
              ? [demoQ.correctOption]
              : splitAnswerTokens(result.answerKey?.[qNum]);

      const isExactSetMulti =
        !isBonus && entry?.questionType === 'multiple_correct' && entry?.answerType !== 'multi';

      let status: 'correct' | 'incorrect' | 'unattempted' | 'dropped' | 'bonus' | 'not_evaluated' = 'unattempted';
      if (isBonus) {
        status = studentAnswer ? 'correct' : 'bonus';
      } else if (isDropped) {
        status = 'dropped';
      } else if (acceptedAnswers.length === 0) {
        status = 'not_evaluated';
      } else if (!studentAnswer) {
        status = 'unattempted';
      } else if (isExactSetMulti) {
        const uniqueStudent = Array.from(new Set(studentTokens)).sort();
        const sortedAccepted = Array.from(new Set(acceptedAnswers)).sort();
        const isExact =
          uniqueStudent.length === sortedAccepted.length &&
          uniqueStudent.every((tok, idx) => tok === sortedAccepted[idx]);
        status = isExact ? 'correct' : 'incorrect';
      } else if (studentTokens.length === 1 && acceptedAnswers.includes(studentTokens[0])) {
        status = 'correct';
      } else {
        status = 'incorrect';
      }

      const sec = pyqPaper.sections?.find((s) => qNum >= s.startQ && qNum <= s.endQ);
      const qPositive = entry?.marks ?? sec?.marksPerCorrect ?? defaultPositive;
      const qNegative = entry?.negativeMarks ?? sec?.negativeMarks ?? defaultNegative;
      const marksAwarded = isBonus
        ? (entry?.bonusMarks ?? qPositive)
        : status === 'correct'
          ? qPositive
          : status === 'incorrect'
            ? qNegative
            : status === 'dropped'
              ? (entry?.bonusMarks ?? qPositive)
              : 0;

      const options: ResolvedQuestionOption[] = demoQ
        ? (['A', 'B', 'C', 'D'] as const).map((label, idx) => ({
            label,
            textEn: demoQ.options[idx],
          }))
        : entry?.options && entry.options.length > 0
          ? entry.options
          : buildDefaultOptionLabels(acceptedAnswers, studentAnswer, pyqOptionLabels);

      rows.push({
        questionNo: qNum,
        sectionName: sec?.name || demoQ?.sectionName || 'General',
        subject: entry?.subject || demoQ?.subject || sec?.subject,
        questionText: entry?.questionText || demoQ?.questionText || `Question ${qNum}`,
        questionTextHi: entry?.questionTextHi,
        questionType: entry?.questionType || 'single_correct',
        answerType,
        isBonus,
        options,
        studentAnswer,
        acceptedAnswers,
        status,
        isDropped,
        marksAwarded,
        maxQuestionMarks: qPositive,
        explanation: cleanExplanationText(entry?.explanation || demoQ?.explanation),
        explanationHi: cleanExplanationText(entry?.explanationHi),
      });
    }
    return rows;
  }

  // 5. Partial saved snapshot fallback (e.g. saved questionReviews without option texts)
  if (result.questionReviews && result.questionReviews.length > 0) {
    return mapUnifiedReviews(result.questionReviews, answersMap, unifiedOptionLabels);
  }
  if (unifiedResult?.questionReviews && unifiedResult.questionReviews.length > 0) {
    return mapUnifiedReviews(unifiedResult.questionReviews, answersMap, unifiedOptionLabels);
  }

  // 6. Clean fallback for manual OMR Practice tests (option-level key comparison, zero invented explanations)
  const rows: ResolvedQuestionReview[] = [];
  const markingCorrect = result.markingCorrect ?? 4;
  const markingWrong = result.markingWrong ?? -1;
  const savedOptionsCount = unifiedResult?.optionsCount ?? result.optionsCount;
  const allowedOptionSet = hasExplicitOptionsCount(savedOptionsCount)
    ? new Set(unifiedOptionLabels)
    : null;

  for (let qNum = 1; qNum <= result.totalQuestions; qNum++) {
    const studentTokens = splitAnswerTokens(answersMap[qNum]);
    const studentAnswer = studentTokens.length > 0 ? Array.from(new Set(studentTokens)).sort().join(',') : null;
    const rawKey = result.answerKey?.[qNum];
    const keyString = rawKey ? String(rawKey).trim().toUpperCase() : '';
    const isDropped = keyString === 'DROP' || keyString === 'DROPPED' || keyString === 'DELETED';
    const isBonus = !isDropped && (keyString === 'ALL' || keyString === 'ALL_CORRECT' || keyString === 'BONUS');
    const rawAccepted = splitAnswerTokens(keyString);
    const acceptedAnswers = isDropped
      ? []
      : isBonus
        ? unifiedOptionLabels
        : allowedOptionSet
          ? rawAccepted.filter((tok) => allowedOptionSet.has(tok))
          : rawAccepted;
    const answerType: AnswerType = isBonus
      ? 'bonus'
      : acceptedAnswers.length > 1
        ? 'multi'
        : 'single';

    let status: 'correct' | 'incorrect' | 'unattempted' | 'dropped' | 'bonus' | 'not_evaluated' = 'unattempted';
    if (isBonus) {
      status = studentAnswer ? 'correct' : 'bonus';
    } else if (isDropped) {
      status = 'dropped';
    } else if (acceptedAnswers.length === 0) {
      status = 'not_evaluated';
    } else if (!studentAnswer) {
      status = 'unattempted';
    } else if (
      studentTokens.length === 1 &&
      acceptedAnswers.includes(studentTokens[0])
    ) {
      status = 'correct';
    } else {
      status = 'incorrect';
    }

    const sec = result.sectionPerformance?.find(
      (s) =>
        typeof s.startQ === 'number' &&
        typeof s.endQ === 'number' &&
        qNum >= s.startQ &&
        qNum <= s.endQ
    );

    const marksAwarded = isBonus
      ? markingCorrect
      : status === 'correct'
        ? markingCorrect
        : status === 'incorrect'
          ? Math.round((markingWrong + Number.EPSILON) * 100) / 100
          : status === 'dropped'
            ? markingCorrect
            : 0;

    rows.push({
      questionNo: qNum,
      sectionName: sec?.sectionName || 'General',
      answerType,
      isBonus,
      studentAnswer,
      acceptedAnswers,
      status,
      isDropped,
      marksAwarded,
      maxQuestionMarks: markingCorrect,
      options: buildDefaultOptionLabels(
        acceptedAnswers,
        studentAnswer,
        unifiedOptionLabels,
        allowedOptionSet ? unifiedOptionLabels : undefined
      ),
      questionText: `Question ${qNum}`,
      explanation: undefined,
      explanationHi: undefined,
    });
  }

  return rows;
}

function findMatchingCBTPaper(
  result: TestResult,
  ownerScope: string
): CBTPaperRecord | null {
  const targetId = result.paperId || result.sheetId || '';
  const testName = result.testName || '';

  if (targetId) {
    if (targetId === DEMO_SSC_CBT_PAPER_RECORD.id || targetId === DEMO_SSC_CBT_PAPER_RECORD.slug) {
      return DEMO_SSC_CBT_PAPER_RECORD;
    }
    const foundCbt =
      getCBTPaperById(targetId) ||
      listAllCBTPapers().find((p) => p.id === targetId || p.slug === targetId);
    if (foundCbt) return foundCbt;

    if (
      targetId === DEMO_FULL_LENGTH_MOCK_RECORD.id ||
      targetId === DEMO_FULL_LENGTH_MOCK_RECORD.slug
    ) {
      return mockTestToCBTPaper(DEMO_FULL_LENGTH_MOCK_RECORD);
    }
    const foundMock =
      getMockTestById(targetId) ||
      listAllMockTests().find((m) => m.id === targetId || m.slug === targetId);
    if (foundMock) return mockTestToCBTPaper(foundMock);

    const foundCustom = getPrivateCustomTestById(targetId, ownerScope);
    if (foundCustom) return customTestToCBTPaper(foundCustom);
  }

  const lowerName = testName.toLowerCase();
  if (
    lowerName.includes('ssc cgl tier-1') ||
    (lowerName.includes('ssc') && lowerName.includes('cbt') && result.totalQuestions === 24)
  ) {
    return DEMO_SSC_CBT_PAPER_RECORD;
  }

  if (
    lowerName.includes('mini / demonstration mock') ||
    lowerName.includes('full-length mock') ||
    (lowerName.includes('ssc cgl') && lowerName.includes('mock') && result.totalQuestions === 24)
  ) {
    return mockTestToCBTPaper(DEMO_FULL_LENGTH_MOCK_RECORD);
  }

  const cbtCatalog = listAllCBTPapers();
  for (const cbt of cbtCatalog) {
    if (cbt.title && testName.includes(cbt.title)) {
      return cbt;
    }
  }

  const mockCatalog = listAllMockTests();
  for (const mock of mockCatalog) {
    if (mock.title && testName.includes(mock.title)) {
      return mockTestToCBTPaper(mock);
    }
  }

  return null;
}

function findMatchingPYQPaper(result: TestResult): PYQPaperRecord | null {
  const targetId = result.paperId || result.sheetId || '';
  const testName = result.testName || '';

  if (targetId) {
    if (targetId === DEMO_CTET_PAPER_RECORD.id || targetId === DEMO_CTET_PAPER_RECORD.slug) {
      return DEMO_CTET_PAPER_RECORD;
    }
    const foundPyq =
      getPYQPaperById(targetId) ||
      listAllPYQPapers().find((p) => p.id === targetId || p.slug === targetId);
    if (foundPyq) return foundPyq;
  }

  const lowerName = testName.toLowerCase();
  if (lowerName.includes('ctet paper 1') && result.totalQuestions === 30) {
    return DEMO_CTET_PAPER_RECORD;
  }

  const pyqCatalog = listAllPYQPapers();
  for (const pyq of pyqCatalog) {
    if (pyq.title && testName.includes(pyq.title)) {
      return pyq;
    }
  }

  return null;
}
