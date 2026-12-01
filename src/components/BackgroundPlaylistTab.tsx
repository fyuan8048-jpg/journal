import React from 'react';
import {
  Repeat,
  Shuffle,
  Play,
  ArrowUp,
  ArrowDown,
  Trash2,
  Cloud,
  Sparkles,
  Upload,
  Clock,
  Film,
  Image as ImageIcon,
} from 'lucide-react';
import type {
  AppMode,
  BackgroundPlaylistConfig,
  BackgroundPlaylistItem,
} from '../utils/countdown';
import { soundEngine } from '../audio/soundEngine';

interface BackgroundPlaylistTabProps {
  appMode: AppMode;
  playlist: BackgroundPlaylistConfig;
  currentIndex: number;
  onUpdatePlaylist: (next: BackgroundPlaylistConfig, nextIndex?: number) => void;
  onJumpToIndex: (index: number) => void;
  onOpenSourceTab: (tab: 'curated' | 'gdrive' | 'custom') => void;
  onShowToast: (msg: string) => void;
}

const PHOTO_DURATION_OPTIONS = [
  { label: '15s', sec: 15 },
  { label: '30s', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '3m', sec: 180 },
  { label: '5m', sec: 300 },
];

const VIDEO_CAP_OPTIONS = [
  { label: 'Full Video', sec: 0 },
  { label: '1m Cap', sec: 60 },
  { label: '3m Cap', sec: 180 },
  { label: '5m Cap', sec: 300 },
];

