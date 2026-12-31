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
import { MobileHeroCarousel } from '../components/home/MobileHeroCarousel';
import { HandwrittenNotesSection } from '../components/home/HandwrittenNotesSection';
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

        {/* Banner carousel — realistic OMR sheet / CBT window / Test Pass card */}
        <div className="mt-[16px]">
          <MobileHeroCarousel
            onNavigate={(route) => navigateWithTracking(route, 'mobile_hero_banner')}
            liveLineFor={(bannerId) => {
              if (pyqPapers.length + cbtPapers.length === 0) return null;
              if (bannerId === 'omr-practice') return `${pyqPapers.length + cbtPapers.length} papers live.`;
              if (bannerId === 'pyq-library') return `${pyqPapers.length} papers live.`;
              if (bannerId === 'cbt-demo') return `${cbtPapers.length} tests live.`;
              if (bannerId === 'test-pass') return `${pyqPapers.length + cbtPapers.length} papers live.`;
              return null;
            }}
          />
        </div>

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
                {stat.value === null ? '—' : stat.value}
                {stat.suffix && <span className="text-[#1f5fe0]">{stat.suffix}</span>}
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

        {/* Handwritten Notes - preview jaisa notebook section */}
        <HandwrittenNotesSection variant="mobile" />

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
      <div className="omr-mobile-design-font hidden bg-[#f4f6fa] text-[#1a2436] md:block">
        <div className="ow-container space-y-10 py-10">
          <p className="sr-only">
            Practice Your Exam Papers with Free OMR Sheets, PYQ Papers and CBT Tests on OMRWallah.
          </p>
          <MobileHeroCarousel
            desktop
            onNavigate={(route) => navigateWithTracking(route, 'desktop_hero_banner')}
            liveLineFor={(bannerId) => {
              if (pyqPapers.length + cbtPapers.length === 0) return null;
              if (bannerId === 'omr-practice') return `${pyqPapers.length + cbtPapers.length} papers live.`;
              if (bannerId === 'pyq-library') return `${pyqPapers.length} papers live.`;
              if (bannerId === 'cbt-demo') return `${cbtPapers.length} tests live.`;
              if (bannerId === 'test-pass') return `${pyqPapers.length + cbtPapers.length} papers live.`;
              return null;
            }}
          />

          {/* Count strip — asal catalog count */}
          <div
            className="grid grid-cols-4 rounded-[16px] border border-[#e3e8f1] bg-white px-6 py-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
            aria-label="Live papers count"
          >
            {[
              { value: pyqPapers.length + cbtPapers.length, suffix: '+', label: 'Papers live' },
              { value: pyqPapers.length, suffix: '', label: 'PYQ · OMR' },
              { value: cbtPapers.length, suffix: '', label: 'CBT tests' },
              { value: ALL_EXAM_STATIC_OMR_PDFS.length + BLANK_STATIC_OMR_PDFS.length, suffix: '', label: 'OMR sheet PDFs (exam + blank)' },
            ].map((stat, i) => (
              <div key={stat.label} className={`text-center ${i > 0 ? 'border-l border-[#e3e8f1]' : ''}`}>
                <strong className="block text-[28px] font-extrabold leading-tight tracking-[-0.6px] tabular-nums">
                  {stat.value > 0 ? stat.value : '—'}
                  {stat.suffix && <span className="text-[#1f5fe0]">{stat.suffix}</span>}
                </strong>
                <small className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#5d6b82]">
                  {stat.label}
                </small>
              </div>
            ))}
          </div>

          {/* Choose your practice */}
          <section aria-label="Choose your practice">
            <h2 className="m-0 mb-5 text-[22px] font-extrabold tracking-[-0.4px]">Choose your practice</h2>
            <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
              <a
                href="/practice"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('practice', 'desktop_home_omr_card');
                  }
                }}
                className="relative flex min-h-[168px] flex-col gap-4 rounded-[16px] bg-[#1f5fe0] p-6 text-white shadow-[0_8px_20px_rgba(23,72,181,0.22)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
              >
                <span className="absolute right-5 top-5 grid h-8 w-8 place-items-center rounded-full bg-white text-[#1f5fe0]">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="grid h-[52px] w-[52px] place-items-center rounded-[12px] bg-white/[0.16] text-white">
                  <BubbleGridIcon className="h-[27px] w-[27px]" />
                </span>
                <span>
                  <strong className="block text-[17px] font-bold leading-tight">OMR Practice</strong>
                  <small className="text-[13.5px] font-medium text-[#c7d7f5]">Bubble bharo · turant result</small>
                </span>
              </a>
              {[
                {
                  route: 'cbt',
                  label: 'CBT Practice',
                  sub: cbtPapers.length > 0 ? `${cbtPapers.length} tests · exam jaisa` : 'Exam jaisa',
                  icon: <Monitor className="h-[26px] w-[26px]" aria-hidden="true" />,
                  source: 'desktop_home_cbt_card',
                },
                {
                  route: 'pyq',
                  label: 'PYQ Papers',
                  sub: pyqPapers.length > 0 ? `${pyqPapers.length} purane papers` : 'Purane papers',
                  icon: <Layers className="h-[26px] w-[26px]" aria-hidden="true" />,
                  source: 'desktop_home_pyq_card',
                },
                {
                  route: 'mock-tests',
                  label: 'Mock Tests',
                  sub: 'Timer ke saath',
                  icon: <Clock className="h-[26px] w-[26px]" aria-hidden="true" />,
                  source: 'desktop_home_mock_card',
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
                  className="relative flex min-h-[168px] flex-col gap-4 rounded-[16px] border border-[#e3e8f1] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                >
                  <span className="absolute right-5 top-5 grid h-8 w-8 place-items-center rounded-full border border-[#e3e8f1] bg-white text-[#8a97ad]">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="grid h-[52px] w-[52px] place-items-center rounded-[12px] bg-[#eef3fd] text-[#1f5fe0]">
                    {card.icon}
                  </span>
                  <span>
                    <strong className="block text-[17px] font-bold leading-tight">{card.label}</strong>
                    <small className="text-[13.5px] font-medium text-[#5d6b82]">{card.sub}</small>
                  </span>
                </a>
              ))}
            </div>
          </section>

          {/* Handwritten Notes - preview jaisa notebook section */}
          <HandwrittenNotesSection variant="desktop" />

          {/* Popular exams + Continue practice */}
          <div className="grid gap-10 xl:grid-cols-3">
            <section aria-label="Popular exams" className={continuePractice ? 'xl:col-span-2' : 'xl:col-span-3'}>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="m-0 text-[22px] font-extrabold tracking-[-0.4px]">Popular exams</h2>
                <a
                  href="/pyq"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('pyq', 'desktop_home_popular_view_all');
                    }
                  }}
                  className="flex items-center gap-1 text-[13.5px] font-bold text-[#1f5fe0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                >
                  Sab dekho
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
              <div className={`grid gap-5 sm:grid-cols-2 ${continuePractice ? '' : 'xl:grid-cols-4'}`}>
                {mobilePopularExams.map((exam) => (
                  <a
                    key={exam.label}
                    href={`/${exam.route}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(exam.route, 'desktop_home_popular_exam');
                      }
                    }}
                    className="flex items-center gap-4 rounded-[16px] border border-[#e3e8f1] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                  >
                    <span className="grid h-[48px] w-[48px] shrink-0 place-items-center rounded-[11px] border border-[#c7d7f5] bg-[#eef3fd] text-[15px] font-extrabold text-[#1748b5]">
                      {exam.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-[16px] font-bold leading-tight">{exam.label}</strong>
                      <small className="block truncate text-[13px] font-medium text-[#5d6b82]">
                        {exam.isTarget ? 'Target · ' : ''}{exam.papers > 0 ? `${exam.papers} papers · ${exam.category}` : exam.category}
                      </small>
                    </span>
                    <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[#8a97ad]" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </section>

            {continuePractice && (
              <section aria-label="Continue practice">
                <h2 className="m-0 mb-5 text-[22px] font-extrabold tracking-[-0.4px]">Continue practice</h2>
                <a
                  href={`/pyq/${continuePractice.examSlug}/${continuePractice.slug}/practice`}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(
                        `pyq/${continuePractice.examSlug}/${continuePractice.slug}/practice`,
                        'desktop_home_continue_practice'
                      );
                    }
                  }}
                  className="flex items-center gap-5 rounded-[16px] border border-[#e3e8f1] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                >
                  <span className="relative h-[64px] w-[64px] shrink-0" aria-hidden="true">
                    <svg width="64" height="64" viewBox="0 0 58 58" className="-rotate-90">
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
                    <strong className="absolute inset-0 grid place-items-center text-[14px] font-extrabold">
                      {continuePractice.total > 0
                        ? `${Math.round((continuePractice.answered / continuePractice.total) * 100)}%`
                        : continuePractice.answered}
                    </strong>
                  </span>
                  <span className="min-w-0 flex-1">
                    <small className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#1f5fe0]">Adhura hai</small>
                    <strong className="my-[2px] block truncate text-[16px] font-bold leading-tight">
                      {continuePractice.title}
                    </strong>
                    <span className="text-[13px] font-medium text-[#5d6b82]">
                      {continuePractice.total > 0
                        ? `Sawal ${continuePractice.answered} / ${continuePractice.total}`
                        : `${continuePractice.answered} jawab bhare`}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#1f5fe0] px-5 py-3 text-[14px] font-bold text-white">
                    Resume
                  </span>
                </a>
              </section>
            )}
          </div>

          {/* Tools + Your preparation */}
          <div className="grid gap-10 xl:grid-cols-3">
            <section aria-label="Answer sheets and tools" className="xl:col-span-2">
              <h2 className="m-0 mb-5 text-[22px] font-extrabold tracking-[-0.4px]">Answer sheets &amp; tools</h2>
              <div className="overflow-hidden rounded-[16px] border border-[#e3e8f1] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
                {[
                  { route: 'omr-sheet-pdf', label: 'OMR Sheet PDFs', sub: `${ALL_EXAM_STATIC_OMR_PDFS.length} exam + ${BLANK_STATIC_OMR_PDFS.length} blank sheet`, badge: 'FREE', icon: <Download className="h-[22px] w-[22px]" aria-hidden="true" /> },
                  { route: 'creator', label: 'Sheet Creator', sub: 'Apni sheet khud banao', badge: null, icon: <PenTool className="h-[22px] w-[22px]" aria-hidden="true" /> },
                  { route: 'pyq/local-practice', label: 'Upload PDF Practice', sub: 'Apne paper par practice', badge: null, icon: <FileUp className="h-[22px] w-[22px]" aria-hidden="true" /> },
                  { route: 'exam-planner', label: 'Exam Planner', sub: 'Roz ka plan, ek jagah', badge: null, icon: <Calendar className="h-[22px] w-[22px]" aria-hidden="true" /> },
                ].map((tool, i) => (
                  <a
                    key={tool.route}
                    href={`/${tool.route}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(tool.route, 'desktop_home_tools');
                      }
                    }}
                    className={`flex min-h-[76px] items-center gap-4 px-6 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1f5fe0] ${
                      i > 0 ? 'border-t border-[#e3e8f1]' : ''
                    }`}
                  >
                    <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[11px] bg-[#eef3fd] text-[#1f5fe0]">
                      {tool.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[15.5px] font-semibold leading-tight">{tool.label}</strong>
                      <small className="text-[13px] font-medium text-[#5d6b82]">{tool.sub}</small>
                    </span>
                    {tool.badge && (
                      <span className="rounded-full bg-[#e4f6ea] px-2.5 py-1 text-[11px] font-bold text-[#16a34a]">
                        {tool.badge}
                      </span>
                    )}
                    <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[#8a97ad]" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </section>

            <section aria-label="Your preparation">
              <h2 className="m-0 mb-5 text-[22px] font-extrabold tracking-[-0.4px]">Your preparation</h2>
              <div className="grid grid-cols-3 gap-5">
                {[
                  { route: 'results', label: 'History', sub: 'Apne tests', icon: <History className="h-[24px] w-[24px]" aria-hidden="true" /> },
                  { route: 'exam-planner', label: 'Planner', sub: 'Aaj ka plan', icon: <Calendar className="h-[24px] w-[24px]" aria-hidden="true" /> },
                  { route: 'saved', label: 'Saved Sheets', sub: 'Apni banayi sheets', icon: <Bookmark className="h-[24px] w-[24px]" aria-hidden="true" /> },
                ].map((item) => (
                  <a
                    key={item.route}
                    href={`/${item.route}`}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking(item.route, 'desktop_home_prep');
                      }
                    }}
                    className="flex flex-col items-center gap-2.5 rounded-[16px] border border-[#e3e8f1] bg-white px-3 py-6 text-center shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                  >
                    <span className="grid h-[48px] w-[48px] place-items-center rounded-[12px] bg-[#eef3fd] text-[#1f5fe0]">
                      {item.icon}
                    </span>
                    <strong className="text-[14.5px] font-bold leading-tight">{item.label}</strong>
                    <small className="-mt-1.5 text-[12px] font-medium text-[#5d6b82]">{item.sub}</small>
                  </a>
                ))}
              </div>
            </section>
          </div>

          {/* Test Pass — flat dark panel, plan card andar nahi (safed card alag) */}
          <section aria-label="Test Pass">
            <div className="mb-5 flex items-center gap-4">
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[12px] bg-[#16233c] text-[#fbbf24]">
                <Crown className="h-[26px] w-[26px]" aria-hidden="true" />
              </span>
              <span>
                <h2 className="m-0 text-[22px] font-extrabold tracking-[-0.4px]">Test Pass</h2>
                <small className="text-[13.5px] font-medium text-[#5d6b82]">
                  {`Ek pass · saare ${pyqPapers.length + cbtPapers.length} papers unlock · ek baar payment, auto-renew nahi`}
                </small>
              </span>
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              {[
                {
                  name: 'Teaching',
                  price: testPassPriceLabel('teaching'),
                  regularPrice: getTestPassPrice('teaching').isOffer ? '₹149' : null,
                  popular: true,
                  points: ['CTET + MP TET ke saare papers', 'OMR + CBT dono mode', 'Turant result + analysis'],
                },
                {
                  name: 'All Govt Exams',
                  price: testPassPriceLabel('all-govt'),
                  regularPrice: getTestPassPrice('all-govt').isOffer ? '₹299' : null,
                  popular: false,
                  points: [
                    `Saare ${pyqPapers.length + cbtPapers.length} papers unlock`,
                    'Har exam · OMR + CBT',
                    'Naye papers bhi shamil',
                  ],
                },
              ].map((plan) => (
                <a
                  key={plan.name}
                  href="/test-pass"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('test_pass_cta_clicked', { source: 'desktop_home_pass_card' });
                      navigateWithTracking('test-pass', 'desktop_home_pass_card');
                    }
                  }}
                  className={`relative rounded-[16px] border bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] ${
                    plan.popular ? 'border-[#f59e0b] shadow-[0_0_0_1px_#f59e0b]' : 'border-[#e3e8f1]'
                  }`}
                >
                  {plan.popular && (
                    <span className="absolute -top-[11px] right-6 rounded-[6px] bg-[#f59e0b] px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-white">
                      Popular
                    </span>
                  )}
                  <span className="flex items-center justify-between gap-4">
                    <strong className="text-[17px] font-bold">{plan.name}</strong>
                    <span className="text-[26px] font-extrabold tracking-[-0.6px]">
                      {plan.regularPrice && (
                        <s className="mr-[6px] text-[16px] font-bold text-[#8a97a8]">{plan.regularPrice}</s>
                      )}
                      {plan.price} <small className="text-[13px] font-semibold text-[#5d6b82]">/ 6 mahine</small>
                      {plan.regularPrice && (
                        <small className="ml-[6px] rounded-[6px] bg-[#c62828] px-[7px] py-[3px] align-middle text-[10px] font-extrabold uppercase tracking-[0.04em] text-white">
                          New Year Offer
                        </small>
                      )}
                    </span>
                  </span>
                  <span className="mt-4 grid gap-2.5">
                    {plan.points.map((point) => (
                      <span key={point} className="flex items-center gap-2.5 text-[14px] font-medium text-[#3d4c68]">
                        <CheckCircle2 className="h-[17px] w-[17px] shrink-0 text-[#16a34a]" aria-hidden="true" />
                        {point}
                      </span>
                    ))}
                  </span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className="hidden space-y-10 pb-10 md:block">
        {/* 2. QUICK OMR PDF DOWNLOAD CARDS (50/100/150/200 Qs - 1 row desktop, 2x2 mobile) */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3.5">
            <div>
              <div className="ow-kicker">Blank sheets</div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                OMR PDF downloads
              </h2>
            </div>
            <a
              href="/blank-omr-sheet-pdf"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking('blank-omr-sheet-pdf', 'quick_pdf_view_all');
                }
              }}
              className="text-xs font-bold text-[#047857] hover:text-[#047857] inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer transition-colors"
            >
              <span>View All Sheets (25–200 Qs)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
            {[
              {
                q: 50,
                mins: 45,
                cols: '2 Cols',
                desc: 'Quick chapter & topic drill',
                href: '/pdfs/omr-sheet-50-questions.pdf',
                file: 'omr-sheet-50-questions.pdf',
              },
              {
                q: 100,
                mins: 90,
                cols: '4 Cols',
                desc: 'SSC CGL, Railway & Banking',
                href: '/pdfs/omr-sheet-100-questions.pdf',
                file: 'omr-sheet-100-questions.pdf',
              },
              {
                q: 150,
                mins: 150,
                cols: '5 Cols',
                desc: 'CTET, UPTET & State TETs',
                href: '/pdfs/omr-sheet-150-questions.pdf',
                file: 'omr-sheet-150-questions.pdf',
              },
              {
                q: 200,
                mins: 180,
                cols: '5 Cols',
                desc: 'NEET legacy (pre-2025) & comprehensive mocks',
                href: '/pdfs/omr-sheet-200-questions.pdf',
                file: 'omr-sheet-200-questions.pdf',
              },
            ].map((s) => (
              <div
                key={s.q}
                className="p-3.5 sm:p-4 rounded-xl border border-slate-200/90 bg-white hover:border-emerald-300 transition-all flex flex-col justify-between gap-3 shadow-2xs hover:shadow-xs group"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-base sm:text-lg font-black text-[#0F172A] tabular-nums">
                      {s.q} Questions
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#047857] bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60 tabular-nums">
                      {s.mins}m
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                    {s.cols} • Standard A4 PDF
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug line-clamp-1">
                    {s.desc}
                  </p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <a
                    href={s.href}
                    download={s.file}
                    onClick={() => {
                      trackOMREvent('pdf_downloaded', {
                        template_id: `blank-${s.q}q`,
                        exam_type: 'blank',
                        question_count: s.q,
                        options_count: 4,
                        source_page: 'home_quick_pdf_card',
                        action_type: 'static_pdf',
                      });
                      setLastDownloadSource('home_quick_pdf_card');
                      setLastDownloadedQ(s.q);
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Download PDF</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      trackOMREvent('homepage_interaction', {
                        section_name: `quick_card_online_practice_${s.q}q`,
                        target_route: 'practice',
                      });
                      if (onStartPractice) {
                        onStartPractice({
                          id: `blank-${s.q}q-practice`,
                          name: `Blank ${s.q}Q Practice Sheet`,
                          questionsCount: s.q,
                          durationMinutes: s.mins,
                          optionsCount: 4,
                          examType: 'blank',
                        });
                      } else {
                        onNavigate('practice');
                      }
                    }}
                    className="w-full text-center text-[11px] font-bold text-[#047857] hover:text-[#047857] transition-colors cursor-pointer py-0.5"
                  >
                    Online Practice →
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Toast feedback after quick PDF download */}
          {lastDownloadedQ !== null && (
            <div
              role="status"
              aria-live="polite"
              className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-300/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-950"
            >
              <span className="leading-snug">
                <strong>Your OMR sheet is ready!</strong> Ab isi format me online practice karein — bina print kiye, timer, digital OMR bubbles aur instant scorecard ke saath.
              </span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const durationMinutes =
                      lastDownloadedQ === 50
                        ? 45
                        : lastDownloadedQ === 100
                        ? 90
                        : lastDownloadedQ === 150
                        ? 150
                        : 180;
                    trackOMREvent('post_download_practice_clicked', {
                      template_id: `blank-${lastDownloadedQ}q`,
                      exam_type: 'blank',
                      question_count: lastDownloadedQ,
                      options_count: 4,
                      duration_minutes: durationMinutes,
                      source_page: lastDownloadSource,
                      target_route: 'practice',
                    });
                    if (onStartPractice) {
                      onStartPractice({
                        id: `blank-${lastDownloadedQ}q-practice`,
                        name: `Blank ${lastDownloadedQ}Q Practice Sheet`,
                        questionsCount: lastDownloadedQ,
                        durationMinutes,
                        optionsCount: 4,
                        examType: 'blank',
                      });
                    } else {
                      onNavigate('practice');
                    }
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>{`Start free practice (${lastDownloadedQ}Q) →`}</span>
                </button>
                <a
                  href="/pyq/local-practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('local_practice_cta_clicked', {
                        source:
                          lastDownloadSource === 'home_branded_preview'
                            ? 'post_download_home_branded_preview'
                            : 'post_download_home',
                        source_page: lastDownloadSource,
                        question_count: lastDownloadedQ,
                        target_route: 'pyq/local-practice',
                      });
                      onNavigate('pyq/local-practice');
                    }
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-[#047857] hover:bg-emerald-100/60 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileUp className="w-3 h-3" />
                  <span>Upload Your Own Question Paper</span>
                </a>
                <a
                  href="/test-pass"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('test_pass_cta_clicked', {
                        source: 'post_download',
                        source_page: lastDownloadSource,
                        question_count: lastDownloadedQ,
                        target_route: 'test-pass',
                      });
                      onNavigate('test-pass');
                    }
                  }}
                  className="min-h-[36px] max-w-full px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Test Pass {testPassPriceLabel('teaching')} se{isTestPassOfferActive() ? ' (New Year Offer, regular ₹149)' : ''} — Live Papers</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => setLastDownloadedQ(null)}
                  aria-label="Dismiss feedback"
                  className="p-1.5 text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Branded A4 OMR Sheet Visual Preview (uses real optimized WebP asset) */}
          <figure className="mt-4 p-3.5 sm:p-5 rounded-2xl bg-white border border-emerald-200/80 shadow-2xs flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <a
              href="/pdfs/omr-sheet-100-questions.pdf"
              download="omr-sheet-100-questions.pdf"
              onClick={() => {
                trackOMREvent('pdf_downloaded', {
                  template_id: 'blank-100q',
                  exam_type: 'blank',
                  question_count: 100,
                  options_count: 4,
                  source_page: 'home_branded_preview',
                  action_type: 'static_pdf',
                });
                setLastDownloadSource('home_branded_preview');
                setLastDownloadedQ(100);
              }}
              aria-label="Download OMRWallah 100 questions blank A4 OMR sheet PDF"
              className="shrink-0 w-[132px] sm:w-[144px] bg-slate-50 p-1.5 rounded-xl border border-slate-200 hover:border-[#047857] shadow-xs transition-colors"
            >
              <img
                src="/images/omr/omrwallah-omr-sheet-preview.webp"
                alt="OMRWallah 100 questions printable A4 blank OMR answer sheet preview with A-D bubbles, roll number grid, and corner timing marks"
                width={600}
                height={849}
                loading="lazy"
                decoding="async"
                className="w-full h-auto rounded-lg block bg-white"
              />
            </a>
            <figcaption className="min-w-0 text-center sm:text-left space-y-2 flex-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#047857]">
                <img
                  src="/images/omrwallah-logo.png"
                  alt=""
                  aria-hidden="true"
                  width={18}
                  height={18}
                  loading="lazy"
                  className="w-4.5 h-4.5 rounded-full object-contain shrink-0"
                />
                <span>Official OMRWallah A4 Print Preview</span>
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-snug">
                100-question A4 OMR sheet
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl line-clamp-2">
                A4 size, roll-number grid, A–D bubble. Print karo ya browser me practice karo.</p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <a
                  href="/pdfs/omr-sheet-100-questions.pdf"
                  download="omr-sheet-100-questions.pdf"
                  onClick={() => {
                    trackOMREvent('pdf_downloaded', {
                      template_id: 'blank-100q',
                      exam_type: 'blank',
                      question_count: 100,
                      options_count: 4,
                      source_page: 'home_branded_preview',
                      action_type: 'static_pdf',
                    });
                    setLastDownloadSource('home_branded_preview');
                    setLastDownloadedQ(100);
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Download 100Q A4 PDF</span>
                </a>
                <a
                  href="/creator"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('creator', 'home_branded_preview_creator');
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Customize in Creator</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </figcaption>
          </figure>
        </section>

        {/* ================================================================== */}
        {/* 3. 'START YOUR PREPARATION' (6 CARDS - 2 COLS MOBILE)              */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="max-w-2xl mb-3.5">
            <div className="ow-kicker">Practice</div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
              Start practice
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed line-clamp-2">
              Apne hisab se mode chuno — demo free, baki papers Test Pass se.</p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
            {[
              {
                title: 'Upload Question Paper',
                desc: 'Practice your own coaching or previous year PDF with digital OMR bubbles.',
                route: 'pyq/local-practice',
                href: '/pyq/local-practice',
                icon: Upload,
                badge: 'Local PDF',
              },
              {
                title: 'Online OMR Practice',
                desc: 'Fill interactive OMR bubbles with countdown timer & instant verified score.',
                route: 'practice',
                href: '/practice',
                icon: PenTool,
                badge: 'Interactive',
              },
              {
                title: 'OMR Sheet Creator',
                desc: 'Generate print-ready 5 to 200 question sheets with custom roll numbers.',
                route: 'creator',
                href: '/creator',
                icon: Layers,
                badge: 'Printable A4',
              },
              {
                title: 'PYQ Library',
                desc: 'Browse authentic previous year question papers in split-view mode.',
                route: 'pyq',
                href: '/pyq',
                icon: BookOpen,
                badge: catalogReady ? `${pyqPapers.length} Papers` : 'Load ho raha hai…',
              },
              {
                title: 'CBT Practice',
                desc: 'Computer-based test simulator with 5-state palette in English & Hindi.',
                route: 'cbt',
                href: '/cbt',
                icon: Monitor,
                badge: catalogReady ? `${cbtPapers.length} Tests` : 'Load ho raha hai…',
              },
              {
                title: 'Mock Tests & Drills',
                desc: 'Full-length, subject-wise, topic-wise and customized test series.',
                route: 'mock-tests',
                href: '/mock-tests',
                icon: ClipboardList,
                badge: catalogReady ? `${mockTests.length} Mock${mockTests.length === 1 ? '' : 's'}` : 'Load ho raha hai…',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <a
                  key={card.route}
                  href={card.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(card.route, `home_start_prep_${card.route.replace('/', '_')}`);
                    }
                  }}
                  className="p-3 sm:p-4 rounded-xl border border-slate-200/90 bg-white hover:border-emerald-300 hover:bg-emerald-50/20 transition-all flex flex-col justify-between gap-3 shadow-2xs hover:shadow-xs group cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-[#047857] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-bold text-[#047857] bg-emerald-50 px-1.5 py-0.5 rounded truncate">
                        {card.badge}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] group-hover:text-[#047857] transition-colors leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-600 leading-snug line-clamp-2">
                      {card.desc}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#047857] group-hover:text-[#047857] inline-flex items-center gap-1">
                    Open Mode <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        {/* ================================================================== */}
        {/* 4. CUSTOM MOCK BANNER                                              */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="p-4 sm:p-5 rounded-2xl bg-[#0F172A] text-white border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-emerald-400 shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Targeted Preparation
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  Create Your Custom Mock Test — Tailored to Your Syllabus
                </h3>
                <p className="text-xs text-slate-300 max-w-2xl">
                  Choose your target exam, specific subjects, question mix, and negative marking rules for private personalized practice.
                </p>
              </div>
            </div>

            <a
              href="/mock-tests/custom"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking('mock-tests/custom', 'home_custom_mock_banner');
                }
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 transition-colors shadow-sm cursor-pointer self-start md:self-center"
            >
              <span>Build Custom Mock</span>
              <ArrowRight className="w-4 h-4 text-white" />
            </a>
          </div>
        </section>

        {/* ================================================================== */}
        {/* LOCAL PDF OMR PRACTICE SECTION (PROMINENT MOBILE-FIRST)            */}
        {/* ================================================================== */}
        <section className="ow-container scroll-mt-20" id="local-pdf-practice">
          <div className="p-5 sm:p-7 rounded-2xl bg-white border-2 border-emerald-300/80 shadow-xs space-y-6">
            {/* Header & Primary CTA */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-[#047857] text-[11px] font-extrabold uppercase tracking-wider border border-emerald-200/90">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#047857]" />
                  <span>100% Free • Browser-Local • Zero Upload Privacy</span>
                </div>
                <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#0F172A] tracking-tight">
                  Apna paper upload karo.
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed line-clamp-2">
                  Koi bhi paper chuno, digital OMR ke saath timed practice karo.</p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <a
                  href="/pyq/local-practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking('pyq/local-practice', 'home_local_pdf_section_primary');
                    }
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <FileUp className="w-4 h-4 shrink-0" />
                  <span>Upload PDF &amp; Start Practice</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            {/* Workflow Visual: Upload PDF → Fill Digital OMR → Check Result */}
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                <span>Kaise Kaam Karta Hai — 3 Simple Steps</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {/* Step 1 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100/80 text-[#047857] flex items-center justify-center font-bold">
                      <FileUp className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[11px] font-black text-[#047857] bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                      STEP 1
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Upload PDF</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    PDF browser me khulta hai — server par upload nahi hota.</p>
                </div>

                {/* Step 2 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100/80 text-[#047857] flex items-center justify-center font-bold">
                      <PenTool className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[11px] font-black text-[#047857] bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                      STEP 2
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Fill Digital OMR</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Ek taraf PDF, dusri taraf OMR bubble. Timer + palette saath.</p>
                </div>

                {/* Step 3 */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100/80 text-[#047857] flex items-center justify-center font-bold">
                      <CheckCircle2 className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[11px] font-black text-[#047857] bg-white px-2 py-0.5 rounded-md border border-emerald-200">
                      STEP 3
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">Check Result</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Submit par score, time aur galtiyan turant dekho.</p>
                </div>
              </div>
            </div>

            {/* Answer Key Explanation (True Existing Behaviour - No False Promise) */}
            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-col sm:flex-row items-start gap-3.5">
              <div className="w-8 h-8 rounded-lg bg-white border border-emerald-300 text-[#047857] flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                <FileCheck className="w-4 h-4" />
              </div>
              <div className="space-y-1 text-xs">
                <div className="font-extrabold text-[#0F172A] text-xs sm:text-sm">
                  Answer Key Zaroori Hai Kya? (Sach aur Imaandar Niyam)
                </div>
                <p className="text-slate-700 leading-relaxed">
                  <strong>Answer key 100% optional hai:</strong> Agar aapke paas question paper ki answer key hai aur aap use setup mein paste karte hain (jaise <code>1:A, 2:B, 3:C...</code>), toh system instant positive marks, negative marks aur verified score calculate karega.
                </p>
                <p className="text-slate-700 leading-relaxed">
                  <strong>Bina answer key ke score nahi banta:</strong> Kyunki aapka PDF private hai, system ko sahi uttar nahi pata hota. Bina key ke bhi aapka poora timed bubbling test, question-wise response aur time taken record hoga taaki aap baad mein answer sheet se khud milan kar sakein. Hum koi jhootha score estimate nahi banate.
                </p>
              </div>
            </div>

            {/* Privacy & Feature Footer Chips */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-slate-500 font-semibold border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="flex items-center gap-1 text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
                  Zero server upload
                </span>
                <span className="flex items-center gap-1 text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
                  4 &amp; 5 Options (A–D / A–E)
                </span>
                <span className="flex items-center gap-1 text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
                  Custom Negative Marking (+1/-0.25, +1/-0.33, +2/-0.5)
                </span>
                <span className="flex items-center gap-1 text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" />
                  No login required
                </span>
              </div>

              <a
                href="/pyq/local-practice"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('pyq/local-practice', 'home_local_pdf_section_text_link');
                  }
                }}
                className="text-[#047857] hover:text-[#065F46] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Practice Studio</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 5. FREE KIT BANNER (ATTRACTIVE & NO POPUP)                         */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/50 to-amber-50/50 border border-emerald-200/90 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0 shadow-2xs">
                <Gift className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#047857]">
                  <span>100% Free Downloads • No Signup</span>
                </div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] leading-snug">
                  Muft Exam Kit Download Karo — Planner + CDP Sheet + Must Know Topics
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600">
                  CTET • UPTET • REET • MP Police ke liye 5 printable A4 PDFs ek sath.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
              <a
                href="/free-kit"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('free-kit', 'home_free_kit_banner');
                  }
                }}
                className="min-h-[40px] px-3.5 py-2 bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold rounded-xl shrink-0 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <span>Free Kit (5 PDFs)</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <a
                href="/exam-planner"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('exam-planner', 'home_planner_banner');
                  }
                }}
                className="min-h-[40px] px-3 py-2 bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl shrink-0 transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Exam Planner (₹79)</span>
              </a>
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 5b. EXAM PLANNER PRICING TEASER (AMBER #F59E0B FOR PAID / PLANNER) */}
        {/* ================================================================== */}
        <section className="ow-container">
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50/45 via-white to-emerald-50/25 border border-amber-300/85 shadow-2xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                  <span className="text-amber-800">Printable Paid PDF • Live Razorpay Checkout</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-[#047857]">Free 12-Page Sample Live</span>
                </div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                  Exam Planner — Padhai Ka Naksha (Printable A4 PDF)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed line-clamp-2">
                  Roz kya padhna hai, dohrai kab karni hai, aur mock test ki galtiyan kahan likhni hain — sab ek jagah. OMR tools, Local PDF practice &amp; the demo paper in live-paper exams stay free.
                </p>
              </div>

              <a
                href="/exam-planner"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('exam-planner', 'home_planner_teaser_cta');
                  }
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 transition-colors shadow-xs cursor-pointer self-start sm:self-center"
              >
                <span>View Details &amp; Free Sample</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            {/* Teaser Cards with Amber highlights for upcoming paid pricing */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/90 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A]">Basic Planner</h3>
                    <span className="text-[10px] font-semibold text-amber-800">
                      One-Time PDF • Live Razorpay Checkout
                    </span>
                  </div>
                  <span className="text-base font-black text-[#0F172A] font-mono">₹79</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1">
                  <li>• 30 din ka padhai plan (47 pages A4 PDF)</li>
                  <li>• Revision tracker (1-7-30 din ki dohrai)</li>
                  <li>• 20 mock test record + galti diary</li>
                  <li>• Aakhiri 7 din ka revision blueprint</li>
                </ul>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-amber-300 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-extrabold text-[#0F172A]">Complete Bundle</h3>
                      <span className="text-[10px] font-bold text-slate-900 bg-[#F59E0B] px-1.5 py-0.5 rounded">
                        Best Value
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-amber-800">
                      One-Time Bundle (2 PDF) • Live Razorpay Checkout
                    </span>
                  </div>
                  <span className="text-base font-black text-amber-700 font-mono">₹149</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1">
                  <li>• 97 page planner (30/60/90 din ke formats)</li>
                  <li>• 30 page CDP One-Liner Sheet (100 one-liners)</li>
                  <li>• PYQ tracker + 40 mock test record sheets</li>
                  <li>• Exam-day checklist &amp; documents list</li>
                </ul>
              </div>
            </div>

            {/* Truthful Note (No fake guarantees) */}
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              <strong>Saaf baat:</strong> Yeh planner padhai ko vyavasthit karne ka sadhan hai, safalta ki guarantee nahi deta. Basic (₹79) aur Complete Bundle (₹149) ka checkout Razorpay ke through <a href="/exam-planner" onClick={(e) => { if (!e.ctrlKey && !e.metaKey && e.button === 0) { e.preventDefault(); navigateWithTracking('exam-planner', 'home_planner_note_cta'); } }} className="text-[#047857] font-bold hover:underline">/exam-planner</a> par live hai — kharidne se pehle 12-page free sample bhi dekh sakte hain.
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 5c. TEST PASS PRICING TEASER (LIVE PAPERS ONLY — HONEST COPY)     */}
        {/* ================================================================== */}
        <section className="ow-container ow-cv-auto" aria-labelledby="home-test-pass-heading">
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50/60 via-white to-amber-50/40 border border-emerald-300/85 shadow-2xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                  <span className="text-[#047857]">PYQ PDF + Digital OMR + CBT</span>
                  <span className="text-slate-400">•</span>
                  <span className="text-amber-800">One-Time Payment • No Auto-Renewal</span>
                </div>
                <h2
                  id="home-test-pass-heading"
                  className="text-lg sm:text-2xl font-extrabold text-[#0F172A] tracking-tight"
                >
                  Test Pass — Live PYQ Papers Unlock Karein (6 Months)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed line-clamp-2">
                  Abhi jin exams ke papers live hain — <strong>CTET, MP TET, MP Police, REET,
                  UPTET, JEE Main, NEET aur SSC CGL</strong> — unme har live-paper exam ka{' '}
                  <strong>1 demo paper free registration ke baad bilkul free</strong> hai.
                  Baaki live papers Test Pass se unlock hote hain — PDF download, Digital OMR
                  aur CBT mode teeno ke saath.
                </p>
              </div>

              <a
                href="/test-pass"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    trackOMREvent('test_pass_cta_clicked', { source: 'homepage' });
                    onNavigate('test-pass');
                  }
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 transition-colors shadow-xs cursor-pointer self-start sm:self-center"
              >
                <span>Test Pass Dekhein — {testPassPriceLabel('teaching')} se Shuru{isTestPassOfferActive() ? ' (New Year Offer)' : ''}</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/90 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A]">Teaching Pass</h3>
                    <span className="text-[10px] font-semibold text-[#047857]">
                      Teaching Exams • 6 Months
                    </span>
                  </div>
                  <span className="text-base font-black text-[#0F172A] font-mono whitespace-nowrap">
                    {isTestPassOfferActive() && <s className="mr-1 text-[12px] font-bold text-slate-400">₹149</s>}
                    {testPassPriceLabel('teaching')}<span className="text-[10px] font-bold text-slate-500">/6 months</span>
                  </span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1">
                  <li>• CTET, MP TET, REET, UPTET ke live papers</li>
                  <li>• PYQ PDF + Digital OMR + CBT mode</li>
                  <li>• 1 free demo paper pehle try karein (registration ke baad)</li>
                  <li>• Validity me judne wale naye teaching papers shamil</li>
                </ul>
                <a
                  href="/test-pass"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('test_pass_cta_clicked', {
                        source: 'homepage',
                        item_id: 'test_pass_teaching',
                        value: getTestPassPrice('teaching').priceRupees,
                        currency: 'INR',
                      });
                      onNavigate('test-pass');
                    }
                  }}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#047857] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Teaching Pass {testPassPriceLabel('teaching')}/6 months{isTestPassOfferActive() ? ' · New Year Offer' : ''}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-amber-300 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-extrabold text-[#0F172A]">All Govt Exam Pass</h3>
                      <span className="text-[10px] font-bold text-slate-900 bg-[#F59E0B] px-1.5 py-0.5 rounded">
                        Best Value
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-amber-800">
                      Teaching + Sabhi Categories • 6 Months
                    </span>
                  </div>
                  <span className="text-base font-black text-amber-700 font-mono whitespace-nowrap">
                    {isTestPassOfferActive() && <s className="mr-1 text-[12px] font-bold text-slate-400">₹299</s>}
                    {testPassPriceLabel('all-govt')}<span className="text-[10px] font-bold text-slate-500">/6 months</span>
                  </span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1">
                  <li>• Teaching ke saath MP Police, SSC CGL, JEE Main, NEET ke live papers</li>
                  <li>• PYQ PDF + Digital OMR + CBT mode</li>
                  <li>• 1 free demo paper pehle try karein (registration ke baad)</li>
                  <li>• Validity me judne wale naye papers automatic shamil</li>
                </ul>
                <a
                  href="/test-pass"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      trackOMREvent('test_pass_cta_clicked', {
                        source: 'homepage',
                        item_id: 'test_pass_all-govt',
                        value: getTestPassPrice('all-govt').priceRupees,
                        currency: 'INR',
                      });
                      onNavigate('test-pass');
                    }
                  }}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>All Govt Pass {testPassPriceLabel('all-govt')}/6 months{isTestPassOfferActive() ? ' · New Year Offer' : ''}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Truthful Note (live papers only + key-only saaf) */}
            <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              <strong>Saaf baat:</strong> Test Pass me sirf wahi papers shamil hain jo catalog
              me live hain — jin exams ke papers abhi live nahi hain, wo abhi shamil nahi hain
              (validity ke dauran add hue to automatic cover ho jayenge). Kuch OMR papers{' '}
              <strong>Key-Only Paper — Answer Key + OMR Sheet</strong> hain, unme question text
              shamil nahi hota; baaki papers Question Paper + Answer Key ke saath aate hain. Har
              paper ke card par uska label saaf likha hai — kharidne se pehle free demo aur card
              label zaroor dekhein. Exam-wise live/demo counts{' '}
              <a
                href="/test-pass"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    trackOMREvent('test_pass_cta_clicked', { source: 'homepage' });
                    onNavigate('test-pass');
                  }
                }}
                className="text-[#047857] font-bold hover:underline"
              >
                /test-pass
              </a>{' '}
              par diye hain.
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 6. BROWSE BY EXAM CHIPS & POPULAR EXAMS CARDS                      */}
        {/* ================================================================== */}
        <section className="ow-container ow-cv-auto space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="ow-kicker">Exams</div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                Exam chuno
              </h2>
            </div>
            {selectedCategoryId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className="text-xs font-bold text-[#047857] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Clear Filter (Show All)
              </button>
            )}
          </div>

          {/* Categories PW-style filter chips */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5">
            {categories
              .filter((cat) => (examCountByCategory[cat.id] || 0) > 0)
              .map((cat) => {
              const count = examCountByCategory[cat.id] || 0;
              const isSelected = selectedCategoryId === cat.id;
              const sampleChips = sampleExamsByCat[cat.id] || [];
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
                  className={`p-2.5 sm:p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'bg-emerald-50 border-[#047857] ring-2 ring-[#047857] shadow-2xs'
                      : 'bg-white hover:bg-slate-50 border-slate-200/90 hover:border-emerald-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] leading-tight">
                        {cat.name}
                      </h3>
                      <span className="text-[10px] font-mono font-bold text-[#047857] bg-emerald-100/70 px-1.5 py-0.5 rounded tabular-nums shrink-0">
                        {count} exams
                      </span>
                    </div>
                    {cat.hindiName && (
                      <div className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                        {cat.hindiName}
                      </div>
                    )}
                  </div>

                  {sampleChips.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                      {sampleChips.map((chipName) => (
                        <span
                          key={chipName}
                          className="px-1.5 py-0.5 rounded bg-slate-100 text-[9px] font-semibold text-slate-600 truncate max-w-full"
                        >
                          {chipName}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Popular Exams 12 compact cards (2-column mobile, 4-column desktop) */}
          <div className="pt-2">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                {selectedCategoryId === 'all'
                  ? 'Popular Configured Exams'
                  : `${categoryNameById[selectedCategoryId] || 'Selected'} Exams`}
              </h3>
              <a
                href="/omr-exams"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('omr-exams', 'popular_exams_all_guides');
                  }
                }}
                className="text-xs font-bold text-[#047857] hover:text-[#047857] inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>All Guides</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5">
              {visibleExams.map((exam) => {
                const modes = getExamModes(exam);
                const duration = exam.defaultDurationMinutes ?? 60;
                const markCorrect = exam.defaultMarkingCorrect ?? 1;
                const markWrong = exam.defaultMarkingWrong ?? 0;
                return (
                <div
                  key={exam.id}
                  className="p-3 rounded-xl border border-slate-200/90 bg-white hover:border-emerald-300 transition-all flex flex-col justify-between gap-2 shadow-2xs hover:shadow-xs group"
                >
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">
                      {categoryNameById[exam.categoryId] || 'Exam'}
                    </div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#0F172A] mt-0.5 line-clamp-1 leading-snug group-hover:text-[#047857]">
                      {exam.name}
                    </h4>
                    {exam.hindiName && (
                      <div className="text-[10px] sm:text-[11px] text-slate-500 truncate mt-0.5">
                        {exam.hindiName}
                      </div>
                    )}
                    <div className="text-[10px] sm:text-[11px] text-slate-600 font-semibold mt-1 tabular-nums">
                      {duration}m • +{markCorrect}/{markWrong < 0 ? markWrong : '0'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5 pt-1.5 border-t border-slate-100">
                    {(modes.includes('pyq') || modes.includes('omr')) && (
                      <a
                        href={`/pyq/${exam.slug}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            navigateWithTracking(`pyq/${exam.slug}`, 'popular_exam_pyq');
                          }
                        }}
                        className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-[#047857] text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        PYQ
                      </a>
                    )}
                    {modes.includes('cbt') && (
                      <a
                        href={`/cbt/${exam.slug}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            navigateWithTracking(`cbt/${exam.slug}`, 'popular_exam_cbt');
                          }
                        }}
                        className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        CBT
                      </a>
                    )}
                    {modes.includes('mock') && (
                      <a
                        href={`/mock-tests/${exam.slug}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            navigateWithTracking(`mock-tests/${exam.slug}`, 'popular_exam_mock');
                          }
                        }}
                        className="px-2 py-1 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        Mocks
                      </a>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 7. DAILY QUIZ / DAILY LEARNING HABIT SECTION COMPACT               */}
        {/* ================================================================== */}
        <section className="ow-container ow-cv-auto">
          <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-emerald-50/30 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <div className="ow-kicker">Daily</div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                  Roz ka quiz
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  15-minute daily practice sets to maintain exam speed and mental sharpness.
                </p>
              </div>
              <a
                href="/daily-learning"
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    navigateWithTracking('daily-learning', 'home_daily_learning_all');
                  }
                }}
                className="text-xs font-bold text-[#047857] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>Open Daily Learning Hub</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {[
                {
                  title: 'Daily Mixed Test',
                  time: '15 Mins',
                  desc: 'Timed exam drill with scorecard',
                  route: 'mock-tests/daily',
                  href: '/mock-tests/daily',
                },
                {
                  title: 'Maths Quick Calc',
                  time: '10 Mins',
                  desc: 'Calculation speed & accuracy',
                  route: 'daily-learning',
                  href: '/daily-learning',
                },
                {
                  title: 'Reasoning Drill',
                  time: '10 Mins',
                  desc: 'Patterns, series & logic tests',
                  route: 'daily-learning',
                  href: '/daily-learning',
                },
                {
                  title: 'Word & Vocab Booster',
                  time: '5 Mins',
                  desc: 'Hindi & English exam terms',
                  route: 'daily-learning',
                  href: '/daily-learning',
                },
              ].map((d) => (
                <a
                  key={d.title}
                  href={d.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(d.route, `home_daily_card_${d.title}`);
                    }
                  }}
                  className="p-3 rounded-xl bg-white border border-slate-200/90 hover:border-emerald-300 transition-all flex flex-col justify-between gap-2 shadow-2xs group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-bold text-[#047857]">
                      <span>DAILY DRILL</span>
                      <span className="bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">{d.time}</span>
                    </div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#0F172A] mt-1 group-hover:text-[#047857]">
                      {d.title}
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">{d.desc}</p>
                  </div>
                  <span className="text-xs font-bold text-[#047857] group-hover:text-[#047857] inline-flex items-center gap-1">
                    Start Drill <ArrowRight className="w-3 h-3" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 8. EXAM FORM TOOLS (PHOTO, SIGNATURE, COMPRESSOR, AGE)             */}
        {/* ================================================================== */}
        <section className="ow-container ow-cv-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-3.5">
            <div>
              <div className="ow-kicker">Form tools</div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                Photo, signature, age</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Prepare your exam application documents privately in your browser with zero cloud upload.
              </p>
            </div>
            <a
              href="/image-tools"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  navigateWithTracking('image-tools', 'home_form_tools_all');
                }
              }}
              className="text-xs font-bold text-[#047857] hover:text-[#047857] inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer transition-colors"
            >
              <span>All Image Tools</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            {[
              {
                title: 'Photo Resizer',
                spec: '3.5 × 4.5 cm / Pixels',
                desc: 'Resize passport photos to exact exam application specs.',
                route: 'image-tools',
                href: '/image-tools',
                icon: ImageIcon,
              },
              {
                title: 'Signature Resizer',
                spec: 'Exam Sign Dimensions',
                desc: 'Crop, enhance, and fit signatures to application guidelines.',
                route: 'image-tools',
                href: '/image-tools',
                icon: FileCheck,
              },
              {
                title: 'KB Compressor',
                spec: 'Under 20KB / 50KB / 100KB',
                desc: 'Reduce file size quickly while keeping details sharp.',
                route: 'image-tools',
                href: '/image-tools',
                icon: Download,
              },
              {
                title: 'Exam Age Calculator',
                spec: 'Cut-off Date Eligibility',
                desc: 'Find exact years, months, and days on official cut-off date.',
                route: 'student-tools',
                href: '/student-tools',
                icon: Calculator,
              },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <a
                  key={tool.title}
                  href={tool.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(tool.route, `home_exam_form_tool_${tool.title}`);
                    }
                  }}
                  className="p-3 sm:p-3.5 rounded-xl border border-slate-200/90 bg-white hover:border-emerald-300 hover:bg-emerald-50/20 transition-all flex flex-col justify-between gap-3 shadow-2xs group cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded truncate">
                        {tool.spec}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] group-hover:text-[#047857] transition-colors leading-snug">
                      {tool.title}
                    </h3>
                    <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                      {tool.desc}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#047857] group-hover:text-[#047857] inline-flex items-center gap-1">
                    Open Tool <ArrowRight className="w-3 h-3" />
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        {/* ================================================================== */}
        {/* 9. STUDENT & PDF TOOLS COMPACT TOOLBOXES                           */}
        {/* ================================================================== */}
        <section className="ow-container ow-cv-auto">
          <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <div className="ow-kicker">Free tools</div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                  Student + teacher tools
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Calculators, local PDF processors, classroom generators, and printables.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {[
                {
                  title: 'Student Tools (14)',
                  badge: 'Calculators & Timers',
                  desc: 'Negative marking, CGPA to %, attendance, age & Pomodoro.',
                  route: 'student-tools',
                  href: '/student-tools',
                  tint: 'hover:border-emerald-300 hover:bg-emerald-50/20',
                  badgeTint: 'text-[#047857] bg-emerald-50',
                },
                {
                  title: 'PDF Tools (7)',
                  badge: '100% In-Browser',
                  desc: 'Merge, split, rotate, delete pages & PDF to images privately.',
                  route: 'pdf-tools',
                  href: '/pdf-tools',
                  tint: 'hover:border-emerald-300 hover:bg-emerald-50/20',
                  badgeTint: 'text-teal-800 bg-teal-50',
                },
                {
                  title: 'Teacher Tools (7)',
                  badge: 'A4 Worksheets',
                  desc: 'MCQ problem sheets, answer key tables & mark distribution.',
                  route: 'teacher-tools',
                  href: '/teacher-tools',
                  tint: 'hover:border-emerald-300 hover:bg-emerald-50/20',
                  badgeTint: 'text-emerald-900 bg-emerald-50',
                },
                {
                  title: 'Free Resources',
                  badge: 'Printables Library',
                  desc: 'Searchable OMR PDFs, multiplication tables & study planners.',
                  route: 'free-resources',
                  href: '/free-resources',
                  tint: 'hover:border-emerald-300 hover:bg-emerald-50/20',
                  badgeTint: 'text-slate-800 bg-slate-100',
                },
              ].map((hub) => (
                <a
                  key={hub.route}
                  href={hub.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      navigateWithTracking(hub.route, `home_toolbox_${hub.route}`);
                    }
                  }}
                  className={`p-3 sm:p-3.5 rounded-xl border border-slate-200/90 transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${hub.tint}`}
                >
                  <div className="space-y-1">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${hub.badgeTint}`}>
                      {hub.badge}
                    </span>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">{hub.title}</h3>
                    <p className="text-[11px] text-slate-600 leading-snug">{hub.desc}</p>
                  </div>
                  <span className="text-xs font-bold text-[#047857] inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>



        {/* ================================================================== */}
        {/* 11. MORE / GAMES NEAR BOTTOM (KIDS & BRAIN GAMES COMPACT)          */}
        {/* ================================================================== */}
        <section className="ow-container ow-cv-auto">
          <div className="ow-card p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <div className="ow-kicker">Games</div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight mt-0.5">
                  Kids + brain games
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  100% ad-free, no tracking, works completely offline in browser.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
              {/* Kids Games Preview */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3 sm:p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">Featured Kids Games</h3>
                    <p className="text-[11px] text-slate-600">Maths, alphabet &amp; spelling (Ages 4–10)</p>
                  </div>
                  <a
                    href="/kids-games"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking('kids-games', 'home_featured_kids_all');
                      }
                    }}
                    className="text-xs font-bold text-[#047857] hover:underline cursor-pointer"
                  >
                    View All 12
                  </a>
                </div>
                <div className="grid grid-cols-3 gap-2">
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
                      className="group overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-emerald-400 cursor-pointer"
                    >
                      <img
                        src={g.img}
                        alt={`${g.title} kids learning game`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <span className="block truncate px-1.5 py-1 text-center text-[11px] font-bold text-slate-800">
                        {g.title}
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              {/* Brain Games Preview */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3 sm:p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">Featured Brain Games</h3>
                    <p className="text-[11px] text-slate-600">Solvable Sudoku, memory &amp; logic puzzles</p>
                  </div>
                  <a
                    href="/brain-games"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        navigateWithTracking('brain-games', 'home_featured_brain_all');
                      }
                    }}
                    className="text-xs font-bold text-[#047857] hover:underline cursor-pointer"
                  >
                    View All 10
                  </a>
                </div>
                <div className="grid grid-cols-3 gap-2">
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
                      className="group overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-emerald-400 cursor-pointer"
                    >
                      <img
                        src={g.img}
                        alt={`${g.title} brain puzzle`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <span className="block truncate px-1.5 py-1 text-center text-[11px] font-bold text-slate-800">
                        {g.title}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================== */}
        {/* LAZY BELOW-THE-FOLD: HOW IT WORKS, FEATURES, BENEFITS, PREVIEW     */}
        {/* ================================================================== */}
        <Suspense
          fallback={
            <div className="ow-container">
              <div className="ow-card p-6 text-center text-xs font-semibold text-slate-500">
                Loading platform features and A4 OMR preview…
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
        {/* FAQ SECTION (MATCHES FAQPage JSON-LD VERBATIM)                     */}
        {/* ================================================================== */}
        <section
          aria-labelledby="home-faq-heading"
          className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="mb-6 sm:mb-8">
            <div className="ow-kicker">Frequently Asked Questions</div>
            <h2
              id="home-faq-heading"
              className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight mt-1"
            >
              Aksar puche sawaal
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
                    className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-bold text-slate-900">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#047857] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <div
                    className={`px-5 sm:px-6 pb-4 sm:pb-5 text-xs sm:text-sm text-slate-600 leading-relaxed ${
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

        {/* Strong Internal Links Strip (Exam Guides & Resources) */}
        <section className="ow-container ow-cv-auto">
          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200/90 bg-white flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
            <span className="font-bold text-slate-500 mr-1 text-[11px] sm:text-xs">Quick Exam Links:</span>
            {[
              { label: 'Blank OMR Sheet PDF (25–200 Qs)', route: 'blank-omr-sheet-pdf', href: '/blank-omr-sheet-pdf' },
              { label: 'Free Exam Kit (5 PDFs)', route: 'free-kit', href: '/free-kit' },
              { label: 'Exam Planner PDF', route: 'exam-planner', href: '/exam-planner' },
              { label: `Test Pass (${testPassPriceLabel('teaching')}/${testPassPriceLabel('all-govt')})`, route: 'test-pass', href: '/test-pass' },
              { label: 'CTET OMR Sheet', route: 'ctet-omr-sheet', href: '/ctet-omr-sheet' },
              { label: 'सीटेट ओएमआर शीट (हिंदी)', route: 'hindi/ctet-omr-sheet', href: '/hindi/ctet-omr-sheet' },
              { label: 'REET OMR Sheet', route: 'reet-omr-sheet', href: '/reet-omr-sheet' },
              { label: 'UPTET OMR Sheet', route: 'uptet-omr-sheet', href: '/uptet-omr-sheet' },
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
                    if (link.route === 'test-pass') {
                      trackOMREvent('test_pass_cta_clicked', { source: 'homepage' });
                    }
                    navigateWithTracking(link.route, `home_footer_quick_link_${link.route}`);
                  }
                }}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#047857] text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer"
              >
                {link.label}
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default HomePage;
