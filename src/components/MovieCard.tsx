import React, { useState } from 'react';
import { Film, Play, Lock, CheckCircle2, Download, Loader2, Check } from 'lucide-react';
import type { PurchaseStatus, VideoItem } from '../types';
import { formatDuration, formatINR, highestQualityBadge } from '../lib/helpers';
import type { DownloadProgress } from '../lib/downloadVideo';

interface MovieCardProps {
  video: VideoItem;
  purchaseStatus?: PurchaseStatus | null;
  downloadState?: DownloadProgress | null;
  onSelect: (video: VideoItem) => void;
  onDownload: (video: VideoItem) => void;
}

export const MovieCard: React.FC<MovieCardProps> = ({
  video,
  purchaseStatus,
  downloadState,
  onSelect,
  onDownload,
}) => {
  const [imgError, setImgError] = useState(false);
  const isUnlocked = video.isFree || purchaseStatus === 'approved';
  const isPending = !video.isFree && purchaseStatus === 'pending';
  const canDownload = video.allowDownload && isUnlocked;
  const isDownloading = downloadState?.status === 'downloading';
  const isDownloaded = downloadState?.status === 'success';
  const aspectClass = video.aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video';

  const handleDownloadClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!video.allowDownload) return;
    if (!isUnlocked) {
      onSelect(video);
      return;
    }
    if (isDownloading) return;
    onDownload(video);
  };

  return (
    <article className="group w-full rounded-xl overflow-hidden bg-[#131A2B] border border-white/[0.06] hover:border-white/20 transition-all duration-200 flex flex-col">
      <button
        type="button"
        onClick={() => onSelect(video)}
        className="text-left w-full focus-visible:outline-2 focus-visible:outline-blue-500 flex flex-col flex-1"
      >
        <div className={`relative w-full ${aspectClass} overflow-hidden bg-[#0F172A]`}>
          {!imgError && video.thumbnailUrl ? (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950 flex flex-col items-center justify-center p-4 text-center">
              <Film className="w-8 h-8 text-slate-500 mb-2" />
              <span className="text-xs font-medium text-slate-400 line-clamp-2">{video.title}</span>
            </div>
          )}

          {/* Measured contrast scrim for crisp readability */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/90 via-[#0B0F19]/15 to-transparent pointer-events-none" />

          {/* Subtle play affordance on hover */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <div className="w-12 h-12 rounded-full bg-blue-600/90 text-white flex items-center justify-center shadow-lg">
              {isUnlocked ? (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
          </div>

          {/* Bottom inline price / quality strip over scrim */}
          <div className="absolute bottom-0 inset-x-0 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-200 truncate">
              {highestQualityBadge(video.qualityOptions)}
            </span>
            {video.isFree ? (
              <span className="font-semibold text-emerald-400 whitespace-nowrap shrink-0">Free</span>
            ) : purchaseStatus === 'approved' ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Unlocked
              </span>
            ) : isPending ? (
              <span className="font-semibold text-amber-400 whitespace-nowrap shrink-0">Pending</span>
            ) : (
              <span className="font-mono-num font-semibold text-amber-300 whitespace-nowrap shrink-0">
                {formatINR(video.price)}
              </span>
            )}
          </div>
        </div>

        {/* Clean unboxed typographic metadata */}
        <div className="p-3.5 pb-2 space-y-1 flex-1 flex flex-col justify-between">
          <h3 className="text-[15px] font-semibold text-white group-hover:text-blue-400 transition-colors line-clamp-1">
            {video.title}
          </h3>
          <div className="flex items-center gap-1.5 text-xs text-slate-400 font-normal flex-wrap">
            <span className="font-mono-num">
              {formatDuration(video.durationHours, video.durationMinutes)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{video.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{video.aspectRatio}</span>
          </div>
        </div>
      </button>

      {/* Card Download Control + Live Progress */}
      <div className="px-3.5 pb-3.5 pt-1.5 space-y-1.5">
        <button
          type="button"
          onClick={handleDownloadClick}
          disabled={!video.allowDownload || isDownloading}
          title={
            !video.allowDownload
              ? 'Downloads are turned off by admin'
              : !isUnlocked
              ? 'Purchase to unlock download'
              : `Download ${video.title}`
          }
          className={`w-full py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors min-h-[36px] ${
            !video.allowDownload
              ? 'bg-white/[0.03] border border-white/[0.06] text-slate-500 cursor-not-allowed'
              : isDownloaded
              ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
              : isDownloading
              ? 'bg-blue-600/20 border border-blue-500/40 text-blue-200 cursor-wait'
              : canDownload
              ? 'bg-white/[0.06] hover:bg-blue-600 border border-white/10 hover:border-blue-500 text-slate-100 hover:text-white'
              : 'bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200'
          }`}
        >
          {isDownloading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="font-mono-num truncate">
                {downloadState?.percent !== null && downloadState?.percent !== undefined
                  ? `Downloading ${downloadState.percent}%`
                  : downloadState?.message || 'Downloading...'}
              </span>
            </>
          ) : isDownloaded ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Downloaded</span>
            </>
          ) : !video.allowDownload ? (
            <>
              <Download className="w-3.5 h-3.5 shrink-0 opacity-50" />
              <span className="truncate">Download Off</span>
            </>
          ) : canDownload ? (
            <>
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Download</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Unlock to Download</span>
            </>
          )}
        </button>

        {isDownloading && (
          <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full bg-blue-500 transition-all duration-150 ${
                downloadState?.percent === null ? 'w-2/3 animate-pulse' : ''
              }`}
              style={
                downloadState?.percent !== null && downloadState?.percent !== undefined
                  ? { width: `${Math.max(4, downloadState.percent)}%` }
                  : undefined
              }
            />
          </div>
        )}

        {downloadState?.status === 'error' && (
          <p className="text-[11px] text-red-400 truncate">{downloadState.message}</p>
        )}
      </div>
    </article>
  );
};
