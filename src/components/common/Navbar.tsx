import React, { useEffect, useState } from 'react';
import { Menu, X, ArrowRight, Plus, ShieldCheck, UserRound, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';
import { isSupabaseActive } from '../../lib/supabase';
import { trackOMREvent } from '../../utils/analytics';
import { isAndroidApp } from '../../utils/appContext';
import { BubbleGridIcon } from './RealisticArt';
import { getTestPassPrice } from '../../lib/testPassOffer';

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
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);

  // Close open navigation dropdowns, account menu, or mobile drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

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

  // Desktop nav — redesign file jaisa flat, koi dropdown/extra button nahi
  const desktopNavLinks = [
    { label: 'Home', route: 'home', href: '/' },
    { label: 'Free PDFs', route: 'omr-sheet-pdf', href: '/omr-sheet-pdf' },
    { label: 'OMR Practice', route: 'practice', href: '/practice' },
    { label: 'CBT Tests', route: 'cbt', href: '/cbt' },
    { label: 'PYQ Papers', route: 'pyq', href: '/pyq' },
    { label: 'Notes', route: 'notes', href: '/notes' },
    { label: 'Test Pass', route: 'test-pass', href: '/test-pass' },
    { label: 'Tools', route: 'student-tools', href: '/student-tools' },
  ];

  // Full responsive drawer list preserving every primary & expansion link
  const mobileDrawerLinks = [
    { label: 'Home', route: 'home', href: '/' },
    { label: 'Upload PDF & Start Practice', route: 'pyq/local-practice', href: '/pyq/local-practice' },
    { label: 'Free Exam Kit (5 PDFs)', route: 'free-kit', href: '/free-kit' },
    { label: 'Exam Planner PDF', route: 'exam-planner', href: '/exam-planner' },
    { label: isAndroidApp() ? 'Test Pass' : `Test Pass (₹${getTestPassPrice('teaching').priceRupees}/₹${getTestPassPrice('all-govt').priceRupees})`, route: 'test-pass', href: '/test-pass' },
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
    { label: 'Handwritten Notes', route: 'notes', href: '/notes' },
    { label: 'Student Dashboard', route: 'dashboard', href: '/dashboard' },
  ];

  const isRouteActive = (route: string) =>
    currentRoute === route ||
    (route === 'pyq' && currentRoute.startsWith('pyq/')) ||
    (route === 'cbt' && currentRoute.startsWith('cbt/')) ||
    (route === 'mock-tests' && currentRoute.startsWith('mock-tests/'));

  const handleLogOut = async () => {
    setMobileMenuOpen(false);
    await logOut();
    onNavigate('home');
  };

  return (
    <header className="omr-mobile-design-font sticky top-0 z-40 border-b border-[#e3e8f1] bg-white text-[#17243e] shadow-none md:border-[#dfe6ef] md:text-[#15233e]">
      <div className="ow-container max-md:px-[18px] max-[350px]:px-[12px] md:mx-auto md:w-[calc(100%-36px)] md:max-w-none md:px-0 min-[1001px]:w-[min(1320px,calc(100%-56px))]">
        <div className="flex h-[68px] items-center justify-between gap-2 sm:gap-5 md:h-[72px] md:gap-3 min-[1401px]:gap-[22px]">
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
            className="group flex shrink-0 cursor-pointer items-center gap-[9px] text-left focus:outline-none md:gap-[10px]"
          >
            <span className="grid h-[40px] w-[40px] shrink-0 place-items-center rounded-[10px] bg-[#1f5fe0] text-white md:hidden" aria-hidden="true"><BubbleGridIcon className="h-[24px] w-[24px]" /></span>
            <span
              className="hidden h-[38px] w-[38px] shrink-0 grid-cols-[repeat(3,4px)] grid-rows-[repeat(3,4px)] place-content-center gap-[3px] rounded-[10px] bg-[#235ee8] shadow-[0_3px_6px_rgba(37,92,228,0.15)] md:grid"
              aria-hidden="true"
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <i
                  key={i}
                  className={`block rounded-full border-[1.4px] border-white ${[1, 4, 8].includes(i) ? 'bg-white' : ''}`}
                />
              ))}
            </span>
            <div className="shrink-0">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="whitespace-nowrap text-[18px] font-[800] tracking-[-0.65px] text-[#17243e] max-md:font-extrabold md:text-[20px] md:font-extrabold md:leading-[1.1] md:tracking-[-0.7px] md:text-[#15233e]">
                  OMR<span className="text-[#1f5fe0] md:text-[#235ee8]">Wallah</span>
                </span>
              </div>
              <p className="text-[11px] text-[#5d6b82] font-medium leading-none mt-[2px] md:hidden whitespace-nowrap">
                Practice today. Perform better.
              </p>
              <p className="mt-[3px] hidden whitespace-nowrap text-[10px] font-normal leading-none tracking-[0.1px] text-[#718095] min-[1401px]:block">
                Practice today. Perform better.
              </p>
            </div>
          </a>

          {/* Primary Desktop Navigation — redesign file jaisa flat */}
          <nav className="hidden flex-1 items-center gap-[3px] min-[721px]:flex" aria-label="Main Navigation">
            {desktopNavLinks.map((link) => {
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
                    }
                  }}
                  className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[7px] px-[9px] py-[9px] text-[13px] font-[650] transition-colors focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2 max-[1400px]:px-[5px] max-[1400px]:py-2 max-[1400px]:text-[12px] ${
                    active
                      ? 'bg-[#eef3ff] text-[#1647bf]'
                      : link.route === 'test-pass'
                        ? 'text-[#995f17] hover:bg-[#eef3ff] hover:text-[#1647bf]'
                        : 'text-[#516078] hover:bg-[#eef3ff] hover:text-[#1647bf]'
                  }`}
                >
                  {link.label}
                  {link.route === 'notes' && (
                    <span className="ml-[3px] rounded-[8px] bg-[#e84393] px-[5px] py-px align-[2px] text-[9px] font-bold text-white">
                      नया
                    </span>
                  )}
                </a>
              );
            })}
          </nav>

          {/* Action Buttons — search (bina button), Create OMR, profile icon */}
          <div className="flex shrink-0 items-center gap-2">
            <form
              className="hidden h-11 min-h-[44px] w-[200px] shrink-0 items-center gap-[9px] max-[1400px]:w-[132px] rounded-[10px] border border-[#dfe6ef] bg-[#f8fafd] px-3 transition-[border-color,box-shadow] duration-150 focus-within:border-[#90b0fa] focus-within:shadow-[0_0_0_2px_#e6efff] min-[1001px]:flex"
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
              <Search className="h-5 w-5 shrink-0 stroke-[1.8] text-[#7b8aa1]" aria-hidden="true" />
              <input
                name="q"
                type="search"
                placeholder="Search exams, PDFs…"
                aria-label="Search exams"
                className="h-11 w-full min-w-[70px] bg-transparent text-[14px] text-[#15233e] outline-none placeholder:text-[#7b8aa1] focus-visible:outline-none"
              />
            </form>

            <a
              href="/creator"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('creator');
                }
              }}
              className="hidden min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] font-[650] text-white transition-colors focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2 min-[721px]:inline-flex"
            >
              <Plus className="h-5 w-5 stroke-[1.8]" aria-hidden="true" />
              Create OMR
            </a>

            <button
              type="button"
              aria-label="Account and tools"
              disabled={loading}
              onClick={() => {
                if (loading) return;
                if (user) onNavigate('profile');
                else onOpenAuth('login');
              }}
              className="hidden h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-[#dbe5fb] bg-[#eaf0ff] text-[#235ee8] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2 disabled:cursor-wait min-[721px]:grid"
            >
              <UserRound className="h-5 w-5 stroke-[1.8]" aria-hidden="true" />
            </button>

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
              className="grid h-[44px] w-[44px] shrink-0 cursor-pointer place-items-center rounded-full bg-[#eef3fd] text-[15px] font-bold text-[#1f5fe0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] disabled:cursor-wait md:hidden"
            >
              {user ? (
                (userProfile?.name || user.displayName || user.email || 'U').trim().charAt(0).toUpperCase()
              ) : (
                <UserRound className="h-[21px] w-[21px]" aria-hidden="true" />
              )}
            </button>

            {/* Mobile & Tablet Drawer Toggle */}
            <div className="flex min-[721px]:hidden items-center gap-1.5 shrink-0">
              <span className="hidden md:block lg:hidden"><PWAInstallButton variant="nav" className="text-[11px] px-2 py-1" /></span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="grid h-[44px] w-[44px] place-items-center rounded-[10px] border border-[#e3e8f1] bg-white text-[#1a2436] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] cursor-pointer transition-colors md:min-h-[44px] md:min-w-[44px] md:rounded-xl md:border-0 md:p-2.5"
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
        <div className="omr-mobile-prototype omr-all-facilities min-[721px]:hidden border-t border-[#e2e8f1] bg-[#f5f7fb] px-[15px] pt-4 pb-24 space-y-2 shadow-xl max-h-[82vh] overflow-y-auto md:bg-white md:px-4 md:pt-3 md:pb-6"><div className="md:hidden pb-2"><h2>All facilities</h2><p className="mt-1 text-[13px] text-[#66748a]">Every major feature, organized in one place.</p></div>
          <PWAInstallButton variant="mobile-item" className="mb-2" />

          {/* Quick Dashboard CTA */}
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              setMobileMenuOpen(false);
            }}
            className="w-full py-3 px-4 text-left text-xs font-bold bg-[#235ee8] hover:bg-[#1647bf] text-white rounded-xl flex items-center justify-between cursor-pointer transition-colors"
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
