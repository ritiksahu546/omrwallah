import React, { useMemo, useState } from 'react';
import {
  Search,
  Download,
  ExternalLink,
  FileText,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { ToolHubShell, ToolFaqItem } from '../../components/platform/ToolHubShell';
import {
  PLATFORM_HUBS,
  TEACHER_TOOLS_LIST,
  STUDENT_TOOLS_LIST,
  DAILY_LEARNING_LIST,
} from '../../data/platformCatalog';
import {
  FREE_RESOURCE_CATEGORIES,
  FREE_RESOURCES_CATALOG,
  FreeResourceItem,
  ResourceCategory,
} from '../../data/freeResourcesData';
import { recordRecentResource } from '../../utils/localProgressStore';
import { trackEvent } from '../../utils/analytics';
import {
  exportBlankAnswerSheetPdf,
  exportMultiplicationTablesPdf,
  exportStudyPlannerPdf,
} from '../../utils/teacherPdfGenerator';

export const FREE_RESOURCES_FAQS: ToolFaqItem[] = [
  {
    q: 'Are all printable resources on OMRWallah free to download?',
    a: 'Yes. Every printable OMR sheet, multiplication table chart, blank answer sheet, and weekly study planner is 100% free with no login required.',
  },
  {
    q: 'What is the difference between Official Pattern and Unofficial Practice labels?',
    a: '"Official Pattern" sheets reflect published exam section structures for practice purposes. "Unofficial Practice" materials are study aids prepared independently — OMRWallah is not affiliated with NTA, CBSE, SSC, or any government body.',
  },
  {
    q: 'What paper size should I use when printing these PDFs?',
    a: 'All PDFs are formatted for standard A4 paper (210 × 297 mm). Select "100% / Actual Size" in your printer settings rather than "Fit to Page" so bubble grids stay accurately aligned.',
  },
  {
    q: 'Can teachers share these worksheets in classrooms?',
    a: 'Yes. Teachers, schools, and parents may freely print and distribute these educational resources for non-commercial learning and classroom practice.',
  },
];

interface FreeResourcesHubProps {
  onNavigate: (route: string) => void;
}

export const FreeResourcesHub: React.FC<FreeResourcesHubProps> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<ResourceCategory>('All');
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FREE_RESOURCES_CATALOG.filter((item) => {
      if (selectedCat !== 'All' && item.category !== selectedCat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCat]);

  const handleAction = async (item: FreeResourceItem) => {
    recordRecentResource(item.id, item.title, item.actionType === 'route-link' ? item.target : 'free-resources');
    trackEvent('resource_downloaded', {
      tool_category: 'resources',
      tool_name: item.id,
    });

    if (item.actionType === 'route-link') {
      onNavigate(item.target);
      return;
    }
    if (item.actionType === 'pdf-link') {
      const a = document.createElement('a');
      a.href = item.target;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }

    setGeneratingId(item.id);
    try {
      if (item.actionType === 'generate-tables') {
        const [from, to] = item.target.split('-').map(Number);
        await exportMultiplicationTablesPdf(from || 1, to || 10);
      } else if (item.actionType === 'generate-planner') {
        await exportStudyPlannerPdf('Weekly Exam Preparation Planner');
      } else if (item.actionType === 'generate-blank') {
        await exportBlankAnswerSheetPdf(
          item.target === 'grid' ? 'Grid Answer Sheet' : 'Ruled Answer Sheet',
          item.target === 'grid' ? 'grid' : 'lined',
          8,
          true
        );
      }
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <ToolHubShell
      hub={PLATFORM_HUBS.resources}
      h1="Free Educational Resources — Printable PDFs, Charts & Guides"
      subtitle="Search and download free printable OMR sheets, multiplication tables, weekly study planners, blank answer sheets, worksheets, and exam preparation guides."
      instructions={[
        'Search by keyword or filter by resource category below.',
        'Check the badge to distinguish Official Pattern formats from original printables.',
        'Click Download PDF or Open Tool — instant browser-side generation, zero login.',
        'Print at 100% / Actual Size on standard A4 paper.',
      ]}
      faqs={FREE_RESOURCES_FAQS}
      relatedLinks={[
        TEACHER_TOOLS_LIST[0],
        TEACHER_TOOLS_LIST[1],
        STUDENT_TOOLS_LIST[10],
        DAILY_LEARNING_LIST[0],
      ]}
      onNavigate={onNavigate}
    >
      <div className="space-y-6">
        {/* Search & Filter */}
        <div className="ow-card p-4 sm:p-5 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search OMR sheets, tables, planners, worksheets, guides..."
              aria-label="Search free educational resources"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-amber-600"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {FREE_RESOURCE_CATEGORIES.map((cat) => {
              const active = selectedCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCat(cat)}
                  className={`min-h-[44px] px-3.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-700 text-white border-amber-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400 hover:bg-amber-50'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Grid */}
        {filtered.length === 0 ? (
          <div className="ow-card p-10 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-900">No resources matched your search</div>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedCat('All');
              }}
              className="text-xs font-bold text-amber-800 hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => {
              const badgeCls =
                item.officialBadge === 'Official Pattern'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : item.officialBadge === 'Unofficial Practice'
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200';
              const isRoute = item.actionType === 'route-link';
              const isExternalPdf = item.actionType === 'pdf-link';
              return (
                <article
                  key={item.id}
                  className="ow-card p-5 flex flex-col justify-between gap-4 hover:border-amber-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${badgeCls}`}>
                        {item.officialBadge}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">{item.metaLabel}</span>
                    </div>
                    <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      {item.category}
                    </span>
                    <button
                      type="button"
                      disabled={generatingId === item.id}
                      onClick={() => void handleAction(item)}
                      className="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isRoute ? (
                        <>
                          <span>Open</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      ) : isExternalPdf ? (
                        <>
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open PDF</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>{generatingId === item.id ? 'Creating...' : 'Download PDF'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </ToolHubShell>
  );
};
