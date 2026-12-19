import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, Volume2, X } from 'lucide-react';
import {
  AnswerFeedback,
  GameBoard,
  GameCompletionScreen,
  GameDifficulty,
  GameProgress,
  HintButton,
  ReviewItem,
  ScoreDisplay,
} from '../index';
import {
  ALPHABET_DATA,
  COLOURS_DATA,
  ENCOURAGEMENT_CORRECT,
  ENCOURAGEMENT_WRONG,
  NUMBER_WORDS,
  SHAPES_DATA,
  SPELLING_WORDS,
  shuffleArray,
} from '../../../data/kidsGamesData';
import { MEMORY_ICON_POOL, MemoryIconSvg, ShapeSvg } from './KidsVisuals';
import {
  cancelLocalSpeech,
  playKidsClickSound,
  playKidsCompleteSound,
  playKidsCorrectSound,
  playKidsFlipSound,
  playKidsWrongSound,
  speakLocalWord,
} from '../../../utils/safeAudio';
import { KidsGamePlayProps } from './KidsMathAndLogicGames';

// ---------------------------------------------------------------------------
// 1. Tap-to-Match Game: Number Matching & Alphabet Matching
// ---------------------------------------------------------------------------
interface MatchPair {
  id: string;
  left: string;
  right: string;
  hint?: string;
  hintHi?: string;
  word?: string;
}

export const KidsTapMatchGame: React.FC<
  KidsGamePlayProps & { mode: 'number-match' | 'alphabet' }
