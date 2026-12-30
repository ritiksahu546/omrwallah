import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  ClipboardCheck,
  Crown,
  FileText,
  FileUp,
  Files,
  GraduationCap,
  Home,
  ListChecks,
  MonitorCheck,
  SlidersHorizontal,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { trackOMREvent } from '../../utils/analytics';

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
    `flex min-h-[44px] flex-col items-center justify-center gap-[4px] whitespace-nowrap text-center text-[10px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2463eb] focus-visible:ring-inset ${
      active ? 'font-bold text-[#2463eb]' : 'font-[550] text-[#66748a]'
    }`;

  const sheetOptions = [
    {
      route: 'practice',
      section: 'mobile_sheet_omr',
      title: 'OMR Practice',
      sub: 'Digital answer sheet & timer',
      label: 'FREE',
      icon: <ListChecks className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#e9f0ff] text-[#2463eb]',
    },
    {
      route: 'cbt',
      section: 'mobile_sheet_cbt',
      title: 'CBT Practice',
      sub: 'Computer based exam simulator',
      label: 'DEMO',
      icon: <MonitorCheck className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#e6f8f1] text-[#087f68]',
    },
    {
      route: 'pyq',
      section: 'mobile_sheet_pyq',
      title: 'Previous Year Papers',
      sub: 'Exam-wise paper library',
      label: null,
      icon: <Files className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#fff2de] text-[#b76c20]',
    },
    {
      route: 'pyq/local-practice',
      section: 'mobile_sheet_local_pdf',
      title: 'Practice Your Own PDF',
      sub: 'Apna paper upload karo',
      label: 'FREE',
      icon: <FileUp className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#e9f0ff] text-[#2463eb]',
    },
    {
      route: 'mock-tests',
      section: 'mobile_sheet_mock',
      title: 'Mock Tests',
      sub: 'Timed drills & mock series',
      label: 'FREE',
      icon: <ClipboardCheck className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#e9f0ff] text-[#2463eb]',
    },
    {
      route: 'mock-tests/custom',
      section: 'mobile_sheet_custom',
      title: 'Custom Test Builder',
      sub: 'Choose your exam and subjects',
      label: null,
      icon: <SlidersHorizontal className="h-[22px] w-[22px]" aria-hidden="true" />,
      iconClass: 'bg-[#fff2de] text-[#b76c20]',
    },
  ];

  return (
    <>
      <nav
        aria-label="Main mobile navigation"
        className="omr-mobile-design-font fixed inset-x-0 bottom-0 z-40 border-t border-[#e2e8f1] bg-white md:hidden"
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
            className={`-mt-[25px] flex min-h-[44px] flex-col items-center justify-center gap-[4px] whitespace-nowrap text-center text-[10px] font-bold leading-none text-[#2463eb] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2463eb] focus-visible:ring-inset ${
              isPracticeRoute ? '' : ''
            }`}
          >
            <span className="grid h-[48px] w-[48px] place-items-center rounded-[17px] border-[3px] border-white bg-[#2463eb] text-white shadow-[0_4px_10px_rgba(35,99,235,0.27)]">
              <GraduationCap className="h-[24px] w-[24px]" aria-hidden="true" />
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
            className="omr-mobile-design-font absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[22px] bg-white px-[14px] pt-[11px] text-[#17243e] shadow-[0_-6px_30px_rgba(0,0,0,0.2)]"
            style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
          >
            <span
              aria-hidden="true"
              className="mx-auto mb-[14px] block h-[4px] w-[36px] rounded-[4px] bg-[#e2e8f1]"
            />
            <div className="mb-[14px] flex items-center justify-between gap-[8px]">
              <div>
                <h2
                  id="omr-practice-sheet-title"
                  className="m-0 text-[19px] font-bold leading-tight tracking-[-0.3px]"
                >
                  Practice Mode
                </h2>
                <p className="mb-0 mt-[4px] text-[12px] leading-snug text-[#66748a]">
                  Apni preparation ka mode chunein
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeSheet}
                aria-label="Close"
                className="grid h-[40px] w-[40px] shrink-0 cursor-pointer place-items-center rounded-full bg-[#f5f7fb] text-[#66748a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2463eb]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {sheetOptions.map((option) => (
              <button
                key={option.route}
                type="button"
                onClick={() => go(option.route, option.section)}
                className="my-[8px] flex min-h-[65px] w-full cursor-pointer items-center gap-[9px] rounded-[13px] border border-[#e2e8f1] bg-white p-[10px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2463eb] max-[350px]:gap-[6px] max-[350px]:p-[8px]"
              >
                <span
                  className={`grid h-[39px] w-[39px] shrink-0 place-items-center rounded-[11px] max-[350px]:h-[33px] max-[350px]:w-[33px] ${option.iconClass}`}
                >
                  {option.icon}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <strong className="text-[13px] font-bold leading-tight tracking-[-0.15px] max-[350px]:text-[12px]">
                    {option.title}
                  </strong>
                  <small className="text-[11px] leading-[1.25] text-[#66748a] max-[350px]:text-[10px]">
                    {option.sub}
                  </small>
                </span>
                {option.label && (
                  <span className="whitespace-nowrap rounded-[4px] bg-[#e6f8f1] px-[5px] py-[4px] text-[9px] font-[750] leading-[1.45] text-[#087f68] max-[350px]:text-[8px]">
                    {option.label}
                  </span>
                )}
                <ChevronRight
                  className="h-[16px] w-[16px] shrink-0 text-[#66748a]"
                  aria-hidden="true"
                />
              </button>
            ))}
          </section>
        </div>
      )}
    </>
  );
};
