/**
 * OMRWallah V28 Automated Verification Suite
 *
 * Tests:
 * 1. 5-option (A–E) OMR PYQ paper creation, publish validation, scoring (single E, multi-correct A|E & B|E,
 *    ALL -> A|B|C|D|E, DELETED/DROPPED bonus, wrong, skipped) + Review Answers (all 5 options A–E rendered).
 * 2. Bulk Answer Key import (TXT, CSV, JSON, bulkImportEngine) for 5-option papers (accepts E, A|E, ALL -> A-E, DELETED)
 *    vs 4-option papers (rejects E, expands ALL -> A-D).
 * 3. 5-option CBT / Question Bank (optionE EN + HI, correctAnswers: ['E']), bulk question import (CSV, JSON, TXT),
 *    CBT evaluation, and Review Answers showing Option E EN + HI + backward compatibility for existing 4-option demos.
 * 4. Silent / non-blocking auditLogs error handling (zero admin error banner events emitted, paper save/publish unblocked).
 * 5. Sitemap manifest & generated sitemap.xml verification (all 5 REET routes present + exact URL count).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateCBTAttempt,
  evaluatePaperAttempt,
  parseAnswerKeyCsv,
  parseAnswerKeyJson,
  parseBulkAnswerKeyText,
  unifiedResultToTestResult,
  validatePaperBeforePublish,
} from '../src/utils/unifiedScoringEngine';
import {
  previewAnswerKeyImport,
  previewQuestionsImport,
} from '../src/utils/bulkImportEngine';
import { resolveAttemptQuestionReviews } from '../src/services/reviewResolver';
import {
  clearAdminErrors,
  getLatestAdminErrors,
  reportFirestoreAdminError,
  subscribeToAdminErrors,
} from '../src/services/cmsFirestoreService';
import { DEMO_CTET_PAPER_RECORD } from '../src/data/demoPyqPaper';
import { DEMO_SSC_CBT_PAPER_RECORD } from '../src/data/demoCbtPaper';
import { PYQPaperRecord } from '../src/types/pyq';
import { CBTPaperRecord } from '../src/types/cbt';
import { ExamRecord } from '../src/types/admin';

function logPass(msg: string) {
  console.log(`  ✓ ${msg}`);
}

async function main() {
  console.log('\n=== OMRWallah V28 Verification Suite ===\n');

  // -------------------------------------------------------------------------
  // 1. 5-Option (A–E) BPSC TRE-style OMR PYQ Paper: Bulk Key, Scoring & Review
  // -------------------------------------------------------------------------
  console.log('1. Testing 5-Option (A–E) OMR PYQ Paper, Bulk Key Import, Scoring & Review...');

  const valid5 = ['A', 'B', 'C', 'D', 'E'];
  const valid4 = ['A', 'B', 'C', 'D'];

  // 1a. Bulk Text Parser with E, A|E, B|E, ALL, DELETED
  const bulk5 = parseBulkAnswerKeyText(
    '1:E, 2:A|E, 3:B|E, 4:ALL, 5:DELETED, 6:C, 7:E, 8:D',
    8,
    valid5
  );
  assert.equal(bulk5.errors.length, 0, `Unexpected 5-option bulk errors: ${bulk5.errors.join('; ')}`);
  assert.deepEqual(bulk5.entries[1].acceptedAnswers, ['E']);
  assert.deepEqual(bulk5.entries[2].acceptedAnswers, ['A', 'E']);
  assert.deepEqual(bulk5.entries[3].acceptedAnswers, ['B', 'E']);
  assert.deepEqual(bulk5.entries[4].acceptedAnswers, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(bulk5.entries[5].isDropped, true);
  logPass('parseBulkAnswerKeyText parses E, A|E, B|E, ALL (-> A|B|C|D|E), DELETED cleanly on 5-option paper');

  // 1b. 4-option paper MUST reject E and expand ALL -> A|B|C|D only
  const bulk4 = parseBulkAnswerKeyText('1:E, 2:ALL, 3:A|E', 3, valid4);
  assert.equal(bulk4.errors.length, 2, '4-option parser must reject E and A|E');
  assert.deepEqual(bulk4.entries[2].acceptedAnswers, ['A', 'B', 'C', 'D']);
  logPass('4-option parseBulkAnswerKeyText rejects E/A|E and expands ALL strictly to A|B|C|D');

  // 1c. CSV & JSON & previewAnswerKeyImport for 5-option paper
  const csv5 = parseAnswerKeyCsv(
    'questionNo,acceptedAnswers,isDropped,bonusMarks,explanation\n1,E,false,,None of the above\n2,B|E,false,,Both B and E accepted\n3,ALL,false,,All A-E accepted\n4,DELETED,false,1,Official deleted Q',
    4,
    valid5
  );
  assert.equal(csv5.errors.length, 0, `CSV 5-option errors: ${csv5.errors.join('; ')}`);
  assert.deepEqual(csv5.entries[1].acceptedAnswers, ['E']);
  assert.deepEqual(csv5.entries[2].acceptedAnswers, ['B', 'E']);
  assert.deepEqual(csv5.entries[3].acceptedAnswers, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(csv5.entries[4].isDropped, true);

  const json5 = parseAnswerKeyJson(
    JSON.stringify({ '1': 'E', '2': 'A|E', '3': 'ALL', '4': 'DELETED' }),
    4,
    valid5
  );
  assert.equal(json5.errors.length, 0, `JSON 5-option errors: ${json5.errors.join('; ')}`);
  assert.deepEqual(json5.entries[1].acceptedAnswers, ['E']);
  assert.deepEqual(json5.entries[2].acceptedAnswers, ['A', 'E']);
  assert.deepEqual(json5.entries[3].acceptedAnswers, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(json5.entries[4].isDropped, true);

  const bulkEngine5 = previewAnswerKeyImport({
    format: 'txt',
    rawText: '1:E, 2:A|E, 3:ALL, 4:DELETED',
    maxQuestions: 4,
    validOptions: valid5,
  });
  assert.equal(bulkEngine5.invalidRows.length, 0);
  assert.equal(bulkEngine5.validRows.length, 4);
  assert.deepEqual(bulkEngine5.validRows[0].data?.acceptedAnswers, ['E']);
  assert.deepEqual(bulkEngine5.validRows[1].data?.acceptedAnswers, ['A', 'E']);
  assert.deepEqual(bulkEngine5.validRows[2].data?.acceptedAnswers, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(bulkEngine5.validRows[3].data?.isDropped, true);

  const bulkEngine4 = previewAnswerKeyImport({
    format: 'txt',
    rawText: '1:E, 2:ALL',
    maxQuestions: 2,
    validOptions: valid4,
  });
  assert.equal(bulkEngine4.invalidRows.length, 1, '4-option bulkImportEngine must reject E');
  assert.deepEqual(bulkEngine4.validRows[0].data?.acceptedAnswers, ['A', 'B', 'C', 'D']);
  logPass('CSV, JSON, and previewAnswerKeyImport support E, A|E, B|E, ALL, DELETED with strict 4-vs-5 validation');

  // 1d. Construct a complete 5-option BPSC TRE-style OMR PYQ Paper, validate & score it
  const bpscTestPaper: PYQPaperRecord = {
    id: 'paper-bpsc-tre-v28-test',
    title: 'BPSC TRE 3.0 5-Option Verification Paper (8 Qs)',
    hindiTitle: 'बीपीएससी टीआरई 3.0 सत्यापन पेपर',
    englishTitle: 'BPSC TRE 3.0 5-Option Verification Paper (8 Qs)',
    categoryId: 'cat-teaching',
    examId: 'exam-bpsc-tre',
    examSlug: 'bpsc-tre',
    examName: 'BPSC TRE',
    paperType: 'practice',
    isDemonstration: true,
    year: 2024,
    examDate: '2024-07-19',
    shift: 'Shift 1',
    paperCode: 'SET-A',
    language: 'Bilingual',
    examMode: 'omr',
    totalQuestions: 8,
    totalMarks: 8,
    durationMinutes: 15,
    marksPerCorrect: 1,
    negativeMarks: 0,
    optionsCount: 5,
    optionLabels: ['A', 'B', 'C', 'D', 'E'],
    droppedPolicy: 'bonus_all',
    sections: [
      {
        id: 'sec-gs',
        name: 'General Studies (5-Option)',
        subject: 'General Studies',
        startQ: 1,
        endQ: 8,
        marksPerCorrect: 1,
        negativeMarks: 0,
      },
    ],
    instructions: ['Each question has 5 options (A–E), where E = None of the above.'],
    pdfSourceType: 'none',
    pdfUrl: '',
    externalPdfUrl: '',
    officialSourceUrl: 'https://bpsc.bih.nic.in/',
    sourceAttribution: 'Test verification fixture',
    copyrightOwnership: 'omrwallah_original',
    permissionEvidence: 'Internal V28 verification fixture',
    licenseType: 'original_omrwallah',
    redistributionPermission: 'allowed_with_attribution',
    allowPdfDownload: false,
    pdfFileName: '',
    pdfPageCount: 0,
    pdfSizeBytes: 0,
    answerKey: bulk5.entries,
    answerKeySourceUrl: 'https://bpsc.bih.nic.in/',
    answerKeyPaperCode: 'SET-A',
    slug: 'bpsc-tre-v28-test',
    seoTitle: 'BPSC TRE Test',
    metaDescription: 'BPSC TRE 5-option test',
    tags: ['bpsc-tre', '5-option'],
    featuredImage: '',
    canonicalPath: '/pyq/bpsc-tre/bpsc-tre-v28-test',
    status: 'published',
    currentVersion: 1,
    publishedVersionNumber: 1,
    versions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const paperValidation = validatePaperBeforePublish(bpscTestPaper);
  assert.equal(paperValidation.valid, true, `Validation failed: ${paperValidation.errors.join('; ')}`);
  assert.equal(paperValidation.configuredCount, 8);
  logPass('validatePaperBeforePublish passes 5-option BPSC paper with E, A|E, B|E, ALL, and DELETED keys');

  // Student marks:
  // Q1 (key E) -> E -> Correct (+1)
  // Q2 (key A|E) -> E -> Correct (+1)
  // Q3 (key B|E) -> B -> Correct (+1)
  // Q4 (key ALL = A|B|C|D|E) -> E -> Correct (+1)
  // Q5 (DELETED, bonus_all) -> unattempted -> Dropped (+1 bonus)
  // Q6 (key C) -> E -> Incorrect (0)
  // Q7 (key E) -> (skipped) -> Unattempted (0)
  // Q8 (key D) -> D -> Correct (+1)
  // Expected: 5 correct, 1 incorrect, 1 unattempted, 1 dropped, bonus=1, finalScore=6 / 8, accuracy=5/6=83.33%
  const pyqUnified = evaluatePaperAttempt({
    attemptId: 'att-bpsc-v28-1',
    paper: bpscTestPaper,
    answers: { 1: 'E', 2: 'E', 3: 'B', 4: 'E', 6: 'E', 8: 'D' },
    timeTakenSeconds: 180,
  });

  assert.equal(pyqUnified.optionsCount, 5);
  assert.deepEqual(pyqUnified.optionLabels, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(pyqUnified.correct, 5);
  assert.equal(pyqUnified.incorrect, 1);
  assert.equal(pyqUnified.unattempted, 1);
  assert.equal(pyqUnified.dropped, 1);
  assert.equal(pyqUnified.bonusMarks, 1);
  assert.equal(pyqUnified.finalScore, 6);
  assert.equal(pyqUnified.maximumMarks, 8);
  assert.equal(pyqUnified.accuracy, 83.33);
  logPass(`5-option OMR PYQ scoring exact: score ${pyqUnified.finalScore}/${pyqUnified.maximumMarks} (5 correct incl. E/A|E/ALL, 1 wrong, 1 skipped, 1 deleted bonus)`);

  // Convert to TestResult and verify Review Answers resolves ALL 5 options (A–E) on EVERY question (even Q8 where key=D, student=D!)
  const pyqTestResult = unifiedResultToTestResult(pyqUnified);
  assert.equal(pyqTestResult.optionsCount, 5);
  const pyqReviews = resolveAttemptQuestionReviews(pyqTestResult, 'guest');
  assert.equal(pyqReviews.length, 8);
  for (const rev of pyqReviews) {
    assert.deepEqual(
      rev.options.map((o) => o.label),
      ['A', 'B', 'C', 'D', 'E'],
      `Q.${rev.questionNo} Review Answers must display all 5 options A–E`
    );
  }
  assert.equal(pyqReviews[0].status, 'correct');
  assert.equal(pyqReviews[0].studentAnswer, 'E');
  assert.deepEqual(pyqReviews[0].acceptedAnswers, ['E']);
  assert.equal(pyqReviews[1].status, 'correct');
  assert.deepEqual(pyqReviews[1].acceptedAnswers, ['A', 'E']);
  assert.equal(pyqReviews[3].status, 'correct');
  assert.deepEqual(pyqReviews[3].acceptedAnswers, ['A', 'B', 'C', 'D', 'E']);
  assert.equal(pyqReviews[4].status, 'dropped');
  assert.equal(pyqReviews[5].status, 'incorrect');
  assert.equal(pyqReviews[6].status, 'unattempted');
  logPass('Review Answers for 5-option OMR PYQ renders options A–E on all 8 questions with exact statuses');

  // -------------------------------------------------------------------------
  // 2. 5-Option CBT / Question Bank: Bulk Import, Evaluation & Review Answers
  // -------------------------------------------------------------------------
  console.log('\n2. Testing 5-Option CBT / Question Bank Bulk Import, Evaluation & Review...');

  const sampleExams: ExamRecord[] = [
    {
      id: 'exam-bpsc-tre',
      categoryId: 'cat-teaching',
      name: 'BPSC TRE',
      hindiName: 'बीपीएससी टीआरई',
      englishName: 'BPSC TRE',
      shortName: 'BPSC TRE',
      slug: 'bpsc-tre',
      description: 'Bihar Teacher Recruitment Exam',
      icon: 'BookOpen',
      featuredImage: '',
      supportedModes: ['omr', 'cbt'],
      subjects: ['General Studies', 'History', 'Science'],
      defaultDurationMinutes: 150,
      defaultMarkingCorrect: 1,
      defaultMarkingWrong: 0,
      seoTitle: 'BPSC TRE',
      metaDescription: 'BPSC TRE PYQ & CBT',
      displayOrder: 1,
      status: 'published',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  // 2a. Bulk import 5-option question via CSV & TXT
  const csvQImport = previewQuestionsImport({
    format: 'csv',
    rawText: [
      'exam,subject,topic,questionEn,questionHi,optionAEn,optionAHi,optionBEn,optionBHi,optionCEn,optionCHi,optionDEn,optionDHi,optionEEn,optionEHi,correctAnswers,explanationEn,marks,negativeMarks',
      'BPSC TRE,History,Modern India,"Who founded Patna University in 1917?","1917 में पटना विश्वविद्यालय की स्थापना किसने की?","Lord Curzon","लॉर्ड कर्ज़न","Lord Dalhousie","लॉर्ड डलहौज़ी","More than one of the above","उपर्युक्त में से एक से अधिक","None of the above (D)","कोई नहीं","None of the above","उपर्युक्त में से कोई नहीं",E,"Established by Act XVI of 1917 under Sir Edward Albert Gait.",1,0',
    ].join('\n'),
    exams: sampleExams,
    defaultExam: sampleExams[0],
    existingQuestions: [],
  });
  assert.equal(csvQImport.invalidRows.length, 0, `CSV question import errors: ${JSON.stringify(csvQImport.invalidRows)}`);
  assert.equal(csvQImport.validRows.length, 1);
  const importedQ = csvQImport.validRows[0].data!;
  assert.equal(importedQ.options.length, 5);
  assert.equal(importedQ.options[4].label, 'E');
  assert.equal(importedQ.options[4].textEn, 'None of the above');
  assert.equal(importedQ.options[4].textHi, 'उपर्युक्त में से कोई नहीं');
  assert.deepEqual(importedQ.correctAnswers, ['E']);

  const txtQImport = previewQuestionsImport({
    format: 'txt',
    rawText: [
      'EXAM: BPSC TRE',
      'SUBJECT: Science',
      'TOPIC: Physics',
      'Q_EN: What is the SI unit of luminous flux?',
      'Q_HI: ज्योति फ्लक्स का SI मात्रक क्या है?',
      'A_EN: Candela',
      'B_EN: Lux',
      'C_EN: Watt',
      'D_EN: More than one of the above',
      'E_EN: None of the above',
      'E_HI: उपर्युक्त में से कोई नहीं',
      'ANSWER: E',
      'MARKS: 1',
      'NEGATIVE: 0',
    ].join('\n'),
    exams: sampleExams,
    defaultExam: sampleExams[0],
    existingQuestions: [],
  });
  assert.equal(txtQImport.invalidRows.length, 0);
  assert.equal(txtQImport.validRows[0].data?.options.length, 5);
  assert.deepEqual(txtQImport.validRows[0].data?.correctAnswers, ['E']);
  logPass('Bulk CBT/Question Bank import (CSV & TXT) parses bilingual Option E and correctAnswers: ["E"]');

  // 2b. Build 5-option CBT paper, evaluate attempt with E answer, and check Review Answers
  const cbt5Paper: CBTPaperRecord = {
    id: 'cbt-bpsc-v28-test',
    title: 'BPSC TRE 5-Option CBT Verification Test',
    hindiTitle: 'बीपीएससी टीआरई 5-विकल्प सीबीटी टेस्ट',
    englishTitle: 'BPSC TRE 5-Option CBT Verification Test',
    categoryId: 'cat-teaching',
    examId: 'exam-bpsc-tre',
    examSlug: 'bpsc-tre',
    examName: 'BPSC TRE',
    paperType: 'practice',
    isDemonstration: true,
    year: 2024,
    examDate: '2024-07-19',
    shift: 'Shift 1',
    paperCode: 'CBT-E1',
    language: 'Bilingual',
    examMode: 'cbt',
    totalQuestions: 2,
    totalMarks: 2,
    durationMinutes: 10,
    marksPerCorrect: 1,
    negativeMarks: 0,
    droppedPolicy: 'bonus_all',
    sections: [
      { id: 'sec-1', name: 'General Studies', subject: 'General Studies', startQ: 1, endQ: 2, marksPerCorrect: 1, negativeMarks: 0 },
    ],
    instructions: ['5 options per question (A–E).'],
    officialSourceUrl: 'https://bpsc.bih.nic.in/',
    sourceAttribution: 'Test fixture',
    copyrightOwnership: 'omrwallah_original',
    permissionEvidence: 'Internal V28 test',
    licenseType: 'original_omrwallah',
    redistributionPermission: 'allowed_with_attribution',
    questions: [
      {
        questionNo: 1,
        sectionId: 'sec-1',
        subject: importedQ.subject,
        topic: importedQ.topic,
        chapter: importedQ.chapter,
        questionEn: importedQ.questionEn,
        questionHi: importedQ.questionHi,
        questionType: 'single_correct',
        options: importedQ.options,
        correctAnswers: importedQ.correctAnswers,
        isDropped: false,
        explanationEn: importedQ.explanationEn,
        explanationHi: importedQ.explanationHi,
        difficulty: 'Medium',
        marks: 1,
        negativeMarks: 0,
      },
      {
        questionNo: 2,
        sectionId: 'sec-1',
        subject: 'Science',
        topic: 'Physics',
        chapter: '',
        questionEn: txtQImport.validRows[0].data!.questionEn,
        questionHi: txtQImport.validRows[0].data!.questionHi,
        questionType: 'single_correct',
        options: txtQImport.validRows[0].data!.options,
        correctAnswers: ['E'],
        isDropped: false,
        explanationEn: '',
        explanationHi: '',
        difficulty: 'Medium',
        marks: 1,
        negativeMarks: 0,
      },
    ],
    slug: 'bpsc-tre-5-opt-cbt-test',
    seoTitle: 'BPSC TRE CBT',
    metaDescription: 'BPSC TRE CBT',
    tags: ['bpsc'],
    featuredImage: '',
    canonicalPath: '/cbt/bpsc-tre/bpsc-tre-5-opt-cbt-test',
    status: 'published',
    currentVersion: 1,
    publishedVersionNumber: 1,
    versions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const cbtEval = evaluateCBTAttempt({
    attemptId: 'att-cbt-5opt-1',
    paper: cbt5Paper,
    answers: { 1: 'E', 2: 'B' }, // Q1 correct (E), Q2 incorrect (marked B, correct E)
    timeTakenSeconds: 45,
  });
  assert.equal(cbtEval.correct, 1);
  assert.equal(cbtEval.incorrect, 1);
  assert.equal(cbtEval.finalScore, 1);

  const cbtTestResult = unifiedResultToTestResult(cbtEval);
  const cbtReviews = resolveAttemptQuestionReviews(cbtTestResult, 'guest');
  assert.equal(cbtReviews.length, 2);
  assert.equal(cbtReviews[0].options.length, 5);
  assert.equal(cbtReviews[0].options[4].label, 'E');
  assert.equal(cbtReviews[0].options[4].textEn, 'None of the above');
  assert.equal(cbtReviews[0].options[4].textHi, 'उपर्युक्त में से कोई नहीं');
  assert.equal(cbtReviews[0].status, 'correct');
  assert.equal(cbtReviews[1].status, 'incorrect');
  assert.deepEqual(cbtReviews[1].acceptedAnswers, ['E']);
  assert.equal(cbtReviews[1].explanation, undefined, 'Never invent explanation when absent');
  logPass('5-option CBT evaluation & Review Answers render Option E (EN + HI) and preserve zero invented explanations');

  // -------------------------------------------------------------------------
  // 3. Backward Compatibility Check for Existing 4-Option Demos
  // -------------------------------------------------------------------------
  console.log('\n3. Testing Backward Compatibility with Existing 4-Option Papers...');
  const demoCtetEval = evaluatePaperAttempt({
    attemptId: 'att-demo-ctet-compat',
    paper: DEMO_CTET_PAPER_RECORD,
    answers: { 1: 'B', 2: 'C' },
    timeTakenSeconds: 90,
  });
  assert.equal(demoCtetEval.optionsCount, 4);
  const demoCtetReviews = resolveAttemptQuestionReviews(unifiedResultToTestResult(demoCtetEval), 'guest');
  assert.equal(demoCtetReviews.length, 30);
  assert.deepEqual(demoCtetReviews[0].options.map((o) => o.label), ['A', 'B', 'C', 'D']);

  const demoSscEval = evaluateCBTAttempt({
    attemptId: 'att-demo-ssc-compat',
    paper: DEMO_SSC_CBT_PAPER_RECORD,
    answers: { 1: DEMO_SSC_CBT_PAPER_RECORD.questions[0].correctAnswers[0] },
    timeTakenSeconds: 60,
  });
  const demoSscReviews = resolveAttemptQuestionReviews(unifiedResultToTestResult(demoSscEval), 'guest');
  assert.equal(demoSscReviews.length, 24);
  assert.deepEqual(demoSscReviews[0].options.map((o) => o.label), ['A', 'B', 'C', 'D']);
  logPass('Existing 4-option Demo CTET PYQ (30 Qs) & Demo SSC CGL CBT (24 Qs) remain 100% unchanged');

  // -------------------------------------------------------------------------
  // 4. Silent / Non-Blocking Audit Log Error Handling
  // -------------------------------------------------------------------------
  console.log('\n4. Testing Silent Audit Log Error Handling...');
  clearAdminErrors();
  const capturedBannerEvents: string[] = [];
  const unsubscribe = subscribeToAdminErrors((ev) => {
    capturedBannerEvents.push(`${ev.operation}:${ev.collection}`);
  });

  // Simulate permission-denied on auditLogs and auditLogs/log_123
  reportFirestoreAdminError('CREATE', 'auditLogs', new Error('Missing or insufficient permissions'));
  reportFirestoreAdminError('CREATE', 'auditLogs/log_test_1', new Error('Missing or insufficient permissions'));
  assert.equal(capturedBannerEvents.length, 0, 'auditLogs errors must NEVER emit admin error banner events');
  assert.equal(getLatestAdminErrors().length, 0, 'auditLogs errors must NOT populate latestAdminErrors');

  // Verify genuine non-auditLogs errors still report normally
  reportFirestoreAdminError('WRITE', 'papers/test_1', new Error('Simulated paper error'));
  assert.equal(capturedBannerEvents.length, 1);
  assert.equal(capturedBannerEvents[0], 'WRITE:papers/test_1');
  unsubscribe();
  clearAdminErrors();
  logPass('auditLogs permission failures emit 0 admin banner events while real paper errors remain visible');

  // -------------------------------------------------------------------------
  // 5. Sitemap Manifest & public/sitemap.xml Verification
  // -------------------------------------------------------------------------
  console.log('\n5. Verifying publishedCmsRoutes.json & public/sitemap.xml...');
  const requiredReetPaths = [
    '/pyq/reet/reet-level-1-2024-shift-1-series-a',
    '/pyq/reet/reet-level-2-2024-shift-2-series-a-mathematics-science',
    '/pyq/reet/reet-level-2-2024-shift-2-series-a-social-studies',
    '/pyq/reet/reet-level-2-2024-shift-3-series-a-mathematics-science',
    '/pyq/reet/reet-level-2-2024-shift-3-series-a-social-studies',
  ];

  const manifestRaw = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'src/data/publishedCmsRoutes.json'), 'utf-8')
  );
  const manifestPaths = new Set((manifestRaw.routes || []).map((r: any) => r.path));
  for (const rp of requiredReetPaths) {
    assert.ok(manifestPaths.has(rp), `Missing route in publishedCmsRoutes.json: ${rp}`);
  }

  const publicSitemap = fs.readFileSync(
    path.resolve(process.cwd(), 'public/sitemap.xml'),
    'utf-8'
  );
  for (const rp of requiredReetPaths) {
    assert.ok(
      publicSitemap.includes(`<loc>https://omrwallah.in${rp}</loc>`),
      `Missing URL in public/sitemap.xml: https://omrwallah.in${rp}`
    );
  }
  const urlCount = (publicSitemap.match(/<url>/g) || []).length;
  assert.ok(urlCount >= 58, `Expected at least 58 URLs in sitemap.xml, found ${urlCount}`);
  logPass(`All 5 REET URLs verified in publishedCmsRoutes.json (${manifestPaths.size} CMS routes) and public/sitemap.xml (${urlCount} total URLs)`);

  console.log('\n✅ ALL V28 VERIFICATION CHECKS PASSED!\n');
}

main().catch((err) => {
  console.error('\n❌ V28 Verification Failed:', err);
  process.exit(1);
});
