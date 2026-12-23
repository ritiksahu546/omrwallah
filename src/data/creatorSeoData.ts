export interface CreatorFaqItem {
  question: string;
  answer: string;
}

export interface CreatorHowToStep {
  name: string;
  text: string;
}

export const CREATOR_HOWTO = {
  name: 'How to Create, Download, and Print a Custom A4 OMR Sheet',
  description:
    'Design a printable A4 OMR answer sheet in the browser editor, export a vector PDF, and print it at 100% scale.',
  steps: [
    {
      name: 'Pick a preset or question count',
      text: 'Open the Basic tab to pick a quick preset (NEET 180 Qs, JEE Main 75 Qs, UPSC / PCS 100, CBSE / Board 50) or enter 1 to 200 questions.',
    },
    {
      name: 'Configure options and roll grid',
      text: 'Choose 2 to 6 options (A–D, A–E, or 1–4), pick Auto or 1–5 columns, and toggle roll number digits, series box, and signature lines.',
    },
    {
      name: 'Add header and instructions',
      text: 'Use the Header, Fields, and Instructions tabs to enter your institute name, exam title, subject sections, and pen rules.',
    },
    {
      name: 'Check the live A4 preview',
      text: 'Use Fit Width or Full Page zoom to verify every bubble row and corner alignment mark fits cleanly on A4 (210 × 297 mm).',
    },
    {
      name: 'Download and print at 100% scale',
      text: 'Click Download PDF for a vector A4 file, then print at Actual Size (100% scale) in black-and-white on plain white A4 paper.',
    },
  ] as CreatorHowToStep[],
};

export const CREATOR_FAQS: CreatorFaqItem[] = [
  {
    question: 'Is the OMR Sheet Creator free without login?',
    answer:
      'Yes. You can create, preview, download vector A4 PDFs, and print custom OMR sheets without an account. Login is optional and only needed to sync saved layouts across devices.',
  },
  {
    question: 'Why print at 100% scale instead of Fit to Page?',
    answer:
      'Fit to Page shrinks margins and compresses bubble spacing, making circles harder to darken neatly. Actual Size (100% scale) keeps exact 210 × 297 mm A4 proportions and corner marks intact.',
  },
  {
    question: 'Is a laser printer better than an inkjet printer?',
    answer:
      'Laser printers fuse smudge-free black toner onto A4 paper, giving darker, sharper rings for fast ballpoint bubbling. Inkjet printers also work on Standard or High B&W quality after letting ink dry.',
  },
  {
    question: 'How many questions and options are supported?',
    answer:
      'You can configure 1 to 200 questions and 2 to 6 options using Latin letters (A–F) or numbers (1–6). For 100 to 200 questions, Compact density with 4 or 5 columns fits best on one A4 page.',
  },
  {
    question: 'Can I export Devanagari option labels (अ, ब, स, द) to PDF?',
    answer:
      'No. The vector PDF engine supports Latin letters (A–F) and numerals (1–6) inside bubbles. Switch labels to A–D or 1–4 before downloading so every circle exports accurately.',
  },
  {
    question: 'Where are ready-made blank PDFs and online practice?',
    answer:
      'Download plain 25 to 200 question PDFs from Blank OMR Sheet PDF, pick exam layouts from Templates, or practice digitally with a live timer in Online OMR Practice.',
  },
];

export const REET_GUIDE_FAQS: CreatorFaqItem[] = [
  {
    question: 'How many questions and minutes are in REET Level 1 and Level 2 practice?',
    answer:
      'Per OMRWallah’s verified REET catalog configuration, REET Level 1 and Level 2 offline OMR practice uses 150 multiple-choice questions to be completed in 150 minutes (2.5 hours), with +1 mark per correct response and no negative marking.',
  },
  {
    question: 'Why does the REET practice template include 5 options (A to E)?',
    answer:
      'The REET 150-Question 5-Option template on OMRWallah includes options A, B, C, D plus a fifth bubble (E) intended for marking unattempted questions during Rajasthan 5-option OMR practice. Always verify exact option rules in the official RBSE/RSMSSB exam notification.',
  },
  {
    question: 'Can I download a free blank 150-question OMR sheet PDF for REET?',
    answer:
      'Yes. You can download our real print-ready blank 150-question A4 monochrome PDF (4 options, A–D) directly without login, or open the customizable 5-option (A–E) REET practice template in the OMR Creator to export your own 5-bubble A4 PDF.',
  },
  {
    question: 'Are REET previous year question papers available for practice on OMRWallah?',
    answer:
      'Yes. Published REET 2024 Level 1 (Shift 1) and Level 2 (Shift 2 and Shift 3 for Mathematics & Science and Social Studies) previous year papers are available directly in the OMRWallah PYQ library, alongside a Level 1 CBT practice paper.',
  },
  {
    question: 'Are these REET OMR sheets official RBSE or RSMSSB sheets?',
    answer:
      'No. Every REET OMR sheet and template on OMRWallah is an unofficial educational practice resource built for self-study and coaching mocks. OMRWallah is not affiliated with RBSE, RSMSSB, or any government body.',
  },
];

export const UPTET_GUIDE_FAQS: CreatorFaqItem[] = [
  {
    question: 'How many questions and marks are in the UPTET Paper 1 and Paper 2 OMR sheet?',
    answer:
      'Per OMRWallah’s verified UPTET catalog and template data, UPTET Primary (Paper 1) and Upper Primary (Paper 2) offline practice covers 150 multiple-choice questions for 150 marks in 150 minutes (2.5 hours), with 4 options (A–D) and no negative marking.',
  },
  {
    question: 'Which subjects are covered in OMRWallah’s UPTET catalog listing?',
    answer:
      'The verified UPTET catalog entry lists Child Development & Teaching Methodology, Language I (Hindi), Language II (English/Urdu/Sanskrit), Mathematics, and Environmental Studies. For exact Paper 1 and Paper 2 section-wise weightage, always refer to the official UPTET notification.',
  },
  {
    question: 'How can I download and print the UPTET 150-question OMR sheet PDF?',
    answer:
      'Download the ready-made black-and-white 150-question blank A4 PDF directly from this page with no login required, or customize the UPTET 150-Question template (with 10-digit roll number grid) in the OMR Creator and print at 100% / Actual Size on A4 paper.',
  },
  {
    question: 'Can I practice published UPTET previous year papers on OMRWallah?',
    answer:
      'Yes. OMRWallah publishes UPTET 2021 Paper 1 (Series D) and Paper 2 (Series C — Mathematics & Science and Social Science) in the PYQ library, plus a UPTET Paper 1 (2021) CBT practice paper.',
  },
  {
    question: 'Are these UPTET OMR sheets official exam sheets?',
    answer:
      'No. All UPTET OMR practice sheets on OMRWallah are unofficial educational self-study resources. Always check the official UPTET notification for current exam structure, marking scheme, and instructions.',
  },
];
