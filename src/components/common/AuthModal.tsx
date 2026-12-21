import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AgeGroup } from '../../utils/privacyStorage';
import { useDialogA11y } from '../../hooks/useDialogA11y';

interface AuthModalProps {
  isOpen: boolean;
  mode?: 'login' | 'signup';
  onClose: () => void;
  onSwitchMode?: (mode: 'login' | 'signup') => void;
  onSuccess?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  mode = 'login',
  onClose,
  onSwitchMode,
  onSuccess,
}) => {
  const { signInWithEmail, signUpWithEmail, resetPassword } = useAuth();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);
  const [activeMode, setActiveMode] = useState<'login' | 'signup'>(mode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('18_plus');
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianConsentChecked, setGuardianConsentChecked] = useState(false);

  useEffect(() => {
    setActiveMode(mode);
    setErrorMsg(null);
    setErrorCode(null);
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setAgeGroup('18_plus');
    setGuardianName('');
    setGuardianEmail('');
    setGuardianConsentChecked(false);
  }, [mode, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorCode(null);
    setResetSent(false);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    const cleanConfirmPassword = confirmPassword.trim();

    if (!cleanEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (!cleanPassword) {
      setErrorMsg('Please enter your password.');
      return;
    }

    if (activeMode === 'signup') {
      if (!name.trim()) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (cleanPassword.length < 6) {
        setErrorMsg('Password should be at least 6 characters long.');
        return;
      }
      if (cleanPassword !== cleanConfirmPassword) {
        setErrorMsg('Password aur Confirm Password match nahi kar rahe hain. Please verify again.');
        return;
      }
      if (ageGroup === 'under_18') {
        if (!guardianName.trim() || guardianName.trim().length < 2) {
          setErrorMsg('Please enter your parent or guardian full name for under-18 account setup.');
          return;
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!guardianEmail.trim() || !emailRegex.test(guardianEmail.trim())) {
          setErrorMsg('Please enter a valid parent or guardian email address.');
          return;
        }
        if (!guardianConsentChecked) {
          setErrorMsg(
            'Parent or guardian consent confirmation is required to create an under-18 account (or close this modal to use OMRWallah free in Guest Mode without an account).'
          );
          return;
        }
      }
    }

    setLoading(true);

    try {
      if (activeMode === 'login') {
        await signInWithEmail(cleanEmail, cleanPassword);
      } else {
        await signUpWithEmail(cleanEmail, cleanPassword, name.trim(), {
          ageGroup,
          parentalConsentStatus:
            ageGroup === 'under_18' ? 'guardian_declared' : 'not_required',
          guardianName: ageGroup === 'under_18' ? guardianName.trim() : '',
          guardianEmail: ageGroup === 'under_18' ? guardianEmail.trim().toLowerCase() : '',
        });
      }
      setLoading(false);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      setLoading(false);
      console.error('Authentication error:', err);
      const code = err.code || '';
      setErrorCode(code);

      if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
        setErrorMsg('Invalid email or password. If you forgot your password, you can reset it below or switch to sign up.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg(`An account with "${cleanEmail}" already exists. Please sign in below.`);
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Password should be at least 6 characters long.');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Too many failed attempts. Please reset your password or wait a moment.');
      } else {
        setErrorMsg(err.message || 'Authentication failed. Please check your credentials.');
      }
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Please enter your email address in the field above to receive the password reset link.');
      return;
    }
    setResetLoading(true);
    setErrorMsg(null);
    try {
      await resetPassword(cleanEmail);
      setResetSent(true);
      setErrorMsg(null);
      setErrorCode(null);
    } catch (err: any) {
      console.error('Password reset error:', err);
      if (err.code === 'auth/user-not-found') {
        setErrorMsg('No user found with this email. Please click "Sign Up" to create an account.');
      } else {
        setErrorMsg('Could not send password reset email. Please verify the email address.');
      }
    } finally {
      setResetLoading(false);
    }
  };

  const switchMode = (newMode: 'login' | 'signup') => {
    setActiveMode(newMode);
    setErrorMsg(null);
    setErrorCode(null);
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (onSwitchMode) onSwitchMode(newMode);
  };

  const passwordsMatch = activeMode === 'signup' && confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = activeMode === 'signup' && confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeMode === 'login' ? 'Log in to OMRWallah' : 'Sign up for OMRWallah'}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="bg-white text-slate-900 rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative border border-slate-200 my-auto max-h-[92vh] overflow-y-auto focus:outline-none"
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center mb-3 rounded-full p-[2px] bg-[#064E3B] shadow-xs">
            <img
              src="/images/omrwallah-logo.png"
              alt="OMRWallah logo"
              width={56}
              height={56}
              className="w-12 h-12 sm:w-14 sm:h-14 object-contain rounded-full bg-[#0F172A] block"
            />
          </div>
          <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {activeMode === 'login' ? (
              <>Welcome Back to OMR<span className="text-[#064E3B]">Wallah</span></>
            ) : (
              <>Join OMR<span className="text-[#064E3B]">Wallah</span> Free</>
            )}
          </h3>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            {activeMode === 'login'
              ? 'Sign in to access your cloud-saved OMR sheets and test history'
              : 'Start creating, practicing, and evaluating your OMRs in the cloud'}
          </p>
        </div>

        {/* Password reset success banner */}
        {resetSent && (
          <div className="mb-4 p-3.5 bg-green-50 border border-green-200 rounded-xl text-xs text-green-900 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-green-900">Password Reset Link Sent!</p>
              <p className="text-[11px] text-green-800 mt-0.5 leading-relaxed">
                Check your email inbox or spam folder for instructions to reset your password, then return here to sign in.
              </p>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{errorMsg}</div>
            </div>

            {errorCode === 'auth/email-already-in-use' && (
              <div className="flex items-center gap-2 pt-2 border-t border-rose-200/80">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="px-3 py-1.5 bg-[#064E3B] hover:bg-[#312E81] text-white font-bold rounded-lg cursor-pointer text-xs transition-colors"
                >
                  Sign In to this Account →
                </button>
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={resetLoading}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 font-bold rounded-lg hover:bg-slate-50 cursor-pointer text-xs transition-colors"
                >
                  {resetLoading ? 'Sending...' : 'Reset Password'}
                </button>
              </div>
            )}

            {(errorCode === 'auth/invalid-credential' ||
              errorCode === 'auth/wrong-password' ||
              errorCode === 'auth/user-not-found') && (
              <div className="flex items-center gap-2 pt-2 border-t border-rose-200/80">
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={resetLoading}
                  className="px-3 py-1.5 bg-[#064E3B] hover:bg-[#312E81] text-white font-bold rounded-lg cursor-pointer text-xs transition-colors"
                >
                  {resetLoading ? 'Sending Link...' : 'Email Reset Link'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 font-bold rounded-lg hover:bg-slate-50 cursor-pointer text-xs transition-colors"
                >
                  Sign Up New
                </button>
              </div>
            )}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {activeMode === 'signup' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Student Name"
                  className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#047857] transition-colors"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#047857] transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700">
                Password
              </label>
              {activeMode === 'login' && (
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={resetLoading}
                  className="text-[11px] text-[#047857] hover:text-[#065F46] font-bold hover:underline cursor-pointer flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{resetLoading ? 'Sending...' : 'Forgot Password?'}</span>
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#047857] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {activeMode === 'signup' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  Confirm Password
                </label>
                {passwordsMatch && (
                  <span className="text-[11px] font-bold text-[#15803D] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Passwords match
                  </span>
                )}
                {passwordsMismatch && (
                  <span className="text-[11px] font-bold text-rose-600">
                    Does not match
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className={`w-4 h-4 absolute left-3 top-3 ${passwordsMismatch ? 'text-rose-500' : 'text-slate-400'}`} />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm bg-white text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 transition-colors ${
                    passwordsMismatch
                      ? 'border border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                      : passwordsMatch
                      ? 'border border-green-500 focus:ring-green-500/20 focus:border-green-600'
                      : 'border border-slate-300 focus:ring-emerald-500/20 focus:border-[#047857]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {activeMode === 'signup' && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#064E3B] shrink-0" />
                <span>Age &amp; Privacy Confirmation (DPDP Preparation)</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAgeGroup('18_plus')}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    ageGroup === '18_plus'
                      ? 'bg-[#064E3B] text-white border-[#064E3B]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  18 or older
                </button>
                <button
                  type="button"
                  onClick={() => setAgeGroup('under_18')}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    ageGroup === 'under_18'
                      ? 'bg-[#064E3B] text-white border-[#064E3B]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Under 18
                </button>
              </div>

              {ageGroup === 'under_18' && (
                <div className="space-y-2 pt-1 border-t border-slate-200">
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Under-18 learners can use all OMRWallah tools free in Guest Mode without an
                    account. To create a synced account, enter a parent/guardian contact below.
                    Optional analytics is automatically disabled for under-18 accounts.
                  </p>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Parent / Guardian Full Name"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#064E3B]"
                  />
                  <input
                    type="email"
                    value={guardianEmail}
                    onChange={(e) => setGuardianEmail(e.target.value)}
                    placeholder="Parent / Guardian Email Address"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#064E3B]"
                  />
                  <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer leading-snug">
                    <input
                      type="checkbox"
                      checked={guardianConsentChecked}
                      onChange={(e) => setGuardianConsentChecked(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 accent-[#064E3B] shrink-0"
                    />
                    <span>
                      I confirm my parent or lawful guardian has reviewed the Privacy Policy and
                      consents to creating this free student account.
                    </span>
                  </label>
                </div>
              )}

              <p className="text-[10px] text-slate-500 leading-relaxed">
                By creating an account you agree to our{' '}
                <a
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#064E3B] font-bold hover:underline"
                >
                  Terms
                </a>{' '}
                and{' '}
                <a
                  href="/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#064E3B] font-bold hover:underline"
                >
                  Privacy Policy
                </a>
                .
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 mt-3 ow-btn-primary text-xs sm:text-sm disabled:opacity-50"
          >
            {loading ? (
              <span>Authenticating...</span>
            ) : (
              <>
                <span>{activeMode === 'login' ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Toggle mode */}
        <div className="mt-6 text-center text-xs text-slate-500">
          {activeMode === 'login' ? (
            <span>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="text-[#064E3B] hover:text-[#C2410C] font-extrabold hover:underline cursor-pointer ml-1"
              >
                Sign Up
              </button>
            </span>
          ) : (
            <span>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[#064E3B] hover:text-[#C2410C] font-extrabold hover:underline cursor-pointer ml-1"
              >
                Sign In
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
