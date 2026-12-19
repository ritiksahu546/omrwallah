export type KidsGameId =
  | 'addition'
  | 'subtraction'
  | 'multiplication'
  | 'division'
  | 'number-match'
  | 'alphabet'
  | 'shapes'
  | 'colours'
  | 'memory'
  | 'counting'
  | 'missing-number'
  | 'spelling';

/**
 * Backward-compatible mapping from legacy ?game= query IDs to canonical KidsGameId values.
 */
export const KIDS_GAME_ID_ALIASES: Record<string, KidsGameId> = {
  'number-matching': 'number-match',
  'alphabet-matching': 'alphabet',
  'shape-recognition': 'shapes',
  'colour-recognition': 'colours',
  'memory-matching': 'memory',
  'number-counting': 'counting',
  'english-spelling': 'spelling',
};

export function resolveKidsGameId(raw: string | null | undefined): KidsGameId | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return null;
  const mapped = KIDS_GAME_ID_ALIASES[normalized] || normalized;
  return KIDS_GAMES_CATALOG.some((g) => g.id === mapped) ? (mapped as KidsGameId) : null;
}

export type KidsCategoryId =
  | 'Mathematics'
  | 'English Learning'
  | 'Numbers & Counting'
  | 'Shapes & Colours'
  | 'Memory & Logic';

export interface KidsGameMeta {
  id: KidsGameId;
  title: string;
  titleHi: string;
  category: KidsCategoryId;
  ageRange: string;
  description: string;
  instructionEn: string;
  instructionHi: string;
  thumbnail: string;
  thumbnailAlt: string;
  /** Optional dedicated crawlable route path (e.g. '/kids-games/addition') */
  dedicatedRoute?: string;
}

export const KIDS_CATEGORIES: KidsCategoryId[] = [
  'Mathematics',
  'English Learning',
  'Numbers & Counting',
  'Shapes & Colours',
  'Memory & Logic',
];

