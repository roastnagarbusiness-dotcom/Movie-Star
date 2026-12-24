import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Download,
  X,
  RotateCcw,
  RotateCw,
  Settings2,
  AlertCircle,
} from 'lucide-react';
import type { QualityOption, VideoItem } from '../types';
import { formatDuration, qualityLabel } from '../lib/helpers';
import type { DownloadProgress } from '../lib/downloadVideo';

interface VideoPlayerModalProps {
  video: VideoItem;
  downloadState?: DownloadProgress | null;
  onClose: () => void;
  onDownload: (video: VideoItem, quality?: QualityOption) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  video,
  downloadState,
  onClose,
  onDownload,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [selectedQuality, setSelectedQuality] = useState<QualityOption>(
    video.qualityOptions[0] || '1080p'
  );
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === ' ' && videoRef.current) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const seekBy = (delta: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    if (!el) return;
    const val = Number(e.target.value);
    el.currentTime = val;
    setCurrentTime(val);
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    const v = Number(e.target.value);
    setVolume(v);
    if (el) {
      el.volume = v;
      el.muted = v === 0;
      setIsMuted(v === 0);
    }
  };

  const handleQualityChange = (q: QualityOption) => {
    setSelectedQuality(q);
    setShowQualityMenu(false);
  };

  const cycleSpeed = () => {
    const speeds = [1, 1.25, 1.5, 2, 0.75];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleDownloadClick = () => {
    if (!video.allowDownload || downloadState?.status === 'downloading') return;
    onDownload(video, selectedQuality);
  };

  const isDownloading = downloadState?.status === 'downloading';
  const isDownloaded = downloadState?.status === 'success';

  const qualityFilterClass =
    selectedQuality === '480p'
      ? 'contrast-[0.96] brightness-[0.98]'
      : selectedQuality === '720p'
      ? ''
      : 'contrast-[1.03] saturate-[1.04]';

  return (
    <div className="fixed inset-0 z-50 bg-[#05080F]/95 backdrop-blur-md flex flex-col">
      {/* Top Player Bar */}
      <div className="px-4 sm:px-6 py-3 flex items-center justify-between gap-4 border-b border-white/10 bg-[#0B0F19]">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-white truncate">{video.title}</h2>
          <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
            <span>{formatDuration(video.durationHours, video.durationMinutes)}</span>
            <span aria-hidden="true">·</span>
            <span>{qualityLabel(selectedQuality)}</span>
            <span aria-hidden="true">·</span>
            <span>{video.language}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {video.allowDownload && (
            <button
              onClick={handleDownloadClick}
              disabled={isDownloading}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isDownloaded
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-blue-600 hover:bg-blue-500 disabled:opacity-70'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>
                {isDownloading
                  ? downloadState?.percent !== null && downloadState?.percent !== undefined
                    ? `${downloadState.percent}%`
                    : 'Downloading...'
                  : isDownloaded
                  ? 'Downloaded'
                  : 'Download Video'}
              </span>
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close video player"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {downloadState && downloadState.status !== 'idle' && (
        <div
          className={`px-4 py-2 text-center text-xs font-medium border-b ${
            downloadState.status === 'success'
              ? 'bg-emerald-600/20 border-emerald-500/30 text-emerald-300'
              : downloadState.status === 'error'
              ? 'bg-red-600/20 border-red-500/30 text-red-300'
              : 'bg-blue-600/15 border-blue-500/30 text-blue-200'
          }`}
        >
          {downloadState.message}
          {isDownloading && (
            <div className="max-w-sm mx-auto h-1 mt-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-blue-400 transition-all duration-150"
                style={{ width: `${downloadState.percent ?? 65}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Video Stage */}
      <div ref={containerRef} className="flex-1 flex flex-col justify-center bg-black relative overflow-hidden">
        {videoError ? (
          <div className="max-w-md mx-auto text-center p-6 space-y-4">
            <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="text-lg font-semibold text-white">Stream could not load</h3>
            <p className="text-sm text-slate-400">{videoError}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => {
                  setVideoError(null);
                  videoRef.current?.load();
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
              >
                Retry Stream
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-sm font-medium"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={video.videoUrl}
            poster={video.thumbnailUrl}
            autoPlay
            playsInline
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onError={() =>
              setVideoError(
                'Check your internet connection or ask the admin to verify the video stream URL.'
              )
            }
            className={`w-full h-full max-h-[calc(100vh-145px)] object-contain cursor-pointer transition-all ${qualityFilterClass}`}
          />
        )}

        {/* Custom Control Deck */}
        <div className="bg-[#0B0F19]/95 border-t border-white/10 px-4 sm:px-6 py-3 space-y-2.5">
          {/* Seek Bar */}
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-xs text-slate-300 w-12 text-right">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              aria-label="Seek video"
              className="flex-1 h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
            <span className="font-mono-num text-xs text-slate-400 w-12">
              {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            {/* Left Playback Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
              <button
                onClick={() => seekBy(-10)}
                aria-label="Rewind 10 seconds"
                className="px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1 text-xs"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden sm:inline font-mono-num">10s</span>
              </button>
              <button
                onClick={() => seekBy(10)}
                aria-label="Forward 10 seconds"
                className="px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1 text-xs"
              >
                <RotateCw className="w-4 h-4" />
                <span className="hidden sm:inline font-mono-num">10s</span>
              </button>

              <div className="hidden sm:flex items-center gap-2 ml-2">
                <button
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={handleVolume}
                  aria-label="Volume"
                  className="w-20 h-1 bg-white/15 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
              </div>
            </div>

            {/* Right Quality / Speed / Fullscreen Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={cycleSpeed}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono-num text-slate-200 transition-colors"
              >
                {playbackRate}x
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowQualityMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-100 transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5 text-blue-400" />
                  <span className="font-mono-num">{selectedQuality}</span>
                </button>
                {showQualityMenu && (
                  <div className="absolute right-0 bottom-11 w-40 bg-[#131A2B] border border-white/15 rounded-xl p-1.5 shadow-xl z-10">
                    {video.qualityOptions.map((q) => (
                      <button
                        key={q}
                        onClick={() => handleQualityChange(q)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                          selectedQuality === q
                            ? 'bg-blue-600/25 text-blue-300 font-semibold'
                            : 'text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <span>{qualityLabel(q)}</span>
                        {selectedQuality === q && <span className="text-[10px]">Active</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
