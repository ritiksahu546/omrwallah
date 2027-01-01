import { isTestPassOfferActive, testPassPriceLabel } from '../../lib/testPassOffer';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  Info,
  FolderUp,
  Languages,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { listExams } from '../../services/adminDataService';
import { listPublishedPYQPapers } from '../../services/pyqDataService';
import { listPublishedCBTPapers } from '../../services/cbtDataService';
import { hasLoadedPublicCatalog, subscribeToCMSUpdates } from '../../services/cmsFirestoreService';
import { PYQPaperRecord } from '../../types/pyq';
import { trackOMREvent } from '../../utils/analytics';
import { isAndroidApp } from '../../utils/appContext';
import {
  ClientPaperAccessResult,
  resolvePaperAccessBadge,
  selectFreeDemoPaperIdsClient,
} from '../../utils/testPassAccess';
import { useActiveTestPassPlanState } from '../../hooks/useActiveTestPassPlan';
import { PaperContentTypeBadge, paperContentType } from '../../components/common/PaperContentTypeBadge';
import { findSiblingCbtPaper } from '../../utils/siblingPaper';
import { sortPapersForHub } from '../../utils/paperHubOrder';
import { canonicalExamSlug, paperCountsByExamSlug, visibleExamsForPaperCounts } from '../../utils/examSlugAlias';
import { BookmarkButton } from '../../components/common/BookmarkButton';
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

interface PYQLibraryPageProps {
  examSlug?: string;
  initialSearchQuery?: string;
  onNavigate: (route: string) => void;
}

const ITEMS_PER_PAGE = 9;

