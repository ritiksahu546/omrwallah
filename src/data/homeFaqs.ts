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
      'OMR Sheet Creator, printable A4 OMR PDF templates, Local PDF Practice, Online Digital OMR Practice, Daily Practice, and Custom Test Builder are free. In the PYQ and CBT Libraries, 1 paper per exam is a free demo (no login or payment required), and full access to all remaining PYQ/CBT papers is available through the optional Teaching Pass (₹149 / 6 months) or All Govt Exam Pass (₹299 / 6 months).',
  },
  {
    question: 'Do I need to create an account to practice PYQ, CBT, Mock Tests, or OMR sheets?',
    answer:
      'No. You can use OMRWallah immediately in Guest Mode without signing in. Your test attempts, scorecards, bookmarked papers, saved OMR sheets, and Result PDF download history are saved locally in your browser, and you can optionally sign in for free anytime to sync your account.',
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
