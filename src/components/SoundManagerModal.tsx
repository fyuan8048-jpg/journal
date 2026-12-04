import React, { useState, useEffect } from 'react';
import {
  X,
  Music,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Plus,
  Trash2,
  Upload,
  Disc,
  Check,
  Radio,
  Film,
  Clock,
  Sparkles,
  Loader2,
  CloudRain,
  Flame,
  BookOpen,
} from 'lucide-react';
import { soundEngine, type SoundEffectType, type MusicTrack, BUILTIN_MUSIC_TRACKS } from '../audio/soundEngine';
import {
  type AppMode,
  type AmbientLayerId,
  type AmbientMixState,
  type AudioFxSettings,
  DEFAULT_AMBIENT_MIX,
  DEFAULT_AUDIO_FX,
} from '../utils/countdown';
import { useAuth } from '../context/AuthContext';
import { get, set as idbSet, del as idbDel } from 'idb-keyval';
import { parseMediaUrl, fetchLinkMetadata, type ParsedMedia } from '../utils/mediaUrlParser';
import { createLiveObjectUrl, isLiveBlobUrl } from '../utils/mediaStorage';
import { AudioFxControls } from './AudioFxControls';

interface SoundManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  appMode?: AppMode;
  soundType: SoundEffectType;
  setSoundType: (type: SoundEffectType) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isClockMuted?: boolean;
  onToggleClockMute?: () => void;
  musicVolume?: number;
  setMusicVolume?: (vol: number) => void;
  currentTrack: MusicTrack;
  setCurrentTrack: (track: MusicTrack) => void;
  isMusicPlaying: boolean;
  setIsMusicPlaying: (playing: boolean) => void;
  musicFx?: AudioFxSettings;
  onChangeMusicFx?: (fx: AudioFxSettings) => void;
  isMusicCorsBlocked?: boolean;
  onAudioInteraction?: () => void;
  ambientMix?: AmbientMixState;
  onChangeAmbientMix?: (mix: AmbientMixState) => void;
}

const STORAGE_KEY_CUSTOM_TRACKS = 'avengers_clock_custom_tracks_v2';

