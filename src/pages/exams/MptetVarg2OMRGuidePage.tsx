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
import { MPTET_VARG2_FAQS } from '../../data/examGuideFaqs';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';

interface MptetVarg2OMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
}

export const MptetVarg2OMRGuidePage: React.FC<MptetVarg2OMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
}) => {
  const blank150 = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 150)!;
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
        id: 'mptet-150',
        name: 'MPTET Varg 2 Practice OMR (150 Qs)',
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
      title: 'MPTET Varg 3 OMR Sheet',
      desc: 'Primary teacher aspirants ke liye free blank printable A4 OMR PDF aur bubbling guide.',
      route: 'mptet-varg-3-omr-sheet',
      path: 'mptet-varg-3-omr-sheet',
      tag: 'MP TET',
    },
    {
      title: 'MPPSC Prelims OMR Sheet (100 Qs)',
      desc: 'MPPSC State Service Prelims Paper I & II ke liye 4-column A–D practice sheet.',
      route: 'mppsc-omr-sheet',
      path: 'mppsc-omr-sheet',
      tag: 'MP State Exam',
    },
    {
      title: 'CTET OMR Sheet PDF (Paper 1 & 2)',
      desc: '150-question unofficial CTET practice sheets aur online timed simulator.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'REET OMR Sheet PDF (Level 1 & 2)',
      desc: '5-option (A–E) Rajasthan teaching mock template aur printable 150Q blank PDF.',
      route: 'reet-omr-sheet',
      path: 'reet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'UPTET OMR Sheet PDF (Paper 1 & 2)',
      desc: '150-question UPTET practice guide with blank PDF aur online mock simulator.',
      route: 'uptet-omr-sheet',
      path: 'uptet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Saare monochrome black-and-white blank A4 OMR sheets ek jagah bina login.',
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
            { label: 'MPTET Varg 2 OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • MP TET MIDDLE SCHOOL MOCKS</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            MPTET Varg 2 OMR Sheet PDF – Free Download &amp; Practice
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Madhya Pradesh Shikshak Varg 2 (Middle School Teacher) ki offline mock practice ke liye clean A4 blank OMR sheet PDF bina login download karein. Chahe aap coaching test series solve kar rahe hon ya ghar par self-study mock test, yahan se 150-question blank sheet print karein, OMR Creator mein apna exact question count set karein, ya online timed practice shuru karein.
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
            <strong>Unofficial Practice Resource:</strong> OMRWallah ek independent educational tool hai aur MPESB (Madhya Pradesh Employees Selection Board) ya kisi bhi government authority se affiliated ya endorsed nahi hai. Varg 2 ke exact question count, subject-wise marks, duration, exam mode aur negative marking rules ke liye hamesha latest official MPESB notification zaroor check karein. Abhi is site par MPTET Varg 2 ke published PYQ papers available nahi hain — yeh page sirf blank practice sheets, Creator customization aur online bubbling simulator offer karta hai.
          </p>
        </div>

        {/* Download & Template Cards */}
        <section aria-labelledby="varg2-sheets-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <article className="ow-card p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
            <div className="sm:w-44 bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center shrink-0">
              <img
                src={blank150.previewImage}
                alt="Printable 150 questions blank A4 OMR sheet PDF preview for MPTET Varg 2 offline mock practice"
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
                  Direct Static PDF • No Login
                </span>
                <h2 id="varg2-sheets-heading" className="text-lg font-extrabold text-[#0F172A]">
                  150-Question Blank OMR Sheet
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Single-page monochrome A4 grid (5 columns × 30 rows, A–D bubbles) jo full-length objective mocks aur Xerox printing ke liye crisp output deta hai.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={blank150.pdfPath}
                  download={blank150.pdfFilename}
                  className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Download 150Q PDF</span>
                </a>
                <a
                  href={blank100.pdfPath}
                  download={blank100.pdfFilename}
                  className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>100Q Blank</span>
                </a>
              </div>
            </div>
          </article>

          <article className="ow-card p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200 px-2 py-0.5 rounded-md">
                  Editable Template
                </span>
                <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                  Verify Official Pattern
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                MP TET 150-Question Practice Template
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Hamara general MP TET template 150 questions, 4 options (A–D) aur 150-minute mock duration ke saath pre-loaded aata hai. Agar aapke Varg 2 subject test mein alag question count ho, to OMR Creator mein turant 5 se 200 sawalon tak badal sakte hain.
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Custom institute name, subject title, test date &amp; set series (A–D)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>4-option (A–D) ya 5-option (A–E) bubble layout switch</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>Clean black-and-white A4 export (zero watermark)</span>
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleOpenCreator('mptet-150')}
                className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <span>Open Template in Creator</span>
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

        {/* How Varg 2 Aspirants Should Use This Sheet */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              MPTET Varg 2 Mock Practice &amp; Printing Steps
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Printer className="w-4 h-4 text-[#047857]" />
                <span>1. A4 Paper par 100% Scale Print</span>
              </div>
              <p>
                PDF download karne ke baad printer dialog mein &ldquo;Actual Size&rdquo; ya &ldquo;100% scale&rdquo; chunein. &ldquo;Fit to Page&rdquo; off rakhein taaki roll number boxes aur answer bubbles sikuden nahi.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <PenTool className="w-4 h-4 text-[#047857]" />
                <span>2. Section-Wise Batch Bubbling</span>
              </div>
              <p>
                Har sawal ke baad row shift karne ki galti se bachne ke liye 10–15 sawalon ka block solve karke unke bubbles ek saath bharein. Question number ko booklet aur sheet par ek baar zaroor match karein.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-[#047857]" />
                <span>3. Ballpoint Pen &amp; Clean Habit</span>
              </div>
              <p>
                Blue ya black ballpoint pen se circle ko poora aur evenly fill karein. Practice mein bhi whitener, cutting, ya double-bubbling bilkul avoid karein taaki accuracy habit mazboot ho.
              </p>
            </div>
          </div>
        </section>

        {/* Practical Middle-School Subject Mock Planning */}
        <section className="ow-card p-6 sm:p-8 space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            Coaching &amp; Self-Study Mock Tests Ke Liye Best Sheet Kaise Chunein?
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Varg 2 ki tayyari mein alag-alag students ke paas alag subject booklets aur practice sets hote hain. Exact official paper split notification ke hisab se badal sakta hai, isliye OMRWallah par fixed subject table ke bajay flexible practice sizes diye gaye hain:
          </p>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-900 font-bold">
                  <th className="py-3 px-4">Practice Goal</th>
                  <th className="py-3 px-4">Recommended Sheet</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Full-Length General Mock</td>
                  <td className="py-2.5 px-4">150 Questions Blank A4 (5-col × 30-row)</td>
                  <td className="py-2.5 px-4">
                    <a
                      href={blank150.pdfPath}
                      download={blank150.pdfFilename}
                      className="text-[#047857] font-bold hover:underline"
                    >
                      Download PDF
                    </a>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Subject-Specific Practice Set</td>
                  <td className="py-2.5 px-4">100 Questions Blank A4 (4-col × 25-row)</td>
                  <td className="py-2.5 px-4">
                    <a
                      href={blank100.pdfPath}
                      download={blank100.pdfFilename}
                      className="text-[#047857] font-bold hover:underline"
                    >
                      Download PDF
                    </a>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Exact Custom Question Count</td>
                  <td className="py-2.5 px-4">OMR Creator (5–200 Qs, custom header &amp; roll no.)</td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => handleOpenCreator('mptet-150')}
                      className="text-[#047857] font-bold hover:underline cursor-pointer"
                    >
                      Open Creator
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Note: Question count ke liye apni official MPESB notification ya coaching test booklet dekhein. Agar Varg 3 ya anya state teaching exams ki bhi practice kar rahe hain to{' '}
            <a
              href="https://omrwallah.in/mptet-varg-3-omr-sheet"
              onClick={(e) => handleInternalClick(e, 'mptet-varg-3-omr-sheet')}
              className="text-[#047857] font-semibold hover:underline"
            >
              MPTET Varg 3 OMR Sheet
            </a>{' '}
            aur{' '}
            <a
              href="https://omrwallah.in/omr-exams"
              onClick={(e) => handleInternalClick(e, 'omr-exams')}
              className="text-[#047857] font-semibold hover:underline"
            >
              saare Exam Guides
            </a>{' '}
            zaroor dekhein.
          </p>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              MPTET Varg 2 OMR Sheet — Aksar Pooche Jaane Wale Sawal (FAQ)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MPTET_VARG2_FAQS.map((faq) => (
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

        {/* Related Links */}
        <TestPassContextualCta
          examName="MP TET Varg 2"
          planLabel="Teaching Pass ₹149"
          source="mptet_varg2_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Exam Guides &amp; OMR Tools"
          subtitle="MPTET Varg 3, MPPSC, CTET, REET, UPTET aur blank printable PDF hubs."
          links={relatedLinks}
          onNavigate={onNavigate}
        />

        {/* Bottom CTA */}
        <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Apni Custom MPTET Varg 2 Practice Sheet Banayein
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            Roll number grid, coaching title, exact question count aur clean black-and-white A4 export — bilkul free, bina account banaye.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => handleOpenCreator('mptet-150')}
              className="min-h-[44px] px-5 py-2.5 bg-[#047857] hover:bg-[#059669] text-white font-bold text-sm rounded-xl transition cursor-pointer"
            >
              Open OMR Sheet Creator
            </button>
            <button
              type="button"
              onClick={handleLaunchPractice}
              className="min-h-[44px] px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition cursor-pointer"
            >
              Start Online Practice
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
