import { testPassPriceTextLabel } from '../../lib/testPassOffer';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  FileText,
  Grid,
  Info,
  Languages,
  Lock,
  Play,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  CBTPaletteStatus,
  CBTPaperQuestionSnapshot,
  CBTPaperRecord,
  PersistedCBTSession,
} from '../../types/cbt';
import { TestResult } from '../../types/omr';
import { UnifiedAttemptResult } from '../../types/pyq';
import {
  acquireAttemptSubmitLock,
  releaseAttemptSubmitLock,
} from '../../utils/practiceEngine';
import {
  clearActiveCBTSession,
  getCompletedCBTAttemptIds,
  getPublishedCBTPaperBySlug,
  loadActiveCBTSession,
  markCBTAttemptCompleted,
  saveActiveCBTSession,
  saveUnifiedCBTResult,
} from '../../services/cbtDataService';
import {
  fetchPublishedPaperDetailFromCacheOrServer,
  hydratePaperWithTestPassAuth,
  isPaperServerAuthorized,
  isPublicCatalogQuotaDegraded,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { getRequiredPassPlanClient, isPaperDetailUnlocked } from '../../utils/testPassAccess';
import { isAndroidApp } from '../../utils/appContext';
import {
  evaluateCBTAttempt,
  formatDurationSeconds,
  unifiedResultToTestResult,
} from '../../utils/unifiedScoringEngine';
import { trackEvent } from '../../utils/analytics';
import { PYQResultView } from '../pyq/PYQResultView';
import { useOptionalAuth } from '../../context/AuthContext';
import {
  findUnifiedResultById,
  resolveOwnerScope,
} from '../../services/studentWorkspaceService';
import {
  applyServerEvaluationToUnifiedResult,
  isCompetitiveServerOnlyPaper,
  isPaperEligibleForServerScoring,
  isSupabaseServerScoredPaper,
  requestServerSideScoring,
  requestStartServerAttempt,
} from '../../services/omrFirebaseService';
import { auth } from '../../lib/firebase';
import { isSupabaseActive } from '../../lib/supabase';

const POST_SUBMIT_RECOVERY_TTL_MS = 2 * 60 * 1000;

function getPostSubmitRecoveryKey(ownerScope: string, paperId: string): string {
  return `omrwallah_just_submitted_${ownerScope}_${paperId}`;
}

function writePostSubmitRecovery(ownerScope: string, paperId: string, attemptId: string): void {
  try {
    localStorage.setItem(`omrwallah_last_active_result_${ownerScope}`, attemptId);
  } catch {
    // ignore storage errors
  }
  try {
    sessionStorage.setItem(
      getPostSubmitRecoveryKey(ownerScope, paperId),
      JSON.stringify({ attemptId, at: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

function consumePostSubmitRecovery(ownerScope: string, paperId: string): string | null {
  try {
    const key = getPostSubmitRecoveryKey(ownerScope, paperId);
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const parsed = JSON.parse(raw) as { attemptId?: string; at?: number };
    if (
      parsed.attemptId &&
      typeof parsed.at === 'number' &&
      Date.now() - parsed.at <= POST_SUBMIT_RECOVERY_TTL_MS
    ) {
      return parsed.attemptId;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function clearPostSubmitRecovery(ownerScope: string, paperId: string): void {
  try {
    sessionStorage.removeItem(getPostSubmitRecoveryKey(ownerScope, paperId));
  } catch {
    // ignore storage errors
  }
}

interface CBTExamWorkspaceProps {
  examSlug: string;
  paperSlug: string;
  onNavigate: (route: string) => void;
  onRecordTestResult?: (result: TestResult) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  /** Optional Phase 4 override so Mock Tests, Daily Practice & Custom Tests reuse this exact CBT engine */
  overridePaper?: CBTPaperRecord | null;
  analyticsNamespace?: 'cbt' | 'mock';
  mockType?: string;
  backRoute?: string;
  libraryRoute?: string;
  libraryLabel?: string;
}

/**
 * Pure helper computing the exact Indian SSC/IBPS 5-state palette status for any question.
 * Exported so automated verification tests can assert every state transition cleanly.
 */
export function computeCBTPaletteStatus(params: {
  questionNo: number;
  answers: Record<number, string>;
  visitedQuestions: number[];
  markedForReview: number[];
}): CBTPaletteStatus {
  const { questionNo, answers, visitedQuestions, markedForReview } = params;
  const hasAnswer = Boolean(answers[questionNo] && answers[questionNo].trim().length > 0);
  const isMarked = markedForReview.includes(questionNo);
  const isVisited = visitedQuestions.includes(questionNo);

  if (hasAnswer && isMarked) return 'answered_and_marked';
  if (isMarked) return 'marked_for_review';
  if (hasAnswer) return 'answered';
  if (isVisited) return 'not_answered';
  return 'not_visited';
}

export function summarizeCBTPalette(
  totalQuestions: number,
  answers: Record<number, string>,
  visitedQuestions: number[],
  markedForReview: number[]
): Record<CBTPaletteStatus, number> {
  const counts: Record<CBTPaletteStatus, number> = {
    not_visited: 0,
    not_answered: 0,
    answered: 0,
    marked_for_review: 0,
    answered_and_marked: 0,
  };
  for (let q = 1; q <= totalQuestions; q++) {
    const st = computeCBTPaletteStatus({
      questionNo: q,
      answers,
      visitedQuestions,
      markedForReview,
    });
    counts[st]++;
  }
  return counts;
}

function getPaletteChipClass(status: CBTPaletteStatus, isCurrent: boolean): string {
  const ring = isCurrent ? 'ring-2 ring-offset-1 ring-slate-900' : '';
  switch (status) {
    case 'answered':
      return `bg-emerald-600 text-white border-emerald-700 ${ring}`;
    case 'not_answered':
      return `bg-rose-600 text-white border-rose-700 ${ring}`;
    case 'marked_for_review':
      return `bg-purple-600 text-white border-purple-700 ${ring}`;
    case 'answered_and_marked':
      return `bg-purple-700 text-white border-emerald-400 ${ring}`;
    case 'not_visited':
    default:
      return `bg-slate-100 text-slate-700 border-slate-300 ${ring}`;
  }
}

export const CBTExamWorkspace: React.FC<CBTExamWorkspaceProps> = ({
  examSlug,
  paperSlug,
  onNavigate,
  onRecordTestResult,
  showToast,
  overridePaper,
  analyticsNamespace = 'cbt',
  mockType,
  backRoute,
  libraryRoute,
  libraryLabel,
}) => {
  const authCtx = useOptionalAuth();
  const ownerScope = resolveOwnerScope(authCtx?.user?.uid);
  // Supabase mode me session useOptionalAuth se aata hai (Firebase
  // auth.currentUser wahan hamesha null hai); flag OFF par purana Firebase
  // gate bilkul same. authCtx.user.getIdToken() Supabase mode me Supabase
  // access token deta hai (AuthContext adapter).
  const workspaceUser = isSupabaseActive() ? authCtx?.user ?? null : auth.currentUser;
  const [cmsVersion, setCmsVersion] = useState<number>(0);
  const [isHydratingPaper, setIsHydratingPaper] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  const paper: CBTPaperRecord | null = useMemo(
    () => (overridePaper !== undefined ? overridePaper : getPublishedCBTPaperBySlug(examSlug, paperSlug)),
    [overridePaper, examSlug, paperSlug, cmsVersion]
  );

  const passAttemptKeyRef = useRef<string>('');
  const isMountedRef = useRef(true);
  const activeAttemptKeyRef = useRef('');
  const [authorizedForKey, setAuthorizedForKey] = useState<string>('');
  const [passCheckError, setPassCheckError] = useState<string | null>(null);
  const attemptKey = `${examSlug}:${paperSlug}:${retryNonce}${
    isSupabaseActive() ? `:${authCtx?.user?.uid || 'guest'}` : ''
  }`;
  activeAttemptKeyRef.current = attemptKey;
  const isSummaryOnly = Boolean(
    overridePaper === undefined &&
      paper &&
      (paper as unknown as { __catalogSummary?: boolean }).__catalogSummary === true
  );
  const isServerUnlocked = Boolean(
    (overridePaper === undefined &&
      paper &&
      isPaperServerAuthorized('cbt', examSlug, paperSlug)) ||
      (authorizedForKey && authorizedForKey === attemptKey)
  );
  const isUnlocked =
    overridePaper !== undefined ||
    isPaperDetailUnlocked(paper as unknown as Record<string, any>, isServerUnlocked);
  const isPassLocked = Boolean(overridePaper === undefined && paper && !isUnlocked);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (overridePaper !== undefined || !examSlug || !paperSlug) return;
    if (paper && isUnlocked && !isSummaryOnly) return;
    if (isPassLocked) {
      if (passAttemptKeyRef.current === attemptKey) return;
      passAttemptKeyRef.current = attemptKey;
      setPassCheckError(null);
      setIsHydratingPaper(true);
      let settled = false;
      const isCurrent = () =>
        !settled && isMountedRef.current && activeAttemptKeyRef.current === attemptKey;
      const timeoutId = window.setTimeout(() => {
        if (!isCurrent()) return;
        settled = true;
        setPassCheckError('Test Pass verification timed out. Kripya dobara koshish karein.');
        setIsHydratingPaper(false);
      }, 12_000);
      hydratePaperWithTestPassAuth('cbt', examSlug, paperSlug)
        .then((res) => {
          if (!isCurrent()) return;
          if (res.ok) {
            setAuthorizedForKey(attemptKey);
          } else if (
            res.code === 'TEST_PASS_UNAVAILABLE' ||
            res.code === 'NETWORK_ERROR' ||
            res.code === 'TIMEOUT'
          ) {
            setPassCheckError(res.userMessage || 'Test Pass verification service is currently unavailable.');
          }
        })
        .catch(() => {
          if (isCurrent()) {
            setPassCheckError('Test Pass verification service is currently unavailable.');
          }
        })
        .finally(() => {
          window.clearTimeout(timeoutId);
          if (isCurrent()) {
            settled = true;
            setIsHydratingPaper(false);
          }
        });
      return;
    }
    setIsHydratingPaper(true);
    let settled = false;
    const isCurrent = () =>
      !settled && isMountedRef.current && activeAttemptKeyRef.current === attemptKey;
    const timeoutId = window.setTimeout(() => {
      if (!isCurrent()) return;
      settled = true;
      setPassCheckError('Paper load timed out. Kripya dobara koshish karein.');
      setIsHydratingPaper(false);
    }, 12_000);
    fetchPublishedPaperDetailFromCacheOrServer('cbt', examSlug, paperSlug)
      .then((ok) => {
        if (!ok && isCurrent() && passAttemptKeyRef.current !== attemptKey) {
          passAttemptKeyRef.current = attemptKey;
          return hydratePaperWithTestPassAuth('cbt', examSlug, paperSlug)
            .then((res) => {
              if (!isCurrent()) return;
              if (res.ok) {
                setAuthorizedForKey(attemptKey);
              } else if (
                res.code === 'TEST_PASS_UNAVAILABLE' ||
                res.code === 'NETWORK_ERROR' ||
                res.code === 'TIMEOUT'
              ) {
                setPassCheckError(res.userMessage || 'Test Pass verification service is currently unavailable.');
              }
            })
            .catch(() => {
              if (isCurrent()) {
                setPassCheckError('Test Pass verification service is currently unavailable.');
              }
            });
        }
        return null;
      })
      .catch(() => false)
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (isCurrent()) {
          settled = true;
          setIsHydratingPaper(false);
        }
      });
  }, [overridePaper, examSlug, paperSlug, isSummaryOnly, isUnlocked, isPassLocked, attemptKey, retryNonce, Boolean(paper)]);

  // Stage: resume_prompt | instructions | active | result
  const [stage, setStage] = useState<'resume_prompt' | 'instructions' | 'active' | 'result'>(
    'instructions'
  );
  const [pendingResumeSession, setPendingResumeSession] = useState<PersistedCBTSession | null>(null);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  // Active exam state
  const [session, setSession] = useState<PersistedCBTSession | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [finalResult, setFinalResult] = useState<UnifiedAttemptResult | null>(null);

  // Synchronous duplicate-submit lock
  const isSubmittingRef = useRef(false);

  // Keep latest parent callbacks in refs so parent re-renders triggered by
  // onRecordTestResult / showToast NEVER recreate finalizeAttempt or re-run
  // the mount/paper-change initialization effect (which would reset stage to 'instructions').
  const onRecordTestResultRef = useRef(onRecordTestResult);
  const showToastRef = useRef(showToast);
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onRecordTestResultRef.current = onRecordTestResult;
    showToastRef.current = showToast;
    onNavigateRef.current = onNavigate;
  }, [onRecordTestResult, showToast, onNavigate]);

  const finalizeAttempt = useCallback(
    (activeSession: PersistedCBTSession, reason: 'manual' | 'timeout') => {
      if (!paper) return;
      if (isSubmittingRef.current) return;
      if (getCompletedCBTAttemptIds(ownerScope).includes(activeSession.attemptId)) return;
      const lockOwner = `cbt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (!acquireAttemptSubmitLock(activeSession.attemptId, lockOwner)) {
        showToastRef.current?.('This exam attempt is already being submitted in another tab.', 'info');
        return;
      }
      isSubmittingRef.current = true;

      const elapsedSeconds = Math.max(
        1,
        Math.min(
          activeSession.durationSeconds,
          Math.round((Date.now() - activeSession.startedAt) / 1000)
        )
      );

      const evaluated = evaluateCBTAttempt({
        attemptId: activeSession.attemptId,
        paper,
        answers: activeSession.answers,
        timeTakenSeconds: elapsedSeconds,
        submissionReason: reason,
        paperVersion: activeSession.paperVersion,
      });

      const stringAnswers: Record<string, string> = {};
      for (const [qKey, val] of Object.entries(activeSession.answers || {})) {
        if (val) stringAnswers[String(qKey)] = String(val);
      }

      const persistAndFinish = (finalAttempt: UnifiedAttemptResult) => {
        saveUnifiedCBTResult(finalAttempt, ownerScope);
        if (ownerScope !== 'guest') {
          clearActiveCBTSession(paper.id, 'guest');
        }
        releaseAttemptSubmitLock(activeSession.attemptId, lockOwner);
        writePostSubmitRecovery(ownerScope, paper.id, finalAttempt.attemptId);

        if (onRecordTestResultRef.current) {
          onRecordTestResultRef.current(unifiedResultToTestResult(finalAttempt));
        }

        if (analyticsNamespace === 'mock') {
          trackEvent('mock_completed', {
            attempt_id: finalAttempt.attemptId,
            exam_slug: paper.examSlug,
            paper_id: paper.id,
            paper_type: paper.paperType,
            mock_type: mockType || 'full_length',
            score_pct: Math.round(finalAttempt.percentage),
            question_count: finalAttempt.totalQuestions,
            duration_seconds: elapsedSeconds,
            reason: reason === 'timeout' ? 'timeout' : 'manual',
          });
        } else {
          trackEvent('cbt_completed', {
            attempt_id: finalAttempt.attemptId,
            exam_slug: paper.examSlug,
            paper_id: paper.id,
            paper_type: paper.paperType,
            score_pct: Math.round(finalAttempt.percentage),
            reason: reason === 'timeout' ? 'timeout' : 'manual',
          });
        }

        setShowSubmitModal(false);
        setMobilePaletteOpen(false);
        setFinalResult(finalAttempt);
        setStage('result');

        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }

        if (showToastRef.current) {
          showToastRef.current(
            reason === 'timeout'
              ? `Time expired — your ${analyticsNamespace === 'mock' ? 'mock test' : 'CBT'} attempt was auto-submitted.`
              : finalAttempt.verifiedByServer
              ? `${analyticsNamespace === 'mock' ? 'Mock test' : 'CBT exam'} submitted with server-verified scoring.`
              : `${analyticsNamespace === 'mock' ? 'Mock test' : 'CBT exam'} submitted and scored.`,
            'success'
          );
        }

        // Navigate directly to the persisted scorecard URL so even a page reload or
        // Vite dev-server reconnect lands on the newly generated scorecard instead of instructions.
        onNavigateRef.current(`results?attempt=${encodeURIComponent(finalAttempt.attemptId)}`);
      };

      // Supabase mode me har published paper server-scored primary hai
      // (answer key client par hai hi nahi); flag OFF par
      // isSupabaseServerScoredPaper hamesha false = purana flow.
      const isLockedCompetitive =
        isCompetitiveServerOnlyPaper(paper) || isSupabaseServerScoredPaper(paper);
      const canRequestServerScoring =
        isPaperEligibleForServerScoring(paper) && Boolean(workspaceUser);

      if (isLockedCompetitive) {
        if (!workspaceUser) {
          releaseAttemptSubmitLock(activeSession.attemptId, lockOwner);
          isSubmittingRef.current = false;
          showToastRef.current?.(
            'Please sign in to submit this competitive exam for server-verified scoring.',
            'error'
          );
          return;
        }
        // Locked competitive exam: await authoritative server-side evaluation (never fake verifiedByServer)
        void (async () => {
          try {
            const idToken = await workspaceUser?.getIdToken();
            const serverRes = idToken
              ? await requestServerSideScoring(idToken, {
                  paperId: paper.id,
                  attemptId: activeSession.attemptId,
                  answers: stringAnswers,
                  timeTakenSeconds: elapsedSeconds,
                })
              : null;
            const merged = applyServerEvaluationToUnifiedResult(
              evaluated,
              serverRes
            );
            if (!merged.verifiedByServer) {
              showToastRef.current?.(
                serverRes?.error ||
                  'Server-verified scoring is temporarily unavailable. Your answers were recorded as an unverified practice copy.',
                'info'
              );
              persistAndFinish({
                ...evaluated,
                correct: 0,
                incorrect: 0,
                unattempted: 0,
                dropped: 0,
                notEvaluated: evaluated.totalQuestions,
                evaluatedQuestionsCount: 0,
                answerKeyStatus: 'missing',
                positiveMarks: 0,
                negativeMarks: 0,
                bonusMarks: 0,
                finalScore: 0,
                maximumMarks: 0,
                percentage: 0,
                accuracy: 0,
                sectionPerformance: [],
                subjectPerformance: [],
                questionReviews: evaluated.questionReviews,
                verifiedByServer: false,
                serverEvaluationId: undefined,
                scoringSource: 'client_practice',
              });
              return;
            }
            persistAndFinish(merged);
          } catch {
            persistAndFinish({
              ...evaluated,
              correct: 0,
              incorrect: 0,
              unattempted: 0,
              dropped: 0,
              notEvaluated: evaluated.totalQuestions,
              evaluatedQuestionsCount: 0,
              answerKeyStatus: 'missing',
              positiveMarks: 0,
              negativeMarks: 0,
              bonusMarks: 0,
              finalScore: 0,
              maximumMarks: 0,
              percentage: 0,
              accuracy: 0,
              sectionPerformance: [],
              subjectPerformance: [],
              questionReviews: evaluated.questionReviews,
              verifiedByServer: false,
              serverEvaluationId: undefined,
              scoringSource: 'client_practice',
            });
          }
        })();
        return;
      }

      // Free practice (guest or signed-in): instant client scorecard (explicitly verifiedByServer: false)
      persistAndFinish(evaluated);

      // For signed-in users on eligible published papers, opportunistically verify on server in background
      if (canRequestServerScoring && workspaceUser) {
        void (async () => {
          try {
            const idToken = await workspaceUser?.getIdToken();
            if (!idToken) return;
            const serverRes = await requestServerSideScoring(idToken, {
              paperId: paper.id,
              attemptId: activeSession.attemptId,
              answers: stringAnswers,
              timeTakenSeconds: elapsedSeconds,
            });
            if (serverRes.ok && serverRes.verifiedByServer === true && serverRes.evaluationId) {
              const verified = applyServerEvaluationToUnifiedResult(evaluated, serverRes);
              saveUnifiedCBTResult(verified, ownerScope);
              setFinalResult(verified);
              if (onRecordTestResultRef.current) {
                onRecordTestResultRef.current(unifiedResultToTestResult(verified));
              }
            }
          } catch {
            // Keep verifiedByServer: false client practice result intact
          }
        })();
      }
    },
    [paper, analyticsNamespace, mockType, ownerScope, workspaceUser]
  );

  const finalizeAttemptRef = useRef(finalizeAttempt);
  useEffect(() => {
    finalizeAttemptRef.current = finalizeAttempt;
  }, [finalizeAttempt]);

  // Check for existing in-progress session ONLY when switching papers or accounts
  useEffect(() => {
    if (!paper) return;
    if (authCtx?.loading) return;

    // If a dev-server reconnect/reload interrupted the transition immediately after
    // Confirm Final Submit, redirect straight to the newly saved scorecard.
    const justSubmittedAttemptId = consumePostSubmitRecovery(ownerScope, paper.id);
    if (justSubmittedAttemptId && findUnifiedResultById(justSubmittedAttemptId, ownerScope)) {
      onNavigateRef.current(`results?attempt=${encodeURIComponent(justSubmittedAttemptId)}`);
      return;
    }

    isSubmittingRef.current = false;
    setFinalResult(null);
    setDeclarationAccepted(false);
    const saved = loadActiveCBTSession(paper.id, ownerScope);
    if (saved) {
      const secsLeft = Math.floor((saved.deadlineAt - Date.now()) / 1000);
      if (secsLeft <= 0) {
        // Stale expired session from a previous visit -> clear cleanly before starting
        // without triggering a false timeout auto-submit toast on the instructions screen.
        // Genuine in-test expiry is still handled by the live countdown timer below.
        markCBTAttemptCompleted(saved.attemptId, ownerScope);
        clearActiveCBTSession(paper.id, ownerScope);
        setPendingResumeSession(null);
        setStage('instructions');
      } else {
        setPendingResumeSession(saved);
        setStage('resume_prompt');
      }
    } else {
      setPendingResumeSession(null);
      setStage('instructions');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper?.id, ownerScope, authCtx?.loading]);

  // Wall-clock countdown timer (preserved across page refresh via deadlineAt)
  useEffect(() => {
    if (stage !== 'active' || !session) return;

    const tick = () => {
      const examEndsAt = session.startedAt + session.durationSeconds * 1000;
      const secsLeft = Math.max(
        0,
        Math.ceil((Math.min(session.deadlineAt, examEndsAt) - Date.now()) / 1000)
      );
      setRemainingSeconds(secsLeft);
      if (secsLeft <= 0) {
        finalizeAttemptRef.current(session, 'timeout');
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [stage, session]);

  // Persist session on every update
  const updateSession = useCallback(
    (updater: (prev: PersistedCBTSession) => PersistedCBTSession) => {
      setSession((prev) => {
        if (!prev) return prev;
        const next = { ...updater(prev), updatedAt: Date.now() };
        saveActiveCBTSession(next, ownerScope);
        return next;
      });
    },
    [ownerScope]
  );

  const launchSessionWithId = (attemptId: string, startedAtMs: number, deadlineAtMs: number) => {
    if (!paper) return;
    const durationSeconds = Math.max(60, paper.durationMinutes * 60);
    const fresh: PersistedCBTSession = {
      attemptId,
      paperId: paper.id,
      paperVersion: paper.publishedVersionNumber || paper.currentVersion || 1,
      status: 'in_progress',
      startedAt: startedAtMs,
      deadlineAt: deadlineAtMs,
      durationSeconds,
      answers: {},
      visitedQuestions: [1],
      markedForReview: [],
      currentQuestion: 1,
      language: paper.language === 'Hindi' ? 'Hindi' : 'English',
      updatedAt: startedAtMs,
    };
    saveActiveCBTSession(fresh, ownerScope);
    setSession(fresh);
    setRemainingSeconds(durationSeconds);
    setStage('active');

    if (analyticsNamespace === 'mock') {
      trackEvent('mock_started', {
        exam_slug: paper.examSlug,
        paper_id: paper.id,
        paper_type: paper.paperType,
        mock_type: mockType || 'full_length',
        question_count: paper.totalQuestions,
        resumed: 'false',
      });
    } else {
      trackEvent('cbt_started', {
        exam_slug: paper.examSlug,
        paper_id: paper.id,
        paper_type: paper.paperType,
        resumed: 'false',
      });
    }
  };

  const startFreshAttempt = () => {
    if (!paper) return;
    isSubmittingRef.current = false;
    clearPostSubmitRecovery(ownerScope, paper.id);
    clearActiveCBTSession(paper.id, ownerScope);
    if (ownerScope !== 'guest') {
      clearActiveCBTSession(paper.id, 'guest');
    }

    if (isCompetitiveServerOnlyPaper(paper) || isSupabaseServerScoredPaper(paper)) {
      if (!workspaceUser) {
        showToastRef.current?.(
          'Please sign in to start this competitive exam with server-authorized scoring.',
          'error'
        );
        return;
      }
      // Supabase mode me questions RPC se hydrated hone chahiye; khaali
      // questions par session launch karna blank exam dega, isliye roko.
      if (isSupabaseServerScoredPaper(paper) && !(paper.questions && paper.questions.length > 0)) {
        showToastRef.current?.(
          'Is paper ke questions abhi uplabdh nahi hain. Kripya dobara koshish karein.',
          'error'
        );
        return;
      }
      void (async () => {
        try {
          const idToken = await workspaceUser?.getIdToken();
          if (!idToken) {
            showToastRef.current?.('Authentication required to start this competitive exam.', 'error');
            return;
          }
          const startRes = await requestStartServerAttempt(idToken, {
            paperId: paper.id,
            mode: analyticsNamespace === 'mock' ? 'mock' : 'cbt',
          });
          if (!startRes.ok || !startRes.attemptId) {
            showToastRef.current?.(
              startRes.error || 'Could not authorize a new competitive exam attempt.',
              'error'
            );
            return;
          }
          const startedAtMs = startRes.startedAt ? Date.parse(startRes.startedAt) : Date.now();
          const deadlineAtMs = startRes.deadlineAt
            ? Date.parse(startRes.deadlineAt)
            : startedAtMs + Math.max(60, paper.durationMinutes * 60) * 1000;
          launchSessionWithId(startRes.attemptId, startedAtMs, deadlineAtMs);
        } catch {
          showToastRef.current?.('Failed to start server-authorized exam attempt.', 'error');
        }
      })();
      return;
    }

    const now = Date.now();
    const durationSeconds = Math.max(60, paper.durationMinutes * 60);
    launchSessionWithId(
      `cbt_${paper.id}_${now}_${Math.random().toString(36).slice(2, 6)}`,
      now,
      now + durationSeconds * 1000
    );
  };

  const resumeSavedAttempt = () => {
    if (!paper || !pendingResumeSession) return;
    if (isSupabaseServerScoredPaper(paper) && !(paper.questions && paper.questions.length > 0)) {
      showToastRef.current?.(
        'Is paper ke questions abhi uplabdh nahi hain. Kripya dobara koshish karein.',
        'error'
      );
      return;
    }
    isSubmittingRef.current = false;
    const secsLeft = Math.max(0, Math.ceil((pendingResumeSession.deadlineAt - Date.now()) / 1000));
    if (secsLeft <= 0) {
      finalizeAttempt(pendingResumeSession, 'timeout');
      return;
    }
    setSession(pendingResumeSession);
    setRemainingSeconds(secsLeft);
    setPendingResumeSession(null);
    setStage('active');

    if (analyticsNamespace === 'mock') {
      trackEvent('mock_started', {
        exam_slug: paper.examSlug,
        paper_id: paper.id,
        paper_type: paper.paperType,
        mock_type: mockType || 'full_length',
        question_count: paper.totalQuestions,
        resumed: 'true',
      });
    } else {
      trackEvent('cbt_started', {
        exam_slug: paper.examSlug,
        paper_id: paper.id,
        paper_type: paper.paperType,
        resumed: 'true',
      });
    }
  };

  const handleRetry = () => {
    if (paper) {
      clearPostSubmitRecovery(ownerScope, paper.id);
    }
    setFinalResult(null);
    setDeclarationAccepted(false);
    isSubmittingRef.current = false;
    setStage('instructions');
  };

  const resolvedBackRoute = backRoute || (paper ? `cbt/${paper.examSlug}/${paper.slug}` : 'cbt');
  const resolvedLibraryRoute = libraryRoute || (analyticsNamespace === 'mock' ? 'mock-tests' : 'cbt');
  const resolvedLibraryLabel =
    libraryLabel || (analyticsNamespace === 'mock' ? 'Browse Mock Tests' : 'Browse CBT Library');

  if (!paper) {
    if (isHydratingPaper) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full ow-card p-8 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
            <h1 className="text-lg font-extrabold text-slate-900">Loading Exam...</h1>
            <p className="text-sm text-slate-600">Fetching exam snapshot from cache.</p>
          </div>
        </div>
      );
    }

    const quotaDegraded = isPublicCatalogQuotaDegraded();

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full ow-card p-8 text-center space-y-4">
          {quotaDegraded && <AlertTriangle className="w-9 h-9 text-amber-600 mx-auto" />}
          <h1 className="text-xl font-extrabold text-slate-900">
            {quotaDegraded
              ? 'Temporarily Busy — Daily Limit Reached'
              : analyticsNamespace === 'mock'
                ? 'Mock Test Not Found'
                : 'CBT Paper Not Found'}
          </h1>
          <p className="text-sm text-slate-600">
            {quotaDegraded
              ? 'Database abhi temporary cooldown par hai. Aapke cached papers aur offline/local practice kaam karte rahenge. Kripya thodi der baad dubara koshish karein.'
              : analyticsNamespace === 'mock'
                ? 'This mock test is not currently published or available. Return to the Mock Test Library to pick an available test.'
                : 'This CBT exam is not currently published. Return to the CBT Library to choose an available test.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {quotaDegraded && overridePaper === undefined && (
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="ow-btn-primary px-5 py-2.5 text-sm"
              >
                Try Again
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(resolvedLibraryRoute)}
              className={`px-5 py-2.5 text-sm ${quotaDegraded && overridePaper === undefined ? 'ow-btn-secondary' : 'ow-btn-primary'}`}
            >
              <ArrowLeft size={15} /> {resolvedLibraryLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (overridePaper === undefined && paper && isPassLocked) {
    if (isHydratingPaper) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full ow-card p-8 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
            <h1 className="text-lg font-extrabold text-slate-900">Checking Test Pass Access...</h1>
            <p className="text-sm text-slate-600">Verifying your active Test Pass with the server.</p>
          </div>
        </div>
      );
    }
    const rawReqPlan = (paper as unknown as { requiredPassPlan?: 'teaching' | 'all-govt' }).requiredPassPlan;
    const reqPlanId =
      rawReqPlan === 'teaching' || rawReqPlan === 'all-govt'
        ? rawReqPlan
        : getRequiredPassPlanClient(paper);
    const reqPlan =
      reqPlanId === 'teaching'
        ? `Teaching Pass (${testPassPriceTextLabel('teaching')} / 6 months)`
        : `All Govt Exam Pass (${testPassPriceTextLabel('all-govt')} / 6 months)`;
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full ow-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-amber-700" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Test Pass Required</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong>{paper.title}</strong> ke liye <strong>{reqPlan}</strong> zaroori hai. Har exam ka 1 paper free demo hai — free registration ke baad, bina payment practice karein.
          </p>
          {passCheckError && (
            <p className="text-xs text-rose-700 font-medium">{passCheckError}</p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('test-pass')}
              disabled={isAndroidApp()}
              className="ow-btn-primary px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-70"
            >
              <Lock className="w-4 h-4" />
              {isAndroidApp() ? 'App me uplabdh nahi hai' : 'Unlock with Test Pass'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate(resolvedLibraryRoute)}
              className="ow-btn-secondary px-5 py-2.5 text-sm"
            >
              <ArrowLeft size={15} /> {resolvedLibraryLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // RESULT VIEW
  if (stage === 'result' && finalResult) {
    return (
      <PYQResultView
        result={finalResult}
        onRetry={handleRetry}
        onNavigate={onNavigate}
        libraryRoute={resolvedLibraryRoute}
        libraryLabel={resolvedLibraryLabel}
      />
    );
  }

  // RESUME PROMPT
  if (stage === 'resume_prompt' && pendingResumeSession) {
    const answeredCount = Object.values(pendingResumeSession.answers).filter(Boolean).length;
    const secsLeft = Math.max(
      0,
      Math.ceil((pendingResumeSession.deadlineAt - Date.now()) / 1000)
    );
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-lg w-full ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <RotateCcw size={22} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                Resume Your Incomplete CBT Exam?
              </h1>
              <p className="text-xs text-slate-500">{paper.title}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Saved Answers</div>
              <div className="text-xl font-extrabold text-slate-900">
                {answeredCount} / {paper.totalQuestions}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Remaining Time</div>
              <div className="text-xl font-extrabold text-[#1E1B4B] font-mono">
                {formatDurationSeconds(secsLeft)}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600">
            Your answers, visited questions, review flags, and original wall-clock timer deadline
            were preserved automatically.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={resumeSavedAttempt}
              className="flex-1 ow-btn-primary px-4 py-3 text-sm"
            >
              <Play size={15} /> Resume Saved Attempt
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingResumeSession?.attemptId) {
                  markCBTAttemptCompleted(pendingResumeSession.attemptId, ownerScope);
                }
                clearActiveCBTSession(paper.id, ownerScope);
                if (ownerScope !== 'guest') {
                  clearActiveCBTSession(paper.id, 'guest');
                }
                setPendingResumeSession(null);
                setStage('instructions');
              }}
              className="ow-btn-secondary px-4 py-3 text-sm"
            >
              Start Fresh
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Supabase mode: questions hydrate hone tak instructions/start mat dikhao
  // (khaali questions par start blank exam dega). Flag OFF par skip.
  if (
    isSupabaseActive() &&
    overridePaper === undefined &&
    paper &&
    isSummaryOnly &&
    stage === 'instructions'
  ) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full ow-card p-8 text-center space-y-4">
          {isHydratingPaper ? (
            <>
              <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
              <h1 className="text-lg font-extrabold text-slate-900">Loading Exam...</h1>
              <p className="text-sm text-slate-600">Questions load ho rahe hain.</p>
            </>
          ) : (
            <>
              <h1 className="text-lg font-extrabold text-slate-900">Paper Load Nahi Hua</h1>
              <p className="text-sm text-slate-600">
                {passCheckError || 'Questions load nahi ho paaye. Kripya dobara koshish karein.'}
              </p>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="ow-btn-primary px-5 py-2.5 text-sm"
              >
                Try Again
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // PRE-TEST INSTRUCTIONS & DECLARATION SCREEN (Authentic Indian CBT)
  if (stage === 'instructions') {
    const isDemo = paper.isDemonstration || paper.paperType === 'demonstration';
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        {/* Top CBT Exam Header */}
        <header className="bg-[#1E1B4B] text-white px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-indigo-200 font-bold">
              OMRWallah CBT Exam Interface • {paper.examName}
            </div>
            <h1 className="text-sm sm:text-base font-extrabold truncate">{paper.title}</h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(resolvedBackRoute)}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
          >
            <ArrowLeft size={14} /> Exit
          </button>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 sm:py-8 space-y-5">
          {isDemo && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Demonstration / Sample — Not an Official PYQ:</strong> This is an original{' '}
                {paper.totalQuestions}-question SSC-style bilingual demonstration CBT created for
                practice and platform testing.
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-6 shadow-xs">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                General Instructions — Please Read Carefully
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Duration: <strong>{paper.durationMinutes} Minutes</strong> • Total Questions:{' '}
                <strong>{paper.totalQuestions}</strong> • Maximum Marks:{' '}
                <strong>{paper.totalMarks}</strong> • Default Marking:{' '}
                <strong>
                  +{paper.marksPerCorrect} /{' '}
                  {Math.abs(paper.negativeMarks) !== 0 ? `-${Math.abs(paper.negativeMarks)}` : '0'}
                </strong>
              </p>
            </div>

            {/* Section Summary Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-2.5 px-4">Section</th>
                    <th className="py-2.5 px-3">Questions</th>
                    <th className="py-2.5 px-4 text-right">Marking</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(!Array.isArray(paper.sections) || paper.sections.length === 0) && (
                    <tr>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">All Questions</td>
                      <td className="py-2.5 px-3 text-slate-700">
                        Q1–Q{paper.totalQuestions} ({paper.totalQuestions} Qs)
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        +{paper.marksPerCorrect} /{' '}
                        {Math.abs(paper.negativeMarks) !== 0 ? `-${Math.abs(paper.negativeMarks)}` : '0'}
                      </td>
                    </tr>
                  )}
                  {(Array.isArray(paper.sections) ? paper.sections : []).map((sec) => {
                    const secCount = Math.max(0, sec.endQ - sec.startQ + 1);
                    return (
                    <tr key={sec.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{sec.name}</td>
                      <td className="py-2.5 px-3 text-slate-700">
                        Q{sec.startQ}–Q{sec.endQ} ({secCount} {secCount === 1 ? 'Q' : 'Qs'})
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        +{sec.marksPerCorrect} /{' '}
                        {Math.abs(sec.negativeMarks) !== 0 ? `-${Math.abs(sec.negativeMarks)}` : '0'}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 5-State Palette Legend */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                Question Palette Color Symbols (5 States)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-md bg-slate-100 border border-slate-300 text-slate-700 font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    <strong>Not Visited:</strong> You have not visited the question yet.
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-md bg-rose-600 text-white font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    <strong>Not Answered:</strong> You visited the question without saving an answer.
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-md bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    <strong>Answered:</strong> You have answered the question.
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-md bg-purple-600 text-white font-bold flex items-center justify-center shrink-0">
                    4
                  </span>
                  <span>
                    <strong>Marked for Review:</strong> Flagged for review without an answer.
                  </span>
                </div>
                <div className="flex items-center gap-2.5 sm:col-span-2">
                  <span className="relative w-7 h-7 rounded-md bg-purple-700 text-white font-bold flex items-center justify-center shrink-0">
                    5
                    <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[9px]">
                      ✓
                    </span>
                  </span>
                  <span>
                    <strong>Answered &amp; Marked for Review:</strong> Answered and flagged for
                    review (WILL be evaluated upon submission).
                  </span>
                </div>
              </div>
            </div>

            {/* Instructions Bullets */}
            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-slate-900">Important Rules</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700">
                {(Array.isArray(paper.instructions) ? paper.instructions : []).map((ins, i) => (
                  <li key={i}>{ins}</li>
                ))}
                <li>
                  The countdown timer runs continuously in real wall-clock time. If you refresh or
                  reopen, your remaining time and saved responses resume automatically.
                </li>
                <li>
                  When the countdown reaches 00:00, your exam will be submitted automatically.
                </li>
              </ul>
            </div>

            {/* Required Declaration Checkbox */}
            <div className="border-t border-slate-200 pt-4 space-y-4">
              <label className="flex items-start gap-3 cursor-pointer p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="checkbox"
                  checked={declarationAccepted}
                  onChange={(e) => setDeclarationAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#1E1B4B] shrink-0"
                />
                <span className="text-xs sm:text-sm font-medium text-slate-800">
                  I have read and understood all instructions, marking rules, and question palette
                  indicators. I am ready to begin this CBT examination.
                </span>
              </label>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(resolvedBackRoute)}
                  className="ow-btn-secondary px-4 py-2.5 text-sm"
                >
                  {analyticsNamespace === 'mock' ? 'Back to Mock Details' : 'Back to Paper Details'}
                </button>
                <button
                  type="button"
                  disabled={!declarationAccepted}
                  onClick={startFreshAttempt}
                  className="ow-btn-primary px-6 py-3 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Play size={16} /> I am ready to begin
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ACTIVE CBT EXAM INTERFACE (Full-screen 100dvh, zero horizontal overflow 320-1440px)
  if (!session) return null;

  const safeQuestions = Array.isArray(paper.questions) ? paper.questions : [];
  const safeSections = Array.isArray(paper.sections) ? paper.sections : [];
  const safeInstructions = Array.isArray(paper.instructions) ? paper.instructions : [];
  const currentQNo = session.currentQuestion;
  const currentQuestion: CBTPaperQuestionSnapshot | undefined =
    safeQuestions.find((q) => q.questionNo === currentQNo) || safeQuestions[0];

  if (!currentQuestion) return null;

  const currentSection =
    safeSections.find((s) => currentQNo >= s.startQ && currentQNo <= s.endQ) ||
    safeSections[0];

  const hasHindiText = Boolean(currentQuestion.questionHi && currentQuestion.questionHi.trim());
  const hasEnglishText = Boolean(currentQuestion.questionEn && currentQuestion.questionEn.trim());
  // Dono-tarfa fallback: jo language select hai uska text na ho to dusri
  // language dikhao — blank question kabhi nahi (Hindi-medium sections me
  // English translation import me nahi hota).
  const displayLang: 'English' | 'Hindi' =
    session.language === 'Hindi'
      ? hasHindiText
        ? 'Hindi'
        : 'English'
      : hasEnglishText
        ? 'English'
        : hasHindiText
          ? 'Hindi'
          : 'English';
  // Selected language ka text is question me na ho to saaf notice
  // (2026-12-30 fix): pehle button displayLang highlight karta tha, isliye
  // English select karne par Hindi wapas select dikhta tha. Ab selected
  // state session.language se dikhta hai aur fallback par notice aata hai.
  const languageFallbackNotice =
    displayLang !== session.language
      ? session.language === 'English'
        ? 'English version is question ke liye uplabdh nahi hai — Hindi text dikhaya ja raha hai.'
        : 'Hindi version is question ke liye uplabdh nahi hai — English text dikhaya ja raha hai.'
      : !hasEnglishText && !hasHindiText
        ? 'Is question ka text uplabdh nahi hai — options dekh kar jawab chunein.'
        : null;

  const currentAnswerRaw = session.answers[currentQNo] || '';
  const selectedTokens = currentAnswerRaw
    ? currentAnswerRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const safeVisited = Array.isArray(session.visitedQuestions) ? session.visitedQuestions : [];
  const safeMarked = Array.isArray(session.markedForReview) ? session.markedForReview : [];
  const paletteSummary = summarizeCBTPalette(
    safeQuestions.length,
    session.answers,
    safeVisited,
    safeMarked
  );

  const jumpToQuestion = (qNo: number) => {
    const clamped = Math.max(1, Math.min(Math.max(1, safeQuestions.length), qNo));
    updateSession((prev) => {
      const prevVisited = Array.isArray(prev.visitedQuestions) ? prev.visitedQuestions : [];
      return {
        ...prev,
        currentQuestion: clamped,
        visitedQuestions: prevVisited.includes(clamped)
          ? prevVisited
          : [...prevVisited, clamped],
      };
    });
  };

  const handleSelectOption = (label: string) => {
    updateSession((prev) => {
      const prevVisited = Array.isArray(prev.visitedQuestions) ? prev.visitedQuestions : [];
      const visited = prevVisited.includes(currentQNo)
        ? prevVisited
        : [...prevVisited, currentQNo];

      let nextVal = label;
      if (currentQuestion.questionType === 'multiple_correct') {
        const cur = (prev.answers[currentQNo] || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const exists = cur.includes(label);
        const updated = exists ? cur.filter((x) => x !== label) : [...cur, label].sort();
        nextVal = updated.join(',');
      }

      const nextAnswers = { ...prev.answers };
      if (nextVal) {
        nextAnswers[currentQNo] = nextVal;
      } else {
        delete nextAnswers[currentQNo];
      }
      return {
        ...prev,
        answers: nextAnswers,
        visitedQuestions: visited,
      };
    });
  };

  const handleClearResponse = () => {
    updateSession((prev) => {
      const prevVisited = Array.isArray(prev.visitedQuestions) ? prev.visitedQuestions : [];
      const nextAnswers = { ...prev.answers };
      delete nextAnswers[currentQNo];
      return {
        ...prev,
        answers: nextAnswers,
        visitedQuestions: prevVisited.includes(currentQNo)
          ? prevVisited
          : [...prevVisited, currentQNo],
      };
    });
  };

  const handleSaveAndNext = () => {
    updateSession((prev) => {
      const prevMarked = Array.isArray(prev.markedForReview) ? prev.markedForReview : [];
      const prevVisited = Array.isArray(prev.visitedQuestions) ? prev.visitedQuestions : [];
      const nextMarked = prevMarked.filter((n) => n !== currentQNo);
      const nextQ = currentQNo < safeQuestions.length ? currentQNo + 1 : 1;
      const visited = new Set([...prevVisited, currentQNo, nextQ]);
      return {
        ...prev,
        markedForReview: nextMarked,
        currentQuestion: nextQ,
        visitedQuestions: Array.from(visited),
      };
    });
  };

  const handleMarkForReviewAndNext = () => {
    updateSession((prev) => {
      const prevMarked = Array.isArray(prev.markedForReview) ? prev.markedForReview : [];
      const prevVisited = Array.isArray(prev.visitedQuestions) ? prev.visitedQuestions : [];
      const nextMarked = prevMarked.includes(currentQNo)
        ? prevMarked
        : [...prevMarked, currentQNo];
      const nextQ = currentQNo < safeQuestions.length ? currentQNo + 1 : 1;
      const visited = new Set([...prevVisited, currentQNo, nextQ]);
      return {
        ...prev,
        markedForReview: nextMarked,
        currentQuestion: nextQ,
        visitedQuestions: Array.from(visited),
      };
    });
  };

  const isLowTime = remainingSeconds <= 300;
  const totalAnsweredCount = paletteSummary.answered + paletteSummary.answered_and_marked;

  const renderPalettePanel = (onPick?: () => void) => (
    <div className="flex flex-col h-full bg-white">
      {/* 5-State Legend Counts */}
      <div className="p-3.5 border-b border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
            {paletteSummary.answered}
          </span>
          <span className="text-slate-700 truncate">Answered</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded bg-rose-600 text-white font-bold flex items-center justify-center shrink-0">
            {paletteSummary.not_answered}
          </span>
          <span className="text-slate-700 truncate">Not Answered</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-bold flex items-center justify-center shrink-0">
            {paletteSummary.not_visited}
          </span>
          <span className="text-slate-700 truncate">Not Visited</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-5 h-5 rounded bg-purple-600 text-white font-bold flex items-center justify-center shrink-0">
            {paletteSummary.marked_for_review}
          </span>
          <span className="text-slate-700 truncate">Marked</span>
        </div>
        <div className="col-span-2 flex items-center gap-1.5">
          <span className="relative w-5 h-5 rounded bg-purple-700 text-white font-bold flex items-center justify-center shrink-0">
            {paletteSummary.answered_and_marked}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400" />
          </span>
          <span className="text-slate-700 truncate">
            Answered &amp; Marked for Review (Evaluated)
          </span>
        </div>
      </div>

      {/* Section Heading */}
      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-extrabold text-slate-800 flex items-center justify-between">
        <span className="truncate">{currentSection?.name || 'Questions'}</span>
        <span className="text-[11px] text-slate-500 font-semibold tabular-nums">
          {currentSection
            ? `${safeQuestions.filter(
                (q) =>
                  q.questionNo >= currentSection.startQ &&
                  q.questionNo <= currentSection.endQ &&
                  Boolean(session.answers[q.questionNo])
              ).length}/${
                safeQuestions.filter(
                  (q) =>
                    q.questionNo >= currentSection.startQ &&
                    q.questionNo <= currentSection.endQ
                ).length
              } is section me`
            : `${totalAnsweredCount}/${safeQuestions.length}`}
        </span>
      </div>

      {/* Palette Grid */}
      <div className="flex-1 overflow-y-auto p-3.5">
        <div className="grid grid-cols-5 gap-2">
          {safeQuestions.map((q) => {
            const st = computeCBTPaletteStatus({
              questionNo: q.questionNo,
              answers: session.answers,
              visitedQuestions: safeVisited,
              markedForReview: safeMarked,
            });
            return (
              <button
                key={q.questionNo}
                type="button"
                onClick={() => {
                  jumpToQuestion(q.questionNo);
                  if (onPick) onPick();
                }}
                aria-label={`Question ${q.questionNo} (${st.replace(/_/g, ' ')})`}
                className={`relative h-9 rounded-lg border text-xs font-extrabold transition ${getPaletteChipClass(
                  st,
                  q.questionNo === currentQNo
                )}`}
              >
                {q.questionNo}
                {st === 'answered_and_marked' && (
                  <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[8px]">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Submit Button in Palette Footer */}
      <div className="p-3.5 border-t border-slate-200 bg-slate-50">
        <button
          type="button"
          onClick={() => setShowSubmitModal(true)}
          className="w-full ow-btn-primary py-2.5 px-4 text-sm"
        >
          <Send size={15} /> Submit Exam
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#F1F5F9]">
      {/* Top CBT Header Bar */}
      <header className="shrink-0 bg-[#1E1B4B] text-white px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-200 truncate">
                {paper.examName} CBT
              </span>
              {paper.isDemonstration && (
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 text-[10px] font-bold">
                  DEMO SAMPLE
                </span>
              )}
            </div>
            <h1 className="text-xs sm:text-sm font-extrabold truncate">{paper.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Wall-Clock Countdown Timer */}
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg font-mono text-xs sm:text-sm font-extrabold tabular-nums ${
              isLowTime
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-white/10 text-white border border-white/15'
            }`}
            aria-label="Time remaining"
          >
            <Clock size={14} />
            {formatDurationSeconds(remainingSeconds)}
          </div>

          <button
            type="button"
            onClick={() => setShowInstructionsModal(true)}
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
          >
            <Info size={13} /> Instructions
          </button>

          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            aria-label="Open Question Palette"
          >
            <Grid size={14} />
            <span>
              {totalAnsweredCount}/{safeQuestions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-extrabold cursor-pointer"
          >
            Submit
          </button>
        </div>
      </header>

      {/* Section Tabs Strip */}
      <div className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 py-2 flex items-center gap-2 overflow-x-auto">
        {safeSections.map((sec) => {
          const isCurrentSec = currentSection?.id === sec.id;
          let secAnswered = 0;
          const secTotal = Math.max(0, sec.endQ - sec.startQ + 1);
          for (let q = sec.startQ; q <= sec.endQ; q++) {
            if (session.answers[q]) secAnswered++;
          }
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => jumpToQuestion(sec.startQ)}
              className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                isCurrentSec
                  ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>{sec.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                  isCurrentSec ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {secAnswered}/{secTotal}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left/Center Question Canvas */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Question Meta Sub-bar */}
          <div className="shrink-0 bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-slate-900 text-sm">
                Question No. {currentQuestion.questionNo}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">
                {currentQuestion.subject}
              </span>
              {currentQuestion.questionType === 'multiple_correct' && (
                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                  Multiple Correct
                </span>
              )}
              <span className="text-slate-600 font-semibold">
                Marks:{' '}
                <strong className="text-emerald-700">+{currentQuestion.marks}</strong> /{' '}
                <strong className="text-rose-600">
                  {Math.abs(currentQuestion.negativeMarks) !== 0
                    ? `-${Math.abs(currentQuestion.negativeMarks)}`
                    : '0'}
                </strong>
              </span>
            </div>

            {/* Per-Question English / Hindi Language Switcher — selected
                state hamesha session.language (user ki choice) se, fallback
                displayLang se nahi. Sirf ek language ho tab bhi switcher +
                notice dikhta hai taaki choice saaf rahe. */}
            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
              <Languages size={13} className="text-slate-400 ml-1.5 mr-0.5" />
              <button
                type="button"
                aria-pressed={session.language === 'English'}
                onClick={() => updateSession((prev) => ({ ...prev, language: 'English' }))}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                  session.language === 'English'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                English
              </button>
              <button
                type="button"
                aria-pressed={session.language === 'Hindi'}
                onClick={() => updateSession((prev) => ({ ...prev, language: 'Hindi' }))}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                  session.language === 'Hindi'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>

          {/* Scrollable Question & Options Body */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 sm:py-6">
            <div className="max-w-3xl mx-auto space-y-5">
              {languageFallbackNotice && (
                <p
                  role="status"
                  className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-900"
                >
                  {languageFallbackNotice}
                </p>
              )}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs">
                <p className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                  {displayLang === 'Hindi'
                    ? currentQuestion.questionHi || currentQuestion.questionEn
                    : currentQuestion.questionEn || currentQuestion.questionHi}
                </p>
              </div>

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const isSelected = selectedTokens.includes(opt.label);
                  const optText =
                    displayLang === 'Hindi'
                      ? opt.textHi || opt.textEn
                      : opt.textEn || opt.textHi;

                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => handleSelectOption(opt.label)}
                      className={`w-full text-left flex items-start gap-3.5 p-4 rounded-xl border-2 transition cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/70 border-[#1E1B4B] shadow-2xs'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 ${
                          isSelected
                            ? 'bg-[#1E1B4B] border-[#1E1B4B] text-white'
                            : 'bg-white border-slate-300 text-slate-700'
                        }`}
                      >
                        {isSelected ? <Check size={14} /> : opt.label}
                      </span>
                      <span className="text-sm sm:text-base text-slate-900 font-medium leading-snug pt-0.5">
                        {optText}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Authentic CBT Action Bar */}
          <footer className="shrink-0 bg-white border-t border-slate-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={currentQNo <= 1}
                onClick={() => jumpToQuestion(currentQNo - 1)}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs font-bold"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
              >
                <Eraser size={13} /> Clear
              </button>
              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
              >
                <Bookmark size={13} />
                <span className="hidden sm:inline">Mark for Review &amp; Next</span>
                <span className="sm:hidden">Review</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-xs"
              >
                Save &amp; Next <ChevronRight size={15} />
              </button>
            </div>
          </footer>
        </div>

        {/* Desktop Right 5-State Question Palette Sidebar */}
        <aside className="hidden lg:flex lg:w-80 xl:w-84 shrink-0 border-l border-slate-200 flex-col overflow-hidden">
          {renderPalettePanel()}
        </aside>
      </div>

      {/* Mobile Question Palette Drawer */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end bg-slate-900/50">
          <div className="w-80 max-w-[90vw] h-full bg-white shadow-2xl flex flex-col">
            <div className="px-4 py-3 bg-[#1E1B4B] text-white flex items-center justify-between">
              <span className="text-sm font-extrabold">Question Palette</span>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Close palette"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              {renderPalettePanel(() => setMobilePaletteOpen(false))}
            </div>
          </div>
        </div>
      )}

      {/* Instructions Quick Modal */}
      {showInstructionsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 flex items-center gap-2">
                <FileText size={16} /> Exam Instructions
              </h3>
              <button type="button" onClick={() => setShowInstructionsModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2 text-xs sm:text-sm text-slate-700">
              {safeInstructions.map((ins, i) => (
                <p key={i}>• {ins}</p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Submission Summary Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#1E1B4B] text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold">Exam Submission Summary</h3>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                aria-label="Cancel submission"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-emerald-700 font-semibold">Answered</div>
                  <div className="text-xl font-extrabold text-emerald-800">
                    {paletteSummary.answered}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                  <div className="text-purple-700 font-semibold">Ans &amp; Marked</div>
                  <div className="text-xl font-extrabold text-purple-800">
                    {paletteSummary.answered_and_marked}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-rose-700 font-semibold">Not Answered</div>
                  <div className="text-xl font-extrabold text-rose-800">
                    {paletteSummary.not_answered}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200">
                  <div className="text-purple-700 font-semibold">Marked Only</div>
                  <div className="text-xl font-extrabold text-purple-800">
                    {paletteSummary.marked_for_review}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-600 font-semibold">Not Visited</div>
                  <div className="text-xl font-extrabold text-slate-800">
                    {paletteSummary.not_visited}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
                  <div className="text-slate-600 font-semibold">Time Left</div>
                  <div className="text-lg font-extrabold font-mono text-slate-900">
                    {formatDurationSeconds(remainingSeconds)}
                  </div>
                </div>
              </div>

              {totalAnsweredCount === 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2">
                  <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Zero Questions Answered:</strong> You have not answered any question
                    yet. Submitting now will record a 0-answer attempt.
                  </span>
                </div>
              ) : totalAnsweredCount < safeQuestions.length ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <Info size={15} className="text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    You have answered <strong>{totalAnsweredCount}</strong> of{' '}
                    <strong>{safeQuestions.length}</strong> questions{' '}
                    {`(${safeQuestions.length - totalAnsweredCount} unanswered)`}. Are you sure
                    you want to submit?
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-emerald-700 shrink-0 mt-0.5" />
                  <span>All {safeQuestions.length} questions answered. Ready for evaluation.</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="ow-btn-secondary px-4 py-2.5 text-xs sm:text-sm"
                >
                  Continue Exam
                </button>
                <button
                  type="button"
                  onClick={() => finalizeAttempt(session, 'manual')}
                  className="ow-btn-primary px-5 py-2.5 text-xs sm:text-sm"
                >
                  <Send size={14} /> Confirm Final Submit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
