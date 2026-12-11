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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';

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
  const { user, userProfile, logOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);

  // Role-gated visibility check reusing the exact same verification logic as /admin
  // (stays strictly false / invisible for guests, students, and non-admin accounts)
  useEffect(() => {
    let active = true;
    if (!user) {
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

  // Core primary links shown in a single clean row on desktop for BOTH guests and signed-in students
  const primaryDesktopLinks = [
    { label: 'Home', route: 'home', href: 'https://omrwallah.in/' },
    { label: 'PYQ', route: 'pyq', href: 'https://omrwallah.in/pyq' },
    { label: 'CBT', route: 'cbt', href: 'https://omrwallah.in/cbt' },
    { label: 'Mock Tests', route: 'mock-tests', href: 'https://omrwallah.in/mock-tests' },
    { label: 'OMR Creator', route: 'creator', href: 'https://omrwallah.in/creator' },
    { label: 'Templates', route: 'templates', href: 'https://omrwallah.in/templates' },
    { label: 'Dashboard', route: 'dashboard', href: 'https://omrwallah.in/dashboard' },
  ];

  // Full responsive drawer list preserving every primary & secondary link
  const mobileDrawerLinks = [
    { label: 'Home', route: 'home', href: 'https://omrwallah.in/' },
    { label: 'PYQ Library', route: 'pyq', href: 'https://omrwallah.in/pyq' },
    { label: 'CBT Practice', route: 'cbt', href: 'https://omrwallah.in/cbt' },
    { label: 'Mock Tests', route: 'mock-tests', href: 'https://omrwallah.in/mock-tests' },
    { label: 'Custom Mock Builder', route: 'mock-tests/custom', href: 'https://omrwallah.in/mock-tests/custom' },
    { label: 'OMR Creator', route: 'creator', href: 'https://omrwallah.in/creator' },
    { label: 'Templates', route: 'templates', href: 'https://omrwallah.in/templates' },
    { label: 'Online OMR Practice', route: 'practice', href: 'https://omrwallah.in/practice' },
    { label: 'Saved Sheets', route: 'saved', href: 'https://omrwallah.in/saved' },
    { label: 'Exam Guides', route: 'omr-exams', href: 'https://omrwallah.in/omr-exams' },
    { label: 'Blog & Guides', route: 'blog', href: 'https://omrwallah.in/blog' },
    { label: 'FAQ', route: 'faq', href: 'https://omrwallah.in/faq' },
    { label: '100% Free Platform', route: 'pricing', href: 'https://omrwallah.in/pricing' },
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
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
      <div className="ow-container">
        <div className="flex items-center justify-between h-16 gap-2 sm:gap-5">
          {/* Brand Logo */}
          <a
            href="/"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('home');
              }
            }}
            aria-label="OMR Wallah Homepage"
            className="flex items-center gap-2 sm:gap-2.5 text-left group cursor-pointer focus:outline-none shrink-0"
          >
            <div className="relative rounded-full p-[1.5px] bg-[#1E1B4B] shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105">
              <img
                src="/images/omrwallah-logo.png"
                alt="OMR Wallah logo"
                width={40}
                height={40}
                fetchPriority="high"
                decoding="async"
                className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-full block bg-[#0F172A]"
              />
            </div>
            <div className="shrink-0">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-extrabold text-lg sm:text-xl tracking-tight text-slate-900 whitespace-nowrap" style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif" }}>
                  OMR<span className="text-[#1E1B4B]">Wallah</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium tracking-tight mt-0.5 hidden 2xl:block whitespace-nowrap">
                Practice Today. Perform Better Tomorrow.
              </p>
            </div>
          </a>

          {/* Primary Desktop Navigation (Accessible for both Guests & Signed-In Students) */}
          <nav
            className="hidden lg:flex items-center gap-1 overflow-x-auto"
            aria-label="Main Navigation"
          >
            {primaryDesktopLinks.map((link) => {
              const active = isRouteActive(link.route);
              return (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                      e.preventDefault();
                      onNavigate(link.route);
                    }
                  }}
                  className={`px-3 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#1E1B4B] bg-indigo-50 ring-1 ring-inset ring-indigo-200/80'
                      : 'text-slate-600 hover:text-[#1E1B4B] hover:bg-slate-100/80'
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex">
              <PWAInstallButton variant="nav" />
            </div>

            {user ? (
              <div className="flex items-center gap-2 relative">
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
                    className="flex items-center gap-1.5 p-1 rounded-xl border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/40 transition-colors cursor-pointer shrink-0"
                    title={userProfile?.name || user.displayName || user.email || 'User Account'}
                    aria-expanded={userDropdownOpen}
                    aria-label="Account menu"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#1E1B4B] text-white font-bold flex items-center justify-center text-xs shrink-0">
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
                        <p className="mt-1 text-[10px] font-bold text-[#1E1B4B]">
                          100% Free Student Access
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('dashboard');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50/60 hover:text-[#1E1B4B] flex items-center gap-2 cursor-pointer"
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
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50/60 hover:text-[#1E1B4B] flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        <span>Saved Sheets</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onNavigate('profile');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50/60 hover:text-[#1E1B4B] flex items-center gap-2 cursor-pointer"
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
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50/60 hover:text-[#1E1B4B] flex items-center gap-2 cursor-pointer"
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
                          className="w-full text-left px-4 py-2 text-xs font-bold text-[#1E1B4B] hover:bg-indigo-50 flex items-center gap-2 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#C2410C]" />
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
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-3.5 py-2 text-xs font-bold text-slate-700 hover:text-[#1E1B4B] hover:bg-slate-100 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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

            {/* Mobile & Tablet Drawer Toggle */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              <PWAInstallButton variant="nav" className="hidden sm:inline-flex text-[11px] px-2 py-1 md:hidden" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 hover:text-[#1E1B4B] hover:bg-slate-100 rounded-xl focus:outline-none cursor-pointer transition-colors"
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
                title="Open Navigation Menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-6 space-y-2 shadow-xl max-h-[82vh] overflow-y-auto">
          <PWAInstallButton variant="mobile-item" className="mb-2" />

          {/* Quick Dashboard CTA */}
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              setMobileMenuOpen(false);
            }}
            className="w-full py-3 px-4 text-left text-xs font-bold bg-[#1E1B4B] hover:bg-[#312E81] text-white rounded-xl flex items-center justify-between cursor-pointer transition-colors"
          >
            <span>Student Dashboard &amp; Results</span>
            <ArrowRight className="w-4 h-4 text-indigo-200" />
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
                      onNavigate(link.route);
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`w-full min-h-[44px] text-left py-2.5 text-sm font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                    active ? 'text-[#1E1B4B] font-bold' : 'text-slate-700 hover:text-[#1E1B4B]'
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
                  <span className="text-[10px] text-[#1E1B4B] font-bold shrink-0">
                    100% Free
                  </span>
                </div>
                {isVerifiedAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('admin');
                    }}
                    className="w-full py-2.5 text-center text-xs font-bold text-[#1E1B4B] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C2410C]" />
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
