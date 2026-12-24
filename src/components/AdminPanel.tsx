import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Plus,
  Lock,
  ShieldCheck,
  Volume2,
  VolumeX,
  Check,
  X,
  Upload,
  Pencil,
  Trash2,
  Star,
  Search,
  Database,
  LogOut,
  Users,
  IndianRupee,
  Download,
  ShoppingBag,
  AlertCircle,
  Clock,
} from 'lucide-react';
import type {
  ActivityLogItem,
  AdminSecurity,
  PaymentSettings,
  PublicStats,
  PurchaseRecord,
  UserProfile,
  VideoItem,
} from '../types';
import {
  buildUpiUri,
  compressImageFile,
  formatDuration,
  formatINR,
  formatTimestamp,
  generateSaltHex,
  hashPasscode,
  isSameLocalDay,
  UPI_ID_REGEX,
} from '../lib/helpers';
import { AdminUploadModal, type VideoFormPayload } from './AdminUploadModal';
import { ShareAppButton } from './ShareAppButton';
import { ADMIN_EMAIL } from '../lib/firebase';

type AdminTab = 'overview' | 'payments' | 'catalog' | 'payment-settings' | 'activity';

interface AdminPanelProps {
  isSignedIn: boolean;
  isAdminUser: boolean;
  userEmail: string | null;
  videos: VideoItem[];
  hasCloudVideos: boolean;
  purchases: PurchaseRecord[];
  activityLogs: ActivityLogItem[];
  userProfiles: UserProfile[];
  paymentSettings: PaymentSettings;
  publicStats: PublicStats;
  activeUsersCount: number;
  adminSecurity: AdminSecurity | null;
  adminSecurityLoaded: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSavePasscode: (salt: string, passcodeHash: string) => Promise<void>;
  onSeedStarterCatalog: () => Promise<void>;
  onSaveVideo: (payload: VideoFormPayload) => Promise<void>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  onToggleFeatured: (video: VideoItem) => Promise<void>;
  onToggleDownload: (video: VideoItem) => Promise<void>;
  onBulkSetDownloads: (allow: boolean) => Promise<void>;
  onReviewPurchase: (purchase: PurchaseRecord, nextStatus: 'approved' | 'rejected') => Promise<void>;
  onSavePaymentSettings: (settings: PaymentSettings) => Promise<void>;
  onNotify: (title: string, message: string, tone: 'success' | 'info') => void;
  isInstallable: boolean;
  isAppInstalled: boolean;
  onInstallApp: () => Promise<boolean>;
}

