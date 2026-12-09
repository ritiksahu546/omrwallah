import { AnswerKeyEntry, PYQPaperRecord, PaperSectionConfig } from '../types/pyq';

export interface DemoSampleQuestion {
  questionNo: number;
  sectionName: string;
  subject: string;
  questionText: string;
  options: [string, string, string, string];
  correctOption: 'A' | 'B' | 'C' | 'D';
  explanation: string;
}

export const DEMO_CTET_PDF_FILENAME = 'demo-ctet-sample-paper.pdf';
export const DEMO_CTET_PDF_PUBLIC_PATH = `/pyq-pdfs/${DEMO_CTET_PDF_FILENAME}`;

export const DEMO_CTET_SECTIONS: PaperSectionConfig[] = [
  {
    id: 'demo-sec-cdp',
    name: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    startQ: 1,
    endQ: 6,
    marksPerCorrect: 1,
    negativeMarks: 0,
  },
  {
    id: 'demo-sec-lang1',
    name: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    startQ: 7,
    endQ: 12,
    marksPerCorrect: 1,
    negativeMarks: 0,
  },
  {
    id: 'demo-sec-lang2',
    name: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    startQ: 13,
    endQ: 18,
    marksPerCorrect: 1,
    negativeMarks: 0,
  },
  {
    id: 'demo-sec-math',
    name: 'Part IV: Mathematics',
    subject: 'Mathematics',
    startQ: 19,
    endQ: 24,
    marksPerCorrect: 1,
    negativeMarks: 0,
  },
  {
    id: 'demo-sec-evs',
    name: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    startQ: 25,
    endQ: 30,
    marksPerCorrect: 1,
    negativeMarks: 0,
  },
];

/**
 * 30 original educational sample questions authored specifically for OMRWallah Phase 2
 * end-to-end demonstration and QA testing. NOT copied from any official CBSE/CTET paper.
 */
