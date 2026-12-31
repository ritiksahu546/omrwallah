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
import { MPPSC_OMR_FAQS } from '../../data/examGuideFaqs';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';

interface MppscOMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
}

export const MppscOMRGuidePage: React.FC<MppscOMRGuidePageProps> = ({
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

  const handleLaunchPractice = () => {
    if (onStartPractice) {
      onStartPractice({
        id: 'mppsc-prelims-100',
        name: 'MPPSC Prelims Practice OMR (100 Qs)',
        questionsCount: 100,
        durationMinutes: 120,
        optionsCount: 4,
        examType: 'MPPSC',
      });
    } else {
      onNavigate('practice');
    }
  };

  const relatedLinks = [
    {
      title: 'UPSC Prelims OMR Sheet (100 / 80 Qs)',
      desc: 'GS Paper I (100 Qs) aur CSAT Paper II (80 Qs) printable A4 mock sheets.',
      route: 'upsc-omr-sheet',
      path: 'upsc-omr-sheet',
      tag: 'Civil Services',
    },
    {
      title: 'SSC 100Q OMR Practice Guide',
      desc: 'Balanced 4-column 100-question mock format with State PSC comparison table.',
      route: 'ssc-omr-sheet',
      path: 'ssc-omr-sheet',
      tag: '100Q Guide',
    },
    {
      title: 'MPTET Varg 2 OMR Sheet',
      desc: 'Madhya Pradesh Varg 2 aspirants ke liye free blank printable A4 OMR PDF.',
      route: 'mptet-varg-2-omr-sheet',
      path: 'mptet-varg-2-omr-sheet',
      tag: 'MP State Exam',
    },
    {
      title: 'MPTET Varg 3 OMR Sheet',
      desc: 'Primary teacher offline mock tests ke liye printable blank PDFs aur practice guide.',
      route: 'mptet-varg-3-omr-sheet',
      path: 'mptet-varg-3-omr-sheet',
      tag: 'MP State Exam',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Free monochrome blank A4 answer sheets download karein bina login.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'OMR Sheet Creator',
      desc: '4-option (A–D) ya 5-option (A–E) custom mock sheet banayein aur PDF export karein.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen pt-4 pb-24 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'MPPSC OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • PAPER I &amp; PAPER II (100 Qs)</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            MPPSC Prelims OMR Sheet PDF – Free Download &amp; Practice
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            MPPSC State Service Prelims Paper I (General Studies) aur Paper II (General Aptitude) ki tayyari ke liye free 100-question, 4-column A–D monochrome A4 OMR sheet download karein. Bina signup PDF print karein, coaching mock header customize karein, ya 120-minute timed online OMR practice karein.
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
              onClick={() => handleOpenCreator('mppsc-prelims-100')}
              className="min-h-[44px] px-5 py-3 bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>MPPSC 100Q Template</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchPractice}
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
            <strong>Unofficial Practice Resource:</strong> OMRWallah ek independent educational platform hai aur Madhya Pradesh Public Service Commission (MPPSC) se affiliated ya endorsed nahi hai. Latest exam rules, marking scheme aur instructions ke liye hamesha official MPPSC notification verify karein. Abhi is website par published MPPSC PYQ papers available nahi hain — yeh page blank printable OMR sheets, Creator template aur online bubbling practice provide karta hai.
          </p>
        </div>

        {/* Sheet Cards */}
        <section aria-labelledby="mppsc-sheets-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <article className="ow-card p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
            <div className="sm:w-44 bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center shrink-0">
              <img
                src={blank100.previewImage}
                alt="Printable 100 questions blank 4-column A4 OMR sheet PDF preview for MPPSC Prelims practice"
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
                  Direct Static PDF • 100 Qs
                </span>
                <h2 id="mppsc-sheets-heading" className="text-lg font-extrabold text-[#0F172A]">
                  Blank 100-Question A4 OMR Sheet
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  4 clean columns of 25 questions each (Q1–25, Q26–50, Q51–75, Q76–100) with A–D bubbles, roll number matrix, and corner alignment marks. Paper I aur Paper II dono mock sets ke liye ready.
                </p>
              </div>
              <a
                href={blank100.pdfPath}
                download={blank100.pdfFilename}
                className="min-h-[44px] w-full px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                <span>Download 100Q Blank PDF</span>
              </a>
            </div>
          </article>

          <article className="ow-card p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200 px-2 py-0.5 rounded-md">
                  Pre-Configured Template
                </span>
                <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                  Unofficial Mock Format
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                MPPSC Prelims Practice OMR (100 Qs)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Paper I (General Studies) aur Paper II (General Aptitude) mock series ke liye custom header, 8-digit roll number grid, aur 120-minute reference duration ke saath pre-loaded template.
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>4-column A–D monochrome A4 layout ready for Xerox/laser printing</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Instant switch to 5-option (A–E) or custom question counts in Creator</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Free zero-watermark export — no account or login needed</span>
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleOpenCreator('mppsc-prelims-100')}
                className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <span>Customize in Creator</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <a
                href="https://omrwallah.in/blank-omr-sheet-pdf"
                onClick={(e) => handleInternalClick(e, 'blank-omr-sheet-pdf')}
                className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center transition"
              >
                All Blank PDFs
              </a>
            </div>
          </article>
        </section>

        {/* Reference Table from Verified Repo Templates */}
        <section className="ow-card p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              MPPSC Prelims Template Reference Summary
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>100 Qs • 120 Mins</span>
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-900 font-bold">
                  <th className="py-3 px-4">Field</th>
                  <th className="py-3 px-4">OMRWallah Template Default</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Papers Covered</td>
                  <td className="py-2.5 px-4">Paper I (General Studies) / Paper II (General Aptitude)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Question Grid</td>
                  <td className="py-2.5 px-4">100 MCQs • 4 Columns × 25 Rows • Options A–D</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Practice Duration</td>
                  <td className="py-2.5 px-4">120 Minutes (2 Hours)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">GS I Scoring Reference</td>
                  <td className="py-2.5 px-4">+2 marks / 0 (no negative marking reference in site PSC guide)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Note: Exact paper rules aur updates ke liye official MPPSC advertisement/instructions zaroor check karein.
          </p>
        </section>

        {/* Printing & Practice Steps */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              MPPSC OMR Practice &amp; Printing Steps
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Printer className="w-4 h-4 text-[#047857]" />
                <span>1. Print at 100% Scale</span>
              </div>
              <p>
                Plain white A4 paper par &ldquo;Actual Size&rdquo; (100%) select karein. &ldquo;Fit to Page&rdquo; disable rakhne se 4-column spacing aur bubbles crisp aate hain.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <PenTool className="w-4 h-4 text-[#047857]" />
                <span>2. Column-Wise Bubbling</span>
              </div>
              <p>
                Ek column (25 questions) solve karne ke baad bubbles cleanly fill karein, taaki last moment rush aur row-shift mistakes na hon.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-[#047857]" />
                <span>3. Ballpoint Pen Discipline</span>
              </div>
              <p>
                Blue ya black ballpoint pen se bubble ko completely darken karein. Roll number box aur booklet set series ko mock test mein bhi carefully verify karein.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              MPPSC Prelims OMR Sheet — Aksar Pooche Jaane Wale Sawal (FAQ)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MPPSC_OMR_FAQS.map((faq) => (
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
          examName="MPPSC"
          planLabel="All Govt Pass ₹299"
          source="mppsc_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related State PSC &amp; MP Exam Guides"
          subtitle="Explore UPSC Prelims, SSC 100Q, MPTET Varg 2 &amp; Varg 3, and printable blank PDFs."
          links={relatedLinks}
          onNavigate={onNavigate}
        />

        <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Apni MPPSC Prelims Mock Series Ke Liye Sheet Ready Karein
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            100-question blank A4 PDF abhi download karein ya OMR Creator mein coaching/test series title add karein — free aur bina signup.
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
              onClick={handleLaunchPractice}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition cursor-pointer"
            >
              Start 100Q Online Practice
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
