import { OMRConfig } from '../types/omr';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA } from './templates';

export interface StaticOMRPdfItem {
  id: string;
  templateId: string;
  category: 'blank' | 'exam';
  badge: string;
  title: string;
  shortTitle: string;
  questions: number;
  columns: number;
  options: number;
  durationMinutes: number;
  examType: string;
  isUnofficialExamPractice?: boolean;
  unofficialNotice?: string;
  pdfFilename: string;
  pdfPath: string;
  previewFilename: string;
  previewImage: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  imageTitle: string;
  imageCaption: string;
  description: string;
  bestFor: string;
  config: OMRConfig;
  /** Exam-wise prebuilt sheets: stream chip + practice hub slug + pattern honesty note. */
  stream?: 'teaching' | 'government' | 'entrance' | 'blank';
  examSlug?: string;
  patternNote?: string;
  searchText?: string;
}

export const OMR_PREVIEW_IMAGE_WIDTH = 840;
export const OMR_PREVIEW_IMAGE_HEIGHT = 1188;

function buildBlankMonochromeConfig(
  id: string,
  questionsCount: number,
  columns: '1' | '2' | '4' | '5',
  title: string,
  subtitle: string,
  timeDuration: string
): OMRConfig {
  return {
    ...DEFAULT_OMR_CONFIG,
    id,
    title,
    category: 'Blank',
    questionsCount,
    optionsCount: 4,
    optionLabels: ['A', 'B', 'C', 'D'],
    layoutColumns: columns,
    gridDensity: questionsCount >= 150 ? 'compact' : 'standard',
    rollNumberDigits: questionsCount === 25 ? 6 : questionsCount >= 150 ? 8 : 7,
    rollNumberStyle: questionsCount >= 150 ? 'boxes' : 'both',
    enableSections: false,
    sections: undefined,
    enableInstructions: questionsCount <= 150,
    enableWatermark: false,
    printMode: 'monochrome',
    header: {
      ...DEFAULT_OMR_CONFIG.header,
      schoolName: 'BLANK OMR ANSWER SHEET',
      tagline: subtitle,
      examName: `${questionsCount} Questions Blank OMR`,
      subjectName: 'General Practice / Mock Test',
      date: '',
      timeDuration,
      setSeries: 'A',
    },
    footerText: 'Free Printable Blank A4 OMR Sheet • OMRWallah.in',
  };
}

const ctetPaper1Base = TEMPLATES_DATA.find((t) => t.id === 'ctet-paper1-150')!;
const ctetPaper2Base = TEMPLATES_DATA.find((t) => t.id === 'ctet-paper2-150')!;


export interface ExamSheetDef {
  slug: string;
  examName: string;
  sheetName: string;
  stream: 'teaching' | 'government' | 'entrance';
  questions: number;
  options?: number;
  durationMinutes: number;
  marking: string;
  subjects: string;
  sections?: Array<{ name: string; startQ: number; endQ: number }>;
  patternNote: string;
  searchText: string;
}

/**
 * Har catalog exam ki prebuilt practice OMR sheet.
 * Question count / duration / marking seedCatalog ke exam pattern se liye gaye hain;
 * jahan pattern aam (common) hai wahan patternNote me saaf likha hai.
 * Ye sab unofficial practice sheets hain — kisi board/commission se sambandhit nahi.
 */
