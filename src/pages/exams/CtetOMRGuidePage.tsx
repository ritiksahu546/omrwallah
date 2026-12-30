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
} from 'lucide-react';
import { RelatedToolsSection } from '../../components/common/RelatedToolsSection';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import { TEMPLATES_DATA } from '../../data/templates';
import { CTET_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { OMRTemplate, PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import { notifyPdfDownloaded } from '../../utils/postDownloadBanner';

interface CtetOMRGuidePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CtetOMRGuidePage: React.FC<CtetOMRGuidePageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
  showToast,
}) => {
  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);
  const [previewTemplate, setPreviewTemplate] = useState<OMRTemplate | null>(null);

  const paper1Template = TEMPLATES_DATA.find((t) => t.id === 'ctet-paper1-150')!;
  const paper2Template = TEMPLATES_DATA.find((t) => t.id === 'ctet-paper2-150')!;
  const paper1Static = CTET_STATIC_OMR_PDFS.find((p) => p.templateId === 'ctet-paper1-150')!;
  const paper2Static = CTET_STATIC_OMR_PDFS.find((p) => p.templateId === 'ctet-paper2-150')!;

  const ctetPapers = [
    {
      template: paper1Template,
      staticPdf: paper1Static,
      paperLabel: 'PAPER 1 • CLASSES I–V (PRIMARY)',
      highlights: [
        'Part I: Child Development & Pedagogy (Q1–30)',
        'Part II: Mathematics (Q31–60)',
        'Part III: Environmental Studies (Q61–90)',
        'Part IV: Language I — Compulsory (Q91–120)',
        'Part V: Language II — Compulsory (Q121–150)',
      ],
    },
    {
      template: paper2Template,
      staticPdf: paper2Static,
      paperLabel: 'PAPER 2 • CLASSES VI–VIII (ELEMENTARY)',
      highlights: [
        'Child Development & Pedagogy (30 Qs)',
        'Language I — Compulsory (30 Qs)',
        'Language II — Compulsory (30 Qs)',
        'Mathematics & Science (60 Qs) OR Social Studies / Social Science (60 Qs)',
      ],
    },
  ];

  const faqs = [
    {
      q: 'How many questions are on the CTET Paper 1 and Paper 2 OMR sheet?',
      a: 'Both CTET Paper 1 (Classes 1–5) and Paper 2 (Classes 6–8) contain 150 multiple-choice questions for 150 marks, to be completed in 2.5 hours (150 minutes) with no negative marking.',
    },
    {
      q: 'What is the difference between CTET Paper 1 and Paper 2 OMR sections?',
      a: 'Paper 1 has five parts totaling 150 marks (30 questions each): Part I Child Development & Pedagogy (Q1–30), Part II Mathematics (Q31–60), Part III Environmental Studies (Q61–90), Part IV Language I (Q91–120), and Part V Language II (Q121–150). Paper 2 has four parts totaling 150 marks: Child Development & Pedagogy, Language I, and Language II (30 questions each), plus an elective 60-question section for Mathematics & Science or Social Studies / Social Science.',
    },
    {
      q: 'Which pen should be used to fill a CTET OMR sheet?',
      a: 'Use only a blue or black ballpoint pen to darken the circles completely. Avoid gel pens, pencils, whitener fluid, or stray marks on the answer grid.',
    },
    {
      q: 'Are these CTET OMR sheets official CBSE sheets?',
      a: 'No. All CTET Paper 1 and Paper 2 OMR sheets on OMRWallah are unofficial educational practice resources created solely for self-study and mock preparation. We are not affiliated with CBSE or CTET.',
    },
  ];

  const relatedExamsAndTools = [
    {
      title: 'REET OMR Sheet PDF (Level 1 & 2)',
      desc: 'Download the blank 150Q PDF, use the 5-option (A–E) template, and solve published REET 2024 PYQ papers.',
      route: 'reet-omr-sheet',
      path: 'reet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'UPTET OMR Sheet PDF (Paper 1 & 2)',
      desc: 'Free 150-question UPTET practice PDF, template, and published UPTET 2021 PYQ paper links.',
      route: 'uptet-omr-sheet',
      path: 'uptet-omr-sheet',
      tag: 'Teaching Exam',
    },
    {
      title: 'CTET Previous Year Papers (PYQ)',
      desc: 'Attempt published CTET Paper 1 & Paper 2 February 2026 official-source papers in split-view PDF + Digital OMR mode.',
      route: 'pyq/ctet',
      path: 'pyq/ctet',
      tag: 'PYQ Papers',
    },
    {
      title: 'Free Mock Tests & Drills',
      desc: 'Practice timed subject-wise and full-length mock tests or build custom drills tailored to weak chapters.',
      route: 'mock-tests',
      path: 'mock-tests',
      tag: 'Mock Hub',
    },
    {
      title: 'Blank OMR Sheet PDF (25–200 Qs)',
      desc: 'Download plain black-and-white A4 blank OMR sheets for 25, 50, 100, 150, 180, and 200 questions.',
      route: 'omr-sheet-pdf',
      path: 'omr-sheet-pdf',
      tag: 'Printable PDF',
    },
    {
      title: 'Free OMR Sheet Templates Library',
      desc: 'Filter unofficial practice PDFs for CTET, UPTET, MP TET, REET (5-Option), NEET, and UPSC.',
      route: 'templates',
      path: 'templates',
      tag: 'Template Library',
    },
    {
      title: 'Online OMR Sheet Simulator',
      desc: 'Practice bubbling 150 questions digitally with a 2.5-hour exam timer and instant evaluation.',
      route: 'online-omr-sheet',
      path: 'online-omr-sheet',
      tag: 'Digital Practice',
    },
    {
      title: 'Custom OMR Sheet Creator',
      desc: 'Customize headers, language codes, roll number digits, and instructions before printing.',
      route: 'creator',
      path: 'creator',
      tag: 'Custom Builder',
    },
    {
      title: 'OMR Speed Training Guide',
      desc: 'Build steady bubbling rhythm to complete 150 questions accurately within 150 minutes.',
      route: 'omr-practice',
      path: 'omr-practice',
      tag: 'Practice Guide',
    },
    {
      title: 'All Competitive Exam OMR Sheets',
      desc: 'Explore mock guides for NEET UG, JEE Main, SSC CGL, CUET, and CTET.',
      route: 'omr-exams',
      path: 'omr-exams',
      tag: 'Exam Hub',
    },
  ];

  const handleLaunchPractice = (tmpl: OMRTemplate) => {
    if (onStartPractice) {
      onStartPractice({
        id: tmpl.id,
        name: tmpl.name,
        questionsCount: tmpl.questions,
        durationMinutes: tmpl.durationMinutes || 150,
        optionsCount: 4,
        sections: tmpl.config.sections,
        examType: 'CTET',
      });
    } else {
      onNavigate('practice');
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen pt-4 pb-24 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-12">
        <Breadcrumbs
          items={[
            { label: 'Home', route: 'home', path: '/' },
            { label: 'Competitive Exam Guides', route: 'omr-exams', path: '/omr-exams' },
            { label: 'CTET OMR Sheet' },
          ]}
          onNavigate={onNavigate}
        />

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>UNOFFICIAL PRACTICE • 150 Qs • NO LOGIN</span>
          </div>
          <div>
            <a
              href="https://omrwallah.in/hindi/ctet-omr-sheet"
              hrefLang="hi"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('hindi/ctet-omr-sheet');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] hover:text-[#C2410C] hover:underline"
            >
              <span>हिंदी में पढ़ें — सीटेट ओएमआर शीट →</span>
            </a>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
            CTET OMR Sheet 150 Questions PDF – Free Practice for Paper 1 &amp; 2
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            Both CTET Paper 1 (Classes 1–5) and Paper 2 (Classes 6–8) contain 150 MCQs for 150 marks in 150 minutes with no negative marking. Download free A4 practice PDFs or start timed online practice without login, browse{' '}
            <a
              href="https://omrwallah.in/templates"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('templates');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              UPTET, MP TET &amp; REET templates
            </a>{' '}
            or plain{' '}
            <a
              href="https://omrwallah.in/omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-sheet-pdf');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              blank OMR sheet PDFs
            </a>
            .
          </p>

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <a
              href={paper1Static.pdfPath}
              download={paper1Static.pdfFilename}
              onClick={() => {
                const eventParams = {
                  template_id: paper1Template.id,
                  exam_type: 'CTET',
                  question_count: paper1Static.questions,
                  options_count: paper1Static.options,
                  source_page: 'ctet-omr-sheet-hero',
                  action_type: 'static_pdf',
                };
                trackOMREvent('pdf_downloaded', eventParams);
                trackOMREvent('template_downloaded', eventParams);
                notifyPdfDownloaded({
                  id: `${paper1Template.id}-practice`,
                  name: 'CTET Paper 1 (150Q) Practice',
                  questionsCount: paper1Static.questions,
                  optionsCount: paper1Static.options,
                  durationMinutes: paper1Static.durationMinutes,
                  sections: paper1Static.config.sections,
                  examType: 'CTET',
                  sourcePage: 'ctet-omr-sheet-hero',
                  filename: paper1Static.pdfFilename,
                });
                showToast?.(
                  `Downloading ${paper1Static.pdfFilename} (Unofficial Practice PDF)`,
                  'success'
                );
              }}
              className="px-5 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-sm rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Download CTET 150Q PDF (Paper 1)</span>
            </a>
            <button
              type="button"
              onClick={() => handleLaunchPractice(paper1Template)}
              className="px-5 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] font-extrabold text-sm rounded-xl border border-indigo-200 shadow-xs transition flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 text-[#1E1B4B]" />
              <span>Start Online Practice (150 Qs)</span>
            </button>
          </div>
        </header>

        {/* Unofficial Practice Resource Disclaimer */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-amber-950 text-xs sm:text-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Unofficial Practice Resource:</strong> OMRWallah is an independent educational study tool. The CTET Paper 1 and Paper 2 practice sheets on this page are unofficial mock formats for self-study and coaching preparation. We are not affiliated with CBSE or CTET.
          </p>
        </div>

        {/* Paper 1 & Paper 2 Interactive Download + Practice Cards */}
        <section aria-labelledby="ctet-papers-heading" className="space-y-5">
          <div>
            <h2
              id="ctet-papers-heading"
              className="text-xl sm:text-2xl font-black text-slate-900"
            >
              CTET Paper 1 &amp; Paper 2 – 150 Questions Practice OMR Sheets
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Both papers include 150 MCQs (150 marks, 2.5 hours, zero negative marking). Preview the full A4 layout, download a black-and-white PDF, or practice online.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ctetPapers.map(({ template, staticPdf, paperLabel, highlights }) => {
              return (
                <article
                  key={template.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col sm:flex-row"
                >
                  {/* Real A4 PDF Preview Image */}
                  <div className="sm:w-48 bg-slate-100/80 border-b sm:border-b-0 sm:border-r border-slate-200 p-4 flex flex-col items-center justify-center shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(template)}
                      className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E1B4B] rounded-sm transition-transform hover:scale-[1.03]"
                      aria-label={`Preview full A4 layout for ${template.name}`}
                    >
                      <img
                        src={staticPdf.previewImage}
                        alt={staticPdf.imageAlt}
                        width={staticPdf.imageWidth}
                        height={staticPdf.imageHeight}
                        loading="eager"
                        decoding="async"
                        className="w-[136px] h-auto rounded-xs border border-slate-300 bg-white shadow-xs"
                      />
                    </button>
                    <span className="mt-2 text-[10px] font-bold text-slate-600">
                      150 Qs • 1–4 Bubbles • A4 B&amp;W
                    </span>
                  </div>

                  {/* Content & Actions */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2 py-0.5 rounded-md">
                          {paperLabel}
                        </span>
                        <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                          Unofficial Practice Sheet
                        </span>
                      </div>

                      <h3 className="font-extrabold text-base sm:text-lg text-slate-900">
                        {template.name}
                      </h3>

                      <ul className="space-y-1 text-xs text-slate-600">
                        {highlights.map((line) => (
                          <li key={line} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1E1B4B] shrink-0 mt-0.5" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <a
                          href={staticPdf.pdfPath}
                          download={staticPdf.pdfFilename}
                          onClick={() => {
                            const eventParams = {
                              template_id: template.id,
                              exam_type: 'CTET',
                              question_count: staticPdf.questions,
                              options_count: staticPdf.options,
                              source_page: 'ctet-omr-sheet',
                              action_type: 'static_pdf',
                            };
                            trackOMREvent('pdf_downloaded', eventParams);
                            trackOMREvent('template_downloaded', eventParams);
                            notifyPdfDownloaded({
                              id: `${template.id}-practice`,
                              name: `${template.name} Practice`,
                              questionsCount: staticPdf.questions,
                              optionsCount: staticPdf.options,
                              durationMinutes: staticPdf.durationMinutes,
                              sections: staticPdf.config.sections,
                              examType: 'CTET',
                              sourcePage: 'ctet-omr-sheet',
                              filename: staticPdf.pdfFilename,
                            });
                            showToast?.(
                              `Downloading ${staticPdf.pdfFilename} (Unofficial Practice PDF)`,
                              'success'
                            );
                          }}
                          className="py-2.5 px-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-extrabold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => handleLaunchPractice(template)}
                          className="py-2.5 px-3 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-extrabold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Start Online Practice</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(template)}
                          className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview Full A4</span>
                        </button>
                        <a
                          href="https://omrwallah.in/creator"
                          onClick={(e) => {
                            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                              e.preventDefault();
                              if (onSelectTemplate) onSelectTemplate(template.id);
                              else onNavigate('creator');
                            }
                          }}
                          className="py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-[11px] rounded-lg transition flex items-center justify-center gap-1"
                        >
                          <span>Customize Sheet</span>
                          <ArrowRight className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Verified Exam Pattern Overview */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              CTET Exam Pattern Quick Reference (Offline OMR Mode)
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 px-3 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
              <span>150 Mins • 150 Marks • No Negative Marking</span>
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-bold">
                  <th className="py-3 px-4">Section / Part</th>
                  <th className="py-3 px-4">Paper 1 (Classes I–V)</th>
                  <th className="py-3 px-4">Paper 2 (Classes VI–VIII)</th>
                  <th className="py-3 px-4">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part I (30 Qs)</td>
                  <td className="py-2.5 px-4">Child Development &amp; Pedagogy (Q1–30)</td>
                  <td className="py-2.5 px-4">Child Development &amp; Pedagogy</td>
                  <td className="py-2.5 px-4 font-semibold">30</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part II (30 Qs)</td>
                  <td className="py-2.5 px-4">Mathematics (Q31–60)</td>
                  <td className="py-2.5 px-4">Language I (Compulsory)</td>
                  <td className="py-2.5 px-4 font-semibold">30</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part III (30 Qs)</td>
                  <td className="py-2.5 px-4">Environmental Studies (Q61–90)</td>
                  <td className="py-2.5 px-4">Language II (Compulsory)</td>
                  <td className="py-2.5 px-4 font-semibold">30</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part IV (30 / 60 Qs)</td>
                  <td className="py-2.5 px-4">Language I — Compulsory (Q91–120)</td>
                  <td className="py-2.5 px-4" rowSpan={2}>
                    Mathematics &amp; Science (60 Qs) <strong>OR</strong> Social Studies / Social Science (60 Qs)
                  </td>
                  <td className="py-2.5 px-4 font-semibold">30 / 60</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-bold text-slate-900">Part V (30 Qs)</td>
                  <td className="py-2.5 px-4">Language II — Compulsory (Q121–150)</td>
                  <td className="py-2.5 px-4 font-semibold">30</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Step-by-Step CTET OMR Sheet Filling Instructions */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              How to Fill the CTET OMR Answer Sheet Without Mistakes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">1. Use Only Blue or Black Ballpoint Pen</h3>
              <p>
                Darken each circle completely using a good-quality medium-tip ballpoint pen. Never use pencils, gel pens, or ink pens that can smudge during optical scanning.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">2. Double-Check Roll Number &amp; Booklet Code</h3>
              <p>
                Write your Roll Number and Main Test Booklet Code carefully in the top boxes, then bubble the matching digits directly below each column—one column at a time.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">3. Verify Language I &amp; Language II Sections</h3>
              <p>
                A frequent CTET mistake is swapping Language I and Language II sections. Confirm your chosen Language I and II medium codes on your admit card before bubbling the corresponding sections.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <h3 className="font-bold text-slate-900">4. Attempt All 150 Questions (No Negative Marking)</h3>
              <p>
                Since CTET carries zero negative marking, bubble every question cleanly using a section-by-section strategy—never leave all 150 bubbles for the last 10 minutes. Also avoid whitener fluid or double-bubbling.
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Want to build bubbling speed before exam day? Read our{' '}
            <a
              href="https://omrwallah.in/omr-practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('omr-practice');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              OMR Speed Training Guide
            </a>{' '}
            or jump straight into the{' '}
            <a
              href="https://omrwallah.in/online-omr-sheet"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('online-omr-sheet');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              Online OMR Sheet Simulator
            </a>
            .
          </p>
        </section>

        {/* FAQs */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions About CTET OMR Sheets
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

        {/* Related Exam OMR Sheets Section */}
        {/* Contextual Test Pass internal link (SEO) */}
        <TestPassContextualCta
          examName="CTET"
          planLabel="Teaching Pass ₹149"
          source="ctet_guide"
          onNavigate={onNavigate}
        />

        <RelatedToolsSection
          title="Related OMR Sheets &amp; Practice Tools"
          subtitle="Explore blank printable PDFs, state TET templates, custom sheet creation, and timed digital practice."
          links={relatedExamsAndTools}
          onNavigate={onNavigate}
        />

        {/* Bottom CTA */}
        <div className="ow-card bg-indigo-50/60 border-indigo-200/80 p-6 sm:p-8 text-center space-y-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Practice CTET 150Q OMR — On Paper or Online
          </h2>
          <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
            Customize headers and subject blocks in the OMR Creator or start a free 150-question timed practice session now.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => handleLaunchPractice(paper1Template)}
              className="px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
            >
              Start 150Q Online Practice
            </button>
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  if (onSelectTemplate) onSelectTemplate(paper1Template.id);
                  else onNavigate('creator');
                }
              }}
              className="inline-block px-6 py-3 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 font-bold text-sm rounded-xl transition shadow-xs"
            >
              Customize in OMR Creator
            </a>
          </div>
        </div>
      </div>

      {/* Full A4 Preview Modal */}
      <TemplatePreviewModal
        title={previewTemplate ? `${previewTemplate.name} — Full A4 Preview` : ''}
        subtitle={
          previewTemplate
            ? `${previewTemplate.questions} Questions • 4 Options (1–4) • 4 Columns • Black & White A4`
            : undefined
        }
        config={previewTemplate?.config || null}
        isDownloading={Boolean(previewTemplate && downloadingId === previewTemplate.id)}
        unofficialNote="Unofficial practice resource (not affiliated with CBSE/CTET)."
        onClose={() => setPreviewTemplate(null)}
        onDownloadPdf={
          previewTemplate
            ? () =>
                triggerDownload(
                  previewTemplate.id,
                  previewTemplate.config,
                  `OMRWallah-${previewTemplate.id}.pdf`,
                  {
                    examType: 'CTET',
                    sourcePage: 'ctet-omr-sheet-modal',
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
