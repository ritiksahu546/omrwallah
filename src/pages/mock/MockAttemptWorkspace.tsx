import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  customTestToCBTPaper,
  getDailyPracticeMock,
  getPrivateCustomTestById,
  getPublishedMockTestBySlug,
  mockTestToCBTPaper,
} from '../../services/mockTestService';
import {
  fetchPublishedQuestionsFromFirestore,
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

  useEffect(() => {
    if (mode === 'daily') {
      fetchPublishedQuestionsFromFirestore().catch(() => {});
    }
    return subscribeToCMSUpdates(() => setCmsVersion((v) => v + 1));
  }, [mode]);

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

    if (mode === 'published' && examSlug && mockSlug) {
      const mock = getPublishedMockTestBySlug(examSlug, mockSlug);
      if (!mock) return null;
      return {
        paper: mockTestToCBTPaper(mock),
        mockType: mock.mockType as MockTestType,
        backRoute: `mock-tests/${mock.examSlug}/${mock.slug}`,
      };
    }

    return null;
  }, [mode, examSlug, mockSlug, customId, ownerScope, cmsVersion]);

  if (!resolved) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full ow-card p-8 text-center space-y-4">
          <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
          <h1 className="text-xl font-extrabold text-slate-900">
            {mode === 'custom'
              ? 'Private Custom Test Not Found'
              : mode === 'daily'
                ? 'Daily Practice Not Available Yet'
                : 'Mock Test Not Available'}
          </h1>
          <p className="text-sm text-slate-600">
            {mode === 'custom'
              ? 'This custom test belongs to a different account/browser session or has been deleted.'
              : 'This mock test is unpublished, archived, or outside its scheduled availability window.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate(mode === 'custom' ? 'mock-tests/custom' : 'mock-tests')}
            className="ow-btn-primary px-5 py-2.5 text-sm"
          >
            <ArrowLeft size={15} />
            {mode === 'custom' ? 'Back to Custom Builder' : 'Back to Mock Tests'}
          </button>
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
