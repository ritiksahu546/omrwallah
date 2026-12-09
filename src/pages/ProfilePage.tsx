import React, { useState, useEffect } from 'react';
import { User, Mail, School, Award, Shield, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AccountDataDeletionSection } from '../components/common/AccountDataDeletionSection';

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
  const { user, userProfile, updateProfileData } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [targetExam, setTargetExam] = useState('');
  const [institute, setInstitute] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [saving, setSaving] = useState(false);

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

  const initials = (name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="ow-container max-w-4xl py-6 sm:py-8 lg:py-10 space-y-6">
      
      {!user && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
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
      <div className="ow-card p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
        <div className="w-20 h-20 rounded-2xl bg-[#1E1B4B] text-white font-extrabold text-2xl flex items-center justify-center shadow-md shadow-indigo-950/15">
          {initials}
        </div>
        <div className="text-center sm:text-left space-y-1 flex-1">
          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
            <h1 className="text-2xl font-extrabold text-slate-900">{name || 'Student Aspirant'}</h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-[#1E1B4B] border border-indigo-200/80 px-2.5 py-0.5 rounded-full">
              {userProfile?.plan || 'Free'} Plan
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
  );
};
