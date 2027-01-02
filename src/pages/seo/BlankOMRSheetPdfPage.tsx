import { isTestPassOfferActive, testPassPriceLabel } from '../../lib/testPassOffer';
import React, { useState } from 'react';
import {
  Download,
  Printer,
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  Eye,
  FolderUp,
  Play,
  Sliders,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import { BLANK_STATIC_OMR_PDFS, StaticOMRPdfItem } from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import { notifyPdfDownloaded } from '../../utils/postDownloadBanner';

interface BlankOMRSheetPdfPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const BLANK_OMR_FAQS = [
  {
    question:
      'Are these blank OMR sheet PDFs free to download and print for 25, 50, 100, 150, and 200 questions?',
    answer:
      'Yes. Every blank A4 black-and-white OMR sheet PDF on this page — covering 25, 50, 100, 150, 180, and 200 questions — is completely free to preview, download, and print with no login or signup required.',
  },
  {
    question: 'What printer settings should I use to print a blank OMR sheet PDF accurately?',
    answer:
      'Load standard white A4 paper (210mm × 297mm, 70–80 GSM) and select "Actual Size" (100% scale) in your printer dialog instead of "Fit to Page" or "Shrink to Fit". Keep print quality on Normal/High in Black-and-White (Grayscale) mode so all bubbles and corner marks remain sharp.',
  },
  {
    question: 'Can I use these blank OMR sheets for coaching mock tests and classroom quizzes?',
    answer:
      'Yes. Schools, teachers, and coaching institutes can print unlimited copies for daily practice problems (DPPs), weekly tests, and full-length mocks. There are no obstructive watermarks across the bubble grid.',
  },
  {
    question: 'Which pen works best when bubbling printed blank OMR sheets?',
    answer:
      'Use a blue or black ballpoint pen to darken the circles fully inside the border. Avoid gel pens, fountain pens, pencils, whitener fluid, or stray ticks outside the bubbles.',
  },
  {
    question: 'How do I create a blank OMR sheet with a custom question count or school name?',
    answer:
      'Open the OMR Sheet Creator to choose any question count from 5 to 200, select 2 to 6 options (A–B to A–F), add your institute header and roll number digits, and export a fresh A4 PDF directly in your browser.',
  },
];

export const BlankOMRSheetPdfPage: React.FC<BlankOMRSheetPdfPageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
  showToast,
}) => {
  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);
  const [previewItem, setPreviewItem] = useState<StaticOMRPdfItem | null>(null);
  const [lastDownloadedItem, setLastDownloadedItem] = useState<StaticOMRPdfItem | null>(null);

  const featuredSheets = BLANK_STATIC_OMR_PDFS.filter((item) =>
    [25, 50, 100, 150, 200].includes(item.questions)
  );
  const bonus180Sheet = BLANK_STATIC_OMR_PDFS.find((item) => item.questions === 180);

  const relatedTools = [
    {
      title: 'All OMR Sheet PDF Downloads (25–200 Qs)',
      desc: 'Main PDF hub covering blank monochrome sheets (including 180Q) and unofficial CTET practice PDFs.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'PDF Hub',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Customize headers, question counts (5–200), 2 to 6 options, roll number grids, and A4 PDF export.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
    {
      title: 'Printable OMR Templates Library',
      desc: 'Browse exam-ready printable A4 OMR layouts for CTET, NEET (180Q), UPSC, MPPSC, UPTET & REET.',
      route: 'templates',
      path: 'templates',
      tag: 'Templates',
    },
    {
      title: 'CTET OMR Sheet PDF & Practice',
      desc: 'Download unofficial Paper 1 & Paper 2 150-question practice PDFs or attempt a timed online mock.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'CTET 150Q',
    },
    {
      title: 'सीटेट ओएमआर शीट (हिंदी मार्गदर्शिका)',
      desc: 'CTET पेपर 1 और पेपर 2 के लिए हिंदी में निःशुल्क OMR शीट PDF डाउनलोड और ऑनलाइन अभ्यास।',
      route: 'hindi/ctet-omr-sheet',
      path: 'hindi/ctet-omr-sheet',
      tag: 'हिंदी में',
    },
  ];

  const handleStaticDownloadClick = (item: StaticOMRPdfItem, sourcePage: string) => {
    const eventParams = {
      template_id: item.templateId,
      exam_type: item.examType,
      question_count: item.questions,
      options_count: item.options,
      source_page: sourcePage,
      action_type: 'static_pdf',
    };
    trackOMREvent('pdf_downloaded', eventParams);
    trackOMREvent('template_downloaded', eventParams);
    setLastDownloadedItem(item);
    // Inline card page ke neeche hai, mobile par dikhta nahi tha — fixed
    // practice bar turant screen par aaye isliye notify bhi karo.
    notifyPdfDownloaded({
      id: item.templateId,
      name: item.title,
      questionsCount: item.questions,
      optionsCount: item.options,
      durationMinutes: item.durationMinutes,
      examType: item.examType,
      sourcePage: 'blank-omr-sheet-pdf',
      filename: item.pdfFilename,
    });
    showToast?.(`Downloading ${item.pdfFilename} (A4 print-ready PDF)`, 'success');
  };

  const handleLaunchPractice = (item: StaticOMRPdfItem, fromPostDownload = false) => {
    if (fromPostDownload) {
      trackOMREvent('post_download_practice_clicked', {
        template_id: item.templateId,
        exam_type: item.examType,
        question_count: item.questions,
        options_count: item.options,
        duration_minutes: item.durationMinutes,
        source_page: 'blank-omr-sheet-pdf-post-download',
        target_route: 'practice',
      });
    }
    if (onStartPractice) {
      onStartPractice({
        id: item.id,
        name: `Blank ${item.questions}Q Practice Sheet`,
        questionsCount: item.questions,
        durationMinutes: item.durationMinutes,
        optionsCount: Math.max(2, Math.min(6, Math.round(item.options || 4))),
        examType: item.examType,
      });
    } else {
      onNavigate('practice');
    }
  };

  const renderSheetCard = (item: StaticOMRPdfItem) => (
    <article
      key={item.id}
      className="ow-card overflow-hidden flex flex-col justify-between hover:border-indigo-300 transition-all group"
    >
      {/* Preview Image */}
      <div className="relative bg-slate-100 border-b border-slate-200 p-4 flex items-center justify-center">
        <a
          href={item.pdfPath}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.preventDefault();
            setPreviewItem(item);
          }}
          className="block w-full max-w-[240px] aspect-[600/848] bg-white rounded-lg border border-slate-300 overflow-hidden shadow-xs group-hover:shadow-md transition-shadow"
          aria-label={`Preview ${item.title}`}
        >
          <img
            src={item.previewImage}
            alt={item.imageAlt}
            title={item.imageTitle}
            width={item.imageWidth}
            height={item.imageHeight}
            loading="lazy"
            className="w-full h-full object-contain"
          />
        </a>
        <span className="absolute top-3 left-3 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-md bg-white/95 border border-slate-200 text-[#1E1B4B] shadow-xs tabular-nums">
          {item.badge}
        </span>
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <h3 className="text-lg font-extrabold text-slate-900 leading-snug">{item.title}</h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.description}</p>
          <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-500 tabular-nums">
            <span>{item.questions} Questions</span>
            <span>{item.options} Options (A–D)</span>
            <span>{item.columns} Columns</span>
            <span>A4 B&amp;W</span>
          </div>
          <p className="text-[11px] text-slate-500 pt-1">
            <strong className="text-slate-700">Best for:</strong> {item.bestFor}
          </p>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-2 gap-2">
            <a
              href={item.pdfPath}
              download={item.pdfFilename}
              onClick={() => handleStaticDownloadClick(item, 'blank-omr-sheet-pdf-card')}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold rounded-xl transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download PDF</span>
            </a>
            <button
              type="button"
              onClick={() => setPreviewItem(item)}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 text-xs font-bold rounded-xl transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Preview</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleLaunchPractice(item)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold rounded-lg transition cursor-pointer"
            >
              <Play className="w-3 h-3 shrink-0" />
              <span>Practice Online</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onSelectTemplate) onSelectTemplate(item.templateId);
                else onNavigate('creator');
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold rounded-lg transition cursor-pointer"
            >
              <Sliders className="w-3 h-3 shrink-0" />
              <span>Customize</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'OMR Sheet PDF', route: 'omr-sheet-pdf', path: '/omr-sheet-pdf' },
            { label: 'Blank OMR Sheet PDF' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-4">
          <div className="ow-kicker">Free Printable A4 Sheets • No Login Required</div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.12]">
            Blank OMR Sheet PDF – Free Printable 25, 50, 100, 150 &amp; 200 Questions
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Download clean, high-contrast black-and-white blank OMR sheet PDFs calibrated for standard A4 paper (210mm × 297mm). Every sheet includes crisp A–D answer bubbles, roll number grids, corner alignment marks, and zero obstructing watermarks—ready to print at 100% scale for self-study, schools, or coaching mocks.
          </p>

          {/* Quick Jump Links */}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {featuredSheets.map((item) => (
              <a
                key={item.id}
                href={item.pdfPath}
                download={item.pdfFilename}
                onClick={() => handleStaticDownloadClick(item, 'blank-omr-sheet-pdf-hero')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl text-xs font-bold text-[#1E1B4B] transition tabular-nums"
              >
                <Download className="w-3.5 h-3.5 text-[#C2410C]" />
                <span>{item.questions}Q Blank PDF</span>
              </a>
            ))}
          </div>

          {lastDownloadedItem && (
            <div
              role="status"
              aria-live="polite"
              className="w-full max-w-3xl mx-auto mt-3 p-3.5 sm:px-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col gap-3 text-left shadow-xs"
            >
              <div className="min-w-0 w-full">
                <div className="text-xs font-extrabold text-emerald-900">
                  Your OMR sheet is ready! ({lastDownloadedItem.questions}Q)
                </div>
                <p className="text-xs text-emerald-800">
                  Ab isi format me online practice karein — bina print kiye, timer, digital OMR bubbles aur instant scorecard ke saath.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleLaunchPractice(lastDownloadedItem, true)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{`Start free practice (${lastDownloadedItem.questions}Q) →`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    trackOMREvent('local_practice_cta_clicked', { source: 'post_download_blank_pdf' });
                    onNavigate('pyq/local-practice');
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  <span>Upload Your Own Question Paper</span>
                </button>
                <a
                  href="/test-pass"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('test_pass_cta_clicked', {
                        source: 'post_download',
                        source_page: 'blank-omr-sheet-pdf',
                      });
                      onNavigate('test-pass');
                    }
                  }}
                  className="min-h-[38px] max-w-full px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <span>Test Pass {testPassPriceLabel('teaching')} se{isTestPassOfferActive() ? ' (New Year Offer, regular ₹149)' : ''} — Live Papers</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => setLastDownloadedItem(null)}
                  className="px-2 py-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                  aria-label="Dismiss practice suggestion"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Quick Comparison Table */}
        <section className="ow-card overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4.5 h-4.5 text-[#1E1B4B]" />
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                Quick Blank OMR Sheet Comparison
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
              All files: Single-page A4 • Monochrome
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-4 font-bold">Sheet Size</th>
                  <th className="py-3 px-4 font-bold">Layout</th>
                  <th className="py-3 px-4 font-bold">Options</th>
                  <th className="py-3 px-4 font-bold">Best For</th>
                  <th className="py-3 px-4 font-bold text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {BLANK_STATIC_OMR_PDFS.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {item.questions} Questions
                    </td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                      {item.columns} Columns × {Math.ceil(item.questions / item.columns)} Rows
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      A–D ({item.options})
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.bestFor}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <a
                        href={item.pdfPath}
                        download={item.pdfFilename}
                        onClick={() => handleStaticDownloadClick(item, 'blank-omr-sheet-pdf-table')}
                        className="inline-flex items-center gap-1 text-[#C2410C] hover:text-[#9A3412] font-bold hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Blank OMR Sheet Cards (25, 50, 100, 150, 200) */}
        <section className="space-y-5">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Download Printable Blank OMR Sheets (A4 PDF)
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
              Preview each single-page layout below before downloading. Need a 5-option sheet (A–E) or custom institute branding? Use the Customize button to open it in our{' '}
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
                free OMR Sheet Creator
              </a>
              .
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredSheets.map(renderSheetCard)}
            {bonus180Sheet && renderSheetCard(bonus180Sheet)}
          </div>
        </section>

        {/* How to Print Guide */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              How to Print Blank A4 OMR Sheets Correctly
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            Follow these four print settings whether you are printing at home, at school, or at a local Xerox shop so every bubble row stays aligned and easy to darken.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Select &ldquo;Actual Size&rdquo; (100% Scale):</strong> Turn off &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Printable Area&rdquo; in your PDF viewer so the A4 margins and corner timing marks print at true 1:1 dimensions.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Use Standard A4 Paper (210 × 297 mm):</strong> Choose 70–80 GSM white copier paper so dark ballpoint pen shading does not bleed through to the back of the sheet.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Print in Black-and-White (Grayscale):</strong> Every blank template uses high-contrast monochrome strokes that save toner and produce razor-sharp outlines on laser and inkjet printers.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <ShieldCheck className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Darken with Blue or Black Ballpoint Pen:</strong> Fill one circle completely per question without stray marks, crosses, or whitener fluid to mirror real exam-day OMR rules.
              </p>
            </div>
          </div>
        </section>

        {/* Visible FAQs matching FAQPage JSON-LD verbatim */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Frequently Asked Questions About Blank OMR Sheet PDFs
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {BLANK_OMR_FAQS.map((faq) => (
              <div key={faq.question} className="ow-card p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related Tools & Exam Guides */}
        <RelatedToolsSection
          title="More Free OMR Sheet Tools &amp; Exam Guides"
          subtitle="Explore exam-specific printable layouts, Hindi CTET guides, custom sheet design, and timed online practice."
          links={relatedTools}
          onNavigate={onNavigate}
        />

        {/* Bottom CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-7 sm:p-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Need a Custom Blank Sheet for Your Classroom or Mock Test?
          </h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Set any question count between 5 and 200, choose 2 to 6 bubble options, add your school or coaching name, and export a print-ready A4 PDF in seconds.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition"
            >
              <span>Open Custom OMR Creator</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="inline-block px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 font-bold text-sm rounded-xl transition"
            >
              Browse All Templates
            </a>
          </div>
        </div>
      </div>

      <TemplatePreviewModal
        title={previewItem ? `${previewItem.title} — Full A4 Preview` : ''}
        subtitle={
          previewItem
            ? `${previewItem.questions} Questions • ${previewItem.options} Options (A–D) • ${previewItem.columns} Columns • Monochrome A4`
            : undefined
        }
        config={previewItem?.config || null}
        isDownloading={Boolean(previewItem && downloadingId === previewItem.id)}
        onClose={() => setPreviewItem(null)}
        onDownloadPdf={
          previewItem
            ? () =>
                triggerDownload(previewItem.id, previewItem.config, previewItem.pdfFilename, {
                  examType: previewItem.examType,
                  sourcePage: 'blank-omr-sheet-pdf-modal',
                  durationMinutes: previewItem.durationMinutes,
                })
            : undefined
        }
        onStartPractice={
          previewItem
            ? () => {
                const target = previewItem;
                setPreviewItem(null);
                handleLaunchPractice(target);
              }
            : undefined
        }
        onCustomize={
          previewItem
            ? () => {
                const tid = previewItem.templateId;
                setPreviewItem(null);
                if (tid && onSelectTemplate) onSelectTemplate(tid);
                else onNavigate('creator');
              }
            : undefined
        }
      />

      {pdfRenderHost}
    </div>
  );
};