export const KIDS_GAMES_CATALOG: KidsGameMeta[] = [
  {
    id: 'addition',
    title: 'Addition Adventure',
    titleHi: 'जोड़ खेल',
    category: 'Mathematics',
    ageRange: 'Ages 5–9',
    description: 'Count two groups of bright objects together and choose the total.',
    instructionEn: 'Count both groups of objects and tap the total number.',
    instructionHi: 'दोनों समूहों की चीज़ें गिनें और सही जोड़ चुनें।',
    thumbnail: '/images/games/kids-addition.webp',
    thumbnailAlt: 'Addition game showing red apples plus golden coins grouped together',
    dedicatedRoute: '/kids-games/addition',
  },
  {
    id: 'subtraction',
    title: 'Subtraction Adventure',
    titleHi: 'घटाव खेल',
    category: 'Mathematics',
    ageRange: 'Ages 5–9',
    description: 'See how many objects are taken away and count what remains.',
    instructionEn: 'Look at the crossed-out items and count how many are left.',
    instructionHi: 'हटाई गई चीज़ें देखें और बची हुई चीज़ें गिनें।',
    thumbnail: '/images/games/kids-subtraction.webp',
    thumbnailAlt: 'Subtraction game showing five stars with two crossed out',
  },
  {
    id: 'multiplication',
    title: 'Multiplication Challenge',
    titleHi: 'गुणा चुनौती',
    category: 'Mathematics',
    ageRange: 'Ages 7–11',
    description: 'Learn equal rows and columns with friendly visual dot arrays.',
    instructionEn: 'Count the equal groups (rows × columns) and pick the product.',
    instructionHi: 'बराबर समूह (पंक्ति × स्तंभ) गिनें और सही उत्तर चुनें।',
    thumbnail: '/images/games/kids-multiplication.webp',
    thumbnailAlt: 'Multiplication game showing three equal groups of three coloured circles',
    dedicatedRoute: '/kids-games/multiplication',
  },
  {
    id: 'division',
    title: 'Division Challenge',
    titleHi: 'भाग चुनौती',
    category: 'Mathematics',
    ageRange: 'Ages 7–11',
    description: 'Share objects equally into baskets with no leftovers.',
    instructionEn: 'Share all objects equally into the plates and find how many go in each.',
    instructionHi: 'सभी चीज़ों को बराबर-बराबर बाँटें और बताएं हर समूह में कितनी आएंगी।',
    thumbnail: '/images/games/kids-division.webp',
    thumbnailAlt: 'Division game showing nine objects shared equally into three circles',
  },
  {
    id: 'counting',
    title: 'Number Counting',
    titleHi: 'गिनती सीखें',
    category: 'Numbers & Counting',
    ageRange: 'Ages 4–7',
    description: 'Count neat rows of apples, stars, and blocks with no overlaps.',
    instructionEn: 'Tap to count each object carefully, then choose the right number.',
    instructionHi: 'हर चित्र को आराम से गिनें और सही संख्या चुनें।',
    thumbnail: '/images/games/kids-counting.webp',
    thumbnailAlt: 'Number counting game with seven clearly numbered circles in a box',
  },
  {
    id: 'number-match',
    title: 'Number Matching',
    titleHi: 'संख्या मिलान',
    category: 'Numbers & Counting',
    ageRange: 'Ages 4–8',
    description: 'Tap to pair number digits with matching words and dot groups.',
    instructionEn: 'Tap a number on the left, then tap its matching dot group or word on the right.',
    instructionHi: 'बाईं ओर एक संख्या चुनें, फिर दाईं ओर उसके सही शब्द या बिन्दु समूह पर टैप करें।',
    thumbnail: '/images/games/kids-number-match.webp',
    thumbnailAlt: 'Number matching game pairing digits 4 and 3 with dots and word Three',
  },
  {
    id: 'missing-number',
    title: 'Missing Number',
    titleHi: 'लुप्त संख्या',
    category: 'Memory & Logic',
    ageRange: 'Ages 5–10',
    description: 'Follow the stepping-stone path to spot the missing number rule.',
    instructionEn: 'Look at the pattern step between numbers and find the missing stone.',
    instructionHi: 'संख्याओं के बीच का अंतर देखें और खाली स्थान की संख्या बताएं।',
    thumbnail: '/images/games/kids-missing-number.webp',
    thumbnailAlt: 'Missing number stepping stones showing 2, 4, question mark, and 8',
  },
  {
    id: 'alphabet',
    title: 'Alphabet Matching',
    titleHi: 'अक्षर मिलान',
    category: 'English Learning',
    ageRange: 'Ages 4–7',
    description: 'Pair uppercase and lowercase letters with picture words and sound.',
    instructionEn: 'Tap a big letter (A–Z) and match it to its small partner (a–z).',
    instructionHi: 'बड़े अक्षर (A–Z) पर टैप करें और उसके छोटे अक्षर (a–z) से मिलाएं।',
    thumbnail: '/images/games/kids-alphabet-match.webp',
    thumbnailAlt: 'Alphabet matching game pairing uppercase A with lowercase a',
    dedicatedRoute: '/kids-games/alphabet-matching',
  },
  {
    id: 'spelling',
    title: 'English Spelling',
    titleHi: 'अंग्रेज़ी वर्तनी',
    category: 'English Learning',
    ageRange: 'Ages 5–10',
    description: 'Build everyday words using clear pictures and clickable letter tiles.',
    instructionEn: 'Look at the picture clue and tap letter tiles in order to spell the word.',
    instructionHi: 'चित्र और संकेत देखकर सही क्रम में अक्षरों पर टैप करें।',
    thumbnail: '/images/games/kids-spelling.webp',
    thumbnailAlt: 'English spelling game with a sun illustration and S, ?, N tiles',
    dedicatedRoute: '/kids-games/english-spelling',
  },
  {
    id: 'shapes',
    title: 'Shape Recognition',
    titleHi: 'आकार पहचानें',
    category: 'Shapes & Colours',
    ageRange: 'Ages 4–8',
    description: 'Identify circles, triangles, squares, stars, and learn real facts.',
    instructionEn: 'Look at the big shape and tap its correct name.',
    instructionHi: 'बड़े आकार को देखें और उसका सही नाम चुनें।',
    thumbnail: '/images/games/kids-shapes.webp',
    thumbnailAlt: 'Shape recognition game showing red circle, blue square, green triangle, purple diamond, and yellow star',
  },
  {
    id: 'colours',
    title: 'Colour Recognition',
    titleHi: 'रंग पहचानें',
    category: 'Shapes & Colours',
    ageRange: 'Ages 4–7',
    description: 'Match bright colour swatches with helpful object clues and names.',
    instructionEn: 'Look at the colour swatch and hint, then pick the matching colour name.',
    instructionHi: 'रंग और संकेत देखकर सही रंग का नाम चुनें।',
    thumbnail: '/images/games/kids-colours.webp',
    thumbnailAlt: 'Colour recognition game showing six bright colour tiles with distinct pattern marks',
  },
  {
    id: 'memory',
    title: 'Memory Matching',
    titleHi: 'याददाश्त मिलान',
    category: 'Memory & Logic',
    ageRange: 'Ages 4–12',
    description: 'Flip cheerful illustrated cards to uncover matching picture pairs.',
    instructionEn: 'Tap two cards to flip them and remember where matching pictures hide.',
    instructionHi: 'दो कार्ड पलटें और एक जैसे चित्रों की जोड़ियाँ बनाएं।',
    thumbnail: '/images/games/kids-memory.webp',
    thumbnailAlt: 'Memory matching game showing flipped star cards and colourful question-mark cards',
    dedicatedRoute: '/kids-games/memory-matching',
  },
];