export const SoundManagerModal: React.FC<SoundManagerModalProps> = ({
  isOpen,
  onClose,
  appMode = 'countdown',
  soundType,
  setSoundType,
  isMuted,
  onToggleMute,
  isClockMuted = false,
  onToggleClockMute,
  musicVolume,
  setMusicVolume,
  currentTrack,
  setCurrentTrack,
  isMusicPlaying,
  setIsMusicPlaying,
  musicFx = DEFAULT_AUDIO_FX,
  onChangeMusicFx,
  isMusicCorsBlocked = false,
  onAudioInteraction,
  ambientMix = DEFAULT_AMBIENT_MIX,
  onChangeAmbientMix,
}) => {
  const { currentUser, updatePreferences, addCustomMusicTrack } = useAuth();
  const isPomodoro = appMode === 'pomodoro';
  const [activeTab, setActiveTab] = useState<'music' | 'ticks' | 'ambient'>('music');

  // Custom Track Upload Form
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackUrl, setTrackUrl] = useState('');
  const [customTracks, setCustomTracks] = useState<MusicTrack[]>([]);
  const [detectedTrackMedia, setDetectedTrackMedia] = useState<ParsedMedia | null>(null);
  const [isFetchingTrackMeta, setIsFetchingTrackMeta] = useState(false);
  const [musicVol, setMusicVol] = useState(musicVolume ?? soundEngine.getMusicVolume());
  const [tickVol, setTickVol] = useState(soundEngine.getClockVolume());
  const [error, setError] = useState('');
  const [clockSoundNotice, setClockSoundNotice] = useState('');

  useEffect(() => {
    if (typeof musicVolume === 'number') {
      setMusicVol(musicVolume);
    }
  }, [musicVolume]);

  useEffect(() => {
    if (isOpen) {
      setTickVol(soundEngine.getClockVolume());
      setMusicVol(musicVolume ?? soundEngine.getMusicVolume());
    }
  }, [isOpen, musicVolume]);

  const persistTickType = (nextType: SoundEffectType) => {
    if (isPomodoro) updatePreferences({ pomodoroSoundType: nextType });
    else updatePreferences({ soundType: nextType });
  };

  const persistTrackSelection = (track: MusicTrack, playing: boolean) => {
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

  const handleMatchAsClockSound = (url: string, name: string, track?: MusicTrack) => {
    if (url.startsWith('synthetic:')) {
      const mappedType: SoundEffectType = 'doomsday';
      setSoundType(mappedType);
      soundEngine.setSoundType(mappedType);
      persistTickType(mappedType);
      soundEngine.playTick();
      setClockSoundNotice(`"${name}" synced with Doomsday Chronometer Tick.`);
      setTimeout(() => setClockSoundNotice(''), 4000);
      return;
    }
    if (track?.isYouTube || track?.isSpotify || !url) {
      setClockSoundNotice('YouTube/Spotify streams play as Soundtrack Music; upload an MP3/WAV/MP4 file for custom clock ticks.');
      setTimeout(() => setClockSoundNotice(''), 4000);
      return;
    }
    soundEngine.setCustomTickAudio(url, name);
    setSoundType('custom');
    persistTickType('custom');
    soundEngine.playTick();
    setClockSoundNotice(`"${name}" is now active as your Clock Ticking Sound!`);
    setTimeout(() => setClockSoundNotice(''), 4000);
  };

  const handleUploadAndMatchClockSound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideo = file.type.startsWith('video/') || !!file.name.match(/\.(mp4|webm|mov|mkv|avi|m4v)$/i);
    const isAudio = file.type.startsWith('audio/') || !!file.name.match(/\.(mp3|wav|ogg|flac|aac|m4a)$/i);

    if (!isVideo && !isAudio) {
      setError('Please upload an audio file (MP3, WAV, OGG) or video file (MP4, WEBM)');
      return;
    }

    const objectUrl = createLiveObjectUrl(file);
    const soundName = file.name.replace(/\.[^/.]+$/, '');
    const trackId = `custom_tick_${Date.now()}`;

    soundEngine.init(true);
    handleMatchAsClockSound(objectUrl, soundName);

    try {
      await idbSet(`media_blob_${trackId}`, file);
    } catch {}

    const newTrack: MusicTrack = {
      id: trackId,
      title: soundName,
      artist: currentUser?.username || 'Custom Clock Audio',
      url: objectUrl,
      isCustom: true,
      isVideo,
      fileType: file.type,
    };
    const updated = [newTrack, ...customTracks];
    setCustomTracks(updated);
    addCustomMusicTrack(newTrack);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_TRACKS, JSON.stringify(updated.map(t => ({ ...t, url: '' }))));
    } catch {}

    setError('');
  };

  // Re-hydrate custom tracks on load from IndexedDB or stored web/YouTube URLs
  useEffect(() => {
    try {
      const savedMetadata = localStorage.getItem(STORAGE_KEY_CUSTOM_TRACKS);
      if (savedMetadata) {
        const parsed: MusicTrack[] = JSON.parse(savedMetadata);
        Promise.all(
          parsed.map(async (t) => {
            if (t.isCustom && (!t.url || t.url === '') && !t.isYouTube) {
              try {
                const blob = await get(`media_blob_${t.id}`);
                if (blob instanceof Blob) {
                  return { ...t, url: createLiveObjectUrl(blob) };
                }
              } catch {}
            }
            return t;
          })
        ).then(rehydrated => {
          setCustomTracks(rehydrated);
        });
      }
    } catch {}
  }, []);

  if (!isOpen) return null;

  const allTracks = [...BUILTIN_MUSIC_TRACKS, ...customTracks];

  const handleSelectTrack = async (track: MusicTrack) => {
    soundEngine.init(true);
    onAudioInteraction?.();
    let playable = track;
    const needsBlobHydration =
      track.isCustom &&
      !track.isYouTube &&
      !track.isSpotify &&
      !track.url.startsWith('synthetic:') &&
      (!track.url || (track.url.startsWith('blob:') && !isLiveBlobUrl(track.url)));
    if (needsBlobHydration) {
      try {
        const blob = await get(`media_blob_${track.id}`);
        if (blob instanceof Blob) {
          playable = { ...track, url: createLiveObjectUrl(blob) };
          setCustomTracks(prev => prev.map(item => (item.id === track.id ? playable : item)));
        }
      } catch {}
    }
    setCurrentTrack(playable);
    soundEngine.playTrack(playable);
    setIsMusicPlaying(true);
    persistTrackSelection(playable, true);
    soundEngine.playSelect();
  };

  const handleTogglePlay = async () => {
    soundEngine.init(true);
    onAudioInteraction?.();
    const next = !isMusicPlaying;
    if (!next) {
      setIsMusicPlaying(false);
      soundEngine.pauseMusic();
      persistTrackSelection(currentTrack, false);
      return;
    }

    let playable = currentTrack;
    const needsBlobHydration =
      currentTrack.isCustom &&
      !currentTrack.isYouTube &&
      !currentTrack.isSpotify &&
      !currentTrack.url.startsWith('synthetic:') &&
      (!currentTrack.url || (currentTrack.url.startsWith('blob:') && !isLiveBlobUrl(currentTrack.url)));
    if (needsBlobHydration) {
      try {
        const blob = await get(`media_blob_${currentTrack.id}`);
        if (blob instanceof Blob) {
          playable = { ...currentTrack, url: createLiveObjectUrl(blob) };
          setCurrentTrack(playable);
        }
      } catch {}
    }
    setIsMusicPlaying(true);
    soundEngine.playTrack(playable);
    persistTrackSelection(playable, true);
  };

  // Listen to track URL changes to auto-detect YouTube / Spotify and autofill title/artist
  const handleTrackUrlChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTrackUrl(val);
    if (!val.trim()) {
      setDetectedTrackMedia(null);
      return;
    }
    const parsed = parseMediaUrl(val);
    setDetectedTrackMedia(parsed);

    if (parsed.type === 'youtube' && parsed.id) {
      setIsFetchingTrackMeta(true);
      try {
        const meta = await fetchLinkMetadata(val);
        if (!trackTitle || trackTitle.startsWith('YouTube:')) {
          setTrackTitle(meta.title);
        }
        if (!trackArtist) {
          setTrackArtist(meta.author);
        }
      } catch {}
      setIsFetchingTrackMeta(false);
    }
  };

  const handleAddUrlTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackUrl.trim()) {
      setError('Please provide a media stream URL, YouTube, or Spotify link');
      return;
    }

    const trimmed = trackUrl.trim();
    const parsed = parseMediaUrl(trimmed);
    const isYouTube = parsed.type === 'youtube';
    const isSpotify = parsed.type === 'spotify';
    const youTubeId = isYouTube ? parsed.id : undefined;
    const isVideo = isYouTube || parsed.type === 'video' || !!trimmed.match(/\.(mp4|webm|mov|mkv|m4v)/i);
    const title = trackTitle.trim() || parsed.defaultTitle || (isVideo ? 'Web Video Soundtrack' : 'Web Audio Stream');
    const artist =
      trackArtist.trim() ||
      (isYouTube ? 'YouTube Soundtrack' : isSpotify ? 'Spotify Playlist' : (currentUser?.username || 'Web Stream'));

    const newTrack: MusicTrack = {
      id: `custom_music_${Date.now()}`,
      title,
      artist,
      url: trimmed,
      isCustom: true,
      isVideo,
      isYouTube,
      youTubeId,
      isSpotify,
      spotifyEmbedUrl: isSpotify ? parsed.embedUrl : undefined,
    };

    const updated = [newTrack, ...customTracks];
    setCustomTracks(updated);
    addCustomMusicTrack(newTrack);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_TRACKS, JSON.stringify(updated.map(t => ({
        ...t,
        url: t.url.startsWith('blob:') ? '' : t.url
      }))));
    } catch {}

    handleSelectTrack(newTrack);
    setTrackTitle('');
    setTrackArtist('');
    setTrackUrl('');
    setDetectedTrackMedia(null);
    setError('');
  };

  const handleUploadMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideo = file.type.startsWith('video/') || !!file.name.match(/\.(mp4|webm|mov|mkv|avi|m4v)$/i);
    const isAudio = file.type.startsWith('audio/') || !!file.name.match(/\.(mp3|wav|ogg|flac|aac|m4a)$/i);

    if (!isVideo && !isAudio) {
      setError('Please upload an audio file (MP3, WAV, OGG) or video file (MP4, WEBM, MOV, MKV)');
      return;
    }

    const objectUrl = createLiveObjectUrl(file);
    const trackId = `custom_media_${Date.now()}`;
    const newTrack: MusicTrack = {
      id: trackId,
      title: file.name.replace(/\.[^/.]+$/, ''),
      artist: isVideo
        ? `${currentUser?.username || 'Custom'} • Video Audio Track`
        : (currentUser?.username || 'Uploaded Audio'),
      url: objectUrl,
      isCustom: true,
      isVideo,
      fileType: file.type,
    };

    // Start playback synchronously inside the file picker event before awaiting IndexedDB
    soundEngine.init(true);
    void handleSelectTrack(newTrack);

    const updated = [newTrack, ...customTracks];
    setCustomTracks(updated);
    addCustomMusicTrack(newTrack);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_TRACKS, JSON.stringify(updated.map(t => ({ ...t, url: '' }))));
    } catch {}
    setError('');

    // Store binary in IndexedDB for persistence across restarts
    try {
      await idbSet(`media_blob_${trackId}`, file);
    } catch (err) {
      console.warn('Failed to store media blob in IndexedDB:', err);
    }
  };

  const handleDeleteCustomTrack = async (trackId: string) => {
    try {
      await idbDel(`media_blob_${trackId}`);
    } catch {}
    const updated = customTracks.filter(t => t.id !== trackId);
    setCustomTracks(updated);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_TRACKS, JSON.stringify(updated.map(t => ({ ...t, url: '' }))));
    } catch {}
  };

  const handleUploadCustomTick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    soundEngine.init(true);
    const objectUrl = createLiveObjectUrl(file);
    soundEngine.setCustomTickAudio(objectUrl);
    setSoundType('custom');
    persistTickType('custom');
    soundEngine.playTick();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/25 backdrop-blur-[2px] animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full sm:max-w-xl h-[88dvh] sm:h-full flex flex-col rounded-t-3xl sm:rounded-none bg-neutral-950/90 border-t sm:border-t-0 sm:border-l border-white/15 backdrop-blur-2xl shadow-[-16px_0_60px_rgba(0,0,0,0.75)] text-white overflow-hidden animate-sheet-up sm:animate-slide-left">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300">
              <Music className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black font-display text-white">
                  Audio &amp; Soundtrack Studio
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                    isPomodoro
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                      : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                  }`}
                >
                  {isPomodoro ? 'Cozy Focus' : 'Countdown'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Separate soundtracks &amp; ticks saved independently for {isPomodoro ? 'Pomodoro' : 'Countdown'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close Sound Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center gap-2 px-6 py-3 border-b border-white/5 bg-neutral-900/40 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('music')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              activeTab === 'music'
                ? 'bg-emerald-500 text-black shadow-[0_0_12px_rgba(0,255,136,0.3)]'
                : 'text-neutral-300 hover:bg-white/5'
            }`}
          >
            🎵 Soundtracks
          </button>
          <button
            onClick={() => setActiveTab('ambient')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              activeTab === 'ambient'
                ? 'bg-amber-400 text-black shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                : 'text-neutral-300 hover:bg-white/5'
            }`}
          >
            🌧️ Cozy Ambient
          </button>
          <button
            onClick={() => setActiveTab('ticks')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              activeTab === 'ticks'
                ? 'bg-emerald-500 text-black shadow-[0_0_12px_rgba(0,255,136,0.3)]'
                : 'text-neutral-300 hover:bg-white/5'
            }`}
          >
            ⏱️ Clock Ticks
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: MUSIC & SOUNDTRACK */}
          {activeTab === 'music' && (
            <div className="space-y-6">
              {clockSoundNotice && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/80 border border-emerald-500/60 text-emerald-200 text-xs font-bold flex items-center gap-2 animate-fade-in shadow-[0_0_20px_rgba(0,255,136,0.3)]">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{clockSoundNotice}</span>
                </div>
              )}
              {/* Active Now Playing Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/60 to-black border border-emerald-500/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className={`w-12 h-12 rounded-xl bg-black border border-emerald-500/50 flex items-center justify-center text-emerald-400 ${isMusicPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }}>
                    <Disc className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                        {isMusicPlaying ? 'NOW PLAYING' : 'PAUSED'}
                      </span>
                      {isMuted && (
                        <button
                          type="button"
                          onClick={onToggleMute}
                          className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/50 text-[10px] font-bold uppercase tracking-wider text-rose-300 hover:bg-rose-500/30 transition-colors"
                        >
                          Muted — Unmute
                        </button>
                      )}
                    </div>
                    <h3 className="font-black text-sm sm:text-base text-white">{currentTrack.title}</h3>
                    <p className="text-xs text-neutral-400">{currentTrack.artist}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                  <button
                    onClick={() => { void handleTogglePlay(); }}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(0,255,136,0.4)]"
                  >
                    {isMusicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{isMusicPlaying ? 'Pause' : 'Play Theme'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMatchAsClockSound(currentTrack.url, currentTrack.title, currentTrack)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/60 hover:bg-emerald-950/80 border border-emerald-500/50 hover:border-emerald-400 text-emerald-300 font-bold text-xs transition-all shadow-md"
                    title="Match this soundtrack to play on every clock tick"
                  >
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Set as Clock Tick</span>
                  </button>
                </div>
              </div>

              {/* Music Volume & Mute Control */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    onClick={onToggleMute}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                      isMuted
                        ? 'bg-rose-950 border border-rose-500 text-rose-300'
                        : 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-300'
                    }`}
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    <span>{isMuted ? 'Music Muted' : 'Music Unmuted'}</span>
                  </button>
                  <span className="text-xs font-bold text-white">Music Volume</span>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : musicVol}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      setMusicVol(val);
                      soundEngine.setMusicVolume(val);
                      if (setMusicVolume) setMusicVolume(val);
                      updatePreferences(isPomodoro ? { pomodoroMusicVolume: val } : { musicVolume: val });
                    }}
                    className="w-full sm:w-64 accent-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-neutral-400 w-12 text-right">
                    {isMuted ? 'Muted' : `${Math.round(musicVol * 100)}%`}
                  </span>
                </div>
              </div>

              {/* Music Audio FX: Slowed, Reverb, Bass Boost, 8D Orbit */}
              {onChangeMusicFx && (
                <div className="p-4 sm:p-5 rounded-2xl bg-white/5 border border-white/10">
                  <AudioFxControls
                    fx={musicFx}
                    onChange={(nextFx) => {
                      onAudioInteraction?.();
                      onChangeMusicFx(nextFx);
                    }}
                    accent={isPomodoro ? 'amber' : 'emerald'}
                    title="Music Audio FX • Slowed, Reverb & Bass"
                    speedOnly={Boolean(currentTrack.isYouTube)}
                    limitationNote={
                      currentTrack.isSpotify
                        ? 'Spotify embed controls its own playback — choose a local, uploaded, or built-in track for Speed, Reverb & Bass.'
                        : currentTrack.isYouTube
                        ? 'YouTube track active: Speed (0.5×–2×) applies on non-live videos; Reverb, Bass & 8D work on uploaded, web & built-in tracks.'
                        : isMusicCorsBlocked
                        ? 'External audio host blocks Web Audio CORS — Speed & Pitch apply; Reverb & Bass bypassed.'
                        : undefined
                    }
                  />
                </div>
              )}

              {/* Add Custom Music Track */}
              <div className="p-5 rounded-2xl bg-neutral-900/80 border border-white/10 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-widest text-emerald-400 flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Add Custom Music Track
                </h4>

                {error && (
                  <p className="text-xs text-rose-400 bg-rose-950/40 p-2 rounded-lg border border-rose-500/30">
                    {error}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* File Upload (Audio & Video Formats) */}
                  <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-neutral-700 hover:border-emerald-500 rounded-xl cursor-pointer bg-black/40 hover:bg-emerald-950/20 transition-all text-center group">
                    <div className="flex items-center gap-2 text-neutral-400 group-hover:text-emerald-400 mb-1.5">
                      <Upload className="w-5 h-5" />
                      <Film className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-white">Upload Audio or Video File</span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">
                      MP3, WAV, MP4, WEBM, MOV, MKV, FLAC
                    </span>
                    <span className="text-[9px] text-emerald-400 font-mono mt-1 font-semibold">
                      ★ Extracts soundtrack directly from video
                    </span>
                    <input
                      type="file"
                      accept="audio/*,video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v,.mp3,.wav,.ogg,.aac,.flac"
                      onChange={handleUploadMediaFile}
                      className="hidden"
                    />
                  </label>

                  {/* URL Input (Audio, Video stream or YouTube) */}
                  <form onSubmit={handleAddUrlTrack} className="space-y-2 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-neutral-300">Add Web, YouTube or Spotify URL</span>
                      {detectedTrackMedia && (
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                          detectedTrackMedia.type === 'youtube'
                            ? 'bg-rose-950 border border-rose-500/50 text-rose-300'
                            : detectedTrackMedia.type === 'spotify'
                            ? 'bg-green-950 border border-green-500/50 text-green-300'
                            : detectedTrackMedia.type === 'video'
                            ? 'bg-violet-950 border border-violet-500/50 text-violet-300'
                            : 'bg-emerald-950 border border-emerald-500/50 text-emerald-300'
                        }`}>
                          {detectedTrackMedia.type === 'youtube'
                            ? '▶ YouTube Audio'
                            : detectedTrackMedia.type === 'spotify'
                            ? '🎧 Spotify Playlist'
                            : detectedTrackMedia.type === 'video'
                            ? '🎬 Video OST'
                            : '🎵 Web Audio'}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="url"
                        placeholder="Paste YouTube, Spotify, or MP3/MP4 URL"
                        value={trackUrl}
                        onChange={handleTrackUrlChange}
                        className="w-full px-3 py-1.5 pr-8 rounded-lg bg-black border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                      />
                      {isFetchingTrackMeta && (
                        <Loader2 className="absolute right-2.5 top-2 w-3.5 h-3.5 text-emerald-400 animate-spin" />
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Track Title (autofilled for YouTube)"
                      value={trackTitle}
                      onChange={e => setTrackTitle(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-black border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      placeholder="Artist / Channel (optional)"
                      value={trackArtist}
                      onChange={e => setTrackArtist(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-black border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-all shadow-[0_0_12px_rgba(0,255,136,0.3)]"
                    >
                      Add &amp; Play Soundtrack
                    </button>
                  </form>
                </div>
              </div>

              {/* Playlist Tracks List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Available Soundtracks & Themes ({allTracks.length})
                </h4>

                <div className="space-y-2">
                  {allTracks.map(t => {
                    const isSelected = currentTrack.id === t.id;
                    return (
                      <div
                        key={t.id}
                        onClick={() => handleSelectTrack(t)}
                        className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500 text-white'
                            : 'bg-white/5 border-white/10 hover:border-white/25 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold shrink-0 ${
                              isSelected ? 'bg-emerald-500 text-black' : 'bg-white/10 text-neutral-400'
                            }`}
                          >
                            {isSelected && isMusicPlaying ? (
                              <Radio className="w-4 h-4 animate-pulse" />
                            ) : t.isYouTube ? (
                              <Play className="w-4 h-4 text-rose-400" />
                            ) : t.isVideo ? (
                              <Film className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs sm:text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md">
                                {t.title}
                              </p>
                              {t.isYouTube && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/40 text-[9px] text-rose-300 font-bold uppercase shrink-0 flex items-center gap-0.5">
                                  ▶ YOUTUBE
                                </span>
                              )}
                              {t.isSpotify && (
                                <span className="px-1.5 py-0.5 rounded bg-green-950/80 border border-green-500/40 text-[9px] text-green-300 font-bold uppercase shrink-0 flex items-center gap-0.5">
                                  🎧 SPOTIFY
                                </span>
                              )}
                              {!t.isYouTube && t.isVideo && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-500/40 text-[9px] text-sky-300 font-bold uppercase shrink-0">
                                  VIDEO OST
                                </span>
                              )}
                              {!t.isYouTube && t.isCustom && !t.isVideo && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-[9px] text-emerald-300 font-bold uppercase shrink-0">
                                  AUDIO
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-neutral-400 truncate">{t.artist}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMatchAsClockSound(t.url, t.title, t);
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all flex items-center gap-1 border ${
                              soundType === 'custom' && soundEngine.getCustomTickAudioName() === t.title
                                ? 'bg-emerald-500 text-black border-emerald-400 shadow-[0_0_10px_rgba(0,255,136,0.4)]'
                                : 'bg-black/50 hover:bg-emerald-950 text-neutral-300 hover:text-emerald-300 border-white/10 hover:border-emerald-500/40'
                            }`}
                            title="Set this track sound for the countdown clock"
                          >
                            <Clock className="w-3 h-3" />
                            <span>{soundType === 'custom' && soundEngine.getCustomTickAudioName() === t.title ? 'Clock Tick Active' : 'Match Clock'}</span>
                          </button>

                          {t.isCustom && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCustomTrack(t.id);
                              }}
                              className="p-1.5 rounded hover:bg-rose-600 text-neutral-400 hover:text-white transition-colors"
                              title="Delete custom track"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${
                              isSelected ? 'bg-emerald-500 text-black' : 'bg-white/10 text-neutral-300'
                            }`}
                          >
                            {isSelected ? (isMusicPlaying ? 'Active' : 'Selected') : 'Select'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CLOCK TICKING SOUND EFFECTS */}
          {activeTab === 'ticks' && (
            <div className="space-y-6">
              {/* Active Matched Clock Sound Notification Banner */}
              {clockSoundNotice && (
                <div className="p-3.5 rounded-2xl bg-emerald-950/80 border border-emerald-500/60 text-emerald-200 text-xs font-bold flex items-center gap-2 animate-fade-in shadow-[0_0_20px_rgba(0,255,136,0.3)]">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{clockSoundNotice}</span>
                </div>
              )}

              {/* Current Active Tick Audio Status Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-neutral-900 to-black border border-emerald-500/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-emerald-950/80 border border-emerald-500/50 flex items-center justify-center text-emerald-400">
                    <Clock className="w-6 h-6 animate-pulse" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                      CURRENT CLOCK TICKING PROFILE
                    </span>
                    <h4 className="text-sm sm:text-base font-black text-white">
                      {soundType === 'custom'
                        ? `Custom Matched: "${soundEngine.getCustomTickAudioName()}"`
                        : soundType === 'doomsday'
                        ? 'Official Avengers Doomsday Tick'
                        : soundType === 'heartbeat'
                        ? 'Dramatic Tension Heartbeat'
                        : soundType === 'grandfather'
                        ? 'Grandfather Mechanical Escapement'
                        : soundType === 'tachyon'
                        ? 'Tachyon Hologram Pulse'
                        : soundType === 'wooden_tap'
                        ? 'Cozy Wooden Tap'
                        : soundType === 'felt_piano'
                        ? 'Soft Felt Piano Note'
                        : soundType === 'raindrop'
                        ? 'Gentle Raindrop Pulse'
                        : 'Muted / Silent'}
                    </h4>
                    <p className="text-[11px] text-neutral-400">Plays synchronously on every countdown second</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => soundEngine.playTick()}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(0,255,136,0.3)]"
                  >
                    🔊 Test Tick
                  </button>
                  {soundType === 'custom' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSoundType('doomsday');
                        soundEngine.setSoundType('doomsday');
                        persistTickType('doomsday');
                        soundEngine.playTick();
                      }}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white text-xs font-bold transition-all"
                    >
                      Use Doomsday Default
                    </button>
                  )}
                </div>
              </div>

              {/* Match Any Uploaded Sound for Clock Dropzone */}
              <div className="p-5 rounded-2xl bg-neutral-900/90 border-2 border-dashed border-emerald-500/50 hover:border-emerald-400 transition-all space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Upload className="w-5 h-5 text-emerald-400" />
                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider">
                        Match Any Sound / Video for Clock Ticking
                      </h4>
                      <p className="text-[11px] text-neutral-400">
                        Upload any personal MP3, WAV, or Video. It is automatically matched &amp; plays on every tick!
                      </p>
                    </div>
                  </div>
                  <label className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider cursor-pointer transition-all shadow-[0_0_15px_rgba(0,255,136,0.4)]">
                    Browse &amp; Match
                    <input
                      type="file"
                      accept="audio/*,video/*,.mp3,.wav,.ogg,.flac,.mp4,.webm,.m4a"
                      onChange={handleUploadAndMatchClockSound}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              {/* Master Mute & Volume */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between gap-4">
                <button
                  onClick={onToggleClockMute || onToggleMute}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                    isClockMuted
                      ? 'bg-rose-950 border border-rose-500 text-rose-300'
                      : 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-300'
                  }`}
                >
                  {isClockMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  <span>{isClockMuted ? 'Clock Muted' : 'Clock Unmuted'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-neutral-400">Tick Volume:</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={tickVol}
                    onChange={e => {
                      const val = parseFloat(e.target.value);
                      setTickVol(val);
                      soundEngine.setClockVolume(val);
                      updatePreferences(isPomodoro ? { pomodoroClockVolume: val } : { volume: val });
                    }}
                    className="w-32 sm:w-48 accent-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-mono text-neutral-400 w-10 text-right">
                    {Math.round(tickVol * 100)}%
                  </span>
                </div>
              </div>

              {/* Ticking Sound Options */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Select Ticking Profile
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      id: 'doomsday',
                      label: '⚡ Avengers Doomsday Tick (Official YouTube)',
                      desc: 'Dual-layer metallic impact with 50Hz sub-bass resonant chamber thud.',
                    },
                    {
                      id: 'heartbeat',
                      label: '💓 Dramatic Tension Heartbeat',
                      desc: 'Deep biological dub-dub pulse building suspense.',
                    },
                    {
                      id: 'grandfather',
                      label: '🕰️ Grandfather Clock Escapement',
                      desc: 'Authentic mechanical brass and timber pendulum ticking.',
                    },
                    {
                      id: 'tachyon',
                      label: '📡 Tachyon Hologram Pulse',
                      desc: 'High-frequency chronometer beam click.',
                    },
                    {
                      id: 'wooden_tap',
                      label: '🪵 Cozy Rosewood Tap',
                      desc: 'Soft low-fatigue desk clock tap ideal for studying.',
                    },
                    {
                      id: 'felt_piano',
                      label: '🎹 Soft Felt Piano',
                      desc: 'Gentle muted upright felt pulse with warm decay.',
                    },
                    {
                      id: 'raindrop',
                      label: '💧 Gentle Raindrop Pulse',
                      desc: 'Soft calming water-drop cadence for quiet focus.',
                    },
                    {
                      id: 'none',
                      label: '🔇 Muted / Silent',
                      desc: 'Disable ticking while keeping music soundtrack playing.',
                    }
                  ].map(item => {
                    const isSelected = soundType === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          setSoundType(item.id as SoundEffectType);
                          soundEngine.setSoundType(item.id as SoundEffectType);
                          persistTickType(item.id as SoundEffectType);
                          if (item.id !== 'none') {
                            soundEngine.playTick();
                          }
                        }}
                        className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500 text-white shadow-[0_0_15px_rgba(0,255,136,0.2)]'
                            : 'bg-white/5 border-white/10 hover:border-white/20 text-neutral-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <h5 className="font-bold text-xs sm:text-sm text-white">{item.label}</h5>
                          {isSelected && <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />}
                        </div>
                        <p className="text-[11px] text-neutral-400">{item.desc}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Upload Custom Tick Sound */}
                <div className="pt-2">
                  <label className="flex items-center justify-between p-4 border border-dashed border-neutral-700 hover:border-emerald-500 rounded-2xl cursor-pointer bg-neutral-900/60 hover:bg-emerald-950/20 transition-all">
                    <div className="flex items-center gap-3">
                      <Upload className="w-5 h-5 text-emerald-400" />
                      <div>
                        <p className="text-xs font-bold text-white">Upload Custom Ticking Sound Effect</p>
                        <p className="text-[10px] text-neutral-400">Use any personal WAV, MP3 or short SFX for each second</p>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black font-bold text-xs">
                      Browse File
                    </span>
                    <input type="file" accept="audio/*" onChange={handleUploadCustomTick} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: COZY AMBIENT MIXER */}
          {activeTab === 'ambient' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-amber-950/25 border border-amber-400/30 space-y-2">
                <h4 className="text-xs sm:text-sm font-bold text-amber-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  Layerable Cozy Study Soundscapes
                </h4>
                <p className="text-[11px] text-neutral-300">
                  Blend rain, fireplace crackle, vinyl warmth, and distant library air underneath any YouTube Lofi stream or uploaded track.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { label: '🌧️ Rainy Desk', mix: { rain: 0.42, fireplace: 0, vinyl: 0.16, library: 0.12 } },
                  { label: '🔥 Cabin Hearth', mix: { rain: 0.18, fireplace: 0.45, vinyl: 0.12, library: 0 } },
                  { label: '📚 Library Night', mix: { rain: 0.15, fireplace: 0.1, vinyl: 0, library: 0.38 } },
                  { label: '🔇 Silence All', mix: DEFAULT_AMBIENT_MIX },
                ].map((scene) => (
                  <button
                    key={scene.label}
                    type="button"
                    onClick={() => {
                      soundEngine.playSelect();
                      onChangeAmbientMix?.({ ...scene.mix });
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-amber-400/20 border border-white/10 hover:border-amber-300/40 text-xs font-medium text-neutral-200 transition-all"
                  >
                    {scene.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {(
                  [
                    {
                      id: 'rain',
                      label: 'Rain on Windowpane',
                      desc: 'Filtered pink rainfall with soft swelling waves',
                      icon: <CloudRain className="w-4 h-4 text-sky-300" />,
                    },
                    {
                      id: 'fireplace',
                      label: 'Crackling Fireplace',
                      desc: 'Deep hearth warmth and soft dry wood crackles',
                      icon: <Flame className="w-4 h-4 text-amber-300" />,
                    },
                    {
                      id: 'vinyl',
                      label: 'Warm Lo-Fi Vinyl',
                      desc: 'Gentle vintage record warmth',
                      icon: <Disc className="w-4 h-4 text-rose-300" />,
                    },
                    {
                      id: 'library',
                      label: 'Quiet Study Library',
                      desc: 'Soft muffled nocturnal reading room atmosphere',
                      icon: <BookOpen className="w-4 h-4 text-emerald-300" />,
                    },
                  ] as { id: AmbientLayerId; label: string; desc: string; icon: React.ReactNode }[]
                ).map((layer) => {
                  const val = ambientMix[layer.id] || 0;
                  return (
                    <div
                      key={layer.id}
                      className={`p-4 rounded-2xl border transition-all ${
                        val > 0.01
                          ? 'bg-amber-950/20 border-amber-400/35'
                          : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5">
                          {layer.icon}
                          <div>
                            <p className="text-xs font-bold text-white">{layer.label}</p>
                            <p className="text-[10px] text-neutral-400">{layer.desc}</p>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-amber-200">
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.02"
                        value={val}
                        onChange={(e) =>
                          onChangeAmbientMix?.({
                            ...ambientMix,
                            [layer.id]: parseFloat(e.target.value),
                          })
                        }
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 bg-black/60 flex items-center justify-between text-xs text-neutral-400">
          <span>Audio is synthesized and streamed in zero latency.</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold transition-colors shadow-[0_0_12px_rgba(0,255,136,0.3)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
