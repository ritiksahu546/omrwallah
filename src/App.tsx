import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { lazyWithRecovery as lazy } from './lib/chunkLoadRecovery'; // chunk 404 par ek auto-reload, loop nahi
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  saveOMRSheetToFirestore,
  deleteOMRSheetFromFirestore,
  getUserOMRSheets,
  saveTestResultToFirestore,
  deleteTestResultFromFirestore,
  getUserTestResults,
  generateUniqueSheetId,
  isSharedStaticSheetId,
} from './services/omrFirebaseService';
import {
  findUnifiedResultById,
  resolveOwnerScope,
} from './services/studentWorkspaceService';
import { unifiedResultToTestResult } from './utils/unifiedScoringEngine';
import { fetchPublishedCMSFromFirestore } from './services/cmsFirestoreService';
import { isSupabaseActive } from './lib/supabase';

import { Navbar } from './components/common/Navbar';
import { Sidebar } from './components/common/Sidebar';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { Footer } from './components/common/Footer';
import { AuthModal } from './components/common/AuthModal';
import { Toast, ToastMessage } from './components/common/Toast';
import { PostDownloadPracticeBar } from './components/common/PostDownloadPracticeBar';
import { PWAInstallButton } from './components/common/PWAInstallButton';
import { OfflineIndicator } from './components/common/OfflineIndicator';

import { HomePage } from './pages/HomePage';