export const NUMBER_WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
  'Twenty',
];

export interface AlphabetEntry {
  upper: string;
  lower: string;
  word: string;
  wordHi: string;
}

export const ALPHABET_DATA: AlphabetEntry[] = [
  { upper: 'A', lower: 'a', word: 'Apple', wordHi: 'सेब' },
  { upper: 'B', lower: 'b', word: 'Ball', wordHi: 'गेंद' },
  { upper: 'C', lower: 'c', word: 'Cat', wordHi: 'बिल्ली' },
  { upper: 'D', lower: 'd', word: 'Duck', wordHi: 'बत्तख' },
  { upper: 'E', lower: 'e', word: 'Egg', wordHi: 'अंडा' },
  { upper: 'F', lower: 'f', word: 'Fish', wordHi: 'मछली' },
  { upper: 'G', lower: 'g', word: 'Goat', wordHi: 'बकरी' },
  { upper: 'H', lower: 'h', word: 'Hat', wordHi: 'टोपी' },
  { upper: 'I', lower: 'i', word: 'Ink', wordHi: 'स्याही' },
  { upper: 'J', lower: 'j', word: 'Jug', wordHi: 'जग' },
  { upper: 'K', lower: 'k', word: 'Kite', wordHi: 'पतंग' },
  { upper: 'L', lower: 'l', word: 'Lamp', wordHi: 'दीपक' },
  { upper: 'M', lower: 'm', word: 'Moon', wordHi: 'चाँद' },
  { upper: 'N', lower: 'n', word: 'Nest', wordHi: 'घोंसला' },
  { upper: 'O', lower: 'o', word: 'Owl', wordHi: 'उल्लू' },
  { upper: 'P', lower: 'p', word: 'Pen', wordHi: 'कलम' },
  { upper: 'Q', lower: 'q', word: 'Queen', wordHi: 'रानी' },
  { upper: 'R', lower: 'r', word: 'Rain', wordHi: 'बारिश' },
  { upper: 'S', lower: 's', word: 'Sun', wordHi: 'सूरज' },
  { upper: 'T', lower: 't', word: 'Tree', wordHi: 'पेड़' },
  { upper: 'U', lower: 'u', word: 'Umbrella', wordHi: 'छाता' },
  { upper: 'V', lower: 'v', word: 'Van', wordHi: 'वैन' },
  { upper: 'W', lower: 'w', word: 'Watch', wordHi: 'घड़ी' },
  { upper: 'X', lower: 'x', word: 'Xylophone', wordHi: 'ज़ाइलोफ़ोन' },
  { upper: 'Y', lower: 'y', word: 'Yak', wordHi: 'याक' },
  { upper: 'Z', lower: 'z', word: 'Zebra', wordHi: 'ज़ेब्रा' },
];

