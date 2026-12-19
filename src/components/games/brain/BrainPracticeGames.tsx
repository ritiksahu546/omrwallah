import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Shuffle, X } from 'lucide-react';
import {
  AnswerFeedback,
  GameBoard,
  GameCompletionScreen,
  GameDifficulty,
  GameProgress,
  HintButton,
  ReviewItem,
  ScoreDisplay,
  TimerDisplay,
} from '../index';
import {
  LOGICAL_REASONING_BANK,
  NUMBER_SERIES_BANK,
  ODD_ONE_OUT_BANK,
  PATTERN_QUESTIONS,
  WORD_SCRAMBLE_BANK,
} from '../../../data/brainGamesData';
import { shuffleArray } from '../../../data/kidsGamesData';
import { saveBrainGameScore } from '../../../utils/localProgressStore';

interface QuizProps {
  difficulty: GameDifficulty;
  onChooseAnother: () => void;
  onBackToHub: () => void;
  onScoreSaved?: () => void;
}

// ---------------------------------------------------------------------------
// 1. Number Series
// ---------------------------------------------------------------------------
export const NumberSeriesGame: React.FC<QuizProps> = ({
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const [roundKey, setRoundKey] = useState(0);
  const questions = useMemo(() => {
    const filtered = NUMBER_SERIES_BANK.filter((q) => q.difficulty === difficulty);
    return shuffleArray(filtered.length >= 4 ? filtered : NUMBER_SERIES_BANK).slice(0, 5);
  }, [difficulty, roundKey]);

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [finished, setFinished] = useState(false);

  const curr = questions[idx];

  const restart = () => {
    setRoundKey((k) => k + 1);
    setIdx(0);
    setPicked(null);
    setScore(0);
    setReview([]);
    setFinished(false);
  };

  const choose = (opt: number) => {
    if (picked !== null) return;
    setPicked(opt);
    const right = opt === curr.answer;
    if (right) setScore((s) => s + 1);
    setReview((p) => [
      ...p,
      {
        prompt: curr.sequence.map((n) => (n === null ? '?' : n)).join(', '),
        userAnswer: String(opt),
        correctAnswer: String(curr.answer),
        isCorrect: right,
        explanation: curr.rule,
      },
    ]);
  };

  const next = () => {
    if (idx + 1 >= questions.length) {
      setFinished(true);
      const pct = Math.round((score / questions.length) * 100);
      saveBrainGameScore('number-series', 'Number Series', score * 20, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Number Series Complete"
        score={score}
        totalQuestions={questions.length}
        encouragement="Review each series rule below to spot patterns even faster."
        reviewItems={review}
        onPlayAgain={restart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[160px] flex-1">
          <GameProgress current={idx + (picked !== null ? 1 : 0)} total={questions.length} variant="brain" />
        </div>
        <ScoreDisplay score={score} total={questions.length} variant="brain" />
      </div>

      <p className="text-center text-sm font-semibold text-slate-700">
        Find the missing term in this sequence:
      </p>

      <div className="my-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        {curr.sequence.map((val, i) => (
          <div
            key={i}
            className={`flex h-16 min-w-[64px] items-center justify-center rounded-2xl border-2 px-3 font-mono text-2xl font-extrabold tabular-nums ${
              val === null
                ? picked !== null
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                  : 'border-dashed border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-900'
            }`}
          >
            {val === null ? (picked !== null ? curr.answer : '?') : val}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {curr.options.map((opt) => {
          let cls = 'border-slate-200 bg-white text-slate-900 hover:border-indigo-400 hover:bg-indigo-50';
          if (picked !== null) {
            if (opt === curr.answer) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
            else if (opt === picked) cls = 'border-rose-400 bg-rose-50 text-rose-950';
            else cls = 'border-slate-200 bg-slate-50 text-slate-400';
          }
          return (
            <button
              key={opt}
              type="button"
              disabled={picked !== null}
              onClick={() => choose(opt)}
              className={`min-h-[56px] rounded-2xl border-2 font-mono text-xl font-bold tabular-nums transition-colors ${cls}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="mt-5 space-y-3">
          <AnswerFeedback
            status={picked === curr.answer ? 'correct' : 'incorrect'}
            title={picked === curr.answer ? 'Correct!' : `Answer: ${curr.answer}`}
            explanation={curr.rule}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={next}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-bold text-white hover:bg-indigo-800"
            >
              {idx + 1 >= questions.length ? 'Finish Round' : 'Next Series'}{' '}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 2. Mental Maths & Quick Calculation Sprint
// ---------------------------------------------------------------------------
interface ArithItem {
  prompt: string;
  answer: number;
  options: number[];
}

function makeArithItem(difficulty: GameDifficulty): ArithItem {
  const ops = difficulty === 'easy' ? ['+', '−'] : difficulty === 'medium' ? ['+', '−', '×'] : ['+', '−', '×', '÷'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a = 0;
  let b = 0;
  let answer = 0;
  if (op === '+') {
    const cap = difficulty === 'easy' ? 25 : difficulty === 'medium' ? 60 : 120;
    a = 6 + Math.floor(Math.random() * cap);
    b = 4 + Math.floor(Math.random() * cap);
    answer = a + b;
  } else if (op === '−') {
    const cap = difficulty === 'easy' ? 30 : difficulty === 'medium' ? 80 : 140;
    a = 15 + Math.floor(Math.random() * cap);
    b = 3 + Math.floor(Math.random() * Math.min(a - 2, cap / 2));
    answer = a - b;
  } else if (op === '×') {
    a = 3 + Math.floor(Math.random() * (difficulty === 'hard' ? 14 : 9));
    b = 2 + Math.floor(Math.random() * (difficulty === 'hard' ? 12 : 9));
    answer = a * b;
  } else {
    b = 2 + Math.floor(Math.random() * 10);
    answer = 3 + Math.floor(Math.random() * 14);
    a = b * answer;
  }
  const set = new Set<number>([answer]);
  while (set.size < 4) {
    const d = Math.floor(Math.random() * 14) - 7;
    if (d !== 0 && answer + d >= 0) set.add(answer + d);
  }
  return {
    prompt: `${a} ${op} ${b} = ?`,
    answer,
    options: shuffleArray(Array.from(set)),
  };
}

export const MentalAndQuickMathGame: React.FC<QuizProps & { mode: 'mental-maths' | 'quick-calc' }> = ({
  mode,
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const isSprint = mode === 'quick-calc';
  const TOTAL = 10;
  const SPRINT_DURATION = difficulty === 'easy' ? 60 : difficulty === 'medium' ? 45 : 35;

  const [roundKey, setRoundKey] = useState(0);
  const [idx, setIdx] = useState(0);
  const [currentItem, setCurrentItem] = useState<ArithItem>(() => makeArithItem(difficulty));
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [attempted, setAttempted] = useState(0);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [timeLeft, setTimeLeft] = useState(SPRINT_DURATION);
  const [sprintStarted, setSprintStarted] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setIdx(0);
    setCurrentItem(makeArithItem(difficulty));
    setPicked(null);
    setScore(0);
    setAttempted(0);
    setReview([]);
    setTimeLeft(SPRINT_DURATION);
    setSprintStarted(false);
    setFinished(false);
  }, [difficulty, SPRINT_DURATION, roundKey]);

  useEffect(() => {
    if (!isSprint || !sprintStarted || finished) return;
    if (timeLeft <= 0) {
      setFinished(true);
      const pct = attempted > 0 ? Math.round((score / attempted) * 100) : 0;
      saveBrainGameScore('quick-calc', 'Quick Calculation Sprint', score * 10, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    const id = window.setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearInterval(id);
  }, [isSprint, sprintStarted, finished, timeLeft, attempted, score, difficulty, onScoreSaved]);

  const choose = (opt: number) => {
    if (finished || (!isSprint && picked !== null)) return;
    if (isSprint && !sprintStarted) {
      setSprintStarted(true);
    }
    const right = opt === currentItem.answer;
    const nextScore = right ? score + 1 : score;
    const nextAttempted = attempted + 1;
    setScore(nextScore);
    setAttempted(nextAttempted);
    setReview((p) => [
      ...p,
      {
        prompt: currentItem.prompt,
        userAnswer: String(opt),
        correctAnswer: String(currentItem.answer),
        isCorrect: right,
      },
    ]);

    if (isSprint) {
      setCurrentItem(makeArithItem(difficulty));
    } else {
      setPicked(opt);
    }
  };

  const nextMental = () => {
    if (idx + 1 >= TOTAL) {
      setFinished(true);
      const pct = Math.round((score / TOTAL) * 100);
      saveBrainGameScore('mental-maths', 'Mental Maths', score * 10, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
    setCurrentItem(makeArithItem(difficulty));
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title={isSprint ? 'Sprint Complete' : 'Mental Maths Complete'}
        score={score}
        totalQuestions={isSprint ? Math.max(1, attempted) : TOTAL}
        encouragement="Review any missed items below to build steady calculation accuracy."
        reviewItems={review}
        onPlayAgain={() => setRoundKey((k) => k + 1)}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-3 sm:mb-5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        {!isSprint ? (
          <div className="min-w-[160px] flex-1">
            <GameProgress current={idx + (picked !== null ? 1 : 0)} total={TOTAL} variant="brain" />
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <TimerDisplay seconds={timeLeft} isCountdown isLow={sprintStarted && timeLeft <= 10} label="Time Left:" />
            {!sprintStarted && (
              <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-lg">
                Ready
              </span>
            )}
          </div>
        )}
        <ScoreDisplay
          score={score}
          total={isSprint ? attempted : TOTAL}
          variant="brain"
          label={isSprint ? 'Correct' : 'Score'}
        />
      </div>

      {isSprint && !sprintStarted ? (
        <div className="my-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-6 sm:p-8 text-center space-y-3">
          <p className="text-base sm:text-lg font-extrabold text-slate-900">
            {`Quick Calculation Sprint (${SPRINT_DURATION}s)`}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            The countdown will NOT start until you click Start Sprint below.
          </p>
          <button
            type="button"
            onClick={() => setSprintStarted(true)}
            className="min-h-[46px] px-7 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            Start Sprint
          </button>
        </div>
      ) : (
        <>
          <div className="my-4 sm:my-6 rounded-2xl border border-indigo-100 bg-indigo-50/50 py-6 sm:py-10 text-center">
            <p className="font-mono text-3xl font-extrabold tabular-nums text-slate-900 sm:text-5xl">
              {currentItem.prompt}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-4">
            {currentItem.options.map((opt) => {
              let cls = 'border-slate-200 bg-white text-slate-900 hover:border-indigo-400 hover:bg-indigo-50';
              if (!isSprint && picked !== null) {
                if (opt === currentItem.answer) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                else if (opt === picked) cls = 'border-rose-400 bg-rose-50 text-rose-950';
                else cls = 'border-slate-200 bg-slate-50 text-slate-400';
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={!isSprint && picked !== null}
                  onClick={() => choose(opt)}
                  className={`min-h-[54px] sm:min-h-[60px] rounded-2xl border-2 font-mono text-xl sm:text-2xl font-bold tabular-nums transition-colors cursor-pointer ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </>
      )}

      {!isSprint && picked !== null && (
        <div className="mt-5 space-y-3">
          <AnswerFeedback
            status={picked === currentItem.answer ? 'correct' : 'incorrect'}
            title={
              picked === currentItem.answer
                ? 'Correct calculation!'
                : `Correct answer: ${currentItem.answer}`
            }
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={nextMental}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-bold text-white hover:bg-indigo-800"
            >
              {idx + 1 >= TOTAL ? 'Finish Round' : 'Next Question'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 3. Word Scramble (Interactive tiles, shuffle, remove, hint, meaning)
// ---------------------------------------------------------------------------
export const WordScrambleGame: React.FC<QuizProps> = ({
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const [roundKey, setRoundKey] = useState(0);
  const words = useMemo(() => {
    const filtered = WORD_SCRAMBLE_BANK.filter((w) => w.difficulty === difficulty);
    return shuffleArray(filtered.length >= 4 ? filtered : WORD_SCRAMBLE_BANK).slice(0, 5);
  }, [difficulty, roundKey]);

  const [idx, setIdx] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [score, setScore] = useState(0);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [finished, setFinished] = useState(false);

  const curr = words[idx];
  const tiles = useMemo(
    () => shuffleArray(curr.word.split('').map((ch, i) => ({ ch, id: i }))),
    [curr, shuffleSeed]
  );

  const built = picked.map((ti) => tiles[ti]?.ch || '').join('');
  const isCorrect = built === curr.word;

  const checkWord = () => {
    if (picked.length !== curr.word.length || checked) return;
    setChecked(true);
    const right = built === curr.word;
    if (right) setScore((s) => s + 1);
    setReview((p) => [
      ...p,
      {
        prompt: curr.meaning,
        userAnswer: built,
        correctAnswer: curr.word,
        isCorrect: right,
      },
    ]);
  };

  const next = () => {
    if (idx + 1 >= words.length) {
      setFinished(true);
      const pct = Math.round((score / words.length) * 100);
      saveBrainGameScore('word-scramble', 'Word Scramble', score * 20, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    setIdx((i) => i + 1);
    setPicked([]);
    setChecked(false);
    setHintOpen(false);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Word Scramble Complete"
        score={score}
        totalQuestions={words.length}
        encouragement="Strong vocabulary comes from steady word practice."
        reviewItems={review}
        onPlayAgain={() => {
          setRoundKey((k) => k + 1);
          setIdx(0);
          setPicked([]);
          setChecked(false);
          setHintOpen(false);
          setScore(0);
          setReview([]);
          setFinished(false);
        }}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[160px] flex-1">
          <GameProgress current={idx + (checked ? 1 : 0)} total={words.length} variant="brain" />
        </div>
        <ScoreDisplay score={score} total={words.length} variant="brain" />
      </div>

      <p className="text-center text-sm font-semibold text-slate-700">
        Meaning: <span className="text-slate-900">{curr.meaning}</span>
      </p>

      <div className="my-5 flex flex-wrap items-center justify-center gap-2">
        {Array.from({ length: curr.word.length }).map((_, slotIdx) => {
          const ti = picked[slotIdx];
          const ch = ti !== undefined ? tiles[ti]?.ch : '';
          return (
            <button
              key={slotIdx}
              type="button"
              disabled={!ch || checked}
              onClick={() => setPicked((p) => p.filter((__, i) => i !== slotIdx))}
              className={`flex h-12 w-11 items-center justify-center rounded-xl border-2 font-mono text-xl font-bold sm:h-14 sm:w-12 ${
                checked
                  ? isCorrect
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-rose-400 bg-rose-50 text-rose-900'
                  : ch
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                  : 'border-dashed border-slate-300 bg-white'
              }`}
            >
              {ch || '_'}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {tiles.map((t, ti) => {
          const used = picked.includes(ti);
          return (
            <button
              key={t.id}
              type="button"
              disabled={used || checked}
              onClick={() => setPicked((p) => [...p, ti])}
              className={`flex h-12 w-11 items-center justify-center rounded-xl border-2 font-mono text-xl font-bold sm:h-14 sm:w-12 ${
                used
                  ? 'border-slate-200 bg-slate-100 text-slate-300'
                  : 'border-slate-300 bg-white text-slate-900 hover:border-indigo-500 hover:bg-indigo-50'
              }`}
            >
              {t.ch}
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {!checked ? (
          <>
            <button
              type="button"
              onClick={() => {
                setPicked([]);
                setShuffleSeed((s) => s + 1);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Shuffle className="h-3.5 w-3.5" /> Shuffle
            </button>
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => setPicked([])}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
            <HintButton
              hintText={curr.hint}
              revealed={hintOpen}
              onReveal={() => setHintOpen(true)}
              variant="brain"
            />
            <button
              type="button"
              disabled={picked.length !== curr.word.length}
              onClick={checkWord}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-indigo-700 px-5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-40"
            >
              Submit Word
            </button>
          </>
        ) : (
          <div className="w-full space-y-3">
            <AnswerFeedback
              status={isCorrect ? 'correct' : 'incorrect'}
              title={isCorrect ? `Correct! ${curr.word}` : `Target word: ${curr.word}`}
              explanation={curr.meaning}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={next}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-bold text-white hover:bg-indigo-800"
              >
                {idx + 1 >= words.length ? 'Finish Round' : 'Next Word'} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 4. Logical Reasoning (with crisp inline SVG diagrams)
// ---------------------------------------------------------------------------
const ReasoningDiagram: React.FC<{ type: 'compass' | 'venn' | 'seating' }> = ({ type }) => {
  if (type === 'compass') {
    return (
      <svg viewBox="0 0 220 130" className="mx-auto h-32 w-auto" aria-label="Right triangle path 4 km North then 3 km East">
        <line x1="50" y1="100" x2="50" y2="25" stroke="#4338CA" strokeWidth="3.5" />
        <line x1="50" y1="25" x2="155" y2="25" stroke="#0284C7" strokeWidth="3.5" />
        <line x1="50" y1="100" x2="155" y2="25" stroke="#10B981" strokeWidth="2.5" strokeDasharray="6 4" />
        <circle cx="50" cy="100" r="5" fill="#1E1B4B" />
        <circle cx="155" cy="25" r="5" fill="#10B981" />
        <text x="16" y="66" fontSize="12" fontWeight="700" fill="#4338CA">4 km</text>
        <text x="86" y="18" fontSize="12" fontWeight="700" fill="#0284C7">3 km East</text>
        <text x="110" y="76" fontSize="12" fontWeight="700" fill="#047857">? km</text>
      </svg>
    );
  }
  if (type === 'venn') {
    return (
      <svg viewBox="0 0 260 120" className="mx-auto h-28 w-auto" aria-label="Venn diagram of Pens inside Books overlapping Bags">
        <circle cx="105" cy="60" r="46" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2.5" />
        <circle cx="88" cy="60" r="22" fill="#C7D2FE" stroke="#312E81" strokeWidth="2" />
        <circle cx="165" cy="60" r="38" fill="#BAE6FD" fillOpacity="0.6" stroke="#0284C7" strokeWidth="2.5" />
        <text x="88" y="64" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1E1B4B">Pens</text>
        <text x="118" y="34" textAnchor="middle" fontSize="10" fontWeight="700" fill="#312E81">Books</text>
        <text x="172" y="64" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0C4A6E">Bags</text>
      </svg>
    );
  }
  return (
    <div className="mx-auto flex max-w-xs items-center justify-center gap-2 py-2">
      {['?', '?', '?', '?', '?'].map((s, i) => (
        <div key={i} className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-dashed border-indigo-300 bg-white font-mono text-xs font-bold text-slate-500">
          {i + 1}
        </div>
      ))}
    </div>
  );
};

export const LogicalReasoningGame: React.FC<QuizProps> = ({
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [finished, setFinished] = useState(false);

  const curr = LOGICAL_REASONING_BANK[idx];

  const choose = (optIdx: number) => {
    if (picked !== null) return;
    setPicked(optIdx);
    const right = optIdx === curr.answer;
    if (right) setScore((s) => s + 1);
    setReview((p) => [
      ...p,
      {
        prompt: curr.prompt,
        userAnswer: curr.options[optIdx],
        correctAnswer: curr.options[curr.answer],
        isCorrect: right,
        explanation: curr.explanation,
      },
    ]);
  };

  const next = () => {
    if (idx + 1 >= LOGICAL_REASONING_BANK.length) {
      setFinished(true);
      const pct = Math.round((score / LOGICAL_REASONING_BANK.length) * 100);
      saveBrainGameScore('logical-reasoning', 'Logical Reasoning', score * 15, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Reasoning Set Complete"
        score={score}
        totalQuestions={LOGICAL_REASONING_BANK.length}
        encouragement="Check each explanation carefully to strengthen exam reasoning habits."
        reviewItems={review}
        onPlayAgain={() => {
          setIdx(0);
          setPicked(null);
          setScore(0);
          setReview([]);
          setFinished(false);
        }}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[160px] flex-1">
          <GameProgress current={idx + (picked !== null ? 1 : 0)} total={LOGICAL_REASONING_BANK.length} variant="brain" />
        </div>
        <ScoreDisplay score={score} total={LOGICAL_REASONING_BANK.length} variant="brain" />
      </div>

      <p className="text-base font-semibold leading-relaxed text-slate-900">{curr.prompt}</p>
      {curr.diagram && (
        <div className="my-4 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <ReasoningDiagram type={curr.diagram} />
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {curr.options.map((opt, optIdx) => {
          let cls = 'border-slate-200 bg-white text-slate-900 hover:border-indigo-400 hover:bg-indigo-50';
          if (picked !== null) {
            if (optIdx === curr.answer) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
            else if (optIdx === picked) cls = 'border-rose-400 bg-rose-50 text-rose-950';
            else cls = 'border-slate-200 bg-slate-50 text-slate-400';
          }
          return (
            <button
              key={opt}
              type="button"
              disabled={picked !== null}
              onClick={() => choose(optIdx)}
              className={`min-h-[50px] rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition-colors ${cls}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="mt-5 space-y-3">
          <AnswerFeedback
            status={picked === curr.answer ? 'correct' : 'incorrect'}
            title={picked === curr.answer ? 'Valid deduction!' : `Correct: ${curr.options[curr.answer]}`}
            explanation={curr.explanation}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={next}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-bold text-white hover:bg-indigo-800"
            >
              {idx + 1 >= LOGICAL_REASONING_BANK.length ? 'Finish Set' : 'Next Question'}{' '}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 5. Pattern Recognition (3x3 SVG Matrix) & Odd One Out
// ---------------------------------------------------------------------------
const MiniShape: React.FC<{ shape: 'circle' | 'triangle' | 'square' | 'diamond'; size?: number }> = ({
  shape,
  size = 44,
}) => (
  <svg viewBox="0 0 60 60" width={size} height={size} aria-label={shape}>
    {shape === 'circle' && <circle cx="30" cy="30" r="20" fill="#4338CA" />}
    {shape === 'triangle' && <polygon points="30,10 52,48 8,48" fill="#0284C7" />}
    {shape === 'square' && <rect x="12" y="12" width="36" height="36" rx="6" fill="#7C3AED" />}
    {shape === 'diamond' && <polygon points="30,8 52,30 30,52 8,30" fill="#0D9488" />}
  </svg>
);

export const PatternRecognitionGame: React.FC<QuizProps> = ({
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const curr = PATTERN_QUESTIONS[idx];
  const choices: Array<'circle' | 'triangle' | 'square' | 'diamond'> = [
    'circle',
    'triangle',
    'square',
    'diamond',
  ];

  const choose = (shape: string) => {
    if (picked !== null) return;
    setPicked(shape);
    if (shape === curr.answer) setScore((s) => s + 1);
  };

  const next = () => {
    if (idx + 1 >= PATTERN_QUESTIONS.length) {
      setFinished(true);
      const pct = Math.round((score / PATTERN_QUESTIONS.length) * 100);
      saveBrainGameScore('pattern-recognition', 'Pattern Recognition', score * 30, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Pattern Matrix Complete"
        score={score}
        totalQuestions={PATTERN_QUESTIONS.length}
        encouragement="Great attention to row and column symmetry."
        onPlayAgain={() => {
          setIdx(0);
          setPicked(null);
          setScore(0);
          setFinished(false);
        }}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-[160px] flex-1">
          <GameProgress current={idx + (picked ? 1 : 0)} total={PATTERN_QUESTIONS.length} variant="brain" />
        </div>
        <ScoreDisplay score={score} total={PATTERN_QUESTIONS.length} variant="brain" />
      </div>

      <p className="text-center text-sm font-semibold text-slate-800">{curr.label}</p>

      <div className="mx-auto my-6 grid max-w-[300px] grid-cols-3 gap-2.5">
        {curr.cells.map((cell, ci) => (
          <div
            key={ci}
            className={`flex aspect-square items-center justify-center rounded-2xl border-2 ${
              cell === null
                ? 'border-dashed border-indigo-500 bg-indigo-50'
                : 'border-slate-200 bg-white'
            }`}
          >
            {cell ? (
              <MiniShape shape={cell} />
            ) : picked ? (
              <MiniShape shape={curr.answer} />
            ) : (
              <span className="font-mono text-3xl font-extrabold text-indigo-700">?</span>
            )}
          </div>
        ))}
      </div>

      <div className="mx-auto grid max-w-md grid-cols-4 gap-2.5">
        {choices.map((c) => (
          <button
            key={c}
            type="button"
            disabled={picked !== null}
            onClick={() => choose(c)}
            className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-2 p-2.5 capitalize text-xs font-bold ${
              picked !== null && c === curr.answer
                ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                : picked === c
                ? 'border-rose-400 bg-rose-50 text-rose-900'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:bg-indigo-50'
            }`}
          >
            <MiniShape shape={c} size={36} />
            <span>{c}</span>
          </button>
        ))}
      </div>

      {picked !== null && (
        <div className="mt-5 space-y-3">
          <AnswerFeedback
            status={picked === curr.answer ? 'correct' : 'incorrect'}
            title={picked === curr.answer ? 'Exact match!' : `Correct shape: ${curr.answer}`}
            explanation={curr.explanation}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={next}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-bold text-white hover:bg-indigo-800"
            >
              {idx + 1 >= PATTERN_QUESTIONS.length ? 'Finish' : 'Next Matrix'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </GameBoard>
  );
};

export const OddOneOutGame: React.FC<QuizProps> = ({
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [finished, setFinished] = useState(false);

  const curr = ODD_ONE_OUT_BANK[idx];

  const choose = (optIdx: number) => {
    if (picked !== null) return;
    setPicked(optIdx);
    const right = optIdx === curr.answer;
    if (right) setScore((s) => s + 1);
    setReview((p) => [
      ...p,
      {
        prompt: `${curr.prompt} (${curr.items.join(', ')})`,
        userAnswer: curr.items[optIdx],
        correctAnswer: curr.items[curr.answer],
        isCorrect: right,
        explanation: curr.explanation,
      },
    ]);
  };

  const next = () => {
    if (idx + 1 >= ODD_ONE_OUT_BANK.length) {
      setFinished(true);
      const pct = Math.round((score / ODD_ONE_OUT_BANK.length) * 100);
      saveBrainGameScore('odd-one-out', 'Odd One Out', score * 15, pct, difficulty);
      onScoreSaved?.();
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Odd One Out Complete"
        score={score}
        totalQuestions={ODD_ONE_OUT_BANK.length}
        encouragement="Look at the rule explanations to sharpen classification accuracy."
        reviewItems={review}
        onPlayAgain={() => {
          setIdx(0);
          setPicked(null);
          setScore(0);
          setReview([]);
          setFinished(false);
        }}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[160px] flex-1">
          <GameProgress current={idx + (picked !== null ? 1 : 0)} total={ODD_ONE_OUT_BANK.length} variant="brain" />
        </div>
        <div className="flex items-center gap-2">
          <ScoreDisplay score={score} total={ODD_ONE_OUT_BANK.length} variant="brain" />
          <button
            type="button"
            onClick={() => {
              setIdx(0);
              setPicked(null);
              setScore(0);
              setReview([]);
            }}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <h2 className="mb-5 text-center font-display text-xl font-bold text-slate-900">
        {curr.prompt}
      </h2>

      <div className="grid grid-cols-2 gap-3.5">
        {curr.items.map((item, i) => {
          let cls = 'border-slate-200 bg-white text-slate-900 hover:border-indigo-400 hover:bg-indigo-50';
          if (picked !== null) {
            if (i === curr.answer) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950';
            else if (i === picked) cls = 'border-rose-400 bg-rose-50 text-rose-950';
            else cls = 'border-slate-200 bg-slate-50 text-slate-400';
          }
          return (
            <button
              key={item}
              type="button"
              disabled={picked !== null}
              onClick={() => choose(i)}
              className={`min-h-[76px] rounded-2xl border-2 px-4 py-4 font-display text-xl font-bold transition-colors ${cls}`}
            >
              {item}
            </button>
          );
        })}
      </div>

      {picked !== null && (
        <div className="mt-5 space-y-3">
          <AnswerFeedback
            status={picked === curr.answer ? 'correct' : 'incorrect'}
            title={picked === curr.answer ? 'Spot on!' : `Odd item: ${curr.items[curr.answer]}`}
            explanation={curr.explanation}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={next}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-700 px-6 text-sm font-bold text-white hover:bg-indigo-800"
            >
              {idx + 1 >= ODD_ONE_OUT_BANK.length ? 'Finish' : 'Next Group'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </GameBoard>
  );
};
