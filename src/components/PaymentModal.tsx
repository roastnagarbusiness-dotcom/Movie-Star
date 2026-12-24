import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Copy,
  Check,
  Smartphone,
  CheckCircle2,
  Clock,
  AlertCircle,
  Play,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import type { PaymentSettings, PurchaseRecord, VideoItem } from '../types';
import { buildUpiUri, formatINR, UTR_REGEX } from '../lib/helpers';

interface PaymentModalProps {
  video: VideoItem;
  paymentSettings: PaymentSettings;
  existingPurchase?: PurchaseRecord | null;
  isSignedIn: boolean;
  isLocalPreviewCatalog?: boolean;
  onSignIn: () => Promise<void>;
  onSubmitUtr: (utr: string) => Promise<void>;
  onClose: () => void;
  onWatchNow: (video: VideoItem) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  video,
  paymentSettings,
  existingPurchase,
  isSignedIn,
  isLocalPreviewCatalog,
  onSignIn,
  onSubmitUtr,
  onClose,
  onWatchNow,
}) => {
  const [generatedQr, setGeneratedQr] = useState<string>('');
  const [qrMode, setQrMode] = useState<'custom' | 'dynamic'>(
    paymentSettings.qrImageUrl ? 'custom' : 'dynamic'
  );
  const [copied, setCopied] = useState(false);
  const [utr, setUtr] = useState(
    existingPurchase?.status === 'rejected' ? '' : existingPurchase?.utrNumber || ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const genericUpiUri = buildUpiUri({
    upiId: paymentSettings.upiId,
    merchantName: paymentSettings.merchantName,
    amount: video.price,
    note: `Movie Star - ${video.title}`,
    appScheme: 'generic',
  });

  const phonePeUri = buildUpiUri({
    upiId: paymentSettings.upiId,
    merchantName: paymentSettings.merchantName,
    amount: video.price,
    note: `Movie Star - ${video.title}`,
    appScheme: 'phonepe',
  });

  const gpayUri = buildUpiUri({
    upiId: paymentSettings.upiId,
    merchantName: paymentSettings.merchantName,
    amount: video.price,
    note: `Movie Star - ${video.title}`,
    appScheme: 'gpay',
  });

  const paytmUri = buildUpiUri({
    upiId: paymentSettings.upiId,
    merchantName: paymentSettings.merchantName,
    amount: video.price,
    note: `Movie Star - ${video.title}`,
    appScheme: 'paytm',
  });

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(genericUpiUri, {
      width: 280,
      margin: 2,
      color: { dark: '#0B0F19', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setGeneratedQr(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [genericUpiUri]);

  useEffect(() => {
    setQrMode(paymentSettings.qrImageUrl ? 'custom' : 'dynamic');
  }, [paymentSettings.qrImageUrl]);

  const activeQrSrc =
    qrMode === 'custom' && paymentSettings.qrImageUrl
      ? paymentSettings.qrImageUrl
      : generatedQr;

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(paymentSettings.upiId).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSignedIn) {
      setError('Please sign in with Google first to link this movie to your library.');
      return;
    }

    if (isLocalPreviewCatalog) {
      setError(
        'This preview title is not yet published to the live database. Please ask the Admin to click "Publish Starter Catalog" in the Admin Panel first.'
      );
      return;
    }

    const cleaned = utr.replace(/\D/g, '');
    if (!UTR_REGEX.test(cleaned)) {
      setError('Please enter a valid 12-digit numeric UTR / Transaction ID.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitUtr(cleaned);
      setJustSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit payment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const isApproved = existingPurchase?.status === 'approved';
  const isPending = existingPurchase?.status === 'pending' || (justSubmitted && !isApproved);
  const isRejected = existingPurchase?.status === 'rejected' && !justSubmitted;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#131A2B] border border-white/10 rounded-2xl overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white truncate">
              {isApproved ? 'Payment Done' : isPending ? 'Payment Submitted' : 'Complete UPI Payment'}
            </h2>
            <p className="text-xs text-slate-400 truncate">
              {video.title} · <span className="font-mono-num text-amber-300 font-semibold">{formatINR(video.price)}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close payment modal"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {isApproved ? (
            <div className="text-center space-y-5 py-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-2xl font-bold text-white">Payment Done — Watch Now</h3>
                <p className="text-sm text-slate-300">
                  Your purchase of <strong className="text-white">{video.title}</strong> is verified and permanently unlocked.
                </p>
                {existingPurchase?.utrNumber && (
                  <p className="text-xs text-slate-400 pt-1">
                    UTR Ref: <span className="font-mono-num text-slate-200">{existingPurchase.utrNumber}</span>
                  </p>
                )}
              </div>
              <button
                onClick={() => onWatchNow(video)}
                className="w-full py-3.5 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors min-h-[48px]"
              >
                <Play className="w-4 h-4 fill-current" />
                Watch Now in HD
              </button>
            </div>
          ) : isPending ? (
            <div className="text-center space-y-5 py-3">
              <div className="w-16 h-16 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                <Clock className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-bold text-white">Payment Verification Alert Sent</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  We received your UTR{' '}
                  <span className="font-mono-num text-white font-semibold">
                    {existingPurchase?.utrNumber || utr}
                  </span>{' '}
                  for <span className="font-mono-num text-amber-300 font-semibold">{formatINR(video.price)}</span>. The admin has been notified instantly.
                </p>
                <p className="text-xs text-slate-400">
                  Keep this window open or check <strong className="text-slate-200">My Library</strong> — the movie unlocks here automatically the moment the admin approves it.
                </p>
              </div>
              <button
                onClick={onClose}
                className="w-full py-3 px-6 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors"
              >
                Back to Browsing
              </button>
            </div>
          ) : (
            <>
              {isRejected && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>
                    Your previous UTR was rejected by the admin. Please verify the 12-digit transaction ID from your UPI app and submit again.
                  </span>
                </div>
              )}

              {/* QR Display Card */}
              <div className="bg-[#0B0F19] border border-white/10 rounded-xl p-4 flex flex-col items-center gap-3">
                <div className="w-full flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium">{paymentSettings.merchantName}</span>
                  <span className="font-mono-num text-lg font-bold text-amber-300">
                    {formatINR(video.price)}
                  </span>
                </div>

                <div className="bg-white p-2.5 rounded-xl shadow-inner">
                  {activeQrSrc ? (
                    <img
                      src={activeQrSrc}
                      alt={`UPI QR Code for ${paymentSettings.merchantName}`}
                      className="w-48 h-48 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-48 h-48 flex items-center justify-center text-slate-600 text-xs">
                      Generating QR...
                    </div>
                  )}
                </div>

                {paymentSettings.qrImageUrl && (
                  <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setQrMode('custom')}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        qrMode === 'custom'
                          ? 'bg-blue-600 text-white font-medium'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Admin QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode('dynamic')}
                      className={`px-3 py-1 rounded-md transition-colors ${
                        qrMode === 'dynamic'
                          ? 'bg-blue-600 text-white font-medium'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Exact ₹ QR
                    </button>
                  </div>
                )}

                <div className="w-full flex items-center justify-between gap-2 bg-[#131A2B] border border-white/10 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">UPI ID</p>
                    <p className="font-mono-num text-xs sm:text-sm text-white truncate">
                      {paymentSettings.upiId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-xs text-white transition-colors shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* Mobile UPI Deep Links */}
              <div className="space-y-2">
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  Pay directly using a UPI app on mobile
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <a
                    href={phonePeUri}
                    className="py-2 px-2 rounded-lg bg-[#1C2438] hover:bg-[#25304A] border border-white/10 text-center text-xs font-medium text-white transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    PhonePe
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={gpayUri}
                    className="py-2 px-2 rounded-lg bg-[#1C2438] hover:bg-[#25304A] border border-white/10 text-center text-xs font-medium text-white transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    Google Pay
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={paytmUri}
                    className="py-2 px-2 rounded-lg bg-[#1C2438] hover:bg-[#25304A] border border-white/10 text-center text-xs font-medium text-white transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    Paytm
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={genericUpiUri}
                    className="py-2 px-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-center text-xs font-medium text-blue-300 transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    UPI App
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* UTR Submission Form */}
              <form onSubmit={handleSubmit} className="space-y-3 pt-1">
                {!isSignedIn && (
                  <div className="rounded-xl bg-blue-600/10 border border-blue-500/30 p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-blue-200">
                      <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Sign in to save this unlocked movie to your library.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSignIn().catch(() => {})}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Sign In
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="utr-input" className="text-xs font-medium text-slate-200">
                      Enter 12-Digit UTR / Transaction ID
                    </label>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      {utr.replace(/\D/g, '').length}/12 digits
                    </span>
                  </div>
                  <input
                    id="utr-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="e.g. 435812904321"
                    value={utr}
                    onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    className="w-full px-4 py-3 rounded-xl bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-white placeholder:text-slate-500 font-mono-num text-sm tracking-wider outline-none transition-colors"
                  />
                </div>

                {error && (
                  <p className="text-xs text-red-400 flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-sm transition-colors min-h-[48px]"
                >
                  {submitting ? 'Submitting Payment...' : 'Done / Confirm Payment'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
