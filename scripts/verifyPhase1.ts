import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA } from '../src/data/templates';
import {
  computeOMRLayout,
  computePageBubbleCoordinatesMm,
  A4_WIDTH_MM,
  A4_HEIGHT_MM,
} from '../src/utils/omrLayoutEngine';
import { generateOMRVectorPdf } from '../src/utils/pdfGenerator';
import {
  evaluatePracticeAttempt,
  inferSectionRanges,
  computeRemainingSecondsFromDeadline,
  isSessionResumable,
  createAttemptId,
} from '../src/utils/practiceEngine';
import { SEED_CATEGORIES, SEED_EXAMS } from '../src/data/seedCatalog';
import { PLATFORM_CONFIG } from '../src/config/platformConfig';

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function getAllBubbles(layout: ReturnType<typeof computeOMRLayout>) {
  return layout.pages.flatMap((_, idx) => computePageBubbleCoordinatesMm(layout, idx));
}

async function runOMRPdfRegression() {
  console.log('\n=== 1. OMR Creator Layout & Vector PDF Regression (25..200 Qs + CTET) ===');
  const testCounts = [25, 50, 100, 150, 180, 200];

  for (const qCount of testCounts) {
    const cfg = {
      ...DEFAULT_OMR_CONFIG,
      id: `regression-${qCount}`,
      title: `Regression ${qCount}Q Sheet`,
      questionsCount: qCount,
      optionsCount: 4,
      optionLabels: ['A', 'B', 'C', 'D'],
    };
    const layout = computeOMRLayout(cfg);
    const allBubbles = getAllBubbles(layout);
    const totalBubbles = allBubbles.length;
    const expectedBubbles = qCount * 4;
    const outOfBounds = allBubbles.filter(
      (b) =>
        b.cxMm - b.radiusMm < 0 ||
        b.cxMm + b.radiusMm > A4_WIDTH_MM ||
        b.cyMm - b.radiusMm < 0 ||
        b.cyMm + b.radiusMm > A4_HEIGHT_MM
    );

    const pdf = await generateOMRVectorPdf(cfg);
    const arrayBuf = pdf.output('arraybuffer');
    const bytes = new Uint8Array(arrayBuf);
    const header = String.fromCharCode(...bytes.slice(0, 5));
    const pageW = Math.round(pdf.internal.pageSize.getWidth());
    const pageH = Math.round(pdf.internal.pageSize.getHeight());
    const pageCount = pdf.getNumberOfPages();

    check(
      `OMR ${qCount}Q Vector PDF`,
      header === '%PDF-' &&
        bytes.byteLength > 2000 &&
        pageW === 210 &&
        pageH === 297 &&
        totalBubbles === expectedBubbles &&
        outOfBounds.length === 0 &&
        pageCount === layout.pages.length,
      `A4 ${pageW}x${pageH}mm, ${pageCount} page(s), ${totalBubbles} bubbles (0 clipped), ${bytes.byteLength} bytes`
    );
  }

  // Test CTET Paper 1 & Paper 2 templates specifically
  const ctetTemplates = TEMPLATES_DATA.filter((t) => t.examTag === 'CTET');
  check('CTET templates present', ctetTemplates.length >= 2, `found ${ctetTemplates.length}`);
  for (const tmpl of ctetTemplates) {
    const layout = computeOMRLayout(tmpl.config);
    const allBubbles = getAllBubbles(layout);
    const pdf = await generateOMRVectorPdf(tmpl.config);
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    const header = String.fromCharCode(...bytes.slice(0, 5));
    const outOfBounds = allBubbles.filter(
      (b) =>
        b.cxMm - b.radiusMm < 0 ||
        b.cxMm + b.radiusMm > A4_WIDTH_MM ||
        b.cyMm - b.radiusMm < 0 ||
        b.cyMm + b.radiusMm > A4_HEIGHT_MM
    );
    check(
      `Template PDF: ${tmpl.name}`,
      header === '%PDF-' &&
        bytes.byteLength > 2000 &&
        allBubbles.length === tmpl.questions * tmpl.options &&
        outOfBounds.length === 0,
      `${layout.pages.length} page(s), ${allBubbles.length} bubbles, ${bytes.byteLength} bytes`
    );
  }
}

