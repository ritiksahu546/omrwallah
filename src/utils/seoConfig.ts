import { SEOProps } from './seo';
import { BLOG_ARTICLES } from '../data/blogArticles';
import { HOME_FAQS } from '../data/homeFaqs';
import {
  CREATOR_FAQS,
  CREATOR_HOWTO,
  REET_GUIDE_FAQS,
  UPTET_GUIDE_FAQS,
} from '../data/creatorSeoData';
import {
  MPTET_VARG2_FAQS,
  MPTET_VARG3_FAQS,
  SAINIK_SCHOOL_FAQS,
  UPSC_OMR_FAQS,
  MPPSC_OMR_FAQS,
  NAVODAYA_FAQS,
} from '../data/examGuideFaqs';
import { listExams } from '../services/adminDataService';
import { getPublishedPYQPaperBySlug, listPublishedPYQPapers } from '../services/pyqDataService';
import { getPublishedCBTPaperBySlug, listPublishedCBTPapers } from '../services/cbtDataService';
import { getPublishedMockTestBySlug, listPublishedMockTests } from '../services/mockTestService';
import PUBLISHED_CMS_ROUTES from '../data/publishedCmsRoutes.json';
import { getRequiredPassPlanClient } from './testPassAccess';
import { sanitizePublicPaperTitle } from './publicTitle';
import { testPassPriceLabel, testPassPriceTextLabel } from '../lib/testPassOffer';

interface ManifestRouteEntry {
  kind: 'pyq' | 'cbt' | 'mock';
  examSlug: string;
  slug: string;
  path: string;
  routeKey: string;
  title?: string;
  examName?: string;
  isFreeDemo?: boolean;
  totalQuestions?: number;
  durationMinutes?: number;
  year?: number | string;
  language?: string;
  updatedAt?: string;
}

function manifestFactSuffix(entry: ManifestRouteEntry): string {
  const facts: string[] = [];
  if (entry.totalQuestions) facts.push(`${entry.totalQuestions} questions`);
  if (entry.durationMinutes) facts.push(`${entry.durationMinutes} minutes`);
  if (entry.language) facts.push(entry.language);
  return facts.length ? ` (${facts.join(', ')})` : '';
}

const MANIFEST_ROUTES: ManifestRouteEntry[] = (
  Array.isArray((PUBLISHED_CMS_ROUTES as { routes?: ManifestRouteEntry[] })?.routes)
    ? (PUBLISHED_CMS_ROUTES as { routes: ManifestRouteEntry[] }).routes
    : []
).map((entry) => ({ ...entry, title: sanitizePublicPaperTitle(entry.title) }));

/** "CTET (CTET)" jaisa dohra naam roko: englishName alag ho tabhi bracket me. */
function examDisplayName(exam: { name: string; englishName?: string }): string {
  const english = (exam.englishName || '').trim();
  return english && english.toLowerCase() !== exam.name.trim().toLowerCase()
    ? `${exam.name} (${english})`
    : exam.name;
}

const UPPERCASE_SEO_TOKENS = new Set([
  'ctet',
  'uptet',
  'mptet',
  'reet',
  'ssc',
  'cgl',
  'chsl',
  'cpo',
  'mts',
  'mp',
  'up',
  'jee',
  'neet',
  'upsc',
  'mppsc',
  'bpsc',
  'tre',
  'cbt',
  'omr',
  'mcq',
  'pyq',
  'pdf',
  'rrb',
  'ntpc',
  'ibps',
  'sbi',
  'po',
  'tgt',
  'pgt',
  'prt',
  'ii',
  'iii',
]);

