import { testPassPriceTextLabel } from '../lib/testPassOffer';

export const MOCK_FAQS = [
  {
    category: 'General',
    items: [
      {
        q: 'What is OMRWallah?',
        a: 'OMRWallah — "Practice Today. Perform Better Tomorrow." — is India’s free OMR and competitive exam preparation platform. It allows students, teachers, schools, and coaching institutes to design custom A4 OMR answer sheets, export high-resolution print-ready PDFs, practice bubbling online with live timers, and evaluate answers with instant scorecards.',
      },
      {
        q: 'Is OMRWallah free to use?',
        a: `Yes! Student tools — custom OMR sheet creation (5 to 200 questions), A4 vector PDF downloads, printable exam templates, timed online OMR practice, and scorecard exports — is free with no watermarks. Every exam also includes 1 free demo paper after free registration; full PYQ/CBT access is available with the optional Test Pass (${testPassPriceTextLabel('teaching')}/${testPassPriceTextLabel('all-govt')} for 6 months).`,
      },
      {
        q: 'Can I use OMRWallah without logging in?',
        a: 'Absolutely. Guest mode allows anyone to design, customize, download A4 PDFs, and use the free practice tools right away without creating an account. Published PYQ/CBT papers are the exception: each exam includes 1 free demo paper after free registration, and the full library needs the Test Pass.',
      },
    ],
  },
  {
    category: 'OMR Creator',
    items: [
      {
        q: 'How many questions can I put on one sheet?',
        a: 'You can choose preset question counts (10, 20, 25, 50, 80, 100, 150, 180) or enter any custom count up to 200 questions. The smart layout engine automatically balances the columns for clean A4 printing.',
      },
      {
        q: 'Can I add my school or coaching institute logo?',
        a: 'Yes! In the Header tab, you can enter your institute name, tagline, exam title, and upload your custom institute logo.',
      },
      {
        q: 'Can I change option labels (e.g. 1 2 3 4 instead of A B C D)?',
        a: 'Yes! OMRWallah supports A B C D, A B C D E, 1 2 3 4, or custom alphanumeric labels for up to 6 choices per question.',
      },
      {
        q: 'Can I add a roll number grid?',
        a: 'Yes! You can toggle a customizable roll number grid from 4 to 10 digits with options for bubble grids, box grids, or dual formats.',
      },
    ],
  },
  {
    category: 'Printing & PDF',
    items: [
      {
        q: 'Are the downloaded PDFs print-ready for standard printers?',
        a: 'Yes. Every sheet is rendered to strict A4 dimensions (210mm × 297mm) with safe printable margins so nothing gets cut off on laser or inkjet printers.',
      },
      {
        q: 'What paper GSM is recommended for OMR printing?',
        a: 'For practice tests, standard 70–75 GSM copier paper is completely fine. For high-stakes institutional exams, 80–100 GSM paper ensures bubbles do not show through on the reverse side.',
      },
    ],
  },
  {
    category: 'Online Practice',
    items: [
      {
        q: 'How does Online OMR Practice scoring work?',
        a: 'Configure your exam preset, enter or edit the answer key, and select your marking scheme (+4/-1, +2/-0.5, +1/-0.25, or +1/0). Upon submission, OMRWallah computes your net score, accuracy, and subject-wise breakdown instantly.',
      },
      {
        q: 'What happens if I refresh the browser during an online practice test?',
        a: 'Your marked bubbles, review flags, and original exam deadline are preserved automatically in browser storage so refreshing the page never wipes an active attempt.',
      },
    ],
  },
  {
    category: 'Free Access',
    items: [
      {
        q: 'What is free and what needs Test Pass?',
        a: `OMR creation, template downloads, local PDF practice and 1 demo paper per exam (after free registration) are free. Full PYQ/CBT paper access needs the optional Test Pass — Teaching ${testPassPriceTextLabel('teaching')} / All Govt ${testPassPriceTextLabel('all-govt')} for 6 months, one-time payment with no auto-renewal. No hidden charges.`,
      },
      {
        q: 'Can coaching institutes and teachers use OMRWallah for free?',
        a: 'Yes! Teachers and institutes can design branded custom A4 OMR sheets (up to 200 questions), export print-ready vector PDFs, and assign online OMR practice sessions for free.',
      },
    ],
  },
];
