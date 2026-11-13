import React, { useState } from 'react';
import { Download, Share2, PlusSquare, X, Smartphone, Check } from 'lucide-react';
import { usePwaInstall } from '../../hooks/usePwaInstall';

export const PwaInstallBanner: React.FC = () => {
  const { canInstall, isInstalled, isIos, hasNativePrompt, promptInstall, dismissInstall } =
    usePwaInstall();
  const [showIosModal, setShowIosModal] = useState<boolean>(false);
  const [isInstalling, setIsInstalling] = useState<boolean>(false);

  if (!canInstall || isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isIos && !hasNativePrompt) {
      setShowIosModal(true);
      return;
    }

    setIsInstalling(true);
    try {
      await promptInstall();
    } finally {
      setIsInstalling(false);
    }
  };

  return (
    <>
      <section
        role="region"
        aria-label="PWA installation prompt"
        className="relative overflow-hidden rounded-2xl border border-[#E7DFEF] bg-white p-4 sm:p-5 shadow-card transition-all font-['Poppins',sans-serif]"
      >
        {/* Subtle decorative background gradient */}
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-gradient-to-br from-[#F0E7F8] to-[#E7DFEF]/40 blur-2xl"
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#54258B]/10 border border-[#54258B]/20 text-[#54258B]">
              <img
                src="/brand/mentor-live-symbol.png"
                alt="Mentor Live"
                className="h-7 w-7 object-contain"
                onError={(e) => {
                  // Fallback to icon if image fails
                  e.currentTarget.style.display = 'none';
                }}
              />
              <Smartphone className="h-6 w-6 text-[#54258B]" aria-hidden="true" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-[#291448]">
                  {isIos ? 'Install Mentor Live on iPhone' : 'Install Mentor Live App'}
                </h3>
                <span className="inline-flex items-center rounded-full bg-[#FF6B62]/10 px-2 py-0.5 text-[10px] font-semibold text-[#FF6B62]">
                  PWA
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {isIos
                  ? 'Add to your Home Screen for instant 1-tap attendance check-in.'
                  : 'Fast 1-tap check-in and native mobile experience from your home screen.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              disabled={isInstalling}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#54258B] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#452071] active:bg-[#391B60] active:scale-[0.98] select-none touch-manipulation cursor-pointer"
            >
              {isIos ? (
                <>
                  <Share2 className="h-4 w-4" />
                  <span>How to Install</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>{isInstalling ? 'Installing...' : 'Install App'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={dismissInstall}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 active:scale-95"
              aria-label="Dismiss install banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* iOS Add to Home Screen Instructions Modal */}
      {showIosModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 backdrop-blur-xs font-['Poppins',sans-serif]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E7DFEF] bg-white p-5 sm:p-6 shadow-xl animate-in fade-in slide-in-from-bottom-4 duration-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#54258B]/10 text-[#54258B]">
                  <img
                    src="/brand/mentor-live-symbol.png"
                    alt="Mentor Live"
                    className="h-6 w-6 object-contain"
                  />
                </div>
                <div>
                  <h4 id="ios-modal-title" className="text-base font-bold text-[#291448]">
                    Add to iPhone Home Screen
                  </h4>
                  <p className="text-xs text-slate-500">Install in 3 simple steps</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close instructions"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="mt-5 space-y-3.5 text-xs sm:text-sm text-slate-700">
              <li className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#54258B] text-white text-xs font-bold">
                  1
                </div>
                <div>
                  <p className="font-semibold text-navy-950">Tap the Share button</p>
                  <p className="mt-0.5 text-slate-500">
                    In Safari&apos;s bottom toolbar, tap the{' '}
                    <span className="inline-flex items-center font-medium text-[#54258B]">
                      <Share2 className="mx-1 inline h-3.5 w-3.5" /> Share
                    </span>{' '}
                    icon.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#54258B] text-white text-xs font-bold">
                  2
                </div>
                <div>
                  <p className="font-semibold text-navy-950">Select Add to Home Screen</p>
                  <p className="mt-0.5 text-slate-500">
                    Scroll down the action list and select{' '}
                    <span className="inline-flex items-center font-medium text-[#54258B]">
                      <PlusSquare className="mx-1 inline h-3.5 w-3.5" /> Add to Home Screen
                    </span>
                    .
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#54258B] text-white text-xs font-bold">
                  3
                </div>
                <div>
                  <p className="font-semibold text-navy-950">Tap Add</p>
                  <p className="mt-0.5 text-slate-500">
                    Tap <span className="font-semibold text-navy-950">Add</span> in the top-right corner to complete installation.
                  </p>
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => {
                setShowIosModal(false);
                dismissInstall();
              }}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#54258B] px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-[#452071] active:scale-[0.99]"
            >
              <Check className="h-4 w-4" />
              <span>Got it</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

