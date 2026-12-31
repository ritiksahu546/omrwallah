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
  ShieldCheck,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { NAVODAYA_FAQS } from '../../data/examGuideFaqs';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';

interface NavodayaOMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const NavodayaOMRGuidePage: React.FC<NavodayaOMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
}) => {
  const blank50 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 50)!;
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

  const relatedLinks = [
    {
      title: 'Sainik School OMR Sheet',
      desc: 'Printable blank A4 OMR practice sheets and neat bubbling tips for Sainik School mock tests.',
      route: 'sainik-school-omr-sheet',
      path: 'sainik-school-omr-sheet',
      tag: 'School Entrance',
    },
    {
      title: 'OMR Sheets for Schools',
      desc: 'Create classroom quiz sheets with school titles and 2-up paper-saving printing.',
      route: 'omr-sheet-for-schools',
      path: 'omr-sheet-for-schools',
      tag: 'Schools',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Download crisp black-and-white blank A4 answer sheets without signup or watermarks.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'OMR Sheet Creator',
      desc: 'Choose any exact question count (5–200 Qs), bubble style, and school header.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
    {
      title: 'Online OMR Practice',
      desc: 'Calm interactive digital OMR sheet with timer to practice row matching and speed.',
      route: 'practice',
      path: 'practice',
      tag: 'Simulator',
    },
    {
      title: 'All Competitive Exam Guides',
      desc: 'Explore every free exam-specific OMR practice guide available on OMRWallah.',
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
            { label: 'Navodaya OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • PARENTS, TEACHERS &amp; STUDENTS</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            Navodaya (JNVST) OMR Sheet PDF – Free Blank Practice
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Navodaya Vidyalaya entrance (JNVST) ki practice kar rahe students, parents aur teachers ke liye free, print-ready A4 blank OMR sheets. Apni practice workbook ya official prospectus ke exact question count ke hisab se 50Q ya 100Q blank sheet download karein, ya OMR Creator mein exact custom count set karein — bina login aur bina watermark.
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
            <a
              href={blank50.pdfPath}
              download={blank50.pdfFilename}
              className="min-h-[44px] px-5 py-3 bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download Blank 50Q PDF</span>
            </a>
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => handleInternalClick(e, 'practice')}
              className="min-h-[44px] px-5 py-3 bg-white hover:bg-emerald-50 text-[#0F172A] font-extrabold text-sm rounded-xl border border-slate-300 shadow-xs transition inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4 text-[#047857]" />
              <span>Online OMR Practice</span>
            </a>
          </div>
        </header>

        {/* Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-950 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Unofficial Practice Resource &amp; Notice:</strong> OMRWallah is an independent educational tool and is not affiliated with, endorsed by, or representing Navodaya Vidyalaya Samiti (NVS) or JNVST. We intentionally do <strong>not</strong> state fixed JNVST question counts, marks, duration, exam dates, or age/class eligibility rules here — please verify all details from the latest official NVS / JNVST prospectus. Published Navodaya PYQ papers are not currently available on OMRWallah; use these blank sheets with your own study material.
          </p>
        </div>

        {/* Printable Blank Sheet Cards */}
        <section aria-labelledby="navodaya-sheets-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[
            {
              item: blank50,
              badge: '50 Qs • Spacious Bubbles',
              title: 'Blank 50-Question OMR Sheet PDF',
              desc: 'Clean 2-column × 25-row monochrome A4 sheet with large, clear A–D circles — ideal for younger learners practicing steady shading without crowding.',
              templateId: 'school-exam-50',
            },
            {
              item: blank100,
              badge: '100 Qs • Full Practice Grid',
              title: 'Blank 100-Question OMR Sheet PDF',
              desc: 'Balanced 4-column A4 sheet (25 questions per column) with roll number grid and high-contrast borders — works well for longer mock booklets.',
              templateId: 'ssc-style-100',
            },
          ].map(({ item, badge, title, desc, templateId }, idx) => (
            <article key={item.id} className="ow-card p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
              <div className="sm:w-44 bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center shrink-0">
                <img
                  src={item.previewImage}
                  alt={`Printable ${item.questions} questions blank A4 OMR sheet PDF preview for Navodaya practice`}
                  width={item.imageWidth}
                  height={item.imageHeight}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="w-[124px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
                />
                <span className="mt-2 text-[11px] font-semibold text-slate-600 text-center">
                  {item.questions}Q Blank A4 (B&amp;W)
                </span>
              </div>
              <div className="flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-[#047857] border border-emerald-200 px-2 py-0.5 rounded-md">
                    {badge}
                  </span>
                  <h2
                    id={item.questions === 50 ? 'navodaya-sheets-heading' : undefined}
                    className="text-lg font-extrabold text-[#0F172A]"
                  >
                    {title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{desc}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={item.pdfPath}
                    download={item.pdfFilename}
                    className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download {item.questions}Q PDF</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleOpenCreator(templateId)}
                    className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    <span>Customize</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>

        {/* Paper Saver & Custom Count Callout */}
        <section className="ow-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
              <Layers className="w-3.5 h-3.5" />
              <span>Flexible School &amp; Home Mock Tests</span>
            </span>
            <h2 className="text-xl font-extrabold text-[#0F172A]">
              Exact Question Count Chahiye Ya 2-Up Paper Saver?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Agar aapki practice book mein exact 50 ya 100 se alag question count ho, to OMR Sheet Creator mein 5 se 200 tak koi bhi number set karein. Short classroom quizzes ke liye 2-Up Paper Saver template ek single A4 page par do compact sheets print karta hai.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenCreator('paper-saver-2up')}
              className="min-h-[44px] px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer transition"
            >
              Open 2-Up Paper Saver
            </button>
            <a
              href="https://omrwallah.in/blank-omr-sheet-pdf"
              onClick={(e) => handleInternalClick(e, 'blank-omr-sheet-pdf')}
              className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center transition"
            >
              All Blank PDFs (25–200 Qs)
            </a>
          </div>
        </section>

        {/* Child-Friendly Bubbling Steps */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Simple Bubbling &amp; Printing Steps for Students
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Printer className="w-4 h-4 text-[#047857]" />
                <span>1. Print at Actual Size (100%)</span>
              </div>
              <p>
                Plain white A4 paper par black-and-white print lein. Printer settings mein &ldquo;Fit to Page&rdquo; off aur scaling 100% rakhein taaki circles full size print hon.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <PenTool className="w-4 h-4 text-[#047857]" />
                <span>2. Shade Calmly, One Circle per Row</span>
              </div>
              <p>
                Blue ya black ballpoint pen se bubble ko border ke andar poora darken karein. Jaldi mein aadha circle ya ek row mein do circles bharne se bachein.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#047857]" />
                <span>3. Check Question Number Twice</span>
              </div>
              <p>
                Agar koi mental-ability ya arithmetic sawal skip karein, to agla answer bharne se pehle booklet ka question number aur OMR row number milayein.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-1">
            <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
            <span>
              Tip: Parents can review the completed practice sheet together right after the test to spot row-shift slips early.
            </span>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Frequently Asked Questions — Navodaya OMR Sheets
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {NAVODAYA_FAQS.map((faq) => (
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

        <RelatedToolsSection
          title="Related School Entrance Guides &amp; OMR Tools"
          subtitle="Explore Sainik School (AISSEE), school test makers, printable blank PDFs, and online practice."
          links={relatedLinks}
          onNavigate={onNavigate}
        />

        <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Download Free Blank OMR Sheets for Daily Practice
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            Crisp, watermark-free A4 PDFs ready to print at home or school — plus an online timer simulator for calm mock test drills.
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
            <a
              href="https://omrwallah.in/sainik-school-omr-sheet"
              onClick={(e) => handleInternalClick(e, 'sainik-school-omr-sheet')}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition inline-flex items-center gap-1.5"
            >
              <span>Sainik School OMR Sheet</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
