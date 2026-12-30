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
  initialLanguageMode?: 'both' | 'en' | 'hi';
  onBackToScorecard: () => void;
  onRetake?: () => void;
}

const isReviewBonus = (r: ResolvedQuestionReview): boolean =>
  Boolean(r.isBonus || r.answerType === 'bonus' || r.status === 'bonus');

export const TestAnswerReviewView: React.FC<TestAnswerReviewViewProps> = ({
  result,
  ownerScope = 'guest',
  initialLanguageMode = 'both',
  onBackToScorecard,
  onRetake,
}) => {
  const reviews = useMemo(
    () => resolveAttemptQuestionReviews(result, ownerScope),
    [result, ownerScope]
  );

  const [filterMode, setFilterMode] = useState<'all' | 'correct' | 'incorrect' | 'skipped' | 'bonus'>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [languageMode, setLanguageMode] = useState<'both' | 'en' | 'hi'>(initialLanguageMode);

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
    let bonus = 0;
    reviews.forEach((r) => {
      if (isReviewBonus(r)) {
        bonus++;
        if (r.status === 'correct') correct++;
      } else if (r.status === 'correct') {
        correct++;
      } else if (r.status === 'incorrect') {
        incorrect++;
      } else if (r.status === 'not_evaluated') {
        // Not evaluated — do not count as skipped
      } else {
        skipped++;
      }
    });
    return {
      all: reviews.length,
      correct,
      incorrect,
      skipped,
      bonus,
    };
  }, [reviews]);

  // Show bilingual toggle whenever Hindi text exists OR multi/bonus questions exist (so EN/HI labels can be inspected)
  const hasHindiContent = useMemo(() => {
    return reviews.some(
      (r) =>
        Boolean(r.questionTextHi || r.explanationHi) ||
        isReviewBonus(r) ||
        r.answerType === 'multi' ||
        r.acceptedAnswers.length > 1
    );
  }, [reviews]);

  // Filtered list
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      const rIsBonus = isReviewBonus(r);
      // Status filter
      if (filterMode === 'bonus' && !rIsBonus) return false;
      if (filterMode === 'correct' && r.status !== 'correct') return false;
      if (filterMode === 'incorrect' && r.status !== 'incorrect') return false;
      if (
        filterMode === 'skipped' &&
        (rIsBonus || (r.status !== 'unattempted' && r.status !== 'dropped'))
      ) {
        return false;
      }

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
            <span>{languageMode === 'hi' ? 'स्कोरकार्ड पर वापस जाएं' : 'Back to Scorecard'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
              {result.testName} —{' '}
              {languageMode === 'hi' ? 'उत्तर समीक्षा एवं समाधान' : 'Solutions & Answer Review'}
            </h1>
            <p className="text-xs text-slate-500">
              {languageMode === 'hi'
                ? 'प्रत्येक प्रश्न की विस्तृत उत्तर समीक्षा एवं प्रमाणित समाधान'
                : 'Complete question-by-question review with authentic solutions'}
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
              {languageMode === 'hi' ? 'पुनः अभ्यास करें' : 'Practice Again'}
            </button>
          )}
        </div>
      </div>

      {/* KPI & Filter Control Center */}
      <div className="ow-card p-4 sm:p-5 space-y-4">
        {/* KPI Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-extrabold text-slate-700">
              {languageMode === 'hi' ? 'प्रयास सारांश:' : 'Attempt Summary:'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200/80 text-[#1E1B4B] font-extrabold tabular-nums">
              {languageMode === 'hi' ? 'अंक' : 'Score'}: {result.score} / {result.maxScore}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-green-50 border border-green-200 text-[#15803D] font-extrabold tabular-nums">
              {languageMode === 'hi' ? 'सटीकता' : 'Accuracy'}: {result.accuracy}%
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-semibold tabular-nums inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-500" />
              {result.timeTaken}
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-500">{result.date}</span>
          </div>

          {/* Bilingual Toggle */}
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
              <Filter className="w-3.5 h-3.5" /> {languageMode === 'hi' ? 'फ़िल्टर:' : 'Filter:'}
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
              {languageMode === 'hi' ? `सभी (${counts.all})` : `All (${counts.all})`}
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
              {languageMode === 'hi' ? `सही (${counts.correct})` : `Correct (${counts.correct})`}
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
              {languageMode === 'hi' ? `गलत (${counts.incorrect})` : `Incorrect (${counts.incorrect})`}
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
              {languageMode === 'hi' ? `छोड़े गए (${counts.skipped})` : `Skipped (${counts.skipped})`}
            </button>
            {counts.bonus > 0 && (
              <button
                type="button"
                onClick={() => setFilterMode('bonus')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  filterMode === 'bonus'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {languageMode === 'hi' ? `बोनस (${counts.bonus})` : `Bonus (${counts.bonus})`}
              </button>
            )}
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
                <option value="all">
                  {languageMode === 'hi'
                    ? `सभी अनुभाग (${availableSections.length})`
                    : `All Sections (${availableSections.length})`}
                </option>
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
            {languageMode === 'hi'
              ? `प्रश्न पर जाएं (कुल ${reviews.length}):`
              : `Jump to Question (${reviews.length} total):`}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
            {reviews.map((r) => {
              const rIsBonus = isReviewBonus(r);
              const isCorr = r.status === 'correct';
              const isInc = r.status === 'incorrect';
              const isNotEval = !rIsBonus && r.status === 'not_evaluated';
              return (
                <button
                  key={r.questionNo}
                  type="button"
                  onClick={() => handleScrollToQuestion(r.questionNo)}
                  title={`Q.${r.questionNo} — ${
                    rIsBonus
                      ? 'Bonus — marks to all'
                      : isNotEval
                      ? 'Not Evaluated'
                      : isCorr
                      ? 'Correct'
                      : isInc
                      ? 'Incorrect'
                      : 'Skipped'
                  }`}
                  className={`w-7 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center transition-all cursor-pointer border ${
                    rIsBonus || isNotEval
                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      : isCorr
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
              {languageMode === 'hi'
                ? 'चुने गए फ़िल्टर के लिए कोई प्रश्न नहीं मिला'
                : 'No questions found for the selected filter'}
            </h3>
            <p className="text-xs text-slate-500">
              {languageMode === 'hi'
                ? 'इस प्रयास के सभी प्रश्न देखने के लिए "सभी" पर वापस जाएं।'
                : 'Try switching back to "All" to review all questions in this attempt.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setSelectedSection('all');
              }}
              className="px-4 py-2 ow-btn-secondary text-xs"
            >
              {languageMode === 'hi' ? 'फ़िल्टर रीसेट करें' : 'Reset Filters'}
            </button>
          </div>
        ) : (
          filteredReviews.map((q) => {
            const isBonus = isReviewBonus(q);
            const isCorrect = !isBonus && q.status === 'correct';
            const isIncorrect = !isBonus && q.status === 'incorrect';
            const isDropped = !isBonus && (q.status === 'dropped' || Boolean(q.isDropped));
            const isNotEvaluated = !isBonus && q.status === 'not_evaluated';

            const showEn = languageMode === 'both' || languageMode === 'en' || !q.questionTextHi;
            const showHi = (languageMode === 'both' || languageMode === 'hi') && Boolean(q.questionTextHi);
            const isUiHi = languageMode === 'hi';
            const isUiBoth = languageMode === 'both';

            const hasExplanation = Boolean(
              (q.explanation && q.explanation.trim()) ||
              (q.explanationHi && q.explanationHi.trim())
            );

            // Normalized student answer tokens
            const studentTokens = q.studentAnswer
              ? q.studentAnswer.split(/[,|/;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean)
              : [];

            const acceptedTokens = q.acceptedAnswers.map((a) => a.trim().toUpperCase());
            const isMultiAny =
              !isBonus &&
              (q.answerType === 'multi' ||
                (q.questionType !== 'multiple_correct' && acceptedTokens.length > 1));
            const isExactMultiCorrect =
              !isBonus && q.questionType === 'multiple_correct' && q.answerType !== 'multi';
            const isAnyMultiDisplay = isMultiAny || isExactMultiCorrect;

            const formattedCorrectLabelEn =
              acceptedTokens.length === 0
                ? '—'
                : acceptedTokens.length === 1
                  ? `Option ${acceptedTokens[0]}`
                  : isExactMultiCorrect
                    ? `Options ${acceptedTokens.join(', ')}`
                    : `Options ${acceptedTokens.join(' | ')} (any one accepted)`;
            const formattedCorrectLabelHi =
              acceptedTokens.length === 0
                ? '—'
                : acceptedTokens.length === 1
                  ? `विकल्प ${acceptedTokens[0]}`
                  : isExactMultiCorrect
                    ? `विकल्प ${acceptedTokens.join(', ')}`
                    : `विकल्प ${acceptedTokens.join(' | ')} (इनमें से कोई भी मान्य)`;

            const formattedStudentLabelEn =
              studentTokens.length <= 1
                ? `Option ${studentTokens[0] || q.studentAnswer}`
                : `Options ${studentTokens.join(', ')}`;
            const formattedStudentLabelHi =
              studentTokens.length <= 1
                ? `विकल्प ${studentTokens[0] || q.studentAnswer}`
                : `विकल्प ${studentTokens.join(', ')}`;

            const bonusAwarded = q.marksAwarded ?? q.maxQuestionMarks ?? 0;

            return (
              <div
                key={q.questionNo}
                id={`review-question-${q.questionNo}`}
                className={`ow-card overflow-hidden transition-all border-l-4 ${
                  isBonus
                    ? 'border-l-amber-500'
                    : isCorrect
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

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Status Badge */}
                    {isBonus ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 font-extrabold text-xs">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        <span>
                          {isUiHi
                            ? `बोनस — सभी को अंक (+${bonusAwarded})`
                            : isUiBoth
                            ? `Bonus — marks to all / बोनस — सभी को अंक (+${bonusAwarded})`
                            : `Bonus — marks to all (+${bonusAwarded})`}
                        </span>
                      </span>
                    ) : isCorrect ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-50 border border-green-200 text-[#15803D] font-extrabold text-xs">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isUiHi
                            ? `सही (+${q.marksAwarded ?? 0})`
                            : `Correct (+${q.marksAwarded ?? 0})`}
                        </span>
                      </span>
                    ) : isIncorrect ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-extrabold text-xs">
                        <XCircle className="w-4 h-4" />
                        <span>
                          {isUiHi
                            ? `गलत (${q.marksAwarded ?? 0})`
                            : `Incorrect (${q.marksAwarded ?? 0})`}
                        </span>
                      </span>
                    ) : isDropped ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-extrabold text-xs">
                        <MinusCircle className="w-4 h-4 text-amber-600" />
                        <span>
                          {isUiHi
                            ? `हटाया गया प्रश्न (${q.marksAwarded ? `+${q.marksAwarded}` : '0'} अंक)`
                            : `Dropped (${q.marksAwarded ? `+${q.marksAwarded}` : '0'} marks)`}
                        </span>
                      </span>
                    ) : isNotEvaluated ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-extrabold text-xs">
                        <MinusCircle className="w-4 h-4 text-amber-600" />
                        <span>
                          {isUiHi
                            ? q.studentAnswer
                              ? 'उत्तरित • मूल्यांकित नहीं (Not Evaluated)'
                              : 'मूल्यांकित नहीं (Not Evaluated)'
                            : q.studentAnswer
                            ? 'Answered • Not Evaluated'
                            : 'Not Evaluated — answer key nahi di gayi'}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-extrabold text-xs">
                        <MinusCircle className="w-4 h-4 text-slate-400" />
                        <span>{isUiHi ? 'छोड़ा गया (0 अंक)' : 'Skipped (0 marks)'}</span>
                      </span>
                    )}

                    {isMultiAny && (
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-purple-800 text-[11px] font-bold">
                        {isUiHi
                          ? `बहु-सही विकल्प (मान्य: ${acceptedTokens.join(' | ')})`
                          : isUiBoth
                          ? `Multi-Correct (Accepted: ${acceptedTokens.join(' | ')}) • मान्य: ${acceptedTokens.join(' | ')}`
                          : `Multi-Correct (Accepted: ${acceptedTokens.join(' | ')})`}
                      </span>
                    )}

                    {isExactMultiCorrect && (
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-50 border border-purple-200 text-purple-800 text-[11px] font-bold">
                        {isUiHi
                          ? `एकाधिक सही (${acceptedTokens.join(', ')})`
                          : `Multiple Correct (${acceptedTokens.join(', ')})`}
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
                      const isOptionCorrect = !isBonus && acceptedTokens.includes(opt.label);

                      // Style calculation
                      let optionBorderClass = 'border-slate-200 bg-white hover:bg-slate-50/50';
                      let labelBadgeClass = 'bg-slate-100 text-slate-700 border-slate-300';

                      if (isBonus) {
                        if (isStudentSelected) {
                          optionBorderClass = 'border-amber-400 bg-amber-50/70 text-amber-950 font-semibold shadow-2xs';
                          labelBadgeClass = 'bg-amber-600 text-white border-amber-600 font-black';
                        } else {
                          optionBorderClass = 'border-amber-200/80 bg-amber-50/25 text-slate-800';
                          labelBadgeClass = 'bg-amber-100 text-amber-900 border-amber-300 font-bold';
                        }
                      } else if (isOptionCorrect && isStudentSelected) {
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
                                <span className="text-slate-400 italic">
                                  {isUiHi ? `विकल्प ${opt.label}` : `Option ${opt.label}`}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Option Feedback Badges */}
                          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0 pt-0.5">
                            {isStudentSelected && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide ${
                                  isBonus
                                    ? 'bg-amber-200/90 text-amber-950'
                                    : isOptionCorrect
                                    ? 'bg-green-200/80 text-[#15803D]'
                                    : 'bg-rose-200/80 text-rose-800'
                                }`}
                              >
                                {isBonus || isOptionCorrect ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <X className="w-3 h-3" />
                                )}
                                {isUiHi ? 'आपका उत्तर' : 'Your Answer'}
                              </span>
                            )}
                            {isOptionCorrect && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-[#15803D] text-white uppercase tracking-wide shadow-2xs">
                                <Check className="w-3 h-3" />
                                {isAnyMultiDisplay
                                  ? isUiHi
                                    ? 'मान्य उत्तर'
                                    : 'Accepted'
                                  : isUiHi
                                  ? 'सही उत्तर'
                                  : 'Correct'}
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
                      isBonus
                        ? 'bg-amber-50/70 border-amber-300 text-amber-950'
                        : isCorrect
                        ? 'bg-green-50/60 border-green-200 text-green-950'
                        : isIncorrect
                        ? 'bg-rose-50/60 border-rose-200 text-rose-950'
                        : isDropped
                        ? 'bg-amber-50/60 border-amber-200 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold">
                          {isUiHi ? 'परिणाम:' : 'Verdict:'}
                        </span>
                        {isBonus ? (
                          <span>
                            {isUiHi ? (
                              <>
                                <strong>बोनस — सभी को अंक।</strong> प्रयास किया हो या नहीं, सभी
                                अभ्यर्थियों को पूरे अंक (+{bonusAwarded}) दिए गए हैं।
                              </>
                            ) : isUiBoth ? (
                              <>
                                <strong>Bonus — marks to all.</strong> Full marks (+{bonusAwarded})
                                awarded to all candidates whether attempted or not.
                                <span className="block text-[11px] text-amber-900 mt-0.5">
                                  <strong>बोनस — सभी को अंक:</strong> प्रयास किया हो या नहीं, सभी
                                  अभ्यर्थियों को पूरे अंक (+{bonusAwarded}) दिए गए हैं।
                                </span>
                              </>
                            ) : (
                              <>
                                <strong>Bonus — marks to all.</strong> Full marks (+{bonusAwarded})
                                awarded to all candidates whether attempted or not.
                              </>
                            )}
                          </span>
                        ) : isCorrect ? (
                          <span>
                            {isUiHi ? (
                              <>
                                आपने <strong>{formattedStudentLabelHi}</strong> सही चुना (+
                                {q.marksAwarded ?? 0} अंक)
                                {isMultiAny && (
                                  <>
                                    । सभी मान्य उत्तर:{' '}
                                    <strong className="text-[#15803D]">
                                      {formattedCorrectLabelHi}
                                    </strong>
                                  </>
                                )}
                                ।
                              </>
                            ) : (
                              <>
                                You answered <strong>{formattedStudentLabelEn}</strong> correctly {' '}
                                {`(+${q.marksAwarded ?? 0} marks)`}
                                {isMultiAny && (
                                  <>
                                    . All accepted answers:{' '}
                                    <strong className="text-[#15803D]">
                                      {formattedCorrectLabelEn}
                                    </strong>
                                  </>
                                )}
                                .
                                {isUiBoth && isMultiAny && (
                                  <span className="block text-[11px] text-green-900 mt-0.5">
                                    सभी मान्य उत्तर: <strong>{formattedCorrectLabelHi}</strong>
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        ) : isIncorrect ? (
                          <span>
                            {isUiHi ? (
                              <>
                                आपने <strong>{formattedStudentLabelHi}</strong> चुना। सही उत्तर{' '}
                                <strong className="text-[#15803D]">
                                  {formattedCorrectLabelHi}
                                </strong>{' '}
                                है ({q.marksAwarded ?? 0} अंक)।
                              </>
                            ) : (
                              <>
                                You answered <strong>{formattedStudentLabelEn}</strong>. Accepted
                                answer:{' '}
                                <strong className="text-[#15803D]">
                                  {formattedCorrectLabelEn}
                                </strong>{' '}
                                {`(${q.marksAwarded ?? 0} marks)`}.
                                {isUiBoth && isMultiAny && (
                                  <span className="block text-[11px] text-rose-900 mt-0.5">
                                    मान्य उत्तर: <strong>{formattedCorrectLabelHi}</strong>
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        ) : isDropped ? (
                          <span>
                            {isUiHi ? (
                              <>
                                यह प्रश्न उत्तर कुंजी में <strong>हटाया गया (Dropped)</strong>{' '}
                                चिह्नित है ({q.marksAwarded ? `+${q.marksAwarded}` : '0'} अंक)।
                              </>
                            ) : (
                              <>
                                This question was marked as <strong>Dropped</strong> in the answer
                                key ({q.marksAwarded ? `+${q.marksAwarded}` : '0'} marks).
                              </>
                            )}
                          </span>
                        ) : (
                          <span>
                            {isUiHi ? (
                              <>
                                आपने यह प्रश्न प्रयास नहीं किया। सही उत्तर{' '}
                                <strong className="text-[#15803D]">
                                  {formattedCorrectLabelHi}
                                </strong>{' '}
                                है (0 अंक)।
                              </>
                            ) : (
                              <>
                                You did not attempt this question. Accepted answer:{' '}
                                <strong className="text-[#15803D]">
                                  {formattedCorrectLabelEn}
                                </strong>{' '}
                                {'(0 marks)'}.
                                {isUiBoth && isMultiAny && (
                                  <span className="block text-[11px] text-slate-600 mt-0.5">
                                    मान्य उत्तर: <strong>{formattedCorrectLabelHi}</strong>
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right text-[11px] font-semibold text-slate-500 shrink-0">
                      {isUiHi ? 'अंक' : 'Marks'}: {q.marksAwarded ?? 0} / {q.maxQuestionMarks ?? 0}
                    </div>
                  </div>

                  {/* Authentic Solution & Explanation Section (Strictly displayed ONLY when present) */}
                  {hasExplanation && (
                    <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200/90 space-y-2 text-xs sm:text-sm">
                      <div className="flex items-center gap-1.5 text-[#1E1B4B] font-black text-xs uppercase tracking-wider">
                        <Sparkles className="w-4 h-4 text-[#C2410C]" />
                        <span>
                          {isUiHi ? 'विस्तृत समाधान एवं व्याख्या' : 'Detailed Solution & Explanation'}
                        </span>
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
