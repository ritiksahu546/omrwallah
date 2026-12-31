import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { lazyWithRecovery as lazy } from '../lib/chunkLoadRecovery'; // chunk 404 par ek auto-reload, loop nahi
import {
  Activity,
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FolderOpen,
  FolderUp,
  HardDrive,
  Layers,
  Loader2,
  LogIn,
  MessageSquare,
  Monitor,
  PenTool,
  Play,
  Plus,
  Receipt,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { trackOMREvent } from '../utils/analytics';
import { useAuth } from '../context/AuthContext';
import { OMRConfig, TestResult } from '../types/omr';
import {
  AttemptSourceMode,
  StudentBookmark,
  StudentDownloadRecord,
  UnifiedDashboardAttempt,
  buildRecentActivity,
  buildStudentDashboardAnalytics,
  findUnifiedResultById,
  listStudentBookmarks,
  listStudentDownloads,
  removeStudentBookmark,
  removeStudentDownload,
  resolveOwnerScope,
} from '../services/studentWorkspaceService';
import { downloadAnyResultPdf } from '../utils/resultPdfExporter';
import {
  clearAllLocalExpansionData,
  getBrainGameScores,
  getDailyActivityResults,
  getRecentResources,
  getRecentTools,
} from '../utils/localProgressStore';

const DashboardCharts = lazy(() => import('../components/dashboard/DashboardCharts'));
import {
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSectionTitle,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../components/common/MobilePrototype';

interface DashboardPageProps {
  onNavigate: (route: string) => void;
  onViewResult: (testId: string) => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
  testResults?: TestResult[];
  savedSheetsCount?: number;
  savedSheets?: OMRConfig[];
  onLoadSheet?: (sheet: OMRConfig) => void;
  onDeleteSheet?: (id: string) => void;
  onDuplicateSheet?: (sheet: OMRConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type DashboardTab = 'overview' | 'results' | 'bookmarks' | 'sheets' | 'downloads' | 'tools';
type ResultModeFilter = 'all' | AttemptSourceMode;

const MODE_META: Record<AttemptSourceMode, { label: string; colorClass: string }> = {
  omr: { label: 'OMR Practice', colorClass: 'text-[#1E1B4B] bg-indigo-50 border-indigo-200' },
  pyq: { label: 'PYQ Paper', colorClass: 'text-[#C2410C] bg-orange-50 border-orange-200' },
  cbt: { label: 'CBT Exam', colorClass: 'text-indigo-900 bg-indigo-50/80 border-indigo-200' },
  mock: { label: 'Mock Test', colorClass: 'text-slate-800 bg-slate-100 border-slate-200' },
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onViewResult,
  onOpenAuth,
  testResults = [],
  savedSheetsCount = 0,
  savedSheets = [],
  onLoadSheet,
  onDeleteSheet,
  onDuplicateSheet,
  showToast,
}) => {
  const { user, userProfile } = useAuth();
  const isGuest = !user;
  const ownerScope = resolveOwnerScope(user?.uid);

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [modeFilter, setModeFilter] = useState<ResultModeFilter>('all');
  const [bookmarks, setBookmarks] = useState<StudentBookmark[]>([]);
  const [downloads, setDownloads] = useState<StudentDownloadRecord[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [localExpansionRev, setLocalExpansionRev] = useState(0);
  const [confirmResetLocal, setConfirmResetLocal] = useState(false);

  useEffect(() => {
    setBookmarks(listStudentBookmarks(ownerScope));
    setDownloads(listStudentDownloads(ownerScope));
  }, [ownerScope]);

  const localTools = useMemo(() => {
    void localExpansionRev;
    return getRecentTools();
  }, [localExpansionRev]);
  const localBrainScores = useMemo(() => {
    void localExpansionRev;
    return getBrainGameScores();
  }, [localExpansionRev]);
  const localDailyResults = useMemo(() => {
    void localExpansionRev;
    return getDailyActivityResults();
  }, [localExpansionRev]);
  const localResources = useMemo(() => {
    void localExpansionRev;
    return getRecentResources();
  }, [localExpansionRev]);

  const getStudentDisplayName = (): string => {
    const profileName = userProfile?.name?.trim();
    if (profileName && profileName.toLowerCase() !== 'student') return profileName;
    const authName = user?.displayName?.trim();
    if (authName && authName.toLowerCase() !== 'student') return authName;
    try {
      const cached = localStorage.getItem('omrwallah_user_name')?.trim();
      if (cached && cached.toLowerCase() !== 'student') return cached;
    } catch {
      // Ignore storage access failure in SSR/incognito
    }
    if (user?.email) {
      const prefix = user.email.split('@')[0];
      const cleanParts = prefix
        .replace(/^(gig|user|student|test)[._-]?/i, '')
        .split(/[._\d-]/)
        .filter((p) => p.length >= 2);
      if (cleanParts.length > 0) {
        return cleanParts
          .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
          .join(' ');
      }
      const rawPart = prefix.split(/[._\d-]/)[0];
      if (rawPart && rawPart.length >= 2) {
        return rawPart.charAt(0).toUpperCase() + rawPart.slice(1).toLowerCase();
      }
    }
    return 'Student';
  };

  const studentName = isGuest ? 'Guest Student' : getStudentDisplayName();
  const effectiveSavedSheetsCount = savedSheets.length || savedSheetsCount;

  // Real unified analytics across OMR, PYQ, CBT, Mock strictly scoped to this account (or guest)
  const analytics = useMemo(
    () => buildStudentDashboardAnalytics(testResults, undefined, undefined, ownerScope),
    [testResults, ownerScope]
  );

  const filteredAttempts = useMemo(() => {
    if (modeFilter === 'all') return analytics.attempts;
    return analytics.attempts.filter((a) => a.mode === modeFilter);
  }, [analytics.attempts, modeFilter]);

  const recentActivity = useMemo(
    () => buildRecentActivity(analytics.attempts, bookmarks, downloads, 8),
    [analytics.attempts, bookmarks, downloads]
  );

  const handleDownloadAttemptPdf = async (attempt: UnifiedDashboardAttempt) => {
    setDownloadingId(attempt.id);
    try {
      await downloadAnyResultPdf({
        unifiedResult: attempt.unifiedResult,
        testResult: attempt.testResult,
        ownerScope,
      });
      setDownloads(listStudentDownloads(ownerScope));
      showToast?.('Result scorecard PDF downloaded!', 'success');
    } catch (err) {
      console.error('Result PDF download error:', err);
      showToast?.('Could not generate Result PDF. Please try again.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRedownloadRecord = async (record: StudentDownloadRecord) => {
    setDownloadingId(record.id);
    try {
      const matchedAttempt = analytics.attempts.find(
        (a) =>
          a.id === record.resultId ||
          (record.attemptId && a.attemptId === record.attemptId)
      );
      const fallbackUnified =
        matchedAttempt?.unifiedResult ||
        (record.attemptId ? findUnifiedResultById(record.attemptId, ownerScope) : null) ||
        findUnifiedResultById(record.resultId, ownerScope);
      const fallbackTestResult =
        matchedAttempt?.testResult ||
        testResults.find(
          (t) => t.id === record.resultId || (record.attemptId && t.attemptId === record.attemptId)
        );

      if (!fallbackUnified && !fallbackTestResult) {
        showToast?.(
          'The original attempt data is no longer stored in this browser.',
          'info'
        );
        return;
      }

      await downloadAnyResultPdf({
        unifiedResult: fallbackUnified,
        testResult: fallbackTestResult,
        ownerScope,
      });
      setDownloads(listStudentDownloads(ownerScope));
      showToast?.('Result scorecard PDF re-downloaded!', 'success');
    } catch (err) {
      console.error('Re-download PDF failed:', err);
      showToast?.('Could not re-generate Result PDF.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRemoveBookmark = (bookmarkId: string) => {
    const updated = removeStudentBookmark(bookmarkId, ownerScope);
    setBookmarks(updated);
    showToast?.('Removed from Saved Papers.', 'info');
  };

  const handleRemoveDownloadRecord = (downloadId: string) => {
    const updated = removeStudentDownload(downloadId, ownerScope);
    setDownloads(updated);
  };

  const tabs: { id: DashboardTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'results', label: 'My Tests & Results', count: analytics.totalTests },
    { id: 'bookmarks', label: 'Saved Papers', count: bookmarks.length },
    { id: 'sheets', label: 'Saved Sheets', count: effectiveSavedSheetsCount },
    { id: 'downloads', label: 'Downloads', count: downloads.length },
    {
      id: 'tools',
      label: 'Tools & Games',
      count: localTools.length + localBrainScores.length + localDailyResults.length,
    },
  ];

  const latestAttempt = analytics.attempts[0];

  return (
    <>
      <MobilePrototypePage
        routeLabel="/dashboard"
        title="Student dashboard"
        description="Your practice history and next steps."
        onBack={() => onNavigate('home')}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <section className="rounded-[16px] border border-[#e2e8f1] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#66748a]">Practice sessions</p>
              <p className="mt-2 text-[28px] font-extrabold leading-none text-[#17243e]">{analytics.totalTests}</p>
            </section>
            <section className="rounded-[16px] border border-[#e2e8f1] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#66748a]">Saved papers</p>
              <p className="mt-2 text-[28px] font-extrabold leading-none text-[#17243e]">{bookmarks.length}</p>
            </section>
          </div>

          {isGuest && (
            <section className="rounded-[16px] border border-[#c9dcff] bg-[#e9f0ff] p-4">
              <p className="text-[14px] font-semibold leading-relaxed text-[#2463eb]">
                Guest data is saved in this browser. Sign in free to sync your practice and saved papers.
              </p>
              <button type="button" onClick={() => (onOpenAuth ? onOpenAuth('login') : onNavigate('login'))} className={`${mobilePrimaryButtonClass} mt-3 w-full`}>
                Sign in / register
              </button>
            </section>
          )}

          <MobileSectionTitle className="pt-2">Continue learning</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow
              icon={<Play className="h-5 w-5" />}
              title="Resume practice"
              subtitle={latestAttempt ? `Last: ${latestAttempt.title}` : 'No active sample session'}
              onClick={() => onNavigate('practice')}
            />
            <MobileListRow icon={<ClipboardList className="h-5 w-5" />} title="Practice results" subtitle="Your response review" onClick={() => onNavigate('results')} />
            <MobileListRow
              icon={<Bookmark className="h-5 w-5" />}
              title="Saved papers"
              subtitle={`${bookmarks.length} bookmarked exam${bookmarks.length === 1 ? '' : 's'}`}
              onClick={() => setActiveTab(activeTab === 'bookmarks' ? 'overview' : 'bookmarks')}
            />
            <MobileListRow icon={<FileText className="h-5 w-5" />} title="Saved sheets" subtitle={`${effectiveSavedSheetsCount} created OMR sheet${effectiveSavedSheetsCount === 1 ? '' : 's'}`} onClick={() => onNavigate('saved')} />
            <MobileListRow icon={<TrendingUp className="h-5 w-5" />} title="Analytics" subtitle="Practice trends" onClick={() => onNavigate('analytics')} />
          </div>

          {activeTab === 'bookmarks' && (
            <section className="space-y-3">
              <MobileSectionTitle>Saved papers</MobileSectionTitle>
              {bookmarks.length === 0 ? (
                <MobileInfoStrip>Abhi koi saved paper nahi hai. PYQ ya CBT paper par Save dabao.</MobileInfoStrip>
              ) : (
                bookmarks.map((bm) => (
                  <article key={bm.id} className="rounded-[16px] border border-[#e2e8f1] bg-white p-4">
                    <p className="text-[12px] font-bold uppercase tracking-wide text-[#2463eb]">{bm.itemType} • {bm.examName}</p>
                    <h3 className="mt-1 text-[16px] font-bold leading-snug text-[#17243e]">{bm.title}</h3>
                    <p className="mt-1 text-[13px] font-medium text-[#66748a]">{bm.questionCount} Qs • {bm.durationMinutes} min{bm.language ? ` • ${bm.language}` : ''}</p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <button type="button" onClick={() => onNavigate(bm.attemptRoute)} className={`${mobilePrimaryButtonClass} px-2 text-[13px]`}>Start</button>
                      <button type="button" onClick={() => onNavigate(bm.route)} className={`${mobileSecondaryButtonClass} px-2 text-[13px]`}>Details</button>
                      <button type="button" onClick={() => handleRemoveBookmark(bm.id)} className={`${mobileSecondaryButtonClass} px-2 text-[13px]`}>Remove</button>
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          <MobileSectionTitle className="pt-2">More</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow icon={<Receipt className="h-5 w-5" />} title="My Purchases" subtitle="Test Pass and orders" onClick={() => onNavigate('my-purchases')} />
            <MobileListRow icon={<FolderUp className="h-5 w-5" />} title="Upload Own PDF" subtitle="Local PDF practice" onClick={() => onNavigate('pyq/local-practice')} />
            <MobileListRow icon={<BookOpen className="h-5 w-5" />} title="PYQ Library" subtitle="Browse available papers" onClick={() => onNavigate('pyq')} />
            <MobileListRow icon={<Monitor className="h-5 w-5" />} title="CBT Practice" subtitle="Computer-based tests" onClick={() => onNavigate('cbt')} />
            <MobileListRow icon={<Target className="h-5 w-5" />} title="Mock Tests" subtitle="Timed practice tests" onClick={() => onNavigate('mock-tests')} />
          </div>
        </div>
      </MobilePrototypePage>
    <div className="hidden w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 min-w-0 box-border md:block">
      {/* Profile Summary Header */}
      <header className="ow-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C2410C]">
            <span>Student Dashboard</span>
            <span className="text-slate-300">|</span>
            <span className="text-[#1E1B4B]">{isGuest ? 'Guest Mode • Saved Locally' : 'Signed-In Workspace'}</span>
            {!isGuest && userProfile?.targetExam && (
              <>
                <span className="text-slate-300">|</span>
                <span className="text-slate-700 normal-case font-semibold">
                  Target: {userProfile.targetExam}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Welcome, {studentName}
            </h1>
            {!isGuest && (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                title="Edit student profile"
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#1E1B4B] hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs sm:text-sm text-slate-600">
            {isGuest
              ? 'All OMR, PYQ, CBT, and Mock Test results are saved locally in this browser. OMR tools are free and every exam has 1 free demo paper; full PYQ/CBT access is available with Test Pass.'
              : `${user?.email || 'Account active'} • Practice history, saved sheets, bookmarks, and result PDFs in one place.`}
          </p>
        </div>

        {/* Quick Practice Launch / Optional Sign-In */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              trackOMREvent('local_practice_cta_clicked', { source: 'dashboard_header' });
              onNavigate('pyq/local-practice');
            }}
            className="px-3.5 py-2 ow-btn-primary text-xs"
            title="Practice with any question paper PDF from your device"
          >
            <FolderUp className="w-3.5 h-3.5" />
            <span>Upload Own PDF</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pyq')}
            className="px-3.5 py-2 ow-btn-secondary text-xs"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#047857]" />
            <span>PYQ Papers</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cbt')}
            className="px-3.5 py-2 ow-btn-secondary text-xs"
          >
            <Monitor className="w-3.5 h-3.5 text-[#047857]" />
            <span>CBT Practice</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mock-tests')}
            className="px-3.5 py-2 ow-btn-secondary text-xs"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#047857]" />
            <span>Mock Tests</span>
          </button>
        </div>
      </header>

      {/* Guest Mode Notice & Optional Non-Blocking Cloud Sync Banner */}
      {isGuest && (
        <section
          role="region"
          aria-label="Guest Mode Information"
          className="bg-indigo-50/75 border border-indigo-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-indigo-200 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                You are in Guest Mode (Saved Locally on This Device)
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {analytics.totalTests > 0 || effectiveSavedSheetsCount > 0 || bookmarks.length > 0
                  ? `Showing ${analytics.totalTests} local ${analytics.totalTests === 1 ? 'test' : 'tests'}, ${effectiveSavedSheetsCount} saved OMR ${effectiveSavedSheetsCount === 1 ? 'sheet' : 'sheets'}, and ${bookmarks.length} bookmarked ${bookmarks.length === 1 ? 'paper' : 'papers'} stored in this browser. Sign in anytime (optional, 100% free) for cloud sync.`
                  : 'Free tools work without signing in (published PYQ/CBT papers need free registration for the demo, Test Pass for the full library). Your test attempts, bookmarked papers, saved OMR sheets, and downloaded scorecards stay private on this device—sign in anytime (optional, 100% free) to sync across devices.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (onOpenAuth ? onOpenAuth('login') : onNavigate('login'))}
              className="px-3.5 py-2 ow-btn-brand text-xs"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In for Cloud Sync</span>
            </button>
            <button
              type="button"
              onClick={() => (onOpenAuth ? onOpenAuth('signup') : onNavigate('signup'))}
              className="px-3.5 py-2 ow-btn-secondary text-xs"
            >
              Create Free Account
            </button>
          </div>
        </section>
      )}

      {/* My Purchases card */}
      <section className="ow-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#047857] shrink-0">
          <Receipt className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-extrabold text-slate-900">My Purchases</h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Test Pass aur Exam Planner orders, validity aur PDF access ek jagah.
            Guest purchase sirf Payment ID se claim hoga, Order ID optional hai.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('my-purchases')}
          className="shrink-0 px-4 py-2.5 ow-btn-primary text-xs sm:text-sm"
        >
          Purchases Dekhein
        </button>
      </section>

      {/* Workspace Section Navigation Tabs */}
      <nav
        aria-label="Dashboard sections"
        className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-1.5 sm:overflow-x-auto pb-2.5 sm:pb-1 border-b border-slate-200"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 rounded-lg sm:rounded-none border sm:border-0 sm:border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                isActive
                  ? 'bg-indigo-50 sm:bg-transparent border-[#1E1B4B] text-[#1E1B4B]'
                  : 'bg-white sm:bg-transparent border-slate-200 sm:border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                    isActive
                      ? 'bg-white sm:bg-indigo-50 text-[#1E1B4B]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ================================================================== */}
      {/* TAB 1: OVERVIEW                                                    */}
      {/* ================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* 4 Primary Real KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ow-card p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Tests</span>
                <BookOpen className="w-4 h-4 text-[#1E1B4B]" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-2">
                {analytics.totalTests}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                OMR {analytics.modeCounts.omr} • PYQ {analytics.modeCounts.pyq} • CBT{' '}
                {analytics.modeCounts.cbt} • Mock {analytics.modeCounts.mock}
              </div>
            </div>

            <div className="ow-card p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Questions Attempted</span>
                <Target className="w-4 h-4 text-[#1E1B4B]" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-2">
                {analytics.totalQuestionsAttempted}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Practice time: <strong className="text-slate-700">{analytics.practiceTimeLabel}</strong>
              </div>
            </div>

            <div className="ow-card p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Overall Accuracy</span>
                <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-2">
                {analytics.scoredTestsCount > 0 ? `${analytics.overallAccuracy}%` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {analytics.scoredTestsCount > 0
                  ? 'Correct out of evaluated answers'
                  : 'Complete an evaluated test to measure accuracy'}
              </div>
            </div>

            <div className="ow-card p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Average Score</span>
                <Award className="w-4 h-4 text-[#C2410C]" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-2">
                {analytics.scoredTestsCount > 0 ? `${analytics.averageScorePct}%` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {analytics.scoredTestsCount > 0
                  ? `Best: ${analytics.bestScorePct}% • Latest: ${analytics.latestScorePct}%`
                  : 'No scores recorded yet'}
              </div>
            </div>
          </div>

          {/* Lazy-Loaded Analytics Charts */}
          <Suspense
            fallback={
              <div className="ow-card p-8 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E1B4B]" />
                <span>Loading performance charts…</span>
              </div>
            }
          >
            <DashboardCharts
              trendSeries={analytics.trendSeries}
              subjectPerformance={analytics.subjectPerformance}
              sectionPerformance={analytics.sectionPerformance}
              latestScorePct={analytics.latestScorePct}
              onViewResult={onViewResult}
              onNavigate={onNavigate}
            />
          </Suspense>

          {/* Lower Grid: Recent Activity + Quick Workspace Tools */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Recent Activity Feed */}
            <section className="lg:col-span-7 ow-card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#1E1B4B]" />
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Recent Activity</h2>
                    <p className="text-xs text-slate-500">
                      Latest tests, bookmarked papers, and Result PDF downloads
                    </p>
                  </div>
                </div>
                {analytics.totalTests > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('results')}
                    className="text-xs font-bold text-[#1E1B4B] hover:text-[#C2410C] hover:underline cursor-pointer"
                  >
                    All Results →
                  </button>
                )}
              </div>

              {recentActivity.length === 0 ? (
                <div className="p-8 text-center space-y-2.5">
                  <TrendingUp className="w-7 h-7 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">No Recent Activity Yet</p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Start any PYQ paper, CBT exam, Mock Test, or Digital OMR sheet to see your
                    activity timeline here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentActivity.map((item) => (
                    <li
                      key={item.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E1B4B]">
                            {item.kind === 'attempt'
                              ? item.mode?.toUpperCase() || 'TEST'
                              : item.kind === 'bookmark'
                                ? 'SAVED'
                                : 'PDF'}
                          </span>
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-slate-400 hidden sm:inline tabular-nums">
                          {item.dateLabel}
                        </span>
                        {item.resultId ? (
                          <button
                            type="button"
                            onClick={() => onViewResult(item.resultId!)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#1E1B4B] hover:text-[#1E1B4B] cursor-pointer"
                          >
                            Open
                          </button>
                        ) : item.route ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(item.route!)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#1E1B4B] hover:text-[#1E1B4B] cursor-pointer"
                          >
                            View
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Quick Practice & OMR Tools Panel */}
            <aside className="lg:col-span-5 ow-card p-5 space-y-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Quick Launch</h2>
                <p className="text-xs text-slate-500">Jump straight into any free preparation mode</p>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {[
                  {
                    title: 'Custom Test Builder',
                    desc: 'Pick exam, subjects, topics, difficulty & timer',
                    route: 'mock-tests/custom',
                    icon: SlidersHorizontal,
                  },
                  {
                    title: 'Daily Practice Test',
                    desc: 'Fresh short timed drill generated for today',
                    route: 'mock-tests/daily',
                    icon: Play,
                  },
                  {
                    title: 'Online Digital OMR Practice',
                    desc: 'Interactive bubble sheet with answer key evaluation',
                    route: 'practice',
                    icon: PenTool,
                  },
                  {
                    title: 'A4 OMR Sheet Creator',
                    desc: 'Design & print custom OMR PDF sheets',
                    route: 'creator',
                    icon: Plus,
                  },
                  {
                    title: 'Printable Exam OMR Templates',
                    desc: 'NEET, JEE, SSC, CTET, UPSC ready templates',
                    route: 'templates',
                    icon: Layers,
                  },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.route}
                      type="button"
                      onClick={() => onNavigate(tool.route)}
                      className="w-full p-3 rounded-xl border border-slate-200/90 hover:border-indigo-300 hover:bg-indigo-50/40 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 text-[#1E1B4B] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {tool.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{tool.desc}</div>
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: MY TESTS & RESULTS                                          */}
      {/* ================================================================== */}
      {activeTab === 'results' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                My Tests &amp; Results ({filteredAttempts.length})
              </h2>
              <p className="text-xs text-slate-500">
                Unified history across Digital OMR Practice, PYQ Papers, CBT Exams, and Mock Tests
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              {(
                [
                  { id: 'all', label: `All (${analytics.totalTests})` },
                  { id: 'pyq', label: `PYQ (${analytics.modeCounts.pyq})` },
                  { id: 'cbt', label: `CBT (${analytics.modeCounts.cbt})` },
                  { id: 'mock', label: `Mock (${analytics.modeCounts.mock})` },
                  { id: 'omr', label: `OMR (${analytics.modeCounts.omr})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setModeFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    modeFilter === f.id
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredAttempts.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">
                {analytics.totalTests === 0
                  ? 'No Completed Tests Yet'
                  : 'No Attempts in This Mode'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Complete a free PYQ paper, CBT exam, Mock Test, or OMR session to review your
                scorecard and download Result PDFs.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('pyq')}
                  className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold cursor-pointer"
                >
                  Browse PYQ Library
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('mock-tests')}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Take a Mock Test
                </button>
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="px-4 py-2 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-500 md:hidden">
                <span>All attempt columns</span>
                <span className="text-[#1E1B4B]">Swipe horizontally for Accuracy, Date &amp; Actions →</span>
              </div>
              <div className="w-full overflow-x-auto touch-pan-x">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[680px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-5">Assessment</th>
                    <th className="py-3 px-3">Mode</th>
                    <th className="py-3 px-3">Score</th>
                    <th className="py-3 px-3">Accuracy</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttempts.map((att) => {
                    const meta = MODE_META[att.mode];
                    const modeDisplayLabel =
                      att.modeLabel === 'Custom'
                        ? 'Custom Mock'
                        : att.modeLabel === 'Daily'
                          ? 'Daily Mock'
                          : meta.label;
                    const isDownloading = downloadingId === att.id;
                    return (
                      <tr key={att.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <div className="font-bold text-slate-900 line-clamp-1">{att.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            {att.examName} • {att.attempted}/{att.totalQuestions}{' '}
                            {att.totalQuestions === 1 ? 'Q' : 'Qs'} •{' '}
                            {att.timeTaken}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${meta.colorClass}`}
                          >
                            {modeDisplayLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {att.answerKeyStatus === 'missing' ? (
                            <span className="inline-block px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                              Not Evaluated — answer key nahi di gayi
                            </span>
                          ) : (
                            <div>
                              <div>
                                {att.score} / {att.maxScore}{' '}
                                <span className="text-slate-500 font-semibold">
                                  ({Math.round(att.percentage)}%)
                                </span>
                              </div>
                              {att.answerKeyStatus === 'partial' && (
                                <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                                  Partial: {att.evaluatedQuestionsCount}/{att.totalQuestions} Qs evaluated
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {att.answerKeyStatus === 'missing' ? '—' : `${Math.round(att.accuracy)}%`}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {att.date}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewResult(att.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold cursor-pointer"
                            >
                              Scorecard
                            </button>
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={() => handleDownloadAttemptPdf(att)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                              title="Download Result PDF"
                            >
                              {isDownloading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5 text-[#1E1B4B]" />
                              )}
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 3: SAVED / BOOKMARKED PAPERS                                   */}
      {/* ================================================================== */}
      {activeTab === 'bookmarks' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-extrabold text-slate-900">
              Saved &amp; Bookmarked Papers ({bookmarks.length})
            </h2>
            <p className="text-xs text-slate-500">
              Bookmark any PYQ paper, CBT exam, or Mock Test from its detail page for quick access
            </p>
          </div>

          {bookmarks.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Bookmark className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">No Bookmarked Papers Yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Open any paper in the PYQ, CBT, or Mock Test library and click{' '}
                <strong>Bookmark Paper</strong> to pin it here.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('pyq')}
                  className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold cursor-pointer"
                >
                  Explore PYQ Library
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('cbt')}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Explore CBT Library
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('mock-tests')}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Explore Mock Tests
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider">
                      <span className="text-[#1E1B4B]">{bm.itemType}</span>
                      <span className="text-slate-300">•</span>
                      <span className="text-slate-600">{bm.examName}</span>
                      {bm.isDemonstration && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="text-amber-700 normal-case">Demonstration Sample</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      {bm.title}
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {bm.questionCount} Questions • {bm.durationMinutes} min
                      {bm.language ? ` • ${bm.language}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigate(bm.attemptRoute)}
                      className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Start Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(bm.route)}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBookmark(bm.id)}
                      title="Remove bookmark"
                      className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 4: SAVED OMR SHEETS (PRESERVING EXISTING FEATURE)              */}
      {/* ================================================================== */}
      {activeTab === 'sheets' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Saved OMR Sheets ({effectiveSavedSheetsCount})
              </h2>
              <p className="text-xs text-slate-500">
                Custom printable A4 OMR layouts saved in your workspace
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('creator')}
                className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New OMR</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('saved')}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Full Saved Sheets Manager
              </button>
            </div>
          </div>

          {savedSheets.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">No Saved OMR Sheets Yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Customize a printable A4 OMR sheet in the Creator and save it to reuse or download
                anytime.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('creator')}
                  className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold cursor-pointer"
                >
                  Open OMR Sheet Creator
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('templates')}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Browse Free Templates
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {savedSheets.map((sheet) => (
                <div
                  key={sheet.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                      {sheet.title}
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {sheet.questionsCount} Questions • {sheet.optionsCount} Options • Updated{' '}
                      {new Date(sheet.updatedAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onLoadSheet && (
                      <button
                        type="button"
                        onClick={() => onLoadSheet(sheet)}
                        className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold cursor-pointer"
                      >
                        Open in Creator
                      </button>
                    )}
                    {onDuplicateSheet && (
                      <button
                        type="button"
                        onClick={() => onDuplicateSheet(sheet)}
                        title="Duplicate sheet"
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                    )}
                    {onDeleteSheet && (
                      <button
                        type="button"
                        onClick={() => onDeleteSheet(sheet.id)}
                        title="Delete sheet"
                        className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 5: RESULT PDF DOWNLOADS                                        */}
      {/* ================================================================== */}
      {activeTab === 'downloads' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-extrabold text-slate-900">
              Result Scorecard Downloads ({downloads.length})
            </h2>
            <p className="text-xs text-slate-500">
              Result PDFs generated from your OMR, PYQ, CBT, and Mock Test scorecards
            </p>
          </div>

          {downloads.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Download className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">No Scorecard PDFs Downloaded Yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Click <strong>Download Result PDF</strong> on any scorecard or inside{' '}
                <strong>My Tests &amp; Results</strong> and it will appear here for quick
                re-download.
              </p>
              {analytics.totalTests > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('results')}
                  className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold cursor-pointer"
                >
                  Open My Tests &amp; Results
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {downloads.map((dl) => {
                const isRedownloading = downloadingId === dl.id;
                const meta = MODE_META[dl.mode];
                return (
                  <div
                    key={dl.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${meta.colorClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-xs font-bold text-slate-900 tabular-nums">
                          {dl.scoreSummary}
                        </span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">{dl.title}</h3>
                      <p className="text-[11px] text-slate-500 font-mono truncate">
                        {dl.fileName} • {new Date(dl.downloadedAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isRedownloading}
                        onClick={() => handleRedownloadRecord(dl)}
                        className="px-3.5 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        {isRedownloading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Download PDF Again</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewResult(dl.resultId)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Scorecard
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDownloadRecord(dl.id)}
                        title="Remove from download history"
                        className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ================================================================== */}
      {/* TAB 6: LOCAL TOOLS, BRAIN GAMES & DAILY LEARNING ACTIVITY          */}
      {/* ================================================================== */}
      {activeTab === 'tools' && (
        <section className="space-y-5">
          <div className="ow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50/50 border-indigo-200">
            <div className="space-y-0.5 text-xs sm:text-sm text-slate-700">
              <div className="font-extrabold text-[#1E1B4B]">
                Local Browser Activity (No Cloud Sync)
              </div>
              <p>
                Recent tools, brain game scores, daily learning history, and downloaded resources
                are saved only inside this browser on your device — zero Firebase usage. Kids Games
                activity is never tracked or logged here.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!confirmResetLocal ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetLocal(true)}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold shrink-0 cursor-pointer"
                >
                  Reset Local Data
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      clearAllLocalExpansionData();
                      setLocalExpansionRev((v) => v + 1);
                      setConfirmResetLocal(false);
                      showToast?.('Cleared all local tools, games, and daily learning data.', 'info');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetLocal(false)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="ow-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Recent Tools ({localTools.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('student-tools')}
                  className="text-xs font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                >
                  Open Student Tools
                </button>
              </div>
              {localTools.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Try our Student Tools, PDF Tools, Image Tools, or Teacher Tools to see shortcuts here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {localTools.slice(0, 6).map((item) => (
                    <button
                      key={`${item.category}-${item.id}`}
                      type="button"
                      onClick={() => onNavigate(item.route)}
                      className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#1E1B4B] cursor-pointer"
                    >
                      <span className="text-xs font-bold text-slate-800">{item.title}</span>
                      <span className="text-[11px] uppercase font-semibold text-slate-400">
                        {item.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ow-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Brain Game Best Scores ({localBrainScores.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('brain-games')}
                  className="text-xs font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                >
                  Play Brain Games
                </button>
              </div>
              {localBrainScores.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Complete any puzzle in Brain Games to record your local personal bests.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {localBrainScores.slice(0, 6).map((score) => (
                    <div
                      key={score.gameId}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{score.title}</div>
                        <div className="text-[11px] text-slate-500 capitalize">
                          {score.difficulty} • {score.plays} plays
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="font-extrabold text-purple-800">{score.bestScore} pts</div>
                        <div className="text-[11px] text-slate-500">{score.bestAccuracy}% acc</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ow-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Daily Learning Progress ({localDailyResults.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('daily-learning')}
                  className="text-xs font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                >
                  Open Daily Hub
                </button>
              </div>
              {localDailyResults.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Solve today’s maths, reasoning, vocab, or GK set to track your local history here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {localDailyResults.slice(0, 6).map((rec) => (
                    <div
                      key={`${rec.dateKey}-${rec.featureId}`}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-slate-800 capitalize">
                        {rec.featureId.replace(/-/g, ' ')} • {rec.dateKey}
                      </span>
                      <span className="font-mono font-bold text-sky-800">
                        {rec.correct}/{rec.answered}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ow-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Recent Resources ({localResources.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('free-resources')}
                  className="text-xs font-bold text-[#1E1B4B] hover:underline cursor-pointer"
                >
                  Browse Library
                </button>
              </div>
              {localResources.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Download printable sheets, tables, or planners from Free Resources to see them here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {localResources.slice(0, 6).map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => onNavigate(res.route)}
                      className="w-full py-2.5 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="text-xs font-bold text-slate-800 truncate">{res.title}</span>
                      <span className="text-[11px] text-slate-400 shrink-0 ml-2">Open</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Subtle Student Feedback Strip */}
      <div className="ow-card px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 text-xs text-slate-600">
          <MessageSquare className="w-4 h-4 text-[#1E1B4B] shrink-0" />
          <span className="leading-snug">
            <strong className="text-[#1E1B4B]">Help improve OMRWallah:</strong> Share suggestions or
            report an issue in under a minute (no sign-in needed).
          </span>
        </div>
        <a
          href="https://forms.gle/DjjUcoDuq32gVnqQ8"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#C2410C]/30 bg-orange-50/70 hover:bg-[#C2410C] text-[#C2410C] hover:text-white text-xs font-bold transition-colors shrink-0"
        >
          <span>Give Feedback</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
    </>
  );
};
