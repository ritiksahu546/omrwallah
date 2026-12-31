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
import { SAINIK_SCHOOL_FAQS } from '../../data/examGuideFaqs';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';

interface SainikSchoolOMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
}

export const SainikSchoolOMRGuidePage: React.FC<SainikSchoolOMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
}) => {
  const blank50 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 50)!;
  const blank100 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 100)!;
  const blank150 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 150)!;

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
      title: 'Navodaya (JNVST) OMR Sheet',
      desc: 'Printable blank A4 OMR practice sheets and calm bubbling tips for Navodaya aspirants.',
      route: 'navodaya-omr-sheet',
      path: 'navodaya-omr-sheet',
      tag: 'School Entrance',
    },
    {
      title: 'OMR Sheets for Schools',
      desc: 'Generate clean classroom unit-test sheets with school branding and 2-up paper saving.',
      route: 'omr-sheet-for-schools',
      path: 'omr-sheet-for-schools',
      tag: 'Schools',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Download monochrome printable A4 blank answer sheets instantly with no login.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'OMR Sheet Creator',
      desc: 'Set any exact question count (5–200 Qs), roll number boxes, and custom school header.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
    {
      title: 'Online OMR Practice',
      desc: 'Interactive timer and clickable digital bubbles to build calm exam-day pacing.',
      route: 'practice',
      path: 'practice',
      tag: 'Simulator',
    },
    {
      title: 'All Competitive Exam Guides',
      desc: 'Browse every free OMR practice guide and printable PDF resource on OMRWallah.',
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
            { label: 'Sainik School OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • PARENTS, SCHOOLS &amp; STUDENTS</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            Sainik School OMR Sheet PDF – Free Blank Practice Sheets
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Sainik School entrance (AISSEE) ki offline mock practice ke liye clean, easy-to-read black-and-white A4 blank OMR answer sheets download karein. Always match the question count from your own official information bulletin or practice booklet — choose 50, 100, or 150 questions below, or build an exact custom layout inside the OMR Creator.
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
              onClick={() => handleOpenCreator('school-exam-50')}
              className="min-h-[44px] px-5 py-3 bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Custom Count in Creator</span>
            </button>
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

        {/* Honesty & Independence Notice */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-950 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Unofficial Practice Resource &amp; Notice:</strong> OMRWallah is an independent educational tool and is not affiliated with, endorsed by, or representing Sainik School Society, AISSEE, or NTA. We intentionally do <strong>not</strong> list fixed class-wise question counts, marks, exam dates, or negative marking rules here so parents and students never rely on outdated numbers — please check the latest official AISSEE bulletin for your class. OMRWallah does not currently host Sainik School PYQ papers; use these blank sheets with your own mock booklets.
          </p>
        </div>

        {/* Printable Blank Sheet Picker */}
        <section aria-labelledby="sainik-pdfs-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sainik-pdfs-heading" className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Choose a Printable Blank A4 OMR Sheet
            </h2>
            <a
              href="https://omrwallah.in/blank-omr-sheet-pdf"
              onClick={(e) => handleInternalClick(e, 'blank-omr-sheet-pdf')}
              className="text-xs sm:text-sm font-bold text-[#047857] hover:underline inline-flex items-center gap-1"
            >
              <span>View all 25Q–200Q PDFs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                item: blank50,
                label: '50 Questions (Spacious)',
                note: 'Great for daily chapter drills and younger students learning neat bubbling.',
                templateId: 'school-exam-50',
              },
              {
                item: blank100,
                label: '100 Questions (4-Column)',
                note: 'Balanced A4 monochrome layout for longer school and coaching practice papers.',
                templateId: 'ssc-style-100',
              },
              {
                item: blank150,
                label: '150 Questions (Single Page)',
                note: 'High-contrast 5-column × 30-row sheet if your practice booklet has over 100 questions.',
                templateId: 'school-exam-50',
              },
            ].map(({ item, label, note, templateId }, idx) => (
              <article
                key={item.id}
                className="ow-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex justify-center">
                    <img
                      src={item.previewImage}
                      alt={`Printable ${item.questions} questions blank A4 OMR sheet PDF preview for Sainik School mock practice`}
                      width={item.imageWidth}
                      height={item.imageHeight}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-[104px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
                    />
                  </div>
                  <div>
                    <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-[#047857] border border-emerald-200 px-2 py-0.5 rounded-md">
                      {item.questions} Qs • B&amp;W A4
                    </span>
                    <h3 className="text-base font-extrabold text-[#0F172A] mt-1.5">{label}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed mt-1">{note}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <a
                    href={item.pdfPath}
                    download={item.pdfFilename}
                    className="min-h-[44px] px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download {item.questions}Q PDF</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleOpenCreator(templateId)}
                    className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer transition"
                  >
                    <span>Customize in Creator</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Parent & Teacher Practice Checklist */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              How Students Should Practice Bubbling Step by Step
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Printer className="w-4 h-4 text-[#047857]" />
                <span>1. Print at 100% Scale on A4</span>
              </div>
              <p>
                Always select plain white A4 paper and &ldquo;Actual Size&rdquo; (100%). Avoid shrinking with &ldquo;Fit to Page&rdquo; so bubbles stay big enough for comfortable shading by young hands.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <PenTool className="w-4 h-4 text-[#047857]" />
                <span>2. Match Row Number Before Shading</span>
              </div>
              <p>
                Encourage students to say the question number aloud or keep a clean finger/ruler under the row before filling a bubble. When skipping a question, double-check the next row number carefully.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#047857]" />
                <span>3. Keep Sheets Clean &amp; Flat</span>
              </div>
              <p>
                Use a smooth blue or black ballpoint pen, shade completely inside the circle, and avoid folding corners, scribbling, or putting tick marks on the answer sheet.
              </p>
            </div>
          </div>

          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Need an Exact Question Count (e.g., from Your Practice Book)?
              </h3>
              <p className="text-xs text-slate-700">
                Open the OMR Sheet Creator to pick any exact question count between 5 and 200, add your school or test name, and download a watermark-free A4 PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenCreator('school-exam-50')}
              className="min-h-[44px] px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl shrink-0 cursor-pointer transition"
            >
              Open OMR Creator
            </button>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Frequently Asked Questions — Sainik School OMR Sheets
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SAINIK_SCHOOL_FAQS.map((faq) => (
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
          subtitle="Explore Navodaya (JNVST), school test sheet generators, blank PDFs, and online practice."
          links={relatedLinks}
          onNavigate={onNavigate}
        />

        <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Start Calm, Error-Free OMR Practice Today
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            Download a blank A4 sheet for home practice, or customize a clean printable test sheet for your classroom — 100% free, no login required.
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
              href="https://omrwallah.in/navodaya-omr-sheet"
              onClick={(e) => handleInternalClick(e, 'navodaya-omr-sheet')}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition inline-flex items-center gap-1.5"
            >
              <span>Navodaya OMR Sheet</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