function runPracticeEngineTests() {
  console.log('\n=== 2. Online Practice Scoring, Deadline & Resume Guard Unit Tests ===');

  // Test A: Partial submission with +4/-1
  const key10: Record<number, string> = {
    1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A',
    6: 'B', 7: 'C', 8: 'D', 9: 'A', 10: 'B',
  };
  const partialAns: Record<number, string> = { 1: 'A', 2: 'B', 3: 'A', 6: 'B' }; // 3 right, 1 wrong, 6 skipped
  const evalNeet = evaluatePracticeAttempt({
    answers: partialAns,
    answerKey: key10,
    totalQuestions: 10,
    markingCorrect: 4,
    markingWrong: -1,
    sections: [
      { name: 'Physics', startQ: 1, endQ: 5 },
      { name: 'Chemistry', startQ: 6, endQ: 10 },
    ],
  });
  check(
    'Partial submit (+4/-1) overall & section math',
    evalNeet.score === 11 &&
      evalNeet.maxScore === 40 &&
      evalNeet.correct === 3 &&
      evalNeet.wrong === 1 &&
      evalNeet.unattempted === 6 &&
      evalNeet.accuracy === 75 &&
      evalNeet.sectionPerformance?.[0].score === 7 &&
      evalNeet.sectionPerformance?.[1].score === 4,
    `score=${evalNeet.score}/${evalNeet.maxScore}, Phy=${evalNeet.sectionPerformance?.[0].score}, Chem=${evalNeet.sectionPerformance?.[1].score}`
  );

  // Test B: Zero-answer submission (+1/0 CTET style)
  const evalZero = evaluatePracticeAttempt({
    answers: {},
    answerKey: key10,
    totalQuestions: 10,
    markingCorrect: 1,
    markingWrong: 0,
  });
  check(
    'Zero-answer submission (+1/0)',
    evalZero.score === 0 &&
      evalZero.maxScore === 10 &&
      evalZero.attempted === 0 &&
      evalZero.unattempted === 10 &&
      evalZero.accuracy === 0,
    `score=${evalZero.score}/${evalZero.maxScore}, attempted=${evalZero.attempted}`
  );

  // Test C: SSC (+2/-0.5) & Railway (+1/-0.25) decimal precision
  const evalSsc = evaluatePracticeAttempt({
    answers: { 1: 'A', 2: 'A', 3: 'B' }, // 1 right, 2 wrong -> 2 - 1 = 1
    answerKey: key10,
    totalQuestions: 10,
    markingCorrect: 2,
    markingWrong: -0.5,
  });
  const evalRail = evaluatePracticeAttempt({
    answers: { 1: 'A', 2: 'A' }, // 1 right, 1 wrong -> 0.75
    answerKey: key10,
    totalQuestions: 10,
    markingCorrect: 1,
    markingWrong: -0.25,
  });
  check(
    'Decimal marking schemes (+2/-0.5 & +1/-0.25)',
    evalSsc.score === 1 && evalSsc.maxScore === 20 && evalRail.score === 0.75 && evalRail.maxScore === 10,
    `SSC=${evalSsc.score}/${evalSsc.maxScore}, Rail=${evalRail.score}/${evalRail.maxScore}`
  );

  // Test D: ResultsPage Answer Key edit recalculates BOTH overall and sections
  const updatedKey10 = { ...key10, 3: 'A' }; // Now Q3 becomes correct -> 4 right, 0 wrong -> 16/40, Phy=12, Chem=4
  const inferred = inferSectionRanges(evalNeet.sectionPerformance, 10);
  const recalc = evaluatePracticeAttempt({
    answers: partialAns,
    answerKey: updatedKey10,
    totalQuestions: 10,
    markingCorrect: 4,
    markingWrong: -1,
    sections: inferred,
  });
  check(
    'ResultsPage Answer Key edit recalculates sections',
    recalc.score === 16 &&
      recalc.correct === 4 &&
      recalc.wrong === 0 &&
      recalc.sectionPerformance?.[0].score === 12 &&
      recalc.sectionPerformance?.[0].correct === 3,
    `recalc score=${recalc.score}, Phy=${recalc.sectionPerformance?.[0].score}`
  );

  // Test E: Wall-clock deadline persistence & expiry
  const now = 1_700_000_000_000;
  const deadline5Min = now + 300_000;
  const remAfter2Min = computeRemainingSecondsFromDeadline(deadline5Min, now + 120_000, 300);
  const remExpired = computeRemainingSecondsFromDeadline(deadline5Min, now + 350_000, 300);
  check(
    'Wall-clock deadline restoration & expiry',
    remAfter2Min === 180 && remExpired === 0,
    `after 120s -> ${remAfter2Min}s left; after 350s -> ${remExpired}s left`
  );

  // Test F: Completed attempts cannot resume as incomplete
  const attId = createAttemptId();
  check(
    'Completed attempt resume guard',
    isSessionResumable({ attemptId: attId, status: 'in_progress' }, []) === true &&
      isSessionResumable({ attemptId: attId, status: 'completed' }, []) === false &&
      isSessionResumable({ attemptId: attId, status: 'in_progress' }, [attId]) === false,
    `attemptId=${attId}`
  );
}