export interface ShapeEntry {
  id: string;
  name: string;
  nameHi: string;
  color: string;
  fact: string;
  factHi: string;
}

export const SHAPES_DATA: ShapeEntry[] = [
  { id: 'circle', name: 'Circle', nameHi: 'वृत्त', color: '#EF4444', fact: 'A circle is perfectly round with 0 straight sides and 0 corners.', factHi: 'वृत्त पूरी तरह गोल होता है; इसमें कोई सीधी भुजा या कोना नहीं होता।' },
  { id: 'square', name: 'Square', nameHi: 'वर्ग', color: '#2563EB', fact: 'A square has 4 equal straight sides and 4 square corners.', factHi: 'वर्ग की 4 बराबर भुजाएं और 4 समकोण होते हैं।' },
  { id: 'triangle', name: 'Triangle', nameHi: 'त्रिभुज', color: '#10B981', fact: 'A triangle has 3 straight sides and 3 corners.', factHi: 'त्रिभुज में 3 सीधी भुजाएं और 3 कोने होते हैं।' },
  { id: 'rectangle', name: 'Rectangle', nameHi: 'आयत', color: '#0EA5E9', fact: 'A rectangle has 4 sides, with opposite sides equal in length.', factHi: 'आयत में 4 भुजाएं होती हैं और आमने-सामने की भुजाएं बराबर होती हैं।' },
  { id: 'diamond', name: 'Diamond', nameHi: 'समचतुर्भुज', color: '#8B5CF6', fact: 'A diamond (rhombus) has 4 equal sides tilted like a kite.', factHi: 'समचतुर्भुज की 4 बराबर भुजाएं होती हैं और यह पतंग जैसा दिखता है।' },
  { id: 'pentagon', name: 'Pentagon', nameHi: 'पंचभुज', color: '#D97706', fact: 'A pentagon has 5 straight sides and 5 corners.', factHi: 'पंचभुज में 5 सीधी भुजाएं और 5 कोने होते हैं।' },
  { id: 'hexagon', name: 'Hexagon', nameHi: 'षट्भुज', color: '#0D9488', fact: 'A hexagon has 6 straight sides — just like honeycomb cells.', factHi: 'षट्भुज में 6 भुजाएं होती हैं, बिल्कुल मधुमक्खी के छत्ते जैसी।' },
  { id: 'oval', name: 'Oval', nameHi: 'अंडाकार', color: '#EC4899', fact: 'An oval is stretched like an egg and has 0 corners.', factHi: 'अंडाकार अंडे जैसा लंबा गोल होता है और इसमें कोने नहीं होते।' },
  { id: 'star', name: 'Star', nameHi: 'तारा', color: '#F59E0B', fact: 'This 5-pointed star has 5 outer tips and 10 straight edges.', factHi: 'इस तारे में 5 बाहरी नोकें और 10 सीधी रेखाएं होती हैं।' },
  { id: 'heart', name: 'Heart', nameHi: 'दिल आकार', color: '#E11D48', fact: 'A heart shape is symmetrical with two rounded tops and a pointed bottom.', factHi: 'दिल का आकार दोनों तरफ समान होता है, ऊपर गोल और नीचे नुकीला।' },
];

export interface ColourEntry {
  id: string;
  name: string;
  nameHi: string;
  hex: string;
  textDark?: boolean;
  clue: string;
  clueHi: string;
}

