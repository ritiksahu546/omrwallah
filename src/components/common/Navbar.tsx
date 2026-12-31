import React, { useEffect, useState } from 'react';
import {
  FileText,
  Menu,
  X,
  Layers,
  User as UserIcon,
  ArrowRight,
  Plus,
  LogOut,
  Sliders,
  ShieldCheck,
  ChevronDown,
  Receipt,
  UserRound,
  Search,
  ArrowRight as ArrowRightIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';
import { isSupabaseActive } from '../../lib/supabase';
import { trackOMREvent } from '../../utils/analytics';
import { BubbleGridIcon } from './RealisticArt';

interface NavbarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onUpgradePro?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRoute,
  onNavigate,
  onOpenAuth,
}) => {
  const { user, userProfile, loading, logOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [openNavGroup, setOpenNavGroup] = useState<string | null>(null);
  const [pinnedNavGroup, setPinnedNavGroup] = useState<string | null>(null);
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);

  // Close open navigation dropdowns, account menu, or mobile drawer on Escape
  useEffect(() => {
    if (!openNavGroup && !userDropdownOpen && !mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenNavGroup(null);
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openNavGroup, userDropdownOpen, mobileMenuOpen]);

  // Role-gated visibility check reusing the exact same verification logic as /admin
  // (stays strictly false / invisible for guests, students, and non-admin accounts)
  useEffect(() => {
    let active = true;
    if (!user) {
      setIsVerifiedAdmin(false);
      return;
    }
    // Supabase mode me Navbar ka admin check Firestore admins/{uid} getDoc
    // hit karke quota cooldown banata tha; admin link yahan skip/false.
    // /admin route ka apna verification flow unchanged hai.
    if (isSupabaseActive()) {
      setIsVerifiedAdmin(false);
      return;
    }
    import('../../services/adminDataService')
      .then(({ verifySuperAdminAccess }) => verifySuperAdminAccess(user))
      .then((res) => {
        if (active) {
          setIsVerifiedAdmin(Boolean(res.authorized));
        }
      })
      .catch(() => {
        if (active) {
          setIsVerifiedAdmin(false);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  // Grouped dropdown navigation keeping the desktop header clean in a single row
  const desktopNavGroups = [
    {
      id: 'omr',
      label: 'OMR Tools',
      routes: ['creator', 'templates', 'omr-sheet-pdf', 'blank-omr-sheet-pdf', 'online-omr-sheet', 'practice'],
      items: [
        { label: 'OMR Creator', route: 'creator', href: '/creator', desc: 'Design 5–200Q A4 sheets' },
        { label: 'OMR Templates', route: 'templates', href: '/templates', desc: 'Ready-to-print exam sets' },
        { label: 'Blank OMR Sheet PDF', route: 'blank-omr-sheet-pdf', href: '/blank-omr-sheet-pdf', desc: '25 to 200 question grids' },
        { label: 'All OMR Sheet PDFs', route: 'omr-sheet-pdf', href: '/omr-sheet-pdf', desc: 'Monochrome printable PDFs' },
        { label: 'Online OMR Practice', route: 'practice', href: '/practice', desc: 'Digital timer & instant scorecard' },
      ],
    },
    {
      id: 'exam',
      label: 'Exams & Kits',
      routes: ['free-kit', 'exam-planner', 'test-pass', 'pyq', 'pyq/local-practice', 'cbt', 'mock-tests', 'omr-exams', 'ctet-omr-sheet', 'neet-omr-sheet', 'hindi/ctet-omr-sheet'],
      items: [
        { label: 'Upload PDF & Start Practice', route: 'pyq/local-practice', href: '/pyq/local-practice', desc: 'Apna question paper PDF + digital OMR' },
        { label: 'Free Exam Kit (5 PDFs)', route: 'free-kit', href: '/free-kit', desc: 'Planner, CDP sheet & topics' },
        { label: 'Exam Planner PDF', route: 'exam-planner', href: '/exam-planner', desc: '30/60/90 din padhai ka naksha' },
        { label: 'Test Pass (₹149/₹299)', route: 'test-pass', href: '/test-pass', desc: 'Live PYQ/CBT papers (6 months)' },
        { label: 'PYQ Library', route: 'pyq', href: '/pyq', desc: 'Previous year question papers' },
        { label: 'CBT Practice', route: 'cbt', href: '/cbt', desc: 'Computer-based mock simulator' },
        { label: 'Mock Tests', route: 'mock-tests', href: '/mock-tests', desc: 'Timed full & mini mocks' },
        { label: 'Exam Guides', route: 'omr-exams', href: '/omr-exams', desc: 'CTET, NEET, JEE, SSC, CUET' },
      ],
    },
    {
      id: 'tools',
      label: 'Tools & Games',
      routes: ['student-tools', 'pdf-tools', 'image-tools', 'teacher-tools', 'kids-games', 'brain-games', 'daily-learning'],
      items: [
        { label: 'Student Tools (14)', route: 'student-tools', href: '/student-tools', desc: 'Calculators, timers & planner' },
        { label: 'PDF Tools (7)', route: 'pdf-tools', href: '/pdf-tools', desc: 'Merge, split & compress locally' },
        { label: 'Image Tools (8)', route: 'image-tools', href: '/image-tools', desc: 'Photo, signature & resize' },
        { label: 'Teacher Tools (7)', route: 'teacher-tools', href: '/teacher-tools', desc: 'Worksheets, MCQs & answer keys' },
        { label: 'Learning Games (12)', route: 'kids-games', href: '/kids-games', desc: 'Maths, spelling & memory' },
        { label: 'Brain Games (10)', route: 'brain-games', href: '/brain-games', desc: 'Sudoku, series & logic drills' },
      ],
    },
    {
      id: 'resources',
      label: 'Resources',
      routes: ['free-resources', 'dashboard', 'blog', 'faq', 'pricing'],
      items: [
        { label: 'Free Resources Library', route: 'free-resources', href: '/free-resources', desc: 'Study tables & printables' },
        { label: 'Student Dashboard', route: 'dashboard', href: '/dashboard', desc: 'Saved sheets & scorecards' },
        { label: 'OMR Knowledge Hub', route: 'blog', href: '/blog', desc: 'Guides & exam strategies' },
        { label: 'FAQ & Help', route: 'faq', href: '/faq', desc: 'Answers & print tips' },
        { label: 'Free Tools & Test Pass', route: 'pricing', href: '/pricing', desc: 'Free tools, 1 free demo in live-paper exams' },
      ],
    },
  ];

  // Full responsive drawer list preserving every primary & expansion link
  const mobileDrawerLinks = [
    { label: 'Home', route: 'home', href: '/' },
    { label: 'Upload PDF & Start Practice', route: 'pyq/local-practice', href: '/pyq/local-practice' },
    { label: 'Free Exam Kit (5 PDFs)', route: 'free-kit', href: '/free-kit' },
    { label: 'Exam Planner PDF', route: 'exam-planner', href: '/exam-planner' },
    { label: 'Test Pass (₹149/₹299)', route: 'test-pass', href: '/test-pass' },
    { label: 'PYQ Library', route: 'pyq', href: '/pyq' },
    { label: 'CBT Practice', route: 'cbt', href: '/cbt' },
    { label: 'Mock Tests', route: 'mock-tests', href: '/mock-tests' },
    { label: 'OMR Creator', route: 'creator', href: '/creator' },
    { label: 'OMR Templates', route: 'templates', href: '/templates' },
    { label: 'OMR Sheet PDF', route: 'omr-sheet-pdf', href: '/omr-sheet-pdf' },
    { label: 'Blank OMR Sheet PDF', route: 'blank-omr-sheet-pdf', href: '/blank-omr-sheet-pdf' },
    { label: 'Online OMR Practice', route: 'practice', href: '/practice' },
    { label: 'Student Tools (14)', route: 'student-tools', href: '/student-tools' },
    { label: 'Kids Learning Games (12)', route: 'kids-games', href: '/kids-games' },
    { label: 'Brain Games (10)', route: 'brain-games', href: '/brain-games' },
    { label: 'PDF Tools (7)', route: 'pdf-tools', href: '/pdf-tools' },
    { label: 'Image Tools (8)', route: 'image-tools', href: '/image-tools' },
    { label: 'Teacher Tools (7)', route: 'teacher-tools', href: '/teacher-tools' },
    { label: 'Daily Learning (6)', route: 'daily-learning', href: '/daily-learning' },
    { label: 'Free Resources Library', route: 'free-resources', href: '/free-resources' },
    { label: 'CTET OMR Sheet', route: 'ctet-omr-sheet', href: '/ctet-omr-sheet' },
    { label: 'Exam Guides', route: 'omr-exams', href: '/omr-exams' },
    { label: 'Blog & Guides', route: 'blog', href: '/blog' },
    { label: 'FAQ', route: 'faq', href: '/faq' },
    { label: 'Student Dashboard', route: 'dashboard', href: '/dashboard' },
  ];

  const isRouteActive = (route: string) =>
    currentRoute === route ||
    (route === 'pyq' && currentRoute.startsWith('pyq/')) ||
    (route === 'cbt' && currentRoute.startsWith('cbt/')) ||
    (route === 'mock-tests' && currentRoute.startsWith('mock-tests/'));

  const handleLogOut = async () => {
    setUserDropdownOpen(false);
    setMobileMenuOpen(false);
    await logOut();
    onNavigate('home');
  };

  return (
    <header className="omr-mobile-design-font sticky top-0 z-40 bg-white text-[#17243e] md:text-[#0F172A] border-b border-[#e3e8f1] md:border-slate-200/90 shadow-none md:shadow-2xs">
      <div className="ow-container max-md:px-[18px] max-[350px]:px-[12px]">
        <div className="flex items-center justify-between h-[68px] md:h-16 gap-2 sm:gap-5">
          {/* Brand Logo */}
          <a
            href="/"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('home');
              }
            }}
            aria-label="OMRWallah Homepage"
            className="flex items-center gap-[9px] md:gap-2.5 text-left group cursor-pointer focus:outline-none shrink-0"
          >
            <span className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-[10px] bg-[#1f5fe0] text-white md:hidden" aria-hidden="true"><BubbleGridIcon className="h-[24px] w-[24px]" /></span>
            <span className="hidden h-[42px] w-[42px] shrink-0 place-items-center rounded-[11px] bg-[#1f5fe0] text-white md:grid" aria-hidden="true">
              <BubbleGridIcon className="h-[25px] w-[25px]" />
            </span>
            <div className="shrink-0">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-[18px] max-md:font-extrabold md:text-[21px] font-[800] tracking-[-0.65px] text-[#17243e] whitespace-nowrap md:font-extrabold md:text-xl md:tracking-tight md:text-[#1a2436]">
                  OMR<span className="text-[#1f5fe0]">Wallah</span>
                </span>
              </div>
              <p className="text-[11px] text-[#5d6b82] font-medium leading-none mt-[2px] md:hidden whitespace-nowrap">
                Practice today. Perform better.
              </p>
              <p className="text-[11px] text-[#5d6b82] font-medium tracking-tight mt-0.5 hidden md:block whitespace-nowrap">
                Practice today. Perform better.
              </p>
            </div>
          </a>

          {/* Primary Desktop Navigation with clean dropdown menus */}
          <nav
            className="hidden lg:flex items-center gap-0.5"
            aria-label="Main Navigation"
            onMouseLeave={() => { setOpenNavGroup(null); setPinnedNavGroup(null); }}
          >
            <a
              href="/"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  setOpenNavGroup(null);
                  onNavigate('home');
                }
              }}
              className={`px-2.5 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                currentRoute === 'home'
                  ? 'text-[#047857] bg-emerald-50 ring-1 ring-inset ring-emerald-300/80 font-bold'
                  : 'text-slate-700 hover:text-[#047857] hover:bg-emerald-50/60'
              }`}
            >
              Home
            </a>

            {desktopNavGroups.map((group) => {
              const isOpen = openNavGroup === group.id;
              const isGroupActive = group.routes.some((r) => isRouteActive(r));
              return (
                <div
                  key={group.id}
                  className="relative"
                  onMouseEnter={() => setOpenNavGroup(group.id)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      // Hover se pehle hi khula hai to pehla click use band
                      // na kare (wahi bug tha) — pin karo, dusra click band.
                      if (isOpen && pinnedNavGroup === group.id) {
                        setOpenNavGroup(null);
                        setPinnedNavGroup(null);
                      } else {
                        setOpenNavGroup(group.id);
                        setPinnedNavGroup(group.id);
                      }
                    }}
                    className={`px-2.5 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                      isGroupActive || isOpen
                        ? 'text-[#047857] bg-emerald-50 font-bold'
                        : 'text-slate-700 hover:text-[#047857] hover:bg-emerald-50/60'
                    }`}
                  >
                    <span>{group.label}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180 text-[#047857]' : 'text-slate-400'}`} />
                  </button>

                  {isOpen && (
                    <div className="ow-menu-in absolute left-0 top-full pt-1.5 w-64 z-50">
                      <div className="bg-white border border-slate-200 text-slate-900 rounded-2xl shadow-xl p-2 space-y-0.5">
                        {group.items.map((item) => (
                          <a
                            key={item.route}
                            href={item.href}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                if (item.route === 'test-pass') {
                                  trackOMREvent('test_pass_cta_clicked', { source: 'navbar' });
                                }
                                setOpenNavGroup(null);
                                onNavigate(item.route);
                              }
                            }}
                            className={`block px-3 py-2 rounded-xl transition-colors ${
                              isRouteActive(item.route)
                                ? 'bg-emerald-50 text-[#047857] font-bold'
                                : 'hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div className="text-xs font-bold">{item.label}</div>
                            <div className="text-[11px] text-slate-500">{item.desc}</div>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <form
              className="hidden h-[44px] w-[232px] items-center gap-2 rounded-[12px] border border-[#e3e8f1] bg-[#f4f6fa] py-0 pl-3.5 pr-1.5 transition-[width,background-color,border-color] duration-300 focus-within:w-[312px] focus-within:border-[#c7d7f5] focus-within:bg-white xl:flex"
              onSubmit={(e) => {
                e.preventDefault();
                const q = String(new FormData(e.currentTarget).get('q') || '').trim();
                // SSC/Banking/Railway jaise CBT-only exam PYQ me 0 aate the —
                // search dono mode ke hisab se sahi library bhejo.
                const cbtOnly = /\b(ssc|cgl|chsl|cpo|gd|mts|banking|ibps|sbi|rrb|railway|ntpc|alp)\b/i.test(q);
                onNavigate(
                  q
                    ? `${cbtOnly ? 'cbt' : 'pyq'}?q=${encodeURIComponent(q)}`
                    : 'pyq'
                );
              }}
            >
              <Search className="h-[17px] w-[17px] shrink-0 text-[#8a97ad]" aria-hidden="true" />
              <input
                name="q"
                type="search"
                placeholder="CTET, SSC CGL, UPSC…"
                aria-label="Exam ya paper khojen"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] font-medium text-[#1a2436] outline-none placeholder:text-[#8a97ad]"
              />
              <button
                type="submit"
                aria-label="Search"
                className="grid h-[34px] w-[34px] shrink-0 cursor-pointer place-items-center rounded-[9px] bg-[#1f5fe0] text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
              >
                <ArrowRightIcon className="h-[16px] w-[16px]" aria-hidden="true" />
              </button>
            </form>
            <div className="hidden 2xl:flex">
              <PWAInstallButton variant="nav" />
            </div>

            {loading ? (
              <div
                aria-hidden="true"
                className="hidden sm:flex items-center justify-end gap-2 w-[164px] h-9 shrink-0"
              >
                <div className="h-9 w-16 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-9 w-22 rounded-xl bg-slate-200/80 animate-pulse" />
              </div>
            ) : user ? (
              <div className="hidden items-center justify-end gap-2 relative md:flex sm:min-w-[164px]">
                <button
                  type="button"
                  onClick={() => onNavigate('creator')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs ow-btn-primary shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create OMR</span>
                </button>

                {/* User Dropdown */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    className="flex items-center gap-1.5 p-1 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors cursor-pointer shrink-0"
                    title={userProfile?.name || user.displayName || user.email || 'User Account'}
                    aria-expanded={userDropdownOpen}
                    aria-label="Account menu"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#047857] text-white font-bold flex items-center justify-center text-xs shrink-0 ring-1 ring-emerald-300/40">
                      {(userProfile?.name || user.displayName || user.email || 'U')
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                    <span className="text-xs font-bold text-slate-800 max-w-[90px] truncate hidden 2xl:inline-block pr-1">
                      {userProfile?.name || user.displayName || user.email?.split('@')[0]}
                    </span>
                  </button>

                  {userDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50">
                      <div className="px-4 py-2.5 border-b border-slate-100">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {userProfile?.name || user.displayName || 'Student'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                        <p className="mt-1 text-[10px] font-bold text-[#047857]">
                          Free OMR Tools • Test Pass
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('dashboard');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#064E3B] flex items-center gap-2 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-slate-400" />
                        <span>Dashboard</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('saved');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#064E3B] flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        <span>Saved Sheets</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('my-purchases');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#064E3B] flex items-center gap-2 cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5 text-slate-400" />
                        <span>My Purchases</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('profile');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#064E3B] flex items-center gap-2 cursor-pointer"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                        <span>Student Profile</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('settings');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-[#064E3B] flex items-center gap-2 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5 text-slate-400" />
                        <span>Settings</span>
                      </button>

                      {isVerifiedAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            onNavigate('admin');
                          }}
                          className="w-full text-left px-4 py-2 text-xs font-bold text-[#064E3B] hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#047857]" />
                          <span>Admin Portal</span>
                        </button>
                      )}

                      <div className="border-t border-slate-100 mt-1 pt-1">
                        <button
                          type="button"
                          onClick={handleLogOut}
                          className="w-full text-left px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="hidden sm:flex items-center justify-end gap-2 shrink-0 min-w-[164px]">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-3.5 py-2 text-xs font-bold text-slate-700 hover:text-[#047857] hover:bg-emerald-50/60 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="px-3.5 py-2 text-xs ow-btn-primary whitespace-nowrap"
                >
                  <span>Sign Up Free</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Mobile profile icon (design topbar) */}
            <button
              type="button"
              aria-label="Profile"
              disabled={loading}
              onClick={() => {
                if (loading) return;
                if (user) onNavigate('profile');
                else onOpenAuth('login');
              }}
              className="grid h-[40px] w-[40px] shrink-0 cursor-pointer place-items-center rounded-full bg-[#eef3fd] text-[15px] font-bold text-[#1f5fe0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] disabled:cursor-wait md:hidden"
            >
              {user ? (
                (userProfile?.name || user.displayName || user.email || 'U').trim().charAt(0).toUpperCase()
              ) : (
                <UserRound className="h-[21px] w-[21px]" aria-hidden="true" />
              )}
            </button>

            {/* Mobile & Tablet Drawer Toggle */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              <span className="hidden md:block lg:hidden"><PWAInstallButton variant="nav" className="text-[11px] px-2 py-1" /></span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="grid h-[40px] w-[40px] place-items-center rounded-[10px] border border-[#e3e8f1] bg-white text-[#1a2436] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] cursor-pointer transition-colors md:min-h-[44px] md:min-w-[44px] md:rounded-xl md:border-0 md:p-2.5"
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
                title="All facilities"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Menu */}
      {mobileMenuOpen && (
        <div className="omr-mobile-prototype omr-all-facilities lg:hidden border-t border-[#e2e8f1] bg-[#f5f7fb] px-[15px] pt-4 pb-24 space-y-2 shadow-xl max-h-[82vh] overflow-y-auto md:bg-white md:px-4 md:pt-3 md:pb-6"><div className="md:hidden pb-2"><h2>All facilities</h2><p className="mt-1 text-[13px] text-[#66748a]">Every major feature, organized in one place.</p></div>
          <PWAInstallButton variant="mobile-item" className="mb-2" />

          {/* Quick Dashboard CTA */}
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              setMobileMenuOpen(false);
            }}
            className="w-full py-3 px-4 text-left text-xs font-bold bg-[#047857] hover:bg-[#065F46] text-white rounded-xl flex items-center justify-between cursor-pointer transition-colors"
          >
            <span>Student Dashboard &amp; Results</span>
            <ArrowRight className="w-4 h-4 text-emerald-200" />
          </button>

          <div className="divide-y divide-slate-100">
            {mobileDrawerLinks.map((link) => {
              const active = isRouteActive(link.route);
              return (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      if (link.route === 'test-pass') {
                        trackOMREvent('test_pass_cta_clicked', { source: 'navbar' });
                      }
                      onNavigate(link.route);
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`w-full min-h-[44px] text-left py-2.5 text-sm font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                    active ? 'text-[#047857] font-bold bg-emerald-50/80 px-2 rounded-lg' : 'text-slate-700 hover:text-[#047857]'
                  }`}
                >
                  <span>{link.label}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </a>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200">
            {user ? (
              <div className="space-y-2">
                <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-200/80">
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {userProfile?.name || user.email}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                  </div>
                  <span className="text-[10px] text-[#064E3B] font-bold shrink-0">
                    Free Tools
                  </span>
                </div>
                {isVerifiedAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('admin');
                    }}
                    className="w-full py-2.5 text-center text-xs font-bold text-[#064E3B] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#047857]" />
                    <span>Admin Portal</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogOut}
                  className="w-full py-2.5 text-center text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer transition-colors"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth('login');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 py-2.5 text-center text-xs ow-btn-secondary"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth('signup');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 py-2.5 text-center text-xs ow-btn-primary"
                >
                  Sign Up Free
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
