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
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';

interface ExamPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const JeeOMRGuidePage: React.FC<ExamPageProps> = ({ onNavigate, onSelectTemplate }) => {
  const faqs = [
    {
      q: 'Is JEE Main conducted on paper OMR or online CBT?',
      a: 'JEE Main is officially conducted in Computer Based Test (CBT) mode. However, most leading coaching institutes (such as in Kota, Hyderabad, and Delhi) administer regular offline paper-based mock tests with OMR answer sheets to build problem-solving stamina and evaluate students in physical exam environments.',
    },
    {
      q: 'What is the official question format for JEE Main Paper 1?',
      a: 'Under the current NTA JEE Main Paper 1 (B.E./B.Tech) pattern (2025 onwards), there are 75 compulsory questions (300 marks, 3 hours, CBT mode): 25 each in Physics, Chemistry, and Mathematics (20 MCQs + 5 compulsory numerical value questions, with optional Section B choices removed).',
    },
    {
      q: 'Is there negative marking in JEE Main numerical value questions?',
      a: 'Yes. In JEE Main Paper 1, both Section A (20 single-choice MCQs) and Section B (5 compulsory numerical value questions) carry +4 marks for a correct answer, -1 mark for an incorrect answer, and 0 marks for unattempted questions.',
    },
    {
      q: 'Why do coaching institutes still use 75-question and legacy 90-question JEE OMR sheets?',
      a: 'Offline classroom weekly tests and All India Test Series (AITS) batches rely on printed A4 OMR sheets because running simultaneous computer labs for thousands of students is costly. Physical OMR tests also eliminate screen glare while training students to manage 3-hour rough work discipline.',
    },
    {
      q: 'How should I practice numerical value questions on a paper OMR sheet?',
      a: 'For Section A (Q1–20 per subject), darken the A/B/C/D option bubbles as usual. For the 5 compulsory numerical questions per subject, record your rounded integer answer in the designated response margin or customize a 75-question test sheet with clear Physics, Chemistry, and Mathematics blocks in our OMR Creator.',
    },
    {
      q: 'How should I divide 180 minutes across Physics, Chemistry, and Mathematics in JEE Main?',
      a: 'Many high-percentile candidates allocate 35–40 minutes to Chemistry first to build early momentum, 55–60 minutes to Physics, and 70–75 minutes to Mathematics, keeping 10–15 minutes at the end to verify calculation-heavy numericals and skipped questions.',
    },
    {
      q: 'Can I also use OMRWallah sheets for JEE Advanced or BITSAT offline practice?',
      a: 'Yes. You can configure custom question counts (from 5 to 200 questions), section headings, and 4-option or 5-option bubble grids inside our OMR Sheet Creator to match coaching part-tests, full-syllabus JEE Main mocks, or single-choice sections of engineering entrance exams.',
    },
    {
      q: 'How does OMRWallah help JEE aspirants?',
      a: 'OMRWallah enables students and coaching centers to download customized 75-question (or legacy 90-question) offline practice sheets formatted for Physics, Chemistry, and Math with +4 / -1 negative marking indicators, plus run timed digital practice sessions with instant scorecards.',
    },
  ];

  const relatedExamsAndTools = [
    {
      title: 'Online CBT Exam Simulator',
      desc: 'Experience computer-based test navigation with 5-state palette, countdown timer, and complete answer review.',
      route: 'cbt',
      path: 'cbt',
      tag: 'CBT Hub',
    },
    {
      title: 'Free Mock Tests & Drills',
      desc: 'Practice timed competitive exam mock tests and custom subject drills with instant scorecards.',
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
      title: 'CUET 50Q OMR Sheet',
      desc: 'Double-column 50-question answer sheet template for central university entrance mocks.',
      route: 'cuet-omr-sheet',
      path: 'cuet-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Build customized 75-question or 90-question PCM mock sheets with your institute name and test series codes.',
      route: 'creator',
      path: 'creator',
      tag: 'Custom Builder',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Preview ready-made JEE Legacy 90Q, NEET 180Q, coaching 100Q, and school A4 OMR layouts.',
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
      desc: 'Run timed 3-hour PCM mock sessions with +4/-1 automated scoring and accuracy breakdowns.',
      route: 'practice',
      path: 'practice',
      tag: 'Timed Practice',
    },
    {
      title: 'All Competitive Exam OMR Sheets',
      desc: 'Explore mock formats for NEET, JEE, SSC CGL, CTET, and CUET.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'JEE OMR Guide' },
          ]}
          onNavigate={onNavigate}
        />

        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>ENGINEERING PRACTICE GUIDE • 75 COMPULSORY QUESTIONS</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            JEE Main Mock OMR Sheet &amp; Offline Practice Guide
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Format your PCM engineering mock test series with customized 75-question (current NTA JEE Main Paper 1 pattern) or legacy 90-question A4 OMR answer sheets using our{' '}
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
            or preview ready-made{' '}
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
            . Ideal for classroom weekly tests, Kota-style offline coaching series, and timed self-assessment.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('jee-style-90');
                  else onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <span>Customize JEE Practice Sheet</span>
              <Download className="w-4 h-4" />
            </a>
            <a
              href="/pdfs/omr-sheet-100-questions.pdf"
              download="omr-sheet-100-questions.pdf"
              className="px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-bold text-sm rounded-xl border border-indigo-200 shadow-xs transition"
            >
              Download 100Q Blank PDF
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
              Practice Online With Timer
            </a>
          </div>
        </div>

        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-900 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Informational Notice:</strong> OMRWallah is an independent educational tool. JEE Main is officially conducted by NTA in online Computer-Based Test (CBT) mode. Our printable mock OMR sheets are unofficial study tools designed for personal practice and offline coaching test series; we have no affiliation with NTA, IITs, or JEE examination authorities.
          </p>
        </div>

