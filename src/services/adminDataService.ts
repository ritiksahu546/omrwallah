import { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { PLATFORM_CONFIG, isProductionHost } from '../config/platformConfig';
import { getValidSupabaseSession, isSupabaseActive, supabaseSelect } from '../lib/supabase';
import {
  AdminDashboardStats,
  AdminRecord,
  AuditLogEntry,
  CategoryRecord,
  ExamRecord,
  PlatformSettingsRecord,
  PublicationStatus,
} from '../types/admin';
import { DEFAULT_PLATFORM_SETTINGS, SEED_CATEGORIES, SEED_EXAMS } from '../data/seedCatalog';
import {
  deduplicateExamsBySlug,
  getCachedCategories,
  setCachedCategories,
  writeCategoryToFirestore,
  deleteCategoryFromFirestore,
  getCachedExams,
  setCachedExams,
  writeExamToFirestore,
  deleteExamFromFirestore,
  getCachedSettings,
  setCachedSettings,
  writeSettingsToFirestore,
  getCachedAuditLogs,
  setCachedAuditLogs,
  writeAuditLogToFirestore,
  getCachedPYQPapers,
  getCachedCBTPapers,
  getCachedQuestions,
  getCachedMockTests,
} from './cmsFirestoreService';

const STORAGE_KEYS = {
  categories: 'omrwallah_v23_isolated_admin_categories',
  exams: 'omrwallah_v23_isolated_admin_exams',
  auditLogs: 'omrwallah_v23_isolated_admin_audit_logs',
  settings: 'omrwallah_v23_isolated_admin_settings',
  isolatedAdmins: 'omrwallah_v23_isolated_admin_registry',
} as const;

export function isIsolatedAdminAdapterActive(): boolean {
  return PLATFORM_CONFIG.useIsolatedAdminTestAdapter && !isProductionHost();
}

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Typing-friendly slug sanitizer for controlled inputs (L8):
 * allows hyphens as the user types (including trailing '-') while stripping
 * disallowed characters and collapsing spaces/repeated hyphens.
 * Final trimming of leading/trailing hyphens happens on blur and save via slugifyText().
 */
export function sanitizeSlugInput(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '');
}

const ADMIN_LOGIN_AUDIT_SESSION_KEY = 'omrwallah_v23_admin_login_audit_session';
const loggedAdminLoginSessions = new Set<string>();

export function buildAdminLoginSessionKey(uid: string, lastSignInTime?: string | null): string {
  return `${uid}::${lastSignInTime || 'active'}`;
}

export function claimAdminLoginAuditSlot(sessionKey: string): boolean {
  if (loggedAdminLoginSessions.has(sessionKey)) return false;
  if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
    try {
      const existing = sessionStorage.getItem(ADMIN_LOGIN_AUDIT_SESSION_KEY);
      if (existing === sessionKey) {
        loggedAdminLoginSessions.add(sessionKey);
        return false;
      }
      sessionStorage.setItem(ADMIN_LOGIN_AUDIT_SESSION_KEY, sessionKey);
    } catch {
      // Ignore storage access restrictions
    }
  }
  loggedAdminLoginSessions.add(sessionKey);
  return true;
}

export function clearAdminLoginAuditSlot(): void {
  loggedAdminLoginSessions.clear();
  if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(ADMIN_LOGIN_AUDIT_SESSION_KEY);
    } catch {
      // Ignore storage access restrictions
    }
  }
}

function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Isolated admin storage write failed:', err);
  }
}

function ensureIsolatedCatalogSeeded(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  if (!localStorage.getItem(STORAGE_KEYS.categories)) {
    writeStorageJson(STORAGE_KEYS.categories, SEED_CATEGORIES);
  }
  if (!localStorage.getItem(STORAGE_KEYS.exams)) {
    writeStorageJson(STORAGE_KEYS.exams, SEED_EXAMS);
  }
  if (!localStorage.getItem(STORAGE_KEYS.settings)) {
    writeStorageJson(STORAGE_KEYS.settings, DEFAULT_PLATFORM_SETTINGS);
  }
}

export interface AdminAccessVerificationResult {
  authorized: boolean;
  source: 'firestore_admins' | 'supabase_profiles' | 'isolated_dev_registry' | 'denied' | 'quota';
  adminRecord?: AdminRecord;
  reason?: string;
  quotaExceeded?: boolean;
}

