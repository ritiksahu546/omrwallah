import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Crown,
  FileText,
  FileUp,
  Files,
  Home,
  ListChecks,
  MonitorCheck,
  SlidersHorizontal,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { trackOMREvent } from '../../utils/analytics';
import { BubbleGridIcon } from './RealisticArt';

interface MobileBottomNavProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
}

/**
 * Mobile bottom navigation + Practice bottom-sheet.
 * Layout, spacing, colours and type sizes follow Ritik's mobile design
 * reference (OMRWallah-Mobile-Frontend.html) same-to-same:
 * ink #17243e, muted #66748a, surface #fff, line #e2e8f1,
 * blue #2463eb / soft #e9f0ff, green #087f68 / soft #e6f8f1,
 * orange #b76c20 / soft #fff2de.
 */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentRoute,
  onNavigate,
  onOpenAuth,
}) => {
  const { user, loading } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);
  const practiceButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const isHome = currentRoute === 'home';
  const isPdfs =
    currentRoute === 'omr-sheet-pdf' ||
    currentRoute === 'blank-omr-sheet-pdf' ||
    currentRoute === 'online-omr-sheet' ||
    currentRoute.endsWith('-omr-sheet') ||
    currentRoute === 'templates';
  const isPracticeRoute =
    currentRoute === 'practice' ||
    currentRoute === 'cbt' ||
    currentRoute.startsWith('cbt/') ||
    currentRoute === 'pyq' ||
    currentRoute.startsWith('pyq/') ||
    currentRoute.startsWith('mock-tests');
  const isTestPass = currentRoute === 'test-pass';
  const isProfile =
    currentRoute === 'profile' ||
    currentRoute === 'dashboard' ||
    currentRoute === 'my-purchases' ||
    currentRoute === 'settings';

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    practiceButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!sheetOpen) return undefined;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSheet();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [sheetOpen, closeSheet]);

  // Homepage hero "Start Practice" bhi yahi sheet kholta hai (design)
  useEffect(() => {
    const open = () => setSheetOpen(true);
    window.addEventListener('omr:open-practice-sheet', open);
    return () => window.removeEventListener('omr:open-practice-sheet', open);
  }, []);

  // Route badalte hi sheet band (back/forward par atki na rahe)
  useEffect(() => {
    setSheetOpen(false);
  }, [currentRoute]);

  // Hide mobile bottom navigation during active exam/practice workspaces so it never overlaps controls
  if (
    (currentRoute.endsWith('/practice') && currentRoute !== 'pyq/local-practice') ||
    currentRoute.endsWith('/attempt')
  ) {
    return null;
  }

  const go = (route: string, sectionName: string) => {
    trackOMREvent('homepage_interaction', {
      section_name: sectionName,
      target_route: route,
    });
    setSheetOpen(false);
    onNavigate(route);
  };

  const navItemClass = (active: boolean) =>
    `flex min-h-[44px] flex-col items-center justify-center gap-[4px] whitespace-nowrap text-center text-[10.5px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2463eb] focus-visible:ring-inset ${
      active ? 'font-bold text-[#1f5fe0]' : 'font-bold text-[#8a97ad]'
    }`;

  const sheetOptions = [
    {
      route: 'practice',
      section: 'mobile_sheet_omr',
      title: 'OMR Practice',
      sub: 'Digital answer sheet & timer',
      label: 'FREE',
      icon: <ListChecks className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#eef3fd] text-[#1f5fe0]',
    },
    {
      route: 'cbt',
      section: 'mobile_sheet_cbt',
      title: 'CBT Practice',
      sub: 'Computer based exam simulator',
      label: 'DEMO',
      icon: <MonitorCheck className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#eef3fd] text-[#1f5fe0]',
    },
    {
      route: 'pyq',
      section: 'mobile_sheet_pyq',
      title: 'Previous Year Papers',
      sub: 'Exam-wise paper library',
      label: null,
      icon: <Files className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#eef3fd] text-[#1f5fe0]',
    },
    {
      route: 'pyq/local-practice',
      section: 'mobile_sheet_local_pdf',
      title: 'Practice Your Own PDF',
      sub: 'Apna paper upload karo',
      label: 'FREE',
      icon: <FileUp className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#eef3fd] text-[#1f5fe0]',
    },
    {
      route: 'mock-tests',
      section: 'mobile_sheet_mock',
      title: 'Mock Tests',
      sub: 'Timed drills & mock series',
      label: 'FREE',
      icon: <ClipboardCheck className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#eef3fd] text-[#1f5fe0]',
    },
    {
      route: 'mock-tests/custom',
      section: 'mobile_sheet_custom',
      title: 'Create Your Own Test',
      sub: 'Choose your exam and subjects',
      label: null,
      icon: <SlidersHorizontal className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#eef3fd] text-[#1f5fe0]',
    },
  ];

  return (
    <>
      <nav
        aria-label="Main mobile navigation"
        className="omr-mobile-design-font fixed inset-x-0 bottom-0 z-40 border-t border-[#e3e8f1] bg-white md:hidden"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <div className="grid min-h-[54px] grid-cols-5 items-end gap-[1px] px-[5px] pt-[8px]">
          <button
            type="button"
            onClick={() => go('home', 'mobile_nav_home')}
            aria-current={isHome ? 'page' : undefined}
            className={navItemClass(isHome)}
          >
            <Home className="h-[21px] w-[21px]" aria-hidden="true" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => go('omr-sheet-pdf', 'mobile_nav_pdfs')}
            aria-current={isPdfs ? 'page' : undefined}
            className={navItemClass(isPdfs)}
          >
            <FileText className="h-[21px] w-[21px]" aria-hidden="true" />
            <span>PDFs</span>
          </button>

          <button
            ref={practiceButtonRef}
            type="button"
            onClick={() => {
              trackOMREvent('homepage_interaction', {
                section_name: 'mobile_nav_practice_open',
                target_route: 'practice-sheet',
              });
              setSheetOpen(true);
            }}
            aria-expanded={sheetOpen}
            aria-controls="omr-practice-sheet"
            aria-haspopup="dialog"
            className={`-mt-[22px] flex min-h-[44px] flex-col items-center justify-center gap-[4px] whitespace-nowrap text-center text-[10.5px] font-bold leading-none text-[#5d6b82] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0] focus-visible:ring-inset ${
              isPracticeRoute ? '' : ''
            }`}
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-[16px] border-[4px] border-white bg-[#1f5fe0] text-white shadow-[0_6px_14px_rgba(31,95,224,0.35)]">
              <BubbleGridIcon className="h-[24px] w-[24px]" />
            </span>
            <span>Practice</span>
          </button>

          <button
            type="button"
            onClick={() => go('test-pass', 'mobile_nav_test_pass')}
            aria-current={isTestPass ? 'page' : undefined}
            className={navItemClass(isTestPass)}
          >
            <Crown className="h-[21px] w-[21px]" aria-hidden="true" />
            <span>Test Pass</span>
          </button>

          <button
            type="button"
            disabled={loading}
            aria-current={isProfile ? 'page' : undefined}
            onClick={() => {
              if (loading) return;
              if (user) {
                go('profile', 'mobile_nav_profile');
              } else if (onOpenAuth) {
                trackOMREvent('homepage_interaction', {
                  section_name: 'mobile_nav_profile_login',
                  target_route: 'login',
                });
                onOpenAuth('login');
              } else {
                go('dashboard', 'mobile_nav_profile');
              }
            }}
            className={`${navItemClass(isProfile)} disabled:cursor-wait`}
          >
            <UserRound className="h-[21px] w-[21px]" aria-hidden="true" />
            <span>Profile</span>
          </button>
        </div>
      </nav>

      {sheetOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close practice menu"
            onClick={closeSheet}
            className="absolute inset-0 h-full w-full cursor-pointer bg-[rgba(7,21,42,0.53)]"
          />
          <section
            id="omr-practice-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="omr-practice-sheet-title"
            className="ow-sheet-up omr-mobile-design-font absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[20px] bg-white px-[20px] pt-[12px] text-[#1a2436] shadow-[0_-6px_30px_rgba(0,0,0,0.2)]"
            style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
          >
            <span
              aria-hidden="true"
              className="mx-auto mb-[16px] block h-[5px] w-[44px] rounded-full bg-[#e3e8f1]"
            />
            <div className="relative mb-[15px]">
              <h2
                id="omr-practice-sheet-title"
                className="m-0 text-center text-[17px] font-extrabold leading-tight tracking-[-0.2px]"
              >
                Practice Mode
              </h2>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeSheet}
                aria-label="Close"
                className="absolute right-0 top-1/2 grid h-[36px] w-[36px] -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-[#f4f6fa] text-[#5d6b82] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-[12px]">
              {sheetOptions.map((option) => (
                <button
                  key={option.route}
                  type="button"
                  onClick={() => go(option.route, option.section)}
                  className="flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-[9px] rounded-[14px] border border-[#e3e8f1] bg-white px-[12px] py-[16px] text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f5fe0]"
                >
                  <span
                    className={`grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[12px] ${option.iconClass}`}
                  >
                    {option.icon}
                  </span>
                  <strong className="text-[14px] font-bold leading-tight">{option.title}</strong>
                  <small className="-mt-[5px] text-[11.5px] font-medium leading-[1.25] text-[#5d6b82]">
                    {option.label ? `${option.label} · ` : ''}
                    {option.sub}
                  </small>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
};
