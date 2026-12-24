import React, { useState } from 'react';
import { Film, Play, Lock, CheckCircle2 } from 'lucide-react';
import type { PurchaseStatus, VideoItem } from '../types';
import { formatDuration, formatINR, highestQualityBadge } from '../lib/helpers';

interface MovieCardProps {
  video: VideoItem;
  purchaseStatus?: PurchaseStatus | null;
  onSelect: (video: VideoItem) => void;
}

export const MovieCard: React.FC<MovieCardProps> = ({ video, purchaseStatus, onSelect }) => {
  const [imgError, setImgError] = useState(false);
  const isUnlocked = video.isFree || purchaseStatus === 'approved';
  const isPending = !video.isFree && purchaseStatus === 'pending';
  const aspectClass = video.aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video';

  return (
    <button
      type="button"
      onClick={() => onSelect(video)}
      className="group text-left w-full focus-visible:outline-2 focus-visible:outline-blue-500 rounded-xl overflow-hidden bg-[#131A2B] border border-white/[0.06] hover:border-white/20 transition-all duration-200 flex flex-col"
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
      <div className="p-3.5 space-y-1 flex-1 flex flex-col justify-between">
        <h3 className="text-[15px] font-semibold text-white group-hover:text-blue-400 transition-colors line-clamp-1">
          {video.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-normal flex-wrap">
          <span className="font-mono-num">{formatDuration(video.durationHours, video.durationMinutes)}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{video.genre}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">{video.aspectRatio}</span>
        </div>
      </div>
    </button>
  );
};