const PASSCODE_UNLOCK_KEY = 'movie_star_admin_unlocked';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isSignedIn,
  isAdminUser,
  userEmail,
  videos,
  hasCloudVideos,
  purchases,
  activityLogs,
  userProfiles,
  paymentSettings,
  publicStats,
  activeUsersCount,
  adminSecurity,
  adminSecurityLoaded,
  soundEnabled,
  onToggleSound,
  onSignIn,
  onSignOut,
  onSavePasscode,
  onSeedStarterCatalog,
  onSaveVideo,
  onDeleteVideo,
  onToggleFeatured,
  onToggleDownload,
  onBulkSetDownloads,
  onReviewPurchase,
  onSavePaymentSettings,
  onNotify,
  isInstallable,
  isAppInstalled,
  onInstallApp,
}) => {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(PASSCODE_UNLOCK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockBusy, setLockBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [togglingDownloadId, setTogglingDownloadId] = useState<string | null>(null);
  const [bulkToggling, setBulkToggling] = useState(false);

  // Payment settings form
  const [upiId, setUpiId] = useState(paymentSettings.upiId);
  const [merchantName, setMerchantName] = useState(paymentSettings.merchantName);
  const [qrImageUrl, setQrImageUrl] = useState(paymentSettings.qrImageUrl);
  const [previewQr, setPreviewQr] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [qrCompressing, setQrCompressing] = useState(false);

  // Passcode change form inside payment settings
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeChangedMsg, setPasscodeChangedMsg] = useState<string | null>(null);

  // Search / filters
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [activitySearch, setActivitySearch] = useState('');
  const [activityFilter, setActivityFilter] = useState<string>('all');

  useEffect(() => {
    setUpiId(paymentSettings.upiId);
    setMerchantName(paymentSettings.merchantName);
    setQrImageUrl(paymentSettings.qrImageUrl);
  }, [paymentSettings.upiId, paymentSettings.merchantName, paymentSettings.qrImageUrl]);

  useEffect(() => {
    if (!UPI_ID_REGEX.test(upiId.trim())) {
      setPreviewQr('');
      return;
    }
    const uri = buildUpiUri({
      upiId: upiId.trim(),
      merchantName: merchantName.trim() || 'Movie Star OTT',
      amount: 120,
      note: 'Movie Star Preview',
    });
    QRCode.toDataURL(uri, { width: 220, margin: 2 })
      .then(setPreviewQr)
      .catch(() => {});
  }, [upiId, merchantName]);

  const pendingPurchases = useMemo(
    () => purchases.filter((p) => p.status === 'pending'),
    [purchases]
  );

  const todayEarnings = useMemo(
    () =>
      purchases
        .filter((p) => p.status === 'approved' && isSameLocalDay(p.updatedAt || p.createdAt))
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
    [purchases]
  );

  const allTimeRevenue = useMemo(() => {
    const fromPurchases = purchases
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    return Math.max(publicStats.totalRevenue || 0, fromPurchases);
  }, [purchases, publicStats.totalRevenue]);

  const totalBuyersCount = useMemo(() => {
    const unique = new Set(
      purchases.filter((p) => p.status === 'approved').map((p) => p.userId)
    );
    return Math.max(unique.size, publicStats.totalBuyers || 0);
  }, [purchases, publicStats.totalBuyers]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === 'all') return purchases;
    return purchases.filter((p) => p.status === paymentFilter);
  }, [purchases, paymentFilter]);

  const userProfileByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    userProfiles.forEach((p) => map.set(p.uid, p));
    return map;
  }, [userProfiles]);

  const filteredLogs = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return activityLogs.filter((log) => {
      if (activityFilter !== 'all' && log.eventType !== activityFilter) return false;
      if (!q) return true;
      return (
        log.userName.toLowerCase().includes(q) ||
        log.userEmail.toLowerCase().includes(q) ||
        log.city.toLowerCase().includes(q) ||
        log.region.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [activityLogs, activitySearch, activityFilter]);

  const handleLockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockError(null);
    if (passcodeInput.length < 4) {
      setLockError('Passcode must be at least 4 characters.');
      return;
    }

    setLockBusy(true);
    try {
      if (!adminSecurity) {
        if (passcodeInput !== confirmPasscodeInput) {
          setLockError('Passcodes do not match.');
          return;
        }
        const salt = generateSaltHex();
        const digest = await hashPasscode(salt, passcodeInput);
        await onSavePasscode(salt, digest);
      } else {
        const digest = await hashPasscode(adminSecurity.salt, passcodeInput);
        if (digest !== adminSecurity.passcodeHash) {
          setLockError('Incorrect Admin Passcode. Please try again.');
          return;
        }
      }
      window.sessionStorage.setItem(PASSCODE_UNLOCK_KEY, '1');
      setUnlocked(true);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Unable to verify passcode.');
    } finally {
      setLockBusy(false);
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPaymentMessage(null);
    setQrCompressing(true);
    try {
      const dataUrl = await compressImageFile(file, 640, 640, 0.85, 250000);
      setQrImageUrl(dataUrl);
      setPaymentMessage({ type: 'ok', text: 'QR image ready. Click Save Payment Settings to publish.' });
    } catch (err) {
      setPaymentMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not process QR image.',
      });
    } finally {
      setQrCompressing(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentMessage(null);
    const cleanedUpi = upiId.trim();
    const cleanedMerchant = merchantName.trim();
    if (!UPI_ID_REGEX.test(cleanedUpi)) {
      setPaymentMessage({ type: 'err', text: 'Enter a valid UPI ID (e.g. moviestar@okaxis).' });
      return;
    }
    if (cleanedMerchant.length < 2) {
      setPaymentMessage({ type: 'err', text: 'Merchant name must be at least 2 characters.' });
      return;
    }

    setPaymentSaving(true);
    try {
      await onSavePaymentSettings({
        upiId: cleanedUpi,
        merchantName: cleanedMerchant.slice(0, 80),
        qrImageUrl: qrImageUrl.trim(),
      });
      setPaymentMessage({ type: 'ok', text: 'Payment settings saved and synced live to checkout.' });
    } catch (err) {
      setPaymentMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save payment settings.',
      });
    } finally {
      setPaymentSaving(false);
    }
  };

  const handleUpdatePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeChangedMsg(null);
    if (newPasscode.length < 4) {
      setPasscodeChangedMsg('Passcode must be at least 4 characters.');
      return;
    }
    const salt = generateSaltHex();
    const digest = await hashPasscode(salt, newPasscode);
    await onSavePasscode(salt, digest);
    setNewPasscode('');
    setPasscodeChangedMsg('Admin passcode updated successfully.');
  };

  const handleReview = async (purchase: PurchaseRecord, status: 'approved' | 'rejected') => {
    setReviewingId(purchase.id);
    try {
      await onReviewPurchase(purchase, status);
    } finally {
      setReviewingId(null);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedStarterCatalog();
    } finally {
      setSeeding(false);
    }
  };

  // Gate 1: Sign-in required
  if (!isSignedIn) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-blue-600/20 text-blue-400 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-white">Admin Panel Sign In</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Sign in with your verified administrator Google account to manage movies, UPI QR settings, live earnings, and user activity logs.
          </p>
        </div>
        <button
          onClick={() => onSignIn().catch(() => {})}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          Sign In with Google
        </button>
      </div>
    );
  }

  // Gate 2: Admin role verification
  if (!isAdminUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center mx-auto">
          <AlertCircle className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-white">Administrator Access Required</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Signed in as <strong className="text-slate-200">{userEmail}</strong>. Only authorized Movie Star administrators ({ADMIN_EMAIL}) can open this dashboard.
          </p>
        </div>
        <button
          onClick={() => onSignOut().catch(() => {})}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Switch Account
        </button>
      </div>
    );
  }

  // Gate 3: Password / Passcode protection
  if (!adminSecurityLoaded) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center text-sm text-slate-400">
        Verifying admin security credentials...
      </div>
    );
  }

  if (!unlocked) {
    const isFirstTimeSetup = !adminSecurity;
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <form
          onSubmit={handleLockSubmit}
          className="bg-[#131A2B] border border-white/10 rounded-2xl p-7 space-y-5 shadow-xl"
        >
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-white">
              {isFirstTimeSetup ? 'Create Admin Passcode' : 'Unlock Admin Dashboard'}
            </h2>
            <p className="text-xs text-slate-400">
              {isFirstTimeSetup
                ? 'Set a passcode to lock your Movie Star dashboard (stored securely as a salted SHA-256 hash).'
                : `Enter your Admin Passcode for ${userEmail}`}
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">
                {isFirstTimeSetup ? 'New Passcode (min 4 characters)' : 'Admin Passcode'}
              </label>
              <input
                type="password"
                autoFocus
                required
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter passcode"
                className="w-full px-4 py-3 rounded-xl bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none"
              />
            </div>

            {isFirstTimeSetup && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Confirm Passcode</label>
                <input
                  type="password"
                  required
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full px-4 py-3 rounded-xl bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none"
                />
              </div>
            )}
          </div>

          {lockError && (
            <p className="text-xs text-red-400 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {lockError}
            </p>
          )}

          <button
            type="submit"
            disabled={lockBusy}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {lockBusy
              ? 'Verifying...'
              : isFirstTimeSetup
              ? 'Save Passcode & Open Panel'
              : 'Unlock Admin Panel'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-28 space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Admin Studio
          </h1>
          <p className="text-sm text-slate-400">
            Manage catalog, UPI QR payments, live earnings, and viewer activity logs
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {!isAppInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => {
                onInstallApp().catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}

          <ShareAppButton variant="compact" onNotify={onNotify} />

          <button
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              soundEnabled
                ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{soundEnabled ? 'Alerts On' : 'Alerts Muted'}</span>
          </button>

          <button
            onClick={() => {
              window.sessionStorage.removeItem(PASSCODE_UNLOCK_KEY);
              setUnlocked(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Panel</span>
          </button>

          <button
            onClick={() => {
              setEditingVideo(null);
              setShowUploadModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Movie</span>
          </button>
        </div>
      </div>

      {/* First-time starter catalog publish prompt */}
      {!hasCloudVideos && (
        <div className="bg-[#131A2B] border border-blue-500/30 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">Initialize Live Database Catalog</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Publish the 6 starter Movie Star titles, default UPI payment settings, and live stats counters to Firestore so users can browse and submit payments immediately.
              </p>
            </div>
          </div>
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
          >
            {seeding ? 'Publishing...' : 'Publish Starter Catalog'}
          </button>
        </div>
      )}

      {/* Pending payment urgent strip */}
      {pendingPurchases.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-amber-200">
            <Clock className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              <strong className="font-mono-num text-white">{pendingPurchases.length}</strong> pending UPI{' '}
              {pendingPurchases.length === 1 ? 'payment' : 'payments'} waiting for approval.
            </span>
          </div>
          <button
            onClick={() => setTab('payments')}
            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F19] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            Review Payments
          </button>
        </div>
      )}

      {/* KPI Strip (Single Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-4 space-y-1.5">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-emerald-400" />
            Today&apos;s Earning
          </p>
          <p className="font-mono-num text-2xl font-bold text-white">{formatINR(todayEarnings)}</p>
        </div>

        <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-4 space-y-1.5">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-amber-400" />
            All-Time Revenue
          </p>
          <p className="font-mono-num text-2xl font-bold text-white">{formatINR(allTimeRevenue)}</p>
        </div>

        <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-4 space-y-1.5">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-blue-400" />
            Live Active Users
          </p>
          <p className="font-mono-num text-2xl font-bold text-white">{activeUsersCount}</p>
        </div>

        <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-4 space-y-1.5">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-indigo-400" />
            Total Buyers
          </p>
          <p className="font-mono-num text-2xl font-bold text-white">{totalBuyersCount}</p>
        </div>

        <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-4 space-y-1.5 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5 text-sky-400" />
            Total Downloads
          </p>
          <p className="font-mono-num text-2xl font-bold text-white">
            {publicStats.totalDownloads}
          </p>
        </div>
      </div>

      {/* Segmented Admin Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-white/10">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'payments', label: `Approvals (${pendingPurchases.length})` },
            { id: 'catalog', label: `Catalog (${videos.length})` },
            { id: 'payment-settings', label: 'Payment Settings' },
            { id: 'activity', label: `Activity Log (${activityLogs.length})` },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              tab === item.id
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#131A2B] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Recent Payment Requests</h2>
              <button
                onClick={() => setTab('payments')}
                className="text-xs text-blue-400 hover:text-blue-300 font-medium"
              >
                View all
              </button>
            </div>
            {purchases.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">
                No payment submissions yet. New UPI requests appear here live with an audio chime.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {purchases.slice(0, 6).map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {p.videoTitle}{' '}
                        <span className="font-mono-num text-amber-300">{formatINR(p.amount)}</span>
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {p.userName} · UTR <span className="font-mono-num">{p.utrNumber}</span> · {p.city}
                      </p>
                    </div>
                    {p.status === 'pending' ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleReview(p, 'approved')}
                          disabled={reviewingId === p.id}
                          className="p-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 transition-colors"
                          aria-label="Approve payment"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleReview(p, 'rejected')}
                          disabled={reviewingId === p.id}
                          className="p-2 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 transition-colors"
                          aria-label="Reject payment"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-xs font-medium capitalize shrink-0 ${
                          p.status === 'approved' ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {p.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-[#131A2B] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Active UPI Checkout Config</h2>
            <div className="flex items-center gap-4">
              <div className="bg-white p-2 rounded-xl shrink-0">
                {paymentSettings.qrImageUrl || previewQr ? (
                  <img
                    src={paymentSettings.qrImageUrl || previewQr}
                    alt="Active UPI QR"
                    className="w-24 h-24 object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-24 h-24 flex items-center justify-center text-[11px] text-slate-500">
                    No QR
                  </div>
                )}
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {paymentSettings.merchantName}
                </p>
                <p className="font-mono-num text-xs text-slate-300 truncate">
                  {paymentSettings.upiId}
                </p>
                <p className="text-xs text-slate-400">
                  {paymentSettings.qrImageUrl ? 'Custom uploaded QR active' : 'Auto-generated exact ₹ QR active'}
                </p>
                <button
                  onClick={() => setTab('payment-settings')}
                  className="text-xs text-blue-400 hover:text-blue-300 font-medium pt-1"
                >
                  Update QR &amp; UPI ID →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 bg-[#131A2B] border border-white/[0.08] rounded-lg p-1 w-fit">
            {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setPaymentFilter(st)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                  paymentFilter === st
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-slate-400 bg-[#0F1523]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Buyer</th>
                    <th className="py-3 px-4 font-medium">Movie</th>
                    <th className="py-3 px-4 font-medium">UTR / Ref</th>
                    <th className="py-3 px-4 font-medium text-right">Amount</th>
                    <th className="py-3 px-4 font-medium">Location</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                        No {paymentFilter === 'all' ? '' : paymentFilter} payment records found.
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-4">
                          <p className="text-white font-medium text-xs sm:text-sm">{p.userName}</p>
                          <p className="text-[11px] text-slate-400">{p.userEmail}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-200 text-xs sm:text-sm">{p.videoTitle}</td>
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-200">{p.utrNumber}</td>
                        <td className="py-3 px-4 font-mono-num text-xs sm:text-sm font-semibold text-amber-300 text-right">
                          {formatINR(p.amount)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-400">
                          {p.city}, {p.region}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium capitalize">
                          <span
                            className={
                              p.status === 'approved'
                                ? 'text-emerald-400'
                                : p.status === 'rejected'
                                ? 'text-red-400'
                                : 'text-amber-400'
                            }
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {p.status !== 'approved' && (
                              <button
                                onClick={() => handleReview(p, 'approved')}
                                disabled={reviewingId === p.id}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 text-xs font-medium transition-colors"
                              >
                                Approve
                              </button>
                            )}
                            {p.status !== 'rejected' && (
                              <button
                                onClick={() => handleReview(p, 'rejected')}
                                disabled={reviewingId === p.id}
                                className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 text-xs font-medium transition-colors"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#131A2B] border border-white/[0.08] rounded-xl px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">Download Permissions</p>
              <p className="text-xs text-slate-400">
                Toggle ON/OFF per movie or update all movies at once. Only admin can change these settings.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={bulkToggling || !hasCloudVideos}
                onClick={async () => {
                  setBulkToggling(true);
                  try {
                    await onBulkSetDownloads(true);
                  } finally {
                    setBulkToggling(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-50 border border-emerald-500/35 text-xs font-medium text-emerald-300 transition-colors whitespace-nowrap"
              >
                All ON
              </button>
              <button
                type="button"
                disabled={bulkToggling || !hasCloudVideos}
                onClick={async () => {
                  setBulkToggling(true);
                  try {
                    await onBulkSetDownloads(false);
                  } finally {
                    setBulkToggling(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-50 border border-white/10 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
              >
                All OFF
              </button>
            </div>
          </div>

          <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-slate-400 bg-[#0F1523]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Title</th>
                    <th className="py-3 px-4 font-medium">Format</th>
                    <th className="py-3 px-4 font-medium">Duration</th>
                    <th className="py-3 px-4 font-medium">Download Permission</th>
                    <th className="py-3 px-4 font-medium text-right">Price</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {videos.map((v) => (
                    <tr key={v.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <img
                            src={v.thumbnailUrl}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className={`${
                              v.aspectRatio === '9:16' ? 'w-8 h-12' : 'w-14 h-9'
                            } rounded object-cover bg-slate-800 shrink-0`}
                          />
                          <div className="min-w-0">
                            <p className="text-white font-medium text-sm truncate flex items-center gap-1.5">
                              {v.title}
                              {v.featured && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              {v.genre} · {v.qualityOptions.join('/')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-300">{v.aspectRatio}</td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-300">
                        {formatDuration(v.durationHours, v.durationMinutes)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={v.allowDownload}
                          disabled={togglingDownloadId === v.id}
                          onClick={async () => {
                            setTogglingDownloadId(v.id);
                            try {
                              await onToggleDownload(v);
                            } finally {
                              setTogglingDownloadId(null);
                            }
                          }}
                          className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                            v.allowDownload
                              ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                              : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              v.allowDownload ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                          />
                          <span>{v.allowDownload ? 'ON' : 'OFF'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs font-semibold text-right">
                        {v.isFree ? (
                          <span className="text-emerald-400">Free</span>
                        ) : (
                          <span className="text-amber-300">{formatINR(v.price)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => onToggleFeatured(v)}
                            title="Toggle featured hero"
                            className={`p-2 rounded-lg transition-colors ${
                              v.featured
                                ? 'text-amber-400 bg-amber-500/15'
                                : 'text-slate-400 hover:text-amber-300 hover:bg-white/5'
                            }`}
                          >
                            <Star className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingVideo(v);
                              setShowUploadModal(true);
                            }}
                            title="Edit video"
                            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {!v.isLocalPreview && (
                            <button
                              onClick={() => onDeleteVideo(v.id)}
                              title="Delete video"
                              className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'payment-settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSavePayment}
            className="lg:col-span-7 bg-[#131A2B] border border-white/[0.08] rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-white">UPI QR &amp; Merchant Settings</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Changes update instantly inside every buyer&apos;s payment checkout modal.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">UPI ID</label>
              <input
                type="text"
                required
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="moviestar@okaxis"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm font-mono-num text-white outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Merchant Display Name</label>
              <input
                type="text"
                required
                maxLength={80}
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="Movie Star OTT"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                Upload Custom UPI QR Code Image (Optional)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-dashed border-white/20 text-xs font-medium text-slate-200 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-blue-400" />
                  <span>{qrCompressing ? 'Optimizing...' : 'Upload QR Image'}</span>
                  <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
                </label>
                {qrImageUrl && (
                  <button
                    type="button"
                    onClick={() => setQrImageUrl('')}
                    className="px-3 py-2 rounded-lg text-xs text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    Remove Custom QR
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                If no custom QR is uploaded, Movie Star automatically generates a scannable exact-amount UPI QR from your UPI ID.
              </p>
            </div>

            {paymentMessage && (
              <p
                className={`text-xs ${
                  paymentMessage.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {paymentMessage.text}
              </p>
            )}

            <button
              type="submit"
              disabled={paymentSaving || qrCompressing}
              className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
            >
              {paymentSaving ? 'Saving...' : 'Save Payment Settings'}
            </button>
          </form>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-6 flex flex-col items-center text-center gap-3">
              <p className="text-xs font-medium text-slate-400">Live Checkout QR Preview</p>
              <div className="bg-white p-3 rounded-xl">
                {qrImageUrl || previewQr ? (
                  <img
                    src={qrImageUrl || previewQr}
                    alt="Merchant UPI QR preview"
                    className="w-44 h-44 object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-500">
                    Enter valid UPI ID
                  </div>
                )}
              </div>
              <p className="text-sm font-semibold text-white">{merchantName || 'Movie Star OTT'}</p>
              <p className="font-mono-num text-xs text-slate-400">{upiId}</p>
            </div>

            <form
              onSubmit={handleUpdatePasscode}
              className="bg-[#131A2B] border border-white/[0.08] rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-white">Change Admin Passcode</h3>
              <input
                type="password"
                minLength={4}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                placeholder="New passcode (min 4 chars)"
                className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-xs text-white outline-none"
              />
              {passcodeChangedMsg && (
                <p className="text-xs text-emerald-400">{passcodeChangedMsg}</p>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
              >
                Update Passcode
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                placeholder="Search user, email, city, or event..."
                className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-[#131A2B] border border-white/10 focus:border-blue-500 text-sm text-white outline-none"
              />
            </div>

            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-lg bg-[#131A2B] border border-white/10 text-sm text-slate-200 outline-none"
            >
              <option value="all">All Events</option>
              <option value="login">Logins</option>
              <option value="app_install">App Installs</option>
              <option value="purchase_submitted">Payments Submitted</option>
              <option value="purchase_approved">Payments Approved</option>
              <option value="purchase_rejected">Payments Rejected</option>
              <option value="video_download">Video Downloads</option>
            </select>
          </div>

          <div className="bg-[#131A2B] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-slate-400 bg-[#0F1523]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Date &amp; Exact Time</th>
                    <th className="py-3 px-4 font-medium">User</th>
                    <th className="py-3 px-4 font-medium">Event</th>
                    <th className="py-3 px-4 font-medium">City / Region</th>
                    <th className="py-3 px-4 font-medium">App Install</th>
                    <th className="py-3 px-4 font-medium">Purchase Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400 text-sm">
                        No activity logs match your filters yet.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const prof = userProfileByUid.get(log.userId);
                      return (
                        <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-300 whitespace-nowrap">
                            {formatTimestamp(log.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-xs sm:text-sm font-medium text-white">
                              {log.userName}
                            </p>
                            <p className="text-[11px] text-slate-400">{log.userEmail}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-xs text-slate-200 capitalize">
                              {log.eventType.replace(/_/g, ' ')}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate max-w-[240px]">
                              {log.details}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                            {log.city}, {log.region}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-400 whitespace-nowrap">
                            {prof?.installedAt
                              ? formatTimestamp(prof.installedAt)
                              : log.eventType === 'app_install'
                              ? formatTimestamp(log.createdAt)
                              : 'Not installed'}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium capitalize">
                            <span
                              className={
                                log.purchaseStatus === 'approved'
                                  ? 'text-emerald-400'
                                  : log.purchaseStatus === 'pending'
                                  ? 'text-amber-400'
                                  : log.purchaseStatus === 'rejected'
                                  ? 'text-red-400'
                                  : 'text-slate-500'
                              }
                            >
                              {log.purchaseStatus === 'none' ? '—' : log.purchaseStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Floating '+' Add Movie Button */}
      <button
        onClick={() => {
          setEditingVideo(null);
          setShowUploadModal(true);
        }}
        aria-label="Add new movie"
        title="Add New Movie"
        className="fixed bottom-20 md:bottom-8 right-6 z-30 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-xl shadow-blue-600/30 flex items-center justify-center transition-transform active:scale-95"
      >
        <Plus className="w-6 h-6" />
      </button>

      {showUploadModal && (
        <AdminUploadModal
          initialVideo={editingVideo}
          onSave={onSaveVideo}
          onClose={() => {
            setShowUploadModal(false);
            setEditingVideo(null);
          }}
        />
      )}
    </div>
  );
};
