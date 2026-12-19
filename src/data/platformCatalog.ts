export type PlatformCategoryId =
  | 'omr'
  | 'exam'
  | 'kids'
  | 'brain'
  | 'student'
  | 'pdf'
  | 'image'
  | 'teacher'
  | 'daily'
  | 'resources';

export interface PlatformFeatureMeta {
  id: string;
  title: string;
  shortDesc: string;
  route: string;
  category: PlatformCategoryId;
  tag?: string;
}

export interface PlatformHubMeta {
  id: PlatformCategoryId;
  route: string;
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  accentBadge: string;
  accentBtn: string;
  countLabel: string;
}

export const PLATFORM_HUBS: Record<
  Exclude<PlatformCategoryId, 'omr' | 'exam'>,
  PlatformHubMeta
> = {
  kids: {
    id: 'kids',
    route: 'kids-games',
    path: '/kids-games',
    title: 'Kids Learning Games',
    shortTitle: 'Kids Games',
    description:
      '12 friendly, ad-free educational games for young learners covering maths, alphabets, shapes, colours, memory, and spelling. No login or tracking.',
    accentBg: 'bg-orange-50',
    accentBorder: 'border-orange-200',
    accentText: 'text-orange-700',
    accentBadge: 'bg-orange-100 text-orange-800 border-orange-200',
    accentBtn: 'bg-orange-600 hover:bg-orange-700 text-white',
    countLabel: '12 Games',
  },
  brain: {
    id: 'brain',
    route: 'brain-games',
    path: '/brain-games',
    title: 'Educational Brain Games',
    shortTitle: 'Brain Games',
    description:
      '10 classic logic, maths, memory, and word puzzles with difficulty levels, hints, explanations, and local best scores.',
    accentBg: 'bg-purple-50',
    accentBorder: 'border-purple-200',
    accentText: 'text-purple-700',
    accentBadge: 'bg-purple-100 text-purple-800 border-purple-200',
    accentBtn: 'bg-purple-700 hover:bg-purple-800 text-white',
    countLabel: '10 Games',
  },
  student: {
    id: 'student',
    route: 'student-tools',
    path: '/student-tools',
    title: 'Student Calculators & Study Tools',
    shortTitle: 'Student Tools',
    description:
      '14 free browser-based calculators, timers, converters, and planners — including negative marking, CGPA, attendance, Pomodoro, and scientific calculator.',
    accentBg: 'bg-emerald-50',
    accentBorder: 'border-emerald-200',
    accentText: 'text-emerald-700',
    accentBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    accentBtn: 'bg-emerald-700 hover:bg-emerald-800 text-white',
    countLabel: '14 Tools',
  },
  pdf: {
    id: 'pdf',
    route: 'pdf-tools',
    path: '/pdf-tools',
    title: 'Free Browser PDF Tools',
    shortTitle: 'PDF Tools',
    description:
      '7 private, local PDF utilities — merge, split, rotate, reorder, delete pages, image to PDF, and PDF to image. Files never leave your device.',
    accentBg: 'bg-rose-50',
    accentBorder: 'border-rose-200',
    accentText: 'text-rose-700',
    accentBadge: 'bg-rose-100 text-rose-800 border-rose-200',
    accentBtn: 'bg-rose-600 hover:bg-rose-700 text-white',
    countLabel: '7 Tools',
  },
  image: {
    id: 'image',
    route: 'image-tools',
    path: '/image-tools',
    title: 'Free Exam Image & Photo Tools',
    shortTitle: 'Image Tools',
    description:
      '8 private, browser-based image utilities — photo resizer, signature resizer, compressor, cropper, JPG/PNG/WebP converters, and dimensions calculator.',
    accentBg: 'bg-teal-50',
    accentBorder: 'border-teal-200',
    accentText: 'text-teal-700',
    accentBadge: 'bg-teal-100 text-teal-800 border-teal-200',
    accentBtn: 'bg-teal-700 hover:bg-teal-800 text-white',
    countLabel: '8 Tools',
  },
  teacher: {
    id: 'teacher',
    route: 'teacher-tools',
    path: '/teacher-tools',
    title: 'Teacher & Classroom Worksheet Tools',
    shortTitle: 'Teacher Tools',
    description:
      '7 free A4 printable generators for teachers and coaching institutes — worksheets, MCQ papers, answer keys, marks calculator, and blank answer sheets.',
    accentBg: 'bg-indigo-50',
    accentBorder: 'border-indigo-200',
    accentText: 'text-indigo-800',
    accentBadge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    accentBtn: 'bg-indigo-900 hover:bg-indigo-800 text-white',
    countLabel: '7 Tools',
  },
  daily: {
    id: 'daily',
    route: 'daily-learning',
    path: '/daily-learning',
    title: 'Daily Learning Hub',
    shortTitle: 'Daily Learning',
    description:
      '6 daily bite-sized practice activities — maths challenge, reasoning quiz, word of the day, vocabulary drill, GK quiz, and brain puzzle.',
    accentBg: 'bg-sky-50',
    accentBorder: 'border-sky-200',
    accentText: 'text-sky-700',
    accentBadge: 'bg-sky-100 text-sky-800 border-sky-200',
    accentBtn: 'bg-sky-700 hover:bg-sky-800 text-white',
    countLabel: '6 Activities',
  },
  resources: {
    id: 'resources',
    route: 'free-resources',
    path: '/free-resources',
    title: 'Free Educational Resources Library',
    shortTitle: 'Free Resources',
    description:
      'Searchable printable PDFs, OMR sheets, multiplication tables, study planners, blank answer sheets, and exam preparation guides.',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-200',
    accentText: 'text-amber-800',
    accentBadge: 'bg-amber-100 text-amber-900 border-amber-200',
    accentBtn: 'bg-amber-700 hover:bg-amber-800 text-white',
    countLabel: 'Free Hub',
  },
};

