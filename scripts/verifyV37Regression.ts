import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildTestResultPayload,
  applyServerEvaluationToUnifiedResult,
} from '../src/services/omrFirebaseService';
import {
  resolveAnswerKeyStatus,
  unifiedResultToTestResult,
} from '../src/utils/unifiedScoringEngine';
import { evaluatePracticeAttempt } from '../src/utils/practiceEngine';
import { buildRecentActivity } from '../src/services/studentWorkspaceService';
import type { TestResult } from '../src/types/omr';
import type { UnifiedAttemptResult } from '../src/types/pyq';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 1. Parse firestore.rules & verify P0 Firebase Cloud Sync compatibility
// ---------------------------------------------------------------------------
const rulesText = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
const allowlistMatch = rulesText.match(
  /function\s+hasAllowedTestResultKeys\(\)\s*\{[\s\S]*?hasOnly\(\[([\s\S]*?)\]\);/
);
assert.ok(allowlistMatch, 'Could not locate hasAllowedTestResultKeys() in firestore.rules');
const allowedTestResultKeys = new Set(
  Array.from(allowlistMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1])
);

test('P0 Rules: privileged server verification fields are excluded from client-writable test_results', () => {
  for (const forbidden of ['verifiedByServer', 'serverEvaluationId', 'scoringSource', 'isAdmin', 'role', 'plan']) {
    assert.equal(
      allowedTestResultKeys.has(forbidden),
      false,
      `Forbidden key "${forbidden}" must NOT be in hasAllowedTestResultKeys()`
    );
  }
  for (const required of [
    'evaluatedQuestionsCount',
    'notEvaluated',
    'answerKeyStatus',
    'optionsCount',
    'evaluationPending',
    'createdAt',
    'updatedAt',
  ]) {
    assert.equal(
      allowedTestResultKeys.has(required),
      true,
      `Expected key "${required}" in hasAllowedTestResultKeys()`
    );
  }
});

