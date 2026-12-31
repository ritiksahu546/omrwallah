import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { lazyWithRecovery as lazy } from '../lib/chunkLoadRecovery'; // chunk 404 par ek auto-reload, loop nahi
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  History,
  Bookmark,
  ArrowUpRight,
  ClipboardList,
  Crown,
  Files,
  ListChecks,
  Clock,
  Download,
  FileCheck,
  FileText,
  Gift,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Monitor,
  MonitorCheck,
  PenTool,
  Play,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  FileUp,
  X,
} from 'lucide-react';
import { listCategories, listExams } from '../services/adminDataService';
import { listPublishedPYQPapers } from '../services/pyqDataService';
import { listPublishedCBTPapers } from '../services/cbtDataService';
import { listPublishedMockTests } from '../services/mockTestService';
import { hasLoadedPublicCatalog, subscribeToCMSUpdates } from '../services/cmsFirestoreService';
import { TEMPLATES_DATA } from '../data/templates';
import { HOME_FAQS } from '../data/homeFaqs';
import { trackOMREvent } from '../utils/analytics';
import { paperCountsByExamSlug, visibleExamsForPaperCounts } from '../utils/examSlugAlias';
import { ExamRecord } from '../types/admin';
import { useOptionalAuth } from '../context/AuthContext';
import { PracticeLaunchConfig } from '../types/omr';

const HomeBelowFoldDetails = lazy(() => import('../components/home/HomeBelowFoldDetails'));
import { DesktopHomeRedesign } from '../components/home/DesktopHomeRedesign';
import { BubbleGridIcon } from '../components/common/RealisticArt';
import { ALL_EXAM_STATIC_OMR_PDFS, BLANK_STATIC_OMR_PDFS } from '../data/staticPdfs';
import { getTestPassPrice, isTestPassOfferActive, testPassPriceLabel } from '../lib/testPassOffer';

interface HomePageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate: (templateId: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
}

