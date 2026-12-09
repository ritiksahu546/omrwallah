import { CBTPaperQuestionSnapshot, CBTPaperSectionConfig } from '../types/cbt';
import { MockTestRecord } from '../types/mock';
import { DEMO_SSC_QUESTION_BANK_SEED } from './demoCbtPaper';

const DEMO_MOCK_CREATED_AT = '2026-12-07T00:00:00.000Z';

export const DEMO_FULL_LENGTH_MOCK_ID = 'mock-demo-ssc-cgl-full-length-24q';
export const DEMO_FULL_LENGTH_MOCK_SLUG = 'ssc-cgl-demonstration-full-length-mock-24q';

const DEMO_MOCK_SECTIONS: CBTPaperSectionConfig[] = [
  {
    id: 'mock-sec-reasoning',
    name: 'General Intelligence & Reasoning',
    subject: 'General Intelligence & Reasoning',
    startQ: 1,
    endQ: 6,
    marksPerCorrect: 2,
    negativeMarks: -0.5,
  },
  {
    id: 'mock-sec-quant',
    name: 'Quantitative Aptitude',
    subject: 'Quantitative Aptitude',
    startQ: 7,
    endQ: 12,
    marksPerCorrect: 2,
    negativeMarks: -0.5,
  },
  {
    id: 'mock-sec-english',
    name: 'English Comprehension',
    subject: 'English Comprehension',
    startQ: 13,
    endQ: 18,
    marksPerCorrect: 2,
    negativeMarks: -0.5,
  },
  {
    id: 'mock-sec-ga',
    name: 'General Awareness',
    subject: 'General Awareness',
    startQ: 19,
    endQ: 24,
    marksPerCorrect: 2,
    negativeMarks: -0.5,
  },
];

function sectionIdForIndex(qNo: number): string {
  const sec = DEMO_MOCK_SECTIONS.find((s) => qNo >= s.startQ && qNo <= s.endQ);
  return sec ? sec.id : DEMO_MOCK_SECTIONS[0].id;
}

const DEMO_MOCK_QUESTIONS: CBTPaperQuestionSnapshot[] = DEMO_SSC_QUESTION_BANK_SEED.map(
  (q, idx) => ({
    questionNo: idx + 1,
    sourceQuestionId: q.id,
    sectionId: sectionIdForIndex(idx + 1),
    subject: q.subject,
    topic: q.topic,
    chapter: q.chapter,
    questionEn: q.questionEn,
    questionHi: q.questionHi,
    questionType: q.questionType,
    options: q.options.map((o) => ({ ...o })),
    correctAnswers: [...q.correctAnswers],
    isDropped: false,
    explanationEn: q.explanationEn,
    explanationHi: q.explanationHi,
    difficulty: q.difficulty,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
  })
);

const DEMO_MOCK_INSTRUCTIONS: string[] = [
  'DEMONSTRATION / SAMPLE MOCK TEST — Built from 24 original SSC-style bilingual sample questions in the Central Question Bank (NOT an official SSC exam paper).',
  'All 4 SSC Tier-1 sections are covered: General Intelligence & Reasoning (Q1–Q6), Quantitative Aptitude (Q7–Q12), English Comprehension (Q13–Q18), and General Awareness (Q19–Q24).',
  'Marking Scheme: +2 marks for each correct response, -0.50 negative mark for each incorrect response, and 0 for unattempted questions.',
  'Use the top language toggle to switch between English and Hindi on any question, and use the 5-state Question Palette to track answered and review-flagged items.',
  'Your progress and wall-clock countdown timer auto-save locally; on timer expiry the test auto-submits cleanly.',
];

/**
 * ONE clearly labeled Demonstration Full-Length Mock Test published for Phase 4.
 * Reuses the 24 original published bilingual questions from the Central Question Bank.
 */