export const BackgroundPlaylistTab: React.FC<BackgroundPlaylistTabProps> = ({
  appMode,
  playlist,
  currentIndex,
  onUpdatePlaylist,
  onJumpToIndex,
  onOpenSourceTab,
  onShowToast,
}) => {
  const items = playlist.items || [];

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    let nextActive = currentIndex;
    if (currentIndex === index) nextActive = target;
    else if (currentIndex === target) nextActive = index;
    soundEngine.playUiClick();
    onUpdatePlaylist({ ...playlist, items: next }, nextActive);
  };

  const removeItem = (id: string, index: number) => {
    const next = items.filter((it) => it.id !== id);
    let nextIdx = currentIndex;
    if (index < currentIndex) nextIdx = Math.max(0, currentIndex - 1);
    else if (nextIdx >= next.length) nextIdx = 0;
    soundEngine.playUiClick();
    onUpdatePlaylist(
      {
        ...playlist,
        enabled: next.length === 0 ? false : playlist.enabled,
        items: next,
      },
      nextIdx
    );
  };

  const getSourceLabel = (item: BackgroundPlaylistItem) => {
    if (item.sourceType === 'gdrive' || item.isGoogleDrive) return '☁️ Google Drive';
    if (item.isYouTube) return '▶ YouTube';
    if (item.isVideo) return '🎬 Video';
    if (item.sourceType === 'curated') return '✨ Curated';
    return '🖼️ Photo';
  };

  return (
    <div className="space-y-5">
      {/* Header Control Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-violet-950/45 via-neutral-900/75 to-emerald-950/35 border border-violet-400/30 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Repeat className="w-4 h-4 text-emerald-300" />
              <h3 className="text-sm sm:text-base font-bold text-white">
                {appMode === 'pomodoro' ? 'Cozy Focus Loop Queue' : 'Countdown Loop Queue'}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-neutral-200">
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <p className="text-xs text-neutral-300 mt-0.5">
              Plays selected photos &amp; videos one after another and loops seamlessly forever.
            </p>
          </div>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => {
              soundEngine.playSelect();
              const nextEnabled = !playlist.enabled;
              onUpdatePlaylist({ ...playlist, enabled: nextEnabled });
              onShowToast(
                nextEnabled
                  ? `🔁 Background loop active (${items.length} items)`
                  : 'Paused multi-background loop'
              );
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all disabled:opacity-40 ${
              playlist.enabled
                ? 'bg-emerald-500 text-black shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>{playlist.enabled ? 'Looping Active' : 'Start Looping'}</span>
          </button>
        </div>

        {/* Timing & Order Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-300" />
              <span>Photo Slide Duration</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PHOTO_DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() =>
                    onUpdatePlaylist({ ...playlist, photoDurationSec: opt.sec })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    playlist.photoDurationSec === opt.sec
                      ? 'bg-white text-black'
                      : 'bg-black/45 text-neutral-300 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-violet-300" />
              <span>Video Clip Rule</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {VIDEO_CAP_OPTIONS.map((opt) => (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() =>
                    onUpdatePlaylist({ ...playlist, maxVideoDurationSec: opt.sec })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    (playlist.maxVideoDurationSec || 0) === opt.sec
                      ? 'bg-violet-500 text-white'
                      : 'bg-black/45 text-neutral-300 hover:bg-white/10 border border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onUpdatePlaylist({ ...playlist, shuffle: !playlist.shuffle });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              playlist.shuffle
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                : 'bg-black/40 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{playlist.shuffle ? 'Shuffle Order On' : 'Sequential Order (1 → N)'}</span>
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onUpdatePlaylist({ ...playlist, enabled: false, items: [] }, 0);
                onShowToast('Cleared playlist queue');
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-500/15 transition-colors"
            >
              Clear Queue
            </button>
          )}
        </div>
      </div>

      {/* Quick Source Buttons */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-neutral-400 font-medium">Add more items from:</span>
        <button
          type="button"
          onClick={() => onOpenSourceTab('curated')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-emerald-300 font-semibold"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Curated</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenSourceTab('gdrive')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sky-300 font-semibold"
        >
          <Cloud className="w-3.5 h-3.5" />
          <span>Google Drive</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenSourceTab('custom')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-violet-300 font-semibold"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Uploads &amp; Links</span>
        </button>
      </div>

      {/* Queue List */}
      {items.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] space-y-2">
          <p className="text-sm font-semibold text-neutral-300">Your loop playlist is empty</p>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Click <span className="text-violet-300 font-semibold">+ Loop</span> on any artwork, uploaded video, or Google Drive 4K video to queue multiple backgrounds that cycle one after another!
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item, idx) => {
            const isPlayingItem = playlist.enabled && idx === currentIndex;
            const previewSrc =
              item.thumbnailUrl || (!item.isVideo && !item.isYouTube ? item.url : '');
            return (
              <div
                key={item.id}
                className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all ${
                  isPlayingItem
                    ? 'bg-emerald-950/35 border-emerald-400/50 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                    : 'bg-white/[0.04] border-white/10 hover:border-white/20'
                }`}
              >
                <span className="w-6 text-center text-xs font-mono font-bold text-neutral-400">
                  {idx + 1}
                </span>

                <div className="w-16 h-11 rounded-xl overflow-hidden bg-black/60 border border-white/10 shrink-0 flex items-center justify-center">
                  {previewSrc ? (
                    <img
                      src={previewSrc}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : item.isVideo ? (
                    <Film className="w-4 h-4 text-violet-300" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-neutral-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-white truncate">{item.title}</p>
                    {isPlayingItem && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] font-black uppercase shrink-0">
                        Playing
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-neutral-400 mt-0.5 flex items-center gap-2">
                    <span>{getSourceLabel(item)}</span>
                    <span>·</span>
                    <span>
                      {item.isVideo
                        ? playlist.maxVideoDurationSec
                          ? `Clip up to ${playlist.maxVideoDurationSec}s`
                          : 'Plays full video'
                        : `${playlist.photoDurationSec}s slide`}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSelect();
                      onJumpToIndex(idx);
                    }}
                    className="p-2 rounded-xl bg-white/5 hover:bg-emerald-500 hover:text-black text-neutral-300 transition-colors"
                    title="Jump to this item & start loop"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-25"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-25"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id, idx)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10"
                    title="Remove from loop"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
