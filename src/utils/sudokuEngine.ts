/**
 * Mathematically verified Sudoku engine with bitmask MRV backtracking solver,
 * strict unique-solution checker (countSolutions limit=2), randomized generator,
 * and pre-verified unique fallback puzzles per difficulty.
 */

export type SudokuDifficulty = 'easy' | 'medium' | 'hard';
export type SudokuBoard = number[]; // length 81, 0 = empty, 1..9 = filled

export interface SudokuPuzzle {
  puzzle: SudokuBoard;
  solution: SudokuBoard;
  difficulty: SudokuDifficulty;
  clues: number;
  usedFallback?: boolean;
}

const TARGET_CLUES: Record<SudokuDifficulty, number> = {
  easy: 38,
  medium: 32,
  hard: 27,
};

// Pre-verified unique-solution fallback puzzles (used only if randomized budget is hit)
const FALLBACK_PUZZLES: Record<SudokuDifficulty, { puzzle: string; solution: string }> = {
  easy: {
    puzzle:
      '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
    solution:
      '534678912672195348198342567859761423426853791713924856961537284287419635345286179',
  },
  medium: {
    puzzle:
      '009748000700000000020109000007000240064010590098000300000803020000000006000275900',
    solution:
      '519748632783652419426139875357986241264317598198524367975863124832491756641275983',
  },
  hard: {
    puzzle:
      '800000000003600000070090200050007000000045700000100030001000068008500010090000400',
    solution:
      '812753649943682175675491283154237896369845721287169534521974368438526917796318452',
  },
};

function parseBoard(str: string): SudokuBoard {
  return str.split('').map((c) => Number(c) || 0);
}

function shuffledDigits(): number[] {
  const arr = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function shuffledIndices(): number[] {
  const arr = Array.from({ length: 81 }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function boxIndex(r: number, c: number): number {
  return Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

function popcount9(mask: number): number {
  let count = 0;
  let m = mask & 0x1ff;
  while (m) {
    m &= m - 1;
    count++;
  }
  return count;
}

function initMasks(board: SudokuBoard): { rows: number[]; cols: number[]; boxes: number[] } | null {
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = board[i];
    if (v === 0) continue;
    if (v < 1 || v > 9) return null;
    const bit = 1 << (v - 1);
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = boxIndex(r, c);
    if ((rows[r] & bit) || (cols[c] & bit) || (boxes[b] & bit)) return null;
    rows[r] |= bit;
    cols[c] |= bit;
    boxes[b] |= bit;
  }
  return { rows, cols, boxes };
}

/**
 * Counts valid solutions up to `limit` (default 2) using MRV backtracking with bitmasks.
 * Returns 0 (unsolvable), 1 (strictly unique), or `limit` (multiple solutions).
 */
export function countSolutions(board: SudokuBoard, limit = 2): number {
  if (board.length !== 81) return 0;
  const masks = initMasks(board);
  if (!masks) return 0;
  const work = [...board];
  const { rows, cols, boxes } = masks;
  let found = 0;

  function search(): void {
    if (found >= limit) return;

    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (work[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = boxIndex(r, c);
      const avail = ~(rows[r] | cols[c] | boxes[b]) & 0x1ff;
      const cnt = popcount9(avail);
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = avail;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      found++;
      return;
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = boxIndex(r, c);

    let m = bestMask;
    while (m && found < limit) {
      const bit = m & -m;
      m -= bit;
      const d = Math.log2(bit) + 1;
      work[bestIdx] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;

      search();

      work[bestIdx] = 0;
      rows[r] ^= bit;
      cols[c] ^= bit;
      boxes[b] ^= bit;
    }
  }

  search();
  return found;
}

/**
 * Solves a board using MRV backtracking (optionally randomized for generation).
 */
export function solveSudoku(board: SudokuBoard, randomize = false): SudokuBoard | null {
  const masks = initMasks(board);
  if (!masks) return null;
  const work = [...board];
  const { rows, cols, boxes } = masks;

  function search(): boolean {
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (work[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = boxIndex(r, c);
      const avail = ~(rows[r] | cols[c] | boxes[b]) & 0x1ff;
      const cnt = popcount9(avail);
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = avail;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) return true;

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = boxIndex(r, c);
    const candidates = randomize ? shuffledDigits() : [1, 2, 3, 4, 5, 6, 7, 8, 9];

    for (const d of candidates) {
      const bit = 1 << (d - 1);
      if ((bestMask & bit) === 0) continue;
      work[bestIdx] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;

      if (search()) return true;

      work[bestIdx] = 0;
      rows[r] ^= bit;
      cols[c] ^= bit;
      boxes[b] ^= bit;
    }
    return false;
  }

  return search() ? work : null;
}

export function isValidCompleteSolution(board: SudokuBoard): boolean {
  if (board.length !== 81) return false;
  if (board.some((v) => v < 1 || v > 9)) return false;
  const masks = initMasks(board);
  if (!masks) return false;
  return (
    masks.rows.every((m) => m === 0x1ff) &&
    masks.cols.every((m) => m === 0x1ff) &&
    masks.boxes.every((m) => m === 0x1ff)
  );
}

/**
 * Generates a fresh Sudoku puzzle guaranteed to have EXACTLY 1 unique solution.
 * Falls back cleanly to a pre-verified unique puzzle only if the time budget expires.
 */
export function generateUniqueSudoku(
  difficulty: SudokuDifficulty,
  budgetMs = 400
): SudokuPuzzle {
  const startTime = Date.now();
  const targetClues = TARGET_CLUES[difficulty];

  const solved = solveSudoku(new Array(81).fill(0), true);
  if (!solved) {
    return getFallbackPuzzle(difficulty);
  }

  const puzzle = [...solved];
  let clues = 81;
  const order = shuffledIndices();

  for (const idx of order) {
    if (clues <= targetClues) break;
    if (Date.now() - startTime > budgetMs) break;

    const saved = puzzle[idx];
    puzzle[idx] = 0;

    if (countSolutions(puzzle, 2) !== 1) {
      // Removing this clue breaks uniqueness — restore immediately
      puzzle[idx] = saved;
    } else {
      clues--;
    }
  }

  // Final strict uniqueness verification before returning
  if (countSolutions(puzzle, 2) !== 1) {
    return getFallbackPuzzle(difficulty);
  }

  return {
    puzzle,
    solution: solved,
    difficulty,
    clues,
    usedFallback: false,
  };
}

export function getFallbackPuzzle(difficulty: SudokuDifficulty): SudokuPuzzle {
  const fb = FALLBACK_PUZZLES[difficulty];
  const puzzle = parseBoard(fb.puzzle);
  const solution = parseBoard(fb.solution);
  return {
    puzzle,
    solution,
    difficulty,
    clues: puzzle.filter((v) => v !== 0).length,
    usedFallback: true,
  };
}
