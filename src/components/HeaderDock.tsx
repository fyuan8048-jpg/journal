import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { soundEngine } from '../audio/soundEngine';
import type { CountdownEvent } from '../utils/countdown';

interface HeaderDockProps {
  activeCountdown: CountdownEvent;
  isMuted: boolean;
  onToggleMute: () => void;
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
}

export const HeaderDock: React.FC<HeaderDockProps> = ({
  activeCountdown,
  isMuted,
  onToggleMute,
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
}) => {
  const { currentUser } = useAuth();
  const notesCount = activeCountdown.notes?.length || 0;
  const completedNotes = activeCountdown.notes?.filter(n => n.completed).length || 0;
  const customWallpapersCount = (currentUser?.preferences?.customImages || []).length;
  const journalEntriesCount = (currentUser?.preferences?.journalEntries || []).length;

  const [currentTimeStr, setCurrentTimeStr] = useState('');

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
    action();
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4 flex items-center justify-between gap-2 select-none max-w-full transition-all duration-500 motion-reduce:transition-none ${
        isHudVisible
          ? 'opacity-100 translate-y-0 pointer-events-none'
          : 'opacity-0 -translate-y-1 pointer-events-none'
      }`}
      aria-hidden={!isHudVisible}
    >
      {/* Top-Left Peripheral Cluster: Subtle Chrono Mark + Timer Switcher */}
      <div
        onMouseEnter={() => onHudHoverChange?.(true)}
        onMouseLeave={() => onHudHoverChange?.(false)}
        className={`flex items-center gap-1.5 sm:gap-2 shrink-0 ${
          isHudVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <button
          onClick={() => handleAction(onOpenCountdowns)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/30 hover:bg-black/55 border border-white/10 hover:border-white/25 backdrop-blur-xl text-white/90 hover:text-white transition-all shadow-[0_4px_20px_rgba(0,0,0,0.3)] group"
          title="Switch Active Countdown Event"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/90 shadow-[0_0_8px_rgba(52,211,153,0.7)] shrink-0" />
          <span className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase max-w-[105px] xs:max-w-[150px] sm:max-w-[220px] truncate">
            {activeCountdown.title}
          </span>
          <span className="hidden md:inline text-[10px] font-mono text-white/45 pl-1 border-l border-white/15">
            {currentTimeStr}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-white/50 group-hover:text-white transition-colors shrink-0" />
        </button>
      </div>

      {/* Top-Right Peripheral Trigger Strip */}
      <div
        onMouseEnter={() => onHudHoverChange?.(true)}
        onMouseLeave={() => onHudHoverChange?.(false)}
        className={`flex items-center gap-0.5 sm:gap-1 p-1 rounded-full bg-black/30 border border-white/10 backdrop-blur-xl shadow-[0_4px_24px_rgba(0,0,0,0.35)] max-w-[58vw] sm:max-w-none overflow-x-auto no-scrollbar ${
          isHudVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Sound Toggle */}
        <button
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
          onClick={() => handleAction(onOpenSoundStudio)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title="Soundtrack & Audio Studio"
          aria-label="Soundtrack Studio"
        >
          <Music className="w-4 h-4" />
        </button>

        {/* Collections Vault (Glass Folders) */}
        {onOpenCollections && (
          <button
            onClick={() => handleAction(onOpenCollections)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
            title="Collections Vault (Saved Artworks, YouTube Music & Themes)"
            aria-label="Collections Vault"
          >
            <FolderArchive className="w-4 h-4 text-cyan-300/90" />
            <span className="text-[11px] font-medium tracking-wide hidden lg:inline">
              Vault
            </span>
            {customWallpapersCount > 0 && (
              <span className="text-[9px] font-mono text-cyan-300/80 hidden xl:inline">
                {customWallpapersCount}
              </span>
            )}
          </button>
        )}

        {/* Artwork & Wallpapers Studio */}
        <button
          onClick={() => handleAction(onOpenBackgrounds)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title={`Artworks & Wallpapers (${customWallpapersCount} saved)`}
          aria-label="Background Artworks"
        >
          <ImageIcon className="w-4 h-4 text-emerald-300/90" />
          <span className="text-[11px] font-medium tracking-wide hidden lg:inline">
            Artworks
          </span>
        </button>

        {/* Clock & Theme Studio */}
        <button
          onClick={() => handleAction(onOpenClockCustomizer)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title="Themes & Typography Customizer (Press T to cycle themes)"
          aria-label="Themes Studio"
        >
          <Palette className="w-4 h-4 text-amber-300/90" />
          <span className="text-[11px] font-medium tracking-wide hidden lg:inline">
            Themes
          </span>
        </button>

        {/* Countdowns Switcher */}
        <button
          onClick={() => handleAction(onOpenCountdowns)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title="Manage & Switch Countdowns"
          aria-label="Countdowns"
        >
          <Clock className="w-4 h-4" />
        </button>

        {/* Goals & Notes */}
        <button
          onClick={() => handleAction(onOpenNotes)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="relative p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title={`Goals & Notes (${completedNotes}/${notesCount})`}
          aria-label="Goals and Notes"
        >
          <Target className="w-4 h-4" />
          {notesCount > 0 && (
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />
          )}
        </button>

        {/* Global Visual Journal */}
        {onOpenJournal && (
          <button
            onClick={() => handleAction(onOpenJournal)}
            onMouseEnter={() => soundEngine.playUiHover()}
            className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-all shrink-0"
            title={`Global Visual Journal (${journalEntriesCount} entries)`}
            aria-label="Visual Journal"
          >
            <BookOpen className="w-4 h-4 text-purple-300/90" />
            <span className="text-[11px] font-medium tracking-wide hidden lg:inline">
              Journal
            </span>
          </button>
        )}

        {/* Settings Console */}
        <button
          onClick={() => handleAction(onOpenSettings)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title="Audio & Display Settings"
          aria-label="Settings"
        >
          <Sliders className="w-4 h-4" />
        </button>

        {/* Lock / Hide HUD (shortcut: H) */}
        <button
          onClick={() => handleAction(onEnterCinemaMode)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title="Hide HUD (H)"
          aria-label="Hide HUD"
        >
          <EyeOff className="w-4 h-4" />
        </button>

        {/* Fullscreen Toggle (shortcut: F) */}
        <button
          onClick={() => handleAction(onToggleFullscreen)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="p-2 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-all shrink-0"
          title={isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
          aria-label="Fullscreen"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        {/* Profile Avatar */}
        <button
          onClick={() => handleAction(onOpenAuth)}
          onMouseEnter={() => soundEngine.playUiHover()}
          className="flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full hover:bg-white/10 transition-all shrink-0"
          title="User Profile & Cloud Sync"
          aria-label="User Profile"
        >
          <span className="text-sm">{currentUser?.avatar || '👑'}</span>
          <span className="text-[11px] font-medium text-white/80 max-w-[70px] truncate hidden xl:inline">
            {currentUser?.username || 'Profile'}
          </span>
        </button>
      </div>
    </header>
  );
};
