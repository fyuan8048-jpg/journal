import React from 'react';
import {
  Play,
  Pause,
  Disc,
  CloudRain,
  Feather,
  BookOpen,
  Palette,
  Image as ImageIcon,
} from 'lucide-react';
import type { AppMode } from '../utils/countdown';
import type { MusicTrack } from '../audio/soundEngine';
import { soundEngine } from '../audio/soundEngine';

interface MobileBottomDockProps {
  appMode: AppMode;
  currentTrack: MusicTrack;
  isMusicPlaying: boolean;
  onToggleMusicPlay: () => void;
  isPomodoroRunning: boolean;
  onTogglePomodoroRun: () => void;
  hasActiveAmbient: boolean;
  onOpenAmbientMixer: () => void;
  onOpenSoundStudio: () => void;
  onOpenBrainDump: () => void;
  onOpenJournal: () => void;
  onOpenThemes: () => void;
  onOpenArtworks: () => void;
  isHudVisible: boolean;
  onHudHoverChange?: (hovering: boolean) => void;
}

/**
 * MobileBottomDock — Ergonomic frosted glass bottom dock for phones (`< sm`),
 * restoring music playback, Cozy Focus controls, ambient mixer, and quick studios.
 */
export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  appMode,
  currentTrack,
  isMusicPlaying,
  onToggleMusicPlay,
  isPomodoroRunning,
  onTogglePomodoroRun,
  hasActiveAmbient,
  onOpenAmbientMixer,
  onOpenSoundStudio,
  onOpenBrainDump,
  onOpenJournal,
  onOpenThemes,
  onOpenArtworks,
  isHudVisible,
  onHudHoverChange,
}) => {
  return (
    <div
      onTouchStart={() => onHudHoverChange?.(true)}
      onTouchEnd={() => onHudHoverChange?.(false)}
      className={`sm:hidden fixed bottom-3 inset-x-3 z-40 transform-gpu pb-[env(safe-area-inset-bottom)] flex justify-center transition-all duration-500 motion-reduce:transition-none ${
        isHudVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
      aria-hidden={!isHudVisible}
    >
      <div className="w-full max-w-md flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-2xl shadow-[0_10px_35px_rgba(0,0,0,0.65)] text-white">
        {/* Music Play/Pause & Soundtrack Studio */}
        <div className="flex items-center gap-1.5 min-w-0">
          {!currentTrack.isSpotify && (
            <button
              type="button"
              onClick={onToggleMusicPlay}
              className="w-8 h-8 rounded-full bg-white/90 text-black flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              aria-label={isMusicPlaying ? 'Pause Music' : 'Play Music'}
            >
              {isMusicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenSoundStudio();
            }}
            className="flex items-center gap-1.5 min-w-0 text-left pr-1"
            title={currentTrack.title}
          >
            <Disc
              className={`w-3.5 h-3.5 ${currentTrack.isSpotify ? 'text-[#1DB954]' : 'text-emerald-300'} shrink-0 ${isMusicPlaying && !currentTrack.isSpotify ? 'animate-spin' : ''}`}
              style={{ animationDuration: '6s' }}
            />
            <span className="text-[11px] font-medium text-white/90 truncate max-w-[76px]">
              {currentTrack.title}
            </span>
          </button>
        </div>

        <div className="w-px h-5 bg-white/15 shrink-0" />

        {/* Quick Studio Actions */}
        <div className="flex items-center gap-0.5 shrink-0">
          {appMode === 'pomodoro' && (
            <button
              type="button"
              onClick={onTogglePomodoroRun}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                isPomodoroRunning
                  ? 'bg-amber-400 text-black'
                  : 'bg-amber-500/20 border border-amber-300/40 text-amber-100'
              }`}
            >
              {isPomodoroRunning ? 'Pause' : 'Focus'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenAmbientMixer();
            }}
            className={`p-2 rounded-full transition-colors ${
              hasActiveAmbient ? 'text-sky-300 bg-sky-500/15' : 'text-white/75 hover:bg-white/10'
            }`}
            aria-label="Cozy Ambient Mixer"
          >
            <CloudRain className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenBrainDump();
            }}
            className="p-2 rounded-full text-amber-200/90 hover:bg-white/10 transition-colors"
            aria-label="Quick Brain Dump"
          >
            <Feather className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenArtworks();
            }}
            className="p-2 rounded-full text-emerald-300/90 hover:bg-white/10 transition-colors"
            aria-label="Artworks"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenThemes();
            }}
            className="p-2 rounded-full text-amber-300/90 hover:bg-white/10 transition-colors"
            aria-label="Themes"
          >
            <Palette className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenJournal();
            }}
            className="p-2 rounded-full text-purple-300/90 hover:bg-white/10 transition-colors"
            aria-label="Journal"
          >
            <BookOpen className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
