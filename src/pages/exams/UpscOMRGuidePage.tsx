import React from 'react';
import {
  AlertTriangle,
  Download,
  ArrowRight,
  HelpCircle,
  Sparkles,
  CheckCircle2,
  Play,
  ClipboardCheck,
  PenTool,
  Printer,
  Layers,
  Clock,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { UPSC_OMR_FAQS } from '../../data/examGuideFaqs';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';

interface UpscOMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
}

export const UpscOMRGuidePage: React.FC<UpscOMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
}) => {
  const blank100 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 100)!;

  const handleInternalClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  const handleOpenCreator = (templateId: string) => {
    if (onSelectTemplate) {
      onSelectTemplate(templateId);
    } else {
      onNavigate('creator');
    }
  };

  const handleLaunchPractice = (
    id: string,
    name: string,
    questionsCount: number
  ) => {
    if (onStartPractice) {
      onStartPractice({
        id,
        name,
        questionsCount,
        durationMinutes: 120,
        optionsCount: 4,
        examType: 'UPSC',
      });
    } else {
      onNavigate('practice');
    }
  };

  const relatedLinks = [
    {
      title: 'MPPSC Prelims OMR Sheet (100 Qs)',
      desc: '100-question 4-column A–D practice sheet for MPPSC State Service Prelims Paper I & II.',
      route: 'mppsc-omr-sheet',
      path: 'mppsc-omr-sheet',
      tag: 'State PSC',
    },
    {
      title: 'SSC 100Q OMR Practice Guide',
      desc: 'Balanced 4-column 100-question mock layout with negative marking comparison notes.',
      route: 'ssc-omr-sheet',
      path: 'ssc-omr-sheet',
      tag: '100Q Guide',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Free black-and-white printable A4 blank answer sheets ready for instant download.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'OMR Sheet Creator',
      desc: 'Customize UPSC GS I (100 Qs), CSAT (80 Qs), roll number digits, and test titles.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
    {
      title: 'Online OMR Practice Simulator',
      desc: 'Timed digital OMR sheet with instant evaluation for self-study mock tests.',
      route: 'practice',
      path: 'practice',
      tag: 'Simulator',
    },
    {
      title: 'All Competitive Exam Guides',
      desc: 'Browse NEET, JEE, SSC, CUET, CTET, REET, UPTET, MPPSC, and school entrance guides.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen pt-4 pb-24 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'UPSC OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • GS PAPER I (100 Qs) &amp; CSAT (80 Qs)</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            UPSC Prelims OMR Sheet PDF – Free Download &amp; Practice
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            UPSC Civil Services Prelims (GS Paper I &amp; CSAT Paper II) ke liye crisp monochrome A4 OMR practice sheets. Download the free 100-question blank A4 PDF, open the pre-configured UPSC GS I (100 Qs) or CSAT (80 Qs) template in the OMR Creator, or sharpen your 120-minute bubbling discipline with online timed practice.
          </p>

          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <a
              href={blank100.pdfPath}
              download={blank100.pdfFilename}
              className="min-h-[44px] px-5 py-3 bg-[#047857] hover:bg-[#065F46] text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download Blank 100Q PDF</span>
            </a>
            <button
              type="button"
              onClick={() => handleOpenCreator('upsc-prelims-100')}
              className="min-h-[44px] px-5 py-3 bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>UPSC GS I Template (100 Qs)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleLaunchPractice('upsc-prelims-100', 'UPSC Prelims GS I (100 Qs)', 100)
              }
              className="min-h-[44px] px-5 py-3 bg-white hover:bg-emerald-50 text-[#0F172A] font-extrabold text-sm rounded-xl border border-slate-300 shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 text-[#047857]" />
              <span>Online 100Q Practice</span>
            </button>
          </div>
        </header>

        {/* Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-950 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Unofficial Practice Resource:</strong> OMRWallah is an independent educational tool and is not affiliated with, endorsed by, or representing the Union Public Service Commission (UPSC). Always verify current examination instructions, pen rules, and marking details in the latest official UPSC notification. UPSC CSE Prelims GS and CSAT previous year papers are live in the PYQ and CBT libraries — 1 demo paper is free after registration, remaining papers unlock with the All Govt Test Pass.
          </p>
        </div>

        {/* GS Paper I & CSAT Paper II Template Cards */}
        <section aria-labelledby="upsc-sheets-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* GS I Card */}
          <article className="ow-card p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
            <div className="sm:w-44 bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center shrink-0">
              <img
                src={blank100.previewImage}
                alt="Printable 100 questions blank 4-column A4 OMR sheet PDF preview for UPSC Prelims GS Paper I practice"
                width={blank100.imageWidth}
                height={blank100.imageHeight}
                loading="eager"
                decoding="async"
                className="w-[128px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
              />
              <span className="mt-2 text-[11px] font-semibold text-slate-600 text-center">
                100Q 4-Col A4 (B&amp;W)
              </span>
            </div>
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-[#047857] border border-emerald-200 px-2 py-0.5 rounded-md">
                  GS Paper I • 100 Qs • 120 Mins
                </span>
                <h2 id="upsc-sheets-heading" className="text-lg font-extrabold text-[#0F172A]">
                  UPSC Prelims GS I (100 Qs)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Balanced 4-column A–D monochrome A4 layout matching standard 100-question Prelims GS Paper I mock practice (200 marks, 1/3rd negative marking reference, black ballpoint pen recommended).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={blank100.pdfPath}
                  download={blank100.pdfFilename}
                  className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Blank 100Q PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleOpenCreator('upsc-prelims-100')}
                  className="min-h-[44px] px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer transition"
                >
                  <span>Customize</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>

          {/* CSAT Paper II Card */}
          <article className="ow-card p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200 px-2 py-0.5 rounded-md">
                  CSAT Paper II • 80 Qs • 120 Mins
                </span>
                <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                  Unofficial Mock Template
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Custom Blank 80-Question OMR (CSAT Practice)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Apne Aptitude / CSAT Paper II mock tests ke liye clean 80-question blank template (120 minutes, A–D bubbles) directly OMR Creator mein open karein aur zero-watermark A4 PDF export karein.
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Neutral 80-question monochrome layout suitable for CSAT Paper II mocks</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Editable roll number digits, test series code &amp; instructions</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Instant browser PDF download &amp; online 80Q timer mode</span>
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleOpenCreator('custom-blank-omr')}
                className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <span>Open 80Q CSAT Template</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  handleLaunchPractice('custom-blank-omr', 'UPSC CSAT Paper II (80 Qs)', 80)
                }
                className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-emerald-50 text-slate-800 border border-slate-200 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Play className="w-3.5 h-3.5 text-[#047857]" />
                <span>Practice 80Q</span>
              </button>
            </div>
          </article>
        </section>

        {/* Reference Table from Verified Repo Templates */}
        <section className="ow-card p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              UPSC Prelims Practice Template Reference
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>120 Mins per Paper</span>
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-900 font-bold">
                  <th className="py-3 px-4">Paper Template</th>
                  <th className="py-3 px-4">Questions</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Template Reference Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">GS Paper I</td>
                  <td className="py-2.5 px-4">100 MCQs (4-col A–D)</td>
                  <td className="py-2.5 px-4">120 Minutes</td>
                  <td className="py-2.5 px-4">200 marks • +2 / −0.66 (1/3rd negative) • Black ballpoint pen</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">CSAT Paper II</td>
                  <td className="py-2.5 px-4">80 MCQs (A–D)</td>
                  <td className="py-2.5 px-4">120 Minutes</td>
                  <td className="py-2.5 px-4">Blank 80Q template suitable for Aptitude / CSAT mock tests</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Note: Figures above reflect OMRWallah&apos;s pre-built practice templates and existing scoring references. Always confirm latest exam rules, marks, and instructions in the official UPSC CSE notification.
          </p>
        </section>

        {/* Bubbling & Print Discipline */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Black Ballpoint Pen &amp; 4-Column Bubbling Checklist
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <PenTool className="w-4 h-4 text-[#047857]" />
                <span>1. Black Ballpoint Pen Only</span>
              </div>
              <p>
                Practice strictly with a medium-tip black ballpoint pen so your hand builds real shading pressure and speed without smudging the sheet.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-[#047857]" />
                <span>2. Fill After Each 25-Question Block</span>
              </div>
              <p>
                Avoid leaving all 100 bubbles for the final 5 minutes. Transfer each 25-question column or completed round calmly, checking every 5th question number against the booklet.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Printer className="w-4 h-4 text-[#047857]" />
                <span>3. Actual Size A4 Print</span>
              </div>
              <p>
                Print on 70–80 GSM plain white A4 sheets at 100% scale (&ldquo;Actual Size&rdquo;). Disable &ldquo;Fit to Page&rdquo; so the 4-column layout and roll number grid stay crisp and aligned.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Frequently Asked Questions — UPSC Prelims OMR Sheets
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {UPSC_OMR_FAQS.map((faq) => (
              <div
                key={faq.question}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-2xs"
              >
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <TestPassContextualCta
          examName="UPSC"
          planLabel="All Govt Pass ₹299"
          source="upsc_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Civil Services Guides &amp; OMR Tools"
          subtitle="Explore MPPSC Prelims, SSC 100Q layouts, blank A4 PDFs, and timed online practice."
          links={relatedLinks}
          onNavigate={onNavigate}
        />

        <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Print Clean UPSC Practice Sheets in Seconds
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            Download the free 100-question GS I blank sheet, customize CSAT (80 Qs), or simulate a timed 120-minute round online with zero signup.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={blank100.pdfPath}
              download={blank100.pdfFilename}
              className="min-h-[44px] px-5 py-2.5 bg-[#047857] hover:bg-[#059669] text-white font-bold text-sm rounded-xl transition inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download Blank 100Q PDF</span>
            </a>
            <button
              type="button"
              onClick={() => handleOpenCreator('custom-blank-omr')}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition cursor-pointer"
            >
              Open 80Q CSAT Template
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
