/**
 * Verification Script: Multi-Correct (A|B) + Bonus (ALL) Importer, Scoring,
 * Duplicate Check, Bilingual Review UI, and Backward Compatibility Regression.
 *
 * Run with: npx tsx scripts/verifyMultiBonus.ts
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  previewQuestionsImport,
  previewAnswerKeyImport,
} from '../src/utils/bulkImportEngine';
import {
  evaluateCBTAttempt,
  evaluateUnifiedAttempt,
  unifiedResultToTestResult,
} from '../src/utils/unifiedScoringEngine';
import { normalizeQuestionFingerprint } from '../src/services/questionBankService';
import { resolveAnswerType } from '../src/utils/answerModel';
import { CBTPaperRecord, CBTPaperQuestionSnapshot, QuestionBankRecord } from '../src/types/cbt';
import { ExamRecord } from '../src/types/admin';
import { DEMO_CTET_PAPER_RECORD } from '../src/data/demoPyqPaper';
import { DEMO_SSC_CBT_PAPER_RECORD } from '../src/data/demoCbtPaper';
import { TestAnswerReviewView } from '../src/components/omr/TestAnswerReviewView';
import { PYQResultView } from '../src/pages/pyq/PYQResultView';

// Minimal in-memory localStorage polyfill for Node execution
if (typeof (globalThis as Record<string, unknown>).localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
}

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

const TEST_EXAM: ExamRecord = {
  id: 'exam-ctet',
  categoryId: 'cat-teaching',
  name: 'CTET',
  hindiName: 'सीटीईटी',
  englishName: 'CTET',
  shortName: 'CTET',
  slug: 'ctet',
  description: 'Central Teacher Eligibility Test',
  icon: 'BookOpen',
  featuredImage: '',
  supportedModes: ['omr', 'cbt'],
  subjects: ['CDP', 'Maths', 'EVS', 'Hindi'],
  defaultDurationMinutes: 150,
  defaultMarkingCorrect: 1,
  defaultMarkingWrong: 0,
  seoTitle: 'CTET',
  metaDescription: 'CTET',
  displayOrder: 1,
  status: 'published',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

// =============================================================================
// 10-QUESTION FIXTURE + 1 INVALID ROW (11 rows total)
// 6 single (Q1..Q6, Q6 is 5-option E), 2 multi (Q7 A|B, Q8 A|E 5-opt), 2 bonus (Q9 ALL, Q10 ALL)
// Row 11: Invalid token A|Z
// =============================================================================
interface FixtureRow {
  qNo: number;
  subject: string;
  questionEn: string;
  questionHi: string;
  A: string;
  B: string;
  C: string;
  D: string;
  E?: string;
  ansRaw: string; // intentionally mixed-case to verify case-insensitivity
}

const FIXTURE_10_VALID: FixtureRow[] = [
  {
    qNo: 1,
    subject: 'CDP',
    questionEn: 'Q1 Single A: Who proposed the stages of cognitive development?',
    questionHi: 'प्र.1 संज्ञानात्मक विकास के चरण किसने दिए?',
    A: 'Jean Piaget',
    B: 'Vygotsky',
    C: 'Skinner',
    D: 'Pavlov',
    ansRaw: 'a',
  },
  {
    qNo: 2,
    subject: 'CDP',
    questionEn: 'Q2 Single B: Zone of Proximal Development is associated with?',
    questionHi: 'प्र.2 समीपस्थ विकास का क्षेत्र किससे संबंधित है?',
    A: 'Piaget',
    B: 'Lev Vygotsky',
    C: 'Kohlberg',
    D: 'Bandura',
    ansRaw: 'B',
  },
  {
    qNo: 3,
    subject: 'Maths',
    questionEn: 'Q3 Single C: What is the sum of angles in a triangle?',
    questionHi: 'प्र.3 त्रिभुज के कोणों का योग कितना होता है?',
    A: '90°',
    B: '120°',
    C: '180°',
    D: '360°',
    ansRaw: 'c',
  },
  {
    qNo: 4,
    subject: 'Maths',
    questionEn: 'Q4 Single D: Which is the smallest prime number?',
    questionHi: 'प्र.4 सबसे छोटी अभाज्य संख्या कौन सी है?',
    A: '0',
    B: '1',
    C: '3',
    D: '2',
    ansRaw: 'D',
  },
  {
    qNo: 5,
    subject: 'EVS',
    questionEn: 'Q5 Single A: Which gas is essential for photosynthesis?',
    questionHi: 'प्र.5 प्रकाश संश्लेषण के लिए कौन सी गैस आवश्यक है?',
    A: 'Carbon dioxide',
    B: 'Nitrogen',
    C: 'Argon',
    D: 'Helium',
    ansRaw: 'A',
  },
  {
    qNo: 6,
    subject: 'EVS',
    questionEn: 'Q6 Single E (5-opt): Which city is the capital of Bihar?',
    questionHi: 'प्र.6 बिहार की राजधानी कौन सा शहर है?',
    A: 'Gaya',
    B: 'Bhagalpur',
    C: 'Muzaffarpur',
    D: 'Darbhanga',
    E: 'None of the above',
    ansRaw: 'e',
  },
  {
    qNo: 7,
    subject: 'Hindi',
    questionEn: 'Q7 Multi A|B: Which of the following are synonyms of Water?',
    questionHi: 'प्र.7 निम्नलिखित में से जल के पर्यायवाची कौन से हैं?',
    A: 'Neer (नीर)',
    B: 'Jal (जल)',
    C: 'Agni (अग्नि)',
    D: 'Vayu (वायु)',
    ansRaw: 'a|b',
  },
  {
    qNo: 8,
    subject: 'EVS',
    questionEn: 'Q8 Multi A|E (5-opt): Which rivers flow through northern plains?',
    questionHi: 'प्र.8 उत्तर के मैदानों से कौन सी नदियाँ बहती हैं?',
    A: 'Ganga',
    B: 'Godavari',
    C: 'Kaveri',
    D: 'Krishna',
    E: 'More than one / None of the above',
    ansRaw: 'a|e',
  },
  {
    qNo: 9,
    subject: 'CDP',
    questionEn: 'Q9 Bonus ALL: Official board awarded bonus marks to all candidates.',
    questionHi: 'प्र.9 आधिकारिक बोर्ड ने इस प्रश्न पर सभी को बोनस अंक दिए।',
    A: 'Option 1',
    B: 'Option 2',
    C: 'Option 3',
    D: 'Option 4',
    ansRaw: 'all',
  },
  {
    qNo: 10,
    subject: 'Maths',
    questionEn: 'Q10 Bonus ALL (5-opt): Ambiguous printing — full marks to all.',
    questionHi: 'प्र.10 मुद्रण त्रुटि के कारण सभी अभ्यर्थियों को पूरे अंक।',
    A: '10',
    B: '20',
    C: '30',
    D: '40',
    E: 'None of the above',
    ansRaw: 'ALL',
  },
];

const INVALID_ROW_11: FixtureRow = {
  qNo: 11,
  subject: 'Maths',
  questionEn: 'Q11 Invalid Token: Should be rejected cleanly with row number.',
  questionHi: 'प्र.11 अमान्य उत्तर कुंजी परीक्षण।',
  A: '1',
  B: '2',
  C: '3',
  D: '4',
  ansRaw: 'A|Z',
};

const ALL_11_ROWS = [...FIXTURE_10_VALID, INVALID_ROW_11];

function buildTxtPayload(rows: FixtureRow[]): string {
  return rows
    .map((r) => {
      const lines = [
        `EXAM: CTET`,
        `SUBJECT: ${r.subject}`,
        `Q: ${r.questionEn}`,
        `Q_HI: ${r.questionHi}`,
        `A: ${r.A}`,
        `B: ${r.B}`,
        `C: ${r.C}`,
        `D: ${r.D}`,
      ];
      if (r.E) lines.push(`E: ${r.E}`);
      lines.push(`ANS: ${r.ansRaw}`);
      lines.push(`MARKS: 1`);
      lines.push(`NEGATIVE: 0`);
      return lines.join('\n');
    })
    .join('\n---\n');
}

function csvEscape(v: string): string {
  if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

function buildCsvPayload(rows: FixtureRow[]): string {
  const header = [
    'exam',
    'subject',
    'questionEn',
    'questionHi',
    'optionAEn',
    'optionBEn',
    'optionCEn',
    'optionDEn',
    'optionEEn',
    'correctAnswers',
    'marks',
    'negativeMarks',
  ].join(',');
  const body = rows.map((r) =>
    [
      'CTET',
      r.subject,
      r.questionEn,
      r.questionHi,
      r.A,
      r.B,
      r.C,
      r.D,
      r.E || '',
      r.ansRaw,
      '1',
      '0',
    ]
      .map(csvEscape)
      .join(',')
  );
  return [header, ...body].join('\n');
}

function buildJsonPayload(rows: FixtureRow[]): string {
  return JSON.stringify(
    rows.map((r) => ({
      exam: 'CTET',
      subject: r.subject,
      questionEn: r.questionEn,
      questionHi: r.questionHi,
      optionAEn: r.A,
      optionBEn: r.B,
      optionCEn: r.C,
      optionDEn: r.D,
      ...(r.E ? { optionEEn: r.E } : {}),
      correctAnswers: r.ansRaw,
      marks: 1,
      negativeMarks: 0,
    })),
    null,
    2
  );
}

console.log('\n=== TEST 1: BULK IMPORT (TXT, CSV, JSON) WITH 10 VALID + 1 INVALID (A|Z) ===');

const txtPreview = previewQuestionsImport({
  format: 'txt',
  rawText: buildTxtPayload(ALL_11_ROWS),
  exams: [TEST_EXAM],
  defaultExam: TEST_EXAM,
  existingQuestions: [],
});

const csvPreview = previewQuestionsImport({
  format: 'csv',
  rawText: buildCsvPayload(ALL_11_ROWS),
  exams: [TEST_EXAM],
  defaultExam: TEST_EXAM,
  existingQuestions: [],
});

const jsonPreview = previewQuestionsImport({
  format: 'json',
  rawText: buildJsonPayload(ALL_11_ROWS),
  exams: [TEST_EXAM],
  defaultExam: TEST_EXAM,
  existingQuestions: [],
});

for (const [label, preview, expectedBadRow] of [
  ['TXT', txtPreview, 11],
  ['CSV', csvPreview, 12],
  ['JSON', jsonPreview, 11],
] as const) {
  assert(preview.totalRows === 11, `${label}: totalRows === 11`, `got ${preview.totalRows}`);
  assert(
    preview.validRows.length === 10,
    `${label}: validRows.length === 10 (zero valid rows silently dropped)`,
    `got ${preview.validRows.length}`
  );
  assert(
    preview.invalidRows.length === 1,
    `${label}: invalidRows.length === 1`,
    `got ${preview.invalidRows.length}`
  );
  const err = preview.errors[0];
  assert(
    Boolean(err && err.rowNumber === expectedBadRow && /Row \d+:/i.test(err.reason) && /Z/.test(err.reason)),
    `${label}: invalid row reports clear error with Row ${expectedBadRow} & token Z`,
    err ? `rowNumber=${err.rowNumber}, reason="${err.reason}"` : 'missing error'
  );

  const singles = preview.validRows.filter((r) => r.data?.answerType === 'single').length;
  const multis = preview.validRows.filter((r) => r.data?.answerType === 'multi').length;
  const bonuses = preview.validRows.filter(
    (r) => r.data?.answerType === 'bonus' && r.data?.isBonus === true
  ).length;
  assert(
    singles === 6 && multis === 2 && bonuses === 2,
    `${label}: answer types parsed cleanly (6 single, 2 multi, 2 bonus)`,
    `got single=${singles}, multi=${multis}, bonus=${bonuses}`
  );

  const q7 = preview.validRows[6]?.data;
  const q8 = preview.validRows[7]?.data;
  const q9 = preview.validRows[8]?.data;
  const q10 = preview.validRows[9]?.data;
  assert(
    q7?.correctAnswers.join('|') === 'A|B' && q7.questionType === 'single_correct',
    `${label}: Q7 multi A|B preserves radio single_correct UI + accepted [A,B]`,
    `got ${JSON.stringify(q7?.correctAnswers)} / ${q7?.questionType}`
  );
  assert(
    q8?.correctAnswers.join('|') === 'A|E' && q8.options.length === 5,
    `${label}: Q8 5-option multi A|E parsed with 5 options`,
    `got ${JSON.stringify(q8?.correctAnswers)} / opts=${q8?.options.length}`
  );
  assert(
    q9?.isBonus === true && q9?.correctAnswers.join('|') === 'A|B|C|D',
    `${label}: Q9 4-option bonus ALL populates [A,B,C,D] + isBonus=true`,
    `got ${JSON.stringify(q9?.correctAnswers)} / isBonus=${q9?.isBonus}`
  );
  assert(
    q10?.isBonus === true && q10?.correctAnswers.join('|') === 'A|B|C|D|E',
    `${label}: Q10 5-option bonus ALL populates [A,B,C,D,E] + isBonus=true`,
    `got ${JSON.stringify(q10?.correctAnswers)} / isBonus=${q10?.isBonus}`
  );
}

// Answer Key Bulk Import (TXT/CSV/JSON) check
const akPreview = previewAnswerKeyImport({
  format: 'txt',
  rawText: '1:A\n2:b\n3:c\n4:D\n5:A\n6:E\n7:a|b\n8:a|e\n9:all\n10:ALL\n11:A|Z',
  maxQuestions: 11,
  validOptions: ['A', 'B', 'C', 'D', 'E'],
});
assert(
  akPreview.validRows.length === 10 &&
    akPreview.invalidRows.length === 1 &&
    akPreview.errors[0]?.rowNumber === 11 &&
    /Z/.test(akPreview.errors[0]?.reason || ''),
  'AnswerKey bulk TXT import accepts A-E, a|b, a|e, all/ALL and rejects Row 11 A|Z cleanly',
  `valid=${akPreview.validRows.length}, invalid=${akPreview.invalidRows.length}, err=${akPreview.errors[0]?.reason}`
);

// =============================================================================
// TEST 2: SCORING ACCEPTANCE ON 10-QUESTION FIXTURE
// =============================================================================
console.log('\n=== TEST 2: 10-QUESTION FIXTURE SCORING (+1 / 0 AND +1 / -0.25) ===');

function buildCbtPaperFromPreview(
  marksPerCorrect: number,
  negativeMarks: number
): CBTPaperRecord {
  const questions: CBTPaperQuestionSnapshot[] = txtPreview.validRows.map((row, idx) => {
    const d = row.data!;
    return {
      questionNo: idx + 1,
      sectionId: 'sec-1',
      subject: d.subject,
      topic: d.topic,
      chapter: d.chapter,
      questionEn: d.questionEn,
      questionHi: d.questionHi,
      questionType: d.questionType,
      answerType: d.answerType,
      isBonus: d.isBonus,
      options: d.options,
      correctAnswers: d.correctAnswers,
      isDropped: false,
      explanationEn: d.explanationEn,
      explanationHi: d.explanationHi,
      difficulty: d.difficulty,
      marks: marksPerCorrect,
      negativeMarks,
    };
  });

  return {
    ...DEMO_SSC_CBT_PAPER_RECORD,
    id: 'cbt-fixture-10q',
    categoryId: TEST_EXAM.categoryId,
    examId: TEST_EXAM.id,
    examName: TEST_EXAM.name,
    examSlug: TEST_EXAM.slug,
    title: 'Multi-Correct + Bonus 10Q Fixture',
    slug: 'multi-correct-bonus-10q-fixture',
    isDemonstration: false,
    year: 2026,
    shift: 'Fixture',
    paperType: 'mock',
    language: 'Bilingual',
    durationMinutes: 15,
    marksPerCorrect,
    negativeMarks,
    droppedPolicy: 'exclude_from_max', // proves bonus STILL awards full marks regardless of droppedPolicy!
    totalQuestions: questions.length,
    totalMarks: questions.length * marksPerCorrect,
    sections: [
      {
        id: 'sec-1',
        name: 'Combined Section',
        subject: 'Mixed',
        startQ: 1,
        endQ: questions.length,
        marksPerCorrect,
        negativeMarks,
      },
    ],
    questions,
    instructions: [],
    seoTitle: 'Fixture',
    metaDescription: 'Fixture',
    tags: ['fixture'],
    status: 'published',
    currentVersion: 1,
    versions: [],
    createdAt: '2026-12-13T00:00:00.000Z',
    updatedAt: '2026-12-13T00:00:00.000Z',
  };
}

// Attempt Pattern A (+1 / 0):
// Q1(A)=A (+1), Q2(B)=D (0), Q3(C)=C (+1), Q4(D)=unattempted (0), Q5(A)=A (+1), Q6(E)=E (+1),
// Q7(A|B)=B (+1), Q8(A|E)=unattempted (0), Q9(ALL)=C (+1), Q10(ALL)=unattempted (+1)
// Expected: 7 / 10
const attemptPatternA: Record<number, string> = {
  1: 'A',
  2: 'D',
  3: 'C',
  // 4 unattempted
  5: 'A',
  6: 'E',
  7: 'B',
  // 8 unattempted (multi unattempted MUST be 0)
  9: 'C',
  // 10 unattempted (bonus unattempted MUST be +1)
};
console.log(
  '  [PLAN] Fixture A (+1/0): Q1=A, Q2=D, Q3=C, Q4=—, Q5=A, Q6=E, Q7=B(A|B), Q8=—(A|E), Q9=C(ALL), Q10=—(ALL) => Expected = 7 / 10'
);

const paperA = buildCbtPaperFromPreview(1, 0);
const resultA = evaluateCBTAttempt({
  attemptId: 'att-fixture-a',
  paper: paperA,
  answers: attemptPatternA,
  timeTakenSeconds: 300,
  submissionReason: 'manual',
});

assert(
  resultA.finalScore === 7 && resultA.maximumMarks === 10,
  `Fixture A (+1/0) score matches expected exactly: ${resultA.finalScore} / ${resultA.maximumMarks}`,
  `positive=${resultA.positiveMarks}, negative=${resultA.negativeMarks}, bonus=${resultA.bonusMarks}`
);
assert(
  resultA.questionReviews[6]?.marksAwarded === 1 && resultA.questionReviews[6]?.status === 'correct',
  'Q7 multi (A|B) answered B => +1 (correct)',
  JSON.stringify(resultA.questionReviews[6])
);
assert(
  resultA.questionReviews[7]?.marksAwarded === 0 && resultA.questionReviews[7]?.status === 'unattempted',
  'Q8 multi (A|E) unattempted => 0 (unattempted)',
  JSON.stringify(resultA.questionReviews[7])
);
assert(
  resultA.questionReviews[8]?.marksAwarded === 1 && resultA.questionReviews[8]?.isBonus === true,
  'Q9 bonus (ALL) attempted C => +1 (isBonus=true)',
  JSON.stringify(resultA.questionReviews[8])
);
assert(
  resultA.questionReviews[9]?.marksAwarded === 1 &&
    resultA.questionReviews[9]?.isBonus === true &&
    resultA.questionReviews[9]?.status === 'bonus',
  'Q10 bonus (ALL) unattempted => +1 (status=bonus, isBonus=true)',
  JSON.stringify(resultA.questionReviews[9])
);

// Attempt Pattern B (+1 / -0.25 negative marking check):
// Q1(A)=A (+1), Q2(B)=D (-0.25), Q3(C)=— (0), Q4(D)=D (+1), Q5(A)=A (+1), Q6(E)=E (+1),
// Q7(A|B)=C (-0.25 wrong multi!), Q8(A|E)=E (+1 valid multi opt 2!), Q9(ALL)=D (+1), Q10(ALL)=— (+1)
// Expected = 7 - 0.5 = 6.5 / 10
const attemptPatternB: Record<number, string> = {
  1: 'A',
  2: 'D',
  // 3 unattempted
  4: 'D',
  5: 'A',
  6: 'E',
  7: 'C', // wrong on A|B => -0.25
  8: 'E', // second accepted option on A|E => +1
  9: 'D', // bonus attempted => +1
  // 10 unattempted => +1
};
console.log(
  '  [PLAN] Fixture B (+1/-0.25): Q7=C(wrong on A|B => -0.25), Q8=E(A|E => +1), Q9=D(ALL => +1), Q10=—(ALL => +1) => Expected = 6.5 / 10'
);

const paperB = buildCbtPaperFromPreview(1, -0.25);
const resultB = evaluateCBTAttempt({
  attemptId: 'att-fixture-b',
  paper: paperB,
  answers: attemptPatternB,
  timeTakenSeconds: 300,
  submissionReason: 'manual',
});

assert(
  resultB.finalScore === 6.5 && resultB.negativeMarks === 0.5,
  `Fixture B (+1/-0.25) score matches expected exactly: ${resultB.finalScore} / ${resultB.maximumMarks}`,
  `positive=${resultB.positiveMarks}, negative=${resultB.negativeMarks}, bonus=${resultB.bonusMarks}`
);
assert(
  resultB.questionReviews[6]?.marksAwarded === -0.25 &&
    resultB.questionReviews[6]?.status === 'incorrect',
  'Q7 multi (A|B) answered wrong C => -0.25 negative marks',
  JSON.stringify(resultB.questionReviews[6])
);
assert(
  resultB.questionReviews[7]?.marksAwarded === 1 &&
    resultB.questionReviews[7]?.status === 'correct',
  'Q8 5-option multi (A|E) answered E => +1 full marks',
  JSON.stringify(resultB.questionReviews[7])
);

// =============================================================================
// TEST 3: QUESTION BANK DUPLICATE CHECK ACCOUNTS FOR ANSWER TYPE
// =============================================================================
console.log('\n=== TEST 3: QUESTION BANK DUPLICATE-CHECK WITH ANSWER TYPE ===');

const fpSingle = normalizeQuestionFingerprint('What is X?', 'X क्या है?', 'exam-ctet', 'single');
const fpMulti = normalizeQuestionFingerprint('What is X?', 'X क्या है?', 'exam-ctet', 'multi');
const fpBonus = normalizeQuestionFingerprint('What is X?', 'X क्या है?', 'exam-ctet', 'bonus');
assert(
  fpSingle !== fpMulti && fpSingle !== fpBonus && fpMulti !== fpBonus,
  'Fingerprints differ for same question across single / multi / bonus',
  `single=${fpSingle}, multi=${fpMulti}, bonus=${fpBonus}`
);

const existingBankRecord: QuestionBankRecord = {
  id: 'qb-existing-1',
  categoryId: TEST_EXAM.categoryId,
  examId: TEST_EXAM.id,
  examName: TEST_EXAM.name,
  subject: 'CDP',
  topic: 'General',
  chapter: '',
  questionEn: 'Same stem duplicate check test?',
  questionHi: '',
  questionType: 'single_correct',
  answerType: 'single',
  options: [
    { label: 'A', textEn: '1', textHi: '' },
    { label: 'B', textEn: '2', textHi: '' },
    { label: 'C', textEn: '3', textHi: '' },
    { label: 'D', textEn: '4', textHi: '' },
  ],
  correctAnswers: ['A'],
  explanationEn: '',
  explanationHi: '',
  difficulty: 'Medium',
  marks: 1,
  negativeMarks: 0,
  tags: [],
  sourceReference: '',
  status: 'published',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const dupImportPreview = previewQuestionsImport({
  format: 'json',
  rawText: JSON.stringify([
    {
      exam: 'CTET',
      subject: 'CDP',
      questionEn: 'Same stem duplicate check test?',
      optionAEn: '1',
      optionBEn: '2',
      optionCEn: '3',
      optionDEn: '4',
      correctAnswers: 'A', // SAME answerType (single) => MUST be duplicate
    },
    {
      exam: 'CTET',
      subject: 'CDP',
      questionEn: 'Same stem duplicate check test?',
      optionAEn: '1',
      optionBEn: '2',
      optionCEn: '3',
      optionDEn: '4',
      correctAnswers: 'A|B', // DIFFERENT answerType (multi) => NOT duplicate
    },
    {
      exam: 'CTET',
      subject: 'CDP',
      questionEn: 'Same stem duplicate check test?',
      optionAEn: '1',
      optionBEn: '2',
      optionCEn: '3',
      optionDEn: '4',
      correctAnswers: 'ALL', // DIFFERENT answerType (bonus) => NOT duplicate
    },
  ]),
  exams: [TEST_EXAM],
  defaultExam: TEST_EXAM,
  existingQuestions: [existingBankRecord],
});

assert(
  dupImportPreview.duplicateRows.length === 1 &&
    dupImportPreview.validRows.length === 2 &&
    dupImportPreview.allRows[0].isDuplicate === true &&
    dupImportPreview.allRows[1].isDuplicate === false &&
    dupImportPreview.allRows[2].isDuplicate === false,
  'Duplicate check flags same question + single as duplicate, allows same question as multi & bonus',
  `dups=${dupImportPreview.duplicateRows.length}, valid=${dupImportPreview.validRows.length}`
);

// =============================================================================
// TEST 4: REVIEW ANSWERS UI (ENGLISH + HINDI)
// =============================================================================
console.log('\n=== TEST 4: REVIEW ANSWERS UI (EN + HI + PYQ RESULT VIEW) ===');

const testResultA = unifiedResultToTestResult(resultA);

const reviewHtmlEn = renderToStaticMarkup(
  React.createElement(TestAnswerReviewView, {
    result: testResultA,
    initialLanguageMode: 'en',
    onBackToScorecard: () => {},
  })
);
const reviewHtmlHi = renderToStaticMarkup(
  React.createElement(TestAnswerReviewView, {
    result: testResultA,
    initialLanguageMode: 'hi',
    onBackToScorecard: () => {},
  })
);
const reviewHtmlBoth = renderToStaticMarkup(
  React.createElement(TestAnswerReviewView, {
    result: testResultA,
    initialLanguageMode: 'both',
    onBackToScorecard: () => {},
  })
);
const pyqResultHtml = renderToStaticMarkup(
  React.createElement(PYQResultView, {
    result: resultA,
    onRetry: () => {},
    onNavigate: () => {},
  })
);

assert(
  reviewHtmlEn.includes('Bonus — marks to all') &&
    reviewHtmlEn.includes('A | B') &&
    reviewHtmlEn.includes('A | E'),
  'TestAnswerReviewView (EN): shows "Bonus — marks to all" and all accepted multi options (A | B, A | E)'
);
assert(
  reviewHtmlHi.includes('बोनस — सभी को अंक') &&
    reviewHtmlHi.includes('मान्य: A | B') &&
    reviewHtmlHi.includes('मान्य: A | E'),
  'TestAnswerReviewView (HI): shows "बोनस — सभी को अंक" and Hindi multi accepted options (मान्य: A | B, मान्य: A | E)'
);
assert(
  reviewHtmlBoth.includes('Bonus — marks to all') &&
    reviewHtmlBoth.includes('बोनस — सभी को अंक'),
  'TestAnswerReviewView (Both): renders bilingual EN + HI bonus labels together'
);
assert(
  pyqResultHtml.includes('Bonus — marks to all') &&
    pyqResultHtml.includes('बोनस — सभी को अंक') &&
    pyqResultHtml.includes('A | B') &&
    pyqResultHtml.includes('A | E'),
  'PYQResultView table: shows "Bonus — marks to all", "बोनस — सभी को अंक", and multi keys A | B, A | E'
);

// =============================================================================
// TEST 5: EXISTING PUBLISHED / DEMO PAPERS BACKWARD COMPATIBILITY REGRESSION
// =============================================================================
console.log('\n=== TEST 5: BACKWARD COMPATIBILITY REGRESSION ON PUBLISHED PAPERS ===');

// 5a. Existing Published CTET 30Q OMR PYQ paper (30Q, +1 / 0, single-correct)
// Attempt: Q1..Q20 match acceptedAnswers[0] (+20), Q21..Q25 wrong (0), Q26..Q30 unattempted (0) => Expected = 20 / 30
const ctetResponses: Record<number, string> = {};
Object.values(DEMO_CTET_PAPER_RECORD.answerKey).forEach((entry) => {
  if (entry.questionNo <= 20) {
    ctetResponses[entry.questionNo] = entry.acceptedAnswers[0];
  } else if (entry.questionNo <= 25) {
    ctetResponses[entry.questionNo] = entry.acceptedAnswers[0] === 'A' ? 'B' : 'A';
  }
});
const ctetRes = evaluateUnifiedAttempt({
  attemptId: 'att-regression-ctet',
  paperId: DEMO_CTET_PAPER_RECORD.id,
  paperSlug: DEMO_CTET_PAPER_RECORD.slug,
  paperTitle: DEMO_CTET_PAPER_RECORD.title,
  examId: DEMO_CTET_PAPER_RECORD.examId,
  examSlug: DEMO_CTET_PAPER_RECORD.examSlug,
  examName: DEMO_CTET_PAPER_RECORD.examName,
  examCategory: 'Teaching',
  paperType: DEMO_CTET_PAPER_RECORD.paperType,
  isDemonstration: Boolean(DEMO_CTET_PAPER_RECORD.isDemonstration),
  examMode: 'omr',
  paperVersion: DEMO_CTET_PAPER_RECORD.currentVersion,
  totalQuestions: DEMO_CTET_PAPER_RECORD.totalQuestions,
  durationMinutes: DEMO_CTET_PAPER_RECORD.durationMinutes,
  marksPerCorrect: DEMO_CTET_PAPER_RECORD.marksPerCorrect,
  negativeMarks: DEMO_CTET_PAPER_RECORD.negativeMarks,
  droppedPolicy: DEMO_CTET_PAPER_RECORD.droppedPolicy,
  sections: DEMO_CTET_PAPER_RECORD.sections,
  answerKey: DEMO_CTET_PAPER_RECORD.answerKey,
  answers: ctetResponses,
  timeTakenSeconds: 420,
  submissionReason: 'manual',
});
assert(
  ctetRes.finalScore === 20 &&
    ctetRes.maximumMarks === 30 &&
    ctetRes.correct === 20 &&
    ctetRes.incorrect === 5 &&
    ctetRes.unattempted === 5,
  `Existing CTET 30Q PYQ Paper regression: exact score ${ctetRes.finalScore} / ${ctetRes.maximumMarks} (20 correct, 5 wrong, 5 unattempted)`,
  `got score=${ctetRes.finalScore}, correct=${ctetRes.correct}, incorrect=${ctetRes.incorrect}, unattempted=${ctetRes.unattempted}, dropped=${ctetRes.dropped}`
);

// 5b. Existing Demo SSC CGL 24Q Mini CBT paper (+2 / -0.5)
// Attempt: first 15 correct (+30), next 4 wrong (-2), last 5 unattempted (0) => Expected = 28 / 48
const sscResponses: Record<number, string> = {};
DEMO_SSC_CBT_PAPER_RECORD.questions.forEach((q) => {
  if (q.questionNo <= 15) {
    sscResponses[q.questionNo] = q.correctAnswers[0];
  } else if (q.questionNo <= 19) {
    sscResponses[q.questionNo] = q.correctAnswers[0] === 'A' ? 'B' : 'A';
  }
});
const sscRes = evaluateCBTAttempt({
  attemptId: 'att-regression-ssc',
  paper: DEMO_SSC_CBT_PAPER_RECORD,
  answers: sscResponses,
  timeTakenSeconds: 600,
  submissionReason: 'manual',
});
assert(
  sscRes.finalScore === 28 && sscRes.maximumMarks === 48 && sscRes.correct === 15 && sscRes.incorrect === 4,
  `Existing SSC CGL 24Q CBT Paper regression: exact score ${sscRes.finalScore} / ${sscRes.maximumMarks} (15×2 - 4×0.5 = 28)`,
  `got score=${sscRes.finalScore}, correct=${sscRes.correct}, incorrect=${sscRes.incorrect}, unattempted=${sscRes.unattempted}`
);

// 5c. resolveAnswerType helper sanity
assert(
  resolveAnswerType({ correctAnswers: ['A'] }) === 'single' &&
    resolveAnswerType({ correctAnswers: ['A', 'B'] }) === 'multi' &&
    resolveAnswerType({ isBonus: true, correctAnswers: ['A', 'B', 'C', 'D'] }) === 'bonus' &&
    resolveAnswerType({ acceptedAnswers: ['all'] }) === 'bonus',
  'resolveAnswerType accurately resolves legacy & explicit records'
);

console.log(`\n========================================`);
console.log(`MULTI-CORRECT + BONUS VERIFICATION: ${passed} passed, ${failed} failed`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