export const EXAM_SHEET_DEFS: ExamSheetDef[] = [
  // Teaching
  { slug: 'uptet', examName: 'UPTET', sheetName: 'UPTET Paper 1 / Paper 2', stream: 'teaching', questions: 150, durationMinutes: 150, marking: '+1 / 0 (no negative)', subjects: 'CDP, Language I, Language II, Maths, EVS / Subject', sections: [{name:'CDP',startQ:1,endQ:30},{name:'Language I',startQ:31,endQ:60},{name:'Language II',startQ:61,endQ:90},{name:'Maths',startQ:91,endQ:120},{name:'EVS / Subject',startQ:121,endQ:150}], patternNote: '150Q pattern — Paper 1 aur Paper 2 dono ke liye', searchText: 'uptet up tet teacher primary upper primary' },
  { slug: 'mp-tet', examName: 'MP TET Varg 3', sheetName: 'MP TET Varg 3 (Primary)', stream: 'teaching', questions: 150, durationMinutes: 150, marking: '+1 / 0 (no negative)', subjects: 'CDP, Hindi, English/Sanskrit, Maths, EVS', sections: [{name:'CDP',startQ:1,endQ:30},{name:'Hindi',startQ:31,endQ:60},{name:'English / Sanskrit',startQ:61,endQ:90},{name:'Mathematics',startQ:91,endQ:120},{name:'EVS',startQ:121,endQ:150}], patternNote: '150Q pattern — Varg 3 primary teacher', searchText: 'mp tet varg 3 mptet primary teacher madhyamik prathmik' },
  { slug: 'mptet-varg-2', examName: 'MP TET Varg 2', sheetName: 'MP TET Varg 2 (Middle School)', stream: 'teaching', questions: 150, durationMinutes: 150, marking: '+1 / 0 (no negative)', subjects: 'CDP, Hindi, English, Sanskrit, Subject (Maths/Science/SST)', sections: [{name:'CDP',startQ:1,endQ:30},{name:'Hindi',startQ:31,endQ:60},{name:'English',startQ:61,endQ:90},{name:'Sanskrit',startQ:91,endQ:120},{name:'Subject',startQ:121,endQ:150}], patternNote: '150Q pattern — Varg 2 subject teacher', searchText: 'mp tet varg 2 mptet middle school subject teacher' },
  { slug: 'reet', examName: 'REET', sheetName: 'REET Level 1 / Level 2', stream: 'teaching', questions: 150, options: 5, durationMinutes: 150, marking: '+1 / 0 (no negative)', subjects: 'CDP, Language I, Language II, Maths, EVS / SST', sections: [{name:'CDP',startQ:1,endQ:30},{name:'Language I',startQ:31,endQ:60},{name:'Language II',startQ:61,endQ:90},{name:'Maths',startQ:91,endQ:120},{name:'EVS / SST',startQ:121,endQ:150}], patternNote: '150Q, 5 options (A-E) — E = unattempted', searchText: 'reet rajasthan teacher level 1 level 2' },
  { slug: 'bpsc-tre', examName: 'BPSC TRE', sheetName: 'BPSC TRE (Teacher)', stream: 'teaching', questions: 150, durationMinutes: 150, marking: '+1 / 0 (no negative)', subjects: 'Language (qualifying), General Studies, Subject', patternNote: 'Aam 150Q pattern — level ke hisab se section badal sakta hai', searchText: 'bpsc tre bihar teacher' },
  // Government — PSC / state
  { slug: 'upsc', examName: 'UPSC', sheetName: 'UPSC CSE Prelims GS Paper I', stream: 'government', questions: 100, durationMinutes: 120, marking: '+2 / -0.66', subjects: 'General Studies Paper I', patternNote: 'GS Paper I 100Q pattern', searchText: 'upsc cse prelims gs paper 1 civil services' },
  { slug: 'upsc', examName: 'UPSC CSAT', sheetName: 'UPSC CSE Prelims CSAT Paper II', stream: 'government', questions: 80, durationMinutes: 120, marking: '+2.5 / -0.83', subjects: 'CSAT Paper II — Comprehension, Reasoning, Maths', patternNote: 'CSAT Paper II 80Q pattern', searchText: 'upsc csat paper 2 aptitude' },
  { slug: 'mppsc', examName: 'MPPSC', sheetName: 'MPPSC Prelims GS Paper I', stream: 'government', questions: 100, durationMinutes: 120, marking: '+2 / 0 (no negative)', subjects: 'General Studies + MP GK', patternNote: 'Prelims GS 100Q pattern (CSAT bhi 100Q)', searchText: 'mppsc prelims state service gs' },
  { slug: 'uppsc', examName: 'UPPSC', sheetName: 'UPPSC PCS Prelims GS Paper I', stream: 'government', questions: 150, durationMinutes: 120, marking: '+1.33 / -0.44', subjects: 'General Studies Paper I + UP GK', patternNote: 'GS Paper I 150Q pattern', searchText: 'uppsc pcs prelims gs paper 1' },
  { slug: 'uppsc', examName: 'UPPSC CSAT', sheetName: 'UPPSC PCS Prelims CSAT Paper II', stream: 'government', questions: 100, durationMinutes: 120, marking: '+2 / -0.66', subjects: 'CSAT Paper II — Hindi, Reasoning, Maths', patternNote: 'CSAT Paper II 100Q pattern', searchText: 'uppsc csat paper 2' },
  { slug: 'bpsc', examName: 'BPSC', sheetName: 'BPSC CCE Prelims', stream: 'government', questions: 150, options: 5, durationMinutes: 120, marking: '+1 / -0.33', subjects: 'General Studies + Bihar Special', patternNote: '150Q, 5 options (A-E) pattern', searchText: 'bpsc cce prelims bihar' },
  { slug: 'mp-patwari', examName: 'MP Patwari', sheetName: 'MP Patwari / Group-2 Sub Group-4', stream: 'government', questions: 200, durationMinutes: 180, marking: '+1 / 0 (no negative)', subjects: 'Science, Hindi, English, Maths, GK, Computer, Reasoning, Management', sections: [{name:'General Science',startQ:1,endQ:25},{name:'General Hindi',startQ:26,endQ:50},{name:'General English',startQ:51,endQ:75},{name:'Mathematics',startQ:76,endQ:100},{name:'General Knowledge',startQ:101,endQ:125},{name:'Computer',startQ:126,endQ:150},{name:'Reasoning',startQ:151,endQ:175},{name:'Management',startQ:176,endQ:200}], patternNote: '200Q pattern — 8 section x 25Q', searchText: 'mp patwari group 2 subgroup 4 esb vyapam' },
  { slug: 'mp-police', examName: 'MP Police', sheetName: 'MP Police Constable', stream: 'government', questions: 100, durationMinutes: 120, marking: '+1 / 0 (no negative)', subjects: 'GK & Reasoning, Mental Aptitude, Science & Arithmetic', patternNote: 'Constable 100Q pattern', searchText: 'mp police constable si' },
  { slug: 'mp-esb', examName: 'MP ESB', sheetName: 'MP ESB (Vyapam) Common', stream: 'government', questions: 100, durationMinutes: 120, marking: '+1 / 0 (no negative)', subjects: 'GK, Hindi, English, Maths, Reasoning, Computer', patternNote: 'Aam 100Q pattern — post ke hisab se badal sakta hai', searchText: 'mp esb vyapam peb group' },
  // Government — SSC
  { slug: 'ssc-cgl', examName: 'SSC CGL', sheetName: 'SSC CGL Tier-1', stream: 'government', questions: 100, durationMinutes: 60, marking: '+2 / -0.5', subjects: 'Reasoning, GK, Quant, English', sections: [{name:'Reasoning',startQ:1,endQ:25},{name:'General Awareness',startQ:26,endQ:50},{name:'Quantitative Aptitude',startQ:51,endQ:75},{name:'English',startQ:76,endQ:100}], patternNote: 'Tier-1 100Q pattern — 4 section x 25Q', searchText: 'ssc cgl tier 1' },
  { slug: 'ssc-chsl', examName: 'SSC CHSL', sheetName: 'SSC CHSL Tier-1', stream: 'government', questions: 100, durationMinutes: 60, marking: '+2 / -0.5', subjects: 'English, Reasoning, Quant, GK', sections: [{name:'English',startQ:1,endQ:25},{name:'Reasoning',startQ:26,endQ:50},{name:'Quantitative Aptitude',startQ:51,endQ:75},{name:'General Awareness',startQ:76,endQ:100}], patternNote: 'Tier-1 100Q pattern — 4 section x 25Q', searchText: 'ssc chsl ldc deo' },
  { slug: 'ssc-gd', examName: 'SSC GD', sheetName: 'SSC GD Constable', stream: 'government', questions: 80, durationMinutes: 60, marking: '+2 / -0.25', subjects: 'Reasoning, GK, Maths, Hindi/English', sections: [{name:'Reasoning',startQ:1,endQ:20},{name:'GK & Awareness',startQ:21,endQ:40},{name:'Mathematics',startQ:41,endQ:60},{name:'Hindi / English',startQ:61,endQ:80}], patternNote: '80Q pattern — 4 section x 20Q', searchText: 'ssc gd constable capf' },
  { slug: 'ssc-mts', examName: 'SSC MTS', sheetName: 'SSC MTS / Havaldar', stream: 'government', questions: 90, durationMinutes: 90, marking: '+3 / -1', subjects: 'Maths, Reasoning, GK, English', patternNote: 'Aam 90Q pattern (Session I + II milakar)', searchText: 'ssc mts havaldar' },
  { slug: 'ssc-cpo', examName: 'SSC CPO', sheetName: 'SSC CPO Paper-I (SI)', stream: 'government', questions: 200, durationMinutes: 120, marking: '+1 / -0.25', subjects: 'Reasoning, GK, Quant, English', sections: [{name:'Reasoning',startQ:1,endQ:50},{name:'GK & Awareness',startQ:51,endQ:100},{name:'Quantitative Aptitude',startQ:101,endQ:150},{name:'English',startQ:151,endQ:200}], patternNote: 'Paper-I 200Q pattern — 4 section x 50Q', searchText: 'ssc cpo si delhi police capf' },
  { slug: 'ssc-selection-post', examName: 'SSC Selection Post', sheetName: 'SSC Selection Post', stream: 'government', questions: 100, durationMinutes: 60, marking: '+2 / -0.5', subjects: 'Reasoning, GK, Quant, English', sections: [{name:'Reasoning',startQ:1,endQ:25},{name:'General Awareness',startQ:26,endQ:50},{name:'Quantitative Aptitude',startQ:51,endQ:75},{name:'English',startQ:76,endQ:100}], patternNote: '100Q pattern — 4 section x 25Q', searchText: 'ssc selection post phase' },
  // Government — Railway / Banking
  { slug: 'rrb-ntpc', examName: 'RRB NTPC', sheetName: 'RRB NTPC CBT-1', stream: 'government', questions: 100, durationMinutes: 90, marking: '+1 / -0.33', subjects: 'GK, Maths, Reasoning', patternNote: 'CBT-1 100Q pattern (CBT-2 120Q)', searchText: 'rrb ntpc railway cbt' },
  { slug: 'rrb-group-d', examName: 'RRB Group D', sheetName: 'RRB Group D (Level 1)', stream: 'government', questions: 100, durationMinutes: 90, marking: '+1 / -0.33', subjects: 'Science, Maths, Reasoning, GK', patternNote: '100Q pattern', searchText: 'rrb group d level 1 railway' },
  { slug: 'rrb-alp', examName: 'RRB ALP', sheetName: 'RRB ALP CBT-1', stream: 'government', questions: 75, durationMinutes: 60, marking: '+1 / -0.33', subjects: 'Maths, Mental Ability, Science, GK', patternNote: 'CBT-1 75Q pattern', searchText: 'rrb alp assistant loco pilot railway' },
  { slug: 'rrb-technician', examName: 'RRB Technician', sheetName: 'RRB Technician Grade I / III', stream: 'government', questions: 100, durationMinutes: 90, marking: '+1 / -0.33', subjects: 'Maths, Reasoning, Science, GK', patternNote: '100Q pattern', searchText: 'rrb technician railway grade' },
  { slug: 'banking', examName: 'Banking', sheetName: 'Banking Prelims (IBPS / SBI)', stream: 'government', questions: 100, durationMinutes: 60, marking: '+1 / -0.25', subjects: 'English, Quant, Reasoning', patternNote: 'Aam Prelims 100Q pattern — exam ke hisab se badal sakta hai', searchText: 'banking ibps sbi po clerk rbi prelims' },
  // Entrance
  { slug: 'neet', examName: 'NEET', sheetName: 'NEET UG', stream: 'entrance', questions: 180, durationMinutes: 180, marking: '+4 / -1', subjects: 'Physics, Chemistry, Botany, Zoology', sections: [{name:'Physics',startQ:1,endQ:45},{name:'Chemistry',startQ:46,endQ:90},{name:'Botany',startQ:91,endQ:135},{name:'Zoology',startQ:136,endQ:180}], patternNote: '180Q pattern — 4 section x 45Q', searchText: 'neet ug medical mbbs' },
  { slug: 'jee-main', examName: 'JEE Main', sheetName: 'JEE Main Paper 1', stream: 'entrance', questions: 75, durationMinutes: 180, marking: '+4 / -1', subjects: 'Physics, Chemistry, Mathematics', sections: [{name:'Physics',startQ:1,endQ:25},{name:'Chemistry',startQ:26,endQ:50},{name:'Mathematics',startQ:51,endQ:75}], patternNote: '75Q pattern — har subject 20 MCQ + 5 numeric', searchText: 'jee main engineering nta' },
  { slug: 'law-entrance', examName: 'CLAT', sheetName: 'CLAT UG (Law Entrance)', stream: 'entrance', questions: 120, durationMinutes: 120, marking: '+1 / -0.25', subjects: 'English, GK, Legal Reasoning, Logical Reasoning, Quant', patternNote: 'CLAT UG 120Q pattern', searchText: 'clat law entrance ailet llb' },
  { slug: 'university-exams', examName: 'CUET', sheetName: 'CUET UG (University)', stream: 'entrance', questions: 50, durationMinutes: 60, marking: '+5 / -1', subjects: 'Language / Domain / General Test', patternNote: 'Aam 50Q per-paper pattern', searchText: 'cuet university ug pg entrance' },
];