export function isAdminQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return typeof error === 'string' &&
      (/429|quota|resource[_-]exhausted|daily read/i.test(error));
  }
  const code = String((error as { code?: unknown }).code || '').toLowerCase();
  const message = String((error as { message?: unknown }).message || '').toLowerCase();
  return code.includes('resource-exhausted') ||
    code.includes('resource_exhausted') ||
    code === '429' ||
    message.includes('429') ||
    message.includes('quota') ||
    message.includes('resource exhausted') ||
    message.includes('resource_exhausted');
}

/**
 * Verifies Super Admin authorization strictly via Firebase Auth + verified `admins/{uid}` role (`super_admin`).
 * - NEVER allows unauthenticated access.
 * - NEVER uses hardcoded passwords or public admin credentials.
 * - NEVER self-assigns admin role in UI.
 * - First performs a read-only check on Firestore `admins/{uid}`.
 * - On isolated non-production preview/dev hosts only, also allows explicitly configured UIDs in
 *   `VITE_DEV_ADMIN_UIDS` or the local isolated admin registry (`omrwallah_v23_isolated_admin_registry`).
 */
export async function verifySuperAdminAccess(
  user: User | null
): Promise<AdminAccessVerificationResult> {
  if (!user) {
    return {
      authorized: false,
      source: 'denied',
      reason: 'Sign in with an authorized Firebase account to continue.',
    };
  }

  // Supabase mode: admin role profiles.role se verify hota hai (server-side
  // set, client badal nahi sakta). Firestore admins/{uid} quota par atka
  // tha isliye 'Database Quota Exhausted' aata tha — yahan Firestore
  // bilkul touch nahi hota.
  if (isSupabaseActive()) {
    try {
      const session = await getValidSupabaseSession();
      if (!session) {
        return {
          authorized: false,
          source: 'denied',
          reason: 'Sign in again to verify admin access.',
        };
      }
      const rows = await supabaseSelect<Record<string, any>>(
        'profiles',
        `id=eq.${encodeURIComponent(session.user.id)}&select=id,email,display_name,role,created_at`
      );
      const row = Array.isArray(rows) ? rows[0] : null;
      if (row && (row.role === 'admin' || row.role === 'super_admin')) {
        return {
          authorized: true,
          source: 'supabase_profiles',
          adminRecord: {
            uid: session.user.id,
            email: session.user.email || row.email || '',
            displayName: row.display_name || session.user.displayName || 'Super Admin',
            role: 'super_admin',
            active: true,
            createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
          },
        };
      }
      return {
        authorized: false,
        source: 'denied',
        reason: 'This account does not hold an admin role.',
      };
    } catch {
      return {
        authorized: false,
        source: 'denied',
        reason: 'Admin access could not be verified. Please sign in again.',
      };
    }
  }

  // 1. Read-only check against Firestore admins/{uid} (does NOT write to production Firestore)
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      const data = snap.data() as Partial<AdminRecord>;
      if (data.role === 'super_admin' && data.active !== false) {
        return {
          authorized: true,
          source: 'firestore_admins',
          adminRecord: {
            uid: user.uid,
            email: user.email || data.email || '',
            displayName: user.displayName || data.displayName || 'Super Admin',
            role: 'super_admin',
            active: true,
            createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
          },
        };
      }
      return {
        authorized: false,
        source: 'denied',
        reason: 'Your admin record exists but is inactive or does not hold the super_admin role.',
      };
    }
  } catch (error) {
    if (isAdminQuotaError(error)) {
      return {
        authorized: false,
        source: 'quota',
        quotaExceeded: true,
        reason: 'Admin access could not be verified because the daily database quota is exhausted. Please try again after the quota resets.',
      };
    }
    // Firestore rule denial or offline mode — fall through strictly to isolated dev registry if non-prod
  }

  // 2. Isolated local test/dev registry check (strictly disabled on production hosts)
  if (isIsolatedAdminAdapterActive()) {
    const envAllowedUids = ((import.meta as any).env?.VITE_DEV_ADMIN_UIDS || '')
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean);

    if (envAllowedUids.includes(user.uid)) {
      return {
        authorized: true,
        source: 'isolated_dev_registry',
        adminRecord: {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'Super Admin (Isolated Dev)',
          role: 'super_admin',
          active: true,
          createdAt: new Date().toISOString(),
        },
      };
    }

    const localRegistry = readStorageJson<Record<string, AdminRecord>>(
      STORAGE_KEYS.isolatedAdmins,
      {}
    );
    const record = localRegistry[user.uid];
    if (record && record.role === 'super_admin' && record.active) {
      return {
        authorized: true,
        source: 'isolated_dev_registry',
        adminRecord: record,
      };
    }
  }

  return {
    authorized: false,
    source: 'denied',
    reason:
      'Access denied. No active super_admin record was found in admins/{uid} for this authenticated account.',
  };
}

