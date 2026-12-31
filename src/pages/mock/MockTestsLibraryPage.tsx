import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ClipboardList,
  Clock,
  ArrowRight,
  AlertTriangle,
  Sparkles,
  Calendar,
  SlidersHorizontal,
  ChevronRight,
  Layers,
  Filter,
  Languages,
  CalendarClock,
  Play,
  BookOpen,
} from 'lucide-react';
import { listExams } from '../../services/adminDataService';
import {
  getDailyPracticeMock,
  getMockScheduleBadge,
  listPublishedMockTests,
} from '../../services/mockTestService';
import { subscribeToCMSUpdates } from '../../services/cmsFirestoreService';
import {
  MockFilterType,
  MOCK_FILTER_TYPE_LABELS,
  getMockTypeBadgeLabel,
} from '../../types/mock';

interface MockTestsLibraryPageProps {
  examSlug?: string;
  initialSearchQuery?: string;
  onNavigate: (route: string) => void;
}

const PAGE_SIZE = 9;

const FILTER_MOCK_TYPES: MockFilterType[] = [
  'full_length',
  'mini_mock',
  'subject_wise',
  'chapter_wise',
  'topic_wise',
  'daily_practice',
];

export const MockTestsLibraryPage: React.FC<MockTestsLibraryPageProps> = ({
  examSlug,
  initialSearchQuery = '',
  onNavigate,
}) => {
  const [search, setSearch] = useState(initialSearchQuery);
  const [selectedExamSlug, setSelectedExamSlug] = useState<string>(examSlug || 'all');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [mockTypeFilter, setMockTypeFilter] = useState<MockFilterType | 'all'>('all');
  const [page, setPage] = useState(1);
  const [cmsVersion, setCmsVersion] = useState<number>(0);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    setSearch(initialSearchQuery);
    setPage(1);
  }, [initialSearchQuery]);

  useEffect(() => {
    setSelectedExamSlug(examSlug || 'all');
    setPage(1);
  }, [examSlug]);

  const activeExamSlug = examSlug || (selectedExamSlug === 'all' ? undefined : selectedExamSlug);

  const allPublishedMocks = useMemo(() => {
    const list = listPublishedMockTests();
    return Array.isArray(list) ? list : [];
  }, [cmsVersion]);
  const dailyMeta = useMemo(() => getDailyPracticeMock(), [cmsVersion]);
  const exams = useMemo(
    () => (Array.isArray(listExams()) ? listExams() : []).filter((e) => e && e.status === 'published'),
    [cmsVersion]
  );
  const currentExam = useMemo(
    () => (examSlug ? exams.find((e) => e.slug === examSlug) || null : null),
    [examSlug, exams]
  );

  const availableSubjects = useMemo(() => {
    const subs = new Set<string>();
    allPublishedMocks.forEach((m) => {
      if (Array.isArray(m?.subjects)) {
        m.subjects.forEach((s) => {
          if (typeof s === 'string' && s) subs.add(s);
        });
      }
    });
    return Array.from(subs).sort();
  }, [allPublishedMocks]);

  const filteredMocks = useMemo(() => {
    return listPublishedMockTests({
      examSlug: activeExamSlug,
      subject: subjectFilter === 'All' ? undefined : subjectFilter,
      mockType: mockTypeFilter,
      search: search.trim() || undefined,
    });
  }, [activeExamSlug, subjectFilter, mockTypeFilter, search, cmsVersion]);

  const totalPages = Math.max(1, Math.ceil(filteredMocks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMocks = filteredMocks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20">
      {/* Header Section */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="ow-container py-10 sm:py-14">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 mb-5"
          >
            <button
              type="button"
              onClick={() => onNavigate('')}
              className="hover:text-[#1E1B4B] transition cursor-pointer"
            >
              Home
            </button>
            <ChevronRight size={13} />
            {currentExam ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('mock-tests')}
                  className="hover:text-[#1E1B4B] transition cursor-pointer"
                >
                  Mock Tests
                </button>
                <ChevronRight size={13} />
                <span className="text-slate-900 font-semibold">{currentExam.name}</span>
              </>
            ) : (
              <span className="text-slate-900 font-semibold">Mock Tests</span>
            )}
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B] mb-2.5">
                <ClipboardList size={15} className="text-[#C2410C]" />
                <span>Full-Length, Subject, Chapter, Topic, Daily &amp; Custom • 100% FREE</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                {currentExam
                  ? `${currentExam.name} Free Online Mock Tests`
                  : 'Free Online Mock Tests & Custom Practice Builder'}
              </h1>
              <p className="text-slate-600 text-sm sm:text-base mt-3.5 leading-relaxed">
                {currentExam
                  ? `Practice ${currentExam.name} with free Full-Length mocks, Subject-Wise, Chapter-Wise, and Topic-Wise drills, fresh Daily Practice, or build your own private Custom Test — powered by our authentic Indian CBT interface and unified scoring engine.`
                  : 'Practice timed Full-Length Mock Tests, Subject-Wise, Chapter-Wise, Topic-Wise drills, a fresh Daily Practice test every day, or assemble your own private Custom Test from published Question Bank items — 100% free with instant PDF scorecards.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('mock-tests/custom')}
                className="ow-btn-primary px-4 py-2.5 text-xs sm:text-sm"
              >
                <SlidersHorizontal size={15} />
                Build Custom Test
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cbt')}
                className="ow-btn-secondary px-4 py-2.5 text-xs sm:text-sm"
              >
                <BookOpen size={15} />
                CBT PYQ Library
              </button>
            </div>
          </div>

          {/* Original Mock Distinction & Independent Platform Banner */}
          <div className="mt-7 p-4 rounded-xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Original Practice Mock Tests — Independent Platform:</strong> Every mock test
              here is an <strong>original practice mock</strong> (not an official question paper from
              CBSE, NTA, SSC, UPSC, or any government body) and is <strong>100% FREE</strong> with
              zero paywalls or ads. Demonstration sets are additionally labeled{' '}
              <em>&ldquo;Demonstration / Sample — Not an Official PYQ&rdquo;</em>.{' '}
              <button
                type="button"
                onClick={() => onNavigate('copyright-policy')}
                className="underline font-bold text-[#1E1B4B] hover:text-[#C2410C] cursor-pointer"
              >
                Copyright &amp; Content Removal Policy
              </button>
              .
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="ow-container pt-8 space-y-7">
        {/* Highlight Row: Today's Daily Practice + Custom Test Builder */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Today's Daily Practice Card */}
          <div className="rounded-[15px] border border-[#dfe6ef] border-t-4 border-t-[#235ee8] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)] flex h-full flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-[26px] items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#edf3ff] border border-[#dfe9ff] text-[11px] font-extrabold text-[#1647bf]">
                  <Calendar size={12} />
                  {dailyMeta ? `Daily Practice — ${dailyMeta.formattedDate}` : 'Daily Practice'}
                </span>
                <span className="inline-flex min-h-[26px] items-center px-2.5 py-1 rounded-[6px] bg-[#edf3ff] text-[#1647bf] border border-[#dfe9ff] text-[10px] font-extrabold">
                  100% FREE
                </span>
                {dailyMeta?.mock.isDemonstration && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                    <Sparkles size={11} />
                    Demonstration / Sample
                  </span>
                )}
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mt-3">
                {dailyMeta
                  ? `Daily Practice — ${dailyMeta.formattedDate}`
                  : 'Daily Practice Test'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                {dailyMeta
                  ? `Fresh short timed drill (${dailyMeta.mock.questionCount} questions • ${dailyMeta.mock.totalMarks} marks • ${dailyMeta.mock.durationMinutes} min) surfaced for ${dailyMeta.formattedDate} from published Question Bank items.`
                  : 'Publish questions in the Central Question Bank to activate Daily Practice.'}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-[11px] text-slate-500">
                {dailyMeta
                  ? `${(Array.isArray(dailyMeta.mock?.subjects) ? dailyMeta.mock.subjects : []).slice(0, 3).join(', ') || 'Mixed Subjects'} • Bilingual EN/HI`
                  : 'Auto-rotates daily'}
              </div>
              <button
                type="button"
                disabled={!dailyMeta}
                onClick={() => onNavigate('mock-tests/daily')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-4 text-[13px] font-[650] text-white transition hover:bg-[#1647bf] disabled:opacity-40 shrink-0 cursor-pointer"
              >
                <Play size={13} />
                Start Today&apos;s Drill
              </button>
            </div>
          </div>

          {/* Private Custom Test Builder Card */}
          <div className="rounded-[15px] border border-[#dfe6ef] border-t-4 border-t-[#235ee8] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)] flex h-full flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-[11px] font-extrabold text-[#1E1B4B]">
                  <SlidersHorizontal size={12} />
                  Custom Test Generator
                </span>
                <span className="inline-flex min-h-[26px] items-center px-2.5 py-1 rounded-[6px] bg-[#edf3ff] text-[#1647bf] border border-[#dfe9ff] text-[10px] font-extrabold">
                  100% FREE
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold">
                  Private to You
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mt-3">
                Create Your Own Test
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                Choose your exam, subject(s), topic(s), Easy/Medium/Hard difficulty mix, question
                count, and time limit. Generated strictly from published questions and kept private
                to your browser or signed-in account.
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="text-[11px] text-slate-500">
                Never listed publicly • Instant CBT launch
              </div>
              <button
                type="button"
                onClick={() => onNavigate('mock-tests/custom')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-4 text-[13px] font-[650] text-white transition hover:bg-[#1647bf] shrink-0 cursor-pointer"
              >
                <SlidersHorizontal size={13} />
                Open Custom Builder
              </button>
            </div>
          </div>
        </div>

        {/* Exam Hub Quick Links */}
        {!examSlug && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedExamSlug('all');
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                selectedExamSlug === 'all'
                  ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Exams ({allPublishedMocks.length})
            </button>
            {exams.slice(0, 10).map((ex) => {
              const count = allPublishedMocks.filter((m) => m.examSlug === ex.slug).length;
              if (count === 0) return null;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    setSelectedExamSlug(ex.slug);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    selectedExamSlug === ex.slug
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {ex.name} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Search & Filters */}
        <div className="ow-card p-4 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search mock tests by title, exam, subject, or topic..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 mr-1">
              <Filter size={13} /> Filters:
            </span>

            {!examSlug && (
              <select
                value={selectedExamSlug}
                onChange={(e) => {
                  setSelectedExamSlug(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by exam"
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="all">All Exams ({allPublishedMocks.length})</option>
                {exams
                  .map((ex) => ({
                    ex,
                    count: allPublishedMocks.filter((m) => m.examSlug === ex.slug).length,
                  }))
                  .filter(({ count }) => count > 0)
                  .map(({ ex, count }) => (
                    <option key={ex.id} value={ex.slug}>
                      {ex.name} ({count})
                    </option>
                  ))}
              </select>
            )}

            <select
              value={mockTypeFilter}
              onChange={(e) => {
                setMockTypeFilter(e.target.value as MockFilterType | 'all');
                setPage(1);
              }}
              aria-label="Filter by mock type"
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
            >
              <option value="all">All Mock Types</option>
              {FILTER_MOCK_TYPES.filter((t) =>
                allPublishedMocks.some((m) => (m as { mockType?: string }).mockType === t)
              ).map((t) => (
                <option key={t} value={t}>
                  {MOCK_FILTER_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by subject"
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
            >
              <option value="All">All Subjects</option>
              {availableSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mock Test Cards */}
        {pagedMocks.length === 0 ? (
          <div className="ow-card p-10 text-center space-y-3">
            <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-lg font-extrabold text-slate-900">
              {currentExam
                ? `No Published Mock Tests for ${currentExam.name} Yet`
                : 'No Matching Published Mock Tests'}
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Only admin-published and currently active mock tests are listed here. You can adjust
              your filters, try today&apos;s Daily Practice drill, or build your own private Custom
              Test right now.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              {(search || subjectFilter !== 'All' || mockTypeFilter !== 'all' || selectedExamSlug !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSubjectFilter('All');
                    setMockTypeFilter('all');
                    if (!examSlug) setSelectedExamSlug('all');
                    setPage(1);
                  }}
                  className="ow-btn-secondary px-4 py-2 text-xs"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('mock-tests/custom')}
                className="ow-btn-primary px-4 py-2 text-xs"
              >
                Build a Custom Test
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[14px]">
            {pagedMocks.map((mock) => {
              const sched = getMockScheduleBadge(mock);
              return (
                <article
                  key={mock.id}
                  className="rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)] transition hover:border-[#9eb8f4] flex h-full flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold uppercase">
                      <span className="inline-flex min-h-[26px] items-center px-2.5 py-1 rounded-[6px] bg-[#edf3ff] text-[#1647bf] border border-[#dfe9ff]">
                        100% FREE
                      </span>
                      <span className="inline-flex min-h-[26px] items-center px-2.5 py-1 rounded-[6px] bg-[#f1f4f8] text-[#53647c]">
                        {getMockTypeBadgeLabel(mock)}
                      </span>
                      {sched === 'live_window' && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-orange-50 text-[#C2410C] border border-orange-200">
                          <CalendarClock size={10} /> Live Window
                        </span>
                      )}
                    </div>

                    {mock.isDemonstration ? (
                      <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                        <Sparkles size={10} />
                        Demonstration / Sample — Not an Official PYQ
                      </div>
                    ) : (
                      <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50/90 border border-indigo-200/80 text-[10px] font-bold text-[#1E1B4B]">
                        Original Practice Mock — Not an Official Exam Paper
                      </div>
                    )}

                    <h3 className="line-clamp-2 min-h-[44px] text-base font-extrabold text-[#15233e] mt-2.5 leading-snug">
                      {mock.title}
                    </h3>
                    <div className="text-xs font-semibold text-[#1E1B4B] mt-1">
                      {mock.examName}
                      {Array.isArray(mock.subjects) && mock.subjects.length > 0 && (
                        <span className="text-slate-500 font-normal">
                          {' '}
                          • {mock.subjects.slice(0, 2).join(', ')}
                          {mock.subjects.length > 2 ? ` +${mock.subjects.length - 2}` : ''}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-center ow-tabular">
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-semibold">Questions</div>
                        <div className="text-xs font-extrabold text-slate-900">
                          {mock.questionCount ?? (Array.isArray(mock.questions) ? mock.questions.length : 0)}
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-semibold">Marks</div>
                        <div className="text-xs font-extrabold text-slate-900">
                          {mock.totalMarks ?? 0}
                        </div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-semibold">Time</div>
                        <div className="text-xs font-extrabold text-slate-900 flex items-center justify-center gap-0.5">
                          <Clock size={11} className="text-slate-400" />
                          {mock.durationMinutes ?? 0}m
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Languages size={12} className="text-[#1E1B4B]" /> {mock.language || 'Bilingual'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers size={12} className="text-[#1E1B4B]" />{' '}
                        {Array.isArray(mock.sections) ? mock.sections.length : 0}{' '}
                        {(Array.isArray(mock.sections) ? mock.sections.length : 0) === 1 ? 'Section' : 'Sections'}
                      </span>
                      <span className="ow-tabular">
                        +{mock.marksPerCorrect ?? 1} / {mock.negativeMarks ?? 0}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onNavigate(`mock-tests/${mock.examSlug}/${mock.slug}`)}
                      className="flex-1 inline-flex min-h-[44px] items-center justify-center rounded-[9px] border border-[#dfe6ef] bg-white px-3 text-[13px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] cursor-pointer"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(`mock-tests/${mock.examSlug}/${mock.slug}/attempt`)}
                      className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-3 text-[13px] font-[650] text-white transition hover:bg-[#1647bf] cursor-pointer"
                    >
                      <span>Start Free</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer hover:bg-slate-50"
            >
              Previous
            </button>
            <span className="text-xs font-semibold text-slate-600 px-2.5 tracking-normal">
              {`Page ${safePage} of ${totalPages}`}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer hover:bg-slate-50"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
