import { setAnalyticsConsent } from './analytics';
import { LOCAL_EXPANSION_KEY_LIST } from './localProgressStore';

export type AgeGroup = 'unspecified' | 'under_18' | '18_plus';
export type ParentalConsentStatus =
  | 'not_required'
  | 'pending_verification'
  | 'guardian_declared';

export interface DPDPPrivacyPreferences {
  ageGroup: AgeGroup;
  parentalConsentStatus: ParentalConsentStatus;
  guardianName: string;
  guardianEmail: string;
  updatedAt: string;
}

export const DPDP_PRIVACY_PREFS_KEY = 'omrwallah_dpdp_privacy_prefs';

export const DEFAULT_DPDP_PRIVACY_PREFS: DPDPPrivacyPreferences = {
  ageGroup: 'unspecified',
  parentalConsentStatus: 'not_required',
  guardianName: '',
  guardianEmail: '',
  updatedAt: '',
};

export function loadDPDPPrivacyPreferences(): DPDPPrivacyPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_DPDP_PRIVACY_PREFS };
  try {
    const raw = window.localStorage.getItem(DPDP_PRIVACY_PREFS_KEY);
    if (!raw) return { ...DEFAULT_DPDP_PRIVACY_PREFS };
    const parsed = JSON.parse(raw) as Partial<DPDPPrivacyPreferences>;
    const ageGroup: AgeGroup =
      parsed.ageGroup === 'under_18' || parsed.ageGroup === '18_plus'
        ? parsed.ageGroup
        : 'unspecified';
    const parentalConsentStatus: ParentalConsentStatus =
      parsed.parentalConsentStatus === 'guardian_declared' ||
      parsed.parentalConsentStatus === 'pending_verification'
        ? parsed.parentalConsentStatus
        : ageGroup === 'under_18'
        ? 'pending_verification'
        : 'not_required';
    return {
      ageGroup,
      parentalConsentStatus,
      guardianName: typeof parsed.guardianName === 'string' ? parsed.guardianName : '',
      guardianEmail: typeof parsed.guardianEmail === 'string' ? parsed.guardianEmail : '',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { ...DEFAULT_DPDP_PRIVACY_PREFS };
  }
}

export function saveDPDPPrivacyPreferences(prefs: DPDPPrivacyPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: DPDPPrivacyPreferences = {
      ...prefs,
      guardianName: prefs.guardianName.trim().slice(0, 120),
      guardianEmail: prefs.guardianEmail.trim().toLowerCase().slice(0, 160),
      updatedAt: prefs.updatedAt || new Date().toISOString(),
    };
    window.localStorage.setItem(DPDP_PRIVACY_PREFS_KEY, JSON.stringify(normalized));
    // Under-18 privacy protection: automatically opt out of optional analytics
    if (normalized.ageGroup === 'under_18') {
      setAnalyticsConsent('denied');
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

const EXACT_STUDENT_STORAGE_KEYS = [
  'omrwallah_saved_sheets',
  'omrwallah_test_results',
  'omrwallah_custom_answer_key',
  'omrwallah_app_settings',
  'omrwallah_user_name',
  'omrwallah_dpdp_privacy_prefs',
  'omrwallah_practice_session_v1',
  'omrwallah_completed_attempt_ids',
  'omrwallah_practice_q_count',
  'omrwallah_practice_preset_id',
  'omrwallah_v23_isolated_pyq_attempts',
  'omrwallah_v23_pyq_completed_attempt_ids',
  'omrwallah_v23_isolated_cbt_attempts',
  'omrwallah_v23_cbt_completed_attempt_ids',
  ...LOCAL_EXPANSION_KEY_LIST,
];

const STUDENT_STORAGE_PREFIXES = [
  'omrwallah_saved_sheets_',
  'omrwallah_test_results_',
  'omrwallah_user_profile_',
  'omrwallah_v23_isolated_pyq_attempts_',
  'omrwallah_v23_pyq_completed_attempt_ids_',
  'omrwallah_v23_isolated_cbt_attempts_',
  'omrwallah_v23_cbt_completed_attempt_ids_',
  'omrwallah_v23_pyq_session_',
  'omrwallah_v23_cbt_session_',
  'omrwallah_v23_mock_session_',
  'omrwallah_v23_student_bookmarks_',
  'omrwallah_v23_student_downloads_',
  'omrwallah_v23_custom_mock_tests_',
  'omrwallah_v23_private_custom_tests_',
  'omrwallah_last_active_result_',
  'ow_local_',
];

/**
 * Permanently erases all student personal practice, saved sheets, bookmarks,
 * download history, custom mock tests, and settings from browser storage,
 * while preserving published catalog/paper records in the isolated test adapter.
 */
export function clearAllStudentLocalData(): { removedKeysCount: number } {
  if (typeof window === 'undefined') return { removedKeysCount: 0 };

  let removedKeysCount = 0;

  try {
    for (const key of EXACT_STUDENT_STORAGE_KEYS) {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key);
        removedKeysCount += 1;
      }
    }

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && STUDENT_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
      removedKeysCount += 1;
    }
  } catch {
    // ignore storage access errors
  }

  try {
    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith('omrwallah_')) {
        sessionKeysToRemove.push(k);
      }
    }
    for (const key of sessionKeysToRemove) {
      window.sessionStorage.removeItem(key);
      removedKeysCount += 1;
    }
  } catch {
    // ignore sessionStorage errors
  }

  return { removedKeysCount };
}
