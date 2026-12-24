import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Search,
  Edit3,
  Globe,
  Undo2,
  Archive,
  Trash2,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Layers,
  Sparkles,
} from 'lucide-react';
import { ExamRecord, PublicationStatus } from '../../types/admin';
import {
  AdminMockTestType,
  MOCK_TYPE_LABELS,
  MockTestRecord,
  getMockTypeBadgeLabel,
} from '../../types/mock';
import {
  getMockScheduleBadge,
  validateMockTestBeforePublish,
} from '../../services/mockTestService';

interface AdminMockTestsListPageProps {
  mockTests: MockTestRecord[];
  exams: ExamRecord[];
  onNavigate: (route: string) => void;
  onPublish: (mockId: string) => { ok: boolean; errors?: string[] };
  onUnpublish: (mockId: string) => void;
  onArchive: (mockId: string) => void;
  onDeleteDraft: (mockId: string) => void;
}

const ADMIN_MOCK_TYPES: AdminMockTestType[] = [
  'full_length',
  'subject_wise',
  'chapter_wise',
  'topic_wise',
  'daily_practice',
];

const STATUS_BADGE: Record<PublicationStatus, string> = {
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  draft: 'bg-amber-50 text-amber-800 border-amber-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
};

const SCHEDULE_BADGE_MAP: Record<
  ReturnType<typeof getMockScheduleBadge>,
  { label: string; cls: string }
