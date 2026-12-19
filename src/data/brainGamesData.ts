export type BrainGameId =
  | 'sudoku'
  | 'memory-card'
  | 'number-series'
  | 'mental-maths'
  | 'logical-reasoning'
  | 'word-scramble'
  | 'pattern-recognition'
  | 'sliding-puzzle'
  | 'odd-one-out'
  | 'quick-calc';

export type BrainCategoryId = 'Logic' | 'Memory' | 'Mathematics' | 'Word' | 'Reasoning';

export interface BrainGameMeta {
  id: BrainGameId;
  title: string;
  category: BrainCategoryId;
  description: string;
  instruction: string;
  thumbnail: string;
  thumbnailAlt: string;
  dedicatedRoute?: string;
}

export const BRAIN_CATEGORIES: BrainCategoryId[] = [
  'Logic',
  'Memory',
  'Mathematics',
  'Word',
  'Reasoning',
];

export const BRAIN_GAMES_CATALOG: BrainGameMeta[] = [
  {
    id: 'sudoku',
    title: 'Sudoku 9×9',
    category: 'Logic',
    description: 'Unique-solution 9×9 logic grids with notes mode, undo, hints, and optional timer.',
    instruction: 'Fill every row, column, and 3×3 box with digits 1–9 without repeating any digit.',
    thumbnail: '/images/games/brain-sudoku.webp',
    thumbnailAlt: 'Isometric 9x9 white and indigo Sudoku puzzle grid with stylus pen',
    dedicatedRoute: '/brain-games/sudoku',
  },
  {
    id: 'sliding-puzzle',
    title: 'Sliding Puzzle',
    category: 'Logic',
    description: 'Guaranteed-solvable 3×3 and 4×4 tile puzzles shuffled strictly via legal moves.',
    instruction: 'Tap any tile next to the empty space to arrange numbers in ascending order.',
    thumbnail: '/images/games/brain-sliding-puzzle.webp',
    thumbnailAlt: '3x3 sliding number puzzle grid with tiles 1 to 8 in indigo and white',
    dedicatedRoute: '/brain-games/sliding-puzzle',
  },
  {
    id: 'memory-card',
    title: 'Memory Card Challenge',
    category: 'Memory',
    description: 'Match symbol pairs across expanding boards with move tracking and optional timer.',
    instruction: 'Flip two cards per turn and remember symbol locations to match all pairs.',
    thumbnail: '/images/games/brain-memory.webp',
    thumbnailAlt: 'Fanned geometric playing cards and matching indigo tiles',
    dedicatedRoute: '/brain-games/memory-card',
  },
  {
    id: 'number-series',
    title: 'Number Series',
    category: 'Mathematics',
    description: 'Visual sequence cards with highlighted missing terms and clear pattern rules.',
    instruction: 'Study the differences or multipliers between cards and pick the missing term.',
    thumbnail: '/images/games/brain-number-series.webp',
    thumbnailAlt: 'Number series cards 2, 6, 12, and question mark with difference arcs',
    dedicatedRoute: '/brain-games/number-series',
  },
  {
    id: 'mental-maths',
    title: 'Mental Maths',
    category: 'Mathematics',
    description: 'Multi-operation arithmetic practice across difficulty tiers with full answer review.',
    instruction: 'Calculate mentally without a pen and review every explanation after submitting.',
    thumbnail: '/images/games/brain-mental-maths.webp',
    thumbnailAlt: 'Clean tiles displaying addition, multiplication, division signs and number 42',
  },
  {
    id: 'quick-calc',
    title: 'Quick Calculation Sprint',
    category: 'Mathematics',
    description: 'Optional timed calculation sprint with clear countdown and post-round accuracy review.',
    instruction: 'Solve as many clean arithmetic items as you can before the timer completes.',
    thumbnail: '/images/games/brain-quick-calc.webp',
    thumbnailAlt: 'Dark indigo circular countdown timer showing 60s and arithmetic prompt',
  },
  {
    id: 'word-scramble',
    title: 'Word Scramble',
    category: 'Word',
    description: 'Interactive letter tiles with shuffle, remove, hints, and concise word meanings.',
    instruction: 'Arrange the scrambled letter tiles in order to form the target English word.',
    thumbnail: '/images/games/brain-word-scramble.webp',
    thumbnailAlt: 'Scrambled R, A, T, S letter tiles arranged above S T A R hint',
    dedicatedRoute: '/brain-games/word-scramble',
  },
  {
    id: 'logical-reasoning',
    title: 'Logical Reasoning',
    category: 'Reasoning',
    description: 'Practice coding, direction sense, syllogisms, and seating logic with clear diagrams.',
    instruction: 'Read each statement carefully, inspect the supporting diagram, and select the valid conclusion.',
    thumbnail: '/images/games/brain-logical-reasoning.webp',
    thumbnailAlt: 'Venn diagram illustration representing logical deduction between sets A and B',
  },
  {
    id: 'pattern-recognition',
    title: 'Pattern Recognition',
    category: 'Reasoning',
    description: 'Visual matrix, rotation, and alternating-shape puzzles with unambiguous answers.',
    instruction: 'Identify the rule connecting the visual tiles across each row and choose the missing cell.',
    thumbnail: '/images/games/brain-pattern-recognition.webp',
    thumbnailAlt: '2x3 grid of circles, triangles, and squares with a missing tile question mark',
  },
  {
    id: 'odd-one-out',
    title: 'Odd One Out',
    category: 'Reasoning',
    description: 'Structured 4-item comparison grids highlighting the single rule-breaking entry.',
    instruction: 'Find the single item that does not share the property of the other three.',
    thumbnail: '/images/games/brain-odd-one-out.webp',
    thumbnailAlt: 'Four cards showing three identical circles and one distinct indigo triangle',
  },
];

