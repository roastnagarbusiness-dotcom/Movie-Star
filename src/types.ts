export type AspectRatio = '16:9' | '9:16';
export type QualityOption = '1080p' | '720p' | '480p';
export type PurchaseStatus = 'pending' | 'approved' | 'rejected';
export type ActivityEventType =
  | 'login'
  | 'app_install'
  | 'purchase_submitted'
  | 'purchase_approved'
  | 'purchase_rejected'
  | 'video_download';
export type AppView = 'home' | 'catalog' | 'library' | 'admin';

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  genre: string;
  year: number;
  language: string;
  thumbnailUrl: string;
  aspectRatio: AspectRatio;
  durationHours: number;
  durationMinutes: number;
  qualityOptions: QualityOption[];
  allowDownload: boolean;
  isFree: boolean;
  price: number;
  videoUrl: string;
  featured: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isLocalPreview?: boolean;
}

export interface PaymentSettings {
  upiId: string;
  merchantName: string;
  qrImageUrl: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AdminSecurity {
  salt: string;
  passcodeHash: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface PublicStats {
  totalDownloads: number;
  totalPurchases: number;
  totalRevenue: number;
  totalBuyers: number;
  updatedAt?: unknown;
}

export interface PurchaseRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  videoId: string;
  videoTitle: string;
  amount: number;
  utrNumber: string;
  status: PurchaseStatus;
  city: string;
  region: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  reviewedBy: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  city: string;
  region: string;
  appInstalled: boolean;
  installedAt: string;
  lastLoginAt?: unknown;
  createdAt?: unknown;
}

export interface ActivityLogItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  eventType: ActivityEventType;
  city: string;
  region: string;
  timezone: string;
  purchaseStatus: 'none' | PurchaseStatus;
  details: string;
  createdAt?: unknown;
}

export interface PresenceSession {
  id: string;
  uid: string;
  watchingTitle: string;
  lastSeen?: unknown;
}

export interface ToastNotification {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  createdAt: number;
}
