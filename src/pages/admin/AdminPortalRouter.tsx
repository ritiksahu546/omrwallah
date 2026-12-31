import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithRecovery as lazy } from '../../lib/chunkLoadRecovery'; // chunk 404 par ek auto-reload, loop nahi
import { useAuth } from '../../context/AuthContext';
import { isSupabaseActive } from '../../lib/supabase';
import {
  AdminRecord,
  AuditLogEntry,
  CategoryRecord,
  ExamRecord,
  PlatformSettingsRecord,
  PublicationStatus,
} from '../../types/admin';
import {
  appendAuditLog,
  buildAdminLoginSessionKey,
  claimAdminLoginAuditSlot,
  clearAdminLoginAuditSlot,
  deleteCategory,
  deleteExam,
  getAdminDashboardStats,
  listAuditLogs,
  listCategories,
  listExams,
  loadPlatformSettings,
  resetIsolatedSeedCatalog,
  saveCategory,
  saveExam,
  savePlatformSettings,
  updateCategoryStatus,
  updateExamStatus,
  verifySuperAdminAccess,
} from '../../services/adminDataService';
import {
  fetchAllCMSFromFirestoreForAdmin,
  runCMSRescueSync,
  subscribeToCMSUpdates,
  subscribeToAdminErrors,
  RescueSyncResult,
} from '../../services/cmsFirestoreService';
import { AdminLayout } from './AdminLayout';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminDashboardPage } from './AdminDashboardPage';
import { AdminCategoriesPage } from './AdminCategoriesPage';
import { AdminExamsPage } from './AdminExamsPage';
import {
  AdminAuditLogsPage,
  AdminSettingsModulePage,
  AdminUsersPage,
} from './AdminModulesPages';
import { AdminPapersListPage } from './AdminPapersListPage';
import { AdminPaperEditorPage } from './AdminPaperEditorPage';
import { AdminQuestionsPage } from './AdminQuestionsPage';
const AdminImportPage = lazy(() =>
  import('./AdminImportPage').then((m) => ({ default: m.AdminImportPage }))
);
const AdminCBTPaperEditorPage = lazy(() =>
  import('./AdminCBTPaperEditorPage').then((m) => ({ default: m.AdminCBTPaperEditorPage }))
);
import { AdminMockTestsListPage } from './AdminMockTestsListPage';
import { AdminBannersPage } from './AdminBannersPage';
import { AdminMockTestEditorPage } from './AdminMockTestEditorPage';
import { PYQPaperRecord } from '../../types/pyq';
import { CBTPaperRecord } from '../../types/cbt';
import { MockTestRecord } from '../../types/mock';
import {
  archivePYQPaper,
  deleteDraftPYQPaper,
  getPYQPaperById,
  listAllPYQPapers,
  publishPYQPaper,
  savePYQPaperDraft,
  unpublishPYQPaper,
} from '../../services/pyqDataService';
import {
  archiveCBTPaper,
  deleteDraftCBTPaper,
  getCBTPaperById,
  listAllCBTPapers,
  publishCBTPaper,
  saveCBTPaperDraft,
  unpublishCBTPaper,
} from '../../services/cbtDataService';
import {
  archiveMockTest,
  deleteDraftMockTest,
  getMockTestById,
  listAllMockTests,
  publishMockTest,
  saveMockTestDraft,
  unpublishMockTest,
} from '../../services/mockTestService';

