import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Bell,
  Printer,
  Shield,
  Save,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  saveAppSettings,
} from '../utils/appSettings';
import {
  getAnalyticsConsent,
  setAnalyticsConsent,
  isBrowserPrivacySignalEnabled,
} from '../utils/analytics';
import {
  AgeGroup,
  DPDPPrivacyPreferences,
  loadDPDPPrivacyPreferences,
  saveDPDPPrivacyPreferences,
} from '../utils/privacyStorage';
import { useAuth } from '../context/AuthContext';
import { AccountDataDeletionSection } from '../components/common/AccountDataDeletionSection';

interface SettingsPageProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onClearLocalData?: () => void;
  onNavigate?: (route: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  showToast,
  onClearLocalData,
  onNavigate,
}) => {
  const { user, userProfile, updateProfileData } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [analyticsEnabled, setAnalyticsEnabled] = useState<boolean>(
    () => getAnalyticsConsent() === 'granted'
  );
  const [dpdpPrefs, setDpdpPrefs] = useState<DPDPPrivacyPreferences>(() =>
    loadDPDPPrivacyPreferences()
  );
  const [savingDpdp, setSavingDpdp] = useState(false);
  const browserPrivacySignal = isBrowserPrivacySignalEnabled();

  useEffect(() => {
    if (userProfile?.ageGroup) {
      setDpdpPrefs((prev) => ({
        ageGroup: userProfile.ageGroup || prev.ageGroup,
        parentalConsentStatus:
          userProfile.parentalConsentStatus || prev.parentalConsentStatus,
        guardianName: userProfile.guardianName ?? prev.guardianName,
        guardianEmail: userProfile.guardianEmail ?? prev.guardianEmail,
        updatedAt: userProfile.privacyConsentUpdatedAt || prev.updatedAt,
      }));
    }
  }, [userProfile]);

  const handleUpdate = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleToggleAnalytics = (checked: boolean) => {
    if (dpdpPrefs.ageGroup === 'under_18' && checked) {
      showToast(
        'Optional analytics stays disabled for under-18 privacy protection.',
        'info'
      );
      setAnalyticsEnabled(false);
      setAnalyticsConsent('denied');
      return;
    }
    setAnalyticsEnabled(checked);
    setAnalyticsConsent(checked ? 'granted' : 'denied');
    showToast(
      checked
        ? 'Usage analytics enabled. No personal info or student answers are ever sent.'
        : 'Usage analytics disabled on this browser.',
      'info'
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveAppSettings(settings);
    const effectiveAnalytics = dpdpPrefs.ageGroup === 'under_18' ? false : analyticsEnabled;
    setAnalyticsEnabled(effectiveAnalytics);
    setAnalyticsConsent(effectiveAnalytics ? 'granted' : 'denied');
    showToast('Application preferences saved and applied!', 'success');
  };

  const handleReset = () => {
    setSettings(DEFAULT_APP_SETTINGS);
    saveAppSettings(DEFAULT_APP_SETTINGS);
    const defaultAnalytics =
      dpdpPrefs.ageGroup !== 'under_18' && !isBrowserPrivacySignalEnabled();
    setAnalyticsEnabled(defaultAnalytics);
    setAnalyticsConsent(defaultAnalytics ? 'granted' : 'denied');
    showToast('Preferences restored to default settings.', 'info');
  };

  const handleSaveDpdpPreferences = async () => {
    if (dpdpPrefs.ageGroup === 'under_18') {
      if (dpdpPrefs.parentalConsentStatus === 'guardian_declared') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!dpdpPrefs.guardianName.trim() || !emailRegex.test(dpdpPrefs.guardianEmail.trim())) {
          showToast(
            'Please provide a valid parent/guardian name and email when guardian consent is declared.',
            'error'
          );
          return;
        }
      }
    }

    setSavingDpdp(true);
    try {
      const now = new Date().toISOString();
      const nextPrefs: DPDPPrivacyPreferences = {
        ageGroup: dpdpPrefs.ageGroup,
        parentalConsentStatus:
          dpdpPrefs.ageGroup === 'under_18'
            ? dpdpPrefs.parentalConsentStatus === 'guardian_declared'
              ? 'guardian_declared'
              : 'pending_verification'
            : 'not_required',
        guardianName: dpdpPrefs.ageGroup === 'under_18' ? dpdpPrefs.guardianName.trim() : '',
        guardianEmail:
          dpdpPrefs.ageGroup === 'under_18'
            ? dpdpPrefs.guardianEmail.trim().toLowerCase()
            : '',
        updatedAt: now,
      };

      saveDPDPPrivacyPreferences(nextPrefs);
      setDpdpPrefs(nextPrefs);

      if (nextPrefs.ageGroup === 'under_18') {
        setAnalyticsEnabled(false);
        setAnalyticsConsent('denied');
      }

      if (user) {
        await updateProfileData({
          ageGroup: nextPrefs.ageGroup,
          parentalConsentStatus: nextPrefs.parentalConsentStatus,
          guardianName: nextPrefs.guardianName,
          guardianEmail: nextPrefs.guardianEmail,
        });
      }

      showToast(
        nextPrefs.ageGroup === 'under_18'
          ? 'Under-18 privacy settings saved and optional analytics disabled.'
          : 'Age & privacy preferences saved.',
        'success'
      );
    } catch {
      showToast('Could not sync privacy preferences to cloud. Saved locally.', 'error');
    } finally {
      setSavingDpdp(false);
    }
  };

  return (
    <div className="ow-container max-w-4xl py-6 sm:py-8 lg:py-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Application Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          Customize your default exam marking scheme, practice behavior, print dimensions, privacy
          preferences, and data controls
        </p>
      </div>

      {!user && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0 mt-0.5">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-amber-950">Guest Mode Preferences</h2>
              <p className="text-xs text-amber-800/90 mt-0.5 leading-relaxed">
                You are managing preferences on this local browser. Sign in or create a free student/teacher account to sync your test history, custom sheets, and scorecard analytics across devices.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate?.('login')}
            className="px-4 py-2 rounded-xl bg-[#1E1B4B] text-white text-xs font-bold shrink-0 hover:bg-[#2A2663] transition-colors cursor-pointer self-start sm:self-center"
          >
            Sign In / Register (100% Free)
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Online Practice & Evaluation Preferences */}
        <div className="ow-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Sliders className="w-5 h-5 text-[#1E1B4B]" />
            <h3 className="font-extrabold text-base text-slate-900">
              Online Practice &amp; Evaluation Settings
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Default Exam Marking Scheme
              </label>
              <select
                value={`${settings.defaultMarkingCorrect}_${settings.defaultMarkingWrong}`}
                onChange={(e) => {
                  const [c, w] = e.target.value.split('_').map(Number);
                  setSettings((prev) => ({
                    ...prev,
                    defaultMarkingCorrect: c,
                    defaultMarkingWrong: w,
                  }));
                }}
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="4_-1">NEET / JEE (+4 Correct, -1 Wrong)</option>
                <option value="2_-0.5">UPSC / SSC (+2 Correct, -0.5 Wrong)</option>
                <option value={`1_${-(1 / 3)}`}>Railway / RRB (+1 Correct, -1/3 Wrong)</option>
                <option value="1_-0.25">Banking (+1 Correct, -0.25 Wrong)</option>
                <option value="1_0">CTET / School Assessment (+1 Correct, No Negative)</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div className="pr-3">
                <div className="text-xs font-bold text-slate-900">
                  Auto-Advance Question After Marking
                </div>
                <div className="text-[11px] text-slate-500">
                  ON by default. Jab ON ho, option chunne par agla sawal apne aap khul jata hai.
                  Abhi: {settings.autoAdvance ? 'ON' : 'OFF'}.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoAdvance}
                onChange={(e) => handleUpdate('autoAdvance', e.target.checked)}
                className="w-4 h-4 accent-[#1E1B4B] rounded cursor-pointer shrink-0"
              />
            </div>
          </div>
        </div>

        {/* Print & PDF Export Defaults */}
        <div className="ow-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Printer className="w-5 h-5 text-[#1E1B4B]" />
            <h3 className="font-extrabold text-base text-slate-900">
              Print &amp; PDF Export Defaults
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Default Paper Size
              </label>
              <select
                value={settings.defaultPaperSize}
                onChange={(e) =>
                  handleUpdate(
                    'defaultPaperSize',
                    e.target.value as AppSettings['defaultPaperSize']
                  )
                }
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="A4">Standard A4 (210 × 297 mm)</option>
                <option value="Letter">US Letter (216 × 279 mm)</option>
                <option value="Legal">Legal Sheet (216 × 356 mm)</option>
              </select>
            </div>

            <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Auto-Save Creator Changes
                </div>
                <div className="text-[11px] text-slate-500">
                  Keep draft OMR configurations preserved in browser storage
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoSaveCreator}
                onChange={(e) => handleUpdate('autoSaveCreator', e.target.checked)}
                className="w-4 h-4 accent-[#1E1B4B] rounded cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="ow-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Bell className="w-5 h-5 text-[#1E1B4B]" />
            <h3 className="font-extrabold text-base text-slate-900">
              Notifications &amp; Alerts
            </h3>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Weekly Performance Digest
                </div>
                <div className="text-[11px] text-slate-500">
                  Summary of practice accuracy and speed trends
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.emailReports}
                onChange={(e) => handleUpdate('emailReports', e.target.checked)}
                className="w-4 h-4 accent-[#1E1B4B] rounded"
              />
            </label>

            <label className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Instant Evaluation Score Popups
                </div>
                <div className="text-[11px] text-slate-500">
                  Show toast notifications immediately after submitting a practice sheet
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.instantAlerts}
                onChange={(e) => handleUpdate('instantAlerts', e.target.checked)}
                className="w-4 h-4 accent-[#1E1B4B] rounded"
              />
            </label>
          </div>
        </div>

        {/* Privacy & Analytics Preferences */}
        <div className="ow-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
            <Shield className="w-5 h-5 text-[#1E1B4B]" />
            <h3 className="font-extrabold text-base text-slate-900">
              Privacy &amp; Usage Analytics
            </h3>
          </div>

          <label className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer gap-3">
            <div>
              <div className="text-xs font-bold text-slate-900">
                Allow Anonymous Usage Analytics (Google Analytics 4)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Helps improve OMR templates, PDF layouts, and practice tools. Personal details,
                emails, roll numbers, and student answer selections are never transmitted.
                {browserPrivacySignal && (
                  <span className="block text-[#1E1B4B] font-semibold mt-1">
                    Browser privacy signal (Do Not Track / Global Privacy Control) detected —
                    analytics defaults to off unless you opt in.
                  </span>
                )}
                {dpdpPrefs.ageGroup === 'under_18' && (
                  <span className="block text-amber-800 font-semibold mt-1">
                    Under-18 age group active — optional analytics is disabled automatically.
                  </span>
                )}
              </div>
            </div>
            <input
              type="checkbox"
              checked={dpdpPrefs.ageGroup === 'under_18' ? false : analyticsEnabled}
              disabled={dpdpPrefs.ageGroup === 'under_18'}
              onChange={(e) => handleToggleAnalytics(e.target.checked)}
              className="w-4 h-4 accent-[#1E1B4B] rounded shrink-0"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="submit"
            className="px-6 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Preferences</span>
          </button>
        </div>
      </form>

      {/* Age-Appropriate Privacy & Parental Consent (DPDP Preparation) */}
      <div className="ow-card p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
          <Users className="w-5 h-5 text-[#1E1B4B]" />
          <div>
            <h3 className="font-extrabold text-base text-slate-900">
              Age-Appropriate Privacy &amp; Parental Consent (DPDP Preparation)
            </h3>
            <p className="text-[11px] text-slate-500">
              Manage under-18 privacy protections and parent/guardian contact details
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Learner Age Group
            </label>
            <select
              value={dpdpPrefs.ageGroup}
              onChange={(e) => {
                const nextAge = e.target.value as AgeGroup;
                setDpdpPrefs((prev) => ({
                  ...prev,
                  ageGroup: nextAge,
                  parentalConsentStatus:
                    nextAge === 'under_18'
                      ? prev.parentalConsentStatus === 'guardian_declared'
                        ? 'guardian_declared'
                        : 'pending_verification'
                      : 'not_required',
                }));
              }}
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B]"
            >
              <option value="unspecified">Not Specified (Guest / Standard)</option>
              <option value="18_plus">18 Years or Older</option>
              <option value="under_18">Under 18 Years (Parental Consent Flow)</option>
            </select>
          </div>

          {dpdpPrefs.ageGroup === 'under_18' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Parental / Guardian Consent Status
              </label>
              <select
                value={dpdpPrefs.parentalConsentStatus}
                onChange={(e) =>
                  setDpdpPrefs((prev) => ({
                    ...prev,
                    parentalConsentStatus: e.target
                      .value as DPDPPrivacyPreferences['parentalConsentStatus'],
                  }))
                }
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B]"
              >
                <option value="pending_verification">Pending Parent/Guardian Review</option>
                <option value="guardian_declared">Parent/Guardian Consent Declared</option>
              </select>
            </div>
          )}
        </div>

        {dpdpPrefs.ageGroup === 'under_18' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Parent / Guardian Full Name
              </label>
              <input
                type="text"
                value={dpdpPrefs.guardianName}
                onChange={(e) =>
                  setDpdpPrefs((prev) => ({ ...prev, guardianName: e.target.value }))
                }
                placeholder="Parent or lawful guardian name"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Parent / Guardian Contact Email
              </label>
              <input
                type="email"
                value={dpdpPrefs.guardianEmail}
                onChange={(e) =>
                  setDpdpPrefs((prev) => ({ ...prev, guardianEmail: e.target.value }))
                }
                placeholder="guardian@example.com"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>
            <p className="sm:col-span-2 text-[11px] text-slate-600 leading-relaxed">
              Under-18 learners can always use OMRWallah free in Guest Mode without an account.
              Optional Google Analytics is disabled automatically when Under 18 is selected. Parents
              or guardians may withdraw consent or delete data at any time below or via{' '}
              <strong>omrwallah@gmail.com</strong>.
            </p>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingDpdp}
            onClick={handleSaveDpdpPreferences}
            className="px-5 py-2 bg-[#1E1B4B] hover:bg-[#0F172A] text-white font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingDpdp ? 'Saving...' : 'Save Age & Privacy Settings'}
          </button>
        </div>
      </div>

      {/* Self-Service Data & Account Deletion */}
      <AccountDataDeletionSection
        showToast={showToast}
        onClearLocalData={onClearLocalData}
        onNavigate={onNavigate}
      />
    </div>
  );
};