export const KIDS_GAMES_LIST: PlatformFeatureMeta[] = [
  { id: 'addition', title: 'Addition', shortDesc: 'Add numbers with visual counters & tips.', route: 'kids-games?game=addition', category: 'kids', tag: 'Maths' },
  { id: 'subtraction', title: 'Subtraction', shortDesc: 'Take-away practice with step-by-step hints.', route: 'kids-games?game=subtraction', category: 'kids', tag: 'Maths' },
  { id: 'multiplication', title: 'Multiplication', shortDesc: 'Fun times-tables drills from 1 to 12.', route: 'kids-games?game=multiplication', category: 'kids', tag: 'Maths' },
  { id: 'division', title: 'Division', shortDesc: 'Fair-sharing division with zero remainders.', route: 'kids-games?game=division', category: 'kids', tag: 'Maths' },
  { id: 'number-matching', title: 'Number Matching', shortDesc: 'Match digits to words and dot groups.', route: 'kids-games?game=number-matching', category: 'kids', tag: 'Numbers' },
  { id: 'alphabet-matching', title: 'Alphabet Matching', shortDesc: 'Pair uppercase letters with lowercase & phonics.', route: 'kids-games?game=alphabet-matching', category: 'kids', tag: 'English' },
  { id: 'shape-recognition', title: 'Shape Recognition', shortDesc: 'Spot circles, triangles, pentagons & more.', route: 'kids-games?game=shape-recognition', category: 'kids', tag: 'Visual' },
  { id: 'colour-recognition', title: 'Colour Recognition', shortDesc: 'Learn primary, secondary & everyday colours.', route: 'kids-games?game=colour-recognition', category: 'kids', tag: 'Visual' },
  { id: 'memory-matching', title: 'Memory Matching', shortDesc: 'Flip pairs of friendly symbols to match them.', route: 'kids-games?game=memory-matching', category: 'kids', tag: 'Memory' },
  { id: 'number-counting', title: 'Number Counting', shortDesc: 'Count colourful shapes and pick the total.', route: 'kids-games?game=number-counting', category: 'kids', tag: 'Numbers' },
  { id: 'missing-number', title: 'Missing Number', shortDesc: 'Find the missing step in number sequences.', route: 'kids-games?game=missing-number', category: 'kids', tag: 'Logic' },
  { id: 'english-spelling', title: 'English Spelling', shortDesc: 'Build simple words letter by letter.', route: 'kids-games?game=english-spelling', category: 'kids', tag: 'English' },
];