// Lazy-loaded secondary public & workspace pages (keeps HomePage synchronous for fast LCP;
// prerender.tsx uses renderToPipeableStream so every public route still builds 100% static HTML)
const OMRCreatorPage = lazy(() =>
  import('./pages/OMRCreatorPage').then((m) => ({ default: m.OMRCreatorPage }))
);
const TemplatesPage = lazy(() =>
  import('./pages/TemplatesPage').then((m) => ({ default: m.TemplatesPage }))
);
const PracticeOMRPage = lazy(() =>
  import('./pages/PracticeOMRPage').then((m) => ({ default: m.PracticeOMRPage }))
);
const ResultsPage = lazy(() =>
  import('./pages/ResultsPage').then((m) => ({ default: m.ResultsPage }))
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage }))
);
const BlogPage = lazy(() =>
  import('./pages/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const NotesPage = lazy(() =>
  import('./pages/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const FAQPage = lazy(() =>
  import('./pages/FAQPage').then((m) => ({ default: m.FAQPage }))
);

const AdminPortalRouter = lazy(() =>
  import('./pages/admin/AdminPortalRouter').then((m) => ({ default: m.AdminPortalRouter }))
);
const PYQPracticeWorkspace = lazy(() => import('./pages/pyq/PYQPracticeWorkspace'));
const CBTExamWorkspace = lazy(() =>
  import('./pages/cbt/CBTExamWorkspace').then((m) => ({ default: m.CBTExamWorkspace }))
);
const MockAttemptWorkspace = lazy(() =>
  import('./pages/mock/MockAttemptWorkspace').then((m) => ({ default: m.MockAttemptWorkspace }))
);

// Lazy-loaded private / workspace-only pages
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SavedSheetsPage = lazy(() =>
  import('./pages/SavedSheetsPage').then((m) => ({ default: m.SavedSheetsPage }))
);
const MyTestsPage = lazy(() =>
  import('./pages/MyTestsPage').then((m) => ({ default: m.MyTestsPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const MyPurchasesPage = lazy(() =>
  import('./pages/MyPurchasesPage').then((m) => ({ default: m.MyPurchasesPage }))
);

// SEO Landing Pages (lazy chunks)
const OMRSheetGeneratorLanding = lazy(() =>
  import('./pages/seo/OMRSheetGeneratorLanding').then((m) => ({ default: m.OMRSheetGeneratorLanding }))
);
const OMRSheetMakerLanding = lazy(() =>
  import('./pages/seo/OMRSheetMakerLanding').then((m) => ({ default: m.OMRSheetMakerLanding }))
);
const OMRSheetPdfLanding = lazy(() =>
  import('./pages/seo/OMRSheetPdfLanding').then((m) => ({ default: m.OMRSheetPdfLanding }))
);
const BlankOMRSheetPdfPage = lazy(() =>
  import('./pages/seo/BlankOMRSheetPdfPage').then((m) => ({ default: m.BlankOMRSheetPdfPage }))
);
const HindiCtetOMRPage = lazy(() =>
  import('./pages/seo/HindiCtetOMRPage').then((m) => ({ default: m.HindiCtetOMRPage }))
);
const ExamPlannerPage = lazy(() =>
  import('./pages/ExamPlannerPage').then((m) => ({ default: m.ExamPlannerPage }))
);
const TestPassPage = lazy(() =>
  import('./pages/TestPassPage').then((m) => ({ default: m.TestPassPage }))
);
const FreeKitPage = lazy(() =>
  import('./pages/FreeKitPage').then((m) => ({ default: m.FreeKitPage }))
);
const OnlineOMRSheetLanding = lazy(() =>
  import('./pages/seo/OnlineOMRSheetLanding').then((m) => ({ default: m.OnlineOMRSheetLanding }))
);
const OMRCoachingLanding = lazy(() =>
  import('./pages/seo/OMRCoachingLanding').then((m) => ({ default: m.OMRCoachingLanding }))
);
const OMRSchoolsLanding = lazy(() =>
  import('./pages/seo/OMRSchoolsLanding').then((m) => ({ default: m.OMRSchoolsLanding }))
);
const OMRPracticeLanding = lazy(() =>
  import('./pages/seo/OMRPracticeLanding').then((m) => ({ default: m.OMRPracticeLanding }))
);

// Exam Guide Pages (lazy chunks)
const ExamHubPage = lazy(() =>
  import('./pages/exams/ExamHubPage').then((m) => ({ default: m.ExamHubPage }))
);
const NeetOMRGuidePage = lazy(() =>
  import('./pages/exams/NeetOMRGuidePage').then((m) => ({ default: m.NeetOMRGuidePage }))
);
const JeeOMRGuidePage = lazy(() =>
  import('./pages/exams/JeeOMRGuidePage').then((m) => ({ default: m.JeeOMRGuidePage }))
);
const SscOMRGuidePage = lazy(() =>
  import('./pages/exams/SscOMRGuidePage').then((m) => ({ default: m.SscOMRGuidePage }))
);
const CuetOMRGuidePage = lazy(() =>
  import('./pages/exams/CuetOMRGuidePage').then((m) => ({ default: m.CuetOMRGuidePage }))
);
const CtetOMRGuidePage = lazy(() =>
  import('./pages/exams/CtetOMRGuidePage').then((m) => ({ default: m.CtetOMRGuidePage }))
);
const ReetOMRGuidePage = lazy(() =>
  import('./pages/exams/ReetOMRGuidePage').then((m) => ({ default: m.ReetOMRGuidePage }))
);
const UptetOMRGuidePage = lazy(() =>
  import('./pages/exams/UptetOMRGuidePage').then((m) => ({ default: m.UptetOMRGuidePage }))
);
const MptetVarg2OMRGuidePage = lazy(() =>
  import('./pages/exams/MptetVarg2OMRGuidePage').then((m) => ({ default: m.MptetVarg2OMRGuidePage }))
);
const MptetVarg3OMRGuidePage = lazy(() =>
  import('./pages/exams/MptetVarg3OMRGuidePage').then((m) => ({ default: m.MptetVarg3OMRGuidePage }))
);
const SainikSchoolOMRGuidePage = lazy(() =>
  import('./pages/exams/SainikSchoolOMRGuidePage').then((m) => ({ default: m.SainikSchoolOMRGuidePage }))
);
const UpscOMRGuidePage = lazy(() =>
  import('./pages/exams/UpscOMRGuidePage').then((m) => ({ default: m.UpscOMRGuidePage }))
);
const MppscOMRGuidePage = lazy(() =>
  import('./pages/exams/MppscOMRGuidePage').then((m) => ({ default: m.MppscOMRGuidePage }))
);
const NavodayaOMRGuidePage = lazy(() =>
  import('./pages/exams/NavodayaOMRGuidePage').then((m) => ({ default: m.NavodayaOMRGuidePage }))
);

// Legal & Trust Pages (lazy chunks)
const AboutPage = lazy(() =>
  import('./pages/legal/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/legal/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/legal/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/legal/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const CopyrightPolicyPage = lazy(() =>
  import('./pages/legal/CopyrightPolicyPage').then((m) => ({ default: m.CopyrightPolicyPage }))
);
const RefundPolicyPage = lazy(() =>
  import('./pages/legal/RefundPolicyPage').then((m) => ({ default: m.RefundPolicyPage }))
);
const DeleteAccountPage = lazy(() =>
  import('./pages/legal/DeleteAccountPage').then((m) => ({ default: m.DeleteAccountPage }))
);

// Phase 2 Public PYQ Library & Paper Detail (lazy chunks, zero pdfjs-dist imports)
const PYQLibraryPage = lazy(() =>
  import('./pages/pyq/PYQLibraryPage').then((m) => ({ default: m.PYQLibraryPage }))
);
const PYQPaperDetailPage = lazy(() =>
  import('./pages/pyq/PYQPaperDetailPage').then((m) => ({ default: m.PYQPaperDetailPage }))
);

// Phase 3 Public CBT Library & Paper Detail (lazy chunks)
const CBTLibraryPage = lazy(() =>
  import('./pages/cbt/CBTLibraryPage').then((m) => ({ default: m.CBTLibraryPage }))
);
const CBTPaperDetailPage = lazy(() =>
  import('./pages/cbt/CBTPaperDetailPage').then((m) => ({ default: m.CBTPaperDetailPage }))
);

// Phase 4 Public Mock Tests Library, Detail & Custom Builder (lazy chunks)
const MockTestsLibraryPage = lazy(() =>
  import('./pages/mock/MockTestsLibraryPage').then((m) => ({ default: m.MockTestsLibraryPage }))
);
const MockTestDetailPage = lazy(() =>
  import('./pages/mock/MockTestDetailPage').then((m) => ({ default: m.MockTestDetailPage }))
);
const CustomMockBuilderPage = lazy(() =>
  import('./pages/mock/CustomMockBuilderPage').then((m) => ({ default: m.CustomMockBuilderPage }))
);

const StudentToolsHub = lazy(() =>
  import('./pages/tools/StudentToolsHub').then((m) => ({ default: m.StudentToolsHub }))
);
const KidsGamesHub = lazy(() =>
  import('./pages/games/KidsGamesHub').then((m) => ({ default: m.KidsGamesHub }))
);
const BrainGamesHub = lazy(() =>
  import('./pages/games/BrainGamesHub').then((m) => ({ default: m.BrainGamesHub }))
);
const PdfToolsHub = lazy(() =>
  import('./pages/tools/PdfToolsHub').then((m) => ({ default: m.PdfToolsHub }))
);
const ImageToolsHub = lazy(() =>
  import('./pages/tools/ImageToolsHub').then((m) => ({ default: m.ImageToolsHub }))
);
const TeacherToolsHub = lazy(() =>
  import('./pages/tools/TeacherToolsHub').then((m) => ({ default: m.TeacherToolsHub }))
);
const DailyLearningHub = lazy(() =>
  import('./pages/resources/DailyLearningHub').then((m) => ({ default: m.DailyLearningHub }))
);
const FreeResourcesHub = lazy(() =>
  import('./pages/resources/FreeResourcesHub').then((m) => ({ default: m.FreeResourcesHub }))
);

// SEO Metadata & Analytics Utilities
import { updatePageSEO } from './utils/seo';
import { getRouteSEO } from './utils/seoConfig';
import { isChildDirectedRoute, trackOMREvent, trackPageView } from './utils/analytics';

import { OMRConfig, PracticeLaunchConfig, TestResult } from './types/omr';
import { DEFAULT_OMR_CONFIG, TEMPLATES_DATA, getTodayFormattedDate } from './data/templates';
import { BLOG_ARTICLES } from './data/blogArticles';
import { loadAppSettings } from './utils/appSettings';
import { evaluatePracticeAttempt } from './utils/practiceEngine';

const VALID_PUBLIC_ROUTES = [
  'home',
  'creator',
  'templates',
  'saved',
  'tests',
  'practice',
  'pyq',
  'pyq/local-practice',
  'cbt',
  'mock-tests',
  'mock-tests/daily',
  'mock-tests/custom',
  'results',
  'analytics',
  'pricing',
  'blog',
  'faq',
  'profile',
  'login',
  'signin',
  'auth',
  'signup',
  'register',
  'settings',
  'dashboard',
  'my-purchases',
  'omr-sheet-generator',
  'omr-sheet-maker',
  'omr-sheet-pdf',
  'blank-omr-sheet-pdf',
  'exam-planner',
  'test-pass',
  'notes',
  'free-kit',
  'online-omr-sheet',
  'omr-sheet-for-coaching',
  'omr-sheet-for-schools',
  'omr-practice',
  'omr-exams',
  'neet-omr-sheet',
  'jee-omr-sheet',
  'ssc-omr-sheet',
  'cuet-omr-sheet',
  'ctet-omr-sheet',
  'hindi/ctet-omr-sheet',
  'reet-omr-sheet',
  'uptet-omr-sheet',
  'mptet-varg-2-omr-sheet',
  'mptet-varg-3-omr-sheet',
  'sainik-school-omr-sheet',
  'upsc-omr-sheet',
  'mppsc-omr-sheet',
  'navodaya-omr-sheet',
  'about',
  'contact',
  'privacy-policy',
  'terms',
  'terms-and-conditions',
  'copyright-policy',
  'refund',
  'delete-account',
  'student-tools',
  'kids-games',
  'kids-games/addition',
  'kids-games/multiplication',
  'kids-games/alphabet-matching',
  'kids-games/memory-matching',
  'kids-games/english-spelling',
  'brain-games',
  'brain-games/sudoku',
  'brain-games/memory-card',
  'brain-games/number-series',
  'brain-games/sliding-puzzle',
  'brain-games/word-scramble',
  'pdf-tools',
  'image-tools',
  'teacher-tools',
  'daily-learning',
  'free-resources',
];

const VALID_ADMIN_ROUTES = new Set([
  'admin',
  'admin/login',
  'admin/categories',
  'admin/exams',
  'admin/papers',
  'admin/papers/omr',
  'admin/papers/cbt',
  'admin/papers/cbt/new',
  'admin/papers/new',
  'admin/questions',
  'admin/mock-tests',
  'admin/mock-tests/new',
  'admin/import',
  'admin/users',
  'admin/banners',
  'admin/settings',
  'admin/settings/seo',
  'admin/settings/website',
  'admin/audit-logs',
]);

const isAdminRoute = (route: string): boolean => {
  if (VALID_ADMIN_ROUTES.has(route)) return true;
  if (/^admin\/papers\/[^/]+\/edit$/.test(route)) return true;
  if (/^admin\/papers\/cbt\/[^/]+\/edit$/.test(route)) return true;
  if (/^admin\/mock-tests\/[^/]+\/edit$/.test(route)) return true;
  return false;
};

const normalizeRouteAlias = (raw: string): string => {
  if (raw === 'sign-in') return 'login';
  if (raw === 'sign-up') return 'signup';
  if (raw === 'about-us') return 'about';
  if (raw === 'contact-us') return 'contact';
  if (raw === 'privacy') return 'privacy-policy';
  if (raw === 'terms-and-conditions') return 'terms';
  if (raw === 'copyright' || raw === 'dmca' || raw === 'content-removal') return 'copyright-policy';
  if (raw === 'refund-policy' || raw === 'refund-and-cancellation-policy' || raw === 'cancellation-policy') return 'refund';
  return raw;
};

const isPYQPracticeRoute = (route: string): boolean => {
  if (route === 'pyq/local-practice') return true;
  return /^pyq\/[a-z0-9-]+\/[a-z0-9-]+\/practice$/i.test(route);
};

const isPYQRoute = (route: string): boolean => {
  if (route === 'pyq' || route === 'pyq/local-practice') return true;
  if (/^pyq\/[a-z0-9-]+$/i.test(route)) return true;
  if (/^pyq\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(route)) return true;
  if (/^pyq\/[a-z0-9-]+\/[a-z0-9-]+\/practice$/i.test(route)) return true;
  return false;
};

const isCBTAttemptRoute = (route: string): boolean => {
  return /^cbt\/[a-z0-9-]+\/[a-z0-9-]+\/(attempt|practice)$/i.test(route);
};

const isCBTRoute = (route: string): boolean => {
  if (route === 'cbt') return true;
  if (/^cbt\/[a-z0-9-]+$/i.test(route)) return true;
  if (/^cbt\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(route)) return true;
  if (isCBTAttemptRoute(route)) return true;
  return false;
};

// Register gate (Ritik, 29 Dec 2026): PYQ/CBT practice options sabko dikhenge,
// par practice shuru karne se pehle free register/login zaroori hai.
// Local PDF practice free tool hai, isliye gate se bahar hai.
const isRegisterGatedRoute = (route: string): boolean => {
  if (route === 'pyq/local-practice') return false;
  return isPYQPracticeRoute(route) || isCBTAttemptRoute(route);
};

const isMockAttemptRoute = (route: string): boolean => {
  if (route === 'mock-tests/daily') return true;
  if (/^mock-tests\/custom\/[^/]+\/attempt$/i.test(route)) return true;
  if (/^mock-tests\/[a-z0-9-]+\/[a-z0-9-]+\/(attempt|practice)$/i.test(route)) return true;
  return false;
};

const isMockRoute = (route: string): boolean => {
  if (route === 'mock-tests' || route === 'mock-tests/daily' || route === 'mock-tests/custom') {
    return true;
  }
  if (/^mock-tests\/[a-z0-9-]+$/i.test(route)) return true;
  if (/^mock-tests\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(route)) return true;
  if (isMockAttemptRoute(route)) return true;
  return false;
};

const isValidAppRoute = (route: string): boolean => {
  if (VALID_PUBLIC_ROUTES.includes(route)) return true;
  if (isAdminRoute(route)) return true;
  if (isPYQRoute(route)) return true;
  if (isCBTRoute(route)) return true;
  if (isMockRoute(route)) return true;
  if (route === 'scan' || route.startsWith('scan/')) return true;
  if (route.startsWith('blog/')) {
    const slug = route.slice('blog/'.length);
    return BLOG_ARTICLES.some((art) => art.slug === slug);
  }
  return false;
};

const getInitialRoute = (overrideRoute?: string): string => {
  if (overrideRoute) {
    const normalizedOverride = normalizeRouteAlias(overrideRoute.replace(/^\/+|\/+$/g, ''));
    if (normalizedOverride === 'scan' || normalizedOverride.startsWith('scan/')) {
      return 'scan-retired';
    }
    if (isValidAppRoute(normalizedOverride)) {
      return normalizedOverride;
    }
  }
  if (typeof window === 'undefined') return 'home';
  const rawPath = normalizeRouteAlias(window.location.pathname.replace(/^\/+|\/+$/g, ''));
  if (!rawPath || rawPath === 'index.html') return 'home';
  if (rawPath === 'scan' || rawPath.startsWith('scan/')) return 'scan-retired';
  if (isValidAppRoute(rawPath)) {
    return rawPath;
  }
  return 'not-found';
};

// Normalize legacy TestResult records if any exist in localStorage/Firestore
function normalizeTestResult(raw: any): TestResult {
  const totalQ = Number(raw.totalQuestions) || 50;
  const correct = Number(raw.correct) || 0;
  const wrong = Number(raw.wrong) || 0;
  const attempted = Number(raw.attempted) || correct + wrong;
  const unattempted =
    raw.unattempted !== undefined
      ? Number(raw.unattempted)
      : raw.skipped !== undefined
      ? Number(raw.skipped)
      : Math.max(0, totalQ - attempted);
  const markingCorrect =
    typeof raw.markingCorrect === 'number' && raw.markingCorrect > 0
      ? raw.markingCorrect
      : 4;
  const markingWrong =
    typeof raw.markingWrong === 'number' && raw.markingWrong <= 0
      ? raw.markingWrong
      : -1;
  const answerKeyStatus: 'complete' | 'partial' | 'missing' | undefined =
    raw.answerKeyStatus === 'complete' ||
    raw.answerKeyStatus === 'partial' ||
    raw.answerKeyStatus === 'missing'
      ? raw.answerKeyStatus
      : undefined;
  const evaluatedQuestionsCount =
    typeof raw.evaluatedQuestionsCount === 'number' && Number.isFinite(raw.evaluatedQuestionsCount)
      ? Math.max(0, Math.min(totalQ, Math.round(raw.evaluatedQuestionsCount)))
      : undefined;
  const notEvaluated =
    typeof raw.notEvaluated === 'number' && Number.isFinite(raw.notEvaluated)
      ? Math.max(0, Math.min(totalQ, Math.round(raw.notEvaluated)))
      : undefined;
  const isMissingKey =
    answerKeyStatus === 'missing' ||
    (answerKeyStatus === undefined &&
      evaluatedQuestionsCount === 0 &&
      raw.verifiedByServer !== true);
  const rawMax =
    typeof raw.maxScore === 'number' && Number.isFinite(raw.maxScore)
      ? raw.maxScore
      : typeof raw.totalMarks === 'number' && Number.isFinite(raw.totalMarks)
      ? raw.totalMarks
      : undefined;
  const maxScore = isMissingKey
    ? 0
    : rawMax !== undefined
    ? rawMax
    : answerKeyStatus === 'partial' && evaluatedQuestionsCount !== undefined
    ? evaluatedQuestionsCount * markingCorrect
    : totalQ * markingCorrect;
  const score = isMissingKey ? 0 : Number(raw.score) || 0;
  const percentage =
    isMissingKey
      ? 0
      : typeof raw.percentage === 'number' && Number.isFinite(raw.percentage)
      ? raw.percentage
      : maxScore > 0
      ? Math.max(0, Math.round((score / maxScore) * 100))
      : 0;
  const accuracy =
    isMissingKey
      ? 0
      : raw.accuracy !== undefined
      ? Number(raw.accuracy)
      : correct + wrong > 0
      ? Math.round((correct / (correct + wrong)) * 100)
      : 0;

  return {
    id: raw.id || `test-${Date.now()}`,
    attemptId: raw.attemptId,
    sheetId: raw.sheetId || 'practice-omr',
    testName: raw.testName || 'Practice Assessment',
    date: raw.date || new Date().toLocaleDateString('en-IN'),
    totalQuestions: totalQ,
    attempted,
    correct,
    wrong,
    unattempted,
    ...(notEvaluated !== undefined ? { notEvaluated } : {}),
    ...(evaluatedQuestionsCount !== undefined ? { evaluatedQuestionsCount } : {}),
    ...(answerKeyStatus ? { answerKeyStatus } : {}),
    ...(typeof raw.evaluationPending === 'boolean'
      ? { evaluationPending: raw.evaluationPending }
      : {}),
    score,
    maxScore,
    markingCorrect,
    markingWrong,
    accuracy,
    percentage,
    ...(typeof raw.optionsCount === 'number' &&
    Number.isInteger(raw.optionsCount) &&
    raw.optionsCount >= 2 &&
    raw.optionsCount <= 6
      ? { optionsCount: raw.optionsCount as 2 | 3 | 4 | 5 | 6 }
      : {}),
    timeTaken: raw.timeTaken || '00:00',
    answers: raw.answers || {},
    answerKey: raw.answerKey || {},
    sectionPerformance: raw.sectionPerformance,
    ...(Array.isArray(raw.subjectWise) ? { subjectWise: raw.subjectWise } : {}),
    ...(Array.isArray(raw.questionReviews) ? { questionReviews: raw.questionReviews } : {}),
    verifiedByServer: raw.verifiedByServer === true,
    ...(typeof raw.serverEvaluationId === 'string' && raw.serverEvaluationId
      ? { serverEvaluationId: raw.serverEvaluationId }
      : {}),
    scoringSource: raw.verifiedByServer === true ? 'server_verified' : 'client_practice',
  };
}

function validateAnswerKeyCompleteness(
  rawKey: Record<number, string> | undefined,
  totalQuestions: number,
  validOptions: string[] = ['A', 'B', 'C', 'D', 'E']
) {
  const validKey: Record<number, string> = {};
  const missingQuestions: number[] = [];

  for (let qNum = 1; qNum <= totalQuestions; qNum++) {
    const val = rawKey?.[qNum]?.trim().toUpperCase();
    if (val && validOptions.includes(val)) {
      validKey[qNum] = val;
    } else {
      missingQuestions.push(qNum);
    }
  }

  return {
    validKey,
    configuredCount: Object.keys(validKey).length,
    missingQuestions,
    missingCount: missingQuestions.length,
    isComplete: missingQuestions.length === 0,
  };
}

function AppMain({ initialRoute }: { initialRoute?: string }) {
  const { user, loading, passwordRecovery, clearPasswordRecovery, authRedirectError, clearAuthRedirectError } = useAuth();
  const [currentRoute, setCurrentRoute] = useState<string>(() => getInitialRoute(initialRoute));
  const [routeSearch, setRouteSearch] = useState<string>(() => {
    if (initialRoute && initialRoute.includes('?')) {
      return initialRoute.slice(initialRoute.indexOf('?'));
    }
    return typeof window !== 'undefined' ? window.location.search : '';
  });
  const [pwaBannerVisible, setPwaBannerVisible] = useState<boolean>(false);
  const [activeEditorConfig, setActiveEditorConfig] = useState<OMRConfig>(() => ({
    ...DEFAULT_OMR_CONFIG,
    id: generateUniqueSheetId(),
    header: {
      ...DEFAULT_OMR_CONFIG.header,
      date: getTodayFormattedDate(),
    },
  }));

  const ownerScope = resolveOwnerScope(user?.uid);
  const activeStorageScopeRef = useRef<string>(ownerScope);

  const getSavedSheetsKey = (scope: string) =>
    scope === 'guest' ? 'omrwallah_saved_sheets' : `omrwallah_saved_sheets_${scope}`;

  const getTestResultsKey = (scope: string) =>
    scope === 'guest' ? 'omrwallah_test_results' : `omrwallah_test_results_${scope}`;

  const readScopedSheets = (scope: string): OMRConfig[] => {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
    const cached = localStorage.getItem(getSavedSheetsKey(scope));
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (s: OMRConfig) =>
                s.id !== 'neet-200-full' && s.id !== 'jee-main-75' && s.id !== 'default-omr'
            )
            .map((s: OMRConfig) =>
              isSharedStaticSheetId(s.id) ? { ...s, id: generateUniqueSheetId(s.userId) } : s
            );
        }
      } catch {
        // fallback
      }
    }
    return [];
  };

  const readScopedTestResults = (scope: string): TestResult[] => {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
    const cached = localStorage.getItem(getTestResultsKey(scope));
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed.map(normalizeTestResult);
        }
      } catch {
        // fallback
      }
    }
    return [];
  };

  const [savedSheets, setSavedSheets] = useState<OMRConfig[]>(() => readScopedSheets(ownerScope));

  const [testResults, setTestResults] = useState<TestResult[]>(() =>
    readScopedTestResults(ownerScope)
  );

  const [activeResult, setActiveResult] = useState<TestResult | null>(() => {
    const initial = readScopedTestResults(ownerScope);
    return initial.length > 0 ? initial[0] : null;
  });

  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'signup' }>({
    open: false,
    mode: 'login',
  });
  // Register gate: guest ne jis PYQ/CBT practice par click kiya, login ke baad wahi khulega
  const [pendingAuthRoute, setPendingAuthRoute] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !pendingAuthRoute) return;
    const target = pendingAuthRoute;
    setPendingAuthRoute(null);
    const qIdx = target.indexOf('?');
    const targetRoute = qIdx >= 0 ? target.slice(0, qIdx) : target;
    const targetSearch = qIdx >= 0 ? target.slice(qIdx) : '';
    setCurrentRoute(targetRoute);
    setRouteSearch(targetSearch);
    if (typeof window !== 'undefined') {
      if (`${window.location.pathname}${window.location.search}` !== `/${target}`) {
        window.history.pushState(null, '', `/${target}`);
      }
      window.scrollTo({ top: 0 });
    }
  }, [user, pendingAuthRoute]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [practiceZenMode, setPracticeZenMode] = useState<boolean>(false);
  const [pendingPracticeConfig, setPendingPracticeConfig] =
    useState<PracticeLaunchConfig | null>(null);

  // Immediately isolate savedSheets, testResults & activeResult whenever the signed-in UID changes
  // (e.g. Guest -> New Account, Account A -> Account B, or Sign Out) so another user's local data never leaks
  useEffect(() => {
    if (activeStorageScopeRef.current === ownerScope) return;
    activeStorageScopeRef.current = ownerScope;
    const scopedSheets = readScopedSheets(ownerScope);
    const scopedResults = readScopedTestResults(ownerScope);
    setSavedSheets(scopedSheets);
    setTestResults(scopedResults);
    setActiveResult(scopedResults.length > 0 ? scopedResults[0] : null);
  }, [ownerScope]);

  // Keep '/' accessible when users click the brand logo; AuthModal onSuccess handles post-login redirect to dashboard

  // Initial fetch of published CMS content from Firestore strictly for CMS-backed catalog routes
  // (never during Node SSG, and never on static SEO/PDF/template/creator/legal/game/tool pages)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isCmsBackedRoute =
      currentRoute === 'home' ||
      currentRoute === 'test-pass' ||
      currentRoute === 'pyq' ||
      currentRoute.startsWith('pyq/') ||
      currentRoute === 'cbt' ||
      currentRoute.startsWith('cbt/') ||
      currentRoute === 'mock-tests' ||
      currentRoute.startsWith('mock-tests/') ||
      currentRoute === 'daily-practice' ||
      currentRoute === 'admin' ||
      currentRoute.startsWith('admin/');
    if (!isCmsBackedRoute) return;
    fetchPublishedCMSFromFirestore().catch((err) => {
      console.warn('Initial CMS fetch warning:', err);
    });
  }, [currentRoute]);

  // Sync savedSheets strictly to the active ownerScope key
  useEffect(() => {
    if (activeStorageScopeRef.current !== ownerScope) return;
    try {
      localStorage.setItem(getSavedSheetsKey(ownerScope), JSON.stringify(savedSheets));
    } catch (e) {
      console.warn('Storage quota or disabled', e);
    }
  }, [savedSheets, ownerScope]);

  // Sync testResults strictly to the active ownerScope key
  useEffect(() => {
    if (activeStorageScopeRef.current !== ownerScope) return;
    try {
      localStorage.setItem(getTestResultsKey(ownerScope), JSON.stringify(testResults));
    } catch (e) {
      console.warn('Storage quota or disabled', e);
    }
  }, [testResults, ownerScope]);

  // One-shot bounded Firestore sync per authenticated session (avoids continuous long-polling onSnapshot reconnect reads)
  const activeUserUid = user?.uid ?? null;
  const syncedCloudUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeUserUid) {
      syncedCloudUidRef.current = null;
      return;
    }
    if (syncedCloudUidRef.current === activeUserUid) return;
    // Supabase mode me uid Supabase UUID hai; Firestore sheets/results sync
    // hit karne se sirf quota cooldown banta tha (Daily Limit false alarm).
    // Local storage sync upar wale effects se chalta rehta hai.
    if (isSupabaseActive()) return;
    syncedCloudUidRef.current = activeUserUid;

    let cancelled = false;
    const uid = activeUserUid;

    Promise.allSettled([getUserOMRSheets(uid), getUserTestResults(uid)]).then(
      ([sheetsOutcome, resultsOutcome]) => {
        if (cancelled) return;

        if (sheetsOutcome.status === 'fulfilled') {
          const safeCloud = Array.isArray(sheetsOutcome.value) ? sheetsOutcome.value : [];
          setSavedSheets((prev) => {
            const firestoreIds = new Set(safeCloud.map((s) => s.id));
            const localOnly = prev.filter((s) => !firestoreIds.has(s.id) && s.userId === uid);
            return [...safeCloud, ...localOnly];
          });
        }

        if (resultsOutcome.status === 'fulfilled') {
          const normalized = Array.isArray(resultsOutcome.value)
            ? resultsOutcome.value.map(normalizeTestResult)
            : [];
          setTestResults((prev) => {
            const firestoreIds = new Set(normalized.map((r) => r.id));
            const firestoreAttemptIds = new Set(
              normalized.map((r) => r.attemptId).filter((a): a is string => Boolean(a))
            );
            const localOnly = prev.filter(
              (r) =>
                r.userId === uid &&
                !firestoreIds.has(r.id) &&
                !(r.attemptId && firestoreAttemptIds.has(r.attemptId))
            );
            const merged = [...normalized, ...localOnly];
            setActiveResult((curr) => {
              if (
                curr &&
                merged.some(
                  (m) => m.id === curr.id || (curr.attemptId && m.attemptId === curr.attemptId)
                )
              ) {
                return curr;
              }
              return merged[0] || null;
            });
            return merged;
          });
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [activeUserUid]);

  // Sync route and query string on browser back/forward
  useEffect(() => {
    const handlePopState = () => {
      const nextRoute = getInitialRoute();
      if (isChildDirectedRoute(currentRoute) !== isChildDirectedRoute(nextRoute)) {
        window.location.reload();
        return;
      }
      setCurrentRoute(nextRoute);
      setRouteSearch(window.location.search);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentRoute]);

  // Update Document Title, Meta tags, Structured JSON-LD, and GA4 SPA page_view on route change
  useEffect(() => {
    const seo = getRouteSEO(currentRoute);
    updatePageSEO(seo);
    const pagePath = currentRoute === 'home' ? '/' : `/${currentRoute}`;
    trackPageView(pagePath, seo.title);
  }, [currentRoute]);

  // Resolve /results?attempt=<id> (or last submitted/viewed scorecard) across both
  // React/Firestore testResults AND local unified PYQ/CBT/Mock results so reloads always open the right scorecard
  useEffect(() => {
    if (currentRoute !== 'results') return;
    const requestedAttempt = new URLSearchParams(routeSearch).get('attempt');
    let targetId = requestedAttempt || '';
    if (!targetId) {
      try {
        targetId = localStorage.getItem(`omrwallah_last_active_result_${ownerScope}`) || '';
      } catch {
        targetId = '';
      }
    }
    if (!targetId) return;

    const fromTestResults = testResults.find(
      (r) => r.id === targetId || r.attemptId === targetId
    );
    if (fromTestResults) {
      setActiveResult((curr) =>
        curr && (curr.id === fromTestResults.id || (fromTestResults.attemptId && curr.attemptId === fromTestResults.attemptId))
          ? curr
          : fromTestResults
      );
      return;
    }

    const unified = findUnifiedResultById(targetId, ownerScope);
    if (!unified && requestedAttempt) {
      // Galat attempt id: purana active result saaf karo, dusra result na dikhe.
      setActiveResult(null);
    }
    if (unified) {
      const converted = unifiedResultToTestResult(unified);
      setActiveResult((curr) =>
        curr && (curr.id === converted.id || (converted.attemptId && curr.attemptId === converted.attemptId))
          ? curr
          : converted
      );
    }
  }, [currentRoute, routeSearch, testResults, ownerScope]);

  // Track result_viewed when a visitor opens or switches to a test scorecard on /results
  const lastViewedResultIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (currentRoute !== 'results') {
      lastViewedResultIdRef.current = null;
      return;
    }
    if (!activeResult || lastViewedResultIdRef.current === activeResult.id) {
      return;
    }
    lastViewedResultIdRef.current = activeResult.id;
    trackOMREvent('result_viewed', {
      attempt_id: activeResult.attemptId || activeResult.id,
      question_count: activeResult.totalQuestions,
      attempted_count: activeResult.attempted,
      accuracy_pct: activeResult.accuracy,
      source_page: 'practice_result',
    });
  }, [currentRoute, activeResult]);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: String(Date.now()), message, type });
  }, []);

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<Omit<ToastMessage, 'id'>>).detail;
      if (detail?.message) setToast({ ...detail, id: String(Date.now()) });
    };
    window.addEventListener('omr:toast', onToast);
    return () => window.removeEventListener('omr:toast', onToast);
  }, []);

  useEffect(() => {
    if (!authRedirectError) return;
    showToast(authRedirectError, 'error');
    clearAuthRedirectError();
  }, [authRedirectError, clearAuthRedirectError, showToast]);

  const handleNavigate = (rawRoute: string) => {
    const qIdx = rawRoute.indexOf('?');
    const pathPart = qIdx >= 0 ? rawRoute.slice(0, qIdx) : rawRoute;
    const searchPart = qIdx >= 0 ? rawRoute.slice(qIdx) : '';
    const cleaned = pathPart.replace(/^\/+|\/+$/g, '');
    const route = normalizeRouteAlias(cleaned || 'home');
    if (route === 'scan' || route.startsWith('scan/')) {
      setCurrentRoute('scan-retired');
      setRouteSearch('');
      if (window.location.pathname !== '/scan') {
        window.history.pushState(null, '', '/scan');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (route === 'login' || route === 'signin' || route === 'auth') {
      setAuthModal({ open: true, mode: 'login' });
      return;
    }
    if (route === 'signup' || route === 'register') {
      setAuthModal({ open: true, mode: 'signup' });
      return;
    }
    // Register gate: PYQ/CBT practice click par pehle register, fir practice
    if (isRegisterGatedRoute(route) && !user) {
      if (loading) {
        showToast('Ek second, login check ho raha hai...', 'info');
        return;
      }
      setPendingAuthRoute(`${route}${searchPart}`);
      setAuthModal({ open: true, mode: 'signup' });
      showToast('Pehle free register karo, fir PYQ/CBT practice shuru karo', 'info');
      return;
    }
    const targetPath = route === 'home' ? '/' : `/${route}`;
    const targetUrl = `${targetPath}${searchPart}`;
    const leavingOrEnteringKids =
      isChildDirectedRoute(currentRoute) !== isChildDirectedRoute(route);
    if (leavingOrEnteringKids && typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.location.assign(targetUrl);
      }
      return;
    }
    setCurrentRoute(route);
    setRouteSearch(searchPart);
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const initialSearchQuery = new URLSearchParams(routeSearch).get('q') || '';

  const handleSelectTemplate = (templateId: string) => {
    const tmpl = TEMPLATES_DATA.find((t) => t.id === templateId);
    if (tmpl) {
      trackOMREvent('template_selected', {
        template_id: tmpl.id,
        exam_type: tmpl.examTag || tmpl.category,
        question_count: tmpl.questions,
        options_count: tmpl.options,
        source_page: currentRoute,
      });
      setActiveEditorConfig({
        ...tmpl.config,
        id: generateUniqueSheetId(user?.uid),
        header: {
          ...tmpl.config.header,
          date: getTodayFormattedDate(),
        },
        updatedAt: new Date().toISOString(),
      });
      handleNavigate('creator');
      showToast(`Loaded ${tmpl.name} into editor`, 'info');
    }
  };

  const handleStartPracticePreset = (preset: PracticeLaunchConfig) => {
    trackOMREvent('template_selected', {
      template_id: preset.id,
      exam_type: preset.examType || 'General',
      question_count: preset.questionsCount,
      options_count: preset.optionsCount || 4,
      source_page: `${currentRoute}_practice`,
    });
    setPendingPracticeConfig(preset);
    handleNavigate('practice');
    showToast(`Loaded ${preset.name} (${preset.questionsCount} Qs) for online practice`, 'success');
  };

  const upsertSavedSheetState = (target: OMRConfig, replaceId?: string) => {
    setSavedSheets((prev) => {
      const existingIdx = prev.findIndex(
        (s) => s.id === target.id || (replaceId ? s.id === replaceId : false)
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = target;
        return updated.filter((s, idx) => idx === existingIdx || s.id !== target.id);
      }
      return [target, ...prev];
    });
  };

  const handleSaveSheet = async (config: OMRConfig): Promise<OMRConfig> => {
    const originalId = config.id;
    const localSafeConfig: OMRConfig = {
      ...config,
      id: isSharedStaticSheetId(config.id) ? generateUniqueSheetId(user?.uid) : config.id,
      updatedAt: new Date().toISOString(),
    };

    upsertSavedSheetState(localSafeConfig, originalId);
    setActiveEditorConfig(localSafeConfig);

    if (user && !isSupabaseActive()) {
      try {
        const savedSheet = await saveOMRSheetToFirestore(localSafeConfig, user.uid);
        upsertSavedSheetState(savedSheet, localSafeConfig.id);
        setActiveEditorConfig(savedSheet);
        showToast('Saved to Cloud Firestore!', 'success');
        return savedSheet;
      } catch (err) {
        console.error('Firestore save error:', err);
        showToast('Saved locally (Cloud sync failed).', 'info');
        return localSafeConfig;
      }
    } else {
      showToast(
        user ? 'Saved locally.' : 'Saved locally. Sign in to sync across devices!',
        'info'
      );
      return localSafeConfig;
    }
  };

  const handleDeleteSheet = async (id: string) => {
    setSavedSheets((prev) => prev.filter((s) => s.id !== id));
    if (user && !isSupabaseActive()) {
      try {
        await deleteOMRSheetFromFirestore(id);
        showToast('Sheet deleted from cloud', 'info');
      } catch (err) {
        console.error('Firestore delete error:', err);
      }
    }
  };

  const handleDuplicateSheet = async (config: OMRConfig) => {
    const duplicated: OMRConfig = {
      ...config,
      id: generateUniqueSheetId(user?.uid),
      userId: user?.uid,
      title: `${config.title} (Copy)`,
      updatedAt: new Date().toISOString(),
    };
    setSavedSheets((prev) => [duplicated, ...prev]);
    if (user && !isSupabaseActive()) {
      try {
        const savedCopy = await saveOMRSheetToFirestore(duplicated, user.uid);
        upsertSavedSheetState(savedCopy, duplicated.id);
      } catch (err) {
        console.error(err);
      }
    }
    showToast('Sheet duplicated successfully', 'success');
  };

  const recordTestResult = (result: TestResult) => {
    const stampedResult: TestResult = user
      ? { ...result, userId: user.uid }
      : result;
    const scopeAtRecord = resolveOwnerScope(user?.uid);

    setActiveResult(stampedResult);
    try {
      localStorage.setItem(
        `omrwallah_last_active_result_${scopeAtRecord}`,
        stampedResult.attemptId || stampedResult.id
      );
    } catch {
      // ignore storage errors
    }
    setTestResults((prev) => {
      const next = [
        stampedResult,
        ...prev.filter(
          (r) =>
            r.id !== stampedResult.id &&
            !(stampedResult.attemptId && r.attemptId === stampedResult.attemptId)
        ),
      ];
      try {
        localStorage.setItem(getTestResultsKey(scopeAtRecord), JSON.stringify(next));
      } catch (e) {
        console.warn('Storage quota or disabled', e);
      }
      return next;
    });

    // Supabase mode me result local rehta hai; Firestore save quota
    // cooldown bana kar Daily Limit false alarm deta tha.
    if (user && !isSupabaseActive()) {
      saveTestResultToFirestore(stampedResult, user.uid)
        .then((savedResult) => {
          const normalizedSaved: TestResult = {
            ...savedResult,
            attemptId: savedResult.attemptId || stampedResult.attemptId,
            userId: user.uid,
            verifiedByServer: stampedResult.verifiedByServer === true,
            ...(stampedResult.serverEvaluationId
              ? { serverEvaluationId: stampedResult.serverEvaluationId }
              : {}),
            scoringSource:
              stampedResult.verifiedByServer === true ? 'server_verified' : 'client_practice',
          };
          if (normalizedSaved.id !== stampedResult.id) {
            setActiveResult((curr) =>
              curr?.id === stampedResult.id ||
              (stampedResult.attemptId && curr?.attemptId === stampedResult.attemptId)
                ? normalizedSaved
                : curr
            );
            setTestResults((prev) => [
              normalizedSaved,
              ...prev.filter(
                (r) =>
                  r.id !== stampedResult.id &&
                  r.id !== normalizedSaved.id &&
                  !(stampedResult.attemptId && r.attemptId === stampedResult.attemptId)
              ),
            ]);
          }
        })
        .catch((err) => {
          console.error('Error saving test result to firestore:', err);
        });
    }
  };

  const handleUpdateTestResult = async (updated: TestResult) => {
    const stampedUpdated: TestResult = user ? { ...updated, userId: user.uid } : updated;
    setActiveResult(stampedUpdated);
    setTestResults((prev) => prev.map((r) => (r.id === stampedUpdated.id ? stampedUpdated : r)));
    if (user && !isSupabaseActive()) {
      try {
        const savedResult = await saveTestResultToFirestore(stampedUpdated, user.uid);
        if (savedResult.id !== stampedUpdated.id) {
          setActiveResult(savedResult);
          setTestResults((prev) =>
            prev.map((r) => (r.id === stampedUpdated.id ? savedResult : r))
          );
        }
      } catch (err) {
        console.error('Error updating test result in firestore:', err);
      }
    }
  };

  const handleDeleteTestResult = async (id: string) => {
    setTestResults((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      if (activeResult?.id === id) {
        setActiveResult(remaining[0] || null);
      }
      return remaining;
    });
    if (user && !isSupabaseActive()) {
      try {
        await deleteTestResultFromFirestore(id);
      } catch (err) {
        console.error('Error deleting test result from firestore:', err);
      }
    }
    showToast('Test result deleted.', 'info');
  };

  const handleViewResult = (testId: string) => {
    const found = testResults.find((r) => r.id === testId || r.attemptId === testId);
    let resolvedId = testId;
    if (found) {
      setActiveResult(found);
      resolvedId = found.attemptId || found.id;
    } else {
      const unified = findUnifiedResultById(testId, ownerScope);
      if (unified) {
        setActiveResult(unifiedResultToTestResult(unified));
        resolvedId = unified.attemptId;
      }
    }
    try {
      localStorage.setItem(`omrwallah_last_active_result_${ownerScope}`, resolvedId);
    } catch {
      // ignore storage errors
    }
    handleNavigate(`results?attempt=${encodeURIComponent(resolvedId)}`);
  };

  const handlePracticeComplete = async (
    marked: Record<number, string>,
    customKey?: Record<number, string>,
    testMeta?: {
      totalQuestions?: number;
      testName?: string;
      timeTaken?: string;
      markingCorrect?: number;
      markingWrong?: number;
      attemptId?: string;
      optionsCount?: number;
      allowEvaluateLater?: boolean;
      sections?: { name: string; startQ: number; endQ: number }[];
    }
  ): Promise<boolean> => {
    // Auto key band: purani cached key blank practice par apne aap nahi lagegi.
    // Key na ho to result Not Evaluated (0/N keyed) rahega, nakli score nahi.
    const activeKey: Record<number, string> =
      customKey && Object.keys(customKey).length > 0 ? { ...customKey } : {};

    const totalQuestions = testMeta?.totalQuestions || 50;
    const effectiveValidOptions =
      typeof testMeta?.optionsCount === 'number' &&
      testMeta.optionsCount >= 2 &&
      testMeta.optionsCount <= 6
        ? ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, Math.round(testMeta.optionsCount))
        : ['A', 'B', 'C', 'D', 'E'];
    const {
      validKey: finalAnswerKey,
      configuredCount,
    } = validateAnswerKeyCompleteness(activeKey, totalQuestions, effectiveValidOptions);

    const defaults = loadAppSettings();
    const markingCorrect =
      typeof testMeta?.markingCorrect === 'number' && testMeta.markingCorrect > 0
        ? testMeta.markingCorrect
        : defaults.defaultMarkingCorrect;
    const markingWrong =
      typeof testMeta?.markingWrong === 'number' && testMeta.markingWrong <= 0
        ? testMeta.markingWrong
        : defaults.defaultMarkingWrong;

    const evaluated = evaluatePracticeAttempt({
      answers: marked,
      answerKey: finalAnswerKey,
      totalQuestions,
      markingCorrect,
      markingWrong,
      sections: testMeta?.sections,
      validOptions: effectiveValidOptions,
    });

    const newResult: TestResult = {
      id: `test-${Date.now()}`,
      attemptId: testMeta?.attemptId,
      sheetId: 'practice-omr',
      testName:
        testMeta?.testName || `Interactive Practice Test (${totalQuestions} Questions)`,
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      totalQuestions,
      attempted: evaluated.attempted,
      correct: evaluated.correct,
      wrong: evaluated.wrong,
      unattempted: evaluated.unattempted,
      score: evaluated.score,
      maxScore: evaluated.maxScore,
      markingCorrect: evaluated.markingCorrect,
      markingWrong: evaluated.markingWrong,
      accuracy: evaluated.accuracy,
      percentage: evaluated.percentage,
      timeTaken: testMeta?.timeTaken || '00:00',
      answers: { ...marked },
      answerKey: finalAnswerKey,
      sectionPerformance: evaluated.sectionPerformance,
      ...(typeof testMeta?.optionsCount === 'number' &&
      Number.isInteger(testMeta.optionsCount) &&
      testMeta.optionsCount >= 2 &&
      testMeta.optionsCount <= 6
        ? { optionsCount: testMeta.optionsCount as 2 | 3 | 4 | 5 | 6 }
        : {}),
      notEvaluated: evaluated.notEvaluated,
      answerKeyStatus: evaluated.answerKeyStatus,
      evaluationPending: evaluated.evaluationPending,
      evaluatedQuestionsCount: evaluated.evaluatedQuestionsCount,
    };

    try {
      recordTestResult(newResult);
    } catch (err) {
      console.error('Failed to persist practice test result:', err);
      showToast('Could not save your scorecard yet. Please retry Submit.', 'error');
      return false;
    }

    trackOMREvent('practice_completed', {
      attempt_id: newResult.attemptId || newResult.id,
      question_count: totalQuestions,
      attempted_count: evaluated.attempted,
      accuracy_pct: evaluated.accuracy,
      source_page: 'practice',
    });
    handleNavigate(`results?attempt=${encodeURIComponent(newResult.attemptId || newResult.id)}`);
    return true;
  };

  // Dedicated full-screen shell for /admin/* Super Admin Portal
  if (isAdminRoute(currentRoute)) {
    return (
      <div className="omr-mobile-prototype">
        <Suspense
          fallback={
            <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex items-center justify-center p-8 text-xs font-bold text-slate-600">
              Loading Super Admin Portal...
            </div>
          }
        >
          <AdminPortalRouter
            currentRoute={currentRoute}
            onNavigate={handleNavigate}
            showToast={showToast}
          />
        </Suspense>
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    );
  }

  // Register gate screen: direct URL se PYQ/CBT practice kholne par bhi pehle register
  if (isRegisterGatedRoute(currentRoute) && !user) {
    if (loading) {
      return (
        <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex items-center justify-center p-8 text-xs font-bold text-slate-600">
          Login check ho raha hai...
        </div>
      );
    }
    const isCbtGate = currentRoute.startsWith('cbt/');
    return (
      <>
        <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex flex-col"><Navbar currentRoute={currentRoute} onNavigate={handleNavigate} onOpenAuth={(mode) => setAuthModal({ open: true, mode })} /><div className="flex flex-1 items-center justify-center p-6 pb-28 md:pb-6">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-8 text-center">
            <h1 className="text-2xl font-extrabold text-slate-900">Pehle Register Karo</h1>
            <p className="mt-3 text-sm text-slate-600">
              {isCbtGate ? 'CBT' : 'PYQ'} practice shuru karne ke liye free account banao.
              Register karte hi wahi paper khul jayega jise tumne chuna hai.
            </p>
            <button
              onClick={() => setAuthModal({ open: true, mode: 'signup' })}
              className="mt-6 w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700"
            >
              Free Register Karo
            </button>
            <button
              onClick={() => setAuthModal({ open: true, mode: 'login' })}
              className="mt-3 w-full rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              Pehle se account hai? Login Karo
            </button>
            <button
              onClick={() => handleNavigate(isCbtGate ? 'cbt' : 'pyq')}
              className="mt-4 text-xs font-semibold text-slate-500 underline"
            >
              Wapas {isCbtGate ? 'CBT' : 'PYQ'} papers dekho
            </button>
          </div>
          </div>
        </div>
        <MobileBottomNav currentRoute={currentRoute} onNavigate={handleNavigate} onOpenAuth={(mode) => setAuthModal({ open: true, mode })} />
        <AuthModal
          isOpen={authModal.open}
          mode={authModal.mode}
          onClose={() => setAuthModal({ open: false, mode: 'login' })}
          onSwitchMode={(mode) => setAuthModal({ open: true, mode })}
          onSuccess={() => {
            setAuthModal({ open: false, mode: 'login' });
            showToast('Welcome to OMRWallah! Practice shuru karo', 'success');
          }}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
        <OfflineIndicator />
      </>
    );
  }

  // Dedicated full-screen examination shell for PYQ Split-View PDF + OMR Practice & Local PDF Practice
  // Hides Navbar, Sidebar, Footer, MobileBottomNav, and Install Banner so nothing overlaps exam controls
  if (isPYQPracticeRoute(currentRoute)) {
    const isLocalMode = currentRoute === 'pyq/local-practice';
    const parts = currentRoute.split('/').filter(Boolean); // ['pyq', examSlug, paperSlug, 'practice']
    return (
      <div className="omr-mobile-prototype">
        {isLocalMode && <Navbar currentRoute={currentRoute} onNavigate={handleNavigate} onOpenAuth={(mode) => setAuthModal({ open: true, mode })} />}
        <Suspense
          fallback={
            <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex items-center justify-center p-8 text-xs font-bold text-slate-600">
              Loading Split-View PDF &amp; OMR Practice Interface...
            </div>
          }
        >
          <PYQPracticeWorkspace
            mode={isLocalMode ? 'local' : 'published'}
            examSlug={isLocalMode ? undefined : parts[1]}
            paperSlug={isLocalMode ? undefined : parts[2]}
            onNavigate={handleNavigate}
            onRecordTestResult={recordTestResult}
            showToast={showToast}
          />
        </Suspense>
        {isLocalMode && <MobileBottomNav currentRoute={currentRoute} onNavigate={handleNavigate} onOpenAuth={(mode) => setAuthModal({ open: true, mode })} />}
        <Toast toast={toast} onClose={() => setToast(null)} />
        <OfflineIndicator />
      </div>
    );
  }

  // Dedicated full-screen examination shell for CBT Exam Attempts (/cbt/:examSlug/:paperSlug/attempt|practice)
  // Hides Navbar, Sidebar, Footer, MobileBottomNav, and Install Banner so nothing overlaps exam controls
  if (isCBTAttemptRoute(currentRoute)) {
    const parts = currentRoute.split('/').filter(Boolean); // ['cbt', examSlug, paperSlug, 'attempt'|'practice']
    return (
      <div className="omr-mobile-prototype">
        <Suspense
          fallback={
            <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex items-center justify-center p-8 text-xs font-bold text-slate-600">
              Loading CBT Examination Interface...
            </div>
          }
        >
          <CBTExamWorkspace
            examSlug={parts[1]}
            paperSlug={parts[2]}
            onNavigate={handleNavigate}
            onRecordTestResult={recordTestResult}
            showToast={showToast}
          />
        </Suspense>
        <Toast toast={toast} onClose={() => setToast(null)} />
        <OfflineIndicator />
      </div>
    );
  }

  // Dedicated full-screen examination shell for Mock Test, Daily Practice & Custom Test Attempts
  if (isMockAttemptRoute(currentRoute)) {
    const isDaily = currentRoute === 'mock-tests/daily';
    const isCustom = /^mock-tests\/custom\/[^/]+\/attempt$/i.test(currentRoute);
    const parts = currentRoute.split('/').filter(Boolean);
    return (
      <div className="omr-mobile-prototype">
        <Suspense
          fallback={
            <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex items-center justify-center p-8 text-xs font-bold text-slate-600">
              Loading Mock Test Examination Interface...
            </div>
          }
        >
          <MockAttemptWorkspace
            mode={isDaily ? 'daily' : isCustom ? 'custom' : 'published'}
            examSlug={!isDaily && !isCustom ? parts[1] : undefined}
            mockSlug={!isDaily && !isCustom ? parts[2] : undefined}
            customId={isCustom ? parts[2] : undefined}
            onNavigate={handleNavigate}
            onRecordTestResult={recordTestResult}
            showToast={showToast}
          />
        </Suspense>
        <Toast toast={toast} onClose={() => setToast(null)} />
        <OfflineIndicator />
      </div>
    );
  }

  const isAppWorkspaceRoute = [
    'dashboard',
    'creator',
    'templates',
    'saved',
    'tests',
    'practice',
    'results',
    'analytics',
    'profile',
    'settings',
    'my-purchases',
  ].includes(currentRoute);

  return (
    <div className="omr-mobile-prototype min-h-screen bg-[#F8FAFC] flex flex-col font-sans text-slate-900 selection:bg-[#2463eb] selection:text-white w-full max-w-full overflow-x-hidden">
      {/* Top Header Navbar */}
      {(!practiceZenMode || currentRoute !== 'practice') && (
        <Navbar
          currentRoute={currentRoute}
          onNavigate={handleNavigate}
          onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
        />
      )}

      {/* Main Container */}
      <div className="flex-1 flex w-full max-w-full overflow-x-hidden min-w-0">
        {/* Workspace Sidebar (visible in app modes on desktop) */}
        {isAppWorkspaceRoute && (!practiceZenMode || currentRoute !== 'practice') && (
          <Sidebar
            currentRoute={currentRoute}
            onNavigate={handleNavigate}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          />
        )}

        {/* Dynamic Page Content */}
        <main
          className={`flex-1 min-w-0 w-full max-w-full overflow-x-hidden bg-slate-50 flex flex-col ${
            // Bottom nav ke liye neeche spacer div pehle se hai; main par
            // aur pb doge to footer ke neeche bada khali hissa banta hai.
            // Install banner in-flow hai, uske liye bhi extra pb nahi.
            currentRoute === 'practice'
              ? 'pb-0'
              : currentRoute.endsWith('/practice') || currentRoute.endsWith('/attempt')
              ? 'pb-20 sm:pb-20 md:pb-8'
              : 'pb-0 md:pb-8'
          }`}
        >
          {currentRoute === 'home' && (
            <HomePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
              onStartPractice={handleStartPracticePreset}
            />
          )}

          <Suspense
            fallback={
              <div
                aria-busy="true"
                aria-label="Loading page content"
                className="min-h-[115vh] flex-1 ow-container py-6 sm:py-10 space-y-6 animate-pulse"
              >
                <div className="space-y-3 max-w-xl">
                  <div className="h-4 w-28 rounded-md bg-slate-200" />
                  <div className="h-8 w-3/4 rounded-lg bg-slate-200" />
                  <div className="h-4 w-full rounded-md bg-slate-100" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="h-32 rounded-2xl border border-slate-200 bg-white" />
                  <div className="h-32 rounded-2xl border border-slate-200 bg-white" />
                  <div className="h-32 rounded-2xl border border-slate-200 bg-white hidden lg:block" />
                </div>
              </div>
            }
          >
          {currentRoute === 'creator' && (
            <OMRCreatorPage
              initialConfig={activeEditorConfig}
              onSaveSheet={handleSaveSheet}
              showToast={showToast}
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'templates' && (
            <TemplatesPage
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              onNavigate={handleNavigate}
              showToast={showToast}
            />
          )}
            {currentRoute === 'dashboard' && (
              <DashboardPage
                onNavigate={handleNavigate}
                onViewResult={handleViewResult}
                onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
                testResults={testResults}
                savedSheetsCount={savedSheets.length}
                savedSheets={savedSheets}
                onLoadSheet={(s) => {
                  setActiveEditorConfig(s);
                  handleNavigate('creator');
                }}
                onDeleteSheet={handleDeleteSheet}
                onDuplicateSheet={handleDuplicateSheet}
                showToast={showToast}
              />
            )}

            {currentRoute === 'saved' && (
              <SavedSheetsPage
                savedSheets={savedSheets}
                onSelectSheet={(s) => {
                  setActiveEditorConfig(s);
                  handleNavigate('creator');
                }}
                onDeleteSheet={handleDeleteSheet}
                onDuplicateSheet={handleDuplicateSheet}
                onNavigate={handleNavigate}
                showToast={showToast}
              />
            )}

            {currentRoute === 'tests' && (
              <MyTestsPage
                onViewResult={handleViewResult}
                onNavigate={handleNavigate}
                testResults={testResults}
                onDeleteResult={handleDeleteTestResult}
              />
            )}

            {currentRoute === 'analytics' && (
              <AnalyticsPage
                onNavigate={handleNavigate}
                testResults={testResults}
              />
            )}

            {currentRoute === 'profile' && (
              <ProfilePage
                showToast={showToast}
                onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
                onClearLocalData={() => {
                  setSavedSheets([]);
                  setTestResults([]);
                  setActiveResult(null);
                }}
                onNavigate={handleNavigate}
              />
            )}

            {currentRoute === 'settings' && (
              <SettingsPage
                showToast={showToast}
                onClearLocalData={() => {
                  setSavedSheets([]);
                  setTestResults([]);
                  setActiveResult(null);
                }}
                onNavigate={handleNavigate}
              />
            )}

            {currentRoute === 'my-purchases' && (
              <MyPurchasesPage
                onNavigate={handleNavigate}
                onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
              />
            )}

          {currentRoute === 'scan-retired' && (
            <div className="p-8 sm:p-10 max-w-2xl mx-auto my-12 ow-card text-center space-y-5">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#047857] font-black text-2xl font-mono">
                410
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  Physical OMR Scanner Retired
                </h1>
                <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                  The browser camera/physical OMR scanner (<code className="font-mono text-slate-800">/scan</code>) has been retired in OMRWallah V23. All printable A4 OMR Sheet Creator tools, official templates, and interactive Online OMR Practice with instant evaluation remain 100% free.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleNavigate('practice')}
                  className="px-5 py-2.5 ow-btn-primary text-xs"
                >
                  Open Online OMR Practice
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('creator')}
                  className="px-5 py-2.5 ow-btn-secondary text-xs"
                >
                  Create Printable OMR Sheet
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('templates')}
                  className="px-5 py-2.5 ow-btn-secondary text-xs"
                >
                  Browse OMR Templates
                </button>
              </div>
            </div>
          )}

          {currentRoute === 'results' && (
            <ResultsPage
              result={activeResult}
              testResults={testResults}
              onSelectResult={(res) => {
                setActiveResult(res);
                const selectedKey = res.attemptId || res.id;
                try {
                  localStorage.setItem(`omrwallah_last_active_result_${ownerScope}`, selectedKey);
                } catch {
                  // ignore storage errors
                }
                const nextSearch = `?attempt=${encodeURIComponent(selectedKey)}`;
                setRouteSearch(nextSearch);
                if (typeof window !== 'undefined') {
                  window.history.replaceState(null, '', `/results${nextSearch}`);
                }
              }}
              onUpdateResult={handleUpdateTestResult}
              onDeleteResult={handleDeleteTestResult}
              onRetake={() => handleNavigate('practice')}
              onNavigate={handleNavigate}
              showToast={showToast}
            />
          )}

          {currentRoute === 'practice' && (
            <PracticeOMRPage
              onCompleteTest={handlePracticeComplete}
              showToast={showToast}
              isZenMode={practiceZenMode}
              onToggleZenMode={() => setPracticeZenMode((prev) => !prev)}
              onEnterZenMode={() => setPracticeZenMode(true)}
              onNavigate={handleNavigate}
              initialPracticeConfig={pendingPracticeConfig}
              onConsumePracticeConfig={() => setPendingPracticeConfig(null)}
            />
          )}

          {/* Phase 2 Public PYQ Library, Exam Hubs & Paper Detail Pages */}
          {currentRoute === 'pyq' && (
            <PYQLibraryPage
              initialSearchQuery={initialSearchQuery}
              onNavigate={handleNavigate}
            />
          )}

          {/^pyq\/[a-z0-9-]+$/i.test(currentRoute) &&
            currentRoute !== 'pyq/local-practice' && (
              <PYQLibraryPage
                examSlug={currentRoute.split('/')[1]}
                initialSearchQuery={initialSearchQuery}
                onNavigate={handleNavigate}
              />
            )}

          {/^pyq\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(currentRoute) && (
            <PYQPaperDetailPage
              examSlug={currentRoute.split('/')[1]}
              paperSlug={currentRoute.split('/')[2]}
              onNavigate={handleNavigate}
            />
          )}

          {/* Phase 3 Public CBT Library, Exam Hubs & Paper Detail Pages */}
          {currentRoute === 'cbt' && (
            <CBTLibraryPage
              initialSearchQuery={initialSearchQuery}
              onNavigate={handleNavigate}
            />
          )}

          {/^cbt\/[a-z0-9-]+$/i.test(currentRoute) && (
            <CBTLibraryPage
              examSlug={currentRoute.split('/')[1]}
              initialSearchQuery={initialSearchQuery}
              onNavigate={handleNavigate}
            />
          )}

          {/^cbt\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(currentRoute) && (
            <CBTPaperDetailPage
              examSlug={currentRoute.split('/')[1]}
              paperSlug={currentRoute.split('/')[2]}
              onNavigate={handleNavigate}
            />
          )}

          {/* Phase 4 Public Mock Tests Library, Exam Hubs, Detail & Private Custom Builder */}
          {currentRoute === 'mock-tests' && (
            <MockTestsLibraryPage
              initialSearchQuery={initialSearchQuery}
              onNavigate={handleNavigate}
            />
          )}

          {currentRoute === 'mock-tests/custom' && (
            <CustomMockBuilderPage onNavigate={handleNavigate} showToast={showToast} />
          )}

          {/^mock-tests\/[a-z0-9-]+$/i.test(currentRoute) &&
            currentRoute !== 'mock-tests/custom' &&
            currentRoute !== 'mock-tests/daily' && (
              <MockTestsLibraryPage
                examSlug={currentRoute.split('/')[1]}
                initialSearchQuery={initialSearchQuery}
                onNavigate={handleNavigate}
              />
            )}

          {/^mock-tests\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(currentRoute) &&
            !currentRoute.startsWith('mock-tests/custom/') && (
              <MockTestDetailPage
                examSlug={currentRoute.split('/')[1]}
                mockSlug={currentRoute.split('/')[2]}
                onNavigate={handleNavigate}
              />
            )}

          {currentRoute === 'pricing' && (
            <PricingPage onNavigate={handleNavigate} />
          )}

          {(currentRoute === 'blog' || currentRoute.startsWith('blog/')) && (
            <BlogPage
              showToast={showToast}
              onNavigate={handleNavigate}
              initialArticleSlug={
                currentRoute.startsWith('blog/') ? currentRoute.slice('blog/'.length) : undefined
              }
            />
          )}

          {currentRoute === 'faq' && <FAQPage showToast={showToast} onNavigate={handleNavigate} />}

          {/* Legal & Trust Pages */}
          {currentRoute === 'about' && <AboutPage onNavigate={handleNavigate} />}

          {currentRoute === 'contact' && (
            <ContactPage onNavigate={handleNavigate} showToast={showToast} />
          )}

          {currentRoute === 'privacy-policy' && <PrivacyPolicyPage onNavigate={handleNavigate} />}

          {(currentRoute === 'terms' || currentRoute === 'terms-and-conditions') && (
            <TermsPage onNavigate={handleNavigate} />
          )}

          {currentRoute === 'copyright-policy' && (
            <CopyrightPolicyPage onNavigate={handleNavigate} />
          )}

          {currentRoute === 'refund' && <RefundPolicyPage onNavigate={handleNavigate} />}

          {currentRoute === 'delete-account' && (
            <DeleteAccountPage onNavigate={handleNavigate} />
          )}

          {/* SEO Landing Pages */}
          {currentRoute === 'omr-sheet-generator' && (
            <OMRSheetGeneratorLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'omr-sheet-maker' && (
            <OMRSheetMakerLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'omr-sheet-pdf' && (
            <OMRSheetPdfLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              showToast={showToast}
            />
          )}

          {currentRoute === 'blank-omr-sheet-pdf' && (
            <BlankOMRSheetPdfPage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              showToast={showToast}
            />
          )}

          {currentRoute === 'exam-planner' && (
            <ExamPlannerPage onNavigate={handleNavigate} />
          )}


          {currentRoute === 'test-pass' && (
            <TestPassPage onNavigate={handleNavigate} />
          )}

          {currentRoute === 'notes' && <NotesPage onNavigate={handleNavigate} />}

          {currentRoute === 'free-kit' && (
            <FreeKitPage onNavigate={handleNavigate} showToast={showToast} />
          )}

          {currentRoute === 'online-omr-sheet' && (
            <OnlineOMRSheetLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'omr-sheet-for-coaching' && (
            <OMRCoachingLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'omr-sheet-for-schools' && (
            <OMRSchoolsLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'omr-practice' && (
            <OMRPracticeLanding
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {/* Exam Hub & Guides */}
          {currentRoute === 'omr-exams' && (
            <ExamHubPage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'neet-omr-sheet' && (
            <NeetOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'jee-omr-sheet' && (
            <JeeOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'ssc-omr-sheet' && (
            <SscOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'cuet-omr-sheet' && (
            <CuetOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'ctet-omr-sheet' && (
            <CtetOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              showToast={showToast}
            />
          )}

          {currentRoute === 'hindi/ctet-omr-sheet' && (
            <HindiCtetOMRPage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              showToast={showToast}
            />
          )}

          {currentRoute === 'reet-omr-sheet' && (
            <ReetOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              showToast={showToast}
            />
          )}

          {currentRoute === 'uptet-omr-sheet' && (
            <UptetOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
              showToast={showToast}
            />
          )}

          {currentRoute === 'mptet-varg-2-omr-sheet' && (
            <MptetVarg2OMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
            />
          )}

          {currentRoute === 'mptet-varg-3-omr-sheet' && (
            <MptetVarg3OMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
            />
          )}

          {currentRoute === 'sainik-school-omr-sheet' && (
            <SainikSchoolOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'upsc-omr-sheet' && (
            <UpscOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
            />
          )}

          {currentRoute === 'mppsc-omr-sheet' && (
            <MppscOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
              onStartPractice={handleStartPracticePreset}
            />
          )}

          {currentRoute === 'navodaya-omr-sheet' && (
            <NavodayaOMRGuidePage
              onNavigate={handleNavigate}
              onSelectTemplate={handleSelectTemplate}
            />
          )}

          {currentRoute === 'student-tools' && (
            <StudentToolsHub onNavigate={handleNavigate} routeSearch={routeSearch} />
          )}

          {(currentRoute === 'kids-games' || currentRoute.startsWith('kids-games/')) && (
            <KidsGamesHub
              onNavigate={handleNavigate}
              routeSearch={routeSearch}
              initialGameId={
                currentRoute === 'kids-games/addition'
                  ? 'addition'
                  : currentRoute === 'kids-games/multiplication'
                  ? 'multiplication'
                  : currentRoute === 'kids-games/alphabet-matching'
                  ? 'alphabet'
                  : currentRoute === 'kids-games/memory-matching'
                  ? 'memory'
                  : currentRoute === 'kids-games/english-spelling'
                  ? 'spelling'
                  : null
              }
            />
          )}

          {(currentRoute === 'brain-games' || currentRoute.startsWith('brain-games/')) && (
            <BrainGamesHub
              onNavigate={handleNavigate}
              routeSearch={routeSearch}
              initialGameId={
                currentRoute === 'brain-games/sudoku'
                  ? 'sudoku'
                  : currentRoute === 'brain-games/memory-card'
                  ? 'memory-card'
                  : currentRoute === 'brain-games/number-series'
                  ? 'number-series'
                  : currentRoute === 'brain-games/sliding-puzzle'
                  ? 'sliding-puzzle'
                  : currentRoute === 'brain-games/word-scramble'
                  ? 'word-scramble'
                  : null
              }
            />
          )}

          {currentRoute === 'pdf-tools' && (
            <PdfToolsHub onNavigate={handleNavigate} routeSearch={routeSearch} />
          )}

          {currentRoute === 'image-tools' && (
            <ImageToolsHub onNavigate={handleNavigate} routeSearch={routeSearch} />
          )}

          {currentRoute === 'teacher-tools' && (
            <TeacherToolsHub onNavigate={handleNavigate} routeSearch={routeSearch} />
          )}

          {currentRoute === 'daily-learning' && (
            <DailyLearningHub onNavigate={handleNavigate} routeSearch={routeSearch} />
          )}

          {currentRoute === 'free-resources' && (
            <FreeResourcesHub onNavigate={handleNavigate} />
          )}
          </Suspense>

          {/* Direct /login, /signup jaise URL: wahi full-page auth screen page ke roop me.
              Button click par modal wala purana behaviour handleNavigate me rehta hai. */}
          {['login', 'signin', 'auth', 'signup', 'register'].includes(currentRoute) && (
            <AuthModal
              key={currentRoute}
              isOpen={true}
              mode={currentRoute === 'signup' || currentRoute === 'register' ? 'signup' : 'login'}
              onClose={() => handleNavigate('home')}
              onSwitchMode={(mode) => {
                const target = mode === 'signup' ? 'signup' : 'login';
                setCurrentRoute(target);
                setRouteSearch('');
                if (window.location.pathname !== `/${target}`) {
                  window.history.pushState(null, '', `/${target}`);
                }
              }}
              onSuccess={() => {
                showToast('Welcome to OMRWallah!', 'success');
                handleNavigate('dashboard');
              }}
            />
          )}

          {/* 404 Not Found Page */}
          {currentRoute === 'not-found' && (
            <div className="p-8 sm:p-10 max-w-2xl mx-auto my-12 ow-card text-center space-y-5">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#047857] font-black text-2xl font-mono">
                404
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  Page Not Found
                </h1>
                <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  The URL you requested does not match any OMRWallah page. Choose one of the workspaces below to continue:
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleNavigate(user ? 'dashboard' : 'home')}
                  className="px-5 py-2.5 ow-btn-primary text-xs"
                >
                  {user ? 'Go to Dashboard' : 'Go to Home'}
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('creator')}
                  className="px-5 py-2.5 ow-btn-secondary text-xs"
                >
                  Create OMR Sheet
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('practice')}
                  className="px-5 py-2.5 ow-btn-secondary text-xs"
                >
                  Practice OMR Online
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('templates')}
                  className="px-5 py-2.5 ow-btn-secondary text-xs"
                >
                  Browse Templates
                </button>
              </div>
            </div>
          )}

          {/* Non-blocking App Install Banner (hidden during games, practice, tests, PYQ/CBT/mock attempts) */}
          {!(
            currentRoute === 'practice' ||
            currentRoute === 'kids-games' ||
            currentRoute === 'brain-games' ||
            currentRoute === 'daily-learning' ||
            currentRoute.startsWith('kids-games') ||
            currentRoute.startsWith('brain-games') ||
            currentRoute === 'pyq/local-practice' ||
            currentRoute.endsWith('/practice') ||
            currentRoute.endsWith('/attempt')
          ) && (
            <PWAInstallButton
              variant="banner"
              onBannerVisibilityChange={setPwaBannerVisible}
              onInstalled={() => showToast('OMRWallah App added to device!', 'success')}
            />
          )}

          {/* Marketing Footer */}
          {!['creator', 'practice'].includes(currentRoute) && (
            <Footer onNavigate={handleNavigate} />
          )}

          {/* Mobile bottom nav ke neeche content na chhupe (safe-area samet) */}
          {!(
            currentRoute.endsWith('/practice') ||
            currentRoute.endsWith('/attempt')
          ) && (
            <div
              aria-hidden="true"
              className="md:hidden"
              style={{ height: 'calc(82px + env(safe-area-inset-bottom))' }}
            />
          )}
        </main>
      </div>

      {/* Global Overlays */}
      <AuthModal
        isOpen={authModal.open}
        mode={authModal.mode}
        onClose={() => {
          setAuthModal({ open: false, mode: 'login' });
          setPendingAuthRoute(null);
        }}
        onSwitchMode={(mode) => setAuthModal({ open: true, mode })}
        onSuccess={() => {
          setAuthModal({ open: false, mode: 'login' });
          // Register gate se aaya hai to dashboard nahi, wahi PYQ/CBT paper khulega (effect).
          // Buy-gate / My Purchases par hai to wahi raho — pending checkout
          // page khud resume karega, dashboard par kheenchna checkout tod dega.
          let hasPendingCheckout = false;
          try {
            hasPendingCheckout = Boolean(sessionStorage.getItem('omr_pending_checkout'));
          } catch {
            hasPendingCheckout = false;
          }
          const stayOnPage = ['test-pass', 'exam-planner', 'my-purchases'].includes(currentRoute);
          if (!pendingAuthRoute && !hasPendingCheckout && !stayOnPage) {
            handleNavigate('dashboard');
          }
          showToast('Welcome to OMRWallah!', 'success');
        }}
      />

      {/* Password recovery link se aaya user: naya password set karna mandatory */}
      <AuthModal
        isOpen={passwordRecovery}
        mode="reset-password"
        onClose={clearPasswordRecovery}
        onSuccess={() => {
          clearPasswordRecovery();
          showToast('Password update ho gaya. Ab aap signed in hain.', 'success');
        }}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Non-intrusive post-download online practice recommendation */}
      <PostDownloadPracticeBar
        currentRoute={currentRoute}
        onStartPractice={handleStartPracticePreset}
        onNavigate={handleNavigate}
      />

      {/* Offline Connectivity Status */}
      <OfflineIndicator />

      {/* Mobile Bottom Navigation Bar */}
      {(!practiceZenMode || currentRoute !== 'practice') && (
        <MobileBottomNav
          currentRoute={currentRoute}
          onNavigate={handleNavigate}
          onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
        />
      )}
    </div>
  );
}

export function App({ initialRoute }: { initialRoute?: string } = {}) {
  return (
    <AuthProvider>
      <AppMain initialRoute={initialRoute} />
    </AuthProvider>
  );
}

export default App;
