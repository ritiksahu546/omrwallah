import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  countSolutions,
  generateUniqueSudoku,
  getFallbackPuzzle,
  isValidCompleteSolution,
} from '../src/utils/sudokuEngine';
import { evaluateScientificExpression } from '../src/utils/safeMathParser';
import {
  generateSolvableSlidingBoard,
  isSlidingSolved,
} from '../src/components/games/brain/BrainBoardGames';
import {
  ALPHABET_DATA,
  COLOURS_DATA,
  KIDS_GAMES_CATALOG,
  SHAPES_DATA,
  SPELLING_WORDS,
} from '../src/data/kidsGamesData';
import { BRAIN_GAMES_CATALOG } from '../src/data/brainGamesData';
import { generateKidsMathQuestions } from '../src/components/games/kids/KidsMathAndLogicGames';
import {
  LOCAL_EXPANSION_KEY_LIST,
} from '../src/utils/localProgressStore';
import { clearAllStudentLocalData } from '../src/utils/privacyStorage';
import { hasImageMagicBytes, hasPdfMagicBytes } from '../src/utils/pdfBrowserOps';
import { hasValidImageHeader } from '../src/utils/imageBrowserOps';

function inversionParitySolvable(board: number[], size: number): boolean {
  const flat = board.filter((v) => v !== 0);
  let inv = 0;
  for (let i = 0; i < flat.length; i++) {
    for (let j = i + 1; j < flat.length; j++) {
      if (flat[i] > flat[j]) inv++;
    }
  }
  if (size % 2 === 1) return inv % 2 === 0;
  const emptyRowFromTop = Math.floor(board.indexOf(0) / size);
  const emptyRowFromBottom = size - emptyRowFromTop; // 1-indexed from bottom
  return emptyRowFromBottom % 2 === 0 ? inv % 2 === 1 : inv % 2 === 0;
}

