import React, { useState } from 'react';
import { Share2, Copy, Check } from 'lucide-react';

interface ShareAppButtonProps {
  variant?: 'default' | 'compact' | 'hero';
  onNotify?: (title: string, message: string, tone: 'success' | 'info') => void;
}

function getPublishedUrl(): string {
  if (typeof window === 'undefined') return '';
  return window.location.origin;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const ShareAppButton: React.FC<ShareAppButtonProps> = ({
  variant = 'default',
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);

  const shareUrl = getPublishedUrl();
  const shareTitle = 'Movie Star — OTT Video Streaming';
  const shareText = 'Watch full-HD movies online on Movie Star.';

  const handleCopy = async () => {
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopied(true);
      onNotify?.('Link Copied', `Copied ${shareUrl} to your clipboard.`, 'success');
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      onNotify?.('Copy Link', shareUrl, 'info');
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        // Ignore user cancel; fallback to copy only if API failed for another reason
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  if (variant === 'compact') {
    return (
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Share2 className="w-3.5 h-3.5 text-blue-400" />
          <span>Share App</span>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy app link"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300">Link Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">Copy Link</span>
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={handleShare}
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
          variant === 'hero'
            ? 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
            : 'bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/35 text-blue-200'
        }`}
      >
        <Share2 className="w-4 h-4" />
        <span>Share App</span>
      </button>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
      >
        {copied ? (
          <>
            <Check className="w-4 h-4 text-emerald-400" />
            <span className="text-emerald-300">Link Copied</span>
          </>
        ) : (
          <>
            <Copy className="w-4 h-4 text-slate-400" />
            <span>Copy Link</span>
          </>
        )}
      </button>
    </div>
  );
};
