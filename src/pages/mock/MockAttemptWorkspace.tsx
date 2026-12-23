import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, ClipboardList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  customTestToCBTPaper,
  getDailyPracticeMock,
  getPrivateCustomTestById,
  getPublishedMockTestBySlug,
  mockTestToCBTPaper,
} from '../../services/mockTestService';
import {
  fetchPublishedPaperDetailFromCacheOrServer,
  fetchPublishedQuestionsFromFirestore,
  isPublicCatalogQuotaDegraded,
  subscribeToCMSUpdates,
} from '../../services/cmsFirestoreService';
import { CBTExamWorkspace } from '../cbt/CBTExamWorkspace';
import { TestResult } from '../../types/omr';
import { MockTestType } from '../../types/mock';

interface MockAttemptWorkspaceProps {
  mode: 'published' | 'daily' | 'custom';
  examSlug?: string;
  mockSlug?: string;
  customId?: string;
  onNavigate: (route: string) => void;
  onRecordTestResult: (result: TestResult) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const MockAttemptWorkspace: React.FC<MockAttemptWorkspaceProps> = ({
  mode,
  examSlug,
  mockSlug,
  customId,
  onNavigate,
  onRecordTestResult,
  showToast,
}) => {
  const { user } = useAuth();
  const ownerScope = user?.uid || 'guest';
  const [cmsVersion, setCmsVersion] = useState<number>(0);
  const [isHydratingMock, setIsHydratingMock] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  useEffect(() => {
    if (mode === 'daily') {
      fetchPublishedQuestionsFromFirestore().catch(() => {});
    }
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, [mode, retryNonce]);

  const publishedMock = useMemo(
    () => (mode === 'published' && examSlug && mockSlug ? getPublishedMockTestBySlug(examSlug, mockSlug) : null),
    [mode, examSlug, mockSlug, cmsVersion]
  );

  const isPublishedSummaryOnly = Boolean(
    publishedMock &&
      (publishedMock as unknown as { __catalogSummary?: boolean }).__catalogSummary === true
  );

  useEffect(() => {
    if (mode !== 'published' || !examSlug || !mockSlug) return;
    if (publishedMock && !isPublishedSummaryOnly) return;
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
  }, [mode, examSlug, mockSlug, isPublishedSummaryOnly, retryNonce, Boolean(publishedMock)]);

  // Memoize overridePaper cleanly so paper.id stays stable across parent re-renders
  const resolved = useMemo(() => {
    if (mode === 'daily') {
      const daily = getDailyPracticeMock();
      if (!daily) return null;
      return {
        paper: mockTestToCBTPaper(daily.mock),
        mockType: 'daily_practice' as MockTestType,
        backRoute: 'mock-tests',
      };
    }

    if (mode === 'custom' && customId) {
      const custom = getPrivateCustomTestById(customId, ownerScope);
      if (!custom) return null;
      return {
        paper: customTestToCBTPaper(custom),
        mockType: 'custom' as MockTestType,
        backRoute: 'mock-tests/custom',
      };
    }

    if (mode === 'published' && publishedMock && !isPublishedSummaryOnly) {
      return {
        paper: mockTestToCBTPaper(publishedMock),
        mockType: publishedMock.mockType as MockTestType,
        backRoute: `mock-tests/${publishedMock.examSlug}/${publishedMock.slug}`,
      };
    }

    return null;
  }, [mode, publishedMock, isPublishedSummaryOnly, customId, ownerScope, cmsVersion]);

  if (!resolved) {
    if (mode === 'published' && (isHydratingMock || isPublishedSummaryOnly)) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full ow-card p-8 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#1E1B4B]/20 border-t-[#1E1B4B] rounded-full animate-spin mx-auto" />
            <h1 className="text-lg font-extrabold text-slate-900">Loading Mock Test...</h1>
            <p className="text-sm text-slate-600">Fetching full mock questions from cache.</p>
          </div>
        </div>
      );
    }

    const quotaDegraded = mode !== 'custom' && isPublicCatalogQuotaDegraded();

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full ow-card p-8 text-center space-y-4">
          {quotaDegraded ? (
            <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          ) : (
            <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
          )}
          <h1 className="text-xl font-extrabold text-slate-900">
            {quotaDegraded
              ? 'Temporarily Busy — Daily Limit Reached'
              : mode === 'custom'
                ? 'Private Custom Test Not Found'
                : mode === 'daily'
                  ? 'Daily Practice Not Available Yet'
                  : 'Mock Test Not Available'}
          </h1>
          <p className="text-sm text-slate-600">
            {quotaDegraded
              ? 'Hamara database abhi temporary cooldown par hai. Aapke cached mock tests aur offline/local practice kaam karte rahenge. Kripya thodi der baad dubara koshish karein.'
              : mode === 'custom'
                ? 'This custom test belongs to a different account/browser session or has been deleted.'
                : 'This mock test is unpublished, archived, or outside its scheduled availability window.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {quotaDegraded && (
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
              onClick={() => onNavigate(mode === 'custom' ? 'mock-tests/custom' : 'mock-tests')}
              className={`px-5 py-2.5 text-sm ${quotaDegraded ? 'ow-btn-secondary' : 'ow-btn-primary'}`}
            >
              <ArrowLeft size={15} />
              {mode === 'custom' ? 'Back to Custom Builder' : 'Back to Mock Tests'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <CBTExamWorkspace
      examSlug={resolved.paper.examSlug}
      paperSlug={resolved.paper.slug}
      overridePaper={resolved.paper}
      analyticsNamespace="mock"
      mockType={resolved.mockType}
      backRoute={resolved.backRoute}
      libraryRoute="mock-tests"
      libraryLabel="Browse Mock Tests"
      onNavigate={onNavigate}
      onRecordTestResult={onRecordTestResult}
      showToast={showToast}
    />
  );
};