export const COLOURS_DATA: ColourEntry[] = [
  { id: 'red', name: 'Red', nameHi: 'लाल', hex: '#DC2626', clue: 'Like a ripe apple or strawberry', clueHi: 'पके सेब या स्ट्रॉबेरी जैसा' },
  { id: 'blue', name: 'Blue', nameHi: 'नीला', hex: '#2563EB', clue: 'Like a clear daytime sky', clueHi: 'साफ़ दिन के आसमान जैसा' },
  { id: 'green', name: 'Green', nameHi: 'हरा', hex: '#16A34A', clue: 'Like fresh leaves and grass', clueHi: 'ताज़े पत्तों और घास जैसा' },
  { id: 'yellow', name: 'Yellow', nameHi: 'पीला', hex: '#FACC15', textDark: true, clue: 'Like a sunflower or banana', clueHi: 'सूरजमुखी या केले जैसा' },
  { id: 'orange', name: 'Orange', nameHi: 'नारंगी', hex: '#EA580C', clue: 'Like a juicy orange fruit', clueHi: 'रसदार संतरे जैसा' },
  { id: 'purple', name: 'Purple', nameHi: 'बैंगनी', hex: '#7C3AED', clue: 'Like brinjal or purple grapes', clueHi: 'बैंगन या जामुनी अंगूर जैसा' },
  { id: 'pink', name: 'Pink', nameHi: 'गुलाबी', hex: '#EC4899', clue: 'Like a lotus flower', clueHi: 'कमल के फूल जैसा' },
  { id: 'brown', name: 'Brown', nameHi: 'भूरा', hex: '#92400E', clue: 'Like chocolate or tree bark', clueHi: 'चॉकलेट या पेड़ के तने जैसा' },
  { id: 'teal', name: 'Teal', nameHi: 'फिरोज़ी हरा', hex: '#0D9488', clue: 'A calm mix of blue and green', clueHi: 'नीले और हरे का सुंदर मिश्रण' },
  { id: 'black', name: 'Black', nameHi: 'काला', hex: '#1E293B', clue: 'Like a dark night sky', clueHi: 'अंधेरी रात के आसमान जैसा' },
];

export interface SpellingEntry {
  word: string;
  meaning: string;
  meaningHi: string;
  visualKey: string;
  level: 'easy' | 'medium' | 'hard';
}