        {/* JEE PCM Pattern Table */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              JEE Main Paper 1 Pattern (75 Compulsory Questions • 300 Marks)
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>180 Minutes (3 Hours) • 300 Marks • Official Mode: CBT</span>
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Beginning with the 2025 session, NTA discontinued optional choices in Section B of JEE Main Paper 1 (B.E./B.Tech). Every subject now contains exactly 25 compulsory questions — 20 single-choice MCQs in Section A and 5 compulsory Numerical Value questions in Section B — bringing the entire paper to 75 compulsory questions for 300 maximum marks.
          </p>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Section A (MCQs)</th>
                  <th className="py-3 px-4">Section B (Numerical)</th>
                  <th className="py-3 px-4">Total Questions</th>
                  <th className="py-3 px-4">Max Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part I: Physics</td>
                  <td className="py-2.5 px-4">20 Compulsory MCQs</td>
                  <td className="py-2.5 px-4">5 Compulsory Numericals</td>
                  <td className="py-2.5 px-4">25 Questions</td>
                  <td className="py-2.5 px-4 font-semibold">100 Marks</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part II: Chemistry</td>
                  <td className="py-2.5 px-4">20 Compulsory MCQs</td>
                  <td className="py-2.5 px-4">5 Compulsory Numericals</td>
                  <td className="py-2.5 px-4">25 Questions</td>
                  <td className="py-2.5 px-4 font-semibold">100 Marks</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part III: Mathematics</td>
                  <td className="py-2.5 px-4">20 Compulsory MCQs</td>
                  <td className="py-2.5 px-4">5 Compulsory Numericals</td>
                  <td className="py-2.5 px-4">25 Questions</td>
                  <td className="py-2.5 px-4 font-semibold">100 Marks</td>
                </tr>
                <tr className="bg-indigo-50/60 font-bold text-slate-900">
                  <td className="py-3 px-4">Total (Paper 1)</td>
                  <td className="py-3 px-4">60 MCQs</td>
                  <td className="py-3 px-4">15 Numericals</td>
                  <td className="py-3 px-4">75 Questions</td>
                  <td className="py-3 px-4">300 Marks</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Part I: Physics</span>
              <h3 className="font-bold text-slate-900 text-base">25 Compulsory Questions</h3>
              <p className="text-xs text-slate-600">20 Single-Choice MCQs + 5 compulsory Numerical Value questions (+4 / -1 marking, 100 marks).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Part II: Chemistry</span>
              <h3 className="font-bold text-slate-900 text-base">25 Compulsory Questions</h3>
              <p className="text-xs text-slate-600">20 MCQs + 5 compulsory Numerical Value questions across Physical, Organic, and Inorganic Chemistry (100 marks).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Part III: Mathematics</span>
              <h3 className="font-bold text-slate-900 text-base">25 Compulsory Questions</h3>
              <p className="text-xs text-slate-600">20 MCQs + 5 compulsory Numerical Value questions covering Calculus, Coordinate Geometry, Vectors &amp; Algebra (100 marks).</p>
            </div>
          </div>
        </section>

        {/* Marking Scheme & Score Calculation */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              JEE Main Marking Scheme &amp; Percentile Strategy (+4 / -1)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-emerald-700">+4 Marks</div>
              <h3 className="font-bold text-slate-900 text-sm">Correct MCQ or Numerical</h3>
              <p className="text-xs text-slate-600">Awarded for each accurate Section A option choice or Section B exact integer/numerical answer.</p>
            </div>
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-rose-700">-1 Mark</div>
              <h3 className="font-bold text-slate-900 text-sm">Incorrect Response</h3>
              <p className="text-xs text-slate-600">Applied equally to both Section A MCQs and Section B numerical value questions since NTA unified penalties.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-slate-700">0 Marks</div>
              <h3 className="font-bold text-slate-900 text-sm">Unattempted / Skipped</h3>
              <p className="text-xs text-slate-600">Strategic skipping on lengthy algebra or uncertain derivations protects your net percentile.</p>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <p>
              <strong>Worked Score Example:</strong> Attempting 58 questions with 50 correct and 8 incorrect gives <code className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-xs">(50 × 4) − (8 × 1) = 192 / 300</code> (86.2% accuracy). Attempting 68 questions with 49 correct and 19 wrong drops the net score to <code className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-xs">177 / 300</code> despite more total attempts.
            </p>
            <p>
              <strong>Offline-to-CBT Transition Tip:</strong> Use printed OMR mocks during syllabus-building months for uninterrupted rough work and coaching benchmark tests, then pair them with timed digital practice in our{' '}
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
                Online OMR Practice Simulator
              </a>{' '}
              in the final 60 days before Session 1 and Session 2.
            </p>
          </div>
        </section>

        {/* 3-Hour Pacing & Offline Coaching Best Practices */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Why Engineering Aspirants &amp; Coaching Institutes Practice with Paper OMRs
            </h2>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Even though the official NTA examination is computer-based, structured pencil-and-paper mock tests remain the backbone of engineering preparation across Kota, Hyderabad, Sikar, and Delhi coaching hubs. Physical OMR tests train 3-hour sitting stamina without eye strain, prevent hasty clicking, and make post-test error analysis transparent across large classroom batches.
          </p>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-2.5 px-4">Suggested Order</th>
                  <th className="py-2.5 px-4">Subject Block</th>
                  <th className="py-2.5 px-4">Time Budget</th>
                  <th className="py-2.5 px-4">Execution Goal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Round 1 (0–40 min)</td>
                  <td className="py-2.5 px-4">Chemistry (25 Qs)</td>
                  <td className="py-2.5 px-4">35–40 mins</td>
                  <td className="py-2.5 px-4">Bank quick Inorganic/Organic conceptual marks and bubble Q26–50 cleanly.</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Round 2 (40–100 min)</td>
                  <td className="py-2.5 px-4">Physics (25 Qs)</td>
                  <td className="py-2.5 px-4">55–60 mins</td>
                  <td className="py-2.5 px-4">Solve direct formula and standard derivation questions first; flag lengthy ones.</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Round 3 (100–170 min)</td>
                  <td className="py-2.5 px-4">Mathematics (25 Qs)</td>
                  <td className="py-2.5 px-4">65–70 mins</td>
                  <td className="py-2.5 px-4">Prioritize high-yield Vectors, Matrices, 3D Geometry &amp; Sequences before long calculus.</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Buffer (170–180 min)</td>
                  <td className="py-2.5 px-4">Review &amp; Audit</td>
                  <td className="py-2.5 px-4">10–15 mins</td>
                  <td className="py-2.5 px-4">Re-check unit conversions, signs in numericals, and unmarked rows on your sheet.</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <Printer className="w-4 h-4 text-[#1E1B4B]" />
                <span>Customizing 75Q vs Legacy 90Q Sheets</span>
              </h3>
              <p className="leading-relaxed">Open the JEE template in our Creator and set the question count to 75 for current-pattern 2025+ mocks, or keep 90 questions when administering 2021–2024 past papers or institute revision booklets.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#1E1B4B]" />
                <span>Coaching Batch Grading &amp; Branding</span>
              </h3>
              <p className="leading-relaxed">
                Coaching directors can add batch codes, roll number matrices, and institute headers for weekly PCM tests. See our{' '}
                <a
                  href="https://omrwallah.in/omr-sheet-for-coaching"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('omr-sheet-for-coaching');
                    }
                  }}
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  OMR Sheet for Coaching Institutes
                </a>{' '}
                guide, or explore{' '}
                <a
                  href="https://omrwallah.in/neet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('neet-omr-sheet');
                    }
                  }}
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  NEET OMR Guide
                </a>{' '}
                and{' '}
                <a
                  href="https://omrwallah.in/cuet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('cuet-omr-sheet');
                    }
                  }}
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  CUET 50Q Guide
                </a>
                .
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About JEE Mock OMR Sheets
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
        {/* Contextual Test Pass internal link (SEO) */}
        <TestPassContextualCta
          examName="JEE Main"
          planLabel="All Govt Exam Pass ₹299"
          source="jee_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Exam OMR Sheets &amp; Tools"
          subtitle="Explore mock formats for medical, central university, and competitive exams."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />

        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Generate Custom JEE Practice Sheet</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Design your 75-question or 90-question PCM layout with custom institute headers and download a crisp A4 vector PDF in seconds.
          </p>
          <a
            href="https://omrwallah.in/creator"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                if (onSelectTemplate) onSelectTemplate('jee-style-90');
                else onNavigate('creator');
              }
            }}
            className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
          >
            Create Engineering Mock Sheet
          </a>
        </div>
      </div>
    </div>
  );
};