export const DEMO_FULL_LENGTH_MOCK_RECORD: MockTestRecord = {
  id: DEMO_FULL_LENGTH_MOCK_ID,
  title: 'SSC CGL Full-Length Mock Test — Demonstration Sample (24 Qs)',
  hindiTitle: 'SSC CGL पूर्ण-लंबाई मॉक टेस्ट — डेमो सैंपल (24 प्रश्न)',
  englishTitle: 'SSC CGL Full-Length Mock Test — Demonstration Sample (24 Questions)',
  mockType: 'full_length',
  categoryId: 'cat-ssc',
  examId: 'exam-ssc-cgl',
  examSlug: 'ssc-cgl',
  examName: 'SSC CGL',
  subjects: [
    'General Intelligence & Reasoning',
    'Quantitative Aptitude',
    'English Comprehension',
    'General Awareness',
  ],
  chapters: Array.from(new Set(DEMO_SSC_QUESTION_BANK_SEED.map((q) => q.chapter))),
  topics: Array.from(new Set(DEMO_SSC_QUESTION_BANK_SEED.map((q) => q.topic))),
  sourceMode: 'question_bank_manual',
  questionCount: 24,
  totalMarks: 48,
  durationMinutes: 20,
  marksPerCorrect: 2,
  negativeMarks: -0.5,
  droppedPolicy: 'bonus_all',
  language: 'Bilingual',
  examMode: 'cbt',
  sections: DEMO_MOCK_SECTIONS,
  instructions: DEMO_MOCK_INSTRUCTIONS,
  visibilityMode: 'always',
  isDemonstration: true,
  officialSourceUrl: 'https://ssc.gov.in/',
  sourceAttribution:
    'Demonstration / Sample — Original bilingual mock questions from OMRWallah Central Question Bank (Not an Official SSC PYQ). Official SSC portal: https://ssc.gov.in/.',
  questions: DEMO_MOCK_QUESTIONS,
  slug: DEMO_FULL_LENGTH_MOCK_SLUG,
  seoTitle: 'SSC CGL Full-Length Mock Test (Demonstration Sample, Free CBT) | OMRWallah',
  metaDescription:
    'Practice a free bilingual 24-question SSC CGL Tier-1 pattern demonstration full-length mock test with authentic 5-state CBT palette, +2/-0.5 marking, and instant PDF scorecard.',
  tags: ['SSC CGL', 'Full-Length Mock', 'Bilingual', 'CBT', 'Demonstration', 'Free'],
  canonicalPath: `/mock-tests/ssc-cgl/${DEMO_FULL_LENGTH_MOCK_SLUG}`,
  status: 'published',
  currentVersion: 1,
  publishedVersionNumber: 1,
  versions: [
    {
      versionNumber: 1,
      publishedAt: DEMO_MOCK_CREATED_AT,
      publishedByUid: 'system-seed',
      publishedByEmail: 'system@omrwallah.in',
      title: 'SSC CGL Full-Length Mock Test — Demonstration Sample (24 Qs)',
      hindiTitle: 'SSC CGL पूर्ण-लंबाई मॉक टेस्ट — डेमो सैंपल (24 प्रश्न)',
      englishTitle: 'SSC CGL Full-Length Mock Test — Demonstration Sample (24 Questions)',
      mockType: 'full_length',
      subjects: [
        'General Intelligence & Reasoning',
        'Quantitative Aptitude',
        'English Comprehension',
        'General Awareness',
      ],
      chapters: Array.from(new Set(DEMO_SSC_QUESTION_BANK_SEED.map((q) => q.chapter))),
      topics: Array.from(new Set(DEMO_SSC_QUESTION_BANK_SEED.map((q) => q.topic))),
      language: 'Bilingual',
      questionCount: 24,
      totalMarks: 48,
      durationMinutes: 20,
      marksPerCorrect: 2,
      negativeMarks: -0.5,
      droppedPolicy: 'bonus_all',
      sections: DEMO_MOCK_SECTIONS,
      instructions: DEMO_MOCK_INSTRUCTIONS,
      visibilityMode: 'always',
      officialSourceUrl: 'https://ssc.gov.in/',
      sourceAttribution:
        'Demonstration / Sample — Original bilingual mock questions from OMRWallah Central Question Bank (Not an Official SSC PYQ). Official SSC portal: https://ssc.gov.in/.',
      questions: DEMO_MOCK_QUESTIONS,
    },
  ],
  createdAt: DEMO_MOCK_CREATED_AT,
  updatedAt: DEMO_MOCK_CREATED_AT,
  publishedAt: DEMO_MOCK_CREATED_AT,
};