> = {
  always: { label: 'Always Available', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
  live_window: { label: 'Live Window', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  upcoming: { label: 'Scheduled (Upcoming)', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  expired: { label: 'Window Ended', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const AdminMockTestsListPage: React.FC<AdminMockTestsListPageProps> = ({
  mockTests,
  exams,
  onNavigate,
  onPublish,
  onUnpublish,
  onArchive,
  onDeleteDraft,
}) => {
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<AdminMockTestType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PublicationStatus | 'all'>('all');
  const [publishErrors, setPublishErrors] = useState<{ mockTitle: string; errors: string[] } | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const kpis = useMemo(() => {
    const published = mockTests.filter((m) => m.status === 'published').length;
    const drafts = mockTests.filter((m) => m.status === 'draft').length;
    const scheduled = mockTests.filter((m) => m.visibilityMode === 'scheduled').length;
    const byType: Record<AdminMockTestType, number> = {
      full_length: 0,
      subject_wise: 0,
      chapter_wise: 0,
      topic_wise: 0,
      daily_practice: 0,
    };
    mockTests.forEach((m) => {
      byType[m.mockType] = (byType[m.mockType] || 0) + 1;
    });
    return { total: mockTests.length, published, drafts, scheduled, byType };
  }, [mockTests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mockTests.filter((m) => {
      if (examFilter !== 'all' && m.examId !== examFilter) return false;
      if (typeFilter !== 'all' && m.mockType !== typeFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q) {
        const hay = [
          m.title,
          m.hindiTitle,
          m.examName,
          getMockTypeBadgeLabel(m),
          ...m.subjects,
          ...m.chapters,
          ...m.topics,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mockTests, search, examFilter, typeFilter, statusFilter]);

  const handlePublishClick = (mock: MockTestRecord) => {
    const res = onPublish(mock.id);
    if (!res.ok && res.errors && res.errors.length > 0) {
      setPublishErrors({ mockTitle: mock.title, errors: res.errors });
    } else {
      setPublishErrors(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#1E1B4B] uppercase tracking-wider">
            <ClipboardList className="w-4 h-4" />
            <span>Phase 4 • Mock Tests CMS</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Manage Mock Tests</h1>
          <p className="text-xs text-slate-600 mt-1">
            Build Full-Length, Subject-Wise, Chapter-Wise, Topic-Wise, and scheduled Daily Practice
            mocks from the published Question Bank or published CBT papers. Student-created Custom
            Tests stay strictly private.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('mock-tests')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-[#1E1B4B] hover:border-indigo-200 cursor-pointer"
          >
            <span>Public Mock Library</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin/mock-tests/new')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-bold hover:bg-[#9A3412] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Mock Test</span>
          </button>
        </div>
      </div>

      {/* Validation Error Banner (if quick-publish blocked) */}
      {publishErrors && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold">
                  Publish Blocked for &ldquo;{publishErrors.mockTitle}&rdquo;
                </div>
                <ul className="list-disc pl-4 mt-1.5 space-y-1">
                  {publishErrors.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPublishErrors(null)}
              className="text-rose-700 font-bold hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Mock Tests</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{kpis.total}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {kpis.byType.full_length} Full • {kpis.byType.subject_wise} Subject •{' '}
            {kpis.byType.chapter_wise + kpis.byType.topic_wise} Ch/Topic
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-bold text-emerald-700 uppercase">Published Live</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{kpis.published}</div>
          <div className="text-[11px] text-slate-500 mt-1">Immutable version snapshots</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-bold text-amber-700 uppercase">Drafts</div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">{kpis.drafts}</div>
          <div className="text-[11px] text-slate-500 mt-1">Hidden from public library</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-bold text-[#1E1B4B] uppercase">Scheduled Windows</div>
          <div className="text-2xl font-extrabold text-[#1E1B4B] mt-1">{kpis.scheduled}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {kpis.byType.daily_practice} Daily Practice override(s)
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-2.5 min-w-0">
        <div className="relative flex-[2_1_220px] min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mock title, exam, subject, chapter, or topic..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/15 focus:border-[#1E1B4B]"
          />
        </div>
        <select
          value={examFilter}
          onChange={(e) => setExamFilter(e.target.value)}
          className="flex-[1_1_130px] min-w-[125px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700"
        >
          <option value="all">All Exams</option>
          {exams.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as AdminMockTestType | 'all')}
          className="flex-[1_1_140px] min-w-[135px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700"
        >
          <option value="all">All Mock Types</option>
          {ADMIN_MOCK_TYPES.map((t) => (
            <option key={t} value={t}>
              {MOCK_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as PublicationStatus | 'all')}
          className="flex-[1_1_125px] min-w-[120px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Layers className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-800 mt-3">No matching mock tests found</div>
            <p className="text-xs text-slate-500 mt-1">
              Adjust your filters or create a new mock test from published Question Bank items.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin/mock-tests/new')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-bold hover:bg-[#9A3412] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Mock Test</span>
            </button>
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
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Mock Test</th>
                  <th className="py-3 px-3">Type &amp; Scope</th>
                  <th className="py-3 px-3">Spec</th>
                  <th className="py-3 px-3">Schedule</th>
                  <th className="py-3 px-3">Status / Version</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((mock) => {
                  const scheduleKey = getMockScheduleBadge(mock);
                  const scheduleInfo = SCHEDULE_BADGE_MAP[scheduleKey];
                  const val = validateMockTestBeforePublish(mock);

                  return (
                    <tr key={mock.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-slate-900 leading-snug">{mock.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-700">{mock.examName}</span>
                          <span>•</span>
                          <span className="font-mono text-[10px]">{mock.slug}</span>
                        </div>
                        {mock.isDemonstration && (
                          <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                            <Sparkles className="w-3 h-3" />
                            Demonstration / Sample
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[11px]">
                          {getMockTypeBadgeLabel(mock)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 max-w-[200px] truncate">
                          {Array.isArray(mock.subjects) && mock.subjects.length > 0 ? mock.subjects.join(', ') : 'All Subjects'}
                        </div>
                        {((Array.isArray(mock.chapters) && mock.chapters.length > 0) ||
                          (Array.isArray(mock.topics) && mock.topics.length > 0)) && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[200px]">
                            {[
                              ...(Array.isArray(mock.chapters) ? mock.chapters : []),
                              ...(Array.isArray(mock.topics) ? mock.topics : []),
                            ]
                              .slice(0, 3)
                              .join(' • ')}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {Array.isArray(mock.questions) ? mock.questions.length : 0} / {mock.questionCount ?? 0} Qs
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {mock.totalMarks} Marks • {mock.durationMinutes} min
                        </div>
                        <div className="text-[10px] text-slate-400">
                          +{mock.marksPerCorrect} / {mock.negativeMarks}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${scheduleInfo.cls}`}
                        >
                          <CalendarClock className="w-3 h-3" />
                          {scheduleInfo.label}
                        </span>
                        {mock.visibilityMode === 'scheduled' && (
                          <div className="text-[10px] text-slate-500 mt-1 space-y-0.5">
                            {mock.publishWindowStart && (
                              <div>From: {new Date(mock.publishWindowStart).toLocaleDateString()}</div>
                            )}
                            {mock.publishWindowEnd && (
                              <div>Until: {new Date(mock.publishWindowEnd).toLocaleDateString()}</div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase ${STATUS_BADGE[mock.status]}`}
                          >
                            {mock.status}
                          </span>
                          {mock.currentVersion > 0 && (
                            <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                              v{mock.currentVersion}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5">
                          {val.valid ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" />
                              Pool valid ({val.publishedQuestionCount} pub)
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700"
                              title={val.errors.join('\n')}
                            >
                              <AlertTriangle className="w-3 h-3" />
                              {val.errors.length} issue(s)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onNavigate(`admin/mock-tests/${mock.id}/edit`)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            title="Edit Mock Test"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {mock.status !== 'published' ? (
                            <button
                              type="button"
                              onClick={() => handlePublishClick(mock)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C2410C] text-white text-[11px] font-bold hover:bg-[#9A3412] cursor-pointer"
                              title="Validate & Publish Immutable Version"
                            >
                              <Globe className="w-3 h-3" />
                              <span>Publish</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onUnpublish(mock.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                              title="Unpublish back to Draft"
                            >
                              <Undo2 className="w-3 h-3" />
                              <span>Unpublish</span>
                            </button>
                          )}

                          {mock.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => onArchive(mock.id)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Archive (preserves historical attempts)"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {mock.currentVersion === 0 && mock.status === 'draft' && (
                            <>
                              {confirmDeleteId === mock.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteDraft(mock.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(mock.id)}
                                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="Delete unpublished draft"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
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
    </div>
  );
};
