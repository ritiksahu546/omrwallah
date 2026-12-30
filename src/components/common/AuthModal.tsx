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
  ScanLine,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AgeGroup } from '../../utils/privacyStorage';
import { useDialogA11y } from '../../hooks/useDialogA11y';

export type AuthModalMode = 'login' | 'signup' | 'reset-password';

interface AuthModalProps {
  isOpen: boolean;
  mode?: AuthModalMode;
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
  const { signInWithEmail, signUpWithEmail, resetPassword, signInWithGoogle, updatePassword } = useAuth();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);
  const [activeMode, setActiveMode] = useState<AuthModalMode>(mode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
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
    setGoogleLoading(false);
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

    if (activeMode === 'reset-password') {
      if (cleanPassword.length < 6) {
        setFieldErrors({ password: 'Password kam se kam 6 character ka rakho' });
        setErrorMsg('Password should be at least 6 characters long.');
        return;
      }
      if (cleanPassword !== cleanConfirmPassword) {
        setErrorMsg('Password aur Confirm Password match nahi kar rahe hain. Please verify again.');
        return;
      }
      setLoading(true);
      try {
        await updatePassword(cleanPassword);
        setLoading(false);
        if (onSuccess) onSuccess();
        onClose();
      } catch (err: any) {
        setLoading(false);
        setErrorMsg(err?.message || 'Password update nahi ho saka. Reset link dobara mangayein.');
      }
      return;
    }

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFieldErrors({ email: 'Sahi email likho, jaise name@example.com' });
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (!cleanPassword) {
      setFieldErrors({ password: 'Password likho' });
      setErrorMsg('Please enter your password.');
      return;
    }
    setFieldErrors({});

    if (activeMode === 'signup') {
      if (!name.trim()) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (cleanPassword.length < 6) {
        setFieldErrors({ password: 'Password kam se kam 6 character ka rakho' });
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

  const handleGoogleSignIn = async () => {
    if (googleLoading || loading) return;
    setGoogleLoading(true);
    setErrorMsg(null);
    setErrorCode(null);
    try {
      await signInWithGoogle();
      // Supabase OAuth redirect flow me page yahin se chala jata hai;
      // popup flow me success par modal band + caller ka resume chalega.
      setGoogleLoading(false);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      setGoogleLoading(false);
      const code = String(err?.code || '');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google sign-in band ho gaya. Dobara try karein ya email se sign in karein.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Browser ne Google popup block kiya. Popup allow karke dobara try karein, ya email se sign in karein.');
      } else {
        setErrorMsg(err?.message || 'Google sign-in abhi nahi ho saka. Email se sign in karein.');
      }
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

  const passwordsMatch = (activeMode === 'signup' || activeMode === 'reset-password') && confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = (activeMode === 'signup' || activeMode === 'reset-password') && confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeMode === 'reset-password' ? 'Set new password' : activeMode === 'login' ? 'Log in to OMRWallah' : 'Sign up for OMRWallah'}
      onClick={onClose}
      className="omr-mobile-prototype fixed inset-0 z-50 flex items-stretch justify-center overflow-y-auto bg-[#f5f7fb] p-0 md:items-center md:bg-slate-950/60 md:p-4 md:backdrop-blur-xs"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative flex min-h-full w-full max-w-none flex-col bg-[#f5f7fb] p-6 text-slate-900 focus:outline-none md:my-auto md:max-h-[92vh] md:max-w-md md:overflow-y-auto md:rounded-2xl md:border md:border-slate-200 md:bg-white md:p-8 md:shadow-2xl"
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-3 right-3 hidden min-w-[44px] min-h-[44px] items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-colors cursor-pointer md:flex"
        >
          <X className="w-5 h-5" />
        </button>

        <button type="button" onClick={onClose} className="mb-7 self-start text-[15px] font-bold leading-none text-[#2463eb] md:hidden">
          Back
        </button>

        {/* Header */}
        <div className="order-1 mb-5 text-left md:mb-6 md:text-center">
          <div className="mb-3 hidden items-center justify-center rounded-[10px] bg-[#2463eb] p-0 text-white shadow-xs md:inline-flex md:rounded-full md:p-[2px] md:bg-[#064E3B]">
            <span className="grid h-10 w-10 place-items-center md:hidden" aria-hidden="true"><ScanLine className="h-[25px] w-[25px]" /></span>
            <img
              src="/images/omrwallah-logo.png"
              alt="OMRWallah logo"
              width={56}
              height={56}
              className="hidden w-12 h-12 sm:w-14 sm:h-14 object-contain rounded-full bg-[#0F172A] md:block"
            />
          </div>
          <h1 className="text-[29px] font-extrabold leading-[1.16] tracking-[-0.025em] text-[#17243e] md:text-2xl md:text-slate-900">
            <span className="md:hidden">
              {activeMode === 'reset-password' ? 'Set new password' : activeMode === 'login' ? 'Sign in or register' : 'Create account'}
            </span>
            <span className="hidden md:inline">
              {activeMode === 'reset-password' ? (
                <>Set New Password</>
              ) : activeMode === 'login' ? (
                <>Welcome Back to OMR<span className="text-[#064E3B]">Wallah</span></>
              ) : (
                <>Join OMR<span className="text-[#064E3B]">Wallah</span> Free</>
              )}
            </span>
          </h1>
          <p className="mt-2.5 text-[15px] font-medium leading-[1.45] text-[#66748a] md:mt-1.5 md:text-xs md:text-slate-500">
            <span className="md:hidden">Use existing secure authentication</span>
            <span className="hidden md:inline">
              {activeMode === 'reset-password'
                ? 'Reset link verify ho gaya hai. Apna naya password set karein.'
                : activeMode === 'login'
                ? 'Sign in to access your cloud-saved OMR sheets and test history'
                : 'Start creating, practicing, and evaluating your OMRs in the cloud'}
            </span>
          </p>
        </div>

        {/* Password reset success banner */}
        {resetSent && (
          <div className="order-2 mb-4 p-3.5 bg-green-50 border border-green-200 rounded-xl text-xs text-green-900 flex items-start gap-2.5">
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
          <div className="order-2 mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-2">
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

        {activeMode !== 'reset-password' && (
          <div className="order-4 mt-3 space-y-3 md:order-none md:mb-4 md:mt-0">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={googleLoading || loading}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[13px] border border-[#dbe4f0] bg-white px-4 py-2.5 text-[15px] font-bold text-[#2463eb] transition-colors cursor-pointer disabled:opacity-50 md:min-h-[44px] md:border-slate-300 md:text-xs md:text-slate-800 md:hover:border-slate-400 md:hover:bg-slate-50 sm:md:text-sm"
            >
              <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true" width="18" height="18">
                <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z"/>
                <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5L1.3 17.3C3.3 21.3 7.3 24 12 24z"/>
                <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4L1.3 6.7C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l3.9-2.9z"/>
                <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l3.9 2.9c.9-2.8 3.6-4.9 6.8-4.9z"/>
              </svg>
              <span>{googleLoading ? 'Google se connect ho raha hai...' : 'Continue with Google'}</span>
            </button>
            <div className="hidden items-center gap-3 md:flex" aria-hidden="true">
              <span className="flex-1 border-t border-slate-200" />
              <span className="text-[11px] font-semibold text-slate-400">ya email se</span>
              <span className="flex-1 border-t border-slate-200" />
            </div>
          </div>
        )}

        {activeMode === 'login' && (
          <button
            type="button"
            onClick={handleResetPassword}
            disabled={resetLoading}
            className="order-5 mt-3 min-h-[44px] text-[15px] font-bold text-[#2463eb] disabled:opacity-50 md:hidden"
          >
            {resetLoading ? 'Sending...' : 'Reset password'}
          </button>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="order-3 space-y-4 rounded-[18px] border border-[#e2e8f1] bg-white p-5 md:order-none md:space-y-3.5 md:rounded-none md:border-0 md:p-0">
          {activeMode === 'signup' && (
            <div>
              <label className="mb-2 block text-[14px] font-bold text-[#17243e] md:mb-1 md:text-xs md:text-slate-700">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a97aa] md:left-3 md:top-3 md:h-4 md:w-4 md:translate-y-0 md:text-slate-400" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Student Name"
                  className="h-[52px] w-full rounded-[13px] border border-[#dbe4f0] bg-[#f5f7fb] pl-10 pr-3 text-[15px] font-medium text-[#17243e] placeholder:text-[#8a97aa] outline-none transition focus:border-[#2463eb] focus:bg-white focus:ring-2 focus:ring-[#2463eb]/15 md:h-auto md:rounded-xl md:border-slate-300 md:bg-white md:py-2.5 md:pl-9 md:text-sm md:placeholder-slate-400 md:focus:border-[#047857] md:focus:ring-emerald-500/20"
                />
              </div>
            </div>
          )}

          {activeMode !== 'reset-password' && (
          <div>
            <label className="mb-2 block text-[14px] font-bold text-[#17243e] md:mb-1 md:text-xs md:text-slate-700">
              <span className="md:hidden">Email</span><span className="hidden md:inline">Email Address</span>
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a97aa] md:left-3 md:top-3 md:h-4 md:w-4 md:translate-y-0 md:text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => { setEmail(e.target.value); setFieldErrors((f) => ({ ...f, email: undefined })); }}
                aria-invalid={Boolean(fieldErrors.email)}
                placeholder="name@example.com"
                className={`h-[52px] w-full rounded-[12px] border bg-[#f4f6fa] pl-10 pr-3 text-[15px] font-medium text-[#1a2436] placeholder:text-[#8a97ad] outline-none transition focus:bg-white focus:ring-2 md:h-auto md:rounded-xl md:bg-white md:py-2.5 md:pl-9 md:text-sm ${fieldErrors.email ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15' : 'border-[#e3e8f1] focus:border-[#1f5fe0] focus:ring-[#1f5fe0]/15'}`}
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1.5 text-[12.5px] font-semibold text-rose-600" role="alert">{fieldErrors.email}</p>
            )}
          </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[14px] font-bold text-[#17243e] md:text-xs md:text-slate-700">
                {activeMode === 'reset-password' ? 'New Password' : 'Password'}
              </label>
              {activeMode === 'login' && (
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={resetLoading}
                  className="hidden text-[11px] text-[#047857] hover:text-[#065F46] font-bold hover:underline cursor-pointer items-center gap-1 md:flex"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{resetLoading ? 'Sending...' : 'Forgot Password?'}</span>
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a97aa] md:left-3 md:top-3 md:h-4 md:w-4 md:translate-y-0 md:text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => { setPassword(e.target.value); setFieldErrors((f) => ({ ...f, password: undefined })); }}
                aria-invalid={Boolean(fieldErrors.password)}
                placeholder="••••••••"
                className="h-[52px] w-full rounded-[13px] border border-[#dbe4f0] bg-[#f5f7fb] pl-10 pr-11 text-[15px] font-medium text-[#17243e] placeholder:text-[#8a97aa] outline-none transition focus:border-[#2463eb] focus:bg-white focus:ring-2 focus:ring-[#2463eb]/15 md:h-auto md:rounded-xl md:border-slate-300 md:bg-white md:py-2.5 md:pl-9 md:pr-10 md:text-sm md:placeholder-slate-400 md:focus:border-[#047857] md:focus:ring-emerald-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#8a97aa] hover:text-slate-700 md:top-3 md:translate-y-0 md:p-0.5 md:text-slate-400"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {(activeMode === 'signup' || activeMode === 'reset-password') && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[14px] font-bold text-[#17243e] md:text-xs md:text-slate-700">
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-[#8a97aa] hover:text-slate-700 md:top-3 md:translate-y-0 md:p-0.5 md:text-slate-400"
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
            className="mt-1 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#1f5fe0] px-4 text-[15px] font-bold text-white shadow-[0_6px_16px_rgba(31,95,224,0.28)] transition active:bg-[#1748b5] disabled:opacity-50 max-md:sticky max-md:bottom-3 max-md:z-10 md:mt-3 md:py-3 md:text-sm"
          >
            {loading ? (
              <span>{activeMode === 'reset-password' ? 'Password update ho raha hai...' : 'Authenticating...'}</span>
            ) : (
              <>
                <span>{activeMode === 'reset-password' ? 'Set New Password' : activeMode === 'login' ? 'Sign in' : 'Create Account'}</span>
                <ArrowRight className="hidden h-4 w-4 md:block" />
              </>
            )}
          </button>
        </form>

        {/* Toggle mode */}
        {activeMode !== 'reset-password' && (
        <div className="order-5 mt-5 text-center text-[14px] font-medium text-[#66748a] md:order-none md:mt-6 md:text-xs md:text-slate-500">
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
        )}
        <footer className="order-6 mt-auto pt-10 text-center text-[13px] font-medium leading-relaxed text-[#66748a] md:hidden">
          <p>OMRWallah · Independent educational platform</p>
          <p className="mt-1">
            <a href="/privacy-policy" className="font-bold text-[#2463eb]">Privacy</a>
            {' · '}
            <a href="/terms" className="font-bold text-[#2463eb]">Terms</a>
            {' · '}
            <a href="/faq" className="font-bold text-[#2463eb]">Help</a>
          </p>
        </footer>
      </div>
    </div>
  );
};
