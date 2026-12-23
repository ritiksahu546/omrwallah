import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Languages,
  Layers,
  ClipboardList,
  Play,
  ShieldCheck,
  CheckCircle2,
  Info,
  CalendarClock,
} from 'lucide-react';
import { getMockScheduleBadge, getPublishedMockTestBySlug } from '../../services/mockTestService';
import {
  fetchPublishedPaperDetailFromCacheOrServer,
  isPublicCatalogQuotaDegraded,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { getMockTypeBadgeLabel } from '../../types/mock';
import { describeDroppedPolicy } from '../../utils/unifiedScoringEngine';
import { trackEvent } from '../../utils/analytics';
import { BookmarkButton } from '../../components/common/BookmarkButton';

interface MockTestDetailPageProps {
  examSlug: string;
  mockSlug: string;
  onNavigate: (route: string) => void;
}

export const MockTestDetailPage: React.FC<MockTestDetailPageProps> = ({
  examSlug,
  mockSlug,
  onNavigate,
}) => {
  const [cmsVersion, setCmsVersion] = useState<number>(0);
  const [isHydratingMock, setIsHydratingMock] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  useEffect(() => {
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, []);

  const mock = useMemo(
    () => getPublishedMockTestBySlug(examSlug, mockSlug),
    [examSlug, mockSlug, cmsVersion]
  );

  const isSummaryOnly = Boolean(
    mock && (mock as unknown as { __catalogSummary?: boolean }).__catalogSummary === true
  );

  useEffect(() => {
    if (!examSlug || !mockSlug) return;
    if (mock && !isSummaryOnly) return;
    let active = true;
    setIsHydratingMock(true);
    fetchPublishedPaperDetailFromCacheOrServer('mock', examSlug, mockSlug)
      .catch(() => false)
      .finally(() => {
        if (active) setIsHydratingMock(false);
      });
    return () => {
      active = false;
    };
  }, [examSlug, mockSlug, isSummaryOnly, retryNonce, Boolean(mock)]);

  useEffect(() => {
    if (!mock) return;
    trackEvent('mock_viewed', {
      exam_slug: mock.examSlug,
      paper_id: mock.id,
      mock_type: mock.mockType,
      is_demo: mock.isDemonstration ? 'true' : 'false',
    });
  }, [mock]);

  if (!mock) {
    if (isHydratingMock) {
      return (
        <div className="min-h-[65vh] flex items-center justify-center p-6 bg-[#F8FAFC]">
          <div className="max-w-md w-full ow-card p-8 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
            <h1 className="text-lg font-extrabold text-slate-900">Loading Mock Test...</h1>
            <p className="text-sm text-slate-600">Fetching mock test snapshot from cache.</p>
          </div>
        </div>
      );
    }

    const quotaDegraded = isPublicCatalogQuotaDegraded();

    return (
      <div className="min-h-[65vh] flex items-center justify-center p-6 bg-[#F8FAFC]">
        <div className="max-w-lg w-full ow-card p-8 text-center space-y-4">
          {quotaDegraded ? (
            <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          ) : (
            <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
          )}
          <h1 className="text-xl font-extrabold text-slate-900">
            {quotaDegraded
              ? 'Temporarily Busy — Daily Limit Reached'
              : 'Mock Test Not Available'}
          </h1>
          <p className="text-sm text-slate-600">
            {quotaDegraded
              ? 'Hamara database abhi temporary cooldown par hai. Aapke cached mock tests aur offline/local practice kaam karte rahenge. Kripya thodi der baad dubara koshish karein.'
              : 'This mock test is either unpublished, archived, outside its scheduled availability window, or does not exist. Only active published mock tests appear publicly.'}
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
              onClick={() => onNavigate('mock-tests')}
              className={`px-4 py-2.5 text-sm ${quotaDegraded ? 'ow-btn-secondary' : 'ow-btn-primary'}`}
            >
              <ArrowLeft size={15} /> Back to Mock Tests
            </button>
          </div>
        </div>
      </div>
    );
  }

  const sched = getMockScheduleBadge(mock);
  const displayQuestionCount =
    (mock as unknown as { questionCount?: number }).questionCount ??
    (Array.isArray(mock.questions) ? mock.questions.length : 0);
  const safeSections = Array.isArray(mock.sections) ? mock.sections : [];
  const safeInstructions = Array.isArray(mock.instructions) ? mock.instructions : [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200/90">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 mb-5"
          >
            <button
              type="button"
              onClick={() => onNavigate('')}
              className="hover:text-[#1E1B4B] cursor-pointer"
            >
              Home
            </button>
            <ChevronRight size={13} />
            <button
              type="button"
              onClick={() => onNavigate('mock-tests')}
              className="hover:text-[#1E1B4B] cursor-pointer"
            >
              Mock Tests
            </button>
            <ChevronRight size={13} />
            <button
              type="button"
              onClick={() => onNavigate(`mock-tests/${mock.examSlug}`)}
              className="hover:text-[#1E1B4B] cursor-pointer"
            >
              {mock.examName}
            </button>
            <ChevronRight size={13} />
            <span className="text-slate-900 font-semibold truncate max-w-xs">{mock.title}</span>
          </nav>

          {mock.isDemonstration ? (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Original Practice Mock (Demonstration / Sample — Not an Official PYQ):</strong>{' '}
                This mock test uses original published Question Bank items to demonstrate the timed
                mock experience, marking scheme, and scorecard flow for {mock.examName}. OMRWallah is
                an independent educational platform not affiliated with any exam board.
              </div>
            </div>
          ) : (
            <div className="mb-5 p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-start gap-2.5 text-xs sm:text-sm text-[#1E1B4B]">
              <Info className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-0.5" />
              <div>
                <strong>Original Practice Mock — Not an Official Exam Paper:</strong> Created for
                independent practice aligned with the {mock.examName} pattern. OMRWallah is not
                affiliated with CBSE, NTA, SSC, UPSC, or any government authority.
              </div>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                <span className="text-[#1E1B4B]">{mock.examName}</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-700">{getMockTypeBadgeLabel(mock)}</span>
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80">
                  100% FREE
                </span>
                {sched === 'live_window' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-[#C2410C]">
                    <CalendarClock size={12} /> Active Scheduled Window
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {mock.title}
              </h1>
              {mock.hindiTitle && (
                <p className="text-sm text-slate-600 font-medium">{mock.hindiTitle}</p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
                <span className="inline-flex items-center gap-1">
                  <Languages size={13} className="text-[#1E1B4B]" /> {mock.language}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Layers size={13} className="text-[#1E1B4B]" /> {mock.sections.length}{' '}
                  {mock.sections.length === 1 ? 'Section' : 'Sections'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck size={13} className="text-[#1E1B4B]" /> Immutable Snapshot v
                  {mock.publishedVersionNumber || mock.currentVersion}
                </span>
              </div>
            </div>

            <div className="shrink-0 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onNavigate(`mock-tests/${mock.examSlug}/${mock.slug}/attempt`)}
                className="w-full sm:w-auto ow-btn-primary px-6 py-3.5 text-sm shadow-sm"
              >
                <Play size={16} />
                Start Free Mock Test
              </button>
              <BookmarkButton
                itemType="mock"
                itemId={mock.id}
                examSlug={mock.examSlug}
                examName={mock.examName}
                slug={mock.slug}
                title={mock.title}
                route={`mock-tests/${mock.examSlug}/${mock.slug}`}
                attemptRoute={`mock-tests/${mock.examSlug}/${mock.slug}/attempt`}
                questionCount={displayQuestionCount}
                durationMinutes={mock.durationMinutes}
                language={mock.language}
                isDemonstration={mock.isDemonstration}
                className="w-full"
              />
              <p className="text-[11px] text-slate-500 text-center">
                No login required • Auto-saves progress
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Body Grid */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {/* Key Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 ow-tabular">
          <div className="ow-card p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Questions</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{displayQuestionCount}</div>
          </div>
          <div className="ow-card p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Maximum Marks</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{mock.totalMarks}</div>
          </div>
          <div className="ow-card p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Duration</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 flex items-center gap-1.5">
              <Clock size={18} className="text-[#1E1B4B]" />
              {mock.durationMinutes} min
            </div>
          </div>
          <div className="ow-card p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Marking Scheme</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              +{mock.marksPerCorrect} / {mock.negativeMarks}
            </div>
          </div>
        </div>

        {/* Sections */}
        {safeSections.length > 0 && (
          <div className="ow-card p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900">Section-Wise Structure</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-4">Section</th>
                    <th className="py-2.5 px-3">Questions</th>
                    <th className="py-2.5 px-3">Range</th>
                    <th className="py-2.5 pl-3 text-right">Marking</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {safeSections.map((sec) => (
                    <tr key={sec.id}>
                      <td className="py-3 pr-4 font-bold text-slate-900">{sec.name}</td>
                      <td className="py-3 px-3 text-slate-700 ow-tabular">{sec.endQ - sec.startQ + 1}</td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500">
                        Q{sec.startQ} – Q{sec.endQ}
                      </td>
                      <td className="py-3 pl-3 text-right font-semibold text-slate-700 ow-tabular">
                        <span className="text-[#15803D]">+{sec.marksPerCorrect}</span> /{' '}
                        <span className="text-rose-600">{sec.negativeMarks}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Instructions & Scoring Rules */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="ow-card p-6 space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <CheckCircle2 size={17} className="text-[#1E1B4B]" />
              Exam Instructions
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-700">
              {safeInstructions.map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-bold text-[#1E1B4B] mt-0.5">•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="ow-card p-6 space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Info size={17} className="text-[#1E1B4B]" />
              Scoring &amp; Transparency
            </h2>
            <p className="text-xs sm:text-sm text-slate-700">
              <strong>Dropped Question Policy:</strong> {describeDroppedPolicy(mock.droppedPolicy)}
            </p>
            {mock.sourceAttribution && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                {mock.sourceAttribution}
              </p>
            )}
            {mock.officialSourceUrl && (
              <a
                href={mock.officialSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] hover:underline"
              >
                <span>Official Exam Authority Portal</span>
                <ExternalLink size={12} />
              </a>
            )}
            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
              Independent educational platform — not affiliated with any exam board.{' '}
              <button
                type="button"
                onClick={() => onNavigate('copyright-policy')}
                className="text-[#1E1B4B] font-bold hover:underline cursor-pointer"
              >
                Copyright &amp; Content Removal Policy
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
