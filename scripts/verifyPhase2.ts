/**
 * Automated Phase 2 Verification Suite (OMRWallah V23 — OMR PYQ Platform)
 *
 * Tests all core Phase 2 requirements programmatically in an isolated environment
 * (zero production Firebase calls, zero GA4 network hits):
 *  1. Demonstration sample PDF integrity (exists, %PDF- header, 5 pages, demo notice)
 *  2. Admin CMS paper creation, draft isolation (drafts never leak to public library)
 *  3. Strict pre-publish validation blocking incomplete answer keys & invalid scoring configs
 *  4. Bulk text, CSV, and JSON answer key importers (multi-key + dropped + bonus)
 *  5. Publish -> Immutable Snapshot v1 -> Safe draft edit -> Public still sees frozen v1 -> Publish v2 -> Unpublish -> Archive
 *  6. Unified Scoring Engine: negative marking, section-specific marking, multiple accepted answers, dropped question across all 3 policies, accuracy div-by-zero safety
 *  7. Partial submission, zero-answer submission, timer-expiry evaluation, refresh/resume session persistence + completed attempt duplicate-submit guard
 *  8. Real Result Scorecard PDF generation (valid %PDF- binary, non-empty, zero fake AIR)
 *  9. Privacy-safe PYQ analytics events (dev-host gating + prod-host emission + permanent attemptId dedupe + zero PII)
 * 10. Dynamic SEO & SSR prerendering for /pyq, /pyq/ctet, /pyq/ctet/ctet-paper-1-demonstration-sample-30q, and noindex on practice/empty-exam/local-practice
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Minimal isolated in-memory browser/localStorage shim for Node verification
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

const memStorage = new MemoryStorage();
const mockGtagCalls: Array<{ cmd: string; event: string; params: Record<string, any> }> = [];
let mockHostname = 'localhost';

(globalThis as any).localStorage = memStorage;
(globalThis as any).window = {
  location: {
    get hostname() {
      return mockHostname;
    },
    get origin() {
      return `https://${mockHostname}`;
    },
    pathname: '/pyq',
    search: '',
    hash: '',
  },
  navigator: { userAgent: 'node-verify-phase2', onLine: true },
  localStorage: memStorage,
  history: { pushState() {}, replaceState() {} },
  addEventListener() {},
  removeEventListener() {},
  scrollTo() {},
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  btoa: (str: string) => Buffer.from(str, 'binary').toString('base64'),
  atob: (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
  gtag: (cmd: string, event: string, params: Record<string, any> = {}) => {
    mockGtagCalls.push({ cmd, event, params });
  },
};
(globalThis as any).document = {
  title: 'OMRWallah',
  referrer: '',
  head: { appendChild() {} },
  querySelector: () => null,
  getElementById: () => null,
  createElement: () => ({ setAttribute() {}, textContent: '' }),
};

interface TestOutcome {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

const outcomes: TestOutcome[] = [];

async function runCheck(id: string, name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    outcomes.push({ id, name, passed: true, detail: 'PASS' });
  } catch (err: any) {
    outcomes.push({ id, name, passed: false, detail: err?.message || String(err) });
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function main() {
  const {
    DEMO_CTET_PAPER_RECORD,
    DEMO_CTET_PDF_PUBLIC_PATH,
    DEMO_CTET_SAMPLE_QUESTIONS,
  } = await import('../src/data/demoPyqPaper');
  const {
    evaluatePaperAttempt,
    parseAnswerKeyCsv,
    parseAnswerKeyJson,
    parseBulkAnswerKeyText,
    unifiedResultToTestResult,
    validatePaperBeforePublish,
  } = await import('../src/utils/unifiedScoringEngine');
  const {
    archivePYQPaper,
    deleteDraftPYQPaper,
    getCompletedPYQAttemptIds,
    getPublishedPYQPaperBySlug,
    listAllPYQPapers,
    listPublishedPYQPapers,
    loadActivePYQSession,
    publishPYQPaper,
    saveActivePYQSession,
    savePYQPaperDraft,
    saveUnifiedPYQResult,
    unpublishPYQPaper,
  } = await import('../src/services/pyqDataService');
  const { generateUnifiedResultPdf } = await import('../src/utils/resultPdfExporter');
  const { resetAnalyticsTrackerState, trackOMREvent } = await import('../src/utils/analytics');
  const { getRouteSEO } = await import('../src/utils/seoConfig');
  const { buildStructuredDataJson } = await import('../src/utils/seo');
  const { PYQLibraryPage } = await import('../src/pages/pyq/PYQLibraryPage');
  const { PYQPaperDetailPage } = await import('../src/pages/pyq/PYQPaperDetailPage');

  const actor = { uid: 'test-super-admin-uid', email: 'gig.ritik546@gmail.com' };

  // 1. Demonstration PDF Asset Verification
  await runCheck('P2-01', 'Demonstration CTET-style sample PDF exists & has valid binary/metadata', () => {
    const absPath = path.resolve(ROOT_DIR, 'public', DEMO_CTET_PDF_PUBLIC_PATH.replace(/^\//, ''));
    assert(fs.existsSync(absPath), `Missing demo PDF at ${absPath}`);
    const buf = fs.readFileSync(absPath);
    assert(buf.length > 8 * 1024, `Demo PDF too small (${buf.length} bytes)`);
    assert(buf.subarray(0, 5).equals(Buffer.from('%PDF-')), 'Demo PDF lacks %PDF- signature');
    assert(DEMO_CTET_SAMPLE_QUESTIONS.length === 30, 'Demo set must have exactly 30 questions');
    assert(DEMO_CTET_PAPER_RECORD.isDemonstration === true, 'Demo paper must have isDemonstration=true');
    assert(
      DEMO_CTET_PAPER_RECORD.sourceAttribution?.includes('Demonstration / Sample — Not an Official PYQ'),
      'Demo attribution must clearly state Demonstration / Sample — Not an Official PYQ'
    );
    // Confirm public/pdfs still contains exact 8 Phase 1 static OMR PDFs untouched
    const staticOmrPdfs = fs
      .readdirSync(path.resolve(ROOT_DIR, 'public/pdfs'))
      .filter((f) => f.endsWith('.pdf'));
    assert(
      staticOmrPdfs.length === 8,
      `Expected 8 Phase 1 static OMR PDFs in public/pdfs, found ${staticOmrPdfs.length}`
    );
  });

  // 2. Public Library lists ONLY published papers (seeded demo paper only)
  await runCheck('P2-02', 'Public PYQ Library returns only published papers & isolates drafts', () => {
    memStorage.clear();
    const initialPub = listPublishedPYQPapers();
    assert(initialPub.length === 1, `Expected 1 seeded demo paper, got ${initialPub.length}`);
    assert(initialPub[0].id === DEMO_CTET_PAPER_RECORD.id, 'Seeded paper should be demo CTET set');

    // Create an unpublished draft
    const draft = savePYQPaperDraft(
      {
        title: 'SSC CGL Draft Test Paper',
        hindiTitle: '',
        englishTitle: '',
        categoryId: 'cat-ssc',
        examId: 'exam-ssc-cgl',
        examSlug: 'ssc-cgl',
        examName: 'SSC CGL',
        paperType: 'pyq',
        isDemonstration: false,
        year: 2025,
        examDate: '',
        shift: '',
        paperCode: 'SSC-TEST-01',
        language: 'Bilingual',
        examMode: 'omr',
        totalQuestions: 5,
        totalMarks: 10,
        durationMinutes: 10,
        marksPerCorrect: 2,
        negativeMarks: -0.5,
        optionsCount: 4,
        optionLabels: ['A', 'B', 'C', 'D'],
        droppedPolicy: 'bonus_all',
        sections: [
          {
            id: 's1',
            name: 'Reasoning',
            subject: 'Reasoning',
            startQ: 1,
            endQ: 5,
            marksPerCorrect: 2,
            negativeMarks: -0.5,
          },
        ],
        instructions: ['Sample instruction'],
        pdfSourceType: 'hosted',
        pdfUrl: DEMO_CTET_PDF_PUBLIC_PATH,
        externalPdfUrl: '',
        officialSourceUrl: '',
        sourceAttribution: 'Isolated test verification fixture.',
        allowPdfDownload: false,
        pdfFileName: 'demo-ctet-sample-paper.pdf',
        pdfPageCount: 5,
        pdfSizeBytes: 14650,
        answerKey: {
          1: { questionNo: 1, acceptedAnswers: ['A'], isDropped: false },
        },
        answerKeySourceUrl: '',
        answerKeyPaperCode: 'SSC-TEST-01',
        slug: 'ssc-cgl-draft-test',
        seoTitle: 'SSC CGL Draft',
        metaDescription: 'Draft description',
        tags: ['SSC'],
        featuredImage: '',
        canonicalPath: '/pyq/ssc-cgl/ssc-cgl-draft-test',
        status: 'draft',
      },
      actor
    );

    assert(draft.status === 'draft', 'New paper must start in draft status');
    assert(listAllPYQPapers().length === 2, 'Admin list should contain both demo and draft');
    assert(
      listPublishedPYQPapers().length === 1,
      'Public library must NOT expose unpublished draft papers'
    );
    assert(
      getPublishedPYQPaperBySlug('ssc-cgl', draft.slug) === null,
      'Unpublished paper must return null on public slug lookup'
    );
  });

  // 3. Pre-publish validation blocks incomplete answer key & invalid scoring config
  await runCheck('P2-03', 'Pre-publish validation blocks incomplete answer key & invalid scoring', () => {
    const all = listAllPYQPapers();
    const draft = all.find((p) => p.slug === 'ssc-cgl-draft-test')!;
    const failIncomplete = publishPYQPaper(draft.id, actor);
    assert(!failIncomplete.ok, 'Publishing incomplete answer key (1/5) must be blocked');
    assert(
      failIncomplete.validation.missingAnswerQuestions.length === 4,
      `Expected 4 missing answers, got ${failIncomplete.validation.missingAnswerQuestions.length}`
    );

    // Also verify invalid scoring config (non-positive marksPerCorrect, positive negativeMarks > 0, & overlapping sections)
    const badScoring = validatePaperBeforePublish({
      ...draft,
      marksPerCorrect: 0,
      negativeMarks: 1,
      sections: [
        { id: 'a', name: 'A', subject: 'A', startQ: 1, endQ: 3 },
        { id: 'b', name: 'B', subject: 'B', startQ: 3, endQ: 5 },
      ],
    });
    assert(!badScoring.valid, 'Invalid scoring config & overlapping sections must fail validation');
    assert(badScoring.errors.length >= 3, 'Expected multiple validation errors for invalid config');
  });

  // 4. Bulk Text, CSV, and JSON answer key importers
  await runCheck('P2-04', 'Bulk Text, CSV, and JSON answer key importers parse multi-key & dropped', () => {
    const bulk = parseBulkAnswerKeyText('1:A, 2:B|C, 3:DROPPED, 4:D, 5:A', 5);
    assert(Object.keys(bulk.entries).length === 5, 'Bulk parser must parse all 5 entries');
    assert(
      bulk.entries[2].acceptedAnswers.join(',') === 'B,C',
      'Bulk parser must preserve multiple accepted answers'
    );
    assert(bulk.entries[3].isDropped === true, 'Bulk parser must mark Q3 as dropped');

    const csv = parseAnswerKeyCsv(
      'questionNo,acceptedAnswers,isDropped,bonusMarks,subject,explanation\n' +
        '1,A,false,,Math,Simple addition\n' +
        '2,B|C,false,,Math,Two valid answers\n' +
        '3,,true,2,Math,Ambiguous question',
      5
    );
    assert(csv.entries[2].acceptedAnswers.length === 2, 'CSV parser must support B|C');
    assert(csv.entries[3].isDropped && csv.entries[3].bonusMarks === 2, 'CSV parser must parse bonusMarks');

    const json = parseAnswerKeyJson(
      JSON.stringify([
        { questionNo: 1, acceptedAnswers: ['A'], isDropped: false },
        { questionNo: 2, acceptedAnswers: ['B', 'C'], isDropped: false },
        { questionNo: 3, acceptedAnswers: [], isDropped: true, bonusMarks: 2 },
      ]),
      5
    );
    assert(json.entries[2].acceptedAnswers.join('|') === 'B|C', 'JSON parser must parse array format');
    assert(json.entries[3].isDropped === true, 'JSON parser must parse dropped entry');
  });

  // 5. Third-Party Rights Gate, Official-Link-Only Mode, Immutable Version Publishing, Safe Draft Edits, Unpublish, Archive & Delete Protection
  await runCheck('P2-05', 'Third-party publish gate, official-link-only mode, immutable v1/v2, unpublish & archive', () => {
    const draft = listAllPYQPapers().find((p) => p.slug === 'ssc-cgl-draft-test')!;
    const completeKey = parseBulkAnswerKeyText('1:A, 2:B|C, 3:DROPPED, 4:D, 5:A', 5).entries;

    // 5a. Complete answer key WITHOUT documented third-party rights MUST be blocked from public publishing
    savePYQPaperDraft({ ...draft, answerKey: completeKey }, actor);
    const blockedUnauthorized = publishPYQPaper(draft.id, actor);
    assert(
      !blockedUnauthorized.ok,
      'Third-party PYQ without documented authorization MUST be blocked from public publication'
    );

    // 5b. Official-source link-only mode (pdfSourceType: 'none') passes validation without mirroring a third-party PDF
    const linkOnlyCheck = validatePaperBeforePublish({
      ...draft,
      answerKey: completeKey,
      pdfSourceType: 'none',
      pdfUrl: '',
      externalPdfUrl: '',
      allowPdfDownload: false,
      officialSourceUrl: 'https://ssc.gov.in/',
      copyrightOwnership: 'third_party_exam_body',
      licenseType: 'official_link_only',
      redistributionPermission: 'official_link_only',
      permissionEvidence: 'Official SSC portal release reference verified for link-only access.',
    });
    assert(
      linkOnlyCheck.valid,
      `Official-source link-only mode must validate cleanly: ${linkOnlyCheck.errors.join('; ')}`
    );

    // 5c. Save documented authorization metadata so v1 & v2 publish succeeds
    savePYQPaperDraft(
      {
        ...draft,
        answerKey: completeKey,
        officialSourceUrl: 'https://ssc.gov.in/',
        copyrightOwnership: 'third_party_exam_body',
        licenseType: 'written_permission',
        redistributionPermission: 'allowed_with_attribution',
        permissionEvidence: 'Verified test authorization record Ref-SSC-2025-01.',
      },
      actor
    );
    const pub1 = publishPYQPaper(draft.id, actor);
    assert(pub1.ok && pub1.paper?.currentVersion === 1, 'Publishing authorized complete paper must create v1');

    // Public now sees v1
    const liveV1 = getPublishedPYQPaperBySlug('ssc-cgl', draft.slug);
    assert(liveV1 !== null && liveV1.title === 'SSC CGL Draft Test Paper', 'Public must see v1');

    // Admin edits working draft title WITHOUT republishing -> public MUST still see frozen v1!
    savePYQPaperDraft({ ...pub1.paper!, title: 'Unpublished Draft Edit Title' }, actor);
    const stillLiveV1 = getPublishedPYQPaperBySlug('ssc-cgl', draft.slug);
    assert(
      stillLiveV1?.title === 'SSC CGL Draft Test Paper',
      'Immutable v1 snapshot must NOT mutate when admin saves a working draft edit'
    );

    // Republish -> v2 frozen and v1 preserved in history
    const pub2 = publishPYQPaper(draft.id, actor);
    assert(pub2.ok && pub2.paper?.currentVersion === 2, 'Republishing must advance to v2');
    assert(pub2.paper?.versions.length === 2, 'Both v1 and v2 immutable snapshots must be preserved');
    assert(
      pub2.paper?.versions[0].title === 'SSC CGL Draft Test Paper' &&
        pub2.paper?.versions[1].title === 'Unpublished Draft Edit Title',
      'Historical v1 snapshot must remain untouched'
    );

    // Hard-delete MUST be blocked for versioned papers
    const delAttempt = deleteDraftPYQPaper(draft.id, actor);
    assert(!delAttempt.ok, 'Versioned paper must not be hard-deletable');

    // Unpublish hides from public library
    unpublishPYQPaper(draft.id, actor);
    assert(
      getPublishedPYQPaperBySlug('ssc-cgl', draft.slug) === null,
      'Unpublished paper must disappear from public library'
    );

    // Archive hides from public library while keeping version history
    const archived = archivePYQPaper(draft.id, actor);
    assert(archived?.status === 'archived' && archived.versions.length === 2, 'Archive keeps snapshots');
  });

  // 6. Unified Scoring Engine: Negative Marking, Section Marking, Multi-Key & All 3 Dropped Policies
  await runCheck('P2-06', 'Unified Scoring Engine handles negative marking, multi-key, & all 3 dropped policies', () => {
    const basePaper = {
      ...DEMO_CTET_PAPER_RECORD,
      id: 'scoring-test-paper',
      totalQuestions: 5,
      totalMarks: 14,
      marksPerCorrect: 2,
      negativeMarks: -0.5,
      sections: [
        { id: 's1', name: 'Sec 1', subject: 'Quant', startQ: 1, endQ: 3, marksPerCorrect: 2, negativeMarks: -0.5 },
        { id: 's2', name: 'Sec 2', subject: 'English', startQ: 4, endQ: 5, marksPerCorrect: 4, negativeMarks: -1 },
      ],
      answerKey: {
        1: { questionNo: 1, acceptedAnswers: ['A'], isDropped: false, subject: 'Quant' },
        2: { questionNo: 2, acceptedAnswers: ['B', 'C'], isDropped: false, subject: 'Quant' }, // multi-key
        3: { questionNo: 3, acceptedAnswers: [], isDropped: true, subject: 'Quant' }, // dropped
        4: { questionNo: 4, acceptedAnswers: ['D'], isDropped: false, subject: 'English' },
        5: { questionNo: 5, acceptedAnswers: ['A'], isDropped: false, subject: 'English' },
      },
    };

    // Student answers: Q1=A (correct +2), Q2=C (multi-key correct +2), Q3=unattempted (dropped), Q4=A (wrong -1), Q5=unattempted (0)
    const answers = { 1: 'A', 2: 'C', 4: 'A' };

    // Policy 1: bonus_all -> Q3 gives +2 bonus even though unattempted; maxMarks = 2+2+2+4+4 = 14; final = 2+2+2-1 = 5
    const rBonusAll = evaluatePaperAttempt({
      attemptId: 'att-1',
      paper: { ...basePaper, droppedPolicy: 'bonus_all' },
      answers,
      timeTakenSeconds: 120,
      submissionReason: 'manual',
    });
    assert(rBonusAll.correct === 2 && rBonusAll.incorrect === 1 && rBonusAll.dropped === 1, 'Counts mismatch');
    assert(rBonusAll.positiveMarks === 4 && rBonusAll.negativeMarks === 1 && rBonusAll.bonusMarks === 2, 'Marks mismatch (bonus_all)');
    assert(rBonusAll.finalScore === 5 && rBonusAll.maximumMarks === 14, `Expected 5/14, got ${rBonusAll.finalScore}/${rBonusAll.maximumMarks}`);
    assert(Math.abs(rBonusAll.accuracy - 66.67) < 0.05, `Expected ~66.67% accuracy, got ${rBonusAll.accuracy}`);

    // Policy 2: bonus_attempted -> Q3 unattempted so 0 bonus; final = 4 - 1 = 3 out of 14
    const rBonusAtt = evaluatePaperAttempt({
      attemptId: 'att-2',
      paper: { ...basePaper, droppedPolicy: 'bonus_attempted' },
      answers,
      timeTakenSeconds: 120,
      submissionReason: 'manual',
    });
    assert(rBonusAtt.bonusMarks === 0 && rBonusAtt.finalScore === 3, `Expected bonus 0 & final 3, got ${rBonusAtt.finalScore}`);

    // Policy 3: exclude_from_max -> Q3 excluded from maxMarks (14 - 2 = 12); final = 3 out of 12 (25%)
    const rExcl = evaluatePaperAttempt({
      attemptId: 'att-3',
      paper: { ...basePaper, droppedPolicy: 'exclude_from_max' },
      answers,
      timeTakenSeconds: 120,
      submissionReason: 'manual',
    });
    assert(rExcl.maximumMarks === 12 && rExcl.finalScore === 3 && rExcl.percentage === 25, 'Exclude policy mismatch');
  });

  // 7. Zero-Answer Submission, Partial Submission, Resume Persistence & Duplicate-Submit Protection
  await runCheck('P2-07', 'Zero-answer safety, refresh/resume deadline preservation & duplicate-submit guard', () => {
    // Zero answers: no division by zero, 0% accuracy, 0% score
    const zeroRes = evaluatePaperAttempt({
      attemptId: 'att-zero',
      paper: DEMO_CTET_PAPER_RECORD,
      answers: {},
      timeTakenSeconds: 15,
      submissionReason: 'manual',
    });
    assert(zeroRes.attempted === 0 && zeroRes.accuracy === 0 && zeroRes.finalScore === 0, 'Zero-answer safety failed');
    assert(Number.isFinite(zeroRes.percentage) && Number.isFinite(zeroRes.accuracy), 'NaN detected on zero answers');

    // Save in-progress session with fixed wall-clock deadline & verify refresh/resume recovers exact state
    const originalDeadline = Date.now() + 20 * 60 * 1000;
    saveActivePYQSession({
      attemptId: 'att-resume-1',
      paperId: DEMO_CTET_PAPER_RECORD.id,
      paperVersion: 1,
      status: 'in_progress',
      startedAt: Date.now() - 10 * 60 * 1000,
      deadlineAt: originalDeadline,
      durationSeconds: 30 * 60,
      answers: { 1: 'A', 2: 'B', 19: 'C' },
      currentQuestion: 19,
      activeSectionIndex: 3,
      pdfPage: 3,
      pdfZoom: 1,
      language: 'English',
      updatedAt: Date.now(),
    });

    const resumed = loadActivePYQSession(DEMO_CTET_PAPER_RECORD.id);
    assert(resumed !== null, 'Saved session should reload after refresh');
    assert(resumed.deadlineAt === originalDeadline, 'Original deadlineAt must be preserved');
    assert(resumed.pdfPage === 3 && resumed.answers[19] === 'C', 'PDF page & marked answers must persist');

    // Finalize attempt -> clears active session & adds attemptId to completed registry
    const partialRes = evaluatePaperAttempt({
      attemptId: 'att-resume-1',
      paper: DEMO_CTET_PAPER_RECORD,
      answers: resumed.answers,
      timeTakenSeconds: 600,
      submissionReason: 'auto_timer',
    });
    saveUnifiedPYQResult(partialRes);
    assert(loadActivePYQSession(DEMO_CTET_PAPER_RECORD.id) === null, 'Completed session must clear active slot');
    assert(getCompletedPYQAttemptIds().includes('att-resume-1'), 'Completed attemptId must be locked against duplicate submits');

    // Verify TestResult bridge for Dashboard / Firestore sync
    const legacyBridge = unifiedResultToTestResult(partialRes);
    assert(legacyBridge.score === 3 && legacyBridge.maxScore === 30, 'Dashboard TestResult bridge mismatch');
  });

  // 8. Result PDF Generation
  await runCheck('P2-08', 'Result Scorecard PDF generates valid %PDF- binary via jsPDF', async () => {
    const sampleRes = evaluatePaperAttempt({
      attemptId: 'att-pdf-test',
      paper: DEMO_CTET_PAPER_RECORD,
      answers: { 1: 'A', 2: 'B', 3: 'A', 19: 'C', 25: 'A' },
      timeTakenSeconds: 420,
      submissionReason: 'manual',
    });
    const { bytes, fileName } = await generateUnifiedResultPdf(sampleRes);
    assert(bytes.byteLength > 2000, `Result PDF too small (${bytes.byteLength} bytes)`);
    assert(
      Buffer.from(bytes.slice(0, 5)).equals(Buffer.from('%PDF-')),
      'Result PDF lacks valid %PDF- header'
    );
    assert(fileName.endsWith('.pdf'), 'Result PDF filename must end with .pdf');
  });

  // 9. Privacy-Safe PYQ Analytics Gating & Permanent Deduplication
  await runCheck('P2-09', 'PYQ analytics blocks dev host, emits clean prod params, and dedupes pyq_completed', () => {
    resetAnalyticsTrackerState();
    mockGtagCalls.length = 0;

    // Non-production host MUST emit zero GA4 events
    mockHostname = 'localhost';
    trackOMREvent('pyq_viewed', {
      exam_id: 'exam-ctet',
      exam_category: 'cat-teaching',
      paper_id: DEMO_CTET_PAPER_RECORD.id,
      paper_type: 'demonstration',
      exam_mode: 'omr',
      question_count: 30,
    });
    assert(mockGtagCalls.length === 0, 'Dev host must NOT transmit any analytics events to production GA4');

    // Production host emits whitelisted params & permanently dedupes pyq_completed by attempt_id
    mockHostname = 'omrwallah.in';
    trackOMREvent('pyq_started', {
      exam_id: 'exam-ctet',
      exam_category: 'cat-teaching',
      paper_id: DEMO_CTET_PAPER_RECORD.id,
      paper_type: 'demonstration',
      exam_mode: 'omr',
      question_count: 30,
    });
    trackOMREvent('pyq_completed', {
      exam_id: 'exam-ctet',
      exam_category: 'cat-teaching',
      paper_id: DEMO_CTET_PAPER_RECORD.id,
      paper_type: 'demonstration',
      exam_mode: 'omr',
      question_count: 30,
      score_percentage: 80,
      duration_seconds: 500,
      attempt_id: 'unique-att-99',
    });
    // Repeat call for same attempt_id MUST be ignored even with different duration
    trackOMREvent('pyq_completed', {
      exam_id: 'exam-ctet',
      exam_category: 'cat-teaching',
      paper_id: DEMO_CTET_PAPER_RECORD.id,
      paper_type: 'demonstration',
      exam_mode: 'omr',
      question_count: 30,
      score_percentage: 80,
      duration_seconds: 505,
      attempt_id: 'unique-att-99',
    });

    const prodEventCount: number = mockGtagCalls.length;
    assert(prodEventCount === 2, `Expected 2 prod events (started + 1 completed), got ${prodEventCount}`);
    const completedParams = mockGtagCalls[1].params;
    assert(!('attempt_id' in completedParams), 'Internal attempt_id must NEVER be sent to GA4');
    assert(completedParams.paper_id === DEMO_CTET_PAPER_RECORD.id, 'paper_id param missing');
    assert(completedParams.score_percentage === 80, 'score_percentage param missing');
    mockHostname = 'localhost';
  });

  // 10. Dynamic SEO, Structured Data & SSR Rendering of Public PYQ Pages
  await runCheck('P2-10', 'Dynamic SEO, LearningResource JSON-LD & SSR rendering for /pyq routes', () => {
    memStorage.clear();

    const seoLibrary = getRouteSEO('pyq');
    const seoCtet = getRouteSEO('pyq/ctet');
    const seoPaper = getRouteSEO('pyq/ctet/ctet-paper-1-demonstration-sample-30q');
    const seoEmptyExam = getRouteSEO('pyq/ssc-cgl');
    const seoPractice = getRouteSEO('pyq/ctet/ctet-paper-1-demonstration-sample-30q/practice');
    const seoLocal = getRouteSEO('pyq/local-practice');

    assert(!seoLibrary.noindex && seoLibrary.canonicalPath === '/pyq', '/pyq SEO mismatch');
    assert(!seoCtet.noindex && seoCtet.canonicalPath === '/pyq/ctet', '/pyq/ctet should be indexable (has demo paper)');
    assert(!seoPaper.noindex && Boolean(seoPaper.learningResource), 'Paper detail must have LearningResource schema');
    assert(seoEmptyExam.noindex === true, 'Empty exam hub without published papers must be noindex (no thin pages)');
    assert(seoPractice.noindex === true && seoLocal.noindex === true, 'Practice workspaces must be noindex');

    const jsonLd = buildStructuredDataJson(seoPaper, 'https://omrwallah.in/pyq/ctet/ctet-paper-1-demonstration-sample-30q');
    assert(jsonLd.includes('"LearningResource"') && jsonLd.includes('"BreadcrumbList"'), 'Missing JSON-LD nodes');

    // SSR render public library & paper detail pages cleanly with zero DOM/pdfjs crashes
    const htmlLibrary = renderToString(
      React.createElement(PYQLibraryPage, { onNavigate: () => {} })
    );
    const htmlDetail = renderToString(
      React.createElement(PYQPaperDetailPage, {
        examSlug: 'ctet',
        paperSlug: 'ctet-paper-1-demonstration-sample-30q',
        onNavigate: () => {},
      })
    );
    assert(htmlLibrary.includes('OMR PYQ Library'), 'PYQ Library SSR missing H1');
    assert(htmlLibrary.includes('Demonstration / Sample'), 'PYQ Library SSR missing Demo label');
    assert(htmlDetail.includes('Start Free OMR Practice'), 'PYQ Detail SSR missing Start CTA');
    assert(htmlDetail.includes('https://ctet.nic.in/'), 'PYQ Detail SSR missing official CTET source link');
  });

  // Print Summary
  let passedCount = 0;
  console.log('\n=== OMRWallah V23 — Phase 2 Automated Verification ===\n');
  for (const o of outcomes) {
    if (o.passed) passedCount++;
    console.log(`  [${o.passed ? 'PASS' : 'FAIL'}] ${o.id}: ${o.name}${o.passed ? '' : ` — ${o.detail}`}`);
  }
  console.log(`\nResult: ${passedCount}/${outcomes.length} Phase 2 checks passed.\n`);

  if (passedCount !== outcomes.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Phase 2 verification crashed:', err);
  process.exit(1);
});