export const BRAIN_GAMES_LIST: PlatformFeatureMeta[] = [
  { id: 'sudoku', title: 'Sudoku', shortDesc: 'Valid 9×9 classic logic grid with hints & check.', route: 'brain-games?game=sudoku', category: 'brain', tag: 'Logic' },
  { id: 'memory-card', title: 'Memory Card', shortDesc: 'Match icon pairs in the fewest moves & time.', route: 'brain-games?game=memory-card', category: 'brain', tag: 'Memory' },
  { id: 'number-series', title: 'Number Series', shortDesc: 'Spot arithmetic, geometric & square patterns.', route: 'brain-games?game=number-series', category: 'brain', tag: 'Quant' },
  { id: 'mental-maths', title: 'Mental Maths Challenge', shortDesc: 'Solve multi-step sums fast without paper.', route: 'brain-games?game=mental-maths', category: 'brain', tag: 'Speed' },
  { id: 'logical-reasoning', title: 'Logical Reasoning Puzzle', shortDesc: 'Deductions, analogies, directions & coding.', route: 'brain-games?game=logical-reasoning', category: 'brain', tag: 'Reasoning' },
  { id: 'word-scramble', title: 'Word Scramble', shortDesc: 'Unscramble vocabulary words using clues.', route: 'brain-games?game=word-scramble', category: 'brain', tag: 'Verbal' },
  { id: 'pattern-recognition', title: 'Pattern Recognition', shortDesc: 'Predict the next shape or grid transform.', route: 'brain-games?game=pattern-recognition', category: 'brain', tag: 'Visual' },
  { id: 'sliding-puzzle', title: 'Sliding Puzzle', shortDesc: 'Guaranteed-solvable 3×3 or 4×4 tile puzzle.', route: 'brain-games?game=sliding-puzzle', category: 'brain', tag: 'Spatial' },
  { id: 'odd-one-out', title: 'Odd One Out', shortDesc: 'Identify the item that breaks the rule.', route: 'brain-games?game=odd-one-out', category: 'brain', tag: 'Logic' },
  { id: 'quick-calc', title: 'Quick Calculation Challenge', shortDesc: 'Timed 60-second calculation sprint.', route: 'brain-games?game=quick-calc', category: 'brain', tag: 'Speed' },
];

export const STUDENT_TOOLS_LIST: PlatformFeatureMeta[] = [
  { id: 'percentage', title: 'Percentage Calculator', shortDesc: 'Find %, % change, and value of a percentage.', route: 'student-tools?tool=percentage', category: 'student', tag: 'Maths' },
  { id: 'marks', title: 'Marks Calculator', shortDesc: 'Sum subject marks, totals & aggregate %.', route: 'student-tools?tool=marks', category: 'student', tag: 'Exam' },
  { id: 'negative-marking', title: 'Negative Marking Calculator', shortDesc: 'Score NEET, JEE, SSC, CUET, UPSC or custom rules.', route: 'student-tools?tool=negative-marking', category: 'student', tag: 'Exam' },
  { id: 'exam-score', title: 'Exam Score Calculator', shortDesc: 'Weighted section totals & cutoff check.', route: 'student-tools?tool=exam-score', category: 'student', tag: 'Exam' },
  { id: 'cgpa', title: 'CGPA to Percentage', shortDesc: 'Configurable ×9.5, ×10 or custom formula.', route: 'student-tools?tool=cgpa', category: 'student', tag: 'Academic' },
  { id: 'grade', title: 'Grade Calculator', shortDesc: 'Editable grade boundaries & GPA estimate.', route: 'student-tools?tool=grade', category: 'student', tag: 'Academic' },
  { id: 'attendance', title: 'Attendance Calculator', shortDesc: 'Check current %, safe skips & classes needed.', route: 'student-tools?tool=attendance', category: 'student', tag: 'College' },
  { id: 'age', title: 'Age Calculator', shortDesc: 'Exact years, months, days for exam eligibility.', route: 'student-tools?tool=age', category: 'student', tag: 'Exam' },
  { id: 'study-timer', title: 'Study Timer', shortDesc: 'Persistent countdown & stopwatch across reloads.', route: 'student-tools?tool=study-timer', category: 'student', tag: 'Focus' },
  { id: 'pomodoro', title: 'Pomodoro Timer', shortDesc: 'Configurable focus & break cycles saved locally.', route: 'student-tools?tool=pomodoro', category: 'student', tag: 'Focus' },
  { id: 'timetable', title: 'Study Timetable Generator', shortDesc: 'Build & print a balanced weekly study plan.', route: 'student-tools?tool=timetable', category: 'student', tag: 'Planning' },
  { id: 'countdown', title: 'Exam Countdown', shortDesc: 'Track days left to multiple upcoming exams.', route: 'student-tools?tool=countdown', category: 'student', tag: 'Planning' },
  { id: 'unit-converter', title: 'Unit Converter', shortDesc: 'Length, mass, time, data, temp, area & speed.', route: 'student-tools?tool=unit-converter', category: 'student', tag: 'Science' },
  { id: 'scientific-calc', title: 'Scientific Calculator', shortDesc: 'Trig, logs, powers & roots — safe local parser.', route: 'student-tools?tool=scientific-calc', category: 'student', tag: 'Maths' },
];

