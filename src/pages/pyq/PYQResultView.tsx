import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Info,
  LayoutDashboard,
  Loader2,
  MinusCircle,
  RotateCcw,
  XCircle,
  MessageSquare,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { UnifiedAttemptResult } from '../../types/pyq';
import {
  describeDroppedPolicy,
  formatDurationSeconds,
  resolveAnswerKeyStatus,
  unifiedResultToTestResult,
} from '../../utils/unifiedScoringEngine';
import { downloadUnifiedResultPdf } from '../../utils/resultPdfExporter';
import { useOptionalAuth } from '../../context/AuthContext';
import { resolveOwnerScope } from '../../services/studentWorkspaceService';
import { TestAnswerReviewView } from '../../components/omr/TestAnswerReviewView';
import { ResultNextStepsCard } from '../../components/common/ResultNextStepsCard';

interface PYQResultViewProps {
  result: UnifiedAttemptResult;
  onRetry: () => void;
  onNavigate: (route: string) => void;
  libraryRoute?: string;
  libraryLabel?: string;
}

export const PYQResultView: React.FC<PYQResultViewProps> = ({
  result,
  onRetry,
  onNavigate,
  libraryRoute,
  libraryLabel,
}) => {
  const auth = useOptionalAuth();
  const ownerScope = resolveOwnerScope(auth?.user?.uid);
  const [reviewFilter, setReviewFilter] = useState<
    | 'all'
    | 'answered'
    | 'blank'
    | 'correct'
    | 'incorrect'
    | 'unattempted'
    | 'not_evaluated'
    | 'dropped'
    | 'bonus'
  >('all');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showAnswerReview, setShowAnswerReview] = useState(false);

  const keyMeta = useMemo(() => resolveAnswerKeyStatus(result), [result]);
  const isMissingKey = keyMeta.status === 'missing';
  const isPartialKey = keyMeta.status === 'partial';
  const hasAnswerKey = !isMissingKey;
  const isServerVerifiedHiddenKeys =
    result.verifiedByServer === true && result.questionReviews.length === 0;

  const responseAnsweredCount = useMemo(
    () => result.questionReviews.filter((r) => Boolean(r.studentAnswer && r.studentAnswer.trim())).length,
    [result.questionReviews]
  );
  const responseBlankCount = Math.max(0, result.totalQuestions - responseAnsweredCount);

  const bonusCount = useMemo(
    () =>
      result.questionReviews.filter(
        (r) => Boolean(r.isBonus || r.answerType === 'bonus' || r.status === 'bonus')
      ).length,
    [result.questionReviews]
  );

  const nonBonusDroppedCount = useMemo(
    () =>
      result.questionReviews.filter(
        (r) => r.status === 'dropped' && !r.isBonus && r.answerType !== 'bonus'
      ).length,
    [result.questionReviews]
  );

  const filteredReviews = useMemo(() => {
    if (reviewFilter === 'all') return result.questionReviews;
    if (reviewFilter === 'answered') {
      return result.questionReviews.filter((r) => Boolean(r.studentAnswer && r.studentAnswer.trim()));
    }
    if (reviewFilter === 'blank') {
      return result.questionReviews.filter((r) => !r.studentAnswer || !r.studentAnswer.trim());
    }
    if (reviewFilter === 'bonus') {
      return result.questionReviews.filter(
        (r) => Boolean(r.isBonus || r.answerType === 'bonus' || r.status === 'bonus')
      );
    }
    return result.questionReviews.filter((r) => r.status === reviewFilter);
  }, [result.questionReviews, reviewFilter]);

  const convertedResult = useMemo(() => unifiedResultToTestResult(result), [result]);

  // Result.negativeMarks purane attempt me 0 ho to review se asal total lo.
  const derivedNegativeMarks = useMemo(() => {
    const fromReviews = Math.abs(
      result.questionReviews
        .filter((r) => r.status === 'incorrect' && typeof r.marksAwarded === 'number')
        .reduce((sum, r) => sum + Math.min(0, r.marksAwarded || 0), 0)
    );
    return Math.max(Math.abs(result.negativeMarks || 0), Math.round(fromReviews * 100) / 100);
  }, [result]);

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadUnifiedResultPdf(result, ownerScope);
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (showAnswerReview) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] pb-20">
        <TestAnswerReviewView
          result={convertedResult}
          ownerScope={ownerScope}
          onBackToScorecard={() => {
            setShowAnswerReview(false);
            if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
              window.scrollTo({ top: 0, behavior: 'auto' });
            }
          }}
          onRetake={onRetry}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20">
      {/* Top Scorecard Banner */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          {result.isDemonstration && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Demonstration / Sample — Not an Official PYQ:</strong> This result is from
                the {result.totalQuestions}-question original demonstration set for testing
                OMRWallah’s unified scoring engine.
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#1E1B4B] uppercase tracking-wider">
                <span>{result.examName}</span>
                <span>•</span>
                <span>{result.examMode.toUpperCase()} Scorecard</span>
                <span>•</span>
                <span className="font-mono">v{result.paperVersion}</span>
                {result.submissionReason === 'auto_timer' && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 normal-case">
                    Auto-Submitted on Timer Expiry
                  </span>
                )}
                {isMissingKey ? (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 normal-case">
                    Response Summary (Not Evaluated — answer key nahi di gayi)
                  </span>
                ) : isPartialKey ? (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 normal-case">
                    Partial Key ({keyMeta.evaluatedCount}/{result.totalQuestions} Evaluated)
                  </span>
                ) : result.verifiedByServer === true ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 normal-case">
                    Server-Verified Score
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 normal-case">
                    Practice Score (Client-Evaluated)
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5">
                {result.paperTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Submitted on {new Date(result.submittedAt).toLocaleString()} • Saved locally for
                your Dashboard
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasAnswerKey && !isServerVerifiedHiddenKeys && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAnswerReview(true);
                    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                      window.scrollTo({ top: 0, behavior: 'auto' });
                    }
                  }}
                  className="ow-btn-primary px-4 py-2.5 text-xs sm:text-sm"
                >
                  <BookOpen className="w-4 h-4" />
                  Review Answers / Solutions
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="ow-btn-brand px-4 py-2.5 text-xs sm:text-sm disabled:opacity-60"
              >
                {downloadingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {hasAnswerKey ? 'Download Result PDF' : 'Download Response Summary PDF'}
              </button>
              <button
                type="button"
                onClick={onRetry}
                className="ow-btn-secondary px-3.5 py-2.5 text-xs sm:text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Test
              </button>
            </div>
          </div>

          {/* Primary KPI Cards */}
          {!hasAnswerKey ? (
            <>
              <div className="mt-7 grid grid-cols-2 lg:grid-cols-4 gap-4 ow-tabular">
                <div className="ow-card border-t-4 border-t-[#047857] p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500">Total Questions</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {result.totalQuestions}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Recorded on digital OMR sheet
                  </div>
                </div>

                <div className="ow-card p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500">Answered</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#047857] tabular-nums mt-1">
                    {responseAnsweredCount}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {result.totalQuestions > 0
                      ? `${((responseAnsweredCount / result.totalQuestions) * 100).toFixed(1)}% of sheet filled`
                      : '—'}
                  </div>
                </div>

                <div className="ow-card p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500">Blank / Unanswered</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-700 tabular-nums mt-1">
                    {responseBlankCount}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Left unmarked before submit
                  </div>
                </div>

                <div className="ow-card p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#047857]" /> Time Taken
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {formatDurationSeconds(result.timeTakenSeconds)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    Out of {result.durationMinutes} min allocated
                  </div>
                </div>
              </div>

              <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-950">Not Evaluated — answer key nahi di gayi: </strong>
                  You practiced in timed bubbling mode without an answer key. Review your recorded bubble responses and time summary below, or restart with an optional answer key to calculate positive/negative marks.
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="mt-7 grid grid-cols-2 lg:grid-cols-4 gap-4 ow-tabular">
                <div className="ow-card border-t-4 border-t-[#15803D] p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500">Final Score</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#15803D] tabular-nums mt-1">
                    {result.finalScore}{' '}
                    <span className="text-sm font-semibold text-slate-500">
                      / {result.maximumMarks}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                    ({result.correct} Correct, {result.incorrect} Wrong
                    {bonusCount > 0 ? `, ${bonusCount} Bonus` : ''} • +{result.positiveMarks} /{' '}
                    {derivedNegativeMarks === 0 ? '0' : `-${derivedNegativeMarks}`} marks
                    {result.bonusMarks > 0 ? `, +${result.bonusMarks} Bonus` : ''})
                  </div>
                </div>

                <div className="ow-card p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500">Percentage</div>
                  <div className={`text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 ${result.percentage < 0 ? 'text-rose-700' : 'text-[#1E1B4B]'}`}>
                    {result.percentage.toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Score relative to effective max marks
                  </div>
                </div>

                <div className="ow-card p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500">Accuracy</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#15803D] tabular-nums mt-1">
                    {result.accuracy.toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {result.correct} correct out of {result.correct + result.incorrect} evaluated
                  </div>
                </div>

                <div className="ow-card p-4 sm:p-5">
                  <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#1E1B4B]" /> Time Taken
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {formatDurationSeconds(result.timeTakenSeconds)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    Out of {result.durationMinutes} min allocated
                  </div>
                </div>
              </div>

              {isPartialKey && (
                <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-amber-950">
                      Partial Answer Key ({keyMeta.evaluatedCount} of {result.totalQuestions} Evaluated):{' '}
                    </strong>
                    Score, max marks ({result.maximumMarks}), percentage, and accuracy are calculated strictly over the {keyMeta.evaluatedCount} questions with an answer key. The remaining {keyMeta.notEvaluatedCount} questions are marked <strong>Not Evaluated</strong> (never Unattempted) and excluded from max score.
                  </div>
                </div>
              )}

              {/* Count Breakdown Strip */}
              <div
                className={`mt-4 grid grid-cols-3 ${
                  keyMeta.notEvaluatedCount > 0 ? 'sm:grid-cols-7' : 'sm:grid-cols-6'
                } gap-2.5 text-xs ow-tabular`}
              >
                {[
                  { label: 'Total Qs', value: result.totalQuestions, cls: 'text-slate-900' },
                  { label: 'Attempted', value: result.attempted, cls: 'text-[#1E1B4B]' },
                  { label: 'Correct', value: result.correct, cls: 'text-[#15803D]' },
                  {
                    label:
                      derivedNegativeMarks > 0
                        ? `Incorrect (-${derivedNegativeMarks})`
                        : 'Incorrect (no negative)',
                    value: result.incorrect,
                    cls: 'text-rose-700',
                  },
                  { label: 'Unattempted', value: result.unattempted, cls: 'text-slate-600' },
                  ...(keyMeta.notEvaluatedCount > 0
                    ? [
                        {
                          label: 'Not Evaluated',
                          value: keyMeta.notEvaluatedCount,
                          cls: 'text-amber-700',
                        },
                      ]
                    : []),
                  {
                    label: bonusCount > 0 ? 'Bonus / Dropped' : 'Dropped',
                    value: bonusCount > 0 ? Math.max(bonusCount, result.dropped) : result.dropped,
                    cls: 'text-amber-700',
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="bg-slate-50 border border-slate-200/90 rounded-xl px-3 py-2.5 text-center"
                  >
                    <div className="text-[11px] text-slate-500">{item.label}</div>
                    <div className={`text-lg font-bold tabular-nums mt-0.5 ${item.cls}`}>
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Dropped Policy Transparency */}
              <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 text-xs text-slate-700 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900">Scoring &amp; Dropped Question Policy: </strong>
                  {describeDroppedPolicy(result.droppedPolicy)} Note: OMRWallah reports only your genuine
                  scorecard metrics and never displays fabricated All-India Ranks or percentiles.
                </div>
              </div>
            </>
          )}

          {/* Feedback Card */}
          <div className="mt-4 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
        </div>
      </section>

      {/* Main Analytics & Review Sections */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 space-y-6">
        {/* Section-Wise & Subject-Wise Tables (shown only when answer key enables scoring) */}
        {hasAnswerKey && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Section-wise Performance */}
          <section className="ow-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/90">
              <h2 className="text-sm font-bold text-slate-900">Section-Wise Performance</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Section</th>
                    <th className="py-2.5 px-2 text-center">Cor</th>
                    <th className="py-2.5 px-2 text-center">Inc</th>
                    <th className="py-2.5 px-2 text-right">Score</th>
                    <th className="py-2.5 px-4 text-right">Acc%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.sectionPerformance.map((sec, idx) => {
                    const isSecUnkeyed = sec.maxScore === 0 || sec.notEvaluated === sec.totalQuestions;
                    return (
                      <tr key={`${sec.sectionName}-${idx}`}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{sec.sectionName}</td>
                        <td className="py-2.5 px-2 text-center font-semibold text-[#15803D] tabular-nums">
                          {isSecUnkeyed ? '—' : sec.correct}
                        </td>
                        <td className="py-2.5 px-2 text-center font-semibold text-rose-700 tabular-nums">
                          {isSecUnkeyed ? '—' : sec.incorrect}
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-slate-900 tabular-nums">
                          {isSecUnkeyed ? 'Not Eval' : `${sec.score}/${sec.maxScore}`}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-700 tabular-nums">
                          {isSecUnkeyed ? '—' : `${sec.accuracy.toFixed(0)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Subject-wise Performance */}
          <section className="ow-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/90">
              <h2 className="text-sm font-bold text-slate-900">Subject-Wise Performance</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-2 text-center">Att</th>
                    <th className="py-2.5 px-2 text-center">Cor</th>
                    <th className="py-2.5 px-2 text-right">Score</th>
                    <th className="py-2.5 px-4 text-right">Acc%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.subjectPerformance.map((sub) => {
                    const isSubUnkeyed = sub.maxScore === 0 || sub.notEvaluated === sub.totalQuestions;
                    return (
                      <tr key={sub.subject}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{sub.subject}</td>
                        <td className="py-2.5 px-2 text-center text-slate-700 tabular-nums">
                          {sub.attempted}/{sub.totalQuestions}
                        </td>
                        <td className="py-2.5 px-2 text-center font-semibold text-[#15803D] tabular-nums">
                          {isSubUnkeyed ? '—' : sub.correct}
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-slate-900 tabular-nums">
                          {isSubUnkeyed ? 'Not Eval' : `${sub.score}/${sub.maxScore}`}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-700 tabular-nums">
                          {isSubUnkeyed ? '—' : `${sub.accuracy.toFixed(0)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        )}

        {/* Result ke baad: pehle free demo practice, fir Test Pass */}
        {!result.isLocalStudentPdf && (
          <ResultNextStepsCard
            examName={result.examName}
            examSlug={result.examSlug}
            excludeSlug={result.paperSlug}
            mode={result.examMode === 'cbt' ? 'cbt' : 'pyq'}
            source={result.examMode === 'cbt' ? 'cbt_result' : 'pyq_result'}
            onNavigate={onNavigate}
          />
        )}

        {/* Question-Wise Review */}
        <section className="ow-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {hasAnswerKey ? 'Question-Wise Answer Review' : 'Recorded OMR Responses'}
              </h2>
              <p className="text-xs text-slate-500">
                {hasAnswerKey
                  ? `Compare your ${result.examMode.toUpperCase()} responses against the verified answer key and explanations.`
                  : 'Bubbles recorded during your practice session (no answer key supplied, so no marks were calculated).'}
              </p>
            </div>
            {!isServerVerifiedHiddenKeys && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(hasAnswerKey
                ? ([
                    { id: 'all', label: `All (${result.totalQuestions})` },
                    { id: 'correct', label: `Correct (${result.correct})` },
                    { id: 'incorrect', label: `Incorrect (${result.incorrect})` },
                    { id: 'unattempted', label: `Unattempted (${result.unattempted})` },
                    ...(keyMeta.notEvaluatedCount > 0
                      ? [
                          {
                            id: 'not_evaluated' as const,
                            label: `Not Evaluated (${keyMeta.notEvaluatedCount})`,
                          },
                        ]
                      : []),
                    ...(bonusCount > 0
                      ? [{ id: 'bonus' as const, label: `Bonus (${bonusCount})` }]
                      : []),
                    ...(nonBonusDroppedCount > 0
                      ? [{ id: 'dropped' as const, label: `Dropped (${nonBonusDroppedCount})` }]
                      : []),
                  ] as const)
                : ([
                    { id: 'all', label: `All (${result.totalQuestions})` },
                    { id: 'answered', label: `Answered (${responseAnsweredCount})` },
                    { id: 'blank', label: `Blank (${responseBlankCount})` },
                  ] as const)
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReviewFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
                    reviewFilter === f.id
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            )}
          </div>

          {isServerVerifiedHiddenKeys ? (
            <div className="p-6 text-center bg-emerald-50/50 border-t border-emerald-100">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold mb-2">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Server-Verified Scorecard
              </div>
              <p className="text-sm font-medium text-slate-700 max-w-xl mx-auto">
                Server-verified scorecard — official question-level answer keys remain protected server-side.
              </p>
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-xs font-semibold">
                  <th className="py-2.5 px-4 w-16">Q#</th>
                  <th className="py-2.5 px-3">Your Answer</th>
                  <th className="py-2.5 px-3">Accepted Key</th>
                  <th className="py-2.5 px-3">Result</th>
                  <th className="py-2.5 px-3 text-right">Marks</th>
                  <th className="py-2.5 px-4">Subject &amp; Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReviews.map((row) => {
                  const rowIsBonus = Boolean(
                    row.isBonus || row.answerType === 'bonus' || row.status === 'bonus'
                  );
                  const rowIsMulti =
                    !rowIsBonus &&
                    (row.answerType === 'multi' || row.acceptedAnswers.length > 1);
                  return (
                    <tr key={row.questionNo} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-bold text-slate-900 tabular-nums">
                        Q{row.questionNo}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {row.studentAnswer || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#15803D]">
                        {rowIsBonus ? (
                          <div>
                            <div className="text-amber-800 font-bold">Bonus — marks to all</div>
                            <div className="text-[11px] text-amber-700 font-medium">
                              बोनस — सभी को अंक (ALL)
                            </div>
                          </div>
                        ) : row.isDropped ? (
                          'DROPPED'
                        ) : rowIsMulti ? (
                          <div>
                            <div>{row.acceptedAnswers.join(' | ')}</div>
                            <div className="text-[11px] text-slate-500 font-medium">
                              Any accepted / कोई भी मान्य
                            </div>
                          </div>
                        ) : row.acceptedAnswers.length > 0 ? (
                          row.acceptedAnswers.join(' / ')
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {!hasAnswerKey ? (
                          row.studentAnswer ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857]">
                              <CheckCircle2 className="w-4 h-4 text-[#047857]" /> Answered • Not Evaluated
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                              <MinusCircle className="w-4 h-4 text-slate-400" /> Blank • Not Evaluated
                            </span>
                          )
                        ) : row.status === 'not_evaluated' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                            <Info className="w-4 h-4 text-amber-600" />
                            {row.studentAnswer ? 'Answered • Not Evaluated' : 'Not Evaluated'}
                          </span>
                        ) : rowIsBonus ? (
                          <span className="inline-flex flex-col text-xs font-semibold text-amber-800">
                            <span className="inline-flex items-center gap-1">
                              <Sparkles className="w-4 h-4 text-amber-600" /> Bonus — marks to all
                            </span>
                            <span className="text-[11px] font-medium text-amber-700">
                              बोनस — सभी को अंक
                            </span>
                          </span>
                        ) : row.status === 'correct' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> Correct
                          </span>
                        ) : row.status === 'incorrect' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                            <XCircle className="w-4 h-4 text-rose-600" /> Incorrect
                          </span>
                        ) : row.status === 'unattempted' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <MinusCircle className="w-4 h-4 text-slate-400" /> Unattempted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                            <AlertTriangle className="w-4 h-4 text-amber-600" /> Dropped
                          </span>
                        )}
                      </td>
                    <td
                      className={`py-3 px-3 text-right font-bold tabular-nums ${
                        !hasAnswerKey || row.status === 'not_evaluated'
                          ? 'text-slate-400'
                          : row.marksAwarded > 0
                          ? 'text-[#15803D]'
                          : row.marksAwarded < 0
                          ? 'text-rose-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {!hasAnswerKey || row.status === 'not_evaluated'
                        ? '—'
                        : row.marksAwarded > 0
                        ? `+${row.marksAwarded}`
                        : row.marksAwarded}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-md">
                      <div className="font-semibold text-slate-800">{row.subject}</div>
                      {row.questionText && (
                        <p className="mt-1 text-slate-800 font-medium leading-snug">
                          {row.questionText}
                        </p>
                      )}
                      {row.explanation && (
                        <p className="mt-1 text-slate-600 leading-relaxed">{row.explanation}</p>
                      )}
                      {row.explanationHi && (
                        <p className="mt-0.5 text-slate-500 leading-relaxed">{row.explanationHi}</p>
                      )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </section>

        {/* Bottom Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="ow-btn-secondary px-4 py-2.5 text-xs sm:text-sm"
          >
            <LayoutDashboard className="w-4 h-4 text-[#1E1B4B]" />
            Back to Dashboard
          </button>

          <button
            type="button"
            onClick={() =>
              onNavigate(libraryRoute || (result.examMode === 'cbt' ? 'cbt' : 'pyq'))
            }
            className="ow-btn-brand px-4 py-2.5 text-xs sm:text-sm"
          >
            <BookOpen className="w-4 h-4" />
            {libraryLabel || (result.examMode === 'cbt' ? 'Browse CBT Library' : 'Browse PYQ Library')}
          </button>
        </div>
      </div>
    </div>
  );
};
