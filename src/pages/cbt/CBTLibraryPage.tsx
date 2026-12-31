import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Monitor,
  Clock,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  BookOpen,
  Languages,
  ChevronRight,
  Layers,
  Filter,
  Lock,
} from 'lucide-react';
import { listExams } from '../../services/adminDataService';
import { listPublishedCBTPapers } from '../../services/cbtDataService';
import { listPublishedPYQPapers } from '../../services/pyqDataService';
import { hasLoadedPublicCatalog, subscribeToCMSUpdates } from '../../services/cmsFirestoreService';
import {
  resolvePaperAccessBadge,
  selectFreeDemoPaperIdsClient,
} from '../../utils/testPassAccess';
import { useActiveTestPassPlanState } from '../../hooks/useActiveTestPassPlan';
import { PaperContentTypeBadge } from '../../components/common/PaperContentTypeBadge';
import { sortPapersForHub } from '../../utils/paperHubOrder';
import { canonicalExamSlug, paperCountsByExamSlug, visibleExamsForPaperCounts } from '../../utils/examSlugAlias';
import { BookmarkButton } from '../../components/common/BookmarkButton';
import { paperContentType } from '../../components/common/PaperContentTypeBadge';
import {
  MobileBadge,
  MobileChip,
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSearchInput,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../../components/common/MobilePrototype';

interface CBTLibraryPageProps {
  examSlug?: string;
  initialSearchQuery?: string;
  onNavigate: (route: string) => void;
}

const PAGE_SIZE = 9;

export const CBTLibraryPage: React.FC<CBTLibraryPageProps> = ({
  examSlug,
  initialSearchQuery = '',
  onNavigate,
}) => {
  const [search, setSearch] = useState(initialSearchQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearchQuery);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(timer);
  }, [search]);
  const [selectedExamSlug, setSelectedExamSlug] = useState<string>(examSlug || 'all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [mobileCategory, setMobileCategory] = useState<'all' | 'teaching' | 'government'>('all');
  const [mobileExamSearch, setMobileExamSearch] = useState('');
  const [mobileAccess, setMobileAccess] = useState<'all' | 'demo' | 'pass' | 'unlocked'>('all');
  const [contentFilter, setContentFilter] = useState<'all' | 'full' | 'key-only'>('all');
  const [cmsVersion, setCmsVersion] = useState<number>(0);
  const { plan: activePassPlan, checking: passChecking } = useActiveTestPassPlanState();
  const catalogReady = hasLoadedPublicCatalog();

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

  const allPublishedPapers = useMemo(() => listPublishedCBTPapers(), [cmsVersion]);
  const allPublishedPYQ = useMemo(() => listPublishedPYQPapers(), [cmsVersion]);
  const paperCounts = useMemo(
    () => paperCountsByExamSlug([...allPublishedPYQ, ...allPublishedPapers]),
    [allPublishedPYQ, allPublishedPapers]
  );
  const activeExamSlug = examSlug
    ? canonicalExamSlug(examSlug, paperCounts)
    : selectedExamSlug === 'all'
      ? undefined
      : canonicalExamSlug(selectedExamSlug, paperCounts);
  const demoIds = useMemo(
    () => selectFreeDemoPaperIdsClient([...allPublishedPYQ, ...allPublishedPapers]),
    [allPublishedPYQ, allPublishedPapers]
  );
  const exams = useMemo(
    () => visibleExamsForPaperCounts(listExams().filter((e) => e.status === 'published'), paperCounts),
    [cmsVersion, paperCounts]
  );
  const currentExam = useMemo(
    () => (activeExamSlug ? exams.find((e) => e.slug === activeExamSlug) || null : null),
    [activeExamSlug, exams]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    allPublishedPapers.forEach((p) => years.add(p.year));
    return Array.from(years).sort((a, b) => b - a);
  }, [allPublishedPapers]);

  const filteredPapers = useMemo(() => {
    return sortPapersForHub(listPublishedCBTPapers({
      examSlug: activeExamSlug,
      year: yearFilter === 'all' ? undefined : Number(yearFilter),
      language: languageFilter === 'all' ? undefined : languageFilter,
      search: debouncedSearch.trim() || undefined,
    }).filter((paper) => {
      if (contentFilter !== 'all' && paperContentType(paper) !== contentFilter) return false;
      if (mobileAccess !== 'all') {
        const access = resolvePaperAccessBadge(paper as unknown as Record<string, any>, demoIds, activePassPlan);
        if (mobileAccess === 'demo' && !access.isFreeDemo) return false;
        if (mobileAccess === 'pass' && !access.locked) return false;
        if (mobileAccess === 'unlocked' && (access.locked || access.isFreeDemo)) return false;
      }
      return true;
    }), demoIds);
  }, [activeExamSlug, yearFilter, languageFilter, debouncedSearch, cmsVersion, demoIds, contentFilter, mobileAccess, activePassPlan]);

  const mobileExamRows = useMemo(() => {
    const counts = new Map<string, number>();
    allPublishedPapers.forEach((paper) => counts.set(paper.examSlug, (counts.get(paper.examSlug) || 0) + 1));
    const pyqCounts = new Map<string, number>();
    listPublishedPYQPapers().forEach((paper) => pyqCounts.set(paper.examSlug, (pyqCounts.get(paper.examSlug) || 0) + 1));
    const query = mobileExamSearch.trim().toLowerCase();
    return exams
      .map((exam) => ({
        exam,
        count: counts.get(exam.slug) || 0,
        pyqCount: pyqCounts.get(exam.slug) || 0,
        category: exam.categoryId === 'cat-teaching' ? 'Teaching' : 'Government',
      }))
      .filter(({ exam, category }) => {
        if (mobileCategory === 'teaching' && category !== 'Teaching') return false;
        if (mobileCategory === 'government' && category !== 'Government') return false;
        if (!query) return true;
        return [exam.name, exam.englishName, exam.hindiName, exam.slug]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => b.count - a.count || a.exam.name.localeCompare(b.exam.name));
  }, [allPublishedPapers, exams, mobileCategory, mobileExamSearch]);

  const mobileHubPapers = useMemo(
    () =>
      filteredPapers.filter((paper) => {
        if (mobileAccess === 'all') return true;
        const access = resolvePaperAccessBadge(
          paper as unknown as Record<string, any>,
          demoIds,
          activePassPlan
        );
        if (mobileAccess === 'demo') return access.isFreeDemo;
        if (mobileAccess === 'pass') return access.locked;
        return !access.locked && !access.isFreeDemo;
      }),
    [activePassPlan, demoIds, filteredPapers, mobileAccess]
  );
  const mobileTotalPages = Math.max(1, Math.ceil(mobileHubPapers.length / PAGE_SIZE));
  const mobileSafePage = Math.min(page, mobileTotalPages);
  const mobilePaginatedPapers = mobileHubPapers.slice(
    (mobileSafePage - 1) * PAGE_SIZE,
    mobileSafePage * PAGE_SIZE
  );
  const currentExamPaperCount = currentExam
    ? allPublishedPapers.filter((paper) => paper.examSlug === currentExam.slug).length
    : 0;

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPapers = filteredPapers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <MobilePrototypePage
        routeLabel={currentExam ? `/cbt/${currentExam.slug}` : '/cbt'}
        title={currentExam ? `${currentExam.name} CBT` : 'CBT Practice'}
        description={
          currentExam
            ? 'Year ya shift khojo.'
            : 'Asli exam jaisa computer test.'
        }
        onBack={() => onNavigate(currentExam ? 'cbt' : 'home')}
      >
        {!currentExam ? (
          <div className="space-y-4">
            <MobileSearchInput value={mobileExamSearch} onChange={setMobileExamSearch} placeholder="Search exams..." label="Search exams" />
            <div className="flex flex-wrap gap-2.5">
              <MobileChip active={mobileCategory === 'all'} onClick={() => setMobileCategory('all')}>All</MobileChip>
              <MobileChip active={mobileCategory === 'teaching'} onClick={() => setMobileCategory('teaching')}>Teaching</MobileChip>
              <MobileChip active={mobileCategory === 'government'} onClick={() => setMobileCategory('government')}>Government</MobileChip>
            </div>
            <MobileInfoStrip>1 CBT demo free · baki Test Pass se</MobileInfoStrip>
            <div className="space-y-3">
              {mobileExamRows.map(({ exam, count, pyqCount, category }) => (
                <MobileListRow
                  key={exam.id}
                  icon={<Monitor className="h-5 w-5" />}
                  title={exam.name}
                  subtitle={
                    count === 0 && pyqCount > 0
                      ? `${category} · OMR me ${pyqCount} papers`
                      : count === 0
                        ? `${category} · Papers jald`
                        : `${count} CBT papers · ${category}`
                  }
                  onClick={() =>
                    onNavigate(count === 0 && pyqCount > 0 ? `pyq/${exam.slug}` : `cbt/${exam.slug}`)
                  }
                />
              ))}
              {mobileExamRows.length === 0 && <MobileInfoStrip>Is search se koi exam nahi mila.</MobileInfoStrip>}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <MobileSearchInput
              value={search}
              onChange={(value) => { setSearch(value); setPage(1); }}
              placeholder="Search papers or shifts..."
              label="Search papers or shifts"
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Year</span>
                <select aria-label="Filter by year" value={yearFilter} onChange={(event) => { setYearFilter(event.target.value); setPage(1); }} className="h-[52px] w-full rounded-[10px] border border-[#e3e8f1] bg-[#f4f6fa] px-3.5 text-[15px] font-semibold text-[#1a2436] outline-none focus:border-[#1f5fe0]">
                  <option value="all">All years</option>
                  {availableYears.map((year) => <option key={year} value={String(year)}>{year}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Access</span>
                <select aria-label="Filter by access" value={mobileAccess} onChange={(event) => { setMobileAccess(event.target.value as typeof mobileAccess); setPage(1); }} className="h-[52px] w-full rounded-[10px] border border-[#e3e8f1] bg-[#f4f6fa] px-3.5 text-[15px] font-semibold text-[#1a2436] outline-none focus:border-[#1f5fe0]">
                  <option value="all">All papers</option>
                  <option value="demo">Free demo</option>
                  <option value="pass">Test Pass</option>
                  <option value="unlocked">Unlocked</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Paper type</span>
              <select aria-label="Filter by paper type" value={contentFilter} onChange={(event) => { setContentFilter(event.target.value as typeof contentFilter); setPage(1); }} className="h-[52px] w-full rounded-[10px] border border-[#e3e8f1] bg-[#f4f6fa] px-3.5 text-[15px] font-semibold text-[#1a2436] outline-none focus:border-[#1f5fe0]">
                <option value="all">All paper types</option>
                <option value="full">Full Paper</option>
                <option value="key-only">Key-Only Paper</option>
              </select>
            </label>
            <MobileInfoStrip>
              {catalogReady ? `${currentExamPaperCount} live paper${currentExamPaperCount === 1 ? '' : 's'} · 1 CBT demo free` : 'CBT papers load ho rahe hain…'}
            </MobileInfoStrip>
            <div className="space-y-3">
              {mobilePaginatedPapers.map((paper) => {
                const access = resolvePaperAccessBadge(paper as unknown as Record<string, any>, demoIds, activePassPlan);
                const contentLabel = paperContentType(paper) === 'key-only' ? 'Answer key + CBT practice' : 'Question paper + answer key';
                return (
                  <article key={paper.id} className="rounded-[14px] border border-[#e3e8f1] bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="min-w-0 text-[15px] font-bold leading-snug text-[#1a2436]">{paper.title}</h2>
                      {access.locked && passChecking ? <MobileBadge>Checking</MobileBadge> : access.isFreeDemo ? <MobileBadge tone="free">Free demo</MobileBadge> : access.locked ? <MobileBadge tone="pass">Pass</MobileBadge> : <MobileBadge tone="free">Unlocked</MobileBadge>}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[12.5px] font-medium leading-snug text-[#5d6b82]">{contentLabel} • {paper.totalQuestions} Qs • {paper.durationMinutes} min • {paper.year} • {paper.language}</p>
                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      {access.locked ? (
                        <>
                          <button type="button" onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}`)} className={mobileSecondaryButtonClass}>View details</button>
                          <button type="button" onClick={() => onNavigate('test-pass')} className={mobilePrimaryButtonClass}>View Pass</button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}`)} className={mobilePrimaryButtonClass}>View details</button>
                          <BookmarkButton itemType="cbt" itemId={paper.id} examSlug={paper.examSlug} examName={paper.examName} slug={paper.slug} title={paper.title} route={`cbt/${paper.examSlug}/${paper.slug}`} attemptRoute={`cbt/${paper.examSlug}/${paper.slug}/attempt`} questionCount={paper.totalQuestions} durationMinutes={paper.durationMinutes} language={paper.language} isDemonstration={paper.isDemonstration || paper.paperType === 'demonstration'} variant="prototype" label="Save" savedLabel="Saved" className="w-full" />
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
              {!catalogReady && (
                <div className="space-y-3" aria-label="Papers load ho rahe hain">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="rounded-[14px] border border-[#e3e8f1] bg-white p-4">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-[#e8edf5]" />
                      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-[#e8edf5]" />
                      <div className="mt-3 h-11 animate-pulse rounded-[12px] bg-[#e8edf5]" />
                    </div>
                  ))}
                </div>
              )}
              {catalogReady && mobilePaginatedPapers.length === 0 && (
                <div className="rounded-[14px] border border-[#e3e8f1] bg-white p-5 text-center">
                  <p className="text-[15px] font-bold text-[#1a2436]">{currentExam && allPublishedPapers.every((paper) => paper.examSlug !== currentExam.slug) ? `${currentExam.name} CBT papers jald aa rahe hain` : 'No matching papers'}</p>
                  <p className="mt-1 text-[13px] font-medium text-[#5d6b82]">{currentExam && allPublishedPapers.every((paper) => paper.examSlug !== currentExam.slug) ? 'Is exam ke verified CBT papers abhi live nahi hain.' : 'Search ya filter badalkar dekho.'}</p>
                  <button type="button" onClick={() => onNavigate('pyq')} className={`${mobilePrimaryButtonClass} mt-4 w-full`}>PYQ Library</button>
                </div>
              )}
            </div>
            {mobileTotalPages > 1 && (
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                <button type="button" disabled={mobileSafePage <= 1} onClick={() => setPage(mobileSafePage - 1)} className={mobileSecondaryButtonClass}>Previous</button>
                <span className="text-[13px] font-bold text-[#5d6b82]">{mobileSafePage} / {mobileTotalPages}</span>
                <button type="button" disabled={mobileSafePage >= mobileTotalPages} onClick={() => setPage(mobileSafePage + 1)} className={mobileSecondaryButtonClass}>Next</button>
              </div>
            )}
          </div>
        )}
      </MobilePrototypePage>
    <div className="hidden min-h-screen bg-[#F8FAFC] pb-20 md:block">
      {/* Header Section */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="ow-container py-3 sm:py-8">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-medium text-slate-500 mb-1 sm:mb-3"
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
                  onClick={() => onNavigate('cbt')}
                  className="hover:text-[#1E1B4B] transition cursor-pointer"
                >
                  CBT Practice Library
                </button>
                <ChevronRight size={13} />
                <span className="text-slate-900 font-semibold">{currentExam.name}</span>
              </>
            ) : (
              <span className="text-slate-900 font-semibold">CBT Practice Library</span>
            )}
          </nav>

          <div className="max-w-3xl">
            <div className="hidden sm:inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B] mb-1.5">
              <Monitor size={14} className="text-[#C2410C]" />
              <span>Authentic Indian CBT Simulator • 1 Free Demo Per Exam</span>
            </div>
            <h1 className="text-lg sm:text-3xl font-extrabold text-slate-900 tracking-normal leading-tight">
              {currentExam
                ? `${currentExam.name} Online CBT Practice Tests`
                : 'CBT Practice Tests'}
            </h1>
            <p className="text-slate-600 text-xs sm:text-sm mt-1 sm:mt-1.5 leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none">
              {currentExam
                ? catalogReady &&
                  !allPublishedPapers.some((p) => p.examSlug === currentExam.slug)
                  ? `${currentExam.name} ke CBT papers jald aa rahe hain. Tab tak dusre exams ke free demo CBT paper se practice karein.`
                  : `Practice ${currentExam.name} with a 5-state Question Palette, bilingual EN/HI toggle, live countdown, and instant scorecard. 1 CBT demo paper per exam is free (OMR demo alag se PYQ Library me); remaining papers unlock with Test Pass.`
                : 'Experience SSC, Banking, Railway, and Teaching CBT tests with 5-state palette navigation, bilingual switching, auto-save resume, and PDF scorecards. 1 CBT demo paper per exam is free (OMR demo alag se PYQ Library me); full library unlocks with Test Pass.'}
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="ow-container pt-2.5 sm:pt-5 space-y-3 sm:space-y-5">
        {/* Sticky Search & Filters */}
        <div className="ow-card p-2 sm:p-4 flex flex-col lg:flex-row gap-2 lg:items-center lg:justify-between sticky top-16 z-20 bg-white/95 backdrop-blur-sm shadow-sm">
          <div className="relative flex-1 max-w-md">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search CBT papers by title, exam, or code..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-slate-500 mr-1">
              <Filter size={13} /> Filter:
            </span>
            {!examSlug && (
              <select
                aria-label="Filter by exam"
                value={selectedExamSlug}
                onChange={(e) => {
                  setSelectedExamSlug(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="all">All Exams</option>
                {exams.map((ex) => {
                  const n = allPublishedPapers.filter((paper) => paper.examSlug === ex.slug).length;
                  return (
                    <option key={ex.id} value={ex.slug}>
                      {ex.name} {n === 0 ? '(Papers jald)' : `(${n})`}
                    </option>
                  );
                })}
              </select>
            )}
            <select
              aria-label="Filter by year"
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
            >
              <option value="all">All Years</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by language"
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
            >
              <option value="all">All Languages</option>
              <option value="Bilingual">Bilingual (EN + HI)</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
            </select>
            <select aria-label="Filter by access" value={mobileAccess} onChange={(e) => { setMobileAccess(e.target.value as typeof mobileAccess); setPage(1); }} className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]">
              <option value="all">All Access</option>
              <option value="demo">Free Demo</option>
              <option value="pass">Premium</option>
              <option value="unlocked">Unlocked</option>
            </select>
            <select aria-label="Filter by paper type" value={contentFilter} onChange={(e) => { setContentFilter(e.target.value as typeof contentFilter); setPage(1); }} className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#1E1B4B]">
              <option value="all">All Paper Types</option>
              <option value="full">Full Paper</option>
              <option value="key-only">Key-Only Paper</option>
            </select>
          </div>
        </div>

        {/* Paper Grid or Helpful Empty State */}
        {!catalogReady ? (
          <div className="ow-card p-10 text-center max-w-2xl mx-auto" role="status" aria-live="polite">
            <div className="w-10 h-10 mx-auto mb-3.5 rounded-full border-4 border-slate-200 border-t-[#1E1B4B] animate-spin" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-slate-900">CBT papers load ho rahe hain…</h2>
            <p className="text-sm text-slate-600 mt-1.5">Ek second — poori library aa rahi hai.</p>
          </div>
        ) : pagedPapers.length === 0 ? (
          <div className="ow-card p-10 text-center max-w-2xl mx-auto">
            <Monitor className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="text-lg font-extrabold text-slate-900">
              {currentExam
                ? `${currentExam.name} CBT papers jald aa rahe hain`
                : 'No matching CBT papers found'}
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              {currentExam
                ? `Verified ${currentExam.name} CBT sets will appear here as soon as they are published. Meanwhile, try our SSC-style Demonstration CBT or practice with custom OMR sheets.`
                : 'Clear your filters to browse all published CBT papers, or explore Previous Year Papers.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedExamSlug('all');
                  setYearFilter('all');
                  setLanguageFilter('all');
                  if (examSlug) onNavigate('cbt');
                }}
                className="ow-btn-primary px-4 py-2.5 text-xs sm:text-sm"
              >
                Browse All Published CBT Tests
              </button>
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => onNavigate(`pyq?q=${encodeURIComponent(search.trim())}`)}
                  className="ow-btn-primary px-4 py-2.5 text-xs sm:text-sm"
                >
                  PYQ Library me dhundo
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="ow-btn-secondary px-4 py-2.5 text-xs sm:text-sm"
              >
                Open Digital OMR Practice
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pagedPapers.map((paper) => {
              const isDemo = paper.isDemonstration || paper.paperType === 'demonstration' || /demonstration|sample/i.test(`${paper.slug} ${paper.title}`);
              const access = resolvePaperAccessBadge(
                paper as unknown as Record<string, any>,
                demoIds,
                activePassPlan
              );
              return (
                <article
                  key={paper.id}
                  className="ow-card-interactive p-4 sm:p-6 flex flex-col justify-between"
                >
                  <div className="space-y-2.5 sm:space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E1B4B] inline-flex items-center gap-1.5">
                        <span>{paper.examName}</span>
                        <span aria-hidden="true">•</span>
                        <span>{paper.year}</span>
                      </span>
                      {access.locked && passChecking ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300 text-[10px] font-extrabold uppercase">
                          Access check ho raha hai…
                        </span>
                      ) : access.locked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 text-[10px] font-extrabold uppercase">
                          <Lock size={11} />
                          {access.badgeLabel}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold uppercase">
                          {access.badgeLabel}
                        </span>
                      )}
                    </div>

                    {isDemo ? (
                      <div className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                        Sample Mock Test
                      </div>
                    ) : paper.paperType === 'mock' ? (
                      <div className="px-2.5 py-1 rounded-lg bg-indigo-50/90 border border-indigo-200 text-[#1E1B4B] text-[11px] font-bold">
                        {paper.totalQuestions < 50
                          ? 'Mini Mock Test — Not an Official PYQ'
                          : 'Original Practice Mock — Not an Official PYQ'}
                      </div>
                    ) : (
                      <div className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold">
                        Genuine PYQ Paper • Official Source
                      </div>
                    )}

                    <div>
                      <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                        {paper.title}
                      </h2>
                      {paper.hindiTitle && (
                        <p className="text-xs text-slate-500 mt-1">{paper.hindiTitle}</p>
                      )}
                      <PaperContentTypeBadge paper={paper} className="mt-2" />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs ow-tabular">
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-semibold">Questions</div>
                        <div className="font-extrabold text-slate-900">{paper.totalQuestions}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-semibold">Marks</div>
                        <div className="font-extrabold text-slate-900">{paper.totalMarks}</div>
                      </div>
                      <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500 font-semibold">Duration</div>
                        <div className="font-extrabold text-slate-900">{paper.durationMinutes}m</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Languages size={13} className="text-[#1E1B4B]" /> {paper.language}
                      </span>
                      {Array.isArray(paper.sections) && paper.sections.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Layers size={13} className="text-[#1E1B4B]" />
                          <span>{`${paper.sections.length} Sections`}</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 ow-tabular">
                        <CheckCircle2 size={13} className="text-[#15803D]" />
                        <span>{`+${paper.marksPerCorrect} / ${Math.abs(paper.negativeMarks) !== 0 ? `-${Math.abs(paper.negativeMarks)}` : '0'}`}</span>
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}`)}
                      className="flex-1 ow-btn-secondary px-3 py-2 text-xs"
                    >
                      Paper Details
                    </button>
                    {access.locked && passChecking ? (
                      <button
                        type="button"
                        disabled
                        className="flex-1 ow-btn-secondary px-3 py-2 text-xs opacity-70 cursor-wait"
                      >
                        Access check ho raha hai…
                      </button>
                    ) : access.locked ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('test-pass')}
                        className="flex-1 ow-btn-primary px-3 py-2 text-xs"
                      >
                        <Lock size={13} /> Unlock with Test Pass
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}/attempt`)}
                        className="flex-1 ow-btn-primary px-3 py-2 text-xs"
                      >
                        {access.unlockedByPass ? 'Start Practice' : 'Start Free Demo CBT'} <ArrowRight size={13} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className={`w-9 h-9 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  n === safePage
                    ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        )}

        {/* Quick Exam Hub Links & OMR Switch */}
        <section className="ow-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
            <h2 className="text-sm font-extrabold text-slate-900">Explore CBT Exam Hubs</h2>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="ow-btn-secondary px-3.5 py-2 text-xs min-h-[40px]"
            >
              <BookOpen size={14} />
              Previous Year Papers
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {['ssc-cgl', 'ssc-chsl', 'rrb-ntpc', 'ibps-po', 'sbi-po', 'ctet'].map((slug) => {
              const ex = exams.find((e) => e.slug === slug);
              if (!ex) return null;
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => onNavigate(`cbt/${slug}`)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 text-xs font-semibold text-slate-700 hover:text-[#1E1B4B] transition cursor-pointer"
                >
                  {`${ex.name} CBT`}
                </button>
              );
            })}
          </div>
        </section>

        {/* Collapsed Academic Integrity Notice (Moved below paper list) */}
        <details className="rounded-xl bg-amber-50/90 border border-amber-200/90 text-xs sm:text-sm text-amber-950 overflow-hidden">
          <summary className="px-4 py-3 font-bold cursor-pointer select-none flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Academic Integrity &amp; Independent Platform Notice</span>
            </span>
            <span className="text-[11px] font-semibold text-amber-800">Expand</span>
          </summary>
          <div className="px-4 pb-3.5 pt-1 border-t border-amber-200/80">
            OMRWallah is an independent educational platform not affiliated with CBSE, NTA, SSC,
            UPSC, IBPS, RRB, or any government body. Original practice mocks and demonstration sets
            are clearly distinguished from official previous year papers. Every exam includes 1
            free demo CBT test after free registration (no payment); full access to all CBT papers is available
            via Test Pass.{' '}
            <button
              type="button"
              onClick={() => onNavigate('copyright-policy')}
              className="underline font-bold text-[#1E1B4B] hover:text-[#C2410C] cursor-pointer"
            >
              Copyright &amp; Content Removal Policy
            </button>
            .
          </div>
        </details>
      </div>
    </div>
    </>
  );
};
