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

export const SscOMRGuidePage: React.FC<ExamPageProps> = ({ onNavigate, onSelectTemplate }) => {
  const faqs = [
    {
      q: 'What is the standard 100-question format used for SSC and State PSC practice?',
      a: 'A 100-question layout is typically arranged in 4 clean columns of 25 questions each (Q1–25, Q26–50, Q51–75, Q76–100), aligning directly with the four 25-question sections of SSC CGL and CHSL Tier-1: General Intelligence & Reasoning, General Awareness, Quantitative Aptitude, and English Comprehension.',
    },
    {
      q: 'Are SSC CGL and CHSL conducted online or on paper OMR sheets?',
      a: 'Official SSC CGL, CHSL, CPO, and MTS exams are conducted in online Computer-Based Examination (CBE) mode. However, State Civil Services (UPPSC, BPSC, MPPSC, RPSC, HPSC), police constable/SI recruitment exams, and thousands of offline coaching test series across India use physical 100-question and 150-question paper OMR sheets.',
    },
    {
      q: 'What is the marking scheme for SSC CGL Tier-1 vs State PSC Prelims?',
      a: 'SSC CGL and CHSL Tier-1 award +2 marks for each correct answer and deduct -0.50 marks (one-fourth negative marking) for each wrong answer across 100 MCQs (200 marks in 60 minutes). State PSC exams vary by commission — for example, UPSC/UPPSC/BPSC typically use 1/3rd negative marking, while MPPSC Prelims carries no negative marking.',
    },
    {
      q: 'Can I download the 100-question practice sheet in A4 PDF without login?',
      a: 'Yes, OMRWallah provides a free, instant 100-question black-and-white A4 vector PDF format ready to download and print on any home, office, or Xerox printer with zero watermarks or signup.',
    },
    {
      q: 'How do I complete 100 questions in 60 minutes without bubbling errors?',
      a: 'Keep your speed high by solving General Awareness and English first (together taking 16–20 minutes for 50 questions), followed by Reasoning (16–18 minutes) and Quantitative Aptitude (22–25 minutes). In offline 100Q OMR mocks, bubble each 25-question column right after completing that subject so you never lose track of rows.',
    },
    {
      q: 'Can I create a 5-option (A–E) OMR sheet for State PSC or RPSC exams?',
      a: 'Yes. Commissions like RPSC and certain State PSC exams include a mandatory 5th option (Option E for unattempted questions). You can switch from 4 options (A–D) to 5 options (A–E) in one click inside the OMRWallah Creator.',
    },
    {
      q: 'What printer settings keep 100-question OMR sheets crisp for scanning?',
      a: 'Always print on standard 70–80 GSM white A4 paper at "Actual Size" (100% scale) in black-and-white mode. Avoid shrinking or "Fit to Page" so the 4-column spacing, roll number grid, and corner alignment markers remain accurate.',
    },
    {
      q: 'Is OMRWallah associated with the Staff Selection Commission (SSC)?',
      a: 'No. OMRWallah is an independent educational tool for student preparation and has no affiliation with SSC, UPSC, State PSCs, or government recruitment boards.',
    },
  ];

  const relatedExamsAndTools = [
    {
      title: 'SSC CGL Online CBT Simulator',
      desc: 'Practice bilingual English/Hindi Computer-Based Test papers with a 5-state question palette and instant answer review.',
      route: 'cbt/ssc-cgl',
      path: 'cbt/ssc-cgl',
      tag: 'CBT Practice',
    },
    {
      title: 'SSC CGL Mock Tests & Drills',
      desc: 'Attempt timed SSC mock tests and custom topic-wise practice sessions with automatic negative marking.',
      route: 'mock-tests/ssc-cgl',
      path: 'mock-tests/ssc-cgl',
      tag: 'Mock Tests',
    },
    {
      title: 'CTET 150Q OMR Sheet',
      desc: '150-question mock format for Central Teacher Eligibility Test and State TET exams.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'All Competitive Exam OMR Sheets',
      desc: 'Explore mock formats for NEET UG, JEE Main, CTET, CUET, and government exams.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Customize your own 100-question or 150-question sheet with roll code grids and 4 or 5 options.',
      route: 'creator',
      path: 'creator',
      tag: 'Custom Builder',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Preview 100-question 4-column SSC/PSC templates, 5-option sheets, UPSC Prelims, and school OMR layouts.',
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
      desc: 'Practice 60-minute timed 100-question mock drills with automatic negative marking.',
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
            { label: 'SSC 100Q OMR Guide' },
          ]}
          onNavigate={onNavigate}
        />

        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>GOVERNMENT EXAM PREP • 100 QUESTIONS • 4 COLUMNS</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            SSC &amp; State PSC 100-Question OMR Practice Guide
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Download and print standard 100-question A4 OMR answer sheets (4 balanced columns of 25 questions) for SSC CGL, CHSL, MTS, Police Recruitment, and State Public Service Commission mock practice. Customize roll numbers, 5-option grids, or coaching branding in our{' '}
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
            </a>
            .
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="/pdfs/omr-sheet-100-questions.pdf"
              download="omr-sheet-100-questions.pdf"
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <span>Download 100Q Practice PDF</span>
              <Download className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('ssc-style-100');
                  else onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-bold text-sm rounded-xl border border-indigo-200 shadow-xs transition"
            >
              Customize 100Q Sheet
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
            <strong>Informational Notice:</strong> OMRWallah is an independent educational tool. This mock practice sheet is designed for personal study and offline coaching tests. We have no affiliation with SSC, UPSC, State PSCs, or any government recruitment board.
          </p>
        </div>

        {/* Complete 100-Question SSC Tier-1 & State PSC Table */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Standard 100-Question Exam Pattern &amp; 4-Column OMR Layout
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>60 Mins (SSC Tier-1) • 100 Qs • 200 Marks</span>
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            The 100-question 4-column A4 OMR layout is the most versatile answer sheet format in Indian government exam preparation. Each vertical column holds exactly 25 questions, cleanly separating the four sections of SSC CGL and CHSL Tier-1 while also serving State Civil Services Prelims (UPSC GS Paper I, MPPSC, BPSC, UPPSC) and state police recruitment tests.
          </p>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-3 px-4">OMR Column</th>
                  <th className="py-3 px-4">Question Range</th>
                  <th className="py-3 px-4">SSC CGL / CHSL Tier-1 Section</th>
                  <th className="py-3 px-4">Questions</th>
                  <th className="py-3 px-4">Max Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-[#1E1B4B]">Column 1</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">Q1 – Q25</td>
                  <td className="py-2.5 px-4">General Intelligence &amp; Reasoning</td>
                  <td className="py-2.5 px-4">25 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">50 Marks</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-[#1E1B4B]">Column 2</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">Q26 – Q50</td>
                  <td className="py-2.5 px-4">General Awareness &amp; Static GK</td>
                  <td className="py-2.5 px-4">25 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">50 Marks</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-[#1E1B4B]">Column 3</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">Q51 – Q75</td>
                  <td className="py-2.5 px-4">Quantitative Aptitude</td>
                  <td className="py-2.5 px-4">25 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">50 Marks</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-[#1E1B4B]">Column 4</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">Q76 – Q100</td>
                  <td className="py-2.5 px-4">English Comprehension</td>
                  <td className="py-2.5 px-4">25 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">50 Marks</td>
                </tr>
                <tr className="bg-indigo-50/60 font-bold text-slate-900">
                  <td className="py-3 px-4" colSpan={2}>Total (Tier-1 Format)</td>
                  <td className="py-3 px-4">4 Balanced Sections (60 Minutes)</td>
                  <td className="py-3 px-4">100 MCQs</td>
                  <td className="py-3 px-4">200 Marks</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Column 1 (Q1–25)</span>
              <h3 className="font-bold text-slate-900 text-base">General Intelligence &amp; Reasoning</h3>
              <p className="text-xs text-slate-600">Analogy, number series, syllogism, coding-decoding, and mirror/paper-folding figures.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Column 2 (Q26–50)</span>
              <h3 className="font-bold text-slate-900 text-base">General Awareness &amp; GS</h3>
              <p className="text-xs text-slate-600">Indian Polity, History, Geography, Economy, General Science, and Current Affairs.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Column 3 (Q51–75)</span>
              <h3 className="font-bold text-slate-900 text-base">Quantitative Aptitude</h3>
              <p className="text-xs text-slate-600">Percentage, ratio, profit &amp; loss, geometry, trigonometry, mensuration, and DI.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Column 4 (Q76–100)</span>
              <h3 className="font-bold text-slate-900 text-base">English / State Language</h3>
              <p className="text-xs text-slate-600">Cloze test, error spotting, active-passive voice, idioms, and vocabulary comprehension.</p>
            </div>
          </div>
        </section>

        {/* Marking Schemes Across SSC & State PSC Exams */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Marking Scheme Comparison: SSC Tier-1, SSC Tier-2 &amp; State PSC Prelims
            </h2>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-2.5 px-4">Examination</th>
                  <th className="py-2.5 px-4">Official Mode</th>
                  <th className="py-2.5 px-4">Questions</th>
                  <th className="py-2.5 px-4">Correct / Wrong</th>
                  <th className="py-2.5 px-4">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">SSC CGL / CHSL Tier-1</td>
                  <td className="py-2.5 px-4">Online CBE</td>
                  <td className="py-2.5 px-4">100 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">+2 / -0.50</td>
                  <td className="py-2.5 px-4">60 Mins</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">SSC CGL Tier-2 (Paper I)</td>
                  <td className="py-2.5 px-4">Online CBE</td>
                  <td className="py-2.5 px-4">150 MCQs (incl. Computer)</td>
                  <td className="py-2.5 px-4 font-semibold">+3 / -1.00</td>
                  <td className="py-2.5 px-4">135 Mins</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">UPSC CSE Prelims (GS I)</td>
                  <td className="py-2.5 px-4">Offline OMR</td>
                  <td className="py-2.5 px-4">100 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">+2 / -0.66 (1/3rd)</td>
                  <td className="py-2.5 px-4">120 Mins</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">MPPSC Prelims (GS I)</td>
                  <td className="py-2.5 px-4">Offline OMR</td>
                  <td className="py-2.5 px-4">100 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">+2 / 0 (No Negative)</td>
                  <td className="py-2.5 px-4">120 Mins</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">UPPSC / BPSC / RPSC Prelims</td>
                  <td className="py-2.5 px-4">Offline OMR</td>
                  <td className="py-2.5 px-4">150 MCQs (4 or 5 options)</td>
                  <td className="py-2.5 px-4 font-semibold">1/3rd Negative</td>
                  <td className="py-2.5 px-4">120 Mins</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            <strong>Score Calculation Tip:</strong> In SSC CGL Tier-1, 82 correct and 10 wrong answers yields <code className="bg-slate-100 px-2 py-0.5 rounded font-mono text-xs">(82 × 2) − (10 × 0.5) = 159 / 200</code>. Because Tier-1 is qualifying in SSC CGL and cutoffs stay tight, keeping accuracy above 88% in Reasoning and English while avoiding wild guesses in General Awareness is critical.
          </p>
        </section>

        {/* 60-Minute Speed Plan & Offline OMR Tips */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              60-Minute Pacing Plan &amp; Offline OMR Filling Best Practices
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Start with General Awareness (7–8 mins)</h3>
              <p>You either know a static GK or current affairs fact immediately or you do not. Clear all 25 GA questions in under 8 minutes without overthinking, freeing precious time for Quantitative Aptitude.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">2. Finish English Comprehension Next (10–12 mins)</h3>
              <p>Move briskly through vocabulary, error detection, and cloze passages. Mark Column 4 (Q76–100) right after finishing English to stay synchronized with the column boundaries.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Tackle Reasoning with a 45-Second Cap (16–18 mins)</h3>
              <p>If a number-series or missing-number puzzle does not click within 45 seconds, circle it in your question booklet and move on. Never sacrifice 4 easy arithmetic questions for 1 stubborn puzzle.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">4. Reserve 22–25 Minutes for Quantitative Aptitude</h3>
              <p>Use your remaining time cleanly on Quantitative Aptitude (Q51–75), solving direct arithmetic and DI sets before multi-step geometry. In State PSC 2-hour offline exams, bubble column by column with a blue or black ballpoint pen.</p>
            </div>
          </div>

          <div className="p-4 bg-indigo-50/70 border border-indigo-200/80 rounded-xl text-xs sm:text-sm text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <Printer className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <span>
                Need 150-question sheets for UPPSC, BPSC, or teacher recruitment exams? Explore our{' '}
                <a
                  href="https://omrwallah.in/ctet-omr-sheet"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('ctet-omr-sheet');
                    }
                  }}
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  150-Question CTET / TET OMR Guide
                </a>{' '}
                or browse the{' '}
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
                  Free OMR Templates Library
                </a>
                .
              </span>
            </div>
            <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 hidden sm:block" />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About SSC &amp; State PSC OMR Sheets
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
          examName="SSC"
          planLabel="All Govt Exam Pass ₹299"
          source="ssc_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Exam OMR Sheets &amp; Tools"
          subtitle="Explore mock formats for teacher recruitment, central exams, and test practice."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />

        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Get Your Free 100-Question OMR Sheet Now</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            100% free black-and-white A4 vector PDF download without watermarks, or customize headers and 5-option grids in our Creator.
          </p>
          <a
            href="https://omrwallah.in/creator"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                if (onSelectTemplate) onSelectTemplate('ssc-style-100');
                else onNavigate('creator');
              }
            }}
            className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
          >
            Open 100Q Template
          </a>
        </div>
      </div>
    </div>
  );
};