const POPULAR_EXAM_PRIORITY_SLUGS = [
  'ctet',
  'ssc-cgl',
  'neet',
  'jee-main',
  'rrb-ntpc',
  'ssc-chsl',
  'upsc',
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
  onStartPractice,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [cmsVersion, setCmsVersion] = useState<number>(0);
  const auth = useOptionalAuth();
  const targetExamText = (auth?.userProfile?.targetExam || '').trim();
  const [lastDownloadedQ, setLastDownloadedQ] = useState<number | null>(null);
  const [lastDownloadSource, setLastDownloadSource] = useState<
    'home_quick_pdf_card' | 'home_branded_preview'
  >('home_quick_pdf_card');

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  // Real catalog & library data only (zero fabricated counts, testimonials, or rankings)
  const categories = useMemo(() => {
    const seenIds = new Set<string>();
    return (Array.isArray(listCategories()) ? listCategories() : [])
      .filter((c) => {
        if (!c || c.status !== 'published') return false;
        // Catalog 'cat-other' (Government Exams) + seed 'cat-other'
        // (Other) dono jud jate the — ek hi stream do baar, dono 25.
        if (seenIds.has(c.id)) return false;
        seenIds.add(c.id);
        return true;
      })
      .sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999));
  }, [cmsVersion]);
  const catalogReady = hasLoadedPublicCatalog();

  const exams = useMemo(
    () =>
      visibleExamsForPaperCounts(
        (Array.isArray(listExams()) ? listExams() : []).filter((e) => e && e.status === 'published'),
        paperCountsByExamSlug([...listPublishedPYQPapers(), ...listPublishedCBTPapers()])
      ).sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999)),
    [cmsVersion]
  );

  const pyqPapers = useMemo(() => {
    const list = listPublishedPYQPapers();
    return Array.isArray(list) ? list : [];
  }, [cmsVersion]);
  const cbtPapers = useMemo(() => {
    const list = listPublishedCBTPapers();
    return Array.isArray(list) ? list : [];
  }, [cmsVersion]);
  const mockTests = useMemo(() => {
    const list = listPublishedMockTests();
    return Array.isArray(list) ? list : [];
  }, [cmsVersion]);

  const latestPyqPapers = useMemo(
    () =>
      [...pyqPapers]
        .sort(
          (a, b) =>
            (b.year || 0) - (a.year || 0) ||
            String(b.examDate || '').localeCompare(String(a.examDate || ''))
        )
        .slice(0, 5),
    [pyqPapers]
  );

  // Continue Practice: asal adhura local session ho tabhi card dikhe.
  const continuePractice = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      let best: { paperId: string; answered: number; updatedAt: number } | null = null;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || '';
        if (!key.startsWith('omrwallah_v23_pyq_session_')) continue;
        const session = JSON.parse(localStorage.getItem(key) || 'null');
        if (!session || session.status !== 'in_progress' || !session.paperId) continue;
        const answered = session.answers ? Object.keys(session.answers).length : 0;
        if (!best || (session.updatedAt || 0) > best.updatedAt) {
          best = { paperId: session.paperId, answered, updatedAt: session.updatedAt || 0 };
        }
      }
      if (!best) return null;
      const paper = pyqPapers.find((p) => p.id === best.paperId);
      if (!paper) return null;
      return { title: paper.title, examSlug: paper.examSlug, slug: paper.slug, answered: best.answered, total: paper.totalQuestions || 0 };
    } catch {
      return null;
    }
  }, [pyqPapers, cmsVersion]);

  const examCountByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const exam of exams) {
      if (!exam?.categoryId) continue;
      map[exam.categoryId] = (map[exam.categoryId] || 0) + 1;
    }
    return map;
  }, [exams]);

  const categoryNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of categories) {
      if (!cat?.id) continue;
      map[cat.id] = cat.name || cat.slug || '';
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

  const getExamModes = (exam: ExamRecord | null | undefined): string[] => {
    // supportedModes seed se aata hai aur purana pad sakta hai (CTET me
    // cbt tha hi nahi, jabki 14 CBT live hain) — asal papers se mode
    // banao, seed sirf fallback.
    const modes = new Set<string>(
      Array.isArray(exam?.supportedModes) ? exam.supportedModes : []
    );
    if (exam?.slug) {
      if (pyqPapers.some((p) => p.examSlug === exam.slug)) {
        modes.add('pyq');
        modes.add('omr');
      }
      if (cbtPapers.some((p) => p.examSlug === exam.slug)) modes.add('cbt');
      if (mockTests.some((m) => (m as { examSlug?: string }).examSlug === exam.slug)) {
        modes.add('mock');
      } else {
        modes.delete('mock');
      }
    }
    return Array.from(modes);
  };

  const getPrimaryRouteForExam = (exam: ExamRecord): string => {
    const modes = getExamModes(exam);
    const slug = exam?.slug || '';
    if (!slug) return 'pyq';
    if (modes.includes('pyq') || modes.includes('omr')) {
      return `pyq/${slug}`;
    }
    if (modes.includes('cbt')) {
      return `cbt/${slug}`;
    }
    if (modes.includes('mock')) {
      return `mock-tests/${slug}`;
    }
    return 'pyq';
  };

  // Live exam search over real configured exams
  const searchResults = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const squash = (s: string) => s.toLowerCase().replace(/[\s\-_]+/g, '');
    const matches = (hay: string) => hay.includes(q) || squash(hay).includes(squash(q));
    return exams
      .filter((exam) => {
        if (!exam) return false;
        const catName = (categoryNameById[exam.categoryId] || '').toLowerCase();
        const subjects = Array.isArray(exam.subjects) ? exam.subjects : [];
        return (
          matches((exam.name || '').toLowerCase()) ||
          matches((exam.shortName || '').toLowerCase()) ||
          matches((exam.englishName || '').toLowerCase()) ||
          matches((exam.hindiName || '').toLowerCase()) ||
          matches((exam.slug || '').toLowerCase()) ||
          matches(catName) ||
          subjects.some((s) => typeof s === 'string' && matches(s.toLowerCase()))
        );
      })
      .slice(0, 8);
  }, [debouncedSearchQuery, exams, categoryNameById]);

  // Target exam (profile se) home par sabse pehle pin ho — personalized.
  const targetExamRecord = useMemo(() => {
    const q = targetExamText.toLowerCase().trim();
    if (!q) return null;
    const squash = (v: string) => v.toLowerCase().replace(/[\s\-_]+/g, '');
    return (
      exams.find((exam) =>
        [exam.name, exam.shortName, exam.englishName, exam.hindiName, exam.slug]
          .filter(Boolean)
          .some((v) => {
            const hay = String(v).toLowerCase();
            return hay === q || squash(hay) === squash(q) || hay.includes(q) || q.includes(hay);
          })
      ) || null
    );
  }, [exams, targetExamText]);

  // Popular exams list (filtered by selected category when active)
  const visibleExams = useMemo(() => {
    if (selectedCategoryId !== 'all') {
      return exams.filter((e) => e.categoryId === selectedCategoryId);
    }
    const prioritized: ExamRecord[] = [];
    if (targetExamRecord) prioritized.push(targetExamRecord);
    for (const slug of POPULAR_EXAM_PRIORITY_SLUGS) {
      const found = exams.find((e) => e.slug === slug);
      if (found && !prioritized.some((p) => p.id === found.id)) prioritized.push(found);
    }
    for (const exam of exams) {
      if (prioritized.length >= 12) break;
      if (!prioritized.some((p) => p.id === exam.id)) {
        prioritized.push(exam);
      }
    }
    return prioritized;
  }, [exams, selectedCategoryId, targetExamRecord]);

  // Mobile Popular exams chips: CTET + MP TET pinned, baki do live
  // paper count se — kam/khali paper wale hub (SSC/NEET) par student
  // na jaye. Naam/count hardcode nahi, catalog se dynamic hai.
  const mobilePopularExams = useMemo(() => {
    const countBySlug = new Map<string, number>();
    for (const paper of [...pyqPapers, ...cbtPapers]) {
      if (!paper?.examSlug) continue;
      countBySlug.set(paper.examSlug, (countBySlug.get(paper.examSlug) || 0) + 1);
    }
    // Count tie ho to bade/general exam pehle (sab 20-20 par hain abhi).
    const tieBreakPriority = [
      'upsc',
      'uppsc',
      'mp-patwari',
      'mptet-varg-2',
      'law-entrance',
      'bpsc',
      'mppsc',
      'mp-police',
      'reet',
    ];
    const rank = (slug: string) => {
      const index = tieBreakPriority.indexOf(slug);
      return index === -1 ? tieBreakPriority.length : index;
    };
    const withPapers = exams.filter(
      (exam) => exam.slug && (countBySlug.get(exam.slug) || 0) > 0
    );
    const pinned = [
      ...(targetExamRecord && withPapers.some((e) => e.slug === targetExamRecord.slug)
        ? [targetExamRecord]
        : []),
      ...['ctet', 'mp-tet']
        .map((slug) => withPapers.find((exam) => exam.slug === slug))
        .filter((exam): exam is ExamRecord => Boolean(exam)),
    ].filter(
      (exam, idx, arr) => arr.findIndex((e) => e.slug === exam.slug) === idx
    );
    const rest = withPapers
      .filter((exam) => !pinned.some((pin) => pin.slug === exam.slug))
      .sort(
        (a, b) =>
          (countBySlug.get(b.slug) || 0) - (countBySlug.get(a.slug) || 0) ||
          rank(a.slug) - rank(b.slug) ||
          (a.displayOrder ?? 999) - (b.displayOrder ?? 999)
      );
    // Catalog load hone se pehle seed count par galat chip flash na ho —
    // tab tak pinned fallback hi dikhe, load hote hi live count lagega.
    const selected: ExamRecord[] = [...pinned, ...rest].slice(0, 4);
    if (selected.length < 4) {
      for (const slug of ['ctet', 'mp-tet', 'upsc', 'uppsc']) {
        if (selected.length >= 4) break;
        const found = exams.find((exam) => exam.slug === slug);
        if (found && !selected.some((exam) => exam.slug === slug)) {
          selected.push(found);
        }
      }
    }
    return selected.map((exam) => {
      const label = exam.shortName || exam.name || exam.slug;
      const words = label.split(/\s+/).filter(Boolean);
      const initials = label.replace(/\s+/g, '').slice(0, 2).toUpperCase();
      return { label, initials, route: getPrimaryRouteForExam(exam), category: categoryNameById[exam.categoryId] || 'Exam papers', papers: countBySlug.get(exam.slug) || 0, isTarget: Boolean(targetExamRecord && exam.slug === targetExamRecord.slug) };
    });
    // getPrimaryRouteForExam pyq/cbt papers par nirbhar hai, deps me hain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams, pyqPapers, cbtPapers, catalogReady, categoryNameById, targetExamRecord]);

  // Sample exam badges per category for PW-style compact chip cards
  const sampleExamsByCat = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const cat of categories) {
      map[cat.id] = exams
        .filter((e) => e.categoryId === cat.id)
        .slice(0, 3)
        .map((e) => e.shortName || e.name || e.slug || '')
        .filter(Boolean);
    }
    return map;
  }, [categories, exams]);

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
    <div className="bg-[#F8FAFC] text-[#0F172A] pb-20">
      {/* ================================================================== */}
      {/* MOBILE HOMEPAGE — Ritik design reference same-to-same (md se neeche) */}
      {/* Values: ink #17243e, muted #66748a, bg #f5f7fb, line #e2e8f1,      */}
      {/* blue #2463eb/#e9f0ff, green #087f68/#e6f8f1, orange #b76c20/#fff2de */}
      {/* ================================================================== */}
      <div className="omr-mobile-design-font bg-[#f4f6fa] px-[18px] pb-[20px] pt-[4px] text-[#1a2436] max-[350px]:px-[12px] md:hidden">
        {/* Search — header ke turant neeche, asal exam search */}
        <form
          onSubmit={handleSearchSubmit}
          className="relative flex h-[52px] items-center gap-[10px] rounded-[12px] border border-[#e3e8f1] bg-white py-0 pl-[16px] pr-[6px] shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus-within:border-[#c7d7f5]"
        >
          <Search className="h-[20px] w-[20px] shrink-0 text-[#8a97ad]" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="CTET, UPSC, OMR sheet…"
            aria-label="Exam ya paper khojen"
            className="h-full min-w-0 flex-1 bg-transparent text-[14.5px] font-medium text-[#1a2436] placeholder:text-[#8a97ad] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear exam search"
              className="grid min-h-[40px] min-w-[36px] shrink-0 cursor-pointer place-items-center text-[#5d6b82]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search"
            className="grid h-[40px] w-[40px] shrink-0 cursor-pointer place-items-center rounded-[9px] bg-[#1f5fe0] text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
          >
            <ArrowRight className="h-[19px] w-[19px]" aria-hidden="true" />
          </button>
          {searchQuery.trim().length > 0 && (
            <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-[12px] border border-[#e3e8f1] bg-white shadow-[0_12px_32px_rgba(16,24,40,0.16)]">
              {searchResults.length === 0 ? (
                <button
                  type="button"
                  onClick={() => navigateWithTracking(`pyq?q=${encodeURIComponent(searchQuery.trim())}`, 'mobile_home_search_empty')}
                  className="flex min-h-[44px] w-full items-center px-4 py-3 text-left text-[13px] font-semibold text-[#1f5fe0]"
                >
                  “{searchQuery.trim()}” PYQ library me khojen
                </button>
              ) : (
                searchResults.map((exam) => (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() =>
                      navigateWithTracking(
                        `${getPrimaryRouteForExam(exam)}?q=${encodeURIComponent(searchQuery.trim())}`,
                        'mobile_home_search_result'
                      )
                    }
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 border-b border-[#eef2f7] px-4 py-3 text-left last:border-b-0"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-bold text-[#1a2436]">
                        {exam.shortName || exam.name}
                      </span>
                      <span className="block truncate text-[11px] text-[#5d6b82]">
                        {categoryNameById[exam.categoryId] || 'Exam papers'}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#5d6b82]" aria-hidden="true" />
                  </button>
                ))
              )}
            </div>
          )}
        </form>

        {/* OMR / PYQ / CBT bade CTA — carousel ki jagah */}
        <nav aria-label="OMR, PYQ aur CBT practice" className="mt-[16px] grid grid-cols-3 gap-[10px]">
          {[
            { route: 'practice', label: 'OMR Practice', sub: 'Bubble bharo', icon: <ListChecks className="h-[22px] w-[22px]" aria-hidden="true" />, source: 'mobile_home_hero_omr', primary: true },
            { route: 'pyq', label: 'PYQ Papers', sub: pyqPapers.length > 0 ? `${pyqPapers.length} papers` : 'Purane paper', icon: <BookOpen className="h-[22px] w-[22px]" aria-hidden="true" />, source: 'mobile_home_hero_pyq', primary: false },
            { route: 'cbt', label: 'CBT Tests', sub: cbtPapers.length > 0 ? `${cbtPapers.length} tests` : 'Exam jaisa', icon: <Monitor className="h-[22px] w-[22px]" aria-hidden="true" />, source: 'mobile_home_hero_cbt', primary: false },
          ].map((card) => (
            <a
              key={card.route}
              href={`/${card.route}`}
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking(card.route, card.source);
                }
              }}
              className={`flex min-h-[96px] flex-col items-start justify-between gap-2 rounded-[14px] p-[14px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] ${
                card.primary
                  ? 'bg-[#1f5fe0] text-white shadow-[0_8px_20px_rgba(23,72,181,0.25)]'
                  : 'border border-[#e3e8f1] bg-white text-[#1a2436] shadow-[0_1px_2px_rgba(16,24,40,0.05)]'
              }`}
            >
              <span className={card.primary ? 'text-white' : 'text-[#1f5fe0]'}>{card.icon}</span>
              <span>
                <strong className="block text-[14px] font-bold leading-tight">{card.label}</strong>
                <small className={`text-[11.5px] font-medium ${card.primary ? 'text-[#c7d7f5]' : 'text-[#5d6b82]'}`}>{card.sub}</small>
              </span>
            </a>
          ))}
        </nav>

        {/* Count strip — asal catalog count */}
        <div
          className="mt-[16px] grid grid-cols-3 rounded-[14px] border border-[#e3e8f1] bg-white px-[6px] py-[16px] shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
          aria-label="Live papers count"
        >
          {[
            { value: pyqPapers.length + cbtPapers.length > 0 ? pyqPapers.length + cbtPapers.length : null, suffix: '+', label: 'Papers' },
            { value: pyqPapers.length > 0 ? pyqPapers.length : null, suffix: '', label: 'PYQ · OMR' },
            { value: cbtPapers.length > 0 ? cbtPapers.length : null, suffix: '', label: 'CBT Tests' },
          ].map((stat, i) => (
            <div key={stat.label} className={`text-center ${i > 0 ? 'border-l border-[#e3e8f1]' : ''}`}>
              <strong className="block text-[19px] font-extrabold leading-tight tracking-[-0.4px] tabular-nums">
                {stat.value === null ? (
                  <span className="mx-auto block h-[19px] w-[44px] animate-pulse rounded-[5px] bg-[#e3eaf4]" aria-label="Count load ho raha hai" />
                ) : (
                  <>
                    {stat.value}
                    {stat.suffix && <span className="text-[#1f5fe0]">{stat.suffix}</span>}
                  </>
                )}
              </strong>
              <small className="text-[11px] font-semibold uppercase tracking-[0.03em] text-[#5d6b82]">
                {stat.label}
              </small>
            </div>
          ))}
        </div>

        {/* Choose your practice — OMR hero + CBT/PYQ/Mock/PDF */}
        <section aria-label="Choose your practice">
          <div className="mb-[13px] mt-[26px] flex items-center justify-between">
            <h2 className="m-0 text-[16px] font-extrabold leading-tight tracking-[-0.2px]">
              Choose your practice
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-[13px]">
            <a
              href="/practice"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking('practice', 'mobile_home_omr_card');
                }
              }}
              className="col-span-2 flex items-center gap-[16px] rounded-[14px] bg-[#1f5fe0] p-[18px] text-white shadow-[0_8px_20px_rgba(23,72,181,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
            >
              <span className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-[11px] bg-white/[0.14] text-white">
                <BubbleGridIcon className="h-[26px] w-[26px]" />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-[16.5px] font-bold leading-tight">OMR Practice</strong>
                <small className="text-[12.5px] font-medium text-[#c7d7f5]">Bubble bharo · turant result</small>
              </span>
              <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-full bg-white text-[#1f5fe0]">
                <ArrowRight className="h-[17px] w-[17px]" aria-hidden="true" />
              </span>
            </a>
            {[
              {
                route: 'cbt',
                label: 'CBT Practice',
                sub: cbtPapers.length > 0 ? `${cbtPapers.length} tests · exam jaisa` : 'Exam jaisa',
                icon: <Monitor className="h-[23px] w-[23px]" aria-hidden="true" />,
                source: 'mobile_home_cbt_card',
              },
              {
                route: 'pyq',
                label: 'PYQ Papers',
                sub: pyqPapers.length > 0 ? `${pyqPapers.length} purane papers` : 'Purane papers',
                icon: <Layers className="h-[23px] w-[23px]" aria-hidden="true" />,
                source: 'mobile_home_pyq_card',
              },
              {
                route: 'mock-tests',
                label: 'Mock Tests',
                sub: 'Timer ke saath',
                icon: <Clock className="h-[23px] w-[23px]" aria-hidden="true" />,
                source: 'mobile_home_mock_card',
              },
              {
                route: 'omr-sheet-pdf',
                label: 'OMR PDFs',
                sub: 'Free download',
                icon: <Download className="h-[23px] w-[23px]" aria-hidden="true" />,
                source: 'mobile_home_pdf_card',
              },
            ].map((card) => (
              <a
                key={card.route}
                href={`/${card.route}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking(card.route, card.source);
                  }
                }}
                className="relative flex min-h-[132px] min-w-0 flex-col gap-[11px] rounded-[14px] border border-[#e3e8f1] bg-white p-[16px] shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
              >
                <span className="absolute right-[13px] top-[13px] grid h-[26px] w-[26px] place-items-center rounded-full border border-[#e3e8f1] bg-white text-[#8a97ad]">
                  <ArrowUpRight className="h-[14px] w-[14px]" aria-hidden="true" />
                </span>
                <span className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[11px] bg-[#eef3fd] text-[#1f5fe0]">
                  {card.icon}
                </span>
                <span className="min-w-0">
                  <strong className="block text-[15px] font-bold leading-tight">{card.label}</strong>
                  <small className="text-[12.5px] font-medium text-[#5d6b82]">{card.sub}</small>
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Continue practice — asal adhura session ho tabhi */}
        {continuePractice && (
          <section aria-label="Continue practice">
            <div className="mb-[13px] mt-[26px]">
              <h2 className="m-0 text-[16px] font-extrabold leading-tight tracking-[-0.2px]">
                Continue practice
              </h2>
            </div>
            <a
              href={`/pyq/${continuePractice.examSlug}/${continuePractice.slug}/practice`}
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking(
                    `pyq/${continuePractice.examSlug}/${continuePractice.slug}/practice`,
                    'mobile_home_continue_practice'
                  );
                }
              }}
              className="flex items-center gap-[15px] rounded-[14px] border border-[#e3e8f1] bg-white p-[16px] shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
            >
              <span className="relative h-[58px] w-[58px] shrink-0" aria-hidden="true">
                <svg width="58" height="58" viewBox="0 0 58 58" className="-rotate-90">
                  <circle cx="29" cy="29" r="24" fill="none" stroke="#e6ebf4" strokeWidth="6" />
                  <circle
                    cx="29"
                    cy="29"
                    r="24"
                    fill="none"
                    stroke="#1f5fe0"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray="150.8"
                    strokeDashoffset={
                      150.8 *
                      (1 -
                        (continuePractice.total > 0
                          ? Math.min(1, continuePractice.answered / continuePractice.total)
                          : 0))
                    }
                  />
                </svg>
                <strong className="absolute inset-0 grid place-items-center text-[13px] font-extrabold">
                  {continuePractice.total > 0
                    ? `${Math.round((continuePractice.answered / continuePractice.total) * 100)}%`
                    : continuePractice.answered}
                </strong>
              </span>
              <span className="min-w-0 flex-1">
                <small className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#1f5fe0]">Adhura hai</small>
                <strong className="my-[2px] block truncate text-[15.5px] font-bold leading-tight">
                  {continuePractice.title}
                </strong>
                <span className="text-[12.5px] font-medium text-[#5d6b82]">
                  {continuePractice.total > 0
                    ? `Sawal ${continuePractice.answered} / ${continuePractice.total}`
                    : `${continuePractice.answered} jawab bhare`}
                </span>
              </span>
              <span className="shrink-0 rounded-[10px] bg-[#1f5fe0] px-[16px] py-[11px] text-[13.5px] font-bold text-white">
                Resume
              </span>
            </a>
          </section>
        )}

        {/* Popular exams — sirf 4, asal catalog se */}
        <section aria-label="Popular exams">
          <div className="mb-[13px] mt-[26px] flex items-center justify-between">
            <h2 className="m-0 text-[16px] font-extrabold leading-tight tracking-[-0.2px]">Popular exams</h2>
            <a
              href="/pyq"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking('pyq', 'mobile_home_popular_view_all');
                }
              }}
              className="flex min-h-[36px] items-center gap-[3px] px-1 text-[13px] font-bold text-[#1f5fe0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
            >
              Sab dekho
              <ChevronRight className="h-[15px] w-[15px]" aria-hidden="true" />
            </a>
          </div>
          {mobilePopularExams.length === 0 ? (
            <div className="grid grid-cols-2 gap-[13px]" aria-label="Popular exams load ho rahe hain">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-[74px] animate-pulse rounded-[14px] bg-[#e8edf5]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-[13px]">
              {mobilePopularExams.map((exam) => (
                <a
                  key={exam.label}
                  href={`/${exam.route}`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(exam.route, 'mobile_home_popular_exam');
                    }
                  }}
                  className="flex items-center gap-[10px] rounded-[14px] border border-[#e3e8f1] bg-white p-[12px] shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                >
                  <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[10px] border border-[#c7d7f5] bg-[#eef3fd] text-[12.5px] font-extrabold text-[#1748b5]">
                    {exam.initials}
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-[14px] font-bold leading-[1.2]">{exam.label}</strong>
                    <small className="block truncate text-[11.5px] font-medium text-[#5d6b82]">
                      {exam.isTarget ? 'Target · ' : ''}{exam.papers > 0 ? `${exam.papers} papers` : exam.category}
                    </small>
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Answer sheets & tools — list, kam text */}
        <section aria-label="Answer sheets and tools">
          <div className="mb-[13px] mt-[26px]">
            <h2 className="m-0 text-[16px] font-extrabold leading-tight tracking-[-0.2px]">
              Answer sheets &amp; tools
            </h2>
          </div>
          <div className="overflow-hidden rounded-[14px] border border-[#e3e8f1] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
            {[
              { route: 'omr-sheet-pdf', label: 'OMR Sheet PDFs', badge: 'FREE', icon: <Download className="h-[20px] w-[20px]" aria-hidden="true" /> },
              { route: 'creator', label: 'Sheet Creator', badge: null, icon: <PenTool className="h-[20px] w-[20px]" aria-hidden="true" /> },
              { route: 'pyq/local-practice', label: 'Upload PDF Practice', badge: null, icon: <FileUp className="h-[20px] w-[20px]" aria-hidden="true" /> },
              { route: 'exam-planner', label: 'Exam Planner', badge: null, icon: <Calendar className="h-[20px] w-[20px]" aria-hidden="true" /> },
            ].map((tool, i) => (
              <a
                key={tool.route}
                href={`/${tool.route}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking(tool.route, 'mobile_home_tools');
                  }
                }}
                className={`flex min-h-[66px] items-center gap-[14px] px-[18px] py-[13px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1f5fe0] ${
                  i > 0 ? 'border-t border-[#e3e8f1]' : ''
                }`}
              >
                <span className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-[10px] bg-[#eef3fd] text-[#1f5fe0]">
                  {tool.icon}
                </span>
                <strong className="flex-1 text-[14.5px] font-semibold">{tool.label}</strong>
                {tool.badge && (
                  <span className="rounded-full bg-[#e4f6ea] px-[9px] py-[4px] text-[10.5px] font-bold text-[#16a34a]">
                    {tool.badge}
                  </span>
                )}
                <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[#8a97ad]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>

        {/* Test Pass slim — dark navy */}
        <a
          href="/test-pass"
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              trackOMREvent('test_pass_cta_clicked', { source: 'mobile_home_pass_strip' });
              navigateWithTracking('test-pass', 'mobile_home_pass_strip');
            }
          }}
          className="mt-[26px] flex items-center gap-[15px] rounded-[14px] bg-[#16233c] p-[16px] text-white shadow-[0_8px_20px_rgba(22,35,60,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16233c]"
        >
          <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[12px] border border-[#fbbf24]/35 bg-[#f59e0b]/[0.16] text-[#fbbf24]">
            <Crown className="h-[23px] w-[23px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-[16px] font-extrabold leading-tight">Test Pass</strong>
            <small className="text-[12.5px] font-medium text-[#b9c6de]">
              {pyqPapers.length + cbtPapers.length > 0
                ? `Saare ${pyqPapers.length + cbtPapers.length} papers unlock`
                : 'Saare papers unlock'}
            </small>
          </span>
          <span className="shrink-0 text-right">
            <strong className="block text-[19px] font-extrabold leading-tight">
              {isTestPassOfferActive() && <s className="mr-[5px] text-[13px] font-bold text-[#8a97a8]">₹149</s>}
              {testPassPriceLabel('teaching')}
            </strong>
            <small className="text-[12.5px] font-medium text-[#b9c6de]">
              {isTestPassOfferActive() ? 'New Year Offer · 6 mahine' : '6 mahine'}
            </small>
          </span>
        </a>

        {/* Your preparation — History / Planner / Saved */}
        <section aria-label="Your preparation">
          <div className="mb-[13px] mt-[26px]">
            <h2 className="m-0 text-[16px] font-extrabold leading-tight tracking-[-0.2px]">Your preparation</h2>
          </div>
          <div className="grid grid-cols-3 gap-[13px]">
            {[
              { route: 'results', label: 'History', icon: <History className="h-[22px] w-[22px]" aria-hidden="true" /> },
              { route: 'exam-planner', label: 'Planner', icon: <Calendar className="h-[22px] w-[22px]" aria-hidden="true" /> },
              { route: 'saved', label: 'Saved', icon: <Bookmark className="h-[22px] w-[22px]" aria-hidden="true" /> },
            ].map((item) => (
              <a
                key={item.route}
                href={`/${item.route}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking(item.route, 'mobile_home_prep');
                  }
                }}
                className="flex flex-col items-center gap-[9px] rounded-[14px] border border-[#e3e8f1] bg-white px-[6px] pb-[15px] pt-[18px] text-[13px] font-bold shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
              >
                <span className="grid h-[42px] w-[42px] place-items-center rounded-[11px] bg-[#eef3fd] text-[#1f5fe0]">
                  {item.icon}
                </span>
                {item.label}
              </a>
            ))}
          </div>
        </section>
      </div>

      {/* ================================================================== */}
      {/* DESKTOP HOMEPAGE — clean realistic preview layout (md+)            */}
      {/* ================================================================== */}
      {/* Desktop homepage — redesign file same-to-same, mobile upar wala hi hai */}
      <DesktopHomeRedesign
        pyqCount={pyqPapers.length}
        cbtCount={cbtPapers.length}
        pdfCount={ALL_EXAM_STATIC_OMR_PDFS.length + BLANK_STATIC_OMR_PDFS.length}
        onNavigate={navigateWithTracking}
        onStartPractice={onStartPractice}
      />
    </div>
  );
};

export default HomePage;
