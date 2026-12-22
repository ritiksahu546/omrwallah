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
];

export const BLANK_STATIC_OMR_PDFS = STATIC_OMR_PDFS.filter((item) => item.category === 'blank');
export const CTET_STATIC_OMR_PDFS = STATIC_OMR_PDFS.filter((item) => item.examType === 'CTET');

export function getStaticPdfByTemplateId(templateId: string): StaticOMRPdfItem | undefined {
  return STATIC_OMR_PDFS.find((item) => item.templateId === templateId);
}
