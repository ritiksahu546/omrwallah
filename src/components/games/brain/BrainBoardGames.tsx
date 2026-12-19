import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  GameBoard,
  GameCompletionScreen,
  GameDifficulty,
  GameProgress,
  ScoreDisplay,
  TimerDisplay,
} from '../index';
import { shuffleArray } from '../../../data/kidsGamesData';
import { saveBrainGameScore } from '../../../utils/localProgressStore';

// ---------------------------------------------------------------------------
// 1. Sliding Puzzle (3x3 / 4x4, strictly legal-move shuffle = 100% solvable)
// ---------------------------------------------------------------------------
export function generateSolvableSlidingBoard(size: number, moves = 80): number[] {
  const total = size * size;
  const board = Array.from({ length: total }, (_, i) => (i === total - 1 ? 0 : i + 1));
  let emptyIdx = total - 1;
  let lastEmpty = -1;

  for (let m = 0; m < moves; m++) {
    const r = Math.floor(emptyIdx / size);
    const c = emptyIdx % size;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push(emptyIdx - size);
    if (r < size - 1) neighbors.push(emptyIdx + size);
    if (c > 0) neighbors.push(emptyIdx - 1);
    if (c < size - 1) neighbors.push(emptyIdx + 1);

    const choices = neighbors.filter((n) => n !== lastEmpty);
    const pick = choices[Math.floor(Math.random() * choices.length)] ?? neighbors[0];
    board[emptyIdx] = board[pick];
    board[pick] = 0;
    lastEmpty = emptyIdx;
    emptyIdx = pick;
  }

  // Ensure it isn't accidentally already solved
  if (isSlidingSolved(board)) {
    const swapIdx = total - 2;
    [board[swapIdx], board[total - 1]] = [board[total - 1], board[swapIdx]];
    // Perform a legal 2-move shuffle instead of invalid parity swap
    return generateSolvableSlidingBoard(size, moves + 11);
  }
  return board;
}

export function isSlidingSolved(board: number[]): boolean {
  for (let i = 0; i < board.length - 1; i++) {
    if (board[i] !== i + 1) return false;
  }
  return board[board.length - 1] === 0;
}

