/**
 * Verification: student-testing fixes (2026-12-30 night)
 * - Server scoring merge: review me accepted answers + section
 *   performance merged reviews se bane (pehle Accepted "—",
 *   section Not Evaluated / dashboard 0%).
 * - Key hi na ho to jhootha score kabhi nahi (missing status).
 * Run: npx tsx scripts/verifyStudentTestingFixes.ts
 */
import { applyServerEvaluationToUnifiedResult } from '../src/services/omrFirebaseService';
import { evaluateUnifiedAttempt, resolveAnswerKeyStatus } from '../src/utils/unifiedScoringEngine';

let passed = 0;
let failed = 0;
function assert(condition: boolean, label: string, detail?: string): void {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

// Client evaluation: question text hai, key nahi (server-only scoring)
const base = evaluateUnifiedAttempt({
  attemptId: 'att-1',
  paperId: 'paper-1',
  paperVersion: 1,
  examId: 'exam-ctet',
  examSlug: 'ctet',
  examName: 'CTET',
  examCategory: 'cat-teaching',
  paperType: 'pyq',
  examMode: 'cbt',
  isDemonstration: false,
  paperTitle: 'CTET Test Paper',
  totalQuestions: 4,
  durationMinutes: 150,
  timeTakenSeconds: 600,
  marksPerCorrect: 1,
  negativeMarks: 0,
  droppedPolicy: 'bonus_all',
  sections: [
    { id: 's1', name: 'Part I', subject: 'CDP', startQ: 1, endQ: 2, marksPerCorrect: 1, negativeMarks: 0 },
    { id: 's2', name: 'Part II', subject: 'Maths', startQ: 3, endQ: 4, marksPerCorrect: 1, negativeMarks: 0 },
  ],
  answers: { 1: 'A', 2: 'B', 3: 'C' },
  answerKey: {
    1: { questionNo: 1, acceptedAnswers: [], questionText: 'Q1 text', options: [{ label: 'A', textEn: 'a' }, { label: 'B', textEn: 'b' }] },
    2: { questionNo: 2, acceptedAnswers: [], questionText: 'Q2 text' },
    3: { questionNo: 3, acceptedAnswers: [], questionText: 'Q3 text' },
    4: { questionNo: 4, acceptedAnswers: [], questionText: 'Q4 text' },
  },
});
assert(base.answerKeyStatus === 'missing' && base.correct === 0, 'client bina key ke correct 0, missing status');

const merged = applyServerEvaluationToUnifiedResult(base, {
  ok: true,
  verifiedByServer: true,
  evaluationId: 'eval-1',
  score: 2,
  maxScore: 4,
  correct: 2,
  wrong: 1,
  unattempted: 1,
  attempted: 3,
  totalQuestions: 4,
  marksPerQuestion: 1,
  review: [
    { q_no: 1, your_key: 'A', correct_key: 'A', accepted_keys: ['A'], status: 'correct', marks_awarded: 1 },
    { q_no: 2, your_key: 'B', correct_key: 'C', accepted_keys: ['C', 'D'], status: 'wrong', marks_awarded: 0 },
    { q_no: 3, your_key: 'C', correct_key: 'C', accepted_keys: ['C'], status: 'correct', marks_awarded: 1 },
    { q_no: 4, your_key: null, correct_key: 'ALL', accepted_keys: [], status: 'bonus', marks_awarded: 1 },
  ],
});
assert(merged.correct === 2 && merged.incorrect === 1, 'merged correct/wrong reviews se', `${merged.correct}/${merged.incorrect}`);
assert(merged.questionReviews[0].acceptedAnswers.join() === 'A', 'review accepted answer maujood');
assert(merged.questionReviews[1].acceptedAnswers.join() === 'C,D', 'multi accepted keys maujood');
assert(merged.questionReviews[0].questionText === 'Q1 text', 'review question text client se merge');
assert(merged.questionReviews[0].sectionName === 'Part I', 'review section name merge');
assert(
  merged.sectionPerformance.length === 2 &&
    merged.sectionPerformance[0].maxScore === 2 &&
    merged.sectionPerformance[0].correct === 1 &&
    merged.sectionPerformance[1].maxScore === 2,
  'section performance evaluated (maxScore 0 nahi)',
  JSON.stringify(merged.sectionPerformance.map((s) => [s.sectionName, s.score, s.maxScore]))
);
assert(merged.accuracy === 66.67, 'accuracy correct/(correct+wrong)', String(merged.accuracy));
assert(merged.answerKeyStatus === 'complete' && merged.notEvaluated === 0, 'key status complete');
assert(resolveAnswerKeyStatus(merged).status === 'complete', 'resolveAnswerKeyStatus complete');

// Key hi nahi: score kabhi fabricate nahi
const noKey = applyServerEvaluationToUnifiedResult(base, {
  ok: true,
  verifiedByServer: true,
  evaluationId: 'eval-2',
  score: 3,
  maxScore: 4,
  correct: 3,
  wrong: 0,
  totalQuestions: 4,
  marksPerQuestion: 1,
  review: [
    { q_no: 1, your_key: 'A', correct_key: '', status: 'correct', marks_awarded: 1 },
    { q_no: 2, your_key: 'B', correct_key: '', status: 'correct', marks_awarded: 1 },
    { q_no: 3, your_key: 'C', correct_key: '', status: 'correct', marks_awarded: 1 },
    { q_no: 4, your_key: null, correct_key: '', status: 'skipped', marks_awarded: 0 },
  ],
});
assert(
  noKey.answerKeyStatus === 'missing' && noKey.finalScore === 0 && noKey.correct === 0 && noKey.accuracy === 0,
  'bina key ke score/correct/accuracy zero, missing status'
);
assert(noKey.attempted === 3, 'attempted count sach dikhta hai', String(noKey.attempted));
assert(resolveAnswerKeyStatus(noKey).status === 'missing', 'resolveAnswerKeyStatus missing (verified label par bhi)');

console.log(`\nverifyStudentTestingFixes: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
