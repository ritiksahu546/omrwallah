import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Monitor,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  BookOpen,
  Languages,
  ChevronRight,
  Layers,
  Lock,
  FileText,
  Info,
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
import { sortPapersForHub } from '../../utils/paperHubOrder';
import { isAndroidApp } from '../../utils/appContext';
import { canonicalExamSlug, paperCountsByExamSlug, visibleExamsForPaperCounts } from '../../utils/examSlugAlias';
import { testPassPriceLabel } from '../../lib/testPassOffer';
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
                  <article key={paper.id} className="rounded-[15px] border border-[#dfe6ef] bg-white p-[17px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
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
    <div className="hidden min-h-screen bg-[#f3f6fb] px-7 pb-[34px] pt-[25px] text-[#15233e] md:block">
      <div className="mx-auto w-full max-w-[1320px]">
        <nav aria-label="Breadcrumb" className="mb-[18px] flex items-center gap-2 text-[12px] text-[#79879b]">
          <button type="button" onClick={() => onNavigate('home')} className="cursor-pointer font-semibold text-[#5876bb] hover:underline">Home</button>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          {currentExam ? (
            <>
              <button type="button" onClick={() => onNavigate('cbt')} className="cursor-pointer font-semibold text-[#5876bb] hover:underline">CBT Practice Tests</button>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
              <span aria-current="page">{currentExam.name}</span>
            </>
          ) : <span aria-current="page">CBT Practice Tests</span>}
        </nav>
        <header className="mb-5 flex items-end justify-between gap-4">
          <div>
            <span className="mb-[7px] block text-[12px] font-[650] uppercase tracking-[0.04em] text-[#3570d8]">Free CBT demo available</span>
            <h1 className="mb-[7px] text-[31px] font-bold leading-[1.15] tracking-[-1.1px] text-[#15233e]">{currentExam ? `${currentExam.name} CBT Practice Tests` : 'CBT Practice Tests'}</h1>
            <p className="max-w-[780px] text-[14px] leading-[1.5] text-[#66758c]">{currentExam ? (catalogReady && !allPublishedPapers.some((paper) => paper.examSlug === currentExam.slug) ? `${currentExam.name} ke CBT papers jald aa rahe hain. Tab tak dusre exams ke free demo CBT paper se practice karein.` : `Practice ${currentExam.name} computer-based exams with a timer, question palette and results.`) : 'Practice computer-based exams with a timer, question palette and results.'}</p>
          </div>
          <button type="button" onClick={() => onNavigate('pyq')} className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">OMR PYQ Library<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </header>
        <section aria-label="Search and filter CBT papers" className="mb-4 rounded-[15px] border border-[#dfe6ef] bg-white p-[14px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
          <div className="flex items-center gap-2">
            <label className="flex min-h-[42px] min-w-[220px] flex-1 items-center gap-[9px] rounded-[10px] border border-[#dfe6ef] bg-[#f8fafd] px-3 focus-within:border-[#90b0fa] focus-within:shadow-[0_0_0_2px_#e6efff]">
              <Search className="h-5 w-5 shrink-0 text-[#7b8aa1]" aria-hidden="true" />
              <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by exam, title or year" aria-label="Search papers" className="h-[40px] w-full min-w-[70px] bg-transparent text-[14px] text-[#15233e] outline-none placeholder:text-[#66758c]" />
              {search && <button type="button" onClick={() => { setSearch(''); setPage(1); }} className="shrink-0 text-[12px] font-bold text-[#235ee8]">Clear</button>}
            </label>
            {!examSlug && (
              <select aria-label="Filter by exam" value={selectedExamSlug} onChange={(e) => { setSelectedExamSlug(e.target.value); setPage(1); }} className="min-h-[42px] min-w-[150px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
                <option value="all">All exams</option>
                {exams.map((ex) => { const n = allPublishedPapers.filter((paper) => paper.examSlug === ex.slug).length; return <option key={ex.id} value={ex.slug}>{ex.name}{n === 0 ? ' (Papers jald)' : ` (${n})`}</option>; })}
              </select>
            )}
            <select aria-label="Filter by year" value={yearFilter} onChange={(e) => { setYearFilter(e.target.value); setPage(1); }} className="min-h-[42px] min-w-[120px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All years</option>
              {availableYears.map((year) => <option key={year} value={String(year)}>{year}</option>)}
            </select>
            <select aria-label="Filter by access" value={mobileAccess} onChange={(e) => { setMobileAccess(e.target.value as typeof mobileAccess); setPage(1); }} className="min-h-[42px] min-w-[130px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All access</option><option value="demo">Free demo</option><option value="pass">Test pass</option><option value="unlocked">Unlocked</option>
            </select>
            <select aria-label="Filter by paper type" value={contentFilter} onChange={(e) => { setContentFilter(e.target.value as typeof contentFilter); setPage(1); }} className="min-h-[42px] min-w-[160px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All paper types</option><option value="full">Full Paper</option><option value="key-only">Key-Only Paper</option>
            </select>
            <select aria-label="Filter by language" value={languageFilter} onChange={(e) => { setLanguageFilter(e.target.value); setPage(1); }} className="min-h-[42px] min-w-[140px] rounded-[9px] border border-[#dfe6ef] bg-white px-3 py-[11px] text-[13px] text-[#15233e] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#87b0ff]">
              <option value="all">All languages</option><option value="Bilingual">Bilingual (EN + HI)</option><option value="English">English</option><option value="Hindi">Hindi</option>
            </select>
          </div>
        </section>
        <div className="mb-[15px] flex items-center gap-[10px] rounded-[11px] border border-[#efdfaf] bg-[#fff9ed] px-[15px] py-[13px] text-[13px] text-[#7d5623]">
          <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[#7d5623]"><strong className="text-[#6d451b]">Try before buying.</strong> Explore a free demo; paid access starts at {testPassPriceLabel('teaching')} for six months.</p>
          <button type="button" onClick={() => onNavigate('test-pass')} className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-[9px] border border-[#dfe6ef] bg-white px-[10px] py-[6px] text-[12px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]">View Test Pass</button>
        </div>
        {/* Paper Grid or Helpful Empty State */}
        {!catalogReady ? (
          <section className="rounded-[15px] border border-[#dfe6ef] bg-white p-[42px] text-center shadow-[0_2px_8px_rgba(25,45,80,0.045)]" role="status" aria-live="polite">
            <div className="w-10 h-10 mx-auto mb-3.5 rounded-full border-4 border-slate-200 border-t-[#1E1B4B] animate-spin" aria-hidden="true" />
            <h2 className="text-lg font-extrabold text-slate-900">CBT papers load ho rahe hain…</h2>
            <p className="text-sm text-slate-600 mt-1.5">Ek second — poori library aa rahi hai.</p>
          </section>
        ) : pagedPapers.length === 0 ? (
          <section className="rounded-[15px] border border-[#dfe6ef] bg-white p-[42px] text-center shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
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
                  setMobileAccess('all');
                  setContentFilter('all');
                  setPage(1);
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
          </section>
        ) : (
          <>
            <p className="mb-3 text-[12px] text-[#66758c]" aria-live="polite">Showing {filteredPapers.length} CBT paper{filteredPapers.length === 1 ? '' : 's'} · page {safePage} of {totalPages}</p>
            <section aria-label="CBT practice papers" className="grid grid-cols-3 gap-[14px]">
              {pagedPapers.map((paper) => {
                const isDemo = paper.isDemonstration || paper.paperType === 'demonstration' || /demonstration|sample/i.test(`${paper.slug} ${paper.title}`);
                const access = resolvePaperAccessBadge(paper as unknown as Record<string, any>, demoIds, activePassPlan);
                const typeLabel = isDemo ? 'Practice Sample' : paper.paperType === 'mock' ? (paper.totalQuestions < 50 ? 'Mini Mock Test — Not an Official PYQ' : 'Original Practice Mock — Not an Official PYQ') : paperContentType(paper) === 'key-only' ? 'Key-Only Paper' : 'Question Paper + Answer Key';
                return (
                  <article key={paper.id} className="flex h-full min-h-[294px] flex-col gap-3 rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]">
                    <div className="flex min-h-[26px] flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#f1f4f8] px-2 py-1 text-[11px] font-bold text-[#53647c]">{paper.examName} · {paper.year}</span>
                      {access.locked && passChecking ? <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#f1f4f8] px-2.5 py-1 text-[11px] font-bold text-[#53647c]">CHECKING</span> : access.locked ? <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#fff2dd] px-2.5 py-1 text-[11px] font-bold text-[#935c17]">TEST PASS</span> : <span className="inline-flex min-h-[26px] items-center rounded-[6px] bg-[#e6f5ed] px-2.5 py-1 text-[11px] font-bold text-[#187448]">{access.isFreeDemo ? 'FREE DEMO' : 'UNLOCKED'}</span>}
                    </div>
                    <div>
                      <h2 className="line-clamp-2 min-h-[48px] text-[18px] font-bold leading-[1.35] text-[#15233e]">{paper.title}</h2>
                      <p className="mt-1 line-clamp-1 min-h-[18px] text-[12px] text-[#66758c]">{paper.hindiTitle || '\u00a0'}</p>
                    </div>
                    <div className="flex items-center gap-[6px] text-[11px] font-[650] text-[#516789]"><FileText className="h-4 w-4" aria-hidden="true" />{typeLabel}</div>
                    <div className="grid grid-cols-3 gap-[5px] text-center">
                      <div className="rounded-[8px] bg-[#f5f7fb] px-[6px] py-[9px] text-[11px] text-[#78879b]">Questions<strong className="block text-[14px] text-[#243650]">{paper.totalQuestions}</strong></div>
                      <div className="rounded-[8px] bg-[#f5f7fb] px-[6px] py-[9px] text-[11px] text-[#78879b]">Marks<strong className="block text-[14px] text-[#243650]">{paper.totalMarks}</strong></div>
                      <div className="rounded-[8px] bg-[#f5f7fb] px-[6px] py-[9px] text-[11px] text-[#78879b]">Duration<strong className="block text-[14px] text-[#243650]">{paper.durationMinutes}m</strong></div>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#66758c]">
                      <span className="inline-flex items-center gap-1"><Languages className="h-4 w-4 text-[#516789]" aria-hidden="true" />{paper.language}</span>
                      {Array.isArray(paper.sections) && paper.sections.length > 0 && <span className="inline-flex items-center gap-1"><Layers className="h-4 w-4 text-[#516789]" aria-hidden="true" />{paper.sections.length} Sections</span>}
                      <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-4 w-4 text-[#15803d]" aria-hidden="true" />+{paper.marksPerCorrect} / {Math.abs(paper.negativeMarks) !== 0 ? `-${Math.abs(paper.negativeMarks)}` : '0'}</span>
                    </p>
                    <div className="mt-auto flex gap-2 pt-[5px]">
                      <button type="button" onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}`)} className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#15233e] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]">Details</button>
                      {access.locked && passChecking ? (
                        <button type="button" disabled className="inline-flex min-h-[42px] flex-1 cursor-wait items-center justify-center whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] text-[14px] font-[650] text-[#66758c] opacity-70">Checking…</button>
                      ) : access.locked ? (
                        <button type="button" disabled={isAndroidApp()} onClick={() => onNavigate('test-pass')} className="inline-flex min-h-[42px] flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-70 items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe9ff] bg-[#edf3ff] px-[15px] py-[10px] text-[14px] font-[650] text-[#1647bf] transition hover:border-[#9eb8f4] hover:bg-[#f9fbff]"><Lock className="h-4 w-4" aria-hidden="true" />{isAndroidApp() ? 'App me uplabdh nahi' : 'Unlock with Pass'}</button>
                      ) : (
                        <button type="button" onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}/attempt`)} className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] text-[14px] font-[650] text-white transition hover:bg-[#1647bf]">{access.unlockedByPass ? 'Start Practice' : 'Try demo'}<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <nav aria-label="CBT paper pages" className="mt-5 flex items-center justify-center gap-[7px]">
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className={`min-h-[38px] min-w-[38px] cursor-pointer rounded-[8px] border px-3 py-[7px] text-[13px] font-semibold transition ${
                  n === safePage
                    ? 'border-[#235ee8] bg-[#235ee8] text-white'
                    : 'border-[#dfe6ef] bg-white text-[#516078] hover:border-[#9eb8f4] hover:bg-[#f9fbff]'
                }`}
              >
                {n}
              </button>
            ))}
          </nav>
        )}

        {/* Quick Exam Hub Links & OMR Switch */}
        <section className="ow-card mt-7 p-5 sm:p-6">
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
        <details className="mt-4 rounded-xl bg-amber-50/90 border border-amber-200/90 text-xs sm:text-sm text-amber-950 overflow-hidden">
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
