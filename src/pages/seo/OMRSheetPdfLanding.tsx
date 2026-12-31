import { isTestPassOfferActive, testPassPriceLabel } from '../../lib/testPassOffer';
import React, { useEffect, useState } from 'react';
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
  Search,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import {
  ALL_EXAM_STATIC_OMR_PDFS,
  BLANK_STATIC_OMR_PDFS,
  StaticOMRPdfItem,
} from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import {
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSectionTitle,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../../components/common/MobilePrototype';
import { SheetPreview } from '../../components/common/RealisticArt';

interface OMRSheetPdfLandingProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const OMRSheetPdfLanding: React.FC<OMRSheetPdfLandingProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
  showToast,
}) => {
  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);
  const [previewItem, setPreviewItem] = useState<StaticOMRPdfItem | null>(null);
  const [sheetSearch, setSheetSearch] = useState('');
  const [sheetStream, setSheetStream] = useState<'all' | 'teaching' | 'government' | 'entrance' | 'blank'>('all');
  const [sheetCount, setSheetCount] = useState<number | null>(null);

  const sheetMatches = (item: StaticOMRPdfItem) => {
    const stream = item.category === 'blank' ? 'blank' : item.stream;
    if (sheetStream !== 'all' && stream !== sheetStream) return false;
    if (sheetCount !== null && item.questions !== sheetCount) return false;
    const q = sheetSearch.trim().toLowerCase();
    if (!q) return true;
    const hay = `${item.title} ${item.shortTitle} ${item.examType} ${item.searchText || ''} ${item.questions} questions`.toLowerCase();
    return q.split(/\s+/).every((word) => hay.includes(word));
  };
  const filteredBlankPdfs = BLANK_STATIC_OMR_PDFS.filter(sheetMatches);
  const filteredExamPdfs = ALL_EXAM_STATIC_OMR_PDFS.filter(sheetMatches);
  const sheetFilterActive = sheetSearch.trim() !== '' || sheetStream !== 'all' || sheetCount !== null;
  const sheetCountOptions = Array.from(
    new Set([...BLANK_STATIC_OMR_PDFS, ...ALL_EXAM_STATIC_OMR_PDFS].map((i) => i.questions))
  ).sort((a, b) => a - b);
  const streamChips: Array<{ id: typeof sheetStream; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'teaching', label: 'Teaching' },
    { id: 'government', label: 'Government' },
    { id: 'entrance', label: 'Entrance' },
    { id: 'blank', label: 'Blank' },
  ];
  const [lastDownloadedItem, setLastDownloadedItem] = useState<StaticOMRPdfItem | null>(null);

  const faqs = [
    {
      q: 'Can I download blank 25, 50, 100, 150, 180, and 200 question OMR sheet PDFs without login?',
      a: 'Yes. All blank black-and-white A4 OMR sheet PDFs (25, 50, 100, 150, 180, and 200 questions) can be previewed and downloaded directly without creating an account.',
    },
    {
      q: 'What paper size and printer scale should I use to print an OMR PDF?',
      a: 'Use standard white A4 paper (210mm x 297mm, 70–80 GSM) and always choose "Actual Size" (100% scale) in your printer dialog instead of "Fit to Page" so bubble spacing and corner marks remain accurate.',
    },
    {
      q: 'Are these OMR PDF templates black-and-white printer friendly?',
      a: 'Yes, all downloadable blank sheets are formatted in high-contrast monochrome black-and-white so they print sharply on standard home, school, and Xerox laser or inkjet printers.',
    },
    {
      q: 'Which exam-wise prebuilt OMR sheets can I download here?',
      a: `Search or filter above to download unofficial practice OMR sheets for ${ALL_EXAM_STATIC_OMR_PDFS.length} exam patterns — CTET, UPTET, MP TET Varg 2 & 3, REET, UPSC, MPPSC, UPPSC, BPSC, MP Patwari, MP Police, SSC, Railway, Banking, NEET, JEE Main and CLAT — each with its question count, duration and marking pattern printed on the card.`,
    },
    {
      q: 'Are there watermarks on the downloaded OMR sheet PDF?',
      a: 'No, downloaded A4 PDFs are clean and free of obstructing watermarks, and you can also customize headers or question counts in our OMR Creator.',
    },
  ];

  const relatedTools = [
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Dedicated printable blank A4 OMR PDF guide with quick comparison table and print settings.',
      route: 'blank-omr-sheet-pdf',
      path: 'blank-omr-sheet-pdf',
      tag: 'Blank PDF',
    },
    {
      title: 'सीटेट ओएमआर शीट (हिंदी में)',
      desc: 'CTET पेपर 1 और पेपर 2 की 150-प्रश्न OMR शीट PDF डाउनलोड, सही भाग क्रम और हिंदी FAQ।',
      route: 'hindi/ctet-omr-sheet',
      path: 'hindi/ctet-omr-sheet',
      tag: 'हिंदी गाइड',
    },
    {
      title: 'Free OMR Sheet Templates Library',
      desc: 'Filter exam-specific printable PDFs for CTET, NEET (180Q), UPSC, MPPSC, UPTET, MP TET & REET.',
      route: 'templates',
      path: 'templates',
      tag: '17 Creator Templates',
    },
    {
      title: 'CTET 150Q OMR Sheet PDF & Practice',
      desc: 'Unofficial Paper 1 & Paper 2 150-question practice PDFs and online bubbling simulator.',
      route: 'ctet-omr-sheet',
      path: 'ctet-omr-sheet',
      tag: 'CTET 150Q',
    },
    {
      title: 'Online OMR Sheet Simulator',
      desc: 'Practice filling OMR bubbles directly on mobile or laptop with timer and instant evaluation.',
      route: 'online-omr-sheet',
      path: 'online-omr-sheet',
      tag: 'Digital Practice',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Build a custom 5 to 200 question OMR sheet with your institute name, sections & roll grid.',
      route: 'creator',
      path: 'creator',
      tag: 'Live Editor',
    },
    {
      title: 'Competitive Exam OMR Guides',
      desc: 'Explore exam-wise mock sheet guides for NEET UG, JEE Main, SSC CGL, CUET, and CTET.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
  ];

  // Funnel step 1: download ke baad wala card (mobile+desktop) dikha.
  useEffect(() => {
    if (lastDownloadedItem) {
      trackOMREvent('sample_viewed', {
        source: 'post_download',
        source_page: 'omr-sheet-pdf',
        item_id: 'test_pass',
        item_name: 'Test Pass',
        exam_type: lastDownloadedItem.examType,
        question_count: lastDownloadedItem.questions,
      });
    }
  }, [lastDownloadedItem]);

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
        source_page: 'omr-sheet-pdf-post-download',
        target_route: 'practice',
      });
    }
    if (item.category === 'exam' && item.examSlug) {
      onNavigate(`pyq/${item.examSlug}`);
      return;
    }
    if (onStartPractice) {
      onStartPractice({
        id: item.id,
        name: item.isUnofficialExamPractice
          ? item.shortTitle
          : `Blank ${item.questions}Q Practice Sheet`,
        questionsCount: item.questions,
        durationMinutes: item.durationMinutes,
        optionsCount: item.options,
        sections: item.config.sections,
        examType: item.examType,
      });
    } else {
      onNavigate('practice');
    }
  };

  const thumbWebp = (item: StaticOMRPdfItem) =>
    item.previewImage.replace(/-preview\.png$/, '-preview-thumb.webp');

  const renderMobilePdfCard = (item: StaticOMRPdfItem) => (
    <article
      key={item.id}
      className="rounded-[14px] border border-[#e3e8f1] bg-white p-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
    >
      <button
        type="button"
        onClick={() => setPreviewItem(item)}
        aria-label={`Preview ${item.title}`}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
      >
        <SheetPreview questions={item.questions} className="h-[118px] pb-[8px]" />
      </button>
      <p className="mb-0 mt-[12px] line-clamp-2 text-[13.5px] font-bold leading-[1.25] text-[#1a2436]">
        {item.shortTitle || item.title}
      </p>
      <p className="mb-0 mt-[2px] line-clamp-1 text-[11.5px] font-medium text-[#5d6b82]">
        {item.questions} sawal{item.patternNote ? ` · ${item.patternNote}` : ' · A4 PDF'}
      </p>
      <div className="mt-[11px] grid grid-cols-1 gap-2">
        <a
          href={item.pdfPath}
          download={item.pdfFilename}
          onClick={() => handleStaticDownloadClick(item, 'omr-sheet-pdf')}
          className="flex min-h-[40px] items-center justify-center gap-[7px] whitespace-nowrap rounded-[9px] bg-[#eef3fd] px-2 text-[13px] font-bold text-[#1748b5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
        >
          <Download className="h-[14px] w-[14px] shrink-0" aria-hidden="true" />
          Download
        </a>
        <button
          type="button"
          onClick={() => handleLaunchPractice(item)}
          className="flex min-h-[40px] items-center justify-center rounded-[9px] border border-[#e3e8f1] bg-white px-2 text-[13px] font-bold text-[#1a2436] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
        >
          Practice
        </button>
      </div>
    </article>
  );

  return (
    <>
      <MobilePrototypePage
        routeLabel="/omr-sheet-pdf"
        title="OMR Sheet PDFs"
        description="Free A4 sheets · exam chuno, download karo."
        onBack={() => onNavigate('home')}
      >
        <div className="space-y-4">
          <label className="flex h-[52px] items-center gap-[10px] rounded-[12px] border border-[#e3e8f1] bg-white pl-[16px] pr-[8px] shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
            <Search className="h-5 w-5 shrink-0 text-[#66748a]" />
            <input
              value={sheetSearch}
              onChange={(e) => setSheetSearch(e.target.value)}
              placeholder="Sheet khojo…"
              aria-label="Search OMR sheets by exam"
              className="w-full bg-transparent text-[15px] font-semibold text-[#17243e] outline-none placeholder:text-[#8a97ad]"
            />
            {sheetSearch && (
              <button type="button" onClick={() => setSheetSearch('')} aria-label="Clear search" className="text-[13px] font-bold text-[#2463eb]">Clear</button>
            )}
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter sheets by exam type">
            {streamChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={sheetStream === chip.id}
                onClick={() => setSheetStream(chip.id)}
                className={`min-h-[40px] shrink-0 rounded-full border px-[15px] py-[9px] text-[13.5px] font-bold ${sheetStream === chip.id ? 'border-[#1f5fe0] bg-[#1f5fe0] text-white' : 'border-[#e3e8f1] bg-white text-[#5d6b82]'}`}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter sheets by question count">
            <button type="button" onClick={() => setSheetCount(null)} className={`min-h-[36px] shrink-0 rounded-full border px-[13px] py-[7px] text-[12.5px] font-bold ${sheetCount === null ? 'border-[#1a2436] bg-[#1a2436] text-white' : 'border-[#e3e8f1] bg-white text-[#5d6b82]'}`}>Sab count</button>
            {sheetCountOptions.map((count) => (
              <button key={count} type="button" onClick={() => setSheetCount(sheetCount === count ? null : count)} className={`min-h-[36px] shrink-0 rounded-full border px-[13px] py-[7px] text-[12.5px] font-bold ${sheetCount === count ? 'border-[#1a2436] bg-[#1a2436] text-white' : 'border-[#e3e8f1] bg-white text-[#5d6b82]'}`}>{count}Q</button>
            ))}
          </div>
          {sheetFilterActive && (
            <MobileInfoStrip>
              {filteredExamPdfs.length + filteredBlankPdfs.length} sheet mili
              {sheetSearch.trim() ? ` "${sheetSearch.trim()}" ke liye` : ''}.{' '}
              <button type="button" className="font-bold text-[#2463eb] underline" onClick={() => { setSheetSearch(''); setSheetStream('all'); setSheetCount(null); }}>
                Filter saaf karo
              </button>
            </MobileInfoStrip>
          )}
          {filteredExamPdfs.length > 0 && (
            <>
              <MobileSectionTitle>Exam-wise prebuilt sheets</MobileSectionTitle>
              <div className="grid grid-cols-2 gap-[13px]">
                {filteredExamPdfs.map(renderMobilePdfCard)}
              </div>
            </>
          )}
          {filteredBlankPdfs.length > 0 && (
            <>
              <MobileSectionTitle className="pt-2">Blank sheets</MobileSectionTitle>
              <div className="grid grid-cols-2 gap-[13px]">
                {filteredBlankPdfs.map(renderMobilePdfCard)}
              </div>
            </>
          )}
          {filteredExamPdfs.length === 0 && filteredBlankPdfs.length === 0 && (
            <MobileInfoStrip>
              Is search par koi sheet nahi mili. Exam ka naam dusre shabdon me try karo, jaise "CTET", "Patwari" ya "SSC".
            </MobileInfoStrip>
          )}
          {lastDownloadedItem && (
            <MobileInfoStrip>
              Your OMR sheet is ready! Ab isi format me online practice karein — bina print kiye, timer aur instant scorecard ke saath.
              <button type="button" onClick={() => handleLaunchPractice(lastDownloadedItem, true)} className={`${mobilePrimaryButtonClass} mt-3 w-full`}>
                Start free practice ({lastDownloadedItem.questions}Q) →
              </button>
              <a
                href="/test-pass"
                onClick={(e) => {
                  trackOMREvent('product_cta_clicked', { source: 'post_download', source_page: 'omr-sheet-pdf', item_id: 'test_pass', item_name: 'Test Pass', target_route: 'test-pass' });
                  trackOMREvent('test_pass_cta_clicked', { source: 'post_download', source_page: 'omr-sheet-pdf' });
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate('test-pass');
                  }
                }}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-xl border border-amber-500 bg-amber-400 px-3 text-[13px] font-bold text-amber-950"
              >
                Test Pass {testPassPriceLabel('teaching')} se{isTestPassOfferActive() ? ' (New Year Offer, regular ₹149)' : ''} — Live PYQ Papers
              </a>
              <button type="button" onClick={() => setLastDownloadedItem(null)} className="mt-2 w-full text-center text-[12px] font-semibold text-slate-500 underline underline-offset-2">
                Band karein
              </button>
            </MobileInfoStrip>
          )}
          <MobileSectionTitle className="pt-2">More free tools</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow icon={<Sliders className="h-5 w-5" />} title="OMR Sheet Creator" subtitle="Custom count and sections" onClick={() => onNavigate('creator')} />
            <MobileListRow icon={<Printer className="h-5 w-5" />} title="Free templates" subtitle="Exam-wise A4 layouts" onClick={() => onNavigate('templates')} />
            <MobileListRow icon={<Play className="h-5 w-5" />} title="Digital OMR practice" subtitle="Timer and instant result" onClick={() => onNavigate('practice')} />
            <MobileListRow icon={<FolderUp className="h-5 w-5" />} title="Upload Your PDF" subtitle="Apne paper ke saath practice" onClick={() => onNavigate('pyq/local-practice')} />
          </div>
          <MobileSectionTitle className="pt-2">Questions</MobileSectionTitle>
          <div className="space-y-3">
            {faqs.map((faq) => (
              <details key={faq.q} className="rounded-[16px] border border-[#e2e8f1] bg-white p-4">
                <summary className="cursor-pointer text-[15px] font-bold leading-snug text-[#17243e]">{faq.q}</summary>
                <p className="mt-2 text-[14px] font-medium leading-relaxed text-[#66748a]">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </MobilePrototypePage>
    <div className="hidden bg-[#F8FAFC] min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8 md:block">
      <div className="max-w-6xl mx-auto space-y-12 sm:space-y-14">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'OMR Sheet PDF' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-left space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Download className="w-3.5 h-3.5" />
            <span>No login · A4 printable</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
            Free OMR Sheet PDF Download – Exam-wise Prebuilt Sheets &amp; Blank 25–200 Questions
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Search and download free, watermark-free black-and-white A4 (210 × 297 mm) prebuilt OMR sheet PDFs for CTET, UPSC, MPPSC, UPPSC, BPSC, MP Patwari, SSC, Railway, NEET, JEE, CLAT and more exams — plus blank 25, 50, 100, 150, 180, and 200 question sheets — without login — calibrated for 100% Actual Size printing on 70–80 GSM paper. Preview every verified layout below, explore exam-specific sheets in our{' '}
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
            >
              OMR Sheet Template Library
            </a>
            , or start timed digital bubbling on our{' '}
            <a
              href="https://omrwallah.in/online-omr-sheet"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('online-omr-sheet');
                }
              }}
              className="text-[#1E1B4B] font-bold underline decoration-indigo-300 underline-offset-2 hover:decoration-[#1E1B4B]"
            >
              Online OMR Sheet
            </a>{' '}
            page.
          </p>

          {/* Quick Size Shortcuts (50 / 100 / 150 / 200 Questions) */}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {[
              { q: 50, href: '/pdfs/omr-sheet-50-questions.pdf', file: 'omr-sheet-50-questions.pdf' },
              { q: 100, href: '/pdfs/omr-sheet-100-questions.pdf', file: 'omr-sheet-100-questions.pdf' },
              { q: 150, href: '/pdfs/omr-sheet-150-questions.pdf', file: 'omr-sheet-150-questions.pdf' },
              { q: 200, href: '/pdfs/omr-sheet-200-questions.pdf', file: 'omr-sheet-200-questions.pdf' },
            ].map((s) => (
              <a
                key={s.q}
                href={s.href}
                download={s.file}
                onClick={() => {
                  const found = BLANK_STATIC_OMR_PDFS.find((x) => x.questions === s.q);
                  if (found) handleStaticDownloadClick(found, 'omr-sheet-pdf-hero-shortcut');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl text-xs font-bold text-[#1E1B4B] transition tabular-nums shadow-2xs"
              >
                <Download className="w-3.5 h-3.5 text-[#C2410C]" />
                <span>{`${s.q}Q PDF`}</span>
              </a>
            ))}
          </div>

          {lastDownloadedItem && (
            <div
              role="status"
              aria-live="polite"
              className="max-w-3xl mx-auto mt-3 p-3.5 sm:px-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left shadow-xs"
            >
              <div className="min-w-0">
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
                    trackOMREvent('local_practice_cta_clicked', { source: 'post_download_omr_pdf' });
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
                      trackOMREvent('product_cta_clicked', { source: 'post_download', source_page: 'omr-sheet-pdf', item_id: 'test_pass', item_name: 'Test Pass', target_route: 'test-pass' });
                      trackOMREvent('test_pass_cta_clicked', {
                        source: 'post_download',
                        source_page: 'omr-sheet-pdf',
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

          <div className="flex flex-wrap justify-center items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-600 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B]" />
              <span>A4 Size (210 × 297 mm)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B]" />
              <span>Black &amp; White Xerox-Friendly</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B]" />
              <span>4-Corner Alignment Marks</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#1E1B4B]" />
              <span>100% Free • No Watermark</span>
            </span>
          </div>
        </header>

        {/* Direct Download Blank OMR PDF Cards (25, 50, 100, 150, 180, 200 Questions) */}
        <section aria-labelledby="blank-pdf-downloads-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2
                id="blank-pdf-downloads-heading"
                className="text-xl sm:text-2xl font-extrabold text-slate-900"
              >
                Blank Printable A4 OMR Sheet PDFs (Instant Download)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Click any verified A4 preview image to inspect the full layout or download the ready-to-print black-and-white PDF directly.
              </p>
            </div>
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] hover:underline shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Need custom count (5–200 Qs)? Open Creator</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="ow-card p-4 sm:p-5 space-y-3">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3">
              <Search className="w-5 h-5 shrink-0 text-slate-500" />
              <input
                value={sheetSearch}
                onChange={(e) => setSheetSearch(e.target.value)}
                placeholder="Apne exam ki sheet search karo — CTET, UPSC, MP Patwari, NEET..."
                aria-label="Search OMR sheets by exam"
                className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
              />
              {sheetSearch && (
                <button type="button" onClick={() => setSheetSearch('')} className="text-xs font-bold text-[#2463eb]">Clear</button>
              )}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {streamChips.map((chip) => (
                <button key={chip.id} type="button" onClick={() => setSheetStream(chip.id)} className={`rounded-full px-4 py-2 text-xs font-bold ${sheetStream === chip.id ? 'bg-[#2463eb] text-white' : 'border border-slate-300 bg-white text-slate-700 hover:border-[#2463eb]'}`}>{chip.label}</button>
              ))}
              <span className="mx-1 hidden h-5 w-px bg-slate-300 sm:block" />
              <button type="button" onClick={() => setSheetCount(null)} className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${sheetCount === null ? 'bg-[#17243e] text-white' : 'border border-slate-300 bg-white text-slate-700'}`}>Sab count</button>
              {sheetCountOptions.map((count) => (
                <button key={count} type="button" onClick={() => setSheetCount(sheetCount === count ? null : count)} className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${sheetCount === count ? 'bg-[#17243e] text-white' : 'border border-slate-300 bg-white text-slate-700'}`}>{count}Q</button>
              ))}
            </div>
            {sheetFilterActive && (
              <p className="text-xs font-semibold text-slate-600">
                {filteredExamPdfs.length + filteredBlankPdfs.length} sheet mili.{' '}
                <button type="button" className="font-bold text-[#2463eb] underline" onClick={() => { setSheetSearch(''); setSheetStream('all'); setSheetCount(null); }}>Filter saaf karo</button>
              </p>
            )}
          </div>

          {filteredBlankPdfs.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredBlankPdfs.map((item, idx) => (
              <article
                key={item.id}
                className="ow-card-interactive overflow-hidden flex flex-col sm:flex-row"
              >
                {/* Real PDF Preview Image Column */}
                <div className="sm:w-48 bg-slate-100/80 border-b sm:border-b-0 sm:border-r border-slate-200 p-4 flex flex-col items-center justify-center relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E1B4B] rounded-sm transition-transform hover:scale-[1.03]"
                    aria-label={`Preview full A4 ${item.title}`}
                  >
                    <img
                      src={thumbWebp(item)}
                      alt={item.imageAlt}
                      width={item.imageWidth}
                      height={item.imageHeight}
                      loading={idx < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-[136px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
                    />
                  </button>
                  <span className="mt-2.5 text-[10px] font-bold text-slate-600">
                    1 Page A4 • {item.columns} Columns
                  </span>
                </div>

                {/* Card Details & Actions */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2 py-0.5 rounded-md">
                        {item.badge}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        A–D Bubbles • B&amp;W
                      </span>
                    </div>
                    <h3 className="font-extrabold text-base sm:text-lg text-slate-900">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.description}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      <strong className="text-slate-700">Ideal for:</strong> {item.bestFor}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <a
                      href={item.pdfPath}
                      download={item.pdfFilename}
                      onClick={() => handleStaticDownloadClick(item, 'omr-sheet-pdf')}
                      className="w-full py-2.5 px-4 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download {item.questions}Q Blank PDF</span>
                    </a>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="py-2 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchPractice(item)}
                        className="py-2 px-2 bg-indigo-50 hover:bg-[#1E1B4B] text-[#1E1B4B] hover:text-white border border-indigo-200 hover:border-[#1E1B4B] font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Practice</span>
                      </button>
                      <a
                        href="https://omrwallah.in/creator"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            if (item.templateId && onSelectTemplate) {
                              onSelectTemplate(item.templateId);
                            } else {
                              onNavigate('creator');
                            }
                          }
                        }}
                        className="py-2 px-2 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-slate-300 font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1"
                      >
                        <span>Customize</span>
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
          )}
        </section>

        {/* Exam-Specific Printable PDFs Strip */}
        <section className="ow-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                Exam-wise Prebuilt OMR Sheet PDFs — Search &amp; Download
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Har exam ke asal pattern (question count, duration, marking) par bani unofficial practice sheet — upar search/filter se apna exam chuno. All exam-specific sheets are unofficial self-study practice resources.
              </p>
            </div>
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] hover:underline shrink-0"
            >
              <span>View All Exam Templates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Direct Static Unofficial Exam-wise PDF Downloads */}
          {filteredExamPdfs.length === 0 ? (
            <p className="text-sm font-semibold text-slate-600">Is search/filter par koi exam sheet nahi mili. Exam ka naam dusre shabdon me try karo, jaise "CTET", "Patwari" ya "SSC".</p>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredExamPdfs.map((item) => (
              <article
                key={item.id}
                className="bg-[#F8FAFC] border border-slate-200/90 rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-center sm:items-stretch"
              >
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  className="shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E1B4B] rounded-sm transition-transform hover:scale-[1.03]"
                  aria-label={`Preview full A4 ${item.title}`}
                >
                  <img
                    src={thumbWebp(item)}
                    alt={item.imageAlt}
                    width={item.imageWidth}
                    height={item.imageHeight}
                    loading="lazy"
                    decoding="async"
                    className="w-[108px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
                  />
                </button>
                <div className="flex-1 flex flex-col justify-between gap-3 w-full">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-extrabold tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2 py-0.5 rounded-md">
                        {item.badge}
                      </span>
                      <span className="text-[10px] font-bold bg-orange-50 text-[#9A3412] border border-orange-200/80 px-2 py-0.5 rounded-md">
                        Unofficial Practice Sheet
                      </span>
                    </div>
                    <h3 className="font-extrabold text-sm sm:text-base text-slate-900">
                      {item.shortTitle}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                    {item.patternNote && <p className="text-[11px] font-semibold text-slate-500">{item.patternNote} • {item.durationMinutes} mins</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={item.pdfPath}
                      download={item.pdfFilename}
                      onClick={() => handleStaticDownloadClick(item, 'omr-sheet-pdf-ctet')}
                      className="flex-1 py-2 px-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-lg transition flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="py-2 px-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 font-bold text-xs rounded-lg transition cursor-pointer"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLaunchPractice(item)}
                      className="py-2 px-3 bg-indigo-50 hover:bg-[#1E1B4B] text-[#1E1B4B] hover:text-white border border-indigo-200 font-bold text-xs rounded-lg transition cursor-pointer"
                    >
                      Practice
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              {
                title: 'CTET 150Q OMR Guide',
                desc: 'Paper 1 & Paper 2 unofficial practice sheets + 2.5h timer',
                route: 'ctet-omr-sheet',
                path: '/ctet-omr-sheet',
              },
              {
                title: 'NEET UG OMR Sheet',
                desc: '180 compulsory Qs & mock guide for Physics, Chem & Bio',
                route: 'neet-omr-sheet',
                path: '/neet-omr-sheet',
              },
              {
                title: 'SSC & PSC 100Q Sheet',
                desc: '4-column 100-question answer sheet for SSC, UPSC & MPPSC',
                route: 'ssc-omr-sheet',
                path: '/ssc-omr-sheet',
              },
              {
                title: 'CUET 50Q OMR Sheet',
                desc: '2-column 50-question practice layout for domain subjects',
                route: 'cuet-omr-sheet',
                path: '/cuet-omr-sheet',
              },
            ].map((item) => (
              <a
                key={item.route}
                href={`https://omrwallah.in${item.path}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate(item.route);
                  }
                }}
                className="p-4 bg-[#F8FAFC] hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-300 rounded-xl transition space-y-1 block"
              >
                <div className="font-bold text-slate-900 flex items-center justify-between">
                  <span>{item.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#1E1B4B] shrink-0" />
                </div>
                <p className="text-slate-600 leading-relaxed">{item.desc}</p>
              </a>
            ))}
          </div>
        </section>

        {/* Printing Best Practices */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              How to Print A4 OMR Sheet PDFs Correctly
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Select &ldquo;Actual Size&rdquo; (100% Scale):</strong> Never use &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Printable Area&rdquo;, as scaling shifts corner registration marks.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Use 70–80 GSM White A4 Paper:</strong> Standard A4 copier paper (210mm × 297mm) prevents ballpoint pen ink from bleeding through to the reverse side.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Black-and-White / Grayscale Mode:</strong> Every sheet is designed for crisp monochrome printing so Xerox shops and home laser/inkjet printers keep bubble outlines sharp.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <ShieldCheck className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>Use a Blue or Black Ballpoint Pen:</strong> Practice darkening circles completely without stray ticks, crosses, or whitener fluid.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About OMR Sheet PDFs
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="ow-card p-5 space-y-2"
              >
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related Tools Section */}
        {/* Contextual Test Pass internal link (SEO) */}
        <TestPassContextualCta
          examName="Live Exam"
          planLabel="₹149 se shuru"
          source="omr_sheet_pdf"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related OMR Tools &amp; Resources"
          subtitle="Switch between printable blank PDFs, exam-specific templates, custom sheet design, and online timed practice."
          links={relatedTools}
          onNavigate={onNavigate}
        />

        {/* Bottom CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-7 sm:p-10 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Need a Custom Header or Question Count?
          </h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Add your coaching name, custom subject sections, or roll number grid in our browser-based OMR Creator—or start practicing online right away.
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
              className="inline-block px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs"
            >
              Open Custom OMR Creator
            </a>
            <a
              href="https://omrwallah.in/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('practice');
                }
              }}
              className="inline-block px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 font-bold text-sm rounded-xl transition"
            >
              Start Online OMR Practice
            </a>
          </div>
        </div>
      </div>

    </div>
      {/* Full A4 Sheet Preview Modal (preserves dynamic vector PDF download & customization) */}
      <TemplatePreviewModal
        title={previewItem ? `${previewItem.title} — Full A4 Preview` : ''}
        subtitle={
          previewItem
            ? `${previewItem.questions} Questions • ${
                previewItem.examType === 'CTET'
                  ? '4 Options (1–4)'
                  : `${previewItem.options} Options (A–${String.fromCharCode(64 + previewItem.options)})`
              } • ${previewItem.columns} Columns • Monochrome A4`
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
                  sourcePage: 'omr-sheet-pdf-modal',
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
    </>
  );
};
