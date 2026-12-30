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
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { MPTET_VARG3_FAQS } from '../../data/examGuideFaqs';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';

interface MptetVarg3OMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
}

export const MptetVarg3OMRGuidePage: React.FC<MptetVarg3OMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
}) => {
  const blank150 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 150)!;
  const blank50 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 50)!;
  const blank25 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 25)!;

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
        id: 'mptet-150',
        name: 'MPTET Varg 3 Practice OMR (150 Qs)',
        questionsCount: 150,
        durationMinutes: 150,
        optionsCount: 4,
        examType: 'MP TET',
      });
    } else {
      onNavigate('practice');
    }
  };

  const relatedLinks = [
    {
      title: 'MPTET Varg 2 OMR Sheet',
      desc: 'Middle school teacher aspirants ke liye free blank 150Q PDF aur practice guide.',
      route: 'mptet-varg-2-omr-sheet',
      path: 'mptet-varg-2-omr-sheet',
      tag: 'MP TET',
    },
    {
      title: 'CTET OMR Sheet (Hindi)',
      desc: 'सीटेट पेपर 1 व 2 की हिंदी गाइड, प्रिंट-रेडी PDF और ऑनलाइन मॉक अभ्यास।',
      route: 'hindi/ctet-omr-sheet',
      path: 'hindi/ctet-omr-sheet',
      tag: 'Hindi Guide',
    },
    {
      title: 'CTET OMR Sheet PDF (English)',
      desc: 'Unofficial CTET Paper 1 & 2 practice sheets aur 150-minute online timer.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'UPTET OMR Sheet PDF',
      desc: '150-question UPTET Paper 1 & 2 blank sheet PDF aur practice simulator.',
      route: 'uptet-omr-sheet',
      path: 'uptet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'REET OMR Sheet PDF',
      desc: 'REET Level 1 & 2 5-option (A–E) template aur printable 150Q sheet.',
      route: 'reet-omr-sheet',
      path: 'reet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'Blank OMR Sheet PDF Hub',
      desc: '25 se 200 questions ki monochrome printable A4 sheets bina login.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Printable PDF',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen pt-4 pb-24 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'MPTET Varg 3 OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • MP TET PRIMARY TEACHER MOCKS</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            MPTET Varg 3 OMR Sheet PDF – Free Printable Practice
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            MP Shikshak Varg 3 (Primary Teacher) ki tayyari kar rahe candidates ke liye free, print-ready A4 OMR practice sheets. Chapter-wise revision ke liye 25Q / 50Q sheets ya full mock practice ke liye 150-question blank sheet seedha download karein, custom template banayein, ya bina login online timed bubbling practice karein.
          </p>

          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <a
              href={blank150.pdfPath}
              download={blank150.pdfFilename}
              className="min-h-[44px] px-5 py-3 bg-[#047857] hover:bg-[#065F46] text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download Blank 150Q PDF</span>
            </a>
            <button
              type="button"
              onClick={() => handleOpenCreator('mptet-150')}
              className="min-h-[44px] px-5 py-3 bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Customize in OMR Creator</span>
            </button>
            <button
              type="button"
              onClick={handleLaunchPractice}
              className="min-h-[44px] px-5 py-3 bg-white hover:bg-emerald-50 text-[#0F172A] font-extrabold text-sm rounded-xl border border-slate-300 shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 text-[#047857]" />
              <span>Online OMR Practice</span>
            </button>
          </div>
        </header>

        {/* Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-950 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Unofficial Practice Resource:</strong> OMRWallah ek independent educational website hai aur MPESB (Madhya Pradesh Employees Selection Board) se kisi bhi tarah se affiliated nahi hai. Yahan koi unverified exam date, vacancy, cutoff, ya Varg 3-specific marks split claim nahi kiya jata — exact official pattern ke liye latest MPESB notification check karein. Abhi MPTET Varg 3 ke published PYQ papers yahan available nahi hain.
          </p>
        </div>

        {/* Download Options Grid */}
        <section aria-labelledby="varg3-sheets-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <article className="ow-card p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
            <div className="sm:w-44 bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center shrink-0">
              <img
                src={blank150.previewImage}
                alt="Printable 150 questions blank A4 OMR sheet PDF preview for MPTET Varg 3 practice"
                width={blank150.imageWidth}
                height={blank150.imageHeight}
                loading="eager"
                decoding="async"
                className="w-[128px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
              />
              <span className="mt-2 text-[11px] font-semibold text-slate-600 text-center">
                150Q Blank A4 (B&amp;W)
              </span>
            </div>
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-[#047857] border border-emerald-200 px-2 py-0.5 rounded-md">
                  Full Practice Sheet • 150 Qs
                </span>
                <h2 id="varg3-sheets-heading" className="text-lg font-extrabold text-[#0F172A]">
                  Blank 150-Question OMR Sheet PDF
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  A4 black-and-white single-page answer grid (5 columns × 30 rows, A–D bubbles) jo full mock tests ke liye clean print deta hai.
                </p>
              </div>
              <a
                href={blank150.pdfPath}
                download={blank150.pdfFilename}
                className="min-h-[44px] w-full px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                <span>Download 150Q Blank PDF</span>
              </a>
            </div>
          </article>

          <article className="ow-card p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200 px-2 py-0.5 rounded-md">
                Daily Chapter Revision Sheets
              </span>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Chhote Practice Drills (25Q / 50Q) &amp; Creator
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Agar aap Child Development, Hindi, English, Maths ya EVS ke topic-wise practice sets solve kar rahe hain, to 25Q ya 50Q blank sheet print karein — bade bubbles ki wajah se speed aur confidence jaldi banta hai.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={blank25.pdfPath}
                  download={blank25.pdfFilename}
                  className="min-h-[44px] px-3 py-2.5 bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5 text-[#047857]" />
                  <span>25Q Blank PDF</span>
                </a>
                <a
                  href={blank50.pdfPath}
                  download={blank50.pdfFilename}
                  className="min-h-[44px] px-3 py-2.5 bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5 text-[#047857]" />
                  <span>50Q Blank PDF</span>
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleOpenCreator('mptet-150')}
              className="min-h-[44px] w-full px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <span>Customize MP TET 150Q Template</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </article>
        </section>

        {/* First-time Bubbling Habits */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              OMR Sheet Sahi Tarike Se Kaise Print aur Fill Karein
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Printer className="w-4 h-4 text-[#047857]" />
                <span>Step 1: Actual Size Print</span>
              </div>
              <p>
                70–80 GSM plain white A4 sheet par print karein aur scaling ko 100% (&ldquo;Actual Size&rdquo;) rakhein. Black-and-white mode mein lines crisp aur economical nikalti hain.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <PenTool className="w-4 h-4 text-[#047857]" />
                <span>Step 2: Roll Number &amp; Set Check</span>
              </div>
              <p>
                Mock test shuru karne se pehle roll number grid aur question booklet series (A/B/C/D) carefully fill karne ki aadat dalein — exam day ki sabse common galti yahin hoti hai.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-[#047857]" />
                <span>Step 3: Row-by-Row Verification</span>
              </div>
              <p>
                Jab koi sawal chhod kar aage badhein, to agla bubble bharne se pehle left margin ka question number zaroor dekhein. Blue ya black ballpoint pen se poora circle bharein.
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Note: Hamara general MP TET template 150 questions, 4 options (A–D) aur 150 minutes default ke saath aata hai (unofficial practice setting). Exact Varg 3 eligibility, syllabus, aur scheme ke liye official MPESB bulletin refer karein. Agar aap{' '}
            <a
              href="https://omrwallah.in/mptet-varg-2-omr-sheet"
              onClick={(e) => handleInternalClick(e, 'mptet-varg-2-omr-sheet')}
              className="text-[#047857] font-semibold hover:underline"
            >
              MPTET Varg 2
            </a>{' '}
            ya{' '}
            <a
              href="https://omrwallah.in/hindi/ctet-omr-sheet"
              onClick={(e) => handleInternalClick(e, 'hindi/ctet-omr-sheet')}
              className="text-[#047857] font-semibold hover:underline"
            >
              Hindi CTET OMR Guide
            </a>{' '}
            dhoondh rahe hain to un pages par bhi direct links hain.
          </p>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              MPTET Varg 3 OMR Sheet — Frequently Asked Questions
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MPTET_VARG3_FAQS.map((faq) => (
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

        {/* Contextual Test Pass internal link (SEO) */}
        <TestPassContextualCta
          examName="MP TET Varg 3"
          planLabel="Teaching Pass ₹149"
          source="mptet_varg3_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Teaching Exam Guides &amp; Tools"
          subtitle="MPTET Varg 2, CTET (Hindi &amp; English), UPTET, REET aur printable blank PDFs."
          links={relatedLinks}
          onNavigate={onNavigate}
        />

        <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Daily Offline &amp; Online Bubbling Practice Shuru Karein
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            Free blank A4 PDF print karein ya browser mein timer ke saath apni bubbling speed improve karein.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={blank150.pdfPath}
              download={blank150.pdfFilename}
              className="min-h-[44px] px-5 py-2.5 bg-[#047857] hover:bg-[#059669] text-white font-bold text-sm rounded-xl transition inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download 150Q Blank PDF</span>
            </a>
            <button
              type="button"
              onClick={handleLaunchPractice}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition cursor-pointer"
            >
              Open Practice Simulator
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
