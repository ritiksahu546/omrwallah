import React, { useState } from 'react';
import {
  Trash2,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { clearAllStudentLocalData } from '../../utils/privacyStorage';

interface AccountDataDeletionSectionProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onClearLocalData?: () => void;
  onNavigate?: (route: string) => void;
}

export const AccountDataDeletionSection: React.FC<AccountDataDeletionSectionProps> = ({
  showToast,
  onClearLocalData,
  onNavigate,
}) => {
  const { user, userProfile, deleteAccountAndData } = useAuth();
  const accountEmail = user?.email || userProfile?.email || 'aapka signed-in account';

  // Local data clear states
  const [confirmLocalClear, setConfirmLocalClear] = useState(false);
  const [localClearedNotice, setLocalClearedNotice] = useState<string | null>(null);

  // Cloud account deletion states
  const [showDeleteFlow, setShowDeleteFlow] = useState(false);
  const [deleteTypedText, setDeleteTypedText] = useState('');
  const [deleteCheckbox, setDeleteCheckbox] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [requiresReauthProvider, setRequiresReauthProvider] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
    retryable?: boolean;
    failedSteps?: string[];
  } | null>(null);

  const handleClearLocalBrowserData = () => {
    if (!confirmLocalClear) {
      showToast('Please tick the confirmation box before clearing local browser data.', 'info');
      return;
    }
    const { removedKeysCount } = clearAllStudentLocalData();
    onClearLocalData?.();
    setConfirmLocalClear(false);
    setLocalClearedNotice(
      `Local browser data cleared (${removedKeysCount} stored item${
        removedKeysCount === 1 ? '' : 's'
      } removed). Your saved local sheets, practice attempts, bookmarks, downloads, and custom mock tests on this device have been erased.`
    );
    showToast('All local student data cleared from this browser.', 'success');
  };

  const handleDeleteAccount = async (useGoogleReauth = false) => {
    setDeleteFeedback(null);
    if (deleteTypedText.trim().toUpperCase() !== 'DELETE' || !deleteCheckbox) {
      setDeleteFeedback({
        type: 'error',
        text: 'Type DELETE in uppercase and confirm the checkbox before proceeding.',
      });
      return;
    }
    if (requiresReauthProvider === 'password' && !reauthPassword.trim()) {
      setDeleteFeedback({
        type: 'error',
        text: 'Please enter your current password to verify your identity.',
      });
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await deleteAccountAndData({
        password: reauthPassword.trim() || undefined,
        reauthWithGoogle: useGoogleReauth,
      });

      if (res.ok) {
        onClearLocalData?.();
        setDeleteFeedback({ type: 'success', text: res.message });
        setShowDeleteFlow(false);
        setDeleteTypedText('');
        setDeleteCheckbox(false);
        setReauthPassword('');
        setRequiresReauthProvider(null);
        showToast('Account and cloud data permanently deleted.', 'success');
        if (onNavigate) {
          onNavigate('home');
        }
      } else {
        if (res.requiresReauth) {
          setRequiresReauthProvider(res.providerId || 'password');
        }
        setDeleteFeedback({
          type: 'error',
          text: res.message,
          retryable: res.retryable,
          failedSteps: res.failedSteps,
        });
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="ow-card border-rose-200 p-6 space-y-5">
      <div className="flex items-center gap-2.5 border-b border-rose-100 pb-3">
        <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
          <Trash2 className="w-5 h-5" />
        </div>
        <div>
          <h3 className="font-extrabold text-base text-slate-900">
            Data &amp; Account Deletion (Self-Service)
          </h3>
          <p className="text-[11px] text-slate-500">
            Erase browser-stored practice data or permanently delete your signed-in account and
            cloud records.
          </p>
        </div>
      </div>

      {/* 1. Clear Local Browser Data (Works for Guest & Signed-In) */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
        <div className="space-y-1">
          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
            1. Clear Local Browser Data (Immediate)
          </h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Removes locally stored OMR sheet configurations, practice scorecards, PYQ/CBT/Mock
            in-progress sessions and attempt history, bookmarks, download history, custom mock
            tests, and privacy preferences from this browser.
          </p>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={confirmLocalClear}
            onChange={(e) => {
              setConfirmLocalClear(e.target.checked);
              setLocalClearedNotice(null);
            }}
            className="w-4 h-4 mt-0.5 accent-rose-600 rounded cursor-pointer shrink-0"
          />
          <span>
            I understand this permanently clears my student practice data saved on this browser.
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!confirmLocalClear}
            onClick={handleClearLocalBrowserData}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Local Browser Data</span>
          </button>
        </div>

        {localClearedNotice && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-xs text-green-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
            <span>{localClearedNotice}</span>
          </div>
        )}
      </div>

      {/* 2. Permanently Delete Account & Cloud Firestore Data */}
      <div className="p-4 bg-rose-50/50 border border-rose-200 rounded-xl space-y-3">
        <div className="space-y-1">
          <h4 className="text-xs sm:text-sm font-extrabold text-rose-950 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>2. Permanently Delete Account &amp; Cloud Data</span>
          </h4>
          {user ? (
            <p className="text-xs text-slate-700 leading-relaxed">
              Signed in as <strong className="text-slate-900">{accountEmail}</strong>. Deleting your
              account removes your Firebase Authentication login, your{' '}
              <code className="bg-white px-1 py-0.5 rounded border border-rose-200 font-mono text-[11px]">
                users
              </code>{' '}
              profile, all cloud-saved{' '}
              <code className="bg-white px-1 py-0.5 rounded border border-rose-200 font-mono text-[11px]">
                omr_sheets
              </code>
              ,{' '}
              <code className="bg-white px-1 py-0.5 rounded border border-rose-200 font-mono text-[11px]">
                attempts
              </code>
              ,{' '}
              <code className="bg-white px-1 py-0.5 rounded border border-rose-200 font-mono text-[11px]">
                results
              </code>
              ,{' '}
              <code className="bg-white px-1 py-0.5 rounded border border-rose-200 font-mono text-[11px]">
                test_results
              </code>
              ,{' '}
              <code className="bg-white px-1 py-0.5 rounded border border-rose-200 font-mono text-[11px]">
                bookmarks
              </code>
              , private Storage files, and local browser data. If any required cleanup step fails,
              your login stays intact so you can safely retry.
            </p>
          ) : (
            <p className="text-xs text-slate-600 leading-relaxed">
              You are currently browsing in Guest Mode (no signed-in Firebase account). If you
              previously created an account, sign in to delete it immediately here, or email{' '}
              <a
                href="mailto:omrwallah@gmail.com?subject=%5BOMRWallah%20Account%20Deletion%20Request%5D"
                className="text-[#1E1B4B] font-bold hover:underline"
              >
                omrwallah@gmail.com
              </a>{' '}
              from your registered email address (acknowledged within 24 hours, completed within 15
              days).
            </p>
          )}
        </div>

        {user && !showDeleteFlow && (
          <button
            type="button"
            onClick={() => {
              setShowDeleteFlow(true);
              setDeleteFeedback(null);
            }}
            className="px-4 py-2 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Begin Account Deletion...
          </button>
        )}

        {user && showDeleteFlow && (
          <div className="p-4 bg-white border border-rose-200 rounded-xl space-y-3.5">
            <div className="flex items-start gap-2 text-xs text-rose-900 bg-rose-50 p-3 rounded-lg border border-rose-200">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                <strong>Final Safeguard:</strong> This permanently deletes your Firebase Auth
                account and Cloud Firestore records immediately. Standard infrastructure backups
                maintained by Google/Firebase rotate automatically (up to 30 days).
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Type <code className="font-mono text-rose-700 font-extrabold">DELETE</code> to
                confirm
              </label>
              <input
                type="text"
                value={deleteTypedText}
                onChange={(e) => setDeleteTypedText(e.target.value)}
                placeholder="Type DELETE"
                className="w-full sm:max-w-xs px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-600 font-mono"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteCheckbox}
                onChange={(e) => setDeleteCheckbox(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-rose-600 rounded cursor-pointer shrink-0"
              />
              <span>
                I permanently confirm deletion of my OMRWallah account ({accountEmail}), my cloud
                sheets &amp; scorecards, and my local practice data.
              </span>
            </label>

            {requiresReauthProvider === 'password' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Re-enter Current Password to Verify Identity</span>
                </label>
                <input
                  type="password"
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Your current account password"
                  className="w-full sm:max-w-xs px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-rose-600"
                />
              </div>
            )}

            {deleteFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold space-y-1.5 ${
                  deleteFeedback.type === 'error'
                    ? 'bg-rose-50 border border-rose-200 text-rose-800'
                    : 'bg-green-50 border border-green-200 text-green-900'
                }`}
              >
                <p>{deleteFeedback.text}</p>
                {deleteFeedback.failedSteps && deleteFeedback.failedSteps.length > 0 && (
                  <p className="text-[11px] font-mono text-rose-700">
                    Pending cleanup steps: {deleteFeedback.failedSteps.join(', ')}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {requiresReauthProvider === 'google.com' ? (
                <button
                  type="button"
                  disabled={
                    deletingAccount ||
                    deleteTypedText.trim().toUpperCase() !== 'DELETE' ||
                    !deleteCheckbox
                  }
                  onClick={() => handleDeleteAccount(true)}
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-800 disabled:bg-slate-300 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  {deletingAccount
                    ? 'Verifying & Deleting...'
                    : 'Verify with Google & Permanently Delete'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    deletingAccount ||
                    deleteTypedText.trim().toUpperCase() !== 'DELETE' ||
                    !deleteCheckbox
                  }
                  onClick={() => handleDeleteAccount(false)}
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-800 disabled:bg-slate-300 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  {deletingAccount
                    ? 'Deleting Account & Data...'
                    : deleteFeedback?.retryable
                      ? 'Retry Account Deletion'
                      : 'Permanently Delete Account & Data'}
                </button>
              )}
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => {
                  setShowDeleteFlow(false);
                  setDeleteTypedText('');
                  setDeleteCheckbox(false);
                  setReauthPassword('');
                  setRequiresReauthProvider(null);
                  setDeleteFeedback(null);
                }}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>
            Need assisted erasure or parental data withdrawal? Email{' '}
            <a
              href="mailto:omrwallah@gmail.com"
              className="text-[#1E1B4B] font-bold hover:underline"
            >
              omrwallah@gmail.com
            </a>{' '}
            (24-hour acknowledgement, 15-day resolution).
          </span>
        </div>
      </div>
    </div>
  );
};
