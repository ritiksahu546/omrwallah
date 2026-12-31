import React, { useState, useEffect, useMemo } from 'react';
import { TEMPLATES_DATA } from '../data/templates';
import { OMRTemplate, PracticeLaunchConfig } from '../types/omr';
import { TemplateMiniPreview } from '../components/omr/TemplateMiniPreview';
import { TemplatePreviewModal } from '../components/omr/TemplatePreviewModal';
import { Breadcrumbs } from '../components/common/Breadcrumbs';
import { useInstantOMRPdfDownload } from '../hooks/useInstantOMRPdfDownload';
import {
  Search,
  ArrowRight,
  Eye,
  Download,
  Play,
  Layers,
  Loader2,
  AlertTriangle,
  Sliders,
} from 'lucide-react';

interface TemplatesPageProps {
  onSelectTemplate: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  onNavigate?: (route: string) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const EXAM_FILTERS = [
  'All Exams',
  'CTET',
  'NEET',
  'UPSC',
  'MPPSC',
  'UPTET',
  'MP TET',
  'REET',
  'General',
] as const;

const QUESTION_COUNT_FILTERS = [
  { id: 'all', label: 'All Counts' },
  { id: '25-50', label: '25–50 Qs' },
  { id: '80-90', label: '80–90 Qs' },
  { id: '100', label: '100 Qs' },
  { id: '150', label: '150 Qs' },
  { id: '180-200', label: '180–200 Qs' },
] as const;

type QuestionCountFilterId = (typeof QUESTION_COUNT_FILTERS)[number]['id'];

function matchesQuestionCountFilter(questions: number, filterId: QuestionCountFilterId): boolean {
  switch (filterId) {
    case '25-50':
      return questions <= 50;
    case '80-90':
      return questions >= 80 && questions <= 90;
    case '100':
      return questions === 100;
    case '150':
      return questions === 150;
    case '180-200':
      return questions >= 180;
    default:
      return true;
  }
}

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  onSelectTemplate,
  onStartPractice,
  onNavigate,
  showToast,
}) => {
  const [selectedExam, setSelectedExam] = useState<string>('All Exams');
  const [selectedCount, setSelectedCount] = useState<QuestionCountFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewTemplate, setPreviewTemplate] = useState<OMRTemplate | null>(null);

  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);

  // Support optional ?q= query param from search or deep links
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q) {
      setSearchQuery(q.trim());
    }
    const exam = params.get('exam');
    if (exam && (EXAM_FILTERS as readonly string[]).includes(exam)) {
      setSelectedExam(exam);
    }
  }, []);

  const filteredTemplates = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const squash = (s: string) => s.toLowerCase().replace(/[\s\-_]+/g, '');
    const matches = (hay: string) =>
      hay.includes(normalizedQuery) || squash(hay).includes(squash(normalizedQuery));
    return TEMPLATES_DATA.filter((tmpl) => {
      const matchesExam =
        selectedExam === 'All Exams' || (tmpl.examTag || 'General') === selectedExam;
      const matchesCount = matchesQuestionCountFilter(tmpl.questions, selectedCount);
      const matchesSearch =
        !normalizedQuery ||
        matches(tmpl.name.toLowerCase()) ||
        matches(tmpl.description.toLowerCase()) ||
        matches((tmpl.examTag || '').toLowerCase()) ||
        matches(tmpl.category.toLowerCase()) ||
        `${tmpl.questions}`.includes(normalizedQuery);
      return matchesExam && matchesCount && matchesSearch;
    });
  }, [selectedExam, selectedCount, searchQuery]);

  const handleLaunchPractice = (tmpl: OMRTemplate) => {
    if (onStartPractice) {
      onStartPractice({
        id: tmpl.id,
        name: tmpl.name,
        questionsCount: tmpl.questions,
        durationMinutes:
          tmpl.durationMinutes ||
          (tmpl.questions <= 25
            ? 20
            : tmpl.questions <= 50
            ? 45
            : tmpl.questions <= 100
            ? 120
            : tmpl.questions <= 150
            ? 150
            : 180),
        optionsCount: Math.max(2, Math.min(6, Math.round(tmpl.options || 4))),
        sections: tmpl.config.sections,
        examType: tmpl.examTag || tmpl.category,
      });
    } else if (onNavigate) {
      onNavigate('practice');
    }
  };

  return (
    <div className="ow-container py-6 sm:py-8 lg:py-10 space-y-8 w-full min-w-0 box-border overflow-x-hidden">
      <Breadcrumbs
        items={[
          { label: 'Home', route: 'home', path: '/' },
          { label: 'OMR Sheet Templates' },
        ]}
        onNavigate={onNavigate}
      />

      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 w-full">
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight">
            Free Printable OMR Sheet Templates Library
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
            Preview, download black-and-white A4 printable PDFs, customize in the OMR Creator, or start online timed practice without login. Filter by competitive exam (CTET, NEET, UPSC, MPPSC, UPTET, MP TET, REET) or question count. Looking for plain blank sheets? Visit our{' '}
            <a
              href="https://omrwallah.in/omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                  e.preventDefault();
                  onNavigate('omr-sheet-pdf');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:text-[#312E81] hover:underline"
            >
              Blank OMR Sheet PDF Downloads
            </a>
            .
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-80 max-w-full shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search CTET, NEET, UPSC, 150Q..."
            aria-label="Search OMR sheet templates"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] shadow-2xs"
          />
        </div>
      </div>

      {/* Exam-wise & Question-count Filter Controls */}
      <div className="ow-card p-4 sm:p-5 space-y-3.5">
        {/* Exam Filters */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Filter by Exam
            </span>
            <span className="text-[10px] font-semibold text-slate-400 sm:hidden">
              Swipe →
            </span>
          </div>
          <div className="relative">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pr-8 scrollbar-none">
              {EXAM_FILTERS.map((exam) => (
                <button
                  key={exam}
                  type="button"
                  aria-pressed={selectedExam === exam}
                  onClick={() => setSelectedExam(exam)}
                  className={`min-h-[44px] px-3.5 py-1.5 text-xs font-bold rounded-xl border transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    selectedExam === exam
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B] shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300 hover:text-[#1E1B4B]'
                  }`}
                >
                  {exam}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent"
            />
          </div>
        </div>

        {/* Question Count Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div className="relative min-w-0 flex-1">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pr-8 sm:pb-0 scrollbar-none">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mr-1 shrink-0">
                Questions:
              </span>
              {QUESTION_COUNT_FILTERS.map((cnt) => (
                <button
                  key={cnt.id}
                  type="button"
                  aria-pressed={selectedCount === cnt.id}
                  onClick={() => setSelectedCount(cnt.id)}
                  className={`min-h-[44px] px-3 py-1.5 text-xs font-bold rounded-lg border transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    selectedCount === cnt.id
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-300 hover:text-[#1E1B4B]'
                  }`}
                >
                  {cnt.label}
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent sm:hidden"
            />
          </div>

          <div className="text-xs font-semibold text-slate-500 shrink-0 ow-tabular">
            Showing <strong className="text-slate-900">{filteredTemplates.length}</strong> of{' '}
            {TEMPLATES_DATA.length} creator templates
          </div>
        </div>
      </div>

      {/* Unofficial Practice Notice */}
      <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-2.5 text-amber-950 text-xs">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p>
          <strong>Unofficial Practice Templates:</strong> Exam-specific OMR templates (CTET, NEET, UPSC, MPPSC, UPTET, MP TET, REET) are unofficial educational practice formats based on published exam patterns. OMRWallah is not affiliated with CBSE, NTA, UPSC, MPPSC, RBSE, or any government exam board.
        </p>
      </div>

      {/* Templates Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="ow-card p-8 text-center space-y-2.5">
          <p className="text-sm font-bold text-slate-800">No templates match your filter.</p>
          <p className="text-xs text-slate-500">
            Clear your search or reset filters to view all {TEMPLATES_DATA.length} printable creator templates.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedExam('All Exams');
              setSelectedCount('all');
              setSearchQuery('');
            }}
            className="mt-2 ow-btn-primary px-4 py-2 text-xs"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredTemplates.map((tmpl) => {
            const isThisDownloading = downloadingId === tmpl.id;
            const filename = `OMRWallah-${tmpl.id}-${tmpl.questions}Q.pdf`;
            return (
              <article
                key={tmpl.id}
                className="ow-card-interactive overflow-hidden flex flex-col justify-between group"
              >
                {/* Sheet Visual Preview */}
                <div className="p-4 bg-slate-100/75 border-b border-slate-200 flex justify-center items-center h-64 overflow-hidden relative">
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(tmpl)}
                    className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E1B4B] rounded-sm transition-transform group-hover:scale-[1.03]"
                    aria-label={`Preview full A4 layout for ${tmpl.name}`}
                    title={`Click to preview full A4 sheet for ${tmpl.name}`}
                  >
                    <TemplateMiniPreview
                      config={tmpl.config}
                      columns={tmpl.columns}
                      options={tmpl.options}
                      questions={tmpl.questions}
                    />
                  </button>

                  <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                    {tmpl.isUnofficialPractice ? (
                      <span className="text-[10px] font-bold bg-amber-50/95 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-md shadow-2xs">
                        Unofficial Practice
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold bg-white/95 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md shadow-2xs">
                        {tmpl.category}
                      </span>
                    )}

                    {tmpl.badge && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2 py-0.5 rounded-md shadow-2xs">
                        {tmpl.badge}
                      </span>
                    )}
                  </div>

                  <span className="absolute bottom-2.5 left-3 z-20 text-[10px] font-bold bg-white/95 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md shadow-2xs">
                    {tmpl.columns} {tmpl.columns === 1 ? 'Col' : 'Cols'} • {tmpl.options} Options • A4 B&amp;W
                  </span>
                </div>

                {/* Template Info & Actions */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <h2 className="font-bold text-base text-slate-900 leading-snug">
                        {tmpl.name}
                      </h2>
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 shrink-0 ow-tabular">
                        {tmpl.questions} Qs
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {tmpl.description}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {/* Primary Row: Download PDF + Start Online Practice */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={Boolean(downloadingId)}
                        onClick={() =>
                          triggerDownload(tmpl.id, tmpl.config, filename, {
                            examType: tmpl.examTag || tmpl.category,
                            sourcePage: 'templates',
                            durationMinutes: tmpl.durationMinutes,
                          })
                        }
                        className="py-2.5 px-3 bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isThisDownloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{isThisDownloading ? 'PDF...' : 'Download PDF'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLaunchPractice(tmpl)}
                        className="py-2.5 px-3 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Practice</span>
                      </button>
                    </div>

                    {/* Secondary Row: Preview + Customize */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(tmpl)}
                        className="py-2 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview A4</span>
                      </button>

                      <a
                        href="https://omrwallah.in/creator"
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            onSelectTemplate(tmpl.id);
                          }
                        }}
                        className="py-2 px-3 bg-white hover:bg-indigo-50/70 text-[#1E1B4B] font-bold text-xs rounded-xl border border-slate-300 hover:border-indigo-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5 text-[#1E1B4B]" />
                        <span>Customize</span>
                        <ArrowRight className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Template Comparison Summary Table */}
      <section className="ow-card p-6 sm:p-8 space-y-5 mt-8">
        <div className="space-y-2">
          <div className="ow-kicker inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            <span>Template Specifications</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Compare All {TEMPLATES_DATA.length} Print-Ready Creator Templates
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Every template is calibrated to standard A4 paper (210mm × 297mm) with 4-corner optical registration marks and crisp black-and-white bubble borders. Open any format in the{' '}
            <a
              href="https://omrwallah.in/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="text-[#1E1B4B] font-bold hover:text-[#312E81] hover:underline"
            >
              Custom OMR Sheet Creator
            </a>{' '}
            to adjust question counts (5 to 200 questions), institute headers, roll number digits, or subject sections before printing.
          </p>
        </div>

        <div className="space-y-2 min-w-0">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 md:hidden">
            <span>Compare all 7 columns</span>
            <span className="text-[#1E1B4B]">Swipe table horizontally →</span>
          </div>
          <div className="w-full overflow-x-auto border border-slate-200 rounded-xl touch-pan-x">
            <table className="w-full min-w-[740px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                <th className="py-2.5 px-3">Template Name</th>
                <th className="py-2.5 px-3">Exam</th>
                <th className="py-2.5 px-3">Questions</th>
                <th className="py-2.5 px-3">Bubble Labels</th>
                <th className="py-2.5 px-3">Columns</th>
                <th className="py-2.5 px-3">Roll Digits</th>
                <th className="py-2.5 px-3">Recommended Use</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-600">
              {TEMPLATES_DATA.map((tmpl) => {
                const labels = (tmpl.config.optionLabels || ['A', 'B', 'C', 'D']).slice(
                  0,
                  tmpl.options
                );
                return (
                  <tr key={tmpl.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                      {tmpl.name}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {tmpl.examTag || tmpl.category}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                      {tmpl.questions} Qs{tmpl.config.sheetsPerPage === 2 ? ' (2-Up)' : ''}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{labels.join(', ')}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{tmpl.columns}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {tmpl.config.rollNumberDigits || 7} Digits
                    </td>
                    <td className="py-2.5 px-3 min-w-[220px]">{tmpl.description}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>

        {/* Internal Links Hub */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
            <h3 className="font-bold text-slate-900 text-sm">Competitive Entrance Guides</h3>
            <p className="text-slate-600 leading-relaxed">
              Explore detailed pattern breakdowns for{' '}
              <a
                href="https://omrwallah.in/ctet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('ctet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                CTET (150Q Paper 1 &amp; 2)
              </a>{' '}
              (
              <a
                href="https://omrwallah.in/hindi/ctet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('hindi/ctet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                सीटेट ओएमआर शीट हिंदी में
              </a>
              )
              ,{' '}
              <a
                href="https://omrwallah.in/reet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('reet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                REET (150Q 5-Opt)
              </a>
              ,{' '}
              <a
                href="https://omrwallah.in/uptet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('uptet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                UPTET (150Q)
              </a>
              ,{' '}
              <a
                href="https://omrwallah.in/neet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('neet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                NEET UG
              </a>
              ,{' '}
              <a
                href="https://omrwallah.in/jee-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('jee-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                JEE Main
              </a>
              ,{' '}
              <a
                href="https://omrwallah.in/ssc-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('ssc-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                SSC &amp; State PSC
              </a>
              , and{' '}
              <a
                href="https://omrwallah.in/cuet-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('cuet-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                CUET (50Q)
              </a>
              .
            </p>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
            <h3 className="font-bold text-slate-900 text-sm">Blank Printable A4 PDFs</h3>
            <p className="text-slate-600 leading-relaxed">
              Download clean blank 50, 100, 150, and 200 question monochrome sheets from our{' '}
              <a
                href="https://omrwallah.in/omr-sheet-pdf"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('omr-sheet-pdf');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                OMR Sheet PDF Download
              </a>{' '}
              or dedicated{' '}
              <a
                href="https://omrwallah.in/blank-omr-sheet-pdf"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('blank-omr-sheet-pdf');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                Blank OMR Sheet PDF (25–200 Qs)
              </a>{' '}
              page, or explore classroom workflows in{' '}
              <a
                href="https://omrwallah.in/omr-sheet-for-schools"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('omr-sheet-for-schools');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                OMR for Schools
              </a>{' '}
              and{' '}
              <a
                href="https://omrwallah.in/omr-sheet-for-coaching"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('omr-sheet-for-coaching');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                OMR for Coaching
              </a>
              .
            </p>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
            <h3 className="font-bold text-slate-900 text-sm">Online Digital OMR Practice</h3>
            <p className="text-slate-600 leading-relaxed">
              Practice timed bubbling directly on mobile or desktop using our{' '}
              <a
                href="https://omrwallah.in/online-omr-sheet"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('online-omr-sheet');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                Online OMR Sheet Simulator
              </a>{' '}
              or jump straight into the{' '}
              <a
                href="https://omrwallah.in/practice"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                    e.preventDefault();
                    onNavigate('practice');
                  }
                }}
                className="text-[#1E1B4B] font-semibold hover:underline"
              >
                Practice Portal
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Full A4 Sheet Preview Modal */}
      <TemplatePreviewModal
        title={previewTemplate ? `${previewTemplate.name} — Full A4 Sheet Preview` : ''}
        subtitle={
          previewTemplate
            ? `${previewTemplate.questions} Questions • ${previewTemplate.options} Options • ${previewTemplate.columns} ${
                previewTemplate.columns === 1 ? 'Column' : 'Columns'
              } • Calibrated A4 (210mm × 297mm)`
            : undefined
        }
        config={previewTemplate?.config || null}
        isDownloading={Boolean(previewTemplate && downloadingId === previewTemplate.id)}
        unofficialNote={
          previewTemplate?.isUnofficialPractice
            ? 'Unofficial practice template for self-study only.'
            : undefined
        }
        onClose={() => setPreviewTemplate(null)}
        onDownloadPdf={
          previewTemplate
            ? () =>
                triggerDownload(
                  previewTemplate.id,
                  previewTemplate.config,
                  `OMRWallah-${previewTemplate.id}-${previewTemplate.questions}Q.pdf`,
                  {
                    examType: previewTemplate.examTag || previewTemplate.category,
                    sourcePage: 'templates-modal',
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
                const id = previewTemplate.id;
                setPreviewTemplate(null);
                onSelectTemplate(id);
              }
            : undefined
        }
      />

      {pdfRenderHost}
    </div>
  );
};
