import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Brain,
  BookOpen,
  Languages,
  Globe2,
  Lightbulb,
  CheckCircle2,
  XCircle,
  Eye,
  CalendarDays,
  History,
} from 'lucide-react';
import { ToolHubShell, ToolFaqItem } from '../../components/platform/ToolHubShell';
import {
  PLATFORM_HUBS,
  DAILY_LEARNING_LIST,
  BRAIN_GAMES_LIST,
  STUDENT_TOOLS_LIST,
} from '../../data/platformCatalog';
import {
  DAILY_GK_BANK,
  DAILY_MATHS_BANK,
  DAILY_PUZZLES_BANK,
  DAILY_REASONING_BANK,
  DAILY_VOCAB_BANK,
  DAILY_WORDS_BANK,
  DailyQuizItem,
  pickDailySlice,
} from '../../data/dailyLearningData';
import {
  DailyActivityRecord,
  getDailyActivityResults,
  getLocalDateKey,
  recordRecentTool,
  saveDailyActivityResult,
} from '../../utils/localProgressStore';
import { trackEvent } from '../../utils/analytics';

export const DAILY_LEARNING_FAQS: ToolFaqItem[] = [
  {
    q: 'How are daily challenges selected?',
    a: 'Every feature selects a consistent daily set automatically from our curated static practice bank based on your device date — no external API or internet refresh needed.',
  },
  {
    q: 'Is my daily progress saved?',
    a: 'Yes. Completed daily sets are saved locally inside your browser so you can review past scores and answers without creating an account.',
  },
  {
    q: 'Does the General Knowledge quiz claim live breaking news?',
    a: 'No. The GK quiz covers timeless curriculum topics across science, civics, geography, and literature so answers stay accurate offline.',
  },
  {
    q: 'Are all 6 daily learning activities free?',
    a: 'Yes. Every daily quiz, word of the day, vocabulary drill, and puzzle is 100% free on OMRWallah.',
  },
];

type DailyTabId =
  | 'daily-maths'
  | 'daily-reasoning'
  | 'word-of-day'
  | 'vocab-practice'
  | 'gk-quiz'
  | 'daily-puzzle';

const TAB_ICONS: Record<DailyTabId, React.ElementType> = {
  'daily-maths': Calculator,
  'daily-reasoning': Brain,
  'word-of-day': BookOpen,
  'vocab-practice': Languages,
  'gk-quiz': Globe2,
  'daily-puzzle': Lightbulb,
};

interface DailyLearningHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
}

