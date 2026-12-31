import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Printer,
  Download,
  HelpCircle,
  Sparkles,
  Clock,
  ClipboardCheck,
  Calculator,
  BookOpen,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { OMR_PREVIEW_IMAGE_HEIGHT, OMR_PREVIEW_IMAGE_WIDTH } from '../../data/staticPdfs';
import { trackOMREvent } from '../../utils/analytics';
import { notifyPdfDownloaded } from '../../utils/postDownloadBanner';

interface ExamPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const NeetOMRGuidePage: React.FC<ExamPageProps> = ({ onNavigate, onSelectTemplate }) => {
  // Free download roke bina: click par tracking + post-download bar
  // (free NEET practice + Test Pass) dikhta hai, download apne aap chalta hai.
  const handleNeetDownload = (questions: number) => {
    const eventParams = {
      template_id: `neet-${questions}`,
      exam_type: 'NEET',
      question_count: questions,
      options_count: 4,
      source_page: 'neet-omr-sheet',
      action_type: 'static_pdf',
    };
    trackOMREvent('pdf_downloaded', eventParams);
    trackOMREvent('template_downloaded', eventParams);
    notifyPdfDownloaded({
      id: `neet-${questions}`,
      name: `NEET ${questions}Q Practice`,
      questionsCount: questions,
      optionsCount: 4,
      durationMinutes: 180,
      examType: 'NEET',
      sourcePage: 'neet-omr-sheet',
    });
  };
  const faqs = [
    {
      q: 'What is the structure of the NEET UG OMR sheet?',
      a: 'Under the current NTA NEET UG pattern (2025 onwards), the exam contains 180 compulsory multiple-choice questions for 720 marks in 180 minutes (3 hours) — Physics (45), Chemistry (45), and Biology (90: Botany and Zoology), with +4 for correct answers, -1 for wrong answers, and no optional Section B.',
    },
    {
      q: 'Which pen should be used for NEET OMR bubbling?',
      a: 'A blue or black ballpoint pen with a medium tip (0.7mm to 1.0mm) is standard for OMR exams. Never use gel pens, ink pens, sketch pens, or pencils because liquid ink bleeds through paper fibers and light pencil marks can fall below optical scanner thresholds.',
    },
    {
      q: 'How much time should I reserve for bubbling in NEET?',
      a: 'Experienced educators recommend allocating 20 to 25 minutes across the 3-hour exam for bubbling, using a subject-batch strategy (such as solving and bubbling Biology first, then Chemistry, then Physics, or every 20–30 questions) rather than leaving all 180 bubbles for the last 15 minutes.',
    },
    {
      q: 'What happens if I darken two bubbles for the same question in NEET?',
      a: 'Marking more than one bubble in a single question row is treated as an incorrect response by optical evaluation scanners and attracts a -1 negative mark. Never use whitener fluid, blades, or erasers on an OMR sheet, as damaged paper can jam scanners or invalidate the response.',
    },
    {
      q: 'How is the NEET UG final score calculated with +4/-1 marking?',
      a: 'Your NEET UG raw score equals (Number of Correct Answers × 4) minus (Number of Incorrect Answers × 1). Unattempted questions carry 0 marks. For example, 155 correct, 15 incorrect, and 10 unattempted questions yields (155 × 4) - 15 = 605 out of 720 marks.',
    },
    {
      q: 'Are 200-question NEET OMR sheets still relevant for practice?',
      a: 'NTA removed the optional Section B (200-question) layout starting with NEET UG 2025 and restored 180 compulsory questions in 180 minutes. However, legacy 200-question blank OMR PDFs remain available on OMRWallah for students solving 2021–2024 previous-year question papers and older coaching test series.',
    },
    {
      q: 'How should I print the 180-question NEET OMR PDF at home?',
      a: 'Print on standard white A4 paper (210mm × 297mm, 75–80 GSM) using monochrome black-and-white settings and select "Actual Size" (100% scale) in your print dialog. Avoid "Fit to Page" scaling so the 4-corner optical registration marks and bubble rows remain crisp and accurately aligned.',
    },
    {
      q: 'Is this an official NTA NEET OMR sheet?',
      a: 'No. This is an independent educational practice sheet created by OMRWallah for student mock preparation and self-assessment. We have no affiliation with the National Testing Agency (NTA).',
    },
  ];

