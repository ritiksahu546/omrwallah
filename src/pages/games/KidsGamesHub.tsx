import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, Settings2, ShieldCheck, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import {
  DifficultySelector,
  GameCard,
  GameDifficulty,
  GameHeader,
  GameInstructions,
  GameSettings,
  PauseModal,
} from '../../components/games';
import {
  KIDS_CATEGORIES,
  KIDS_FAQS,
  KIDS_GAMES_CATALOG,
  KidsCategoryId,
  KidsGameId,
  KidsGameMeta,
  resolveKidsGameId,
} from '../../data/kidsGamesData';
import { KidsMathAndLogicGame } from '../../components/games/kids/KidsMathAndLogicGames';
import {
  KidsMemoryMatchGame,
  KidsSpellingGame,
  KidsTapMatchGame,
  KidsVisualIdentifyGame,
} from '../../components/games/kids/KidsDiscoveryGames';
import {
  KidsContinueItem,
  KidsGamePrefs,
  getKidsContinueGames,
  getKidsGamePrefs,
  recordKidsContinueGame,
  saveKidsGamePrefs,
} from '../../utils/localProgressStore';
import { cancelLocalSpeech } from '../../utils/safeAudio';

export interface KidsGamesHubProps {
  onNavigate: (route: string) => void;
  routeSearch?: string;
  initialGameId?: KidsGameId | null;
}

const MATH_IDS = new Set<KidsGameId>([
  'addition',
  'subtraction',
  'multiplication',
  'division',
  'counting',
  'missing-number',
]);

