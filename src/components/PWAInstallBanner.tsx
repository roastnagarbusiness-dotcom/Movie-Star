import React, { useState } from 'react';
import { Download, Share, Smartphone, X, Check } from 'lucide-react';

interface PWAInstallBannerProps {
  isAdminVerified: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onMarkManualInstall: () => void;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  isAdminVerified,
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
  onMarkManualInstall,
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const [dismissedForSession, setDismissedForSession] = useState(false);

  // Never show to normal users, and permanently hide once installed or running in standalone mode
  if (!isAdminVerified || isInstalled || dismissedForSession) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await onInstall();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="bg-[#111827] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon.svg"
              alt="Movie Star app icon"
              className="w-8 h-8 rounded-lg shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">
                Download Movie Star App
              </p>
              <p className="text-xs text-slate-400 truncate hidden sm:block">
                Install on your home screen for full-screen streaming and faster access
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Download className="w-4 h-4" />
              <span>Install App</span>
            </button>
            <button
              onClick={() => setDismissedForSession(true)}
              aria-label="Hide install banner for this session"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#131A2B] border border-white/10 rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Install Movie Star</h3>
                  <p className="text-xs text-slate-400">Add to your phone or desktop home screen</p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-blue-400 font-semibold">1.</span>
                  <span>
                    Tap the <Share className="w-3.5 h-3.5 inline mx-1 text-blue-400" />
                    <strong className="text-white">Share</strong> button in your Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-blue-400 font-semibold">2.</span>
                  <span>
                    Scroll down and select <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-blue-400 font-semibold">3.</span>
                  <span>
                    Tap <strong className="text-white">Add</strong> to launch Movie Star in standalone mode.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-blue-400 font-semibold">1.</span>
                  <span>Open your browser menu (three dots) in Chrome, Edge, or Brave.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-blue-400 font-semibold">2.</span>
                  <span>
                    Tap <strong className="text-white">Install app</strong> or{' '}
                    <strong className="text-white">Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => {
                  onMarkManualInstall();
                  setShowGuide(false);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
              >
                <Check className="w-4 h-4" />
                I&apos;ve Installed It
              </button>
              <button
                onClick={() => setShowGuide(false)}
                className="py-2.5 px-4 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium transition-colors"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
