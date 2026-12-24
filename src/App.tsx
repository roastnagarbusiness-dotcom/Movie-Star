import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Play,
  Lock,
  Search,
  Home,
  Film,
  Bookmark,
  Shield,
  LogOut,
  CheckCircle2,
  X,
  WifiOff,
  Star,
  Download,
} from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isQuotaError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  detectApproxLocation,
  formatDuration,
  formatINR,
  generateSessionId,
  highestQualityBadge,
  playAlertChime,
  slugifyId,
  toMillis,
} from './lib/helpers';
import {
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUBLIC_STATS,
  STARTER_CATALOG,
} from './data/starterCatalog';
import type {
  ActivityEventType,
  ActivityLogItem,
  AdminSecurity,
  AppView,
  PaymentSettings,
  PublicStats,
  PurchaseRecord,
  ToastNotification,
  UserProfile,
  VideoItem,
} from './types';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { MovieCard } from './components/MovieCard';
import { MovieDetailModal } from './components/MovieDetailModal';
import { PaymentModal } from './components/PaymentModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { AdminPanel } from './components/AdminPanel';
import { type VideoFormPayload } from './components/AdminUploadModal';
import { ShareAppButton } from './components/ShareAppButton';
import { downloadMovieFile, type DownloadProgress } from './lib/downloadVideo';
import { ErrorBoundary } from './components/ErrorBoundary';

type CatalogFilter = 'all' | 'free' | 'paid' | '16:9' | '9:16';

function MovieStarApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<AppView>('home');
  const [quotaWarning, setQuotaWarning] = useState(false);

  // Public Firestore data
  const [cloudVideos, setCloudVideos] = useState<VideoItem[]>([]);
  const [videosLoaded, setVideosLoaded] = useState(false);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [publicStats, setPublicStats] = useState<PublicStats>(DEFAULT_PUBLIC_STATS);
  const [activePresenceCount, setActivePresenceCount] = useState(1);

  // Authenticated data
  const [userPurchases, setUserPurchases] = useState<PurchaseRecord[]>([]);
  const [allPurchases, setAllPurchases] = useState<PurchaseRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);
  const [adminSecurity, setAdminSecurity] = useState<AdminSecurity | null>(null);
  const [adminSecurityLoaded, setAdminSecurityLoaded] = useState(false);

  // UI state
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [paymentVideo, setPaymentVideo] = useState<VideoItem | null>(null);
  const [playingVideo, setPlayingVideo] = useState<VideoItem | null>(null);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [downloadStates, setDownloadStates] = useState<Record<string, DownloadProgress>>({});
  const sessionIdRef = useRef<string>(generateSessionId('viewer'));
  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const initialAdminLoadDoneRef = useRef(false);

  const isOnline = useOnlineStatus();
  const [isAdminVerified, setIsAdminVerified] = useState(false);

  // Verify admin role directly through Firebase Auth + Firestore security rules
  useEffect(() => {
    let active = true;
    const verifyAdmin = async () => {
      if (!authReady || !user || !user.emailVerified) {
        if (active) setIsAdminVerified(false);
        return;
      }

      // Check Firestore /admins/{uid} allowlist OR server-enforced /settings/adminSecurity rule
      try {
        const adminSnap = await getDocFromServer(doc(db, 'admins', user.uid));
        if (adminSnap.exists()) {
          if (active) setIsAdminVerified(true);
          return;
        }
      } catch {
        // Proceed to admin-only security doc check
      }

      try {
        // Firestore rule `allow get: if isAdmin();` enforces real server-side admin verification
        await getDocFromServer(doc(db, 'settings', 'adminSecurity'));
        if (active) setIsAdminVerified(true);
      } catch {
        if (active) setIsAdminVerified(false);
      }
    };

    verifyAdmin();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  const pushToast = useCallback(
    (title: string, message: string, tone: ToastNotification['tone'] = 'info') => {
      const id = generateSessionId('toast');
      setToasts((prev) => [{ id, title, message, tone, createdAt: Date.now() }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    []
  );

  // Log activity helper
  const logActivity = useCallback(
    async (
      activeUser: User,
      eventType: ActivityEventType,
      details: string,
      purchaseStatus: 'none' | 'pending' | 'approved' | 'rejected' = 'none'
    ) => {
      if (!activeUser.emailVerified || !activeUser.email) return;
      try {
        const geo = await detectApproxLocation();
        const logId = generateSessionId('log');
        await setDoc(doc(db, 'activityLogs', logId), {
          userId: activeUser.uid,
          userName: (activeUser.displayName || activeUser.email.split('@')[0]).slice(0, 80),
          userEmail: activeUser.email.slice(0, 120),
          eventType,
          city: geo.city,
          region: geo.region,
          timezone: geo.timezone,
          purchaseStatus,
          details: details.slice(0, 200),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        if (isQuotaError(err)) setQuotaWarning(true);
      }
    },
    []
  );

  // Handle PWA installed event -> sync counter & user profile (Admin-only install)
  const handleAppInstalled = useCallback(async () => {
    if (!isAdminVerified || !user || !user.emailVerified) return;
    pushToast('App Installed', 'Movie Star is now installed on your Android home screen.', 'success');
    try {
      const geo = await detectApproxLocation();
      const installedIso = new Date().toISOString();
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        await updateDoc(userRef, {
          appInstalled: true,
          installedAt: installedIso,
          city: geo.city,
          region: geo.region,
          lastLoginAt: serverTimestamp(),
        });
      }
      await updateDoc(doc(db, 'stats', 'public'), {
        totalDownloads: increment(1),
        updatedAt: serverTimestamp(),
      });
      await logActivity(user, 'app_install', 'Admin installed Movie Star PWA on device');
    } catch {
      // Best-effort sync
    }
  }, [isAdminVerified, user, logActivity, pushToast]);

  const { isInstallable, isInstalled, isIOS, install, markManualInstall } =
    usePWAInstall(isAdminVerified, handleAppInstalled);

  // Startup connection check & Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (current) => {
      setUser(current);
      setAuthReady(true);

      if (current && current.emailVerified && current.email) {
        try {
          const geo = await detectApproxLocation();
          const userRef = doc(db, 'users', current.uid);
          const snap = await getDoc(userRef);
          const alreadyInstalled = window.localStorage.getItem('movie_star_pwa_installed') === '1';
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: current.uid,
              displayName: (current.displayName || current.email.split('@')[0]).slice(0, 80),
              email: current.email.slice(0, 120),
              city: geo.city,
              region: geo.region,
              appInstalled: alreadyInstalled,
              installedAt: alreadyInstalled ? new Date().toISOString() : '',
              lastLoginAt: serverTimestamp(),
              createdAt: serverTimestamp(),
            });
          } else {
            const existingData = snap.data() as UserProfile;
            await updateDoc(userRef, {
              displayName: (current.displayName || current.email.split('@')[0]).slice(0, 80),
              city: geo.city,
              region: geo.region,
              appInstalled: existingData.appInstalled || alreadyInstalled,
              installedAt:
                existingData.installedAt ||
                (alreadyInstalled ? new Date().toISOString() : ''),
              lastLoginAt: serverTimestamp(),
            });
          }
          await logActivity(current, 'login', 'Signed in to Movie Star');
        } catch (err) {
          if (isQuotaError(err)) setQuotaWarning(true);
        }
      }
    });
    return unsub;
  }, [logActivity]);

  // Live public catalog subscription
  useEffect(() => {
    const q = query(collection(db, 'videos'), orderBy('createdAt', 'desc'), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: VideoItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VideoItem, 'id'>),
        }));
        setCloudVideos(list);
        setVideosLoaded(true);
      },
      (err) => {
        setVideosLoaded(true);
        if (isQuotaError(err)) setQuotaWarning(true);
      }
    );
    return unsub;
  }, []);

  // Live payment settings subscription
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'payment'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PaymentSettings;
          setPaymentSettings({
            upiId: data.upiId || DEFAULT_PAYMENT_SETTINGS.upiId,
            merchantName: data.merchantName || DEFAULT_PAYMENT_SETTINGS.merchantName,
            qrImageUrl: data.qrImageUrl || '',
          });
        }
      },
      () => {
        // Fallback to default payment settings
      }
    );
    return unsub;
  }, []);

  // Live public stats subscription
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'stats', 'public'),
      (snap) => {
        if (snap.exists()) {
          setPublicStats(snap.data() as PublicStats);
        }
      },
      () => {}
    );
    return unsub;
  }, []);

  // Live presence count (active within last 5 minutes)
  useEffect(() => {
    const q = query(collection(db, 'presence'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const active = snap.docs.filter((d) => {
          const ts = toMillis(d.data().lastSeen);
          return !ts || now - ts < 5 * 60 * 1000;
        }).length;
        setActivePresenceCount(Math.max(1, active));
      },
      () => {}
    );
    return unsub;
  }, []);

  // Maintain signed-in viewer presence marker
  const uid = user?.uid;
  const emailVerified = !!user?.emailVerified;
  const watchingTitle = playingVideo?.title || 'Browsing Movie Star';

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;
    const sessRef = doc(db, 'presence', sessionIdRef.current);

    const writeHeartbeat = async () => {
      try {
        const snap = await getDoc(sessRef);
        if (!snap.exists()) {
          await setDoc(sessRef, {
            uid,
            watchingTitle: watchingTitle.slice(0, 120),
            lastSeen: serverTimestamp(),
          });
        } else {
          await updateDoc(sessRef, {
            watchingTitle: watchingTitle.slice(0, 120),
            lastSeen: serverTimestamp(),
          });
        }
      } catch {
        // Ignore transient presence errors
      }
    };

    writeHeartbeat();
    const timer = window.setInterval(writeHeartbeat, 120000);
    const cleanup = () => {
      deleteDoc(sessRef).catch(() => {});
    };
    window.addEventListener('beforeunload', cleanup);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', cleanup);
      cleanup();
    };
  }, [authReady, uid, emailVerified, watchingTitle]);

  // Buyer purchases listener
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setUserPurchases([]);
      return;
    }
    const q = query(
      collection(db, 'purchases'),
      where('userId', '==', uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PurchaseRecord, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setUserPurchases(list);
      },
      (err) => {
        if (isQuotaError(err)) setQuotaWarning(true);
      }
    );
    return unsub;
  }, [authReady, uid, emailVerified]);

  // Admin listeners (purchases with instant chime alerts, activity logs, users, passcode hash)
  useEffect(() => {
    if (!authReady || !isAdminVerified) {
      setAllPurchases([]);
      setActivityLogs([]);
      setUserProfiles([]);
      setAdminSecurity(null);
      setAdminSecurityLoaded(false);
      initialAdminLoadDoneRef.current = false;
      return;
    }

    const unsubSec = onSnapshot(
      doc(db, 'settings', 'adminSecurity'),
      (snap) => {
        setAdminSecurity(snap.exists() ? (snap.data() as AdminSecurity) : null);
        setAdminSecurityLoaded(true);
      },
      () => setAdminSecurityLoaded(true)
    );

    const pQuery = query(collection(db, 'purchases'), limit(150));
    const unsubPurchases = onSnapshot(
      pQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PurchaseRecord, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setAllPurchases(list);

        if (!initialAdminLoadDoneRef.current) {
          list.forEach((p) => {
            if (p.status === 'pending') seenPendingIdsRef.current.add(p.id);
          });
          initialAdminLoadDoneRef.current = true;
          return;
        }

        // Notify Admin instantly on newly submitted pending payments
        list.forEach((p) => {
          if (p.status === 'pending' && !seenPendingIdsRef.current.has(p.id)) {
            seenPendingIdsRef.current.add(p.id);
            if (soundEnabled) playAlertChime();
            pushToast(
              'New UPI Payment Alert',
              `${p.userName} paid ${formatINR(p.amount)} for ${p.videoTitle} (UTR: ${p.utrNumber})`,
              'warning'
            );
          }
        });
      },
      () => {}
    );

    const logQuery = query(collection(db, 'activityLogs'), limit(150));
    const unsubLogs = onSnapshot(
      logQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogItem, 'id'>) }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setActivityLogs(list);
      },
      () => {}
    );

    const uQuery = query(collection(db, 'users'), limit(150));
    const unsubUsers = onSnapshot(
      uQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as UserProfile),
          uid: d.id,
        }));
        setUserProfiles(list);
      },
      () => {}
    );

    return () => {
      unsubSec();
      unsubPurchases();
      unsubLogs();
      unsubUsers();
    };
  }, [authReady, isAdminVerified, soundEnabled, pushToast]);

  // Display videos (live Firestore catalog, or curated starter showcase until Admin publishes)
  const displayVideos: VideoItem[] = useMemo(() => {
    if (cloudVideos.length > 0) return cloudVideos;
    return STARTER_CATALOG.map((item) => ({
      ...item,
      createdBy: 'starter',
    }));
  }, [cloudVideos]);

  const featuredVideo = useMemo(
    () => displayVideos.find((v) => v.featured) || displayVideos[0] || null,
    [displayVideos]
  );

  const purchaseByVideoId = useMemo(() => {
    const map = new Map<string, PurchaseRecord>();
    userPurchases.forEach((p) => {
      const prev = map.get(p.videoId);
      if (!prev) {
        map.set(p.videoId, p);
        return;
      }
      if (p.status === 'approved') map.set(p.videoId, p);
      else if (prev.status !== 'approved' && toMillis(p.createdAt) > toMillis(prev.createdAt)) {
        map.set(p.videoId, p);
      }
    });
    return map;
  }, [userPurchases]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayVideos.filter((v) => {
      if (filter === 'free' && !v.isFree) return false;
      if (filter === 'paid' && v.isFree) return false;
      if (filter === '16:9' && v.aspectRatio !== '16:9') return false;
      if (filter === '9:16' && v.aspectRatio !== '9:16') return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.genre.toLowerCase().includes(q) ||
        v.language.toLowerCase().includes(q)
      );
    });
  }, [displayVideos, filter, searchQuery]);

  const landscapeVideos = useMemo(
    () => filteredVideos.filter((v) => v.aspectRatio === '16:9'),
    [filteredVideos]
  );
  const verticalVideos = useMemo(
    () => filteredVideos.filter((v) => v.aspectRatio === '9:16'),
    [filteredVideos]
  );

  const unlockedLibraryVideos = useMemo(() => {
    return displayVideos.filter((v) => {
      const p = purchaseByVideoId.get(v.id);
      return p?.status === 'approved' || p?.status === 'pending';
    });
  }, [displayVideos, purchaseByVideoId]);

  const pendingBadgeCount = useMemo(
    () => allPurchases.filter((p) => p.status === 'pending').length,
    [allPurchases]
  );

  // Actions
  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('Signed In', 'Welcome to Movie Star.', 'success');
    } catch (err) {
      pushToast(
        'Sign-In Cancelled',
        err instanceof Error ? err.message : 'Unable to complete sign-in.',
        'error'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setIsAdminVerified(false);
    window.sessionStorage.removeItem('movie_star_admin_unlocked');
    setView('home');
    pushToast('Signed Out', 'You have signed out safely.', 'info');
  };

  const handleOpenVideo = (video: VideoItem) => {
    setSelectedVideo(video);
  };

  const handleStartWatch = (video: VideoItem) => {
    setSelectedVideo(null);
    setPaymentVideo(null);
    setPlayingVideo(video);
  };

  const handleStartBuy = (video: VideoItem) => {
    setSelectedVideo(null);
    setPaymentVideo(video);
  };

  const handleVideoDownload = async (video: VideoItem, quality?: string) => {
    if (!video.allowDownload) {
      pushToast('Downloads Disabled', 'The admin has turned off downloads for this movie.', 'warning');
      return;
    }

    const purchaseStatus = purchaseByVideoId.get(video.id)?.status;
    if (!video.isFree && purchaseStatus !== 'approved') {
      setSelectedVideo(video);
      pushToast('Unlock Required', 'Complete purchase to unlock downloading this movie.', 'warning');
      return;
    }

    const ok = await downloadMovieFile(
      video,
      quality || video.qualityOptions[0],
      (progress) => {
        setDownloadStates((prev) => ({ ...prev, [video.id]: progress }));
      }
    );

    if (ok) {
      pushToast('Download Complete', `${video.title} download started/completed.`, 'success');
      if (user && user.emailVerified) {
        try {
          await updateDoc(doc(db, 'stats', 'public'), {
            totalDownloads: increment(1),
            updatedAt: serverTimestamp(),
          });
          await logActivity(user, 'video_download', `Downloaded ${video.title}`);
        } catch {
          // Non-blocking
        }
      }
    } else {
      pushToast('Download Failed', `Unable to download ${video.title}.`, 'error');
    }
  };

  const handleSubmitUtr = async (utrNumber: string) => {
    if (!paymentVideo || !user || !user.emailVerified || !user.email) {
      throw new Error('Please sign in with Google before submitting payment.');
    }
    const geo = await detectApproxLocation();
    const existing = purchaseByVideoId.get(paymentVideo.id);
    const path = 'purchases';

    try {
      if (existing && existing.status === 'rejected') {
        await updateDoc(doc(db, path, existing.id), {
          utrNumber,
          status: 'pending',
          reviewedBy: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        const purchaseId = generateSessionId('pur');
        await setDoc(doc(db, path, purchaseId), {
          userId: user.uid,
          userName: (user.displayName || user.email.split('@')[0]).slice(0, 80),
          userEmail: user.email.slice(0, 120),
          videoId: paymentVideo.id,
          videoTitle: paymentVideo.title.slice(0, 120),
          amount: Number(paymentVideo.price),
          utrNumber,
          status: 'pending',
          city: geo.city,
          region: geo.region,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          reviewedBy: '',
        });
      }
      await logActivity(
        user,
        'purchase_submitted',
        `Submitted UTR ${utrNumber} for ${paymentVideo.title} (${formatINR(paymentVideo.price)})`,
        'pending'
      );
      pushToast(
        'Payment Submitted',
        `UTR ${utrNumber} sent for admin approval.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  // Admin actions
  const handleSavePasscode = async (salt: string, passcodeHash: string) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'settings', 'adminSecurity'), {
        salt,
        passcodeHash,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/adminSecurity');
    }
  };

  const handleSeedStarterCatalog = async () => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      STARTER_CATALOG.forEach((movie) => {
        batch.set(doc(db, 'videos', movie.id), {
          title: movie.title,
          description: movie.description,
          genre: movie.genre,
          year: movie.year,
          language: movie.language,
          thumbnailUrl: movie.thumbnailUrl,
          aspectRatio: movie.aspectRatio,
          durationHours: movie.durationHours,
          durationMinutes: movie.durationMinutes,
          qualityOptions: movie.qualityOptions,
          allowDownload: movie.allowDownload,
          isFree: movie.isFree,
          price: movie.price,
          videoUrl: movie.videoUrl,
          featured: movie.featured,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      batch.set(doc(db, 'settings', 'payment'), {
        upiId: DEFAULT_PAYMENT_SETTINGS.upiId,
        merchantName: DEFAULT_PAYMENT_SETTINGS.merchantName,
        qrImageUrl: '',
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'stats', 'public'), {
        totalDownloads: 0,
        totalPurchases: 0,
        totalRevenue: 0,
        totalBuyers: 0,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      pushToast('Catalog Published', 'All 6 starter movies and payment settings are now live.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'videos');
    }
  };

  const handleSaveVideo = async (payload: VideoFormPayload) => {
    if (!user) return;
    const isExistingCloud =
      !!payload.id && cloudVideos.some((v) => v.id === payload.id);
    const id = isExistingCloud && payload.id ? payload.id : slugifyId(payload.title);

    try {
      if (isExistingCloud) {
        await updateDoc(doc(db, 'videos', id), {
          title: payload.title,
          description: payload.description,
          genre: payload.genre,
          year: payload.year,
          language: payload.language,
          thumbnailUrl: payload.thumbnailUrl,
          aspectRatio: payload.aspectRatio,
          durationHours: payload.durationHours,
          durationMinutes: payload.durationMinutes,
          qualityOptions: payload.qualityOptions,
          allowDownload: payload.allowDownload,
          isFree: payload.isFree,
          price: payload.price,
          videoUrl: payload.videoUrl,
          featured: payload.featured,
          updatedAt: serverTimestamp(),
        });
        pushToast('Movie Updated', `${payload.title} saved.`, 'success');
      } else {
        await setDoc(doc(db, 'videos', id), {
          title: payload.title,
          description: payload.description,
          genre: payload.genre,
          year: payload.year,
          language: payload.language,
          thumbnailUrl: payload.thumbnailUrl,
          aspectRatio: payload.aspectRatio,
          durationHours: payload.durationHours,
          durationMinutes: payload.durationMinutes,
          qualityOptions: payload.qualityOptions,
          allowDownload: payload.allowDownload,
          isFree: payload.isFree,
          price: payload.price,
          videoUrl: payload.videoUrl,
          featured: payload.featured,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('Movie Published', `${payload.title} is now live in the catalog.`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `videos/${id}`);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      await deleteDoc(doc(db, 'videos', videoId));
      pushToast('Movie Deleted', 'Removed from the catalog.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `videos/${videoId}`);
    }
  };

  const handleToggleFeatured = async (video: VideoItem) => {
    if (video.isLocalPreview) {
      pushToast(
        'Publish First',
        'Click "Publish Starter Catalog" to save movies before pinning them to the Hero Banner.',
        'warning'
      );
      return;
    }
    try {
      await updateDoc(doc(db, 'videos', video.id), {
        featured: !video.featured,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `videos/${video.id}`);
    }
  };

  const handleToggleDownload = async (video: VideoItem) => {
    if (!isAdminVerified) {
      pushToast('Admin Only', 'Only the admin can change download permissions.', 'error');
      return;
    }
    if (video.isLocalPreview) {
      pushToast(
        'Publish First',
        'Click "Publish Starter Catalog" first so download permissions persist to Firestore.',
        'warning'
      );
      return;
    }
    const nextAllow = !video.allowDownload;
    try {
      await updateDoc(doc(db, 'videos', video.id), {
        allowDownload: nextAllow,
        updatedAt: serverTimestamp(),
      });
      pushToast(
        nextAllow ? 'Download Enabled' : 'Download Disabled',
        `${video.title} downloads turned ${nextAllow ? 'ON' : 'OFF'}.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `videos/${video.id}`);
    }
  };

  const handleBulkSetDownloads = async (allow: boolean) => {
    if (!isAdminVerified || cloudVideos.length === 0) return;
    try {
      const batch = writeBatch(db);
      cloudVideos.forEach((v) => {
        batch.update(doc(db, 'videos', v.id), {
          allowDownload: allow,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      pushToast(
        allow ? 'All Downloads Enabled' : 'All Downloads Disabled',
        `Updated download permission to ${allow ? 'ON' : 'OFF'} for ${cloudVideos.length} movies.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'videos');
    }
  };

  const handleReviewPurchase = async (
    purchase: PurchaseRecord,
    nextStatus: 'approved' | 'rejected'
  ) => {
    if (!user) return;
    try {
      const batch = writeBatch(db);
      const purchaseRef = doc(db, 'purchases', purchase.id);
      batch.update(purchaseRef, {
        status: nextStatus,
        reviewedBy: user.uid,
        updatedAt: serverTimestamp(),
      });

      if (nextStatus === 'approved' && purchase.status !== 'approved') {
        const statsRef = doc(db, 'stats', 'public');
        const statsSnap = await getDoc(statsRef);
        if (statsSnap.exists()) {
          batch.update(statsRef, {
            totalPurchases: increment(1),
            totalRevenue: increment(Number(purchase.amount) || 0),
            totalBuyers: increment(1),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(statsRef, {
            totalDownloads: 0,
            totalPurchases: 1,
            totalRevenue: Number(purchase.amount) || 0,
            totalBuyers: 1,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      await logActivity(
        user,
        nextStatus === 'approved' ? 'purchase_approved' : 'purchase_rejected',
        `${nextStatus === 'approved' ? 'Approved' : 'Rejected'} ${purchase.userName}'s payment for ${purchase.videoTitle}`,
        nextStatus
      );
      pushToast(
        nextStatus === 'approved' ? 'Payment Approved' : 'Payment Rejected',
        `${purchase.videoTitle} ${
          nextStatus === 'approved' ? 'is now unlocked for the buyer.' : 'has been marked rejected.'
        }`,
        nextStatus === 'approved' ? 'success' : 'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `purchases/${purchase.id}`);
    }
  };

  const handleSavePaymentSettings = async (settings: PaymentSettings) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'settings', 'payment'), {
        upiId: settings.upiId,
        merchantName: settings.merchantName,
        qrImageUrl: settings.qrImageUrl,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      pushToast('Payment Settings Saved', 'Checkout QR and UPI ID updated live.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/payment');
    }
  };

  const featuredPurchase = featuredVideo ? purchaseByVideoId.get(featuredVideo.id) : null;
  const featuredUnlocked = !!featuredVideo && (featuredVideo.isFree || featuredPurchase?.status === 'approved');

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0F19]/92 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single Brand Wordmark */}
          <button
            onClick={() => setView('home')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-display"
          >
            <img
              src="/icon.svg"
              alt="Movie Star logo"
              className="w-7 h-7 rounded-md shrink-0"
              referrerPolicy="no-referrer"
            />
            <span>Movie Star</span>
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'catalog', label: 'Movies' },
                { id: 'library', label: 'My Library' },
                {
                  id: 'admin',
                  label: pendingBadgeCount > 0 ? `Admin (${pendingBadgeCount})` : 'Admin',
                },
              ] as { id: AppView; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === item.id
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Account Action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                onClick={handleSignOut}
                title={`Signed in as ${user.email}`}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs sm:text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[120px] truncate">
                  {user.displayName || user.email?.split('@')[0]}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                onClick={handleSignIn}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Admin-Only PWA Install Banner (never rendered for normal users or once installed) */}
      <PWAInstallBanner
        isAdminVerified={isAdminVerified}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstall={install}
        onMarkManualInstall={markManualInstall}
      />

      {/* Live Public Counter Bar (visible to Users & Admin) */}
      <div className="bg-[#0F1523] border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-4 overflow-x-auto text-xs">
          <div className="flex items-center gap-5 sm:gap-8 whitespace-nowrap">
            <div className="flex items-center gap-2 text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="font-mono-num font-semibold text-white">
                {activePresenceCount}
              </span>
              <span className="text-slate-400">Watching Now</span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-300">
              <span className="font-mono-num font-semibold text-white">
                {publicStats.totalDownloads}
              </span>
              <span className="text-slate-400">App &amp; Video Downloads</span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-300">
              <span className="font-mono-num font-semibold text-white">
                {publicStats.totalPurchases}
              </span>
              <span className="text-slate-400">Movies Bought</span>
            </div>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-1.5 text-amber-400 font-medium whitespace-nowrap shrink-0">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline</span>
            </div>
          )}

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <ShareAppButton variant="compact" onNotify={pushToast} />
          </div>
        </div>
      </div>

      {quotaWarning && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-xs text-amber-200">
          Daily database free-tier quota reached. Limits reset at midnight Pacific time.
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-12">
        {view === 'admin' ? (
          <AdminPanel
            isSignedIn={!!user}
            isAdminUser={isAdminVerified}
            userEmail={user?.email || null}
            videos={displayVideos}
            hasCloudVideos={cloudVideos.length > 0}
            purchases={allPurchases}
            activityLogs={activityLogs}
            userProfiles={userProfiles}
            paymentSettings={paymentSettings}
            publicStats={publicStats}
            activeUsersCount={activePresenceCount}
            adminSecurity={adminSecurity}
            adminSecurityLoaded={adminSecurityLoaded}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((v) => !v)}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSavePasscode={handleSavePasscode}
            onSeedStarterCatalog={handleSeedStarterCatalog}
            onSaveVideo={handleSaveVideo}
            onDeleteVideo={handleDeleteVideo}
            onToggleFeatured={handleToggleFeatured}
            onToggleDownload={handleToggleDownload}
            onBulkSetDownloads={handleBulkSetDownloads}
            onReviewPurchase={handleReviewPurchase}
            onSavePaymentSettings={handleSavePaymentSettings}
            onNotify={pushToast}
            isInstallable={isInstallable}
            isAppInstalled={isInstalled}
            onInstallApp={install}
          />
        ) : view === 'library' ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">My Library</h1>
              <p className="text-sm text-slate-400 mt-1">
                Your purchased and pending Movie Star titles unlock here automatically.
              </p>
            </div>

            {!user ? (
              <div className="bg-[#131A2B] border border-white/[0.08] rounded-2xl p-10 text-center space-y-4">
                <Bookmark className="w-10 h-10 text-slate-500 mx-auto" />
                <h2 className="text-lg font-semibold text-white">Sign in to view your Library</h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Keep your unlocked movies synced across your phone and desktop browser.
                </p>
                <button
                  onClick={handleSignIn}
                  className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
                >
                  Sign In with Google
                </button>
              </div>
            ) : unlockedLibraryVideos.length === 0 ? (
              <div className="bg-[#131A2B] border border-white/[0.08] rounded-2xl p-10 text-center space-y-4">
                <Film className="w-10 h-10 text-slate-500 mx-auto" />
                <h2 className="text-lg font-semibold text-white">No movies unlocked yet</h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Browse the catalog and buy any title using instant UPI QR checkout to watch in Full HD.
                </p>
                <button
                  onClick={() => setView('catalog')}
                  className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
                >
                  Browse Movies
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {unlockedLibraryVideos.map((v) => (
                  <MovieCard
                    key={v.id}
                    video={v}
                    purchaseStatus={purchaseByVideoId.get(v.id)?.status}
                    downloadState={downloadStates[v.id]}
                    onSelect={handleOpenVideo}
                    onDownload={handleVideoDownload}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Featured Hero Banner (Home View Only) */}
            {view === 'home' && featuredVideo && (
              <section className="relative w-full min-h-[460px] sm:min-h-[540px] flex items-end overflow-hidden border-b border-white/[0.06]">
                <img
                  src={featuredVideo.thumbnailUrl}
                  alt={featuredVideo.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19] via-[#0B0F19]/60 to-[#0B0F19]/25" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F19]/95 via-[#0B0F19]/50 to-transparent" />

                <div className="relative max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
                  <div className="max-w-xl space-y-4">
                    <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>Featured Premiere</span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span className="text-slate-300">{highestQualityBadge(featuredVideo.qualityOptions)}</span>
                    </div>

                    <h1 className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.08] text-balance">
                      {featuredVideo.title}
                    </h1>

                    <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-300">
                      <span>{featuredVideo.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatDuration(featuredVideo.durationHours, featuredVideo.durationMinutes)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{featuredVideo.year}</span>
                      <span aria-hidden="true">·</span>
                      <span>{featuredVideo.language}</span>
                    </div>

                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-prose">
                      {featuredVideo.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {featuredUnlocked ? (
                        <button
                          onClick={() => handleStartWatch(featuredVideo)}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors min-h-[46px]"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>{featuredVideo.isFree ? 'Watch Free Now' : 'Watch Now'}</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStartBuy(featuredVideo)}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0F19] text-sm font-bold transition-colors min-h-[46px]"
                        >
                          <Lock className="w-4 h-4" />
                          <span>Buy &amp; Watch Now · {formatINR(featuredVideo.price)}</span>
                        </button>
                      )}
                      <button
                        onClick={() => handleOpenVideo(featuredVideo)}
                        className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors min-h-[46px]"
                      >
                        More Details
                      </button>

                      <ShareAppButton variant="hero" onNotify={pushToast} />

                      {isAdminVerified && !isInstalled && isInstallable && (
                        <button
                          type="button"
                          onClick={() => {
                            install().catch(() => {});
                          }}
                          className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-sm font-medium transition-colors min-h-[46px] whitespace-nowrap"
                        >
                          <Download className="w-4 h-4" />
                          <span>Install App</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Catalog Toolbar & Grid */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'all', label: 'All Titles' },
                      { id: 'free', label: 'Free' },
                      { id: 'paid', label: 'Premium' },
                      { id: '16:9', label: 'Widescreen 16:9' },
                      { id: '9:16', label: 'Vertical 9:16' },
                    ] as { id: CatalogFilter; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setFilter(item.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                        filter === item.id
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#131A2B] text-slate-300 hover:text-white border border-white/[0.08]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, genre, language..."
                    className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#131A2B] border border-white/10 focus:border-blue-500 text-sm text-white placeholder:text-slate-500 outline-none"
                  />
                </div>
              </div>

              {!videosLoaded ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-xl overflow-hidden bg-[#131A2B] border border-white/[0.06] animate-pulse"
                    >
                      <div className="aspect-video bg-slate-800/60" />
                      <div className="p-3.5 space-y-2">
                        <div className="h-4 bg-slate-800 rounded w-2/3" />
                        <div className="h-3 bg-slate-800/70 rounded w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredVideos.length === 0 ? (
                <div className="text-center py-16 bg-[#131A2B] border border-white/[0.06] rounded-2xl">
                  <p className="text-slate-300 font-medium">No movies match your filter.</p>
                  <button
                    onClick={() => {
                      setFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-3 text-sm text-blue-400 hover:text-blue-300 font-medium"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <>
                  {landscapeVideos.length > 0 && (
                    <section className="space-y-4">
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                          Widescreen Cinema
                        </h2>
                        <span className="text-xs text-slate-400 font-mono-num">
                          16:9 · {landscapeVideos.length} titles
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {landscapeVideos.map((video) => (
                          <MovieCard
                            key={video.id}
                            video={video}
                            purchaseStatus={purchaseByVideoId.get(video.id)?.status}
                            downloadState={downloadStates[video.id]}
                            onSelect={handleOpenVideo}
                            onDownload={handleVideoDownload}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {verticalVideos.length > 0 && (
                    <section className="space-y-4">
                      <div className="flex items-baseline justify-between gap-4">
                        <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                          Vertical Originals
                        </h2>
                        <span className="text-xs text-slate-400 font-mono-num">
                          9:16 · {verticalVideos.length} titles
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                        {verticalVideos.map((video) => (
                          <MovieCard
                            key={video.id}
                            video={video}
                            purchaseStatus={purchaseByVideoId.get(video.id)?.status}
                            downloadState={downloadStates[video.id]}
                            onSelect={handleOpenVideo}
                            onDownload={handleVideoDownload}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="hidden md:block border-t border-white/[0.06] bg-[#0B0F19]">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-6 flex items-center justify-between text-xs text-slate-500">
          <span>© {new Date().getFullYear()} Movie Star. All rights reserved.</span>
          <div className="flex items-center gap-6">
            <button onClick={() => setView('catalog')} className="hover:text-slate-300 transition-colors">
              Catalog
            </button>
            <button onClick={() => setView('library')} className="hover:text-slate-300 transition-colors">
              My Library
            </button>
            <button onClick={() => setView('admin')} className="hover:text-slate-300 transition-colors">
              Admin Panel
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (4 touch-friendly tabs) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B0F19]/95 backdrop-blur-md border-t border-white/10 pb-safe">
        <div className="grid grid-cols-4 h-16 items-center">
          {(
            [
              { id: 'home', label: 'Home', Icon: Home },
              { id: 'catalog', label: 'Movies', Icon: Film },
              { id: 'library', label: 'Library', Icon: Bookmark },
              { id: 'admin', label: 'Admin', Icon: Shield },
            ] as { id: AppView; label: string; Icon: React.ElementType }[]
          ).map(({ id, label, Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                onClick={() => setView(id)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-1 transition-colors relative ${
                  active ? 'text-blue-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium">{label}</span>
                {id === 'admin' && pendingBadgeCount > 0 && (
                  <span className="absolute top-1.5 right-6 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[#0B0F19] text-[10px] font-bold flex items-center justify-center font-mono-num">
                    {pendingBadgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {selectedVideo && (
        <MovieDetailModal
          video={selectedVideo}
          purchase={purchaseByVideoId.get(selectedVideo.id)}
          downloadState={downloadStates[selectedVideo.id]}
          onClose={() => setSelectedVideo(null)}
          onWatch={handleStartWatch}
          onBuy={handleStartBuy}
          onDownload={handleVideoDownload}
        />
      )}

      {paymentVideo && (
        <PaymentModal
          video={paymentVideo}
          paymentSettings={paymentSettings}
          existingPurchase={purchaseByVideoId.get(paymentVideo.id)}
          isSignedIn={!!user}
          isLocalPreviewCatalog={!!paymentVideo.isLocalPreview}
          onSignIn={handleSignIn}
          onSubmitUtr={handleSubmitUtr}
          onClose={() => setPaymentVideo(null)}
          onWatchNow={handleStartWatch}
        />
      )}

      {playingVideo && (
        <VideoPlayerModal
          video={playingVideo}
          downloadState={downloadStates[playingVideo.id]}
          onClose={() => setPlayingVideo(null)}
          onDownload={handleVideoDownload}
        />
      )}

      {/* Toast Notification Stack */}
      {toasts.length > 0 && (
        <div className="fixed top-20 right-4 z-50 w-full max-w-sm space-y-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-2xl backdrop-blur-md flex items-start justify-between gap-3 ${
                t.tone === 'success'
                  ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                  : t.tone === 'warning'
                  ? 'bg-amber-950/95 border-amber-500/40 text-amber-100'
                  : t.tone === 'error'
                  ? 'bg-red-950/95 border-red-500/40 text-red-100'
                  : 'bg-[#131A2B]/95 border-white/15 text-slate-100'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{t.title}</p>
                  <p className="text-xs opacity-85 mt-0.5 break-words">{t.message}</p>
                </div>
              </div>
              <button
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="p-1 rounded hover:bg-white/10 shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MovieStarApp />
      <Analytics />
    </ErrorBoundary>
  );
}
