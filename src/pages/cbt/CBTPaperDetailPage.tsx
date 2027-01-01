import { getTestPassPrice, testPassPriceTextLabel } from '../../lib/testPassOffer';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Languages,
  Layers,
  Lock,
  Monitor,
  Play,
  ShieldCheck,
  CheckCircle2,
  Info,
  FileText,
} from 'lucide-react';
import { getPublishedCBTPaperBySlug } from '../../services/cbtDataService';
import { listPublishedPYQPapers } from '../../services/pyqDataService';
import { findSiblingCbtPaper } from '../../utils/siblingPaper';
import { isAndroidApp } from '../../utils/appContext';
import { paperContentType } from '../../components/common/PaperContentTypeBadge';
import {
  MobileBadge,
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSectionTitle,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../../components/common/MobilePrototype';
import {
  fetchPublishedPaperDetailFromCacheOrServer,
  hydratePaperWithTestPassAuth,
  isPaperServerAuthorized,
  isPublicCatalogQuotaDegraded,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { describeDroppedPolicy } from '../../utils/unifiedScoringEngine';
import { trackEvent } from '../../utils/analytics';
import { BookmarkButton } from '../../components/common/BookmarkButton';
import { getRequiredPassPlanClient, isPaperDetailUnlocked } from '../../utils/testPassAccess';
import { findManifestPaper } from '../../utils/manifestPaper';
import { ManifestPaperInfo } from '../../components/common/ManifestPaperInfo';
import { useOptionalAuth } from '../../context/AuthContext';
import { isSupabaseActive } from '../../lib/supabase';

interface CBTPaperDetailPageProps {
  examSlug: string;
  paperSlug: string;
  onNavigate: (route: string) => void;
}

export const CBTPaperDetailPage: React.FC<CBTPaperDetailPageProps> = ({
  examSlug,
  paperSlug,
  onNavigate,
}) => {
  const authCtx = useOptionalAuth();
  const [cmsVersion, setCmsVersion] = useState<number>(0);
  const [isHydratingPaper, setIsHydratingPaper] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const passAttemptKeyRef = useRef<string>('');
  const isMountedRef = useRef(true);
  const activeAttemptKeyRef = useRef('');
  const [authorizedForKey, setAuthorizedForKey] = useState<string>('');
  const [passCheckError, setPassCheckError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const paper = useMemo(
    () => getPublishedCBTPaperBySlug(examSlug, paperSlug),
    [examSlug, paperSlug, cmsVersion]
  );

  // Supabase mode me login ke baad paper access dobara check ho, isliye
  // attemptKey me uid; flag OFF par key bilkul purani wali.
  const attemptKey = `${examSlug}:${paperSlug}:${retryNonce}${
    isSupabaseActive() ? `:${authCtx?.user?.uid || 'guest'}` : ''
  }`;
  activeAttemptKeyRef.current = attemptKey;
  const isSummaryOnly = Boolean(
    paper && (paper as unknown as { __catalogSummary?: boolean }).__catalogSummary === true
  );
  const isServerUnlocked = Boolean(
    (paper && isPaperServerAuthorized('cbt', examSlug, paperSlug)) ||
      (authorizedForKey && authorizedForKey === attemptKey)
  );
  const isUnlocked = isPaperDetailUnlocked(paper as unknown as Record<string, any>, isServerUnlocked);
  const isPassLocked = Boolean(paper && !isUnlocked);
  const siblingPyqPaper = useMemo(
    () => (paper ? findSiblingCbtPaper(paper, listPublishedPYQPapers()) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paper, cmsVersion]
  );

  useEffect(() => {
    if (!examSlug || !paperSlug) return;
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
  }, [examSlug, paperSlug, isSummaryOnly, isUnlocked, isPassLocked, attemptKey, retryNonce, Boolean(paper)]);

  // Har detail view par fire ho — paper load ho ya locked/manifest state
  // dikhe, dono me. Pehle sirf paper object aane par fire hota tha, isliye
  // cbt_viewed starters se kam dikhta tha. Ek route-view par ek baar.
  const viewedPaperKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const viewKey = `${examSlug}/${paperSlug}`;
    if (viewedPaperKeyRef.current === viewKey) return;
    const manifestEntry = findManifestPaper('cbt', examSlug, paperSlug);
    if (!paper && !manifestEntry) return;
    viewedPaperKeyRef.current = viewKey;
    trackEvent('cbt_viewed', {
      exam_slug: examSlug,
      paper_id: paper?.id,
      paper_slug: paperSlug,
      paper_type: paper?.paperType,
      is_demo:
        paper?.isDemonstration || manifestEntry?.isFreeDemo ? 'true' : 'false',
      action_type: 'detail_view',
    });
  }, [examSlug, paperSlug, paper]);

  if (!paper) {
    if (isHydratingPaper) {
      return (
        <div className="min-h-[65vh] flex items-center justify-center p-6 bg-[#F8FAFC]">
          <div className="max-w-md w-full ow-card p-8 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
            <h1 className="text-lg font-extrabold text-slate-900">Loading CBT Paper...</h1>
            <p className="text-sm text-slate-600">Fetching exam snapshot from cache.</p>
          </div>
        </div>
      );
    }

    const quotaDegraded = isPublicCatalogQuotaDegraded();
    const manifestPaper = findManifestPaper('cbt', examSlug, paperSlug);

    // Known published paper lekin catalog abhi load nahi hua: sahi title +
    // Test Pass locked state dikhao, "Not Available" nahi.
    if (manifestPaper && !quotaDegraded) {
      const manifestTitle = manifestPaper.title || 'CBT Paper';
      const isManifestFreeDemo = manifestPaper.isFreeDemo === true;
      const manifestRequiredPlan = getRequiredPassPlanClient({ examSlug });
      const manifestPassLabel =
        manifestRequiredPlan === 'teaching'
          ? `Teaching Pass ${testPassPriceTextLabel('teaching')} (All Govt Pass ${testPassPriceTextLabel('all-govt')} me bhi shamil)`
          : `All Govt Pass ${testPassPriceTextLabel('all-govt')}`;
      const manifestPrice = getTestPassPrice(manifestRequiredPlan);
      const manifestPassShortLabel = manifestPrice.isOffer
        ? `₹${manifestPrice.priceRupees} · New Year Offer`
        : `₹${manifestPrice.priceRupees}`;
      return (
        <div className="min-h-[65vh] flex items-center justify-center p-6 bg-[#F8FAFC]">
          <div className="max-w-2xl w-full ow-card p-8 text-center space-y-4">
            <Monitor className="w-10 h-10 text-[#1E1B4B] mx-auto" />
            <h1 className="text-xl font-extrabold text-slate-900">{manifestTitle}</h1>
            <p className="text-sm text-slate-600">
              {isManifestFreeDemo
                ? 'Yeh is exam ka free demo CBT paper hai. Free registration ke baad aap isse bina payment ke attempt kar sakte hain. Paper load ho raha hai — ek pal ruk kar dobara try karein.'
                : `Yeh CBT paper ${manifestPassLabel} se khulta hai (6 months). Jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai. Agar aapke paas pehle se Test Pass hai to sign in karke dobara try karein.`}
            </p>
            <ManifestPaperInfo paper={manifestPaper} modeLabel="CBT simulator + PDF" />
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="ow-btn-primary px-4 py-2.5 text-sm"
              >
                Paper Load Karo
              </button>
              {!isManifestFreeDemo && (
                <button
                  type="button"
                  onClick={() => onNavigate('test-pass')}
                  className="ow-btn-secondary px-4 py-2.5 text-sm"
                >
                  Test Pass Dekhein ({manifestPassShortLabel})
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('cbt')}
                className="ow-btn-secondary px-4 py-2.5 text-sm"
              >
                <ArrowLeft size={15} /> Back to CBT Library
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-[65vh] flex items-center justify-center p-6 bg-[#F8FAFC]">
        <div className="max-w-lg w-full ow-card p-8 text-center space-y-4">
          {quotaDegraded ? (
            <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          ) : (
            <Monitor className="w-10 h-10 text-slate-300 mx-auto" />
          )}
          <h1 className="text-xl font-extrabold text-slate-900">
            {quotaDegraded
              ? 'Temporarily Busy — Daily Limit Reached'
              : 'CBT Paper Not Available'}
          </h1>
          <p className="text-sm text-slate-600">
            {quotaDegraded
              ? 'Hamara database abhi temporary cooldown par hai. Aapke cached papers aur offline/local practice kaam karte rahenge. Kripya thodi der baad dubara koshish karein.'
              : 'This CBT paper is either unpublished, archived, or does not exist. Only verified published CBT papers are visible in the public library.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {quotaDegraded && (
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="ow-btn-primary px-4 py-2.5 text-sm"
              >
                Try Again
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('cbt')}
              className={`px-4 py-2.5 text-sm ${quotaDegraded ? 'ow-btn-secondary' : 'ow-btn-primary'}`}
            >
              <ArrowLeft size={15} /> Back to CBT Library
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isDemo = paper.isDemonstration || paper.paperType === 'demonstration';
  const isFreeDemoAccess = (paper as unknown as { isFreeDemo?: boolean }).isFreeDemo === true;
  const requiredPassPlan =
    (paper as unknown as { requiredPassPlan?: 'teaching' | 'all-govt' }).requiredPassPlan === 'teaching' ||
    (paper as unknown as { requiredPassPlan?: 'teaching' | 'all-govt' }).requiredPassPlan === 'all-govt'
      ? ((paper as unknown as { requiredPassPlan: 'teaching' | 'all-govt' }).requiredPassPlan)
      : getRequiredPassPlanClient(paper);
  const requiredPassLabel =
    requiredPassPlan === 'teaching'
      ? `Teaching Pass (${testPassPriceTextLabel('teaching')} / 6 months)`
      : `All Govt Exam Pass (${testPassPriceTextLabel('all-govt')} / 6 months)`;

  return (
    <>
      <MobilePrototypePage
        routeLabel={`/cbt/${paper.examSlug}/${paper.slug}`}
        title={paper.title}
        description="Check the content label and exam instructions."
        onBack={() => onNavigate(`cbt/${paper.examSlug}`)}
      >
        <div className="space-y-4">
          <section className="rounded-[14px] border border-[#e3e8f1] bg-white p-4">
            <div className="flex flex-wrap gap-2">
              {isPassLocked ? (
                <MobileBadge tone="pass">{requiredPassPlan === 'teaching' ? 'Teaching Pass' : 'All Govt Pass'}</MobileBadge>
              ) : isFreeDemoAccess ? (
                <MobileBadge tone="free">Free demo</MobileBadge>
              ) : (
                <MobileBadge tone="free">Unlocked</MobileBadge>
              )}
              <MobileBadge>{paperContentType(paper) === 'key-only' ? 'Key-only' : 'Full paper'}</MobileBadge>
              {isDemo && <MobileBadge tone="pass">Sample demo</MobileBadge>}
              {!isDemo && paper.paperType === 'mock' && <MobileBadge>Practice mock</MobileBadge>}
            </div>
            <h2 className="mt-4 text-[20px] font-extrabold leading-tight text-[#1a2436]">Computer-based test</h2>
            <p className="mt-2 text-[14px] font-medium leading-relaxed text-[#5d6b82]">
              Questions, language and palette • {paper.totalQuestions} Qs • {paper.totalMarks} marks • {paper.durationMinutes} min • {paper.year} • {paper.language}
            </p>
            {siblingPyqPaper && siblingPyqPaper.totalQuestions !== paper.totalQuestions && (
              <p className="mt-2 text-[13px] font-semibold leading-relaxed text-[#b76c20]">
                Note: Is CBT me {paper.totalQuestions} sawal hain, jabki OMR version me{' '}
                {siblingPyqPaper.totalQuestions} hain — jo sawal saaf padh nahi sakte the, wo CBT
                me nahi jode gaye. Score sirf in {paper.totalQuestions} sawalo par banta hai.
              </p>
            )}
            {(isDemo || paper.paperType === 'mock') && (
              <p className="mt-2 text-[13px] font-semibold leading-relaxed text-[#b76c20]">
                {isDemo ? 'Demonstration / sample — not an official PYQ.' : 'Original practice mock — not an official exam board paper.'}
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <BookmarkButton
                itemType="cbt"
                itemId={paper.id}
                examSlug={paper.examSlug}
                examName={paper.examName}
                slug={paper.slug}
                title={paper.title}
                route={`cbt/${paper.examSlug}/${paper.slug}`}
                attemptRoute={`cbt/${paper.examSlug}/${paper.slug}/attempt`}
                questionCount={paper.totalQuestions}
                durationMinutes={paper.durationMinutes}
                language={paper.language}
                isDemonstration={isDemo}
                variant="prototype"
                label="Save paper"
                savedLabel="Saved"
                className="w-full"
              />
              <button
                type="button"
                onClick={() => onNavigate(isPassLocked ? 'test-pass' : `cbt/${paper.examSlug}/${paper.slug}/attempt`)}
                className={mobilePrimaryButtonClass}
              >
                {isPassLocked ? 'View Pass' : isFreeDemoAccess ? 'Start demo' : 'Start CBT'}
              </button>
            </div>
            {passCheckError && <p className="mt-3 text-[13px] font-semibold text-red-600">{passCheckError}</p>}
          </section>

          <MobileSectionTitle className="pt-2">Choose exam mode</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow
              icon={<Monitor className="h-5 w-5" />}
              title="Computer-based test"
              subtitle="Questions, language and palette"
              onClick={() => onNavigate(isPassLocked ? 'test-pass' : `cbt/${paper.examSlug}/${paper.slug}/attempt`)}
            />
            <MobileListRow
              icon={<FileText className="h-5 w-5" />}
              title="Digital OMR"
              subtitle={siblingPyqPaper ? 'Split-view question paper and bubbles' : 'Is paper ka OMR version abhi available nahi hai'}
              disabled={!siblingPyqPaper}
              onClick={siblingPyqPaper ? () => onNavigate(`pyq/${siblingPyqPaper.examSlug}/${siblingPyqPaper.slug}`) : undefined}
            />
          </div>
          <MobileInfoStrip>
            {isPassLocked
              ? `Is paper ke liye ${requiredPassLabel} chahiye. Free OMR tools aur local PDF practice free rahenge.`
              : isFreeDemoAccess
                ? 'Ye free demo paper hai. Registration ke baad CBT attempt kar sakte ho.'
                : 'Ye paper tumhare account ke liye unlocked hai.'}
          </MobileInfoStrip>
          <button type="button" onClick={() => onNavigate(`cbt/${paper.examSlug}`)} className={`${mobileSecondaryButtonClass} w-full`}>
            More {paper.examName} CBT papers
          </button>
        </div>
      </MobilePrototypePage>
    <div className="hidden min-h-screen bg-[#F8FAFC] pb-20 md:block">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 mb-5"
          >
            <button type="button" onClick={() => onNavigate('')} className="hover:text-[#1E1B4B] cursor-pointer">
              Home
            </button>
            <ChevronRight size={13} />
            <button type="button" onClick={() => onNavigate('cbt')} className="hover:text-[#1E1B4B] cursor-pointer">
              CBT Library
            </button>
            <ChevronRight size={13} />
            <button
              type="button"
              onClick={() => onNavigate(`cbt/${paper.examSlug}`)}
              className="hover:text-[#1E1B4B] cursor-pointer"
            >
              {paper.examName}
            </button>
            <ChevronRight size={13} />
            <span className="text-slate-900 font-semibold truncate max-w-xs">{paper.title}</span>
          </nav>

          {isDemo && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Demonstration / Sample — Not an Official PYQ:</strong> This CBT paper
                contains original bilingual demonstration questions built to mirror the{' '}
                {paper.examName} exam interface and marking scheme. OMRWallah is an independent
                educational platform not affiliated with any exam authority.
              </div>
            </div>
          )}
          {!isDemo && paper.paperType === 'mock' && (
            <div className="mb-5 p-4 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-start gap-2.5 text-xs sm:text-sm text-[#1E1B4B]">
              <Info className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <div>
                <strong>Original Practice Mock — Not an Official PYQ:</strong> Built for independent
                practice aligned with the {paper.examName} pattern. OMRWallah is not affiliated with
                CBSE, NTA, SSC, UPSC, or any government authority.
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                <span className="text-[#1E1B4B]">{paper.examName}</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-600">{paper.year}</span>
                {paper.paperCode && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="font-mono text-slate-600">{paper.paperCode}</span>
                  </>
                )}
                {isPassLocked ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                    <Lock size={11} />
                    {requiredPassPlan === 'teaching' ? 'TEACHING PASS' : 'ALL GOVT PASS'}
                  </span>
                ) : isFreeDemoAccess ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                    FREE DEMO
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80">
                    TEST PASS UNLOCKED
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {paper.title}
              </h1>
              {paper.hindiTitle && (
                <p className="text-sm text-slate-600 font-medium">{paper.hindiTitle}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
                <span className="inline-flex items-center gap-1">
                  <Languages size={13} className="text-[#1E1B4B]" /> {paper.language}
                </span>
                {Array.isArray(paper.sections) && paper.sections.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Layers size={13} className="text-[#1E1B4B]" /> {paper.sections.length} Sections
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck size={13} className="text-[#1E1B4B]" /> Published Snapshot v
                  {paper.publishedVersionNumber || paper.currentVersion}
                </span>
              </div>
            </div>

            <div className="shrink-0 flex flex-col gap-2 max-w-[260px]">
              {isPassLocked ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('test-pass')}
                    disabled={isAndroidApp()}
                    className="w-full sm:w-auto ow-btn-primary px-6 py-3.5 text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <Lock size={15} />
                    {isAndroidApp() ? 'App me uplabdh nahi hai' : 'Unlock with Test Pass'}
                  </button>
                  <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                    <strong>{requiredPassLabel}</strong> required for this CBT paper. Jin exams ke papers live hain, unme 1 paper free demo hai.
                  </p>
                  {passCheckError && (
                    <p className="text-[11px] text-rose-700 font-medium">{passCheckError}</p>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate(`cbt/${paper.examSlug}/${paper.slug}/attempt`)}
                  className="w-full sm:w-auto ow-btn-primary px-6 py-3.5 text-sm shadow-sm"
                >
                  <Play size={16} />
                  {isFreeDemoAccess ? 'Start Free Demo CBT' : 'Start CBT Exam'}
                </button>
              )}
              <BookmarkButton
                itemType="cbt"
                itemId={paper.id}
                examSlug={paper.examSlug}
                examName={paper.examName}
                slug={paper.slug}
                title={paper.title}
                route={`cbt/${paper.examSlug}/${paper.slug}`}
                attemptRoute={`cbt/${paper.examSlug}/${paper.slug}/attempt`}
                questionCount={paper.totalQuestions}
                durationMinutes={paper.durationMinutes}
                language={paper.language}
                isDemonstration={isDemo}
                className="w-full"
              />
              <p className="text-[11px] text-slate-500 text-center">
                {isFreeDemoAccess ? 'Free demo - free registration ke baad, bina payment' : 'Unlocked paper'} - Auto-saves progress
              </p>
            </div>
          </div>

          {/* Exam Specs Grid */}
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3.5 ow-tabular">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90">
              <div className="text-xs text-slate-500 font-semibold">Total Questions</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {paper.totalQuestions}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90">
              <div className="text-xs text-slate-500 font-semibold">Maximum Marks</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{paper.totalMarks}</div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90">
              <div className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                <Clock size={12} className="text-[#1E1B4B]" /> Duration
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {paper.durationMinutes} min
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90">
              <div className="text-xs text-slate-500 font-semibold">Marking Scheme</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                +{paper.marksPerCorrect} /{' '}
                {Math.abs(paper.negativeMarks) !== 0 ? `-${Math.abs(paper.negativeMarks)}` : '0'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Body Sections */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Section Breakdown */}
        {Array.isArray(paper.sections) && paper.sections.length > 0 && (
        <section className="ow-card overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/90">
            <h2 className="text-base font-extrabold text-slate-900">Section-Wise Structure</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase">
                  <th className="py-3 px-6">Section</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Questions</th>
                  <th className="py-3 px-6 text-right">Marking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(Array.isArray(paper.sections) ? paper.sections : []).map((sec) => {
                  const count = Math.max(0, sec.endQ - sec.startQ + 1);
                  return (
                    <tr key={sec.id}>
                      <td className="py-3.5 px-6 font-bold text-slate-900">{sec.name}</td>
                      <td className="py-3.5 px-4 text-slate-600">{sec.subject}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                        Q{sec.startQ}–Q{sec.endQ} ({count} {count === 1 ? 'Q' : 'Qs'})
                      </td>
                      <td className="py-3.5 px-6 text-right text-xs font-bold ow-tabular">
                        <span className="text-[#15803D]">+{sec.marksPerCorrect}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-rose-600">
                          {Math.abs(sec.negativeMarks) !== 0 ? `-${Math.abs(sec.negativeMarks)}` : '0'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        )}

        {/* Exam Instructions */}
        <section className="ow-card p-6 space-y-3.5">
          <h2 className="text-base font-extrabold text-slate-900">
            CBT Interface &amp; Examination Instructions
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {(paper.instructions || []).map((line, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <CheckCircle2 size={15} className="text-[#1E1B4B] shrink-0 mt-0.5" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200/90 text-xs text-slate-700 flex items-start gap-2">
            <Info size={15} className="text-[#1E1B4B] shrink-0 mt-0.5" />
            <div>
              <strong>Dropped Question Policy:</strong> {describeDroppedPolicy(paper.droppedPolicy)}
            </div>
          </div>
        </section>

        {/* Source Attribution & Independent Platform Note */}
        <section className="ow-card p-6 space-y-2 text-xs text-slate-600">
          <h2 className="text-sm font-extrabold text-slate-900">Source &amp; Content Rights Reference</h2>
          {paper.sourceAttribution &&
          !['none', 'hosted'].includes(paper.sourceAttribution.trim().toLowerCase()) ? (
            <p>{paper.sourceAttribution}</p>
          ) : (
            <p>Published for free educational CBT practice on OMRWallah.</p>
          )}
          {paper.officialSourceUrl && (
            <a
              href={paper.officialSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#1E1B4B] font-bold hover:underline"
            >
              Official Exam Board Portal ({paper.officialSourceUrl})
              <ExternalLink size={12} />
            </a>
          )}
          <p className="text-[11px] text-slate-500 pt-1">
            OMRWallah is an independent educational platform not affiliated with CBSE, NTA, SSC,
            UPSC, IBPS, RRB, or any government authority. Report content or copyright concerns via{' '}
            <button
              type="button"
              onClick={() => onNavigate('copyright-policy')}
              className="text-[#1E1B4B] font-bold hover:underline cursor-pointer"
            >
              Copyright &amp; Content Removal Policy
            </button>{' '}
            or email{' '}
            <a href="mailto:omrwallah@gmail.com" className="text-[#1E1B4B] font-bold hover:underline">
              omrwallah@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
    </>
  );
};
