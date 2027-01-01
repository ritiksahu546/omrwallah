import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Clock,
  RotateCcw,
  Send,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Bookmark,
  BookmarkCheck,
  Pause,
  Play,
  Grid,
  Keyboard,
  X,
  Key,
  ChevronDown,
  Layers,
  Sparkles,
  Sliders,
  Check,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  ArrowLeft,
  ArrowRight,
  FolderUp,
  AlertTriangle,
  FastForward,
  BookOpen,
  ListChecks,
} from 'lucide-react';
import { OMRSheetRenderer } from '../components/omr/OMRSheetRenderer';
import { DEFAULT_OMR_CONFIG } from '../data/templates';
import { OMRConfig, OMRSectionConfig, PracticeLaunchConfig, QuestionLayout } from '../types/omr';
import { AnswerKeyModal } from '../components/omr/AnswerKeyModal';
import { trackOMREvent } from '../utils/analytics';
import {
  MobileInfoStrip,
  MobilePrototypePage,
  mobileInputClass,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../components/common/MobilePrototype';
import { loadAppSettings, saveAppSettings } from '../utils/appSettings';
import {
  MARKING_SCHEMES,
  COMPLETED_ATTEMPTS_STORAGE_KEY,
  acquireAttemptSubmitLock,
  computeRemainingSecondsFromDeadline,
  createAttemptId,
  getDefaultPracticeDurationMinutes,
  getOptionLabelsForCount,
  isAttemptCompletedAnywhere,
  isSessionResumable,
  normalizeOptionsCount,
  releaseAttemptSubmitLock,
} from '../utils/practiceEngine';

export interface ExamPreset {
  id: string;
  name: string;
  badge: string;
  questionsCount: number;
  durationMinutes: number;
  description: string;
  markingCorrect?: number;
  markingWrong?: number;
  sections?: OMRSectionConfig[];
}

export const EXAM_PRESETS: ExamPreset[] = [
  {
    id: 'quick-10',
    name: 'Quick 10 Questions Practice',
    badge: '10 Qs • 10 Mins',
    questionsCount: 10,
    durationMinutes: 10,
    description: 'Chhota warmup set — 10 sawal, 10 minute, turant practice shuru karein',
  },
  {
    id: 'quick-25',
    name: 'Quick 25 Questions Practice',
    badge: 'Recommended • 25 Qs • 25 Mins',
    questionsCount: 25,
    durationMinutes: 25,
    description: 'Naye student ke liye best starter set — 25 sawal, 25 minute',
  },
  {
    id: 'speed-20',
    name: 'Rapid Fire Sprint',
    badge: '20 Qs • 15 Mins',
    questionsCount: 20,
    durationMinutes: 15,
    description: 'Quick 20 questions accuracy & reflex test',
  },
  {
    id: 'standard-50',
    name: 'Standard Practice Mock Drill',
    badge: '50 Qs • 45 Mins',
    questionsCount: 50,
    durationMinutes: 45,
    description: 'Standard 50 questions speed drill for daily evaluation',
  },
  {
    id: 'jee-75',
    name: 'JEE Main Paper 1 Pattern (75 Qs)',
    badge: '75 Qs • 3 Hrs',
    questionsCount: 75,
    durationMinutes: 180,
    description: 'Physics (1-25), Chemistry (26-50), Mathematics (51-75) • 300 Marks (2025+ pattern)',
    sections: [
      { id: 'phy', name: 'Physics', startQ: 1, endQ: 25, startQuestion: 1, endQuestion: 25 },
      { id: 'chem', name: 'Chemistry', startQ: 26, endQ: 50, startQuestion: 26, endQuestion: 50 },
      { id: 'math', name: 'Mathematics', startQ: 51, endQ: 75, startQuestion: 51, endQuestion: 75 },
    ],
  },
  {
    id: 'jee-90',
    name: 'JEE Main Legacy Coaching Mock (90 Qs)',
    badge: 'Legacy 90Q • 3 Hrs',
    questionsCount: 90,
    durationMinutes: 180,
    description: 'Legacy coaching format: Physics (1-30), Chemistry (31-60), Mathematics (61-90)',
    sections: [
      { id: 'phy', name: 'Physics', startQ: 1, endQ: 30, startQuestion: 1, endQuestion: 30 },
      { id: 'chem', name: 'Chemistry', startQ: 31, endQ: 60, startQuestion: 31, endQuestion: 60 },
      { id: 'math', name: 'Mathematics', startQ: 61, endQ: 90, startQuestion: 61, endQuestion: 90 },
    ],
  },
  {
    id: 'upsc-ssc-100',
    name: 'UPSC / SSC / State PSC Full Paper',
    badge: '100 Qs • 2 Hrs',
    questionsCount: 100,
    durationMinutes: 120,
    markingCorrect: 2,
    markingWrong: -0.5,
    description: 'GS, Reasoning, Quantitative Aptitude & English • 4 Columns',
  },
  {
    id: 'ctet-paper1-150',
    name: 'CTET Paper 1 Practice (Classes I–V)',
    badge: '150 Qs • 2.5 Hrs',
    questionsCount: 150,
    durationMinutes: 150,
    markingCorrect: 1,
    markingWrong: 0,
    description: '150 questions • No negative marking • Follow your question booklet numbering',
  },
  {
    id: 'ctet-paper2-150',
    name: 'CTET Paper 2 Practice (Classes VI–VIII)',
    badge: '150 Qs • 2.5 Hrs',
    questionsCount: 150,
    durationMinutes: 150,
    markingCorrect: 1,
    markingWrong: 0,
    description: '150 questions • No negative marking • Follow your question booklet numbering',
  },
  {
    id: 'police-banking-150',
    name: 'Police SI / UPTET / MP TET / CET',
    badge: '150 Qs • 2.5 Hrs',
    questionsCount: 150,
    durationMinutes: 150,
    markingCorrect: 1,
    markingWrong: 0,
    description: 'Standard 150 questions competitive examination layout',
  },
  {
    id: 'neet-180',
    name: 'NEET UG Full Mock',
    badge: '180 Qs • 180 Mins',
    questionsCount: 180,
    durationMinutes: 180,
    markingCorrect: 4,
    markingWrong: -1,
    description: '180 compulsory questions: Physics (45), Chemistry (45), Botany (45), Zoology (45) • 720 Marks',
    sections: [
      { id: 'phy', name: 'Physics', startQ: 1, endQ: 45, startQuestion: 1, endQuestion: 45 },
      { id: 'chem', name: 'Chemistry', startQ: 46, endQ: 90, startQuestion: 46, endQuestion: 90 },
      { id: 'bot', name: 'Botany', startQ: 91, endQ: 135, startQuestion: 91, endQuestion: 135 },
      { id: 'zoo', name: 'Zoology', startQ: 136, endQ: 180, startQuestion: 136, endQuestion: 180 },
    ],
  },
  {
    id: 'neet-200',
    name: 'NEET UG 200 Questions — Legacy (pre-2025 pattern)',
    badge: 'Legacy (pre-2025 pattern) • 200 Qs',
    questionsCount: 200,
    durationMinutes: 200,
    markingCorrect: 4,
    markingWrong: -1,
    description: 'Legacy (pre-2025 pattern) Section A+B: Physics (1–50), Chemistry (51–100), Botany (101–150), Zoology (151–200)',
    sections: [
      { id: 'phy', name: 'Physics', startQ: 1, endQ: 50, startQuestion: 1, endQuestion: 50 },
      { id: 'chem', name: 'Chemistry', startQ: 51, endQ: 100, startQuestion: 51, endQuestion: 100 },
      { id: 'bot', name: 'Botany', startQ: 101, endQ: 150, startQuestion: 101, endQuestion: 150 },
      { id: 'zoo', name: 'Zoology', startQ: 151, endQ: 200, startQuestion: 151, endQuestion: 200 },
    ],
  },
];

const QUICK_START_PRESET_IDS = new Set(['quick-10', 'quick-25', 'speed-20', 'standard-50']);

interface PracticeOMRPageProps {
  onCompleteTest: (
    markedAnswers: Record<number, string>,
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
  ) => boolean | Promise<boolean> | void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  onEnterZenMode?: () => void;
  onNavigate?: (route: string) => void;
  initialPracticeConfig?: PracticeLaunchConfig | null;
  onConsumePracticeConfig?: () => void;
}

const PRACTICE_SESSION_STORAGE_KEY = 'omrwallah_practice_session_v1';

interface PersistedPracticeSession {
  attemptId: string;
  status: 'in_progress' | 'completed';
  activePresetId: string;
  examName: string;
  questionsCount: number;
  optionsCount: number;
  totalDurationSeconds: number;
  secondsLeft: number;
  deadlineAt: number;
  timerRunning: boolean;
  markingCorrect: number;
  markingWrong: number;
  currentActiveQ: number;
  markedAnswers: Record<number, string>;
  markedForReview: Record<number, boolean>;
  customAnswerKey?: Record<number, string>;
  customSections?: OMRSectionConfig[];
  updatedAt: number;
}

function getCompletedAttemptIds(): string[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(COMPLETED_ATTEMPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function recordCompletedAttemptId(attemptId: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const existing = getCompletedAttemptIds();
    const next = [attemptId, ...existing.filter((id) => id !== attemptId)].slice(0, 100);
    localStorage.setItem(COMPLETED_ATTEMPTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function loadPersistedPracticeSession(): PersistedPracticeSession | null {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PRACTICE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPracticeSession>;
    if (!parsed || typeof parsed !== 'object') return null;

    const completedIds = getCompletedAttemptIds();
    if (!isSessionResumable(parsed, completedIds)) {
      localStorage.removeItem(PRACTICE_SESSION_STORAGE_KEY);
      return null;
    }

    const questionsCount =
      typeof parsed.questionsCount === 'number' && parsed.questionsCount >= 5 && parsed.questionsCount <= 200
        ? Math.round(parsed.questionsCount)
        : 25;
    const totalDurationSeconds =
      typeof parsed.totalDurationSeconds === 'number' && parsed.totalDurationSeconds >= 60
        ? Math.round(parsed.totalDurationSeconds)
        : getDefaultPracticeDurationMinutes(questionsCount) * 60;
    const timerRunning = typeof parsed.timerRunning === 'boolean' ? parsed.timerRunning : false;
    const fallbackSecondsLeft =
      typeof parsed.secondsLeft === 'number' && Number.isFinite(parsed.secondsLeft)
        ? Math.max(0, Math.min(totalDurationSeconds, Math.round(parsed.secondsLeft)))
        : totalDurationSeconds;

    const nowMs = Date.now();
    const deadlineAt =
      typeof parsed.deadlineAt === 'number' && Number.isFinite(parsed.deadlineAt)
        ? parsed.deadlineAt
        : nowMs + fallbackSecondsLeft * 1000;

    // Wall-clock deadline restoration: if timer was running, subtract elapsed real wall-clock time
    const restoredSecondsLeft = timerRunning
      ? computeRemainingSecondsFromDeadline(deadlineAt, nowMs, totalDurationSeconds)
      : fallbackSecondsLeft;

    const currentActiveQ =
      typeof parsed.currentActiveQ === 'number' && Number.isFinite(parsed.currentActiveQ)
        ? Math.max(1, Math.min(questionsCount, Math.round(parsed.currentActiveQ)))
        : 1;
    const markedAnswers: Record<number, string> = {};
    if (parsed.markedAnswers && typeof parsed.markedAnswers === 'object') {
      for (const [k, v] of Object.entries(parsed.markedAnswers)) {
        const q = Number(k);
        if (Number.isInteger(q) && q >= 1 && q <= questionsCount && typeof v === 'string' && v.trim()) {
          markedAnswers[q] = v.trim().toUpperCase();
        }
      }
    }
    const markedForReview: Record<number, boolean> = {};
    if (parsed.markedForReview && typeof parsed.markedForReview === 'object') {
      for (const [k, v] of Object.entries(parsed.markedForReview)) {
        const q = Number(k);
        if (Number.isInteger(q) && q >= 1 && q <= questionsCount && Boolean(v)) {
          markedForReview[q] = true;
        }
      }
    }

    const customAnswerKey: Record<number, string> = {};
    if (parsed.customAnswerKey && typeof parsed.customAnswerKey === 'object') {
      for (const [k, v] of Object.entries(parsed.customAnswerKey)) {
        const q = Number(k);
        if (Number.isInteger(q) && q >= 1 && q <= questionsCount && typeof v === 'string' && v.trim()) {
          customAnswerKey[q] = v.trim().toUpperCase();
        }
      }
    }

    const appDefaults = loadAppSettings();
    const activePresetId =
      typeof parsed.activePresetId === 'string' && parsed.activePresetId ? parsed.activePresetId : 'quick-25';
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    const examName =
      !preset || preset.questionsCount !== questionsCount
        ? `Custom Mock Test (${questionsCount} Qs)`
        : typeof parsed.examName === 'string' && parsed.examName
          ? parsed.examName
          : preset.name;
    return {
      attemptId: typeof parsed.attemptId === 'string' && parsed.attemptId ? parsed.attemptId : createAttemptId(),
      status: 'in_progress',
      activePresetId,
      examName,
      questionsCount,
      optionsCount: normalizeOptionsCount(parsed.optionsCount),
      totalDurationSeconds,
      secondsLeft: restoredSecondsLeft,
      deadlineAt: timerRunning ? deadlineAt : nowMs + restoredSecondsLeft * 1000,
      timerRunning,
      markingCorrect:
        typeof parsed.markingCorrect === 'number' && parsed.markingCorrect > 0
          ? parsed.markingCorrect
          : appDefaults.defaultMarkingCorrect,
      markingWrong:
        typeof parsed.markingWrong === 'number' && parsed.markingWrong <= 0
          ? parsed.markingWrong
          : appDefaults.defaultMarkingWrong,
      currentActiveQ,
      markedAnswers,
      markedForReview,
      customAnswerKey,
      customSections: Array.isArray(parsed.customSections) ? parsed.customSections : undefined,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : nowMs,
    };
  } catch {
    return null;
  }
}

function clearPersistedPracticeSession() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PRACTICE_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export const PracticeOMRPage: React.FC<PracticeOMRPageProps> = ({
  onCompleteTest,
  showToast,
  isZenMode = false,
  onToggleZenMode,
  onEnterZenMode,
  onNavigate,
  initialPracticeConfig,
  onConsumePracticeConfig,
}) => {
  const initialSavedSession = useMemo<PersistedPracticeSession | null>(
    () => (initialPracticeConfig ? null : loadPersistedPracticeSession()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Question count & Exam preset state (new students default to Recommended 25Q quick practice)
  const [questionsCount, setQuestionsCount] = useState<number>(() => {
    if (initialPracticeConfig?.questionsCount) return initialPracticeConfig.questionsCount;
    if (initialSavedSession?.questionsCount) return initialSavedSession.questionsCount;
    try {
      const saved = localStorage.getItem('omrwallah_practice_q_count');
      return saved ? parseInt(saved, 10) || 25 : 25;
    } catch {
      return 25;
    }
  });

  const [activePresetId, setActivePresetId] = useState<string>(() => {
    if (initialPracticeConfig?.id) return initialPracticeConfig.id;
    if (initialSavedSession?.activePresetId) return initialSavedSession.activePresetId;
    try {
      const saved = localStorage.getItem('omrwallah_practice_preset_id');
      return saved || 'quick-25';
    } catch {
      return 'quick-25';
    }
  });

  const [examName, setExamName] = useState<string>(() => {
    if (initialPracticeConfig?.name) return initialPracticeConfig.name;
    if (initialSavedSession?.examName) return initialSavedSession.examName;
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    if (!preset || preset.questionsCount !== questionsCount) {
      return `Custom Mock Test (${questionsCount} Qs)`;
    }
    return preset.name;
  });
  const [totalDurationSeconds, setTotalDurationSeconds] = useState<number>(() => {
    if (initialPracticeConfig?.durationMinutes && initialPracticeConfig.durationMinutes > 0) {
      return initialPracticeConfig.durationMinutes * 60;
    }
    if (initialSavedSession?.totalDurationSeconds) return initialSavedSession.totalDurationSeconds;
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    return (preset?.durationMinutes || getDefaultPracticeDurationMinutes(questionsCount)) * 60;
  });
  const [optionsCount, setOptionsCount] = useState<number>(() => {
    if (initialPracticeConfig) return normalizeOptionsCount(initialPracticeConfig.optionsCount);
    if (initialSavedSession) return normalizeOptionsCount(initialSavedSession.optionsCount);
    return 4;
  });
  const [customSections, setCustomSections] = useState<OMRSectionConfig[] | undefined>(() => {
    const isCtetPreset = (id?: string) => id === 'ctet-paper1-150' || id === 'ctet-paper2-150';
    if (initialPracticeConfig) {
      return isCtetPreset(initialPracticeConfig.id) ? undefined : initialPracticeConfig.sections;
    }
    if (isCtetPreset(initialSavedSession?.activePresetId)) return undefined;
    return initialSavedSession?.customSections;
  });
  const sessionTrackedRef = useRef<boolean>(false);

  const [markedAnswers, setMarkedAnswers] = useState<Record<number, string>>(
    () => initialSavedSession?.markedAnswers || {}
  );
  const [markedForReview, setMarkedForReview] = useState<Record<number, boolean>>(
    () => initialSavedSession?.markedForReview || {}
  );
  // Blank practice me auto key band: purani standalone cached key apne aap nahi lagegi.
  // Sirf isi in-progress session me student ne jo key save ki thi, wahi refresh par wapas aati hai.
  const [customAnswerKey, setCustomAnswerKey] = useState<Record<number, string>>(
    () => initialSavedSession?.customAnswerKey || {}
  );

  const [attemptId, setAttemptId] = useState<string>(
    () => initialSavedSession?.attemptId || createAttemptId()
  );
  const [markingCorrect, setMarkingCorrect] = useState<number>(() => {
    if (typeof initialPracticeConfig?.markingCorrect === 'number') {
      return initialPracticeConfig.markingCorrect;
    }
    if (initialSavedSession?.markingCorrect) return initialSavedSession.markingCorrect;
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    if (typeof preset?.markingCorrect === 'number') return preset.markingCorrect;
    return loadAppSettings().defaultMarkingCorrect;
  });
  const [markingWrong, setMarkingWrong] = useState<number>(() => {
    if (typeof initialPracticeConfig?.markingWrong === 'number') {
      return initialPracticeConfig.markingWrong;
    }
    if (typeof initialSavedSession?.markingWrong === 'number') return initialSavedSession.markingWrong;
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    if (typeof preset?.markingWrong === 'number') return preset.markingWrong;
    return loadAppSettings().defaultMarkingWrong;
  });
  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => loadAppSettings().autoAdvance);
  const [showZeroAnswerConfirm, setShowZeroAnswerConfirm] = useState<boolean>(false);
  const [showIncompleteSubmitConfirm, setShowIncompleteSubmitConfirm] = useState<boolean>(false);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);
  const [showMissingKeySubmitModal, setShowMissingKeySubmitModal] = useState<boolean>(false);
  const [pendingExpiredSession, setPendingExpiredSession] = useState<PersistedPracticeSession | null>(() =>
    initialSavedSession && initialSavedSession.secondsLeft <= 0 ? initialSavedSession : null
  );

  const [showAnswerKeyModal, setShowAnswerKeyModal] = useState(false);
  const [showExamSelectorModal, setShowExamSelectorModal] = useState(false);
  const [currentActiveQ, setCurrentActiveQ] = useState<number>(
    () => initialSavedSession?.currentActiveQ || 1
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (initialPracticeConfig?.durationMinutes && initialPracticeConfig.durationMinutes > 0) {
      return initialPracticeConfig.durationMinutes * 60;
    }
    if (initialSavedSession && typeof initialSavedSession.secondsLeft === 'number') {
      return initialSavedSession.secondsLeft;
    }
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    return (preset?.durationMinutes || getDefaultPracticeDurationMinutes(questionsCount)) * 60;
  });
  const [deadlineAt, setDeadlineAt] = useState<number>(() => {
    if (initialPracticeConfig?.durationMinutes && initialPracticeConfig.durationMinutes > 0) {
      return Date.now() + initialPracticeConfig.durationMinutes * 60 * 1000;
    }
    if (initialSavedSession && typeof initialSavedSession.deadlineAt === 'number') {
      return initialSavedSession.deadlineAt;
    }
    const preset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    return Date.now() + (preset?.durationMinutes || getDefaultPracticeDurationMinutes(questionsCount)) * 60 * 1000;
  });
  // Timer starts PAUSED until the student clicks Start or marks their first bubble
  const [timerRunning, setTimerRunning] = useState<boolean>(() => {
    if (initialSavedSession && initialSavedSession.secondsLeft > 0) {
      return initialSavedSession.timerRunning;
    }
    return false;
  });
  // Practice chalte hi distraction-free: bottom nav/banner/marketing gayab.
  useEffect(() => {
    if (timerRunning) onEnterZenMode?.();
  }, [timerRunning, onEnterZenMode]);
  const [mobileSetupOpen, setMobileSetupOpen] = useState<boolean>(() => {
    if (initialPracticeConfig) return false;
    if (!initialSavedSession) return true;
    const hasAnswers = Object.keys(initialSavedSession.markedAnswers || {}).length > 0;
    const hasStarted =
      initialSavedSession.timerRunning ||
      initialSavedSession.secondsLeft < initialSavedSession.totalDurationSeconds;
    return !hasAnswers && !hasStarted;
  });
  const [mobileDraft, setMobileDraft] = useState(() => ({
    presetId: activePresetId,
    testName: examName,
    questions: String(questionsCount),
    options: String(optionsCount),
    duration: String(Math.max(1, Math.round(totalDurationSeconds / 60))),
    correct: String(markingCorrect),
    wrong: String(markingWrong),
  }));
  const [showPalette, setShowPalette] = useState<boolean>(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [showMoreMenu, setShowMoreMenu] = useState<boolean>(false);
  const [paperTheme] = useState<'paper' | 'dark'>('paper');
  const [paletteFilter, setPaletteFilter] = useState<'all' | 'answered' | 'flagged' | 'unanswered'>('all');
  const [customQInput, setCustomQInput] = useState<string>(() => String(questionsCount));
  const [customMinInput, setCustomMinInput] = useState<string>(() => String(Math.max(1, Math.round(totalDurationSeconds / 60))));
  const customMinTouchedRef = useRef<boolean>(false);
  const sessionSubmittedRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const markedAnswersRef = useRef<Record<number, string>>(markedAnswers);
  const tabOwnerTokenRef = useRef<string>(`tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    markedAnswersRef.current = markedAnswers;
  }, [markedAnswers]);

  // Cross-tab synchronization: prevent duplicate submission if this attempt is submitted in another tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === COMPLETED_ATTEMPTS_STORAGE_KEY && isAttemptCompletedAnywhere(attemptId)) {
        sessionSubmittedRef.current = true;
        isSubmittingRef.current = true;
        setTimerRunning(false);
        showToast('This practice attempt was already submitted in another tab.', 'info');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [attemptId, showToast]);

  const handleToggleAutoAdvance = () => {
    setAutoAdvance((prev) => {
      const next = !prev;
      const currentSettings = loadAppSettings();
      saveAppSettings({ ...currentSettings, autoAdvance: next });
      showToast(
        next
          ? 'Auto-Advance enabled: selecting an option moves to the next question.'
          : 'Auto-Advance disabled: use Next/Prev or tap questions manually.',
        'info'
      );
      return next;
    });
  };

  // Persist in-progress practice state (never overwrite a pending expired session before user decides)
  useEffect(() => {
    if (sessionSubmittedRef.current || pendingExpiredSession) return;
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    const payload: PersistedPracticeSession = {
      attemptId,
      status: 'in_progress',
      activePresetId,
      examName,
      questionsCount,
      optionsCount,
      totalDurationSeconds,
      secondsLeft,
      deadlineAt,
      timerRunning,
      markingCorrect,
      markingWrong,
      currentActiveQ,
      markedAnswers,
      markedForReview,
      customAnswerKey,
      customSections,
      updatedAt: Date.now(),
    };
    try {
      localStorage.setItem(PRACTICE_SESSION_STORAGE_KEY, JSON.stringify(payload));
      localStorage.setItem('omrwallah_practice_q_count', String(questionsCount));
      localStorage.setItem('omrwallah_practice_preset_id', activePresetId);
    } catch {
      // ignore storage quota errors
    }
  }, [
    attemptId,
    activePresetId,
    examName,
    questionsCount,
    optionsCount,
    totalDurationSeconds,
    secondsLeft,
    deadlineAt,
    timerRunning,
    markingCorrect,
    markingWrong,
    currentActiveQ,
    markedAnswers,
    markedForReview,
    customAnswerKey,
    customSections,
    pendingExpiredSession,
  ]);

  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-fit scale calculation
  const getAutoFitScale = useCallback(() => {
    if (typeof window === 'undefined') return 0.85;
    const clientWidth = containerRef.current?.clientWidth || window.innerWidth;
    // Standard A4 width in 96 DPI CSS pixels is 793.7px
    const a4PxWidth = 794;

    if (clientWidth < 640) {
      // Mobile screen: fit nicely within screen width with margins
      const available = Math.max(260, clientWidth - 16);
      const fit = available / a4PxWidth;
      return Math.min(1, Math.max(0.35, parseFloat(fit.toFixed(2))));
    } else if (clientWidth < 1024) {
      const available = clientWidth - 32;
      const fit = available / a4PxWidth;
      return Math.min(0.9, Math.max(0.5, parseFloat(fit.toFixed(2))));
    }
    return 0.85;
  }, []);

  const [zoomScale, setZoomScale] = useState<number>(() => getAutoFitScale());

  // Auto-adjust scale on mount and on window resize
  useEffect(() => {
    // Initial auto-fit once DOM mounted
    const timer = setTimeout(() => {
      setZoomScale(getAutoFitScale());
    }, 50);

    const handleResize = () => {
      if (window.innerWidth < 640) {
        setZoomScale(getAutoFitScale());
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [getAutoFitScale]);

  // Apply external template/landing-page practice launch config if provided
  useEffect(() => {
    if (!initialPracticeConfig) return;
    sessionSubmittedRef.current = false;
    isSubmittingRef.current = false;
    setPendingExpiredSession(null);
    const resolvedDurationMinutes =
      typeof initialPracticeConfig.durationMinutes === 'number' &&
      initialPracticeConfig.durationMinutes > 0
        ? initialPracticeConfig.durationMinutes
        : getDefaultPracticeDurationMinutes(initialPracticeConfig.questionsCount);
    const newSecs = Math.max(60, Math.round(resolvedDurationMinutes * 60));
    const defaults = loadAppSettings();
    const isCtetLike = /ctet|tet|reet/i.test(initialPracticeConfig.name || initialPracticeConfig.examType || '');
    setAttemptId(createAttemptId());
    setQuestionsCount(initialPracticeConfig.questionsCount);
    setActivePresetId(initialPracticeConfig.id);
    setExamName(initialPracticeConfig.name);
    setTotalDurationSeconds(newSecs);
    setSecondsLeft(newSecs);
    setDeadlineAt(Date.now() + newSecs * 1000);
    setMarkingCorrect(
      typeof initialPracticeConfig.markingCorrect === 'number'
        ? initialPracticeConfig.markingCorrect
        : isCtetLike
        ? 1
        : defaults.defaultMarkingCorrect
    );
    setMarkingWrong(
      typeof initialPracticeConfig.markingWrong === 'number'
        ? initialPracticeConfig.markingWrong
        : isCtetLike
        ? 0
        : defaults.defaultMarkingWrong
    );
    setOptionsCount(normalizeOptionsCount(initialPracticeConfig.optionsCount));
    setCustomSections(
      initialPracticeConfig.id === 'ctet-paper1-150' || initialPracticeConfig.id === 'ctet-paper2-150'
        ? undefined
        : initialPracticeConfig.sections
    );
    setMarkedAnswers({});
    setMarkedForReview({});
    setCustomAnswerKey({});
    setCurrentActiveQ(1);
    setTimerRunning(false);
    sessionTrackedRef.current = false;
    onConsumePracticeConfig?.();
  }, [initialPracticeConfig, onConsumePracticeConfig]);

  const activeOptionLabels = useMemo(
    () => getOptionLabelsForCount(optionsCount),
    [optionsCount]
  );

  // Derive OMR sheet configuration dynamically based on questionsCount & active preset
  const practiceConfig: OMRConfig = useMemo(() => {
    let cols: QuestionLayout = 'auto';
    let density: 'standard' | 'compact' | 'spacious' = 'standard';

    if (questionsCount <= 30) {
      cols = '2';
      density = 'spacious';
    } else if (questionsCount <= 60) {
      cols = '3';
      density = 'standard';
    } else if (questionsCount <= 100) {
      cols = '4';
      density = 'standard';
    } else {
      cols = '4';
      density = 'compact';
    }

    // Match preset sections if applicable
    let sections: OMRSectionConfig[] | undefined = undefined;
    const currentPreset = EXAM_PRESETS.find((p) => p.id === activePresetId);
    if (customSections && customSections.length > 0) {
      sections = customSections;
    } else if (currentPreset?.sections && currentPreset.questionsCount === questionsCount) {
      sections = currentPreset.sections;
    } else if (questionsCount === 180) {
      sections = [
        { id: 'phy', name: 'Physics', startQ: 1, endQ: 45, startQuestion: 1, endQuestion: 45 },
        { id: 'chem', name: 'Chemistry', startQ: 46, endQ: 90, startQuestion: 46, endQuestion: 90 },
        { id: 'bot', name: 'Botany', startQ: 91, endQ: 135, startQuestion: 91, endQuestion: 135 },
        { id: 'zoo', name: 'Zoology', startQ: 136, endQ: 180, startQuestion: 136, endQuestion: 180 },
      ];
    } else if (questionsCount === 200) {
      sections = [
        { id: 'phy', name: 'Physics', startQ: 1, endQ: 50, startQuestion: 1, endQuestion: 50 },
        { id: 'chem', name: 'Chemistry', startQ: 51, endQ: 100, startQuestion: 51, endQuestion: 100 },
        { id: 'bot', name: 'Botany', startQ: 101, endQ: 150, startQuestion: 101, endQuestion: 150 },
        { id: 'zoo', name: 'Zoology', startQ: 151, endQ: 200, startQuestion: 151, endQuestion: 200 },
      ];
    } else if (questionsCount === 90) {
      sections = [
        { id: 'phy', name: 'Physics', startQ: 1, endQ: 30, startQuestion: 1, endQuestion: 30 },
        { id: 'chem', name: 'Chemistry', startQ: 31, endQ: 60, startQuestion: 31, endQuestion: 60 },
        { id: 'math', name: 'Mathematics', startQ: 61, endQ: 90, startQuestion: 61, endQuestion: 90 },
      ];
    }

    return {
      ...DEFAULT_OMR_CONFIG,
      questionsCount,
      optionsCount,
      optionLabels: activeOptionLabels,
      layoutColumns: cols,
      gridDensity: density,
      enableSections: Boolean(sections && sections.length > 0),
      sections,
      enableRollNumber: questionsCount <= 60,
      enableInstructions: questionsCount <= 100,
      header: {
        ...DEFAULT_OMR_CONFIG.header,
        schoolName: 'OMRWALLAH SPEED MOCK PORTAL',
        examName: `${examName.replace(/\s*\(\d+\s*Qs\)\s*$/i, '').toUpperCase()} (${questionsCount} Qs)`,
        // Default header ka subjectName (Physics, Chemistry & Biology)
        // har exam par leak ho raha tha (CTET par bhi). Asal section
        // naam dikhao; section na ho to exam naam, galat subject kabhi nahi.
        subjectName:
          sections && sections.length > 0
            ? sections
                .map((s) => String(s.name || '').replace(/^Part\s+[IVX]+:\s*/i, '').trim())
                .filter(Boolean)
                .join(', ')
            : examName,
        tagline: 'Simulate the Real Exam Hall Experience',
        timeDuration: `${Math.round(totalDurationSeconds / 60)} Mins`,
      },
    };
  }, [questionsCount, activePresetId, examName, totalDurationSeconds, optionsCount, activeOptionLabels, customSections]);

  // Apply exam preset (timer waits for Start or first bubble)
  const handleSelectPreset = (preset: ExamPreset) => {
    sessionSubmittedRef.current = false;
    isSubmittingRef.current = false;
    setPendingExpiredSession(null);
    const defaults = loadAppSettings();
    setAttemptId(createAttemptId());
    setQuestionsCount(preset.questionsCount);
    setActivePresetId(preset.id);
    setExamName(preset.name);
    setOptionsCount(4);
    setCustomSections(preset.sections);
    const newSecs = preset.durationMinutes * 60;
    setTotalDurationSeconds(newSecs);
    setSecondsLeft(newSecs);
    setDeadlineAt(Date.now() + newSecs * 1000);
    setMarkingCorrect(preset.markingCorrect ?? defaults.defaultMarkingCorrect);
    setMarkingWrong(preset.markingWrong ?? defaults.defaultMarkingWrong);
    setTimerRunning(false);
    setMarkedAnswers({});
    setMarkedForReview({});
    setCustomAnswerKey({});
    setCurrentActiveQ(1);
    setShowExamSelectorModal(false);
    sessionTrackedRef.current = false;

    try {
      localStorage.setItem('omrwallah_practice_q_count', String(preset.questionsCount));
      localStorage.setItem('omrwallah_practice_preset_id', preset.id);
    } catch (e) {
      console.warn(e);
    }

    showToast(`${preset.name} (${preset.questionsCount} Qs • ${preset.durationMinutes}m) ready — Start ya pehla jawab bharne par timer chalega.`, 'success');
  };

  // Apply custom question count with proportional duration fallback
  const handleApplyCustomQuestions = () => {
    const qNum = parseInt(customQInput, 10);
    if (isNaN(qNum) || qNum < 5 || qNum > 200) {
      showToast('Kripya 5 se 200 ke beech question count dalein.', 'error');
      return;
    }

    const parsedMins = parseInt(customMinInput, 10);
    const mNum =
      Number.isFinite(parsedMins) && parsedMins >= 1 && parsedMins <= 300
        ? parsedMins
        : getDefaultPracticeDurationMinutes(qNum);

    sessionSubmittedRef.current = false;
    isSubmittingRef.current = false;
    setPendingExpiredSession(null);
    setAttemptId(createAttemptId());
    setQuestionsCount(qNum);
    setActivePresetId('custom');
    setExamName(`Custom Mock Test (${qNum} Qs)`);
    setOptionsCount(4);
    setCustomSections(undefined);
    const newSecs = mNum * 60;
    setTotalDurationSeconds(newSecs);
    setSecondsLeft(newSecs);
    setDeadlineAt(Date.now() + newSecs * 1000);
    setTimerRunning(false);
    setMarkedAnswers({});
    setMarkedForReview({});
    setCustomAnswerKey({});
    setCurrentActiveQ(1);
    setShowExamSelectorModal(false);
    sessionTrackedRef.current = false;
    customMinTouchedRef.current = false;

    try {
      localStorage.setItem('omrwallah_practice_q_count', String(qNum));
      localStorage.setItem('omrwallah_practice_preset_id', 'custom');
    } catch (e) {
      console.warn(e);
    }

    showToast(`${qNum} Qs • ${mNum} Mins ready — Start ya pehla jawab bharne par timer chalega.`, 'success');
  };

  // Resume an expired incomplete practice session with a fresh timer & preserved answers
  const handleResumeExpiredSession = () => {
    if (!pendingExpiredSession) return;
    const restoredDuration =
      pendingExpiredSession.totalDurationSeconds >= 60
        ? pendingExpiredSession.totalDurationSeconds
        : getDefaultPracticeDurationMinutes(pendingExpiredSession.questionsCount) * 60;
    sessionSubmittedRef.current = false;
    isSubmittingRef.current = false;
    setTotalDurationSeconds(restoredDuration);
    setSecondsLeft(restoredDuration);
    setDeadlineAt(Date.now() + restoredDuration * 1000);
    setTimerRunning(false);
    setPendingExpiredSession(null);
    showToast('Aapke bhare hue jawab surakshit hain. Start dabakar ya agla bubble bharkar jaari rakhein.', 'success');
  };

  // Discard expired incomplete session and start a clean 25Q practice sheet
  const handleStartFreshFromExpired = () => {
    clearPersistedPracticeSession();
    const defaultPreset = EXAM_PRESETS.find((p) => p.id === 'quick-25') || EXAM_PRESETS[0];
    const defaults = loadAppSettings();
    const newSecs = defaultPreset.durationMinutes * 60;
    sessionSubmittedRef.current = false;
    isSubmittingRef.current = false;
    setPendingExpiredSession(null);
    setAttemptId(createAttemptId());
    setQuestionsCount(defaultPreset.questionsCount);
    setActivePresetId(defaultPreset.id);
    setExamName(defaultPreset.name);
    setOptionsCount(4);
    setCustomSections(defaultPreset.sections);
    setTotalDurationSeconds(newSecs);
    setSecondsLeft(newSecs);
    setDeadlineAt(Date.now() + newSecs * 1000);
    setMarkingCorrect(defaultPreset.markingCorrect ?? defaults.defaultMarkingCorrect);
    setMarkingWrong(defaultPreset.markingWrong ?? defaults.defaultMarkingWrong);
    setMarkedAnswers({});
    setMarkedForReview({});
    setCustomAnswerKey({});
    setCurrentActiveQ(1);
    setTimerRunning(false);
    sessionTrackedRef.current = false;
    try {
      localStorage.setItem('omrwallah_practice_q_count', String(defaultPreset.questionsCount));
      localStorage.setItem('omrwallah_practice_preset_id', defaultPreset.id);
    } catch {
      // ignore storage errors
    }
    showToast('Nayi 25 Questions practice taiyaar hai!', 'info');
  };

  // Count valid answer key entries for the active question range (1..questionsCount)
  const configuredKeyCount = useMemo(() => {
    let count = 0;
    for (let q = 1; q <= questionsCount; q++) {
      const val = customAnswerKey[q]?.trim().toUpperCase();
      if (val && activeOptionLabels.includes(val)) {
        count++;
      }
    }
    return count;
  }, [customAnswerKey, questionsCount, activeOptionLabels]);

  const formatTimer = useCallback((secs: number) => {
    const safe = Math.max(0, Math.round(secs));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, []);

  const finalizeSubmission = useCallback(
    async (reason: 'manual' | 'timeout', options?: { allowEvaluateLater?: boolean }) => {
      if (isSubmittingRef.current || sessionSubmittedRef.current) return;

      if (isAttemptCompletedAnywhere(attemptId)) {
        sessionSubmittedRef.current = true;
        setTimerRunning(false);
        showToast('This practice attempt has already been submitted.', 'info');
        return;
      }

      const missingKeyCount = questionsCount - configuredKeyCount;
      const hasIncompleteKey = configuredKeyCount === 0 || missingKeyCount > 0;

      // On manual submit with incomplete/empty key, ask cleanly WITHOUT silently stopping the timer!
      if (reason === 'manual' && hasIncompleteKey && !options?.allowEvaluateLater) {
        setShowZeroAnswerConfirm(false);
        setShowMissingKeySubmitModal(true);
        return;
      }

      // Cross-tab lock prevents duplicate submissions across multiple browser tabs
      const tabOwner = tabOwnerTokenRef.current;
      if (!acquireAttemptSubmitLock(attemptId, tabOwner)) {
        showToast('Submission is already in progress in another tab.', 'info');
        return;
      }

      isSubmittingRef.current = true;
      setShowZeroAnswerConfirm(false);
      setShowIncompleteSubmitConfirm(false);
      setShowMissingKeySubmitModal(false);

      const timeSpentSecs =
        reason === 'timeout'
          ? totalDurationSeconds
          : Math.max(0, totalDurationSeconds - secondsLeft);

      try {
        // CRITICAL: Save result FIRST before marking attempt completed or clearing practice session!
        const saveResult = await Promise.resolve(
          onCompleteTest(markedAnswersRef.current, customAnswerKey, {
            totalQuestions: questionsCount,
            testName: examName,
            timeTaken: formatTimer(timeSpentSecs),
            markingCorrect,
            markingWrong,
            attemptId,
            optionsCount,
            allowEvaluateLater: hasIncompleteKey,
            sections: practiceConfig.sections?.map((s) => ({
              name: s.name,
              startQ: s.startQuestion || s.startQ,
              endQ: s.endQuestion || s.endQ,
            })),
          })
        );

        if (saveResult === false) {
          isSubmittingRef.current = false;
          releaseAttemptSubmitLock(attemptId, tabOwner);
          return;
        }

        // Only after confirmed result save: finalize attempt and clear in-progress practice session
        sessionSubmittedRef.current = true;
        setTimerRunning(false);
        recordCompletedAttemptId(attemptId);
        clearPersistedPracticeSession();
        releaseAttemptSubmitLock(attemptId, tabOwner);

        showToast(
          hasIncompleteKey
            ? reason === 'timeout'
              ? 'Time is up! Your responses were saved — add an answer key on the scorecard to evaluate.'
              : 'Responses saved! Add your official answer key anytime on the scorecard to calculate your score.'
            : reason === 'timeout'
              ? 'Time is up! Test submitted automatically.'
              : 'Test submitted! Generating your evaluated scorecard...',
          hasIncompleteKey || reason === 'timeout' ? 'info' : 'success'
        );
      } catch (err) {
        console.error('Practice OMR submission failed:', err);
        isSubmittingRef.current = false;
        releaseAttemptSubmitLock(attemptId, tabOwner);
        showToast('Could not save your attempt. Your marked bubbles are safe — please retry Submit.', 'error');
      }
    },
    [
      attemptId,
      configuredKeyCount,
      customAnswerKey,
      examName,
      formatTimer,
      markingCorrect,
      markingWrong,
      onCompleteTest,
      practiceConfig.sections,
      questionsCount,
      secondsLeft,
      showToast,
      totalDurationSeconds,
    ]
  );

  // Wall-clock deadline timer countdown (pauses while pattern picker or expired-resume dialog is open)
  useEffect(() => {
    if (!timerRunning || showExamSelectorModal || pendingExpiredSession || sessionSubmittedRef.current) {
      return;
    }

    const tick = () => {
      const remaining = computeRemainingSecondsFromDeadline(
        deadlineAt,
        Date.now(),
        totalDurationSeconds
      );
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        void finalizeSubmission('timeout', { allowEvaluateLater: true });
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, showExamSelectorModal, pendingExpiredSession, deadlineAt, totalDurationSeconds, finalizeSubmission]);

  // Bubble click handler (uses synchronous ref so Auto-Next ON/OFF is 100% deterministic under React 19 batching)
  const handleBubbleClick = useCallback(
    (qNum: number, option: string) => {
      if (!sessionTrackedRef.current) {
        sessionTrackedRef.current = true;
        trackOMREvent('practice_started', {
          template_id: activePresetId,
          question_count: questionsCount,
          options_count: optionsCount,
          source_page: 'practice',
        });
      }

      // Auto-start timer on first bubble fill if it was paused & pattern picker is closed
      if (
        !timerRunning &&
        !showExamSelectorModal &&
        !pendingExpiredSession &&
        !sessionSubmittedRef.current &&
        secondsLeft > 0
      ) {
        setDeadlineAt(Date.now() + secondsLeft * 1000);
        setTimerRunning(true);
      }

      const prevMarked = markedAnswersRef.current;
      const wasSame = prevMarked[qNum] === option;
      const nextMarked = { ...prevMarked };
      if (wasSame) {
        delete nextMarked[qNum];
      } else {
        nextMarked[qNum] = option;
      }
      markedAnswersRef.current = nextMarked;
      setMarkedAnswers(nextMarked);

      const didMarkNew = !wasSame;
      if (autoAdvance && didMarkNew && qNum < questionsCount) {
        setCurrentActiveQ(qNum + 1);
      } else {
        setCurrentActiveQ(qNum);
      }
    },
    [
      activePresetId,
      autoAdvance,
      optionsCount,
      pendingExpiredSession,
      questionsCount,
      secondsLeft,
      showExamSelectorModal,
      timerRunning,
    ]
  );

  // Toggle mark for review
  const toggleReviewFlag = useCallback((qNum: number) => {
    setMarkedForReview((prev) => ({
      ...prev,
      [qNum]: !prev[qNum],
    }));
  }, []);

  // Keyboard shortcut listener for fast bubbling (honors autoAdvance without double-advancing)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      const key = e.key.toUpperCase();
      const optionMap: Record<string, string> = {};
      activeOptionLabels.forEach((lbl, idx) => {
        const upperLbl = lbl.toUpperCase();
        optionMap[upperLbl] = upperLbl;
        optionMap[String(idx + 1)] = upperLbl;
      });

      if (e.key === 'Escape') {
        setShowMoreMenu(false);
        setShowPalette(false);
        setShowExamSelectorModal(false);
        setShowAnswerKeyModal(false);
        setShowShortcutsModal(false);
        return;
      }

      if (optionMap[key]) {
        handleBubbleClick(currentActiveQ, optionMap[key]);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentActiveQ((prev) => Math.min(questionsCount, prev + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentActiveQ((prev) => Math.max(1, prev - 1));
      } else if (key === 'R') {
        toggleReviewFlag(currentActiveQ);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentActiveQ, handleBubbleClick, toggleReviewFlag, questionsCount, activeOptionLabels]);

  const attemptedCount = Object.keys(markedAnswers).length;
  const reviewCount = Object.values(markedForReview).filter(Boolean).length;
  const unattemptedCount = Math.max(0, questionsCount - attemptedCount);

  const handleSubmit = () => {
    if (isSubmittingRef.current || sessionSubmittedRef.current) return;

    // Zero-answer submission: open accessible inline confirmation modal instead of deadlocking
    if (attemptedCount === 0) {
      setShowZeroAnswerConfirm(true);
      return;
    }

    // Confirm before submitting when unanswered questions remain
    if (unattemptedCount > 0) {
      setShowIncompleteSubmitConfirm(true);
      return;
    }

    void finalizeSubmission('manual');
  };

  const handleClear = () => {
    if (attemptedCount === 0 && reviewCount === 0) {
      showToast('No bubbles are marked yet.', 'info');
      return;
    }
    setShowClearConfirm(true);
  };

  const confirmClearAllBubbles = () => {
    markedAnswersRef.current = {};
    setMarkedAnswers({});
    setMarkedForReview({});
    // Current question par hi raho — Clear All se Q#1 par reset nahi hona chahiye.
    setShowClearConfirm(false);
    showToast('All marked bubbles and review flags cleared. Answer key and settings preserved.', 'info');
  };

  const handleMobilePresetChange = (presetId: string) => {
    const preset = EXAM_PRESETS.find((item) => item.id === presetId);
    if (!preset) {
      setMobileDraft((draft) => ({ ...draft, presetId }));
      return;
    }
    handleSelectPreset(preset);
    const defaults = loadAppSettings();
    setMobileDraft({
      presetId: preset.id,
      testName: preset.name,
      questions: String(preset.questionsCount),
      options: '4',
      duration: String(preset.durationMinutes),
      correct: String(preset.markingCorrect ?? defaults.defaultMarkingCorrect),
      wrong: String(preset.markingWrong ?? defaults.defaultMarkingWrong),
    });
  };

  const handleMobileStartPractice = () => {
    const nextQuestions = Number(mobileDraft.questions);
    const nextOptions = normalizeOptionsCount(Number(mobileDraft.options));
    const nextDuration = Number(mobileDraft.duration);
    const nextCorrect = Number(mobileDraft.correct);
    const nextWrong = Number(mobileDraft.wrong);
    if (!Number.isInteger(nextQuestions) || nextQuestions < 5 || nextQuestions > 200) {
      showToast('Questions 5 se 200 ke beech rakho.', 'error');
      return;
    }
    if (!Number.isFinite(nextDuration) || nextDuration < 1 || nextDuration > 300) {
      showToast('Duration 1 se 300 minutes ke beech rakho.', 'error');
      return;
    }
    if (!Number.isFinite(nextCorrect) || nextCorrect <= 0 || !Number.isFinite(nextWrong) || nextWrong > 0) {
      showToast('Correct marks positive aur wrong deduction zero ya negative rakho.', 'error');
      return;
    }
    const draftName = mobileDraft.testName.trim();
    const nextName =
      !draftName || /^Custom Mock Test \(\d+ Qs\)$/i.test(draftName)
        ? `Custom Mock Test (${nextQuestions} Qs)`
        : draftName;
    const preset = EXAM_PRESETS.find((item) => item.id === mobileDraft.presetId);
    const changed =
      nextQuestions !== questionsCount ||
      nextOptions !== optionsCount ||
      Math.round(nextDuration * 60) !== totalDurationSeconds ||
      nextCorrect !== markingCorrect ||
      nextWrong !== markingWrong ||
      nextName !== examName;
    if (changed) {
      sessionSubmittedRef.current = false;
      isSubmittingRef.current = false;
      setPendingExpiredSession(null);
      setAttemptId(createAttemptId());
      setQuestionsCount(nextQuestions);
      setActivePresetId(preset && preset.questionsCount === nextQuestions ? preset.id : 'custom');
      setExamName(nextName);
      setOptionsCount(nextOptions);
      setCustomSections(preset && preset.questionsCount === nextQuestions ? preset.sections : undefined);
      const nextSeconds = Math.round(nextDuration * 60);
      setTotalDurationSeconds(nextSeconds);
      setSecondsLeft(nextSeconds);
      setDeadlineAt(Date.now() + nextSeconds * 1000);
      setMarkingCorrect(nextCorrect);
      setMarkingWrong(nextWrong);
      setMarkedAnswers({});
      setMarkedForReview({});
      setCustomAnswerKey((prev) => {
        const labels = getOptionLabelsForCount(nextOptions);
        const pruned: Record<number, string> = {};
        for (const [qStr, ans] of Object.entries(prev)) {
          const q = Number(qStr);
          if (q >= 1 && q <= nextQuestions && labels.includes(String(ans).trim().toUpperCase())) {
            pruned[q] = String(ans).trim().toUpperCase();
          }
        }
        return pruned;
      });
      setCurrentActiveQ(1);
      sessionTrackedRef.current = false;
      try {
        localStorage.setItem('omrwallah_practice_q_count', String(nextQuestions));
        localStorage.setItem(
          'omrwallah_practice_preset_id',
          preset && preset.questionsCount === nextQuestions ? preset.id : 'custom'
        );
      } catch {
        // local preference save na ho to practice phir bhi chalegi
      }
    } else {
      setDeadlineAt(Date.now() + secondsLeft * 1000);
    }
    if (!sessionTrackedRef.current) {
      sessionTrackedRef.current = true;
      trackOMREvent('practice_started', {
        template_id: preset && preset.questionsCount === nextQuestions ? preset.id : 'custom',
        question_count: nextQuestions,
        options_count: nextOptions,
        source_page: 'mobile_practice_setup',
      });
    }
    setMobileSetupOpen(false);
    setTimerRunning(true);
  };

  return (
    <>
      {mobileSetupOpen && (
        <MobilePrototypePage
          routeLabel="/practice"
          title="Digital OMR practice"
          description="Choose an exam preset or customize your timed session."
          onBack={() => onNavigate?.('home')}
        >
          <section className="space-y-4 rounded-[18px] border border-[#e2e8f1] bg-white p-5">
            <label className="block">
              <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Exam preset</span>
              <select value={mobileDraft.presetId} onChange={(event) => handleMobilePresetChange(event.target.value)} className={mobileInputClass}>
                {EXAM_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.name}</option>
                ))}
                {!EXAM_PRESETS.some((preset) => preset.id === mobileDraft.presetId) && (
                  <option value={mobileDraft.presetId}>Custom practice</option>
                )}
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Test name</span>
              <input type="text" value={mobileDraft.testName} onChange={(event) => setMobileDraft((draft) => ({ ...draft, testName: event.target.value }))} placeholder="Practice test" className={mobileInputClass} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Questions</span>
                <input type="number" min={5} max={200} inputMode="numeric" value={mobileDraft.questions} onChange={(event) => setMobileDraft((draft) => ({ ...draft, questions: event.target.value }))} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Options</span>
                <select value={mobileDraft.options} onChange={(event) => setMobileDraft((draft) => ({ ...draft, options: event.target.value }))} className={mobileInputClass}>
                  <option value="4">4 options</option>
                  <option value="5">5 options</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Duration (minutes)</span>
                <input type="number" min={1} max={300} inputMode="numeric" value={mobileDraft.duration} onChange={(event) => setMobileDraft((draft) => ({ ...draft, duration: event.target.value }))} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Correct marks</span>
                <input type="number" step="0.25" inputMode="decimal" value={mobileDraft.correct} onChange={(event) => setMobileDraft((draft) => ({ ...draft, correct: event.target.value }))} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Wrong deduction</span>
                <input type="number" step="0.25" max={0} inputMode="decimal" value={mobileDraft.wrong} onChange={(event) => setMobileDraft((draft) => ({ ...draft, wrong: event.target.value }))} className={mobileInputClass} />
              </label>
              <div>
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Answer key</span>
                <button type="button" onClick={() => setShowAnswerKeyModal(true)} className={`${mobileSecondaryButtonClass} w-full px-2 text-[14px]`}>Optional key</button>
              </div>
            </div>
            <MobileInfoStrip>Timer Start dabane par chalega. Jawab aur result isi browser me save honge.</MobileInfoStrip>
            <button type="button" onClick={handleMobileStartPractice} className={`${mobilePrimaryButtonClass} w-full`}>Start practice</button>
            <button type="button" onClick={() => onNavigate?.('pyq/local-practice')} className={`${mobileSecondaryButtonClass} w-full`}>Upload Your PDF</button>
          </section>
        </MobilePrototypePage>
      )}
      {mobileSetupOpen && (
        <div className="hidden min-h-screen bg-[#f3f6fb] px-7 pb-[34px] pt-[25px] md:block">
          <div className="mx-auto max-w-[1320px]">
            <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-[#5b6b82]">
              <button type="button" onClick={() => onNavigate?.('home')} className="hover:text-[#235ee8] cursor-pointer">Home</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-[#17243e]">Online OMR Practice</span>
            </nav>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h1 className="text-[31px] font-extrabold leading-[1.15] tracking-tight text-[#17243e]">Online OMR Practice</h1>
                <p className="mt-1.5 max-w-[780px] text-[14px] leading-relaxed text-[#5b6b82]">Set up your own answer sheet and practice marking bubbles.</p>
              </div>
              <button type="button" onClick={() => onNavigate?.('pyq')} className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-[10px] border border-[#cfd9e8] bg-white px-4 text-[13px] font-bold text-[#17243e] transition hover:border-[#9eb8f4] hover:bg-[#f4f8ff] cursor-pointer">
                <BookOpen className="h-4 w-4" /> Practice a PYQ
              </button>
            </div>
            <div className="grid grid-cols-2 items-start gap-[15px]">
              <section className="rounded-[14px] border border-[#e2e8f1] bg-white p-[22px]">
                <h2 className="mb-4 text-[17px] font-extrabold text-[#17243e]">Configure your practice</h2>
                <div className="space-y-[18px]">
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Exam preset</span>
                    <select value={mobileDraft.presetId} onChange={(event) => handleMobilePresetChange(event.target.value)} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]">
                      {EXAM_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>{preset.name}</option>
                      ))}
                      {!EXAM_PRESETS.some((preset) => preset.id === mobileDraft.presetId) && (
                        <option value={mobileDraft.presetId}>Custom practice</option>
                      )}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Test name</span>
                    <input type="text" value={mobileDraft.testName} onChange={(event) => setMobileDraft((draft) => ({ ...draft, testName: event.target.value }))} placeholder="Practice test" className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]" />
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Questions</span>
                      <select value={mobileDraft.questions} onChange={(event) => setMobileDraft((draft) => ({ ...draft, questions: event.target.value }))} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]">
                        {Array.from(new Set([5, 10, 25, 50, 75, 100, 150, 180, 200, Number(mobileDraft.questions) || 25])).sort((a, b) => a - b).map((n) => (
                          <option key={n} value={String(n)}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Options per question</span>
                      <select value={mobileDraft.options} onChange={(event) => setMobileDraft((draft) => ({ ...draft, options: event.target.value }))} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]">
                        {[2, 3, 4, 5, 6].map((n) => (
                          <option key={n} value={String(n)}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Timer</span>
                      <select value={mobileDraft.duration} onChange={(event) => setMobileDraft((draft) => ({ ...draft, duration: event.target.value }))} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]">
                        {Array.from(new Set([5, 10, 15, 30, 60, 120, 150, 180, Number(mobileDraft.duration) || 30])).sort((a, b) => a - b).map((n) => (
                          <option key={n} value={String(n)}>{n} minutes</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Correct marks</span>
                      <input type="number" step="0.25" value={mobileDraft.correct} onChange={(event) => setMobileDraft((draft) => ({ ...draft, correct: event.target.value }))} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]" />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Wrong deduction</span>
                      <input type="number" step="0.25" max={0} value={mobileDraft.wrong} onChange={(event) => setMobileDraft((draft) => ({ ...draft, wrong: event.target.value }))} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[14px] font-semibold text-[#17243e] outline-none focus:border-[#235ee8]" />
                    </label>
                    <div>
                      <span className="mb-1.5 block text-[13px] font-bold text-[#17243e]">Answer key</span>
                      <button type="button" onClick={() => setShowAnswerKeyModal(true)} className="min-h-[44px] w-full rounded-[10px] border border-[#cfd9e8] bg-white px-3 text-[13px] font-bold text-[#17243e] transition hover:border-[#9eb8f4] hover:bg-[#f4f8ff] cursor-pointer">Optional key</button>
                    </div>
                  </div>
                  <button type="button" onClick={handleMobileStartPractice} className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#235ee8] bg-[#235ee8] px-4 text-[14px] font-extrabold text-white transition hover:bg-[#1647bf] cursor-pointer">
                    <ListChecks className="h-[18px] w-[18px]" /> Start free practice
                  </button>
                </div>
              </section>
              <section className="rounded-[14px] border border-[#e2e8f1] bg-white p-[22px]">
                <span className="grid h-[44px] w-[44px] place-items-center rounded-[12px] bg-[#e9f0ff] text-[#235ee8]">
                  <ListChecks className="h-[22px] w-[22px]" />
                </span>
                <h2 className="mt-[13px] text-[17px] font-extrabold text-[#17243e]">Practice your way</h2>
                <ul className="mt-3 space-y-2.5 text-[13.5px] leading-relaxed text-[#40506a]">
                  <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#12805c]" /> Mark answers with 2–6 options.</li>
                  <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#12805c]" /> Track answered and unanswered questions.</li>
                  <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#12805c]" /> Submit to view your attempt summary.</li>
                </ul>
                <p className="my-[15px] text-[13.5px] leading-relaxed text-[#5b6b82]">Answer key dalne par submit ke baad score, accuracy aur negative marking ke saath pura result milta hai. Timer Start dabane par chalega, jawab isi browser me save honge.</p>
                <button type="button" onClick={() => onNavigate?.('pyq/local-practice')} className="inline-flex min-h-[42px] items-center gap-2 rounded-[10px] border border-[#cfd9e8] bg-white px-4 text-[13px] font-bold text-[#17243e] transition hover:border-[#9eb8f4] hover:bg-[#f4f8ff] cursor-pointer">
                  <FolderUp className="h-4 w-4" /> Upload your PDF practice
                </button>
              </section>
            </div>
          </div>
        </div>
      )}
    <div
      className={`omr-practice-page flex-col flex-1 w-full ${
        mobileSetupOpen ? 'hidden' : 'flex'
      } ${
        paperTheme === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      } relative select-none`}
    >
      {/* Top Test Control Bar */}
      <header
        className={`omr-practice-header sticky ${
          isZenMode ? 'top-0' : 'top-16'
        } bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-6 py-2 shadow-xs z-30 shrink-0`}
      >
        
        {/* ROW 1: Exit, Exam Preset, Timer, and Primary SUBMIT (Always visible, Never cut off!) */}
        <div className="flex items-center justify-between gap-2">
          
          {/* Left: Exit button & Exam Preset Selector */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer shrink-0"
                title="Exit Practice Mode"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {/* Question Count & Exam Preset Trigger Button (pauses timer while picker is open) */}
            <button
              type="button"
              onClick={() => {
                if (timerRunning) {
                  setTimerRunning(false);
                }
                setCustomQInput(String(questionsCount)); setCustomMinInput(String(Math.max(1, Math.round(totalDurationSeconds / 60)))); customMinTouchedRef.current = false; setShowExamSelectorModal(true);
              }}
              className="flex items-center gap-1 text-xs font-black px-2 sm:px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-[#1E1B4B] border border-indigo-200/80 transition-colors cursor-pointer shrink-0"
              title="Change Exam Pattern & Question Count"
            >
              <Layers className="w-3.5 h-3.5 text-[#1E1B4B]" />
              <span className="truncate max-w-[110px] sm:max-w-[180px] font-bold">
                {questionsCount} Qs
              </span>
              <ChevronDown className="w-3 h-3 text-[#1E1B4B]/70" />
            </button>

            <h1 className="hidden lg:block text-xs font-extrabold text-slate-700 dark:text-slate-100 truncate">
              Online OMR Practice Simulator
            </h1>
          </div>

          {/* Center: Live Timer (paused until Start or first bubble) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1 rounded-xl font-mono text-xs sm:text-sm font-black shadow-xs transition-colors ${
                secondsLeft < 300 && timerRunning
                  ? 'bg-rose-600 text-white animate-pulse'
                  : secondsLeft < 600 && timerRunning
                  ? 'bg-amber-500 text-white'
                  : 'bg-[#1E1B4B] text-white'
              }`}
              title={timerRunning ? 'Exam Time Remaining' : 'Timer ruka hua hai — Start dabayein ya pehla jawab bharein'}
            >
              <Clock className="w-3.5 h-3.5 text-indigo-200 shrink-0" />
              <span>{formatTimer(secondsLeft)}</span>
              <button
                type="button"
                onClick={() => {
                  const nextRunning = !timerRunning;
                  if (nextRunning) {
                    setDeadlineAt(Date.now() + secondsLeft * 1000);
                    if (!sessionTrackedRef.current) {
                      sessionTrackedRef.current = true;
                      trackOMREvent('practice_started', {
                        template_id: activePresetId,
                        question_count: questionsCount,
                        options_count: optionsCount,
                        source_page: 'practice_start_button',
                      });
                    } else if (
                      secondsLeft > 0 &&
                      (secondsLeft < totalDurationSeconds || attemptedCount > 0)
                    ) {
                      trackOMREvent('practice_resumed', {
                        template_id: activePresetId,
                        question_count: questionsCount,
                        options_count: optionsCount,
                        attempted_count: attemptedCount,
                        source_page: 'practice',
                        action_type: 'timer_resume',
                      });
                    }
                  }
                  setTimerRunning(nextRunning);
                }}
                className={`min-h-[30px] inline-flex items-center justify-center gap-1 rounded-lg cursor-pointer ml-0.5 transition-colors font-sans text-[11px] font-extrabold ${
                  timerRunning
                    ? 'min-w-[30px] hover:bg-white/20 text-white'
                    : 'px-2.5 bg-[#047857] hover:bg-[#059669] text-white shadow-xs'
                }`}
                title={timerRunning ? 'Pause Timer' : 'Start Timer'}
                aria-label={timerRunning ? 'Pause Timer' : 'Start Timer'}
              >
                {timerRunning ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Start</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Submit Test Button (PRIORITY 1 - Never cut off, prominent) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSubmit}
              className="min-h-[40px] px-3 sm:px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] active:bg-[#7C2D12] text-white rounded-xl text-xs sm:text-sm font-black shadow-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
              title="Submit Test & View Evaluation"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit</span>
            </button>
          </div>
        </div>

        {/* ROW 2: Tool Strip (Active Q, Flag, Palette, Answer Key, Zoom, More) */}
        <div className="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-slate-100 text-xs">
          
          {/* Left: Active Question Indicator & Flag Button */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 min-w-0">
            <span className="text-slate-500 text-xs font-medium whitespace-nowrap shrink-0">
              {`Q.#${currentActiveQ}`}
              <span className="hidden sm:inline text-slate-400 font-normal">{` / ${questionsCount}`}</span>
            </span>

            <button
              type="button"
              onClick={() => toggleReviewFlag(currentActiveQ)}
              className={`flex items-center gap-1 text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                markedForReview[currentActiveQ]
                  ? 'bg-purple-50 text-purple-700 border-purple-300'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:text-purple-600'
              }`}
            >
              {markedForReview[currentActiveQ] ? (
                <BookmarkCheck className="w-3 h-3 text-purple-600 fill-purple-200" />
              ) : (
                <Bookmark className="w-3 h-3 text-slate-400" />
              )}
              <span>{markedForReview[currentActiveQ] ? 'Flagged' : 'Flag'}</span>
            </button>

            {/* Attempted counter */}
            <div className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500 font-semibold ml-1">
              <span>Done:</span>
              <span className="font-bold text-slate-900">
                {attemptedCount}/{questionsCount}
              </span>
            </div>
          </div>

          {/* Right: Quick Action Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            
            {/* Palette Trigger */}
            <button
              type="button"
              onClick={() => setShowPalette((p) => !p)}
              className={`px-2 py-1 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1 cursor-pointer shrink-0 ${
                showPalette
                  ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
              }`}
              title="Question Palette"
            >
              <Grid className="w-3.5 h-3.5" />
              <span className="text-[11px] hidden xs:inline">Palette</span>
              <span
                className={`text-[10px] px-1 rounded font-mono font-bold ${
                  showPalette
                    ? 'bg-white/20 text-white'
                    : 'bg-indigo-100 text-[#1E1B4B]'
                }`}
              >
                {attemptedCount}/{questionsCount}
              </span>
            </button>

            {/* Answer Key Trigger */}
            <button
              type="button"
              onClick={() => setShowAnswerKeyModal(true)}
              className={`px-2 py-1 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1 cursor-pointer shrink-0 ${
                configuredKeyCount === questionsCount
                  ? 'bg-emerald-50 text-[#15803D] border-emerald-300'
                  : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
              }`}
              title="Configure Complete Official Answer Key (Required for Score Evaluation)"
            >
              <Key className="w-3.5 h-3.5 text-[#1E1B4B]" />
              <span className="text-[11px] hidden xs:inline">Key</span>
              <span
                className={`text-[10px] px-1 rounded font-bold ${
                  configuredKeyCount === questionsCount
                    ? 'bg-emerald-100 text-[#15803D]'
                    : 'bg-amber-200 text-amber-900'
                }`}
              >
                {`${configuredKeyCount}/${questionsCount}`}
              </span>
            </button>

            {/* Zoom Controls with Auto-Fit (>=44px on sm+, 320px-safe on xs) */}
            <div className="hidden min-[360px]:flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 shrink-0">
              <button
                type="button"
                aria-label="Zoom Out"
                onClick={() => setZoomScale((prev) => Math.max(0.35, parseFloat((prev - 0.08).toFixed(2))))}
                className="min-w-[32px] min-h-[32px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-slate-600 hover:text-slate-900 rounded hover:bg-white cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale(getAutoFitScale())}
                className="text-[10px] font-mono font-bold text-[#1E1B4B] hover:underline px-1 cursor-pointer whitespace-nowrap"
                title="Reset to Fit Screen"
              >
                {`${Math.round(zoomScale * 100)}%`}
              </button>
              <button
                type="button"
                aria-label="Zoom In"
                onClick={() => setZoomScale((prev) => Math.min(1.4, parseFloat((prev + 0.08).toFixed(2))))}
                className="min-w-[32px] min-h-[32px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-slate-600 hover:text-slate-900 rounded hover:bg-white cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Desktop Only Extra Buttons (lg+ prevents tablet clipping of Auto-Next) */}
            <div className="hidden lg:flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleAutoAdvance}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  autoAdvance
                    ? 'bg-emerald-50 text-[#047857] border-emerald-300'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
                title="Toggle optional Auto-Advance to next question after marking a bubble"
                aria-pressed={autoAdvance}
              >
                <FastForward className="w-3 h-3 shrink-0" />
                <span className="whitespace-nowrap">{`Auto-Next: ${autoAdvance ? 'ON' : 'OFF'}`}</span>
              </button>
              {onToggleZenMode && (
                <button
                  type="button"
                  onClick={onToggleZenMode}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    isZenMode
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                  title={isZenMode ? 'Exit Zen Mode' : 'Zen Mode'}
                  aria-label={isZenMode ? 'Exit Zen Mode' : 'Zen Mode'}
                >
                  {isZenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowShortcutsModal(true)}
                className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 border border-slate-200 rounded-lg cursor-pointer shrink-0"
                title="Keyboard Shortcuts"
                aria-label="Keyboard Shortcuts"
              >
                <Keyboard className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="p-1.5 text-slate-400 hover:text-rose-600 bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Clear All Bubbles"
                aria-label="Clear All Bubbles"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mobile & Tablet More Dropdown Trigger */}
            <div className="relative lg:hidden">
              <button
                type="button"
                onClick={() => setShowMoreMenu((p) => !p)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                title="More Options"
                aria-label="More Options"
                aria-expanded={showMoreMenu}
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>

              {showMoreMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      if (timerRunning) setTimerRunning(false);
                      setCustomQInput(String(questionsCount)); setCustomMinInput(String(Math.max(1, Math.round(totalDurationSeconds / 60)))); customMinTouchedRef.current = false; setShowExamSelectorModal(true);
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#1E1B4B]" />
                    <span>Change Pattern ({questionsCount} Qs)</span>
                  </button>
                  {onToggleZenMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        onToggleZenMode();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-[#1E1B4B]" />
                      <span>{isZenMode ? 'Exit Zen Mode' : 'Fullscreen Zen'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      handleToggleAutoAdvance();
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5 text-[#1E1B4B]" />
                    <span>Auto-Next: {autoAdvance ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowShortcutsModal(true);
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                  >
                    <Keyboard className="w-3.5 h-3.5 text-slate-500" />
                    <span>Shortcuts Guide</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      handleClear();
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer border-t border-slate-100"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    <span>Clear All Bubbles</span>
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* Main Workspace Body */}
      <div className="flex-1 flex relative pb-20 sm:pb-24">
        
        {/* Canvas Area with Centered Interactive OMR Sheet */}
        <div
          ref={containerRef}
          className={`flex-1 overflow-x-auto p-1.5 sm:p-4 flex flex-col items-center justify-start gap-5 min-w-0 ${
            paperTheme === 'paper' ? 'bg-slate-100 dark:bg-slate-950' : 'bg-slate-950'
          }`}
        >
          <div className="flex justify-center items-start transition-all duration-150 py-1">
            <OMRSheetRenderer
              config={practiceConfig}
              interactive={true}
              markedAnswers={markedAnswers}
              onAnswerChange={handleBubbleClick}
              scale={zoomScale}
              activeQuestion={currentActiveQ}
              onQuestionFocus={(qNum) => setCurrentActiveQ(qNum)}
            />
          </div>

          {/* Collapsible Crawlable SEO Practice Guide, Exam Presets & Internal Links (Hidden during Print, collapsed by default to keep workspace clean) */}
          <details
            aria-label="Online OMR Practice Guide & Competitive Exam Formats"
            className="no-print w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs text-slate-700 dark:text-slate-300 mb-4 group overflow-hidden"
          >
            <summary className="px-4 sm:px-5 py-3.5 cursor-pointer list-none flex items-center justify-between gap-3 font-extrabold text-xs sm:text-sm text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors select-none">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#1E1B4B] shrink-0" />
                <span className="truncate">
                  Online OMR Practice Guide, Keyboard Shortcuts &amp; Competitive Exam Formats
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-slate-400 transition-transform duration-200 group-open:rotate-180 shrink-0" />
            </summary>

            <div className="p-4 sm:p-6 pt-2 border-t border-slate-100 space-y-5">
              <div className="space-y-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Interactive Online OMR Sheet Practice with Exam Timer &amp; Instant Evaluation
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Practice filling OMR bubbles digitally under realistic examination time limits. Select from pre-configured national entrance formats—including NEET UG (180 compulsory &amp; legacy 200 questions), JEE Main (75 compulsory &amp; legacy 90 questions), UPSC &amp; SSC CGL (100 questions), CTET &amp; Police SI (150 questions), or CUET (50 questions)—or set any custom question count between 5 and 200. Enter your official answer key using the <strong>Key</strong> button above to evaluate net score (+4 / -1 negative marking), accuracy percentage, and subject-wise performance immediately upon submission.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <h3 className="font-bold text-slate-900">Speed Keyboard Controls</h3>
                  <p className="text-slate-600">
                    Press <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-slate-800">A</kbd>–<kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-slate-800">D</kbd> or <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-slate-800">1</kbd>–<kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-slate-800">4</kbd> to darken bubbles rapidly, arrow keys to navigate questions, and <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-slate-800">R</kbd> to flag items for review.
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <h3 className="font-bold text-slate-900">Master Bubbling Strategy</h3>
                  <p className="text-slate-600">
                    Prevent row-shift errors and last-minute panic with our{' '}
                    <a
                      href="https://omrwallah.in/omr-practice"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                          e.preventDefault();
                          onNavigate('omr-practice');
                        }
                      }}
                      className="text-[#1E1B4B] font-bold hover:underline"
                    >
                      OMR Speed Training Guide
                    </a>{' '}
                    and{' '}
                    <a
                      href="https://omrwallah.in/online-omr-sheet"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                          e.preventDefault();
                          onNavigate('online-omr-sheet');
                        }
                      }}
                      className="text-[#1E1B4B] font-bold hover:underline"
                    >
                      Online OMR Simulator Overview
                    </a>
                    .
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <h3 className="font-bold text-slate-900">Prefer Physical Paper OMR?</h3>
                  <p className="text-slate-600">
                    Download print-ready A4 PDFs from our{' '}
                    <a
                      href="https://omrwallah.in/templates"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                          e.preventDefault();
                          onNavigate('templates');
                        }
                      }}
                      className="text-[#1E1B4B] font-bold hover:underline"
                    >
                      OMR Template Library
                    </a>{' '}
                    or design a custom layout in the{' '}
                    <a
                      href="https://omrwallah.in/creator"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                          e.preventDefault();
                          onNavigate('creator');
                        }
                      }}
                      className="text-[#1E1B4B] font-bold hover:underline"
                    >
                      OMR Sheet Creator
                    </a>
                    .
                  </p>
                </div>
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/90 rounded-xl space-y-1">
                  <h3 className="font-bold text-slate-900">Have Your Own Question Paper PDF?</h3>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    Open any question paper PDF in your browser alongside a live digital OMR sheet with{' '}
                    <a
                      href="https://omrwallah.in/pyq/local-practice"
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                          e.preventDefault();
                          trackOMREvent('local_practice_cta_clicked', { source: 'practice_omr_bottom' });
                          onNavigate('pyq/local-practice');
                        }
                      }}
                      className="text-[#047857] font-bold hover:underline"
                    >
                      Upload PDF &amp; Start Practice
                    </a>
                    . 100% browser-local. Answer key optional (bina answer key score nahi banta, par timer aur answers save hote hain).
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Exam-Specific OMR Practice Guides &amp; Printable Sheets
                </h3>
                <div className="flex flex-wrap gap-2 text-xs">
                  {[
                    { label: 'All Competitive Exam OMR Sheets', route: 'omr-exams' },
                    { label: 'NEET 180Q OMR Sheet', route: 'neet-omr-sheet' },
                    { label: 'JEE Mock OMR Sheet', route: 'jee-omr-sheet' },
                    { label: 'SSC & PSC 100Q OMR Sheet', route: 'ssc-omr-sheet' },
                    { label: 'CUET 50Q OMR Sheet', route: 'cuet-omr-sheet' },
                    { label: 'CTET 150Q OMR Sheet', route: 'ctet-omr-sheet' },
                    { label: 'OMR Sheet PDF Download', route: 'omr-sheet-pdf' },
                    { label: 'OMR Sheet Generator', route: 'omr-sheet-generator' },
                  ].map((item) => (
                    <a
                      key={item.route}
                      href={`https://omrwallah.in/${item.route}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                          e.preventDefault();
                          onNavigate(item.route);
                        }
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-[#1E1B4B] font-semibold rounded-lg border border-slate-200 transition-colors"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </details>
        </div>

        {/* Question Palette Sidebar Drawer (Right Panel Overlay) */}
        {showPalette && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150">
            <aside className="w-72 sm:w-80 h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col z-50 shrink-0 animate-in slide-in-from-right duration-200">
              <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Question Palette</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {questionsCount} Questions • {examName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPalette(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status Legend */}
              <div className="px-3 sm:px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-1.5 text-center text-xs">
                <button
                  type="button"
                  onClick={() => setPaletteFilter(paletteFilter === 'answered' ? 'all' : 'answered')}
                  className={`border rounded-lg p-1.5 cursor-pointer transition-colors ${
                    paletteFilter === 'answered'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                  }`}
                >
                  <div className="font-black text-sm">{attemptedCount}</div>
                  <div className="text-[10px] font-semibold">Answered</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaletteFilter(paletteFilter === 'flagged' ? 'all' : 'flagged')}
                  className={`border rounded-lg p-1.5 cursor-pointer transition-colors ${
                    paletteFilter === 'flagged'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-300 hover:bg-purple-100'
                  }`}
                >
                  <div className="font-black text-sm">{reviewCount}</div>
                  <div className="text-[10px] font-semibold">Flagged</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaletteFilter(paletteFilter === 'unanswered' ? 'all' : 'unanswered')}
                  className={`border rounded-lg p-1.5 cursor-pointer transition-colors ${
                    paletteFilter === 'unanswered'
                      ? 'bg-slate-700 text-white border-slate-700'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  <div className="font-black text-sm">{unattemptedCount}</div>
                  <div className="text-[10px] font-semibold">Left</div>
                </button>
              </div>

              {/* Section Quick Jump Pills (for NEET / JEE / Multi-section papers) */}
              {practiceConfig.sections && practiceConfig.sections.length > 0 && (
                <div className="px-3 py-2 bg-slate-100/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex gap-1 overflow-x-auto">
                  {practiceConfig.sections.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setCurrentActiveQ(sec.startQuestion || (sec as any).startQ)}
                      className="text-[10px] font-bold px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-indigo-50 hover:text-[#1E1B4B] hover:border-indigo-300 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                    >
                      {sec.name} ({sec.startQuestion || (sec as any).startQ}-{sec.endQuestion || (sec as any).endQ})
                    </button>
                  ))}
                </div>
              )}

              {/* Questions Grid 1 to questionsCount */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: questionsCount }).map((_, idx) => {
                    const qNum = idx + 1;
                    const isAnswered = Boolean(markedAnswers[qNum]);
                    const isFlagged = Boolean(markedForReview[qNum]);
                    const isActive = currentActiveQ === qNum;

                    // Filter visibility
                    if (paletteFilter === 'answered' && !isAnswered) return null;
                    if (paletteFilter === 'flagged' && !isFlagged) return null;
                    if (paletteFilter === 'unanswered' && isAnswered) return null;

                    return (
                      <button
                        key={qNum}
                        type="button"
                        onClick={() => {
                          setCurrentActiveQ(qNum);
                          setShowPalette(false);
                        }}
                        className={`h-9 rounded-xl text-xs font-bold flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                          isActive
                            ? 'ring-2 ring-[#1E1B4B] ring-offset-1 z-10'
                            : ''
                        } ${
                          isFlagged
                            ? 'bg-purple-600 text-white shadow-xs'
                            : isAnswered
                            ? 'bg-[#15803D] text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                        }`}
                      >
                        <span>{qNum}</span>
                        {isAnswered && (
                          <span className="text-[8.5px] font-black -mt-0.5 opacity-90">
                            {markedAnswers[qNum]}
                          </span>
                        )}
                        {isFlagged && (
                          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border border-white" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Actions in Palette */}
              <div className="p-3 border-t border-slate-200 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Selected: <strong>Q.{currentActiveQ}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleReviewFlag(currentActiveQ)}
                    className="font-bold text-purple-600 hover:underline cursor-pointer"
                  >
                    {markedForReview[currentActiveQ] ? 'Remove Flag' : 'Flag This Q'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  className="w-full py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Assessment</span>
                </button>
              </div>
            </aside>
          </div>
        )}

      </div>

      {/* Fixed Bottom Quick-Answer & Question Control Dock (Always pinned at bottom of screen, 320px-safe) */}
      <div className="omr-practice-answer-bar no-print fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 sm:px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.08)]">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-1 sm:gap-3">
          
          {/* Previous Question Button */}
          <button
            type="button"
            onClick={() => setCurrentActiveQ((p) => Math.max(1, p - 1))}
            disabled={currentActiveQ <= 1}
            className="min-h-[44px] min-w-[38px] sm:min-w-[44px] px-2 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 disabled:opacity-35 cursor-pointer flex items-center justify-center gap-1 font-bold text-xs shrink-0 transition-colors active:scale-95"
            title="Previous Question"
            aria-label="Previous Question"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {/* Center: Clickable Active Question Badge + Uniform A, B, C, D Bubbles */}
          <div className="flex items-center justify-center gap-1 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setShowPalette((p) => !p)}
              className="min-h-[44px] px-2 sm:px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-xl text-center shrink-0 cursor-pointer transition-colors flex flex-col items-center justify-center"
              title="Tap to open Question Palette & jump to any question"
            >
              <span className="text-[11px] sm:text-xs font-black text-[#1E1B4B] block leading-tight whitespace-nowrap">
                Q.{currentActiveQ}
              </span>
              <span className="text-[9px] text-slate-600 font-bold block leading-tight whitespace-nowrap">
                {markedAnswers[currentActiveQ] ? `Ans: ${markedAnswers[currentActiveQ]}` : 'Tap Q#'}
              </span>
            </button>

            {/* Uniform Option Bubbles (>=44px tap targets on >=360px, 38px compact on 320px to prevent overflow) */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {activeOptionLabels.map((opt) => {
                const isSelected = markedAnswers[currentActiveQ] === opt;
                const compactForSix = activeOptionLabels.length >= 6;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={isSelected}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => {
                      handleBubbleClick(currentActiveQ, opt);
                    }}
                    className={`${
                      compactForSix
                        ? 'w-7 h-10 min-[360px]:w-8 min-[360px]:h-10 sm:w-10 sm:h-10'
                        : 'w-9 h-11 min-[360px]:w-11 min-[360px]:h-11'
                    } rounded-full font-black text-xs sm:text-sm flex items-center justify-center transition-all cursor-pointer shrink-0 select-none ${
                      isSelected
                        ? 'bg-[#047857] text-white border-2 border-[#064E3B] ring-2 ring-emerald-300 shadow-md scale-[1.03]'
                        : 'bg-white text-slate-900 border-2 border-slate-400 hover:border-[#047857] hover:text-[#047857] active:scale-95'
                    }`}
                    title={`Mark Option ${opt} for Question ${currentActiveQ}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {/* Quick Flag Toggle on Bottom Bar */}
            <button
              type="button"
              onClick={() => toggleReviewFlag(currentActiveQ)}
              className={`hidden sm:flex w-11 h-11 rounded-xl border items-center justify-center shrink-0 cursor-pointer transition-colors ${
                markedForReview[currentActiveQ]
                  ? 'bg-purple-600 text-white border-purple-500'
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:text-purple-700'
              }`}
              title={markedForReview[currentActiveQ] ? 'Unflag Question' : 'Flag Question for Review'}
            >
              {markedForReview[currentActiveQ] ? (
                <BookmarkCheck className="w-4 h-4" />
              ) : (
                <Bookmark className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Next Question Button */}
          <button
            type="button"
            onClick={() => setCurrentActiveQ((p) => Math.min(questionsCount, p + 1))}
            disabled={currentActiveQ >= questionsCount}
            className="min-h-[44px] min-w-[38px] sm:min-w-[44px] px-2 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 disabled:opacity-35 cursor-pointer flex items-center justify-center gap-1 font-bold text-xs shrink-0 transition-colors active:scale-95"
            title="Next Question"
            aria-label="Next Question"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>

        </div>
      </div>

      {/* Exam Pattern & Question Count Selector Modal */}
      {showExamSelectorModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
            
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#1E1B4B]" />
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    Select Exam Pattern & Questions
                  </h3>
                  <p className="text-xs text-slate-500">
                    Quick 10/25 sawal sets upar hain — ya neeche se bada exam pattern chunein
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExamSelectorModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Presets List */}
            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-[#047857] uppercase tracking-wider px-1">
                  Quick Start (Chhote Practice Sets)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EXAM_PRESETS.filter((p) => QUICK_START_PRESET_IDS.has(p.id)).map((preset) => {
                    const isSelected = activePresetId === preset.id && questionsCount === preset.questionsCount;
                    const isRecommended = preset.id === 'quick-25';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'border-[#047857] bg-emerald-50 ring-2 ring-emerald-500/20 shadow-xs'
                            : isRecommended
                            ? 'border-emerald-300 bg-emerald-50/40 hover:border-[#047857]'
                            : 'border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1 mb-1">
                          <span className="font-extrabold text-xs sm:text-sm text-slate-900 leading-tight">
                            {preset.name}
                          </span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-[#047857] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 mb-2">
                          {preset.description}
                        </p>
                        <div className="flex items-center gap-1.5 mt-auto">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${
                            isRecommended
                              ? 'bg-[#047857] text-white border-[#047857]'
                              : 'bg-emerald-50 text-[#047857] border-emerald-200'
                          }`}>
                            {preset.badge}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">
                  Full Exam Patterns (Bade Competitive Exams)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EXAM_PRESETS.filter((p) => !QUICK_START_PRESET_IDS.has(p.id)).map((preset) => {
                    const isSelected = activePresetId === preset.id && questionsCount === preset.questionsCount;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'border-[#1E1B4B] bg-indigo-50/70 ring-2 ring-[#1E1B4B]/20 shadow-xs'
                            : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1 mb-1">
                          <span className="font-extrabold text-xs sm:text-sm text-slate-900 leading-tight">
                            {preset.name}
                          </span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-[#1E1B4B] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-2 mb-2">
                          {preset.description}
                        </p>
                        <div className="flex items-center gap-1.5 mt-auto">
                          <span className="text-[10px] font-extrabold bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2 py-0.5 rounded-md">
                            {preset.badge}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Have Your Own Question Paper PDF Callout */}
              <div className="mt-3 p-3.5 bg-emerald-50/80 border border-emerald-200/90 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#047857] text-white flex items-center justify-center shrink-0">
                    <FolderUp className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Apna Question Paper PDF Upload Karna Hai?
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      Device se PDF khol kar barabar me digital OMR sheet bharo. 100% browser-local. Answer key optional (bina key score nahi banta, par answer sheet aur timer save hota hai).
                    </p>
                  </div>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowExamSelectorModal(false);
                      trackOMREvent('local_practice_cta_clicked', { source: 'practice_omr_modal' });
                      onNavigate('pyq/local-practice');
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                  >
                    <span>Upload PDF &amp; Start Practice</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Custom Questions Card */}
              <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Sparkles className="w-4 h-4 text-[#C2410C]" />
                  <span>Custom Question Count (Apne hisab se number dalein)</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Total Questions (5 - 200):
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={customQInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCustomQInput(raw);
                        const parsedQ = parseInt(raw, 10);
                        if (!customMinTouchedRef.current && Number.isFinite(parsedQ) && parsedQ >= 5 && parsedQ <= 200) {
                          setCustomMinInput(String(getDefaultPracticeDurationMinutes(parsedQ)));
                        }
                      }}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] bg-white"
                      placeholder="e.g. 10 or 25"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Duration (Minutes):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={customMinInput}
                      onChange={(e) => {
                        customMinTouchedRef.current = true;
                        setCustomMinInput(e.target.value);
                      }}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] bg-white"
                      placeholder="e.g. 25"
                    />
                  </div>
                </div>

                {/* Quick Number Selector Chips */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] font-semibold text-slate-500">Quick values:</span>
                  {[5, 10, 25, 40, 60, 75, 100, 120, 150, 180, 200].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        customMinTouchedRef.current = false;
                        setCustomQInput(String(num));
                        setCustomMinInput(String(getDefaultPracticeDurationMinutes(num)));
                      }}
                      className="px-2 py-0.5 bg-white border border-slate-300 hover:border-[#047857] text-slate-700 hover:text-[#047857] text-[10px] font-bold rounded-md cursor-pointer transition-colors"
                    >
                      {num} Qs
                    </button>
                  ))}
                </div>

                {/* Marking Scheme Selector */}
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 block">
                    Scoring / Marking Scheme:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {MARKING_SCHEMES.map((scheme) => {
                      const active =
                        markingCorrect === scheme.correct &&
                        Math.abs(markingWrong - scheme.wrong) < 1e-6;
                      return (
                        <button
                          key={scheme.id}
                          type="button"
                          onClick={() => {
                            setMarkingCorrect(scheme.correct);
                            setMarkingWrong(scheme.wrong);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-indigo-50 border-[#1E1B4B] text-[#1E1B4B]'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                          }`}
                        >
                          {scheme.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleApplyCustomQuestions}
                  className="w-full py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Apply Custom Questions ({customQInput} Qs)
                </button>
              </div>

              {/* Helpful Guides & Exam Hub Links */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs text-slate-600">
                <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider block">
                  Related Practice Guides &amp; Exam Formats
                </span>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-[11px]">
                  <a
                    href="https://omrwallah.in/omr-practice"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                        e.preventDefault();
                        setShowExamSelectorModal(false);
                        onNavigate('omr-practice');
                      }
                    }}
                    className="text-[#1E1B4B] hover:underline font-semibold"
                  >
                    OMR Speed Practice Guide &rarr;
                  </a>
                  <span className="text-slate-300">•</span>
                  <a
                    href="https://omrwallah.in/online-omr-sheet"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                        e.preventDefault();
                        setShowExamSelectorModal(false);
                        onNavigate('online-omr-sheet');
                      }
                    }}
                    className="text-[#1E1B4B] hover:underline font-semibold"
                  >
                    Online OMR Simulator &rarr;
                  </a>
                  <span className="text-slate-300">•</span>
                  <a
                    href="https://omrwallah.in/omr-exams"
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                        e.preventDefault();
                        setShowExamSelectorModal(false);
                        onNavigate('omr-exams');
                      }
                    }}
                    className="text-[#1E1B4B] hover:underline font-semibold"
                  >
                    Competitive Exam Formats &rarr;
                  </a>
                </div>
              </div>

            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowExamSelectorModal(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {showShortcutsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Keyboard className="w-5 h-5 text-[#1E1B4B]" />
                <h3 className="font-extrabold text-base text-slate-900">Speed Exam Keyboard Controls</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              Use these shortcuts to simulate rapid exam bubbling without touching the mouse:
            </p>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-medium text-slate-700">Mark Bubble (A, B, C, D)</span>
                <div className="flex gap-1 font-mono font-bold text-slate-800">
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">A</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">B</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">C</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">D</kbd>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-medium text-slate-700">Alternative Options (1, 2, 3, 4)</span>
                <div className="flex gap-1 font-mono font-bold text-slate-800">
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">1</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">2</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">3</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">4</kbd>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-medium text-slate-700">Next / Previous Question</span>
                <div className="flex gap-1 font-mono font-bold text-slate-800">
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">↑</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">↓</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">←</kbd>
                  <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs">→</kbd>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="font-medium text-slate-700">Flag / Review Question</span>
                <kbd className="px-2 py-0.5 bg-white border border-slate-300 rounded shadow-2xs font-mono font-bold">R</kbd>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowShortcutsModal(false)}
              className="w-full mt-5 py-2.5 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              Got It, Continue Test
            </button>
          </div>
        </div>
      )}

      {/* Incomplete Submit Confirmation Modal (when unanswered questions remain) */}
      {showIncompleteSubmitConfirm && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="incomplete-submit-confirm-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="incomplete-submit-confirm-title"
                  className="font-extrabold text-base text-slate-900"
                >
                  {unattemptedCount} sawal bache hain. Pakka submit karein?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Aapne <strong>{attemptedCount}/{questionsCount}</strong> sawal bhare hain. Submit karne ke baad result dikh jayega.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowIncompleteSubmitConfirm(false)}
                className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Nahi
              </button>
              <button
                type="button"
                onClick={() => void finalizeSubmission('manual')}
                className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Haan, Submit Karein
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expired Incomplete Session Resume Modal (prevents silent auto-submit to 0 score) */}
      {pendingExpiredSession && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expired-resume-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="expired-resume-title"
                  className="font-extrabold text-base text-slate-900"
                >
                  Adhoori practice mili
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong>{pendingExpiredSession.examName}</strong> me aapke{' '}
                  <strong>
                    {Object.keys(pendingExpiredSession.markedAnswers).length}/{pendingExpiredSession.questionsCount}
                  </strong>{' '}
                  sawal save hain. Pichhli practice ka timer khatm ho chuka tha — humne use auto-submit nahi kiya.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={handleResumeExpiredSession}
                className="min-h-[44px] w-full px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Adhoori practice wahi se jaari rakhein
              </button>
              <button
                type="button"
                onClick={handleStartFreshFromExpired}
                className="min-h-[44px] w-full px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Nayi practice shuru karein
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zero-Answer Inline Submission Confirmation Modal */}
      {showZeroAnswerConfirm && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="zero-answer-confirm-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="zero-answer-confirm-title"
                  className="font-extrabold text-base text-slate-900"
                >
                  Submit with 0 Marked Answers?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  You have not darkened any OMR bubbles yet (0 of {questionsCount} answered). Submitting now will record a score of 0/{questionsCount * markingCorrect} and open your evaluation scorecard.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowZeroAnswerConfirm(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Continue Practicing
              </button>
              <button
                type="button"
                onClick={() => void finalizeSubmission('manual')}
                className="px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Submit Anyway (0 Answered)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Bubbles Confirmation Modal (Preserves Answer Key & Settings) */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-bubbles-confirm-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="clear-bubbles-confirm-title"
                  className="font-extrabold text-base text-slate-900"
                >
                  Clear All Marked Bubbles?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  This will erase your <strong>{attemptedCount}</strong> darkened bubble
                  {attemptedCount === 1 ? '' : 's'} and <strong>{reviewCount}</strong> review flag
                  {reviewCount === 1 ? '' : 's'}. Your configured Answer Key (
                  <strong>
                    {configuredKeyCount}/{questionsCount}
                  </strong>
                  ) and timer settings will be preserved.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmClearAllBubbles}
                className="px-4 py-2.5 min-h-[44px] bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Clear All Bubbles
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incomplete / Empty Answer Key Submit Modal (Timer keeps running — supports Evaluate Later!) */}
      {showMissingKeySubmitModal && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="missing-key-submit-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Key className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="missing-key-submit-title"
                  className="font-extrabold text-base text-slate-900"
                >
                  {configuredKeyCount === 0
                    ? 'Submit Without an Answer Key?'
                    : `Answer Key Incomplete (${configuredKeyCount}/${questionsCount})`}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {configuredKeyCount === 0
                    ? 'You can submit now to safely save all marked bubbles and enter the official answer key later on the scorecard, or enter the answer key before submitting.'
                    : `${questionsCount - configuredKeyCount} of ${questionsCount} answers are not set in your key. You can submit now and complete evaluation later, or fill in the remaining key answers first.`}
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMissingKeySubmitModal(false)}
                className="px-3.5 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Return to Test
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMissingKeySubmitModal(false);
                  setShowAnswerKeyModal(true);
                }}
                className="px-3.5 py-2.5 min-h-[44px] bg-indigo-50 hover:bg-indigo-100 text-[#1E1B4B] border border-indigo-200 font-bold text-xs rounded-xl cursor-pointer"
              >
                Enter Answer Key
              </button>
              <button
                type="button"
                onClick={() => void finalizeSubmission('manual', { allowEvaluateLater: true })}
                className="px-3.5 py-2.5 min-h-[44px] bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Submit &amp; Evaluate Later
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
      {/* Answer Key Modal configured with dynamic totalQuestions */}
      <AnswerKeyModal
        isOpen={showAnswerKeyModal}
        onClose={() => setShowAnswerKeyModal(false)}
        currentKey={customAnswerKey}
        onSaveKey={(newKey, totalQ, newOptionsCount) => {
          const nextOptionsCount = normalizeOptionsCount(newOptionsCount ?? optionsCount);
          const nextOptionLabels = getOptionLabelsForCount(nextOptionsCount);
          setCustomAnswerKey(newKey);
          setOptionsCount(nextOptionsCount);
          setMarkedAnswers((prev) => {
            const pruned: Record<number, string> = {};
            for (const qStr of Object.keys(prev)) {
              const q = Number(qStr);
              const ans = prev[q];
              if (ans && nextOptionLabels.includes(ans.trim().toUpperCase())) {
                pruned[q] = ans;
              }
            }
            return pruned;
          });
          if (
            typeof totalQ === 'number' &&
            Number.isFinite(totalQ) &&
            totalQ > 0 &&
            Math.round(totalQ) !== questionsCount
          ) {
            setQuestionsCount(Math.round(totalQ));
            setActivePresetId('custom');
            setExamName(`Custom Mock Test (${Math.round(totalQ)} Qs)`);
          }
          // Setup screen par draft hi sach hai: key save ke baad draft sync karo,
          // warna Start dabane par purana draft count key ko peeche chhod deta tha.
          if (mobileSetupOpen && typeof totalQ === 'number' && Number.isFinite(totalQ) && totalQ > 0) {
            const savedTotal = Math.round(totalQ);
            setMobileDraft((draft) => ({
              ...draft,
              presetId: savedTotal === questionsCount ? draft.presetId : 'custom',
              testName:
                !draft.testName.trim() || /^Custom Mock Test \(\d+ Qs\)$/i.test(draft.testName.trim())
                  ? `Custom Mock Test (${savedTotal} Qs)`
                  : draft.testName,
              questions: String(savedTotal),
              options: String(nextOptionsCount),
            }));
          }
          try {
            localStorage.setItem('omrwallah_custom_answer_key', JSON.stringify(newKey));
          } catch (e) {
            console.warn(e);
          }
        }}
        totalQuestions={
          mobileSetupOpen ? Number(mobileDraft.questions) || questionsCount : questionsCount
        }
        optionsList={
          mobileSetupOpen
            ? getOptionLabelsForCount(normalizeOptionsCount(Number(mobileDraft.options)))
            : activeOptionLabels
        }
        title={`Exam Answer Key (${
          mobileSetupOpen ? Number(mobileDraft.questions) || questionsCount : questionsCount
        } Questions)`}
        showToast={showToast}
      />
    </>
  );
};
