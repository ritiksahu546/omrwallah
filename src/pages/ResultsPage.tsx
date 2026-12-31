import React, { useState, useEffect, useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  RotateCcw,
  Download,
  BarChart2,
  Sparkles,
  FileText,
  Key,
  Layers,
  Filter,
  Trash2,
  History,
  MessageSquare,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { TestResult } from '../types/omr';
import { AnswerKeyModal } from '../components/omr/AnswerKeyModal';
import { TestAnswerReviewView } from '../components/omr/TestAnswerReviewView';
import {
  evaluatePracticeAttempt,
  getOptionLabelsForCount,
  inferSectionRanges,
  normalizeOptionsCount,
  roundMarks,
} from '../utils/practiceEngine';
import { useOptionalAuth } from '../context/AuthContext';
import {
  buildStudentDashboardAnalytics,
  resolveOwnerScope,
} from '../services/studentWorkspaceService';
import { resolveAnswerKeyStatus, unifiedResultToTestResult } from '../utils/unifiedScoringEngine';
import { downloadAnyResultPdf } from '../utils/resultPdfExporter';
import { ResultNextStepsCard } from '../components/common/ResultNextStepsCard';

interface ResultsPageProps {
  result: TestResult | null;
  testResults?: TestResult[];
  onSelectResult?: (res: TestResult) => void;
  onUpdateResult?: (res: TestResult) => void;
  onDeleteResult?: (id: string) => void;
  onRetake: () => void;
  onNavigate: (route: string) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ResultsPage: React.FC<ResultsPageProps> = ({
  result: initialResult,
  testResults = [],
  onSelectResult,
  onUpdateResult,
  onDeleteResult,
  onRetake,
  onNavigate,
  showToast,
}) => {
  const auth = useOptionalAuth();
  const ownerScope = resolveOwnerScope(auth?.user?.uid);

  // Build unified history consistent with Dashboard (merges Practice/Firestore testResults
  // AND locally persisted PYQ, CBT, Published Mock, Daily Practice & Custom Mock attempts).
  const allHistoryResults = useMemo<TestResult[]>(() => {
    const analytics = buildStudentDashboardAnalytics(
      testResults,
      undefined,
      undefined,
      ownerScope
    );
    const merged: TestResult[] = [];
    const seen = new Set<string>();

    const pushUnique = (tr: TestResult | null | undefined) => {
      if (!tr) return;
      const key = tr.attemptId || tr.id;
      if (seen.has(key) || seen.has(tr.id)) return;
      seen.add(key);
      seen.add(tr.id);
      merged.push(tr);
    };

    for (const att of analytics.attempts) {
      if (att.testResult) {
        pushUnique(att.testResult);
      } else if (att.unifiedResult) {
        pushUnique(unifiedResultToTestResult(att.unifiedResult));
      }
    }

    if (initialResult) {
      pushUnique(initialResult);
    }
    return merged;
  }, [testResults, ownerScope, initialResult]);

  // URL me attempt id diya hai to wahi result khule; galat id par dusra
  // (pehla history) result dikhana galat hai — not-found dikhao.
  const requestedAttemptId =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('attempt') || ''
      : '';
  const requestedFound = requestedAttemptId
    ? allHistoryResults.find(
        (r) => r.id === requestedAttemptId || r.attemptId === requestedAttemptId
      ) || null
    : null;
  const requestedNotFound = Boolean(requestedAttemptId) && !requestedFound && !initialResult;
  const [localResult, setLocalResult] = useState<TestResult | null>(
    initialResult ||
      requestedFound ||
      (requestedAttemptId
        ? null
        : allHistoryResults.length > 0
          ? allHistoryResults[0]
          : null)
  );
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showAnswerReview, setShowAnswerReview] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'correct' | 'wrong' | 'skipped'>('all');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (initialResult) {
      setLocalResult(initialResult);
    } else if (requestedAttemptId) {
      // Galat id: purana/dusra result mat dikhao.
      setLocalResult(requestedFound);
    } else if (allHistoryResults.length > 0) {
      setLocalResult((prev) => prev || allHistoryResults[0]);
    } else {
      setLocalResult(null);
    }
    // requestedFound allHistoryResults se banta hai, deps me wahi kaafi hai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResult, allHistoryResults, requestedAttemptId]);

  useEffect(() => {
    setShowAnswerReview(false);
  }, [localResult?.id, localResult?.attemptId]);

  const handleUpdateAnswerKey = (
    newKey: Record<number, string>,
    _totalQ?: number,
    newOptionsCount?: number
  ) => {
    if (!localResult) return;

    const hasSavedOptionsCount =
      typeof localResult.optionsCount === 'number' &&
      Number.isInteger(localResult.optionsCount) &&
      localResult.optionsCount >= 2 &&
      localResult.optionsCount <= 6;
    const resolvedOptionsCount =
      typeof newOptionsCount === 'number' && Number.isFinite(newOptionsCount)
        ? normalizeOptionsCount(newOptionsCount)
        : hasSavedOptionsCount
          ? normalizeOptionsCount(localResult.optionsCount)
          : Object.values(newKey || {}).some((v) => String(v || '').trim().toUpperCase() === 'F') ||
              Object.values(localResult.answers || {}).some(
                (v) => String(v || '').trim().toUpperCase() === 'F'
              )
            ? 6
            : 5;
    const validKeyOptions = getOptionLabelsForCount(resolvedOptionsCount);

    const cleanKey: Record<number, string> = {};
    let configuredCount = 0;
    for (let q = 1; q <= localResult.totalQuestions; q++) {
      const val = newKey[q]?.trim().toUpperCase();
      if (val && validKeyOptions.includes(val)) {
        cleanKey[q] = val;
        configuredCount++;
      }
    }

    // Key poori clear karna bhi valid hai: result Not Evaluated ho jayega,
    // purana score chipka nahi rahega.

    const markingCorrect = localResult.markingCorrect ?? 4;
    const markingWrong = localResult.markingWrong ?? -1;
    const sectionRanges = inferSectionRanges(
      localResult.sectionPerformance,
      localResult.totalQuestions
    );

    const evaluated = evaluatePracticeAttempt({
      answers: localResult.answers,
      answerKey: cleanKey,
      totalQuestions: localResult.totalQuestions,
      markingCorrect,
      markingWrong,
      sections: sectionRanges,
      validOptions: validKeyOptions,
    });

    const isStillPending = configuredCount < localResult.totalQuestions;

    const updatedResult: TestResult = {
      ...localResult,
      correct: evaluated.correct,
      wrong: evaluated.wrong,
      unattempted: evaluated.unattempted,
      attempted: evaluated.attempted,
      score: evaluated.score,
      maxScore: evaluated.maxScore,
      markingCorrect: evaluated.markingCorrect,
      markingWrong: evaluated.markingWrong,
      accuracy: evaluated.accuracy,
      percentage: evaluated.percentage,
      answerKey: cleanKey,
      optionsCount: resolvedOptionsCount,
      sectionPerformance: evaluated.sectionPerformance,
      notEvaluated: evaluated.notEvaluated,
      answerKeyStatus: evaluated.answerKeyStatus,
      evaluationPending: evaluated.evaluationPending,
      evaluatedQuestionsCount: evaluated.evaluatedQuestionsCount,
    };

    setLocalResult(updatedResult);
    onUpdateResult?.(updatedResult);

    if (showToast) {
      showToast(
        configuredCount === 0
          ? 'Answer key clear ho gayi — result ab Not Evaluated hai.'
          : isStillPending
            ? `Partial evaluation saved (${configuredCount}/${localResult.totalQuestions} keyed). Add remaining answers anytime for full score.`
            : 'Scorecard and section breakdown recalculated with complete Answer Key!',
        'success'
      );
    }
  };

  const questionRows = useMemo(() => {
    if (!localResult) return [];
    const rows: {
      qNum: number;
      studentAns?: string;
      correctAns?: string;
      isSkipped: boolean;
      isPendingKey: boolean;
      isCorrect: boolean;
    }[] = [];

    const reviewByQ = new Map<number, NonNullable<TestResult['questionReviews']>[number]>(
      (localResult.questionReviews || []).map((rev) => [rev.questionNo, rev])
    );

    for (let qNum = 1; qNum <= localResult.totalQuestions; qNum++) {
      const review = reviewByQ.get(qNum);
      const studentAns = localResult.answers[qNum];
      const correctAns = localResult.answerKey[qNum];
      const isDropped = Boolean(review?.isDropped || correctAns?.toUpperCase() === 'DROP');
      const isPendingKey = !correctAns && !isDropped;
      const isSkipped = !studentAns && !isDropped && !isPendingKey;
      const isCorrect = review
        ? review.status === 'correct' || review.status === 'dropped'
        : isDropped
        ? true
        : !isSkipped &&
          !isPendingKey &&
          (() => {
            const normStudent = String(studentAns || '').trim().toUpperCase();
            const accepted = String(correctAns || '')
              .split(/[|/,]+/)
              .map((t) => t.trim().toUpperCase())
              .filter(Boolean);
            return accepted.includes(normStudent);
          })();

      if (filterMode === 'correct' && !isCorrect) continue;
      if (filterMode === 'wrong' && (isCorrect || isSkipped || isPendingKey)) continue;
      if (filterMode === 'skipped' && !isSkipped) continue;

      rows.push({ qNum, studentAns, correctAns, isSkipped, isPendingKey, isCorrect });
    }
    return rows;
  }, [localResult, filterMode]);

  if (!localResult) {
    return (
      <div className="p-8 sm:p-10 max-w-2xl mx-auto text-center space-y-4 my-12 ow-card">
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-[#1E1B4B] flex items-center justify-center mx-auto">
          <FileText className="w-7 h-7" />
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          {requestedNotFound ? 'Result nahi mila' : 'No Test Results Available'}
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          {requestedNotFound
            ? 'Ye result link galat hai ya is device/account par ye attempt saved nahi hai. Apni history se sahi result chuno.'
            : 'You have not completed a digital OMR practice test yet. Start a free timed practice session to generate your instant scorecard and subject breakdown.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="px-5 py-2.5 ow-btn-primary text-xs"
          >
            Practice Online Now
          </button>
          <button
            type="button"
            onClick={() => onNavigate('creator')}
            className="px-5 py-2.5 ow-btn-secondary text-xs"
          >
            Open OMR Sheet Creator
          </button>
        </div>
      </div>
    );
  }

  if (showAnswerReview) {
    return (
      <TestAnswerReviewView
        result={localResult}
        ownerScope={ownerScope}
        onBackToScorecard={() => {
          setShowAnswerReview(false);
          if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
        }}
        onRetake={onRetake}
      />
    );
  }

  const keyMeta = resolveAnswerKeyStatus(localResult);
  const isMissingKey = keyMeta.status === 'missing';
  const isPartialKey = keyMeta.status === 'partial';
  const isServerVerifiedHiddenKeys =
    localResult.verifiedByServer === true &&
    (!localResult.questionReviews || localResult.questionReviews.length === 0);
  const markingCorrect = localResult.markingCorrect ?? 4;
  const markingWrong = localResult.markingWrong ?? -1;
  const maxScore = isMissingKey
    ? 0
    : localResult.maxScore || roundMarks(keyMeta.evaluatedCount * markingCorrect);
  // Negative score ka % bhi negative dikhe — 0 par rokna galat hai.
  const percentage =
    !isMissingKey && maxScore > 0
      ? Math.round((localResult.score / maxScore) * 1000) / 10
      : 0;
  const positiveMarks = roundMarks(localResult.correct * markingCorrect);
  // Purane attempt me markingWrong 0 save ho gaya ho to bhi question review
  // ke asal marksAwarded se negative total nikalo — label kabhi jhootha 0 na ho.
  const reviewNegativeMarks = roundMarks(
    Math.abs(
      (localResult.questionReviews || [])
        .filter((r) => r.status === 'incorrect' && typeof r.marksAwarded === 'number')
        .reduce((sum, r) => sum + Math.min(0, r.marksAwarded || 0), 0)
    )
  );
  const negativeMarks = Math.max(
    roundMarks(Math.abs(localResult.wrong * markingWrong)),
    reviewNegativeMarks
  );
  const negativePerWrong =
    localResult.wrong > 0 && negativeMarks > 0
      ? roundMarks(negativeMarks / localResult.wrong)
      : Math.abs(markingWrong);

  const handleDownloadReport = async () => {
    setIsExportingPdf(true);
    try {
      await downloadAnyResultPdf({
        testResult: localResult,
        ownerScope,
      });

      if (showToast) {
        showToast('Scorecard PDF report downloaded and saved to Dashboard Downloads!', 'success');
      }
    } catch (err) {
      console.error('Error generating scorecard PDF:', err);
      if (showToast) {
        showToast('Failed to export PDF report.', 'error');
      }
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="w-full min-w-0 p-3 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 sm:space-y-7 box-border">
      {/* Previous Attempts Switcher Bar */}
      {allHistoryResults.length > 1 && (
        <div className="ow-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 min-w-0">
            <History className="w-4 h-4 text-[#1E1B4B] shrink-0" />
            <span className="truncate">
              Evaluated Test History ({allHistoryResults.length} Attempts):
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto min-w-0">
            <select
              value={localResult.attemptId || localResult.id}
              onChange={(e) => {
                const selectedVal = e.target.value;
                const found = allHistoryResults.find(
                  (r) => (r.attemptId || r.id) === selectedVal || r.id === selectedVal
                );
                if (found) {
                  setConfirmDeleteId(null);
                  setLocalResult(found);
                  onSelectResult?.(found);
                }
              }}
              className="w-full sm:w-auto sm:max-w-xs md:max-w-sm min-w-0 px-3 py-1.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#1E1B4B]"
            >
              {allHistoryResults.map((tr) => {
                const optKey = tr.attemptId || tr.id;
                const trKey = resolveAnswerKeyStatus(tr);
                const scoreLabel =
                  trKey.status === 'missing'
                    ? 'Not Evaluated — answer key nahi di gayi'
                    : trKey.status === 'partial'
                    ? `${tr.score}/${tr.maxScore} • Partial ${trKey.evaluatedCount}/${tr.totalQuestions}`
                    : `${tr.score}/${tr.maxScore}`;
                return (
                  <option key={optKey} value={optKey}>
                    {tr.testName} — {scoreLabel} ({tr.date})
                  </option>
                );
              })}
            </select>
            {onDeleteResult && (
              confirmDeleteId === localResult.id ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const idToRemove = localResult.id;
                      setConfirmDeleteId(null);
                      onDeleteResult(idToRemove);
                    }}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(localResult.id)}
                  title="Delete this result"
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Pending / Partial Answer Key Banner */}
      {(isMissingKey || isPartialKey) && (
        <div className="ow-card border-amber-300 bg-amber-50/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-amber-800 text-xs font-extrabold uppercase tracking-wide">
              <Key className="w-4 h-4 shrink-0" />
              <span>
                {isMissingKey
                  ? `No Answer Key (0/${localResult.totalQuestions} Keyed)`
                  : `Partial Answer Key (${keyMeta.evaluatedCount}/${localResult.totalQuestions} Evaluated • ${keyMeta.notEvaluatedCount} Not Evaluated)`}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-amber-950 leading-relaxed">
              {isMissingKey
                ? `Your ${localResult.attempted} marked OMR responses are safely saved. Score is not calculated until you enter an answer key.`
                : `Score and max marks (${maxScore}) are calculated only over the ${keyMeta.evaluatedCount} keyed questions. The remaining ${keyMeta.notEvaluatedCount} questions are marked Not Evaluated and excluded from max score.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="px-4 py-2.5 min-h-[44px] bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-extrabold rounded-xl inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Key className="w-4 h-4" />
            <span>Add Answer Key &amp; Evaluate</span>
          </button>
        </div>
      )}

      {/* Top Scorecard Summary Card (Crisp White Card with Indigo Accent Border — No Dark Inner Banner) */}
      <div className="w-full min-w-0 ow-card border-t-4 border-t-[#1E1B4B] p-4 sm:p-6 lg:p-8 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6 min-w-0">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-[#C2410C] text-[11px] sm:text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isMissingKey
                  ? 'Responses Saved • Not Evaluated — answer key nahi di gayi'
                  : isPartialKey
                  ? `Partial Key Evaluated (${keyMeta.evaluatedCount}/${localResult.totalQuestions} Qs)`
                  : 'Evaluation Report Ready'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight break-words leading-snug">
              {localResult.testName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 pt-1">
              <span>Date: {localResult.date}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#1E1B4B] shrink-0" />
                Time: {localResult.timeTaken}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">•</span>
              <span>Total Questions: {localResult.totalQuestions}</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">•</span>
              <span
                className={
                  localResult.verifiedByServer === true
                    ? 'font-bold text-emerald-700'
                    : 'font-semibold text-slate-500'
                }
              >
                {localResult.verifiedByServer === true
                  ? 'Server-Verified Score'
                  : 'Practice Score (Client-Evaluated)'}
              </span>
            </div>
          </div>

          {/* Score Summary Box — Preserves grid-cols-2 divide-x for 390px responsiveness */}
          <div className="w-full md:w-auto md:min-w-[280px] grid grid-cols-2 divide-x divide-indigo-200/80 bg-indigo-50/70 border border-indigo-200/90 rounded-2xl shrink-0">
            <div className="p-3.5 sm:p-4 text-center min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {isMissingKey ? 'Status' : 'Total Score'}
              </div>
              {isMissingKey ? (
                <>
                  <div className="text-lg sm:text-xl font-extrabold text-amber-800 mt-1.5 leading-tight">
                    Not Evaluated
                  </div>
                  <div className="text-[10px] text-amber-700 font-semibold mt-1">
                    Not Evaluated — answer key nahi di gayi
                  </div>
                </>
              ) : (
                <>
                  <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#1E1B4B] mt-0.5 tabular-nums leading-tight break-words">
                    {localResult.score}{' '}
                    <span className="text-sm sm:text-lg font-semibold text-slate-500">
                      / {maxScore}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-600 font-semibold mt-1 break-words tabular-nums">
                    ({localResult.correct} Correct, {localResult.wrong} Wrong
                    {isPartialKey ? `, ${keyMeta.notEvaluatedCount} Not Eval` : ''})
                  </div>
                </>
              )}
            </div>

            <div className="p-3.5 sm:p-4 text-center min-w-0">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {isMissingKey ? 'Answered' : 'Accuracy'}
              </div>
              <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#15803D] mt-0.5 tabular-nums leading-tight">
                {isMissingKey ? localResult.attempted : `${localResult.accuracy}%`}
              </div>
              <div className="text-[10px] text-slate-600 font-semibold mt-1 tabular-nums">
                {localResult.attempted}/{localResult.totalQuestions}{' '}
                {isMissingKey ? 'Marked' : 'Attempted'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Breakdown Cards (Success-green strictly for Correct semantics) */}
      {isMissingKey ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0">
              <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                {localResult.totalQuestions}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Total Questions
              </div>
            </div>
          </div>

          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-green-50 border border-green-200 text-[#047857] flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-[#047857] tabular-nums">
                {localResult.attempted}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Responses Marked
              </div>
            </div>
          </div>

          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center flex-shrink-0">
              <MinusCircle className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                {Math.max(0, localResult.totalQuestions - localResult.attempted)}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Blank / Left Unmarked
              </div>
            </div>
          </div>

          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center flex-shrink-0">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-amber-700" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-amber-900 tabular-nums">
                {localResult.timeTaken}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-amber-800 truncate">
                Time Taken (No Key)
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-green-50 border border-green-200 text-[#15803D] flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">{localResult.correct}</div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                Correct (+{positiveMarks})
              </div>
            </div>
          </div>

          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center flex-shrink-0">
              <XCircle className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">{localResult.wrong}</div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                {negativeMarks > 0
                  ? `Incorrect (-${negativePerWrong} each · -${negativeMarks} total)`
                  : 'Incorrect (no negative)'}
              </div>
            </div>
          </div>

          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center flex-shrink-0">
              <MinusCircle className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                {isPartialKey ? keyMeta.notEvaluatedCount : localResult.unattempted}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                {isPartialKey ? 'Not Evaluated' : 'Skipped (0)'}
              </div>
            </div>
          </div>

          <div className="ow-card p-3.5 sm:p-4 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-indigo-50 border border-indigo-200 text-[#1E1B4B] flex items-center justify-center flex-shrink-0">
              <Award className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className={`text-xl sm:text-2xl font-extrabold tabular-nums ${percentage < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                {`${percentage}%`}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate">
                {isPartialKey ? 'Evaluated Score %' : 'Overall Score %'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Card */}
      <div className="ow-card border-indigo-200/80 bg-indigo-50/40 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white border border-indigo-200/90 text-[#1E1B4B] flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#1E1B4B] leading-snug">
              Apna feedback do — OMRWallah ko behtar banane me madad karein
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Quick 1-minute feedback form • No sign-in required
            </p>
          </div>
        </div>
        <a
          href="https://forms.gle/DjjUcoDuq32gVnqQ8"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold transition-colors shrink-0"
        >
          <span>Give Feedback</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Section-wise Performance Breakdown */}
      {localResult.sectionPerformance && localResult.sectionPerformance.length > 0 && (
        <div className="ow-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Layers className="w-5 h-5 text-[#1E1B4B]" />
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Subject / Section-wise Analysis
                </h3>
                <p className="text-xs text-slate-500">
                  {isMissingKey
                    ? 'Breakdown of your responses across exam sections (not evaluated — answer key nahi di gayi)'
                    : 'Detailed breakdown of your performance across exam sections'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {localResult.sectionPerformance.map((sec, i) => {
              const secIsUnkeyed =
                isMissingKey ||
                sec.maxScore === 0 ||
                (sec.notEvaluated !== undefined && sec.notEvaluated === sec.totalQuestions);
              const secAnswered =
                typeof sec.attempted === 'number'
                  ? sec.attempted
                  : (() => {
                      if (sec.startQ && sec.endQ) {
                        let count = 0;
                        for (let q = sec.startQ; q <= sec.endQ; q++) {
                          if (localResult.answers?.[q]) count++;
                        }
                        return count;
                      }
                      return Math.max(0, sec.totalQuestions - (sec.unattempted ?? 0));
                    })();
              const secBlank = Math.max(0, sec.totalQuestions - secAnswered);
              const secHasPartialKey = !isMissingKey && !secIsUnkeyed && (sec.notEvaluated ?? 0) > 0;
              const evaluableCount = sec.totalQuestions - (sec.notEvaluated ?? 0);

              return (
                <div key={i} className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 uppercase tracking-wide">
                      {sec.sectionName}
                    </span>
                    {secIsUnkeyed ? (
                      <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Not Evaluated — answer key nahi di gayi
                      </span>
                    ) : (
                      <div className="text-right">
                        <span className="text-xs font-bold text-[#1E1B4B] tabular-nums">
                          {sec.score} / {sec.maxScore} Marks
                        </span>
                        {secHasPartialKey && (
                          <div className="text-[10px] text-amber-700 font-semibold">
                            Partial ({evaluableCount}/{sec.totalQuestions} Qs)
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Semantic Progress Bar (Green = Correct, Red = Wrong, Neutral when unkeyed) */}
                  {secIsUnkeyed ? (
                    <div
                      className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"
                      title="Not Evaluated — answer key nahi di gayi"
                    />
                  ) : (
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
                      <div
                        style={{
                          width: `${(sec.correct / Math.max(1, evaluableCount)) * 100}%`,
                        }}
                        className="bg-[#16A34A] h-full"
                        title={`Correct: ${sec.correct}`}
                      />
                      <div
                        style={{
                          width: `${(sec.wrong / Math.max(1, evaluableCount)) * 100}%`,
                        }}
                        className="bg-rose-500 h-full"
                        title={`Wrong: ${sec.wrong}`}
                      />
                    </div>
                  )}

                  {secIsUnkeyed ? (
                    <div className="grid grid-cols-4 gap-2 pt-1 text-center tabular-nums">
                      <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200/70">
                        <div className="text-xs font-extrabold text-slate-800">{sec.totalQuestions}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Total</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200/70">
                        <div className="text-xs font-extrabold text-[#047857]">{secAnswered}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Marked</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200/70">
                        <div className="text-xs font-extrabold text-slate-700">{secBlank}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Blank</div>
                      </div>
                      <div className="bg-amber-50 rounded-lg p-1.5 border border-amber-200/70">
                        <div className="text-xs font-extrabold text-amber-800">—</div>
                        <div className="text-[10px] text-amber-700 font-semibold">Not Eval</div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 pt-1 text-center tabular-nums">
                      <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200/70">
                        <div className="text-xs font-extrabold text-slate-800">{sec.totalQuestions}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Total</div>
                      </div>
                      <div className="bg-green-50/70 rounded-lg p-1.5 border border-green-200/70">
                        <div className="text-xs font-extrabold text-[#15803D]">{sec.correct}</div>
                        <div className="text-[10px] text-[#15803D] font-semibold">Right</div>
                      </div>
                      <div className="bg-rose-50/70 rounded-lg p-1.5 border border-rose-200/70">
                        <div className="text-xs font-extrabold text-rose-700">{sec.wrong}</div>
                        <div className="text-[10px] text-rose-600 font-semibold">Wrong</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-1.5 border border-slate-200/70">
                        <div className="text-xs font-extrabold text-slate-800">{sec.accuracy}%</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Acc.</div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Result ke baad: pehle free demo practice, fir Test Pass */}
      <ResultNextStepsCard
        examName="Previous Year Papers"
        mode="omr"
        source="omr_result"
        onNavigate={onNavigate}
      />

      {/* Action Buttons Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 ow-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {!isServerVerifiedHiddenKeys && (
          <button
            type="button"
            onClick={() => {
              setShowAnswerReview(true);
              if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                window.scrollTo({ top: 0, behavior: 'auto' });
              }
            }}
            className="px-4 py-2.5 ow-btn-primary text-xs"
          >
            <BookOpen className="w-4 h-4" />
            <span>Review Answers / Solutions</span>
          </button>
          )}

          <button
            type="button"
            onClick={onRetake}
            className="px-4 py-2.5 ow-btn-secondary text-xs"
          >
            <RotateCcw className="w-4 h-4 text-[#1E1B4B]" />
            <span>Practice Again</span>
          </button>

          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="px-4 py-2.5 ow-btn-secondary text-xs"
          >
            <Key className="w-4 h-4 text-[#1E1B4B]" />
            <span>Edit Answer Key &amp; Recalculate</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="px-4 py-2.5 ow-btn-secondary text-xs"
          >
            <BarChart2 className="w-4 h-4 text-[#1E1B4B]" />
            <span>View Full Analytics</span>
          </button>
        </div>

        <button
          type="button"
          disabled={isExportingPdf}
          onClick={handleDownloadReport}
          className="px-4 py-2.5 ow-btn-brand disabled:opacity-50 text-xs"
        >
          <Download className="w-4 h-4" />
          <span>{isExportingPdf ? 'Generating PDF...' : 'Download Scorecard PDF'}</span>
        </button>
      </div>

      {/* Question-by-Question Answer Key Comparison */}
      <div className="ow-card overflow-hidden min-w-0">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h3 className="font-extrabold text-base text-slate-900">
              Question-by-Question Analysis
            </h3>
            <p className="text-xs text-slate-500">
              Compare your marked bubbles against the practice answer key, or open full question solutions
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {!isServerVerifiedHiddenKeys && (
            <button
              type="button"
              onClick={() => {
                setShowAnswerReview(true);
                if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[#1E1B4B] font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Review Answers / Solutions</span>
            </button>
            )}
            {/* Filter Buttons */}
            <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold max-w-full">
              <Filter className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1 shrink-0" />
              {(['all', 'correct', 'wrong', 'skipped'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition-colors cursor-pointer ${
                    filterMode === mode
                      ? 'bg-white text-[#1E1B4B] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
          {questionRows.map(({ qNum, studentAns, correctAns, isSkipped, isPendingKey, isCorrect }) => (
            <div
              key={qNum}
              className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
                isPendingKey
                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                  : isSkipped
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : isCorrect
                  ? 'bg-green-50/70 border-green-200 text-green-950'
                  : 'bg-rose-50/70 border-rose-200 text-rose-950'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-xs">Q.{qNum}</span>
                {isPendingKey ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                    Not Evaluated
                  </span>
                ) : isSkipped ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                    Skipped
                  </span>
                ) : isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600" />
                )}
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-black/5">
                <div>
                  <span className="text-[10px] text-slate-500 block">Yours</span>
                  <span className="font-extrabold">{studentAns || '—'}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 block">Key</span>
                  <span className="font-extrabold text-[#15803D]">{correctAns || '—'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Answer Key Modal for post-test recalculation */}
      <AnswerKeyModal
        isOpen={showKeyModal}
        onClose={() => setShowKeyModal(false)}
        totalQuestions={localResult.totalQuestions}
        optionsList={
          typeof localResult.optionsCount === 'number' &&
          Number.isInteger(localResult.optionsCount) &&
          localResult.optionsCount >= 2 &&
          localResult.optionsCount <= 6
            ? getOptionLabelsForCount(localResult.optionsCount)
            : undefined
        }
        currentKey={localResult.answerKey}
        onSaveKey={handleUpdateAnswerKey}
        showToast={showToast}
      />
    </div>
  );
};
