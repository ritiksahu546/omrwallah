import React from 'react';
import { LayoutGrid, FileEdit, BookOpen, Award, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface MobileBottomNavProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentRoute,
  onNavigate,
  onOpenAuth,
}) => {
  const { user, loading } = useAuth();

  const isHome = currentRoute === 'home';
  const isCreate = currentRoute === 'creator';
  const isPractice = currentRoute === 'practice';
  const isResults = currentRoute === 'results';
  const isAccount = currentRoute === 'profile' || currentRoute === 'dashboard';

  // Hide mobile bottom navigation during active exam/practice workspaces so it never overlaps controls
  if (
    currentRoute === 'practice' ||
    currentRoute === 'pyq/local-practice' ||
    currentRoute.endsWith('/practice') ||
    currentRoute.endsWith('/attempt')
  ) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile Navigation Bar"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] md:hidden pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 items-end px-2 pt-1 pb-1.5">
        {/* 1. Home (consistent across auth states) */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={isHome ? 'page' : undefined}
          className="flex flex-col items-center justify-center py-1 min-h-[44px] cursor-pointer transition-colors group"
        >
          <div
            className={`p-1 transition-transform group-active:scale-90 ${
              isHome
                ? 'text-[#047857]'
                : 'text-slate-400 group-hover:text-slate-600'
            }`}
          >
            <LayoutGrid className="w-5 h-5 stroke-[2.2]" />
          </div>
          <span
            className={`text-[11px] tracking-tight transition-colors ${
              isHome
                ? 'text-[#047857] font-bold'
                : 'text-slate-500 font-medium'
            }`}
          >
            Home
          </span>
        </button>

        {/* 2. Create (Elevated circular accent button) */}
        <button
          type="button"
          onClick={() => onNavigate('creator')}
          className="flex flex-col items-center justify-center -mt-3.5 cursor-pointer group"
        >
          <div
            className={`w-11 h-11 rounded-full bg-[#047857] hover:bg-[#065F46] text-white flex items-center justify-center shadow-md shadow-emerald-900/20 border-3 border-white transition-transform group-active:scale-90 ${
              isCreate ? 'ring-2 ring-[#047857] ring-offset-1' : ''
            }`}
          >
            <FileEdit className="w-4.5 h-4.5 stroke-[2.4]" />
          </div>
          <span
            className={`text-[11px] mt-0.5 tracking-tight ${
              isCreate ? 'text-[#047857] font-extrabold' : 'text-slate-700 font-bold'
            }`}
          >
            Create
          </span>
        </button>

        {/* 3. Practice */}
        <button
          type="button"
          onClick={() => onNavigate('practice')}
          className="flex flex-col items-center justify-center py-1 cursor-pointer transition-colors group"
        >
          <div
            className={`p-1 transition-transform group-active:scale-90 ${
              isPractice ? 'text-[#047857]' : 'text-slate-400 group-hover:text-slate-600'
            }`}
          >
            <BookOpen className="w-5 h-5 stroke-[2.2]" />
          </div>
          <span
            className={`text-[11px] tracking-tight transition-colors ${
              isPractice ? 'text-[#047857] font-bold' : 'text-slate-500 font-medium'
            }`}
          >
            Practice
          </span>
        </button>

        {/* 4. Results */}
        <button
          type="button"
          onClick={() => onNavigate('results')}
          className="flex flex-col items-center justify-center py-1 cursor-pointer transition-colors group"
        >
          <div
            className={`p-1 transition-transform group-active:scale-90 ${
              isResults ? 'text-[#047857]' : 'text-slate-400 group-hover:text-slate-600'
            }`}
          >
            <Award className="w-5 h-5 stroke-[2.2]" />
          </div>
          <span
            className={`text-[11px] tracking-tight transition-colors ${
              isResults ? 'text-[#047857] font-bold' : 'text-slate-500 font-medium'
            }`}
          >
            Results
          </span>
        </button>

        {/* 5. Account (consistent label; routes to profile when signed in or login modal when signed out) */}
        <button
          type="button"
          disabled={loading}
          aria-current={isAccount ? 'page' : undefined}
          onClick={() => {
            if (loading) return;
            if (user) {
              onNavigate('profile');
            } else if (onOpenAuth) {
              onOpenAuth('login');
            } else {
              onNavigate('login');
            }
          }}
          className="flex flex-col items-center justify-center py-1 min-h-[44px] cursor-pointer disabled:cursor-wait transition-colors group"
        >
          <div
            className={`p-1 transition-transform group-active:scale-90 ${
              isAccount ? 'text-[#047857]' : 'text-slate-400 group-hover:text-slate-600'
            }`}
          >
            <User className="w-5 h-5 stroke-[2.2]" />
          </div>
          <span
            className={`text-[11px] tracking-tight transition-colors ${
              isAccount ? 'text-[#047857] font-bold' : 'text-slate-500 font-medium'
            }`}
          >
            Account
          </span>
        </button>
      </div>
    </nav>
  );
};
