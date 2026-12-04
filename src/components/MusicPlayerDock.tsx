import React, { useState } from 'react';
import { Play, Pause, SkipForward, Disc, Sliders, VolumeX, Sparkles, ChevronUp, ChevronDown } from 'lucide-react';
import { type MusicTrack, soundEngine, BUILTIN_MUSIC_TRACKS } from '../audio/soundEngine';
import { DEFAULT_AUDIO_FX, isAudioFxActive, type AppMode, type AudioFxSettings } from '../utils/countdown';
import { useAuth } from '../context/AuthContext';
import { get as idbGet } from 'idb-keyval';
import { createLiveObjectUrl, isLiveBlobUrl } from '../utils/mediaStorage';
import { AudioFxControls } from './AudioFxControls';

interface MusicPlayerDockProps {
  appMode?: AppMode;
  currentTrack: MusicTrack;
  setCurrentTrack: (track: MusicTrack) => void;
  isMusicPlaying: boolean;
  setIsMusicPlaying: (playing: boolean) => void;
  isMusicMuted?: boolean;
  onToggleMusicMuted?: () => void;
  musicFx?: AudioFxSettings;
  onChangeMusicFx?: (fx: AudioFxSettings) => void;
  isMusicCorsBlocked?: boolean;
  onAudioInteraction?: () => void;
  onOpenSoundStudio: () => void;
  isHudVisible?: boolean;
  onHudHoverChange?: (hovering: boolean) => void;
}

