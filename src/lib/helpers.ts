import type { QualityOption } from '../types';

export const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const UTR_REGEX = /^[0-9]{12}$/;
export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/;
export const HEX_64_REGEX = /^[a-f0-9]{64}$/;

export function formatDuration(hours: number, minutes: number): string {
  const h = Math.max(0, Math.floor(hours));
  const m = Math.max(0, Math.floor(minutes));
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function qualityLabel(quality: QualityOption): string {
  if (quality === '1080p') return '1080p Full HD';
  if (quality === '720p') return '720p HD';
  return '480p SD';
}

export function highestQualityBadge(qualities: QualityOption[]): string {
  if (qualities.includes('1080p')) return '1080p Full HD';
  if (qualities.includes('720p')) return '720p HD';
  return '480p SD';
}

export function buildUpiUri(params: {
  upiId: string;
  merchantName: string;
  amount: number;
  note: string;
  appScheme?: 'generic' | 'phonepe' | 'gpay' | 'paytm';
}): string {
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.merchantName.trim() || 'Movie Star',
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: params.note.slice(0, 50),
  }).toString();

  switch (params.appScheme) {
    case 'phonepe':
      return `phonepe://pay?${query}`;
    case 'gpay':
      return `tez://upi/pay?${query}`;
    case 'paytm':
      return `paytmmp://pay?${query}`;
    default:
      return `upi://pay?${query}`;
  }
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybeTs = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return 0;
}

export function formatTimestamp(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'Just now';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

export function isSameLocalDay(ts: unknown): boolean {
  const ms = toMillis(ts);
  if (!ms) return false;
  const d = new Date(ms);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function generateSessionId(prefix = 'sess'): string {
  const rand = new Uint8Array(8);
  crypto.getRandomValues(rand);
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPasscode(salt: string, passcode: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${passcode}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality: number,
  maxBytes: number
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode selected image file.'));
      image.src = objectUrl;
    });

    const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    let q = quality;
    let dataUrl = canvas.toDataURL('image/webp', q);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }

    while (dataUrl.length > maxBytes && q > 0.35) {
      q -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }

    if (dataUrl.length > maxBytes) {
      throw new Error('Image is still too large after compression. Please pick a smaller image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

let cachedGeo: { city: string; region: string; timezone: string } | null = null;

export async function detectApproxLocation(): Promise<{
  city: string;
  region: string;
  timezone: string;
}> {
  if (cachedGeo) return cachedGeo;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  const tzParts = timezone.split('/');
  const fallbackCity = tzParts.length > 1 ? tzParts[tzParts.length - 1].replace(/_/g, ' ') : 'Local';
  const fallbackRegion = tzParts[0] || 'Unknown';

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://ipapi.co/json/', { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { city?: string; region?: string; country_name?: string };
      cachedGeo = {
        city: (data.city || fallbackCity).slice(0, 80),
        region: ([data.region, data.country_name].filter(Boolean).join(', ') || fallbackRegion).slice(0, 80),
        timezone: timezone.slice(0, 64),
      };
      return cachedGeo;
    }
  } catch {
    // Graceful fallback to timezone-derived location
  }

  cachedGeo = {
    city: fallbackCity.slice(0, 80),
    region: fallbackRegion.slice(0, 80),
    timezone: timezone.slice(0, 64),
  };
  return cachedGeo;
}

export function playAlertChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.3);
    });
    window.setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

export function slugifyId(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${base || 'movie'}_${rand}`;
}
