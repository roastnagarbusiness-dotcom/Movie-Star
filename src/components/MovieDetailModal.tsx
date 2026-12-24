import React, { useState } from 'react';
import { Play, Lock, CheckCircle2, Clock, Film, Download, X, AlertCircle, Loader2, Check } from 'lucide-react';
import type { PurchaseRecord, VideoItem } from '../types';
import { formatDuration, formatINR, qualityLabel } from '../lib/helpers';
import type { DownloadProgress } from '../lib/downloadVideo';

interface MovieDetailModalProps {
  video: VideoItem;
  purchase?: PurchaseRecord | null;
  downloadState?: DownloadProgress | null;
  onClose: () => void;
  onWatch: (video: VideoItem) => void;
  onBuy: (video: VideoItem) => void;
  onDownload: (video: VideoItem) => void;
}

export const MovieDetailModal: React.FC<MovieDetailModalProps> = ({
  video,
  purchase,
  downloadState,
  onClose,
  onWatch,
  onBuy,
  onDownload,
}) => {
  const [imgError, setImgError] = useState(false);
  const isUnlocked = video.isFree || purchase?.status === 'approved';
  const isPending = !video.isFree && purchase?.status === 'pending';
  const isRejected = !video.isFree && purchase?.status === 'rejected';
  const isDownloading = downloadState?.status === 'downloading';
  const isDownloaded = downloadState?.status === 'success';

  return (
    <div
      className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl bg-[#131A2B] border border-white/10 rounded-2xl overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close movie details"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-[#0B0F19]/80 hover:bg-[#0B0F19] text-white flex items-center justify-center border border-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Artwork Column */}
          <div
            className={`${
              video.aspectRatio === '9:16' ? 'md:col-span-5' : 'md:col-span-7'
            } relative bg-[#0B0F19] flex items-center justify-center overflow-hidden`}
          >
            {!imgError && video.thumbnailUrl ? (
              <img
                src={video.thumbnailUrl}
                alt={video.title}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className={`w-full h-full object-cover ${
                  video.aspectRatio === '9:16' ? 'max-h-[520px]' : 'min-h-[260px] md:min-h-[380px]'
                }`}
              />
            ) : (
              <div className="w-full min-h-[280px] flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-blue-950 p-6">
                <Film className="w-12 h-12 text-slate-500 mb-3" />
                <span className="text-sm text-slate-300">{video.title}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#131A2B]/80 via-transparent to-transparent md:hidden pointer-events-none" />
          </div>

          {/* Info Column */}
          <div
            className={`${
              video.aspectRatio === '9:16' ? 'md:col-span-7' : 'md:col-span-5'
            } p-6 sm:p-8 flex flex-col justify-between gap-6`}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{video.genre}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{video.year}</span>
                <span aria-hidden="true">·</span>
                <span>{video.language}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                {video.title}
              </h2>

              <p className="text-sm text-slate-300 leading-relaxed">{video.description}</p>

              <div className="pt-2 border-t border-white/10 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-500" />
                    Duration
                  </span>
                  <span className="font-mono-num text-white font-medium">
                    {formatDuration(video.durationHours, video.durationMinutes)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400">Quality Options</span>
                  <span className="text-white font-medium text-right">
                    {video.qualityOptions.map(qualityLabel).join(' · ')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Download className="w-4 h-4 text-slate-500" />
                    Offline Download
                  </span>
                  <span className={video.allowDownload ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                    {video.allowDownload ? 'Allowed' : 'Streaming only'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-400">Format</span>
                  <span className="font-mono-num text-slate-200">
                    {video.aspectRatio === '9:16' ? '9:16 Vertical' : '16:9 Widescreen'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              {isPending && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    Payment verification pending
                  </p>
                  <p className="text-amber-200/80">
                    UTR <span className="font-mono-num text-white">{purchase?.utrNumber}</span> is waiting for admin approval. It unlocks automatically here once approved.
                  </p>
                </div>
              )}

              {isRejected && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3.5 text-xs text-red-200 space-y-1">
                  <p className="font-semibold">Previous payment was not verified</p>
                  <p className="text-red-200/80">
                    Please verify your 12-digit UTR number and resubmit payment below.
                  </p>
                </div>
              )}

              {isUnlocked ? (
                <div className="space-y-2.5">
                  <button
                    onClick={() => onWatch(video)}
                    className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors min-h-[48px]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{video.isFree ? 'Watch Free Now' : 'Watch Now'}</span>
                  </button>

                  {video.allowDownload ? (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => onDownload(video)}
                        disabled={isDownloading}
                        className={`w-full py-3 px-6 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors min-h-[44px] border ${
                          isDownloaded
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                            : isDownloading
                            ? 'bg-blue-600/20 border-blue-500/40 text-blue-200 cursor-wait'
                            : 'bg-white/5 hover:bg-white/10 border-white/15 text-white'
                        }`}
                      >
                        {isDownloading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span className="font-mono-num">
                              {downloadState?.percent !== null && downloadState?.percent !== undefined
                                ? `Downloading ${downloadState.percent}%`
                                : downloadState?.message || 'Downloading...'}
                            </span>
                          </>
                        ) : isDownloaded ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Downloaded</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>Download Movie</span>
                          </>
                        )}
                      </button>

                      {isDownloading && (
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-blue-500 transition-all duration-150"
                            style={{ width: `${Math.max(4, downloadState?.percent ?? 65)}%` }}
                          />
                        </div>
                      )}
                      {downloadState?.status === 'success' && (
                        <p className="text-xs text-emerald-400 text-center">{downloadState.message}</p>
                      )}
                      {downloadState?.status === 'error' && (
                        <p className="text-xs text-red-400 text-center">{downloadState.message}</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 text-center">
                      Downloads are currently turned off by admin.
                    </p>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => onBuy(video)}
                  className="w-full py-3.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0F19] font-bold text-sm flex items-center justify-center gap-2 transition-colors min-h-[48px]"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {isPending
                      ? 'View Payment Status'
                      : isRejected
                      ? `Resubmit UTR · ${formatINR(video.price)}`
                      : `Buy & Watch Now · ${formatINR(video.price)}`}
                  </span>
                </button>
              )}

              {!video.isFree && purchase?.status === 'approved' && (
                <p className="text-xs text-emerald-400 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Payment verified — unlocked in your Library
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
