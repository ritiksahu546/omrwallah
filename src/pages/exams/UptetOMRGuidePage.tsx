import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  ArrowRight,
  HelpCircle,
  Sparkles,
  CheckCircle2,
  Eye,
  Play,
  ClipboardCheck,
  Clock,
  BookOpen,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import { TEMPLATES_DATA } from '../../data/templates';
import { BLANK_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { UPTET_GUIDE_FAQS } from '../../data/creatorSeoData';
import { OMRTemplate, PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import { notifyPdfDownloaded } from '../../utils/postDownloadBanner';

interface UptetOMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const UPTET_PUBLISHED_PYQS = [
  {
    label: 'UPTET Paper 1 (2021) — Series D',
    route: 'pyq/uptet/uptet-paper-1-2021-series-d',
    path: '/pyq/uptet/uptet-paper-1-2021-series-d',
    mode: 'PYQ',
  },
  {
    label: 'UPTET Paper 2 (2021) — Series C, Math & Science',
    route: 'pyq/uptet/uptet-paper-2-2021-series-c-mathematics-science',
    path: '/pyq/uptet/uptet-paper-2-2021-series-c-mathematics-science',
    mode: 'PYQ',
  },
  {
    label: 'UPTET Paper 2 (2021) — Series C, Social Science',
    route: 'pyq/uptet/uptet-paper-2-2021-series-c-social-science',
    path: '/pyq/uptet/uptet-paper-2-2021-series-c-social-science',
    mode: 'PYQ',
  },
  {
    label: 'UPTET Paper 1 (2021) — CBT Mode (146 Qs)',
    route: 'cbt/uptet/uptet-paper-1-2021-146-questions',
    path: '/cbt/uptet/uptet-paper-1-2021-146-questions',
    mode: 'CBT',
  },
];

export const UptetOMRGuidePage: React.FC<UptetOMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
  showToast,
}) => {
  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);
  const [previewTemplate, setPreviewTemplate] = useState<OMRTemplate | null>(null);

  const uptetTemplate = TEMPLATES_DATA.find((t) => t.id === 'uptet-150')!;
  const blank150Static = BLANK_STATIC_OMR_PDFS.find((p) => p.questions === 150)!;

  const handleLaunchPractice = (tmpl: OMRTemplate) => {
    if (onStartPractice) {
      onStartPractice({
        id: tmpl.id,
        name: tmpl.name,
        questionsCount: tmpl.questions,
        durationMinutes: tmpl.durationMinutes || 150,
        optionsCount: tmpl.options,
        examType: 'UPTET',
      });
    } else {
      onNavigate('practice');
    }
  };

  const handleInternalClick = (e: React.MouseEvent<HTMLAnchorElement>, route: string) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  const relatedExamsAndTools = [
    {
      title: 'REET OMR Sheet PDF & Practice',
      desc: '150-question REET Level 1 & Level 2 guide with 5-option (A–E) template and 2024 PYQ papers.',
      route: 'reet-omr-sheet',
      path: 'reet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'CTET OMR Sheet PDF (Paper 1 & 2)',
      desc: 'Unofficial 150-question CTET Paper 1 & 2 printable PDFs and online practice.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Download plain black-and-white A4 blank OMR sheets with no login required.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'Free OMR Sheet Templates Library',
      desc: 'Filter printable A4 practice layouts for UPTET, REET (5-Option), CTET, NEET, and UPSC.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Customize UPTET 150-question headers, 10-digit roll number grid, and instructions before printing.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
    {
      title: 'Previous Year Papers (PYQ Library)',
      desc: 'Browse published UPTET, REET, and CTET previous year question papers with split-view OMR.',
      route: 'pyq',
      path: 'pyq',
      tag: 'PYQ Library',
    },
  ];

  return (
    <div className="bg-[#F8FAFC] min-h-screen pt-4 pb-24 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'UPTET OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#047857] text-[11px] font-extrabold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • 150 Qs • A–D BUBBLES</span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
            UPTET OMR Sheet PDF – Paper 1 &amp; 2 Free Download + Practice
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Free UPTET (Uttar Pradesh Teacher Eligibility Test) 150-question OMR practice resources for Primary (Paper 1) and Upper Primary (Paper 2). Download the print-ready blank 150-question A4 PDF, customize the UPTET template, or practice online with no login; published UPTET 2021 PYQ papers open after free registration (1 free demo paper per exam, full library with the Test Pass).
          </p>

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <a
              href={blank150Static.pdfPath}
              download={blank150Static.pdfFilename}
              onClick={() => {
                trackOMREvent('pdf_downloaded', {
                  template_id: blank150Static.templateId,
                  exam_type: 'UPTET',
                  question_count: blank150Static.questions,
                  options_count: blank150Static.options,
                  source_page: 'uptet-omr-sheet-hero',
                  action_type: 'static_pdf',
                });
                notifyPdfDownloaded({
                  id: 'uptet-150q-practice',
                  name: 'UPTET 150Q OMR Practice',
                  questionsCount: blank150Static.questions,
                  optionsCount: blank150Static.options,
                  durationMinutes: 150,
                  examType: 'UPTET',
                  sourcePage: 'uptet-omr-sheet-hero',
                  filename: blank150Static.pdfFilename,
                });
                showToast?.(`Downloading ${blank150Static.pdfFilename}`, 'success');
              }}
              className="min-h-[44px] px-5 py-3 bg-[#047857] hover:bg-[#065F46] text-white font-extrabold text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download Blank 150Q PDF</span>
            </a>
            <button
              type="button"
              onClick={() => handleLaunchPractice(uptetTemplate)}
              className="min-h-[44px] px-5 py-3 bg-white hover:bg-emerald-50 text-[#0F172A] font-extrabold text-sm rounded-xl border border-slate-300 shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 text-[#047857]" />
              <span>Start Online Practice (150 Qs)</span>
            </button>
          </div>
        </header>

        {/* Unofficial Resource Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-950 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Unofficial Practice Resource:</strong> OMRWallah is an independent educational study tool. All UPTET OMR sheets on this page are unofficial mock practice formats for self-study only — verify exact section-wise weightage and latest rules in the official UPTET notification.
          </p>
        </div>

        {/* Main Cards */}
        <section aria-labelledby="uptet-sheet-heading" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Real Blank 150Q A4 PDF */}
          <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs flex flex-col sm:flex-row">
            <div className="sm:w-52 bg-slate-100/80 border-b sm:border-b-0 sm:border-r border-slate-200 p-4 flex flex-col items-center justify-center shrink-0">
              <img
                src={blank150Static.previewImage}
                alt="Printable 150 questions blank A4 OMR sheet PDF preview with A to D bubbles for UPTET Paper 1 and Paper 2 practice"
                width={blank150Static.imageWidth}
                height={blank150Static.imageHeight}
                loading="eager"
                decoding="async"
                className="w-[140px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
              />
              <span className="mt-2 text-[11px] font-semibold text-slate-600 text-center">
                Blank 150Q A4 Sheet (B&amp;W)
              </span>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-block text-[10px] font-extrabold tracking-wider uppercase bg-emerald-50 text-[#047857] border border-emerald-200 px-2 py-0.5 rounded-md">
                  Ready Static PDF • 150 Qs
                </span>
                <h2 id="uptet-sheet-heading" className="text-lg font-extrabold text-[#0F172A]">
                  Blank 150-Question OMR Sheet PDF
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Single-page black-and-white A4 blank grid (5 columns × 30 rows, 4 options A–D) engineered for clean offline printing at 100% scale.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={blank150Static.pdfPath}
                  download={blank150Static.pdfFilename}
                  onClick={() => {
                    trackOMREvent('pdf_downloaded', {
                      template_id: blank150Static.templateId,
                      exam_type: 'UPTET',
                      question_count: blank150Static.questions,
                      options_count: blank150Static.options,
                      source_page: 'uptet-omr-sheet-card',
                      action_type: 'static_pdf',
                    });
                    notifyPdfDownloaded({
                      id: 'uptet-150q-practice',
                      name: 'UPTET 150Q OMR Practice',
                      questionsCount: blank150Static.questions,
                      optionsCount: blank150Static.options,
                      durationMinutes: 150,
                      examType: 'UPTET',
                      sourcePage: 'uptet-omr-sheet-card',
                      filename: blank150Static.pdfFilename,
                    });
                    showToast?.(`Downloading ${blank150Static.pdfFilename}`, 'success');
                  }}
                  className="min-h-[44px] flex-1 px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF</span>
                </a>
                <a
                  href="https://omrwallah.in/blank-omr-sheet-pdf"
                  onClick={(e) => handleInternalClick(e, 'blank-omr-sheet-pdf')}
                  className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1 transition"
                >
                  <span>All Blank PDFs</span>
                </a>
              </div>
            </div>
          </article>

          {/* Card 2: UPTET 150-Question Practice Template */}
          <article className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold tracking-wider uppercase bg-emerald-50 text-[#047857] border border-emerald-200 px-2 py-0.5 rounded-md">
                  UPTET Template • 150 Qs
                </span>
                <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                  Unofficial Practice
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">{uptetTemplate.name}</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {uptetTemplate.description}
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                  <span>150 MCQs • 150 Marks • 150 Mins • No negative marking</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                  <span>4 options (A, B, C, D) in crisp monochrome A4 format</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                  <span>10-digit roll number grid for Primary &amp; Upper Primary mock drills</span>
                </li>
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={downloadingId === uptetTemplate.id}
                onClick={() =>
                  triggerDownload(
                    uptetTemplate.id,
                    uptetTemplate.config,
                    `OMRWallah-${uptetTemplate.id}.pdf`,
                    {
                      examType: 'UPTET',
                      sourcePage: 'uptet-omr-sheet-template',
                      durationMinutes: uptetTemplate.durationMinutes,
                    }
                  )
                }
                className="min-h-[44px] px-3 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
              >
                <Download className="w-4 h-4" />
                <span>{downloadingId === uptetTemplate.id ? 'Generating...' : 'Export UPTET PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewTemplate(uptetTemplate)}
                className="min-h-[44px] px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Eye className="w-4 h-4" />
                <span>Preview Full A4</span>
              </button>
              <button
                type="button"
                onClick={() => handleLaunchPractice(uptetTemplate)}
                className="min-h-[44px] px-3 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Online Practice</span>
              </button>
              <a
                href="https://omrwallah.in/creator"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    if (onSelectTemplate) onSelectTemplate(uptetTemplate.id);
                    else onNavigate('creator');
                  }
                }}
                className="min-h-[44px] px-3 py-2.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1 transition"
              >
                <span>Customize</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </article>
        </section>

        {/* Verified Exam Pattern Overview */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              UPTET Paper 1 &amp; Paper 2 Pattern Summary (Verified Site Data)
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>150 Qs • 150 Marks • 150 Mins</span>
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-900 font-bold">
                  <th className="py-3 px-4">Detail</th>
                  <th className="py-3 px-4">UPTET Catalog Setting</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Exam Name</td>
                  <td className="py-2.5 px-4">Uttar Pradesh Teacher Eligibility Test (UPTET)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Papers</td>
                  <td className="py-2.5 px-4">Primary (Paper 1) &amp; Upper Primary (Paper 2 — Math &amp; Science / Social Science)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Questions &amp; Marks</td>
                  <td className="py-2.5 px-4">150 MCQs • 150 Marks</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Duration</td>
                  <td className="py-2.5 px-4">150 Minutes (2.5 Hours)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Marking (Catalog Default)</td>
                  <td className="py-2.5 px-4">+1 for correct, 0 for wrong (no negative marking)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Bubble Format</td>
                  <td className="py-2.5 px-4">4 Options (A, B, C, D) • 10-digit Roll Number grid in template</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Listed Subjects</td>
                  <td className="py-2.5 px-4">
                    Child Development &amp; Teaching Methodology, Language I (Hindi), Language II (English/Urdu/Sanskrit), Mathematics, Environmental Studies
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Note: Exact section-wise question counts for Paper 1 and Paper 2 are not guessed here — please verify the current exam pattern from the official UPTET notification.
          </p>
        </section>

        {/* Published UPTET PYQ & CBT Papers */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Published UPTET 2021 Previous Year Papers &amp; Practice
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Attempt live published UPTET 2021 Paper 1 and Paper 2 question papers directly in split-view Digital OMR or CBT practice mode on OMRWallah.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {UPTET_PUBLISHED_PYQS.map((paper) => (
              <a
                key={paper.route}
                href={`https://omrwallah.in${paper.path}`}
                onClick={(e) => handleInternalClick(e, paper.route)}
                className="min-h-[44px] p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-[#047857] flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <span className="inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[#047857] mb-1">
                    {paper.mode}
                  </span>
                  <div className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                    {paper.label}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#047857] shrink-0" />
              </a>
            ))}
          </div>
        </section>

        {/* Printing & Filling Tips */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              How to Print &amp; Practice With Your UPTET OMR Sheet
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <h3 className="font-bold text-slate-900">1. Print A4 at Actual Size (100% Scale)</h3>
              <p>
                Disable &ldquo;Fit to Page&rdquo; so the 150-question grid and A–D circles print at their calibrated size on plain white A4 paper.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <h3 className="font-bold text-slate-900">2. Use Blue or Black Ballpoint Pen</h3>
              <p>
                Darken each bubble completely with steady pressure. Avoid gel pens, pencils, or whitener fluid to simulate real exam-day discipline.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs (Matches UPTET_GUIDE_FAQS JSON-LD verbatim) */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#047857]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Frequently Asked Questions About UPTET OMR Sheets
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {UPTET_GUIDE_FAQS.map((faq) => (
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
          examName="UPTET"
          planLabel="Teaching Pass ₹149"
          source="uptet_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related Teaching Exam Guides &amp; OMR Tools"
          subtitle="Explore REET, CTET, blank printable PDFs, and free PYQ practice resources."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />
      </div>

      <TemplatePreviewModal
        title={previewTemplate ? `${previewTemplate.name} — Full A4 Preview` : ''}
        subtitle={
          previewTemplate
            ? `${previewTemplate.questions} Questions • 4 Options (A–D) • Black & White A4`
            : undefined
        }
        config={previewTemplate?.config || null}
        isDownloading={Boolean(previewTemplate && downloadingId === previewTemplate.id)}
        unofficialNote="Unofficial practice resource for self-study only."
        onClose={() => setPreviewTemplate(null)}
        onDownloadPdf={
          previewTemplate
            ? () =>
                triggerDownload(
                  previewTemplate.id,
                  previewTemplate.config,
                  `OMRWallah-${previewTemplate.id}.pdf`,
                  {
                    examType: 'UPTET',
                    sourcePage: 'uptet-omr-sheet-modal',
                    durationMinutes: previewTemplate.durationMinutes,
                  }
                )
            : undefined
        }
        onStartPractice={
          previewTemplate
            ? () => {
                const tmpl = previewTemplate;
                setPreviewTemplate(null);
                handleLaunchPractice(tmpl);
              }
            : undefined
        }
        onCustomize={
          previewTemplate
            ? () => {
                const tid = previewTemplate.id;
                setPreviewTemplate(null);
                if (onSelectTemplate) onSelectTemplate(tid);
                else onNavigate('creator');
              }
            : undefined
        }
      />

      {pdfRenderHost}
    </div>
  );
};