function humanizeRouteSlug(slug: string): string {
  const rawTokens = slug.split('-').filter(Boolean);
  // Deduplicate accidental doubled leading exam prefix (e.g. "jee-main-jee-main-...")
  const tokens =
    rawTokens.length >= 4 && rawTokens[0] === rawTokens[2] && rawTokens[1] === rawTokens[3]
      ? rawTokens.slice(2)
      : rawTokens;
  return tokens
    .map((tok) => {
      const lower = tok.toLowerCase();
      if (UPPERCASE_SEO_TOKENS.has(lower) || lower.length === 1) {
        return lower.toUpperCase();
      }
      if (/^\d+q$/i.test(tok)) {
        return tok.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function findManifestRoute(
  kind: 'pyq' | 'cbt' | 'mock',
  examSlug: string,
  slug: string
): ManifestRouteEntry | undefined {
  return MANIFEST_ROUTES.find(
    (entry) => entry.kind === kind && entry.examSlug === examSlug && entry.slug === slug
  );
}

function hasManifestExam(kind: 'pyq' | 'cbt' | 'mock', examSlug: string): boolean {
  return MANIFEST_ROUTES.some((entry) => entry.kind === kind && entry.examSlug === examSlug);
}

function parseBlogDateToIso(dateStr: string): string {
  const parsed = Date.parse(dateStr);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return '2025-09-12T00:00:00.000Z';
}

export const SEO_CONFIG: Record<string, SEOProps> = {
  home: {
    title: 'OMRWallah: Free OMR Sheet Creator, Templates & Practice',
    description:
      'Practice Today. Perform Better Tomorrow. Free A4 OMR sheet creator, printable PDF templates, online OMR simulator, PYQ papers, CBT & mock tests on OMRWallah.',
    canonicalPath: '/',
    type: 'website',
    primaryImage: {
      url: 'https://omrwallah.in/images/omr/omrwallah-omr-sheet-preview.webp',
      width: 600,
      height: 849,
      name: 'OMRWallah 100 Questions Printable A4 Blank OMR Sheet Preview',
      caption:
        'Official OMRWallah printable A4 blank OMR answer sheet preview with 100 A-D bubbles, roll number grid, and corner alignment marks.',
    },
    breadcrumbs: [{ name: 'Home', path: '/' }],
    faqs: HOME_FAQS,
  },

  notes: {
    title: 'Handwritten Notes for CTET & MP TET | OMRWallah',
    description:
      'CTET Paper 1, CTET Paper 2 aur MP TET handwritten notes — shuddh Hindi aur shuddh English alag PDF, Basic to Advance, udaharan, har adhyay ke baad MCQ aur hal. Free sample dekhein.',
    canonicalPath: '/notes',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Handwritten Notes', path: '/notes' },
    ],
  },

  creator: {
    title: 'OMR Sheet Creator – Design Printable A4 Sheets | OMRWallah',
    description:
      'Create custom printable A4 OMR answer sheets (5 to 200 questions, 4 or 5 options) with roll number grids, sections, live preview, and instant free PDF export.',
    canonicalPath: '/creator',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Creator', path: '/creator' },
    ],
    howTo: CREATOR_HOWTO,
    faqs: CREATOR_FAQS,
  },

  templates: {
    title: 'Printable OMR Sheet Templates PDF (A4) | OMRWallah',
    description:
      'Preview and download free black-and-white A4 OMR sheet templates for CTET, NEET (180Q), UPSC, MPPSC, UPTET, REET, and blank practice drills without login.',
    canonicalPath: '/templates',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Templates', path: '/templates' },
    ],
  },

  practice: {
    title: 'Online OMR Practice Portal & Timed Scorecard | OMRWallah',
    description:
      'Practice filling OMR sheets online with a live exam timer, custom answer key evaluation, negative marking (+4/-1), keyboard shortcuts, and instant PDF scorecards.',
    canonicalPath: '/practice',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Online OMR Practice', path: '/practice' },
    ],
  },

  pyq: {
    title: 'OMR PYQ Library — Previous Year Papers, Digital OMR Practice | OMRWallah',
    description:
      'Previous year exam papers split-view PDF viewer aur interactive Digital OMR sheet ke saath practice karein. Jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai; baaki live papers Test Pass se khulte hain.',
    canonicalPath: '/pyq',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'PYQ Library', path: '/pyq' },
    ],
  },

  cbt: {
    title: 'Online CBT Exam Practice & Test Simulator | OMRWallah',
    description:
      'SSC, Banking, Railway, Police aur Teaching exams ke Computer-Based Tests (CBT) 5-state palette, bilingual English/Hindi view aur timer ke saath attempt karein. Jahan PYQ aur CBT dono live hain, wahan dono mode ka 1-1 demo free registration ke baad free hai; jahan sirf ek mode live hai, wahan usi ka demo free hai.',
    canonicalPath: '/cbt',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'CBT Practice', path: '/cbt' },
    ],
  },

  'mock-tests': {
    title: 'Free Online Mock Tests & Daily Exam Practice | OMRWallah',
    description:
      'Attempt free full-length, subject-wise, topic-wise, and daily mock tests or build private custom tests on OMRWallah with instant scorecards and answer review.',
    canonicalPath: '/mock-tests',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Mock Tests', path: '/mock-tests' },
    ],
  },

  pricing: {
    title: 'Free OMR Tools & Test Pass | OMRWallah — PYQ/CBT Practice',
    description:
      'OMRWallah tools, blank OMR PDFs and templates are free, with 1 free demo paper in exams whose papers are live. Create custom A4 OMR sheets (5 to 200 questions) and get access to the remaining live PYQ/CBT papers with Test Pass.',
    canonicalPath: '/pricing',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Free Tools & Test Pass', path: '/pricing' },
    ],
    faqs: [
      {
        question: 'Do I need a paid subscription to create a 180-question NEET or 200-question OMR PDF?',
        answer:
          'No! High-density 180Q (NEET pattern) and 200Q A4 OMR sheet creation, custom institute branding, and high-resolution PDF exports are 100% free and unlocked right now in our OMR Sheet Creator.',
      },
      {
        question: 'Can I print OMR sheets on regular A4 printer paper?',
        answer:
          'Yes! Every OMR sheet includes 4-corner print registration marks and monochrome contrast modes optimized for standard 75–80 GSM A4 laser or inkjet paper.',
      },
    ],
  },

  blog: {
    title: 'OMR Knowledge Hub & Exam Guides | Bubbling Tips, Printing & Evaluation - OMRWallah',
    description:
      'In-depth articles and technical guides on OMR sheet creation, A4 laser printing calibration, avoiding NEET/JEE bubbling mistakes, and optical answer sheet evaluation.',
    canonicalPath: '/blog',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Knowledge Hub', path: '/blog' },
    ],
  },

  faq: {
    title: 'Frequently Asked Questions | OMR Creation, Printing & Practice - OMRWallah',
    description:
      'Find clear answers to common questions about generating OMR sheets, recommended paper GSM, printer settings, online OMR practice, and free student access.',
    canonicalPath: '/faq',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'FAQs', path: '/faq' },
    ],
    faqs: [
      {
        question: 'What is OMRWallah?',
        answer:
          'OMRWallah is India’s free OMR and exam preparation platform. It allows students, teachers, schools, and coaching institutes to design custom A4 OMR answer sheets, export high-resolution print-ready PDFs, practice bubbling online in real time, and evaluate answers with instant scorecards.',
      },
      {
        question: 'Is OMRWallah free to use?',
        answer:
          'Yes! You can create custom OMR sheets (5 to 200 questions), preview them, download print-ready A4 PDFs, and practice online with timers and scorecards completely free.',
      },
      {
        question: 'Can I use OMRWallah without logging in?',
        answer:
          'Absolutely. Guest mode allows anyone to design, customize, and print OMR sheets right away without creating an account.',
      },
      {
        question: 'How many questions can I put on one sheet?',
        answer:
          'You can choose preset question counts (10, 20, 25, 50, 80, 100, 150, 180) or enter any custom count up to 200 questions. The smart layout engine automatically balances the columns for clean A4 printing.',
      },
      {
        question: 'Are the downloaded PDFs print-ready for standard printers?',
        answer:
          'Yes. Every sheet is rendered to strict A4 dimensions (210mm × 297mm) with safe printable margins so nothing gets cut off on laser or inkjet printers.',
      },
      {
        question: 'What paper GSM is recommended for OMR printing?',
        answer:
          'For practice tests, standard 70–75 GSM copier paper is completely fine. For high-stakes institutional exams, 80–100 GSM paper ensures bubbles do not show through on the reverse side.',
      },
    ],
  },

  // ================= High-Intent SEO Landing Pages =================
  'omr-sheet-generator': {
    title: 'OMR Sheet Generator Online | Build Custom A4 Answer Sheets (5–200 Qs) - OMRWallah',
    description:
      'Free online OMR sheet generator to build custom A4 answer sheets with 5 to 200 questions, roll number grids, subject sections, and print-ready vector PDF download.',
    canonicalPath: '/creator',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Sheet Generator', path: '/omr-sheet-generator' },
    ],
    faqs: [
      {
        question: 'How does the online OMR sheet generator work?',
        answer:
          'The OMR sheet generator allows you to configure question counts (from 5 to 200), select bubble options (A-D, A-E), add custom institute branding, set roll number formats, and generate a print-ready vector PDF in seconds.',
      },
      {
        question: 'Can I download the generated OMR sheet in A4 PDF format?',
        answer:
          'Yes, every generated sheet is mathematically calibrated to standard A4 dimensions (210mm x 297mm) with corner registration marks and optical timing tracks for laser and inkjet printers.',
      },
      {
        question: 'Is there a cost to generate OMR sheets online?',
        answer:
          'Basic OMR sheet generation, layout customization, and standard PDF downloads are 100% free with no watermark.',
      },
      {
        question: 'Can I customize subject headers like Physics, Chemistry, and Biology?',
        answer:
          'Yes, our generator allows you to enable multi-subject sections with specific question ranges, negative marking indicators, and instructions.',
      },
    ],
  },

  'omr-sheet-maker': {
    title: 'OMR Sheet Maker Online | Custom Bubble Grid & Roll Matrix Designer - OMRWallah',
    description:
      'Make custom OMR answer sheets with precise bubble sizing, multi-digit roll matrices, custom section titles, and 2-up per A4 page paper-saving options.',
    canonicalPath: '/omr-sheet-maker',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Sheet Maker', path: '/omr-sheet-maker' },
    ],
    faqs: [
      {
        question: 'What is the difference between an OMR maker and a generic template?',
        answer:
          'A generic template is fixed and unchangeable, whereas our OMR Sheet Maker lets you customize every design parameter: circle bubble sizes, spacing, roll number columns, section headings, school logos, and exam series sets.',
      },
      {
        question: 'Can I set roll number bubbles for my institute exams?',
        answer:
          'Yes! You can configure roll number matrices from 4 to 12 digits, as well as boxes, bubbles, or combined formats.',
      },
      {
        question: 'Can I design 2 sheets on a single A4 page to save printing paper?',
        answer:
          'Yes, our maker supports 1 or 2 sheets per A4 page, which is ideal for 20-30 question daily classroom quizzes.',
      },
      {
        question: 'Do I need graphic design software to make OMR sheets?',
        answer:
          'No. The entire maker runs in your web browser with a real-time live preview, producing publication-grade vector documents without Photoshop or CorelDraw.',
      },
    ],
  },

  'omr-sheet-pdf': {
    title: 'OMR Sheet PDF Download – Exam-wise Prebuilt Sheets (CTET, UPSC, SSC, NEET) | OMRWallah',
    description:
      'Search and free download A4 print-ready OMR sheet PDFs for CTET, UPTET, MP TET, REET, UPSC, MPPSC, UPPSC, BPSC, MP Patwari, SSC, Railway, Banking, NEET, JEE and CLAT — plus blank 25 to 200 question sheets. No signup required.',
    canonicalPath: '/omr-sheet-pdf',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Sheet PDF', path: '/omr-sheet-pdf' },
    ],
    faqs: [
      {
        question: 'Can I download blank 25, 50, 100, 150, 180, and 200 question OMR sheet PDFs without login?',
        answer:
          'Yes. All blank black-and-white A4 OMR sheet PDFs (25, 50, 100, 150, 180, and 200 questions) can be previewed and downloaded directly without creating an account.',
      },
      {
        question: 'What paper size and printer scale should I use to print an OMR PDF?',
        answer:
          'Use standard white A4 paper (210mm x 297mm, 70–80 GSM) and always choose "Actual Size" (100% scale) in your printer dialog instead of "Fit to Page" so bubble spacing and corner marks remain accurate.',
      },
      {
        question: 'Are these OMR PDF templates black-and-white printer friendly?',
        answer:
          'Yes, all downloadable blank sheets are formatted in high-contrast monochrome black-and-white so they print sharply on standard home, school, and Xerox laser or inkjet printers.',
      },
      {
        question: 'Which exam-wise prebuilt OMR sheets can I download here?',
        answer:
          'Search or filter on this page to download unofficial practice OMR sheets for 31 exam patterns — CTET, UPTET, MP TET Varg 2 and 3, REET, BPSC TRE, UPSC GS and CSAT, MPPSC, UPPSC GS and CSAT, BPSC, MP Patwari, MP Police, MP ESB, SSC CGL/CHSL/GD/MTS/CPO/Selection Post, RRB NTPC/Group D/ALP/Technician, Banking, NEET, JEE Main, CLAT and CUET — each with its question count, duration and marking pattern.',
      },
      {
        question: 'Are there watermarks on the downloaded OMR sheet PDF?',
        answer:
          'No, downloaded A4 PDFs are clean and free of obstructing watermarks, and you can also customize headers or question counts in our OMR Creator.',
      },
    ],
  },

  'blank-omr-sheet-pdf': {
    title: 'Blank OMR Sheet PDF – Free Printable 25, 50, 100, 150 & 200 Questions | OMRWallah',
    description:
      'Download free printable blank OMR sheet PDFs for 25, 50, 100, 150, 180, and 200 questions. A4 print-ready black-and-white format with no signup required.',
    canonicalPath: '/blank-omr-sheet-pdf',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Sheet PDF', path: '/omr-sheet-pdf' },
      { name: 'Blank OMR Sheet PDF', path: '/blank-omr-sheet-pdf' },
    ],
    faqs: [
      {
        question:
          'Are these blank OMR sheet PDFs free to download and print for 25, 50, 100, 150, and 200 questions?',
        answer:
          'Yes. Every blank A4 black-and-white OMR sheet PDF on this page — covering 25, 50, 100, 150, 180, and 200 questions — is completely free to preview, download, and print with no login or signup required.',
      },
      {
        question: 'What printer settings should I use to print a blank OMR sheet PDF accurately?',
        answer:
          'Load standard white A4 paper (210mm × 297mm, 70–80 GSM) and select "Actual Size" (100% scale) in your printer dialog instead of "Fit to Page" or "Shrink to Fit". Keep print quality on Normal/High in Black-and-White (Grayscale) mode so all bubbles and corner marks remain sharp.',
      },
      {
        question: 'Can I use these blank OMR sheets for coaching mock tests and classroom quizzes?',
        answer:
          'Yes. Schools, teachers, and coaching institutes can print unlimited copies for daily practice problems (DPPs), weekly tests, and full-length mocks. There are no obstructive watermarks across the bubble grid.',
      },
      {
        question: 'Which pen works best when bubbling printed blank OMR sheets?',
        answer:
          'Use a blue or black ballpoint pen to darken the circles fully inside the border. Avoid gel pens, fountain pens, pencils, whitener fluid, or stray ticks outside the bubbles.',
      },
      {
        question: 'How do I create a blank OMR sheet with a custom question count or school name?',
        answer:
          'Open the OMR Sheet Creator to choose any question count from 5 to 200, select 4 or 5 options (A–D or A–E), add your institute header and roll number digits, and export a fresh A4 PDF directly in your browser.',
      },
    ],
  },

  'exam-planner': {
    title: 'Exam Planner PDF — 30/60/90 Din Padhai Plan + Revision Tracker | OMRWallah',
    description:
      'CTET, UPTET, REET aur MP Police ke liye printable PDF study planner. 30/60/90 din plan, 1-7-30 revision tracker, mock galti diary. Basic ₹79, Complete ₹149.',
    canonicalPath: '/exam-planner',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Planner', path: '/exam-planner' },
    ],
    faqs: [
      {
        question: 'Kya yeh planner print karna zaroori hai?',
        answer:
          'Print karke use karna sabse asaan aur effective hota hai kyunki roz tick karne, galti diary likhne aur revision date mark karne mein pen-paper se dhyan behtar lagta hai. Aap ise standard A4 paper par 100% scale aur black-and-white mode mein print kar sakte hain.',
      },
      {
        question: 'Kya yeh planner mobile ya tablet par khul jayega?',
        answer:
          'Haan. Yeh ek standard PDF file hai jo mobile, tablet aur laptop par aasani se open ho jaati hai. Aap ise mobile par dekh kar apni notebook mein bhi follow kar sakte hain ya print nikalwa sakte hain.',
      },
      {
        question: 'Yeh Exam Planner kin exams ke liye useful hai?',
        answer:
          'Yeh planner khaas taur par CTET, UPTET, REET aur MP Police aspirants ke liye design kiya gaya hai. Complete Bundle mein alag se CDP One-Liner Sheet PDF bhi shamil hai jo teaching exams ke revision mein kaam aati hai.',
      },
      {
        question: 'Payment kaise karein aur kitna surakshit hai?',
        answer:
          'Aap UPI, Debit/Credit Card, Net Banking ya Wallet se Razorpay ke surakshit checkout par one-time payment kar sakte hain (Basic ₹79, Complete Bundle ₹149). Koi extra hidden charge nahi hai. Payment verification ke baad aap apna private PDF seedhe surakshit button se download kar sakte hain — har download server par verify hota hai. Refund niyam ke liye /refund page dekhein.',
      },
      {
        question: 'Basic (₹79) aur Complete Bundle (₹149) mein kya antar hai?',
        answer:
          'Basic (₹79) mein 47 page ka printable planner milta hai — 30 din plan, Revision tracker (1-7-30 din), 20 mock record, galti diary aur last-7-day plan. Complete Bundle (₹149) mein 97 page ka planner (Basic sab + 60/90 din plan, PYQ tracker, 40 mock record, last-15-day plan aur exam-day checklist) aur 30 page ki alag CDP One-Liner Sheet PDF shamil hai.',
      },
    ],
  },

  // PYQ Bundle abhi launch nahi hua hai — route live nahi hai, isliye noindex
  // stub jo Test Pass ki taraf ishara karta hai (koi ₹99 sale copy nahi).
  'pyq-bundle': {
    title: 'PYQ Bundle — Abhi Uplabdh Nahi | OMRWallah',
    description:
      `PYQ Bundle abhi launch nahi hua hai. Full PYQ/CBT access ke liye Test Pass (Teaching ${testPassPriceTextLabel('teaching')} / All Govt ${testPassPriceTextLabel('all-govt')}, 6 months) dekhein; jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai.`,
    canonicalPath: '/test-pass',
    noindex: true,
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Test Pass', path: '/test-pass' },
    ],
  },

  'test-pass': {
    title: `OMRWallah Test Pass — Teaching (${testPassPriceLabel('teaching')}) & All Govt Exam Pass (${testPassPriceLabel('all-govt')})`,
    description:
      `6 months ke liye Teaching Pass (${testPassPriceTextLabel('teaching')}) ya All Govt Exam Pass (${testPassPriceTextLabel('all-govt')}). Catalog me live covered papers ka PYQ PDF + OMR mode + CBT mode. Jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai.`,
    canonicalPath: '/test-pass',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Test Pass', path: '/test-pass' },
    ],
    faqs: [
      {
        question: `Teaching Pass (${testPassPriceTextLabel('teaching')}) aur All Govt Exam Pass (${testPassPriceTextLabel('all-govt')}) mein kya antar hai?`,
        answer:
          `Teaching Pass (${testPassPriceTextLabel('teaching')} / 6 months) mein teaching-category exams ke catalog me live papers (PYQ PDF + OMR + CBT) khulte hain. All Govt Exam Pass (${testPassPriceTextLabel('all-govt')} / 6 months) mein Teaching ke saath baaki sabhi exam categories ke live papers shamil hain. Jin exams ke papers abhi live nahi hain, wo abhi shamil nahi hain — exam-wise demo/locked counts Test Pass page ki availability table me dekhein; validity ke dauran papers add hone par wo shamil ho jayenge.`,
      },
      {
        question: 'Kya har exam mein free demo paper milega?',
        answer:
          'Jahan PYQ aur CBT dono live hain, wahan 1 OMR demo + 1 CBT demo free registration ke baad bina payment ke milta hai. Jahan sirf ek mode live hai, wahan sirf usi mode ka demo milta hai. Jin exams ke papers abhi live nahi hain, unme abhi demo paper bhi uplabdh nahi hai.',
      },
      {
        question: 'Pass ki validity ke dauran naye papers add honge to kya extra pay karna hoga?',
        answer:
          'Nahi. Aapka pass category aur expiry date ke hisaab se chalta hai. 6 mahine ki validity ke dauran aapki category mein jo bhi naye papers add honge, woh apne aap include ho jayenge.',
      },
      {
        question: 'Kya yeh subscription hai ya auto-renew hota hai?',
        answer:
          'Nahi. Dono passes one-time payment hain aur 6 calendar months tak valid rehte hain. Koi auto-renewal ya recurring debit nahi hota.',
      },
      {
        question: 'Agar maine guest ke roop mein kharida tha to pass wapas kaise check karoon?',
        answer:
          'Neeche diye gaye "Already bought? Recover Pass" form mein apna Razorpay Order ID (order_...) aur Payment ID (pay_...) dalein. Server Razorpay aur order record se verify karke aapka pass active dikha dega. Signed-in buyers seedhe apna active pass check kar sakte hain.',
      },
      {
        question: 'Kya blank OMR sheet generator, local PDF practice aur exam guides free rahenge?',
        answer:
          'Haan, bilkul. OMR Sheet Creator, Printable Blank OMR PDFs, Local PDF Practice aur sabhi static exam guides 100% free hain. Test Pass sirf paid PYQ/CBT papers ke full access ke liye hai.',
      },
    ],
  },

  'free-kit': {
    title: 'OMRWallah Free Exam Kit — Planner, CDP Sheet & Must Know Topics PDF',
    description:
      'CTET, UPTET, REET aur MP Police ke liye muft exam kit. 5 printable A4 PDFs: study planner sample, CDP mini sheet, must know topics list aur practice links.',
    canonicalPath: '/free-kit',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Free Exam Kit', path: '/free-kit' },
    ],
    faqs: [
      {
        question: 'Kya OMRWallah Free Exam Kit sach mein 100% muft hai?',
        answer:
          'Haan, yeh poori Exam Kit bilkul muft hai. Isme shamil sabhi 5 PDFs (Start Yahan Se, Exam Planner Sample, CDP Mini Sheet, Must Know Topics aur Practice Links) ko bina kisi signup, login ya fee ke download aur print kiya ja sakta hai.',
      },
      {
        question: 'In PDFs ko kaise print karein taaki layout sahi aaye?',
        answer:
          'Sabhi PDFs standard A4 paper (210mm × 297mm) ke hisaab se calibrated hain. Printer settings mein "Actual Size" (100% scale) aur Black-and-White (Grayscale) mode chunein taaki text aur tables bilkul saaf print hon.',
      },
      {
        question: 'Yeh Free Exam Kit kin exams ke liye banayi gayi hai?',
        answer:
          'Yeh kit mukhya roop se CTET, UPTET, REET aur MP Police aspirants ke liye taiyar ki gayi hai. Iske study rules, revision tracker aur topic checklists anya competitive exams ke revision mein bhi kaafi madadgar hain.',
      },
      {
        question: 'Kya is muft kit ke baad paid planner lena zaroori hai?',
        answer:
          'Bilkul nahi. Pehle is muft kit ke 5 PDFs download karein aur 7 din ka tareeka follow karke dekhein. Agar yeh naksha aapki padhai mein madad kare, tabhi poore 30/60/90 din ke planner ke baare mein sochein.',
      },
      {
        question: 'Mobile par bina print kiye kaise istemaal karein?',
        answer:
          'Agar turant print nahi nikalwa sakte, toh mobile ya tablet par PDF khol kar apni diary ya notebook mein wahi columns (7 din plan, 1-7-30 dohraai, galti diary) haath se bana lein. Sadhan se zyada roz ki aadat kaam aati hai.',
      },
    ],
  },

  'online-omr-sheet': {
    title: 'Online OMR Sheet Practice & Simulator | OMRWallah',
    description:
      'Practice on an interactive online OMR sheet from mobile, tablet, or desktop with a live countdown timer, custom answer key grading, and instant scorecards.',
    canonicalPath: '/online-omr-sheet',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Online OMR Sheet', path: '/online-omr-sheet' },
    ],
    faqs: [
      {
        question: 'Can I practice filling an OMR sheet directly on my mobile or laptop?',
        answer:
          'Yes, our interactive Online OMR Sheet allows you to tap or click bubbles with realistic darkening animations, a countdown timer, and negative marking tracking.',
      },
      {
        question: 'Does the online sheet calculate negative marking automatically?',
        answer:
          'Yes, it provides instant automated evaluation with +4 for correct and -1 for wrong answers (or custom marking schemes), along with accuracy percentages and subject breakdowns.',
      },
      {
        question: 'Can I upload a custom answer key to evaluate my test?',
        answer:
          'Yes! You can paste or input your official answer key, and the system compares your marked bubbles instantly upon completion.',
      },
      {
        question: 'Is my test progress saved if I accidentally close the tab?',
        answer:
          'Your selected exam preset, custom answer key, and submitted scorecards are saved in browser localStorage, while active marked bubbles stay in session memory until you submit or clear the test.',
      },
    ],
  },

  'omr-sheet-for-coaching': {
    title: 'OMR Sheets for Coaching Institutes | Branded Test Series Templates - OMRWallah',
    description:
      'Professional OMR answer sheet generation for coaching institutes and academies. Add institute logos, roll number matrices, Section A/B optional patterns, and bulk PDF export.',
    canonicalPath: '/omr-sheet-for-coaching',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR for Coaching', path: '/omr-sheet-for-coaching' },
    ],
    faqs: [
      {
        question: 'Can coaching institutes add their custom institute logo to the OMR sheet?',
        answer:
          'Yes, OMRWallah allows coaching centers to add institute names, branch details, test series codes, and custom header notes to give mock tests a branded, professional look.',
      },
      {
        question: 'Does it support Section A and Section B optional question patterns for NEET/JEE?',
        answer:
          'Yes, our generator supports multi-section structures with custom question numbering, starting offsets, and section labels.',
      },
      {
        question: 'Can we print these OMR sheets on regular Xerox or laser printers?',
        answer:
          'Yes! Our sheets are mathematically formatted for standard A4 paper, allowing coaching centers to print test batches using standard office printers without expensive specialized OMR paper.',
      },
      {
        question: 'How does OMRWallah help coaching centers run mock test series?',
        answer:
          'Our platform pairs print-calibrated A4 vector test sheets with an interactive timed digital OMR practice mode and automated answer-key scorecard evaluation so students can practice both offline and online.',
      },
    ],
  },

  'omr-sheet-for-schools': {
    title: 'OMR Sheets for Schools & Teachers | Classroom Unit Test Templates - OMRWallah',
    description:
      'Fast and easy OMR answer sheet generator for school educators. Create 20 to 50 question unit tests, print 2 sheets per A4 page, and assign timed digital OMR practice.',
    canonicalPath: '/omr-sheet-for-schools',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR for Schools', path: '/omr-sheet-for-schools' },
    ],
    faqs: [
      {
        question: 'How can school teachers use OMRWallah for classroom tests?',
        answer:
          'Teachers can generate 20 to 50 question unit test sheets with the school name, class/section fields, student admission numbers, and exam date, and print them on standard office printers in minutes.',
      },
      {
        question: 'Can teachers print 2 mini OMR sheets on one A4 paper?',
        answer:
          'Yes, our 2-sheets-per-page option is popular among schools for daily quizzes and chapter reviews because it cuts printing and paper costs in half.',
      },
      {
        question: 'Is OMRWallah suitable for CBSE and State Board mock exams?',
        answer:
          'Yes, you can format multiple-choice question sheets matching CBSE Class 10 and 12 term assessment structures as well as Olympiad formats.',
      },
      {
        question: 'How can teachers evaluate OMRWallah sheets without special hardware?',
        answer:
          'Teachers can print a punched answer-key overlay on standard A4 paper for fast classroom checking, or assign digital OMR practice sessions that grade automatically against your answer key.',
      },
    ],
  },

  'omr-practice': {
    title: 'Online OMR Practice & Speed Training | Timed Exam Bubbling Drills - OMRWallah',
    description:
      'Boost exam bubbling speed and eliminate misaligned bubble marks. Practice timed OMR answer filling with realistic countdowns and negative marking calculation.',
    canonicalPath: '/practice',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'OMR Practice Drills', path: '/omr-practice' },
    ],
    faqs: [
      {
        question: 'Why should I practice bubbling on an OMR sheet before the actual exam?',
        answer:
          'In exams like NEET, UPSC, and State PSCs, bubbling takes 25 to 35 minutes of your total exam time. Incomplete darkening, row misalignment errors, or slow motor speed often cost candidates 10 to 30 marks. Regular timed practice builds physical muscle memory.',
      },
      {
        question: 'Can I practice online or should I practice on physical paper?',
        answer:
          'Both! OMRWallah allows you to download printable A4 PDFs to practice with an actual ballpoint pen, or use our digital practice mode with countdown timers and automated negative marking calculations on your phone or laptop.',
      },
      {
        question: 'What is the "Solve 20, Bubble 20" batching strategy?',
        answer:
          'Instead of bubbling after every single question (which breaks solving flow) or saving all bubbling for the last 10 minutes (which causes panic and catastrophic row misalignment), top scorers solve a batch of 15-20 questions in their booklet and then bubble that entire batch methodically.',
      },
      {
        question: 'How does OMRWallah calculate negative marking during practice?',
        answer:
          'Our practice engine allows you to configure marking schemes (e.g. +4 for correct, -1 for incorrect, 0 for unattempted) and provides an itemized score breakdown instantly.',
      },
    ],
  },

  // ================= Competitive Exam Guides =================
  'omr-exams': {
    title: 'Competitive Exam OMR Practice Sheets Hub | NEET, JEE, SSC, CUET - OMRWallah',
    description:
      'Download free mock practice OMR sheets and exam pattern guides for major competitive exams in India including NEET UG, JEE Main, SSC CGL, CUET, and CTET.',
    canonicalPath: '/omr-exams',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Competitive Exam Guides', path: '/omr-exams' },
    ],
  },

  'neet-omr-sheet': {
    title: 'NEET OMR Sheet 180 Questions PDF & Mock Practice Guide - OMRWallah',
    description:
      'Download 180-question NEET UG mock practice OMR sheets aligned with Physics (45), Chemistry (45), and Biology (90) in 180 minutes (+4/-1). Includes legacy 200Q formats.',
    canonicalPath: '/neet-omr-sheet',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Competitive Exam Guides', path: '/omr-exams' },
      { name: 'NEET OMR Guide', path: '/neet-omr-sheet' },
    ],
    faqs: [
      {
        question: 'What is the structure of the NEET UG OMR sheet?',
        answer:
          'Under the current NTA NEET UG pattern (2025 onwards), the exam contains 180 compulsory multiple-choice questions for 720 marks in 180 minutes (3 hours) — Physics (45), Chemistry (45), and Biology (90: Botany and Zoology), with +4 for correct answers, -1 for wrong answers, and no optional Section B.',
      },
      {
        question: 'Which pen should be used for NEET OMR bubbling?',
        answer:
          'A blue or black ballpoint pen with a medium tip (0.7mm to 1.0mm) is standard for OMR exams. Never use gel pens, ink pens, sketch pens, or pencils because liquid ink bleeds through paper fibers and light pencil marks can fall below optical scanner thresholds.',
      },
      {
        question: 'How much time should I reserve for bubbling in NEET?',
        answer:
          'Experienced educators recommend allocating 20 to 25 minutes across the 3-hour exam for bubbling, using a subject-batch strategy (such as solving and bubbling Biology first, then Chemistry, then Physics, or every 20–30 questions) rather than leaving all 180 bubbles for the last 15 minutes.',
      },
      {
        question: 'What happens if I darken two bubbles for the same question in NEET?',
        answer:
          'Marking more than one bubble in a single question row is treated as an incorrect response by optical evaluation scanners and attracts a -1 negative mark. Never use whitener fluid, blades, or erasers on an OMR sheet, as damaged paper can jam scanners or invalidate the response.',
      },
      {
        question: 'How is the NEET UG final score calculated with +4/-1 marking?',
        answer:
          'Your NEET UG raw score equals (Number of Correct Answers × 4) minus (Number of Incorrect Answers × 1). Unattempted questions carry 0 marks. For example, 155 correct, 15 incorrect, and 10 unattempted questions yields (155 × 4) - 15 = 605 out of 720 marks.',
      },
      {
        question: 'Are 200-question NEET OMR sheets still relevant for practice?',
        answer:
          'NTA removed the optional Section B (200-question) layout starting with NEET UG 2025 and restored 180 compulsory questions in 180 minutes. However, legacy 200-question blank OMR PDFs remain available on OMRWallah for students solving 2021–2024 previous-year question papers and older coaching test series.',
      },
      {
        question: 'How should I print the 180-question NEET OMR PDF at home?',
        answer:
          'Print on standard white A4 paper (210mm × 297mm, 75–80 GSM) using monochrome black-and-white settings and select "Actual Size" (100% scale) in your print dialog. Avoid "Fit to Page" scaling so the 4-corner optical registration marks and bubble rows remain crisp and accurately aligned.',
      },
      {
        question: 'Is this an official NTA NEET OMR sheet?',
        answer:
          'No. This is an independent educational practice sheet created by OMRWallah for student mock preparation and self-assessment. We have no affiliation with the National Testing Agency (NTA).',
      },
    ],
  },

  'jee-omr-sheet': {
    title: 'JEE Main OMR Practice Sheet PDF & Offline Mock Guide - OMRWallah',
    description:
      'Download JEE Main offline mock OMR answer sheets for Physics, Chemistry, and Math coaching tests. Covers the official 75-question compulsory CBT pattern and offline stamina drills.',
    canonicalPath: '/jee-omr-sheet',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Competitive Exam Guides', path: '/omr-exams' },
      { name: 'JEE OMR Guide', path: '/jee-omr-sheet' },
    ],
    faqs: [
      {
        question: 'Is JEE Main conducted on paper OMR or online CBT?',
        answer:
          'JEE Main is officially conducted in Computer Based Test (CBT) mode. However, most leading coaching institutes (such as in Kota, Hyderabad, and Delhi) administer regular offline paper-based mock tests with OMR answer sheets to build problem-solving stamina and evaluate students in physical exam environments.',
      },
      {
        question: 'What is the official question format for JEE Main Paper 1?',
        answer:
          'Under the current NTA JEE Main Paper 1 (B.E./B.Tech) pattern (2025 onwards), there are 75 compulsory questions (300 marks, 3 hours, CBT mode): 25 each in Physics, Chemistry, and Mathematics (20 MCQs + 5 compulsory numerical value questions, with optional Section B choices removed).',
      },
      {
        question: 'Is there negative marking in JEE Main numerical value questions?',
        answer:
          'Yes. In JEE Main Paper 1, both Section A (20 single-choice MCQs) and Section B (5 compulsory numerical value questions) carry +4 marks for a correct answer, -1 mark for an incorrect answer, and 0 marks for unattempted questions.',
      },
      {
        question: 'Why do coaching institutes still use 75-question and legacy 90-question JEE OMR sheets?',
        answer:
          'Offline classroom weekly tests and All India Test Series (AITS) batches rely on printed A4 OMR sheets because running simultaneous computer labs for thousands of students is costly. Physical OMR tests also eliminate screen glare while training students to manage 3-hour rough work discipline.',
      },
      {
        question: 'How should I practice numerical value questions on a paper OMR sheet?',
        answer:
          'For Section A (Q1–20 per subject), darken the A/B/C/D option bubbles as usual. For the 5 compulsory numerical questions per subject, record your rounded integer answer in the designated response margin or customize a 75-question test sheet with clear Physics, Chemistry, and Mathematics blocks in our OMR Creator.',
      },
      {
        question: 'How should I divide 180 minutes across Physics, Chemistry, and Mathematics in JEE Main?',
        answer:
          'Many high-percentile candidates allocate 35–40 minutes to Chemistry first to build early momentum, 55–60 minutes to Physics, and 70–75 minutes to Mathematics, keeping 10–15 minutes at the end to verify calculation-heavy numericals and skipped questions.',
      },
      {
        question: 'Can I also use OMRWallah sheets for JEE Advanced or BITSAT offline practice?',
        answer:
          'Yes. You can configure custom question counts (from 5 to 200 questions), section headings, and 4-option or 5-option bubble grids inside our OMR Sheet Creator to match coaching part-tests, full-syllabus JEE Main mocks, or single-choice sections of engineering entrance exams.',
      },
      {
        question: 'How does OMRWallah help JEE aspirants?',
        answer:
          'OMRWallah enables students and coaching centers to download customized 75-question (or legacy 90-question) offline practice sheets formatted for Physics, Chemistry, and Math with +4 / -1 negative marking indicators, plus run timed digital practice sessions with instant scorecards.',
      },
    ],
  },

  'ssc-omr-sheet': {
    title: 'SSC 100-Question OMR Practice Sheet PDF Download - OMRWallah',
    description:
      'Download 100-question OMR answer sheets for SSC CGL, CHSL, MTS, and State PSC tier exams. 4-column balanced A4 printable layout.',
    canonicalPath: '/ssc-omr-sheet',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Competitive Exam Guides', path: '/omr-exams' },
      { name: 'SSC 100Q OMR Guide', path: '/ssc-omr-sheet' },
    ],
    faqs: [
      {
        question: 'What is the standard 100-question format used for SSC and State PSC practice?',
        answer:
          'A 100-question layout is typically arranged in 4 clean columns of 25 questions each (Q1–25, Q26–50, Q51–75, Q76–100), aligning directly with the four 25-question sections of SSC CGL and CHSL Tier-1: General Intelligence & Reasoning, General Awareness, Quantitative Aptitude, and English Comprehension.',
      },
      {
        question: 'Are SSC CGL and CHSL conducted online or on paper OMR sheets?',
        answer:
          'Official SSC CGL, CHSL, CPO, and MTS exams are conducted in online Computer-Based Examination (CBE) mode. However, State Civil Services (UPPSC, BPSC, MPPSC, RPSC, HPSC), police constable/SI recruitment exams, and thousands of offline coaching test series across India use physical 100-question and 150-question paper OMR sheets.',
      },
      {
        question: 'What is the marking scheme for SSC CGL Tier-1 vs State PSC Prelims?',
        answer:
          'SSC CGL and CHSL Tier-1 award +2 marks for each correct answer and deduct -0.50 marks (one-fourth negative marking) for each wrong answer across 100 MCQs (200 marks in 60 minutes). State PSC exams vary by commission — for example, UPSC/UPPSC/BPSC typically use 1/3rd negative marking, while MPPSC Prelims carries no negative marking.',
      },
      {
        question: 'Can I download the 100-question practice sheet in A4 PDF without login?',
        answer:
          'Yes, OMRWallah provides a free, instant 100-question black-and-white A4 vector PDF format ready to download and print on any home, office, or Xerox printer with zero watermarks or signup.',
      },
      {
        question: 'How do I complete 100 questions in 60 minutes without bubbling errors?',
        answer:
          'Keep your speed high by solving General Awareness and English first (together taking 16–20 minutes for 50 questions), followed by Reasoning (16–18 minutes) and Quantitative Aptitude (22–25 minutes). In offline 100Q OMR mocks, bubble each 25-question column right after completing that subject so you never lose track of rows.',
      },
      {
        question: 'Can I create a 5-option (A–E) OMR sheet for State PSC or RPSC exams?',
        answer:
          'Yes. Commissions like RPSC and certain State PSC exams include a mandatory 5th option (Option E for unattempted questions). You can switch from 4 options (A–D) to 5 options (A–E) in one click inside the OMRWallah Creator.',
      },
      {
        question: 'What printer settings keep 100-question OMR sheets crisp for scanning?',
        answer:
          'Always print on standard 70–80 GSM white A4 paper at "Actual Size" (100% scale) in black-and-white mode. Avoid shrinking or "Fit to Page" so the 4-column spacing, roll number grid, and corner alignment markers remain accurate.',
      },
      {
        question: 'Is OMRWallah associated with the Staff Selection Commission (SSC)?',
        answer:
          'No. OMRWallah is an independent educational tool for student preparation and has no affiliation with SSC, UPSC, State PSCs, or government recruitment boards.',
      },
    ],
  },

  'cuet-omr-sheet': {
    title: 'CUET 50-Question OMR Practice Sheet PDF & Mock Guide - OMRWallah',
    description:
      'Download 50-question offline mock OMR answer sheets for CUET UG Languages, Domain Subjects, and General Aptitude Test (official NTA pattern: 50 compulsory questions, 60 minutes, CBT).',
    canonicalPath: '/cuet-omr-sheet',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Competitive Exam Guides', path: '/omr-exams' },
      { name: 'CUET 50Q Guide', path: '/cuet-omr-sheet' },
    ],
    faqs: [
      {
        question: 'How many questions are in each CUET UG subject paper?',
        answer:
          'Under the current NTA CUET UG pattern (2025 onwards), every Language, Domain Subject, and General Aptitude Test paper has 50 compulsory multiple-choice questions to be completed in 60 minutes (+5 for correct, -1 for wrong), conducted in Computer-Based Test (CBT) mode.',
      },
      {
        question: 'What is the maximum score and marking scheme for CUET UG?',
        answer:
          'Each CUET UG test paper carries 250 maximum marks (50 compulsory questions × 5 marks). Every correct answer earns +5 marks, every incorrect answer deducts -1 mark, and unattempted questions carry 0 marks.',
      },
      {
        question: 'How many subjects can a candidate choose in CUET UG?',
        answer:
          'Candidates can appear for up to 5 subjects across Languages, Class 12 Domain Subjects (such as Physics, Chemistry, Economics, Accountancy, Business Studies, Political Science, or History), and the General Aptitude Test, aligned with their target university eligibility requirements.',
      },
      {
        question: 'Is CUET UG held on paper OMR or online CBT?',
        answer:
          'Starting from 2025, NTA conducts CUET UG exclusively in online Computer-Based Test (CBT) mode with a uniform 60-minute duration per paper. Printable 50-question OMR sheets remain widely used by CBSE schools and coaching institutes for Class 12 chapter drills and offline full-syllabus mock exams.',
      },
      {
        question: 'Can I generate a 50-question OMR sheet for CUET offline mock practice?',
        answer:
          'Yes, OMRWallah provides both an instant downloadable 50-question black-and-white A4 PDF and a customizable double-column 50-question template in our OMR Creator where teachers can add school names, subject titles, and roll number grids.',
      },
      {
        question: 'How should I pace 50 questions in 60 minutes during a CUET mock test?',
        answer:
          'With 60 minutes for 50 questions, you average 72 seconds per question. Finish direct NCERT factual questions in the first 25–30 minutes (around 30–35 questions), spend the next 20 minutes on numerical, case-study, or reading comprehension items, and reserve the final 10 minutes to verify marked rows and review flagged questions.',
      },
      {
        question: 'Can schools print two 50-question CUET practice sheets on a single A4 page?',
        answer:
          'For 25–30 question chapter quizzes, OMRWallah supports 2-up printing (two sheets per A4 page) in the Creator to cut paper costs in half. For full 50-question CUET mocks, a single double-column A4 sheet provides spacious, legible bubbles for quick evaluation.',
      },
      {
        question: 'Is OMRWallah officially affiliated with CUET or NTA?',
        answer:
          'No, OMRWallah is an independent educational tool designed solely for candidate practice, school unit assessments, and self-study.',
      },
    ],
  },

  'ctet-omr-sheet': {
    title: 'CTET OMR Sheet PDF – Paper 1 & 2 Free Download + Practice | OMRWallah',
    description:
      'Free download of unofficial CTET Paper 1 & Paper 2 OMR sheet PDFs (150 Qs, A4 print-ready). Practice online with a 150-minute timer and no signup required.',
    canonicalPath: '/ctet-omr-sheet',
    type: 'website',
    alternates: [
      { hreflang: 'en', href: 'https://omrwallah.in/ctet-omr-sheet' },
      { hreflang: 'hi', href: 'https://omrwallah.in/hindi/ctet-omr-sheet' },
      { hreflang: 'x-default', href: 'https://omrwallah.in/ctet-omr-sheet' },
    ],
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'CTET OMR Sheet', path: '/ctet-omr-sheet' },
    ],
    faqs: [
      {
        question: 'How many questions are on the CTET Paper 1 and Paper 2 OMR sheet?',
        answer:
          'Both CTET Paper 1 (Classes 1–5) and Paper 2 (Classes 6–8) contain 150 multiple-choice questions for 150 marks, to be completed in 2.5 hours (150 minutes) with no negative marking.',
      },
      {
        question: 'What is the difference between CTET Paper 1 and Paper 2 OMR sections?',
        answer:
          'Paper 1 has five parts totaling 150 marks (30 questions each): Part I Child Development & Pedagogy (Q1–30), Part II Mathematics (Q31–60), Part III Environmental Studies (Q61–90), Part IV Language I (Q91–120), and Part V Language II (Q121–150). Paper 2 has four parts totaling 150 marks: Child Development & Pedagogy, Language I, and Language II (30 questions each), plus an elective 60-question section for Mathematics & Science or Social Studies / Social Science.',
      },
      {
        question: 'Which pen should be used to fill a CTET OMR sheet?',
        answer:
          'Use only a blue or black ballpoint pen to darken the circles completely. Avoid gel pens, pencils, whitener fluid, or stray marks on the answer grid.',
      },
      {
        question: 'Are these CTET OMR sheets official CBSE sheets?',
        answer:
          'No. All CTET Paper 1 and Paper 2 OMR sheets on OMRWallah are unofficial educational practice resources created solely for self-study and mock preparation. We are not affiliated with CBSE or CTET.',
      },
    ],
  },

  'hindi/ctet-omr-sheet': {
    title: 'सीटेट ओएमआर शीट PDF डाउनलोड – पेपर 1 व 2 निःशुल्क अभ्यास | OMRWallah',
    description:
      'सीटेट पेपर 1 और पेपर 2 (150 प्रश्न) की निःशुल्क A4 प्रिंट-रेडी ओएमआर शीट PDF बिना साइनअप डाउनलोड करें। आधिकारिक विषय क्रम, हिंदी FAQ और ऑनलाइन मॉक अभ्यास।',
    canonicalPath: '/hindi/ctet-omr-sheet',
    type: 'website',
    lang: 'hi',
    alternates: [
      { hreflang: 'hi', href: 'https://omrwallah.in/hindi/ctet-omr-sheet' },
      { hreflang: 'en', href: 'https://omrwallah.in/ctet-omr-sheet' },
      { hreflang: 'x-default', href: 'https://omrwallah.in/ctet-omr-sheet' },
    ],
    breadcrumbs: [
      { name: 'होम', path: '/' },
      { name: 'CTET OMR Guide (English)', path: '/ctet-omr-sheet' },
      { name: 'सीटेट ओएमआर शीट (हिंदी)', path: '/hindi/ctet-omr-sheet' },
    ],
    faqs: [
      {
        question: 'सीटेट पेपर 1 और पेपर 2 ओएमआर शीट में कुल कितने प्रश्न होते हैं?',
        answer:
          'सीटेट पेपर 1 (कक्षा 1–5) और पेपर 2 (कक्षा 6–8) दोनों में 150 बहुविकल्पीय प्रश्न होते हैं, जिनके कुल 150 अंक होते हैं। परीक्षा की अवधि 2 घंटे 30 मिनट (150 मिनट) होती है और इसमें कोई नेगेटिव मार्किंग नहीं होती।',
      },
      {
        question: 'सीटेट पेपर 1 की ओएमआर शीट में विषयों का सही क्रम क्या होता है?',
        answer:
          'सीटेट पेपर 1 पाँच भागों में विभाजित होता है (प्रत्येक में 30 प्रश्न): भाग I बाल विकास एवं शिक्षाशास्त्र (प्रश्न 1–30), भाग II गणित (प्रश्न 31–60), भाग III पर्यावरण अध्ययन (प्रश्न 61–90), भाग IV भाषा I — अनिवार्य (प्रश्न 91–120), और भाग V भाषा II — अनिवार्य (प्रश्न 121–150)।',
      },
      {
        question: 'सीटेट पेपर 2 की ओएमआर शीट में कौन-कौन से भाग होते हैं?',
        answer:
          'सीटेट पेपर 2 में चार भाग होते हैं (कुल 150 प्रश्न): बाल विकास एवं शिक्षाशास्त्र (30 प्रश्न), भाषा I — अनिवार्य (30 प्रश्न), भाषा II — अनिवार्य (30 प्रश्न), और वैकल्पिक भाग जिसमें गणित एवं विज्ञान (60 प्रश्न) या सामाजिक अध्ययन / सामाजिक विज्ञान (60 प्रश्न) में से किसी एक का चयन किया जाता है।',
      },
      {
        question: 'सीटेट ओएमआर शीट भरने के लिए कौन सा पेन उपयोग करना चाहिए?',
        answer:
          'गोले पूरी तरह गहराने के लिए केवल नीले या काले बॉलपॉइंट पेन का उपयोग करें। जेल पेन, पेंसिल, व्हाइटनर फ्लूइड या उत्तर ग्रिड पर अनावश्यक निशान लगाने से बचें।',
      },
      {
        question: 'क्या ये सीटेट ओएमआर शीट PDF आधिकारिक CBSE शीट हैं?',
        answer:
          'नहीं। OMRWallah पर उपलब्ध सभी सीटेट पेपर 1 और पेपर 2 ओएमआर शीट PDF केवल स्व-अध्ययन और मॉक अभ्यास के लिए अनौपचारिक शैक्षिक संसाधन हैं। हमारा CBSE या CTET से कोई आधिकारिक संबंध नहीं है।',
      },
    ],
  },

  'reet-omr-sheet': {
    title: 'REET OMR Sheet PDF – Level 1 & 2 Free Download + Practice | OMRWallah',
    description:
      'Free REET OMR Sheet PDF download for Level 1 & Level 2 (150 Qs, 150 mins, no negative marking). Practice online with 5-option (A–E) template and 2024 PYQ papers.',
    canonicalPath: '/reet-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-150-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'REET OMR Sheet', path: '/reet-omr-sheet' },
    ],
    faqs: REET_GUIDE_FAQS,
  },

  'uptet-omr-sheet': {
    title: 'UPTET OMR Sheet PDF – Paper 1 & 2 Free Download + Practice | OMRWallah',
    description:
      'Free UPTET OMR Sheet PDF download for Paper 1 & Paper 2 (150 Qs, 150 marks, 150 mins, A–D bubbles). Practice online with no login and solve 2021 PYQ papers.',
    canonicalPath: '/uptet-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-150-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'UPTET OMR Sheet', path: '/uptet-omr-sheet' },
    ],
    faqs: UPTET_GUIDE_FAQS,
  },

  'mptet-varg-2-omr-sheet': {
    title: 'MPTET Varg 2 OMR Sheet PDF – Free Download & Practice | OMRWallah',
    description:
      'Free printable A4 blank OMR sheet PDF for MPTET Varg 2 offline mock practice. Customize question count in OMR Creator or practice bubbling online with no login.',
    canonicalPath: '/mptet-varg-2-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-150-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'MPTET Varg 2 OMR Sheet', path: '/mptet-varg-2-omr-sheet' },
    ],
    faqs: MPTET_VARG2_FAQS,
  },

  'mptet-varg-3-omr-sheet': {
    title: 'MPTET Varg 3 OMR Sheet PDF – Free Printable Practice | OMRWallah',
    description:
      'Free printable blank A4 OMR sheets (25Q, 50Q, 150Q) for MPTET Varg 3 self-study mock practice. Customize layouts in Creator or use the online OMR timer with no signup.',
    canonicalPath: '/mptet-varg-3-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-150-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'MPTET Varg 3 OMR Sheet', path: '/mptet-varg-3-omr-sheet' },
    ],
    faqs: MPTET_VARG3_FAQS,
  },

  'sainik-school-omr-sheet': {
    title: 'Sainik School OMR Sheet PDF – Free Blank Practice Sheets | OMRWallah',
    description:
      'Download unofficial blank A4 OMR sheet PDFs (50, 100, 150 Qs) for Sainik School entrance (AISSEE) mock practice. Customize any question count in the OMR Creator with no login.',
    canonicalPath: '/sainik-school-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-100-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'Sainik School OMR Sheet', path: '/sainik-school-omr-sheet' },
    ],
    faqs: SAINIK_SCHOOL_FAQS,
  },

  'upsc-omr-sheet': {
    title: 'UPSC Prelims OMR Sheet PDF – GS I (100Q) & CSAT (80Q) | OMRWallah',
    description:
      'Free unofficial UPSC Prelims OMR sheet PDF (100 Qs, 4-column A–D, 120 mins) and 80Q CSAT practice template. Black ballpoint pen bubbling tips and timed online practice.',
    canonicalPath: '/upsc-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-100-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'UPSC OMR Sheet', path: '/upsc-omr-sheet' },
    ],
    faqs: UPSC_OMR_FAQS,
  },

  'mppsc-omr-sheet': {
    title: 'MPPSC Prelims OMR Sheet PDF – Free 100Q Practice & Guide | OMRWallah',
    description:
      'Free unofficial 100-question 4-column A–D A4 OMR sheet PDF for MPPSC Prelims Paper I & II mock practice (120 mins). Customize in Creator or practice online without login.',
    canonicalPath: '/mppsc-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-100-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'MPPSC OMR Sheet', path: '/mppsc-omr-sheet' },
    ],
    faqs: MPPSC_OMR_FAQS,
  },

  'navodaya-omr-sheet': {
    title: 'Navodaya (JNVST) OMR Sheet PDF – Free Blank Practice | OMRWallah',
    description:
      'Download unofficial blank A4 OMR sheet PDFs (50Q & 100Q) for Navodaya (JNVST) mock practice. Calm bubbling steps, custom OMR Creator, and no login required.',
    canonicalPath: '/navodaya-omr-sheet',
    type: 'website',
    image: 'https://omrwallah.in/images/omr/omr-sheet-100-questions-preview.png',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Exam Guides', path: '/omr-exams' },
      { name: 'Navodaya OMR Sheet', path: '/navodaya-omr-sheet' },
    ],
    faqs: NAVODAYA_FAQS,
  },

  // ================= Educational Platform Expansion Hubs =================
  'student-tools': {
    title: '14 Free Student Calculators & Study Tools | OMRWallah',
    description:
      'Use 14 free browser-based student tools: negative marking calculator, CGPA to percentage, attendance, age, study timer, Pomodoro, timetable generator, unit converter & scientific calculator.',
    canonicalPath: '/student-tools',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Student Tools', path: '/student-tools' },
    ],
    faqs: [
      {
        question: 'Are all 14 student calculators and study timers free without login?',
        answer:
          'Yes. Every calculator, timer, timetable generator, unit converter, and scientific calculator runs directly in your browser with no login, fees, or database usage.',
      },
      {
        question: 'Does the Study Timer or Pomodoro Timer reset if I reload the page?',
        answer:
          'No. Both timers save their active deadline in browser localStorage so your countdown stays accurate across page reloads on this device.',
      },
      {
        question: 'Can I configure custom negative marking or CGPA formulas?',
        answer:
          'Yes. The Negative Marking Calculator supports NEET/JEE (+4/−1), CUET (+5/−1), SSC (+2/−0.5), UPSC Prelims (+2/−1/3), Railway / RRB (+1/−1/3), Banking (+1/−0.25), CTET (+1/0), or any custom values. The CGPA converter supports CBSE ×9.5, direct scale, engineering −0.75, and custom formulas.',
      },
      {
        question: 'Is my data sent to any server?',
        answer:
          'No. All calculations, timetables, countdowns, and timer states remain strictly local inside your browser.',
      },
    ],
  },

  'kids-games': {
    title: '12 Free Kids Learning Games (Ad-Free, Safe) | OMRWallah',
    description:
      'Play 12 free, ad-free educational games for children covering addition, subtraction, multiplication, division, alphabets, shapes, colours, memory matching, counting, and English spelling.',
    canonicalPath: '/kids-games',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Kids Learning Games', path: '/kids-games' },
    ],
    faqs: [
      {
        question: 'Are OMRWallah Kids Learning Games safe and ad-free?',
        answer:
          'Yes. Every kids game is 100% free, ad-free, and runs locally in your browser with no registration, chat, multiplayer, leaderboards, or behavioural analytics tracking on child-directed pages.',
      },
      {
        question: 'What age group are these 12 learning games made for?',
        answer:
          'The games support Easy, Medium, and Hard difficulty levels suitable for preschool and primary school learners (roughly ages 4 to 10) practicing arithmetic, shapes, colours, alphabets, memory, and spelling.',
      },
      {
        question: 'Can we turn off sound effects?',
        answer:
          'Yes. Use the Sound On/Off button at the top of the game area anytime. That preference is saved locally on your device only.',
      },
      {
        question: 'Do children need an account to play?',
        answer:
          'No. We never ask children for names, emails, or any personal information.',
      },
    ],
  },

  'brain-games': {
    title: '10 Free Educational Brain Games — Unique Sudoku, Puzzles & Logic | OMRWallah',
    description:
      'Practice logic, maths, memory, and reasoning with 10 free brain games: unique-solution 9×9 Sudoku, memory cards, number series, mental maths, word scramble, sliding puzzle, and odd one out.',
    canonicalPath: '/brain-games',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Brain Games', path: '/brain-games' },
    ],
    faqs: [
      {
        question: 'Does every Sudoku puzzle have exactly one unique solution?',
        answer:
          'Yes. Every generated Sudoku puzzle is verified by our backtracking solution counter (strict single-solution verification) so strictly one valid solution exists. Sliding Puzzles are shuffled solely via legal empty-tile moves, ensuring 100% solvability.',
      },
      {
        question: 'Where are my best scores saved?',
        answer:
          'All best scores and play counts are stored privately in your browser localStorage on this device. No account or Firebase database is used.',
      },
      {
        question: 'Is there an optional timer?',
        answer:
          'Yes. Sudoku, Memory Card, and Sliding Puzzle offer optional hideable timers. You can also try the timed Quick Calculation Sprint.',
      },
    ],
  },

  'kids-games/addition': {
    title: 'Addition Adventure for Kids — Free Visual Maths Game | OMRWallah',
    description:
      'Help children learn addition with bright visual object groups, Hindi + English hints, gentle feedback, and no timers or ads. 100% free and privacy-safe.',
    canonicalPath: '/kids-games/addition',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Kids Learning Games', path: '/kids-games' },
      { name: 'Addition Adventure', path: '/kids-games/addition' },
    ],
    faqs: [
      { question: 'Is Addition Adventure free and ad-free?', answer: 'Yes. It is completely free, requires no login, shows no ads, and loads zero analytics trackers.' },
    ],
  },

  'kids-games/multiplication': {
    title: 'Multiplication Challenge for Kids — Equal Groups Game | OMRWallah',
    description:
      'Practice multiplication visually using equal rows and columns of friendly objects. Includes Hindi & English explanations, hints, and self-paced rounds.',
    canonicalPath: '/kids-games/multiplication',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Kids Learning Games', path: '/kids-games' },
      { name: 'Multiplication Challenge', path: '/kids-games/multiplication' },
    ],
    faqs: [
      { question: 'How does the Multiplication game teach tables?', answer: 'Each question draws equal groups visually so children can see multiplication as repeated addition.' },
    ],
  },

  'kids-games/alphabet-matching': {
    title: 'Alphabet Matching Game for Kids (A–Z ↔ a–z) | OMRWallah',
    description:
      'Pair uppercase and lowercase English letters with picture clues and optional device pronunciation. Safe, ad-free, no login required.',
    canonicalPath: '/kids-games/alphabet-matching',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Kids Learning Games', path: '/kids-games' },
      { name: 'Alphabet Matching', path: '/kids-games/alphabet-matching' },
    ],
    faqs: [
      { question: 'Does Alphabet Matching work on touchscreens?', answer: 'Yes. Children simply tap an uppercase letter and then tap its lowercase partner—no tricky dragging needed.' },
    ],
  },

  'kids-games/memory-matching': {
    title: 'Memory Matching Card Game for Kids — Free & Ad-Free | OMRWallah',
    description:
      'Flip cheerful illustrated cards to uncover matching pairs across Easy, Medium, and Hard grids. Zero ads, zero tracking, calm self-paced play.',
    canonicalPath: '/kids-games/memory-matching',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Kids Learning Games', path: '/kids-games' },
      { name: 'Memory Matching', path: '/kids-games/memory-matching' },
    ],
    faqs: [
      { question: 'Are there countdown timers in Kids Memory Matching?', answer: 'No. Children can flip cards calmly at their own pace with a simple moves counter.' },
    ],
  },

  'kids-games/english-spelling': {
    title: 'English Spelling Game for Kids — Picture Clues & Tiles | OMRWallah',
    description:
      'Build everyday English words with clear SVG illustrations, Hindi meanings, selectable letter tiles, and optional local pronunciation.',
    canonicalPath: '/kids-games/english-spelling',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Kids Learning Games', path: '/kids-games' },
      { name: 'English Spelling', path: '/kids-games/english-spelling' },
    ],
    faqs: [
      { question: 'Can kids remove a letter if they make a mistake?', answer: 'Yes. Tap any placed letter to remove it or tap Clear to start the word again.' },
    ],
  },

  'brain-games/sudoku': {
    title: 'Free Online Sudoku 9×9 — Verified Unique Solution | OMRWallah',
    description:
      'Play clean, distraction-free 9×9 Sudoku with mathematically verified unique solutions, pencil notes, undo, hints, conflict highlights, keyboard navigation, and optional timer.',
    canonicalPath: '/brain-games/sudoku',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Brain Games', path: '/brain-games' },
      { name: 'Sudoku 9×9', path: '/brain-games/sudoku' },
    ],
    faqs: [
      { question: 'How do you guarantee unique Sudoku solutions?', answer: 'Every generated board is checked with a backtracking solution counter (strict single-solution verification) so strictly one solution exists.' },
    ],
  },

  'brain-games/memory-card': {
    title: 'Memory Card Challenge — Free Online Pair Matching | OMRWallah',
    description:
      'Match clean geometric symbol pairs across Easy, Medium, and Hard boards with move counting, optional timer, and local best scores.',
    canonicalPath: '/brain-games/memory-card',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Brain Games', path: '/brain-games' },
      { name: 'Memory Card Challenge', path: '/brain-games/memory-card' },
    ],
  },

  'brain-games/number-series': {
    title: 'Number Series Puzzle Game — Competitive Exam Practice | OMRWallah',
    description:
      'Spot arithmetic, geometric, prime, square, cube, and Fibonacci patterns with visual sequence cards and clear rule explanations.',
    canonicalPath: '/brain-games/number-series',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Brain Games', path: '/brain-games' },
      { name: 'Number Series', path: '/brain-games/number-series' },
    ],
  },

  'brain-games/sliding-puzzle': {
    title: 'Sliding Puzzle (3×3 & 4×4) — Guaranteed Solvable | OMRWallah',
    description:
      'Play classic 8-puzzle and 15-puzzle tile games shuffled strictly via legal moves so every single board is guaranteed solvable.',
    canonicalPath: '/brain-games/sliding-puzzle',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Brain Games', path: '/brain-games' },
      { name: 'Sliding Puzzle', path: '/brain-games/sliding-puzzle' },
    ],
  },

  'brain-games/word-scramble': {
    title: 'Word Scramble Puzzle — Interactive Letter Tiles | OMRWallah',
    description:
      'Unscramble study and reasoning vocabulary using clickable letter tiles, shuffle, hints, word meanings, and answer review.',
    canonicalPath: '/brain-games/word-scramble',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Brain Games', path: '/brain-games' },
      { name: 'Word Scramble', path: '/brain-games/word-scramble' },
    ],
  },

  'pdf-tools': {
    title: '7 Free Browser PDF Tools — Merge, Split, Rotate & Convert | OMRWallah',
    description:
      'Edit PDFs privately in your browser with zero uploads: merge PDF, split pages, rotate, reorder, delete pages, image to PDF, and PDF to image. 100% free and watermark-free.',
    canonicalPath: '/pdf-tools',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'PDF Tools', path: '/pdf-tools' },
    ],
    faqs: [
      {
        question: 'Are my PDF files uploaded to any server?',
        answer:
          'No. All 7 PDF tools run 100% locally inside your web browser using JavaScript. Your admit cards, notes, and question papers never leave your device.',
      },
      {
        question: 'What file size and page limits apply?',
        answer:
          'For smooth browser memory safety, each PDF supports up to 25 MB and 200 pages. Splitting into individual files supports up to 40 pages at once, and PDF to Image renders up to 25 selected pages per batch.',
      },
      {
        question: 'Can I merge or edit password-protected PDFs?',
        answer:
          'Encrypted or password-protected PDFs cannot be modified automatically. Unlock the PDF first using its password before loading it here.',
      },
      {
        question: 'Are these PDF tools completely free with no watermarks?',
        answer:
          'Yes. Every PDF tool on OMRWallah is 100% free, requires no login, and never adds watermarks to your downloaded files.',
      },
    ],
  },

  'image-tools': {
    title: '8 Free Exam Photo, Signature & Image Tools (Local) | OMRWallah',
    description:
      'Resize exam photos, clean signatures, compress images to target KB, crop aspect ratios, convert JPG/PNG/WebP, and calculate print DPI dimensions locally in your browser.',
    canonicalPath: '/image-tools',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Image Tools', path: '/image-tools' },
    ],
    faqs: [
      {
        question: 'Are my exam photos and signatures uploaded to a server?',
        answer:
          'No. Every image tool processes files directly inside your browser using HTML5 Canvas. Your personal photos and signatures stay strictly on your device.',
      },
      {
        question: 'Why are the exam photo and signature dimensions editable?',
        answer:
          'Official exam notifications change pixel dimensions, DPI, and KB limits across years and exam boards. Starting templates here are editable guidelines only — always verify the exact requirement from your latest official notification.',
      },
      {
        question: 'Why might compression not reach my exact target KB?',
        answer:
          'Lossless PNG files ignore quality sliders, and very large pixel dimensions have a minimum compressed size. Switching to JPG or WebP and reducing pixel width/height helps hit tighter KB caps.',
      },
      {
        question: 'Do these image tools add watermarks or require sign-in?',
        answer:
          'No. All 8 image tools are 100% free, unlimited, watermark-free, and require no login.',
      },
    ],
  },

  'teacher-tools': {
    title: '7 Free Teacher Tools — Printable Worksheets & MCQ Papers | OMRWallah',
    description:
      'Generate printable A4 classroom worksheets, maths problem sets, MCQ question papers, answer keys, class marks statistics, question numbering sheets, and blank ruled/grid answer sheets.',
    canonicalPath: '/teacher-tools',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Teacher Tools', path: '/teacher-tools' },
    ],
    faqs: [
      {
        question: 'Are generated worksheets and MCQ papers free to print and share?',
        answer:
          'Yes. All worksheets, answer keys, and blank answer sheets are generated cleanly in A4 PDF format directly in your browser with zero login or subscription.',
      },
      {
        question: 'Does the teacher marks calculator store student names or scores online?',
        answer:
          'No. Everything you enter stays purely inside your current browser session and is never uploaded to Firebase or any server.',
      },
      {
        question: 'Can I include an answer key with auto-generated maths worksheets and MCQ papers?',
        answer:
          'Yes. Toggle "Include Answer Key page" to append a clean answer key automatically at the end of your A4 PDF download.',
      },
      {
        question: 'What blank answer sheet layouts are supported?',
        answer:
          'Choose ruled lines (with optional margin line), square graph grid, or dot-matrix layout with adjustable spacing before downloading the A4 PDF.',
      },
    ],
  },

  'daily-learning': {
    title: 'Daily Learning Hub — Maths, Reasoning, Word of the Day & GK | OMRWallah',
    description:
      'Practice 6 bite-sized daily learning activities: maths challenge, logical reasoning quiz, word of the day, vocabulary drill, static curriculum GK quiz, and daily brain puzzle.',
    canonicalPath: '/daily-learning',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Daily Learning', path: '/daily-learning' },
    ],
    faqs: [
      {
        question: 'How are daily challenges selected?',
        answer:
          'Every feature selects a consistent daily set automatically from our curated static practice bank based on your device date — no external API or internet refresh needed.',
      },
      {
        question: 'Is my daily progress saved?',
        answer:
          'Yes. Completed daily sets are saved locally inside your browser so you can review past scores and answers without creating an account.',
      },
      {
        question: 'Does the General Knowledge quiz claim live breaking news?',
        answer:
          'No. The GK quiz covers timeless curriculum topics across science, civics, geography, and literature so answers stay accurate offline.',
      },
      {
        question: 'Are all 6 daily learning activities free?',
        answer:
          'Yes. Every daily quiz, word of the day, vocabulary drill, and puzzle is 100% free on OMRWallah.',
      },
    ],
  },

  'free-resources': {
    title: 'Free Educational Resources — Printable PDFs, Tables & Planners | OMRWallah',
    description:
      'Search and download free printable OMR sheets, multiplication tables 1–20, weekly study planners, blank answer sheets, maths worksheets, and exam preparation guides.',
    canonicalPath: '/free-resources',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Free Resources', path: '/free-resources' },
    ],
    faqs: [
      {
        question: 'Are all printable resources on OMRWallah free to download?',
        answer:
          'Yes. Every printable OMR sheet, multiplication table chart, blank answer sheet, and weekly study planner is 100% free with no login required.',
      },
      {
        question: 'What is the difference between Official Pattern and Unofficial Practice labels?',
        answer:
          '"Official Pattern" sheets reflect published exam section structures for practice purposes. "Unofficial Practice" materials are study aids prepared independently — OMRWallah is not affiliated with NTA, CBSE, SSC, or any government body.',
      },
      {
        question: 'What paper size should I use when printing these PDFs?',
        answer:
          'All PDFs are formatted for standard A4 paper (210 × 297 mm). Select "100% / Actual Size" in your printer settings rather than "Fit to Page" so bubble grids stay accurately aligned.',
      },
      {
        question: 'Can teachers share these worksheets in classrooms?',
        answer:
          'Yes. Teachers, schools, and parents may freely print and distribute these educational resources for non-commercial learning and classroom practice.',
      },
    ],
  },

  // ================= Legal & Trust Pages =================
  about: {
    title: 'About Us | OMRWallah — Online OMR Sheet Creator & Practice Platform',
    description:
      'Learn about OMRWallah (omrwallah.in), our free browser-based A4 OMR sheet creator, printable exam templates, and timed online practice simulator.',
    canonicalPath: '/about',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About Us', path: '/about' },
    ],
  },

  contact: {
    title: 'Contact Us & Support | OMRWallah — Technical Help, Feedback & Inquiries',
    description:
      'Get in touch with the OMRWallah support team at omrwallah@gmail.com for help with OMR sheet generation, A4 PDF printing, online practice evaluation, or privacy inquiries.',
    canonicalPath: '/contact',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact Us', path: '/contact' },
    ],
  },

  'privacy-policy': {
    title: 'Privacy Policy & Cookie Disclosure | OMRWallah (omrwallah.in)',
    description:
      'Read the OMRWallah Privacy Policy covering browser localStorage, Firebase authentication, privacy-safe analytics, and user data controls.',
    canonicalPath: '/privacy-policy',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy-policy' },
    ],
  },

  'delete-account': {
    title: 'Delete Your Account & Data | OMRWallah (omrwallah.in)',
    description:
      'Request deletion of your OMRWallah account and associated data by email. What is deleted, what payment records are kept, and how long it takes.',
    canonicalPath: '/delete-account',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Delete Account', path: '/delete-account' },
    ],
  },

  terms: {
    title: 'Terms & Conditions of Use | OMRWallah (omrwallah.in)',
    description:
      'Review the Terms and Conditions for using OMRWallah’s online OMR sheet creator, printable A4 templates, and timed digital practice simulator.',
    canonicalPath: '/terms',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms & Conditions', path: '/terms' },
    ],
  },

  'terms-and-conditions': {
    title: 'Terms & Conditions of Use | OMRWallah (omrwallah.in)',
    description:
      'Review the Terms and Conditions for using OMRWallah’s online OMR sheet creator, printable A4 templates, and timed digital practice simulator.',
    canonicalPath: '/terms',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms & Conditions', path: '/terms' },
    ],
  },

  'copyright-policy': {
    title: 'Copyright & Content Removal Policy | OMRWallah (omrwallah.in)',
    description:
      'Read OMRWallah’s Copyright and Content Removal Policy, independent educational platform disclaimer, official-source linking policy, and grievance takedown procedure.',
    canonicalPath: '/copyright-policy',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Copyright & Content Removal Policy', path: '/copyright-policy' },
    ],
  },

  refund: {
    title: 'Refund & Cancellation Policy | OMRWallah (omrwallah.in)',
    description:
      'Read OMRWallah’s Refund & Cancellation Policy for the Exam Planner digital PDF (Basic ₹79, Complete ₹149), eligibility rules, 7-day request window, and 5–7 working day refund timeline.',
    canonicalPath: '/refund',
    type: 'website',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Refund & Cancellation Policy', path: '/refund' },
    ],
  },
};