interface AdminPortalRouterProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminPortalRouter: React.FC<AdminPortalRouterProps> = ({
  currentRoute,
  onNavigate,
  showToast,
}) => {
  const { user, loading: authLoading, logOut } = useAuth();
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [denyReason, setDenyReason] = useState<string | undefined>(undefined);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    type: 'error' | 'success' | 'info';
    message: string;
    details?: string[];
  } | null>(null);

  // Refs prevent re-running access verification or unmounting active editors when parent re-renders (e.g. showToast)
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const currentRouteRef = useRef(currentRoute);
  currentRouteRef.current = currentRoute;
  const verifiedUidRef = useRef<string | null>(null);

  // Live CMS state (isolated test adapter)
  const [categories, setCategories] = useState<CategoryRecord[]>(() => listCategories());
  const [exams, setExams] = useState<ExamRecord[]>(() => listExams());
  const [papers, setPapers] = useState<PYQPaperRecord[]>(() => listAllPYQPapers());
  const [cbtPapers, setCbtPapers] = useState<CBTPaperRecord[]>(() => listAllCBTPapers());
  const [mockTests, setMockTests] = useState<MockTestRecord[]>(() => listAllMockTests());
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => listAuditLogs());
  const [platformSettings, setPlatformSettings] = useState<PlatformSettingsRecord>(() =>
    loadPlatformSettings()
  );

  const refreshAllData = useCallback(() => {
    setCategories(listCategories());
    setExams(listExams());
    setPapers(listAllPYQPapers());
    setCbtPapers(listAllCBTPapers());
    setMockTests(listAllMockTests());
    setAuditLogs(listAuditLogs());
    setPlatformSettings(loadPlatformSettings());
  }, []);

  const runVerification = useCallback(async () => {
    const currentUid = user?.uid || null;
    // Never unmount active admin editors if this exact user is already verified
    if (!verifiedUidRef.current || verifiedUidRef.current !== currentUid) {
      setCheckingAccess(true);
    }
    const result = await verifySuperAdminAccess(user);
    if (result.authorized && result.adminRecord) {
      verifiedUidRef.current = result.adminRecord.uid;
      setAdminRecord(result.adminRecord);
      setDenyReason(undefined);
      refreshAllData();

      // Pull fresh data from Firestore (single admin read per login).
      // Supabase mode me Firestore quota touch nahi karna.
      if (!isSupabaseActive()) fetchAllCMSFromFirestoreForAdmin()
        .then(() => refreshAllData())
        .catch((e) => console.warn('fetchAllCMSFromFirestoreForAdmin failed:', e));

      // Gate automatic rescue sync behind a browser sentinel so routine admin logins
      // do not trigger extra full-collection Firestore scans. Manual "Sync Now" still runs it anytime.
      const adminSeedSentinelKey = 'omrwallah_admin_initial_seed_done_v1';
      let alreadySeeded = false;
      try {
        alreadySeeded = localStorage.getItem(adminSeedSentinelKey) === '1';
      } catch {
        alreadySeeded = false;
      }

      if (!alreadySeeded && !isSupabaseActive()) {
        setIsSyncingCloud(true);
        runCMSRescueSync(
          {
            uid: result.adminRecord.uid,
            email: result.adminRecord.email || '',
          },
          { skipTrailingRefresh: true }
        )
          .then((syncRes) => {
            refreshAllData();
            if (syncRes.errors.length === 0) {
              try {
                localStorage.setItem(adminSeedSentinelKey, '1');
              } catch {
                // ignore storage errors
              }
            }
            if (syncRes.errors.length > 0) {
              setSyncNotice({
                type: 'error',
                message: `Cloud sync encountered ${syncRes.errors.length} issue(s) while writing to production Firestore.`,
                details: syncRes.errors,
              });
              showToast(
                `Cloud sync notice: ${syncRes.errors.length} Firestore write error(s) detected.`,
                'error'
              );
            } else if (syncRes.totalUploaded > 0) {
              setSyncNotice({
                type: 'success',
                message: `Synchronized ${syncRes.totalUploaded} item(s) to production Firestore.`,
                details: syncRes.details,
              });
              showToast(
                `Cloud sync: ${syncRes.totalUploaded} records uploaded (${syncRes.seededCount} catalog seed, ${syncRes.rescuedPapers} papers, ${syncRes.rescuedQuestions} questions).`,
                'success'
              );
            }
          })
          .catch((err) => {
            console.error('Super Admin rescue sync failed:', err);
            const errMsg = err instanceof Error ? err.message : String(err);
            setSyncNotice({
              type: 'error',
              message: `Automated cloud sync failed on login: ${errMsg}`,
              details: [errMsg],
            });
            showToast(`Cloud sync failed on login: ${errMsg}`, 'error');
          })
          .finally(() => {
            setIsSyncingCloud(false);
          });
      }

      const sessionKey = buildAdminLoginSessionKey(
        result.adminRecord.uid,
        user?.metadata?.lastSignInTime
      );
      if (claimAdminLoginAuditSlot(sessionKey)) {
        appendAuditLog({
          actorUid: result.adminRecord.uid,
          actorEmail: result.adminRecord.email || '',
          action: 'admin.login',
          entityType: 'auth',
          entityId: result.adminRecord.uid,
          summary: `Verified Super Admin login (${result.source})`,
        });
        setAuditLogs(listAuditLogs());
      }
      if (currentRouteRef.current === 'admin/login') {
        onNavigateRef.current('admin');
      }
    } else {
      verifiedUidRef.current = null;
      setAdminRecord(null);
      setDenyReason(
        result.quotaExceeded
          ? result.reason ||
            'Admin access could not be verified because the daily database quota is exhausted. Please try again after the quota resets.'
          : result.reason
      );
    }
    setCheckingAccess(false);
  }, [user, refreshAllData, showToast]);

  const handleManualSync = useCallback(async () => {
    if (!adminRecord) return;
    setIsSyncingCloud(true);
    setSyncNotice(null);
    try {
      showToast('Syncing local catalog & drafts to Firestore...', 'info');
      const syncRes = await runCMSRescueSync(
        {
          uid: adminRecord.uid,
          email: adminRecord.email || '',
        },
        { skipTrailingRefresh: true }
      );
      await fetchAllCMSFromFirestoreForAdmin();
      refreshAllData();

      if (syncRes.errors.length > 0) {
        setSyncNotice({
          type: 'error',
          message: `Cloud sync encountered ${syncRes.errors.length} issue(s) during Firestore operations.`,
          details: syncRes.errors,
        });
        showToast(
          `Sync completed with issues: ${syncRes.totalUploaded} uploaded, ${syncRes.errors.length} failed.`,
          'error'
        );
      } else if (syncRes.totalUploaded > 0) {
        setSyncNotice({
          type: 'success',
          message: `Successfully synchronized ${syncRes.totalUploaded} item(s) with production Firestore.`,
          details: syncRes.details,
        });
        showToast(
          `Cloud sync successful: ${syncRes.totalUploaded} items uploaded (${syncRes.seededCount} catalog seed, ${syncRes.rescuedPapers} papers, ${syncRes.rescuedQuestions} questions).`,
          'success'
        );
      } else {
        setSyncNotice({
          type: 'info',
          message: 'All categories, exams, papers, and questions are already up-to-date in production Firestore.',
          details: syncRes.details,
        });
        showToast('Cloud database is already up to date.', 'info');
      }
      return syncRes;
    } catch (err: any) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('Manual cloud sync failed:', err);
      setSyncNotice({
        type: 'error',
        message: `Manual cloud sync failed: ${errMsg}`,
        details: [errMsg],
      });
      showToast(`Cloud sync failed: ${errMsg}`, 'error');
    } finally {
      setIsSyncingCloud(false);
    }
  }, [adminRecord, refreshAllData, showToast]);

  // Subscribe to central Firestore admin error reporting (never show banners for non-blocking auditLogs)
  useEffect(() => {
    return subscribeToAdminErrors((errEvent) => {
      if (
        errEvent.collection === 'auditLogs' ||
        errEvent.collection?.startsWith('auditLogs/')
      ) {
        return;
      }
      setSyncNotice({
        type: 'error',
        message: `Firestore write error [${errEvent.operation} on ${errEvent.collection}]: ${errEvent.error}`,
        details: errEvent.code ? [`Error code: ${errEvent.code}`] : undefined,
      });
    });
  }, []);

  useEffect(() => {
    return subscribeToCMSUpdates(() => {
      refreshAllData();
    });
  }, [refreshAllData]);

  useEffect(() => {
    if (authLoading) return;
    runVerification();
  }, [authLoading, runVerification]);

  // Redirect authenticated Super Admin away from /admin/login without re-verifying or duplicating login logs
  useEffect(() => {
    if (!authLoading && !checkingAccess && adminRecord && currentRoute === 'admin/login') {
      onNavigateRef.current('admin');
    }
  }, [authLoading, checkingAccess, adminRecord, currentRoute]);

  const examCountsByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ex of exams) {
      counts[ex.categoryId] = (counts[ex.categoryId] || 0) + 1;
    }
    return counts;
  }, [exams]);

  const stats = useMemo(
    () => getAdminDashboardStats(),
    // Recompute whenever categories, exams, papers, or mock tests mutate
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categories, exams, papers, cbtPapers, mockTests, auditLogs]
  );

  const handleLogout = async () => {
    clearAdminLoginAuditSlot();
    verifiedUidRef.current = null;
    await logOut();
    setAdminRecord(null);
    setDenyReason(undefined);
    showToast('Signed out of Super Admin portal.', 'info');
    onNavigate('admin/login');
  };

  // Require verified Super Admin authorization before rendering ANY admin view
  if (authLoading || checkingAccess || !adminRecord || currentRoute === 'admin/login') {
    return (
      <AdminLoginPage
        checkingAccess={authLoading || checkingAccess}
        verificationReason={denyReason}
        onNavigate={onNavigate}
        onRetryVerification={runVerification}
        onLogout={handleLogout}
      />
    );
  }

  const actor = { uid: adminRecord.uid, email: adminRecord.email || '' };

  const handlePublishPaper = (paperId: string) => {
    const res = publishPYQPaper(paperId, actor);
    refreshAllData();
    if (res.ok && res.paper) {
      showToast(
        `Published immutable v${res.paper.currentVersion} of "${res.paper.title}".`,
        'success'
      );
      return { ok: true };
    }
    showToast(res.validation.errors[0] || 'Validation failed before publishing.', 'error');
    return { ok: false, errors: res.validation.errors };
  };

  const handleUnpublishPaper = (paperId: string) => {
    const res = unpublishPYQPaper(paperId, actor);
    refreshAllData();
    if (res) {
      showToast(`"${res.title}" unpublished back to draft.`, 'info');
    }
  };

  const handleArchivePaper = (paperId: string) => {
    const res = archivePYQPaper(paperId, actor);
    refreshAllData();
    if (res) {
      showToast(`"${res.title}" archived (historical attempts preserved).`, 'info');
    }
  };

  const handleDeleteDraftPaper = (paperId: string) => {
    const res = deleteDraftPYQPaper(paperId, actor);
    refreshAllData();
    if (res.ok) {
      showToast('Unpublished draft paper deleted.', 'info');
    } else {
      showToast(res.reason || 'Cannot delete versioned paper.', 'error');
    }
  };

  const handlePublishCBTPaper = (paperId: string) => {
    const res = publishCBTPaper(paperId, actor);
    refreshAllData();
    if (res.ok && res.paper) {
      showToast(
        `Published immutable CBT v${res.paper.currentVersion} of "${res.paper.title}".`,
        'success'
      );
      return { ok: true };
    }
    showToast(res.validation.errors[0] || 'Validation failed before publishing CBT paper.', 'error');
    return { ok: false, errors: res.validation.errors };
  };

  const handleUnpublishCBTPaper = (paperId: string) => {
    const res = unpublishCBTPaper(paperId, actor);
    refreshAllData();
    if (res) {
      showToast(`"${res.title}" unpublished back to draft.`, 'info');
    }
  };

  const handleArchiveCBTPaper = (paperId: string) => {
    const res = archiveCBTPaper(paperId, actor);
    refreshAllData();
    if (res) {
      showToast(`"${res.title}" archived (historical attempts preserved).`, 'info');
    }
  };

  const handleDeleteDraftCBTPaper = (paperId: string) => {
    const res = deleteDraftCBTPaper(paperId, actor);
    refreshAllData();
    if (res.ok) {
      showToast('Unpublished draft CBT paper deleted.', 'info');
    } else {
      showToast(res.reason || 'Cannot delete versioned CBT paper.', 'error');
    }
  };

  const handlePublishMockTest = (mockId: string) => {
    const res = publishMockTest(mockId, actor);
    refreshAllData();
    if (res.ok && res.mock) {
      showToast(
        `Published immutable Mock Test v${res.mock.currentVersion} of "${res.mock.title}".`,
        'success'
      );
      return { ok: true };
    }
    showToast(res.validation.errors[0] || 'Validation failed before publishing mock test.', 'error');
    return { ok: false, errors: res.validation.errors };
  };

  const handleUnpublishMockTest = (mockId: string) => {
    const res = unpublishMockTest(mockId, actor);
    refreshAllData();
    if (res) {
      showToast(`"${res.title}" unpublished back to draft.`, 'info');
    }
  };

  const handleArchiveMockTest = (mockId: string) => {
    const res = archiveMockTest(mockId, actor);
    refreshAllData();
    if (res) {
      showToast(`"${res.title}" archived (historical attempts preserved).`, 'info');
    }
  };

  const handleDeleteDraftMockTest = (mockId: string) => {
    const res = deleteDraftMockTest(mockId, actor);
    refreshAllData();
    if (res.ok) {
      showToast('Unpublished draft mock test deleted.', 'info');
    } else {
      showToast(res.reason || 'Cannot delete versioned mock test.', 'error');
    }
  };

  const renderAdminContent = () => {
    if (currentRoute === 'admin') {
      return (
        <AdminDashboardPage
          stats={stats}
          recentLogs={auditLogs}
          onNavigate={onNavigate}
          onManualSync={handleManualSync}
          isSyncingCloud={isSyncingCloud}
        />
      );
    }

    if (currentRoute === 'admin/categories') {
      return (
        <AdminCategoriesPage
          categories={categories}
          examCountsByCategory={examCountsByCategory}
          onSaveCategory={(input) => {
            saveCategory(input, actor);
            refreshAllData();
            showToast(
              input.id ? `Category "${input.name}" updated.` : `Category "${input.name}" created.`,
              'success'
            );
          }}
          onUpdateStatus={(id: string, status: PublicationStatus) => {
            updateCategoryStatus(id, status, actor);
            refreshAllData();
            showToast(`Category status updated to ${status}.`, 'info');
          }}
          onDeleteCategory={(id) => {
            deleteCategory(id, actor);
            refreshAllData();
            showToast('Category deleted from isolated test catalog.', 'info');
          }}
          onResetSeed={() => {
            resetIsolatedSeedCatalog(actor);
            refreshAllData();
            showToast('Isolated test catalog restored to 6 categories and 28 exams.', 'success');
          }}
        />
      );
    }

    if (currentRoute === 'admin/exams') {
      return (
        <AdminExamsPage
          exams={exams}
          categories={categories}
          onSaveExam={(input) => {
            saveExam(input, actor);
            refreshAllData();
            showToast(
              input.id ? `Exam "${input.name}" updated.` : `Exam "${input.name}" created.`,
              'success'
            );
          }}
          onUpdateStatus={(id: string, status: PublicationStatus) => {
            updateExamStatus(id, status, actor);
            refreshAllData();
            showToast(`Exam status updated to ${status}.`, 'info');
          }}
          onDeleteExam={(id) => {
            deleteExam(id, actor);
            refreshAllData();
            showToast('Exam deleted from isolated test catalog.', 'info');
          }}
        />
      );
    }

    if (currentRoute === 'admin/settings' || currentRoute === 'admin/settings/seo') {
      return (
        <AdminSettingsModulePage
          settings={platformSettings}
          initialTab="seo"
          onSaveSettings={(next) => {
            savePlatformSettings(next, actor);
            refreshAllData();
            showToast('SEO & platform settings saved in isolated test adapter.', 'success');
          }}
          onManualSync={handleManualSync}
          isSyncingCloud={isSyncingCloud}
          syncNotice={syncNotice}
        />
      );
    }

    if (currentRoute === 'admin/settings/website') {
      return (
        <AdminSettingsModulePage
          settings={platformSettings}
          initialTab="website"
          onSaveSettings={(next) => {
            savePlatformSettings(next, actor);
            refreshAllData();
            showToast('Website settings saved in isolated test adapter.', 'success');
          }}
          onManualSync={handleManualSync}
          isSyncingCloud={isSyncingCloud}
          syncNotice={syncNotice}
        />
      );
    }

    if (currentRoute === 'admin/banners') {
      return <AdminBannersPage showToast={showToast} />;
    }

    if (currentRoute === 'admin/audit-logs') {
      return <AdminAuditLogsPage logs={auditLogs} />;
    }

    if (currentRoute === 'admin/users') {
      return <AdminUsersPage adminRecord={adminRecord} />;
    }

    if (currentRoute === 'admin/papers') {
      return (
        <AdminPapersListPage
          key="papers-all"
          papers={papers}
          cbtPapers={cbtPapers}
          exams={exams}
          defaultModeFilter="all"
          onNavigate={onNavigate}
          onPublish={handlePublishPaper}
          onUnpublish={handleUnpublishPaper}
          onArchive={handleArchivePaper}
          onDeleteDraft={handleDeleteDraftPaper}
          onPublishCBT={handlePublishCBTPaper}
          onUnpublishCBT={handleUnpublishCBTPaper}
          onArchiveCBT={handleArchiveCBTPaper}
          onDeleteDraftCBT={handleDeleteDraftCBTPaper}
        />
      );
    }

    if (currentRoute === 'admin/papers/omr') {
      return (
        <AdminPapersListPage
          key="papers-omr"
          papers={papers}
          cbtPapers={cbtPapers}
          exams={exams}
          defaultModeFilter="omr"
          onNavigate={onNavigate}
          onPublish={handlePublishPaper}
          onUnpublish={handleUnpublishPaper}
          onArchive={handleArchivePaper}
          onDeleteDraft={handleDeleteDraftPaper}
        />
      );
    }

    if (currentRoute === 'admin/papers/cbt') {
      return (
        <AdminPapersListPage
          key="papers-cbt"
          papers={papers}
          cbtPapers={cbtPapers}
          exams={exams}
          defaultModeFilter="cbt"
          onNavigate={onNavigate}
          onPublish={handlePublishPaper}
          onUnpublish={handleUnpublishPaper}
          onArchive={handleArchivePaper}
          onDeleteDraft={handleDeleteDraftPaper}
          onPublishCBT={handlePublishCBTPaper}
          onUnpublishCBT={handleUnpublishCBTPaper}
          onArchiveCBT={handleArchiveCBTPaper}
          onDeleteDraftCBT={handleDeleteDraftCBTPaper}
        />
      );
    }

    if (currentRoute === 'admin/papers/cbt/new') {
      return (
        <AdminCBTPaperEditorPage
          key="new-cbt-paper"
          existingPaper={null}
          categories={categories}
          exams={exams}
          onBack={() => onNavigate('admin/papers/cbt')}
          onSaveDraft={(input) => {
            const saved = saveCBTPaperDraft(input, actor);
            refreshAllData();
            showToast(`CBT draft saved for "${saved.title}".`, 'success');
            return saved;
          }}
          onPublish={handlePublishCBTPaper}
          onUnpublish={handleUnpublishCBTPaper}
          onArchive={handleArchiveCBTPaper}
          showToast={showToast}
        />
      );
    }

    if (currentRoute.startsWith('admin/papers/cbt/') && currentRoute.endsWith('/edit')) {
      const cbtPaperId = currentRoute
        .replace(/^admin\/papers\/cbt\//, '')
        .replace(/\/edit$/, '');
      const foundCbt = getCBTPaperById(cbtPaperId);
      return (
        <AdminCBTPaperEditorPage
          key={cbtPaperId}
          existingPaper={foundCbt}
          categories={categories}
          exams={exams}
          onBack={() => onNavigate('admin/papers/cbt')}
          onSaveDraft={(input) => {
            const saved = saveCBTPaperDraft(input, actor);
            refreshAllData();
            showToast(`Working CBT draft updated for "${saved.title}".`, 'success');
            return saved;
          }}
          onPublish={handlePublishCBTPaper}
          onUnpublish={handleUnpublishCBTPaper}
          onArchive={handleArchiveCBTPaper}
          showToast={showToast}
        />
      );
    }

    if (currentRoute === 'admin/papers/new') {
      return (
        <AdminPaperEditorPage
          key="new-paper"
          existingPaper={null}
          categories={categories}
          exams={exams}
          onBack={() => onNavigate('admin/papers/omr')}
          onSaveDraft={(input) => {
            const saved = savePYQPaperDraft(input, actor);
            refreshAllData();
            showToast(`Draft saved for "${saved.title}".`, 'success');
            return saved;
          }}
          onPublish={handlePublishPaper}
          onUnpublish={handleUnpublishPaper}
          onArchive={handleArchivePaper}
          showToast={showToast}
        />
      );
    }

    if (currentRoute.startsWith('admin/papers/') && currentRoute.endsWith('/edit')) {
      const paperId = currentRoute.replace(/^admin\/papers\//, '').replace(/\/edit$/, '');
      const found = getPYQPaperById(paperId);
      return (
        <AdminPaperEditorPage
          key={paperId}
          existingPaper={found}
          categories={categories}
          exams={exams}
          onBack={() => onNavigate('admin/papers/omr')}
          onSaveDraft={(input) => {
            const saved = savePYQPaperDraft(input, actor);
            refreshAllData();
            showToast(`Working draft updated for "${saved.title}".`, 'success');
            return saved;
          }}
          onPublish={handlePublishPaper}
          onUnpublish={handleUnpublishPaper}
          onArchive={handleArchivePaper}
          showToast={showToast}
        />
      );
    }

    if (currentRoute === 'admin/questions') {
      return <AdminQuestionsPage admin={adminRecord} onNavigate={onNavigate} />;
    }

    if (currentRoute === 'admin/import') {
      return <AdminImportPage admin={adminRecord} onNavigate={onNavigate} />;
    }

    if (currentRoute === 'admin/mock-tests') {
      return (
        <AdminMockTestsListPage
          mockTests={mockTests}
          exams={exams}
          onNavigate={onNavigate}
          onPublish={handlePublishMockTest}
          onUnpublish={handleUnpublishMockTest}
          onArchive={handleArchiveMockTest}
          onDeleteDraft={handleDeleteDraftMockTest}
        />
      );
    }

    if (currentRoute === 'admin/mock-tests/new') {
      return (
        <AdminMockTestEditorPage
          key="new-mock-test"
          existingMock={null}
          categories={categories}
          exams={exams}
          cbtPapers={cbtPapers}
          onBack={() => onNavigate('admin/mock-tests')}
          onSaveDraft={(input) => {
            const saved = saveMockTestDraft(input, actor);
            refreshAllData();
            showToast(`Mock test draft saved for "${saved.title}".`, 'success');
            return saved;
          }}
          onPublish={handlePublishMockTest}
          onUnpublish={handleUnpublishMockTest}
          onArchive={handleArchiveMockTest}
          showToast={showToast}
        />
      );
    }

    if (currentRoute.startsWith('admin/mock-tests/') && currentRoute.endsWith('/edit')) {
      const mockId = currentRoute.replace(/^admin\/mock-tests\//, '').replace(/\/edit$/, '');
      const foundMock = getMockTestById(mockId);
      return (
        <AdminMockTestEditorPage
          key={mockId}
          existingMock={foundMock}
          categories={categories}
          exams={exams}
          cbtPapers={cbtPapers}
          onBack={() => onNavigate('admin/mock-tests')}
          onSaveDraft={(input) => {
            const saved = saveMockTestDraft(input, actor);
            refreshAllData();
            showToast(`Working mock draft updated for "${saved.title}".`, 'success');
            return saved;
          }}
          onPublish={handlePublishMockTest}
          onUnpublish={handleUnpublishMockTest}
          onArchive={handleArchiveMockTest}
          showToast={showToast}
        />
      );
    }

    return (
      <AdminDashboardPage
        stats={stats}
        recentLogs={auditLogs}
        onNavigate={onNavigate}
        onManualSync={handleManualSync}
        isSyncingCloud={isSyncingCloud}
      />
    );
  };

  return (
    <AdminLayout
      currentRoute={currentRoute}
      adminRecord={adminRecord}
      onNavigate={onNavigate}
      onLogout={handleLogout}
      syncNotice={syncNotice}
      onDismissSyncNotice={() => setSyncNotice(null)}
      onManualSync={handleManualSync}
      isSyncingCloud={isSyncingCloud}
    >
      <Suspense
        fallback={
          <div className="p-8 text-xs font-bold text-slate-500">
            Loading admin module...
          </div>
        }
      >
        {renderAdminContent()}
      </Suspense>
    </AdminLayout>
  );
};