function examSheetColumns(questions: number, options: number): number {
  if (questions <= 50) return 2;
  if (questions <= 120) return 4;
  if (questions === 150) return options >= 5 ? 4 : 5;
  if (questions === 180) return 5;
  return 5;
}

function buildExamSheetItem(def: ExamSheetDef): StaticOMRPdfItem {
  const options = def.options ?? 4;
  const optionLabels = options >= 5 ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];
  const fileSlug = def.sheetName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const pdfFilename = `${fileSlug}-omr-sheet.pdf`;
  return {
    id: `static-exam-${fileSlug}`,
    templateId: `exam-${fileSlug}`,
    category: 'exam',
    badge: `${def.examName.toUpperCase()} • ${def.questions}Q • UNOFFICIAL`,
    title: `${def.sheetName} OMR Sheet PDF (${def.questions} Qs — Unofficial Practice)`,
    shortTitle: `${def.sheetName} OMR Sheet`,
    questions: def.questions,
    columns: examSheetColumns(def.questions, options),
    options,
    durationMinutes: def.durationMinutes,
    examType: def.examName,
    isUnofficialExamPractice: true,
    unofficialNotice: 'Unofficial Practice Sheet — For Self-Study Only',
    pdfFilename,
    pdfPath: `/pdfs/${pdfFilename}`,
    previewFilename: `${fileSlug}-omr-sheet-preview.png`,
    previewImage: `/images/omr/${fileSlug}-omr-sheet-preview.png`,
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt: `Unofficial ${def.sheetName} ${def.questions} questions OMR practice sheet PDF preview in A4 black and white format with ${optionLabels[0]} to ${optionLabels[optionLabels.length - 1]} answer bubbles`,
    imageTitle: `${def.sheetName} ${def.questions} Questions Unofficial Practice OMR Sheet PDF Preview`,
    imageCaption: `Unofficial A4 black-and-white ${def.sheetName} practice OMR sheet (${def.questions} questions, ${def.marking} marking) for offline self-study practice.`,
    description: `Unofficial ${def.sheetName} practice OMR sheet — ${def.questions} questions, ${def.durationMinutes} minutes, marking ${def.marking}. ${def.patternNote}.`,
    bestFor: `${def.examName} offline timed self-study practice`,
    stream: def.stream,
    examSlug: def.slug,
    patternNote: def.patternNote,
    searchText: `${def.examName} ${def.sheetName} ${def.searchText} ${def.questions} questions omr sheet pdf`,
    config: {
      ...DEFAULT_OMR_CONFIG,
      id: `${fileSlug}-omr-sheet`,
      title: `${def.sheetName} Practice OMR Sheet (${def.questions} Questions)`,
      category: 'Competitive',
      questionsCount: def.questions,
      optionsCount: options,
      optionLabels,
      layoutColumns: def.questions === 180 ? 'auto' : def.questions >= 150 ? (String(examSheetColumns(def.questions, options)) as '4' | '5') : 'auto',
      gridDensity: def.questions >= 120 ? 'compact' : 'standard',
      rollNumberDigits: 8,
      rollNumberStyle: def.questions >= 150 ? 'boxes' : 'both',
      enableSections: def.questions <= 150 && options < 5 && Boolean(def.sections?.length),
      sections: def.sections?.map((sec, i) => ({
        id: `sec${i + 1}`,
        name: sec.name,
        startQ: sec.startQ,
        endQ: sec.endQ,
        startQuestion: sec.startQ,
        endQuestion: sec.endQ,
      })),
      enableInstructions: def.questions <= 120,
      enableWatermark: false,
      printMode: 'monochrome',
      header: {
        ...DEFAULT_OMR_CONFIG.header,
        schoolName: `${def.examName.toUpperCase()} — UNOFFICIAL PRACTICE OMR`,
        tagline: `${def.patternNote} • Marking ${def.marking}`,
        examName: `${def.sheetName} Practice Test`,
        subjectName: def.subjects,
        date: '',
        timeDuration: `${def.durationMinutes} Mins`,
        setSeries: 'A',
      },
      footerText: `Unofficial Practice Sheet by OMRWallah.in • For Self-Study Only`,
    },
  };
}