export const DEMO_CTET_SAMPLE_QUESTIONS: DemoSampleQuestion[] = [
  // Part I: Child Development & Pedagogy (Q1–Q6)
  {
    questionNo: 1,
    sectionName: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    questionText:
      'In Lev Vygotsky’s socio-cultural theory, the gap between what a learner can do independently and what they can achieve with guided support is called:',
    options: [
      'Zone of Proximal Development',
      'Schema Equilibrium Stage',
      'Operant Extinction Curve',
      'Sensorimotor Reflex Arc',
    ],
    correctOption: 'A',
    explanation:
      'Vygotsky defined the Zone of Proximal Development (ZPD) as the space between independent mastery and assisted performance.',
  },
  {
    questionNo: 2,
    sectionName: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    questionText:
      'Which classroom practice best reflects formative assessment in a primary classroom?',
    options: [
      'Ranking students only at the end of the academic year',
      'Giving ongoing descriptive feedback during a lesson to guide improvement',
      'Comparing one school’s scores with another district',
      'Grading notebooks solely on handwriting neatness',
    ],
    correctOption: 'B',
    explanation:
      'Formative assessment occurs continuously during instruction to diagnose learning gaps and support immediate improvement.',
  },
  {
    questionNo: 3,
    sectionName: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    questionText:
      'According to Jean Piaget, children typically develop the ability to understand conservation of liquid and number during the:',
    options: [
      'Sensorimotor stage',
      'Pre-operational stage',
      'Concrete operational stage',
      'Infancy reflex stage',
    ],
    correctOption: 'C',
    explanation:
      'Conservation and logical reasoning about concrete objects emerge in Piaget’s concrete operational stage (approx. ages 7–11).',
  },
  {
    questionNo: 4,
    sectionName: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    questionText:
      'An inclusive classroom welcomes learners with diverse abilities primarily by:',
    options: [
      'Assigning identical worksheets with strict uniform deadlines',
      'Separating learners with disabilities into a different building',
      'Lowering expectations for every student in the class',
      'Adapting teaching aids, pacing, and assessment methods to remove barriers',
    ],
    correctOption: 'D',
    explanation:
      'Inclusive education adapts pedagogy, materials, and environments so every learner participates meaningfully alongside peers.',
  },
  {
    questionNo: 5,
    sectionName: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    questionText:
      'Intrinsic motivation in a learner is most clearly demonstrated when a student:',
    options: [
      'Solves extra science puzzles out of curiosity even without extra marks',
      'Completes homework only to avoid losing recess privileges',
      'Memorizes definitions solely to win a cash prize',
      'Copies notes to escape reprimand from parents',
    ],
    correctOption: 'A',
    explanation:
      'Intrinsic motivation arises from internal interest, curiosity, and personal satisfaction in learning.',
  },
  {
    questionNo: 6,
    sectionName: 'Part I: Child Development & Pedagogy',
    subject: 'Child Development & Pedagogy',
    questionText:
      'When a teacher gradually reduces hints as a student gains confidence in solving word problems, this technique is known as:',
    options: [
      'Rote conditioning',
      'Scaffolding',
      'Negative reinforcement',
      'Passive lecturing',
    ],
    correctOption: 'B',
    explanation:
      'Scaffolding provides structured temporary support that is tapered off as learner independence grows.',
  },

  // Part II: Language I — English Comprehension & Pedagogy (Q7–Q12)
  {
    questionNo: 7,
    sectionName: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    questionText:
      'Which approach helps primary students build reading fluency most effectively?',
    options: [
      'Forbidding learners from reading illustrated storybooks',
      'Testing spelling lists without reading connected text',
      'Guided read-aloud sessions paired with discussion of meaning',
      'Asking learners to copy paragraphs silently for an hour',
    ],
    correctOption: 'C',
    explanation:
      'Guided read-alouds model phrasing, expression, and comprehension together to develop fluent reading.',
  },
  {
    questionNo: 8,
    sectionName: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    questionText:
      'Choose the sentence with the correct subject-verb agreement:',
    options: [
      'Each of the library books have a barcode label.',
      'The bundle of exam sheets were placed on the desk.',
      'Neither the teacher nor the students was late to assembly.',
      'Every student in the classroom is ready for the quiz.',
    ],
    correctOption: 'D',
    explanation:
      'The singular determiner "Every student" takes the singular verb "is".',
  },
  {
    questionNo: 9,
    sectionName: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    questionText:
      'In language pedagogy, "skimming" a passage means reading quickly to:',
    options: [
      'Grasp the overall main idea or gist of the text',
      'Memorize every punctuation mark verbatim',
      'Count the total number of syllables on the page',
      'Translate every word literally into another language',
    ],
    correctOption: 'A',
    explanation:
      'Skimming is rapid reading aimed at understanding the general theme or overview of a text.',
  },
  {
    questionNo: 10,
    sectionName: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    questionText:
      'Select the word closest in meaning to "CONCISE":',
    options: ['Lengthy', 'Brief', 'Unclear', 'Noisy'],
    correctOption: 'B',
    explanation:
      '"Concise" means expressing ideas clearly in a few words—synonymous with "brief".',
  },
  {
    questionNo: 11,
    sectionName: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    questionText:
      'Multilingualism in an Indian primary classroom should be viewed by a teacher as:',
    options: [
      'A barrier that must be eliminated immediately',
      'A sign that students lack discipline',
      'A cognitive and cultural resource that enriches classroom learning',
      'A reason to delay teaching reading and writing',
    ],
    correctOption: 'C',
    explanation:
      'National education frameworks recognize home languages and multilingualism as valuable learning resources.',
  },
  {
    questionNo: 12,
    sectionName: 'Part II: Language I (English Comprehension & Pedagogy)',
    subject: 'Language I (English)',
    questionText:
      'Which of the following is an example of productive language skills?',
    options: [
      'Listening and reading',
      'Listening and observing',
      'Reading and underlining',
      'Speaking and writing',
    ],
    correctOption: 'D',
    explanation:
      'Speaking and writing require producing language output, whereas listening and reading are receptive skills.',
  },

  // Part III: Language II — Applied Grammar & Pedagogy (Q13–Q18)
  {
    questionNo: 13,
    sectionName: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    questionText:
      'Identify the correct preposition to complete the sentence: "The science exhibition begins ___ 9:30 AM sharp."',
    options: ['at', 'on', 'between', 'into'],
    correctOption: 'A',
    explanation:
      'The preposition "at" is used for exact clock times such as "at 9:30 AM".',
  },
  {
    questionNo: 14,
    sectionName: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    questionText:
      'What is the primary goal of diagnostic testing in language teaching?',
    options: [
      'Assigning final promotion certificates',
      'Identifying specific learning difficulties so remedial support can be planned',
      'Comparing teachers across different schools',
      'Eliminating oral classroom activities',
    ],
    correctOption: 'B',
    explanation:
      'Diagnostic tests pinpoint exact skill gaps to inform targeted remedial instruction.',
  },
  {
    questionNo: 15,
    sectionName: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    questionText:
      'Choose the passive voice form of: "The students planted twenty saplings."',
    options: [
      'Twenty saplings are planted by the students.',
      'Twenty saplings have been planted by the students.',
      'Twenty saplings were planted by the students.',
      'The students were planting twenty saplings.',
    ],
    correctOption: 'C',
    explanation:
      'Simple past active ("planted") converts to simple past passive ("were planted").',
  },
  {
    questionNo: 16,
    sectionName: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    questionText:
      'Which word is the antonym of "SCARCE"?',
    options: ['Rare', 'Limited', 'Tiny', 'Abundant'],
    correctOption: 'D',
    explanation:
      '"Scarce" means in short supply; its direct opposite is "abundant".',
  },
  {
    questionNo: 17,
    sectionName: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    questionText:
      'Role-play activities in a second-language classroom primarily strengthen:',
    options: [
      'Contextual speaking and communicative confidence',
      'Silent dictionary memorization',
      'Mechanical transcription speed only',
      'Isolated grammar rule recitation',
    ],
    correctOption: 'A',
    explanation:
      'Role-play engages learners in authentic, purposeful dialogue that builds communicative competence.',
  },
  {
    questionNo: 18,
    sectionName: 'Part III: Language II (Applied Grammar & Pedagogy)',
    subject: 'Language II',
    questionText:
      'In the sentence "She solved the puzzle quickly", the word "quickly" functions as:',
    options: ['An adjective', 'An adverb', 'A conjunction', 'A pronoun'],
    correctOption: 'B',
    explanation:
      '"Quickly" modifies the verb "solved", describing how the action occurred, so it is an adverb.',
  },

  // Part IV: Mathematics (Q19–Q24)
  {
    questionNo: 19,
    sectionName: 'Part IV: Mathematics',
    subject: 'Mathematics',
    questionText:
      'What is the place value of the digit 7 in the number 47,825?',
    options: ['70', '700', '7,000', '70,000'],
    correctOption: 'C',
    explanation:
      'In 47,825, the digit 7 stands in the thousands place, giving a place value of 7 × 1,000 = 7,000.',
  },
  {
    questionNo: 20,
    sectionName: 'Part IV: Mathematics',
    subject: 'Mathematics',
    questionText:
      'A rectangular classroom floor is 12 meters long and 8 meters wide. What is its perimeter?',
    options: ['20 meters', '32 meters', '96 meters', '40 meters'],
    correctOption: 'D',
    explanation:
      'Perimeter of a rectangle = 2 × (length + breadth) = 2 × (12 + 8) = 40 meters.',
  },
  {
    questionNo: 21,
    sectionName: 'Part IV: Mathematics',
    subject: 'Mathematics',
    questionText:
      'If a bus leaves a station at 08:45 AM and arrives at 11:15 AM on the same day, how long was the journey?',
    options: [
      '2 hours 30 minutes',
      '2 hours 15 minutes',
      '3 hours 30 minutes',
      '1 hour 45 minutes',
    ],
    correctOption: 'A',
    explanation:
      'From 08:45 AM to 10:45 AM is 2 hours, plus 30 minutes to 11:15 AM = 2 hours 30 minutes.',
  },
  {
    questionNo: 22,
    sectionName: 'Part IV: Mathematics',
    subject: 'Mathematics',
    questionText:
      'Which fraction is equivalent to 3/4?',
    options: ['6/10', '9/12', '12/18', '15/24'],
    correctOption: 'B',
    explanation:
      'Multiplying numerator and denominator of 3/4 by 3 yields 9/12.',
  },
  {
    questionNo: 23,
    sectionName: 'Part IV: Mathematics',
    subject: 'Mathematics',
    questionText:
      'What is the smallest prime number that is greater than 10?',
    options: ['12', '13', '11', '15'],
    correctOption: 'C',
    explanation:
      '11 has only two factors (1 and 11) and is the first prime number immediately after 10.',
  },
  {
    questionNo: 24,
    sectionName: 'Part IV: Mathematics',
    subject: 'Mathematics',
    questionText:
      'A school library bought 15 sets of storybooks with 14 books in each set. How many books were bought in total?',
    options: ['190', '200', '225', '210'],
    correctOption: 'D',
    explanation:
      '15 × 14 = 15 × (10 + 4) = 150 + 60 = 210 books.',
  },

  // Part V: Environmental Studies (EVS) (Q25–Q30)
  {
    questionNo: 25,
    sectionName: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    questionText:
      'Which process in green plants converts sunlight, water, and carbon dioxide into glucose and oxygen?',
    options: ['Photosynthesis', 'Condensation', 'Erosion', 'Fermentation'],
    correctOption: 'A',
    explanation:
      'Photosynthesis uses chlorophyll and sunlight to synthesize food (glucose) and release oxygen.',
  },
  {
    questionNo: 26,
    sectionName: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    questionText:
      'Which of the following is a renewable source of energy?',
    options: ['Coal', 'Solar energy', 'Natural gas', 'Crude petroleum'],
    correctOption: 'B',
    explanation:
      'Solar energy is naturally replenished continuously, whereas coal, natural gas, and petroleum are finite fossil fuels.',
  },
  {
    questionNo: 27,
    sectionName: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    questionText:
      'Rainwater harvesting in schools and homes primarily helps to:',
    options: [
      'Increase soil salinity on rooftops',
      'Prevent clouds from forming',
      'Recharge groundwater and conserve freshwater supplies',
      'Replace oxygen in the atmosphere',
    ],
    correctOption: 'C',
    explanation:
      'Collecting and directing rooftop rainwater into recharge pits replenishes local groundwater tables.',
  },
  {
    questionNo: 28,
    sectionName: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    questionText:
      'Which vitamin is essential for maintaining healthy vision, especially in dim light?',
    options: ['Vitamin K', 'Vitamin B12', 'Vitamin D', 'Vitamin A'],
    correctOption: 'D',
    explanation:
      'Vitamin A supports retinal health and prevents night blindness.',
  },
  {
    questionNo: 29,
    sectionName: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    questionText:
      'In the water cycle, the change of water vapor back into tiny liquid droplets to form clouds is called:',
    options: ['Condensation', 'Evaporation', 'Transpiration', 'Infiltration'],
    correctOption: 'A',
    explanation:
      'Cooling water vapor in the upper atmosphere undergoes condensation to form cloud droplets.',
  },
  {
    questionNo: 30,
    sectionName: 'Part V: Environmental Studies (EVS)',
    subject: 'Environmental Studies',
    questionText:
      'Which pedagogical activity is most suitable for teaching primary students about local birds and trees?',
    options: [
      'Dictating Latin taxonomy names without pictures',
      'Conducting a guided nature walk and recording observations in a journal',
      'Skipping the chapter due to outdoor weather',
      'Testing memorized definitions only',
    ],
    correctOption: 'B',
    explanation:
      'EVS pedagogy emphasizes experiential observation of learners’ immediate environment through guided exploration.',
  },
];

