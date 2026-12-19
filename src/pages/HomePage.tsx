import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Monitor,
  PenTool,
  Play,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { listCategories, listExams } from '../services/adminDataService';
import { listPublishedPYQPapers } from '../services/pyqDataService';
import { listPublishedCBTPapers } from '../services/cbtDataService';
import { listPublishedMockTests } from '../services/mockTestService';
import { subscribeToCMSUpdates } from '../services/cmsFirestoreService';
import { TEMPLATES_DATA } from '../data/templates';
import { HOME_FAQS } from '../data/homeFaqs';
import { trackOMREvent } from '../utils/analytics';
import { ExamRecord } from '../types/admin';

const HomeBelowFoldDetails = lazy(() => import('../components/home/HomeBelowFoldDetails'));

interface HomePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate: (templateId: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const POPULAR_EXAM_PRIORITY_SLUGS = [
  'ctet',
  'ssc-cgl',
  'neet',
  'jee',
  'rrb-ntpc',
  'ssc-chsl',
  'upsc-cse',
  'ibps-po',
  'uptet',
  'reet',
  'kvs',
  'dsssb',
];

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onSelectTemplate,
  onOpenAuth,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [cmsVersion, setCmsVersion] = useState<number>(0);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  // Real catalog & library data only (zero fabricated counts, testimonials, or rankings)
  const categories = useMemo(
    () =>
      listCategories()
        .filter((c) => c.status === 'published')
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [cmsVersion]
  );

  const exams = useMemo(
    () =>
      listExams()
        .filter((e) => e.status === 'published')
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [cmsVersion]
  );

  const pyqPapers = useMemo(() => listPublishedPYQPapers(), [cmsVersion]);
  const cbtPapers = useMemo(() => listPublishedCBTPapers(), [cmsVersion]);
  const mockTests = useMemo(() => listPublishedMockTests(), [cmsVersion]);

  const examCountByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const exam of exams) {
      map[exam.categoryId] = (map[exam.categoryId] || 0) + 1;
    }
    return map;
  }, [exams]);

  const categoryNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of categories) {
      map[cat.id] = cat.name;
    }
    return map;
  }, [categories]);

  const navigateWithTracking = (route: string, sectionName: string) => {
    trackOMREvent('homepage_interaction', {
      section_name: sectionName,
      target_route: route,
    });
    onNavigate(route);
  };

  const getPrimaryRouteForExam = (exam: ExamRecord): string => {
    if (exam.supportedModes.includes('pyq') || exam.supportedModes.includes('omr')) {
      return `pyq/${exam.slug}`;
    }
    if (exam.supportedModes.includes('cbt')) {
      return `cbt/${exam.slug}`;
    }
    if (exam.supportedModes.includes('mock')) {
      return `mock-tests/${exam.slug}`;
    }
    return 'pyq';
  };

  // Live exam search over real configured exams
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return exams
      .filter((exam) => {
        const catName = (categoryNameById[exam.categoryId] || '').toLowerCase();
        return (
          exam.name.toLowerCase().includes(q) ||
          exam.shortName.toLowerCase().includes(q) ||
          exam.englishName.toLowerCase().includes(q) ||
          exam.hindiName.toLowerCase().includes(q) ||
          exam.slug.toLowerCase().includes(q) ||
          catName.includes(q) ||
          exam.subjects.some((s) => s.toLowerCase().includes(q))
        );
      })
      .slice(0, 8);
  }, [searchQuery, exams, categoryNameById]);

  // Popular exams list (filtered by selected category when active)
  const visibleExams = useMemo(() => {
    if (selectedCategoryId !== 'all') {
      return exams.filter((e) => e.categoryId === selectedCategoryId);
    }
    const prioritized: ExamRecord[] = [];
    for (const slug of POPULAR_EXAM_PRIORITY_SLUGS) {
      const found = exams.find((e) => e.slug === slug);
      if (found) prioritized.push(found);
    }
    for (const exam of exams) {
      if (prioritized.length >= 12) break;
      if (!prioritized.some((p) => p.id === exam.id)) {
        prioritized.push(exam);
      }
    }
    return prioritized;
  }, [exams, selectedCategoryId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      navigateWithTracking('pyq', 'hero_exam_search_empty');
      return;
    }
    const qParam = `?q=${encodeURIComponent(trimmed)}`;
    if (searchResults.length === 1) {
      navigateWithTracking(`${getPrimaryRouteForExam(searchResults[0])}${qParam}`, 'hero_exam_search');
    } else {
      navigateWithTracking(`pyq${qParam}`, 'hero_exam_search_query');
    }
  };

  return (
    <div className="bg-[#F8FAFC] text-slate-900 pb-20">
      {/* ================================================================== */}
      {/* 1. HERO SECTION (DEEP INDIGO / NAVY) + REAL EXAM SEARCH            */}
      {/* ================================================================== */}
      <section className="relative bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#172554] text-white border-b border-indigo-950/80 overflow-hidden">
        {/* Subtle architectural radial sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'radial-gradient(600px circle at 15% 20%, rgba(99, 102, 241, 0.28), transparent 60%), radial-gradient(480px circle at 85% 80%, rgba(234, 88, 12, 0.16), transparent 60%)',
          }}
        />

        <div className="relative ow-container py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left Column: Clear Hierarchy — Display Headline, One Supporting Line, Search, One Primary CTA */}
            <div className="lg:col-span-7 space-y-6">
              <div className="text-xs font-bold uppercase tracking-[0.12em] text-orange-300">
                Practice Today. Perform Better Tomorrow.
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[3.2rem] font-extrabold text-white tracking-tight leading-[1.1]">
                Free Online OMR Sheet Creator,{' '}
                <span className="text-orange-400">Templates &amp; Exam Practice</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
                Prepare for Indian competitive exams completely free — attempt Split-View{' '}
                <strong className="text-white font-semibold">OMR PYQ Papers</strong>, authentic bilingual{' '}
                <strong className="text-white font-semibold">CBT Tests</strong>, timed{' '}
                <strong className="text-white font-semibold">Mock Tests</strong>, and generate print-ready{' '}
                <strong className="text-white font-semibold">A4 OMR Sheets</strong> with instant PDF
                scorecards.
              </p>

              {/* Prominent Real Exam Search */}
              <div className="relative max-w-xl pt-1">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex items-center bg-white border border-white/20 focus-within:ring-2 focus-within:ring-orange-400 rounded-2xl p-1.5 shadow-lg shadow-slate-950/25 transition-all"
                >
                  <Search className="w-5 h-5 text-slate-400 ml-3 shrink-0" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search your exam (e.g., CTET, SSC CGL, NEET, JEE, RRB NTPC, UPSC)…"
                    aria-label="Search competitive exams on OMRWallah"
                    className="w-full px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear exam search"
                      className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs sm:text-sm font-bold shrink-0 transition-colors cursor-pointer"
                  >
                    Search
                  </button>
                </form>

                {/* Real Matching Exam Dropdown */}
                {searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 mt-2 bg-white text-slate-900 border border-slate-200 rounded-2xl shadow-2xl z-30 overflow-hidden">
                    {searchResults.length === 0 ? (
                      <div className="p-4 text-xs text-slate-600">
                        No configured exam matched &ldquo;{searchQuery.trim()}&rdquo;. Browse{' '}
                        <button
                          type="button"
                          onClick={() =>
                            navigateWithTracking(
                              `pyq?q=${encodeURIComponent(searchQuery.trim())}`,
                              'hero_search_empty_pyq'
                            )
                          }
                          className="font-bold text-[#C2410C] hover:underline cursor-pointer"
                        >
                          PYQ Library
                        </button>{' '}
                        or{' '}
                        <button
                          type="button"
                          onClick={() => navigateWithTracking('creator', 'hero_search_empty_creator')}
                          className="font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                        >
                          create a custom OMR sheet
                        </button>
                        .
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {searchResults.map((exam) => (
                          <li
                            key={exam.id}
                            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-indigo-50/50"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                navigateWithTracking(
                                  getPrimaryRouteForExam(exam),
                                  'hero_search_result'
                                )
                              }
                              className="text-left min-w-0 cursor-pointer"
                            >
                              <div className="text-sm font-bold text-slate-900 truncate">
                                {exam.name}{' '}
                                {exam.hindiName && (
                                  <span className="text-slate-500 font-normal">
                                    • {exam.hindiName}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {categoryNameById[exam.categoryId] || 'Competitive Exam'}
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {(exam.supportedModes.includes('pyq') ||
                                exam.supportedModes.includes('omr')) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateWithTracking(`pyq/${exam.slug}`, 'hero_search_pyq')
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[#1E1B4B] border border-indigo-200 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer"
                                >
                                  PYQ
                                </button>
                              )}
                              {exam.supportedModes.includes('cbt') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateWithTracking(`cbt/${exam.slug}`, 'hero_search_cbt')
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-bold hover:bg-slate-200 cursor-pointer"
                                >
                                  CBT
                                </button>
                              )}
                              {exam.supportedModes.includes('mock') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateWithTracking(
                                      `mock-tests/${exam.slug}`,
                                      'hero_search_mock'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-bold hover:bg-slate-200 cursor-pointer"
                                >
                                  Mocks
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Primary Blank OMR PDF Action + 50Q/100Q/150Q Shortcuts */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href="/blank-omr-sheet-pdf"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('blank-omr-sheet-pdf', 'hero_cta_blank_pdf');
                    }
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-md shadow-orange-950/30 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Download Blank OMR PDF</span>
                </a>
                {[
                  { q: 50, href: '/pdfs/omr-sheet-50-questions.pdf', file: 'omr-sheet-50-questions.pdf' },
                  { q: 100, href: '/pdfs/omr-sheet-100-questions.pdf', file: 'omr-sheet-100-questions.pdf' },
                  { q: 150, href: '/pdfs/omr-sheet-150-questions.pdf', file: 'omr-sheet-150-questions.pdf' },
                ].map((s) => (
                  <a
                    key={s.q}
                    href={s.href}
                    download={s.file}
                    onClick={() =>
                      trackOMREvent('homepage_interaction', {
                        section_name: `hero_blank_pdf_${s.q}q`,
                        target_route: s.href,
                      })
                    }
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors tabular-nums"
                  >
                    <span>{s.q}Q</span>
                    <ArrowRight className="w-3 h-3 opacity-80" />
                  </a>
                ))}
              </div>

              {/* Hero CTAs: visually balanced secondary exam navigation */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-1">
                <a
                  href="/pyq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('pyq', 'hero_cta_pyq');
                    }
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#1E1B4B] hover:bg-indigo-50 text-sm font-extrabold inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Explore PYQ Library</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/cbt"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('cbt', 'hero_cta_cbt');
                    }
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold text-indigo-100 hover:text-white border border-white/20 hover:bg-white/10 inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Monitor className="w-4 h-4 text-indigo-200" />
                  <span>CBT Practice</span>
                </a>
                <a
                  href="/creator"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('creator', 'hero_cta_creator');
                    }
                  }}
                  className="min-h-[44px] px-2 py-2 text-sm font-semibold text-slate-200 hover:text-orange-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-slate-300" />
                  <span>OMR Creator</span>
                </a>
              </div>
            </div>

            {/* Right Column: Real Platform Modes Overview Card (Zero Fabricated Stats) */}
            <div className="lg:col-span-5">
              <div className="bg-white/[0.06] backdrop-blur-sm text-white rounded-2xl p-6 sm:p-7 space-y-5 border border-white/15 shadow-2xl shadow-slate-950/30">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
                      Complete Free Suite
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-white mt-0.5">
                      Four Ways to Practice Today
                    </h2>
                  </div>
                  <GraduationCap className="w-7 h-7 text-indigo-200 shrink-0" />
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      title: 'PYQ Library',
                      desc: 'Split-view PDF + Digital OMR & Local PDF practice',
                      route: 'pyq',
                    },
                    {
                      title: 'CBT Practice',
                      desc: '5-state palette, bilingual English/Hindi & timer',
                      route: 'cbt',
                    },
                    {
                      title: 'Mock Tests',
                      desc: 'Full-length, subject, topic, daily & custom drills',
                      route: 'mock-tests',
                    },
                    {
                      title: 'OMR Creator',
                      desc: '5–200 question printable sheets & exam templates',
                      route: 'creator',
                    },
                  ].map((mode) => (
                    <a
                      key={mode.route}
                      href={`/${mode.route}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          navigateWithTracking(mode.route, `hero_card_${mode.route}`);
                        }
                      }}
                      className="w-full p-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 hover:border-orange-400/50 text-left flex items-center justify-between gap-3 transition-all cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white group-hover:text-orange-200 transition-colors">
                          {mode.title}
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5">{mode.desc}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-orange-300 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </a>
                  ))}
                </div>

                {/* Real Dynamic Catalog Counts Strip */}
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/15 text-center tabular-nums">
                  <div>
                    <div className="text-xl font-extrabold text-white">{categories.length}</div>
                    <div className="text-[11px] text-slate-300">Categories</div>
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-white">{exams.length}</div>
                    <div className="text-[11px] text-slate-300">Exams Configured</div>
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-white">{TEMPLATES_DATA.length}</div>
                    <div className="text-[11px] text-slate-300">OMR Templates</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-20 sm:space-y-24 pt-14 sm:pt-20">
        {/* ================================================================== */}
        {/* 2. EXAM CATEGORY CARDS (FROM REAL ADMIN CATEGORIES)                */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <div className="ow-kicker">Exam Categories</div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                Browse by Competitive Exam Stream
              </h2>
            </div>
            {selectedCategoryId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className="text-xs font-bold text-[#C2410C] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Show All Popular Exams
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {categories.map((cat) => {
              const count = examCountByCategory[cat.id] || 0;
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(isSelected ? 'all' : cat.id);
                    trackOMREvent('homepage_interaction', {
                      section_name: 'exam_categories',
                      target_route: `category:${cat.slug}`,
                    });
                  }}
                  className={`p-6 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'bg-indigo-50/70 border-[#1E1B4B] ring-1 ring-[#1E1B4B] shadow-sm'
                      : 'ow-card-interactive'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold text-slate-900">{cat.name}</h3>
                      <span className="text-xs font-mono font-bold text-[#1E1B4B] tabular-nums shrink-0">
                        {count} {count === 1 ? 'exam' : 'exams'}
                      </span>
                    </div>
                    {cat.hindiName && (
                      <div className="text-xs text-slate-500 mt-1">{cat.hindiName}</div>
                    )}
                    <p className="text-xs sm:text-sm text-slate-600 mt-2.5 line-clamp-2 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>
                  <div className="text-xs font-bold text-[#1E1B4B] inline-flex items-center gap-1">
                    <span>{isSelected ? 'Showing exams below' : 'Filter exams'}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#C2410C]" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ================================================================== */}
        {/* 3. POPULAR EXAMS (FROM REAL CONFIGURED EXAMS)                      */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <div className="ow-kicker">Configured Examinations</div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                {selectedCategoryId === 'all'
                  ? 'Popular Exams on OMRWallah'
                  : `${categoryNameById[selectedCategoryId] || 'Selected'} Exams`}
              </h2>
            </div>
            <a
              href="/omr-exams"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking('omr-exams', 'popular_exams_all_guides');
                }
              }}
              className="text-xs font-bold text-[#1E1B4B] hover:text-[#C2410C] inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer transition-colors"
            >
              <span>All Exam Pattern Guides</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {visibleExams.map((exam) => (
              <div
                key={exam.id}
                className="ow-card-interactive p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    {categoryNameById[exam.categoryId] || 'Exam'}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 mt-1.5">{exam.name}</h3>
                  {exam.hindiName && (
                    <div className="text-xs text-slate-500 mt-0.5">{exam.hindiName}</div>
                  )}
                  <div className="text-xs text-slate-500 mt-2.5 tabular-nums">
                    {exam.defaultDurationMinutes} min • +{exam.defaultMarkingCorrect} /{' '}
                    {exam.defaultMarkingWrong < 0 ? exam.defaultMarkingWrong : '0'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
                  {(exam.supportedModes.includes('pyq') || exam.supportedModes.includes('omr')) && (
                    <a
                      href={`/pyq/${exam.slug}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          navigateWithTracking(`pyq/${exam.slug}`, 'popular_exam_pyq');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-[#1E1B4B] text-xs font-bold transition-colors cursor-pointer"
                    >
                      PYQ
                    </a>
                  )}
                  {exam.supportedModes.includes('cbt') && (
                    <a
                      href={`/cbt/${exam.slug}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          navigateWithTracking(`cbt/${exam.slug}`, 'popular_exam_cbt');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] text-xs font-bold transition-colors cursor-pointer"
                    >
                      CBT
                    </a>
                  )}
                  {exam.supportedModes.includes('mock') && (
                    <a
                      href={`/mock-tests/${exam.slug}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          navigateWithTracking(`mock-tests/${exam.slug}`, 'popular_exam_mock');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-800 hover:text-[#1E1B4B] text-xs font-bold transition-colors cursor-pointer"
                    >
                      Mocks
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ================================================================== */}
        {/* 4. PYQ LIBRARY, MOCK TESTS & CBT PRACTICE SECTIONS + TRUST LINE    */}
        {/* ================================================================== */}
        <section className="ow-container space-y-6">
          {/* Truthful Official-Source Trust Line Near Previous Year Papers */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-indigo-50/70 border border-indigo-200/80">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1E1B4B] text-white text-[11px] font-bold shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-orange-300" />
                <span>Official-Source Papers</span>
              </span>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Previous year papers are sourced from and link to official examination authorities (such as CBSE) where published.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 4A. Previous Year Papers (PYQ) */}
            <div className="ow-card p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-bold text-[#1E1B4B] tabular-nums">
                    {pyqPapers.length} Published
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  Previous Year Papers (PYQ)
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Attempt OMR-mode papers in a split-view PDF + Digital OMR workspace, or open any
                  PDF from your own device privately using Local PDF Practice.
                </p>

                {pyqPapers.slice(0, 2).map((paper) => (
                  <a
                    key={paper.id}
                    href={`/pyq/${paper.examSlug}/${paper.slug}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(
                          `pyq/${paper.examSlug}/${paper.slug}`,
                          'home_pyq_featured'
                        );
                      }
                    }}
                    className="block w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/40 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E1B4B]">
                      <span>{paper.examName}</span>
                      <span>•</span>
                      <span>{paper.totalQuestions} Qs</span>
                      {paper.isDemonstration && (
                        <span className="text-amber-700 inline-flex items-center gap-0.5 ml-auto">
                          <AlertTriangle className="w-3 h-3" /> Demo
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">
                      {paper.title}
                    </div>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100">
                <a
                  href="/pyq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('pyq', 'section_pyq_library');
                    }
                  }}
                  className="flex-1 px-4 py-2.5 text-xs ow-btn-primary"
                >
                  <span>PYQ Library</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/pyq/local-practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('pyq/local-practice', 'section_pyq_local');
                    }
                  }}
                  className="px-3.5 py-2.5 text-xs ow-btn-secondary"
                >
                  Local PDF
                </a>
              </div>
            </div>

            {/* 4B. Mock Tests */}
            <div className="ow-card p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-bold text-[#1E1B4B] tabular-nums">
                    {mockTests.length} Published
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">Mock Tests &amp; Drills</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Full-Length, Subject-Wise, Chapter-Wise, Topic-Wise, and Daily Practice tests —
                  plus a private Custom Test Builder tailored to your weak topics.
                </p>

                {mockTests.slice(0, 2).map((mock) => (
                  <a
                    key={mock.id}
                    href={`/mock-tests/${mock.examSlug}/${mock.slug}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(
                          `mock-tests/${mock.examSlug}/${mock.slug}`,
                          'home_mock_featured'
                        );
                      }
                    }}
                    className="block w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/40 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E1B4B]">
                      <span>{mock.examName}</span>
                      <span>•</span>
                      <span>{mock.questions.length} Qs</span>
                      {mock.isDemonstration && (
                        <span className="text-amber-700 inline-flex items-center gap-0.5 ml-auto">
                          <AlertTriangle className="w-3 h-3" /> Demo
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">
                      {mock.title}
                    </div>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100">
                <a
                  href="/mock-tests"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('mock-tests', 'section_mock_hub');
                    }
                  }}
                  className="flex-1 px-4 py-2.5 text-xs ow-btn-brand"
                >
                  <span>Mock Tests</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/mock-tests/custom"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('mock-tests/custom', 'section_mock_custom');
                    }
                  }}
                  className="px-3.5 py-2.5 text-xs ow-btn-secondary"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#1E1B4B]" />
                  <span>Custom</span>
                </a>
              </div>
            </div>

            {/* 4C. CBT Practice */}
            <div className="ow-card p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center">
                    <Monitor className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-bold text-[#1E1B4B] tabular-nums">
                    {cbtPapers.length} Published
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">Online CBT Practice</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Authentic Indian Computer-Based Test simulator with 5-state palette, bilingual
                  English/Hindi toggle, countdown timer, auto-save, and PDF scorecard.
                </p>

                {cbtPapers.slice(0, 2).map((paper) => (
                  <a
                    key={paper.id}
                    href={`/cbt/${paper.examSlug}/${paper.slug}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(
                          `cbt/${paper.examSlug}/${paper.slug}`,
                          'home_cbt_featured'
                        );
                      }
                    }}
                    className="block w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/40 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E1B4B]">
                      <span>{paper.examName}</span>
                      <span>•</span>
                      <span>{paper.totalQuestions} Qs</span>
                      {paper.isDemonstration && (
                        <span className="text-amber-700 inline-flex items-center gap-0.5 ml-auto">
                          <AlertTriangle className="w-3 h-3" /> Demo
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">
                      {paper.title}
                    </div>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100">
                <a
                  href="/cbt"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('cbt', 'section_cbt_library');
                    }
                  }}
                  className="flex-1 px-4 py-2.5 text-xs ow-btn-brand"
                >
                  <span>CBT Practice</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href="/mock-tests/daily"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('mock-tests/daily', 'section_daily_test');
                    }
                  }}
                  className="px-3.5 py-2.5 text-xs ow-btn-secondary"
                >
                  <Play className="w-3.5 h-3.5 text-[#C2410C]" />
                  <span>Daily Test</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 5. EXISTING OMR TOOLS SECTION (ALL EXISTING TOOLS PRESERVED)       */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="ow-card p-6 sm:p-9 space-y-7">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div>
                <div className="ow-kicker">OMR Creation &amp; Practice Tools</div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">
                  All Free OMR Sheet Tools in One Place
                </h2>
                <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
                  Design, download, print, and practice standard A4 OMR sheets for schools, coaching
                  batches, and self-study.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  title: 'OMR Sheet Creator',
                  desc: 'Design custom 5–200 question A4 OMR sheets with roll grids, institute headers & live preview.',
                  cta: 'Open OMR Creator',
                  route: 'creator',
                  href: '/creator',
                  icon: FileText,
                },
                {
                  title: 'Printable OMR Templates',
                  desc: `Browse ${TEMPLATES_DATA.length} ready-to-print A4 OMR templates for NEET, CTET, SSC, UPSC, and blank drills.`,
                  cta: 'Browse Templates',
                  route: 'templates',
                  href: '/templates',
                  icon: Layers,
                },
                {
                  title: 'Free OMR Sheet PDFs',
                  desc: 'Download black-and-white print-ready A4 OMR PDFs calibrated for regular laser and inkjet printers.',
                  cta: 'Download OMR PDF',
                  route: 'omr-sheet-pdf',
                  href: '/omr-sheet-pdf',
                  icon: Download,
                },
                {
                  title: 'Online OMR Sheet',
                  desc: 'Start Online OMR Practice digitally with countdown timer, custom answer key grading, and PDF scorecards.',
                  cta: 'Open Online OMR Sheet',
                  route: 'online-omr-sheet',
                  href: '/online-omr-sheet',
                  icon: PenTool,
                },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <a
                    key={tool.route}
                    href={tool.href}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(tool.route, `omr_tools_${tool.route}`);
                      }
                    }}
                    className="p-5 rounded-2xl border border-slate-200/90 bg-slate-50/70 hover:bg-indigo-50/40 hover:border-indigo-300 transition-all flex flex-col justify-between gap-4 cursor-pointer group"
                  >
                    <div className="space-y-2.5">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900 group-hover:text-[#1E1B4B] transition-colors">
                        {tool.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{tool.desc}</p>
                    </div>
                    <span className="text-xs font-bold text-[#C2410C] group-hover:text-[#9A3412] inline-flex items-center gap-1">
                      {tool.cta} <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </a>
                );
              })}
            </div>

            {/* Strong Internal Links Strip (Exam Guides & Resources) */}
            <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-500 mr-1">Exam Guides &amp; Resources:</span>
              {[
                { label: 'Blank OMR Sheet PDF (25–200 Qs)', route: 'blank-omr-sheet-pdf', href: '/blank-omr-sheet-pdf' },
                { label: 'CTET OMR Sheet', route: 'ctet-omr-sheet', href: '/ctet-omr-sheet' },
                { label: 'सीटेट ओएमआर शीट (हिंदी)', route: 'hindi/ctet-omr-sheet', href: '/hindi/ctet-omr-sheet' },
                { label: 'NEET OMR Sheet', route: 'neet-omr-sheet', href: '/neet-omr-sheet' },
                { label: 'JEE OMR Sheet', route: 'jee-omr-sheet', href: '/jee-omr-sheet' },
                { label: 'SSC OMR Sheet', route: 'ssc-omr-sheet', href: '/ssc-omr-sheet' },
                { label: 'CUET OMR Sheet', route: 'cuet-omr-sheet', href: '/cuet-omr-sheet' },
                { label: 'Online OMR Practice', route: 'practice', href: '/practice' },
                { label: 'OMR Knowledge Hub', route: 'blog', href: '/blog' },
                { label: 'Help & FAQs', route: 'faq', href: '/faq' },
              ].map((link) => (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(link.route, `home_internal_link_${link.route}`);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-[#1E1B4B] font-semibold transition-colors cursor-pointer"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 5B. EXPANDED FREE LEARNING, GAMES & PRODUCTIVITY HUBS              */}
        {/* ================================================================== */}
        <section className="ow-container" aria-labelledby="platform-expansion-heading">
          <div className="ow-card p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="ow-kicker">Complete Free Educational Platform</div>
                <h2
                  id="platform-expansion-heading"
                  className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1"
                >
                  Games, Calculators, PDF &amp; Teacher Tools
                </h2>
                <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                  64 extra browser-based tools, educational games, daily challenges, and printables
                  — 100% free, zero uploads, and no login required.
                </p>
              </div>
              <a
                href="/free-resources"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('free-resources', 'home_expansion_resources');
                  }
                }}
                className="text-xs font-bold text-[#1E1B4B] hover:text-[#C2410C] inline-flex items-center gap-1 shrink-0"
              >
                Browse All Resources <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Compact Featured Kids & Brain Games Visual Row */}
            <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-sky-200 bg-sky-50/45 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Featured Kids Games</h3>
                    <p className="text-xs text-slate-600">Ad-free, no tracking, Hindi + English</p>
                  </div>
                  <a
                    href="/kids-games"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking('kids-games', 'home_featured_kids_all');
                      }
                    }}
                    className="whitespace-nowrap text-xs font-bold text-sky-800 hover:underline"
                  >
                    View All 12
                  </a>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { title: 'Addition', img: '/images/games/kids-addition.webp', route: 'kids-games/addition', href: '/kids-games/addition' },
                    { title: 'Alphabet', img: '/images/games/kids-alphabet-match.webp', route: 'kids-games/alphabet-matching', href: '/kids-games/alphabet-matching' },
                    { title: 'Spelling', img: '/images/games/kids-spelling.webp', route: 'kids-games/english-spelling', href: '/kids-games/english-spelling' },
                  ].map((g) => (
                    <a
                      key={g.route}
                      href={g.href}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          navigateWithTracking(g.route, `home_kids_${g.route}`);
                        }
                      }}
                      className="group overflow-hidden rounded-xl border border-sky-100 bg-white transition-colors hover:border-sky-400"
                    >
                      <img
                        src={g.img}
                        alt={`${g.title} kids learning game`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <span className="block truncate px-2 py-1.5 text-center text-xs font-bold text-slate-800">
                        {g.title}
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Featured Brain Games</h3>
                    <p className="text-xs text-slate-600">Unique-solution Sudoku &amp; logic puzzles</p>
                  </div>
                  <a
                    href="/brain-games"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking('brain-games', 'home_featured_brain_all');
                      }
                    }}
                    className="whitespace-nowrap text-xs font-bold text-indigo-800 hover:underline"
                  >
                    View All 10
                  </a>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { title: 'Sudoku 9×9', img: '/images/games/brain-sudoku.webp', route: 'brain-games/sudoku', href: '/brain-games/sudoku' },
                    { title: 'Memory Cards', img: '/images/games/brain-memory.webp', route: 'brain-games/memory-card', href: '/brain-games/memory-card' },
                    { title: 'Number Series', img: '/images/games/brain-number-series.webp', route: 'brain-games/number-series', href: '/brain-games/number-series' },
                  ].map((g) => (
                    <a
                      key={g.route}
                      href={g.href}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          navigateWithTracking(g.route, `home_brain_${g.route}`);
                        }
                      }}
                      className="group overflow-hidden rounded-xl border border-indigo-100 bg-white transition-colors hover:border-indigo-400"
                    >
                      <img
                        src={g.img}
                        alt={`${g.title} brain puzzle`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <span className="block truncate px-2 py-1.5 text-center text-xs font-bold text-slate-800">
                        {g.title}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: 'Kids Learning Games',
                  badge: '12 Games • Ad-Free',
                  desc: 'Maths, alphabets, shapes, colours, memory, counting & spelling. Safe for kids with zero tracking.',
                  route: 'kids-games',
                  href: '/kids-games',
                  tint: 'bg-orange-50/80 border-orange-200 hover:border-orange-400',
                  badgeTint: 'text-orange-800',
                },
                {
                  title: 'Brain Games',
                  badge: '10 Puzzles',
                  desc: 'Solvable Sudoku, memory cards, number series, mental maths, logic, word scramble & sliding puzzle.',
                  route: 'brain-games',
                  href: '/brain-games',
                  tint: 'bg-purple-50/70 border-purple-200 hover:border-purple-400',
                  badgeTint: 'text-purple-800',
                },
                {
                  title: 'Student Tools',
                  badge: '14 Tools',
                  desc: 'Negative marking, CGPA, percentage, attendance, age, Pomodoro, timetable & scientific calculator.',
                  route: 'student-tools',
                  href: '/student-tools',
                  tint: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400',
                  badgeTint: 'text-emerald-800',
                },
                {
                  title: 'PDF Tools',
                  badge: '7 Tools • Local',
                  desc: 'Merge, split, rotate, reorder, delete pages, image to PDF & PDF to image privately in browser.',
                  route: 'pdf-tools',
                  href: '/pdf-tools',
                  tint: 'bg-rose-50/70 border-rose-200 hover:border-rose-400',
                  badgeTint: 'text-rose-800',
                },
                {
                  title: 'Image Tools',
                  badge: '8 Tools • Local',
                  desc: 'Exam photo & signature resizer, KB compressor, cropper, JPG/PNG/WebP converter & DPI calculator.',
                  route: 'image-tools',
                  href: '/image-tools',
                  tint: 'bg-teal-50/70 border-teal-200 hover:border-teal-400',
                  badgeTint: 'text-teal-800',
                },
                {
                  title: 'Teacher Tools',
                  badge: '7 Tools • A4 PDF',
                  desc: 'Printable worksheets, maths problem sets, MCQ papers, answer keys, marks stats & blank sheets.',
                  route: 'teacher-tools',
                  href: '/teacher-tools',
                  tint: 'bg-indigo-50/70 border-indigo-200 hover:border-indigo-400',
                  badgeTint: 'text-indigo-900',
                },
                {
                  title: 'Daily Learning Hub',
                  badge: '6 Daily Sets',
                  desc: 'Daily maths, reasoning quiz, word of the day, vocabulary drill, GK quiz & brain puzzle.',
                  route: 'daily-learning',
                  href: '/daily-learning',
                  tint: 'bg-sky-50/70 border-sky-200 hover:border-sky-400',
                  badgeTint: 'text-sky-800',
                },
                {
                  title: 'Free Resources',
                  badge: 'Printables Library',
                  desc: 'Searchable OMR PDFs, multiplication tables 1–20, weekly study planners & exam prep guides.',
                  route: 'free-resources',
                  href: '/free-resources',
                  tint: 'bg-amber-50/70 border-amber-200 hover:border-amber-400',
                  badgeTint: 'text-amber-900',
                },
              ].map((hub) => (
                <a
                  key={hub.route}
                  href={hub.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(hub.route, `home_hub_${hub.route}`);
                    }
                  }}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${hub.tint}`}
                >
                  <div className="space-y-1.5">
                    <span className={`text-[11px] font-bold uppercase tracking-wider ${hub.badgeTint}`}>
                      {hub.badge}
                    </span>
                    <h3 className="text-base font-extrabold text-slate-900">{hub.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{hub.desc}</p>
                  </div>
                  <span className={`text-xs font-bold inline-flex items-center gap-1 ${hub.badgeTint}`}>
                    Open <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 6. LAZY BELOW-THE-FOLD: HOW IT WORKS, FEATURES, BENEFITS, PREVIEW  */}
        {/* ================================================================== */}
        <Suspense
          fallback={
            <div className="ow-container">
              <div className="ow-card p-8 text-center text-xs font-semibold text-slate-500">
                Loading workflow, platform features, and A4 OMR preview…
              </div>
            </div>
          }
        >
          <HomeBelowFoldDetails
            onNavigate={(route, sectionName) =>
              navigateWithTracking(route, sectionName || 'home_below_fold')
            }
            onSelectTemplate={(tplId) => {
              trackOMREvent('homepage_interaction', {
                section_name: 'home_omr_template_card',
                target_route: `template:${tplId}`,
              });
              onSelectTemplate(tplId);
            }}
            onOpenAuth={onOpenAuth}
          />
        </Suspense>

        {/* ================================================================== */}
        {/* 7. FAQ SECTION (MATCHES FAQPage JSON-LD VERBATIM)                  */}
        {/* ================================================================== */}
        <section
          aria-labelledby="home-faq-heading"
          className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="text-center mb-9">
            <div className="ow-kicker">Frequently Asked Questions</div>
            <h2
              id="home-faq-heading"
              className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5"
            >
              Everything Students Ask About OMRWallah
            </h2>
          </div>

          <div className="ow-card divide-y divide-slate-200 overflow-hidden">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 sm:px-6 py-4.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-bold text-slate-900">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#1E1B4B] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <div
                    className={`px-5 sm:px-6 pb-5 text-sm text-slate-600 leading-relaxed ${
                      isOpen ? 'block' : 'hidden'
                    }`}
                  >
                    {item.answer}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