export const EXAM_STATIC_OMR_PDFS: StaticOMRPdfItem[] = EXAM_SHEET_DEFS.map(buildExamSheetItem);

export const STATIC_OMR_PDFS: StaticOMRPdfItem[] = [
  {
    id: 'static-omr-25',
    templateId: 'quick-practice-25',
    category: 'blank',
    badge: '25 QUESTIONS',
    title: '25 Questions Blank OMR Sheet PDF',
    shortTitle: '25 Questions OMR Sheet',
    questions: 25,
    columns: 2,
    options: 4,
    durationMinutes: 25,
    examType: 'General',
    pdfFilename: 'omr-sheet-25-questions.pdf',
    pdfPath: '/pdfs/omr-sheet-25-questions.pdf',
    previewFilename: 'omr-sheet-25-questions-preview.png',
    previewImage: '/images/omr/omr-sheet-25-questions-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Printable 25 questions blank OMR sheet PDF preview in A4 black and white format with A to D answer bubbles and roll number grid',
    imageTitle: '25 Questions Blank A4 OMR Sheet PDF Preview',
    imageCaption:
      'Free black-and-white printable 25-question A4 OMR answer sheet with 2-column A–D bubbles, roll number matrix, and alignment marks.',
    description:
      'Spacious 2-column black-and-white A4 sheet with extra-clear A–D bubbles, roll number matrix, and candidate signature block.',
    bestFor: 'Classroom quizzes, daily practice problems (DPPs), chapter unit tests',
    config: buildBlankMonochromeConfig(
      'omr-sheet-25-questions',
      25,
      '2',
      'Blank 25 Questions OMR Sheet (A4)',
      'Compact 2-Column Monochrome Quiz & DPP Layout',
      '25 Mins'
    ),
  },
  {
    id: 'static-omr-50',
    templateId: 'school-exam-50',
    category: 'blank',
    badge: '50 QUESTIONS',
    title: '50 Questions Blank OMR Sheet PDF',
    shortTitle: '50 Questions OMR Sheet',
    questions: 50,
    columns: 2,
    options: 4,
    durationMinutes: 45,
    examType: 'General',
    pdfFilename: 'omr-sheet-50-questions.pdf',
    pdfPath: '/pdfs/omr-sheet-50-questions.pdf',
    previewFilename: 'omr-sheet-50-questions-preview.png',
    previewImage: '/images/omr/omr-sheet-50-questions-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Printable 50 questions blank OMR sheet PDF preview in A4 black and white format with 2 columns of 25 rows and A to D bubbles',
    imageTitle: '50 Questions Blank A4 OMR Sheet PDF Preview',
    imageCaption:
      'Free black-and-white printable 50-question A4 OMR sheet laid out in 2 balanced columns of 25 questions with roll number bubbles.',
    description:
      'Clean 2-column × 25-row black-and-white A4 sheet with roll number bubbles, candidate signature box, and spacious A–D circles.',
    bestFor: 'CUET 50Q domain tests, school chapter quizzes, coaching weekly drills',
    config: buildBlankMonochromeConfig(
      'omr-sheet-50-questions',
      50,
      '2',
      'Blank 50 Questions OMR Sheet (A4)',
      'Standard 2-Column Monochrome Practice Layout',
      '45 Mins'
    ),
  },
  {
    id: 'static-omr-100',
    templateId: 'ssc-style-100',
    category: 'blank',
    badge: '100 QUESTIONS',
    title: '100 Questions Blank OMR Sheet PDF',
    shortTitle: '100 Questions OMR Sheet',
    questions: 100,
    columns: 4,
    options: 4,
    durationMinutes: 120,
    examType: 'General',
    pdfFilename: 'omr-sheet-100-questions.pdf',
    pdfPath: '/pdfs/omr-sheet-100-questions.pdf',
    previewFilename: 'omr-sheet-100-questions-preview.png',
    previewImage: '/images/omr/omr-sheet-100-questions-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Printable 100 questions blank OMR sheet PDF preview in A4 monochrome format with 4 columns of 25 questions and optical alignment marks',
    imageTitle: '100 Questions Blank A4 OMR Sheet PDF Preview',
    imageCaption:
      'Free black-and-white printable 100-question A4 OMR answer sheet featuring 4 columns of 25 questions for UPSC Prelims, SSC, and State PSC practice.',
    description:
      'Balanced 4-column A4 format (25 questions per column) with 4-corner alignment marks and crisp monochrome bubble borders.',
    bestFor: 'UPSC Prelims GS, SSC CGL/CHSL, MPPSC & State PSC mock papers',
    config: buildBlankMonochromeConfig(
      'omr-sheet-100-questions',
      100,
      '4',
      'Blank 100 Questions OMR Sheet (A4)',
      'Standard 4-Column Competitive Mock Layout',
      '120 Mins'
    ),
  },
  {
    id: 'static-omr-150',
    templateId: 'ctet-paper1-150',
    category: 'blank',
    badge: '150 QUESTIONS',
    title: '150 Questions Blank OMR Sheet PDF',
    shortTitle: '150 Questions OMR Sheet',
    questions: 150,
    columns: 5,
    options: 4,
    durationMinutes: 150,
    examType: 'General',
    pdfFilename: 'omr-sheet-150-questions.pdf',
    pdfPath: '/pdfs/omr-sheet-150-questions.pdf',
    previewFilename: 'omr-sheet-150-questions-preview.png',
    previewImage: '/images/omr/omr-sheet-150-questions-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Printable 150 questions blank OMR sheet PDF preview in single-page A4 black and white format with 5 columns of 30 rows and A to D bubbles',
    imageTitle: '150 Questions Blank A4 OMR Sheet PDF Preview',
    imageCaption:
      'Free single-page 150-question blank A4 OMR answer sheet PDF (5 columns × 30 rows) engineered for high-contrast black-and-white printing.',
    description:
      'Single-page A4 high-contrast 150-question answer grid (5 columns × 30 rows) engineered for zero toner bleed and comfortable pen bubbling.',
    bestFor: 'CTET Paper 1 & 2, UPTET, MP TET, Police SI & state teaching exams',
    config: buildBlankMonochromeConfig(
      'omr-sheet-150-questions',
      150,
      '5',
      'Blank 150 Questions OMR Sheet (A4)',
      'Single-Page 5-Column × 30-Row Monochrome Practice Grid',
      '150 Mins'
    ),
  },
  {
    id: 'static-omr-180',
    templateId: 'neet-style-180',
    category: 'blank',
    badge: '180 QUESTIONS',
    title: '180 Questions Blank OMR Sheet PDF',
    shortTitle: '180 Questions OMR Sheet',
    questions: 180,
    columns: 4,
    options: 4,
    durationMinutes: 180,
    examType: 'General',
    pdfFilename: 'omr-sheet-180-questions.pdf',
    pdfPath: '/pdfs/omr-sheet-180-questions.pdf',
    previewFilename: 'omr-sheet-180-questions-preview.png',
    previewImage: '/images/omr/omr-sheet-180-questions-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Printable 180 questions blank OMR sheet PDF preview in single-page A4 black and white format with 4 columns of 45 questions for full-length medical and entrance mocks',
    imageTitle: '180 Questions Blank A4 OMR Sheet PDF Preview',
    imageCaption:
      'Free black-and-white printable 180-question A4 OMR answer sheet (4 columns × 45 rows) suitable for NEET UG 180Q unofficial practice and grand tests.',
    description:
      'Single-page 4-column × 45-row monochrome A4 grid fitting all 180 questions clearly with crisp A–D bubbles and roll number boxes.',
    bestFor: 'NEET UG 180-question unofficial practice mocks, full-syllabus coaching tests',
    config: buildBlankMonochromeConfig(
      'omr-sheet-180-questions',
      180,
      '4',
      'Blank 180 Questions OMR Sheet (A4)',
      'Single-Page 4-Column × 45-Row Monochrome A4 Practice Sheet',
      '180 Mins'
    ),
  },
  {
    id: 'static-omr-200',
    templateId: 'blank-200-sheet',
    category: 'blank',
    badge: '200 QUESTIONS',
    title: '200 Questions Blank OMR Sheet PDF',
    shortTitle: '200 Questions OMR Sheet',
    questions: 200,
    columns: 5,
    options: 4,
    durationMinutes: 180,
    examType: 'General',
    pdfFilename: 'omr-sheet-200-questions.pdf',
    pdfPath: '/pdfs/omr-sheet-200-questions.pdf',
    previewFilename: 'omr-sheet-200-questions-preview.png',
    previewImage: '/images/omr/omr-sheet-200-questions-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Printable 200 questions blank OMR sheet PDF preview in single-page A4 black and white format with 5 columns of 40 questions and optical corner marks',
    imageTitle: '200 Questions Blank A4 OMR Sheet PDF Preview',
    imageCaption:
      'Free black-and-white printable 200-question A4 OMR answer sheet (5 columns × 40 rows) calibrated to display all 200 questions cleanly without clipping.',
    description:
      'Single-page 5-column × 40-row monochrome A4 grid calibrated to fit all 200 questions cleanly on one sheet without clipping.',
    bestFor: 'Full-length entrance test series, medical/state mega mocks & legacy 200Q drills',
    config: buildBlankMonochromeConfig(
      'omr-sheet-200-questions',
      200,
      '5',
      'Blank 200 Questions OMR Sheet (A4)',
      'Single-Page 5-Column × 40-Row Monochrome A4 Sheet',
      '180 Mins'
    ),
  },
  {
    id: 'static-ctet-paper-1',
    templateId: 'ctet-paper1-150',
    category: 'exam',
    badge: 'CTET PAPER 1 • UNOFFICIAL',
    title: 'CTET Paper 1 OMR Sheet PDF (150 Qs — Unofficial Practice)',
    shortTitle: 'CTET Paper 1 OMR Sheet (Unofficial)',
    questions: 150,
    columns: 5,
    options: 4,
    durationMinutes: 150,
    examType: 'CTET',
    stream: 'teaching',
    examSlug: 'ctet',
    patternNote: '150Q pattern — 5 section x 30Q, no negative marking',
    searchText: 'ctet paper teacher cbse 150 questions omr sheet pdf',
    isUnofficialExamPractice: true,
    unofficialNotice: 'Unofficial Practice Sheet — For Self-Study Only (Not Affiliated with CBSE)',
    pdfFilename: 'ctet-paper-1-omr-sheet.pdf',
    pdfPath: '/pdfs/ctet-paper-1-omr-sheet.pdf',
    previewFilename: 'ctet-paper-1-omr-sheet-preview.png',
    previewImage: '/images/omr/ctet-paper-1-omr-sheet-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Unofficial CTET Paper 1 150 questions OMR practice sheet PDF preview in A4 black and white format with 1 to 4 option bubbles and five subject sections',
    imageTitle: 'CTET Paper 1 150 Questions Unofficial Practice OMR Sheet PDF Preview',
    imageCaption:
      'Unofficial A4 black-and-white CTET Paper 1 practice OMR sheet (150 questions, 1–4 bubbles) covering CDP, Mathematics, EVS, Language I, and Language II.',
    description:
      'Unofficial Classes I–V primary practice OMR sheet with 150 MCQs, 1–4 numbered bubbles, and all five Paper 1 subject sections.',
    bestFor: 'CTET Paper 1 (Classes I–V) offline timed self-study practice',
    config: {
      ...ctetPaper1Base.config,
      id: 'ctet-paper-1-omr-sheet',
      printMode: 'monochrome',
      header: {
        ...ctetPaper1Base.config.header,
        subjectName: 'CDP, Math, EVS, Lang I & II',
        date: '',
      },
      footerText: 'Unofficial Practice Sheet by OMRWallah • For Self-Study Only (Not Affiliated with CBSE)',
    },
  },
  {
    id: 'static-ctet-paper-2',
    templateId: 'ctet-paper2-150',
    category: 'exam',
    badge: 'CTET PAPER 2 • UNOFFICIAL',
    title: 'CTET Paper 2 OMR Sheet PDF (150 Qs — Unofficial Practice)',
    shortTitle: 'CTET Paper 2 OMR Sheet (Unofficial)',
    questions: 150,
    columns: 5,
    options: 4,
    durationMinutes: 150,
    examType: 'CTET',
    stream: 'teaching',
    examSlug: 'ctet',
    patternNote: '150Q pattern — 5 section x 30Q, no negative marking',
    searchText: 'ctet paper teacher cbse 150 questions omr sheet pdf',
    isUnofficialExamPractice: true,
    unofficialNotice: 'Unofficial Practice Sheet — For Self-Study Only (Not Affiliated with CBSE)',
    pdfFilename: 'ctet-paper-2-omr-sheet.pdf',
    pdfPath: '/pdfs/ctet-paper-2-omr-sheet.pdf',
    previewFilename: 'ctet-paper-2-omr-sheet-preview.png',
    previewImage: '/images/omr/ctet-paper-2-omr-sheet-preview.png',
    imageWidth: OMR_PREVIEW_IMAGE_WIDTH,
    imageHeight: OMR_PREVIEW_IMAGE_HEIGHT,
    imageAlt:
      'Unofficial CTET Paper 2 150 questions OMR practice sheet PDF preview in A4 black and white format with 1 to 4 option bubbles for Classes VI to VIII',
    imageTitle: 'CTET Paper 2 150 Questions Unofficial Practice OMR Sheet PDF Preview',
    imageCaption:
      'Unofficial A4 black-and-white CTET Paper 2 practice OMR sheet (150 questions, 1–4 bubbles) covering CDP, Languages I & II, and Math & Science / Social Studies.',
    description:
      'Unofficial Classes VI–VIII elementary practice OMR sheet with 150 MCQs, 1–4 numbered bubbles, and Paper 2 subject sections.',
    bestFor: 'CTET Paper 2 (Classes VI–VIII) offline timed self-study practice',
    config: {
      ...ctetPaper2Base.config,
      id: 'ctet-paper-2-omr-sheet',
      printMode: 'monochrome',
      header: {
        ...ctetPaper2Base.config.header,
        subjectName: 'CDP, Lang I & II, Math/Sci or SST',
        date: '',
      },
      footerText: 'Unofficial Practice Sheet by OMRWallah • For Self-Study Only (Not Affiliated with CBSE)',
    },
  },
  ...EXAM_STATIC_OMR_PDFS,
];

export const BLANK_STATIC_OMR_PDFS = STATIC_OMR_PDFS.filter((item) => item.category === 'blank');
export const ALL_EXAM_STATIC_OMR_PDFS = STATIC_OMR_PDFS.filter((item) => item.category === 'exam');
export const CTET_STATIC_OMR_PDFS = STATIC_OMR_PDFS.filter((item) => item.examType === 'CTET');

export function getStaticPdfByTemplateId(templateId: string): StaticOMRPdfItem | undefined {
  return STATIC_OMR_PDFS.find((item) => item.templateId === templateId);
}
