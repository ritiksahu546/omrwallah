import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Shield } from 'lucide-react';
import {
  DifficultySelector,
  GameCard,
  GameDifficulty,
  GameHeader,
  GameInstructions,
  PauseModal,
} from '../../components/games';
import {
  BRAIN_CATEGORIES,
  BRAIN_FAQS,
  BRAIN_GAMES_CATALOG,
  BrainCategoryId,
  BrainGameId,
  BrainGameMeta,
} from '../../data/brainGamesData';
import { SudokuGame } from '../../components/games/brain/SudokuGame';
import {
  BrainMemoryCardGame,
  SlidingPuzzleGame,
} from '../../components/games/brain/BrainBoardGames';
import {
  LogicalReasoningGame,
  MentalAndQuickMathGame,
  NumberSeriesGame,
  OddOneOutGame,
  PatternRecognitionGame,
  WordScrambleGame,
} from '../../components/games/brain/BrainPracticeGames';
import {
  BrainGameBestScore,
  getBrainGameScores,
  recordRecentTool,
} from '../../utils/localProgressStore';

export interface BrainGamesHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
  initialGameId?: BrainGameId | null;
}

export const BrainGamesHub: React.FC<BrainGamesHubProps> = ({
  onNavigate,
  routeSearch = '',
  initialGameId = null,
}) => {
  const queryGame = useMemo(() => {
    const raw = new URLSearchParams(routeSearch).get('game') as BrainGameId | null;
    if (raw && BRAIN_GAMES_CATALOG.some((g) => g.id === raw)) return raw;
    return null;
  }, [routeSearch]);

  const [activeGameId, setActiveGameId] = useState<BrainGameId | null>(
    initialGameId || queryGame
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | BrainCategoryId>('all');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('medium');
  const [scores, setScores] = useState<BrainGameBestScore[]>([]);
  const [paused, setPaused] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [instanceKey, setInstanceKey] = useState(0);

  const refreshScores = () => setScores(getBrainGameScores());

  useEffect(() => {
    refreshScores();
  }, []);

  const prevUrlGameRef = useRef<BrainGameId | null>(initialGameId || queryGame);
  useEffect(() => {
    const targetGame = initialGameId || queryGame || null;
    if (prevUrlGameRef.current !== targetGame) {
      prevUrlGameRef.current = targetGame;
      setPaused(false);
      setActiveGameId(targetGame);
      setInstanceKey((k) => k + 1);
    }
  }, [initialGameId, queryGame]);

  const activeMeta: BrainGameMeta | undefined = activeGameId
    ? BRAIN_GAMES_CATALOG.find((g) => g.id === activeGameId)
    : undefined;

  const launchGame = (id: BrainGameId) => {
    const meta = BRAIN_GAMES_CATALOG.find((g) => g.id === id);
    if (meta) {
      recordRecentTool(
        meta.id,
        meta.title,
        meta.dedicatedRoute || `/brain-games?game=${meta.id}`,
        'brain'
      );
    }
    prevUrlGameRef.current = id;
    setActiveGameId(id);
    setPaused(false);
    setInstanceKey((k) => k + 1);
    if (meta?.dedicatedRoute) {
      onNavigate(meta.dedicatedRoute.replace(/^\//, ''));
    } else {
      onNavigate(`brain-games?game=${encodeURIComponent(id)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitToHub = () => {
    prevUrlGameRef.current = null;
    setPaused(false);
    setActiveGameId(null);
    onNavigate('brain-games');
  };

  // Distraction-Free Gameplay View
  if (activeMeta) {
    const sharedProps = {
      difficulty,
      onChooseAnother: exitToHub,
      onBackToHub: exitToHub,
      onScoreSaved: refreshScores,
    };

    return (
      <div className="min-h-screen bg-slate-50 px-3 py-2.5 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-3xl space-y-2.5 sm:space-y-4">
          <GameHeader
            title={activeMeta.title}
            variant="brain"
            onBack={exitToHub}
            backLabel="All Brain Games"
            onPause={() => setPaused(true)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <DifficultySelector
              value={difficulty}
              onChange={(d) => {
                setDifficulty(d);
                setInstanceKey((k) => k + 1);
              }}
              variant="brain"
            />
            <span className="text-xs font-medium text-slate-600">
              {activeMeta.category} · Free browser-local puzzle
            </span>
          </div>

          <GameInstructions en={activeMeta.instruction} variant="brain" compact />

          <div key={`${activeMeta.id}-${difficulty}-${instanceKey}`}>
            {activeMeta.id === 'sudoku' && <SudokuGame {...sharedProps} />}
            {activeMeta.id === 'sliding-puzzle' && <SlidingPuzzleGame {...sharedProps} />}
            {activeMeta.id === 'memory-card' && <BrainMemoryCardGame {...sharedProps} />}
            {activeMeta.id === 'number-series' && <NumberSeriesGame {...sharedProps} />}
            {(activeMeta.id === 'mental-maths' || activeMeta.id === 'quick-calc') && (
              <MentalAndQuickMathGame {...sharedProps} mode={activeMeta.id} />
            )}
            {activeMeta.id === 'word-scramble' && <WordScrambleGame {...sharedProps} />}
            {activeMeta.id === 'logical-reasoning' && <LogicalReasoningGame {...sharedProps} />}
            {activeMeta.id === 'pattern-recognition' && <PatternRecognitionGame {...sharedProps} />}
            {activeMeta.id === 'odd-one-out' && <OddOneOutGame {...sharedProps} />}
          </div>
        </div>

        <PauseModal
          open={paused}
          gameTitle={activeMeta.title}
          onResume={() => setPaused(false)}
          onRestart={() => {
            setPaused(false);
            setInstanceKey((k) => k + 1);
          }}
          onExit={exitToHub}
          variant="brain"
        />
      </div>
    );
  }

  const scoreMap = new Map<string, BrainGameBestScore>(scores.map((s) => [s.gameId, s]));
  const visibleCategories =
    selectedCategory === 'all' ? BRAIN_CATEGORIES : [selectedCategory];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-10">
        {/* Crisp Neutral Hero with Deep Indigo Accent */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
          <div className="grid items-stretch lg:grid-cols-12">
            <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
              <p className="text-xs font-semibold text-indigo-700">
                10 Free Puzzles · Zero Login · Browser-Local Scores
              </p>
              <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                Free Brain Games &amp; Logic Puzzles
              </h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600">
                Practice unique-solution 9×9 Sudoku, memory pairs, number series, mental maths, word scramble, sliding tiles, and visual reasoning — designed for calm, focused student practice.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => launchGame('sudoku')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-indigo-800"
                >
                  Play Sudoku 9×9 <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => launchGame('number-series')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Try Number Series
                </button>
              </div>
            </div>
            <div className="relative hidden min-h-[250px] bg-slate-100 lg:col-span-5 lg:block">
              <img
                src="/images/games/brain-sudoku.webp"
                alt="Isometric white and indigo Sudoku puzzle grid with stylus pen"
                className="h-full w-full object-cover"
                loading="eager"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </section>

        {/* Interactive Category Tabs */}
        <section>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2">
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[44px] whitespace-nowrap rounded-xl border px-4 text-sm font-semibold transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'border-indigo-700 bg-indigo-700 text-white shadow-xs'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-indigo-400 hover:bg-indigo-50'
              }`}
            >
              All 10 Games
            </button>
            {BRAIN_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[44px] whitespace-nowrap rounded-xl border px-4 text-sm font-semibold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'border-indigo-700 bg-indigo-700 text-white shadow-xs'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-indigo-400 hover:bg-indigo-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Categorized Sections */}
        {visibleCategories.map((cat) => {
          const catGames = BRAIN_GAMES_CATALOG.filter((g) => g.category === cat);
          return (
            <section key={cat} className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
                <h2 className="font-display text-2xl font-bold text-slate-900">{cat}</h2>
                <span className="text-xs font-medium text-slate-500">
                  {catGames.length} {catGames.length === 1 ? 'puzzle' : 'puzzles'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {catGames.map((game) => {
                  const rec = scoreMap.get(game.id);
                  return (
                    <GameCard
                      key={game.id}
                      title={game.title}
                      description={game.description}
                      thumbnail={game.thumbnail}
                      thumbnailAlt={game.thumbnailAlt}
                      metaText={`${game.category} · Free`}
                      bestScoreText={
                        rec
                          ? `Best on this device: ${rec.bestScore} (${rec.bestAccuracy}%)`
                          : undefined
                      }
                      ctaLabel="Play Puzzle"
                      variant="brain"
                      href={game.dedicatedRoute || `/brain-games?game=${game.id}`}
                      onClick={() => launchGame(game.id)}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* Honest Local Privacy Note */}
        <section className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
          <Shield className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              Honest Practice · Local Device Storage
            </h2>
            <p className="leading-relaxed">
              Optional best scores stay strictly inside your browser storage—never synced to a cloud server or public leaderboard. You can clear all local game data anytime from the Dashboard.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="space-y-2.5">
            {BRAIN_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[50px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-sm font-bold text-slate-900 hover:bg-slate-50"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-5 py-3.5 text-sm leading-relaxed text-slate-600">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