function runCatalogAndConfigChecks() {
  console.log('\n=== 3. Seed Catalog, Platform Config & Security Checks ===');
  check(
    'Free Student Launch flags active & monetization/institute/scanner inactive',
    PLATFORM_CONFIG.monetizationEnabled === false &&
      PLATFORM_CONFIG.subscriptionsEnabled === false &&
      PLATFORM_CONFIG.paymentsEnabled === false &&
      PLATFORM_CONFIG.institutesEnabled === false &&
      PLATFORM_CONFIG.physicalScannerEnabled === false &&
      PLATFORM_CONFIG.useIsolatedAdminTestAdapter === false,
    'PLATFORM_CONFIG flags verified'
  );

  const catIds = new Set(SEED_CATEGORIES.map((c) => c.id));
  const examSlugs = new Set(SEED_EXAMS.map((e) => e.slug));
  const allExamsLinked = SEED_EXAMS.every((e) => catIds.has(e.categoryId));
  const allExamsHaveRequiredFields = SEED_EXAMS.every(
    (e) =>
      Boolean(e.name && e.hindiName && e.englishName && e.shortName && e.slug && e.categoryId && e.description && e.seoTitle && e.metaDescription) &&
      e.supportedModes.length > 0 &&
      e.subjects.length > 0 &&
      e.defaultDurationMinutes > 0
  );

  check(
    'Seed Catalog has exact 6 categories and 27 exams',
    SEED_CATEGORIES.length === 6 &&
      SEED_EXAMS.length === 27 &&
      examSlugs.size === 27 &&
      allExamsLinked &&
      allExamsHaveRequiredFields,
    `${SEED_CATEGORIES.length} categories, ${SEED_EXAMS.length} unique-slug exams, all 18 fields valid`
  );
}

function runScannerAndStaticAssetChecks() {
  console.log('\n=== 4. Scanner Removal & Static Assets Integrity ===');
  const root = process.cwd();

  check('Active ScanOMRPage.tsx deleted', !fs.existsSync(path.join(root, 'src/pages/ScanOMRPage.tsx')));
  check(
    'Active omrImageProcessor.ts deleted',
    !fs.existsSync(path.join(root, 'src/utils/omrImageProcessor.ts'))
  );
  check(
    'Archived scanner files present in _archive/scanner_v22/',
    fs.existsSync(path.join(root, '_archive/scanner_v22/ScanOMRPage.tsx')) &&
      fs.existsSync(path.join(root, '_archive/scanner_v22/omrImageProcessor.ts'))
  );
  check(
    'V22 rollback checkpoint present in _archive/v22_checkpoint/',
    fs.existsSync(path.join(root, '_archive/v22_checkpoint/App.tsx')) &&
      fs.existsSync(path.join(root, '_archive/v22_checkpoint/firestore.rules'))
  );

  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'metadata.json'), 'utf8'));
  check(
    'Camera permission removed from metadata.json',
    Array.isArray(metadata.requestFramePermissions) && metadata.requestFramePermissions.length === 0
  );

  const pdfFiles = fs.readdirSync(path.join(root, 'public/pdfs')).filter((f) => f.endsWith('.pdf'));
  const pngFiles = fs.readdirSync(path.join(root, 'public/images/omr')).filter((f) => f.endsWith('.png'));
  const ogExists = fs.existsSync(path.join(root, 'public/og-image.png'));
  const sitemapXml = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
  const imageEntries = (sitemapXml.match(/<image:loc>/g) || []).length;
  const hasScanInSitemap = sitemapXml.includes('/scan');

  check('All 8 static PDFs present in public/pdfs/', pdfFiles.length === 8, `${pdfFiles.length} PDFs`);
  check('All 8 preview PNGs present in public/images/omr/', pngFiles.length === 8, `${pngFiles.length} PNGs`);
  check('public/og-image.png present', ogExists);
  check(
    'public/sitemap.xml has 10 image entries and zero /scan URLs',
    imageEntries === 10 && !hasScanInSitemap,
    `${imageEntries} <image:loc> entries`
  );
}

async function main() {
  await runOMRPdfRegression();
  runPracticeEngineTests();
  runCatalogAndConfigChecks();
  runScannerAndStaticAssetChecks();

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