test('P0 Rules: ownership, default-deny, competitiveAnswerKeys, serverEvaluations, and attempts protections remain intact', () => {
  assert.match(rulesText, /match\s+\/test_results\/\{resultId\}[\s\S]*?isValidTestResult\(\)/);
  assert.match(rulesText, /match\s+\/competitiveAnswerKeys\/\{keyId\}\s*\{\s*allow read, write: if isSuperAdmin\(\);/);
  assert.match(rulesText, /match\s+\/serverEvaluations\/\{evaluationId\}[\s\S]*?allow create, update: if false;/);
  assert.match(rulesText, /match\s+\/attempts\/\{attemptId\}[\s\S]*?!\('serverAuthorized' in incoming\(\)\)/);
  assert.match(rulesText, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

const baseTestResult = (overrides: Partial<TestResult> & Record<string, unknown> = {}): TestResult =>
  ({
    id: 'res_user1_123',
    attemptId: 'att_123',
    sheetId: 'practice-omr',
    paperId: 'paper-ctet-1',
    examMode: 'omr',
    testName: 'CTET Mock Practice',
    date: '22 Dec 2026',
    totalQuestions: 5,
    attempted: 4,
    correct: 1,
    wrong: 1,
    unattempted: 1,
    notEvaluated: 2,
    evaluatedQuestionsCount: 3,
    answerKeyStatus: 'partial',
    evaluationPending: true,
    optionsCount: 4,
    score: 3,
    maxScore: 12,
    markingCorrect: 4,
    markingWrong: -1,
    accuracy: 50,
    percentage: 25,
    timeTaken: '03:15',
    answers: { 1: 'A', 2: 'B', 4: 'C', 5: 'D' },
    answerKey: { 1: 'A', 2: 'C', 3: 'D' },
    sectionPerformance: [
      {
        sectionName: 'General',
        startQ: 1,
        endQ: 5,
        totalQuestions: 5,
        correct: 1,
        wrong: 1,
        unattempted: 1,
        notEvaluated: 2,
        score: 3,
        maxScore: 12,
        accuracy: 50,
      },
    ],
    subjectWise: [],
    questionReviews: [],
    ...overrides,
  }) as TestResult;

test('P0 Rules & Sync: optionsCount accepts integers 2..6 and omits invalid values', () => {
  assert.match(
    rulesText,
    /!\('optionsCount' in incoming\(\)\)\s*\|\|\s*incoming\(\)\.optionsCount in \[2,\s*3,\s*4,\s*5,\s*6\]/
  );
  for (const valid of [2, 3, 4, 5, 6] as const) {
    const payload = buildTestResultPayload(
      baseTestResult({ optionsCount: valid }),
      'res_opt_valid',
      'uid_owner_1'
    ) as unknown as Record<string, unknown>;
    assert.equal(payload.optionsCount, valid, `optionsCount=${valid} must be preserved`);
  }
  for (const invalid of [0, 1, 7, 4.5, undefined]) {
    const payload = buildTestResultPayload(
      baseTestResult({ optionsCount: invalid as unknown as TestResult['optionsCount'] }),
      'res_opt_invalid',
      'uid_owner_1'
    ) as unknown as Record<string, unknown>;
    assert.equal('optionsCount' in payload, false, `optionsCount=${String(invalid)} must be omitted`);
  }
});

test('P0 Sync: buildTestResultPayload strictly matches firestore.rules allowlist across complete/partial/missing/legacy/spoofed inputs', () => {
  const cases: Array<TestResult> = [
    baseTestResult({ answerKeyStatus: 'complete', notEvaluated: 0, evaluatedQuestionsCount: 5, evaluationPending: false }),
    baseTestResult({ answerKeyStatus: 'partial' }),
    baseTestResult({ answerKeyStatus: 'missing', evaluatedQuestionsCount: 0, notEvaluated: 5, score: 0, maxScore: 0 }),
    baseTestResult({ answerKeyStatus: undefined, optionsCount: undefined, paperId: undefined, examMode: undefined }),
    baseTestResult({
      verifiedByServer: true,
      serverEvaluationId: 'srv_fake_999',
      scoringSource: 'server_verified',
      isAdmin: true,
      role: 'super_admin',
      plan: 'enterprise',
    } as Partial<TestResult> & Record<string, unknown>),
  ];

  for (const input of cases) {
    const payload = buildTestResultPayload(input, 'res_user1_999', 'uid_owner_1') as unknown as Record<string, unknown>;
    assert.equal(payload.userId, 'uid_owner_1');
    assert.equal(payload.id, 'res_user1_999');
    for (const key of Object.keys(payload)) {
      assert.equal(
        allowedTestResultKeys.has(key),
        true,
        `Payload emitted disallowed Firestore key "${key}"`
      );
    }
    assert.equal('verifiedByServer' in payload, false);
    assert.equal('serverEvaluationId' in payload, false);
    assert.equal('scoringSource' in payload, false);
    assert.equal('isAdmin' in payload, false);
    assert.equal('role' in payload, false);
    assert.equal('plan' in payload, false);
    assert.equal(typeof payload.createdAt, 'string');
    assert.equal(typeof payload.updatedAt, 'string');
  }
});

test('P0 Sync: update preserves existing createdAt and refreshes updatedAt', () => {
  const originalCreatedAt = '2026-01-10T08:00:00.000Z';
  const input = baseTestResult({ createdAt: originalCreatedAt } as Partial<TestResult> & Record<string, unknown>);
  const payload = buildTestResultPayload(input, 'res_user1_123', 'uid_owner_1');
  assert.equal(payload.createdAt, originalCreatedAt);
  assert.notEqual(payload.updatedAt, originalCreatedAt);
});

// ---------------------------------------------------------------------------
// 2. P0 Competitive Server Scoring compatibility
// ---------------------------------------------------------------------------
const baseCompetitiveAttempt = (): UnifiedAttemptResult => ({
  id: 'pyq_comp_1',
  attemptId: 'att_comp_1',
  paperId: 'neet-locked-1',
  paperVersion: 1,
  examId: 'neet',
  examSlug: 'neet',
  examName: 'NEET',
  examCategory: 'Medical',
  paperType: 'mock',
  examMode: 'omr',
  isDemonstration: false,
  paperTitle: 'NEET Competitive Mock',
  date: '22 Dec 2026',
  submittedAt: '2026-12-22T04:00:00.000Z',
  totalQuestions: 5,
  attempted: 4,
  correct: 0,
  incorrect: 0,
  unattempted: 0,
  dropped: 0,
  notEvaluated: 5,
  evaluatedQuestionsCount: 0,
  answerKeyStatus: 'missing',
  maximumMarks: 0,
  positiveMarks: 0,
  negativeMarks: 0,
  bonusMarks: 0,
  finalScore: 0,
  percentage: 0,
  accuracy: 0,
  timeTakenSeconds: 120,
  timeTakenFormatted: '02:00',
  durationMinutes: 20,
  marksPerCorrect: 4,
  negativeMarkingPerWrong: -1,
  droppedPolicy: 'bonus_all',
  droppedPolicyExplanation: 'Full marks awarded for dropped questions.',
  answers: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' },
  sectionPerformance: [],
  subjectPerformance: [],
  questionReviews: [],
  verifiedByServer: false,
  scoringSource: 'client_practice',
});

test('P0 Server Scoring: verified hidden-key competitive result stays complete and never exposes keys', () => {
  const verified = applyServerEvaluationToUnifiedResult(baseCompetitiveAttempt(), {
    ok: true,
    verifiedByServer: true,
    evaluationId: 'srv_eval_abc',
    totalQuestions: 5,
    score: 11,
    maxScore: 20,
    percentage: 55,
    accuracy: 75,
    correct: 3,
    wrong: 1,
    unattempted: 1,
    dropped: 0,
    attempted: 4,
  });

  assert.equal(verified.verifiedByServer, true);
  assert.equal(verified.serverEvaluationId, 'srv_eval_abc');
  assert.equal(verified.scoringSource, 'server_verified');
  assert.equal(verified.answerKeyStatus, 'complete');
  assert.equal(verified.evaluatedQuestionsCount, 5);
  assert.equal(verified.notEvaluated, 0);
  assert.equal(verified.questionReviews.length, 0);

  const keyMeta = resolveAnswerKeyStatus(verified);
  assert.deepEqual(keyMeta, { status: 'complete', evaluatedCount: 5, notEvaluatedCount: 0 });

  const tr = unifiedResultToTestResult(verified);
  assert.equal(tr.answerKeyStatus, 'complete');
  assert.equal(tr.evaluatedQuestionsCount, 5);
  assert.equal(tr.notEvaluated, 0);
  assert.equal(tr.evaluationPending, false);
  assert.equal(tr.verifiedByServer, true);
  assert.equal(tr.scoringSource, 'server_verified');
  assert.deepEqual(tr.answerKey, {});

  // Cloud payload strips server-verification fields even from a verified TestResult
  const cloudPayload = buildTestResultPayload(tr, 'res_comp_1', 'uid_owner_1') as unknown as Record<string, unknown>;
  assert.equal('verifiedByServer' in cloudPayload, false);
  assert.equal('serverEvaluationId' in cloudPayload, false);
  assert.equal('scoringSource' in cloudPayload, false);
});

test('P0 Server Scoring: server unavailable or unverified response never fabricates verifiedByServer', () => {
  const spoofedBase: UnifiedAttemptResult = {
    ...baseCompetitiveAttempt(),
    verifiedByServer: true,
    serverEvaluationId: 'stale_id',
    scoringSource: 'server_verified',
  };

  for (const res of [
    null,
    { ok: false, unavailable: true, verifiedByServer: false, error: 'offline' },
    { ok: true, verifiedByServer: false, evaluationId: 'srv_1' },
    { ok: true, verifiedByServer: true, evaluationId: '' },
  ]) {
    const out = applyServerEvaluationToUnifiedResult(spoofedBase, res);
    assert.equal(out.verifiedByServer, false);
    assert.equal(out.scoringSource, 'client_practice');
    assert.equal(out.serverEvaluationId, undefined);
  }
});

// ---------------------------------------------------------------------------
// 3. P1 Normal Online OMR Practice scoring & Dashboard Recent Activity
// ---------------------------------------------------------------------------
test('P1 OMR Practice: exact Ritik partial key case (5Q, 3 keyed, 1 correct, 1 wrong, +4/-1)', () => {
  const out = evaluatePracticeAttempt({
    totalQuestions: 5,
    markingCorrect: 4,
    markingWrong: -1,
    answers: { 1: 'A', 2: 'B', 4: 'C' }, // Q1 right, Q2 wrong, Q3 blank keyed, Q4 answered unkeyed, Q5 blank unkeyed
    answerKey: { 1: 'A', 2: 'C', 3: 'D' },
    sections: [
      { name: 'Sec A', startQ: 1, endQ: 3 },
      { name: 'Sec B', startQ: 4, endQ: 5 },
    ],
  });

  assert.equal(out.totalQuestions, 5);
  assert.equal(out.evaluatedQuestionsCount, 3);
  assert.equal(out.notEvaluated, 2);
  assert.equal(out.correct, 1);
  assert.equal(out.wrong, 1);
  assert.equal(out.unattempted, 1);
  assert.equal(out.score, 3);
  assert.equal(out.maxScore, 12);
  assert.equal(out.percentage, 25);
  assert.equal(out.accuracy, 50);
  assert.equal(out.answerKeyStatus, 'partial');
  assert.equal(out.evaluationPending, true);

  assert.ok(out.sectionPerformance && out.sectionPerformance.length === 2);
  assert.equal(out.sectionPerformance[0].maxScore, 12);
  assert.equal(out.sectionPerformance[0].notEvaluated, 0);
  assert.equal(out.sectionPerformance[1].maxScore, 0);
  assert.equal(out.sectionPerformance[1].notEvaluated, 2);
  assert.equal(out.sectionPerformance[1].unattempted, 0);
});

test('P1 OMR Practice: missing answer key returns Not Evaluated zeroes (no fake maxScore or accuracy)', () => {
  const out = evaluatePracticeAttempt({
    totalQuestions: 5,
    markingCorrect: 4,
    markingWrong: -1,
    answers: { 1: 'A', 2: 'B', 3: 'C' },
    answerKey: {},
  });

  assert.equal(out.answerKeyStatus, 'missing');
  assert.equal(out.evaluatedQuestionsCount, 0);
  assert.equal(out.notEvaluated, 5);
  assert.equal(out.unattempted, 0);
  assert.equal(out.attempted, 3);
  assert.equal(out.score, 0);
  assert.equal(out.maxScore, 0);
  assert.equal(out.percentage, 0);
  assert.equal(out.accuracy, 0);
  assert.equal(out.evaluationPending, true);
});

test('P1 OMR Practice: complete answer key preserves full maxScore=20', () => {
  const out = evaluatePracticeAttempt({
    totalQuestions: 5,
    markingCorrect: 4,
    markingWrong: -1,
    answers: { 1: 'A', 2: 'B', 3: 'C', 4: 'D' },
    answerKey: { 1: 'A', 2: 'B', 3: 'A', 4: 'D', 5: 'A' },
  });

  assert.equal(out.answerKeyStatus, 'complete');
  assert.equal(out.evaluatedQuestionsCount, 5);
  assert.equal(out.notEvaluated, 0);
  assert.equal(out.correct, 3);
  assert.equal(out.wrong, 1);
  assert.equal(out.unattempted, 1);
  assert.equal(out.score, 11);
  assert.equal(out.maxScore, 20);
  assert.equal(out.percentage, 55);
  assert.equal(out.accuracy, 75);
  assert.equal(out.evaluationPending, false);
});

test('P1 Dashboard Recent Activity: missing-key attempt shows "Not Evaluated — answer key nahi di gayi" and no 0% or 0/0', () => {
  const feed = buildRecentActivity(
    [
      {
        id: 'att_missing',
        title: 'Local PDF Paper',
        examName: 'Local Practice',
        mode: 'omr',
        modeLabel: 'OMR',
        date: '22 Dec 2026',
        timestamp: 1734840000000,
        totalQuestions: 5,
        attempted: 3,
        correct: 0,
        wrong: 0,
        unattempted: 0,
        dropped: 0,
        notEvaluated: 5,
        evaluatedQuestionsCount: 0,
        answerKeyStatus: 'missing',
        score: 0,
        maxScore: 0,
        percentage: 0,
        accuracy: 0,
        timeTaken: '01:00',
        timeTakenSeconds: 60,
        testResult: baseTestResult({ answerKeyStatus: 'missing' }),
      },
    ],
    [],
    []
  );

  assert.equal(feed.length, 1);
  assert.equal(
    feed[0].subtitle,
    'OMR • Not Evaluated — answer key nahi di gayi • 3/5 answered'
  );
  assert.doesNotMatch(feed[0].subtitle, /0% accuracy/i);
  assert.doesNotMatch(feed[0].subtitle, /0\/0/);
  assert.doesNotMatch(feed[0].subtitle, /0%/);
});

test('P1 Partial Key: 3 correct out of 12 evaluable gives exactly 25% score/accuracy and unkeyed stay Not Evaluated', () => {
  // 15 total questions: 12 with answer key, 3 without answer key
  // Student answers 14 questions:
  // Keyed (1..12): Q1, Q2, Q3 correct (3), Q4..Q12 wrong (9). Score = 3 * 1 = 3 out of 12. Acc = 3/12 = 25%.
  // Unkeyed (13..15): Q13, Q14 answered (Not Evaluated), Q15 blank (unattempted unkeyed = Not Evaluated).
  const answerKey: Record<number, string> = {};
  const studentAnswers: Record<number, string> = {};
  for (let i = 1; i <= 12; i++) {
    answerKey[i] = 'A';
    studentAnswers[i] = i <= 3 ? 'A' : 'B'; // 3 correct, 9 incorrect
  }
  studentAnswers[13] = 'C';
  studentAnswers[14] = 'D';
  // Q15 is blank

  const out = evaluatePracticeAttempt({
    totalQuestions: 15,
    markingCorrect: 1,
    markingWrong: 0,
    answers: studentAnswers,
    answerKey,
    sections: [
      { name: 'Keyed Section', startQ: 1, endQ: 12 },
      { name: 'Unkeyed Section', startQ: 13, endQ: 15 },
    ],
  });

  assert.equal(out.answerKeyStatus, 'partial');
  assert.equal(out.totalQuestions, 15);
  assert.equal(out.attempted, 14);
  assert.equal(out.evaluatedQuestionsCount, 12);
  assert.equal(out.notEvaluated, 3);
  assert.equal(out.correct, 3);
  assert.equal(out.wrong, 9);
  assert.equal(out.unattempted, 0); // No keyed questions were unattempted
  assert.equal(out.score, 3);
  assert.equal(out.maxScore, 12);
  assert.equal(out.percentage, 25);
  assert.equal(out.accuracy, 25); // 3 correct / 12 attempted keyed = 25%

  // Check section performance
  assert.equal(out.sectionPerformance?.[0].score, 3);
  assert.equal(out.sectionPerformance?.[0].maxScore, 12);
  assert.equal(out.sectionPerformance?.[0].accuracy, 25);
  assert.equal(out.sectionPerformance?.[0].notEvaluated, 0);

  // Unkeyed section has maxScore 0, notEvaluated 3, and NO fake 0%
  assert.equal(out.sectionPerformance?.[1].score, 0);
  assert.equal(out.sectionPerformance?.[1].maxScore, 0);
  assert.equal(out.sectionPerformance?.[1].notEvaluated, 3);
  assert.equal(out.sectionPerformance?.[1].correct, 0);
  assert.equal(out.sectionPerformance?.[1].wrong, 0);
});

// ---------------------------------------------------------------------------
// 4. P2 Cleanup: zero leftover .tmp* files in public/images/omr/ and dist/images/omr/
// ---------------------------------------------------------------------------
test('P2 Cleanup: no leftover .tmp* files in public/images/omr/ or dist/images/omr/', () => {
  for (const dir of ['public/images/omr', 'dist/images/omr']) {
    const abs = path.resolve(dir);
    if (!fs.existsSync(abs)) continue;
    const leftovers = fs.readdirSync(abs).filter((name) => name.includes('.tmp'));
    assert.deepEqual(leftovers, [], `Found leftover temp files in ${dir}: ${leftovers.join(', ')}`);
  }
});

console.log(`\nV37 regression suite passed: ${passed}/${passed} tests.`);
