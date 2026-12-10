import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Filter,
  Layers,
  Globe,
  Clock,
  Sparkles,
  HelpCircle,
  Check,
  X,
} from 'lucide-react';
import { TestResult } from '../../types/omr';
import {
  ResolvedQuestionReview,
  resolveAttemptQuestionReviews,
} from '../../services/reviewResolver';

interface TestAnswerReviewViewProps {
  result: TestResult;
  ownerScope?: string;
  onBackToScorecard: () => void;
  onRetake?: () => void;
}

export const TestAnswerReviewView: React.FC<TestAnswerReviewViewProps> = ({
  result,
  ownerScope = 'guest',
  onBackToScorecard,
  onRetake,
}) => {
  const reviews = useMemo(
    () => resolveAttemptQuestionReviews(result, ownerScope),
    [result, ownerScope]
  );

  const [filterMode, setFilterMode] = useState<'all' | 'correct' | 'incorrect' | 'skipped'>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [languageMode, setLanguageMode] = useState<'both' | 'en' | 'hi'>('both');

  // Available sections for filtering
  const availableSections = useMemo(() => {
    const set = new Set<string>();
    reviews.forEach((r) => {
      if (r.sectionName) set.add(r.sectionName);
    });
    return Array.from(set);
  }, [reviews]);

  // Counts for filter pills
  const counts = useMemo(() => {
    let correct = 0;
    let incorrect = 0;
    let skipped = 0;
    reviews.forEach((r) => {
      if (r.status === 'correct') correct++;
      else if (r.status === 'incorrect') incorrect++;
      else skipped++;
    });
    return {
      all: reviews.length,
      correct,
      incorrect,
      skipped,
    };
  }, [reviews]);

  // Has any Hindi content
  const hasHindiContent = useMemo(() => {
    return reviews.some((r) => Boolean(r.questionTextHi || r.explanationHi));
  }, [reviews]);

  // Filtered list
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      // Status filter
      if (filterMode === 'correct' && r.status !== 'correct') return false;
      if (filterMode === 'incorrect' && r.status !== 'incorrect') return false;
      if (filterMode === 'skipped' && r.status !== 'unattempted' && r.status !== 'dropped') return false;

      // Section filter
      if (selectedSection !== 'all' && r.sectionName !== selectedSection) return false;

      return true;
    });
  }, [reviews, filterMode, selectedSection]);

  const handleScrollToQuestion = (qNum: number) => {
    const el = document.getElementById(`review-question-${qNum}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="w-full min-w-0 p-3 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 box-border">
      {/* Top Header Navigation Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 ow-card p-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToScorecard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Scorecard</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
              {result.testName} — Solutions &amp; Answer Review
            </h1>
            <p className="text-xs text-slate-500">
              Complete question-by-question review with authentic solutions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          {onRetake && (
            <button
              type="button"
              onClick={onRetake}
              className="px-3.5 py-2 ow-btn-primary text-xs"
            >
              Practice Again
            </button>
          )}
        </div>
      </div>

      {/* KPI & Filter Control Center */}
      <div className="ow-card p-4 sm:p-5 space-y-4">
        {/* KPI Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-extrabold text-slate-700">Attempt Summary:</span>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200/80 text-[#1E1B4B] font-extrabold tabular-nums">
              Score: {result.score} / {result.maxScore}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-green-50 border border-green-200 text-[#15803D] font-extrabold tabular-nums">
              Accuracy: {result.accuracy}%
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold tabular-nums inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-500" />
              {result.timeTaken}
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-500">{result.date}</span>
          </div>

          {/* Bilingual Toggle (only if Hindi text exists in paper) */}
          {hasHindiContent && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold shrink-0">
              <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5" />
              <button
                type="button"
                onClick={() => setLanguageMode('both')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  languageMode === 'both'
                    ? 'bg-white text-[#1E1B4B] shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Both (Bilingual)
              </button>
              <button
                type="button"
                onClick={() => setLanguageMode('en')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  languageMode === 'en'
                    ? 'bg-white text-[#1E1B4B] shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguageMode('hi')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  languageMode === 'hi'
                    ? 'bg-white text-[#1E1B4B] shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिंदी
              </button>
            </div>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Filter:
            </span>
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-[#1E1B4B] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('correct')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterMode === 'correct'
                  ? 'bg-[#15803D] text-white shadow-xs'
                  : 'bg-green-50 text-[#15803D] hover:bg-green-100 border border-green-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Correct ({counts.correct})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('incorrect')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterMode === 'incorrect'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              Incorrect ({counts.incorrect})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('skipped')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterMode === 'skipped'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              <MinusCircle className="w-3.5 h-3.5" />
              Skipped ({counts.skipped})
            </button>
          </div>

          {/* Section Filter Dropdown */}
          {availableSections.length > 1 && (
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="px-3 py-1.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="all">All Sections ({availableSections.length})</option>
                {availableSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Quick Question Jumper Palette */}
        <div className="pt-2 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
            Jump to Question ({reviews.length} total):
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
            {reviews.map((r) => {
              const isCorr = r.status === 'correct';
              const isInc = r.status === 'incorrect';
              return (
                <button
                  key={r.questionNo}
                  type="button"
                  onClick={() => handleScrollToQuestion(r.questionNo)}
                  title={`Q.${r.questionNo} — ${isCorr ? 'Correct' : isInc ? 'Incorrect' : 'Skipped'}`}
                  className={`w-7 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center transition-all cursor-pointer border ${
                    isCorr
                      ? 'bg-green-50 border-green-300 text-[#15803D] hover:bg-green-100'
                      : isInc
                      ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {r.questionNo}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Questions Review List */}
      <div className="space-y-5">
        {filteredReviews.length === 0 ? (
          <div className="ow-card p-10 text-center space-y-3">
            <HelpCircle className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-extrabold text-slate-800">
              No questions found for the selected filter
            </h3>
            <p className="text-xs text-slate-500">
              Try switching back to &quot;All&quot; to review all questions in this attempt.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setSelectedSection('all');
              }}
              className="px-4 py-2 ow-btn-secondary text-xs"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          filteredReviews.map((q) => {
            const isCorrect = q.status === 'correct';
            const isIncorrect = q.status === 'incorrect';
            const isDropped = q.status === 'dropped' || Boolean(q.isDropped);

            const showEn = languageMode === 'both' || languageMode === 'en' || !q.questionTextHi;
            const showHi = (languageMode === 'both' || languageMode === 'hi') && Boolean(q.questionTextHi);

            const hasExplanation = Boolean(
              (q.explanation && q.explanation.trim()) ||
              (q.explanationHi && q.explanationHi.trim())
            );

            // Normalized student answer tokens
            const studentTokens = q.studentAnswer
              ? q.studentAnswer.split(/[,|/;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean)
              : [];

            const acceptedTokens = q.acceptedAnswers.map((a) => a.trim().toUpperCase());
            const isMultiCorrect = q.questionType === 'multiple_correct';
            const formattedCorrectLabel =
              acceptedTokens.length === 0
                ? '—'
                : acceptedTokens.length === 1
                  ? `Option ${acceptedTokens[0]}`
                  : isMultiCorrect
                    ? `Options ${acceptedTokens.join(', ')}`
                    : `Option ${acceptedTokens.join(' or ')}`;
            const formattedStudentLabel =
              studentTokens.length <= 1
                ? `Option ${studentTokens[0] || q.studentAnswer}`
                : `Options ${studentTokens.join(', ')}`;

            return (
              <div
                key={q.questionNo}
                id={`review-question-${q.questionNo}`}
                className={`ow-card overflow-hidden transition-all border-l-4 ${
                  isCorrect
                    ? 'border-l-[#15803D]'
                    : isIncorrect
                    ? 'border-l-rose-600'
                    : isDropped
                    ? 'border-l-amber-500'
                    : 'border-l-slate-400'
                }`}
              >
                {/* Question Header */}
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-900 font-extrabold text-sm flex items-center justify-center shadow-2xs">
                      Q.{q.questionNo}
                    </span>
                    {q.sectionName && (
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200/80 text-[#1E1B4B] font-extrabold text-xs">
                        {q.sectionName}
                      </span>
                    )}
                    {q.topic && (
                      <span className="text-xs text-slate-500 hidden sm:inline">
                        • {q.topic}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Status Badge */}
                    {isCorrect ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-50 border border-green-200 text-[#15803D] font-extrabold text-xs">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Correct (+{q.marksAwarded ?? 0})</span>
                      </span>
                    ) : isIncorrect ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-extrabold text-xs">
                        <XCircle className="w-4 h-4" />
                        <span>Incorrect ({q.marksAwarded ?? 0})</span>
                      </span>
                    ) : isDropped ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-extrabold text-xs">
                        <MinusCircle className="w-4 h-4 text-amber-600" />
                        <span>Dropped ({q.marksAwarded ? `+${q.marksAwarded}` : '0'} marks)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-extrabold text-xs">
                        <MinusCircle className="w-4 h-4 text-slate-400" />
                        <span>Skipped (0 marks)</span>
                      </span>
                    )}

                    {isMultiCorrect && (
                      <span className="px-2 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-800 text-[10px] font-bold">
                        Multiple Correct
                      </span>
                    )}
                  </div>
                </div>

                {/* Question Body */}
                <div className="p-4 sm:p-6 space-y-4">
                  {/* Question Text */}
                  <div className="space-y-2">
                    {showEn && q.questionText && (
                      <div className="text-sm sm:text-base font-bold text-slate-900 leading-relaxed whitespace-pre-wrap">
                        {q.questionText}
                      </div>
                    )}
                    {showHi && q.questionTextHi && (
                      <div
                        className={`text-sm sm:text-base font-medium text-slate-800 leading-relaxed whitespace-pre-wrap ${
                          showEn ? 'pt-2 border-t border-slate-100 text-slate-700' : ''
                        }`}
                      >
                        {q.questionTextHi}
                      </div>
                    )}
                  </div>

                  {/* Options List */}
                  <div className="space-y-2.5 pt-2">
                    {q.options.map((opt) => {
                      const isStudentSelected = studentTokens.includes(opt.label);
                      const isOptionCorrect = acceptedTokens.includes(opt.label);

                      // Style calculation
                      let optionBorderClass = 'border-slate-200 bg-white hover:bg-slate-50/50';
                      let labelBadgeClass = 'bg-slate-100 text-slate-700 border-slate-300';

                      if (isOptionCorrect && isStudentSelected) {
                        optionBorderClass = 'border-green-500 bg-green-50/70 text-green-950 font-semibold shadow-2xs';
                        labelBadgeClass = 'bg-green-600 text-white border-green-600 font-black';
                      } else if (isOptionCorrect && !isStudentSelected) {
                        optionBorderClass = 'border-green-400 bg-green-50/40 text-green-900';
                        labelBadgeClass = 'bg-green-100 text-[#15803D] border-green-300 font-extrabold';
                      } else if (!isOptionCorrect && isStudentSelected) {
                        optionBorderClass = 'border-rose-400 bg-rose-50/60 text-rose-950 font-semibold shadow-2xs';
                        labelBadgeClass = 'bg-rose-600 text-white border-rose-600 font-black';
                      }

                      return (
                        <div
                          key={opt.label}
                          className={`p-3 sm:p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 ${optionBorderClass}`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {/* Option Label Circle */}
                            <span
                              className={`w-7 h-7 rounded-lg border text-xs flex items-center justify-center shrink-0 ${labelBadgeClass}`}
                            >
                              {opt.label}
                            </span>

                            {/* Option Text */}
                            <div className="space-y-1 pt-0.5 text-xs sm:text-sm min-w-0 flex-1">
                              {showEn && opt.textEn && (
                                <div className="leading-snug break-words">
                                  {opt.textEn}
                                </div>
                              )}
                              {showHi && opt.textHi && (
                                <div
                                  className={`leading-snug break-words text-slate-700 ${
                                    showEn && opt.textEn ? 'text-[11px] sm:text-xs text-slate-600' : ''
                                  }`}
                                >
                                  {opt.textHi}
                                </div>
                              )}
                              {!opt.textEn && !opt.textHi && (
                                <span className="text-slate-400 italic">Option {opt.label}</span>
                              )}
                            </div>
                          </div>

                          {/* Option Feedback Badges */}
                          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0 pt-0.5">
                            {isStudentSelected && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide ${
                                  isOptionCorrect
                                    ? 'bg-green-200/80 text-[#15803D]'
                                    : 'bg-rose-200/80 text-rose-800'
                                }`}
                              >
                                {isOptionCorrect ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                                Your Answer
                              </span>
                            )}
                            {isOptionCorrect && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-[#15803D] text-white uppercase tracking-wide shadow-2xs">
                                <Check className="w-3 h-3" />
                                Correct
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Student vs Key Verdict Summary Line */}
                  <div
                    className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isCorrect
                        ? 'bg-green-50/60 border-green-200 text-green-950'
                        : isIncorrect
                        ? 'bg-rose-50/60 border-rose-200 text-rose-950'
                        : isDropped
                        ? 'bg-amber-50/60 border-amber-200 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold">Verdict:</span>
                      {isCorrect ? (
                        <span>
                          You answered <strong>{formattedStudentLabel}</strong> correctly (+{q.marksAwarded ?? 0} marks).
                        </span>
                      ) : isIncorrect ? (
                        <span>
                          You answered <strong>{formattedStudentLabel}</strong>. Correct answer is{' '}
                          <strong className="text-[#15803D]">
                            {formattedCorrectLabel}
                          </strong>{' '}
                          ({q.marksAwarded ?? 0} marks).
                        </span>
                      ) : isDropped ? (
                        <span>
                          This question was marked as <strong>Dropped</strong> in the answer key ({q.marksAwarded ? `+${q.marksAwarded}` : '0'} marks).
                        </span>
                      ) : (
                        <span>
                          You did not attempt this question. Correct answer is{' '}
                          <strong className="text-[#15803D]">
                            {formattedCorrectLabel}
                          </strong>{' '}
                          (0 marks).
                        </span>
                      )}
                    </div>

                    <div className="text-right text-[11px] font-semibold text-slate-500">
                      Marks: {q.marksAwarded ?? 0} / {q.maxQuestionMarks ?? 0}
                    </div>
                  </div>

                  {/* Authentic Solution & Explanation Section (Strictly displayed ONLY when present) */}
                  {hasExplanation && (
                    <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200/90 space-y-2 text-xs sm:text-sm">
                      <div className="flex items-center gap-1.5 text-[#1E1B4B] font-black text-xs uppercase tracking-wider">
                        <Sparkles className="w-4 h-4 text-[#C2410C]" />
                        <span>Detailed Solution &amp; Explanation</span>
                      </div>

                      {showEn && q.explanation && (
                        <p className="text-slate-800 leading-relaxed whitespace-pre-wrap font-medium">
                          {q.explanation}
                        </p>
                      )}

                      {showHi && q.explanationHi && (
                        <p
                          className={`text-slate-800 leading-relaxed whitespace-pre-wrap ${
                            showEn && q.explanation ? 'pt-2 border-t border-indigo-200/50 text-slate-700 font-medium' : 'font-medium'
                          }`}
                        >
                          {q.explanationHi}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Sticky-friendly Navigation Bar */}
      <div className="ow-card p-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToScorecard}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Scorecard</span>
        </button>

        <div className="flex items-center gap-2">
          {onRetake && (
            <button
              type="button"
              onClick={onRetake}
              className="px-4 py-2.5 ow-btn-primary text-xs"
            >
              Practice Again
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