export const DailyLearningHub: React.FC<DailyLearningHubProps> = ({ onNavigate, routeSearch }) => {
  const initialTab = (() => {
    const t = new URLSearchParams(routeSearch || '').get('tab');
    return (DAILY_LEARNING_LIST.some((x) => x.id === t) ? t : 'daily-maths') as DailyTabId;
  })();

  const [activeTab, setActiveTab] = useState<DailyTabId>(initialTab);
  const [todayKey] = useState(() => getLocalDateKey());
  const [history, setHistory] = useState<DailyActivityRecord[]>(() => getDailyActivityResults());
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showPuzzleHint, setShowPuzzleHint] = useState(false);
  const [showPuzzleAnswer, setShowPuzzleAnswer] = useState(false);

  const quizItems: DailyQuizItem[] = useMemo(() => {
    if (activeTab === 'daily-maths') return pickDailySlice(DAILY_MATHS_BANK, todayKey, 3);
    if (activeTab === 'daily-reasoning') return pickDailySlice(DAILY_REASONING_BANK, todayKey, 3);
    if (activeTab === 'vocab-practice') return pickDailySlice(DAILY_VOCAB_BANK, todayKey, 3);
    if (activeTab === 'gk-quiz') return pickDailySlice(DAILY_GK_BANK, todayKey, 3);
    return [];
  }, [activeTab, todayKey]);

  const wordOfDay = useMemo(
    () => pickDailySlice(DAILY_WORDS_BANK, todayKey, 1)[0],
    [todayKey]
  );

  const dailyPuzzle = useMemo(
    () => pickDailySlice(DAILY_PUZZLES_BANK, todayKey, 1)[0],
    [todayKey]
  );

  useEffect(() => {
    const meta = DAILY_LEARNING_LIST.find((x) => x.id === activeTab);
    if (meta) {
      recordRecentTool(meta.id, meta.title, meta.route, 'daily');
      trackEvent('tool_started', { tool_category: 'daily', tool_name: meta.id });
    }
    const existing = getDailyActivityResults().find(
      (r) => r.dateKey === todayKey && r.featureId === activeTab
    );
    setSelectedAnswers(existing?.selectedAnswers || {});
    setShowPuzzleHint(false);
    setShowPuzzleAnswer(false);
  }, [activeTab, todayKey]);

  const handleSelectOption = (qIdx: number, optIdx: number) => {
    if (selectedAnswers[qIdx] !== undefined) return;
    const next = { ...selectedAnswers, [qIdx]: optIdx };
    setSelectedAnswers(next);

    const answered = Object.keys(next).length;
    const correct = quizItems.reduce(
      (sum, q, i) => sum + (next[i] === q.correctIndex ? 1 : 0),
      0
    );

    const record: DailyActivityRecord = {
      dateKey: todayKey,
      featureId: activeTab,
      answered,
      correct,
      completedAt: new Date().toISOString(),
      selectedAnswers: next,
    };
    saveDailyActivityResult(record);
    setHistory(getDailyActivityResults());

    if (answered === quizItems.length) {
      trackEvent('tool_completed', {
        tool_category: 'daily',
        tool_name: activeTab,
        tool_status: 'completed',
      });
    }
  };

  const currentTabHistory = history.filter((h) => h.featureId === activeTab).slice(0, 5);
  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = quizItems.reduce(
    (sum, q, i) => sum + (selectedAnswers[i] === q.correctIndex ? 1 : 0),
    0
  );

  const activeMeta = DAILY_LEARNING_LIST.find((x) => x.id === activeTab) || DAILY_LEARNING_LIST[0];

  return (
    <ToolHubShell
      hub={PLATFORM_HUBS.daily}
      h1="Daily Learning Hub — Quick Maths, Reasoning, Vocab & GK"
      subtitle="Build a consistent 5-minute daily study habit with fresh date-selected maths problems, reasoning quizzes, word of the day, vocabulary drills, static curriculum GK, and brain puzzles."
      instructions={[
        'Pick one of the 6 daily practice tabs below.',
        'Answer today’s bite-sized set to get instant feedback and explanations.',
        'Your results stay saved privately in this browser so you can review them later.',
        'Return tomorrow for a fresh deterministic daily set.',
      ]}
      faqs={DAILY_LEARNING_FAQS}
      relatedLinks={[
        BRAIN_GAMES_LIST[0],
        BRAIN_GAMES_LIST[2],
        STUDENT_TOOLS_LIST[8],
        STUDENT_TOOLS_LIST[2],
      ]}
      onNavigate={onNavigate}
    >
      <div className="space-y-6">
        {/* Date Header + Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-bold text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-sky-700" />
            Today’s Set: {todayKey}
          </span>
          <span className="text-sky-700 font-semibold">
            Progress saved locally on this device
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {DAILY_LEARNING_LIST.map((tab) => {
            const Icon = TAB_ICONS[tab.id as DailyTabId];
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DailyTabId)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 min-h-[72px] ${
                  active
                    ? 'bg-sky-700 text-white border-sky-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-sky-300 hover:bg-sky-50/40'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-sky-700'}`} />
                <span className="text-xs font-bold leading-tight">{tab.title}</span>
              </button>
            );
          })}
        </div>

        {/* Active Panel */}
        <div className="ow-card p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {activeMeta.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{activeMeta.shortDesc}</p>
            </div>
            {quizItems.length > 0 && (
              <div className="px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900">
                Score: {correctCount} / {quizItems.length} ({answeredCount} answered)
              </div>
            )}
          </div>

          {activeTab === 'word-of-day' && (
            <div className="space-y-4">
              <div className="p-6 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="text-3xl font-extrabold text-slate-900">{wordOfDay.word}</span>
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-700">
                    {wordOfDay.partOfSpeech}
                  </span>
                  <span className="text-sm font-mono text-slate-500">/{wordOfDay.pronunciation}/</span>
                </div>
                <p className="text-base text-slate-800 leading-relaxed">{wordOfDay.meaning}</p>
                <p className="text-sm italic text-slate-600 border-l-2 border-sky-400 pl-3">
                  “{wordOfDay.example}”
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-xs font-bold text-emerald-800 uppercase mb-1">Synonyms</div>
                  <div className="text-sm font-semibold text-emerald-950">
                    {wordOfDay.synonyms.join(', ')}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-xs font-bold text-rose-800 uppercase mb-1">Antonyms</div>
                  <div className="text-sm font-semibold text-rose-950">
                    {wordOfDay.antonyms.join(', ')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'daily-puzzle' && (
            <div className="space-y-4">
              <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  {dailyPuzzle.title}
                </div>
                <p className="text-lg font-bold text-slate-900 leading-relaxed">
                  {dailyPuzzle.riddle}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setShowPuzzleHint((v) => !v)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lightbulb className="w-4 h-4 text-amber-600" />
                  {showPuzzleHint ? 'Hide Hint' : 'Show Hint'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPuzzleAnswer(true);
                    saveDailyActivityResult({
                      dateKey: todayKey,
                      featureId: 'daily-puzzle',
                      answered: 1,
                      correct: 1,
                      completedAt: new Date().toISOString(),
                    });
                    setHistory(getDailyActivityResults());
                  }}
                  className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  Reveal Answer
                </button>
              </div>
              {showPuzzleHint && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
                  <strong>Hint:</strong> {dailyPuzzle.hint}
                </div>
              )}
              {showPuzzleAnswer && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                  <div className="text-sm font-extrabold text-emerald-900">
                    Answer: {dailyPuzzle.answer}
                  </div>
                  <p className="text-xs sm:text-sm text-emerald-800">{dailyPuzzle.explanation}</p>
                </div>
              )}
            </div>
          )}

          {quizItems.length > 0 && (
            <div className="space-y-5">
              {quizItems.map((q, qIdx) => {
                const picked = selectedAnswers[qIdx];
                const isAnswered = picked !== undefined;
                return (
                  <div
                    key={q.question}
                    className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="text-sm sm:text-base font-bold text-slate-900">
                      Q{qIdx + 1}. {q.question}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        const isPicked = optIdx === picked;
                        let cls =
                          'bg-white border-slate-300 text-slate-800 hover:border-sky-400';
                        if (isAnswered) {
                          if (isCorrect) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold';
                          else if (isPicked) cls = 'bg-rose-50 border-rose-400 text-rose-900';
                          else cls = 'bg-white border-slate-200 text-slate-400';
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => handleSelectOption(qIdx, optIdx)}
                            className={`p-3 rounded-xl border text-left text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 min-h-[44px] ${
                              isAnswered ? 'cursor-default' : 'cursor-pointer'
                            } ${cls}`}
                          >
                            <span>
                              <strong>{String.fromCharCode(65 + optIdx)}.</strong> {opt}
                            </span>
                            {isAnswered && isCorrect && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            {isAnswered && isPicked && !isCorrect && (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && (
                      <div className="text-xs sm:text-sm text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Local History Review */}
          {currentTabHistory.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <History className="w-3.5 h-3.5" />
                Recent Local History
              </div>
              <div className="flex flex-wrap gap-2">
                {currentTabHistory.map((h) => (
                  <div
                    key={`${h.dateKey}-${h.featureId}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700"
                  >
                    {h.dateKey}: {h.correct}/{h.answered}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolHubShell>
  );
};