function buildDemoAnswerKey(): Record<number, AnswerKeyEntry> {
  const key: Record<number, AnswerKeyEntry> = {};
  for (const q of DEMO_CTET_SAMPLE_QUESTIONS) {
    key[q.questionNo] = {
      questionNo: q.questionNo,
      acceptedAnswers: [q.correctOption],
      isDropped: false,
      explanation: q.explanation,
      subject: q.subject,
    };
  }
  return key;
}

const DEMO_TIMESTAMP = '2026-12-07T00:00:00.000Z';
const DEMO_ANSWER_KEY = buildDemoAnswerKey();

/**
 * Single clearly labeled Demonstration / Sample paper seeded in Phase 2 so the full
 * PYQ Library -> Split-View PDF+OMR Practice -> Unified Scoring -> Result PDF flow
 * can be verified end to end. Explicitly labeled everywhere as NOT an official PYQ.
 */
export const DEMO_CTET_PAPER_RECORD: PYQPaperRecord = {
  id: 'paper-demo-ctet-p1-sample-30q',
  title: 'CTET Paper 1 Style Practice Set (30 Qs) — Demonstration / Sample',
  hindiTitle: 'सीटीईटी पेपर 1 शैली अभ्यास सेट (30 प्रश्न) — डेमो / नमूना',
  englishTitle: 'CTET Paper 1 Style Demonstration Sample Paper (Not an Official PYQ)',
  categoryId: 'cat-teaching',
  examId: 'exam-ctet',
  examSlug: 'ctet',
  examName: 'CTET',
  paperType: 'demonstration',
  isDemonstration: true,
  year: 2026,
  examDate: '2026-12-07',
  shift: 'Sample Practice Set',
  paperCode: 'DEMO-CTET-P1-30Q',
  language: 'English',
  examMode: 'omr',

  totalQuestions: 30,
  totalMarks: 30,
  durationMinutes: 30,
  marksPerCorrect: 1,
  negativeMarks: 0,
  optionsCount: 4,
  optionLabels: ['A', 'B', 'C', 'D'],
  droppedPolicy: 'bonus_all',
  sections: DEMO_CTET_SECTIONS,
  instructions: [
    'DEMONSTRATION / SAMPLE — NOT AN OFFICIAL PYQ: This 30-question original sample paper is provided to test OMRWallah’s split-view PDF + Digital OMR practice workflow.',
    'All 30 questions are compulsory across 5 CTET Paper 1 sections (6 questions per section).',
    'Marking Scheme: +1 mark for each correct answer, 0 negative marks for incorrect or unattempted questions.',
    'Total Duration: 30 minutes. Your answers and remaining time are auto-saved locally in your browser.',
  ],

  pdfSourceType: 'hosted',
  pdfUrl: DEMO_CTET_PDF_PUBLIC_PATH,
  externalPdfUrl: '',
  officialSourceUrl: 'https://ctet.nic.in/',
  sourceAttribution:
    'Demonstration / Sample — Not an Official PYQ. Original 30-question sample set authored for OMRWallah testing. Visit ctet.nic.in for official CBSE CTET question papers and notifications.',
  copyrightOwnership: 'omrwallah_original',
  licenseType: 'original_omrwallah',
  redistributionPermission: 'allowed_with_attribution',
  permissionEvidence:
    'Original 30-question educational demonstration sample authored by OMRWallah.',
  allowPdfDownload: true,
  pdfFileName: DEMO_CTET_PDF_FILENAME,
  pdfPageCount: 5,
  pdfSizeBytes: 14650,

  answerKey: DEMO_ANSWER_KEY,
  answerKeySourceUrl: 'https://ctet.nic.in/',
  answerKeyPaperCode: 'DEMO-CTET-P1-30Q',

  slug: 'ctet-paper-1-demonstration-sample-30q',
  seoTitle: 'CTET Paper 1 Style Demonstration Sample Paper (OMR Practice) | OMRWallah',
  metaDescription:
    'Try OMRWallah’s free split-view PDF + Digital OMR practice interface with this 30-question CTET Paper 1 style Demonstration / Sample paper (not an official PYQ) and instant scorecard.',
  tags: ['CTET', 'Demonstration', 'Sample Paper', 'OMR Practice', 'Teaching', 'Free'],
  featuredImage: '/images/omr/ctet-paper-1-150-questions-omr-sheet-preview.png',
  canonicalPath: '/pyq/ctet/ctet-paper-1-demonstration-sample-30q',

  status: 'published',
  currentVersion: 1,
  publishedVersionNumber: 1,
  versions: [
    {
      versionNumber: 1,
      publishedAt: DEMO_TIMESTAMP,
      publishedByUid: 'system-seed-demo',
      publishedByEmail: 'system@omrwallah.local',
      title: 'CTET Paper 1 Style Practice Set (30 Qs) — Demonstration / Sample',
      hindiTitle: 'सीटीईटी पेपर 1 शैली अभ्यास सेट (30 प्रश्न) — डेमो / नमूना',
      englishTitle: 'CTET Paper 1 Style Demonstration Sample Paper (Not an Official PYQ)',
      paperCode: 'DEMO-CTET-P1-30Q',
      year: 2026,
      examDate: '2026-12-07',
      shift: 'Sample Practice Set',
      language: 'English',
      examMode: 'omr',
      totalQuestions: 30,
      totalMarks: 30,
      durationMinutes: 30,
      marksPerCorrect: 1,
      negativeMarks: 0,
      optionsCount: 4,
      optionLabels: ['A', 'B', 'C', 'D'],
      droppedPolicy: 'bonus_all',
      sections: DEMO_CTET_SECTIONS,
      instructions: [
        'DEMONSTRATION / SAMPLE — NOT AN OFFICIAL PYQ: This 30-question original sample paper is provided to test OMRWallah’s split-view PDF + Digital OMR practice workflow.',
        'All 30 questions are compulsory across 5 CTET Paper 1 sections (6 questions per section).',
        'Marking Scheme: +1 mark for each correct answer, 0 negative marks for incorrect or unattempted questions.',
        'Total Duration: 30 minutes. Your answers and remaining time are auto-saved locally in your browser.',
      ],
      pdfSourceType: 'hosted',
      pdfUrl: DEMO_CTET_PDF_PUBLIC_PATH,
      externalPdfUrl: '',
      officialSourceUrl: 'https://ctet.nic.in/',
      sourceAttribution:
        'Demonstration / Sample — Not an Official PYQ. Original 30-question sample set authored for OMRWallah testing. Visit ctet.nic.in for official CBSE CTET question papers and notifications.',
      copyrightOwnership: 'omrwallah_original',
      licenseType: 'original_omrwallah',
      redistributionPermission: 'allowed_with_attribution',
      permissionEvidence:
        'Original 30-question educational demonstration sample authored by OMRWallah.',
      allowPdfDownload: true,
      pdfFileName: DEMO_CTET_PDF_FILENAME,
      pdfPageCount: 5,
      pdfSizeBytes: 14650,
      answerKey: DEMO_ANSWER_KEY,
      answerKeySourceUrl: 'https://ctet.nic.in/',
      answerKeyPaperCode: 'DEMO-CTET-P1-30Q',
    },
  ],
  createdAt: DEMO_TIMESTAMP,
  updatedAt: DEMO_TIMESTAMP,
  publishedAt: DEMO_TIMESTAMP,
};
