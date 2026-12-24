import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  Globe,
  Layers,
  Plus,
  Search,
  Trash2,
  Undo2,
  AlertCircle,
} from 'lucide-react';
import { ExamRecord } from '../../types/admin';
import { PYQPaperRecord } from '../../types/pyq';
import { CBTPaperRecord } from '../../types/cbt';
import { validatePaperBeforePublish } from '../../utils/unifiedScoringEngine';
import { validateCBTPaperBeforePublish } from '../../services/cbtDataService';

interface AdminPapersListPageProps {
  papers: PYQPaperRecord[];
  cbtPapers?: CBTPaperRecord[];
  exams: ExamRecord[];
  defaultModeFilter?: 'all' | 'omr' | 'cbt';
  onNavigate: (route: string) => void;
  onPublish: (paperId: string) => void;
  onUnpublish: (paperId: string) => void;
  onArchive: (paperId: string) => void;
  onDeleteDraft: (paperId: string) => void;
  onPublishCBT?: (paperId: string) => void;
  onUnpublishCBT?: (paperId: string) => void;
  onArchiveCBT?: (paperId: string) => void;
  onDeleteDraftCBT?: (paperId: string) => void;
}

type UnifiedRow =
  | { kind: 'omr'; paper: PYQPaperRecord }
  | { kind: 'cbt'; paper: CBTPaperRecord };

