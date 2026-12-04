import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  Clock,
  Sliders,
  Maximize2,
  Minimize2,
  EyeOff,
  ChevronDown,
  Music,
  Palette,
  Target,
  Image as ImageIcon,
  BookOpen,
  FolderArchive,
  Coffee,
  MoreHorizontal,
  Feather,
  CloudRain,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { soundEngine } from '../audio/soundEngine';
import type { AppMode, CountdownEvent } from '../utils/countdown';

interface HeaderDockProps {
  appMode: AppMode;
  onChangeAppMode: (mode: AppMode) => void;
  activeCountdown: CountdownEvent;
  isMuted: boolean;
  onToggleMute: () => void;
  hasActiveAmbient?: boolean;
  onOpenAmbientMixer: () => void;
  onOpenBrainDump: () => void;
  onOpenCountdowns: () => void;
  onOpenBackgrounds: () => void;
  onOpenCollections?: () => void;
  onOpenJournal?: () => void;
  onOpenSoundStudio: () => void;
  onOpenClockCustomizer: () => void;
  onOpenNotes: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onEnterCinemaMode: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isHudVisible?: boolean;
  onHudHoverChange?: (hovering: boolean) => void;
  onMenuOpenChange?: (open: boolean) => void;
}

export const HeaderDock: React.FC<HeaderDockProps> = ({
  appMode,
  onChangeAppMode,
  activeCountdown,
  isMuted,
  onToggleMute,
  hasActiveAmbient = false,
  onOpenAmbientMixer,
  onOpenBrainDump,
  onOpenCountdowns,
  onOpenBackgrounds,
  onOpenCollections,
  onOpenJournal,
  onOpenSoundStudio,
  onOpenClockCustomizer,
  onOpenNotes,
  onOpenSettings,
  onOpenAuth,
  onEnterCinemaMode,
  isFullscreen,
  onToggleFullscreen,
  isHudVisible = true,
  onHudHoverChange,
  onMenuOpenChange,
}) => {
  const { currentUser } = useAuth();
  const notesCount = activeCountdown.notes?.length || 0;
  const completedNotes = activeCountdown.notes?.filter((n) => n.completed).length || 0;
  const customWallpapersCount = (currentUser?.preferences?.customImages || []).length;
  const journalEntriesCount = (currentUser?.preferences?.journalEntries || []).length;

  const [currentTimeStr, setCurrentTimeStr] = useState('');
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onMenuOpenChange?.(isMoreOpen);
  }, [isMoreOpen, onMenuOpenChange]);

  useEffect(() => {
    if (!isMoreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [isMoreOpen]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleAction = (action: () => void) => {
    soundEngine.playUiClick();
    setIsMoreOpen(false);
    action();
  };

  const renderModeToggleCapsule = (compact = false) => (
    <div
      role="tablist"
      aria-label="Timer Mode Switcher"
      className={`inline-flex items-center p-1 rounded-full bg-black/35 border border-white/15 backdrop-blur-2xl shadow-[0_6px_26px_rgba(0,0,0,0.4)] ${
        compact ? 'gap-0.5' : 'gap-1'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={appMode === 'countdown'}
        onClick={() => {
          if (appMode !== 'countdown') {
            soundEngine.playSelect();
            onChangeAppMode('countdown');
          }
        }}
        onMouseEnter={() => soundEngine.playUiHover()}
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold tracking-wide transition-all duration-300 ${
          compact ? 'px-3 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
        } ${
          appMode === 'countdown'
            ? 'bg-white/20 text-white border border-white/30 shadow-[0_0_16px_rgba(255,255,255,0.2)]'
            : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
        title="Countdown Clock Mode (Press P to switch)"
      >
        <Clock className="w-3.5 h-3.5 text-sky-300" />
        <span>Countdown</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={appMode === 'pomodoro'}
        onClick={() => {
          if (appMode !== 'pomodoro') {
            soundEngine.playSelect();
            onChangeAppMode('pomodoro');
          }
        }}
        onMouseEnter={() => soundEngine.playUiHover()}
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold tracking-wide transition-all duration-300 ${
          compact ? 'px-3 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
        } ${
          appMode === 'pomodoro'
            ? 'bg-amber-400/25 text-amber-100 border border-amber-300/45 shadow-[0_0_18px_rgba(251,191,36,0.28)]'
            : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
        title="Cozy Focus Pomodoro Mode (Press P to switch)"
      >
        <Coffee className="w-3.5 h-3.5 text-amber-300" />
        <span>Cozy Focus</span>
      </button>
    </div>
  );

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transform-gpu px-3 pt-3 sm:px-5 sm:pt-4 flex flex-col gap-2 select-none max-w-full transition-all duration-500 motion-reduce:transition-none pointer-events-none ${
        isHudVisible || isMoreOpen
          ? 'opacity-100 translate-y-0'
          : 'opacity-0 -translate-y-1'
      }`}
      aria-hidden={!isHudVisible && !isMoreOpen}
    >
      {/* Primary Top Row */}
      <div className="w-full grid grid-cols-[auto_1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* Top-Left Cluster: Active Countdown Switcher */}
        <div
          onMouseEnter={() => onHudHoverChange?.(true)}
          onMouseLeave={() => onHudHoverChange?.(false)}
          className={`flex items-center gap-1.5 justify-self-start ${
            isHudVisible || isMoreOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={() => handleAction(onOpenCountdowns)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/30 hover:bg-black/55 border border-white/10 hover:border-white/25 backdrop-blur-xl text-white/90 hover:text-white transition-all shadow-[0_4px_20px_rgba(0,0,0,0.3)] group"
            title="Switch Active Countdown Event"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                appMode === 'pomodoro'
                  ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]'
                  : 'bg-emerald-400/90 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
              }`}
            />
            <span className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase max-w-[110px] xs:max-w-[150px] lg:max-w-[210px] truncate">
              {activeCountdown.title}
            </span>
            <span className="hidden lg:inline text-[10px] font-mono text-white/45 pl-1 border-l border-white/15">
              {currentTimeStr}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-white/50 group-hover:text-white transition-colors shrink-0" />
          </button>
        </div>

        {/* Top-Center Floating Liquid Glass Mode Toggle Capsule (Desktop/Tablet) */}
        <div
          onMouseEnter={() => onHudHoverChange?.(true)}
          onMouseLeave={() => onHudHoverChange?.(false)}
          className={`hidden md:flex justify-self-center ${
            isHudVisible || isMoreOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {renderModeToggleCapsule(false)}
        </div>
        <div className="md:hidden" />

        {/* Top-Right De-Cluttered Studio Trigger Strip + More Popover */}
        <div
          ref={moreMenuRef}
          onMouseEnter={() => onHudHoverChange?.(true)}
          onMouseLeave={() => onHudHoverChange?.(false)}
          className={`relative justify-self-end flex items-center gap-0.5 sm:gap-1 p-1 rounded-full bg-black/30 border border-white/10 backdrop-blur-xl shadow-[0_4px_24px_rgba(0,0,0,0.35)] ${
            isHudVisible || isMoreOpen ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => handleAction(onToggleMute)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className={`p-2 rounded-full transition-all shrink-0 ${
              isMuted
                ? 'text-white/45 hover:text-white hover:bg-white/10'
                : 'text-emerald-300 bg-white/10 hover:bg-white/15'
            }`}
            title={isMuted ? 'Unmute Clock Sound' : 'Mute Clock Sound'}
            aria-label="Sound Toggle"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Soundtrack & Audio Studio */}
          <button
            type="button"
            onClick={() => handleAction(onOpenSoundStudio)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="hidden sm:inline-flex p-2 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-all shrink-0"
            title="Soundtrack & Audio Studio"
            aria-label="Soundtrack Studio"
          >
            <Music className="w-4 h-4" />
          </button>

          {/* Cozy Ambient Mixer */}
          <button
            type="button"
            onClick={() => handleAction(onOpenAmbientMixer)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className={`hidden sm:inline-flex relative p-2 rounded-full transition-all shrink-0 ${
              hasActiveAmbient
                ? 'text-sky-300 bg-sky-500/15 hover:bg-sky-500/25'
                : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
            title="Cozy Ambient Soundscape Mixer"
            aria-label="Cozy Ambient Mixer"
          >
            <CloudRain className="w-4 h-4" />
            {hasActiveAmbient && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-sky-300" />
            )}
          </button>

          {/* Artwork & Wallpapers Studio */}
          <button
            type="button"
            onClick={() => handleAction(onOpenBackgrounds)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
            title={`Artworks & Wallpapers (${customWallpapersCount} saved)`}
            aria-label="Background Artworks"
          >
            <ImageIcon className="w-4 h-4 text-emerald-300/90" />
            <span className="text-[11px] font-medium tracking-wide hidden xl:inline">
              Artworks
            </span>
          </button>

          {/* Clock & Theme Studio */}
          <button
            type="button"
            onClick={() => handleAction(onOpenClockCustomizer)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
            title="Themes & Typography Customizer (Press T to cycle themes)"
            aria-label="Themes Studio"
          >
            <Palette className="w-4 h-4 text-amber-300/90" />
            <span className="text-[11px] font-medium tracking-wide hidden xl:inline">
              Themes
            </span>
          </button>

          {/* Global Visual Journal */}
          {onOpenJournal && (
            <button
              type="button"
              onClick={() => handleAction(onOpenJournal)}
              onMouseEnter={() => soundEngine.playUiHover()}
              className="hidden sm:inline-flex relative items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
              title={`Global Visual Journal (${journalEntriesCount} entries)`}
              aria-label="Visual Journal"
            >
              <BookOpen className="w-4 h-4 text-purple-300/90" />
              <span className="text-[11px] font-medium tracking-wide hidden xl:inline">
                Journal
              </span>
            </button>
          )}

          {/* More Menu Popover Trigger */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setIsMoreOpen((prev) => !prev);
            }}
            onMouseEnter={() => soundEngine.playUiHover()}
            className={`relative p-2 rounded-full transition-all shrink-0 ${
              isMoreOpen
                ? 'bg-white/20 text-white'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
            title="More Studios, Goals, Vault & Display Controls"
            aria-label="More Menu"
            aria-expanded={isMoreOpen}
          >
            <MoreHorizontal className="w-4 h-4" />
            {notesCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
            )}
          </button>

          {/* Profile Avatar */}
          <button
            type="button"
            onClick={() => handleAction(onOpenAuth)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full hover:bg-white/10 transition-all shrink-0"
            title="User Profile & Cloud Sync"
            aria-label="User Profile"
          >
            <span className="text-sm">{currentUser?.avatar || '👑'}</span>
            <span className="text-[11px] font-medium text-white/80 max-w-[70px] truncate hidden xl:inline">
              {currentUser?.username || 'Profile'}
            </span>
          </button>

          {/* Sleek Liquid Glass Popover for Secondary Tools */}
          {isMoreOpen && (
            <div className="absolute right-0 top-full mt-2.5 w-64 rounded-3xl bg-neutral-950/92 border border-white/15 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] p-2.5 text-white z-50 animate-scale-up space-y-1">
              <button
                type="button"
                onClick={() => handleAction(onOpenBrainDump)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Feather className="w-4 h-4 text-amber-300" />
                  <span>Quick Brain-Dump</span>
                </span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                  N
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => handleAction(onOpenNotes)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Target className="w-4 h-4 text-emerald-300" />
                  <span>Goals &amp; Notes</span>
                </span>
                <span className="text-[10px] font-mono text-white/50">
                  {completedNotes}/{notesCount}
                </span>
              </button>

              {onOpenCollections && (
                <button
                  type="button"
                  onClick={() => handleAction(onOpenCollections)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderArchive className="w-4 h-4 text-cyan-300" />
                    <span>Collections Vault</span>
                  </span>
                  {customWallpapersCount > 0 && (
                    <span className="text-[10px] font-mono text-cyan-300/80">
                      {customWallpapersCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleAction(onOpenCountdowns)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-sky-300" />
                  <span>Manage Countdowns</span>
                </span>
              </button>

              <div className="sm:hidden border-t border-white/10 my-1 pt-1 space-y-1">
                <button
                  type="button"
                  onClick={() => handleAction(onOpenSoundStudio)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl hover:bg-white/10 text-xs"
                >
                  <Music className="w-4 h-4 text-emerald-300" />
                  <span>Soundtracks &amp; Ticks</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(onOpenAmbientMixer)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl hover:bg-white/10 text-xs"
                >
                  <CloudRain className="w-4 h-4 text-sky-300" />
                  <span>Cozy Ambient Mixer</span>
                </button>
              </div>

              <div className="border-t border-white/10 my-1 pt-1 space-y-1">
                <button
                  type="button"
                  onClick={() => handleAction(onOpenSettings)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Sliders className="w-4 h-4 text-white/75" />
                    <span>Chrono Console Settings</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAction(onEnterCinemaMode)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <EyeOff className="w-4 h-4 text-white/75" />
                    <span>Hide HUD (Zen Lock)</span>
                  </span>
                  <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                    H
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={() => handleAction(onToggleFullscreen)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-2xl hover:bg-white/10 text-xs transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4 text-white/75" />
                    ) : (
                      <Maximize2 className="w-4 h-4 text-white/75" />
                    )}
                    <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                  </span>
                  <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                    F
                  </kbd>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Centered Mobile / Small Tablet Toggle Row */}
      <div
        onMouseEnter={() => onHudHoverChange?.(true)}
        onMouseLeave={() => onHudHoverChange?.(false)}
        className={`flex md:hidden justify-center ${
          isHudVisible || isMoreOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {renderModeToggleCapsule(true)}
      </div>
    </header>
  );
};
