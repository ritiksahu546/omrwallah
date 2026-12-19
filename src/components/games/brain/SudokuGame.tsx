import React, { useEffect, useMemo, useState } from 'react';
import { Undo2, Eraser, Pencil, Lightbulb, RotateCcw, PlusCircle, CheckCircle2 } from 'lucide-react';
import {
  GameBoard,
  GameCompletionScreen,
  GameDifficulty,
  TimerDisplay,
} from '../index';
import {
  SudokuBoard,
  SudokuPuzzle,
  generateUniqueSudoku,
  isValidCompleteSolution,
} from '../../../utils/sudokuEngine';
import { saveBrainGameScore } from '../../../utils/localProgressStore';

interface HistoryEntry {
  board: SudokuBoard;
  notes: Record<number, number[]>;
}

export interface SudokuGameProps {
  difficulty: GameDifficulty;
  onChooseAnother: () => void;
  onBackToHub: () => void;
  onScoreSaved?: () => void;
}

export const SudokuGame: React.FC<SudokuGameProps> = ({
  difficulty,
  onChooseAnother,
  onBackToHub,
  onScoreSaved,
}) => {
  const [puzzleData, setPuzzleData] = useState<SudokuPuzzle>(() =>
    generateUniqueSudoku(difficulty)
  );
  const [board, setBoard] = useState<SudokuBoard>(() => [...puzzleData.puzzle]);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Regenerate when difficulty changes
  useEffect(() => {
    const fresh = generateUniqueSudoku(difficulty);
    setPuzzleData(fresh);
    setBoard([...fresh.puzzle]);
    setNotes({});
    setHistory([]);
    setSelected(null);
    setHintsUsed(0);
    setElapsed(0);
    setCompleted(false);
    setStatusMessage(null);
  }, [difficulty]);

  useEffect(() => {
    if (completed || !timerEnabled) return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [completed, timerEnabled]);

  const fixedSet = useMemo(() => {
    const s = new Set<number>();
    puzzleData.puzzle.forEach((v, i) => {
      if (v !== 0) s.add(i);
    });
    return s;
  }, [puzzleData.puzzle]);

  // Conflict map (duplicate digits in same row/col/3x3 box)
  const conflictSet = useMemo(() => {
    const conflicts = new Set<number>();
    for (let i = 0; i < 81; i++) {
      const v = board[i];
      if (v === 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const br = Math.floor(r / 3) * 3;
      const bc = Math.floor(c / 3) * 3;
      for (let k = 0; k < 9; k++) {
        const ri = r * 9 + k;
        if (ri !== i && board[ri] === v) conflicts.add(i);
        const ci = k * 9 + c;
        if (ci !== i && board[ci] === v) conflicts.add(i);
        const bi = (br + Math.floor(k / 3)) * 9 + (bc + (k % 3));
        if (bi !== i && board[bi] === v) conflicts.add(i);
      }
    }
    return conflicts;
  }, [board]);

  const filledCount = useMemo(() => board.filter((v) => v !== 0).length, [board]);

  const pushHistory = () => {
    setHistory((prev) => [...prev.slice(-39), { board: [...board], notes: { ...notes } }]);
  };

  const applyDigit = (digit: number) => {
    if (selected === null || completed) return;
    if (fixedSet.has(selected)) return;

    if (notesMode) {
      pushHistory();
      setNotes((prev) => {
        const existing = new Set<number>(prev[selected] || []);
        if (existing.has(digit)) existing.delete(digit);
        else existing.add(digit);
        return { ...prev, [selected]: Array.from(existing).sort((a, b) => a - b) };
      });
      return;
    }

    pushHistory();
    const nextBoard = [...board];
    nextBoard[selected] = digit;
    setBoard(nextBoard);
    setNotes((prev) => {
      const copy = { ...prev };
      delete copy[selected];
      return copy;
    });
    setStatusMessage(null);

    if (nextBoard.every((v) => v !== 0)) {
      if (isValidCompleteSolution(nextBoard)) {
        setCompleted(true);
        const score = Math.max(40, 100 - hintsUsed * 10);
        saveBrainGameScore('sudoku', 'Sudoku 9×9', score, score, difficulty);
        onScoreSaved?.();
      } else {
        setStatusMessage('The board is full, but at least one row, column, or box has a duplicate.');
      }
    }
  };

  const handleClear = () => {
    if (selected === null || fixedSet.has(selected) || completed) return;
    pushHistory();
    const next = [...board];
    next[selected] = 0;
    setBoard(next);
    setNotes((prev) => {
      const copy = { ...prev };
      delete copy[selected];
      return copy;
    });
  };

  const handleUndo = () => {
    if (history.length === 0 || completed) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prev.board);
    setNotes(prev.notes);
    setStatusMessage(null);
  };

  const handleHint = () => {
    if (completed) return;
    let targetIdx = selected;
    if (targetIdx === null || fixedSet.has(targetIdx) || board[targetIdx] === puzzleData.solution[targetIdx]) {
      targetIdx = board.findIndex((v, i) => v !== puzzleData.solution[i]);
    }
    if (targetIdx === -1) return;
    pushHistory();
    const next = [...board];
    next[targetIdx] = puzzleData.solution[targetIdx];
    setBoard(next);
    setSelected(targetIdx);
    setHintsUsed((h) => h + 1);
    setStatusMessage(`Filled cell R${Math.floor(targetIdx / 9) + 1}C${(targetIdx % 9) + 1} using the verified unique solution.`);
    if (next.every((v) => v !== 0) && isValidCompleteSolution(next)) {
      setCompleted(true);
      const score = Math.max(40, 100 - (hintsUsed + 1) * 10);
      saveBrainGameScore('sudoku', 'Sudoku 9×9', score, score, difficulty);
      onScoreSaved?.();
    }
  };

  const handleRestartSame = () => {
    setBoard([...puzzleData.puzzle]);
    setNotes({});
    setHistory([]);
    setSelected(null);
    setHintsUsed(0);
    setElapsed(0);
    setCompleted(false);
    setStatusMessage(null);
  };

  const handleNewPuzzle = () => {
    const fresh = generateUniqueSudoku(difficulty);
    setPuzzleData(fresh);
    setBoard([...fresh.puzzle]);
    setNotes({});
    setHistory([]);
    setSelected(null);
    setHintsUsed(0);
    setElapsed(0);
    setCompleted(false);
    setStatusMessage(null);
  };

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (completed) return;
      if (e.key >= '1' && e.key <= '9') {
        applyDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        handleClear();
      } else if (selected !== null) {
        if (e.key === 'ArrowUp' && selected >= 9) setSelected(selected - 9);
        else if (e.key === 'ArrowDown' && selected < 72) setSelected(selected + 9);
        else if (e.key === 'ArrowLeft' && selected % 9 > 0) setSelected(selected - 1);
        else if (e.key === 'ArrowRight' && selected % 9 < 8) setSelected(selected + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (completed) {
    return (
      <GameCompletionScreen
        title="Sudoku Solved!"
        subtitle={`${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} puzzle · Unique solution verified`}
        score={81 - puzzleData.clues}
        totalQuestions={81 - puzzleData.clues}
        elapsedSeconds={elapsed}
        encouragement="Every row, column, and 3×3 box contains digits 1–9 with zero conflicts."
        bestScoreNote={hintsUsed > 0 ? `Completed using ${hintsUsed} hint(s)` : 'Solved cleanly with 0 hints'}
        onPlayAgain={handleNewPuzzle}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="brain"
      />
    );
  }

  const selRow = selected !== null ? Math.floor(selected / 9) : -1;
  const selCol = selected !== null ? selected % 9 : -1;
  const selBox = selected !== null ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;
  const selDigit = selected !== null ? board[selected] : 0;

  return (
    <GameBoard variant="brain">
      {/* Top Info Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 text-xs font-semibold text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono tabular-nums text-slate-800">
            Filled: {filledCount}/81
          </span>
          <span>Clues: {puzzleData.clues}</span>
          {conflictSet.size > 0 && (
            <span className="font-bold text-rose-700">
              {conflictSet.size} duplicate{conflictSet.size === 1 ? '' : 's'} highlighted
            </span>
          )}
        </div>
        <TimerDisplay
          seconds={elapsed}
          enabled={timerEnabled}
          onToggleEnabled={() => setTimerEnabled((v) => !v)}
        />
      </div>

      {/* Crisp 9x9 Grid */}
      <div
        className="mx-auto grid w-full max-w-[468px] grid-cols-9 overflow-hidden rounded-xl border-2 border-slate-800 bg-white select-none"
        role="grid"
        aria-label="9 by 9 Sudoku board"
      >
        {board.map((val, idx) => {
          const r = Math.floor(idx / 9);
          const c = idx % 9;
          const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
          const isFixed = fixedSet.has(idx);
          const isSelected = selected === idx;
          const isRelated =
            selected !== null && (r === selRow || c === selCol || b === selBox);
          const isSameVal = selDigit !== 0 && val === selDigit && !isSelected;
          const isConflict = conflictSet.has(idx);
          const cellNotes = notes[idx] || [];

          const borderR = c === 2 || c === 5 ? 'border-r-2 border-r-slate-800' : c < 8 ? 'border-r border-r-slate-200' : '';
          const borderB = r === 2 || r === 5 ? 'border-b-2 border-b-slate-800' : r < 8 ? 'border-b border-b-slate-200' : '';

          let bg = 'bg-white';
          if (isSelected) bg = 'bg-indigo-200/90';
          else if (isConflict) bg = 'bg-rose-100';
          else if (isSameVal) bg = 'bg-indigo-100/80';
          else if (isRelated) bg = 'bg-slate-100/85';

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              aria-selected={isSelected}
              aria-label={`Row ${r + 1} Column ${c + 1}${val ? ` value ${val}` : ' empty'}${isFixed ? ' fixed clue' : ''}${isConflict ? ' conflict' : ''}`}
              onClick={() => setSelected(idx)}
              className={`relative flex aspect-square items-center justify-center ${borderR} ${borderB} ${bg} transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600`}
            >
              {val !== 0 ? (
                <span
                  className={`font-mono text-base tabular-nums sm:text-xl ${
                    isConflict
                      ? 'font-bold text-rose-800 underline decoration-wavy'
                      : isFixed
                      ? 'font-extrabold text-slate-900'
                      : 'font-semibold text-indigo-700'
                  }`}
                >
                  {val}
                </span>
              ) : cellNotes.length > 0 ? (
                <div className="grid h-full w-full grid-cols-3 grid-rows-3 p-0.5 text-[8px] font-semibold leading-none text-slate-500 sm:text-[9px]">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span key={n} className="flex items-center justify-center">
                      {cellNotes.includes(n) ? n : ''}
                    </span>
                  ))}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>

      {statusMessage && (
        <div className="mx-auto mt-3 flex max-w-[468px] items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-700" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="mx-auto mt-4 flex max-w-[468px] flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4" /> Undo
        </button>
        <button
          type="button"
          onClick={handleClear}
          disabled={selected === null || fixedSet.has(selected)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <Eraser className="h-4 w-4" /> Clear
        </button>
        <button
          type="button"
          onClick={() => setNotesMode((m) => !m)}
          aria-pressed={notesMode}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
            notesMode
              ? 'border-indigo-600 bg-indigo-700 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Pencil className="h-4 w-4" /> Notes {notesMode ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={handleHint}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
        >
          <Lightbulb className="h-4 w-4 text-amber-700" /> Hint
        </button>
        <button
          type="button"
          onClick={handleRestartSame}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-4 w-4" /> Restart
        </button>
        <button
          type="button"
          onClick={handleNewPuzzle}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
        >
          <PlusCircle className="h-4 w-4" /> New Puzzle
        </button>
      </div>

      {/* Numeric Keypad */}
      <div className="mx-auto mt-3 grid max-w-[468px] grid-cols-9 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => applyDigit(n)}
            className="flex min-h-[46px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 font-mono text-lg font-bold text-slate-900 transition-colors hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-900 active:scale-95"
          >
            {n}
          </button>
        ))}
      </div>

      <p className="mt-4 text-center text-xs text-slate-500">
        Every puzzle is mathematically verified to have exactly 1 unique solution. Keyboard arrows and keys 1–9 supported.
      </p>
    </GameBoard>
  );
};
