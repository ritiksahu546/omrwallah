/**
 * 31 Dec 2026 ChatGPT live-test fix ki jaanch:
 * 1) CBT negative marking 0 dikhta tha (catalog magnitude +0.25, CBT
 *    display/scoring signed -0.25 samajhta tha) — dono mode ek jaisa.
 * 2) MP TET Varg 3 khali duplicate category — canonical 'mp-tet'.
 * 3) Chhupa banner carousel event bhejta tha — sirf dikhne wala bheje.
 */
import { readFileSync } from 'node:fs';
import { evaluateUnifiedAttempt } from '../src/utils/unifiedScoringEngine';
import {
  canonicalExamSlug,
  paperCountsByExamSlug,
  visibleExamsForPaperCounts,
} from '../src/utils/examSlugAlias';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`ok - ${msg}`);
}

// Marking: magnitude (+0.25, purana catalog) aur signed (-0.25) dono par
// ek galat jawab par 0.25 kate, score ek jaisa aaye.
for (const negativeMarks of [0.25, -0.25]) {
  const result = evaluateUnifiedAttempt({
    attemptId: 'verify-marking',
    paperId: 'verify',
    totalQuestions: 2,
    marksPerCorrect: 1,
    negativeMarks,
    answers: { 1: 'A', 2: 'B' },
    answerKey: {
      1: { questionNo: 1, acceptedAnswers: ['A'] },
      2: { questionNo: 2, acceptedAnswers: ['A'] },
    },
  } as any);
  assert(result.finalScore === 0.75, `negativeMarks=${negativeMarks} par score 0.75 (mila ${result.finalScore})`);
  assert(result.negativeMarks === 0.25, `negativeMarks=${negativeMarks} par katauti 0.25`);
}

// Varg 3 alias
const counts = paperCountsByExamSlug([
  ...Array.from({ length: 10 }, () => ({ examSlug: 'mp-tet' })),
  ...Array.from({ length: 10 }, () => ({ examSlug: 'mptet-varg-2' })),
]);
assert(canonicalExamSlug('mptet-varg-3', counts) === 'mp-tet', 'mptet-varg-3 canonical mp-tet');
const visible = visibleExamsForPaperCounts(
  [
    { slug: 'mp-tet', name: 'MP TET', shortName: 'MP TET' },
    { slug: 'mptet-varg-3', name: 'MP TET Varg 3', shortName: 'MP TET Varg 3' },
    { slug: 'ctet', name: 'CTET', shortName: 'CTET' },
  ],
  counts
);
assert(visible.length === 2 && !visible.some((e) => e.slug === 'mptet-varg-3'), 'khali Varg 3 row chhupi');
assert(visible.find((e) => e.slug === 'mp-tet')?.name === 'MP TET Varg 3', 'canonical row ka naam MP TET Varg 3');
// Papers migrate ho jayein to alias band
const migrated = paperCountsByExamSlug([{ examSlug: 'mptet-varg-3' }]);
assert(canonicalExamSlug('mptet-varg-3', migrated) === 'mptet-varg-3', 'papers aane par alias band');

// Source-level jaanch: catalog signed, banner visibility gate, app_error filter
const catalog = readFileSync('api/public/catalog.ts', 'utf8');
assert(catalog.includes('-Math.abs(source.negativeMarks)'), 'catalog negativeMarks signed');
assert(catalog.includes("e.slug === 'mptet-varg-3'"), 'catalog duplicate Varg 3 row hatata hai');
const banner = readFileSync('src/components/home/MobileHeroCarousel.tsx', 'utf8');
assert(banner.includes('if (!current || !currentId || !isVisible) return;'), 'chhupa banner impression nahi bhejta');
assert(banner.includes('if (!isVisible || count <= 1'), 'chhupa banner autoplay nahi chalata');
const main = readFileSync('src/main.tsx', 'utf8');
assert(main.includes('isBenignError') && main.includes('error_source'), 'app_error benign filter + source diagnostics');
console.log('verifyMarkingVarg3Banner: sab pass');
