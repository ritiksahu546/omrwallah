import React, { useEffect, useRef, useState } from 'react';
import { Download, Smartphone, Share2, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useDialogA11y } from '../../hooks/useDialogA11y';

interface PWAInstallButtonProps {
  variant?: 'nav' | 'banner' | 'card' | 'mobile-item';
  className?: string;
  onInstalled?: () => void;
  onBannerVisibilityChange?: (visible: boolean) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'nav',
  className = '',
  onInstalled,
  onBannerVisibilityChange,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const iosModalRef = useRef<HTMLDivElement>(null);
  const [installing, setInstalling] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem('omr_pwa_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  useDialogA11y(showIOSGuide, () => setShowIOSGuide(false), iosModalRef);

  const isBannerVisible = variant === 'banner' && !isInstalled && !dismissed;

  useEffect(() => {
    if (variant === 'banner' && onBannerVisibilityChange) {
      onBannerVisibilityChange(isBannerVisible);
    }
  }, [variant, isBannerVisible, onBannerVisibilityChange]);

  // If already installed, hide
  if (isInstalled || (variant === 'banner' && dismissed)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }

    if (isInstallable) {
      setInstalling(true);
      const success = await install();
      setInstalling(false);
      if (success && onInstalled) {
        onInstalled();
      }
      if (!success) {
        // Native prompt band/dismiss ho gaya — khali click na lage, guide dikhao.
        setShowIOSGuide(true);
      }
    } else {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {/* 1. Navbar compact button */}
      {variant === 'nav' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl text-[#047857] bg-emerald-50 border border-emerald-200/90 hover:bg-emerald-100 transition-colors cursor-pointer ${className}`}
          title="Install OMRWallah App on your Device"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#047857]" />
          <span className="hidden sm:inline">{installing ? 'Install ho raha hai…' : 'Install App'}</span>
          <span className="sm:hidden">App</span>
        </button>
      )}

      {/* 2. Mobile Drawer Menu Item */}
      {variant === 'mobile-item' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`w-full flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#047857] font-bold text-xs transition-colors hover:bg-emerald-100/80 cursor-pointer ${className}`}
        >
          <div className="flex items-center gap-3 text-left">
            <div className="w-8 h-8 rounded-lg bg-[#047857] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="font-bold text-slate-900 text-xs">Download OMRWallah App</p>
              <p className="text-[11px] text-slate-600 font-normal">Install on Mobile • Fast &amp; Offline</p>
            </div>
          </div>
          <span className="px-2.5 py-1 bg-[#047857] text-white text-[10px] font-bold rounded-lg uppercase tracking-wider shrink-0">
            Install
          </span>
        </button>
      )}

      {/* 3. Global App Install Banner (clean light strip above footer, never dark) */}
      {variant === 'banner' && (
        <aside
          aria-label="App installation prompt"
          className={`flex min-h-[68px] w-full items-center bg-emerald-50/90 text-slate-900 border-t border-emerald-200/80 px-4 py-3 ${className}`}
        >
          <div className="ow-container px-0! flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="OMRWallah App"
                width={32}
                height={32}
                className="w-8 h-8 rounded-lg shadow-2xs border border-emerald-200 shrink-0"
              />
              <div className="min-w-0">
                <h3 className="font-bold text-xs tracking-tight text-slate-900 truncate">
                  Install OMRWallah
                </h3>
                <p className="text-xs text-slate-600 truncate">
                  Fast offline access
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                disabled={installing}
                className="px-3.5 py-2 min-h-[40px] ow-btn-primary text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissed(true);
                  try {
                    localStorage.setItem('omr_pwa_banner_dismissed', 'true');
                  } catch {
                    // ignore
                  }
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 hover:bg-emerald-100/80 transition-colors cursor-pointer"
                title="Dismiss banner"
                aria-label="Dismiss install banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* 4. Card variant */}
      {variant === 'card' && (
        <div className={`p-4 ow-card flex items-center justify-between gap-4 ${className}`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">OMRWallah Mobile App</h3>
              <p className="text-xs text-slate-600">Install directly on Android or iPhone</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-4 py-2 ow-btn-primary text-xs shrink-0"
          >
            Install Now
          </button>
        </div>
      )}

      {/* iOS / Instruction Guide Modal */}
      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            ref={iosModalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 relative focus:outline-none"
          >
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <img
                src="/pwa-192x192.png"
                alt="OMRWallah App"
                width={32}
                height={32}
                className="w-12 h-12 rounded-xl shadow-xs border border-slate-200"
              />
              <div>
                <h3 id="ios-install-title" className="text-base font-bold text-slate-900">
                  Install OMRWallah
                </h3>
                <p className="text-xs text-slate-500">Add to your Phone Home Screen</p>
              </div>
            </div>

            <div className="space-y-3 py-2 text-xs text-slate-700">
              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                <div className="w-6 h-6 rounded-full bg-emerald-100 text-[#047857] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  1
                </div>
                <div>
                  <p className="font-semibold text-slate-800">
                    {isIOS ? 'Safari Toolbar' : 'Browser Menu'}
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {isIOS ? (
                      <>
                        Tap the <Share2 className="w-3.5 h-3.5 inline text-[#047857] mx-0.5" /> <strong>Share</strong> button at the bottom of Safari.
                      </>
                    ) : (
                      <>
                        Tap the <strong>three dots (⋮)</strong> menu in the browser top-right corner.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                <div className="w-6 h-6 rounded-full bg-emerald-100 text-[#047857] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  2
                </div>
                <div>
                  <p className="font-semibold text-slate-800">Select Add to Home Screen</p>
                  <p className="text-slate-600 mt-0.5">
                    Scroll down and select <PlusSquare className="w-3.5 h-3.5 inline text-[#047857] mx-0.5" /> <strong>Add to Home Screen</strong> or <strong>Install App</strong>.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                <div className="w-6 h-6 rounded-full bg-green-100 text-[#15803D] flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                </div>
                <div>
                  <p className="font-semibold text-slate-800">Launch anytime like an App!</p>
                  <p className="text-slate-600 mt-0.5">
                    The OMRWallah icon will appear on your phone home screen without needing Google Play Store.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full py-2.5 text-xs ow-btn-primary"
            >
              Got It!
            </button>
          </div>
        </div>
      )}
    </>
  );
};
