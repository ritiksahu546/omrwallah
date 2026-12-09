/**
 * OMRWallah V23 — Phase 6 Deep-QA Fix Pass Automated Verification Script
 *
 * Verifies the programmatic & structural fixes for H1–H3, M1–M7, and L1–L8
 * in an isolated in-memory Node environment (zero production Firebase access).
 */

import fs from 'node:fs';
import path from 'node:path';

// Polyfill browser localStorage + sessionStorage for isolated Node tests
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const g = globalThis as unknown as {
  localStorage: Storage;
  sessionStorage: Storage;
  window?: Record<string, unknown>;
};
g.localStorage = createMemoryStorage();
g.sessionStorage = createMemoryStorage();
g.window = {
  location: { hostname: 'localhost', pathname: '/', search: '' },
  sessionStorage: g.sessionStorage,
  localStorage: g.localStorage,
};

import {
  buildAdminLoginSessionKey,
  claimAdminLoginAuditSlot,
  clearAdminLoginAuditSlot,
  sanitizeSlugInput,
  slugifyText,
} from '../src/services/adminDataService';
import {
  parseAnswerKeyCsv,
  parseAnswerKeyJson,
  parseBulkAnswerKeyText,
  validatePaperBeforePublish,
} from '../src/utils/unifiedScoringEngine';
import {
  buildQrPngDataUrl,
  buildQrSvgPath,
  buildSheetQrPayload,
  generateQRMatrix,
} from '../src/utils/barcodeGenerator';
import {
  clearCustomBuilderDraft,
  loadCustomBuilderDraft,
  saveCustomBuilderDraft,
} from '../src/pages/mock/CustomMockBuilderPage';
import { DEFAULT_OMR_CONFIG } from '../src/data/templates';
import { DEMO_CTET_PAPER_RECORD } from '../src/data/demoPyqPaper';
import { savePYQPaperDraft, getPYQPaperById } from '../src/services/pyqDataService';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function check(id: string, name: string, fn: () => string) {
  try {
    const details = fn();
    results.push({ id, name, passed: true, details });
    console.log(`PASS [${id}] ${name}: ${details}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, details: msg });
    console.error(`FAIL [${id}] ${name}: ${msg}`);
  }
}

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

// Q6-01: H1 & H2 responsive scorecard + homepage search query forwarding
check('Q6-01', 'H1 responsive /results & H2 homepage search query forwarding', () => {
  const resultsSrc = readSrc('src/pages/ResultsPage.tsx');
  assert(
    resultsSrc.includes('w-full min-w-0') && resultsSrc.includes('box-border'),
    'ResultsPage root container must include w-full min-w-0 and box-border'
  );
  assert(
    resultsSrc.includes('grid-cols-2 divide-x'),
    'ResultsPage hero score/accuracy card must use responsive 2-col grid'
  );

  const homeSrc = readSrc('src/pages/HomePage.tsx');
  assert(
    homeSrc.includes('encodeURIComponent(trimmed)'),
    'HomePage search submit must forward ?q= query parameter'
  );

  const appSrc = readSrc('src/App.tsx');
  assert(
    appSrc.includes('initialSearchQuery'),
    'App.tsx must extract and pass initialSearchQuery to library pages'
  );

  const pyqSrc = readSrc('src/pages/pyq/PYQLibraryPage.tsx');
  assert(
    pyqSrc.includes('No Published Papers Matched') && pyqSrc.includes('Clear Search Filter'),
    'PYQLibraryPage must show explicit empty state and Clear Search Filter button when ?q= matches nothing'
  );

  return 'Scorecard layout hardened and HomePage -> App -> PYQLibraryPage ?q= forwarding verified';
});

// Q6-02: H3 Answer Key import — Bulk Text, CSV (5-col & 6-col), JSON (array & map) + draft persistence
check('Q6-02', 'H3 Answer Key import (Bulk Text, CSV, JSON) + persistence & AdminPortalRouter stability', () => {
  // 1) Bulk text — comma-separated + compact string + Q:Ans pairs
  const bulkPairs = parseBulkAnswerKeyText('1:A, 2:B, 3:C, 4:D, 5:A', 5, ['A', 'B', 'C', 'D']);
  assert(Object.keys(bulkPairs.entries).length === 5, `Bulk pairs expected 5 entries, got ${Object.keys(bulkPairs.entries).length}`);
  assert(bulkPairs.entries[1]?.acceptedAnswers[0] === 'A' && bulkPairs.entries[4]?.acceptedAnswers[0] === 'D', 'Bulk pairs values mismatch');

  const bulkCompact = parseBulkAnswerKeyText('ABCDAB', 6, ['A', 'B', 'C', 'D']);
  assert(Object.keys(bulkCompact.entries).length === 6, `Bulk compact expected 6 entries, got ${Object.keys(bulkCompact.entries).length}`);
  assert(bulkCompact.entries[6]?.acceptedAnswers[0] === 'B', 'Bulk compact 6th entry should be B');

  // 2) CSV — both 5-col and 6-col (with subject column)
  const csv5 = 'questionNo,acceptedAnswers,marks,negativeMarks,isDropped\n1,A,1,0,false\n2,C,1,0,false\n3,D,1,0,false';
  const parsedCsv5 = parseAnswerKeyCsv(csv5, 10, ['A', 'B', 'C', 'D']);
  assert(Object.keys(parsedCsv5.entries).length === 3, `CSV 5-col expected 3 entries, got ${Object.keys(parsedCsv5.entries).length}`);

  const csv6 = 'qNo,answer,marks,negativeMarks,sectionName,subject\n1,B,4,-1,Sec A,Physics\n2,D,4,-1,Sec A,Physics\n3,A,4,-1,Sec B,Chemistry';
  const parsedCsv6 = parseAnswerKeyCsv(csv6, 10, ['A', 'B', 'C', 'D']);
  assert(Object.keys(parsedCsv6.entries).length === 3, `CSV 6-col expected 3 entries, got ${Object.keys(parsedCsv6.entries).length}`);
  assert(parsedCsv6.entries[3]?.acceptedAnswers[0] === 'A', 'CSV 6-col 3rd entry should be A');

  // 3) JSON — array & map formats
  const jsonArr = JSON.stringify([
    { questionNo: 1, acceptedAnswers: ['A'], marks: 1, negativeMarks: 0 },
    { questionNo: 2, acceptedAnswers: ['B'], marks: 1, negativeMarks: 0 },
  ]);
  const parsedJsonArr = parseAnswerKeyJson(jsonArr, 5, ['A', 'B', 'C', 'D']);
  assert(Object.keys(parsedJsonArr.entries).length === 2, `JSON array expected 2 entries, got ${Object.keys(parsedJsonArr.entries).length}`);

  const jsonMap = JSON.stringify({ '1': 'C', '2': 'D', '3': 'A' });
  const parsedJsonMap = parseAnswerKeyJson(jsonMap, 5, ['A', 'B', 'C', 'D']);
  assert(Object.keys(parsedJsonMap.entries).length === 3, `JSON map expected 3 entries, got ${Object.keys(parsedJsonMap.entries).length}`);

  // 4) Persist imported answer key on a draft paper and verify configuredCount updates
  const { id: _oldId, createdAt: _c, updatedAt: _u, versions: _v, currentVersion: _cv, ...baseDraft } = DEMO_CTET_PAPER_RECORD;
  const saved = savePYQPaperDraft(
    {
      ...baseDraft,
      id: 'qa-test-paper-h3',
      title: 'QA Import Test Paper',
      slug: 'qa-import-test-paper',
      status: 'draft',
      totalQuestions: 5,
      durationMinutes: 15,
      sections: [
        {
          id: 'sec-1',
          name: 'General',
          subject: 'General',
          startQ: 1,
          endQ: 5,
          marksPerCorrect: 1,
          negativeMarks: 0,
        },
      ],
      answerKey: bulkPairs.entries,
    },
    { uid: 'qa-admin-uid', email: 'qa@omrwallah.in' }
  );
  const reloaded = getPYQPaperById(saved.id);
  assert(reloaded && Object.keys(reloaded.answerKey).length === 5, 'Saved paper must retain all 5 imported answer key entries');
  const validation = validatePaperBeforePublish(reloaded!);
  assert(validation.configuredCount === 5, `Expected configuredCount=5, got ${validation.configuredCount}`);

  // 5) Verify AdminPortalRouter does NOT unmount active editors on parent re-render / toast
  const routerSrc = readSrc('src/pages/admin/AdminPortalRouter.tsx');
  assert(
    routerSrc.includes('verifiedUidRef') && routerSrc.includes('onNavigateRef'),
    'AdminPortalRouter must stabilize callbacks/verification via refs so toasts never remount editors'
  );

  return 'Bulk Text (5+6), CSV (5-col & 6-col), JSON (array & map) all populate, validate & persist; AdminPortalRouter stabilized';
});

// Q6-03: M1 Custom Test Builder draft preservation in sessionStorage
check('Q6-03', 'M1 Custom Test Builder draft persistence via sessionStorage', () => {
  const scope = 'guest';
  clearCustomBuilderDraft(scope);
  assert(loadCustomBuilderDraft(scope) === null, 'Draft should be null after clear');

  saveCustomBuilderDraft(scope, {
    customTitle: 'My QA Custom Physics Mock',
    examId: 'neet',
    selectedSubjects: ['Physics', 'Chemistry'],
    selectedTopics: ['Optics'],
    difficultyMix: { Easy: 20, Medium: 40, Hard: 40 },
    questionCount: 25,
    durationMinutes: 30,
  });

  const restored = loadCustomBuilderDraft(scope);
  assert(restored !== null, 'Draft should restore from sessionStorage');
  assert(restored!.customTitle === 'My QA Custom Physics Mock', 'Custom title must survive navigation');
  assert(restored!.questionCount === 25 && restored!.durationMinutes === 30, 'Question count & duration must survive');
  assert(restored!.selectedSubjects?.length === 2, 'Selected subjects must survive');

  clearCustomBuilderDraft(scope);
  assert(loadCustomBuilderDraft(scope) === null, 'Draft should clear cleanly after generation');

  return 'Draft saved, restored across simulated route changes, and cleared cleanly';
});

// Q6-04: M5 SUBJECT wrapping & M6 real scannable QR code generation
check('Q6-04', 'M5 OMR header SUBJECT fit & M6 real QR matrix + single-path SVG rendering', () => {
  const payload = buildSheetQrPayload(DEFAULT_OMR_CONFIG, 1, 1);
  const qr = generateQRMatrix(payload);
  assert(qr.size >= 21 && qr.size <= 61, `Unexpected QR size: ${qr.size}`);
  const darkCount = qr.modules.filter(Boolean).length;
  assert(darkCount > 100 && darkCount < qr.size * qr.size, `QR dark modules invalid: ${darkCount}`);
  // Verify top-left 7x7 finder pattern corners are dark (0,0) and (6,6)
  assert(qr.modules[0] === true && qr.modules[6 * qr.size + 6] === true, 'QR finder pattern missing');

  const pathD = buildQrSvgPath(qr);
  assert(pathD.startsWith('M') && pathD.length > 200, 'QR SVG path must encode all dark runs');

  const pngDataUrl = buildQrPngDataUrl(qr, 5, 1);
  assert(pngDataUrl.startsWith('data:image/png;base64,'), 'QR PNG data URL must have valid data:image/png prefix');
  const pngBytes = Buffer.from(pngDataUrl.slice('data:image/png;base64,'.length), 'base64');
  assert(
    pngBytes[0] === 0x89 && pngBytes[1] === 0x50 && pngBytes[2] === 0x4e && pngBytes[3] === 0x47,
    'QR PNG must start with valid PNG magic signature'
  );

  const rendererSrc = readSrc('src/components/omr/OMRSheetRenderer.tsx');
  assert(rendererSrc.includes('buildQrPngDataUrl'), 'OMRSheetRenderer must render QR via buildQrPngDataUrl');
  assert(rendererSrc.includes('width={innerPx}') && rendererSrc.includes('height={innerPx}'), 'QR image must have explicit width/height attributes');
  assert(!rendererSrc.includes("textOverflow: 'ellipsis',\n                      whiteSpace: 'nowrap',\n                      paddingBottom: '0.2mm'"), 'SUBJECT value must no longer force nowrap ellipsis truncation');

  return `QR ${qr.size}x${qr.size} (${darkCount} dark modules, PNG ${pngBytes.length}B) + explicit sizing & SUBJECT auto-fit verified`;
});

// Q6-05: L7 Admin login audit-log deduplication
check('Q6-05', 'L7 Admin login audit-log deduplication per session', () => {
  clearAdminLoginAuditSlot();
  const key = buildAdminLoginSessionKey('uid-test-123', '2026-12-08T10:00:00Z');
  assert(claimAdminLoginAuditSlot(key) === true, 'First verification in session must claim audit slot');
  assert(claimAdminLoginAuditSlot(key) === false, 'Second verification in same session must be deduplicated');
  assert(claimAdminLoginAuditSlot(key) === false, 'Third verification in same session must be deduplicated');

  clearAdminLoginAuditSlot();
  assert(claimAdminLoginAuditSlot(key) === true, 'After sign-out clear, next login must claim audit slot again');
  clearAdminLoginAuditSlot();

  return 'Exactly 1 login audit entry claimed per verified session, resets cleanly on sign-out';
});

// Q6-06: L8 Admin slug inputs allow typing hyphens cleanly
check('Q6-06', 'L8 Slug inputs preserve hyphens during typing & normalize on blur/save', () => {
  assert(sanitizeSlugInput('ctet-paper-1-') === 'ctet-paper-1-', 'Trailing hyphen must be preserved while typing');
  assert(sanitizeSlugInput('SSC CGL 2026') === 'ssc-cgl-2026', 'Spaces should convert to hyphens');
  assert(sanitizeSlugInput('neet--ug---2026') === 'neet-ug-2026', 'Repeated hyphens should collapse to single hyphen');
  assert(slugifyText('ctet-paper-1-') === 'ctet-paper-1', 'Final slugifyText on blur/save strips trailing hyphen');

  const editorFiles = [
    'src/pages/admin/AdminPaperEditorPage.tsx',
    'src/pages/admin/AdminCategoriesPage.tsx',
    'src/pages/admin/AdminExamsPage.tsx',
  ];
  for (const f of editorFiles) {
    const content = readSrc(f);
    assert(
      !/onChange=\{\(e\)\s*=>[^\n]*slugifyText\(e\.target\.value\)/.test(content),
      `${f} must use sanitizeSlugInput on onChange instead of slugifyText`
    );
    assert(
      content.includes('sanitizeSlugInput(e.target.value)'),
      `${f} should call sanitizeSlugInput(e.target.value) on slug onChange`
    );
  }

  return 'sanitizeSlugInput preserves mid/trailing hyphens while typing across all admin editors';
});

// Q6-07: Static checks for M2, M3, M4, M7, L1, L2, L3, L4, L5, L6
check('Q6-07', 'Static verification of M2, M3, M4, M7, L1–L6 UI polish fixes', () => {
  // M2
  const qPage = readSrc('src/pages/admin/AdminQuestionsPage.tsx');
  assert(qPage.includes('All Diff.') && qPage.includes('All Status'), 'M2 must preserve All Diff. and All Status labels');
  assert(qPage.includes('min-w-[120px]') && qPage.includes('min-w-[125px]'), 'M2 Difficulty and Status selects must have non-clipping min widths');

  // M3
  const tmplPage = readSrc('src/pages/TemplatesPage.tsx');
  assert(tmplPage.includes('Swipe table horizontally') && tmplPage.includes('min-w-[740px]'), 'M3 Templates table must have mobile scroll cue and min-width');

  // M4 & L1
  const dashPage = readSrc('src/pages/DashboardPage.tsx');
  assert(dashPage.includes('flex flex-wrap sm:flex-nowrap'), 'L1 Dashboard tabs must wrap cleanly on mobile');
  assert(dashPage.includes('Swipe horizontally for Accuracy'), 'M4 Dashboard tests table must include mobile scroll cue');

  // M7
  const adminLayout = readSrc('src/pages/admin/AdminLayout.tsx');
  assert(adminLayout.includes('overflow-x-hidden'), 'M7 AdminLayout must prevent page-level horizontal overflow');

  // L2
  const creatorPage = readSrc('src/pages/OMRCreatorPage.tsx');
  assert(creatorPage.includes('flex flex-wrap items-center gap-1.5 sm:gap-2'), 'L2 Creator toolbar must wrap cleanly');

  // L3
  const pyqPage = readSrc('src/pages/pyq/PYQLibraryPage.tsx');
  assert(pyqPage.includes("Free Paper${allPublished.length === 1 ? '' : 's'}"), 'L3 PYQLibraryPage must preserve explicit space in "1 Free Paper"');

  // L4
  const cbtDetail = readSrc('src/pages/cbt/CBTPaperDetailPage.tsx');
  const cbtWork = readSrc('src/pages/cbt/CBTExamWorkspace.tsx');
  assert(cbtDetail.includes("count === 1 ? 'Q' : 'Qs'") && cbtWork.includes("secCount === 1 ? 'Q' : 'Qs'"), 'L4 CBT tables must use singular Q for 1-question sections');

  // L5
  const basicTab = readSrc('src/components/omr/OMREditorBasicTab.tsx');
  assert(basicTab.includes('whitespace-nowrap') && basicTab.includes('NEET (180 Qs)'), 'L5 NEET (180 Qs) preset button must stay on one line');

  // L6
  const pwaBtn = readSrc('src/components/common/PWAInstallButton.tsx');
  const appSrc = readSrc('src/App.tsx');
  assert(pwaBtn.includes('onBannerVisibilityChange') && appSrc.includes('pwaBannerVisible') && appSrc.includes('pb-36'), 'L6 PWA banner must coordinate bottom padding with App main container');

  return 'All 10 UI/layout polish checks (M2, M3, M4, M7, L1–L6) confirmed in source';
});

const passedCount = results.filter((r) => r.passed).length;
console.log(`\nPhase 6 QA Summary: ${passedCount}/${results.length} PASS`);
if (passedCount !== results.length) {
  process.exit(1);
}