> = ({
  mode,
  difficulty,
  language,
  soundEnabled,
  volume,
  reducedMotion,
  onChooseAnother,
  onBackToHub,
  onFinish,
}) => {
  const pairCount = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 5 : 6;
  const [roundKey, setRoundKey] = useState(0);

  const pairs = useMemo<MatchPair[]>(() => {
    if (mode === 'number-match') {
      const pool = difficulty === 'easy' ? [1, 2, 3, 4, 5, 6] : difficulty === 'medium' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
      return shuffleArray(pool)
        .slice(0, pairCount)
        .map((n) => ({
          id: String(n),
          left: String(n),
          right: NUMBER_WORDS[n] || String(n),
          hint: `${n} dots`,
        }));
    }
    return shuffleArray(ALPHABET_DATA)
      .slice(0, pairCount)
      .map((entry) => ({
        id: entry.upper,
        left: entry.upper,
        right: entry.lower,
        hint: entry.word,
        hintHi: entry.wordHi,
        word: `${entry.upper}, for ${entry.word}`,
      }));
  }, [mode, difficulty, pairCount, roundKey]);

  const rightShuffled = useMemo(() => shuffleArray(pairs), [pairs]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState<{ status: 'correct' | 'incorrect'; text: string } | null>(null);
  const [finished, setFinished] = useState(false);

  const handleRestart = () => {
    setRoundKey((k) => k + 1);
    setSelectedLeft(null);
    setMatchedIds(new Set());
    setMistakes(0);
    setFeedback(null);
    setFinished(false);
  };

  const handlePickLeft = (p: MatchPair) => {
    if (matchedIds.has(p.id)) return;
    setSelectedLeft(p.id);
    setFeedback(null);
    playKidsClickSound(soundEnabled, volume);
    if (mode === 'alphabet' && p.word) {
      speakLocalWord(p.word, soundEnabled);
    }
  };

  const handlePickRight = (p: MatchPair) => {
    if (matchedIds.has(p.id)) return;
    if (!selectedLeft) {
      setFeedback({
        status: 'incorrect',
        text: mode === 'alphabet' ? 'First tap a BIG letter on the left!' : 'First tap a number on the left!',
      });
      return;
    }
    if (selectedLeft === p.id) {
      const next = new Set(matchedIds);
      next.add(p.id);
      setMatchedIds(next);
      setSelectedLeft(null);
      setFeedback({ status: 'correct', text: `Matched! ${p.left} ↔ ${p.right}` });
      playKidsCorrectSound(soundEnabled, volume);
      if (next.size === pairs.length) {
        setFinished(true);
        playKidsCompleteSound(soundEnabled, volume);
        onFinish?.();
      }
    } else {
      setMistakes((m) => m + 1);
      setFeedback({ status: 'incorrect', text: 'Not a match yet — try another partner!' });
      playKidsWrongSound(soundEnabled, volume);
    }
  };

  if (finished) {
    const score = Math.max(1, pairs.length - Math.min(mistakes, pairs.length - 1));
    return (
      <GameCompletionScreen
        title="All Pairs Matched!"
        score={pairs.length}
        totalQuestions={pairs.length}
        moves={pairs.length + mistakes}
        encouragement="You matched every single pair carefully!"
        encouragementHi="आपने सभी जोड़ियाँ बिल्कुल सही मिलाईं!"
        reviewItems={pairs.map((p) => ({
          prompt: mode === 'alphabet' ? `${p.left} (${p.hint})` : `Number ${p.left}`,
          userAnswer: p.right,
          correctAnswer: p.right,
          isCorrect: true,
        }))}
        bestScoreNote={mistakes === 0 ? 'Matched with zero wrong tries!' : `${score}/${pairs.length} clean matches`}
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="kids"
      />
    );
  }

  return (
    <GameBoard variant="kids" reducedMotion={reducedMotion}>
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <GameProgress
            current={matchedIds.size}
            total={pairs.length}
            variant="kids"
            label="Pairs matched"
          />
        </div>
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex min-h-[36px] sm:min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> New Set
        </button>
      </div>

      <p className="mt-2 sm:mt-4 text-center text-xs sm:text-sm font-medium text-slate-700 leading-snug">
        {language === 'hi'
          ? mode === 'alphabet'
            ? 'बाईं ओर बड़ा अक्षर, फिर दाईं ओर छोटा अक्षर चुनें।'
            : 'बाईं ओर संख्या, फिर दाईं ओर उसका शब्द चुनें।'
          : mode === 'alphabet'
          ? 'Tap a BIG letter, then its small partner.'
          : 'Tap a number, then its matching word.'}
      </p>

      <div className="mt-2.5 sm:mt-5 grid grid-cols-2 gap-2.5 sm:gap-8">
        <div className="space-y-2 sm:space-y-3">
          {pairs.map((p) => {
            const matched = matchedIds.has(p.id);
            const active = selectedLeft === p.id;
            return (
              <button
                key={p.id}
                type="button"
                disabled={matched}
                onClick={() => handlePickLeft(p)}
                className={`flex min-h-[50px] sm:min-h-[68px] w-full items-center justify-between rounded-xl sm:rounded-2xl border-2 px-3 py-2 sm:px-4 sm:py-3 text-left transition-colors ${
                  matched
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 opacity-75'
                    : active
                    ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                    : 'border-sky-200 bg-white text-slate-900 hover:bg-sky-50'
                }`}
              >
                <span className="font-display text-2xl sm:text-3xl font-extrabold">{p.left}</span>
                {mode === 'alphabet' && (
                  <span className={`text-[11px] sm:text-xs font-semibold ${active ? 'text-sky-100' : 'text-slate-500'}`}>
                    {p.hint}
                  </span>
                )}
                {mode === 'number-match' && Number(p.left) <= 10 && (
                  <span className="flex max-w-[54px] sm:max-w-[66px] flex-wrap justify-end gap-0.5 sm:gap-1" aria-hidden="true">
                    {Array.from({ length: Number(p.left) }).map((_, d) => (
                      <span
                        key={d}
                        className={`h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full ${active ? 'bg-white' : 'bg-sky-500'}`}
                      />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2 sm:space-y-3">
          {rightShuffled.map((p) => {
            const matched = matchedIds.has(p.id);
            return (
              <button
                key={p.id}
                type="button"
                disabled={matched}
                onClick={() => handlePickRight(p)}
                className={`flex min-h-[50px] sm:min-h-[68px] w-full items-center justify-center rounded-xl sm:rounded-2xl border-2 px-3 py-2 sm:px-4 sm:py-3 transition-colors ${
                  matched
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 opacity-75'
                    : 'border-amber-200 bg-amber-50/50 text-slate-900 hover:border-amber-400 hover:bg-amber-50'
                }`}
              >
                <span className={mode === 'alphabet' ? 'font-display text-2xl sm:text-3xl font-extrabold' : 'font-display text-base sm:text-xl font-bold'}>
                  {p.right}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="mt-3 sm:mt-5">
          <AnswerFeedback status={feedback.status} title={feedback.text} language={language} />
        </div>
      )}
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 2. Shape Recognition & Colour Recognition
// ---------------------------------------------------------------------------
export const KidsVisualIdentifyGame: React.FC<
  KidsGamePlayProps & { mode: 'shapes' | 'colours' }
> = ({
  mode,
  difficulty,
  language,
  soundEnabled,
  volume,
  reducedMotion,
  onChooseAnother,
  onBackToHub,
  onFinish,
}) => {
  const TOTAL = difficulty === 'easy' ? 6 : difficulty === 'medium' ? 8 : 10;
  const [roundKey, setRoundKey] = useState(0);

  const items = useMemo(() => {
    if (mode === 'shapes') {
      const pool = difficulty === 'easy' ? SHAPES_DATA.slice(0, 6) : SHAPES_DATA;
      return Array.from({ length: TOTAL }, (_, idx) => {
        const target = pool[idx % pool.length];
        const wrong = shuffleArray(pool.filter((s) => s.id !== target.id)).slice(0, 3);
        return { target, options: shuffleArray([target, ...wrong]) };
      });
    }
    const pool = difficulty === 'easy' ? COLOURS_DATA.slice(0, 6) : COLOURS_DATA;
    return Array.from({ length: TOTAL }, (_, idx) => {
      const target = pool[idx % pool.length];
      const wrong = shuffleArray(pool.filter((c) => c.id !== target.id)).slice(0, 3);
      return { target, options: shuffleArray([target, ...wrong]) };
    });
  }, [mode, difficulty, TOTAL, roundKey]);

  const [idx, setIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [review, setReview] = useState<ReviewItem[]>([]);

  const current = items[idx];

  const handleRestart = () => {
    setRoundKey((k) => k + 1);
    setIdx(0);
    setSelectedId(null);
    setHintOpen(false);
    setScore(0);
    setFinished(false);
    setReview([]);
  };

  const handlePick = (id: string, name: string) => {
    if (selectedId !== null) return;
    setSelectedId(id);
    const isRight = id === current.target.id;
    if (isRight) {
      setScore((s) => s + 1);
      playKidsCorrectSound(soundEnabled, volume);
    } else {
      playKidsWrongSound(soundEnabled, volume);
    }
    setReview((prev) => [
      ...prev,
      {
        prompt: mode === 'shapes' ? `Identify shape (${current.target.nameHi})` : `Identify colour (${current.target.nameHi})`,
        userAnswer: name,
        correctAnswer: current.target.name,
        isCorrect: isRight,
      },
    ]);
  };

  const handleNext = () => {
    if (idx + 1 >= items.length) {
      setFinished(true);
      playKidsCompleteSound(soundEnabled, volume);
      onFinish?.();
      return;
    }
    setIdx((i) => i + 1);
    setSelectedId(null);
    setHintOpen(false);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title={mode === 'shapes' ? 'Shapes Complete!' : 'Colours Complete!'}
        score={score}
        totalQuestions={items.length}
        encouragement="You spotted shapes and colours with sharp eyes!"
        encouragementHi="आपने बहुत ध्यान से आकार और रंग पहचाने!"
        reviewItems={review}
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="kids"
      />
    );
  }

  return (
    <GameBoard variant="kids" reducedMotion={reducedMotion}>
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <GameProgress current={idx + (selectedId ? 1 : 0)} total={items.length} variant="kids" />
        </div>
        <ScoreDisplay score={score} total={items.length} variant="kids" />
      </div>

      <h2 className="mt-2.5 sm:mt-5 text-center font-display text-base font-bold text-slate-900 sm:text-2xl tracking-normal">
        {mode === 'shapes' ? 'Which shape is this?' : 'Which colour is this?'}
      </h2>

      <div className="my-2.5 sm:my-6 flex flex-col items-center justify-center rounded-2xl sm:rounded-3xl border border-slate-100 bg-slate-50/70 p-3.5 sm:p-8">
        {mode === 'shapes' ? (
          <div className="[&_svg]:h-28 [&_svg]:w-28 sm:[&_svg]:h-[156px] sm:[&_svg]:w-[156px]">
            <ShapeSvg
              shapeId={current.target.id}
              color={(current.target as (typeof SHAPES_DATA)[number]).color}
              size={156}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 sm:gap-3">
            <div
              className="h-24 w-44 sm:h-36 sm:w-72 rounded-2xl sm:rounded-3xl border-4 border-white shadow-md"
              style={{ backgroundColor: (current.target as (typeof COLOURS_DATA)[number]).hex }}
              role="img"
              aria-label={`Colour swatch clue: ${(current.target as (typeof COLOURS_DATA)[number]).clue}`}
            />
            <p className="text-[11px] sm:text-xs font-medium text-slate-600">
              Clue: {(current.target as (typeof COLOURS_DATA)[number]).clue}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {current.options.map((opt) => {
          const isPicked = selectedId === opt.id;
          const isRight = opt.id === current.target.id;
          let cls = 'border-sky-200 bg-white text-slate-900 hover:bg-sky-50';
          if (selectedId !== null) {
            if (isRight) cls = 'border-emerald-500 bg-emerald-100 text-emerald-950';
            else if (isPicked) cls = 'border-amber-500 bg-amber-100 text-amber-950';
            else cls = 'border-slate-200 bg-slate-50 text-slate-400';
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={selectedId !== null}
              onClick={() => handlePick(opt.id, opt.name)}
              className={`min-h-[48px] sm:min-h-[60px] rounded-xl sm:rounded-2xl border-2 px-3 py-2 sm:px-4 sm:py-3 text-center transition-colors ${cls}`}
            >
              <span className="block font-display text-base sm:text-lg font-bold">{opt.name}</span>
              {(language === 'hi' || language === 'both') && (
                <span className="block text-xs sm:text-sm font-medium opacity-80" lang="hi">
                  {opt.nameHi}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 sm:mt-5 flex flex-col gap-2 sm:gap-3">
        {selectedId === null ? (
          <div className="flex justify-center">
            <HintButton
              hintText={
                mode === 'shapes'
                  ? (current.target as (typeof SHAPES_DATA)[number]).fact
                  : (current.target as (typeof COLOURS_DATA)[number]).clue
              }
              hintTextHi={
                mode === 'shapes'
                  ? (current.target as (typeof SHAPES_DATA)[number]).factHi
                  : (current.target as (typeof COLOURS_DATA)[number]).clueHi
              }
              revealed={hintOpen}
              onReveal={() => setHintOpen(true)}
              language={language}
              variant="kids"
            />
          </div>
        ) : (
          <>
            <AnswerFeedback
              status={selectedId === current.target.id ? 'correct' : 'incorrect'}
              title={
                selectedId === current.target.id
                  ? ENCOURAGEMENT_CORRECT[idx % ENCOURAGEMENT_CORRECT.length].en
                  : `That one is ${current.target.name} (${current.target.nameHi}).`
              }
              explanation={
                mode === 'shapes'
                  ? (current.target as (typeof SHAPES_DATA)[number]).fact
                  : (current.target as (typeof COLOURS_DATA)[number]).clue
              }
              explanationHi={
                mode === 'shapes'
                  ? (current.target as (typeof SHAPES_DATA)[number]).factHi
                  : (current.target as (typeof COLOURS_DATA)[number]).clueHi
              }
              language={language}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-sky-600 px-8 text-base font-bold text-white hover:bg-sky-700"
              >
                <span>{idx + 1 >= items.length ? 'Finish Round' : 'Next Question'}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </>
        )}
      </div>
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 3. Kids Memory Matching (Safe flip timer cleanup + duplicate-click lock)
// ---------------------------------------------------------------------------
interface MemCard {
  uid: number;
  pairId: string;
  label: string;
}

export const KidsMemoryMatchGame: React.FC<KidsGamePlayProps> = ({
  difficulty,
  soundEnabled,
  volume,
  reducedMotion,
  onChooseAnother,
  onBackToHub,
  onFinish,
}) => {
  const pairCount = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 6 : 8;
  const [roundKey, setRoundKey] = useState(0);
  const deck = useMemo<MemCard[]>(() => {
    const selected = MEMORY_ICON_POOL.slice(0, pairCount);
    return shuffleArray(
      selected.flatMap((icon, idx) => [
        { uid: idx * 2, pairId: icon.id, label: icon.label },
        { uid: idx * 2 + 1, pairId: icon.id, label: icon.label },
      ])
    );
  }, [pairCount, roundKey]);

  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [finished, setFinished] = useState(false);
  const lockedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const clearPendingTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lockedRef.current = false;
  };

  useEffect(() => {
    return () => clearPendingTimer();
  }, []);

  const handleRestart = () => {
    clearPendingTimer();
    setRoundKey((k) => k + 1);
    setFlipped([]);
    setMatched(new Set());
    setMoves(0);
    setFinished(false);
  };

  const handleCardClick = (card: MemCard) => {
    if (lockedRef.current) return;
    if (matched.has(card.pairId)) return;
    if (flipped.includes(card.uid)) return;

    playKidsFlipSound(soundEnabled, volume);
    const nextFlipped = [...flipped, card.uid];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      lockedRef.current = true;
      setMoves((m) => m + 1);
      const first = deck.find((c) => c.uid === nextFlipped[0]);
      const second = deck.find((c) => c.uid === nextFlipped[1]);
      if (first && second && first.pairId === second.pairId) {
        timerRef.current = window.setTimeout(() => {
          setMatched((prev) => {
            const next = new Set(prev);
            next.add(first.pairId);
            if (next.size === pairCount) {
              setFinished(true);
              playKidsCompleteSound(soundEnabled, volume);
              onFinish?.();
            }
            return next;
          });
          setFlipped([]);
          playKidsCorrectSound(soundEnabled, volume);
          lockedRef.current = false;
        }, reducedMotion ? 160 : 420);
      } else {
        timerRef.current = window.setTimeout(() => {
          setFlipped([]);
          lockedRef.current = false;
        }, reducedMotion ? 450 : 850);
      }
    }
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Memory Match Complete!"
        score={pairCount}
        totalQuestions={pairCount}
        moves={moves}
        encouragement={`You uncovered all ${pairCount} matching picture pairs!`}
        encouragementHi={`आपने सभी ${pairCount} जोड़ियाँ ढूँढ निकालीं!`}
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="kids"
      />
    );
  }

  return (
    <GameBoard variant="kids" reducedMotion={reducedMotion}>
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <GameProgress
            current={matched.size}
            total={pairCount}
            variant="kids"
            label="Pairs found"
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ScoreDisplay score={moves} label="Moves" variant="kids" />
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-[36px] sm:min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Shuffle</span>
          </button>
        </div>
      </div>

      <div className="mt-2.5 sm:mt-6 grid grid-cols-4 gap-2 sm:gap-3">
        {deck.map((card) => {
          const isOpen = flipped.includes(card.uid) || matched.has(card.pairId);
          const isMatched = matched.has(card.pairId);
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleCardClick(card)}
              aria-label={isOpen ? card.label : 'Hidden memory card'}
              className={`flex h-20 sm:h-auto sm:aspect-square flex-col items-center justify-center rounded-xl sm:rounded-2xl border-2 p-1.5 sm:p-2 transition-transform duration-200 motion-reduce:transform-none motion-reduce:transition-none ${
                isMatched
                  ? 'border-emerald-400 bg-emerald-50'
                  : isOpen
                  ? 'border-sky-400 bg-white shadow-sm'
                  : 'border-sky-500 bg-sky-600 text-white hover:bg-sky-700'
              }`}
            >
              {isOpen ? (
                <>
                  <MemoryIconSvg iconId={card.pairId} size={50} />
                  <span className="mt-1 text-xs font-bold text-slate-700">{card.label}</span>
                </>
              ) : (
                <span className="font-display text-3xl font-extrabold" aria-hidden="true">
                  ?
                </span>
              )}
            </button>
          );
        })}
      </div>
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 4. English Spelling Game (Interactive selectable/removable letter tiles)
// ---------------------------------------------------------------------------
export const KidsSpellingGame: React.FC<KidsGamePlayProps> = ({
  difficulty,
  language,
  soundEnabled,
  volume,
  reducedMotion,
  onChooseAnother,
  onBackToHub,
  onFinish,
}) => {
  const [roundKey, setRoundKey] = useState(0);
  const words = useMemo(() => {
    const pool = SPELLING_WORDS.filter((w) => w.level === difficulty);
    return shuffleArray(pool.length >= 4 ? pool : SPELLING_WORDS).slice(0, 6);
  }, [difficulty, roundKey]);

  const [idx, setIdx] = useState(0);
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [checked, setChecked] = useState<boolean>(false);
  const [score, setScore] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [review, setReview] = useState<ReviewItem[]>([]);

  const current = words[idx];
  const letterTiles = useMemo(
    () => shuffleArray(current.word.split('').map((ch, i) => ({ ch, id: i }))),
    [current]
  );

  useEffect(() => () => cancelLocalSpeech(), []);

  const builtWord = pickedIndices.map((ti) => letterTiles[ti]?.ch || '').join('');
  const isCorrect = builtWord === current.word;

  const handleRestart = () => {
    setRoundKey((k) => k + 1);
    setIdx(0);
    setPickedIndices([]);
    setChecked(false);
    setScore(0);
    setHintOpen(false);
    setFinished(false);
    setReview([]);
  };

  const handleCheck = () => {
    if (pickedIndices.length < current.word.length || checked) return;
    setChecked(true);
    const right = builtWord === current.word;
    if (right) {
      setScore((s) => s + 1);
      playKidsCorrectSound(soundEnabled, volume);
      speakLocalWord(current.word, soundEnabled);
    } else {
      playKidsWrongSound(soundEnabled, volume);
    }
    setReview((prev) => [
      ...prev,
      {
        prompt: current.meaning,
        userAnswer: builtWord,
        correctAnswer: current.word,
        isCorrect: right,
      },
    ]);
  };

  const handleNext = () => {
    if (idx + 1 >= words.length) {
      setFinished(true);
      playKidsCompleteSound(soundEnabled, volume);
      onFinish?.();
      return;
    }
    setIdx((i) => i + 1);
    setPickedIndices([]);
    setChecked(false);
    setHintOpen(false);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Spelling Complete!"
        score={score}
        totalQuestions={words.length}
        encouragement="Every word you build strengthens your reading!"
        encouragementHi="हर सही शब्द आपकी पढ़ाई को और मज़बूत बनाता है!"
        reviewItems={review}
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="kids"
      />
    );
  }

  return (
    <GameBoard variant="kids" reducedMotion={reducedMotion}>
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <GameProgress current={idx + (checked ? 1 : 0)} total={words.length} variant="kids" />
        </div>
        <ScoreDisplay score={score} total={words.length} variant="kids" />
      </div>

      <div className="mt-2 flex flex-col items-center rounded-2xl border border-pink-100 bg-pink-50/40 p-2.5 sm:mt-4 sm:rounded-3xl sm:p-5 text-center">
        <MemoryIconSvg iconId={current.visualKey} size={46} />
        <p className="mt-1.5 text-sm sm:text-base font-bold text-slate-900 leading-snug">{current.meaning}</p>
        {(language === 'hi' || language === 'both') && (
          <p className="mt-0.5 text-xs sm:text-sm text-slate-700" lang="hi">
            {current.meaningHi}
          </p>
        )}
        <button
          type="button"
          onClick={() => speakLocalWord(current.word, true)}
          className="mt-2.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-4 text-xs sm:text-sm font-bold text-sky-800 hover:bg-sky-50 cursor-pointer"
        >
          <Volume2 className="h-4 w-4" /> Hear Word
        </button>
      </div>

      {/* Answer Slots */}
      <div className="my-3 sm:my-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        {Array.from({ length: current.word.length }).map((_, slotIdx) => {
          const tileIdx = pickedIndices[slotIdx];
          const ch = tileIdx !== undefined ? letterTiles[tileIdx].ch : '';
          return (
            <button
              key={slotIdx}
              type="button"
              disabled={!ch || checked}
              onClick={() => {
                if (checked) return;
                setPickedIndices((prev) => prev.filter((__, i) => i !== slotIdx));
              }}
              aria-label={ch ? `Remove letter ${ch}` : `Empty letter slot ${slotIdx + 1}`}
              className={`flex h-11 w-10 items-center justify-center rounded-xl border-2 font-display text-xl font-extrabold sm:h-14 sm:w-12 sm:rounded-2xl sm:text-2xl ${
                checked
                  ? isCorrect
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-amber-500 bg-amber-50 text-amber-900'
                  : ch
                  ? 'border-sky-500 bg-sky-50 text-sky-900 hover:bg-rose-50'
                  : 'border-dashed border-slate-300 bg-white text-slate-300'
              }`}
            >
              {ch || '_'}
            </button>
          );
        })}
      </div>

      {/* Clickable Letter Tiles */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5">
        {letterTiles.map((tile, ti) => {
          const used = pickedIndices.includes(ti);
          return (
            <button
              key={tile.id}
              type="button"
              disabled={used || checked}
              onClick={() => {
                playKidsClickSound(soundEnabled, volume);
                setPickedIndices((prev) => [...prev, ti]);
              }}
              className={`flex h-11 w-10 items-center justify-center rounded-xl border-2 font-display text-xl font-extrabold transition-colors sm:h-14 sm:w-12 sm:rounded-2xl sm:text-2xl cursor-pointer ${
                used
                  ? 'border-slate-200 bg-slate-100 text-slate-300'
                  : 'border-indigo-200 bg-white text-slate-900 shadow-sm hover:border-sky-500 hover:bg-sky-50'
              }`}
            >
              {tile.ch}
            </button>
          );
        })}
      </div>

      {/* Actions */}
      <div className="mt-3.5 sm:mt-5 flex flex-wrap items-center justify-center gap-2">
        {!checked ? (
          <>
            <button
              type="button"
              disabled={pickedIndices.length === 0}
              onClick={() => setPickedIndices([])}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 disabled:opacity-40"
            >
              <X className="h-4 w-4" /> Clear
            </button>
            <HintButton
              hintText={`Starts with "${current.word[0]}" and has ${current.word.length} letters.`}
              hintTextHi={`पहला अक्षर "${current.word[0]}" है और कुल ${current.word.length} अक्षर हैं।`}
              revealed={hintOpen}
              onReveal={() => setHintOpen(true)}
              language={language}
              variant="kids"
            />
            <button
              type="button"
              disabled={pickedIndices.length !== current.word.length}
              onClick={handleCheck}
              className="inline-flex min-h-[44px] items-center rounded-2xl bg-sky-600 px-6 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-40"
            >
              Check Spelling
            </button>
          </>
        ) : (
          <div className="w-full space-y-3">
            <AnswerFeedback
              status={isCorrect ? 'correct' : 'incorrect'}
              title={
                isCorrect
                  ? `Well spelled! ${current.word}`
                  : `Good try! The correct spelling is ${current.word}.`
              }
              explanation={current.meaning}
              explanationHi={current.meaningHi}
              language={language}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-sky-600 px-8 text-base font-bold text-white hover:bg-sky-700"
              >
                <span>{idx + 1 >= words.length ? 'Finish Round' : 'Next Word'}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </GameBoard>
  );
};
