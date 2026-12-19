/**
 * Curated, original static datasets for Daily Learning Hub.
 * Deterministic date-based selection guarantees every day shows a consistent set
 * with zero external API calls, zero scraping, and zero unverified current-affairs claims.
 */

export interface DailyQuizItem {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface DailyWordItem {
  word: string;
  partOfSpeech: string;
  pronunciation: string;
  meaning: string;
  example: string;
  synonyms: string[];
  antonyms: string[];
}

export interface DailyPuzzleItem {
  title: string;
  riddle: string;
  hint: string;
  answer: string;
  explanation: string;
}

export const DAILY_MATHS_BANK: DailyQuizItem[] = [
  {
    question: 'If a shirt costing ₹800 is sold at a 15% discount, what is the selling price?',
    options: ['₹650', '₹680', '₹700', '₹720'],
    correctIndex: 1,
    explanation: '15% of 800 = 120. Selling price = 800 − 120 = ₹680.',
  },
  {
    question: 'A train covers 180 km in 3 hours. What is its speed in metres per second?',
    options: ['12.5 m/s', '15 m/s', '16.67 m/s', '20 m/s'],
    correctIndex: 2,
    explanation: 'Speed = 60 km/h. Multiply by 5/18: 60 × 5 / 18 = 16.67 m/s.',
  },
  {
    question: 'What is the average of the first 5 prime numbers?',
    options: ['5.2', '5.6', '5.8', '6.0'],
    correctIndex: 1,
    explanation: 'First 5 primes: 2, 3, 5, 7, 11. Sum = 28. Average = 28 / 5 = 5.6.',
  },
  {
    question: 'If 3x − 5 = 16, what is the value of 2x + 1?',
    options: ['13', '15', '17', '19'],
    correctIndex: 1,
    explanation: '3x = 21 → x = 7. So 2(7) + 1 = 15.',
  },
  {
    question: 'Simple interest on ₹2,000 at 6% per annum for 2 years is:',
    options: ['₹120', '₹200', '₹240', '₹280'],
    correctIndex: 2,
    explanation: 'SI = (P × R × T) / 100 = (2000 × 6 × 2) / 100 = ₹240.',
  },
  {
    question: 'A rectangle has length 14 cm and perimeter 44 cm. Find its area.',
    options: ['96 cm²', '104 cm²', '112 cm²', '128 cm²'],
    correctIndex: 2,
    explanation: 'Width = (44 / 2) − 14 = 8 cm. Area = 14 × 8 = 112 cm².',
  },
  {
    question: 'What is 125% of 48?',
    options: ['54', '56', '60', '64'],
    correctIndex: 2,
    explanation: '125% = 5/4. (5/4) × 48 = 60.',
  },
  {
    question: 'The ratio of boys to girls is 3:5. If total students are 64, how many girls are there?',
    options: ['24', '32', '40', '48'],
    correctIndex: 2,
    explanation: 'Total parts = 8. One part = 8. Girls = 5 × 8 = 40.',
  },
  {
    question: 'Find the next number: 4, 9, 19, 39, ?',
    options: ['69', '75', '79', '81'],
    correctIndex: 2,
    explanation: 'Pattern: ×2 + 1. 39 × 2 + 1 = 79.',
  },
  {
    question: 'A sum doubles in 10 years at simple interest. What is the rate per annum?',
    options: ['8%', '10%', '12%', '15%'],
    correctIndex: 1,
    explanation: 'SI equals Principal in 10 years → R = 100 / 10 = 10% p.a.',
  },
];

export const DAILY_REASONING_BANK: DailyQuizItem[] = [
  {
    question: 'If CAT is coded as 3-1-20, how is DOG coded?',
    options: ['4-15-7', '4-14-7', '5-15-8', '4-16-6'],
    correctIndex: 0,
    explanation: 'Each letter is replaced by its alphabet position: D=4, O=15, G=7.',
  },
  {
    question: 'Riya walks 5 m North, turns right and walks 5 m. Which direction is she from the start?',
    options: ['North-West', 'North-East', 'South-East', 'East'],
    correctIndex: 1,
    explanation: '5 m North and 5 m East places her North-East of the starting point.',
  },
  {
    question: 'Book : Reading :: Fork : ?',
    options: ['Drawing', 'Eating', 'Writing', 'Driving'],
    correctIndex: 1,
    explanation: 'A book is used for reading; a fork is used for eating.',
  },
  {
    question: 'Choose the odd one out: Square, Triangle, Circle, Cube.',
    options: ['Square', 'Triangle', 'Circle', 'Cube'],
    correctIndex: 3,
    explanation: 'Cube is a 3D solid, whereas the other three are 2D plane shapes.',
  },
  {
    question: 'If all roses are flowers and some flowers fade quickly, which must be true?',
    options: [
      'All roses fade quickly',
      'Some roses are flowers',
      'No flowers are roses',
      'All flowers are roses',
    ],
    correctIndex: 1,
    explanation: 'Since all roses belong to the set of flowers, some (in fact all) roses are flowers.',
  },
  {
    question: 'Find the missing letter: A, D, G, J, ?',
    options: ['K', 'L', 'M', 'N'],
    correctIndex: 2,
    explanation: 'Each letter jumps forward by +3 positions: J(10) + 3 = M(13).',
  },
  {
    question: 'Monday is to Thursday as Friday is to:',
    options: ['Sunday', 'Monday', 'Tuesday', 'Saturday'],
    correctIndex: 1,
    explanation: 'Thursday is 3 days after Monday; 3 days after Friday is Monday.',
  },
  {
    question: 'Pointing to a photo, Arjun said: "He is my mother’s only son." Who is in the photo?',
    options: ['Arjun’s cousin', 'Arjun’s father', 'Arjun himself', 'Arjun’s uncle'],
    correctIndex: 2,
    explanation: 'Arjun’s mother’s only son is Arjun himself.',
  },
];

export const DAILY_WORDS_BANK: DailyWordItem[] = [
  {
    word: 'Resilient',
    partOfSpeech: 'adjective',
    pronunciation: 'ri-ZIL-yuhnt',
    meaning: 'Able to recover quickly from difficulties or setbacks.',
    example: 'Consistent daily revision makes students more resilient during tough exams.',
    synonyms: ['adaptable', 'tough', 'steady'],
    antonyms: ['fragile', 'rigid'],
  },
  {
    word: 'Concise',
    partOfSpeech: 'adjective',
    pronunciation: 'kuhn-SYSE',
    meaning: 'Giving clear information in only a few well-chosen words.',
    example: 'Keep your summary notes concise so you can revise them quickly.',
    synonyms: ['brief', 'compact', 'succinct'],
    antonyms: ['wordy', 'lengthy'],
  },
  {
    word: 'Diligent',
    partOfSpeech: 'adjective',
    pronunciation: 'DIL-i-juhnt',
    meaning: 'Showing careful, steady effort in work or study.',
    example: 'Her diligent note-taking helped the entire study group prepare well.',
    synonyms: ['hardworking', 'thorough', 'attentive'],
    antonyms: ['careless', 'lazy'],
  },
  {
    word: 'Pragmatic',
    partOfSpeech: 'adjective',
    pronunciation: 'prag-MAT-ik',
    meaning: 'Dealing with problems practically and realistically rather than theoretically.',
    example: 'A pragmatic timetable leaves buffer hours for rest and weak topics.',
    synonyms: ['practical', 'realistic', 'sensible'],
    antonyms: ['impractical', 'idealistic'],
  },
  {
    word: 'Lucid',
    partOfSpeech: 'adjective',
    pronunciation: 'LOO-sid',
    meaning: 'Expressed clearly and easy to understand.',
    example: 'The teacher gave a lucid explanation of Newton’s second law.',
    synonyms: ['clear', 'plain', 'intelligible'],
    antonyms: ['confusing', 'obscure'],
  },
  {
    word: 'Tenacious',
    partOfSpeech: 'adjective',
    pronunciation: 'tuh-NAY-shuhs',
    meaning: 'Holding firmly to a goal without giving up easily.',
    example: 'Tenacious practice with previous year papers improves time management.',
    synonyms: ['persistent', 'determined', 'resolute'],
    antonyms: ['hesitant', 'yielding'],
  },
  {
    word: 'Eloquent',
    partOfSpeech: 'adjective',
    pronunciation: 'EL-uh-kwuhnt',
    meaning: 'Fluent, expressive, and persuasive in speaking or writing.',
    example: 'She wrote an eloquent essay on community literacy.',
    synonyms: ['articulate', 'expressive', 'fluent'],
    antonyms: ['inarticulate', 'awkward'],
  },
];

export const DAILY_VOCAB_BANK: DailyQuizItem[] = [
  {
    question: 'Choose the closest synonym for "AMBIGUOUS".',
    options: ['Clear', 'Uncertain', 'Simple', 'Brief'],
    correctIndex: 1,
    explanation: '"Ambiguous" means having more than one possible meaning or being unclear.',
  },
  {
    question: 'Choose the antonym for "ABUNDANT".',
    options: ['Plentiful', 'Generous', 'Scarce', 'Rich'],
    correctIndex: 2,
    explanation: '"Abundant" means plentiful; its opposite is "scarce".',
  },
  {
    question: 'Choose the correct meaning of "MITIGATE".',
    options: ['Make worse', 'Make less severe', 'Ignore completely', 'Repeat loudly'],
    correctIndex: 1,
    explanation: 'To mitigate is to reduce the severity, pain, or impact of something.',
  },
  {
    question: 'Choose the closest synonym for "METICULOUS".',
    options: ['Careful & detailed', 'Fast & rushed', 'Loud & bold', 'Rare & quiet'],
    correctIndex: 0,
    explanation: 'Someone meticulous pays great attention to every small detail.',
  },
  {
    question: 'Choose the antonym for "OPTIMISTIC".',
    options: ['Hopeful', 'Cheerful', 'Pessimistic', 'Confident'],
    correctIndex: 2,
    explanation: '"Pessimistic" expects negative outcomes, opposite to "optimistic".',
  },
  {
    question: 'What does the idiom "burn the midnight oil" mean?',
    options: ['Waste resources', 'Study or work late at night', 'Sleep early', 'Travel far'],
    correctIndex: 1,
    explanation: 'It refers to working or studying late into the night.',
  },
];

export const DAILY_GK_BANK: DailyQuizItem[] = [
  {
    question: 'Which gas makes up approximately 78% of Earth’s atmosphere?',
    options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Argon'],
    correctIndex: 2,
    explanation: 'Dry air consists of about 78% nitrogen, 21% oxygen, and 1% other gases.',
  },
  {
    question: 'Which part of the Indian Constitution contains Fundamental Rights?',
    options: ['Part II', 'Part III', 'Part IV', 'Part V'],
    correctIndex: 1,
    explanation: 'Fundamental Rights are enshrined in Part III (Articles 12–35).',
  },
  {
    question: 'What is the SI unit of electrical resistance?',
    options: ['Volt', 'Ampere', 'Ohm', 'Watt'],
    correctIndex: 2,
    explanation: 'Resistance is measured in Ohms (Ω).',
  },
  {
    question: 'Which river is known as the "Sorrow of Bihar" due to frequent floods?',
    options: ['Ganga', 'Kosi', 'Yamuna', 'Son'],
    correctIndex: 1,
    explanation: 'The Kosi river historically shifted course frequently, causing flooding in Bihar.',
  },
  {
    question: 'Which vitamin is primarily synthesized when skin is exposed to sunlight?',
    options: ['Vitamin A', 'Vitamin B12', 'Vitamin C', 'Vitamin D'],
    correctIndex: 3,
    explanation: 'UVB rays in sunlight trigger Vitamin D production in the skin.',
  },
  {
    question: 'Who wrote the Indian National Anthem "Jana Gana Mana"?',
    options: ['Bankim Chandra Chatterjee', 'Rabindranath Tagore', 'Sarojini Naidu', 'Subramania Bharati'],
    correctIndex: 1,
    explanation: 'Rabindranath Tagore originally composed it in Bengali as "Bharoto Bhagyo Bidhata".',
  },
  {
    question: 'Which planet takes the longest time to orbit the Sun?',
    options: ['Saturn', 'Jupiter', 'Uranus', 'Neptune'],
    correctIndex: 3,
    explanation: 'Neptune is the farthest major planet and takes about 165 Earth years per orbit.',
  },
  {
    question: 'The chemical symbol for Gold is:',
    options: ['Ag', 'Gd', 'Au', 'Fe'],
    correctIndex: 2,
    explanation: '"Au" comes from the Latin word "aurum" meaning gold.',
  },
];

export const DAILY_PUZZLES_BANK: DailyPuzzleItem[] = [
  {
    title: 'The Quiet Clock',
    riddle: 'What has hands and a face, but cannot hold anything or smile?',
    hint: 'It hangs on a classroom wall.',
    answer: 'A clock',
    explanation: 'A clock has hour/minute hands and a dial face.',
  },
  {
    title: 'Crossing the Bridge',
    riddle: 'A farmer buys 17 sheep. All but 9 run away. How many sheep are left?',
    hint: 'Read the phrase "all but 9" carefully!',
    answer: '9 sheep',
    explanation: '"All but 9" means 9 stayed behind.',
  },
  {
    title: 'The Odd Month',
    riddle: 'Some months have 30 days, some have 31. How many months have 28 days?',
    hint: 'Don’t stop at February!',
    answer: 'All 12 months',
    explanation: 'Every month in the calendar contains at least 28 days.',
  },
  {
    title: 'Upward Only',
    riddle: 'What goes up whenever time moves forward, and never comes back down?',
    hint: 'You celebrate it once a year.',
    answer: 'Your age',
    explanation: 'Age increases steadily with time and never decreases.',
  },
  {
    title: 'Light as a Feather',
    riddle: 'What gets wetter the more it dries?',
    hint: 'Found in every bathroom.',
    answer: 'A towel',
    explanation: 'A towel absorbs water as it dries wet skin or dishes.',
  },
  {
    title: 'Three Letters',
    riddle: 'I am an odd number. Take away one letter and I become even. What number am I?',
    hint: 'Say the spelling of numbers under 10.',
    answer: 'Seven',
    explanation: 'Remove the "S" from "SEVEN" and it spells "EVEN".',
  },
];

export function getDayIndex(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function pickDailySlice<T>(bank: T[], dateKey: string, count: number): T[] {
  const start = Math.abs(getDayIndex(dateKey)) % bank.length;
  const out: T[] = [];
  for (let i = 0; i < Math.min(count, bank.length); i++) {
    out.push(bank[(start + i) % bank.length]);
  }
  return out;
}
