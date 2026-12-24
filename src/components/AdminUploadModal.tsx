import React, { useState } from 'react';
import { X, Upload, Film, AlertCircle } from 'lucide-react';
import type { AspectRatio, QualityOption, VideoItem } from '../types';
import { SAMPLE_STREAMS } from '../data/starterCatalog';
import { compressImageFile } from '../lib/helpers';

export interface VideoFormPayload {
  id?: string;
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
}

interface AdminUploadModalProps {
  initialVideo?: VideoItem | null;
  onSave: (payload: VideoFormPayload) => Promise<void>;
  onClose: () => void;
}

export const AdminUploadModal: React.FC<AdminUploadModalProps> = ({
  initialVideo,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState(initialVideo?.title || '');
  const [description, setDescription] = useState(initialVideo?.description || '');
  const [genre, setGenre] = useState(initialVideo?.genre || 'Thriller');
  const [year, setYear] = useState(initialVideo?.year || new Date().getFullYear());
  const [language, setLanguage] = useState(initialVideo?.language || 'Hindi');
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialVideo?.thumbnailUrl || '/src/assets/images/hero_monsoon_noir_1798137291593.jpg'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(initialVideo?.aspectRatio || '16:9');
  const [durationHours, setDurationHours] = useState(initialVideo?.durationHours ?? 1);
  const [durationMinutes, setDurationMinutes] = useState(initialVideo?.durationMinutes ?? 45);
  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>(
    initialVideo?.qualityOptions || ['1080p', '720p']
  );
  const [allowDownload, setAllowDownload] = useState(initialVideo?.allowDownload ?? true);
  const [isFree, setIsFree] = useState(initialVideo?.isFree ?? false);
  const [price, setPrice] = useState(initialVideo?.price ?? 120);
  const [videoUrl, setVideoUrl] = useState(
    initialVideo?.videoUrl || SAMPLE_STREAMS[0].url
  );
  const [featured, setFeatured] = useState(initialVideo?.featured ?? false);
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleQuality = (q: QualityOption) => {
    setQualityOptions((prev) => {
      if (prev.includes(q)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== q);
      }
      const order: QualityOption[] = ['1080p', '720p', '480p'];
      return [...prev, q].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    });
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, 960, 1280, 0.78, 320000);
      setThumbnailUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process thumbnail image.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Video title is required.');
      return;
    }
    if (!/^https?:\/\//i.test(videoUrl.trim())) {
      setError('Please enter a valid http:// or https:// video URL.');
      return;
    }
    if (
      !thumbnailUrl.trim() ||
      (!thumbnailUrl.startsWith('http://') &&
        !thumbnailUrl.startsWith('https://') &&
        !thumbnailUrl.startsWith('/src/assets/images/') &&
        !thumbnailUrl.startsWith('data:image/'))
    ) {
      setError('Please upload a thumbnail image or enter a valid image URL.');
      return;
    }
    if (!isFree && (!Number.isFinite(price) || price < 1 || price > 100000)) {
      setError('Paid videos must have a price between ₹1 and ₹1,00,000.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: initialVideo?.id,
        title: trimmedTitle.slice(0, 120),
        description: description.trim().slice(0, 1200) || `Watch ${trimmedTitle} exclusively on Movie Star.`,
        genre: genre.trim().slice(0, 40) || 'Drama',
        year: Math.min(2100, Math.max(1900, Math.round(year))),
        language: language.trim().slice(0, 32) || 'Hindi',
        thumbnailUrl: thumbnailUrl.trim(),
        aspectRatio,
        durationHours: Math.min(24, Math.max(0, Math.round(durationHours))),
        durationMinutes: Math.min(59, Math.max(0, Math.round(durationMinutes))),
        qualityOptions,
        allowDownload,
        isFree,
        price: isFree ? 0 : Math.round(price),
        videoUrl: videoUrl.trim().slice(0, 1000),
        featured,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save video.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#131A2B] border border-white/10 rounded-2xl overflow-hidden shadow-2xl my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Film className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-semibold text-white">
              {initialVideo ? 'Edit Movie' : 'Add New Movie'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close upload form"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Title & Genre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-slate-300">Video Title</label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monsoon Noir"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Genre</label>
              <input
                type="text"
                maxLength={40}
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Thriller, Action, Drama"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Year</label>
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm font-mono-num text-white outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Language</label>
                <input
                  type="text"
                  maxLength={32}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Synopsis</label>
            <textarea
              rows={2}
              maxLength={1200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description shown on the detail screen..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-sm text-white outline-none resize-none"
            />
          </div>

          {/* Thumbnail Upload + Aspect Ratio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Thumbnail Image</label>
              <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-dashed border-white/20 text-xs font-medium text-slate-200 cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-blue-400" />
                <span>{compressing ? 'Optimizing image...' : 'Upload Image File'}</span>
                <input type="file" accept="image/*" onChange={handleThumbUpload} className="hidden" />
              </label>
              <input
                type="text"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Or paste HTTPS thumbnail URL"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0F19] border border-white/15 text-xs text-slate-200 outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">Card Aspect Ratio</label>
              <div className="grid grid-cols-2 gap-2">
                {(['16:9', '9:16'] as AspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors ${
                      aspectRatio === ratio
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-[#0B0F19] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio === '16:9' ? '16:9 Landscape' : '9:16 Vertical'}
                  </button>
                ))}
              </div>
              {thumbnailUrl && (
                <div className="rounded-lg overflow-hidden border border-white/10 bg-[#0B0F19] flex items-center justify-center max-h-28">
                  <img
                    src={thumbnailUrl}
                    alt="Thumbnail preview"
                    referrerPolicy="no-referrer"
                    className={`${
                      aspectRatio === '9:16' ? 'h-28 w-16' : 'h-24 w-full'
                    } object-cover`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Duration & Quality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Duration (Hours &amp; Minutes)</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center bg-[#0B0F19] border border-white/15 rounded-lg overflow-hidden">
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={durationHours}
                    onChange={(e) => setDurationHours(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-transparent text-sm font-mono-num text-white outline-none"
                  />
                  <span className="pr-3 text-xs text-slate-400">hrs</span>
                </div>
                <div className="flex items-center bg-[#0B0F19] border border-white/15 rounded-lg overflow-hidden">
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-transparent text-sm font-mono-num text-white outline-none"
                  />
                  <span className="pr-3 text-xs text-slate-400">min</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Quality Options</label>
              <div className="grid grid-cols-3 gap-2">
                {(['1080p', '720p', '480p'] as QualityOption[]).map((q) => {
                  const active = qualityOptions.includes(q);
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => toggleQuality(q)}
                      className={`py-2 px-2 rounded-lg text-xs font-mono-num border transition-colors ${
                        active
                          ? 'bg-blue-600/20 border-blue-500 text-blue-300 font-semibold'
                          : 'bg-[#0B0F19] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {q === '1080p' ? '1080p' : q === '720p' ? '720p' : '480p'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Pricing & Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-white/10">
            <div className="space-y-2 pt-2">
              <label className="text-xs font-medium text-slate-300">Pricing</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsFree(true)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    isFree
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-[#0B0F19] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  Free
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsFree(false);
                    if (price <= 0) setPrice(120);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    !isFree
                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                      : 'bg-[#0B0F19] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  Paid (₹)
                </button>
              </div>
              {!isFree && (
                <div className="flex items-center bg-[#0B0F19] border border-white/15 rounded-lg overflow-hidden">
                  <span className="pl-3.5 text-sm text-amber-300 font-semibold">₹</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-transparent text-sm font-mono-num text-white outline-none"
                  />
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer p-2.5 rounded-lg bg-[#0B0F19] border border-white/10">
                <div>
                  <p className="text-xs font-medium text-white">Allow Download</p>
                  <p className="text-[11px] text-slate-400">Show Download button in player</p>
                </div>
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(e) => setAllowDownload(e.target.checked)}
                  className="w-4 h-4 accent-blue-500"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer p-2.5 rounded-lg bg-[#0B0F19] border border-white/10">
                <div>
                  <p className="text-xs font-medium text-white">Feature on Hero Banner</p>
                  <p className="text-[11px] text-slate-400">Promote at top of Home screen</p>
                </div>
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="w-4 h-4 accent-amber-500"
                />
              </label>
            </div>
          </div>

          {/* Video URL */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Video Stream URL (MP4 / HTTPS)</label>
            <input
              type="url"
              required
              maxLength={1000}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://example.com/movie-1080p.mp4"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-white/15 focus:border-blue-500 text-xs sm:text-sm font-mono-num text-white outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_STREAMS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setVideoUrl(s.url)}
                  className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-[11px] text-slate-300 transition-colors"
                >
                  Use {s.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-400 flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || compressing}
              className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm text-white font-semibold transition-colors"
            >
              {saving ? 'Saving...' : initialVideo ? 'Update Movie' : 'Publish Movie'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