export const KidsGamesHub: React.FC<KidsGamesHubProps> = ({
  onNavigate,
  routeSearch = '',
  initialGameId = null,
}) => {
  const queryGame = useMemo(() => {
    const raw = new URLSearchParams(routeSearch).get('game');
    return resolveKidsGameId(raw);
  }, [routeSearch]);

  const [activeGameId, setActiveGameId] = useState<KidsGameId | null>(
    initialGameId || queryGame
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | KidsCategoryId>('all');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('easy');
  const [prefs, setPrefs] = useState<KidsGamePrefs>({
    soundEnabled: true,
    volume: 0.65,
    reducedMotion: false,
    language: 'both',
  });
  const [continueList, setContinueList] = useState<KidsContinueItem[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [gameInstanceKey, setGameInstanceKey] = useState(0);

  useEffect(() => {
    setPrefs(getKidsGamePrefs());
    setContinueList(getKidsContinueGames());
  }, []);

  const prevUrlGameRef = useRef<KidsGameId | null>(initialGameId || queryGame);
  useEffect(() => {
    const targetGame = initialGameId || queryGame || null;
    if (prevUrlGameRef.current !== targetGame) {
      prevUrlGameRef.current = targetGame;
      cancelLocalSpeech();
      setPaused(false);
      setSettingsOpen(false);
      setActiveGameId(targetGame);
      setGameInstanceKey((k) => k + 1);
    }
  }, [initialGameId, queryGame]);

  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeGameId) return;
    if (window.innerWidth < 640) {
      const id = window.requestAnimationFrame(() => {
        boardRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [activeGameId, gameInstanceKey]);

  useEffect(() => {
    return () => cancelLocalSpeech();
  }, [activeGameId]);

  const updatePrefs = (next: Partial<KidsGamePrefs>) => {
    setPrefs((prev) => {
      const merged = { ...prev, ...next };
      saveKidsGamePrefs(merged);
      return merged;
    });
  };

  const activeMeta: KidsGameMeta | undefined = activeGameId
    ? KIDS_GAMES_CATALOG.find((g) => g.id === activeGameId)
    : undefined;

  const launchGame = (id: KidsGameId, nextDifficulty?: GameDifficulty) => {
    const diff = nextDifficulty || difficulty;
    prevUrlGameRef.current = id;
    setDifficulty(diff);
    setActiveGameId(id);
    setPaused(false);
    setGameInstanceKey((k) => k + 1);
    recordKidsContinueGame(id, diff);
    setContinueList(getKidsContinueGames());
    const meta = KIDS_GAMES_CATALOG.find((g) => g.id === id);
    if (meta?.dedicatedRoute) {
      onNavigate(meta.dedicatedRoute.replace(/^\//, ''));
    } else {
      onNavigate(`kids-games?game=${encodeURIComponent(id)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitToHub = () => {
    cancelLocalSpeech();
    prevUrlGameRef.current = null;
    setPaused(false);
    setActiveGameId(null);
    onNavigate('kids-games');
  };

  // Distraction-Free Gameplay View
  if (activeMeta) {
    const sharedProps = {
      gameId: activeMeta.id,
      difficulty,
      language: prefs.language,
      soundEnabled: prefs.soundEnabled,
      volume: prefs.volume,
      reducedMotion: prefs.reducedMotion,
      onChooseAnother: exitToHub,
      onBackToHub: exitToHub,
      onFinish: () => {
        recordKidsContinueGame(activeMeta.id, difficulty);
        setContinueList(getKidsContinueGames());
      },
    };

    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-white to-amber-50/40 px-2.5 py-2 sm:px-6 sm:py-6">
        <div
          ref={boardRef}
          className="mx-auto max-w-3xl scroll-mt-16 space-y-1.5 sm:space-y-4"
        >
          <GameHeader
            title={activeMeta.title}
            subtitle={prefs.language !== 'en' ? activeMeta.titleHi : undefined}
            variant="kids"
            onBack={exitToHub}
            backLabel="All Kids Games"
            soundEnabled={prefs.soundEnabled}
            onToggleSound={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
            onOpenSettings={() => setSettingsOpen(true)}
            onPause={() => setPaused(true)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <DifficultySelector
              value={difficulty}
              onChange={(d) => {
                setDifficulty(d);
                setGameInstanceKey((k) => k + 1);
                recordKidsContinueGame(activeMeta.id, d);
              }}
              variant="kids"
            />
            <div className="flex items-center gap-2">
              {activeMeta.id === 'spelling' && (
                <div
                  role="group"
                  aria-label="Language toggle"
                  className="inline-flex rounded-xl border border-sky-200 bg-white p-0.5"
                >
                  {([
                    { id: 'en', label: 'EN' },
                    { id: 'hi', label: 'हिंदी' },
                    { id: 'both', label: 'Both' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={prefs.language === opt.id}
                      onClick={() => updatePrefs({ language: opt.id })}
                      className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer ${
                        prefs.language === opt.id
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              <span className="hidden text-xs font-semibold text-slate-600 sm:inline">
                {activeMeta.ageRange} · {activeMeta.category}
              </span>
            </div>
          </div>

          <GameInstructions
            en={activeMeta.instructionEn}
            hi={activeMeta.instructionHi}
            language={prefs.language}
            variant="kids"
            compact
          />

          <div key={`${activeMeta.id}-${difficulty}-${gameInstanceKey}`}>
            {MATH_IDS.has(activeMeta.id) && (
              <KidsMathAndLogicGame
                {...sharedProps}
                gameId={
                  activeMeta.id as
                    | 'addition'
                    | 'subtraction'
                    | 'multiplication'
                    | 'division'
                    | 'counting'
                    | 'missing-number'
                }
              />
            )}
            {(activeMeta.id === 'number-match' || activeMeta.id === 'alphabet') && (
              <KidsTapMatchGame {...sharedProps} mode={activeMeta.id} />
            )}
            {(activeMeta.id === 'shapes' || activeMeta.id === 'colours') && (
              <KidsVisualIdentifyGame {...sharedProps} mode={activeMeta.id} />
            )}
            {activeMeta.id === 'memory' && <KidsMemoryMatchGame {...sharedProps} />}
            {activeMeta.id === 'spelling' && <KidsSpellingGame {...sharedProps} />}
          </div>
        </div>

        <GameSettings
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          soundEnabled={prefs.soundEnabled}
          onSoundChange={(v) => updatePrefs({ soundEnabled: v })}
          volume={prefs.volume}
          onVolumeChange={(v) => updatePrefs({ volume: v })}
          reducedMotion={prefs.reducedMotion}
          onReducedMotionChange={(v) => updatePrefs({ reducedMotion: v })}
          language={prefs.language}
          onLanguageChange={(l) => updatePrefs({ language: l })}
          variant="kids"
        />

        <PauseModal
          open={paused}
          gameTitle={activeMeta.title}
          onResume={() => setPaused(false)}
          onRestart={() => {
            setPaused(false);
            setGameInstanceKey((k) => k + 1);
          }}
          onExit={exitToHub}
          variant="kids"
        />
      </div>
    );
  }

  // Categorized Hub View
  const continueGames = continueList
    .map((item) => {
      const meta = KIDS_GAMES_CATALOG.find((g) => g.id === item.gameId);
      return meta ? { ...item, meta } : null;
    })
    .filter((x): x is KidsContinueItem & { meta: KidsGameMeta } => Boolean(x));

  const visibleCategories =
    selectedCategory === 'all' ? KIDS_CATEGORIES : [selectedCategory];

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-white to-amber-50/30">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-8">
        {/* Compact Hero Banner with Original Mascot & WebP Scene */}
        <section className="overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-sm">
          <div className="grid items-stretch lg:grid-cols-12">
            <div className="flex flex-col justify-center p-4 sm:p-7 lg:col-span-7">
              <div className="flex items-center gap-3">
                <img
                  src="/images/games/mascot-owl.webp"
                  alt="Friendly OMRWallah Kids learning owl mascot"
                  className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-full border-2 border-amber-200 bg-amber-50 object-cover"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <p className="text-[11px] sm:text-xs font-bold text-sky-700">
                    100% Free · No Ads · No Login · Kids Privacy Safe
                  </p>
                  <p className="text-xs font-medium text-slate-600" lang="hi">
                    बच्चों के लिए मुफ्त शैक्षिक खेल
                  </p>
                </div>
              </div>
              <h1 className="mt-2.5 sm:mt-3.5 font-display text-2xl font-extrabold leading-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                Free Educational Kids Games
              </h1>
              <p className="mt-1.5 sm:mt-2 max-w-xl text-sm sm:text-base leading-relaxed text-slate-600">
                12 cheerful visual games for math, counting, spelling, alphabet matching, shapes, colours, and memory — with Hindi &amp; English help.
              </p>

              <div className="mt-3.5 sm:mt-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => launchGame('addition', 'easy')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-sky-600 px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-sky-700 cursor-pointer"
                >
                  Play Addition <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById('kids-games-grid')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-sky-300 bg-sky-50 px-4 text-sm font-bold text-sky-900 hover:bg-sky-100 cursor-pointer"
                >
                  Choose a Game
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {prefs.soundEnabled ? (
                    <Volume2 className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-slate-500" />
                  )}
                  {prefs.soundEnabled ? 'Sound On' : 'Sound Off'}
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Settings2 className="h-4 w-4" /> Language &amp; Settings
                </button>
              </div>
            </div>

            <div className="relative hidden min-h-[260px] bg-sky-100 lg:col-span-5 lg:block">
              <img
                src="/images/games/kids-hero-banner.webp"
                alt="Colourful wooden number blocks, geometric shapes, alphabet tiles, and crayons"
                className="h-full w-full object-cover"
                loading="eager"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </section>

        {/* Continue Playing (strictly non-identifying browser-local game IDs) */}
        {continueGames.length > 0 && (
          <section aria-label="Continue playing">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900">Continue Playing</h2>
              <span className="text-xs text-slate-500">Saved only on this device</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {continueGames.map((item) => (
                <button
                  key={item.gameId}
                  type="button"
                  onClick={() => launchGame(item.meta.id, item.difficulty)}
                  className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-white p-3 text-left transition-colors hover:border-sky-400 hover:bg-sky-50"
                >
                  <img
                    src={item.meta.thumbnail}
                    alt={item.meta.thumbnailAlt}
                    loading="lazy"
                    decoding="async"
                    className="h-14 w-16 shrink-0 rounded-xl object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold text-slate-900">
                      {item.meta.title}
                    </p>
                    <p className="text-xs capitalize text-sky-700">
                      {item.difficulty} level · Resume
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Interactive Category Filter */}
        <section id="kids-games-grid" className="scroll-mt-20">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-100 bg-white p-2">
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[44px] whitespace-nowrap rounded-xl border px-4 text-sm font-bold transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-sky-200 bg-sky-50/40 text-slate-700 hover:border-sky-400 hover:bg-sky-50'
              }`}
            >
              All 12 Games
            </button>
            {KIDS_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[44px] whitespace-nowrap rounded-xl border px-4 text-sm font-semibold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-sky-200 bg-sky-50/40 text-slate-700 hover:border-sky-400 hover:bg-sky-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Categorized Game Rows */}
        {visibleCategories.map((cat) => {
          const catGames = KIDS_GAMES_CATALOG.filter((g) => g.category === cat);
          return (
            <section key={cat} className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-sky-100 pb-2">
                <h2 className="font-display text-2xl font-bold text-slate-900">{cat}</h2>
                <span className="text-xs font-medium text-slate-500">
                  {catGames.length} {catGames.length === 1 ? 'game' : 'games'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {catGames.map((game) => (
                  <GameCard
                    key={game.id}
                    title={game.title}
                    titleHi={prefs.language !== 'en' ? game.titleHi : undefined}
                    description={game.description}
                    thumbnail={game.thumbnail}
                    thumbnailAlt={game.thumbnailAlt}
                    metaText={`${game.ageRange} · ${game.category}`}
                    ctaLabel="Play"
                    variant="kids"
                    href={game.dedicatedRoute || `/kids-games?game=${game.id}`}
                    onClick={() => launchGame(game.id)}
                  />
                ))}
              </div>
            </section>
          );
        })}

        {/* Child Privacy Notice */}
        <section className="flex items-start gap-3 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 text-sm text-emerald-950">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold">Safe Learning Space for Children</h2>
            <p className="leading-relaxed text-emerald-900">
              Kids Games pages never load Google Analytics or advertising trackers, require zero login or personal details, contain no chat or public leaderboards, and save only simple preferences (sound, language, and recent game ID) in your own browser.
            </p>
          </div>
        </section>

        {/* Parent & Teacher FAQ */}
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Questions from Parents &amp; Teachers
          </h2>
          <div className="space-y-2.5">
            {KIDS_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-sm font-bold text-slate-900 hover:bg-slate-50"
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

      <GameSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        soundEnabled={prefs.soundEnabled}
        onSoundChange={(v) => updatePrefs({ soundEnabled: v })}
        volume={prefs.volume}
        onVolumeChange={(v) => updatePrefs({ volume: v })}
        reducedMotion={prefs.reducedMotion}
        onReducedMotionChange={(v) => updatePrefs({ reducedMotion: v })}
        language={prefs.language}
        onLanguageChange={(l) => updatePrefs({ language: l })}
        variant="kids"
      />
    </div>
  );
};
