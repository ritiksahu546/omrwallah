import { testPassPriceTextLabel } from '../../lib/testPassOffer';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithRecovery as lazy } from '../../lib/chunkLoadRecovery'; // chunk 404 par ek auto-reload, loop nahi
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Eraser,
  FileText,
  FileUp,
  HelpCircle,
  Loader2,
  Lock,
  PlayCircle,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { TestResult } from '../../types/omr';
import {
  AnswerKeyEntry,
  DroppedQuestionPolicy,
  PYQPaperRecord,
  PersistedPYQSession,
  UnifiedAttemptResult,
} from '../../types/pyq';
import {
  acquireAttemptSubmitLock,
  releaseAttemptSubmitLock,
} from '../../utils/practiceEngine';
import {
  clearActivePYQSession,
  getCompletedPYQAttemptIds,
  getPublishedPYQPaperBySlug,
  loadActivePYQSession,
  markPYQAttemptCompleted,
  saveActivePYQSession,
  saveUnifiedPYQResult,
} from '../../services/pyqDataService';
import {
  fetchPublishedPaperDetailFromCacheOrServer,
  hydratePaperWithTestPassAuth,
  isPaperServerAuthorized,
  isPublicCatalogQuotaDegraded,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { getRequiredPassPlanClient, isPaperDetailUnlocked } from '../../utils/testPassAccess';
import {
  evaluatePaperAttempt,
  formatDurationSeconds,
  parseBulkAnswerKeyText,
  unifiedResultToTestResult,
} from '../../utils/unifiedScoringEngine';
import { trackOMREvent } from '../../utils/analytics';
import { PYQResultView } from './PYQResultView';
import { useOptionalAuth } from '../../context/AuthContext';
import { recordStudentPdfDownload, resolveOwnerScope } from '../../services/studentWorkspaceService';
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
import {
  buildBrandedPdfPreviewForPaper,
  downloadBrandedPdfForPaper,
  loadQuestionTextForPaper,
} from '../../services/brandedPdfService';
import { BrandedPdfQuestion, extractBrandedPdfData } from '../../utils/brandedPaperPdf';
import { listPublishedCBTPapers } from '../../services/cbtDataService';
import { findSiblingCbtPaper } from '../../utils/siblingPaper';
import {
  MobileInfoStrip,
  MobilePrototypePage,
  mobileInputClass,
  mobilePrimaryButtonClass,
} from '../../components/common/MobilePrototype';

const LazyPdfViewer = lazy(() => import('../../components/pyq/LazyPdfViewer'));

export interface PYQPracticeWorkspaceProps {
  mode: 'published' | 'local';
  examSlug?: string;
  paperSlug?: string;
  onNavigate: (route: string) => void;
  onRecordTestResult: (result: TestResult) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function generateAttemptId(paperId: string): string {
  return `pyq_${paperId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const PYQPracticeWorkspace: React.FC<PYQPracticeWorkspaceProps> = ({
  mode,
  examSlug,
  paperSlug,
  onNavigate,
  onRecordTestResult,
  showToast,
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
  const passAttemptKeyRef = useRef<string>('');
  const isMountedRef = useRef(true);
  const activeAttemptKeyRef = useRef('');
  const [authorizedForKey, setAuthorizedForKey] = useState<string>('');
  const [passCheckError, setPassCheckError] = useState<string | null>(null);
  const [isDownloadingBrandedPdf, setIsDownloadingBrandedPdf] = useState<boolean>(false);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Published paper resolved strictly to immutable published snapshot
  const publishedPaper = useMemo(
    () => (mode === 'published' && examSlug && paperSlug ? getPublishedPYQPaperBySlug(examSlug, paperSlug) : null),
    [mode, examSlug, paperSlug, cmsVersion]
  );

  const attemptKey = `${examSlug || ''}:${paperSlug || ''}:${retryNonce}${
    isSupabaseActive() ? `:${authCtx?.user?.uid || 'guest'}` : ''
  }`;
  activeAttemptKeyRef.current = attemptKey;
  const isPublishedSummaryOnly = Boolean(
    publishedPaper &&
      (publishedPaper as unknown as { __catalogSummary?: boolean }).__catalogSummary === true
  );
  const isPublishedServerUnlocked = Boolean(
    (mode === 'published' &&
      examSlug &&
      paperSlug &&
      isPaperServerAuthorized('pyq', examSlug, paperSlug)) ||
      (authorizedForKey && authorizedForKey === attemptKey)
  );
  const isPublishedUnlocked =
    mode !== 'published' ||
    isPaperDetailUnlocked(publishedPaper as unknown as Record<string, any>, isPublishedServerUnlocked);
  const isPublishedPassLocked = Boolean(mode === 'published' && publishedPaper && !isPublishedUnlocked);

  useEffect(() => {
    if (mode !== 'published' || !examSlug || !paperSlug) return;
    if (publishedPaper && isPublishedUnlocked && !isPublishedSummaryOnly) return;
    if (isPublishedPassLocked) {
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
      hydratePaperWithTestPassAuth('pyq', examSlug, paperSlug)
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
    // Detail fetch aur pass-hydrate ek ke baad ek chalte the — dono ke
    // timeout jud kar 20s+ skeleton ban jata tha. Ab dono saath chalte hain.
    const detailPromise = fetchPublishedPaperDetailFromCacheOrServer('pyq', examSlug, paperSlug);
    const hydratePromise =
      passAttemptKeyRef.current !== attemptKey
        ? ((passAttemptKeyRef.current = attemptKey),
          hydratePaperWithTestPassAuth('pyq', examSlug, paperSlug).catch(() => null))
        : Promise.resolve(null);
    detailPromise
      .then(async (ok) => {
        if (!ok && isCurrent()) {
          return hydratePromise.then(
            (res) =>
              res ||
              ({ ok: false } as Awaited<ReturnType<typeof hydratePaperWithTestPassAuth>>)
          )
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
  }, [mode, examSlug, paperSlug, isPublishedSummaryOnly, isPublishedUnlocked, isPublishedPassLocked, attemptKey, retryNonce, Boolean(publishedPaper)]);

  // Student-Owned Local PDF Practice state (strictly in-memory — NEVER uploaded)
  const [localPdfBytes, setLocalPdfBytes] = useState<Uint8Array | null>(null);
  const [localPdfName, setLocalPdfName] = useState<string>('');
  const [localTitle, setLocalTitle] = useState<string>('My Local PDF Practice Paper');
  const [localTotalQ, setLocalTotalQ] = useState<number>(50);
  const [localDurationMin, setLocalDurationMin] = useState<number>(60);
  const [localMarksCorrect, setLocalMarksCorrect] = useState<number>(1);
  const [localNegativeMarks, setLocalNegativeMarks] = useState<number>(0);
  const [localOptionsCount, setLocalOptionsCount] = useState<4 | 5 | 6>(4);
  const [localDroppedPolicy, setLocalDroppedPolicy] = useState<DroppedQuestionPolicy>('bonus_all');
  const [localBulkKeyText, setLocalBulkKeyText] = useState<string>('');
  const [localPreset, setLocalPreset] = useState<string>('custom');
  const [localPaperRecord, setLocalPaperRecord] = useState<PYQPaperRecord | null>(null);

  const localKeyValidation = useMemo(() => {
    const qCount = Math.max(5, Math.min(200, Math.floor(localTotalQ || 50)));
    const optLabels = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, localOptionsCount);
    if (!localBulkKeyText.trim()) {
      return {
        status: 'missing' as const,
        keyedCount: 0,
        totalQ: qCount,
        remainingCount: qCount,
        errors: [] as string[],
      };
    }
    const parsed = parseBulkAnswerKeyText(localBulkKeyText, qCount, optLabels);
    const keyedCount = Object.keys(parsed.entries).length;
    const remainingCount = Math.max(0, qCount - keyedCount);
    const status =
      parsed.errors.length > 0
        ? ('invalid' as const)
        : keyedCount === 0
        ? ('missing' as const)
        : keyedCount < qCount
        ? ('partial' as const)
        : ('complete' as const);
    return { status, keyedCount, totalQ: qCount, remainingCount, errors: parsed.errors };
  }, [localBulkKeyText, localTotalQ, localOptionsCount]);

  const activePaper: PYQPaperRecord | null = mode === 'published' ? publishedPaper : localPaperRecord;

  // Exam session state
  const [sessionPhase, setSessionPhase] = useState<'setup' | 'resume_prompt' | 'active' | 'result'>(
    mode === 'local' ? 'setup' : 'active'
  );
  const [pendingResumeSession, setPendingResumeSession] = useState<PersistedPYQSession | null>(null);

  const [attemptId, setAttemptId] = useState<string>('');
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [deadlineAtMs, setDeadlineAtMs] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  // Exam progress state preserved across mobile tab switches & page refreshes
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [currentQuestion, setCurrentQuestion] = useState<number>(1);
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [mobileTab, setMobileTab] = useState<'pdf' | 'omr'>('pdf');
  // Split view: left me branded paper PDF (default) ya question text,
  // right me OMR. Mobile par Paper|OMR tab pehle jaisa hi hai.
  const [paperView, setPaperView] = useState<'pdf' | 'text'>('pdf');
  const [previewPdfBytes, setPreviewPdfBytes] = useState<Uint8Array | null>(null);
  const [previewPdfPaperId, setPreviewPdfPaperId] = useState<string>('');
  const [isBuildingPreviewPdf, setIsBuildingPreviewPdf] = useState<boolean>(false);
  const [previewPdfError, setPreviewPdfError] = useState<string>('');
  // Sibling CBT paper ka question text (OMR record key-only ho tab).
  // siblingForKey = kis OMR paper + attempt ke liye fetch try ho chuka hai,
  // taaki fail hone par baar-baar RPC na mare; login/pass badle to retry.
  const [siblingQuestions, setSiblingQuestions] = useState<BrandedPdfQuestion[]>([]);
  const [siblingForKey, setSiblingForKey] = useState<string>('');
  const [pdfPage, setPdfPage] = useState<number>(1);
  const [pdfZoom, setPdfZoom] = useState<number>(1);
  const [autoNext, setAutoNext] = useState<boolean>(false);

  // Modals
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showClearAllModal, setShowClearAllModal] = useState(false);

  // Final result
  const [finalResult, setFinalResult] = useState<UnifiedAttemptResult | null>(null);

  // Synchronous submission lock to guarantee zero duplicate submissions
  const isSubmittingRef = useRef(false);
  const hasStartedTrackingRef = useRef(false);

  const startFreshSessionForPaper = useCallback((paper: PYQPaperRecord) => {
    const activateSession = (newAttemptId: string, now: number, deadline: number) => {
      isSubmittingRef.current = false;
      setPendingResumeSession(null);
      setAttemptId(newAttemptId);
      setStartedAtMs(now);
      setDeadlineAtMs(deadline);
      setRemainingSeconds(Math.max(1, paper.durationMinutes * 60));
      setAnswers({});
      setCurrentQuestion(1);
      setActiveSectionId('all');
      setPdfPage(1);
      setPdfZoom(1);
      setFinalResult(null);
      setSessionPhase('active');

      // Clear any stale checkpoint — do NOT write an empty 0-answer session to storage.
      // A resumable checkpoint is only created once the student marks at least one answer.
      if (paper.id && !paper.id.startsWith('local-pdf-')) {
        clearActivePYQSession(paper.id, ownerScope);
        if (ownerScope !== 'guest') {
          clearActivePYQSession(paper.id, 'guest');
        }
      }

      if (!hasStartedTrackingRef.current) {
        hasStartedTrackingRef.current = true;
        trackOMREvent('pyq_started', {
          exam_id: paper.examId,
          exam_category: paper.categoryId,
          paper_id: paper.id,
          paper_type: paper.paperType,
          exam_mode: paper.examMode,
          question_count: paper.totalQuestions,
        });
      }
    };

    // Supabase mode me har published paper server-scored hai (answer key
    // client par hai hi nahi), isliye start bhi server-authorized primary.
    // Flag OFF par isSupabaseServerScoredPaper hamesha false = purana flow.
    if (isCompetitiveServerOnlyPaper(paper) || isSupabaseServerScoredPaper(paper)) {
      if (!workspaceUser) {
        showToast(
          'Please sign in to start this competitive exam with server-authorized scoring.',
          'error'
        );
        return;
      }
      void (async () => {
        try {
          const idToken = await workspaceUser?.getIdToken();
          if (!idToken) {
            showToast('Authentication required to start this competitive exam.', 'error');
            return;
          }
          const startRes = await requestStartServerAttempt(idToken, {
            paperId: paper.id,
            mode: 'pyq',
          });
          if (!startRes.ok || !startRes.attemptId) {
            showToast(
              startRes.error || 'Could not authorize a new competitive exam attempt.',
              'error'
            );
            return;
          }
          const startedAt = startRes.startedAt ? Date.parse(startRes.startedAt) : Date.now();
          const deadline = startRes.deadlineAt
            ? Date.parse(startRes.deadlineAt)
            : startedAt + paper.durationMinutes * 60 * 1000;
          activateSession(startRes.attemptId, startedAt, deadline);
        } catch {
          showToast('Failed to start server-authorized exam attempt.', 'error');
        }
      })();
      return;
    }

    const now = Date.now();
    const newAttemptId = generateAttemptId(paper.id);
    const deadline = now + paper.durationMinutes * 60 * 1000;
    activateSession(newAttemptId, now, deadline);
  }, [ownerScope, showToast, workspaceUser]);

  const finalizeSubmission = useCallback(
    (
      reason: 'manual' | 'auto_timer',
      override?: {
        paper: PYQPaperRecord;
        attemptId: string;
        startedAtMs: number;
        answers: Record<number, string>;
      }
    ) => {
      const targetPaper = override?.paper || activePaper;
      const targetAttemptId = override?.attemptId || attemptId;
      const targetStartedAt = override?.startedAtMs || startedAtMs;
      const targetAnswers = override?.answers || answers;

      if (!targetPaper || !targetAttemptId) return;
      if (isSubmittingRef.current) return;
      if (getCompletedPYQAttemptIds(ownerScope).includes(targetAttemptId)) return;
      const lockOwner = `pyq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (!acquireAttemptSubmitLock(targetAttemptId, lockOwner)) {
        showToast('This PYQ attempt is already being submitted in another tab.', 'info');
        return;
      }

      isSubmittingRef.current = true;
      setShowSubmitModal(false);

      const elapsedSec = Math.max(
        1,
        Math.min(
          targetPaper.durationMinutes * 60,
          Math.round((Date.now() - targetStartedAt) / 1000)
        )
      );

      const evaluated = evaluatePaperAttempt({
        attemptId: targetAttemptId,
        paper: targetPaper,
        answers: targetAnswers,
        timeTakenSeconds: elapsedSec,
        submissionReason: reason,
        paperVersion: targetPaper.publishedVersionNumber || targetPaper.currentVersion || 1,
        isLocalStudentPdf: targetPaper.id.startsWith('local-pdf-'),
      });

      const stringAnswers: Record<string, string> = {};
      for (const [qKey, val] of Object.entries(targetAnswers || {})) {
        if (val) stringAnswers[String(qKey)] = String(val);
      }

      const persistAndFinish = (finalAttempt: UnifiedAttemptResult) => {
        saveUnifiedPYQResult(finalAttempt, ownerScope);
        markPYQAttemptCompleted(targetAttemptId, ownerScope);
        clearActivePYQSession(targetPaper.id, ownerScope);
        if (ownerScope !== 'guest') {
          clearActivePYQSession(targetPaper.id, 'guest');
        }
        releaseAttemptSubmitLock(targetAttemptId, lockOwner);

        try {
          localStorage.setItem(`omrwallah_last_active_result_${ownerScope}`, finalAttempt.attemptId);
        } catch {
          // ignore storage quota errors
        }

        onRecordTestResult(unifiedResultToTestResult(finalAttempt));

        trackOMREvent('pyq_completed', {
          exam_id: targetPaper.examId,
          exam_category: targetPaper.categoryId,
          paper_id: targetPaper.id,
          paper_type: targetPaper.paperType,
          exam_mode: targetPaper.examMode,
          question_count: targetPaper.totalQuestions,
          score_percentage: finalAttempt.percentage,
          duration_seconds: elapsedSec,
          attempt_id: targetAttemptId,
        });

        if (targetPaper.id.startsWith('local-pdf-')) {
          trackOMREvent('local_practice_completed', {
            question_count: targetPaper.totalQuestions,
            duration_seconds: elapsedSec,
            has_score: Object.keys(targetPaper.answerKey || {}).length > 0,
            attempt_id: targetAttemptId,
          });
        }

        setPendingResumeSession(null);
        setAttemptId('');
        setFinalResult(finalAttempt);
        setSessionPhase('result');
        showToast(
          reason === 'auto_timer'
            ? 'Time expired. Your OMR sheet was automatically submitted.'
            : finalAttempt.verifiedByServer
            ? 'Test submitted with server-verified scoring.'
            : 'Test submitted and scorecard generated.',
          'success'
        );
        onNavigate(`results?attempt=${encodeURIComponent(finalAttempt.attemptId)}`);
      };

      const isLockedCompetitive =
        isCompetitiveServerOnlyPaper(targetPaper) || isSupabaseServerScoredPaper(targetPaper);
      const canRequestServerScoring =
        isPaperEligibleForServerScoring(targetPaper) && Boolean(workspaceUser);

      if (isLockedCompetitive) {
        if (!workspaceUser) {
          releaseAttemptSubmitLock(targetAttemptId, lockOwner);
          isSubmittingRef.current = false;
          showToast(
            'Please sign in to submit this competitive exam for server-verified scoring.',
            'error'
          );
          return;
        }
        void (async () => {
          try {
            const idToken = await workspaceUser?.getIdToken();
            const serverRes = idToken
              ? await requestServerSideScoring(idToken, {
                  paperId: targetPaper.id,
                  attemptId: targetAttemptId,
                  answers: stringAnswers,
                  timeTakenSeconds: elapsedSec,
                })
              : null;
            const merged = applyServerEvaluationToUnifiedResult(
              evaluated,
              serverRes
            );
            if (!merged.verifiedByServer) {
              showToast(
                serverRes?.error ||
                  'Server-verified scoring is temporarily unavailable. Saved as unverified practice copy.',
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

      // Free practice (guest or signed-in): instant client scorecard (verifiedByServer: false)
      persistAndFinish(evaluated);

      // For signed-in users on eligible published papers, opportunistically verify on server
      if (canRequestServerScoring && workspaceUser) {
        void (async () => {
          try {
            const idToken = await workspaceUser?.getIdToken();
            if (!idToken) return;
            const serverRes = await requestServerSideScoring(idToken, {
              paperId: targetPaper.id,
              attemptId: targetAttemptId,
              answers: stringAnswers,
              timeTakenSeconds: elapsedSec,
            });
            if (serverRes.ok && serverRes.verifiedByServer === true && serverRes.evaluationId) {
              const verified = applyServerEvaluationToUnifiedResult(evaluated, serverRes);
              saveUnifiedPYQResult(verified, ownerScope);
              setFinalResult(verified);
              onRecordTestResult(unifiedResultToTestResult(verified));
            }
          } catch {
            // Keep verifiedByServer: false client practice scorecard intact
          }
        })();
      }
    },
    [activePaper, attemptId, startedAtMs, answers, onRecordTestResult, onNavigate, showToast, ownerScope, workspaceUser]
  );

  // Initialize published paper session (check for resumable incomplete session!)
  useEffect(() => {
    if (mode !== 'published' || !publishedPaper) return;
    if (authCtx?.loading) return;
    // Supabase mode me session tabhi start karo jab paper unlock + questions
    // hydrate ho jayein; warna locked paper par server start fail hoga aur
    // unlock ke baad session kabhi activate nahi hoga. Flag OFF par guard
    // aur deps dono purane jaise (neeche conditional deps dekho).
    if (isSupabaseActive() && (isPublishedPassLocked || isPublishedSummaryOnly)) return;
    hasStartedTrackingRef.current = false;

    // Clean up any legacy guest 0-answer checkpoint when signed in
    if (ownerScope !== 'guest') {
      const guestSession = loadActivePYQSession(publishedPaper.id, 'guest');
      if (guestSession) {
        const guestAnswered = Object.values(guestSession.answers || {}).filter(Boolean).length;
        const guestRemSec = Math.floor((guestSession.deadlineAt - Date.now()) / 1000);
        if (guestAnswered === 0 || guestRemSec <= 0) {
          markPYQAttemptCompleted(guestSession.attemptId, 'guest');
          clearActivePYQSession(publishedPaper.id, 'guest');
        }
      }
    }

    const existing = loadActivePYQSession(publishedPaper.id, ownerScope);
    if (existing) {
      const savedAnswerCount = Object.values(existing.answers || {}).filter(Boolean).length;
      const remSec = Math.floor((existing.deadlineAt - Date.now()) / 1000);
      if (remSec <= 0 || savedAnswerCount === 0) {
        // Stale expired OR empty 0-answer phantom session -> tombstone and clear cleanly
        markPYQAttemptCompleted(existing.attemptId, ownerScope);
        clearActivePYQSession(publishedPaper.id, ownerScope);
        setPendingResumeSession(null);
        startFreshSessionForPaper(publishedPaper);
        return;
      }
      setPendingResumeSession(existing);
      setSessionPhase('resume_prompt');
      return;
    }

    startFreshSessionForPaper(publishedPaper);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    publishedPaper?.id,
    ownerScope,
    authCtx?.loading,
    isSupabaseActive() ? isPublishedPassLocked : false,
    isSupabaseActive() ? isPublishedSummaryOnly : false,
  ]);

  // Wall-clock countdown timer (immune to tab sleep & preserves original deadlineAt after refresh)
  useEffect(() => {
    if (sessionPhase !== 'active' || !deadlineAtMs || !activePaper) return;

    const tick = () => {
      // Server deadline me submission grace judta hai; exam timer
      // startedAt + duration par hi khatm ho.
      const examEndsAt =
        startedAtMs > 0
          ? startedAtMs + activePaper.durationMinutes * 60 * 1000
          : deadlineAtMs;
      const left = Math.max(
        0,
        Math.ceil((Math.min(deadlineAtMs, examEndsAt) - Date.now()) / 1000)
      );
      setRemainingSeconds(left);
      if (left <= 0 && !isSubmittingRef.current) {
        finalizeSubmission('auto_timer');
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [sessionPhase, deadlineAtMs, startedAtMs, activePaper, finalizeSubmission]);

  // Auto-save active session ONLY once at least one answer is marked (prevents phantom 0-answer checkpoints)
  useEffect(() => {
    if (
      authCtx?.loading ||
      isSubmittingRef.current ||
      sessionPhase !== 'active' ||
      !activePaper ||
      !attemptId ||
      activePaper.id.startsWith('local-pdf-')
    ) {
      return;
    }
    if (getCompletedPYQAttemptIds(ownerScope).includes(attemptId)) {
      clearActivePYQSession(activePaper.id, ownerScope);
      return;
    }
    const answeredCount = Object.values(answers).filter(Boolean).length;
    if (answeredCount === 0) {
      clearActivePYQSession(activePaper.id, ownerScope);
      return;
    }
    saveActivePYQSession(
      {
        attemptId,
        paperId: activePaper.id,
        paperVersion: activePaper.publishedVersionNumber || activePaper.currentVersion || 1,
        status: 'in_progress',
        startedAt: startedAtMs,
        deadlineAt: deadlineAtMs,
        durationSeconds: activePaper.durationMinutes * 60,
        answers,
        currentQuestion,
        activeSectionIndex: 0,
        pdfPage,
        pdfZoom,
        language: activePaper.language,
        updatedAt: Date.now(),
      },
      ownerScope
    );
  }, [
    authCtx?.loading,
    sessionPhase,
    activePaper,
    attemptId,
    startedAtMs,
    deadlineAtMs,
    answers,
    currentQuestion,
    pdfPage,
    pdfZoom,
    ownerScope,
  ]);

  const handleResumeSavedSession = () => {
    if (!publishedPaper || !pendingResumeSession) return;
    const left = Math.max(0, Math.ceil((pendingResumeSession.deadlineAt - Date.now()) / 1000));
    if (left <= 0) {
      finalizeSubmission('auto_timer', {
        paper: publishedPaper,
        attemptId: pendingResumeSession.attemptId,
        startedAtMs: pendingResumeSession.startedAt,
        answers: pendingResumeSession.answers || {},
      });
      return;
    }
    isSubmittingRef.current = false;
    setAttemptId(pendingResumeSession.attemptId);
    setStartedAtMs(pendingResumeSession.startedAt);
    setDeadlineAtMs(pendingResumeSession.deadlineAt);
    setRemainingSeconds(left);
    setAnswers(pendingResumeSession.answers || {});
    setCurrentQuestion(pendingResumeSession.currentQuestion || 1);
    setPdfPage(pendingResumeSession.pdfPage || 1);
    setPendingResumeSession(null);
    setSessionPhase('active');
    showToast('Resumed your saved practice session with original timer.', 'info');
  };

  const handleDiscardAndStartFresh = () => {
    if (!publishedPaper) return;
    if (pendingResumeSession?.attemptId) {
      markPYQAttemptCompleted(pendingResumeSession.attemptId, ownerScope);
    }
    clearActivePYQSession(publishedPaper.id, ownerScope);
    if (ownerScope !== 'guest') {
      clearActivePYQSession(publishedPaper.id, 'guest');
    }
    setPendingResumeSession(null);
    startFreshSessionForPaper(publishedPaper);
  };

  // Handle Student-Owned Local PDF selection (100% browser memory — NEVER uploaded)
  const handleSelectLocalPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    const MAX_LOCAL_PDF_BYTES = 50 * 1024 * 1024; // 50 MB hard cap for browser stability
    const WARN_LOCAL_PDF_BYTES = 25 * 1024 * 1024; // 25 MB warning threshold

    // Extension/MIME par bharosa mat karo: kuch browser/download manager
    // PDF ko bina extension ya application/octet-stream ke dete hain.
    // Asli jaanch neeche %PDF- header se hoti hai, wahi final hai.
    if (file.size === 0) {
      showToast('This PDF file is empty (0 bytes). Please select a valid PDF.', 'error');
      inputEl.value = '';
      return;
    }
    if (file.size > MAX_LOCAL_PDF_BYTES) {
      showToast('PDF exceeds the 50 MB browser-local limit. Please compress it and try again.', 'error');
      inputEl.value = '';
      return;
    }

    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      // Verify PDF magic signature ("%PDF-") within first 1024 bytes (per PDF spec)
      const headerLen = Math.min(1024, bytes.length);
      let headerStr = '';
      for (let i = 0; i < headerLen; i++) {
        headerStr += String.fromCharCode(bytes[i]);
      }
      if (!headerStr.includes('%PDF-')) {
        showToast('Please select a valid .pdf file.', 'error');
        return;
      }

      setLocalPdfBytes(bytes);
      setLocalPdfName(file.name);
      if (localTitle === 'My Local PDF Practice Paper') {
        setLocalTitle(file.name.replace(/\.pdf$/i, ''));
      }
      trackOMREvent('local_pdf_uploaded', {
        file_size_kb: Math.round(file.size / 1024),
      });
      if (file.size > WARN_LOCAL_PDF_BYTES) {
        showToast(
          `Loaded large PDF (${Math.round(file.size / (1024 * 1024))} MB) locally — rendering may take a moment.`,
          'info'
        );
      } else {
        showToast(`Loaded "${file.name}" privately in browser memory.`, 'success');
      }
    } catch {
      showToast('Could not read the selected PDF file.', 'error');
    } finally {
      // Reset input value so re-selecting the same file always triggers onChange
      inputEl.value = '';
    }
  };

  const handleStartLocalPractice = () => {
    if (!localPdfBytes) {
      showToast('Select a local PDF file first.', 'error');
      return;
    }
    const qCount = Math.max(5, Math.min(200, Math.floor(localTotalQ || 50)));
    const dur = Math.max(1, Math.min(360, Math.floor(localDurationMin || 60)));
    const optLabels = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, localOptionsCount);

    let parsedKey: Record<number, AnswerKeyEntry> = {};
    if (localBulkKeyText.trim()) {
      const parsed = parseBulkAnswerKeyText(localBulkKeyText, qCount, optLabels);
      if (parsed.errors.length > 0) {
        showToast(
          `Fix ${parsed.errors.length} answer key error${parsed.errors.length === 1 ? '' : 's'} before starting: ${parsed.errors[0]}`,
          'error'
        );
        return;
      }
      parsedKey = parsed.entries;
    }

    trackOMREvent('local_practice_started', {
      question_count: qCount,
      duration_minutes: dur,
      has_answer_key: Object.keys(parsedKey).length > 0,
    });

    const negSigned = localNegativeMarks > 0 ? -Math.abs(localNegativeMarks) : 0;
    const nowIso = new Date().toISOString();
    const record: PYQPaperRecord = {
      id: `local-pdf-${Date.now().toString(36)}`,
      title: localTitle.trim() || localPdfName || 'Local PDF Practice',
      hindiTitle: '',
      englishTitle: '',
      categoryId: 'local-practice',
      examId: 'local-pdf',
      examSlug: 'local-practice',
      examName: 'Local PDF Practice',
      paperType: 'practice',
      isDemonstration: false,
      year: new Date().getFullYear(),
      examDate: '',
      shift: '',
      paperCode: '',
      language: 'English',
      examMode: 'omr',
      totalQuestions: qCount,
      totalMarks: Number((qCount * localMarksCorrect).toFixed(2)),
      durationMinutes: dur,
      marksPerCorrect: localMarksCorrect,
      negativeMarks: negSigned,
      optionsCount: localOptionsCount,
      optionLabels: optLabels,
      droppedPolicy: localDroppedPolicy,
      sections: [
        {
          id: 'local-sec-all',
          name: 'All Questions',
          subject: 'General Practice',
          startQ: 1,
          endQ: qCount,
          marksPerCorrect: localMarksCorrect,
          negativeMarks: negSigned,
        },
      ],
      instructions: [
        'Your PDF file stays strictly inside your browser memory and is never uploaded to any server.',
        `Total Questions: ${qCount} | Duration: ${dur} minutes | Marking: +${localMarksCorrect} / -${Math.abs(negSigned)}.`,
        Object.keys(parsedKey).length > 0
          ? `Optional Answer Key loaded for ${Object.keys(parsedKey).length} question(s).`
          : 'No answer key entered — your marked OMR responses and timing will still be recorded on submission.',
      ],
      pdfSourceType: 'none',
      pdfUrl: '',
      externalPdfUrl: '',
      officialSourceUrl: '',
      sourceAttribution:
        'Student-owned local PDF opened strictly in browser memory (never uploaded).',
      allowPdfDownload: false,
      pdfFileName: localPdfName,
      pdfPageCount: 0,
      pdfSizeBytes: localPdfBytes.byteLength,
      answerKey: parsedKey,
      answerKeySourceUrl: '',
      answerKeyPaperCode: '',
      slug: 'local-pdf-practice',
      seoTitle: 'Local PDF Practice | OMRWallah',
      metaDescription: 'Browser-local PDF OMR practice.',
      tags: ['Local PDF'],
      featuredImage: '',
      canonicalPath: '/pyq/local-practice',
      status: 'published',
      currentVersion: 1,
      publishedVersionNumber: 1,
      versions: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setLocalPaperRecord(record);
    startFreshSessionForPaper(record);
  };

  // Mark / Toggle Bubble
  const handleSelectOption = (qNo: number, option: string) => {
    let wasSelected = false;
    setAnswers((prev) => {
      if (prev[qNo] === option) {
        wasSelected = true;
        const next = { ...prev };
        delete next[qNo];
        return next;
      }
      return { ...prev, [qNo]: option };
    });

    if (autoNext && !wasSelected && activePaper && qNo < activePaper.totalQuestions) {
      const nextQ = qNo + 1;
      setCurrentQuestion(nextQ);
      if (typeof document !== 'undefined') {
        window.requestAnimationFrame(() => {
          const rowEl = document.querySelector(`[data-omr-qno="${nextQ}"]`);
          if (rowEl && typeof rowEl.scrollIntoView === 'function') {
            rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        });
      }
    } else {
      setCurrentQuestion(qNo);
    }
  };

  const handleClearSingleResponse = (qNo: number) => {
    setAnswers((prev) => {
      if (!(qNo in prev)) return prev;
      const next = { ...prev };
      delete next[qNo];
      return next;
    });
  };

  const handleConfirmClearAll = () => {
    setAnswers({});
    setShowClearAllModal(false);
    showToast('All marked OMR responses cleared.', 'info');
  };

  const visibleQuestionNumbers = useMemo(() => {
    if (!activePaper) return [];
    if (activeSectionId === 'all' || activePaper.sections.length === 0) {
      return Array.from({ length: activePaper.totalQuestions }, (_, i) => i + 1);
    }
    const sec = activePaper.sections.find((s) => s.id === activeSectionId);
    if (!sec) {
      return Array.from({ length: activePaper.totalQuestions }, (_, i) => i + 1);
    }
    const list: number[] = [];
    for (let q = sec.startQ; q <= sec.endQ; q++) list.push(q);
    return list;
  }, [activeSectionId, activePaper]);

  // OMR record key-only ho to usi paper ke sibling CBT record se question
  // text lao (match pakka ho tabhi; RPC entitlement khud check karta hai,
  // access na mile to khaali rahega aur honest key-only note dikhega).
  useEffect(() => {
    if (mode !== 'published' || !activePaper || !isSupabaseActive()) return;
    const fetchKey = `${activePaper.id}:${attemptKey}:${isPublishedServerUnlocked ? 'unlocked' : 'locked'}`;
    if (siblingForKey === fetchKey) return;
    const ownHasText = extractBrandedPdfData(
      activePaper as unknown as Record<string, any>
    ).questions.some((q) => (q.textEn || '').trim() || (q.textHi || '').trim());
    if (ownHasText) return;
    const sibling = findSiblingCbtPaper(
      activePaper as unknown as Record<string, any>,
      listPublishedCBTPapers({ examSlug: activePaper.examSlug }) as unknown as Record<
        string,
        any
      >[]
    );
    if (!sibling?.id) {
      setSiblingQuestions([]);
      setSiblingForKey(fetchKey);
      return;
    }
    let cancelled = false;
    loadQuestionTextForPaper(String(sibling.id))
      .then((questions) => {
        if (cancelled) return;
        setSiblingQuestions(questions);
        setSiblingForKey(fetchKey);
      })
      .catch(() => {
        if (cancelled) return;
        setSiblingQuestions([]);
        setSiblingForKey(fetchKey);
      });
    return () => {
      cancelled = true;
    };
    // activePaper identity cmsVersion par badalta hai; fetchKey guard
    // dobara fetch rokta hai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activePaper?.id, attemptKey, cmsVersion, isPublishedServerUnlocked]);

  // Split view: branded paper PDF preview (bina answer key) ek baar
  // banao jab paper ka question text uplabdh ho — apna text na ho to
  // sibling CBT ka text. Dono na hon to preview nahi banega, left panel
  // honest note/card dikhayega.
  useEffect(() => {
    if (mode !== 'published' || !activePaper || paperView !== 'pdf') return;
    if (previewPdfPaperId === activePaper.id && (previewPdfBytes || previewPdfError)) return;
    const ownQuestions = extractBrandedPdfData(
      activePaper as unknown as Record<string, any>
    ).questions.filter((q) => (q.textEn || '').trim() || (q.textHi || '').trim());
    const siblingForThisPaper =
      siblingForKey.startsWith(`${activePaper.id}:`) && siblingQuestions.length > 0
        ? siblingQuestions
        : [];
    const previewQuestions = ownQuestions.length > 0 ? ownQuestions : siblingForThisPaper;
    if (previewQuestions.length === 0) return;
    let cancelled = false;
    setIsBuildingPreviewPdf(true);
    setPreviewPdfError('');
    buildBrandedPdfPreviewForPaper(
      activePaper as unknown as Record<string, any>,
      previewQuestions
    )
      .then((res) => {
        if (cancelled) return;
        setPreviewPdfBytes(res.bytes);
        setPreviewPdfPaperId(activePaper.id);
      })
      .catch((err) => {
        if (cancelled) return;
        setPreviewPdfBytes(null);
        setPreviewPdfPaperId(activePaper.id);
        setPreviewPdfError(
          err instanceof Error ? err.message : 'Paper PDF preview nahi ban paaya.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsBuildingPreviewPdf(false);
      });
    return () => {
      cancelled = true;
    };
    // activePaper identity cmsVersion par badalta hai; paper id guard
    // dobara build rokta hai. Sibling text aate hi preview bane, isliye
    // siblingQuestions dependency me hai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activePaper?.id, paperView, siblingQuestions, cmsVersion]);

  // 1. Missing published paper fallback
  if (mode === 'published' && !publishedPaper) {
    if (isHydratingPaper) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="max-w-md w-full ow-card p-7 text-center">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto mb-3" />
            <h1 className="text-lg font-bold text-slate-900">Loading Practice Paper...</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
              Fetching paper snapshot from cache.
            </p>
          </div>
        </div>
      );
    }

    const quotaDegraded = isPublicCatalogQuotaDegraded();

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full ow-card p-7 text-center">
          <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-slate-900">
            {quotaDegraded
              ? 'Temporarily Busy — Daily Limit Reached'
              : 'Paper Not Available for Practice'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-2">
            {quotaDegraded
              ? 'Database abhi temporary cooldown par hai. Aapke cached papers aur offline/local PDF practice kaam karte rahenge. Kripya thodi der baad dubara koshish karein.'
              : 'Only published papers can be practiced. Browse the PYQ Library or open your own local PDF instead.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {quotaDegraded && (
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="ow-btn-primary px-4 py-2 text-xs"
              >
                Try Again
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className={`px-4 py-2 text-xs ${quotaDegraded ? 'ow-btn-secondary' : 'ow-btn-primary'}`}
            >
              Browse PYQ Library
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pyq/local-practice')}
              className="ow-btn-secondary px-4 py-2 text-xs"
            >
              Local PDF Practice
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 1b. Fail-closed pass-locked published paper gate (blocks missing flags & API-down fallbacks)
  if (mode === 'published' && publishedPaper && isPublishedPassLocked) {
    if (isHydratingPaper) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="max-w-md w-full ow-card p-7 text-center">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto mb-3" />
            <h1 className="text-lg font-bold text-slate-900">Checking Test Pass Access...</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
              Verifying your active Test Pass with the server.
            </p>
          </div>
        </div>
      );
    }
    const rawReqPlan = (publishedPaper as unknown as { requiredPassPlan?: 'teaching' | 'all-govt' }).requiredPassPlan;
    const reqPlanId =
      rawReqPlan === 'teaching' || rawReqPlan === 'all-govt'
        ? rawReqPlan
        : getRequiredPassPlanClient(publishedPaper);
    const reqPlan =
      reqPlanId === 'teaching'
        ? `Teaching Pass (${testPassPriceTextLabel('teaching')} / 6 months)`
        : `All Govt Exam Pass (${testPassPriceTextLabel('all-govt')} / 6 months)`;
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full ow-card p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-amber-700" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Test Pass Required</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            <strong>{publishedPaper.title}</strong> ke liye <strong>{reqPlan}</strong> zaroori hai. Har exam ka 1 paper free demo hai — free registration ke baad, bina payment practice karein.
          </p>
          {passCheckError && (
            <p className="text-xs text-rose-700 font-medium">{passCheckError}</p>
          )}
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('test-pass')}
              className="ow-btn-primary px-5 py-2.5 text-sm"
            >
              <Lock className="w-4 h-4" />
              Unlock with Test Pass
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="ow-btn-secondary px-4 py-2.5 text-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Back to PYQ Library
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Result Screen
  if (sessionPhase === 'result' && finalResult) {
    return (
      <PYQResultView
        result={finalResult}
        onRetry={() => {
          if (activePaper) {
            hasStartedTrackingRef.current = false;
            startFreshSessionForPaper(activePaper);
          }
        }}
        onNavigate={onNavigate}
      />
    );
  }

  // 3. Resume Saved Session Prompt
  if (sessionPhase === 'resume_prompt' && publishedPaper && pendingResumeSession) {
    const savedCount = Object.keys(pendingResumeSession.answers || {}).length;
    const savedRem = Math.max(0, Math.ceil((pendingResumeSession.deadlineAt - Date.now()) / 1000));
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-lg w-full ow-card p-6 sm:p-8 space-y-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#1E1B4B]">
              Incomplete Session Detected
            </span>
            <h1 className="text-xl font-bold text-slate-900 mt-1">{publishedPaper.title}</h1>
            <p className="text-sm text-slate-600 mt-1.5">
              You have an in-progress attempt saved in this browser. Your original exam timer is
              preserved.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-slate-500">Saved Answers</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                {savedCount} / {publishedPaper.totalQuestions}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-slate-500">Time Remaining</div>
              <div className="text-lg font-bold text-[#1E1B4B] tabular-nums mt-0.5">
                {formatDurationSeconds(savedRem)}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleResumeSavedSession}
              className="flex-1 ow-btn-primary px-4 py-2.5 text-sm"
            >
              <PlayCircle className="w-4 h-4" />
              Resume Practice
            </button>
            <button
              type="button"
              onClick={handleDiscardAndStartFresh}
              className="ow-btn-secondary px-4 py-2.5 text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Start Fresh
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Supabase mode: questions hydrate hone tak aadha workspace mat dikhao.
  if (
    isSupabaseActive() &&
    mode === 'published' &&
    publishedPaper &&
    isPublishedSummaryOnly &&
    sessionPhase !== 'result' &&
    !attemptId
  ) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full ow-card p-7 text-center space-y-4">
          {isHydratingPaper ? (
            <>
              <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
              <h1 className="text-lg font-bold text-slate-900">Loading Paper...</h1>
              <p className="text-xs sm:text-sm text-slate-600">Questions load ho rahe hain.</p>
            </>
          ) : (
            <>
              <h1 className="text-lg font-bold text-slate-900">Paper Load Nahi Hua</h1>
              <p className="text-xs sm:text-sm text-slate-600">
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

  // 4. Student-Owned Local PDF Practice Setup Screen
  if (mode === 'local' && sessionPhase === 'setup') {
    const applyLocalPreset = (presetId: string) => {
      setLocalPreset(presetId);
      const presets: Record<string, { questions: number; duration: number; correct: number; negative: number; options: 4 | 5 | 6 }> = {
        'quick-25': { questions: 25, duration: 25, correct: 1, negative: 0, options: 4 },
        'standard-50': { questions: 50, duration: 60, correct: 1, negative: 0, options: 4 },
        ctet: { questions: 150, duration: 150, correct: 1, negative: 0, options: 4 },
        upsc: { questions: 100, duration: 120, correct: 2, negative: 0.66, options: 4 },
        neet: { questions: 180, duration: 180, correct: 4, negative: 1, options: 4 },
      };
      const preset = presets[presetId];
      if (!preset) return;
      setLocalTotalQ(preset.questions);
      setLocalDurationMin(preset.duration);
      setLocalMarksCorrect(preset.correct);
      setLocalNegativeMarks(preset.negative);
      setLocalOptionsCount(preset.options);
    };

    return (
      <>
        <MobilePrototypePage
          routeLabel="/pyq/local-practice"
          title="Upload your question paper"
          description="Choose your own PDF, then configure the OMR response sheet."
          onBack={() => onNavigate('pyq')}
        >
          <section className="space-y-4 rounded-[18px] border border-[#e2e8f1] bg-white p-5">
            <label className="block cursor-pointer rounded-[16px] border-2 border-dashed border-[#b9d0f7] bg-[#e9f0ff]/60 px-4 py-6 text-center">
              <FileUp className="mx-auto h-7 w-7 text-[#2463eb]" />
              <span className="mt-3 block text-[16px] font-bold text-[#17243e]">Choose question paper PDF</span>
              <span className="mt-1 block break-all text-[13px] font-medium text-[#66748a]">
                {localPdfName ? `${localPdfName} (${((localPdfBytes?.byteLength || 0) / 1024).toFixed(1)} KB)` : 'No file chosen'}
              </span>
              <span className="mt-2 block text-[13px] font-semibold text-[#2463eb]">Stays on your device. No server upload.</span>
              <input type="file" accept="application/pdf,.pdf" onChange={handleSelectLocalPdf} className="sr-only" />
            </label>

            <label className="block">
              <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Exam preset</span>
              <select value={localPreset} onChange={(event) => applyLocalPreset(event.target.value)} className={mobileInputClass}>
                <option value="custom">Custom</option>
                <option value="quick-25">Quick 25</option>
                <option value="standard-50">Standard 50</option>
                <option value="ctet">CTET 150</option>
                <option value="upsc">UPSC 100</option>
                <option value="neet">NEET 180</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Test name</span>
              <input type="text" value={localTitle} onChange={(event) => setLocalTitle(event.target.value)} className={mobileInputClass} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Questions</span>
                <input type="number" min={5} max={200} inputMode="numeric" value={localTotalQ} onChange={(event) => { setLocalPreset('custom'); setLocalTotalQ(parseInt(event.target.value, 10) || 50); }} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Options</span>
                <select value={localOptionsCount} onChange={(event) => setLocalOptionsCount(([4, 5, 6] as const).includes(parseInt(event.target.value, 10) as 4 | 5 | 6) ? (parseInt(event.target.value, 10) as 4 | 5 | 6) : 4)} className={mobileInputClass}>
                  <option value={4}>A–D (4)</option>
                  <option value={5}>A–E (5)</option>
                  <option value={6}>A–F (6)</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Duration (minutes)</span>
                <input type="number" min={1} max={360} inputMode="numeric" value={localDurationMin} onChange={(event) => { setLocalPreset('custom'); setLocalDurationMin(parseInt(event.target.value, 10) || 60); }} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Correct marks</span>
                <input type="number" step="0.25" min={0.25} inputMode="decimal" value={localMarksCorrect} onChange={(event) => { setLocalPreset('custom'); setLocalMarksCorrect(parseFloat(event.target.value) || 1); }} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Wrong deduction</span>
                <input type="number" step="0.05" min={0} inputMode="decimal" value={localNegativeMarks} onChange={(event) => { setLocalPreset('custom'); setLocalNegativeMarks(parseFloat(event.target.value) || 0); }} className={mobileInputClass} />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Dropped questions</span>
                <select value={localDroppedPolicy} onChange={(event) => setLocalDroppedPolicy(event.target.value as DroppedQuestionPolicy)} className={mobileInputClass}>
                  <option value="bonus_all">Bonus to all</option>
                  <option value="bonus_attempted">Bonus if attempted</option>
                  <option value="exclude_from_max">Exclude from max</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-2 block text-[14px] font-bold text-[#17243e]">Answer key (optional)</span>
              <textarea
                rows={4}
                value={localBulkKeyText}
                onChange={(event) => setLocalBulkKeyText(event.target.value)}
                aria-invalid={localKeyValidation.errors.length > 0}
                placeholder="1:A, 2:B|C, 3:ALL, 4:DROPPED"
                className="w-full rounded-[13px] border border-[#dbe4f0] bg-[#f5f7fb] px-4 py-3 font-mono text-[13px] text-[#17243e] outline-none placeholder:text-[#8a97aa] focus:border-[#2463eb] focus:bg-white"
              />
            </label>
            {localKeyValidation.errors.length > 0 ? (
              <p role="alert" className="rounded-[13px] bg-red-50 px-3.5 py-3 text-[13px] font-semibold leading-relaxed text-red-700">
                Answer key me {localKeyValidation.errors.length} error hai. Pehla: {localKeyValidation.errors[0]}
              </p>
            ) : localKeyValidation.status === 'complete' ? (
              <MobileInfoStrip>Complete answer key — all {localKeyValidation.totalQ} questions evaluable.</MobileInfoStrip>
            ) : localKeyValidation.status === 'partial' ? (
              <MobileInfoStrip>Partial answer key — {localKeyValidation.keyedCount} of {localKeyValidation.totalQ} evaluable.</MobileInfoStrip>
            ) : (
              <MobileInfoStrip>Answer key nahi doge to score ki jagah response aur time summary milega.</MobileInfoStrip>
            )}
            <button
              type="button"
              disabled={!localPdfBytes || localKeyValidation.errors.length > 0}
              onClick={handleStartLocalPractice}
              className={`${mobilePrimaryButtonClass} w-full`}
            >
              Start split-view practice
            </button>
          </section>
        </MobilePrototypePage>
      <div className="hidden min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6 lg:px-8 md:block">
        <div className="max-w-3xl mx-auto space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('pyq')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1E1B4B] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to PYQ Library
          </button>

          <div className="ow-card p-6 sm:p-8 space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1E1B4B]">
                <Lock className="w-3.5 h-3.5 text-[#C2410C]" />
                100% Browser-Local &amp; Free
              </div>
              <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
                Practice Your Own Paper
              </h1>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Open any question paper PDF stored on your phone or computer alongside our timed
                Digital OMR Sheet.
              </p>
            </div>

            {/* Privacy Guarantee Banner */}
            <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200/80 flex items-start gap-3 text-xs text-slate-800">
              <ShieldCheck className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-slate-900">Zero Upload Privacy Guarantee</div>
                <p className="mt-0.5 text-slate-700 leading-relaxed">
                  Your PDF is read directly into local browser memory using PDF.js. It is{' '}
                  <strong>never uploaded</strong> to any server, cloud bucket, or database.
                </p>
              </div>
            </div>

            {/* Step 1: Select Local PDF */}
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">
                  1. Select Your Question Paper PDF
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {localPdfName
                    ? `Selected: ${localPdfName} (${((localPdfBytes?.byteLength || 0) / 1024).toFixed(1)} KB)`
                    : 'Choose any .pdf file from your device.'}
                </p>
              </div>
              <label className="ow-btn-brand px-4 py-2.5 text-xs shrink-0">
                <FileUp className="w-4 h-4" />
                {localPdfBytes ? 'Change PDF' : 'Choose Local PDF'}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleSelectLocalPdf}
                  className="hidden"
                />
              </label>
            </div>

            {/* Step 2: Configure Exam */}
            <div className="space-y-4">
              <div className="text-sm font-bold text-slate-900">2. Configure Practice Sheet</div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Practice Session Title
                </label>
                <input
                  type="text"
                  value={localTitle}
                  onChange={(e) => setLocalTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Questions
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={localTotalQ}
                    onChange={(e) => setLocalTotalQ(parseInt(e.target.value, 10) || 50)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Minutes
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={localDurationMin}
                    onChange={(e) => setLocalDurationMin(parseInt(e.target.value, 10) || 60)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    +Correct
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    value={localMarksCorrect}
                    onChange={(e) => setLocalMarksCorrect(parseFloat(e.target.value) || 1)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    -Negative
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    value={localNegativeMarks}
                    onChange={(e) => setLocalNegativeMarks(parseFloat(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Options
                  </label>
                  <select
                    value={localOptionsCount}
                    onChange={(e) =>
                      setLocalOptionsCount(
                        ([4, 5, 6] as const).includes(
                          parseInt(e.target.value, 10) as 4 | 5 | 6
                        )
                          ? (parseInt(e.target.value, 10) as 4 | 5 | 6)
                          : 4
                      )
                    }
                    className="w-full px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value={4}>A–D (4)</option>
                    <option value={5}>A–E (5)</option>
                    <option value={6}>A–F (6)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Dropped Question Policy
                </label>
                <select
                  value={localDroppedPolicy}
                  onChange={(e) => setLocalDroppedPolicy(e.target.value as DroppedQuestionPolicy)}
                  className="w-full max-w-md px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="bonus_all">Bonus to All Candidates</option>
                  <option value="bonus_attempted">Bonus to Attempted Candidates Only</option>
                  <option value="exclude_from_max">Exclude Dropped from Maximum Marks</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Optional Answer Key for Instant Scoring (format:{' '}
                  <code>
                    {localOptionsCount === 6
                      ? '1:A, 2:F, 3:A|F, 4:ALL, 5:DELETED'
                      : localOptionsCount === 5
                        ? '1:A, 2:E, 3:A|E, 4:ALL, 5:DELETED'
                        : '1:A, 2:B|C, 3:ALL, 4:DROPPED'}
                  </code>
                  )
                </label>
                <textarea
                  rows={3}
                  value={localBulkKeyText}
                  onChange={(e) => setLocalBulkKeyText(e.target.value)}
                  aria-invalid={localKeyValidation.errors.length > 0}
                  placeholder="Optional — paste answer key pairs to get instant score calculation, or leave blank to practice timed bubbling only."
                  className={`w-full px-3 py-2 text-xs font-mono border rounded-lg ${
                    localKeyValidation.errors.length > 0
                      ? 'border-rose-400 bg-rose-50/40 focus:outline-none focus:ring-2 focus:ring-rose-200'
                      : 'border-slate-300'
                  }`}
                />
                {localKeyValidation.errors.length > 0 ? (
                  <div
                    role="alert"
                    className="mt-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 space-y-1"
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>
                        Invalid answer key ({localKeyValidation.errors.length}{' '}
                        {localKeyValidation.errors.length === 1 ? 'error' : 'errors'}) — fix before starting:
                      </span>
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 pl-0.5">
                      {localKeyValidation.errors.slice(0, 6).map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                    {localKeyValidation.errors.length > 6 && (
                      <div className="text-[10px] font-semibold text-rose-700">
                        +{localKeyValidation.errors.length - 6} more error(s)
                      </div>
                    )}
                  </div>
                ) : localKeyValidation.status === 'complete' ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Complete Answer Key: All {localKeyValidation.totalQ} questions evaluable.
                  </p>
                ) : localKeyValidation.status === 'partial' ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Partial Answer Key: {localKeyValidation.keyedCount} of {localKeyValidation.totalQ} evaluable — remaining{' '}
                    {localKeyValidation.remainingCount} will be marked <strong>Not Evaluated</strong> (excluded from max score).
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-600">
                    No answer key — submission generates a <strong>Response &amp; Time Summary</strong> (answered count, blank count, marked options, and time taken) — no score is calculated.
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                disabled={!localPdfBytes || localKeyValidation.errors.length > 0}
                onClick={handleStartLocalPractice}
                className="ow-btn-primary px-6 py-3 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <PlayCircle className="w-5 h-5" />
                Start Split-View Practice
              </button>
            </div>
          </div>
        </div>
      </div>
      </>
    );
  }

  // 5. Active Split-View (Desktop) & Two-Tab (Mobile) Exam Workspace
  if (!activePaper) return null;

  const isDemo = activePaper.isDemonstration || activePaper.paperType === 'demonstration';
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = Math.max(0, activePaper.totalQuestions - answeredCount);
  const timerUrgent = remainingSeconds <= 60;
  const timerWarn = !timerUrgent && remainingSeconds <= 300;

  const rawPdfSrc =
    activePaper.pdfSourceType === 'external'
      ? activePaper.externalPdfUrl
      : activePaper.pdfUrl;

  // PDF src hi na ho (key-only / Supabase summary) to khaali viewer kabhi
  // mat kholo — text panel ya branded-PDF card dikhega.
  const isOfficialLinkOnly =
    mode === 'published' &&
    (activePaper.pdfSourceType === 'none' ||
      activePaper.redistributionPermission === 'official_link_only' ||
      !rawPdfSrc);

  const pdfSrc = isOfficialLinkOnly ? '' : rawPdfSrc;

  // PDF src na ho to apne data ka question text left panel me dikhao:
  // Supabase mode me get_paper_questions RPC se hydrated record, Firebase
  // mode me answerKey entries ka text. Official/source link nahi dikhega.
  const ownTextQuestions =
    mode === 'published' && !pdfSrc
      ? extractBrandedPdfData(activePaper as unknown as Record<string, any>).questions.filter(
          (q) => (q.textEn || '').trim() || (q.textHi || '').trim()
        )
      : [];
  // Apna text na ho to sibling CBT ka text (isi paper ka dusra version).
  const isSiblingText =
    ownTextQuestions.length === 0 &&
    siblingForKey.startsWith(`${activePaper.id}:`) &&
    siblingQuestions.length > 0;
  const textQuestions = isSiblingText ? siblingQuestions : ownTextQuestions;

  // OMRWallah-branded PDF download (demo register ke baad free, paid pass par).
  const handleBrandedPdfDownload = async () => {
    if (isDownloadingBrandedPdf || mode !== 'published') return;
    if (!authCtx?.user && !workspaceUser) {
      showToast('Pehle free register karo, fir OMRWallah PDF download karo.', 'info');
      onNavigate('register');
      return;
    }
    setIsDownloadingBrandedPdf(true);
    try {
      await downloadBrandedPdfForPaper(activePaper as unknown as Record<string, any>, {
        isRegistered: true,
      });
      // Dashboard Downloads me paper PDF bhi gina jaye (pehle sirf
      // result PDF record hota tha, isliye download ke baad bhi 0).
      recordStudentPdfDownload(
        {
          resultId: activePaper.id,
          title: activePaper.title,
          examName: activePaper.examName,
          mode: 'pyq',
          fileName: `${activePaper.slug}-omrwallah-paper.pdf`,
          scoreSummary: 'Question Paper PDF + OMR Sheet',
        },
        ownerScope
      );
      showToast('OMRWallah PDF download ho gaya.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'PDF download nahi ho paaya. Dobara try karein.',
        'error'
      );
    } finally {
      setIsDownloadingBrandedPdf(false);
    }
  };

  const renderOmrPanel = () => (
    <div className="h-full flex flex-col bg-white overflow-hidden">
      {/* OMR Header Counters */}
      <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-slate-900 truncate">Digital OMR Sheet</span>
            <button
              type="button"
              onClick={() => setAutoNext((prev) => !prev)}
              aria-pressed={autoNext}
              title="Automatically jump to the next question after marking a bubble"
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer shrink-0 ${
                autoNext
                  ? 'bg-[#047857] text-white border-[#047857]'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
              }`}
            >
              Auto-Next: {autoNext ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="flex items-center gap-3 tabular-nums shrink-0">
            <span className="text-[#047857] font-semibold">
              Answered: <strong>{answeredCount}</strong>
            </span>
            <span className="text-slate-600">
              Left: <strong>{unansweredCount}</strong>
            </span>
          </div>
        </div>

        {/* Section Tabs */}
        {Array.isArray(activePaper.sections) && activePaper.sections.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveSectionId('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                activeSectionId === 'all'
                  ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              All ({activePaper.totalQuestions})
            </button>
            {activePaper.sections.map((sec) => {
              let secAnswered = 0;
              for (let q = sec.startQ; q <= sec.endQ; q++) {
                if (answers[q]) secAnswered++;
              }
              const secTotal = sec.endQ - sec.startQ + 1;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSectionId(sec.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    activeSectionId === sec.id
                      ? 'bg-[#1E1B4B] text-white border-[#1E1B4B]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {sec.subject || sec.name} ({secAnswered}/{secTotal})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable Bubble Rows */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 divide-y divide-slate-100">
        {visibleQuestionNumbers.map((qNo) => {
          const marked = answers[qNo];
          const isActiveRow = currentQuestion === qNo;
          return (
            <div
              key={qNo}
              data-omr-qno={qNo}
              onClick={() => setCurrentQuestion(qNo)}
              className={`py-2 px-2 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                isActiveRow ? 'bg-emerald-50/80 ring-1 ring-emerald-200/80' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-[44px]">
                <span
                  className={`text-xs font-bold tabular-nums ${
                    marked ? 'text-[#1E1B4B]' : 'text-slate-700'
                  }`}
                >
                  Q{qNo}
                </span>
              </div>

              {(() => {
                const effectiveOptionLabels =
                  activePaper.optionLabels && activePaper.optionLabels.length >= 4
                    ? activePaper.optionLabels
                    : ['A', 'B', 'C', 'D', 'E', 'F'].slice(
                        0,
                        activePaper.optionsCount === 6 || activePaper.optionsCount === 5
                          ? activePaper.optionsCount
                          : 4
                      );
                const isFiveOption = effectiveOptionLabels.length >= 5;
                const isSixOption = effectiveOptionLabels.length >= 6;
                return (
                  <div
                    className={`flex items-center flex-1 justify-center ${
                      isSixOption
                        ? 'gap-1 sm:gap-1.5'
                        : isFiveOption
                          ? 'gap-1.5 sm:gap-2'
                          : 'gap-2 sm:gap-2.5'
                    }`}
                  >
                    {effectiveOptionLabels.map((opt) => {
                      const selected = marked === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectOption(qNo, opt);
                          }}
                          aria-label={`Question ${qNo} Option ${opt}`}
                          aria-pressed={selected}
                          className={`${
                            isSixOption
                              ? 'w-7 h-7 sm:w-8 sm:h-8'
                              : isFiveOption
                                ? 'w-8 h-8'
                                : 'w-9 h-9 sm:w-8 sm:h-8'
                          } rounded-full text-xs font-bold border-2 transition-all flex items-center justify-center cursor-pointer ${
                            selected
                              ? 'bg-[#1E1B4B] border-[#1E1B4B] text-white shadow-sm scale-105'
                              : 'bg-white border-slate-300 text-slate-700 hover:border-[#1E1B4B] hover:text-[#1E1B4B]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              <button
                type="button"
                disabled={!marked}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClearSingleResponse(qNo);
                }}
                aria-label={`Clear response for question ${qNo}`}
                title="Clear response"
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-slate-400 transition-colors cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Bottom Utility Bar */}
      <div className="px-3.5 py-2.5 border-t border-slate-200 bg-white shrink-0 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={answeredCount === 0}
          onClick={() => setShowClearAllModal(true)}
          className="ow-btn-secondary px-3 py-2 text-xs disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear All
        </button>

        <button
          type="button"
          onClick={() => setShowSubmitModal(true)}
          className="ow-btn-primary px-4 py-2 text-xs"
        >
          <Send className="w-3.5 h-3.5" />
          Submit Test ({answeredCount}/{activePaper.totalQuestions})
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-slate-100 overflow-hidden">
      {/* Top Examination Bar */}
      <header className="h-14 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() =>
              onNavigate(
                mode === 'published' ? `pyq/${activePaper.examSlug}/${activePaper.slug}` : 'pyq'
              )
            }
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0 cursor-pointer"
            title="Exit practice view (progress stays saved)"
            aria-label="Exit practice view"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {activePaper.title}
              </h1>
              {isDemo && (
                <span className="hidden md:inline-block shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                  Demo / Not Official PYQ
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:flex items-center gap-2">
              <span>{activePaper.language}</span>
              <span>•</span>
              <span className="tabular-nums">
                +{activePaper.marksPerCorrect}/-{Math.abs(activePaper.negativeMarks)}
              </span>
              {mode === 'local' && (
                <>
                  <span>•</span>
                  <span className="text-[#1E1B4B] font-semibold">Local Browser Only</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Live Timer + Instructions + Submit */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-bold tabular-nums ${
              timerUrgent
                ? 'bg-rose-50 border-rose-300 text-rose-700'
                : timerWarn
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-indigo-50 border-indigo-200 text-[#1E1B4B]'
            }`}
            aria-label="Remaining time"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{formatDurationSeconds(remainingSeconds)}</span>
          </div>

          {mode === 'published' && (
            <button
              type="button"
              onClick={handleBrandedPdfDownload}
              disabled={isDownloadingBrandedPdf}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              title="OMRWallah PDF Download"
              aria-label="OMRWallah PDF Download"
            >
              {isDownloadingBrandedPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span className="hidden md:inline">OMRWallah PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowInstructionsModal(true)}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            title="Exam Instructions"
            aria-label="Exam Instructions"
          >
            <HelpCircle className="w-4 h-4" />
            <span className="hidden md:inline">Instructions</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="ow-btn-primary px-3 sm:px-4 py-1.5 text-xs sm:text-sm"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit</span>
          </button>
        </div>
      </header>

      {/* Mobile Demo Strip (if demo on small screens) */}
      {isDemo && (
        <div className="md:hidden bg-amber-50 border-b border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-900 text-center shrink-0">
          Demonstration / Sample — Not an Official PYQ
        </div>
      )}

      {/* Mobile Two-Tab Bar (< lg) */}
      <div className="lg:hidden bg-white border-b border-slate-200 grid grid-cols-2 shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('pdf')}
          className={`py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            mobileTab === 'pdf'
              ? 'border-[#1E1B4B] text-[#1E1B4B] bg-indigo-50/40'
              : 'border-transparent text-slate-600'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Question Paper (p.{pdfPage})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('omr')}
          className={`py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            mobileTab === 'omr'
              ? 'border-[#1E1B4B] text-[#1E1B4B] bg-indigo-50/40'
              : 'border-transparent text-slate-600'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          OMR Sheet ({answeredCount}/{activePaper.totalQuestions})
        </button>
      </div>

      {/* Main Split-View Body (Desktop side-by-side; Mobile keeps both mounted via CSS so PDF & OMR state/page/scroll NEVER reset) */}
      <div className="flex-1 min-h-0 flex lg:grid lg:grid-cols-12 overflow-hidden">
        {/* Left Panel: question text (apna data) / branded PDF card / PDF viewer */}
        <section
          className={`${
            mobileTab === 'pdf' ? 'flex' : 'hidden'
          } lg:flex lg:col-span-7 flex-col min-h-0 w-full h-full p-2 sm:p-3 overflow-hidden`}
        >
          {textQuestions.length > 0 ? (
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              {/* Paper PDF | Questions toggle — OMR right side sticky panel me rehta hai */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setPaperView('pdf')}
                    aria-pressed={paperView === 'pdf'}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      paperView === 'pdf'
                        ? 'bg-[#1E1B4B] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Paper PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperView('text')}
                    aria-pressed={paperView === 'text'}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      paperView === 'text'
                        ? 'bg-[#1E1B4B] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Questions
                  </button>
                </div>
                <span className="hidden sm:inline text-[11px] text-slate-500">
                  Paper dekhkar saath wali OMR me bubble bharo. Answer key submit ke baad milegi.
                  {isSiblingText
                    ? ` Paper text isi paper ke CBT version se hai (${textQuestions.length}/${activePaper.totalQuestions} questions).`
                    : ''}
                </span>
              </div>
              {paperView === 'pdf' ? (
                isBuildingPreviewPdf || (!previewPdfBytes && !previewPdfError) ? (
                  <div className="flex-1 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-xs text-slate-600 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    OMRWallah paper PDF ban raha hai…
                  </div>
                ) : previewPdfError ? (
                  <div className="flex-1 flex flex-col items-center justify-center bg-white border border-slate-200 rounded-xl p-6 text-center gap-3">
                    <p className="text-xs sm:text-sm text-slate-600">{previewPdfError}</p>
                    <button
                      type="button"
                      onClick={() => setPaperView('text')}
                      className="ow-btn-primary px-4 py-2 text-xs"
                    >
                      Questions Dekho
                    </button>
                  </div>
                ) : (
                  <Suspense
                    fallback={
                      <div className="flex-1 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-xs text-slate-600">
                        Loading Question Paper PDF viewer…
                      </div>
                    }
                  >
                    <LazyPdfViewer
                      data={previewPdfBytes}
                      title={activePaper.title}
                      allowDownload={false}
                      downloadFileName={activePaper.pdfFileName || `${activePaper.slug}.pdf`}
                      currentPage={pdfPage}
                      onPageChange={setPdfPage}
                      zoom={pdfZoom}
                      onZoomChange={setPdfZoom}
                      compact
                      className="flex-1 min-h-0"
                    />
                  </Suspense>
                )
              ) : (
            <div className="flex-1 overflow-y-auto bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5">
              {textQuestions.map((q) => (
                <div
                  key={q.questionNo}
                  className={`rounded-lg border p-3 sm:p-4 space-y-2 ${
                    currentQuestion === q.questionNo
                      ? 'border-[#1E1B4B] bg-indigo-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCurrentQuestion(q.questionNo)}
                    className="text-xs font-bold text-[#1E1B4B] cursor-pointer"
                  >
                    Question {q.questionNo}
                    {answers[q.questionNo] ? ` • Marked ${answers[q.questionNo]}` : ''}
                  </button>
                  {q.textEn && (
                    <p className="text-sm text-slate-800 whitespace-pre-wrap">{q.textEn}</p>
                  )}
                  {q.textHi && (
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{q.textHi}</p>
                  )}
                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <ul className="space-y-1 text-sm text-slate-700">
                      {q.options.map((opt) => (
                        <li key={opt.label}>
                          <strong>{opt.label}.</strong>{' '}
                          {[opt.textEn, opt.textHi].filter(Boolean).join(' / ')}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
              )}
            </div>
          ) : isOfficialLinkOnly ? (
            <div className="flex-1 flex items-center justify-center bg-white border border-slate-200 rounded-xl p-6 sm:p-8 overflow-y-auto">
              <div className="max-w-md w-full space-y-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center mx-auto">
                  <Download className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    OMRWallah PDF — Answer Key + OMR Sheet
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Is paper ka question text uplabdh nahi hai (key-only paper), isliye paper
                    PDF preview yahan nahi dikh sakta. OMRWallah-branded PDF download karein —
                    usme OMR bubble sheet aur poori answer key milegi. Agar aapke paas paper
                    hai to saath wali Digital OMR Sheet par practice jaari rakhein.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBrandedPdfDownload}
                  disabled={isDownloadingBrandedPdf}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 ow-btn-primary text-xs sm:text-sm w-full disabled:opacity-60"
                >
                  {isDownloadingBrandedPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {isDownloadingBrandedPdf
                      ? 'OMRWallah PDF ban raha hai...'
                      : 'OMRWallah PDF Download'}
                  </span>
                </button>
                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-2">
                  <p>
                    Have your own downloaded copy? You can also practice privately in browser memory
                    using{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('pyq/local-practice')}
                      className="text-[#1E1B4B] font-bold hover:underline cursor-pointer"
                    >
                      Local PDF Practice
                    </button>
                    .
                  </p>
                  {activePaper.sourceAttribution && (
                    <p className="text-slate-500 italic">{activePaper.sourceAttribution}</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-xs text-slate-600">
                  Loading Question Paper PDF viewer…
                </div>
              }
            >
              <LazyPdfViewer
                src={mode === 'published' ? pdfSrc : undefined}
                data={mode === 'local' ? localPdfBytes : undefined}
                title={activePaper.title}
                allowDownload={false}
                downloadFileName={activePaper.pdfFileName || `${activePaper.slug}.pdf`}
                currentPage={pdfPage}
                onPageChange={setPdfPage}
                zoom={pdfZoom}
                onZoomChange={setPdfZoom}
                compact
                className="flex-1 min-h-0"
              />
            </Suspense>
          )}
        </section>

        {/* Right Panel: Digital OMR Sheet */}
        <section
          className={`${
            mobileTab === 'omr' ? 'flex' : 'hidden'
          } lg:flex lg:col-span-5 flex-col min-h-0 w-full h-full lg:border-l border-slate-200 overflow-hidden`}
        >
          {renderOmrPanel()}
        </section>
      </div>

      {/* Instructions Modal */}
      {showInstructionsModal && (
        <div className="fixed inset-0 z-[110] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[80vh] overflow-y-auto shadow-xl border border-slate-200">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div className="font-bold text-slate-900 text-sm">Examination Instructions</div>
              <button
                type="button"
                onClick={() => setShowInstructionsModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs sm:text-sm text-slate-700">
              <ul className="list-disc pl-5 space-y-1.5">
                {activePaper.instructions.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
                Marking: +{activePaper.marksPerCorrect} correct, -{Math.abs(activePaper.negativeMarks)}{' '}
                incorrect, 0 unattempted.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-[110] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-slate-200 space-y-4">
            <div className="font-bold text-slate-900 text-base">Clear All Marked Responses?</div>
            <p className="text-xs sm:text-sm text-slate-600">
              This will remove all <strong>{answeredCount}</strong> marked bubbles on your OMR
              sheet. Your timer will continue running.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearAllModal(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submission Summary / Zero-Answer Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-[110] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              {answeredCount === 0 ? (
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center shrink-0">
                  <Send className="w-5 h-5" />
                </div>
              )}
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {answeredCount === 0 ? 'Submit With Zero Answers?' : 'Confirm Test Submission'}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {answeredCount === 0
                    ? 'You have not marked any answer bubble yet. Are you sure you want to submit an empty OMR sheet?'
                    : 'Review your attempt summary before finalizing your scorecard.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <div className="text-slate-500">Answered</div>
                <div className="text-lg font-bold text-[#1E1B4B] tabular-nums">{answeredCount}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <div className="text-slate-500">Unanswered</div>
                <div className="text-lg font-bold text-slate-700 tabular-nums">
                  {unansweredCount}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <div className="text-slate-500">Time Left</div>
                <div className="text-lg font-bold text-slate-900 tabular-nums">
                  {formatDurationSeconds(remainingSeconds)}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="ow-btn-secondary px-4 py-2 text-xs"
              >
                Continue Practice
              </button>
              <button
                type="button"
                onClick={() => finalizeSubmission('manual')}
                className="ow-btn-primary px-4 py-2 text-xs"
              >
                Submit &amp; View Scorecard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PYQPracticeWorkspace;