export const MusicPlayerDock: React.FC<MusicPlayerDockProps> = ({
  appMode = 'countdown',
  currentTrack,
  setCurrentTrack,
  isMusicPlaying,
  setIsMusicPlaying,
  isMusicMuted = false,
  onToggleMusicMuted,
  musicFx = DEFAULT_AUDIO_FX,
  onChangeMusicFx,
  isMusicCorsBlocked = false,
  onAudioInteraction,
  onOpenSoundStudio,
  isHudVisible = true,
  onHudHoverChange,
}) => {
  const { updatePreferences, currentUser } = useAuth();
  const isPomodoro = appMode === 'pomodoro';
  const [isFxOpen, setIsFxOpen] = useState(false);
  const fxActive = isAudioFxActive(musicFx);

  const fxLimitationNote = currentTrack.isSpotify
    ? 'Spotify embed controls its own playback — choose a local, uploaded, or built-in theme for Speed, Reverb & Bass.'
    : currentTrack.isYouTube
    ? 'YouTube track active: Speed (0.5×–2×) applies on non-live videos; Reverb, Bass & 8D work on uploaded, web & built-in tracks.'
    : isMusicCorsBlocked
    ? 'External audio host blocks Web Audio CORS — Speed & Pitch apply; Reverb & Bass bypassed.'
    : undefined;

  const persistMusicState = (track: MusicTrack, playing: boolean) => {
    if (isPomodoro) {
      updatePreferences({
        pomodoroMusicTrackId: track.id,
        pomodoroMusicYouTubeId: track.isYouTube ? track.youTubeId : undefined,
        pomodoroIsMusicPlaying: playing,
      });
    } else {
      updatePreferences({
        currentMusicTrackId: track.id,
        currentMusicYouTubeId: track.isYouTube ? track.youTubeId : undefined,
        isMusicPlaying: playing,
      });
    }
  };

  const resolvePlayableTrack = async (track: MusicTrack): Promise<MusicTrack> => {
    if (!track.isCustom || track.isYouTube || track.isSpotify || track.url.startsWith('synthetic:')) {
      return track;
    }
    if (track.url && (!track.url.startsWith('blob:') || isLiveBlobUrl(track.url))) {
      return track;
    }
    try {
      const blob = await idbGet(`media_blob_${track.id}`);
      if (blob instanceof Blob) {
        return { ...track, url: createLiveObjectUrl(blob) };
      }
    } catch {}
    return track;
  };

  const handleTogglePlay = async () => {
    soundEngine.init(true);
    onAudioInteraction?.();
    const next = !isMusicPlaying;
    if (!next) {
      setIsMusicPlaying(false);
      soundEngine.pauseMusic();
      persistMusicState(currentTrack, false);
      return;
    }

    const playable = await resolvePlayableTrack(currentTrack);
    if (playable.url !== currentTrack.url) {
      setCurrentTrack(playable);
    }
    setIsMusicPlaying(true);
    soundEngine.playTrack(playable);
    persistMusicState(playable, true);
  };

  const handleNextTrack = async () => {
    soundEngine.init(true);
    onAudioInteraction?.();
    const customTracks = currentUser?.preferences?.customMusicTracks || [];
    const allTracks = [...BUILTIN_MUSIC_TRACKS, ...customTracks];
    const currentIndex = allTracks.findIndex(t => t.id === currentTrack.id);
    const nextIndex = (currentIndex + 1) % allTracks.length;
    const rawNext = allTracks[nextIndex];
    const nextTrack = await resolvePlayableTrack(rawNext);
    setCurrentTrack(nextTrack);
    soundEngine.playTrack(nextTrack);
    setIsMusicPlaying(true);
    persistMusicState(nextTrack, true);
    soundEngine.playSelect();
  };

  return (
    <div
      onMouseEnter={() => onHudHoverChange?.(true)}
      onMouseLeave={() => onHudHoverChange?.(false)}
      className={`fixed bottom-4 right-4 z-40 hidden sm:flex flex-col items-end gap-2 select-none transition-all duration-500 motion-reduce:transition-none ${
        isHudVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
      aria-hidden={!isHudVisible}
    >
      {isFxOpen && onChangeMusicFx && (
        <div className="w-80 sm:w-[340px] max-h-[68dvh] overflow-y-auto p-3.5 rounded-2xl bg-black/55 border border-white/15 backdrop-blur-2xl shadow-[0_12px_40px_rgba(0,0,0,0.6)] text-white custom-scrollbar animate-fade-in">
          <AudioFxControls
            fx={musicFx}
            onChange={(nextFx) => {
              onAudioInteraction?.();
              onChangeMusicFx(nextFx);
            }}
            accent={isPomodoro ? 'amber' : 'emerald'}
            compact
            title="Music FX • Slowed, Reverb & Bass"
            speedOnly={Boolean(currentTrack.isYouTube)}
            limitationNote={fxLimitationNote}
          />
        </div>
      )}

      <div className="flex items-center gap-2 p-1.5 rounded-full bg-black/30 hover:bg-black/50 border border-white/10 hover:border-white/20 backdrop-blur-xl shadow-[0_8px_28px_rgba(0,0,0,0.4)] text-white transition-all duration-300">
        {/* Disc trigger */}
        <button
          onClick={onOpenSoundStudio}
          className={`w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center ${
            isPomodoro ? 'text-amber-300' : 'text-emerald-300'
          } hover:bg-white/20 transition-all ${
            isMusicPlaying ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: '6s' }}
          title={`Open ${isPomodoro ? 'Cozy Focus' : 'Countdown'} Sound & Soundtrack Studio`}
        >
          <Disc className="w-4 h-4" />
        </button>

        {/* Track title */}
        <div onClick={onOpenSoundStudio} className="cursor-pointer max-w-[150px] pr-1">
          <p className="text-[11px] font-medium text-white/95 truncate leading-tight">
            {currentTrack.title}
          </p>
          <p className="text-[9px] text-white/50 truncate">
            {currentTrack.isSpotify
              ? 'Spotify Player'
              : isMusicPlaying
              ? isMusicMuted
                ? 'Playing (Muted)'
                : 'Playing'
              : 'Paused'}{' '}
            • {currentTrack.artist}
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-0.5">
          {isMusicMuted && onToggleMusicMuted && (
            <button
              onClick={() => {
                onAudioInteraction?.();
                onToggleMusicMuted();
              }}
              className="p-1.5 rounded-full text-rose-300 bg-rose-500/20 hover:bg-rose-500/35 transition-colors"
              title="Music is muted — Click to unmute"
              aria-label="Unmute Music"
            >
              <VolumeX className="w-3.5 h-3.5" />
            </button>
          )}

          {!currentTrack.isSpotify && (
            <button
              onClick={() => { void handleTogglePlay(); }}
              className="w-7 h-7 rounded-full bg-white/90 hover:bg-white text-black flex items-center justify-center font-bold transition-transform hover:scale-105"
              title={isMusicPlaying ? 'Pause Music' : 'Play Soundtrack'}
            >
              {isMusicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
          )}

          <button
            onClick={() => { void handleNextTrack(); }}
            className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            title="Next Track"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          {onChangeMusicFx && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setIsFxOpen((prev) => !prev);
              }}
              className={`px-2 py-1 rounded-full flex items-center gap-1 text-[10px] font-mono font-bold transition-all border ${
                isFxOpen || fxActive
                  ? isPomodoro
                    ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                    : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/5 border-transparent text-white/70 hover:text-white hover:bg-white/15'
              }`}
              title="Slowed, Reverb, Bass & 8D Audio FX"
              aria-expanded={isFxOpen}
            >
              <Sparkles className="w-3 h-3" />
              <span>FX</span>
              {isFxOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          )}

          <button
            onClick={onOpenSoundStudio}
            className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            title="Sound FX & Ticking Studio"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