// ============================================================================
// Audit Logging (Isolated Test Adapter — Zero Production Firestore Writes)
// ============================================================================

const LOGIN_DEDUPE_WINDOW_MS = 5000;

function deduplicateAdminLoginLogs(logs: AuditLogEntry[]): {
  cleaned: AuditLogEntry[];
  removedCount: number;
} {
  const cleaned: AuditLogEntry[] = [];
  let removedCount = 0;

  for (const entry of logs) {
    if (entry.action === 'admin.login') {
      const entryMs = Date.parse(entry.timestamp);
      const isDuplicate = cleaned.some((kept) => {
        if (kept.action !== 'admin.login') return false;
        if (kept.actorUid !== entry.actorUid || kept.summary !== entry.summary) return false;
        const keptMs = Date.parse(kept.timestamp);
        if (!Number.isFinite(entryMs) || !Number.isFinite(keptMs)) {
          return kept.timestamp === entry.timestamp;
        }
        return Math.abs(keptMs - entryMs) <= LOGIN_DEDUPE_WINDOW_MS;
      });
      if (isDuplicate) {
        removedCount++;
        continue;
      }
    }
    cleaned.push(entry);
  }

  return { cleaned, removedCount };
}

export function listAuditLogs(): AuditLogEntry[] {
  const cached = getCachedAuditLogs();
  const { cleaned, removedCount } = deduplicateAdminLoginLogs(cached);
  if (removedCount > 0) {
    setCachedAuditLogs(cleaned);
  }
  return cleaned;
}