export const PYQLibraryPage: React.FC<PYQLibraryPageProps> = ({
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
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [page, setPage] = useState<number>(1);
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

  // Strictly read ONLY published papers resolved to immutable snapshots
  const allPublishedGlobalPYQ = useMemo(() => listPublishedPYQPapers(), [cmsVersion]);
  const allPublishedGlobalCBT = useMemo(() => listPublishedCBTPapers(), [cmsVersion]);
  const paperCounts = useMemo(
    () => paperCountsByExamSlug([...allPublishedGlobalPYQ, ...allPublishedGlobalCBT]),
    [allPublishedGlobalPYQ, allPublishedGlobalCBT]
  );
  // MP TET Varg 3 papers 'mp-tet' par hain — khali duplicate row chhupao.
  const exams = useMemo(
    () => visibleExamsForPaperCounts(listExams().filter((e) => e.status === 'published'), paperCounts),
    [cmsVersion, paperCounts]
  );
  const canonicalSlug = examSlug ? canonicalExamSlug(examSlug, paperCounts) : undefined;
  const activeExam = useMemo(
    () => (canonicalSlug ? exams.find((e) => e.slug === canonicalSlug) || null : null),
    [exams, canonicalSlug]
  );
  const demoIds = useMemo(
    () => selectFreeDemoPaperIdsClient([...allPublishedGlobalPYQ, ...allPublishedGlobalCBT]),
    [allPublishedGlobalPYQ, allPublishedGlobalCBT]
  );
  const allPublished = useMemo(
    () => listPublishedPYQPapers(canonicalSlug ? { examSlug: canonicalSlug } : undefined),
    [canonicalSlug, cmsVersion]
  );

  const availableYears = useMemo(() => {
    const years = Array.from(new Set<number>(allPublished.map((p) => p.year))).sort((a, b) => b - a);
    return years;
  }, [allPublished]);

  const effectiveExamFilter = canonicalSlug || canonicalExamSlug(selectedExamSlug, paperCounts);

  const filteredPapers = useMemo(() => {
    return sortPapersForHub(allPublished.filter((p) => {
      if (effectiveExamFilter !== 'all' && p.examSlug !== effectiveExamFilter) return false;
      if (selectedYear !== 'all' && String(p.year) !== selectedYear) return false;
      if (selectedLanguage !== 'All' && p.language !== selectedLanguage) return false;
      if (contentFilter !== 'all' && paperContentType(p) !== contentFilter) return false;
      if (mobileAccess !== 'all') {
        const access = resolvePaperAccessBadge(p as unknown as Record<string, any>, demoIds, activePassPlan);
        if (mobileAccess === 'demo' && !access.isFreeDemo) return false;
        if (mobileAccess === 'pass' && !access.locked) return false;
        if (mobileAccess === 'unlocked' && (access.locked || access.isFreeDemo)) return false;
      }
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.trim().toLowerCase();
        const hay = [
          p.title,
          p.hindiTitle,
          p.englishTitle,
          p.examName,
          p.examSlug,
          p.paperCode,
          String(p.year),
          p.shift,
          ...(p.tags || []),
          ...(p.sections || []).flatMap((s) => [s.name, s.subject]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        const squash = (s: string) => s.toLowerCase().replace(/[\s\-_]+/g, '');
        if (!(hay.includes(q) || squash(hay).includes(squash(q)))) return false;
      }
      return true;
    }), demoIds);
  }, [allPublished, effectiveExamFilter, selectedYear, selectedLanguage, debouncedSearch, demoIds, contentFilter, mobileAccess, activePassPlan]);

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedPapers = filteredPapers.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const mobileExamRows = useMemo(() => {
    const counts = new Map<string, number>();
    allPublishedGlobalPYQ.forEach((paper) => counts.set(paper.examSlug, (counts.get(paper.examSlug) || 0) + 1));
    const cbtCounts = new Map<string, number>();
    allPublishedGlobalCBT.forEach((paper) => cbtCounts.set(paper.examSlug, (cbtCounts.get(paper.examSlug) || 0) + 1));
    const query = mobileExamSearch.trim().toLowerCase();
    return exams
      .map((exam) => ({
        exam,
        count: counts.get(exam.slug) || 0,
        cbtCount: cbtCounts.get(exam.slug) || 0,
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
  }, [allPublishedGlobalPYQ, allPublishedGlobalCBT, exams, mobileCategory, mobileExamSearch]);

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
  const mobileTotalPages = Math.max(1, Math.ceil(mobileHubPapers.length / ITEMS_PER_PAGE));
  const mobileSafePage = Math.min(page, mobileTotalPages);
  const mobilePaginatedPapers = mobileHubPapers.slice(
    (mobileSafePage - 1) * ITEMS_PER_PAGE,
    mobileSafePage * ITEMS_PER_PAGE
  );

  const handleFilterChange = (updater: () => void) => {
    updater();
    setPage(1);
  };

  return (
    <>
      <MobilePrototypePage
        routeLabel={activeExam ? `/pyq/${activeExam.slug}` : '/pyq'}
        title={activeExam ? `${activeExam.name} PYQ` : 'PYQ Library'}
        description={
          activeExam
            ? 'Year ya shift khojo.'
            : 'Exam chuno, paper practice karo.'
        }
        onBack={() => onNavigate(activeExam ? 'pyq' : 'home')}
      >
        {!activeExam ? (
          <div className="space-y-4">
            <MobileSearchInput
              value={mobileExamSearch}
              onChange={setMobileExamSearch}
              placeholder="Search exams..."
              label="Search exams"
            />
            <div className="flex flex-wrap gap-2.5">
              <MobileChip active={mobileCategory === 'all'} onClick={() => setMobileCategory('all')}>All</MobileChip>
              <MobileChip active={mobileCategory === 'teaching'} onClick={() => setMobileCategory('teaching')}>Teaching</MobileChip>
              <MobileChip active={mobileCategory === 'government'} onClick={() => setMobileCategory('government')}>Government</MobileChip>
            </div>
            <MobileInfoStrip>
              1 OMR demo free · baki Test Pass se
            </MobileInfoStrip>
            <div className="space-y-3">
              {mobileExamRows.map(({ exam, count, cbtCount, category }) => (
                <MobileListRow
                  key={exam.id}
                  icon={<BookOpen className="h-5 w-5" />}
                  title={exam.name}
                  subtitle={
                    count === 0 && cbtCount > 0
                      ? `${category} · CBT me ${cbtCount} papers`
                      : count === 0
                        ? `${category} · Papers jald`
                        : `${count} OMR papers · ${category}`
                  }
                  onClick={() =>
                    onNavigate(count === 0 && cbtCount > 0 ? `cbt/${exam.slug}` : `pyq/${exam.slug}`)
                  }
                />
              ))}
              {mobileExamRows.length === 0 && (
                <MobileInfoStrip>Is search se koi exam nahi mila.</MobileInfoStrip>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <MobileSearchInput
              value={search}
              onChange={(value) => handleFilterChange(() => setSearch(value))}
              placeholder="Search papers or shifts..."
              label="Search papers or shifts"
            />
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Year</span>
                <select
                  aria-label="Filter by year"
                  value={selectedYear}
                  onChange={(event) => handleFilterChange(() => setSelectedYear(event.target.value))}
                  className="h-[52px] w-full rounded-[10px] border border-[#e3e8f1] bg-[#f4f6fa] px-3.5 text-[15px] font-semibold text-[#1a2436] outline-none focus:border-[#1f5fe0]"
                >
                  <option value="all">All years</option>
                  {availableYears.map((year) => (
                    <option key={year} value={String(year)}>{year}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#1a2436]">Access</span>
                <select
                  aria-label="Filter by access"
                  value={mobileAccess}
                  onChange={(event) => {
                    setMobileAccess(event.target.value as typeof mobileAccess);
                    setPage(1);
                  }}
                  className="h-[52px] w-full rounded-[10px] border border-[#e3e8f1] bg-[#f4f6fa] px-3.5 text-[15px] font-semibold text-[#1a2436] outline-none focus:border-[#1f5fe0]"
                >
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
              {catalogReady
                ? `${allPublished.length} live paper${allPublished.length === 1 ? '' : 's'} · 1 OMR demo free`
                : 'Papers load ho rahe hain…'}
            </MobileInfoStrip>
            <div className="space-y-3">
              {mobilePaginatedPapers.map((paper) => {
                const access = resolvePaperAccessBadge(
                  paper as unknown as Record<string, any>,
                  demoIds,
                  activePassPlan
                );
                const contentLabel =
                  paperContentType(paper) === 'key-only'
                    ? 'Answer key + OMR sheet'
                    : 'Question paper + answer key';
                return (
                  <article key={paper.id} className="rounded-[15px] border border-[#dfe6ef] bg-white p-[17px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="min-w-0 text-[15px] font-bold leading-snug text-[#1a2436]">{paper.title}</h2>
                      {access.locked && passChecking ? (
                        <MobileBadge>Checking</MobileBadge>
                      ) : access.isFreeDemo ? (
                        <MobileBadge tone="free">Free demo</MobileBadge>
                      ) : access.locked ? (
                        <MobileBadge tone="pass">Pass</MobileBadge>
                      ) : (
                        <MobileBadge tone="free">Unlocked</MobileBadge>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[12.5px] font-medium leading-snug text-[#5d6b82]">
                      {contentLabel} • {paper.totalQuestions} Qs • {paper.durationMinutes} min • {paper.year} • {paper.language}
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      {access.locked ? (
                        <>
                          <button type="button" onClick={() => onNavigate(`pyq/${paper.examSlug}/${paper.slug}`)} className={mobileSecondaryButtonClass}>View details</button>
                          <button type="button" onClick={() => onNavigate('test-pass')} className={mobilePrimaryButtonClass}>View Pass</button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => onNavigate(`pyq/${paper.examSlug}/${paper.slug}`)} className={mobilePrimaryButtonClass}>View details</button>
                          <BookmarkButton
                            itemType="pyq"
                            itemId={paper.id}
                            examSlug={paper.examSlug}
                            examName={paper.examName}
                            slug={paper.slug}
                            title={paper.title}
                            route={`pyq/${paper.examSlug}/${paper.slug}`}
                            attemptRoute={`pyq/${paper.examSlug}/${paper.slug}/practice`}
                            questionCount={paper.totalQuestions}
                            durationMinutes={paper.durationMinutes}
                            language={paper.language}
                            isDemonstration={paper.isDemonstration || paper.paperType === 'demonstration'}
                            variant="prototype"
                            label="Save"
                            savedLabel="Saved"
                            className="w-full"
                          />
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
                  <p className="text-[15px] font-bold text-[#1a2436]">{activeExam && allPublishedGlobalPYQ.every((paper) => paper.examSlug !== activeExam.slug) ? `${activeExam.name} papers jald aa rahe hain` : 'No matching papers'}</p>
                  <p className="mt-1 text-[13px] font-medium text-[#5d6b82]">{activeExam && allPublishedGlobalPYQ.every((paper) => paper.examSlug !== activeExam.slug) ? 'Is exam ke verified papers abhi live nahi hain. Tab tak apna PDF upload karke practice karo.' : 'Search ya filter badalkar dekho, ya apna PDF upload karke practice karo.'}</p>
                  <button type="button" onClick={() => onNavigate('pyq/local-practice')} className={`${mobilePrimaryButtonClass} mt-4 w-full`}>Upload Your PDF</button>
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
    <div className="hidden min-h-screen bg-[#f3f6fb] px-7 pb-[34px] pt-[25px] text-[#15233e] md:block">
      <div className="mx-auto w-full max-w-[1320px]">
        <nav aria-label="Breadcrumb" className="mb-[18px] flex items-center gap-2 text-[12px] text-[#79879b]">
          <button type="button" onClick={() => onNavigate('home')} className="cursor-pointer font-semibold text-[#5876bb] hover:underline">Home</button>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          {activeExam ? (
            <>
              <button type="button" onClick={() => onNavigate('pyq')} className="cursor-pointer font-semibold text-[#5876bb] hover:underline">Previous Year Papers</button>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
              <span aria-current="page">{activeExam.name}</span>
            </>
          ) : <span aria-current="page">Previous Year Papers</span>}
        </nav>
        <header className="mb-5 flex items-end justify-between gap-4">
          <div>
            <span className="mb-[7px] block text-[12px] font-[650] uppercase tracking-[0.04em] text-[#3570d8]">Free OMR demo available</span>
            <h1 className="mb-[7px] text-[31px] font-bold leading-[1.15] tracking-[-1.1px] text-[#15233e]">{activeExam ? `${activeExam.name} Previous Year Papers` : 'Previous Year Papers'}</h1>
            <p className="max-w-[780px] text-[14px] leading-[1.5] text-[#66758c]">{activeExam ? `Browse ${activeExam.name} previous papers and OMR practice. Filter by year or paper type.` : 'Browse exam-wise previous papers and OMR practice. Filter by exam, year or paper type.'}</p>
          </div>
          <button type="button" onClick={() => onNavigate('cbt')} className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">CBT Library<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </header>
        <section aria-label="Search and filter previous year papers" className="mb-4 rounded-[15px] border border-[#dfe6ef] bg-white p-[14px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
          <div className="flex items-center gap-2">
            <label className="flex min-h-[42px] min-w-[220px] flex-1 items-center gap-[9px] rounded-[10px] border border-[#dfe6ef] bg-[#f8fafd] px-3 focus-within:border-[#90b0fa] focus-within:shadow-[0_0_0_2px_#e6efff]">
              <Search className="h-5 w-5 shrink-0 text-[#7b8aa1]" aria-hidden="true" />
              <input type="text" value={search} onChange={(e) => handleFilterChange(() => setSearch(e.target.value))} placeholder="Search by exam, title or year" aria-label="Search papers" className="h-[40px] w-full min-w-[70px] bg-transparent text-[14px] text-[#15233e] outline-none placeholder:text-[#66758c]" />
              {search && <button type="button" onClick={() => handleFilterChange(() => setSearch(''))} className="shrink-0 text-[12px] font-bold text-[#235ee8]">Clear</button>}
            </label>
            {!examSlug && (
              <select aria-label="Filter by exam" value={selectedExamSlug} onChange={(e) => handleFilterChange(() => setSelectedExamSlug(e.target.value))} className="min-h-[42px] min-w-[150px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
                <option value="all">All exams</option>
                {exams.map((ex) => { const n = allPublishedGlobalPYQ.filter((paper) => paper.examSlug === ex.slug).length; return <option key={ex.id} value={ex.slug}>{ex.name}{n === 0 ? ' (Papers jald)' : ` (${n})`}</option>; })}
              </select>
            )}
            <select aria-label="Filter by year" value={selectedYear} onChange={(e) => handleFilterChange(() => setSelectedYear(e.target.value))} className="min-h-[42px] min-w-[120px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All years</option>
              {availableYears.map((yr) => <option key={yr} value={String(yr)}>{yr}</option>)}
            </select>
            <select aria-label="Filter by access" value={mobileAccess} onChange={(e) => handleFilterChange(() => setMobileAccess(e.target.value as typeof mobileAccess))} className="min-h-[42px] min-w-[130px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All access</option><option value="demo">Free demo</option><option value="pass">Test pass</option><option value="unlocked">Unlocked</option>
            </select>
            <select aria-label="Filter by paper type" value={contentFilter} onChange={(e) => handleFilterChange(() => setContentFilter(e.target.value as typeof contentFilter))} className="min-h-[42px] min-w-[160px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All paper types</option><option value="full">Full Paper</option><option value="key-only">Key-Only Paper</option>
            </select>
            <select aria-label="Filter by language" value={selectedLanguage} onChange={(e) => handleFilterChange(() => setSelectedLanguage(e.target.value))} className="min-h-[42px] min-w-[140px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="All">All languages</option><option value="Bilingual">Bilingual (EN + HI)</option><option value="English">English</option><option value="Hindi">Hindi</option>
            </select>
          </div>
        </section>
        <div className="mb-[15px] flex items-center gap-[10px] rounded-[11px] border border-[#efdfaf] bg-[#fff9ed] px-[15px] py-[13px] text-[13px] text-[#7d5623]">
          <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[#7d5623]"><strong className="text-[#6d451b]">Try before buying.</strong> Explore a free demo; paid access starts at {testPassPriceLabel('teaching')} for six months.{isTestPassOfferActive() ? ' New Year Offer 1–3 Jan (regular ₹149).' : ''}</p>
          <a href="/test-pass" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && e.button === 0) { e.preventDefault(); trackOMREvent('pyq_bundle_cta_clicked', { source_page: 'pyq', section_name: 'library_strip_test_pass' }); onNavigate('test-pass'); } }} className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-[9px] border border-[#dfe6ef] bg-white px-[10px] py-[6px] text-[12px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]">View Test Pass</a>
        </div>
        {/* Results Count */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#66758c]">
          {catalogReady ? (
            <span>
              Showing {filteredPapers.length} previous year paper{filteredPapers.length === 1 ? '' : 's'} · page {safePage} of {totalPages}
            </span>
          ) : (
            <span className="font-semibold text-slate-500">Papers load ho rahe hain…</span>
          )}
          {activeExam && (
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="cursor-pointer font-bold text-[#235ee8] hover:underline"
            >
              View all exams
            </button>
          )}
        </div>

        {/* Paper Cards Grid OR Helpful Empty State */}
        {!catalogReady ? (
          <section className="rounded-[15px] border border-[#dfe6ef] bg-white p-[42px] text-center shadow-[0_2px_8px_rgba(25,45,80,0.045)]" role="status" aria-live="polite">
            <div className="w-10 h-10 mx-auto mb-3.5 rounded-full border-4 border-slate-200 border-t-[#1E1B4B] animate-spin" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-slate-900">Papers load ho rahe hain…</h2>
            <p className="text-sm text-slate-600 mt-2">Ek second — poori library aa rahi hai.</p>
          </section>
        ) : paginatedPapers.length === 0 ? (
          <section className="rounded-[15px] border border-[#dfe6ef] bg-white p-[42px] text-center shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center mx-auto mb-3.5">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {search.trim()
                ? `No Published Papers Matched "${search.trim()}"`
                : activeExam
                ? `${activeExam.name} papers jald aa rahe hain`
                : selectedExamSlug !== 'all'
                ? `${exams.find((ex) => ex.slug === selectedExamSlug)?.name || 'Is exam'} papers jald aa rahe hain`
                : 'No Matching Published Papers Found'}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {search.trim()
                ? 'Try a different exam name, year, or paper code, clear your search filter, or practice immediately with your own question paper PDF in private local mode.'
                : 'OMRWallah never fabricates official previous year papers or answer keys. Official question papers are added only after authorization and answer-key verification. Meanwhile, you can immediately practice with your own downloaded PDF in private local mode.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                    onNavigate(examSlug ? `pyq/${examSlug}` : 'pyq');
                  }}
                  className="px-4 py-2.5 ow-btn-secondary text-sm"
                >
                  Clear Search Filter
                </button>
              )}
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => onNavigate(`cbt?q=${encodeURIComponent(search.trim())}`)}
                  className="px-4 py-2.5 ow-btn-primary text-sm"
                >
                  CBT Library me dhundo
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('pyq/local-practice')}
                className="px-4 py-2.5 ow-btn-primary text-sm"
              >
                <FolderUp className="w-4 h-4" />
                Practice Your Own Paper
              </button>
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="px-4 py-2.5 ow-btn-secondary text-sm"
              >
                Browse Printable OMR Templates
              </button>
            </div>
          </section>
        ) : (
          <section aria-label="Previous year papers" className="grid grid-cols-3 gap-[14px]">
            {paginatedPapers.map((paper) => (
              <PaperCard
                key={paper.id}
                paper={paper}
                access={resolvePaperAccessBadge(paper as unknown as Record<string, any>, demoIds, activePassPlan)}
                passChecking={passChecking}
                hasSiblingText={Boolean(
                  paperContentType(paper) === 'key-only' &&
                    findSiblingCbtPaper(
                      paper,
                      allPublishedGlobalCBT.filter(
                        (c) => paperContentType(c) === 'full'
                      )
                    )
                )}
                onNavigate={onNavigate}
              />
            ))}
          </section>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav aria-label="PYQ paper pages" className="mt-5 flex items-center justify-center gap-[7px]">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-[8px] border border-[#dfe6ef] bg-white px-3 py-[7px] text-[13px] font-semibold text-[#516078] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <span className="px-2.5 text-[13px] font-semibold tabular-nums text-[#66758c]">
              {`Page ${safePage} of ${totalPages}`}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-[8px] border border-[#dfe6ef] bg-white px-3 py-[7px] text-[13px] font-semibold text-[#516078] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </nav>
        )}

        {/* Exam Pattern Strip when viewing a specific exam hub */}
          {activeExam && (
            <div className="mt-7 grid grid-cols-4 gap-[14px] text-[12px]">
              <div className="rounded-[15px] border border-[#dfe6ef] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                <div className="text-slate-500">Standard Duration</div>
                <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
                  {activeExam.defaultDurationMinutes} min
                </div>
              </div>
              <div className="rounded-[15px] border border-[#dfe6ef] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                <div className="text-slate-500">Supported Modes</div>
                <div className="font-bold text-slate-900 mt-0.5 uppercase">
                  {(Array.isArray(activeExam.supportedModes) ? activeExam.supportedModes : ['pyq', 'omr']).join(' / ')}
                </div>
              </div>
              <div className="rounded-[15px] border border-[#dfe6ef] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                <div className="text-slate-500">Published Papers Here</div>
                <div className="font-bold text-[#1E1B4B] tabular-nums mt-0.5">
                  {catalogReady
                    ? `${allPublished.length} Paper${allPublished.length === 1 ? '' : 's'}`
                    : 'Load ho raha hai…'}
                </div>
              </div>
              <div className="rounded-[15px] border border-[#dfe6ef] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                <div className="text-slate-500">Access</div>
                <div className="font-bold text-[#1E1B4B] mt-0.5">
                  {catalogReady && allPublished.length === 0
                    ? 'Papers jald aa rahe hain'
                    : '1 Free Demo • Rest Test Pass'}
                </div>
              </div>
            </div>
          )}

        {/* Own Local PDF CTA (Moved below paper list so first paper card stays above fold on mobile) */}
        <section className="mt-7 rounded-[15px] border border-emerald-200/90 bg-emerald-50/75 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0 shadow-xs">
                <FolderUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">
                  Apna Question Paper PDF Hai? Upload Karo, Online Exam Do
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Apne device se koi bhi question PDF screen par khol kar digital OMR bharo. 100% browser-local (koi upload nahi). Answer key optional hai — key dalne par score calculate hoga, bina key ke marked response aur time report save hogi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                trackOMREvent('local_practice_cta_clicked', { source: 'pyq_library' });
                onNavigate('pyq/local-practice');
              }}
              className="px-4 py-2.5 min-h-[44px] ow-btn-primary text-xs shrink-0 inline-flex items-center gap-1.5"
            >
              <span>Upload PDF &amp; Start Practice</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Exam Directory & Internal SEO Links */}
        <section className="ow-card mt-7 p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                Explore Exam Guides &amp; OMR Resources
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Jump directly to printable OMR templates, custom A4 OMR Creator, or exam-specific
                practice guides.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-[#1E1B4B] font-bold">
              <ShieldCheck className="w-4 h-4 text-[#C2410C]" />
              OMR Tools &amp; Local PDF Free
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {[
              { label: 'CTET PYQ Hub', route: 'pyq/ctet' },
              { label: 'CTET OMR Sheet', route: 'ctet-omr-sheet' },
              { label: 'REET OMR Sheet', route: 'reet-omr-sheet' },
              { label: 'UPTET OMR Sheet', route: 'uptet-omr-sheet' },
              { label: 'NEET 180Q OMR', route: 'neet-omr-sheet' },
              { label: 'SSC 100Q OMR', route: 'ssc-omr-sheet' },
              { label: 'OMR Templates PDF', route: 'templates' },
              { label: 'OMR Sheet Creator', route: 'creator' },
            ].map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="text-left px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/50 font-semibold text-slate-800 hover:text-[#1E1B4B] transition-colors flex items-center justify-between gap-1 cursor-pointer"
              >
                <span className="truncate">{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </section>

        {/* Collapsed Platform Disclaimer (Moved below paper list for faster discovery) */}
        <details className="mt-4 rounded-xl bg-slate-100/90 border border-slate-200 text-xs text-slate-600 overflow-hidden">
          <summary className="px-4 py-3 font-bold text-slate-800 cursor-pointer select-none flex items-center justify-between gap-2">
            <span>Independent Educational Platform &amp; Copyright Notice</span>
            <span className="text-[11px] font-semibold text-slate-500">Expand</span>
          </summary>
          <div className="px-4 pb-3.5 pt-1 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-slate-900">Independent Educational Platform:</strong> Not
              affiliated with CBSE, NTA, SSC, UPSC, or any exam authority. Third-party papers are
              published only with documented authorization or as official-source reference links.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('copyright-policy')}
              className="text-[#1E1B4B] font-bold hover:text-[#C2410C] hover:underline shrink-0 cursor-pointer"
            >
              Copyright &amp; Content Removal Policy →
            </button>
          </div>
        </details>
      </div>
    </div>
    </>
  );
};

const PaperCard: React.FC<{
  paper: PYQPaperRecord;
  access: ClientPaperAccessResult;
  passChecking?: boolean;
  hasSiblingText?: boolean;
  onNavigate: (route: string) => void;
}> = ({ paper, access, passChecking = false, hasSiblingText = false, onNavigate }) => {
  const accessPending = access.locked && passChecking;
  const isDemo = paper.isDemonstration || paper.paperType === 'demonstration' || /demonstration|sample/i.test(`${paper.slug} ${paper.title}`);
  const isMock = !isDemo && paper.paperType === 'mock';
  const isOfficialLinkOnly =
    paper.pdfSourceType === 'none' || paper.redistributionPermission === 'official_link_only';
  const detailRoute = `pyq/${paper.examSlug}/${paper.slug}`;
  const practiceRoute = `pyq/${paper.examSlug}/${paper.slug}/practice`;

  const typeLabel = isDemo
    ? 'Practice Sample'
    : isMock
      ? paper.totalQuestions < 50
        ? 'Mini Mock Test — Not an Official PYQ'
        : 'Original Practice Mock — Not an Official PYQ'
      : isOfficialLinkOnly
        ? 'Genuine PYQ Reference • Official Source Link Only'
        : paperContentType(paper) === 'key-only'
          ? 'Key-Only Paper'
          : 'Question Paper + Answer Key';

  return (
    <article className="flex h-full min-h-[294px] flex-col gap-3 rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
      <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#f1f4f8] px-2 py-1 text-[11px] font-bold text-[#53647c]">{paper.examName} · {paper.year}</span>
        {accessPending ? (
          <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#f1f4f8] px-2.5 py-1 text-[11px] font-bold text-[#53647c]">CHECKING</span>
        ) : access.locked ? (
          <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#fff2dd] px-2.5 py-1 text-[11px] font-bold text-[#935c17]">TEST PASS</span>
        ) : (
          <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#e6f5ed] px-2.5 py-1 text-[11px] font-bold text-[#187448]">{access.isFreeDemo ? 'FREE DEMO' : 'UNLOCKED'}</span>
        )}
      </div>
      <div>
        <h2 className="line-clamp-2 min-h-[48px] text-[18px] font-bold leading-[1.35] text-[#15233e]">
          <button type="button" onClick={() => onNavigate(detailRoute)} className="cursor-pointer text-left transition-colors hover:text-[#235ee8]">{paper.title}</button>
        </h2>
        <p className="mt-1 line-clamp-1 min-h-[18px] text-[12px] text-[#66758c]">{paper.hindiTitle || '\u00a0'}</p>
      </div>
      <div className="flex items-center gap-[6px] text-[11px] font-[650] text-[#516789]">
        <FileText className="h-4 w-4" aria-hidden="true" />
        {typeLabel}
      </div>
      <PaperContentTypeBadge paper={paper} hasSiblingText={hasSiblingText} className="self-start" />
      <div className="grid grid-cols-3 gap-[5px] text-center">
        <div className="rounded-[8px] bg-[#f5f7fb] px-[6px] py-[9px] text-[11px] text-[#78879b]">Questions<strong className="block text-[14px] text-[#243650]">{paper.totalQuestions}</strong></div>
        <div className="rounded-[8px] bg-[#f5f7fb] px-[6px] py-[9px] text-[11px] text-[#78879b]">Marks<strong className="block text-[14px] text-[#243650]">{paper.totalMarks}</strong></div>
        <div className="rounded-[8px] bg-[#f5f7fb] px-[6px] py-[9px] text-[11px] text-[#78879b]">Duration<strong className="block text-[14px] text-[#243650]">{paper.durationMinutes}m</strong></div>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#66758c]">
        <span className="inline-flex items-center gap-1"><Languages className="h-4 w-4 text-[#516789]" aria-hidden="true" />{paper.language}</span>
        <span className="inline-flex items-center gap-1"><Calendar className="h-4 w-4 text-[#516789]" aria-hidden="true" />{paper.year}</span>
        <span>Marking +{paper.marksPerCorrect} / -{Math.abs(paper.negativeMarks)}</span>
      </p>
      <div className="mt-auto flex gap-2 pt-[5px]">
        <button type="button" onClick={() => onNavigate(detailRoute)} className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]">Details</button>
        {accessPending ? (
          <button type="button" disabled className="inline-flex min-h-[42px] flex-1 cursor-wait items-center justify-center whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#66758c] opacity-70">Checking…</button>
        ) : access.locked ? (
          <button type="button" disabled={isAndroidApp()} onClick={() => onNavigate('test-pass')} className="inline-flex min-h-[42px] flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe9ff] bg-[#edf3ff] px-[15px] py-[10px] text-[14px] font-[650] text-[#1647bf] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]"><Lock className="h-4 w-4" aria-hidden="true" />{isAndroidApp() ? 'App me uplabdh nahi' : 'Unlock with Pass'}</button>
        ) : (
          <button type="button" onClick={() => onNavigate(practiceRoute)} className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] text-[14px] font-[650] text-white transition hover:bg-[#1647bf]">{access.unlockedByPass ? 'Start Practice' : 'Try demo'}<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        )}
      </div>
    </article>
  );
};
