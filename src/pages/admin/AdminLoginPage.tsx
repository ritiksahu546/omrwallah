import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, AlertCircle, LogOut, ArrowLeft, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isIsolatedAdminAdapterActive } from '../../services/adminDataService';

interface AdminLoginPageProps {
  verificationReason?: string;
  checkingAccess: boolean;
  onNavigate: (route: string) => void;
  onRetryVerification: () => void;
  onLogout?: () => Promise<void> | void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  verificationReason,
  checkingAccess,
  onNavigate,
  onRetryVerification,
  onLogout,
}) => {
  const { user, signInWithEmail, signInWithGoogle, logOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isolatedAdapter = isIsolatedAdminAdapterActive();

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter both your admin email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await signInWithEmail(email.trim(), password);
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed. Verify your Firebase credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setSubmitting(true);
    try {
      if (onLogout) {
        await onLogout();
      } else {
        await logOut();
        onNavigate('admin/login');
      }
    } catch (err: any) {
      setError(err?.message || 'Sign out failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1E1B4B] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to OMRWallah</span>
          </button>
          <span className="text-[11px] font-mono font-bold text-[#1E1B4B]">SUPER ADMIN PORTAL</span>
        </div>

        <div className="ow-card p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 text-[#1E1B4B] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              OMRWallah Super Admin
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Protected by Firebase Authentication and verified <code className="font-mono text-[#1E1B4B]">admins/&#123;uid&#125;</code> (<code className="font-mono">super_admin</code>) role authorization.
            </p>
          </div>

          {checkingAccess ? (
            <div className="py-8 text-center text-xs font-semibold text-slate-500">
              Verifying Firebase session and admin role...
            </div>
          ) : user ? (
            /* Authenticated user without active super_admin record */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{verificationReason?.toLowerCase().includes('quota') ? 'Database Quota Exhausted' : 'Unauthorized Account'}</span>
                </div>
                <p className="text-xs text-rose-700 leading-relaxed">
                  {verificationReason ||
                    'Your Firebase account does not hold an active super_admin record in admins/{uid}.'}
                </p>
                <div className="pt-2 border-t border-rose-200/80 text-[11px] font-mono text-rose-900 space-y-0.5 break-all">
                  <div>Email: {user.email || '—'}</div>
                  <div>UID: {user.uid}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#1E1B4B]" />
                  <span>How the Site Owner Grants Super Admin Access</span>
                </div>
                <p>
                  For security, admin roles are never self-assigned from the browser UI. Create a document at <code className="font-mono text-slate-900">admins/{user.uid}</code> in Firebase Console with <code className="font-mono text-slate-900">&#123; role: &quot;super_admin&quot;, active: true &#125;</code>
                  {isolatedAdapter
                    ? ', or configure VITE_DEV_ADMIN_UIDS in your isolated local test environment (see ADMIN_GUIDE.md).'
                    : '.'}
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onRetryVerification}
                  className="flex-1 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                >
                  Re-check Admin Role
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSignOut}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Signing out...' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleEmailLogin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Admin Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="username"
                      placeholder="owner@domain.com"
                      className="w-full pl-9 pr-3 py-2.5 text-xs font-medium bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B] focus:ring-2 focus:ring-[#1E1B4B]/15"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter Firebase account password"
                      className="w-full pl-9 pr-3 py-2.5 text-xs font-medium bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#1E1B4B] focus:ring-2 focus:ring-[#1E1B4B]/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                >
                  {submitting ? 'Signing in...' : 'Sign In with Email'}
                </button>
              </form>

              <div className="relative flex items-center justify-center text-[11px] text-slate-400">
                <div className="border-t border-slate-200 flex-1" />
                <span className="px-3 font-semibold">OR</span>
                <div className="border-t border-slate-200 flex-1" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs rounded-xl cursor-pointer transition-colors"
              >
                Continue with Google Account
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-500">
          OMRWallah • Practice Today. Perform Better Tomorrow.
        </p>
      </div>
    </div>
  );
};
