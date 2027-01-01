import React, { useState, useEffect } from 'react';
import { User, Mail, School, Award, Shield, Save, CheckCircle2, AlertCircle, BarChart3, Bookmark, FileText, LayoutDashboard, ListChecks, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { checkTestPassStatus } from '../services/testPassService';
import { AccountDataDeletionSection } from '../components/common/AccountDataDeletionSection';
import {
  MobileBadge,
  MobileListRow,
  MobilePrototypePage,
  MobileSectionTitle,
  mobilePrimaryButtonClass,
} from '../components/common/MobilePrototype';

interface ProfilePageProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
  onClearLocalData?: () => void;
  onNavigate?: (route: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  showToast,
  onOpenAuth,
  onClearLocalData,
  onNavigate,
}) => {
  const { user, userProfile, updateProfileData, logOut } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [targetExam, setTargetExam] = useState('');
  const [institute, setInstitute] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  // Asal plan Test Pass status se — profile.plan 'free' reh jata hai jab
  // pass grant/purchase se active ho, isliye FREE PLAN galat dikhta tha.
  const [passLabel, setPassLabel] = useState<string | null>(null);
  const [passChecking, setPassChecking] = useState(false);

  useEffect(() => {
    if (!user) {
      setPassLabel(null);
      setPassChecking(false);
      return;
    }
    let cancelled = false;
    setPassChecking(true);
    checkTestPassStatus()
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.hasActivePass && res.pass) {
          const expiry = res.pass.expiresAt
            ? new Date(res.pass.expiresAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : '';
          setPassLabel(`${res.pass.planName} active${expiry ? ` · ${expiry} tak` : ''}`);
        } else {
          setPassLabel(null);
        }
      })
      .catch(() => {
        if (!cancelled) setPassLabel(null);
      })
      .finally(() => {
        if (!cancelled) setPassChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const planLabel = passLabel
    ? passLabel
    : passChecking
      ? 'Plan check ho raha hai…'
      : `${userProfile?.plan || 'Free'} Plan`;

  useEffect(() => {
    // Sanitize any previous session dummy demo values
    const sanitizeDummy = (val?: string, dummyList: string[] = []) => {
      if (!val) return '';
      const trimmed = val.trim();
      return dummyList.some((d) => d.toLowerCase() === trimmed.toLowerCase()) ? '' : trimmed;
    };

    if (userProfile) {
      setName(userProfile.name || user?.displayName || '');
      setEmail(userProfile.email || user?.email || '');
      setTargetExam(
        sanitizeDummy(userProfile.targetExam, [
          'NEET UG 2026',
          'NEET / JEE 2026',
          'Target Exam',
        ])
      );
      setInstitute(
        sanitizeDummy(userProfile.institute, [
          'Allen Career Institute (Kota)',
          'Kota Coaching Institute',
          'Apex Medical Academy',
          'OMR Coaching Academy',
        ])
      );
      setRollNumber(
        sanitizeDummy(userProfile.rollNumber, ['24058912'])
      );
    } else if (user) {
      setName(user.displayName || user.email?.split('@')[0] || '');
      setEmail(user.email || '');
      setTargetExam('');
      setInstitute('');
      setRollNumber('');
    }
  }, [user, userProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (name?.trim()) {
        try {
          localStorage.setItem('omrwallah_user_name', name.trim());
        } catch (e) {}
      }
      if (user) {
        await updateProfileData({
          name: name.trim(),
          email,
          targetExam,
          institute,
          rollNumber,
        });
        showToast('Profile updated & synced to Cloud Firestore!', 'success');
      } else {
        showToast('Profile updated locally. Log in to sync with cloud!', 'info');
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save profile changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLogOut = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Firebase + Supabase dono session sign out (AuthContext.logOut)
      await logOut();
      showToast('Logout ho gaya. Phir milenge!', 'success');
      onNavigate?.('home');
    } catch (err) {
      console.error(err);
      showToast('Logout nahi ho paya, dobara try karo.', 'error');
      setLoggingOut(false);
    }
  };

  const initials = (name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <>
      <MobilePrototypePage
        title="My account"
        
        onBack={() => onNavigate?.('home')}
        flushBottom
      >
        <div className="space-y-4">
          <section className="rounded-[16px] border border-[#e3e8f1] bg-white px-[20px] py-[24px] text-center shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
            <span className="mx-auto mb-[12px] grid h-[72px] w-[72px] place-items-center rounded-full bg-[#1f5fe0] text-[28px] font-extrabold text-white" aria-hidden="true">
              {initials.charAt(0)}
            </span>
            <h2 className="m-0 truncate text-[19px] font-extrabold leading-tight text-[#1a2436]">
              {user ? name || 'Student account' : 'Student account'}
            </h2>
            <p className="mb-0 mt-[3px] truncate text-[13px] font-medium text-[#5d6b82]">
              {user ? email || 'Signed in' : 'Login karke progress save karo'}
            </p>
            <span className="mt-[13px] inline-flex min-h-[38px] items-center rounded-full border border-[#c7d7f5] bg-[#eef3fd] px-[15px] py-[9px] text-[13px] font-bold text-[#1748b5]">
              {planLabel}
            </span>
            {!user && onOpenAuth && (
              <button type="button" onClick={() => onOpenAuth('login')} className={`${mobilePrimaryButtonClass} mt-4 w-full`}>
                Sign in / register
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={handleLogOut}
                disabled={loggingOut}
                className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] border border-rose-200 bg-rose-50 px-4 py-3 text-[14px] font-bold text-rose-600 transition-colors hover:bg-rose-100 active:scale-[0.99] disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? 'Logout ho raha hai…' : 'Logout'}</span>
              </button>
            )}
          </section>

          <MobileSectionTitle className="pt-2">My learning</MobileSectionTitle>
          <div className="space-y-3">
            <MobileListRow icon={<LayoutDashboard className="h-5 w-5" />} title="Dashboard" subtitle="Practice progress" onClick={() => onNavigate?.('dashboard')} />
            <MobileListRow icon={<ListChecks className="h-5 w-5" />} title="My results" subtitle="Review attempts" onClick={() => onNavigate?.('results')} />
            <MobileListRow icon={<Bookmark className="h-5 w-5" />} title="Saved papers" subtitle="Bookmarked exams" onClick={() => onNavigate?.('dashboard')} />
            <MobileListRow icon={<FileText className="h-5 w-5" />} title="Saved sheets" subtitle="Created OMR sheets" onClick={() => onNavigate?.('saved')} />
            <MobileListRow icon={<BarChart3 className="h-5 w-5" />} title="Analytics" subtitle="Practice trends" onClick={() => onNavigate?.('analytics')} />
          </div>
          <MobileSectionTitle className="pt-2">Profile details</MobileSectionTitle>
        </div>
      </MobilePrototypePage>
    <div className="ow-container max-w-4xl px-6 pb-32 pt-0 space-y-6 md:px-6 md:py-8 lg:py-10">
      
      {!user && (
        <div className="hidden bg-indigo-50 border border-indigo-200 rounded-2xl p-4 md:flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#1E1B4B] flex-shrink-0" />
            <p className="text-xs text-[#1E1B4B] font-semibold">
              You are currently using local storage. Log in or create an account to persist your sheets and profile to Cloud Firestore.
            </p>
          </div>
          {onOpenAuth && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-3.5 py-1.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer whitespace-nowrap transition-colors"
            >
              Sign In / Sign Up
            </button>
          )}
        </div>
      )}

      {/* Top Banner */}
      <div className="ow-card p-6 sm:p-8 hidden md:flex flex-col sm:flex-row items-center gap-6">
        <div className="w-20 h-20 rounded-2xl bg-[#1E1B4B] text-white font-extrabold text-2xl flex items-center justify-center shadow-md shadow-indigo-950/15">
          {initials}
        </div>
        <div className="text-center sm:text-left space-y-1 flex-1">
          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
            <h1 className="text-2xl font-extrabold text-slate-900">{name || 'Student Aspirant'}</h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2.5 py-0.5 rounded-full">
              {planLabel}
            </span>
          </div>
          {(targetExam || institute) ? (
            <p className="text-xs text-slate-500">
              {targetExam ? `Target: ${targetExam}` : ''}
              {targetExam && institute ? ' • ' : ''}
              {institute || ''}
            </p>
          ) : (
            <p className="text-xs text-slate-400">
              Personalize your examination and institute credentials below
            </p>
          )}
        </div>
        {user && (
          <button
            type="button"
            onClick={handleLogOut}
            disabled={loggingOut}
            className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-5 py-2.5 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-100 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{loggingOut ? 'Logout ho raha hai…' : 'Logout'}</span>
          </button>
        )}
      </div>

      {/* Form Details */}
      <div className="ow-card p-6 sm:p-8">
        <form onSubmit={handleSave} className="space-y-5">
          <h3 className="font-extrabold text-base text-slate-900 pb-3 border-b border-slate-100">
            Student & Account Credentials
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] font-semibold"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
              <input
                type="email"
                value={email}
                disabled={!!user}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter email address"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] font-semibold disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Default Roll Number</label>
              <input
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="e.g. 1001"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Target Examination</label>
              <input
                type="text"
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                placeholder="e.g. NEET UG, JEE Main, Board Exam"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] font-semibold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Coaching / School Name</label>
              <input
                type="text"
                value={institute}
                onChange={(e) => setInstitute(e.target.value)}
                placeholder="e.g. Coaching Institute / School Name"
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B] font-semibold"
              />
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Self-Service Data & Account Deletion */}
      <AccountDataDeletionSection
        showToast={showToast}
        onClearLocalData={onClearLocalData}
        onNavigate={onNavigate}
      />

    </div>
    </>
  );
};