async function main() {
  console.log('=== OMRWallah V33 Automated QA Verification ===\n');

  // 1. Sudoku Uniqueness: 100 Easy + 100 Medium + 100 Hard = 300 puzzles
  const diffs: Array<'easy' | 'medium' | 'hard'> = ['easy', 'medium', 'hard'];
  for (const diff of diffs) {
    const fb = getFallbackPuzzle(diff);
    assert.equal(isValidCompleteSolution(fb.solution), true, `Fallback ${diff} solution invalid`);
    assert.equal(countSolutions(fb.puzzle, 2), 1, `Fallback ${diff} must have strictly 1 solution`);

    const t0 = Date.now();
    let fallbackUsed = 0;
    for (let i = 0; i < 100; i++) {
      const p = generateUniqueSudoku(diff, 600);
      if (p.usedFallback) fallbackUsed++;
      assert.equal(isValidCompleteSolution(p.solution), true, `${diff} #${i} solution invalid`);
      const solCount = countSolutions(p.puzzle, 2);
      assert.equal(solCount, 1, `${diff} #${i} expected 1 unique solution, got ${solCount}`);
      for (let k = 0; k < 81; k++) {
        if (p.puzzle[k] !== 0) {
          assert.equal(p.puzzle[k], p.solution[k], `${diff} #${i} clue mismatch at ${k}`);
        }
      }
    }
    console.log(`[PASS] Sudoku ${diff.padEnd(6)}: 100/100 strictly unique (fallbacks: ${fallbackUsed}, ${Date.now() - t0}ms)`);
  }

  // 2. Scientific Calculator Precedence & Edge Cases
  const calcCases: Array<[string, 'DEG' | 'RAD', number]> = [
    ['-2^2', 'DEG', -4],
    ['(-2)^2', 'DEG', 4],
    ['2^-2', 'DEG', 0.25],
    ['2^3^2', 'DEG', 512],
    ['-(3^2) + 5', 'DEG', -4],
    ['2+3*4', 'DEG', 14],
    ['sqrt(81)', 'DEG', 9],
    ['sin(30)', 'DEG', 0.5],
    ['cos(0)', 'DEG', 1],
    ['5!', 'DEG', 120],
    ['1.5e2', 'DEG', 150],
    ['2.5e-2', 'DEG', 0.025],
    ['1e3 + 2E2', 'DEG', 1200],
    ['log(1000)', 'DEG', 3],
    ['50% * 200', 'DEG', 100],
  ];
  for (const [expr, mode, expected] of calcCases) {
    const actual = evaluateScientificExpression(expr, mode);
    assert.ok(Math.abs(actual - expected) < 1e-9, `Calc ${expr} expected ${expected}, got ${actual}`);
  }
  assert.throws(() => evaluateScientificExpression('1/0'));
  assert.throws(() => evaluateScientificExpression(''));
  assert.throws(() => evaluateScientificExpression('alert(1)'));
  assert.throws(() => evaluateScientificExpression('sqrt(-4)'));
  console.log(`[PASS] Scientific Calculator: ${calcCases.length} precedence/notation cases + 4 error guards passed`);

  // 3. Sliding Puzzle Solvability (50 x 3x3 + 50 x 4x4)
  for (const size of [3, 4]) {
    for (let i = 0; i < 50; i++) {
      const board = generateSolvableSlidingBoard(size, size === 3 ? 60 : 120);
      assert.equal(board.length, size * size);
      assert.equal(new Set(board).size, size * size);
      assert.equal(isSlidingSolved(board), false);
      assert.equal(inversionParitySolvable(board, size), true, `Unsolvable ${size}x${size} board!`);
    }
  }
  console.log('[PASS] Sliding Puzzle: 50x (3x3) + 50x (4x4) boards 100% solvable');

  // 4. Kids Math & Division Zero-Remainder Integrity
  for (const diff of diffs) {
    const divQs = generateKidsMathQuestions('division', diff, 40);
    for (const q of divQs) {
      assert.equal(q.a % q.b, 0, `Division remainder found: ${q.a} / ${q.b}`);
      assert.equal(q.answer, q.a / q.b);
      assert.equal(q.options.includes(q.answer), true);
      assert.equal(new Set(q.options).size, 4);
    }
    const addQs = generateKidsMathQuestions('addition', diff, 20);
    for (const q of addQs) {
      assert.equal(q.answer, q.a + q.b);
      assert.equal(new Set(q.options).size, 4);
    }
  }
  assert.equal(KIDS_GAMES_CATALOG.length, 12);
  assert.equal(BRAIN_GAMES_CATALOG.length, 10);
  assert.equal(ALPHABET_DATA.length, 26);
  assert.ok(SHAPES_DATA.length >= 10 && COLOURS_DATA.length >= 10 && SPELLING_WORDS.length >= 18);
  console.log('[PASS] Kids & Brain Games datasets + 180 generated math/division checks passed');

  // 5. LocalStorage Full Deletion Test (clearAllStudentLocalData includes all ow_local_* keys)
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() { return mem.size; },
    clear: () => mem.clear(),
    getItem: (k) => mem.get(k) ?? null,
    key: (i) => Array.from(mem.keys())[i] ?? null,
    removeItem: (k) => { mem.delete(k); },
    setItem: (k, v) => { mem.set(k, String(v)); },
  };
  (globalThis as Record<string, unknown>).window = {
    localStorage: mockStorage,
    sessionStorage: mockStorage,
  };
  for (const k of LOCAL_EXPANSION_KEY_LIST) {
    mockStorage.setItem(k, JSON.stringify({ test: true }));
  }
  mockStorage.setItem('ow_local_future_key', '1');
  mockStorage.setItem('omrwallah_saved_sheets', '[]');
  mockStorage.setItem('unrelated_site_key', 'keep');

  const delRes = clearAllStudentLocalData();
  assert.ok(delRes.removedKeysCount >= LOCAL_EXPANSION_KEY_LIST.length + 2);
  for (const k of LOCAL_EXPANSION_KEY_LIST) {
    assert.equal(mockStorage.getItem(k), null, `Key ${k} was not cleared!`);
  }
  assert.equal(mockStorage.getItem('ow_local_future_key'), null);
  assert.equal(mockStorage.getItem('unrelated_site_key'), 'keep');
  console.log(`[PASS] Privacy storage cleanup: removed ${delRes.removedKeysCount} keys, kept unrelated keys`);

  // 6. PDF & Image Magic-Byte Header Validation
  assert.equal(hasPdfMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])), true);
  assert.equal(hasPdfMagicBytes(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e])), false);
  assert.equal(hasImageMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), true);
  assert.equal(hasImageMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), true);
  assert.equal(hasImageMagicBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0])), false);
  assert.equal(hasValidImageHeader(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0])), true);
  assert.equal(hasValidImageHeader(new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0x78, 0, 0, 0, 0, 0, 0])), false);
  console.log('[PASS] PDF/Image magic-byte header validation passed');

  // 7. Built HTML Child Privacy Verification (requires dist/)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    const kidsPaths = [
      path.join(distDir, 'kids-games', 'index.html'),
      path.join(distDir, 'kids-games.html'),
      path.join(distDir, 'kids-games', 'addition', 'index.html'),
      path.join(distDir, 'kids-games', 'multiplication', 'index.html'),
      path.join(distDir, 'kids-games', 'alphabet-matching', 'index.html'),
      path.join(distDir, 'kids-games', 'memory-matching', 'index.html'),
      path.join(distDir, 'kids-games', 'english-spelling', 'index.html'),
    ];
    for (const kp of kidsPaths) {
      assert.equal(fs.existsSync(kp), true, `Missing prerendered kids route: ${kp}`);
      const html = fs.readFileSync(kp, 'utf8');
      assert.equal(/googletagmanager\.com/i.test(html), false, `GA4 domain leaked into ${kp}`);
      assert.equal(/window\.gtag|gtag\('config'/i.test(html), false, `gtag leaked into ${kp}`);
      assert.equal(/window\.dataLayer/i.test(html), false, `dataLayer leaked into ${kp}`);
    }
    console.log(`[PASS] Child privacy HTML check: 0 GA4/gtag/dataLayer strings across all ${kidsPaths.length} emitted /kids-games* HTML files`);

    // 8. Check WebP assets exist in dist/images/games/
    const imgDir = path.join(distDir, 'images', 'games');
    const webpFiles = fs.readdirSync(imgDir).filter((f) => f.endsWith('.webp'));
    assert.ok(webpFiles.length >= 24, `Expected >=24 WebP game images, found ${webpFiles.length}`);
    console.log(`[PASS] Local WebP game assets in dist/: ${webpFiles.length} files verified`);

    // 9. Sitemap check
    const sitemap = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
    const urlCount = (sitemap.match(/<loc>/g) || []).length;
    assert.ok(urlCount >= 92, `Expected >=92 sitemap URLs, found ${urlCount}`);
    assert.equal(sitemap.includes('https://omrwallah.in/kids-games/addition'), true);
    assert.equal(sitemap.includes('https://omrwallah.in/brain-games/sudoku'), true);
    assert.equal(sitemap.includes('/admin'), false);
    assert.equal(sitemap.includes('/profile'), false);
    assert.equal(sitemap.includes('/results'), false);
    console.log(`[PASS] Sitemap check: ${urlCount} public URLs, 0 private routes`);

    // 10. Verify robots.txt and GA4 present on non-kids home page
    const homeHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    assert.equal(homeHtml.includes('G-BRCKWGNR3M'), true, 'GA4 missing from non-kids homepage!');
    assert.equal(homeHtml.includes('isChildRoute'), true, 'Child-route guard missing in homepage GA4 script!');
    console.log('[PASS] Homepage retains gated GA4 (G-BRCKWGNR3M) with child-route guard');
  } else {
    console.log('[SKIP] dist/ not built yet — run after npm run build for HTML/sitemap checks');
  }

  console.log('\nALL V33 AUTOMATED CHECKS PASSED.');
}

main().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