  const relatedExamsAndTools = [
    {
      title: 'NEET PYQ Practice Library',
      desc: 'Browse NEET previous year papers or open your own NEET question paper PDF privately in Split-View OMR mode.',
      route: 'pyq/neet',
      path: 'pyq/neet',
      tag: 'PYQ Hub',
    },
    {
      title: 'Free Mock Tests & Custom Builder',
      desc: 'Attempt timed mock tests or assemble custom subject-wise practice drills completely free.',
      route: 'mock-tests',
      path: 'mock-tests',
      tag: 'Mock Hub',
    },
    {
      title: 'JEE Mock OMR Sheet',
      desc: 'PCM engineering entrance layout with 75 compulsory questions (MCQs + numerical value) and offline coaching practice tips.',
      route: 'jee-omr-sheet',
      path: 'jee-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'CUET 50Q OMR Sheet',
      desc: 'Standardized 50-question double-column practice sheet for CUET UG domain mock tests.',
      route: 'cuet-omr-sheet',
      path: 'cuet-omr-sheet',
      tag: 'Related Exam',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Create custom question count answer sheets with personalized coaching headers and roll number grids.',
      route: 'creator',
      path: 'creator',
      tag: 'Custom Builder',
    },
    {
      title: 'Free OMR Sheet Templates',
      desc: 'Preview ready-made NEET 180Q, JEE 75Q (Legacy 90Q), SSC 100Q, CTET 150Q, and school exam A4 OMR templates.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'OMR Sheet PDF Download',
      desc: 'Download printable vector A4 PDF sheets calibrated for 25, 50, 100, 150, 180, and 200 questions.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'Online OMR Practice Simulator',
      desc: 'Run a timed 180-minute NEET digital bubbling mock with automatic +4/-1 score calculation.',
      route: 'practice',
      path: 'practice',
      tag: 'Timed Practice',
    },
    {
      title: 'All Competitive Exam OMR Sheets',
      desc: 'Browse our full catalog of exam-specific mock practice sheets and templates.',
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
            { label: 'NEET OMR Guide' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Header */}
        <div className="text-center space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>NEET UG PRACTICE &amp; FORMAT GUIDE • 180 COMPULSORY QUESTIONS</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            NEET OMR Sheet Format &amp; Practice Guide (180 Questions)
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Master the official pen-and-paper NTA NEET UG 180-question OMR pattern (45 Physics, 45 Chemistry, 90 Biology; 720 marks; 180 minutes; +4/-1 marking; no optional Section B). Download print-ready A4 180Q or legacy 200Q mock sheets, customize layouts in our{' '}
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
            , or browse ready-to-print{' '}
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
            </a>{' '}
            and{' '}
            <a
              href="https://omrwallah.in/omr-exams"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-exams');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              competitive exam OMR sheets
            </a>
            .
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href="/pdfs/omr-sheet-180-questions.pdf"
              download="omr-sheet-180-questions.pdf" onClick={() => handleNeetDownload(180)}
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <span>Download 180Q Practice PDF</span>
              <Download className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('neet-style-180');
                  else onNavigate('creator');
                }
              }}
              className="px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-bold text-sm rounded-xl border border-indigo-200 shadow-xs transition"
            >
              Customize NEET 180Q Sheet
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

        {/* Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-900 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Informational Notice:</strong> OMRWallah is an independent educational practice platform. This guide and our downloadable templates are unofficial mock materials intended solely for student exam readiness and coaching test series. OMRWallah is not affiliated with, endorsed by, or authorized by the National Testing Agency (NTA).
          </p>
        </div>

        {/* Crawlable 180Q Practice OMR Sheet Preview */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <figure className="md:col-span-5 flex flex-col items-center">
              <div className="w-full max-w-[290px] bg-slate-50 border border-slate-200 rounded-xl p-2 shadow-2xs">
                <img
                  src="/images/omr/omr-sheet-180-questions-preview.png"
                  alt="Printable A4 180-question NEET practice OMR answer sheet preview with A-D bubbles and roll number grid"
                  width={OMR_PREVIEW_IMAGE_WIDTH}
                  height={OMR_PREVIEW_IMAGE_HEIGHT}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-auto rounded-lg border border-slate-200 bg-white"
                />
              </div>
              <figcaption className="mt-2 text-[11px] sm:text-xs text-slate-600 text-center max-w-[290px]">
                Unofficial 180-question A4 practice OMR sheet preview (100% scale print-ready, +4/-1 mock layout — not affiliated with NTA).
              </figcaption>
            </figure>
            <div className="md:col-span-7 space-y-4">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                Preview: 180-Question Practice OMR Sheet (A4 Printable PDF)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Inspect the exact bubble spacing, 4-option A–D rows, roll number grid, and corner alignment marks before printing at home. Print on standard white A4 paper (75–80 GSM) at <strong>Actual Size (100% scale)</strong> with a monochrome black-and-white laser or inkjet setting.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <a
                  href="/pdfs/omr-sheet-180-questions.pdf"
                  download="omr-sheet-180-questions.pdf" onClick={() => handleNeetDownload(180)}
                  className="px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs sm:text-sm rounded-xl inline-flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download 180Q A4 PDF</span>
                </a>
                <a
                  href="/pdfs/omr-sheet-200-questions.pdf"
                  download="omr-sheet-200-questions.pdf" onClick={() => handleNeetDownload(200)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm rounded-xl border border-slate-300 inline-flex items-center gap-2 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>Legacy 200Q PDF (2021–24)</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Complete NEET UG Exam Pattern Table */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              NEET UG Exam Pattern &amp; Subject-Wise Distribution (180 Compulsory Questions)
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>180 Minutes (3 Hours) • 720 Marks • Offline OMR</span>
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            NEET UG is India&apos;s largest single-day offline pen-and-paper OMR entrance examination for MBBS, BDS, AYUSH, and B.Sc. Nursing admissions. Starting from the 2025 examination cycle, NTA restored the pre-COVID structure of 180 compulsory multiple-choice questions to be completed in 180 minutes (exactly 1 minute per question on average), removing the optional Section B format and the extra 20 minutes.
          </p>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Question Range</th>
                  <th className="py-3 px-4">Compulsory Qs</th>
                  <th className="py-3 px-4">Max Marks</th>
                  <th className="py-3 px-4">Weightage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Physics</td>
                  <td className="py-2.5 px-4">Q1 – Q45</td>
                  <td className="py-2.5 px-4">45 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">180 Marks</td>
                  <td className="py-2.5 px-4">25%</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Chemistry</td>
                  <td className="py-2.5 px-4">Q46 – Q90</td>
                  <td className="py-2.5 px-4">45 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">180 Marks</td>
                  <td className="py-2.5 px-4">25%</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Biology — Botany</td>
                  <td className="py-2.5 px-4">Q91 – Q135</td>
                  <td className="py-2.5 px-4">45 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">180 Marks</td>
                  <td className="py-2.5 px-4">25%</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Biology — Zoology</td>
                  <td className="py-2.5 px-4">Q136 – Q180</td>
                  <td className="py-2.5 px-4">45 MCQs</td>
                  <td className="py-2.5 px-4 font-semibold">180 Marks</td>
                  <td className="py-2.5 px-4">25%</td>
                </tr>
                <tr className="bg-indigo-50/60 font-bold text-slate-900">
                  <td className="py-3 px-4">Total (NEET UG)</td>
                  <td className="py-3 px-4">Q1 – Q180</td>
                  <td className="py-3 px-4">180 MCQs</td>
                  <td className="py-3 px-4">720 Marks</td>
                  <td className="py-3 px-4">100%</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Physics</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q1–45 • Mechanics, Electrodynamics, Optics &amp; Modern Physics (180 Marks).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Chemistry</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q46–90 • Physical, Organic &amp; Inorganic NCERT syllabus (180 Marks).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Botany (Biology I)</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q91–135 • Plant Physiology, Genetics, Ecology &amp; Cell Biology (180 Marks).</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <span className="text-xs font-bold text-[#1E1B4B] uppercase">Zoology (Biology II)</span>
              <h3 className="font-bold text-slate-900 text-base">45 Questions</h3>
              <p className="text-xs text-slate-600">Q136–180 • Human Physiology, Biotechnology &amp; Reproduction (180 Marks).</p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Legacy 200-Question Pattern Note:</strong> If you are solving 2021–2024 past NEET question papers or older coaching booklets containing Section A (35 Qs) + Section B (15 Qs, attempt any 10) per subject, download our blank{' '}
            <a
              href="/pdfs/omr-sheet-200-questions.pdf"
              download="omr-sheet-200-questions.pdf" onClick={() => handleNeetDownload(200)}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              200-Question Blank OMR PDF
            </a>{' '}
            from the{' '}
            <a
              href="https://omrwallah.in/omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-pdf');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              Blank OMR Sheet PDF library
            </a>
            .
          </p>
        </section>

        {/* Marking Scheme & Score Calculation */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              NEET UG Marking Scheme &amp; Negative Marking Impact (+4 / -1)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-emerald-700">+4 Marks</div>
              <h3 className="font-bold text-slate-900 text-sm">Correct Response</h3>
              <p className="text-xs text-slate-600">Awarded when only the single correct option bubble (1/2/3/4 or A/B/C/D) is darkened completely.</p>
            </div>
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-rose-700">-1 Mark</div>
              <h3 className="font-bold text-slate-900 text-sm">Wrong or Double-Bubbled</h3>
              <p className="text-xs text-slate-600">Deducted for every incorrect choice AND whenever more than one bubble is darkened in the same row.</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="text-2xl font-black text-slate-700">0 Marks</div>
              <h3 className="font-bold text-slate-900 text-sm">Unattempted / Blank Row</h3>
              <p className="text-xs text-slate-600">No penalty for leaving a question blank when you cannot eliminate at least two distractors.</p>
            </div>
          </div>

          <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <p>
              <strong>Raw Score Formula:</strong> <code className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-xs">Total Score = (Correct × 4) − (Incorrect × 1)</code>.
            </p>
            <p>
              <strong>Why Accuracy Beats Blind Guessing:</strong> Because every wrong answer costs 5 potential marks relative to a correct one (+4 lost plus -1 penalty), even 12 careless bubbling or guessing errors drop your score by 60 marks—often shifting All India Rank by tens of thousands of places. Practicing with timed negative-marking evaluation on our{' '}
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
              trains you to identify your safe attempt threshold before exam day.
            </p>
          </div>
        </section>

        {/* OMR Sheet Structure & Candidate Details Guide */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              How to Fill the NEET OMR Answer Sheet (Side 1 &amp; Side 2 Checklist)
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            In the real NEET examination hall, you receive a carbonless two-copy OMR sheet (Original Copy + Office Copy attached underneath). Press firmly enough with a smooth ballpoint pen so the impression transfers cleanly without tearing the paper.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Roll Number &amp; Test Booklet Number Grids</h3>
              <p className="leading-relaxed">Write your 10-digit Roll Number and 7-digit Test Booklet Number inside the top boxes first, then darken the matching digit (0–9) column by column directly underneath each box. Verify the printed Test Booklet Code (e.g., Q1, R2, S3) matches your question paper cover.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">2. Candidate Signature &amp; Running Handwriting</h3>
              <p className="leading-relaxed">Fill in your name, father&apos;s name, and mother&apos;s name in CAPITAL LETTERS inside the designated boxes, sign in running hand inside the signature box (matching your admit card), and ensure the invigilator signs before handing over the sheet.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Keep Timing Tracks &amp; Barcodes Spotless</h3>
              <p className="leading-relaxed">Never fold, staple, crease, or do rough math calculations anywhere on the OMR sheet—especially near the black edge timing markers and corner registration squares that optical readers rely on to align row coordinates.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">4. Complete, Uniform Bubble Darkening</h3>
              <p className="leading-relaxed">Avoid ticks, crosses, half-filled circles, or tiny center dots. Darken each intended circle evenly to the inner perimeter using a medium-tip ballpoint pen so optical sensors register full density immediately.</p>
            </div>
          </div>
        </section>

        {/* Actionable Bubbling & Time Management Strategies */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              180-Minute Time Management &amp; Top 4 Bubbling Strategies for NEET
            </h2>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-2.5 px-4">Exam Phase</th>
                  <th className="py-2.5 px-4">Target Subject</th>
                  <th className="py-2.5 px-4">Recommended Time</th>
                  <th className="py-2.5 px-4">Bubbling Checkpoint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Minutes 0 – 50</td>
                  <td className="py-2.5 px-4">Biology (Botany + Zoology, 90 Qs)</td>
                  <td className="py-2.5 px-4">45–50 mins</td>
                  <td className="py-2.5 px-4">Bubble Q91–135 after Botany, then Q136–180 after Zoology</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Minutes 50 – 100</td>
                  <td className="py-2.5 px-4">Chemistry (45 Qs)</td>
                  <td className="py-2.5 px-4">45–50 mins</td>
                  <td className="py-2.5 px-4">Bubble Q46–90 in one clean block right after Chemistry</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Minutes 100 – 165</td>
                  <td className="py-2.5 px-4">Physics (45 Qs)</td>
                  <td className="py-2.5 px-4">60–65 mins</td>
                  <td className="py-2.5 px-4">Bubble in batches of 15 questions (Q1–15, Q16–30, Q31–45)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Minutes 165 – 180</td>
                  <td className="py-2.5 px-4">Marked-for-Review &amp; Audit</td>
                  <td className="py-2.5 px-4">15 mins buffer</td>
                  <td className="py-2.5 px-4">Re-attempt starred numericals and verify Roll No. &amp; blank rows</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Adopt the Subject Batch Method</h3>
              <p className="text-xs leading-relaxed">Solve Biology completely in your question booklet, then bubble Biology all at once. This protects cognitive momentum, gives your mind a 4-minute reset between subjects, and prevents end-of-exam rush.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">2. Verify Subject Boundary Numbers</h3>
              <p className="text-xs leading-relaxed">Double-check question numbers at every transition (Q45, Q90, Q135, Q180) and every multiple of 5 so an unattempted question never shifts the remaining rows downward.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Spiral Inward or Outward</h3>
              <p className="text-xs leading-relaxed">Trace the circle perimeter lightly and fill inward in two quick circular strokes to darken the entire bubble in under 2 seconds without pushing ink outside the border.</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-slate-900">4. Finger Anchor Checkpoint</h3>
              <p className="text-xs leading-relaxed">Keep your non-writing index finger anchored on the question number in your booklet while your writing hand darkens the sheet. Read our{' '}
                <a
                  href="https://omrwallah.in/blog/how-to-practice-omr-before-exam"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate('blog/how-to-practice-omr-before-exam');
                    }
                  }}
                  className="text-[#1E1B4B] font-bold hover:underline"
                >
                  30-Day OMR Bubbling Routine
                </a>{' '}
                for structured speed drills.
              </p>
            </div>
          </div>
        </section>

        {/* Printing & Home Mock Calibration Checklist */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Printing Checklist for Home &amp; Coaching NEET Mock Tests
            </h2>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <span><strong>A4 Paper Size (210 × 297 mm):</strong> Use 75–80 GSM white copier paper so ballpoint pen pressure does not puncture or bleed through.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <span><strong>100% Actual Size Scaling:</strong> Disable &ldquo;Fit to Printable Area&rdquo; in Chrome or Adobe Acrobat so all 4 columns of 45 questions print sharply.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <span><strong>2:00 PM – 5:00 PM Simulation:</strong> Take at least 15–20 full-length printed OMR mocks during the official afternoon NEET slot to train biological focus.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <span><strong>Instant Error Log:</strong> After every test, separate conceptual errors from OMR bubbling mistakes (shift errors, double marks) to recover 15–30 free marks.</span>
            </li>
          </ul>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About NEET OMR Sheets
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
          examName="NEET"
          planLabel="All Govt Exam Pass ₹299"
          source="neet_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Exam OMR Sheets &amp; Tools"
          subtitle="Explore mock formats for engineering, central university, and competitive entrance exams."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />

        {/* CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Download Your Free NEET 180Q Practice Sheet</h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Get a crisp A4 black-and-white PDF format ready to print for your next full-length 3-hour mock exam, or customize headers in the OMR Creator.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate('neet-style-180');
                  else onNavigate('creator');
                }
              }}
              className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
            >
              Open NEET Template in Creator
            </a>
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="inline-block px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 font-bold text-sm rounded-xl transition shadow-xs"
            >
              Browse All OMR Templates
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
