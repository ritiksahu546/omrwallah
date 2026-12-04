import React, { useState } from 'react';
import {
  Download,
  Printer,
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  Eye,
  Play,
  Loader2,
  Sliders,
  ShieldCheck,
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { TemplateMiniPreview } from '../../components/omr/TemplateMiniPreview';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA } from '../../data/templates';
import { OMRConfig, PracticeLaunchConfig } from '../../types/omr';

interface OMRSheetPdfLandingProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface BlankPdfOption {
  id: string;
  templateId?: string;
  badge: string;
  title: string;
  questions: number;
  columns: number;
  durationMinutes: number;
  filename: string;
  description: string;
  bestFor: string;
  config: OMRConfig;
}

const buildBlankMonochromeConfig = (
  id: string,
  questionsCount: number,
  columns: '2' | '4',
  title: string,
  subtitle: string
): OMRConfig => ({
  ...DEFAULT_OMR_CONFIG,
  id,
  title,
  category: 'Blank',
  questionsCount,
  optionsCount: 4,
  optionLabels: ['A', 'B', 'C', 'D'],
  layoutColumns: columns,
  gridDensity: questionsCount >= 150 ? 'compact' : 'standard',
  rollNumberDigits: questionsCount >= 150 ? 8 : 7,
  rollNumberStyle: questionsCount >= 180 ? 'boxes' : 'both',
  enableSections: false,
  sections: undefined,
  enableInstructions: questionsCount <= 150,
  enableWatermark: false,
  printMode: 'monochrome',
  header: {
    ...DEFAULT_OMR_CONFIG.header,
    schoolName: 'BLANK OMR ANSWER SHEET',
    tagline: subtitle,
    examName: `${questionsCount} Questions • A4 Black & White Printable`,
    subjectName: 'General Practice / Mock Test',
    timeDuration: questionsCount === 50 ? '45 Mins' : questionsCount === 100 ? '120 Mins' : questionsCount === 150 ? '150 Mins' : '180 Mins',
    setSeries: 'A',
  },
  footerText: 'Free Printable Blank A4 OMR Sheet • OMRWallah.in',
});

