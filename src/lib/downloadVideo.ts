import type { VideoItem } from '../types';

export interface DownloadProgress {
  status: 'idle' | 'downloading' | 'success' | 'error';
  percent: number | null; // 0-100 when Content-Length is available, null when indeterminate
  message: string;
}

function sanitizeFilename(title: string, suffix?: string): string {
  const base = title.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'movie';
  return suffix ? `${base}_${suffix}.mp4` : `${base}.mp4`;
}

function triggerAnchorDownload(href: string, filename: string, newTab = false): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  if (newTab) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Downloads the actual movie video URL with live progress reporting.
 * Uses ReadableStream when CORS allows reading bytes; falls back cleanly
 * to the native browser download on the real video URL if CORS blocks fetch.
 */
export async function downloadMovieFile(
  video: VideoItem,
  qualityLabel: string | undefined,
  onProgress: (state: DownloadProgress) => void
): Promise<boolean> {
  const url = video.videoUrl?.trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    onProgress({
      status: 'error',
      percent: 0,
      message: 'Invalid video URL configured for this movie.',
    });
    return false;
  }

  const filename = sanitizeFilename(video.title, qualityLabel);
  onProgress({ status: 'downloading', percent: 0, message: 'Starting download...' });

  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const totalHeader = response.headers.get('content-length');
    const totalBytes = totalHeader ? parseInt(totalHeader, 10) : 0;

    if (!response.body) {
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(blobUrl, filename);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      onProgress({
        status: 'success',
        percent: 100,
        message: `${video.title} downloaded successfully.`,
      });
      return true;
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        receivedBytes += value.length;
        if (totalBytes > 0) {
          const pct = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
          onProgress({
            status: 'downloading',
            percent: pct,
            message: `Downloading ${pct}%...`,
          });
        } else {
          const mb = (receivedBytes / (1024 * 1024)).toFixed(1);
          onProgress({
            status: 'downloading',
            percent: null,
            message: `Downloading ${mb} MB...`,
          });
        }
      }
    }

    const contentType = response.headers.get('content-type') || 'video/mp4';
    const blob = new Blob(chunks as BlobPart[], { type: contentType });
    const blobUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(blobUrl, filename);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);

    onProgress({
      status: 'success',
      percent: 100,
      message: `${video.title} downloaded successfully.`,
    });
    return true;
  } catch {
    // CORS or streaming header restriction — trigger native download using the actual video URL
    try {
      triggerAnchorDownload(url, filename, true);
      onProgress({
        status: 'success',
        percent: 100,
        message: `Download opened for ${video.title}.`,
      });
      return true;
    } catch {
      onProgress({
        status: 'error',
        percent: 0,
        message: 'Could not start download. Please check your connection.',
      });
      return false;
    }
  }
}