export const PDF_TOOLS_LIST: PlatformFeatureMeta[] = [
  { id: 'merge', title: 'Merge PDF', shortDesc: 'Combine multiple PDFs into one file locally.', route: 'pdf-tools?tool=merge', category: 'pdf', tag: 'Combine' },
  { id: 'split', title: 'Split PDF', shortDesc: 'Extract page ranges or split every page.', route: 'pdf-tools?tool=split', category: 'pdf', tag: 'Extract' },
  { id: 'rotate', title: 'Rotate PDF Pages', shortDesc: 'Rotate individual or all pages 90°/180°/270°.', route: 'pdf-tools?tool=rotate', category: 'pdf', tag: 'Edit' },
  { id: 'reorder', title: 'Reorder PDF Pages', shortDesc: 'Move pages up/down and export cleanly.', route: 'pdf-tools?tool=reorder', category: 'pdf', tag: 'Edit' },
  { id: 'delete', title: 'Delete PDF Pages', shortDesc: 'Select and remove unwanted pages instantly.', route: 'pdf-tools?tool=delete', category: 'pdf', tag: 'Edit' },
  { id: 'image-to-pdf', title: 'Image to PDF', shortDesc: 'Convert JPG, PNG & WebP photos into A4 PDF.', route: 'pdf-tools?tool=image-to-pdf', category: 'pdf', tag: 'Convert' },
  { id: 'pdf-to-image', title: 'PDF to Image', shortDesc: 'Render PDF pages to PNG or JPG downloads.', route: 'pdf-tools?tool=pdf-to-image', category: 'pdf', tag: 'Convert' },
];

export const IMAGE_TOOLS_LIST: PlatformFeatureMeta[] = [
  { id: 'photo-resizer', title: 'Exam Photo Resizer', shortDesc: 'Custom px/cm dimensions & target KB size.', route: 'image-tools?tool=photo-resizer', category: 'image', tag: 'Exam' },
  { id: 'signature-resizer', title: 'Signature Resizer', shortDesc: 'Clean resize, aspect lock & optional grayscale.', route: 'image-tools?tool=signature-resizer', category: 'image', tag: 'Exam' },
  { id: 'compressor', title: 'Image Compressor', shortDesc: 'Hit a target KB size with live size readout.', route: 'image-tools?tool=compressor', category: 'image', tag: 'Optimize' },
  { id: 'cropper', title: 'Image Cropper', shortDesc: 'Interactive aspect-ratio crop & instant export.', route: 'image-tools?tool=cropper', category: 'image', tag: 'Edit' },
  { id: 'jpg-to-png', title: 'JPG to PNG', shortDesc: 'Lossless PNG conversion directly in browser.', route: 'image-tools?tool=jpg-to-png', category: 'image', tag: 'Convert' },
  { id: 'png-to-jpg', title: 'PNG to JPG', shortDesc: 'Convert with white background & quality slider.', route: 'image-tools?tool=png-to-jpg', category: 'image', tag: 'Convert' },
  { id: 'webp-converter', title: 'WebP Converter', shortDesc: 'Convert to WebP, JPG, or PNG privately.', route: 'image-tools?tool=webp-converter', category: 'image', tag: 'Convert' },
  { id: 'dimensions-calc', title: 'Image Dimensions Calculator', shortDesc: 'DPI, cm/mm/inch ↔ pixels & aspect calculator.', route: 'image-tools?tool=dimensions-calc', category: 'image', tag: 'Utility' },
];