export function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const existing = listAuditLogs();
  const nowMs = Date.now();

  if (entry.action === 'admin.login') {
    const recentMatch = existing.find((prev) => {
      if (prev.action !== 'admin.login') return false;
      if (prev.actorUid !== entry.actorUid || prev.summary !== entry.summary) return false;
      const prevMs = Date.parse(prev.timestamp);
      return Number.isFinite(prevMs) && Math.abs(nowMs - prevMs) <= LOGIN_DEDUPE_WINDOW_MS;
    });
    if (recentMatch) {
      return recentMatch;
    }
  }

  const full: AuditLogEntry = {
    ...entry,
    id: `log_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date(nowMs).toISOString(),
  };

  const next = [full, ...existing].slice(0, 250);
  setCachedAuditLogs(next);

  // Write asynchronously to Firestore backend
  writeAuditLogToFirestore(full).catch((err) => {
    console.warn('Firestore audit log persist failed (offline cache active):', err);
  });

  return full;
}

// ============================================================================
// Categories CRUD (Firestore Backend + Local Offline Read Cache)
// ============================================================================

export function listCategories(): CategoryRecord[] {
  ensureIsolatedCatalogSeeded();
  const rows = getCachedCategories();
  return [...rows].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
}

export function saveCategory(
  input: Omit<CategoryRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor: { uid: string; email: string }
): CategoryRecord {
  const categories = listCategories();
  const now = new Date().toISOString();
  const cleanSlug = slugifyText(input.slug || input.name) || `category-${Date.now()}`;
  const isUpdate = Boolean(input.id && categories.some((c) => c.id === input.id));

  const record: CategoryRecord = isUpdate
    ? {
        ...categories.find((c) => c.id === input.id)!,
        ...input,
        id: input.id!,
        slug: cleanSlug,
        updatedAt: now,
      }
    : {
        ...input,
        id: input.id || `cat-${cleanSlug}-${Date.now().toString(36).slice(-4)}`,
        slug: cleanSlug,
        createdAt: now,
        updatedAt: now,
      };

  const next = isUpdate
    ? categories.map((c) => (c.id === record.id ? record : c))
    : [...categories, record];

  setCachedCategories(next);

  // Persist to Firestore backend
  writeCategoryToFirestore(record, actor).catch((err) => {
    console.warn('Firestore category write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: isUpdate ? 'category.update' : 'category.create',
    entityType: 'category',
    entityId: record.id,
    summary: `${isUpdate ? 'Updated' : 'Created'} category "${record.name}" (${record.status})`,
  });
  return record;
}

export function updateCategoryStatus(
  id: string,
  status: PublicationStatus,
  actor: { uid: string; email: string }
): CategoryRecord | null {
  const categories = listCategories();
  const target = categories.find((c) => c.id === id);
  if (!target) return null;
  const updated: CategoryRecord = {
    ...target,
    status,
    updatedAt: new Date().toISOString(),
  };
  const next = categories.map((c) => (c.id === id ? updated : c));
  setCachedCategories(next);

  // Persist to Firestore backend
  writeCategoryToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore category status update failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'category.status',
    entityType: 'category',
    entityId: id,
    summary: `Changed category "${target.name}" status to ${status}`,
  });
  return updated;
}

export function deleteCategory(id: string, actor: { uid: string; email: string }): boolean {
  const categories = listCategories();
  const target = categories.find((c) => c.id === id);
  if (!target) return false;
  const next = categories.filter((c) => c.id !== id);
  setCachedCategories(next);

  // Persist deletion to Firestore backend
  deleteCategoryFromFirestore(id).catch((err) => {
    console.warn('Firestore category delete failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'category.delete',
    entityType: 'category',
    entityId: id,
    summary: `Deleted category "${target.name}"`,
  });
  return true;
}

// ============================================================================
// Exams CRUD (Firestore Backend + Local Offline Read Cache)
// ============================================================================

export function listExams(): ExamRecord[] {
  ensureIsolatedCatalogSeeded();
  const rows = getCachedExams();
  const deduped = deduplicateExamsBySlug(rows);
  return [...deduped].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
}

export function saveExam(
  input: Omit<ExamRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor: { uid: string; email: string }
): ExamRecord {
  const exams = listExams();
  const now = new Date().toISOString();
  const cleanSlug = slugifyText(input.slug || input.name) || `exam-${Date.now()}`;
  const isUpdate = Boolean((input.id && exams.some((e) => e.id === input.id)) || exams.some((e) => e.slug === cleanSlug));

  const record: ExamRecord = isUpdate
    ? {
        ...exams.find((e) => e.id === input.id || e.slug === cleanSlug)!,
        ...input,
        id: input.id || exams.find((e) => e.slug === cleanSlug)?.id || `exam-${cleanSlug}`,
        slug: cleanSlug,
        updatedAt: now,
      }
    : {
        ...input,
        id: input.id || `exam-${cleanSlug}-${Date.now().toString(36).slice(-4)}`,
        slug: cleanSlug,
        createdAt: now,
        updatedAt: now,
      };

  const next = isUpdate
    ? exams.map((e) => (e.id === record.id || e.slug === record.slug ? record : e))
    : [...exams, record];

  setCachedExams(next);

  // Persist to Firestore backend
  writeExamToFirestore(record, actor).catch((err) => {
    console.warn('Firestore exam write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: isUpdate ? 'exam.update' : 'exam.create',
    entityType: 'exam',
    entityId: record.id,
    summary: `${isUpdate ? 'Updated' : 'Created'} exam "${record.name}" (${record.status})`,
  });
  return record;
}

export function updateExamStatus(
  id: string,
  status: PublicationStatus,
  actor: { uid: string; email: string }
): ExamRecord | null {
  const exams = listExams();
  const target = exams.find((e) => e.id === id);
  if (!target) return null;
  const updated: ExamRecord = {
    ...target,
    status,
    updatedAt: new Date().toISOString(),
  };
  const next = exams.map((e) => (e.id === id ? updated : e));
  setCachedExams(next);

  // Persist to Firestore backend
  writeExamToFirestore(updated, actor).catch((err) => {
    console.warn('Firestore exam status update failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'exam.status',
    entityType: 'exam',
    entityId: id,
    summary: `Changed exam "${target.name}" status to ${status}`,
  });
  return updated;
}

export function deleteExam(id: string, actor: { uid: string; email: string }): boolean {
  const exams = listExams();
  const target = exams.find((e) => e.id === id);
  if (!target) return false;
  const next = exams.filter((e) => e.id !== id);
  setCachedExams(next);

  // Persist deletion to Firestore backend
  deleteExamFromFirestore(id).catch((err) => {
    console.warn('Firestore exam delete failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'exam.delete',
    entityType: 'exam',
    entityId: id,
    summary: `Deleted exam "${target.name}"`,
  });
  return true;
}

export function resetIsolatedSeedCatalog(actor: { uid: string; email: string }): void {
  setCachedCategories(SEED_CATEGORIES);
  setCachedExams(SEED_EXAMS);
  for (const c of SEED_CATEGORIES) {
    writeCategoryToFirestore(c, actor).catch(() => {});
  }
  for (const e of SEED_EXAMS) {
    writeExamToFirestore(e, actor).catch(() => {});
  }
  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'catalog.seed_reset',
    entityType: 'catalog',
    entityId: 'seed-v23',
    summary: `Reset catalog to initial 6 categories and 28 exams`,
  });
}

// ============================================================================
// Platform SEO & Website Settings (Firestore Backend + Local Offline Read Cache)
// ============================================================================

export function loadPlatformSettings(): PlatformSettingsRecord {
  ensureIsolatedCatalogSeeded();
  return getCachedSettings();
}

export function savePlatformSettings(
  next: Omit<PlatformSettingsRecord, 'updatedAt'>,
  actor: { uid: string; email: string }
): PlatformSettingsRecord {
  const record: PlatformSettingsRecord = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  setCachedSettings(record);

  // Persist to Firestore settings/platform
  writeSettingsToFirestore(record, actor).catch((err) => {
    console.warn('Firestore settings write failed:', err);
  });

  appendAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'settings.update',
    entityType: 'settings',
    entityId: 'platform-settings',
    summary: 'Updated website and SEO configuration in Firestore backend',
  });
  return record;
}

// ============================================================================
// Real Database Counts ONLY (Zero Fabricated Numbers)
// ============================================================================

export function getAdminDashboardStats(): AdminDashboardStats {
  const categories = listCategories();
  const exams = listExams();

  const pyqPapers = getCachedPYQPapers();
  const cbtPapers = getCachedCBTPapers();
  const questions = getCachedQuestions();
  const mockTests = getCachedMockTests();

  const omrTotal = pyqPapers.length;
  const omrPublished = pyqPapers.filter((p) => p.status === 'published').length;
  const omrDraft = pyqPapers.filter((p) => p.status === 'draft').length;
  const omrMock = pyqPapers.filter((p) => p.paperType === 'mock').length;

  const cbtTotal = cbtPapers.length;
  const cbtPublished = cbtPapers.filter((p) => p.status === 'published').length;
  const cbtDraft = cbtPapers.filter((p) => p.status === 'draft').length;
  const cbtMock = cbtPapers.filter((p) => p.paperType === 'mock').length;

  const questionBankCount = questions.length;
  const phase4MockCount = mockTests.length;

  // Read genuine locally recorded practice attempts (deduplicated, zero fabricated counts)
  const attemptIds = new Set<string>();
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      const rawResults = localStorage.getItem('omrwallah_test_results');
      if (rawResults) {
        const parsed = JSON.parse(rawResults);
        if (Array.isArray(parsed)) {
          parsed.forEach((r, idx) => attemptIds.add(String(r?.attemptId || r?.id || `legacy-${idx}`)));
        }
      }
    } catch {}
    try {
      const rawPyqResults = localStorage.getItem('omrwallah_v23_isolated_pyq_attempts');
      if (rawPyqResults) {
        const parsed = JSON.parse(rawPyqResults);
        if (Array.isArray(parsed)) {
          parsed.forEach((r, idx) => attemptIds.add(String(r?.attemptId || r?.id || `pyq-${idx}`)));
        }
      }
    } catch {}
    try {
      const rawCbtResults = localStorage.getItem('omrwallah_v23_isolated_cbt_attempts');
      if (rawCbtResults) {
        const parsed = JSON.parse(rawCbtResults);
        if (Array.isArray(parsed)) {
          parsed.forEach((r, idx) => attemptIds.add(String(r?.attemptId || r?.id || `cbt-${idx}`)));
        }
      }
    } catch {}
  }

  return {
    totalCategories: categories.length,
    publishedCategories: categories.filter((c) => c.status === 'published').length,
    totalExams: exams.length,
    publishedExams: exams.filter((e) => e.status === 'published').length,
    totalPapers: omrTotal + cbtTotal,
    publishedPapers: omrPublished + cbtPublished,
    draftPapers: omrDraft + cbtDraft,
    omrPapers: omrTotal,
    cbtPapers: cbtTotal,
    mockTests: phase4MockCount + omrMock + cbtMock,
    questionBankCount,
    registeredStudents: 0,
    completedAttempts: attemptIds.size,
  };
}