export const AdminPapersListPage: React.FC<AdminPapersListPageProps> = ({
  papers,
  cbtPapers = [],
  exams,
  defaultModeFilter = 'all',
  onNavigate,
  onPublish,
  onUnpublish,
  onArchive,
  onDeleteDraft,
  onPublishCBT,
  onUnpublishCBT,
  onArchiveCBT,
  onDeleteDraftCBT,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published' | 'archived'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'omr' | 'cbt'>(defaultModeFilter);
  const [examFilter, setExamFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const combinedRows = useMemo<UnifiedRow[]>(() => {
    const rows: UnifiedRow[] = [
      ...papers.map((paper): UnifiedRow => ({ kind: 'omr', paper })),
      ...cbtPapers.map((paper): UnifiedRow => ({ kind: 'cbt', paper })),
    ];
    return rows.sort(
      (a, b) =>
        new Date(b.paper.updatedAt).getTime() - new Date(a.paper.updatedAt).getTime()
    );
  }, [papers, cbtPapers]);

  const filtered = useMemo(() => {
    return combinedRows.filter(({ kind, paper }) => {
      if (statusFilter !== 'all' && paper.status !== statusFilter) return false;
      if (modeFilter !== 'all' && kind !== modeFilter) return false;
      if (examFilter !== 'all' && paper.examId !== examFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${paper.title} ${paper.examName} ${paper.paperCode} ${paper.year} ${paper.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedRows, statusFilter, modeFilter, examFilter, search]);

  const counts = useMemo(() => {
    return {
      total: filtered.length,
      published: filtered.filter((r) => r.paper.status === 'published').length,
      draft: filtered.filter((r) => r.paper.status === 'draft').length,
      archived: filtered.filter((r) => r.paper.status === 'archived').length,
    };
  }, [filtered]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {defaultModeFilter === 'omr'
              ? 'OMR PYQ Papers'
              : defaultModeFilter === 'cbt'
              ? 'CBT Papers & Mock Tests'
              : 'All Examination Papers (OMR & CBT)'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Create, validate, preview, and publish OMR PYQ and CBT papers with immutable version snapshots.
            Only published papers appear in the public PYQ and CBT libraries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {defaultModeFilter !== 'cbt' && (
            <button
              type="button"
              onClick={() => onNavigate('admin/papers/new')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add OMR PYQ Paper
            </button>
          )}
          {defaultModeFilter !== 'omr' && (
            <button
              type="button"
              onClick={() => onNavigate('admin/papers/cbt/new')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E1B4B] hover:bg-[#312E81] text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add CBT Paper
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Papers', value: counts.total, tone: 'text-slate-900' },
          { label: 'Published Live', value: counts.published, tone: 'text-green-800' },
          { label: 'Drafts', value: counts.draft, tone: 'text-amber-700' },
          { label: 'Archived', value: counts.archived, tone: 'text-slate-600' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl px-4 py-3.5"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`text-2xl font-bold tabular-nums mt-1 ${kpi.tone}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between min-w-0">
        <div className="relative flex-1 w-full lg:max-w-md min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, exam, year, or paper code..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/15 focus:border-[#1E1B4B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Filters:
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="flex-1 sm:flex-none min-w-[120px] px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
          >
            <option value="all">Status: All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            aria-label="Filter by mode"
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as any)}
            className="flex-1 sm:flex-none min-w-[115px] px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
          >
            <option value="all">Mode: All</option>
            <option value="omr">OMR Mode</option>
            <option value="cbt">CBT Mode</option>
          </select>

          <select
            aria-label="Filter by exam"
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[130px] max-w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
          >
            <option value="all">Exam: All</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Papers Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-800">No matching papers found</div>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Adjust your filters or add a new OMR PYQ or CBT paper to the isolated test catalog.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('admin/papers/new')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold hover:bg-[#9A3412]"
              >
                <Plus className="w-3.5 h-3.5" />
                Create OMR Paper
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin/papers/cbt/new')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E1B4B] text-white text-xs font-semibold hover:bg-[#312E81]"
              >
                <Plus className="w-3.5 h-3.5" />
                Create CBT Paper
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="md:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
              <span>Scroll horizontally to view all columns</span>
              <span aria-hidden="true">→</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Paper &amp; Exam</th>
                  <th className="py-3 px-3">Config</th>
                  <th className="py-3 px-3">Readiness</th>
                  <th className="py-3 px-3">Status / Version</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((row) => {
                  const isCbt = row.kind === 'cbt';
                  const paper = row.paper;
                  const validation = isCbt
                    ? validateCBTPaperBeforePublish(row.paper)
                    : validatePaperBeforePublish(row.paper);
                  const readyCount = isCbt
                    ? (Array.isArray(row.paper.questions) ? row.paper.questions.length : 0)
                    : (validation as ReturnType<typeof validatePaperBeforePublish>).configuredCount;
                  const isDemo = paper.isDemonstration || paper.paperType === 'demonstration';

                  const editRoute = isCbt
                    ? `admin/papers/cbt/${paper.id}/edit`
                    : `admin/papers/${paper.id}/edit`;
                  const publicRoute = isCbt
                    ? `cbt/${paper.examSlug}/${paper.slug}`
                    : `pyq/${paper.examSlug}/${paper.slug}`;

                  const handlePub = () =>
                    isCbt && onPublishCBT ? onPublishCBT(paper.id) : onPublish(paper.id);
                  const handleUnpub = () =>
                    isCbt && onUnpublishCBT ? onUnpublishCBT(paper.id) : onUnpublish(paper.id);
                  const handleArch = () =>
                    isCbt && onArchiveCBT ? onArchiveCBT(paper.id) : onArchive(paper.id);
                  const handleDel = () =>
                    isCbt && onDeleteDraftCBT ? onDeleteDraftCBT(paper.id) : onDeleteDraft(paper.id);

                  return (
                    <tr key={`${row.kind}-${paper.id}`} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase ${
                              isCbt
                                ? 'bg-indigo-100 text-[#1E1B4B]'
                                : 'bg-orange-50 text-[#9A3412] border border-orange-200/80'
                            }`}
                          >
                            {isCbt ? 'CBT' : 'OMR'}
                          </span>
                          <span className="font-semibold text-slate-900">{paper.title}</span>
                          {isDemo && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                              Demonstration / Sample — Not an Official PYQ
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-slate-700">{paper.examName}</span>
                          <span>•</span>
                          <span>{paper.year}</span>
                          {paper.paperCode && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-[11px]">{paper.paperCode}</span>
                            </>
                          )}
                          <span>•</span>
                          <span>{paper.language}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {paper.totalQuestions} Qs • {paper.totalMarks} Marks
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {paper.durationMinutes} min • +{paper.marksPerCorrect}/-{Math.abs(paper.negativeMarks)}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        {validation.valid ? (
                          <div className="inline-flex items-center gap-1.5 text-green-800 font-medium">
                            <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
                            <span>
                              Ready ({readyCount}/{paper.totalQuestions})
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              {readyCount}/{paper.totalQuestions} •{' '}
                              {validation.errors.length} issue{validation.errors.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded font-semibold capitalize ${
                              paper.status === 'published'
                                ? 'bg-green-100 text-green-900'
                                : paper.status === 'archived'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {paper.status}
                          </span>
                          <span className="text-slate-500 font-mono text-[11px]">
                            {paper.currentVersion > 0 ? `v${paper.currentVersion}` : 'unversioned'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          <Layers className="w-3 h-3 inline mr-1" />
                          {(Array.isArray(paper.versions) ? paper.versions.length : 0)} snapshot{(Array.isArray(paper.versions) ? paper.versions.length : 0) === 1 ? '' : 's'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onNavigate(editRoute)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          {paper.status === 'published' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onNavigate(publicRoute)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-[#1E1B4B] hover:bg-indigo-100 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={handleUnpub}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 text-xs font-semibold text-amber-800 hover:bg-amber-50 transition-colors"
                              >
                                <Undo2 className="w-3.5 h-3.5" />
                                Unpublish
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={handlePub}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold hover:bg-[#9A3412] transition-colors"
                            >
                              <Globe className="w-3.5 h-3.5" />
                              Publish
                            </button>
                          )}

                          {paper.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={handleArch}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
                              title="Archive paper"
                              aria-label="Archive paper"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {(Array.isArray(paper.versions) ? paper.versions.length : 0) === 0 &&
                            (confirmDeleteId === paper.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  handleDel();
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(paper.id)}
                                className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
                                title="Delete unpublished draft"
                                aria-label="Delete draft"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Policy Reminder */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-600">
        <Eye className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-800">Immutable Version Protection:</span>{' '}
          Every publication freezes a complete version snapshot (`v1`, `v2`, …) including marking
          scheme, sections, and question snapshots / answer keys. Historical student attempts stay
          bound to their attempted version and cannot be corrupted by subsequent draft or Question
          Bank edits.
        </div>
      </div>
    </div>
  );
};