/**
 * Returns SEO configuration for a given route.
 * Private and authenticated routes are automatically configured with noindex: true.
 */
export function getRouteSEO(route: string): SEOProps {
  if (SEO_CONFIG[route]) {
    return SEO_CONFIG[route];
  }

  // Individual Blog Article routes (/blog/<slug>)
  if (route.startsWith('blog/')) {
    const slug = route.slice('blog/'.length);
    const article = BLOG_ARTICLES.find((a) => a.slug === slug);
    if (article) {
      const isoDate = parseBlogDateToIso(article.date);
      return {
        title: `${article.title} | OMRWallah`,
        description: article.excerpt,
        canonicalPath: `/blog/${article.slug}`,
        type: 'article',
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Knowledge Hub', path: '/blog' },
          { name: article.title, path: `/blog/${article.slug}` },
        ],
        article: {
          publishedTime: isoDate,
          modifiedTime: isoDate,
          author: 'OMRWallah Editorial Team',
          category: article.category,
        },
      };
    }
  }

  // Phase 2 PYQ Library, Exam Hubs, Paper Details & Practice routes
  if (route === 'pyq/local-practice') {
    return {
      title: 'Practice With Your Own Local PDF (Private Browser-Only Mode) | OMRWallah',
      description:
        'Open your own question paper PDF locally in your browser alongside a timed Digital OMR sheet. Files stay 100% on your device and are never uploaded.',
      canonicalPath: '/pyq',
      noindex: true,
      type: 'website',
    };
  }

  if (route.startsWith('pyq/')) {
    const parts = route.split('/').filter(Boolean); // ['pyq', examSlug, paperSlug?, 'practice'?]
    const examSlug = parts[1] || '';
    const paperSlug = parts[2] || '';
    const isPractice = parts[3] === 'practice';

    if (examSlug && paperSlug) {
      const paper = getPublishedPYQPaperBySlug(examSlug, paperSlug);
      if (isPractice) {
        return {
          title: paper
            ? `Practice: ${paper.title} | OMRWallah`
            : 'OMR PYQ Practice Session | OMRWallah',
          description:
            'Active split-view PDF + Digital OMR practice session on OMRWallah.',
          canonicalPath: `/pyq/${examSlug}/${paperSlug}`,
          noindex: true,
          type: 'website',
        };
      }

      if (paper) {
        return {
          title: paper.seoTitle || `${paper.title} | OMRWallah`,
          description: paper.metaDescription,
          canonicalPath: paper.canonicalPath || `/pyq/${paper.examSlug}/${paper.slug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'PYQ Library', path: '/pyq' },
            { name: paper.examName, path: `/pyq/${paper.examSlug}` },
            { name: paper.title, path: `/pyq/${paper.examSlug}/${paper.slug}` },
          ],
          learningResource: {
            name: paper.title,
            about: paper.examName,
            educationalLevel: paper.examName,
            timeRequiredMinutes: paper.durationMinutes,
            numberOfQuestions: paper.totalQuestions,
            isAccessibleForFree:
              (paper as unknown as { isFreeDemo?: boolean }).isFreeDemo === true,
          },
        };
      }

      const manifestEntry = findManifestRoute('pyq', examSlug, paperSlug);
      if (manifestEntry) {
        const exam = listExams().find((e) => e.slug === examSlug);
        const examName = manifestEntry.examName || exam?.name || humanizeRouteSlug(examSlug);
        const paperTitle = manifestEntry.title || humanizeRouteSlug(paperSlug);
        const isFreeDemo = manifestEntry.isFreeDemo === true;
        const manifestPassLabel =
          getRequiredPassPlanClient({ examSlug }) === 'teaching'
            ? `Teaching Pass ${testPassPriceTextLabel('teaching')} (All Govt Pass ${testPassPriceTextLabel('all-govt')} me bhi shamil)`
            : `All Govt Pass ${testPassPriceTextLabel('all-govt')}`;
        return {
          title: isFreeDemo
            ? `${paperTitle} — Free Demo OMR PYQ Practice | OMRWallah`
            : `${paperTitle} — OMR PYQ Practice | OMRWallah`,
          description: isFreeDemo
            ? `Practice ${paperTitle} (${examName})${manifestFactSuffix(manifestEntry)} free demo online with OMRWallah’s split-view PDF viewer, Digital OMR answer sheet, and instant scorecard. Free registration ke baad uplabdh hai.`
            : `${paperTitle} (${examName})${manifestFactSuffix(manifestEntry)} OMRWallah par uplabdh hai — PDF, Digital OMR aur CBT mode ke saath. Yeh paper ${manifestPassLabel} se khulta hai (6 months); jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai.`,
          canonicalPath: manifestEntry.path || `/pyq/${examSlug}/${paperSlug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'PYQ Library', path: '/pyq' },
            { name: examName, path: `/pyq/${examSlug}` },
            { name: paperTitle, path: manifestEntry.path || `/pyq/${examSlug}/${paperSlug}` },
          ],
          learningResource: {
            name: paperTitle,
            about: examName,
            educationalLevel: examName,
            timeRequiredMinutes: manifestEntry.durationMinutes,
            numberOfQuestions: manifestEntry.totalQuestions,
            isAccessibleForFree: isFreeDemo,
          },
        };
      }

      return {
        title: 'Paper Not Found | OMRWallah PYQ Library',
        description: 'This paper is unavailable or not yet published in the OMRWallah PYQ Library.',
        canonicalPath: '/pyq',
        noindex: true,
        type: 'website',
      };
    }

    if (examSlug) {
      const exam = listExams().find((e) => e.slug === examSlug);
      const publishedForExam = listPublishedPYQPapers({ examSlug });
      const hasPublished = publishedForExam.length > 0 || hasManifestExam('pyq', examSlug);
      if (exam) {
        return {
          title: `${exam.name} PYQ Papers — Digital OMR Practice & PDF | OMRWallah`,
          description: `${examDisplayName(exam)} previous year papers OMRWallah ke split-view PDF viewer, Digital OMR bubble sheet aur instant scorecard ke saath practice karein. Jahan papers live hain, wahan 1 demo paper free registration ke baad free hai; baaki live papers Test Pass se khulte hain.`,
          canonicalPath: `/pyq/${exam.slug}`,
          // Prevent thin/empty exam hubs from being indexed before published papers exist
          noindex: !hasPublished,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'PYQ Library', path: '/pyq' },
            { name: exam.name, path: `/pyq/${exam.slug}` },
          ],
        };
      }

      if (hasPublished) {
        const examName = humanizeRouteSlug(examSlug);
        return {
          title: `${examName} PYQ Papers — Digital OMR Practice & PDF | OMRWallah`,
          description: `${examName} previous year papers OMRWallah ke split-view PDF viewer, Digital OMR bubble sheet aur instant scorecard ke saath practice karein. Jahan papers live hain, wahan 1 demo paper free registration ke baad free hai; baaki live papers Test Pass se khulte hain.`,
          canonicalPath: `/pyq/${examSlug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'PYQ Library', path: '/pyq' },
            { name: examName, path: `/pyq/${examSlug}` },
          ],
        };
      }

      return {
        title: 'Exam PYQ Hub Not Found | OMRWallah',
        description: 'Browse available exams and free OMR practice papers in the OMRWallah PYQ Library.',
        canonicalPath: '/pyq',
        noindex: true,
        type: 'website',
      };
    }
  }

  // Phase 3 CBT Library, Exam Hubs, Paper Details & Attempt/Practice routes
  if (route.startsWith('cbt/')) {
    const parts = route.split('/').filter(Boolean); // ['cbt', examSlug, paperSlug?, 'attempt'|'practice'?]
    const examSlug = parts[1] || '';
    const paperSlug = parts[2] || '';
    const isAttempt = parts[3] === 'attempt' || parts[3] === 'practice';

    if (examSlug && paperSlug) {
      const paper = getPublishedCBTPaperBySlug(examSlug, paperSlug);
      if (isAttempt) {
        return {
          title: paper
            ? `CBT Exam: ${paper.title} | OMRWallah`
            : 'Online CBT Exam Session | OMRWallah',
          description: 'Active online Computer-Based Test session on OMRWallah.',
          canonicalPath: `/cbt/${examSlug}/${paperSlug}`,
          noindex: true,
          type: 'website',
        };
      }

      if (paper) {
        return {
          title: paper.seoTitle || `${paper.title} | OMRWallah`,
          description: paper.metaDescription,
          canonicalPath: paper.canonicalPath || `/cbt/${paper.examSlug}/${paper.slug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'CBT Library', path: '/cbt' },
            { name: paper.examName, path: `/cbt/${paper.examSlug}` },
            { name: paper.title, path: `/cbt/${paper.examSlug}/${paper.slug}` },
          ],
          learningResource: {
            name: paper.title,
            about: paper.examName,
            educationalLevel: paper.examName,
            timeRequiredMinutes: paper.durationMinutes,
            numberOfQuestions: paper.totalQuestions,
            isAccessibleForFree:
              (paper as unknown as { isFreeDemo?: boolean }).isFreeDemo === true,
          },
        };
      }

      const manifestEntry = findManifestRoute('cbt', examSlug, paperSlug);
      if (manifestEntry) {
        const exam = listExams().find((e) => e.slug === examSlug);
        const examName = manifestEntry.examName || exam?.name || humanizeRouteSlug(examSlug);
        const paperTitle = manifestEntry.title || humanizeRouteSlug(paperSlug);
        const isFreeDemo = manifestEntry.isFreeDemo === true;
        const manifestPassLabel =
          getRequiredPassPlanClient({ examSlug }) === 'teaching'
            ? `Teaching Pass ${testPassPriceTextLabel('teaching')} (All Govt Pass ${testPassPriceTextLabel('all-govt')} me bhi shamil)`
            : `All Govt Pass ${testPassPriceTextLabel('all-govt')}`;
        return {
          title: isFreeDemo
            ? `${paperTitle} — Free Demo CBT Practice Test | OMRWallah`
            : `${paperTitle} — CBT Practice Test | OMRWallah`,
          description: isFreeDemo
            ? `Attempt ${paperTitle} (${examName})${manifestFactSuffix(manifestEntry)} free demo online in OMRWallah’s Computer-Based Test simulator with bilingual support, live timer, and instant scorecard. Free registration ke baad uplabdh hai.`
            : `${paperTitle} (${examName})${manifestFactSuffix(manifestEntry)} OMRWallah CBT simulator par uplabdh hai. Yeh paper ${manifestPassLabel} se khulta hai (6 months); jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai.`,
          canonicalPath: manifestEntry.path || `/cbt/${examSlug}/${paperSlug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'CBT Library', path: '/cbt' },
            { name: examName, path: `/cbt/${examSlug}` },
            { name: paperTitle, path: manifestEntry.path || `/cbt/${examSlug}/${paperSlug}` },
          ],
          learningResource: {
            name: paperTitle,
            about: examName,
            educationalLevel: examName,
            isAccessibleForFree: isFreeDemo,
          },
        };
      }

      return {
        title: 'CBT Paper Not Found | OMRWallah CBT Library',
        description: 'This CBT paper is unavailable or not yet published in the OMRWallah CBT Library.',
        canonicalPath: '/cbt',
        noindex: true,
        type: 'website',
      };
    }

    if (examSlug) {
      const exam = listExams().find((e) => e.slug === examSlug);
      const publishedForExam = listPublishedCBTPapers({ examSlug });
      const hasPublished = publishedForExam.length > 0 || hasManifestExam('cbt', examSlug);
      if (exam) {
        return {
          title: `${exam.name} Online CBT Practice Tests & Simulator | OMRWallah`,
          description: `${examDisplayName(exam)} CBT practice papers authentic Indian CBT interface, 5-state palette, bilingual support aur instant PDF scorecard ke saath attempt karein. Jahan papers live hain, wahan 1 demo paper free registration ke baad free hai; baaki live papers Test Pass se khulte hain.`,
          canonicalPath: `/cbt/${exam.slug}`,
          // Prevent empty exam hubs from being indexed before published CBT papers exist
          noindex: !hasPublished,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'CBT Library', path: '/cbt' },
            { name: exam.name, path: `/cbt/${exam.slug}` },
          ],
        };
      }

      if (hasPublished) {
        const examName = humanizeRouteSlug(examSlug);
        return {
          title: `${examName} Online CBT Practice Tests & Simulator | OMRWallah`,
          description: `${examName} CBT practice papers authentic Indian CBT interface, 5-state palette, bilingual support aur instant PDF scorecard ke saath attempt karein. Jahan papers live hain, wahan 1 demo paper free registration ke baad free hai; baaki live papers Test Pass se khulte hain.`,
          canonicalPath: `/cbt/${examSlug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'CBT Library', path: '/cbt' },
            { name: examName, path: `/cbt/${examSlug}` },
          ],
        };
      }

      return {
        title: 'Exam CBT Hub Not Found | OMRWallah',
        description: 'Browse available exams and free online CBT practice papers in the OMRWallah CBT Library.',
        canonicalPath: '/cbt',
        noindex: true,
        type: 'website',
      };
    }
  }

  // Phase 4 Mock Tests Library, Exam Hubs, Detail, Daily Practice, Custom Builder & Attempt routes
  if (route === 'mock-tests/daily') {
    return {
      title: 'Daily Practice Test (Free Timed Drill) | OMRWallah',
      description:
        'Attempt today’s fresh Daily Practice test on OMRWallah with instant scoring, section analytics, and bilingual explanations.',
      canonicalPath: '/mock-tests',
      noindex: true,
      type: 'website',
    };
  }

  if (route === 'mock-tests/custom' || route.startsWith('mock-tests/custom/')) {
    return {
      title: 'Private Custom Mock Test Builder | OMRWallah',
      description:
        'Generate your own private custom practice test from published Question Bank items by exam, subject, topic, difficulty mix, and timer.',
      canonicalPath: '/mock-tests',
      noindex: true,
      type: 'website',
    };
  }

  if (route.startsWith('mock-tests/')) {
    const parts = route.split('/').filter(Boolean); // ['mock-tests', examSlug, mockSlug?, 'attempt'|'practice'?]
    const examSlug = parts[1] || '';
    const mockSlug = parts[2] || '';
    const isAttempt = parts[3] === 'attempt' || parts[3] === 'practice';

    if (examSlug && mockSlug) {
      const mock = getPublishedMockTestBySlug(examSlug, mockSlug);
      if (isAttempt) {
        return {
          title: mock
            ? `Mock Test: ${mock.title} | OMRWallah`
            : 'Online Mock Test Session | OMRWallah',
          description: 'Active timed online mock test session on OMRWallah.',
          canonicalPath: `/mock-tests/${examSlug}/${mockSlug}`,
          noindex: true,
          type: 'website',
        };
      }

      if (mock) {
        return {
          title: mock.seoTitle || `${mock.title} | OMRWallah`,
          description: mock.metaDescription,
          canonicalPath: mock.canonicalPath || `/mock-tests/${mock.examSlug}/${mock.slug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Mock Tests', path: '/mock-tests' },
            { name: mock.examName, path: `/mock-tests/${mock.examSlug}` },
            { name: mock.title, path: `/mock-tests/${mock.examSlug}/${mock.slug}` },
          ],
          learningResource: {
            name: mock.title,
            about: mock.examName,
            educationalLevel: mock.examName,
            timeRequiredMinutes: mock.durationMinutes,
            numberOfQuestions: mock.questionCount ?? (Array.isArray(mock.questions) ? mock.questions.length : 0),
            isAccessibleForFree: true,
          },
        };
      }

      const manifestEntry = findManifestRoute('mock', examSlug, mockSlug);
      if (manifestEntry) {
        const exam = listExams().find((e) => e.slug === examSlug);
        const examName = exam?.name || humanizeRouteSlug(examSlug);
        const mockTitle = humanizeRouteSlug(mockSlug);
        return {
          title: `${mockTitle} — Free Online Mock Test | OMRWallah`,
          description: `Attempt ${mockTitle} (${examName}) free online on OMRWallah with instant scoring, section analytics, and downloadable PDF scorecard.`,
          canonicalPath: manifestEntry.path || `/mock-tests/${examSlug}/${mockSlug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Mock Tests', path: '/mock-tests' },
            { name: examName, path: `/mock-tests/${examSlug}` },
            { name: mockTitle, path: manifestEntry.path || `/mock-tests/${examSlug}/${mockSlug}` },
          ],
          learningResource: {
            name: mockTitle,
            about: examName,
            educationalLevel: examName,
            isAccessibleForFree: true,
          },
        };
      }

      return {
        title: 'Mock Test Not Found | OMRWallah',
        description:
          'This mock test is unpublished, archived, outside its availability window, or does not exist.',
        canonicalPath: '/mock-tests',
        noindex: true,
        type: 'website',
      };
    }

    if (examSlug) {
      const exam = listExams().find((e) => e.slug === examSlug);
      const publishedForExam = listPublishedMockTests({ examSlug });
      const hasPublished = publishedForExam.length > 0 || hasManifestExam('mock', examSlug);
      if (exam) {
        return {
          title: `${exam.name} Free Online Mock Tests & Practice Series | OMRWallah`,
          description: `Practice ${examDisplayName(exam)} free online mock tests — Full-Length, Subject-Wise, Chapter-Wise, Topic-Wise, Daily Practice, and Custom Tests.`,
          canonicalPath: `/mock-tests/${exam.slug}`,
          noindex: !hasPublished,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Mock Tests', path: '/mock-tests' },
            { name: exam.name, path: `/mock-tests/${exam.slug}` },
          ],
        };
      }

      if (hasPublished) {
        const examName = humanizeRouteSlug(examSlug);
        return {
          title: `${examName} Free Online Mock Tests & Practice Series | OMRWallah`,
          description: `Practice ${examName} free online mock tests on OMRWallah.`,
          canonicalPath: `/mock-tests/${examSlug}`,
          type: 'website',
          breadcrumbs: [
            { name: 'Home', path: '/' },
            { name: 'Mock Tests', path: '/mock-tests' },
            { name: examName, path: `/mock-tests/${examSlug}` },
          ],
        };
      }

      return {
        title: 'Exam Mock Test Hub Not Found | OMRWallah',
        description: 'Browse free online mock tests on OMRWallah.',
        canonicalPath: '/mock-tests',
        noindex: true,
        type: 'website',
      };
    }
  }

  // Retired /scan route (410 Gone / 404 Not Found — never indexed)
  if (route === 'scan-retired' || route === 'scan') {
    return {
      title: 'Page Not Found (410 Retired Feature) | OMRWallah',
      description: 'The physical OMR scanner has been retired. Use OMRWallah Creator, Templates, and Online OMR Practice instead.',
      canonicalPath: '/',
      noindex: true,
      type: 'website',
    };
  }

  // Super Admin Portal routes (strictly noindex)
  if (route === 'admin' || route.startsWith('admin/')) {
    return {
      title: 'Super Admin Portal | OMRWallah',
      description: 'Authorized OMRWallah administration portal.',
      canonicalPath: '/',
      noindex: true,
      type: 'website',
    };
  }

  // Private / Authenticated / Auth routes (strictly noindex)
  const privateRoutes = [
    'dashboard',
    'profile',
    'settings',
    'saved',
    'tests',
    'results',
    'analytics',
    'login',
    'sign-in',
    'signin',
    'sign-up',
    'signup',
    'register',
    'auth',
    'account',
    'forgot-password',
    'reset-password',
    'my-purchases',
  ];
  const matchedPrivate = privateRoutes.find(
    (p) => route === p || route.startsWith(`${p}/`)
  );
  if (matchedPrivate) {
    const label = matchedPrivate
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    return {
      title: `${label} | OMRWallah`,
      description: 'Private student and teacher portal on OMRWallah.',
      canonicalPath: '/',
      noindex: true,
      type: 'website',
    };
  }

  // 404 Not Found (strictly noindex)
  if (route === 'not-found') {
    return {
      title: 'Page Not Found (404) | OMRWallah',
      description: 'The requested page could not be found on OMRWallah.',
      canonicalPath: '/',
      noindex: true,
      type: 'website',
    };
  }

  // Fallback to home config
  return SEO_CONFIG.home;
}

