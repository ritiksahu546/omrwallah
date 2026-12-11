import React from 'react';
import {
  AlertTriangle,
  Download,
  HelpCircle,
  Sparkles,
  Clock,
  Calculator,
  ClipboardCheck,
  CheckCircle2,
  Printer,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';

interface ExamPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const CuetOMRGuidePage: React.FC<ExamPageProps> = ({ onNavigate, onSelectTemplate }) => {
  const faqs = [
    {
      q: 'How many questions are in each CUET UG subject paper?',
      a: 'Under the current NTA CUET UG pattern (2025 onwards), every Language, Domain Subject, and General Aptitude Test paper has 50 compulsory multiple-choice questions to be completed in 60 minutes (+5 for correct, -1 for wrong), conducted in Computer-Based Test (CBT) mode.',
    },
    {
      q: 'What is the maximum score and marking scheme for CUET UG?',
      a: 'Each CUET UG test paper carries 250 maximum marks (50 compulsory questions × 5 marks). Every correct answer earns +5 marks, every incorrect answer deducts -1 mark, and unattempted questions carry 0 marks.',
    },
    {
      q: 'How many subjects can a candidate choose in CUET UG?',
      a: 'Candidates can appear for up to 5 subjects across Languages, Class 12 Domain Subjects (such as Physics, Chemistry, Economics, Accountancy, Business Studies, Political Science, or History), and the General Aptitude Test, aligned with their target university eligibility requirements.',
    },
    {
      q: 'Is CUET UG held on paper OMR or online CBT?',
      a: 'Starting from 2025, NTA conducts CUET UG exclusively in online Computer-Based Test (CBT) mode with a uniform 60-minute duration per paper. Printable 50-question OMR sheets remain widely used by CBSE schools and coaching institutes for Class 12 chapter drills and offline full-syllabus mock exams.',
    },
    {
      q: 'Can I generate a 50-question OMR sheet for CUET offline mock practice?',
      a: 'Yes, OMRWallah provides both an instant downloadable 50-question black-and-white A4 PDF and a customizable double-column 50-question template in our OMR Creator where teachers can add school names, subject titles, and roll number grids.',
    },
    {
      q: 'How should I pace 50 questions in 60 minutes during a CUET mock test?',
      a: 'With 60 minutes for 50 questions, you average 72 seconds per question. Finish direct NCERT factual questions in the first 25–30 minutes (around 30–35 questions), spend the next 20 minutes on numerical, case-study, or reading comprehension items, and reserve the final 10 minutes to verify marked rows and review flagged questions.',
    },
    {
      q: 'Can schools print two 50-question CUET practice sheets on a single A4 page?',
      a: 'For 25–30 question chapter quizzes, OMRWallah supports 2-up printing (two sheets per A4 page) in the Creator to cut paper costs in half. For full 50-question CUET mocks, a single double-column A4 sheet provides spacious, legible bubbles for quick evaluation.',
    },
    {
      q: 'Is OMRWallah officially affiliated with CUET or NTA?',
      a: 'No, OMRWallah is an independent educational tool designed solely for candidate practice, school unit assessments, and self-study.',
    },
  ];

  const relatedExamsAndTools = [
    {
      title: 'Online CBT Exam Simulator',
      desc: 'Prepare for NTA computer-based testing with our bilingual CBT interface, timer, and instant solutions review.',
      route: 'cbt',
      path: 'cbt',
      tag: 'CBT Hub',
    },
    {
      title: 'Free Mock Tests & Custom Builder',
      desc: 'Run timed domain drills and custom mock tests with automated accuracy tracking.',
      route: 'mock-tests',
      path: 'mock-tests',
      tag: 'Mock Hub',
    },
    {
      title: 'NEET OMR Sheet Guide',
      desc: '180-question compulsory medical entrance format with Physics, Chemistry, Botany, and Zoology sections.',
      route: 'neet-omr-sheet',
      path: 'neet-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'JEE Mock OMR Sheet',
      desc: 'PCM engineering entrance layout with 75 compulsory questions and offline coaching practice tips.',
      route: 'jee-omr-sheet',
      path: 'jee-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'All Competitive Exam OMR Sheets',
      desc: 'Browse complete catalog of national entrance exam practice sheets and formats.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Design custom 50-question domain test sheets with your school or coaching name and test series code.',
      route: 'creator',
      path: 'creator',
      tag: 'Custom Builder',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Browse ready-made 50-question, 100-question, and 180-question printable A4 OMR layouts.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'OMR Sheet PDF Download',
      desc: 'Download instant print-ready vector A4 PDFs for 25, 50, 100, 150, 180, and 200 questions.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'Online OMR Practice Simulator',
      desc: 'Run a 60-minute 50-question digital mock test with automatic +5/-1 scoring.',
      route: 'practice',
      path: 'practice',
      tag: 'Timed Practice',
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'CUET 50Q Guide' },
          ]}
          onNavigate={onNavigate}
        />

        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNIVERSITY ENTRANCE PREP • 50 COMPULSORY QUESTIONS • 60 MINS</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            CUET UG 50-Question OMR Practice Sheet &amp; Exam Guide
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Download 50-question mock OMR answer sheets for Common University Entrance Test (CUET UG) Languages, Class 12 Domain Subjects, and General Aptitude Test preparation. Customize headers in our{' '}
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              OMR Sheet Creator
            </a>{' '}
            or browse ready-made{' '}
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              free OMR sheet templates
            </a>
            .
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="/pdfs/omr-sheet-50-questions.pdf"
              download="omr-sheet-50-questions.pdf"
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <span>Download 50Q Practice PDF</span>
              <Download className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('school-exam-50');
                  else onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-bold text-sm rounded-xl border border-indigo-200 shadow-xs transition"
            >
              Customize 50Q CUET Sheet
            </a>
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="px-6 py-3 bg-white hover:bg-slate-100 text-slate-800 font-bold text-sm rounded-xl border border-slate-300 shadow-xs transition"
            >
              Practice Online
            </a>
          </div>
        </div>

        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-900 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Informational Notice:</strong> OMRWallah is an independent educational tool. Official CUET UG exams are conducted by NTA in Computer-Based Test (CBT) mode. Our 50-question printable OMR sheets are unofficial practice tools for schools, coaching mock drills, and self-study; we have no affiliation with CUET, UGC, or NTA.
          </p>
        </div>

        {/* Complete CUET UG Pattern Table */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              CUET UG Exam Pattern (50 Compulsory Questions per Paper • 60 Minutes)
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>60 Mins per Paper • 250 Marks • +5 / -1</span>
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Under NTA&apos;s streamlined CUET UG structure (2025 onwards), optional question skipping was removed and all test papers were standardized to a uniform format: 50 compulsory multiple-choice questions to be solved in 60 minutes for 250 maximum marks. Candidates may select up to 5 subjects across Languages, Domain Subjects, and the General Aptitude Test.
          </p>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-3 px-4">CUET Section</th>
                  <th className="py-3 px-4">Questions</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Max Marks</th>
                  <th className="py-3 px-4">Syllabus Focus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Section I: Languages</td>
                  <td className="py-2.5 px-4">50 Compulsory MCQs</td>
                  <td className="py-2.5 px-4">60 Minutes</td>
                  <td className="py-2.5 px-4 font-semibold">250 Marks</td>
                  <td className="py-2.5 px-4">Reading comprehension (factual, narrative, literary), grammar &amp; vocabulary</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Section II: Domain Subjects</td>
                  <td className="py-2.5 px-4">50 Compulsory MCQs</td>
                  <td className="py-2.5 px-4">60 Minutes</td>
                  <td className="py-2.5 px-4 font-semibold">250 Marks</td>
                  <td className="py-2.5 px-4">Strictly Class 12 NCERT curriculum (Science, Commerce &amp; Humanities subjects)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Section III: General Aptitude Test</td>
                  <td className="py-2.5 px-4">50 Compulsory MCQs</td>
                  <td className="py-2.5 px-4">60 Minutes</td>
                  <td className="py-2.5 px-4 font-semibold">250 Marks</td>
                  <td className="py-2.5 px-4">General knowledge, current affairs, quantitative &amp; logical reasoning</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Section I: Languages</span>
              <h3 className="font-bold text-slate-900 text-base">50 Compulsory Questions</h3>
              <p className="text-xs text-slate-600">Reading comprehension, literary aptitude, and verbal ability in 60 minutes (250 marks).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Section II: Domain Subjects</span>
              <h3 className="font-bold text-slate-900 text-base">50 Compulsory Questions</h3>
              <p className="text-xs text-slate-600">Class 12 NCERT syllabus subjects (Physics, Economics, Accountancy, History, Biology, etc.) in 60 minutes.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Section III: General Aptitude</span>
              <h3 className="font-bold text-slate-900 text-base">50 Compulsory Questions</h3>
              <p className="text-xs text-slate-600">Quantitative reasoning, logical &amp; analytical reasoning, general knowledge, and current affairs.</p>
            </div>
          </div>
        </section>

        {/* Marking Scheme & Score Calculation */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              CUET UG Marking Scheme (+5 / -1) &amp; Score Targets
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-emerald-700">+5 Marks</div>
              <h3 className="font-bold text-slate-900 text-sm">Correct Answer</h3>
              <p className="text-xs text-slate-600">Awarded for each accurate MCQ response out of 50 compulsory questions (250 marks max per paper).</p>
            </div>
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-rose-700">-1 Mark</div>
              <h3 className="font-bold text-slate-900 text-sm">Incorrect Response</h3>
              <p className="text-xs text-slate-600">Deducted for every wrong option; double-bubbled rows in offline mocks are also scored as incorrect.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-slate-700">0 Marks</div>
              <h3 className="font-bold text-slate-900 text-sm">Unattempted Question</h3>
              <p className="text-xs text-slate-600">No penalty for leaving uncertain questions blank, though high cutoffs reward strong NCERT accuracy.</p>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <p>
              <strong>Raw Score Example:</strong> Answering 46 correct, 2 incorrect, and leaving 2 blank yields <code className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-xs">(46 × 5) − (2 × 1) = 228 / 250</code>. For competitive North Campus DU, BHU, and central university honours programs, consistent scores above 225–240 per domain paper require high NCERT precision and zero careless marking mistakes.
            </p>
            <p>
              <strong>Offline Mock + Digital Practice Workflow:</strong> Use printed 50-question double-column A4 OMR sheets (Q1–25 in Column 1, Q26–50 in Column 2) for weekly school classroom mocks and NCERT chapter revisions, and run timed 60-minute sessions in our{' '}
              <a
                href="https://omrwallah.in/practice"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('practice');
                  }
                }}
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                Online OMR Practice Portal
              </a>{' '}
              to build CBT pacing discipline.
            </p>
          </div>
        </section>

        {/* 60-Minute Pacing & Classroom Usage Guide */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              60-Minute CUET Mock Strategy &amp; Classroom OMR Tips
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">1. First Pass — NCERT Direct Items (0–25 mins)</h3>
              <p>Sweep through all 50 questions and answer direct definitions, match-the-following, dates, and formulas immediately. Bubble Column 1 (Q1–25) cleanly as soon as you reach question 25.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">2. Second Pass — Numericals &amp; Passages (25–50 mins)</h3>
              <p>Solve calculation-heavy Accountancy, Physics, Economics, or General Aptitude quantitative items and multi-question comprehension passages without rushing.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Final 10 Minutes — Audit &amp; Verification</h3>
              <p>Re-check flagged assertion-reasoning statements (&ldquo;Both A and R are true&rdquo;) and confirm every intended bubble in Q26–50 is darkened with a blue or black ballpoint pen.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Printer className="w-4 h-4 text-[#1E1B4B]" />
                <span>Ideal for Class 12 School Mock Series</span>
              </h3>
              <p>
                Teachers can print high-contrast 50-question sheets on standard A4 paper at 100% Actual Size scale for Class 12 board-plus-CUET weekend assessments. Explore our{' '}
                <a
                  href="https://omrwallah.in/omr-sheet-for-schools"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-for-schools');
                    }
                  }}
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  OMR Sheet for Schools
                </a>{' '}
                guide for 2-up paper-saving tips.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 bg-indigo-50/60 border border-indigo-200/80 rounded-xl p-3.5">
            <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0" />
            <span>
              <strong>Print Tip:</strong> Print the 50-question CUET practice PDF on 75–80 GSM white A4 paper in monochrome black-and-white at 100% scale so both 25-question columns stay crisp and easy to evaluate.
            </span>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About CUET OMR Practice Sheets
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq, idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-xs">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related Exam OMR Sheets Section */}
        <RelatedToolsSection
          title="Related Exam OMR Sheets &amp; Tools"
          subtitle="Explore mock formats for medical, engineering, and central entrance exams."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />

        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Generate CUET 50-Question Mock Sheet</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Get instant print-ready A4 PDFs for your Language, Domain Subject, and General Aptitude mock tests.
          </p>
          <a
            href="https://omrwallah.in/creator"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                if (onSelectTemplate) onSelectTemplate('school-exam-50');
                else onNavigate('creator');
              }
            }}
            className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
          >
            Create CUET Practice Sheet
          </a>
        </div>
      </div>
    </div>
  );
};
