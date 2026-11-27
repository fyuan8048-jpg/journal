import React from 'react';
import { Play, Pause, SkipForward, Disc, Sliders } from 'lucide-react';
import { type MusicTrack, soundEngine, BUILTIN_MUSIC_TRACKS } from '../audio/soundEngine';
import { useAuth } from '../context/AuthContext';

interface MusicPlayerDockProps {
  currentTrack: MusicTrack;
  setCurrentTrack: (track: MusicTrack) => void;
  isMusicPlaying: boolean;
  setIsMusicPlaying: (playing: boolean) => void;
  onOpenSoundStudio: () => void;
  isHudVisible?: boolean;
  onHudHoverChange?: (hovering: boolean) => void;
}

export const MusicPlayerDock: React.FC<MusicPlayerDockProps> = ({
  currentTrack,
  setCurrentTrack,
  isMusicPlaying,
  setIsMusicPlaying,
  onOpenSoundStudio,
  isHudVisible = true,
  onHudHoverChange,
}) => {
  const { updatePreferences, currentUser } = useAuth();

  const handleTogglePlay = () => {
    const next = !isMusicPlaying;
    setIsMusicPlaying(next);
    if (!next) {
      soundEngine.pauseMusic();
    } else {
      soundEngine.playTrack(currentTrack);
    }
    updatePreferences({ isMusicPlaying: next, currentMusicTrackId: currentTrack.id });
  };

  const handleNextTrack = () => {
    const customTracks = currentUser?.preferences?.customMusicTracks || [];
    const allTracks = [...customTracks, ...BUILTIN_MUSIC_TRACKS];
    const currentIndex = allTracks.findIndex(t => t.id === currentTrack.id);
    const nextIndex = (currentIndex + 1) % allTracks.length;
    const nextTrack = allTracks[nextIndex];
    setCurrentTrack(nextTrack);
    soundEngine.playTrack(nextTrack);
    setIsMusicPlaying(true);
    updatePreferences({
      currentMusicTrackId: nextTrack.id,
      currentMusicYouTubeId: nextTrack.isYouTube ? nextTrack.youTubeId : undefined,
      isMusicPlaying: true,
    });
    soundEngine.playSelect();
  };

  return (
    <div
      onMouseEnter={() => onHudHoverChange?.(true)}
      onMouseLeave={() => onHudHoverChange?.(false)}
      className={`fixed bottom-4 right-4 z-40 hidden sm:flex items-center gap-2 p-1.5 rounded-full bg-black/30 hover:bg-black/50 border border-white/10 hover:border-white/20 backdrop-blur-xl shadow-[0_8px_28px_rgba(0,0,0,0.4)] text-white transition-all duration-500 motion-reduce:transition-none ${
        isHudVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
      aria-hidden={!isHudVisible}
    >
      {/* Disc trigger */}
      <button
        onClick={onOpenSoundStudio}
        className={`w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300 hover:bg-white/20 transition-all ${
          isMusicPlaying ? 'animate-spin' : ''
        }`}
        style={{ animationDuration: '6s' }}
        title="Open Sound & Soundtrack Studio"
      >
        <Disc className="w-4 h-4" />
      </button>

      {/* Track title */}
      <div onClick={onOpenSoundStudio} className="cursor-pointer max-w-[140px] pr-1">
        <p className="text-[11px] font-medium text-white/95 truncate leading-tight">
          {currentTrack.title}
        </p>
        <p className="text-[9px] text-white/50 truncate">
          {isMusicPlaying ? 'Playing' : 'Paused'} • {currentTrack.artist}
        </p>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-0.5">
        <button
          onClick={handleTogglePlay}
          className="w-7 h-7 rounded-full bg-white/90 hover:bg-white text-black flex items-center justify-center font-bold transition-transform hover:scale-105"
          title={isMusicPlaying ? 'Pause Music' : 'Play Soundtrack'}
        >
          {isMusicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
        </button>

        <button
          onClick={handleNextTrack}
          className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          title="Next Track"
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onOpenSoundStudio}
          className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          title="Sound FX & Ticking Studio"
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