export interface NumberSeriesQuestion {
  sequence: Array<number | null>;
  answer: number;
  options: number[];
  rule: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export const NUMBER_SERIES_BANK: NumberSeriesQuestion[] = [
  { sequence: [3, 6, 9, 12, null], answer: 15, options: [14, 15, 16, 18], rule: 'Each term adds +3.', difficulty: 'easy' },
  { sequence: [5, 10, 20, null, 80], answer: 40, options: [30, 35, 40, 45], rule: 'Each term doubles (×2).', difficulty: 'easy' },
  { sequence: [2, 4, 8, 16, null], answer: 32, options: [24, 28, 30, 32], rule: 'Each term is multiplied by 2.', difficulty: 'easy' },
  { sequence: [50, 45, 40, null, 30], answer: 35, options: [32, 34, 35, 36], rule: 'Each term subtracts 5.', difficulty: 'easy' },
  { sequence: [1, 4, 9, 16, null], answer: 25, options: [20, 24, 25, 36], rule: 'Perfect squares: 1², 2², 3², 4², 5² = 25.', difficulty: 'easy' },
  { sequence: [2, 6, 12, 20, null], answer: 30, options: [26, 28, 30, 32], rule: 'Differences grow by +2: +4, +6, +8, +10.', difficulty: 'medium' },
  { sequence: [1, 3, 7, 15, null], answer: 31, options: [27, 29, 31, 33], rule: 'Multiply previous term by 2 and add 1 (×2 + 1).', difficulty: 'medium' },
  { sequence: [4, 9, 19, 39, null], answer: 79, options: [69, 75, 79, 81], rule: 'Multiply previous term by 2 and add 1.', difficulty: 'medium' },
  { sequence: [100, 92, 84, 76, null], answer: 68, options: [64, 66, 68, 70], rule: 'Constant subtraction of 8 at every step.', difficulty: 'medium' },
  { sequence: [1, 1, 2, 3, 5, null], answer: 8, options: [7, 8, 9, 10], rule: 'Fibonacci rule: each term is the sum of the two before it (3 + 5 = 8).', difficulty: 'medium' },
  { sequence: [2, 3, 5, 7, 11, null], answer: 13, options: [12, 13, 14, 15], rule: 'Consecutive prime numbers.', difficulty: 'hard' },
  { sequence: [1, 8, 27, 64, null], answer: 125, options: [100, 121, 125, 144], rule: 'Perfect cubes: 1³, 2³, 3³, 4³, 5³ = 125.', difficulty: 'hard' },
  { sequence: [3, 5, 11, 21, null], answer: 43, options: [39, 41, 43, 45], rule: 'Alternating ×2 − 1 and ×2 + 1: 3×2−1=5, 5×2+1=11, 11×2−1=21, 21×2+1=43.', difficulty: 'hard' },
  { sequence: [6, 12, 21, 33, null], answer: 48, options: [44, 46, 48, 51], rule: 'Differences grow by +3: +6, +9, +12, +15.', difficulty: 'hard' },
  { sequence: [240, 120, 40, null, 2], answer: 10, options: [8, 10, 12, 20], rule: 'Divide sequentially by 2, 3, 4, 5 (40 ÷ 4 = 10).', difficulty: 'hard' },
];

export interface ReasoningQuestion {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
  diagram?: 'compass' | 'venn' | 'seating';
}

export const LOGICAL_REASONING_BANK: ReasoningQuestion[] = [
  {
    prompt: 'A student walks 4 km North, turns right and walks 3 km East. What is the straight-line distance from the start?',
    options: ['5 km', '6 km', '7 km', '4 km'],
    answer: 0,
    explanation: 'North (4 km) and East (3 km) form a right triangle. By Pythagoras: √(4² + 3²) = √25 = 5 km.',
    diagram: 'compass',
  },
  {
    prompt: 'Statements: All pens are books. Some books are bags. Conclusion I: Some pens are bags. Conclusion II: All books are pens.',
    options: ['Only I follows', 'Only II follows', 'Both follow', 'Neither follows'],
    answer: 3,
    explanation: 'Neither conclusion must be true. Bags may overlap only with non-pen books, and books are a larger set than pens.',
    diagram: 'venn',
  },
  {
    prompt: 'In a code language, "MIND" is written as "NJOE". How is "WORD" written?',
    options: ['XPSE', 'VPQC', 'XQSE', 'XPRE'],
    answer: 0,
    explanation: 'Each letter shifts forward by +1 in the alphabet: W→X, O→P, R→S, D→E.',
  },
  {
    prompt: 'Five friends sit in a row facing North: A is left of B, C is right of B, D is right of C, E is left of A. Who is in the exact middle?',
    options: ['A', 'B', 'C', 'D'],
    answer: 1,
    explanation: 'Ordering from left to right: E – A – B – C – D. So B sits in the exact middle (3rd position).',
    diagram: 'seating',
  },
  {
    prompt: 'Pointing to a photograph, Maya says "He is the only son of my father’s father." How is the man related to Maya (assuming no uncles)?',
    options: ['Brother', 'Father', 'Cousin', 'Grandfather'],
    answer: 1,
    explanation: 'My father’s father is Maya’s grandfather. His only son is Maya’s father.',
  },
  {
    prompt: 'If Monday falls on the 3rd of a month, which day falls on the 24th of the same month?',
    options: ['Sunday', 'Monday', 'Tuesday', 'Wednesday'],
    answer: 1,
    explanation: '24 − 3 = 21 days later. Since 21 is an exact multiple of 7, the day repeats as Monday.',
  },
];

export interface WordScrambleEntry {
  word: string;
  meaning: string;
  hint: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export const WORD_SCRAMBLE_BANK: WordScrambleEntry[] = [
  { word: 'FOCUS', meaning: 'Clear, steady attention on a task', hint: 'Starts with F, ends with S', difficulty: 'easy' },
  { word: 'LOGIC', meaning: 'Clear reasoning based on valid steps', hint: 'Starts with L, 5 letters', difficulty: 'easy' },
  { word: 'GRAPH', meaning: 'A visual chart showing values or trends', hint: 'Used often in maths', difficulty: 'easy' },
  { word: 'STUDY', meaning: 'Time spent learning and practising', hint: 'Starts with S, ends with Y', difficulty: 'easy' },
  { word: 'ANGLE', meaning: 'Space between two intersecting lines', hint: 'Measured in degrees', difficulty: 'easy' },
  { word: 'MEMORY', meaning: 'Ability to store and recall information', hint: 'Starts with M, 6 letters', difficulty: 'medium' },
  { word: 'PUZZLE', meaning: 'A problem solved through careful thought', hint: 'Contains double Z', difficulty: 'medium' },
  { word: 'NUMBER', meaning: 'A mathematical value used for counting', hint: 'Starts with N, 6 letters', difficulty: 'medium' },
  { word: 'PATTERN', meaning: 'A repeated decorative or logical rule', hint: 'Contains double T', difficulty: 'medium' },
  { word: 'SCIENCE', meaning: 'Systematic study of the natural world', hint: 'Starts with S, ends with E', difficulty: 'medium' },
  { word: 'PRACTICE', meaning: 'Repeated exercise to improve a skill', hint: '8 letters, ends with ICE', difficulty: 'hard' },
  { word: 'SYLLABUS', meaning: 'List of topics covered in an exam or course', hint: 'Contains double L', difficulty: 'hard' },
  { word: 'SEQUENCE', meaning: 'Ordered arrangement following a rule', hint: 'Starts with SE, ends with CE', difficulty: 'hard' },
  { word: 'TRIANGLE', meaning: 'Three-sided closed geometric figure', hint: 'Has 3 angles', difficulty: 'hard' },
  { word: 'REASONING', meaning: 'Thinking logically to reach a conclusion', hint: '9 letters, starts with R', difficulty: 'hard' },
];

export interface PatternQuestion {
  label: string;
  cells: Array<'circle' | 'triangle' | 'square' | 'diamond' | null>;
  answer: 'circle' | 'triangle' | 'square' | 'diamond';
  explanation: string;
}

export const PATTERN_QUESTIONS: PatternQuestion[] = [
  {
    label: 'Complete the 3×3 Latin-square shape matrix (each row has Circle, Triangle, Square once):',
    cells: ['circle', 'triangle', 'square', 'triangle', 'square', 'circle', 'square', 'circle', null],
    answer: 'triangle',
    explanation: 'Row 3 already has Square and Circle, so the missing shape is Triangle.',
  },
  {
    label: 'Complete the 3×3 matrix where each column cycles through Square, Diamond, Circle:',
    cells: ['square', 'diamond', 'circle', 'diamond', 'circle', 'square', 'circle', 'square', null],
    answer: 'diamond',
    explanation: 'Column 3 contains Circle and Square, leaving Diamond as the unique missing shape.',
  },
  {
    label: 'Complete the repeating 3×3 diagonal pattern:',
    cells: ['triangle', 'circle', 'diamond', 'circle', 'diamond', 'triangle', 'diamond', 'triangle', null],
    answer: 'circle',
    explanation: 'Every row shifts left by one position: Triangle → Circle → Diamond. Row 3 needs Circle.',
  },
];

export interface OddOneOutQuestion {
  prompt: string;
  items: string[];
  answer: number;
  explanation: string;
}

export const ODD_ONE_OUT_BANK: OddOneOutQuestion[] = [
  {
    prompt: 'Select the odd number out:',
    items: ['11', '13', '15', '17'],
    answer: 2,
    explanation: '11, 13, and 17 are prime numbers. 15 = 3 × 5 is composite.',
  },
  {
    prompt: 'Select the odd shape out:',
    items: ['Square', 'Rectangle', 'Rhombus', 'Triangle'],
    answer: 3,
    explanation: 'Square, Rectangle, and Rhombus are 4-sided quadrilaterals. Triangle has 3 sides.',
  },
  {
    prompt: 'Select the odd unit out:',
    items: ['Metre', 'Kilometre', 'Litre', 'Centimetre'],
    answer: 2,
    explanation: 'Metre, Kilometre, and Centimetre measure length. Litre measures volume.',
  },
  {
    prompt: 'Select the odd value out:',
    items: ['16', '25', '36', '42'],
    answer: 3,
    explanation: '16 (4²), 25 (5²), and 36 (6²) are perfect squares. 42 is not a perfect square.',
  },
  {
    prompt: 'Select the odd item out:',
    items: ['Mercury', 'Venus', 'Earth', 'Moon'],
    answer: 3,
    explanation: 'Mercury, Venus, and Earth are planets orbiting the Sun. The Moon is Earth’s natural satellite.',
  },
  {
    prompt: 'Select the odd fraction out:',
    items: ['1/2', '2/4', '3/6', '3/5'],
    answer: 3,
    explanation: '1/2, 2/4, and 3/6 are all equal to 0.5. 3/5 equals 0.6.',
  },
];

export const BRAIN_FAQS = [
  {
    q: 'Does every Sudoku puzzle on OMRWallah have exactly one unique solution?',
    a: 'Yes. Every generated puzzle is checked by our backtracking solution counter (strict single-solution verification) before being shown, ensuring strictly one valid solution.',
  },
  {
    q: 'Are Brain Games free and playable without signing in?',
    a: 'Yes. All 10 brain games are free, browser-local, require zero login, and save optional best scores strictly inside your browser.',
  },
  {
    q: 'Do you make any IQ or medical improvement claims?',
    a: 'No. These puzzles are designed for enjoyable logic, memory, numeracy, and exam-prep practice—not as clinical or IQ tests.',
  },
  {
    q: 'Are timers mandatory in Brain Games?',
    a: 'No. Sudoku, Memory Card, and Sliding Puzzle offer optional hideable timers. Only the Quick Calculation Sprint offers a timed practice round.',
  },
];