export const SlidingPuzzleGame: React.FC<{
  difficulty: GameDifficulty;
  onChooseAnother: () => void;
  onBackToHub: () => void;
  onScoreSaved?: () => void;
}> = ({ difficulty, onChooseAnother, onBackToHub, onScoreSaved }) => {
  const size = difficulty === 'hard' ? 4 : 3;
  const shuffleSteps = difficulty === 'easy' ? 28 : difficulty === 'medium' ? 80 : 140;

  const [tiles, setTiles] = useState<number[]>(() =>
    generateSolvableSlidingBoard(size, shuffleSteps)
  );
  const [moves, setMoves] = useState(0);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    setTiles(generateSolvableSlidingBoard(size, shuffleSteps));
    setMoves(0);
    setElapsed(0);
    setSolved(false);
  }, [size, shuffleSteps]);

  useEffect(() => {
    if (solved || !timerEnabled) return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [solved, timerEnabled]);

  const handleMove = (idx: number) => {
    if (solved) return;
    const emptyIdx = tiles.indexOf(0);
    const r = Math.floor(idx / size);
    const c = idx % size;
    const er = Math.floor(emptyIdx / size);
    const ec = emptyIdx % size;
    if (Math.abs(r - er) + Math.abs(c - ec) !== 1) return;

    const next = [...tiles];
    next[emptyIdx] = next[idx];
    next[idx] = 0;
    setTiles(next);
    const nextMoves = moves + 1;
    setMoves(nextMoves);

    if (isSlidingSolved(next)) {
      setSolved(true);
      const score = Math.max(25, Math.round(100 - Math.max(0, nextMoves - shuffleSteps / 2) * 0.6));
      saveBrainGameScore('sliding-puzzle', 'Sliding Puzzle', score, 100, difficulty);
      onScoreSaved?.();
    }
  };

  const handleRestart = () => {
    setTiles(generateSolvableSlidingBoard(size, shuffleSteps));
    setMoves(0);
    setElapsed(0);
    setSolved(false);
  };

  if (solved) {
    return (
      <GameCompletionScreen
        title={`${size}×${size} Sliding Puzzle Solved!`}
        score={size * size - 1}
        totalQuestions={size * size - 1}
        moves={moves}
        elapsedSeconds={elapsed}
        encouragement="All numbered tiles are ordered cleanly."
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <ScoreDisplay score={moves} label="Moves" variant="brain" />
          <span className="text-xs font-medium text-slate-500">
            {size}×{size} board (guaranteed solvable)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <TimerDisplay
            seconds={elapsed}
            enabled={timerEnabled}
            onToggleEnabled={() => setTimerEnabled((v) => !v)}
          />
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Shuffle
          </button>
        </div>
      </div>

      <div
        className={`mx-auto grid max-w-[380px] gap-2 rounded-2xl bg-slate-900 p-2.5 ${
          size === 4 ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {tiles.map((val, idx) =>
          val === 0 ? (
            <div
              key="empty"
              className="aspect-square rounded-xl border border-dashed border-slate-700 bg-slate-800/70"
              aria-label="Empty slot"
            />
          ) : (
            <button
              key={val}
              type="button"
              onClick={() => handleMove(idx)}
              className={`flex aspect-square items-center justify-center rounded-xl font-mono text-2xl font-extrabold tabular-nums transition-transform duration-150 active:scale-95 motion-reduce:transform-none sm:text-3xl ${
                val === idx + 1
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-900 hover:bg-indigo-50'
              }`}
            >
              {val}
            </button>
          )
        )}
      </div>

      <p className="mt-4 text-center text-xs text-slate-500">
        Target: arrange 1 to {size * size - 1} in order, leaving the bottom-right corner empty.
      </p>
    </GameBoard>
  );
};

// ---------------------------------------------------------------------------
// 2. Brain Memory Card Challenge (clean geometric symbols + race-condition lock)
// ---------------------------------------------------------------------------
const BRAIN_SYMBOLS = [
  { id: 'alpha', glyph: 'α', label: 'Alpha' },
  { id: 'beta', glyph: 'β', label: 'Beta' },
  { id: 'delta', glyph: 'Δ', label: 'Delta' },
  { id: 'sigma', glyph: 'Σ', label: 'Sigma' },
  { id: 'omega', glyph: 'Ω', label: 'Omega' },
  { id: 'pi', glyph: 'π', label: 'Pi' },
  { id: 'theta', glyph: 'θ', label: 'Theta' },
  { id: 'lambda', glyph: 'λ', label: 'Lambda' },
];

export const BrainMemoryCardGame: React.FC<{
  difficulty: GameDifficulty;
  onChooseAnother: () => void;
  onBackToHub: () => void;
  onScoreSaved?: () => void;
}> = ({ difficulty, onChooseAnother, onBackToHub, onScoreSaved }) => {
  const pairCount = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 6 : 8;
  const [roundKey, setRoundKey] = useState(0);

  const deck = useMemo(
    () =>
      shuffleArray(
        BRAIN_SYMBOLS.slice(0, pairCount).flatMap((sym, i) => [
          { uid: i * 2, pairId: sym.id, glyph: sym.glyph, label: sym.label },
          { uid: i * 2 + 1, pairId: sym.id, glyph: sym.glyph, label: sym.label },
        ])
      ),
    [pairCount, roundKey]
  );

  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);

  const lockRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const clearPending = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lockRef.current = false;
  };

  useEffect(() => () => clearPending(), []);

  useEffect(() => {
    if (finished || !timerEnabled) return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [finished, timerEnabled]);

  const handleRestart = () => {
    clearPending();
    setRoundKey((k) => k + 1);
    setFlipped([]);
    setMatched(new Set());
    setMoves(0);
    setElapsed(0);
    setFinished(false);
  };

  const handleFlip = (uid: number, pairId: string) => {
    if (lockRef.current || matched.has(pairId) || flipped.includes(uid)) return;
    const nextFlipped = [...flipped, uid];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      lockRef.current = true;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const first = deck.find((c) => c.uid === nextFlipped[0]);
      const second = deck.find((c) => c.uid === nextFlipped[1]);
      if (first && second && first.pairId === second.pairId) {
        timerRef.current = window.setTimeout(() => {
          setMatched((prev) => {
            const next = new Set(prev);
            next.add(first.pairId);
            if (next.size === pairCount) {
              setFinished(true);
              const score = Math.max(30, Math.round((pairCount / nextMoves) * 100));
              saveBrainGameScore('memory-card', 'Memory Card Challenge', score, score, difficulty);
              onScoreSaved?.();
            }
            return next;
          });
          setFlipped([]);
          lockRef.current = false;
        }, 300);
      } else {
        timerRef.current = window.setTimeout(() => {
          setFlipped([]);
          lockRef.current = false;
        }, 720);
      }
    }
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="All Pairs Matched!"
        score={pairCount}
        totalQuestions={pairCount}
        moves={moves}
        elapsedSeconds={elapsed}
        encouragement={`Matched ${pairCount} symbol pairs in ${moves} moves.`}
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  return (
    <GameBoard variant="brain">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[140px] flex-1">
          <GameProgress current={matched.size} total={pairCount} variant="brain" label="Pairs matched" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScoreDisplay score={moves} label="Moves" variant="brain" />
          <TimerDisplay
            seconds={elapsed}
            enabled={timerEnabled}
            onToggleEnabled={() => setTimerEnabled((v) => !v)}
          />
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      <div
        className={`mx-auto grid max-w-lg gap-3 ${
          pairCount === 4 ? 'grid-cols-4' : 'grid-cols-4'
        }`}
      >
        {deck.map((card) => {
          const isOpen = flipped.includes(card.uid) || matched.has(card.pairId);
          const isMatched = matched.has(card.pairId);
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleFlip(card.uid, card.pairId)}
              aria-label={isOpen ? card.label : 'Face-down card'}
              className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 transition-colors motion-reduce:transition-none ${
                isMatched
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : isOpen
                  ? 'border-indigo-400 bg-white text-indigo-900'
                  : 'border-indigo-800 bg-indigo-900 text-indigo-200 hover:bg-indigo-800'
              }`}
            >
              {isOpen ? (
                <>
                  <span className="font-display text-3xl font-extrabold">{card.glyph}</span>
                  <span className="mt-0.5 text-[11px] font-semibold opacity-75">{card.label}</span>
                </>
              ) : (
                <span className="font-mono text-lg font-bold" aria-hidden="true">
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
