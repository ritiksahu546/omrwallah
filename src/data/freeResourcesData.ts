export type ResourceCategory =
  | 'All'
  | 'OMR Sheets'
  | 'Maths Worksheets'
  | 'Blank Answer Sheets'
  | 'Study Planners'
  | 'Multiplication Tables'
  | 'Printable Activities'
  | 'Exam Guides'
  | 'Practice Materials';

export interface FreeResourceItem {
  id: string;
  title: string;
  description: string;
  category: Exclude<ResourceCategory, 'All'>;
  officialBadge: 'Official Pattern' | 'Unofficial Practice' | 'Original Printable';
  actionType: 'pdf-link' | 'route-link' | 'generate-tables' | 'generate-planner' | 'generate-blank';
  target: string;
  metaLabel: string;
}

export const FREE_RESOURCE_CATEGORIES: ResourceCategory[] = [
  'All',
  'OMR Sheets',
  'Maths Worksheets',
  'Blank Answer Sheets',
  'Study Planners',
  'Multiplication Tables',
  'Printable Activities',
  'Exam Guides',
  'Practice Materials',
];

export const FREE_RESOURCES_CATALOG: FreeResourceItem[] = [
  {
    id: 'blank-omr-100',
    title: 'Blank 100-Question OMR Sheet PDF',
    description: 'Standard A4 printable 100Q bubble sheet with 4 options (A–D) for classroom tests.',
    category: 'OMR Sheets',
    officialBadge: 'Original Printable',
    actionType: 'pdf-link',
    target: '/pdfs/omr-sheet-100-questions.pdf',
    metaLabel: 'A4 PDF • Free',
  },
  {
    id: 'blank-omr-200',
    title: 'Blank 200-Question OMR Sheet PDF',
    description: 'Printable high-capacity 200Q A4 sheet suited for legacy 200-question mock practice.',
    category: 'OMR Sheets',
    officialBadge: 'Original Printable',
    actionType: 'pdf-link',
    target: '/pdfs/omr-sheet-200-questions.pdf',
    metaLabel: 'A4 PDF • Free',
  },
  {
    id: 'ctet-p1-omr',
    title: 'CTET Paper 1 OMR Practice Sheet (150Q)',
    description: 'Follows official CTET Paper 1 section order: CDP → Maths → EVS → Language I → Language II.',
    category: 'OMR Sheets',
    officialBadge: 'Official Pattern',
    actionType: 'pdf-link',
    target: '/pdfs/ctet-paper-1-omr-sheet.pdf',
    metaLabel: 'A4 PDF • 150Q',
  },
  {
    id: 'ctet-p2-omr',
    title: 'CTET Paper 2 OMR Practice Sheet (150Q)',
    description: 'Printable A4 OMR response sheet formatted for CTET Paper 2 practice sessions.',
    category: 'OMR Sheets',
    officialBadge: 'Official Pattern',
    actionType: 'pdf-link',
    target: '/pdfs/ctet-paper-2-omr-sheet.pdf',
    metaLabel: 'A4 PDF • 150Q',
  },
  {
    id: 'tables-1-10',
    title: 'Multiplication Tables 1–10 (A4 Chart)',
    description: 'Generate a clean, printable A4 reference chart for tables 1 through 10 right in your browser.',
    category: 'Multiplication Tables',
    officialBadge: 'Original Printable',
    actionType: 'generate-tables',
    target: '1-10',
    metaLabel: 'Instant PDF',
  },
  {
    id: 'tables-11-20',
    title: 'Multiplication Tables 11–20 (A4 Chart)',
    description: 'High-speed mental calculation chart for competitive exam aspirants and middle school learners.',
    category: 'Multiplication Tables',
    officialBadge: 'Original Printable',
    actionType: 'generate-tables',
    target: '11-20',
    metaLabel: 'Instant PDF',
  },
  {
    id: 'study-planner-weekly',
    title: 'Weekly Exam Study Planner (A4 Grid)',
    description: 'Balanced 7-day printable schedule with morning, afternoon, evening, revision, and weekly goal lines.',
    category: 'Study Planners',
    officialBadge: 'Original Printable',
    actionType: 'generate-planner',
    target: 'weekly',
    metaLabel: 'Instant PDF',
  },
  {
    id: 'blank-ruled-a4',
    title: 'Ruled Blank Answer Sheet (A4)',
    description: 'Clean lined exam response sheet with student name/roll header and pink margin rule.',
    category: 'Blank Answer Sheets',
    officialBadge: 'Original Printable',
    actionType: 'generate-blank',
    target: 'lined',
    metaLabel: 'Instant PDF',
  },
  {
    id: 'blank-grid-a4',
    title: 'Square Grid Maths Answer Sheet (A4)',
    description: 'Printable grid response paper ideal for arithmetic alignment, geometry, and graph sketches.',
    category: 'Blank Answer Sheets',
    officialBadge: 'Original Printable',
    actionType: 'generate-blank',
    target: 'grid',
    metaLabel: 'Instant PDF',
  },
  {
    id: 'math-worksheet-builder',
    title: 'Auto Mathematics Worksheet Generator',
    description: 'Create fresh addition, subtraction, multiplication, or division worksheets with answer keys.',
    category: 'Maths Worksheets',
    officialBadge: 'Original Printable',
    actionType: 'route-link',
    target: 'teacher-tools?tool=math-worksheet',
    metaLabel: 'Interactive Tool',
  },
  {
    id: 'printable-worksheet-builder',
    title: 'Classroom Printable Worksheet Builder',
    description: 'Design custom school-branded worksheets with lined response areas in seconds.',
    category: 'Printable Activities',
    officialBadge: 'Original Printable',
    actionType: 'route-link',
    target: 'teacher-tools?tool=printable-worksheet',
    metaLabel: 'Interactive Tool',
  },
  {
    id: 'kids-activity-hub',
    title: '12 Kids Learning Games Hub',
    description: 'Ad-free, login-free interactive maths, alphabet, shape, colour, memory, and spelling activities.',
    category: 'Printable Activities',
    officialBadge: 'Original Printable',
    actionType: 'route-link',
    target: 'kids-games',
    metaLabel: '12 Free Games',
  },
  {
    id: 'neet-guide',
    title: 'NEET 180Q OMR Sheet Guide',
    description: 'Updated 180-question NEET OMR pattern guide, marking scheme (+4/−1), and free printables.',
    category: 'Exam Guides',
    officialBadge: 'Official Pattern',
    actionType: 'route-link',
    target: 'neet-omr-sheet',
    metaLabel: 'Guide + PDF',
  },
  {
    id: 'ctet-guide',
    title: 'CTET OMR Sheet Guide (English & Hindi)',
    description: 'Official Paper 1 & Paper 2 section order, bubble-filling rules, and free downloadable practice PDFs.',
    category: 'Exam Guides',
    officialBadge: 'Official Pattern',
    actionType: 'route-link',
    target: 'ctet-omr-sheet',
    metaLabel: 'Guide + PDF',
  },
  {
    id: 'pyq-library',
    title: 'Previous Year Question (PYQ) Library',
    description: 'Practice real past examination papers with interactive digital OMR evaluation.',
    category: 'Practice Materials',
    officialBadge: 'Unofficial Practice',
    actionType: 'route-link',
    target: 'pyq',
    metaLabel: 'Online Practice',
  },
  {
    id: 'mock-tests-hub',
    title: 'Free Online Mock Tests & Mini Mocks',
    description: 'Timed exam simulations and quick mini mocks with instant scorecards and review.',
    category: 'Practice Materials',
    officialBadge: 'Unofficial Practice',
    actionType: 'route-link',
    target: 'mock-tests',
    metaLabel: 'Timed Practice',
  },
];
