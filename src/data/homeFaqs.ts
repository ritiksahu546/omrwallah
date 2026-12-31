import { testPassPriceTextLabel } from '../lib/testPassOffer';
export interface HomeFaqItem {
  question: string;
  answer: string;
}

/**
 * Shared Homepage FAQs rendered visibly on `/` AND emitted as `FAQPage` JSON-LD
 * via `SEO_CONFIG.home.faqs` so structured data and visible page text always match verbatim.
 */
export const HOME_FAQS: HomeFaqItem[] = [
  {
    question: 'Is OMRWallah completely free for students?',
    answer:
      `OMR Sheet Creator, printable A4 OMR PDF templates, Local PDF Practice, Online Digital OMR Practice, Daily Practice, and Custom Test Builder are free. In the PYQ and CBT Libraries, exams whose papers are live include 1 free demo paper (free registration ke baad, bina payment), and full access to the remaining live PYQ/CBT papers is available through the optional Teaching Pass (${testPassPriceTextLabel('teaching')} / 6 months) or All Govt Exam Pass (${testPassPriceTextLabel('all-govt')} / 6 months).`,
  },
  {
    question: 'Do I need to create an account to practice PYQ, CBT, Mock Tests, or OMR sheets?',
    answer:
      'OMR Sheet Creator, printable PDFs, templates, tools aur games bina account ke Guest Mode me chalte hain. PYQ/CBT paper practice ke liye free registration chahiye (demo paper bhi registration ke baad free hai, bina payment). Your attempts, scorecards and saved OMR sheets are saved locally in your browser.',
  },
  {
    question: 'What competitive exams are supported on OMRWallah?',
    answer:
      'OMRWallah organizes exam preparation across major Indian categories including Teaching Exams (CTET, UPTET, MPTET, REET, STET, KVS, NVS, DSSSB), SSC Exams (SSC CGL, CHSL, MTS, GD, CPO), Banking & Insurance, Railway Exams, Medical & Engineering (NEET, JEE), and UPSC & State PSC exams.',
  },
  {
    question: 'How does Split-View OMR PYQ Practice work?',
    answer:
      'In the PYQ Library, OMR-mode papers open with the question paper PDF on the left and a synchronized Digital OMR bubble sheet on the right. You can also load your own PDF privately in your browser using Local PDF Practice without uploading files to any server.',
  },
  {
    question: 'Does the Online CBT Simulator match Indian exam interfaces?',
    answer:
      'Yes. The CBT Practice mode provides section tabs, an authentic 5-state question palette (Not Visited, Not Answered, Answered, Marked for Review, Answered & Marked), bilingual English and Hindi switching where available, a live countdown timer, auto-save recovery, and an instant downloadable PDF scorecard.',
  },
  {
    question: 'Can I build a custom practice test for specific subjects or topics?',
    answer:
      'Yes. Use the free Custom Test Builder inside Mock Tests to choose your exam, subjects, topics, difficulty mix, question count, and timer duration. Your custom test is generated privately from published Question Bank items and graded immediately on submission.',
  },
  {
    question: 'Can I print OMR sheets created on OMRWallah on standard A4 paper?',
    answer:
      'Yes. The OMR Sheet Creator and Template Gallery generate calibrated A4 (210 × 297 mm) sheets for 5 to 200 questions with clean bubble alignment and corner registration markers designed for standard home, school, and coaching printers.',
  },
];