export const SPELLING_WORDS: SpellingEntry[] = [
  { word: 'SUN', meaning: 'The bright star that warms our day', meaningHi: 'सूरज जो दिन में रोशनी और गर्मी देता है', visualKey: 'sun', level: 'easy' },
  { word: 'CAT', meaning: 'A small furry pet that purrs', meaningHi: 'बिल्ली — एक प्यारा पालतू जानवर', visualKey: 'cat', level: 'easy' },
  { word: 'BOOK', meaning: 'Pages full of stories to read', meaningHi: 'किताब जिसे हम पढ़ते हैं', visualKey: 'book', level: 'easy' },
  { word: 'BALL', meaning: 'A round toy for kicking and throwing', meaningHi: 'गेंद जिससे हम खेलते हैं', visualKey: 'ball', level: 'easy' },
  { word: 'FISH', meaning: 'An animal that swims in water', meaningHi: 'मछली जो पानी में तैरती है', visualKey: 'fish', level: 'easy' },
  { word: 'TREE', meaning: 'A tall plant with a trunk and leaves', meaningHi: 'पेड़ जिसकी शाखाएं और पत्ते होते हैं', visualKey: 'tree', level: 'easy' },
  { word: 'KITE', meaning: 'A paper toy that flies in the wind', meaningHi: 'पतंग जो हवा में उड़ती है', visualKey: 'kite', level: 'easy' },
  { word: 'MOON', meaning: 'Shines softly in the night sky', meaningHi: 'चाँद जो रात में चमकता है', visualKey: 'moon', level: 'easy' },
  { word: 'APPLE', meaning: 'A crunchy red or green fruit', meaningHi: 'सेब — एक मीठा और कुरकुरा फल', visualKey: 'apple', level: 'medium' },
  { word: 'HOUSE', meaning: 'A safe home where families live', meaningHi: 'घर जहाँ परिवार रहता है', visualKey: 'house', level: 'medium' },
  { word: 'CLOCK', meaning: 'Shows us the hours and minutes', meaningHi: 'घड़ी जो समय बताती है', visualKey: 'clock', level: 'medium' },
  { word: 'WATER', meaning: 'Clear liquid we drink every day', meaningHi: 'पानी जिसे हम रोज़ पीते हैं', visualKey: 'water', level: 'medium' },
  { word: 'TRAIN', meaning: 'Travels quickly on railway tracks', meaningHi: 'रेलगाड़ी जो पटरी पर चलती है', visualKey: 'train', level: 'medium' },
  { word: 'PLANT', meaning: 'A living green thing that grows in soil', meaningHi: 'पौधा जो मिट्टी में उगता है', visualKey: 'plant', level: 'medium' },
  { word: 'FLOWER', meaning: 'A colourful bloom in a garden', meaningHi: 'फूल जो बगीचे में खिलता है', visualKey: 'flower', level: 'hard' },
  { word: 'SCHOOL', meaning: 'A place where children learn together', meaningHi: 'विद्यालय जहाँ बच्चे साथ पढ़ते हैं', visualKey: 'book', level: 'hard' },
  { word: 'PENCIL', meaning: 'Used to write and draw in notebooks', meaningHi: 'पेंसिल जिससे हम लिखते और चित्र बनाते हैं', visualKey: 'pencil', level: 'hard' },
  { word: 'GARDEN', meaning: 'A grassy yard filled with plants', meaningHi: 'बगीचा जहाँ पेड़-पौधे और फूल होते हैं', visualKey: 'tree', level: 'hard' },
  { word: 'BRIGHT', meaning: 'Shining with plenty of light', meaningHi: 'चमकदार और तेज़ रोशनी वाला', visualKey: 'sun', level: 'hard' },
  { word: 'FRIEND', meaning: 'Someone kind you enjoy playing with', meaningHi: 'दोस्त जिसके साथ खेलना अच्छा लगता है', visualKey: 'heart', level: 'hard' },
];

export const ENCOURAGEMENT_CORRECT: Array<{ en: string; hi: string }> = [
  { en: 'Great job! You got it right.', hi: 'शाबाश! आपका उत्तर सही है।' },
  { en: 'Nice thinking! Keep going.', hi: 'बहुत बढ़िया! ऐसे ही आगे बढ़ते रहें।' },
  { en: 'Awesome work! Well counted.', hi: 'कमाल कर दिया! बिल्कुल सही।' },
  { en: 'Wonderful! You solved it cleanly.', hi: 'शानदार! आपने बिल्कुल ठीक हल किया।' },
];

export const ENCOURAGEMENT_WRONG: Array<{ en: string; hi: string }> = [
  { en: 'Nice try! Look at the helpful clue below.', hi: 'अच्छी कोशिश! नीचे दिया गया तरीका देखें।' },
  { en: 'Almost there! Learning takes practice.', hi: 'करीब थे! अभ्यास से सब आसान होता है।' },
  { en: 'No worries! Let us see the answer together.', hi: 'कोई बात नहीं! आइए सही उत्तर साथ समझते हैं।' },
];

export const KIDS_FAQS = [
  {
    q: 'Are all OMRWallah Kids Games completely free and ad-free?',
    a: 'Yes. All 12 educational kids games are 100% free with no advertisements, no payments, no chat, no login, and no tracking scripts loaded on kids pages.',
  },
  {
    q: 'Do these games collect any personal information about my child?',
    a: 'No. We never ask for a child’s name, age, email, or photo. Only non-identifying preferences (like sound volume, language, and recently played game ID) stay inside your browser.',
  },
  {
    q: 'Can children play at their own pace without timers?',
    a: 'Yes. All 12 kids games avoid stressful countdown timers and never auto-advance to the next question before the child is ready.',
  },
  {
    q: 'Are Hindi instructions included alongside English?',
    a: 'Yes. Parents and teachers can switch instructions between English + हिंदी, English only, or हिंदी only at any time.',
  },
];

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