export const OMRSheetPdfLanding: React.FC<OMRSheetPdfLandingProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
  showToast,
}) => {
  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);
  const [previewItem, setPreviewItem] = useState<BlankPdfOption | null>(null);

  const blankPdfOptions: BlankPdfOption[] = [
    {
      id: 'blank-50-pdf',
      templateId: 'school-exam-50',
      badge: '50 QUESTIONS',
      title: '50 Questions Blank OMR Sheet PDF',
      questions: 50,
      columns: 2,
      durationMinutes: 45,
      filename: 'OMRWallah-Blank-50-Questions-A4.pdf',
      description:
        'Clean 2-column black-and-white A4 sheet with roll number bubbles, candidate signature box, and spacious A–D circles.',
      bestFor: 'CUET domain tests, school chapter quizzes, coaching weekly drills',
      config: buildBlankMonochromeConfig(
        'blank-50-pdf',
        50,
        '2',
        'Blank 50 Questions OMR Sheet (A4)',
        'Standard 2-Column Monochrome Practice Layout'
      ),
    },
    {
      id: 'blank-100-pdf',
      templateId: 'ssc-style-100',
      badge: '100 QUESTIONS',
      title: '100 Questions Blank OMR Sheet PDF',
      questions: 100,
      columns: 4,
      durationMinutes: 120,
      filename: 'OMRWallah-Blank-100-Questions-A4.pdf',
      description:
        'Balanced 4-column A4 format (25 questions per column) with 4-corner alignment marks and crisp monochrome bubble borders.',
      bestFor: 'UPSC Prelims GS, SSC CGL/CHSL, MPPSC & State PSC mock papers',
      config: buildBlankMonochromeConfig(
        'blank-100-pdf',
        100,
        '4',
        'Blank 100 Questions OMR Sheet (A4)',
        'Standard 4-Column Competitive Mock Layout'
      ),
    },
    {
      id: 'blank-150-pdf',
      templateId: 'ctet-paper1-150',
      badge: '150 QUESTIONS',
      title: '150 Questions Blank OMR Sheet PDF',
      questions: 150,
      columns: 4,
      durationMinutes: 150,
      filename: 'OMRWallah-Blank-150-Questions-A4.pdf',
      description:
        'Single-page A4 high-contrast 150-question answer grid engineered for zero toner bleed and comfortable pen bubbling.',
      bestFor: 'CTET Paper 1 & 2, UPTET, MP TET, Police SI & state teaching exams',
      config: buildBlankMonochromeConfig(
        'blank-150-pdf',
        150,
        '4',
        'Blank 150 Questions OMR Sheet (A4)',
        'Single-Page 150Q Monochrome Practice Grid'
      ),
    },
    {
      id: 'blank-200-pdf',
      templateId: 'blank-200-sheet',
      badge: '200 QUESTIONS',
      title: '200 Questions Blank OMR Sheet PDF',
      questions: 200,
      columns: 4,
      durationMinutes: 180,
      filename: 'OMRWallah-Blank-200-Questions-A4.pdf',
      description:
        'Full 4-column × 50-row monochrome A4 grid calibrated to fit all 200 questions cleanly on one sheet without clipping.',
      bestFor: 'Full-length entrance test series, medical/state mega mocks',
      config:
        TEMPLATES_DATA.find((t) => t.id === 'blank-200-sheet')?.config ||
        buildBlankMonochromeConfig(
          'blank-200-pdf',
          200,
          '4',
          'Blank 200 Questions OMR Sheet (A4)',
          'Full 4-Column × 50-Row A4 Mock Sheet'
        ),
    },
  ];

  const faqs = [
    {
      q: 'Can I download blank 50, 100, 150, and 200 question OMR sheet PDFs without login?',
      a: 'Yes. All blank black-and-white A4 OMR sheet PDFs (50, 100, 150, and 200 questions) can be previewed and downloaded directly without creating an account.',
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
      q: 'Are there watermarks on the downloaded OMR sheet PDF?',
      a: 'No, downloaded A4 PDFs are clean and free of obstructing watermarks, and you can also customize headers or question counts in our OMR Creator.',
    },
  ];

  const relatedTools = [
    {
      title: 'Free OMR Sheet Templates Library',
      desc: 'Filter exam-specific printable PDFs for CTET, NEET (180Q), UPSC, MPPSC, UPTET, MP TET & REET.',
      route: 'templates',
      path: 'templates',
      tag: '17+ Templates',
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

  const handleLaunchPractice = (item: BlankPdfOption) => {
    if (onStartPractice) {
      onStartPractice({
        id: item.id,
        name: `Blank ${item.questions}Q Practice Sheet`,
        questionsCount: item.questions,
        durationMinutes: item.durationMinutes,
        optionsCount: 4,
        examType: 'General',
      });
    } else {
      onNavigate('practice');
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10 sm:space-y-12">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'OMR Sheet PDF' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-100 text-cyan-900 text-xs font-extrabold">
            <Download className="w-3.5 h-3.5" />
            <span>NO LOGIN REQUIRED • A4 BLACK &amp; WHITE PRINTABLE</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
            Free OMR Sheet PDF Download – 50, 100, 150 &amp; 200 Questions
          </h1>
          <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Download free, watermark-free black-and-white A4 (210 × 297 mm) blank OMR sheet PDFs for 50, 100, 150, and 200 questions without login — calibrated for 100% Actual Size printing on 70–80 GSM paper. Preview layouts below, explore exam-specific sheets in our{' '}
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="text-cyan-700 font-bold hover:underline"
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
              className="text-cyan-700 font-bold hover:underline"
            >
              Online OMR Sheet
            </a>{' '}
            page.
          </p>

          <div className="flex flex-wrap justify-center items-center gap-x-5 gap-y-2 text-xs font-bold text-slate-600 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>A4 Size (210 × 297 mm)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Black &amp; White Xerox-Friendly</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>4-Corner Alignment Marks</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>100% Free • No Watermark</span>
            </span>
          </div>
        </header>

        {/* Direct Download Blank OMR PDF Cards (50, 100, 150, 200 Questions) */}
        <section aria-labelledby="blank-pdf-downloads-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2
                id="blank-pdf-downloads-heading"
                className="text-xl sm:text-2xl font-black text-slate-900"
              >
                Blank Printable A4 OMR Sheet PDFs (Instant Download)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Click any sheet preview to inspect the full A4 page or download the black-and-white PDF directly.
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
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-700 hover:text-cyan-800 hover:underline shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Need custom count (5–200 Qs)? Open Creator</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {blankPdfOptions.map((item) => {
              const isThisDownloading = downloadingId === item.id;
              return (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col sm:flex-row"
                >
                  {/* Visual Preview Column */}
                  <div className="sm:w-48 bg-slate-100/80 border-b sm:border-b-0 sm:border-r border-slate-200 p-4 flex flex-col items-center justify-center relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-600 rounded-sm transition-transform hover:scale-[1.03]"
                      aria-label={`Preview full A4 ${item.title}`}
                    >
                      <TemplateMiniPreview
                        config={item.config}
                        columns={item.columns}
                        options={4}
                        questions={item.questions}
                        compact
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
                        <span className="text-[10px] font-black tracking-wider bg-cyan-50 text-cyan-800 border border-cyan-200 px-2 py-0.5 rounded-md">
                          {item.badge}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          A–D Bubbles • B&amp;W
                        </span>
                      </div>
                      <h3 className="font-black text-base sm:text-lg text-slate-900">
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
                      <button
                        type="button"
                        disabled={Boolean(downloadingId)}
                        onClick={() =>
                          triggerDownload(item.id, item.config, item.filename, {
                            examType: 'General',
                            sourcePage: 'omr-sheet-pdf',
                          })
                        }
                        className="w-full py-2.5 px-4 bg-cyan-700 hover:bg-cyan-800 disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isThisDownloading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        <span>
                          {isThisDownloading
                            ? 'Generating A4 PDF...'
                            : `Download ${item.questions}Q Blank PDF`}
                        </span>
                      </button>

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
                          className="py-2 px-2 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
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
                          className="py-2 px-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1"
                        >
                          <span>Customize</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Exam-Specific Printable PDFs Strip */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                Looking for Exam-Specific OMR Sheet PDFs?
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Download unofficial practice layouts formatted for Indian competitive and teacher eligibility exams.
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
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700 hover:underline shrink-0"
            >
              <span>View All Exam Templates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              {
                title: 'CTET 150Q OMR PDF',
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
                className="p-4 bg-slate-50 hover:bg-cyan-50/60 border border-slate-200 hover:border-cyan-300 rounded-xl transition space-y-1 block"
              >
                <div className="font-extrabold text-slate-900 flex items-center justify-between">
                  <span>{item.title}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                </div>
                <p className="text-slate-600 leading-relaxed">{item.desc}</p>
              </a>
            ))}
          </div>
        </section>

        {/* Printing Best Practices */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-cyan-700" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              How to Print A4 OMR Sheet PDFs Correctly
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
            <div className="flex items-start gap-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
              <CheckCircle2 className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
              <p>
                <strong>Select &ldquo;Actual Size&rdquo; (100% Scale):</strong> Never use &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Printable Area&rdquo;, as scaling shifts corner registration marks.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
              <CheckCircle2 className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
              <p>
                <strong>Use 70–80 GSM White A4 Paper:</strong> Standard A4 copier paper (210mm × 297mm) prevents ballpoint pen ink from bleeding through to the reverse side.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
              <CheckCircle2 className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
              <p>
                <strong>Black-and-White / Grayscale Mode:</strong> Every sheet is designed for crisp monochrome printing so Xerox shops and home laser/inkjet printers keep bubble outlines sharp.
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200/80">
              <ShieldCheck className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
              <p>
                <strong>Use a Blue or Black Ballpoint Pen:</strong> Practice darkening circles completely without stray ticks, crosses, or whitener fluid.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-cyan-700" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About OMR Sheet PDFs
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 shadow-xs"
              >
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related Tools Section */}
        <RelatedToolsSection
          title="Related OMR Tools &amp; Resources"
          subtitle="Switch between printable blank PDFs, exam-specific templates, custom sheet design, and online timed practice."
          links={relatedTools}
          onNavigate={onNavigate}
        />

        {/* Bottom CTA */}
        <div className="p-6 sm:p-8 bg-cyan-800 rounded-2xl text-white text-center space-y-4 shadow-md">
          <h2 className="text-2xl sm:text-3xl font-black">
            Need a Custom Header or Question Count?
          </h2>
          <p className="text-sm sm:text-base text-cyan-100 max-w-xl mx-auto">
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
              className="inline-block px-6 py-3 bg-white text-cyan-900 hover:bg-cyan-50 font-bold text-sm rounded-xl transition shadow-xs"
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
              className="inline-block px-6 py-3 bg-cyan-950/60 hover:bg-cyan-950 text-white border border-cyan-500/40 font-bold text-sm rounded-xl transition shadow-xs"
            >
              Start Online OMR Practice
            </a>
          </div>
        </div>
      </div>

      {/* Full A4 Sheet Preview Modal */}
      <TemplatePreviewModal
        title={previewItem ? `${previewItem.title} — Full A4 Preview` : ''}
        subtitle={
          previewItem
            ? `${previewItem.questions} Questions • 4 Options (A–D) • ${previewItem.columns} Columns • Monochrome A4`
            : undefined
        }
        config={previewItem?.config || null}
        isDownloading={Boolean(previewItem && downloadingId === previewItem.id)}
        onClose={() => setPreviewItem(null)}
        onDownloadPdf={
          previewItem
            ? () =>
                triggerDownload(previewItem.id, previewItem.config, previewItem.filename, {
                  examType: 'General',
                  sourcePage: 'omr-sheet-pdf-modal',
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
