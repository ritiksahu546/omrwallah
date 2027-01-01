import { getTestPassPrice, testPassPriceTextLabel } from '../../lib/testPassOffer';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Info,
  Languages,
  Loader2,
  Lock,
  PlayCircle,
  ShieldCheck,
  Share2,
  Flag,
} from 'lucide-react';
import { getPublishedPYQPaperBySlug, listPublishedPYQPapers } from '../../services/pyqDataService';
import { listPublishedCBTPapers } from '../../services/cbtDataService';
import { findSiblingCbtPaper } from '../../utils/siblingPaper';
import { isAndroidApp } from '../../utils/appContext';
import {
  fetchPublishedPaperDetailFromCacheOrServer,
  hydratePaperWithTestPassAuth,
  isPaperServerAuthorized,
  isPublicCatalogQuotaDegraded,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { BrandedPdfError, downloadBrandedPdfForPaper } from '../../services/brandedPdfService';
import { describeDroppedPolicy } from '../../utils/unifiedScoringEngine';
import { trackOMREvent } from '../../utils/analytics';
import { BookmarkButton } from '../../components/common/BookmarkButton';
import { getRequiredPassPlanClient, isPaperDetailUnlocked } from '../../utils/testPassAccess';
import { findManifestPaper } from '../../utils/manifestPaper';
import { ManifestPaperInfo } from '../../components/common/ManifestPaperInfo';
import {
  PaperContentTypeBadge,
  paperContentType,
} from '../../components/common/PaperContentTypeBadge';
import { useOptionalAuth } from '../../context/AuthContext';
import {
  MobileBadge,
  MobileInfoStrip,
  MobileListRow,
  MobilePrototypePage,
  MobileSectionTitle,
  mobilePrimaryButtonClass,
  mobileSecondaryButtonClass,
} from '../../components/common/MobilePrototype';
import { isSupabaseActive } from '../../lib/supabase';

interface PYQPaperDetailPageProps {
  examSlug: string;
  paperSlug: string;
  onNavigate: (route: string) => void;
}

export const PYQPaperDetailPage: React.FC<PYQPaperDetailPageProps> = ({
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
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);
  const [descExpanded, setDescExpanded] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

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
    () => getPublishedPYQPaperBySlug(examSlug, paperSlug),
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
    (paper && isPaperServerAuthorized('pyq', examSlug, paperSlug)) ||
      (authorizedForKey && authorizedForKey === attemptKey)
  );
  const isUnlocked = isPaperDetailUnlocked(paper as unknown as Record<string, any>, isServerUnlocked);
  const isPassLocked = Boolean(paper && !isUnlocked);
  const siblingCbtPaper = useMemo(
    () =>
      paper
        ? findSiblingCbtPaper(
            paper,
            listPublishedCBTPapers().filter((c) => paperContentType(c) === 'full')
          )
        : null,
    // cmsVersion catalog load par sibling dobara dhundhne ke liye hai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paper, cmsVersion]
  );
  const hasSiblingText = Boolean(
    paper && paperContentType(paper) === 'key-only' && siblingCbtPaper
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
    fetchPublishedPaperDetailFromCacheOrServer('pyq', examSlug, paperSlug)
      .then((ok) => {
        if (!ok && isCurrent() && passAttemptKeyRef.current !== attemptKey) {
          passAttemptKeyRef.current = attemptKey;
          return hydratePaperWithTestPassAuth('pyq', examSlug, paperSlug)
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
  // pyq_viewed starters se kam dikhta tha. Ek route-view par ek baar.
  const viewedPaperKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const viewKey = `${examSlug}/${paperSlug}`;
    if (viewedPaperKeyRef.current === viewKey) return;
    const manifestEntry = findManifestPaper('pyq', examSlug, paperSlug);
    if (!paper && !manifestEntry) return;
    viewedPaperKeyRef.current = viewKey;
    trackOMREvent('pyq_viewed', {
      exam_id: paper?.examId,
      exam_slug: examSlug,
      exam_category: paper?.categoryId,
      paper_id: paper?.id,
      paper_slug: paperSlug,
      paper_type: paper?.paperType,
      exam_mode: paper?.examMode || 'pyq',
      question_count: paper?.totalQuestions,
      is_demo: manifestEntry?.isFreeDemo ? 'true' : 'false',
      action_type: 'detail_view',
    });
  }, [examSlug, paperSlug, paper]);

  if (!paper) {
    if (isHydratingPaper) {
      return (
        <div className="min-h-[65vh] bg-[#F8FAFC] flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full ow-card p-8 text-center">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto mb-3" />
            <h1 className="text-lg font-extrabold text-slate-900">Loading Question Paper...</h1>
            <p className="text-sm text-slate-600 mt-1.5">
              Fetching paper details from cache. Please wait a moment.
            </p>
          </div>
        </div>
      );
    }

    const quotaDegraded = isPublicCatalogQuotaDegraded();
    const manifestPaper = findManifestPaper('pyq', examSlug, paperSlug);

    // Known published paper (manifest me hai) lekin catalog abhi load nahi hua:
    // sahi title + Test Pass locked state dikhao, "Paper Unavailable" nahi.
    if (manifestPaper && !quotaDegraded) {
      const manifestTitle = manifestPaper.title || 'Question Paper';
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
        <div className="min-h-[65vh] bg-[#F8FAFC] flex items-center justify-center px-4 py-16">
          <div className="max-w-2xl w-full ow-card p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 text-[#1E1B4B] flex items-center justify-center mx-auto mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">{manifestTitle}</h1>
            <p className="text-sm text-slate-600 mt-2">
              {isManifestFreeDemo
                ? 'Yeh is exam ka free demo paper hai. Free registration ke baad aap isse OMR mode, CBT mode aur PDF mein bina payment ke istemal kar sakte hain. Paper load ho raha hai — ek pal ruk kar dobara try karein.'
                : `Yeh paper ${manifestPassLabel} se khulta hai (6 months). Jin exams ke papers live hain, unme 1 demo paper free registration ke baad free hai. Agar aapke paas pehle se Test Pass hai to sign in karke dobara try karein.`}
            </p>
            <ManifestPaperInfo paper={manifestPaper} modeLabel="Digital OMR + CBT + PDF" />
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-4 py-2.5 ow-btn-primary text-sm"
              >
                Paper Load Karo
              </button>
              {!isManifestFreeDemo && (
                <button
                  type="button"
                  onClick={() => onNavigate('test-pass')}
                  className="px-4 py-2.5 ow-btn-secondary text-sm"
                >
                  Test Pass Dekhein ({manifestPassShortLabel})
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('pyq')}
                className="px-4 py-2.5 ow-btn-secondary text-sm"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to PYQ Library
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-[65vh] bg-[#F8FAFC] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full ow-card p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-3">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            {quotaDegraded
              ? 'Temporarily Busy — Daily Limit Reached'
              : 'Paper Unavailable'}
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            {quotaDegraded
              ? 'Hamara database abhi temporary cooldown par hai. Aapke cached papers aur offline/local practice bina rukawat kaam karte rahenge. Kripya thodi der baad dubara koshish karein.'
              : 'This question paper is either unpublished, archived, or does not exist in the public PYQ Library.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {quotaDegraded && (
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-4 py-2.5 ow-btn-primary text-sm"
              >
                Try Again
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className={`px-4 py-2.5 text-sm ${quotaDegraded ? 'ow-btn-secondary' : 'ow-btn-primary'}`}
            >
              <ArrowLeft className="w-4 h-4" />
              Back to PYQ Library
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pyq/local-practice')}
              className="px-4 py-2.5 ow-btn-secondary text-sm"
            >
              Practice Local PDF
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
  const isMockOrPractice = paper.paperType === 'mock' || paper.paperType === 'practice';

  // OMRWallah-branded PDF (apna data, official/source link nahi).
  // Demo free hai par register gate ke baad; paid paper bina pass ke nahi.
  const handleBrandedPdfDownload = async () => {
    if (isDownloadingPdf) return;
    setPdfDownloadError(null);
    if (!authCtx?.user) {
      setPdfDownloadError('Pehle free register karo, fir OMRWallah PDF download karo.');
      onNavigate('register');
      return;
    }
    setIsDownloadingPdf(true);
    try {
      await downloadBrandedPdfForPaper(paper as unknown as Record<string, any>, {
        isRegistered: true,
      });
      trackOMREvent('pdf_downloaded', {
        source: 'branded_pyq_pdf',
        exam_id: paper.examId,
        paper_id: paper.id,
        paper_type: paper.paperType,
      });
      if (!isFreeDemoAccess) {
        trackOMREvent('paid_pdf_downloaded', {
          item_id: `test_pass_${requiredPassPlan}`,
          item_name: requiredPassPlan === 'teaching' ? 'Teaching Test Pass' : 'All Govt Exam Pass',
          source: 'branded_pyq_pdf',
          source_page: 'pyq-paper-detail',
          exam_id: paper.examId,
          paper_id: paper.id,
          paper_type: paper.paperType,
        });
      }
    } catch (err) {
      if (err instanceof BrandedPdfError && err.code === 'REGISTER_REQUIRED') {
        onNavigate('register');
      }
      setPdfDownloadError(
        err instanceof Error ? err.message : 'PDF download nahi ho paaya. Dobara try karein.'
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const similarPapers = listPublishedPYQPapers()
    .filter((p) => p.id !== paper.id && p.examSlug === paper.examSlug)
    .sort((a, b) => (b.year || 0) - (a.year || 0))
    .slice(0, 4);

  const handleSharePaper = async () => {
    const url = `https://omrwallah.in/pyq/${paper.examSlug}/${paper.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: paper.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // user ne share cancel kiya — kuch mat karo
    }
  };

  const mobileContentLabel =
    paperContentType(paper) === 'key-only'
      ? hasSiblingText
        ? 'Answer key + OMR · CBT text available'
        : 'Answer key + OMR · Question text nahi'
      : 'Question paper + answer key';

  return (
    <>
      <MobilePrototypePage
        routeLabel={`/pyq/${paper.examSlug}/${paper.slug}`}
        title={paper.title}
        compactTitle
        onBack={() => onNavigate(`pyq/${paper.examSlug}`)}
      >
        <div className="space-y-4 pb-24">
          <section className="rounded-[14px] border border-[#e3e8f1] bg-white p-4">
            <div className="flex flex-wrap gap-1.5">
              {isPassLocked ? (
                <MobileBadge tone="pass">{requiredPassPlan === 'teaching' ? 'Teaching Pass' : 'All Govt Pass'}</MobileBadge>
              ) : isFreeDemoAccess ? (
                <MobileBadge tone="free">Free demo</MobileBadge>
              ) : (
                <MobileBadge tone="free">Unlocked</MobileBadge>
              )}
              <MobileBadge>{paperContentType(paper) === 'key-only' ? (hasSiblingText ? 'Paper + CBT text' : 'Key-only') : 'Full paper'}</MobileBadge>
              {paper.officialSourceUrl && !isDemo && !isMockOrPractice ? (
                <MobileBadge tone="free">✓ Verified source</MobileBadge>
              ) : isDemo ? (
                <MobileBadge tone="pass">Sample demo</MobileBadge>
              ) : isMockOrPractice ? (
                <MobileBadge>Practice mock</MobileBadge>
              ) : null}
            </div>
            <p className="mt-3 text-[12px] font-semibold tabular-nums leading-relaxed text-[#5d6b82]">
              {[
                paper.pdfPageCount > 0 ? `${paper.pdfPageCount} pages` : null,
                paper.pdfSizeBytes > 0
                  ? paper.pdfSizeBytes >= 1024 * 1024
                    ? `${(paper.pdfSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                    : `${Math.max(1, Math.round(paper.pdfSizeBytes / 1024))} KB`
                  : null,
                paper.year ? String(paper.year) : null,
                paper.language || null,
                `${paper.totalQuestions} Qs`,
                `${paper.durationMinutes} min`,
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>
            <p
              className={`mt-2 text-[13px] font-medium leading-relaxed text-[#5d6b82] ${descExpanded ? '' : 'line-clamp-3'}`}
            >
              {paper.metaDescription ||
                `${mobileContentLabel}. ${paper.examName} ${paper.year} paper — ${paper.totalQuestions} questions, ${paper.totalMarks} marks, ${paper.durationMinutes} minutes. PDF dekho, fir digital OMR par timed practice karke turant result jaancho.`}
            </p>
            <button
              type="button"
              onClick={() => setDescExpanded((v) => !v)}
              aria-expanded={descExpanded}
              className="mt-1 flex min-h-[44px] items-center text-[13px] font-bold text-[#1f5fe0]"
            >
              {descExpanded ? 'कम पढ़ें' : 'और पढ़ें'}
            </button>
            {(isDemo || isMockOrPractice) && (
              <p className="text-[13px] font-semibold leading-relaxed text-[#b76c20]">
                {isDemo ? 'Demonstration / sample — not an official PYQ.' : 'Original practice mock — not an official exam board paper.'}
              </p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(isPassLocked ? 'test-pass' : `pyq/${paper.examSlug}/${paper.slug}/practice`)}
                className={mobilePrimaryButtonClass}
              >
                PDF देखें
              </button>
              <button
                type="button"
                onClick={() => onNavigate(isPassLocked ? 'test-pass' : `pyq/${paper.examSlug}/${paper.slug}/practice`)}
                className={mobilePrimaryButtonClass}
              >
                OMR Practice करें
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={() => (isPassLocked ? onNavigate('test-pass') : void handleBrandedPdfDownload())}
                className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[11px] border border-[#e3e8f1] bg-white text-[11px] font-bold text-[#1f5fe0] disabled:opacity-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {isDownloadingPdf ? '…' : 'Download'}
              </button>
              <button
                type="button"
                onClick={() => void handleSharePaper()}
                className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[11px] border border-[#e3e8f1] bg-white text-[11px] font-bold text-[#1f5fe0]"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {shareCopied ? 'Copied' : 'Share'}
              </button>
              <BookmarkButton
                itemType="pyq"
                itemId={paper.id}
                examSlug={paper.examSlug}
                examName={paper.examName}
                slug={paper.slug}
                title={paper.title}
                route={`pyq/${paper.examSlug}/${paper.slug}`}
                attemptRoute={`pyq/${paper.examSlug}/${paper.slug}/practice`}
                questionCount={paper.totalQuestions}
                durationMinutes={paper.durationMinutes}
                language={paper.language}
                isDemonstration={isDemo}
                variant="prototype"
                label="Save"
                savedLabel="Saved"
                className="w-full"
              />
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[11px] border border-[#e3e8f1] bg-white text-[11px] font-bold text-[#1f5fe0]"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                Report
              </button>
            </div>
            {pdfDownloadError && (
              <p className="mt-3 text-[13px] font-semibold leading-relaxed text-red-600">{pdfDownloadError}</p>
            )}
          </section>

          <MobileSectionTitle className="pt-2">Choose exam mode</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow
              icon={<FileText className="h-5 w-5" />}
              title="Digital OMR"
              subtitle="Split-view question paper and bubbles"
              onClick={() => onNavigate(isPassLocked ? 'test-pass' : `pyq/${paper.examSlug}/${paper.slug}/practice`)}
            />
            <MobileListRow
              icon={<PlayCircle className="h-5 w-5" />}
              title="Computer-based test"
              subtitle={siblingCbtPaper ? 'Questions, language and palette' : 'Is paper ka CBT version abhi available nahi hai'}
              disabled={!siblingCbtPaper}
              onClick={siblingCbtPaper ? () => onNavigate(`cbt/${siblingCbtPaper.examSlug}/${siblingCbtPaper.slug}`) : undefined}
            />
          </div>
          <MobileInfoStrip>
            {isPassLocked
              ? `Is paper ke liye ${requiredPassLabel} chahiye. Free OMR tools aur local PDF practice free rahenge.`
              : isFreeDemoAccess
                ? 'Ye free demo paper hai. Registration ke baad practice aur PDF download kar sakte ho.'
                : 'Ye paper tumhare account ke liye unlocked hai.'}
          </MobileInfoStrip>

          {similarPapers.length > 0 && (
            <>
              <MobileSectionTitle className="pt-2">इसी तरह के Papers</MobileSectionTitle>
              <div className="space-y-2.5">
                {similarPapers.map((similar) => (
                  <button
                    key={similar.id}
                    type="button"
                    onClick={() => onNavigate(`pyq/${similar.examSlug}/${similar.slug}`)}
                    className="flex min-h-[64px] w-full items-center gap-3 rounded-[14px] border border-[#e3e8f1] bg-white px-3.5 py-3 text-left"
                  >
                    <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[11px] bg-[#eef3fd] text-[#1f5fe0]">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[13px] font-bold leading-tight text-[#1a2436]">
                        {similar.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-medium text-[#5d6b82]">
                        {similar.examName} • {similar.year} • {similar.totalQuestions} Qs
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          <button type="button" onClick={() => onNavigate(`pyq/${paper.examSlug}`)} className={`${mobileSecondaryButtonClass} w-full`}>
            More {paper.examName} papers
          </button>
        </div>

        {/* Sticky bottom CTA — bottom nav ke upar */}
        <div className="fixed inset-x-0 bottom-[64px] z-40 border-t border-[#e3e8f1] bg-white/95 px-4 py-2.5 backdrop-blur md:hidden">
          <div className="mx-auto grid max-w-[560px] grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate(isPassLocked ? 'test-pass' : `pyq/${paper.examSlug}/${paper.slug}/practice`)}
              className="flex min-h-[48px] items-center justify-center rounded-[12px] border border-[#1f5fe0] bg-white text-[14px] font-bold text-[#1f5fe0]"
            >
              PDF देखें
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isPassLocked ? 'test-pass' : `pyq/${paper.examSlug}/${paper.slug}/practice`)}
              className="flex min-h-[48px] items-center justify-center rounded-[12px] bg-[#1f5fe0] text-[14px] font-bold text-white"
            >
              OMR Practice करें
            </button>
          </div>
        </div>
      </MobilePrototypePage>
    <div className="hidden min-h-screen bg-[#F8FAFC] pb-20 md:block">
      {/* Header Band */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-10">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-4"
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-[#1E1B4B] font-medium cursor-pointer"
            >
              Home
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="hover:text-[#1E1B4B] font-medium cursor-pointer"
            >
              PYQ Library
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => onNavigate(`pyq/${paper.examSlug}`)}
              className="hover:text-[#1E1B4B] font-medium cursor-pointer"
            >
              {paper.examName}
            </button>
            <span>/</span>
            <span className="text-slate-900 font-semibold truncate max-w-xs">{paper.title}</span>
          </nav>

          {/* Prominent Demonstration or Original Mock Notice */}
          {isDemo && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950">
                <div className="font-bold">Sample demo — Not an Official PYQ</div>
                <p className="mt-0.5 text-amber-900">
                  Split-view PDF + OMR practice test karne ke liye sample hai. Official paper nahi hai.</p>
              </div>
            </div>
          )}

          {!isDemo && isMockOrPractice && (
            <div className="mb-5 p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex items-start gap-3">
              <Info className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-slate-800">
                <div className="font-bold text-[#1E1B4B]">
                  Original Practice Mock — Not an Official Exam Board Paper
                </div>
                <p className="mt-0.5 text-slate-700">
                  Self-study ke liye banaya gaya hai. Official PYQ nahi hai.</p>
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-[#1E1B4B] uppercase tracking-wider">
                  {paper.examName} • {paper.examMode.toUpperCase()} Practice
                </span>
                <span className="text-slate-300">|</span>
                {isPassLocked ? (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-md">
                    <Lock className="w-3 h-3" />
                    {requiredPassPlan === 'teaching' ? 'TEACHING PASS' : 'ALL GOVT PASS'}
                  </span>
                ) : isFreeDemoAccess ? (
                  <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    FREE DEMO
                  </span>
                ) : (
                  <span className="font-bold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded-md">
                    TEST PASS UNLOCKED
                  </span>
                )}
                {paper.publishedVersionNumber && (
                  <>
                    <span className="text-slate-300">|</span>
                    <span className="font-mono text-slate-500">
                      Verified Snapshot v{paper.publishedVersionNumber}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-snug">
                {paper.title}
              </h1>

              {paper.hindiTitle && (
                <p className="text-sm text-slate-600">{paper.hindiTitle}</p>
              )}

              <PaperContentTypeBadge paper={paper} hasSiblingText={hasSiblingText} />
              {paperContentType(paper) === 'key-only' && hasSiblingText && (
                <p className="text-xs sm:text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 leading-relaxed max-w-2xl">
                  PDF ek side, OMR dusri side — dekhkar bubble bharo, submit par score.</p>
              )}
              {paperContentType(paper) === 'key-only' && !hasSiblingText && (
                <p className="text-xs sm:text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 leading-relaxed max-w-2xl">
                  Question text nahi hai — answer key + OMR sheet milegi. Apne paper ke saath practice karo.</p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Year: <strong className="text-slate-900 tabular-nums">{paper.year}</strong>
                </span>
                {paper.shift && (
                  <span>
                    Shift: <strong className="text-slate-900">{paper.shift}</strong>
                  </span>
                )}
                {paper.paperCode && (
                  <span>
                    Code:{' '}
                    <strong className="font-mono text-slate-900">{paper.paperCode}</strong>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-slate-400" />
                  <strong className="text-slate-900">{paper.language}</strong>
                </span>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0 lg:min-w-[240px]">
              {isPassLocked ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('test-pass')}
                    disabled={isAndroidApp()}
                    className="px-5 py-3 ow-btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <Lock className="w-4 h-4" />
                    {isAndroidApp() ? 'App me uplabdh nahi hai' : 'Unlock with Test Pass'}
                  </button>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
                    {paperContentType(paper) === 'key-only' && !hasSiblingText ? (
                      <>
                        <strong>{requiredPassLabel}</strong> se is{' '}
                        <strong>Key-Only Paper</strong> ki answer key + OMR
                        sheet unlock karein (question text shamil nahi hai).
                        Jin exams ke papers live hain, unme 1 paper free demo
                        hai.
                      </>
                    ) : (
                      <>
                        <strong>{requiredPassLabel}</strong> se is paper ka PYQ
                        PDF + OMR mode + CBT mode unlock karein. Jin exams ke
                        papers live hain, unme 1 paper free demo hai.
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('test-pass')}
                    className="px-4 py-2.5 ow-btn-secondary text-xs"
                  >
                    <Lock className="w-4 h-4 text-[#1E1B4B]" />
                    OMRWallah PDF Download (Test Pass)
                  </button>
                  {passCheckError && (
                    <p className="text-[11px] text-rose-700 font-medium">{passCheckError}</p>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate(`pyq/${paper.examSlug}/${paper.slug}/practice`)}
                    className="px-5 py-3 ow-btn-primary text-sm"
                  >
                    <PlayCircle className="w-5 h-5" />
                    {isFreeDemoAccess ? 'Start Free Demo OMR' : 'Start OMR Practice'}
                  </button>

                  <button
                    type="button"
                    onClick={handleBrandedPdfDownload}
                    disabled={isDownloadingPdf}
                    className="px-4 py-2.5 ow-btn-secondary text-xs disabled:opacity-60"
                  >
                    {isDownloadingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#1E1B4B]" />
                    ) : (
                      <Download className="w-4 h-4 text-[#1E1B4B]" />
                    )}
                    {isDownloadingPdf ? 'OMRWallah PDF ban raha hai...' : 'OMRWallah PDF Download'}
                  </button>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {paperContentType(paper) === 'key-only' && !hasSiblingText
                      ? 'Answer key + OMR sheet wala branded PDF.'
                      : 'Questions + OMR sheet + answer key wala branded PDF.'}
                  </p>

                  {pdfDownloadError && (
                    <p className="text-[11px] text-rose-700 font-medium">{pdfDownloadError}</p>
                  )}
                </>
              )}

              <BookmarkButton
                itemType="pyq"
                itemId={paper.id}
                examSlug={paper.examSlug}
                examName={paper.examName}
                slug={paper.slug}
                title={paper.title}
                route={`pyq/${paper.examSlug}/${paper.slug}`}
                attemptRoute={`pyq/${paper.examSlug}/${paper.slug}/practice`}
                questionCount={paper.totalQuestions}
                durationMinutes={paper.durationMinutes}
                language={paper.language}
                isDemonstration={isDemo}
                className="w-full"
              />
            </div>
          </div>

          {/* Core Specs Grid */}
          <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" /> Total Questions
              </div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
                {paper.totalQuestions}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Maximum Marks
              </div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
                {paper.totalMarks}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Duration
              </div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
                {paper.durationMinutes} min
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> Marking Scheme
              </div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">
                +{paper.marksPerCorrect} / -{Math.abs(paper.negativeMarks)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Detail Body */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          {/* Section Breakdown Table */}
          {Array.isArray(paper.sections) && paper.sections.length > 0 && (
          <section className="ow-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-extrabold text-slate-900">
                Sections &amp; marking
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-xs font-semibold">
                    <th className="py-2.5 px-4">Section</th>
                    <th className="py-2.5 px-3">Questions</th>
                    <th className="py-2.5 px-3">Count</th>
                    <th className="py-2.5 px-4 text-right">Marking</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(Array.isArray(paper.sections) ? paper.sections : []).map((sec) => {
                    const count = sec.endQ - sec.startQ + 1;
                    const pos = sec.marksPerCorrect ?? paper.marksPerCorrect;
                    const neg = sec.negativeMarks ?? paper.negativeMarks;
                    return (
                      <tr key={sec.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900">{sec.name}</td>
                        <td className="py-3 px-3 text-slate-600 tabular-nums">
                          Q{sec.startQ}–Q{sec.endQ}
                        </td>
                        <td className="py-3 px-3 text-slate-700 font-bold tabular-nums">
                          {count}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-700 tabular-nums">
                          +{pos} / -{Math.abs(neg)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          )}

          {/* Instructions */}
          <section className="ow-card p-6">
            <h2 className="text-base font-extrabold text-slate-900 mb-3">Instructions</h2>
            <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
              {(paper.instructions || []).map((line, i) => (
                <li key={i} className="leading-relaxed">
                  {line}
                </li>
              ))}
            </ul>
            <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200/90 text-xs text-slate-700 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-900">Dropped Question Policy: </span>
                {describeDroppedPolicy(paper.droppedPolicy)}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Source Attribution & Helpful Links */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="ow-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-[#C2410C]" />
              Source
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {paper.sourceAttribution &&
              !['none', 'hosted'].includes(paper.sourceAttribution.trim().toLowerCase())
                ? paper.sourceAttribution
                : 'Free OMR practice ke liye.'}
            </p>
            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
              Independent platform notice: OMRWallah is not affiliated with CBSE, NTA, SSC, UPSC,
              or any government exam authority. To report a copyright concern, visit our{' '}
              <button
                type="button"
                onClick={() => onNavigate('copyright-policy')}
                className="text-[#1E1B4B] font-bold hover:underline cursor-pointer"
              >
                Copyright &amp; Content Removal Policy
              </button>
              .
            </p>
          </div>

          <div className="ow-card p-5 space-y-2.5">
            <div className="text-sm font-extrabold text-slate-900">Free tools</div>
            {[
              { label: `All ${paper.examName} Papers`, route: `pyq/${paper.examSlug}` },
              { label: 'Practice Your Own Local PDF', route: 'pyq/local-practice' },
              { label: 'Printable A4 OMR Templates', route: 'templates' },
              { label: 'Custom OMR Sheet Creator', route: 'creator' },
            ].map((link) => (
              <button
                key={link.route}
                type="button"
                onClick={() => onNavigate(link.route)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-[#1E1B4B] transition-colors cursor-pointer"
              >
                <span>{link.label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
    </>
  );
};
