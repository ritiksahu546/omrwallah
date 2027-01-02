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
  Plus,
  Pencil,
  ChevronRight,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import {
  ALL_EXAM_STATIC_OMR_PDFS,
  BLANK_STATIC_OMR_PDFS,
  StaticOMRPdfItem,
} from '../../data/staticPdfs';
import { PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import { notifyPdfDownloaded } from '../../utils/postDownloadBanner';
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
  const desktopPdfs = [...filteredBlankPdfs, ...filteredExamPdfs];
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
    // Inline card page ke neeche hai, mobile par dikhta nahi tha — fixed
    // practice bar turant screen par aaye isliye notify bhi karo.
    notifyPdfDownloaded({
      id: item.templateId,
      name: item.title,
      questionsCount: item.questions,
      optionsCount: item.options,
      durationMinutes: item.durationMinutes,
      examType: item.examType,
      sourcePage: 'omr-sheet-pdf',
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

  const renderDesktopPdfCard = (item: StaticOMRPdfItem, idx: number) => (
    <article
      key={item.id}
      className="grid min-h-[216px] grid-cols-[138px_1fr] overflow-hidden rounded-[15px] border border-[#dfe6ef] bg-white shadow-[0_2px_8px_rgba(25,45,80,0.045)]"
    >
      <div className="grid place-items-center border-r border-[#dfe6ef] bg-[#f6f8fc] p-[15px]">
        <button
          type="button"
          onClick={() => setPreviewItem(item)}
          aria-label={`Preview ${item.title}`}
          className="cursor-pointer rounded-[2px] transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#235ee8]"
        >
          <img
            src={thumbWebp(item)}
            alt={item.imageAlt}
            width={item.imageWidth}
            height={item.imageHeight}
            loading={idx < 2 ? 'eager' : 'lazy'}
            decoding="async"
            className="h-auto w-[108px] rounded-[2px] border border-slate-300 bg-white shadow-xs"
          />
        </button>
      </div>
      <div className="flex min-w-0 flex-col gap-[9px] p-[17px]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-[6px] bg-[#f1f4f8] px-2 py-1 text-[11px] font-bold text-[#53647c]">
            {item.questions} QUESTIONS
          </span>
          <span className="inline-flex items-center rounded-[6px] bg-[#e6f5ed] px-2 py-1 text-[11px] font-bold text-[#187448]">
            FREE
          </span>
        </div>
        <h2 className="text-[17px] font-bold leading-[1.35] tracking-[-0.22px] text-[#15233e]">
          {item.category === 'blank'
            ? `${item.questions} Questions Blank OMR Sheet`
            : item.shortTitle}
        </h2>
        <p className="text-[12px] leading-[1.5] text-[#66758c]">
          {item.category === 'blank'
            ? 'A4 black-and-white · 4 options · printable'
            : `Unofficial practice sheet · A4 printable${item.patternNote ? ` · ${item.patternNote}` : ''}`}
        </p>
        <div className="mt-auto flex gap-[7px] pt-[5px]">
          <a
            href={item.pdfPath}
            download={item.pdfFilename}
            onClick={() => handleStaticDownloadClick(item, 'omr-sheet-pdf')}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] text-[14px] font-[650] text-white transition hover:border-[#1647bf] hover:bg-[#1647bf] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            Download PDF
          </a>
          <button
            type="button"
            onClick={() => setPreviewItem(item)}
            className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
          >
            <Eye className="h-5 w-5" aria-hidden="true" />
            Preview
          </button>
        </div>
        <div className="flex gap-[7px]">
          <button
            type="button"
            onClick={() => handleLaunchPractice(item)}
            className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe9ff] bg-[#edf3ff] px-[15px] py-[10px] text-[14px] font-[650] text-[#1647bf] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
          >
            <Play className="h-5 w-5" aria-hidden="true" />
            Practice online
          </button>
          <a
            href="https://omrwallah.in/creator"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                if (item.templateId && onSelectTemplate) onSelectTemplate(item.templateId);
                else onNavigate('creator');
              }
            }}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
          >
            <Pencil className="h-5 w-5" aria-hidden="true" />
            Customize
          </a>
        </div>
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
    <div className="hidden min-h-screen bg-[#f3f6fb] px-7 pb-[34px] pt-[25px] text-[#15233e] md:block">
      <div className="mx-auto w-full max-w-[1320px]">
        <nav aria-label="Breadcrumb" className="mb-[18px] flex items-center gap-2 text-[12px] text-[#79879b]">
          <a
            href="/"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('home');
              }
            }}
            className="font-semibold text-[#5876bb] hover:underline"
          >
            Home
          </a>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span aria-current="page">Free OMR Sheet PDFs</span>
        </nav>

        <header className="mb-5 flex items-end justify-between gap-4">
          <div>
            <span className="mb-[7px] block text-[12px] font-[650] uppercase tracking-[0.04em] text-[#3570d8]">
              A4 printable · No login required
            </span>
            <h1 className="mb-[7px] text-[31px] font-bold leading-[1.15] tracking-[-1.1px] text-[#15233e]">
              Free OMR Sheet PDFs
            </h1>
            <p className="max-w-[780px] text-[14px] leading-[1.5] text-[#66758c]">
              Download printable A4 answer sheets by exam or choose a blank sheet with your preferred question count.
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
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] text-[14px] font-[650] text-white transition hover:border-[#1647bf] hover:bg-[#1647bf] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            Create custom OMR
          </a>
        </header>

        <section aria-label="Search and filter OMR sheet PDFs" className="mb-4 rounded-[15px] border border-[#dfe6ef] bg-white p-[14px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
          <div className="flex items-center gap-2">
            <label className="flex min-h-[42px] min-w-[220px] flex-1 items-center gap-[9px] rounded-[10px] border border-[#dfe6ef] bg-[#f8fafd] px-3 focus-within:border-[#90b0fa] focus-within:shadow-[0_0_0_2px_#e6efff]">
              <Search className="h-5 w-5 shrink-0 text-[#7b8aa1]" aria-hidden="true" />
              <input
                value={sheetSearch}
                onChange={(e) => setSheetSearch(e.target.value)}
                placeholder="Search CTET, NEET, MP TET, 100 questions…"
                aria-label="Search PDFs"
                className="h-[40px] w-full min-w-[70px] bg-transparent text-[14px] text-[#15233e] outline-none placeholder:text-[#66758c]"
              />
              {sheetSearch && (
                <button type="button" onClick={() => setSheetSearch('')} className="shrink-0 text-[12px] font-bold text-[#235ee8]">
                  Clear
                </button>
              )}
            </label>
            <select
              aria-label="Filter by category"
              value={sheetStream}
              onChange={(e) => setSheetStream(e.target.value as typeof sheetStream)}
              className="min-h-[42px] min-w-[150px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
            >
              <option value="all">All categories</option>
              <option value="blank">Blank</option>
              <option value="teaching">Teaching</option>
              <option value="government">Government</option>
              <option value="entrance">Entrance</option>
            </select>
            <select
              aria-label="Filter by question count"
              value={sheetCount === null ? 'all' : String(sheetCount)}
              onChange={(e) => setSheetCount(e.target.value === 'all' ? null : Number(e.target.value))}
              className="min-h-[42px] min-w-[170px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]"
            >
              <option value="all">All question counts</option>
              {sheetCountOptions.map((count) => (
                <option key={count} value={count}>{count}</option>
              ))}
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-[7px]" aria-label="Question count shortcuts">
            {(['All', 25, 50, 100, 150, 180, 200] as const).map((count) => {
              const active = count === 'All' ? sheetCount === null : sheetCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSheetCount(count === 'All' ? null : count)}
                  className={`cursor-pointer whitespace-nowrap rounded-[8px] border px-3 py-[7px] text-[14px] font-semibold transition ${active ? 'border-[#b8cdfc] bg-[#eaf0ff] text-[#194cc9]' : 'border-[#dfe6ef] bg-white text-[#516078] hover:border-[#9eb8f4] hover:bg-[#f9fbff]'}`}
                >
                  {count === 'All' ? 'All sizes' : `${count}Q`}
                </button>
              );
            })}
          </div>
        </section>

          {lastDownloadedItem && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 p-3.5 sm:px-5 rounded-[11px] bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left shadow-xs"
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

        <p className="mb-3 text-[12px] text-[#66758c]" aria-live="polite">
          {desktopPdfs.length} sheets · free A4 PDF download
          {sheetFilterActive && (
            <>
              {' · '}
              <button
                type="button"
                onClick={() => { setSheetSearch(''); setSheetStream('all'); setSheetCount(null); }}
                className="font-bold text-[#235ee8] underline underline-offset-2"
              >
                Reset filters
              </button>
            </>
          )}
        </p>

        {desktopPdfs.length > 0 ? (
          <section aria-label="OMR sheet PDF downloads" className="grid grid-cols-2 gap-[14px]">
            {desktopPdfs.map(renderDesktopPdfCard)}
          </section>
        ) : (
          <section className="rounded-[15px] border border-[#dfe6ef] bg-white p-[42px] text-center shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
            <h2 className="mb-2 text-[17px] font-bold text-[#15233e]">No sheets match</h2>
            <p className="mb-4 text-[14px] text-[#66758c]">Try a different exam or question count.</p>
            <button
              type="button"
              onClick={() => { setSheetSearch(''); setSheetStream('all'); setSheetCount(null); }}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]"
            >
              Reset filters
            </button>
          </section>
        )}

        <section aria-label="Exam OMR sheet guides" className="mt-7 grid grid-cols-4 gap-[14px]">
          {[
            { title: 'CTET 150Q OMR Guide', desc: 'Paper 1 & Paper 2 unofficial practice sheets + 2.5h timer', route: 'ctet-omr-sheet', path: '/ctet-omr-sheet' },
            { title: 'NEET UG OMR Sheet', desc: '180 compulsory Qs & mock guide for Physics, Chem & Bio', route: 'neet-omr-sheet', path: '/neet-omr-sheet' },
            { title: 'SSC & PSC 100Q Sheet', desc: '4-column 100-question answer sheet for SSC, UPSC & MPPSC', route: 'ssc-omr-sheet', path: '/ssc-omr-sheet' },
            { title: 'CUET 50Q OMR Sheet', desc: '2-column 50-question practice layout for domain subjects', route: 'cuet-omr-sheet', path: '/cuet-omr-sheet' },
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
              className="block rounded-[15px] border border-[#dfe6ef] bg-white p-[17px] shadow-[0_2px_8px_rgba(25,45,80,0.045)] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]"
            >
              <span className="flex items-center justify-between gap-2 text-[14px] font-bold text-[#15233e]">
                {item.title}
                <ArrowRight className="h-4 w-4 shrink-0 text-[#235ee8]" aria-hidden="true" />
              </span>
              <span className="mt-1 block text-[12px] leading-[1.5] text-[#66758c]">{item.desc}</span>
            </a>
          ))}
        </section>

        {/* Printing Best Practices */}
        <section className="ow-card mt-7 p-6 sm:p-8 space-y-5">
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
        <section className="mt-7 space-y-4">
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