export const TEACHER_TOOLS_LIST: PlatformFeatureMeta[] = [
  { id: 'printable-worksheet', title: 'Printable Worksheet Generator', shortDesc: 'Custom headings, instructions & lined/grid sections.', route: 'teacher-tools?tool=printable-worksheet', category: 'teacher', tag: 'A4 PDF' },
  { id: 'math-worksheet', title: 'Mathematics Worksheet Generator', shortDesc: 'Auto-generate ops, fractions & tables + key.', route: 'teacher-tools?tool=math-worksheet', category: 'teacher', tag: 'Maths' },
  { id: 'mcq-paper', title: 'MCQ Question Paper Generator', shortDesc: 'Manual/curated MCQs with A4 exam formatting.', route: 'teacher-tools?tool=mcq-paper', category: 'teacher', tag: 'Exam' },
  { id: 'answer-key', title: 'Answer Key Generator', shortDesc: 'Compact grid answer keys with marking table.', route: 'teacher-tools?tool=answer-key', category: 'teacher', tag: 'Key' },
  { id: 'marks-calc', title: 'Marks Calculation Tool', shortDesc: 'Class marksheet stats: avg, median, pass %.', route: 'teacher-tools?tool=marks-calc', category: 'teacher', tag: 'Grading' },
  { id: 'question-numbering', title: 'Question Numbering Generator', shortDesc: 'Section-wise numbering sheets & slip layouts.', route: 'teacher-tools?tool=question-numbering', category: 'teacher', tag: 'Layout' },
  { id: 'blank-answer-sheet', title: 'Blank Answer Sheet Generator', shortDesc: 'Lined, grid or dot-matrix A4 response sheets.', route: 'teacher-tools?tool=blank-answer-sheet', category: 'teacher', tag: 'A4 PDF' },
];

export const DAILY_LEARNING_LIST: PlatformFeatureMeta[] = [
  { id: 'daily-maths', title: 'Daily Maths Challenge', shortDesc: 'One fresh quantitative set per day.', route: 'daily-learning?tab=daily-maths', category: 'daily', tag: 'Maths' },
  { id: 'daily-reasoning', title: 'Daily Logical Reasoning Quiz', shortDesc: 'Series, coding & deduction practice.', route: 'daily-learning?tab=daily-reasoning', category: 'daily', tag: 'Logic' },
  { id: 'word-of-day', title: 'Word of the Day', shortDesc: 'Meaning, usage, synonyms & antonyms.', route: 'daily-learning?tab=word-of-day', category: 'daily', tag: 'English' },
  { id: 'vocab-practice', title: 'Vocabulary Practice', shortDesc: 'Quick daily meaning & usage quiz.', route: 'daily-learning?tab=vocab-practice', category: 'daily', tag: 'Verbal' },
  { id: 'gk-quiz', title: 'General Knowledge Quiz', shortDesc: 'Static curriculum GK: science, history & civics.', route: 'daily-learning?tab=gk-quiz', category: 'daily', tag: 'GK' },
  { id: 'daily-puzzle', title: 'Daily Brain Puzzle', shortDesc: 'One clever logic riddle every day.', route: 'daily-learning?tab=daily-puzzle', category: 'daily', tag: 'Puzzle' },
];

export const ALL_EXPANSION_FEATURES: PlatformFeatureMeta[] = [
  ...KIDS_GAMES_LIST,
  ...BRAIN_GAMES_LIST,
  ...STUDENT_TOOLS_LIST,
  ...PDF_TOOLS_LIST,
  ...IMAGE_TOOLS_LIST,
  ...TEACHER_TOOLS_LIST,
  ...DAILY_LEARNING_LIST,
];
