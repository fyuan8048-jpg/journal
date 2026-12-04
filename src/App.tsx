import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { get as idbGet } from 'idb-keyval';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CountdownDisplay, getVerticalAlignmentClass } from './components/CountdownDisplay';
import { PomodoroDisplay } from './components/PomodoroDisplay';
import { HeaderDock } from './components/HeaderDock';
import { MobileBottomDock } from './components/MobileBottomDock';
import { AmbientMixerPopover } from './components/AmbientMixerPopover';
import { QuickBrainDumpModal } from './components/QuickBrainDumpModal';
import { BackgroundModal, type TabType as BackgroundTabType } from './components/BackgroundModal';
import { InterestModal } from './components/InterestModal';
import { CountdownModal } from './components/CountdownModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { AuthModal } from './components/AuthModal';
import { AudioUnlockBanner } from './components/AudioUnlockBanner';
import { MusicPlayerDock } from './components/MusicPlayerDock';
import { SoundManagerModal } from './components/SoundManagerModal';
import { ClockCustomizerModal } from './components/ClockCustomizerModal';
import { BackgroundVideoControls } from './components/BackgroundVideoControls';
import { NotesDrawer } from './components/NotesDrawer';
import { VisualJournalDrawer } from './components/VisualJournalDrawer';
import { CollectionsVaultModal } from './components/CollectionsVaultModal';
import { CURATED_BACKGROUNDS, getDailyBackground, type BackgroundItem, type UserInterest } from './data/curatedBackgrounds';
import { CLOCK_PRESETS, getAdaptedTheme, type ClockStylePreset } from './utils/themeAdapter';
import { soundEngine, type SoundEffectType, type MusicTrack, BUILTIN_MUSIC_TRACKS } from './audio/soundEngine';
import {
  applyMediaSpeedAndPitch,
  isNonCorsUrl,
  isSameOriginOrBlobUrl,
  snapYouTubePlaybackRate,
} from './audio/audioFxProcessor';
import {
  DEFAULT_COUNTDOWN_EVENTS,
  type CountdownEvent,
  DEFAULT_CLOCK_CUSTOM_SETTINGS,
  DEFAULT_POMODORO_CLOCK_CUSTOM_SETTINGS,
  type ClockCustomSettings,
  type AppMode,
  type PomodoroSettings,
  type AmbientMixState,
  type BackgroundPlaylistConfig,
  type AudioFxSettings,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_AMBIENT_MIX,
  DEFAULT_STUDY_STATS,
  DEFAULT_BACKGROUND_PLAYLIST_CONFIG,
  normalizeAudioFx,
} from './utils/countdown';
import { usePomodoro, type CompletedFocusSessionInfo } from './hooks/usePomodoro';
import { Eye, Minimize2, Check, Play, Volume2, X } from 'lucide-react';
import { extractYouTubeId, extractGoogleDriveId, sendYouTubeCommand, sendYouTubeListening, buildYouTubeEmbedUrl } from './utils/mediaUrlParser';
import { buildDriveSharedImageUrl, buildDriveSharedPreviewUrl, buildDriveStreamUrl } from './utils/googleDrive';
import { createLiveObjectUrl, isLiveBlobUrl } from './utils/mediaStorage';

function resolveCuratedBg(bgId?: string, interests?: UserInterest[], fallbackCozy = false): BackgroundItem {
  if (bgId) {
    const found = CURATED_BACKGROUNDS.find(b => b.id === bgId);
    if (found) return found;
  }
  if (fallbackCozy) {
    return (
      CURATED_BACKGROUNDS.find(b => b.id === 'cozy-seoul-sunrise') ||
      CURATED_BACKGROUNDS.find(b => b.id.startsWith('cozy-')) ||
      CURATED_BACKGROUNDS[0]
    );
  }
  return getDailyBackground(interests || ['doom', 'marvel'], 0);
}

function resolveTrackById(
  trackId?: string,
  customTracks?: MusicTrack[],
  youTubeId?: string,
  fallbackTrackId?: string
): MusicTrack {
  if (trackId) {
    const builtin = BUILTIN_MUSIC_TRACKS.find(t => t.id === trackId);
    if (builtin) return builtin;
    const savedCustom = customTracks?.find(t => t.id === trackId);
    if (savedCustom) return savedCustom;
  }
  if (trackId && youTubeId) {
    const ytId = youTubeId === '5qap5aO4i9A' ? 'jfKfPfyJRdk' : youTubeId;
    return {
      id: trackId,
      title: 'Custom YouTube Soundtrack',
      artist: 'YouTube Stream',
      url: `https://www.youtube.com/watch?v=${ytId}`,
      isCustom: true,
      isVideo: true,
      isYouTube: true,
      youTubeId: ytId,
    };
  }
  if (fallbackTrackId) {
    const fallback = BUILTIN_MUSIC_TRACKS.find(t => t.id === fallbackTrackId);
    if (fallback) return fallback;
  }
  return BUILTIN_MUSIC_TRACKS[0];
}

function hydrateTrackWithBlob(
  track: MusicTrack,
  onResolved: (hydrated: MusicTrack) => void
) {
  if (
    track.isCustom &&
    !track.isYouTube &&
    !track.isSpotify &&
    !track.url.startsWith('synthetic:') &&
    (!track.url || track.url.startsWith('blob:'))
  ) {
    void idbGet(`media_blob_${track.id}`)
      .then(blob => {
        if (blob instanceof Blob) {
          onResolved({ ...track, url: URL.createObjectURL(blob) });
        } else {
          onResolved(track);
        }
      })
      .catch(() => onResolved(track));
  } else {
    onResolved(track);
  }
}

function AppContent() {
  const {
    currentUser,
    updatePreferences,
    addJournalEntry,
    updateCountdownNotes,
    recordStudySession,
    driveAccessToken,
  } = useAuth();

  // Preferences from currentUser
  const preferences = currentUser?.preferences;

  // Mode: Countdown vs Cozy Focus (Pomodoro) — each maintains separate wallpaper, soundtrack & clock theme
  const [appMode, setAppMode] = useState<AppMode>(preferences?.appMode ?? 'countdown');
  const appModeRef = useRef<AppMode>(appMode);
  appModeRef.current = appMode;
  const isPomodoroMode = appMode === 'pomodoro';

  // Global feedback toast (debounced cleanly on rapid switches like pressing T)
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  // Separate Background State (Countdown vs Pomodoro)
  const [countdownBg, setCountdownBg] = useState<BackgroundItem>(() =>
    resolveCuratedBg(preferences?.activeBackgroundId, preferences?.interests, false)
  );
  const [countdownCustomUrl, setCountdownCustomUrl] = useState<string | undefined>(
    preferences?.activeCustomImageUrl
  );
  const [pomodoroBg, setPomodoroBg] = useState<BackgroundItem>(() =>
    resolveCuratedBg(preferences?.pomodoroBackgroundId, preferences?.interests, true)
  );
  const [pomodoroCustomUrl, setPomodoroCustomUrl] = useState<string | undefined>(
    preferences?.pomodoroCustomImageUrl
  );
  const activeBackground = isPomodoroMode ? pomodoroBg : countdownBg;
  const activeCustomUrl = isPomodoroMode ? pomodoroCustomUrl : countdownCustomUrl;
  const [hasVideoError, setHasVideoError] = useState(false);

  // Separate Multi-Background Loop Playlists (Countdown vs Pomodoro)
  const [countdownPlaylist, setCountdownPlaylist] = useState<BackgroundPlaylistConfig>(() => ({
    ...DEFAULT_BACKGROUND_PLAYLIST_CONFIG,
    ...(preferences?.bgPlaylist || {}),
  }));
  const [countdownPlaylistIndex, setCountdownPlaylistIndex] = useState<number>(
    preferences?.bgPlaylistIndex ?? 0
  );
  const [pomodoroPlaylist, setPomodoroPlaylist] = useState<BackgroundPlaylistConfig>(() => ({
    ...DEFAULT_BACKGROUND_PLAYLIST_CONFIG,
    ...(preferences?.pomodoroBgPlaylist || {}),
  }));
  const [pomodoroPlaylistIndex, setPomodoroPlaylistIndex] = useState<number>(
    preferences?.pomodoroBgPlaylistIndex ?? 0
  );

  const countdownPlaylistRef = useRef(countdownPlaylist);
  const pomodoroPlaylistRef = useRef(pomodoroPlaylist);
  const countdownPlaylistIndexRef = useRef(countdownPlaylistIndex);
  const pomodoroPlaylistIndexRef = useRef(pomodoroPlaylistIndex);

  useEffect(() => {
    countdownPlaylistRef.current = countdownPlaylist;
    countdownPlaylistIndexRef.current = countdownPlaylistIndex;
    pomodoroPlaylistRef.current = pomodoroPlaylist;
    pomodoroPlaylistIndexRef.current = pomodoroPlaylistIndex;
  }, [countdownPlaylist, countdownPlaylistIndex, pomodoroPlaylist, pomodoroPlaylistIndex]);

  useEffect(() => {
    if (preferences?.bgPlaylist) {
      setCountdownPlaylist({ ...DEFAULT_BACKGROUND_PLAYLIST_CONFIG, ...preferences.bgPlaylist });
    }
  }, [preferences?.bgPlaylist]);

  useEffect(() => {
    if (typeof preferences?.bgPlaylistIndex === 'number') {
      setCountdownPlaylistIndex(preferences.bgPlaylistIndex);
    }
  }, [preferences?.bgPlaylistIndex]);

  useEffect(() => {
    if (preferences?.pomodoroBgPlaylist) {
      setPomodoroPlaylist({ ...DEFAULT_BACKGROUND_PLAYLIST_CONFIG, ...preferences.pomodoroBgPlaylist });
    }
  }, [preferences?.pomodoroBgPlaylist]);

  useEffect(() => {
    if (typeof preferences?.pomodoroBgPlaylistIndex === 'number') {
      setPomodoroPlaylistIndex(preferences.pomodoroBgPlaylistIndex);
    }
  }, [preferences?.pomodoroBgPlaylistIndex]);

  const activePlaylist = isPomodoroMode ? pomodoroPlaylist : countdownPlaylist;
  const activePlaylistRawIndex = isPomodoroMode ? pomodoroPlaylistIndex : countdownPlaylistIndex;
  const activePlaylistIndex =
    activePlaylist.items.length > 0 ? activePlaylistRawIndex % activePlaylist.items.length : 0;
  const isPlaylistLooping = Boolean(activePlaylist.enabled && activePlaylist.items.length > 0);
  const activePlaylistItem = isPlaylistLooping ? activePlaylist.items[activePlaylistIndex] : null;

  const handleUpdatePlaylist = useCallback(
    (next: BackgroundPlaylistConfig, nextIndex?: number) => {
      const isPomo = appModeRef.current === 'pomodoro';
      setHasVideoError(false);
      if (isPomo) {
        pomodoroPlaylistRef.current = next;
        setPomodoroPlaylist(next);
        if (nextIndex !== undefined) {
          pomodoroPlaylistIndexRef.current = nextIndex;
          setPomodoroPlaylistIndex(nextIndex);
          updatePreferences({ pomodoroBgPlaylist: next, pomodoroBgPlaylistIndex: nextIndex });
        } else {
          updatePreferences({ pomodoroBgPlaylist: next });
        }
      } else {
        countdownPlaylistRef.current = next;
        setCountdownPlaylist(next);
        if (nextIndex !== undefined) {
          countdownPlaylistIndexRef.current = nextIndex;
          setCountdownPlaylistIndex(nextIndex);
          updatePreferences({ bgPlaylist: next, bgPlaylistIndex: nextIndex });
        } else {
          updatePreferences({ bgPlaylist: next });
        }
      }
    },
    [updatePreferences]
  );

  const handleJumpPlaylistIndex = useCallback(
    (index: number) => {
      const isPomo = appModeRef.current === 'pomodoro';
      const currentPl = isPomo ? pomodoroPlaylistRef.current : countdownPlaylistRef.current;
      const safeIdx = currentPl.items.length > 0 ? Math.max(0, index % currentPl.items.length) : 0;
      const enabledPl = { ...currentPl, enabled: true };
      handleUpdatePlaylist(enabledPl, safeIdx);
    },
    [handleUpdatePlaylist]
  );

  const advancePlaylist = useCallback(
    (delta: 1 | -1 = 1) => {
      const isPomo = appModeRef.current === 'pomodoro';
      const pl = isPomo ? pomodoroPlaylistRef.current : countdownPlaylistRef.current;
      const len = pl.items.length;
      if (len <= 1) return;
      const curIdx = (isPomo ? pomodoroPlaylistIndexRef.current : countdownPlaylistIndexRef.current) % len;
      let nextIdx = (curIdx + delta + len) % len;
      if (pl.shuffle && delta === 1) {
        let rand = curIdx;
        let guard = 0;
        while (rand === curIdx && guard < 8) {
          rand = Math.floor(Math.random() * len);
          guard++;
        }
        nextIdx = rand;
      }
      setHasVideoError(false);
      if (isPomo) {
        pomodoroPlaylistIndexRef.current = nextIdx;
        setPomodoroPlaylistIndex(nextIdx);
        updatePreferences({ pomodoroBgPlaylistIndex: nextIdx });
      } else {
        countdownPlaylistIndexRef.current = nextIdx;
        setCountdownPlaylistIndex(nextIdx);
        updatePreferences({ bgPlaylistIndex: nextIdx });
      }
    },
    [updatePreferences]
  );

  // Separate Channel 1: Clock Ticking Sound (Countdown vs Pomodoro)
  const [countdownClockVolume, setCountdownClockVolume] = useState<number>(preferences?.volume ?? 0.6);
  const [countdownIsClockMuted, setCountdownIsClockMuted] = useState<boolean>(preferences?.isMuted ?? false);
  const [countdownSoundType, setCountdownSoundType] = useState<SoundEffectType>(preferences?.soundType ?? 'doomsday');

  const [pomodoroClockVolume, setPomodoroClockVolume] = useState<number>(preferences?.pomodoroClockVolume ?? 0.45);
  const [pomodoroIsClockMuted, setPomodoroIsClockMuted] = useState<boolean>(preferences?.pomodoroClockMuted ?? true);
  const [pomodoroSoundType, setPomodoroSoundType] = useState<SoundEffectType>(preferences?.pomodoroSoundType ?? 'wooden_tap');

  const clockVolume = isPomodoroMode ? pomodoroClockVolume : countdownClockVolume;
  const isClockMuted = isPomodoroMode ? pomodoroIsClockMuted : countdownIsClockMuted;
  const soundType = isPomodoroMode ? pomodoroSoundType : countdownSoundType;

  // Separate Channel 2: Background Music / Spotify / YouTube Soundtrack (Countdown vs Pomodoro)
  const [countdownMusicVolume, setCountdownMusicVolume] = useState<number>(preferences?.musicVolume ?? 0.5);
  const [countdownIsMusicMuted, setCountdownIsMusicMuted] = useState<boolean>(preferences?.isMusicMuted ?? false);
  const [countdownAmbientDrone, setCountdownAmbientDrone] = useState<boolean>(preferences?.ambientDrone ?? false);
  const [countdownTrack, setCountdownTrack] = useState<MusicTrack>(() =>
    resolveTrackById(
      preferences?.currentMusicTrackId,
      preferences?.customMusicTracks,
      preferences?.currentMusicYouTubeId
    )
  );
  const [countdownIsMusicPlaying, setCountdownIsMusicPlaying] = useState<boolean>(
    preferences?.isMusicPlaying ?? false
  );

  const [pomodoroMusicVolume, setPomodoroMusicVolume] = useState<number>(preferences?.pomodoroMusicVolume ?? 0.55);
  const [pomodoroIsMusicMuted, setPomodoroIsMusicMuted] = useState<boolean>(preferences?.pomodoroIsMusicMuted ?? false);
  const [pomodoroAmbientDrone, setPomodoroAmbientDrone] = useState<boolean>(preferences?.pomodoroAmbientDrone ?? false);
  const [pomodoroTrack, setPomodoroTrack] = useState<MusicTrack>(() =>
    resolveTrackById(
      preferences?.pomodoroMusicTrackId,
      preferences?.customMusicTracks,
      preferences?.pomodoroMusicYouTubeId,
      'spotify-flocus-lofi'
    )
  );
  const [pomodoroIsMusicPlaying, setPomodoroIsMusicPlaying] = useState<boolean>(
    preferences?.pomodoroIsMusicPlaying ?? false
  );

  const musicVolume = isPomodoroMode ? pomodoroMusicVolume : countdownMusicVolume;
  const isMusicMuted = isPomodoroMode ? pomodoroIsMusicMuted : countdownIsMusicMuted;
  const ambientDrone = isPomodoroMode ? pomodoroAmbientDrone : countdownAmbientDrone;
  const currentTrack = isPomodoroMode ? pomodoroTrack : countdownTrack;
  const isMusicPlaying = isPomodoroMode ? pomodoroIsMusicPlaying : countdownIsMusicPlaying;

  const setActiveTrack: React.Dispatch<React.SetStateAction<MusicTrack>> = useCallback((action) => {
    if (appModeRef.current === 'pomodoro') {
      setPomodoroTrack(action);
    } else {
      setCountdownTrack(action);
    }
  }, []);

  const setActiveMusicPlaying: React.Dispatch<React.SetStateAction<boolean>> = useCallback((action) => {
    if (appModeRef.current === 'pomodoro') {
      setPomodoroIsMusicPlaying(action);
    } else {
      setCountdownIsMusicPlaying(action);
    }
  }, []);

  const [countdownMusicFx, setCountdownMusicFx] = useState<AudioFxSettings>(() =>
    normalizeAudioFx(preferences?.musicFx)
  );
  const [pomodoroMusicFx, setPomodoroMusicFx] = useState<AudioFxSettings>(() =>
    normalizeAudioFx(preferences?.pomodoroMusicFx)
  );
  const musicFx = isPomodoroMode ? pomodoroMusicFx : countdownMusicFx;

  const [hasInteractedAudio, setHasInteractedAudio] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px), (pointer: coarse)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px), (pointer: coarse)');
    const onChange = (ev: MediaQueryListEvent) => setIsMobileViewport(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isMusicPlayingRef = useRef(isMusicPlaying);
  const isMusicMutedRef = useRef(isMusicMuted);
  const musicVolumeRef = useRef(musicVolume);
  const musicFxRef = useRef(musicFx);
  const musicYouTubeReadyRef = useRef(false);
  const [musicYouTubeState, setMusicYouTubeState] = useState<number>(-1);
  const musicYouTubeStateRef = useRef<number>(-1);
  musicYouTubeStateRef.current = musicYouTubeState;
  const [musicYouTubeNeedsTap, setMusicYouTubeNeedsTap] = useState(false);
  const [isYouTubeMusicMinimized, setIsYouTubeMusicMinimized] = useState(false);
  const [isMusicBlockedByBrowser, setIsMusicBlockedByBrowser] = useState(false);
  isMusicPlayingRef.current = isMusicPlaying;
  isMusicMutedRef.current = isMusicMuted;
  musicVolumeRef.current = musicVolume;
  musicFxRef.current = musicFx;

  useEffect(() => {
    return soundEngine.onMusicPlaybackBlockedChange(setIsMusicBlockedByBrowser);
  }, []);

  const resolvedYouTubeMusicId = useMemo(() => {
    if (!currentTrack.isYouTube || !currentTrack.youTubeId) return '';
    // Migrate retired legacy Lofi Girl livestream ID to active stream ID
    return currentTrack.youTubeId === '5qap5aO4i9A' ? 'jfKfPfyJRdk' : currentTrack.youTubeId;
  }, [currentTrack.isYouTube, currentTrack.youTubeId]);

  useEffect(() => {
    musicYouTubeReadyRef.current = false;
    setMusicYouTubeState(-1);
    setMusicYouTubeNeedsTap(false);
    setIsYouTubeMusicMinimized(false);
  }, [resolvedYouTubeMusicId]);

  const syncMusicYouTubePlayer = useCallback((iframe: HTMLIFrameElement | null) => {
    if (!iframe) return;
    if (isMusicPlayingRef.current) {
      if (!isMusicMutedRef.current) {
        sendYouTubeCommand(iframe, 'unMute');
        sendYouTubeCommand(iframe, 'setVolume', [Math.round(musicVolumeRef.current * 100)]);
      } else {
        sendYouTubeCommand(iframe, 'mute');
      }
      sendYouTubeCommand(iframe, 'setPlaybackRate', [snapYouTubePlaybackRate(musicFxRef.current.speed)]);
      sendYouTubeCommand(iframe, 'playVideo');
    } else {
      sendYouTubeCommand(iframe, 'pauseVideo');
    }
  }, []);

  // Keep embed URL stable per track so Play/Pause/Mute changes use postMessage without reloading the iframe
  const musicYouTubeEmbedUrl = useMemo(() => {
    if (!resolvedYouTubeMusicId) return '';
    const isLiveStream =
      currentTrack.id === 'marvel-lofi-chill' ||
      currentTrack.id === 'cyberpunk-synthwave-stream' ||
      currentTrack.id === 'sleep-chill-lofi';
    return buildYouTubeEmbedUrl(resolvedYouTubeMusicId, {
      autoplay: isMusicPlayingRef.current,
      mute: isMusicMutedRef.current,
      controls: true,
      loop: !isLiveStream,
      isLive: isLiveStream,
    });
  }, [currentTrack.id, resolvedYouTubeMusicId]);

  // Separate Background Video Controls & State (Countdown vs Pomodoro)
  const [countdownBgVideoVolume, setCountdownBgVideoVolume] = useState<number>(preferences?.bgVideoVolume ?? 0.7);
  const [countdownIsBgVideoMuted, setCountdownIsBgVideoMuted] = useState<boolean>(preferences?.bgVideoMuted ?? true);
  const [countdownIsBgVideoPlaying, setCountdownIsBgVideoPlaying] = useState<boolean>(preferences?.bgVideoPlaying ?? true);
  const [countdownBgVideoFx, setCountdownBgVideoFx] = useState<AudioFxSettings>(() =>
    normalizeAudioFx(preferences?.bgVideoFx, preferences?.bgVideoSpeed)
  );

  const [pomodoroBgVideoVolume, setPomodoroBgVideoVolume] = useState<number>(preferences?.pomodoroBgVideoVolume ?? 0.7);
  const [pomodoroIsBgVideoMuted, setPomodoroIsBgVideoMuted] = useState<boolean>(preferences?.pomodoroBgVideoMuted ?? true);
  const [pomodoroIsBgVideoPlaying, setPomodoroIsBgVideoPlaying] = useState<boolean>(preferences?.pomodoroBgVideoPlaying ?? true);
  const [pomodoroBgVideoFx, setPomodoroBgVideoFx] = useState<AudioFxSettings>(() =>
    normalizeAudioFx(preferences?.pomodoroBgVideoFx, preferences?.pomodoroBgVideoSpeed)
  );

  const bgVideoVolume = isPomodoroMode ? pomodoroBgVideoVolume : countdownBgVideoVolume;
  const isBgVideoMuted = isPomodoroMode ? pomodoroIsBgVideoMuted : countdownIsBgVideoMuted;
  const isBgVideoPlaying = isPomodoroMode ? pomodoroIsBgVideoPlaying : countdownIsBgVideoPlaying;
  const bgVideoFx = isPomodoroMode ? pomodoroBgVideoFx : countdownBgVideoFx;
  const bgVideoSpeed = bgVideoFx.speed;
  const [bgVideoCorsRetryNonce, setBgVideoCorsRetryNonce] = useState(0);
  const [bgVideoFallbackStage, setBgVideoFallbackStage] = useState<0 | 1>(0);
  const [bgVideoTapNeeded, setBgVideoTapNeeded] = useState(false);
  const [bgVideoAutoplayMuted, setBgVideoAutoplayMuted] = useState(false);
  const [bgYouTubeState, setBgYouTubeState] = useState<number>(-1);
  const bgYouTubeStateRef = useRef<number>(-1);
  bgYouTubeStateRef.current = bgYouTubeState;
  const bgYouTubeReadyRef = useRef<boolean>(false);
  const [bgYouTubeNeedsTap, setBgYouTubeNeedsTap] = useState(false);
  const [isBgControlsExpanded, setIsBgControlsExpanded] = useState(false);

  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const bgYouTubeIframeRef = useRef<HTMLIFrameElement>(null);
  const musicYouTubeIframeRef = useRef<HTMLIFrameElement>(null);

  // Separate Clock Style & Display Settings (Countdown vs Pomodoro)
  const [clockPreset, setClockPreset] = useState<ClockStylePreset>(preferences?.clockPreset ?? 'liquid_glass');
  const [includeYears, setIncludeYears] = useState<boolean>(preferences?.includeYears ?? true);
  const [customSettings, setCustomSettings] = useState<ClockCustomSettings>(
    preferences?.clockCustomSettings || DEFAULT_CLOCK_CUSTOM_SETTINGS
  );

  const [pomodoroClockPreset, setPomodoroClockPreset] = useState<ClockStylePreset>(
    preferences?.pomodoroClockPreset ?? 'seoul_sunrise'
  );
  const [pomodoroClockCustomSettings, setPomodoroCustomSettings] = useState<ClockCustomSettings>(
    preferences?.pomodoroClockCustomSettings || DEFAULT_POMODORO_CLOCK_CUSTOM_SETTINGS
  );

  const activeClockPreset = isPomodoroMode ? pomodoroClockPreset : clockPreset;
  const activeCustomSettings = isPomodoroMode ? pomodoroClockCustomSettings : customSettings;

  // Synchronize clock presets & custom settings when preferences update from cloud / login
  useEffect(() => {
    if (preferences?.clockPreset) setClockPreset(preferences.clockPreset);
  }, [preferences?.clockPreset]);

  useEffect(() => {
    if (preferences?.pomodoroClockPreset) setPomodoroClockPreset(preferences.pomodoroClockPreset);
  }, [preferences?.pomodoroClockPreset]);

  useEffect(() => {
    if (typeof preferences?.includeYears === 'boolean') {
      setIncludeYears(preferences.includeYears);
    }
  }, [preferences?.includeYears]);

  useEffect(() => {
    if (preferences?.clockCustomSettings) setCustomSettings(preferences.clockCustomSettings);
  }, [preferences?.clockCustomSettings]);

  useEffect(() => {
    if (preferences?.pomodoroClockCustomSettings) setPomodoroCustomSettings(preferences.pomodoroClockCustomSettings);
  }, [preferences?.pomodoroClockCustomSettings]);

  // Synchronize Countdown audio & video preferences when user profile loads from cloud
  useEffect(() => {
    if (preferences?.volume !== undefined) setCountdownClockVolume(preferences.volume);
    if (preferences?.isMuted !== undefined) setCountdownIsClockMuted(preferences.isMuted);
    if (preferences?.soundType) setCountdownSoundType(preferences.soundType);
    if (preferences?.ambientDrone !== undefined) setCountdownAmbientDrone(preferences.ambientDrone);
    if (preferences?.musicVolume !== undefined) setCountdownMusicVolume(preferences.musicVolume);
    if (preferences?.isMusicMuted !== undefined) setCountdownIsMusicMuted(preferences.isMusicMuted);
    if (preferences?.isMusicPlaying !== undefined) setCountdownIsMusicPlaying(preferences.isMusicPlaying);
    if (preferences?.musicFx !== undefined) setCountdownMusicFx(normalizeAudioFx(preferences.musicFx));
    if (preferences?.currentMusicTrackId) {
      const resolved = resolveTrackById(
        preferences.currentMusicTrackId,
        preferences.customMusicTracks,
        preferences.currentMusicYouTubeId
      );
      hydrateTrackWithBlob(resolved, setCountdownTrack);
    }
    if (preferences?.bgVideoVolume !== undefined) setCountdownBgVideoVolume(preferences.bgVideoVolume);
    if (preferences?.bgVideoMuted !== undefined) setCountdownIsBgVideoMuted(preferences.bgVideoMuted);
    if (preferences?.bgVideoPlaying !== undefined) setCountdownIsBgVideoPlaying(preferences.bgVideoPlaying);
    if (preferences?.bgVideoFx !== undefined || preferences?.bgVideoSpeed !== undefined) {
      setCountdownBgVideoFx(normalizeAudioFx(preferences?.bgVideoFx, preferences?.bgVideoSpeed));
    }
  }, [
    preferences?.volume,
    preferences?.isMuted,
    preferences?.soundType,
    preferences?.ambientDrone,
    preferences?.musicVolume,
    preferences?.isMusicMuted,
    preferences?.isMusicPlaying,
    preferences?.musicFx,
    preferences?.currentMusicTrackId,
    preferences?.currentMusicYouTubeId,
    preferences?.customMusicTracks,
    preferences?.bgVideoVolume,
    preferences?.bgVideoMuted,
    preferences?.bgVideoPlaying,
    preferences?.bgVideoSpeed,
    preferences?.bgVideoFx,
  ]);

  // Synchronize Pomodoro audio & video preferences when user profile loads from cloud
  useEffect(() => {
    if (preferences?.pomodoroClockVolume !== undefined) setPomodoroClockVolume(preferences.pomodoroClockVolume);
    if (preferences?.pomodoroClockMuted !== undefined) setPomodoroIsClockMuted(preferences.pomodoroClockMuted);
    if (preferences?.pomodoroSoundType) setPomodoroSoundType(preferences.pomodoroSoundType);
    if (preferences?.pomodoroAmbientDrone !== undefined) setPomodoroAmbientDrone(preferences.pomodoroAmbientDrone);
    if (preferences?.pomodoroMusicVolume !== undefined) setPomodoroMusicVolume(preferences.pomodoroMusicVolume);
    if (preferences?.pomodoroIsMusicMuted !== undefined) setPomodoroIsMusicMuted(preferences.pomodoroIsMusicMuted);
    if (preferences?.pomodoroIsMusicPlaying !== undefined) setPomodoroIsMusicPlaying(preferences.pomodoroIsMusicPlaying);
    if (preferences?.pomodoroMusicFx !== undefined) setPomodoroMusicFx(normalizeAudioFx(preferences.pomodoroMusicFx));
    if (preferences?.pomodoroMusicTrackId) {
      const resolved = resolveTrackById(
        preferences.pomodoroMusicTrackId,
        preferences.customMusicTracks,
        preferences.pomodoroMusicYouTubeId,
        'spotify-flocus-lofi'
      );
      hydrateTrackWithBlob(resolved, setPomodoroTrack);
    }
    if (preferences?.pomodoroBgVideoVolume !== undefined) setPomodoroBgVideoVolume(preferences.pomodoroBgVideoVolume);
    if (preferences?.pomodoroBgVideoMuted !== undefined) setPomodoroIsBgVideoMuted(preferences.pomodoroBgVideoMuted);
    if (preferences?.pomodoroBgVideoPlaying !== undefined) setPomodoroIsBgVideoPlaying(preferences.pomodoroBgVideoPlaying);
    if (preferences?.pomodoroBgVideoFx !== undefined || preferences?.pomodoroBgVideoSpeed !== undefined) {
      setPomodoroBgVideoFx(normalizeAudioFx(preferences?.pomodoroBgVideoFx, preferences?.pomodoroBgVideoSpeed));
    }
  }, [
    preferences?.pomodoroClockVolume,
    preferences?.pomodoroClockMuted,
    preferences?.pomodoroSoundType,
    preferences?.pomodoroAmbientDrone,
    preferences?.pomodoroMusicVolume,
    preferences?.pomodoroIsMusicMuted,
    preferences?.pomodoroIsMusicPlaying,
    preferences?.pomodoroMusicFx,
    preferences?.pomodoroMusicTrackId,
    preferences?.pomodoroMusicYouTubeId,
    preferences?.customMusicTracks,
    preferences?.pomodoroBgVideoVolume,
    preferences?.pomodoroBgVideoMuted,
    preferences?.pomodoroBgVideoPlaying,
    preferences?.pomodoroBgVideoSpeed,
    preferences?.pomodoroBgVideoFx,
  ]);

  // Keep soundEngine channels synchronized with whichever mode is active
  useEffect(() => {
    soundEngine.setSoundType(soundType);
    soundEngine.setClockVolume(clockVolume);
    soundEngine.setClockMuted(isClockMuted);
    soundEngine.setMusicVolume(musicVolume);
    soundEngine.setMusicMuted(isMusicMuted);
    soundEngine.setMusicFx(musicFx);
    soundEngine.setBgVideoFx(bgVideoFx);
    soundEngine.toggleDrone(ambientDrone);
  }, [soundType, clockVolume, isClockMuted, musicVolume, isMusicMuted, musicFx, bgVideoFx, ambientDrone]);

  // Synchronize SoundEngine playback state with active mode's music state
  useEffect(() => {
    if (isMusicPlaying) {
      if (!currentTrack.isYouTube && !currentTrack.isSpotify) {
        const active = soundEngine.getCurrentTrack();
        const needsStart =
          !soundEngine.isMusicActive() ||
          active.id !== currentTrack.id ||
          active.url !== currentTrack.url;
        if (needsStart && currentTrack.url) {
          soundEngine.playTrack(currentTrack);
        }
      } else {
        // Ensure previously running synthetic/HTML audio stops cleanly when YouTube or Spotify embed is active
        if (soundEngine.isMusicActive()) {
          soundEngine.pauseMusic();
        }
      }
    } else if (soundEngine.isMusicActive()) {
      soundEngine.pauseMusic();
    }
  }, [isMusicPlaying, currentTrack]);

  // Synchronize YouTube audio player iframe commands once YouTube player reports ready
  useEffect(() => {
    if (!currentTrack.isYouTube || !resolvedYouTubeMusicId || !musicYouTubeIframeRef.current) return;
    if (!musicYouTubeReadyRef.current) return;

    syncMusicYouTubePlayer(musicYouTubeIframeRef.current);
  }, [isMusicPlaying, isMusicMuted, musicVolume, musicFx.speed, currentTrack.isYouTube, resolvedYouTubeMusicId, syncMusicYouTubePlayer]);

  // Detect mobile/browser autoplay block for YouTube soundtrack & surface tap-to-play card automatically
  useEffect(() => {
    if (!currentTrack.isYouTube || !resolvedYouTubeMusicId || !isMusicPlaying) {
      setMusicYouTubeNeedsTap(false);
      return;
    }
    if (musicYouTubeState === 1 || musicYouTubeState === 3) {
      setMusicYouTubeNeedsTap(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (isMusicPlayingRef.current && musicYouTubeStateRef.current !== 1 && musicYouTubeStateRef.current !== 3) {
        setMusicYouTubeNeedsTap(true);
      }
    }, isMobileViewport ? 900 : 1800);
    return () => window.clearTimeout(timer);
  }, [currentTrack.isYouTube, resolvedYouTubeMusicId, isMusicPlaying, musicYouTubeState, isMobileViewport]);

  const handleUpdateCustomSettings = useCallback(
    (newSettings: ClockCustomSettings) => {
      if (appModeRef.current === 'pomodoro') {
        setPomodoroCustomSettings(newSettings);
        updatePreferences({ pomodoroClockCustomSettings: newSettings });
      } else {
        setCustomSettings(newSettings);
        updatePreferences({ clockCustomSettings: newSettings });
      }
    },
    [updatePreferences]
  );

  // Active Countdown Event
  const countdowns = preferences?.customCountdowns || DEFAULT_COUNTDOWN_EVENTS;
  const activeEventId = preferences?.activeCountdownId || 'doomsday';
  const activeCountdown: CountdownEvent = countdowns.find(c => c.id === activeEventId) || countdowns[0] || DEFAULT_COUNTDOWN_EVENTS[0];

  // Cozy Pomodoro Settings, Ambient Mixer & Study Stats
  const [pomodoroSettings, setPomodoroSettings] = useState<PomodoroSettings>(() => ({
    ...DEFAULT_POMODORO_SETTINGS,
    ...(preferences?.pomodoroSettings || {}),
  }));
  const pomodoroSettingsRef = useRef<PomodoroSettings>(pomodoroSettings);
  pomodoroSettingsRef.current = pomodoroSettings;
  const [ambientMix, setAmbientMix] = useState<AmbientMixState>(() => ({
    ...DEFAULT_AMBIENT_MIX,
    ...(preferences?.ambientMix || {}),
  }));
  const studyStats = preferences?.studyStats || DEFAULT_STUDY_STATS;
  const autoAppliedAmbientRef = useRef(false);

  useEffect(() => {
    if (preferences?.appMode) {
      setAppMode(preferences.appMode);
    }
  }, [preferences?.appMode]);

  useEffect(() => {
    if (preferences?.pomodoroSettings) {
      setPomodoroSettings({
        ...DEFAULT_POMODORO_SETTINGS,
        ...preferences.pomodoroSettings,
      });
    }
  }, [preferences?.pomodoroSettings]);

  useEffect(() => {
    if (preferences?.ambientMix) {
      const nextMix = { ...DEFAULT_AMBIENT_MIX, ...preferences.ambientMix };
      setAmbientMix(nextMix);
      soundEngine.setAmbientMix(nextMix);
    }
  }, [preferences?.ambientMix]);

  const handleUpdatePomodoroSettings = useCallback(
    (partial: Partial<PomodoroSettings>) => {
      const next = { ...pomodoroSettingsRef.current, ...partial };
      pomodoroSettingsRef.current = next;
      setPomodoroSettings(next);
      updatePreferences({ pomodoroSettings: next });
    },
    [updatePreferences]
  );

  const handleChangeAmbientMix = useCallback(
    (nextMix: AmbientMixState) => {
      autoAppliedAmbientRef.current = false;
      setAmbientMix(nextMix);
      soundEngine.setAmbientMix(nextMix);
      updatePreferences({ ambientMix: nextMix });
    },
    [updatePreferences]
  );

  const hasActiveAmbient = useMemo(
    () => Object.values(ambientMix).some(v => v > 0.01),
    [ambientMix]
  );

  const handleChangeAppMode = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === appMode) return;
      setAppMode(nextMode);
      setHasVideoError(false);
      updatePreferences({ appMode: nextMode });

      if (nextMode === 'pomodoro') {
        if (pomodoroSettings.cozyAutoShift) {
          const currentlyActive = Object.values(ambientMix).some(v => v > 0.01);
          if (!currentlyActive && pomodoroSettings.studyAmbientMix) {
            const studyHasAudio = Object.values(pomodoroSettings.studyAmbientMix).some(v => v > 0.01);
            if (studyHasAudio) {
              autoAppliedAmbientRef.current = true;
              setAmbientMix(pomodoroSettings.studyAmbientMix);
              soundEngine.setAmbientMix(pomodoroSettings.studyAmbientMix);
              updatePreferences({ ambientMix: pomodoroSettings.studyAmbientMix });
            }
          }
        }
        showToast('☕ Cozy Focus mode · Separate ambiance & clock');
      } else {
        if (autoAppliedAmbientRef.current) {
          autoAppliedAmbientRef.current = false;
          setAmbientMix(DEFAULT_AMBIENT_MIX);
          soundEngine.setAmbientMix(DEFAULT_AMBIENT_MIX);
          updatePreferences({ ambientMix: DEFAULT_AMBIENT_MIX });
        }
        showToast('⏳ Countdown mode');
      }
    },
    [appMode, ambientMix, pomodoroSettings.cozyAutoShift, pomodoroSettings.studyAmbientMix, showToast, updatePreferences]
  );

  const pomodoro = usePomodoro({
    appMode,
    settings: pomodoroSettings,
    onUpdateSettings: handleUpdatePomodoroSettings,
    onRecordStudySession: recordStudySession,
    onPhaseToast: showToast,
  });

  // Modals & UI States
  const [isBackgroundModalOpen, setIsBackgroundModalOpen] = useState(false);
  const [backgroundModalTab, setBackgroundModalTab] = useState<BackgroundTabType>('curated');
  const [isCollectionsVaultOpen, setIsCollectionsVaultOpen] = useState(false);
  const [isVisualJournalOpen, setIsVisualJournalOpen] = useState(false);
  const [isInterestModalOpen, setIsInterestModalOpen] = useState(false);
  const [isCountdownModalOpen, setIsCountdownModalOpen] = useState(false);
  const [isAmbientMixerOpen, setIsAmbientMixerOpen] = useState(false);
  const [isBrainDumpOpen, setIsBrainDumpOpen] = useState(false);
  const [isHeaderMoreOpen, setIsHeaderMoreOpen] = useState(false);
  const [isPomodoroPopoverOpen, setIsPomodoroPopoverOpen] = useState(false);

  const handleOpenBackgrounds = (tab: BackgroundTabType = 'curated') => {
    setBackgroundModalTab(tab);
    setIsBackgroundModalOpen(true);
    soundEngine.playTransitionWhoosh();
  };
  const [isClockCustomizerOpen, setIsClockCustomizerOpen] = useState(false);
  const [isNotesDrawerOpen, setIsNotesDrawerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSoundStudioOpen, setIsSoundStudioOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isHudLockedHidden, setIsHudLockedHidden] = useState(false);
  const [isHudActive, setIsHudActive] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );
  const hudInactivityTimerRef = useRef<number | null>(null);
  const isHoveringHudRef = useRef(false);

  const isAnyPanelOpen =
    isBackgroundModalOpen ||
    isCollectionsVaultOpen ||
    isVisualJournalOpen ||
    isInterestModalOpen ||
    isCountdownModalOpen ||
    isClockCustomizerOpen ||
    isNotesDrawerOpen ||
    isSettingsOpen ||
    isSoundStudioOpen ||
    isAuthOpen ||
    isAmbientMixerOpen ||
    isBrainDumpOpen ||
    isHeaderMoreOpen ||
    isPomodoroPopoverOpen;

  const closeAllPanels = useCallback(() => {
    setIsBackgroundModalOpen(false);
    setIsCollectionsVaultOpen(false);
    setIsVisualJournalOpen(false);
    setIsInterestModalOpen(false);
    setIsCountdownModalOpen(false);
    setIsClockCustomizerOpen(false);
    setIsNotesDrawerOpen(false);
    setIsSettingsOpen(false);
    setIsSoundStudioOpen(false);
    setIsAuthOpen(false);
    setIsAmbientMixerOpen(false);
    setIsBrainDumpOpen(false);
    setIsHeaderMoreOpen(false);
    setIsPomodoroPopoverOpen(false);
  }, []);

  // Track reduced-motion media preference
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setPrefersReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Theme selection helper (updates preset + clears conflicting per-preset overrides cleanly per mode)
  const applyThemePreset = useCallback(
    (preset: ClockStylePreset, clearOverrides = true, silent = false) => {
      const isPomo = appModeRef.current === 'pomodoro';
      const baseCustom = isPomo ? pomodoroClockCustomSettings : customSettings;
      let nextCustom = baseCustom;
      if (clearOverrides) {
        nextCustom = {
          ...baseCustom,
          primaryColor: '',
          digitColor: '',
          useGradientDigits: false,
          titleColor: '',
          fontFamily: '',
          titleFontFamily: '',
          shadowStyle: undefined,
        };
      }
      if (isPomo) {
        setPomodoroClockPreset(preset);
        if (clearOverrides) setPomodoroCustomSettings(nextCustom);
        updatePreferences({
          pomodoroClockPreset: preset,
          ...(clearOverrides ? { pomodoroClockCustomSettings: nextCustom } : {}),
        });
      } else {
        setClockPreset(preset);
        if (clearOverrides) setCustomSettings(nextCustom);
        updatePreferences({
          clockPreset: preset,
          ...(clearOverrides ? { clockCustomSettings: nextCustom } : {}),
        });
      }
      if (!silent) {
        soundEngine.playSelect();
        const info = CLOCK_PRESETS[preset];
        showToast(`${info?.icon || '🎨'} ${isPomo ? 'Pomodoro ' : ''}Theme: ${info?.label || preset}`);
      }
    },
    [customSettings, pomodoroClockCustomSettings, showToast, updatePreferences]
  );

  // Auto-hiding Zen HUD controller (~3 seconds of pointer inactivity)
  const scheduleHudFade = useCallback(() => {
    if (hudInactivityTimerRef.current) {
      window.clearTimeout(hudInactivityTimerRef.current);
      hudInactivityTimerRef.current = null;
    }
    hudInactivityTimerRef.current = window.setTimeout(() => {
      if (!isHoveringHudRef.current && !isAnyPanelOpen) {
        setIsHudActive(false);
      }
    }, 3000);
  }, [isAnyPanelOpen]);

  const wakeHud = useCallback(() => {
    setIsHudActive(true);
    scheduleHudFade();
  }, [scheduleHudFade]);

  useEffect(() => {
    if (isHudLockedHidden || isAnyPanelOpen) {
      if (hudInactivityTimerRef.current) {
        window.clearTimeout(hudInactivityTimerRef.current);
        hudInactivityTimerRef.current = null;
      }
      return;
    }

    scheduleHudFade();

    const handleActivity = () => {
      wakeHud();
    };

    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('mousedown', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('touchmove', handleActivity, { passive: true });
    window.addEventListener('wheel', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity);

    return () => {
      if (hudInactivityTimerRef.current) {
        window.clearTimeout(hudInactivityTimerRef.current);
      }
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('touchmove', handleActivity);
      window.removeEventListener('wheel', handleActivity);
      window.removeEventListener('keydown', handleActivity);
    };
  }, [isHudLockedHidden, isAnyPanelOpen, scheduleHudFade, wakeHud]);

  const handleHudHoverChange = useCallback(
    (hovering: boolean) => {
      isHoveringHudRef.current = hovering;
      if (hovering) {
        setIsHudActive(true);
        if (hudInactivityTimerRef.current) {
          window.clearTimeout(hudInactivityTimerRef.current);
          hudInactivityTimerRef.current = null;
        }
      } else if (!isHudLockedHidden && !isAnyPanelOpen) {
        scheduleHudFade();
      }
    },
    [isHudLockedHidden, isAnyPanelOpen, scheduleHudFade]
  );

  // Initialize ambient mixer levels on mount
  useEffect(() => {
    soundEngine.setAmbientMix(ambientMix);
  }, []);

  // 24-Hour Auto-Rotation Background Engine (Countdown mode only)
  useEffect(() => {
    if (preferences?.autoRotate24h === true && !countdownCustomUrl && preferences?.activeBackgroundId?.startsWith('daily-')) {
      const lastRot = preferences?.lastRotationTimestamp || 0;
      const now = Date.now();
      const oneDayMs = 24 * 60 * 60 * 1000;

      if (now - lastRot > oneDayMs) {
        const daily = getDailyBackground(preferences?.interests || ['doom', 'marvel'], 0);
        setCountdownBg(daily);
        updatePreferences({
          activeBackgroundId: daily.id,
          lastRotationTimestamp: now,
        });
      }
    }
  }, [preferences?.autoRotate24h, countdownCustomUrl, preferences?.activeBackgroundId]);

  // Synchronize Countdown wallpaper when preferences update from cloud / storage
  useEffect(() => {
    if (preferences?.activeCustomImageUrl) {
      setCountdownCustomUrl(preferences.activeCustomImageUrl);
    } else {
      setCountdownCustomUrl(undefined);
      setCountdownBg(resolveCuratedBg(preferences?.activeBackgroundId, preferences?.interests, false));
    }
  }, [preferences?.activeCustomImageUrl, preferences?.activeBackgroundId, preferences?.interests]);

  // Synchronize Pomodoro wallpaper when preferences update from cloud / storage
  useEffect(() => {
    if (preferences?.pomodoroCustomImageUrl) {
      setPomodoroCustomUrl(preferences.pomodoroCustomImageUrl);
    } else {
      setPomodoroCustomUrl(undefined);
      setPomodoroBg(resolveCuratedBg(preferences?.pomodoroBackgroundId, preferences?.interests, true));
    }
  }, [preferences?.pomodoroCustomImageUrl, preferences?.pomodoroBackgroundId, preferences?.interests]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Fullscreen listener & Ergonomic Keyboard Shortcuts (F, H, T, P, N, Space, Esc)
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (isAnyPanelOpen) {
          e.preventDefault();
          closeAllPanels();
          return;
        }
        if (isHudLockedHidden) {
          setIsHudLockedHidden(false);
          wakeHud();
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        return;
      }

      if (isTyping) return;

      const key = e.key.toLowerCase();
      if (key === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === 'h') {
        e.preventDefault();
        setIsHudLockedHidden(prev => {
          const next = !prev;
          if (!next) {
            setIsHudActive(true);
            showToast('Zen HUD active (auto-hides after 3s)');
          } else {
            showToast('HUD locked hidden (press H to restore)');
          }
          return next;
        });
      } else if (key === 't') {
        e.preventDefault();
        const presetKeys = Object.keys(CLOCK_PRESETS) as ClockStylePreset[];
        const idx = Math.max(0, presetKeys.indexOf(activeClockPreset));
        const step = e.shiftKey ? -1 : 1;
        const nextIdx = (idx + step + presetKeys.length) % presetKeys.length;
        applyThemePreset(presetKeys[nextIdx], true);
      } else if (key === 'p') {
        e.preventDefault();
        soundEngine.playSelect();
        handleChangeAppMode(appMode === 'countdown' ? 'pomodoro' : 'countdown');
      } else if (key === 'v' && appMode === 'pomodoro' && !isAnyPanelOpen) {
        e.preventDefault();
        soundEngine.playSelect();
        const order = ['focus', 'ambient', 'home'] as const;
        const curr = pomodoroSettings.viewMode || 'focus';
        const nextView = order[(order.indexOf(curr) + 1) % order.length];
        handleUpdatePomodoroSettings({ viewMode: nextView });
        showToast(
          nextView === 'ambient'
            ? '☁️ Flocus Ambient Sanctuary'
            : nextView === 'home'
            ? '🏠 Flocus Home Clock'
            : '💡 Cozy Focus Timer'
        );
      } else if (key === 'n') {
        e.preventDefault();
        soundEngine.playUiClick();
        setIsBrainDumpOpen(true);
      } else if (e.code === 'Space' && appMode === 'pomodoro' && !isAnyPanelOpen) {
        e.preventDefault();
        pomodoro.toggleRun();
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    isAnyPanelOpen,
    isHudLockedHidden,
    activeClockPreset,
    appMode,
    pomodoro,
    pomodoroSettings.viewMode,
    closeAllPanels,
    wakeHud,
    toggleFullscreen,
    applyThemePreset,
    handleChangeAppMode,
    handleUpdatePomodoroSettings,
    showToast,
  ]);

  const handleSetClockVolume = (vol: number) => {
    soundEngine.setClockVolume(vol);
    if (isPomodoroMode) {
      setPomodoroClockVolume(vol);
      updatePreferences({ pomodoroClockVolume: vol });
    } else {
      setCountdownClockVolume(vol);
      updatePreferences({ volume: vol });
    }
  };

  const handleSetClockMuted = (muted: boolean) => {
    soundEngine.setClockMuted(muted);
    if (isPomodoroMode) {
      setPomodoroIsClockMuted(muted);
      updatePreferences({ pomodoroClockMuted: muted });
    } else {
      setCountdownIsClockMuted(muted);
      updatePreferences({ isMuted: muted });
    }
  };

  const handleToggleClockMute = () => {
    setHasInteractedAudio(true);
    soundEngine.init(true);
    handleSetClockMuted(!isClockMuted);
    soundEngine.playSelect();
  };

  const handleSetSoundType = (type: SoundEffectType) => {
    soundEngine.setSoundType(type);
    if (isPomodoroMode) {
      setPomodoroSoundType(type);
      updatePreferences({ pomodoroSoundType: type });
    } else {
      setCountdownSoundType(type);
      updatePreferences({ soundType: type });
    }
  };

  const handleSetMusicVolume = (vol: number) => {
    soundEngine.setMusicVolume(vol);
    if (isPomodoroMode) {
      setPomodoroMusicVolume(vol);
      updatePreferences({ pomodoroMusicVolume: vol });
    } else {
      setCountdownMusicVolume(vol);
      updatePreferences({ musicVolume: vol });
    }
  };

  const handleSetMusicMuted = (muted: boolean) => {
    soundEngine.setMusicMuted(muted);
    if (isPomodoroMode) {
      setPomodoroIsMusicMuted(muted);
      updatePreferences({ pomodoroIsMusicMuted: muted });
    } else {
      setCountdownIsMusicMuted(muted);
      updatePreferences({ isMusicMuted: muted });
    }
  };

  const handleToggleMusicMute = () => {
    setHasInteractedAudio(true);
    soundEngine.init(true);
    handleSetMusicMuted(!isMusicMuted);
    soundEngine.playSelect();
  };

  const handleSetAmbientDrone = (active: boolean) => {
    if (active) {
      setHasInteractedAudio(true);
      soundEngine.init(true);
    }
    soundEngine.toggleDrone(active);
    if (isPomodoroMode) {
      setPomodoroAmbientDrone(active);
      updatePreferences({ pomodoroAmbientDrone: active });
    } else {
      setCountdownAmbientDrone(active);
      updatePreferences({ ambientDrone: active });
    }
  };

  const activeCustomImageId = isPomodoroMode ? preferences?.pomodoroCustomImageId : preferences?.activeCustomImageId;
  const activeCustomMediaIsVideo = isPomodoroMode ? preferences?.pomodoroCustomMediaIsVideo : preferences?.activeCustomMediaIsVideo;
  const activeCustomMediaIsYouTube = isPomodoroMode ? preferences?.pomodoroCustomMediaIsYouTube : preferences?.activeCustomMediaIsYouTube;
  const activeCustomMediaYouTubeId = isPomodoroMode ? preferences?.pomodoroCustomMediaYouTubeId : preferences?.activeCustomMediaYouTubeId;

  const playlistCuratedBg = activePlaylistItem?.curatedId
    ? CURATED_BACKGROUNDS.find(b => b.id === activePlaylistItem.curatedId)
    : undefined;
  const playlistCustomImg = activePlaylistItem?.customMediaId
    ? currentUser?.preferences?.customImages?.find(i => i.id === activePlaylistItem.customMediaId)
    : undefined;
  const singleMatchedCustomImg = activeCustomUrl
    ? currentUser?.preferences?.customImages?.find(
        i => i.url === activeCustomUrl || i.id === activeCustomImageId
      )
    : undefined;

  const effectiveMediaUrl = useMemo(() => {
    if (!activePlaylistItem) {
      if (!activeCustomUrl) return undefined;
      const driveId = singleMatchedCustomImg?.driveFileId || extractGoogleDriveId(activeCustomUrl);
      if (driveId) {
        if (driveAccessToken) {
          return buildDriveStreamUrl(
            driveId,
            singleMatchedCustomImg?.driveMimeType ||
              (activeCustomMediaIsVideo ? 'video/mp4' : 'image/jpeg')
          );
        }
        if (activeCustomUrl.startsWith('/api/gdrive-stream') || activeCustomUrl.includes('drive.google.com')) {
          return activeCustomMediaIsVideo
            ? buildDriveSharedPreviewUrl(driveId)
            : buildDriveSharedImageUrl(driveId);
        }
      }
      return activeCustomUrl;
    }

    if (playlistCuratedBg) {
      return playlistCuratedBg.videoUrl || playlistCuratedBg.imageUrl;
    }

    const rawUrl = playlistCustomImg?.url || activePlaylistItem.url;
    if (activePlaylistItem.isGoogleDrive && activePlaylistItem.driveFileId) {
      if (driveAccessToken) {
        return buildDriveStreamUrl(
          activePlaylistItem.driveFileId,
          activePlaylistItem.driveMimeType ||
            (activePlaylistItem.isVideo ? 'video/mp4' : 'image/jpeg')
        );
      }
      return activePlaylistItem.isVideo
        ? buildDriveSharedPreviewUrl(activePlaylistItem.driveFileId)
        : buildDriveSharedImageUrl(activePlaylistItem.driveFileId);
    }
    return rawUrl;
  }, [
    activePlaylistItem,
    activeCustomUrl,
    activeCustomMediaIsVideo,
    singleMatchedCustomImg,
    playlistCuratedBg,
    playlistCustomImg,
    driveAccessToken,
  ]);

  // Unified Background Media Detection (Playlist Slide OR Single Mode Wallpaper)
  const isCurrentBgYouTube = activePlaylistItem
    ? Boolean(
        activePlaylistItem.isYouTube ||
        playlistCuratedBg?.isYouTube ||
        (effectiveMediaUrl && extractYouTubeId(effectiveMediaUrl))
      )
    : Boolean(
        (effectiveMediaUrl && (
          activeCustomMediaIsYouTube ||
          extractYouTubeId(effectiveMediaUrl) !== null ||
          singleMatchedCustomImg?.isYouTube
        )) ||
        (!effectiveMediaUrl && activeBackground?.isYouTube)
      );

  const currentBgYouTubeId = activePlaylistItem
    ? (activePlaylistItem.youTubeId ||
       playlistCuratedBg?.youTubeId ||
       (effectiveMediaUrl && extractYouTubeId(effectiveMediaUrl)) ||
       '')
    : (effectiveMediaUrl && (activeCustomMediaYouTubeId || extractYouTubeId(effectiveMediaUrl))) ||
      (!effectiveMediaUrl && activeBackground?.youTubeId) ||
      '';

  const isCurrentBgDriveEmbed = Boolean(
    effectiveMediaUrl &&
    effectiveMediaUrl.includes('drive.google.com/file/d/') &&
    effectiveMediaUrl.includes('/preview')
  );

  const isCurrentBgVideo =
    isCurrentBgYouTube ||
    isCurrentBgDriveEmbed ||
    (activePlaylistItem
      ? Boolean(
          activePlaylistItem.isVideo ||
          playlistCuratedBg?.isVideo ||
          playlistCuratedBg?.videoUrl ||
          effectiveMediaUrl?.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i) ||
          (effectiveMediaUrl?.startsWith('/api/gdrive-stream') &&
            (activePlaylistItem.isVideo || activePlaylistItem.driveMimeType?.startsWith('video/')))
        )
      : Boolean(
          (effectiveMediaUrl && (
            effectiveMediaUrl.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i) ||
            activeCustomMediaIsVideo ||
            singleMatchedCustomImg?.isVideo ||
            (effectiveMediaUrl.startsWith('/api/gdrive-stream') && activeCustomMediaIsVideo)
          )) ||
          (!effectiveMediaUrl &&
            (activeBackground?.isVideo ||
              Boolean(activeBackground?.videoUrl) ||
              (!isPomodoroMode && preferences?.bgMotionEnabled)))
        ));

  const supportsWebm = useMemo(() => {
    if (typeof document === 'undefined') return true;
    try {
      const v = document.createElement('video');
      return Boolean(
        v.canPlayType('video/webm; codecs="vp8"') ||
          v.canPlayType('video/webm; codecs="vp9"') ||
          v.canPlayType('video/webm')
      );
    } catch {
      return true;
    }
  }, []);

  const rawPrimaryBgVideoUrl =
    !isCurrentBgYouTube && !isCurrentBgDriveEmbed && isCurrentBgVideo
      ? activePlaylistItem
        ? playlistCuratedBg?.videoUrl || effectiveMediaUrl
        : effectiveMediaUrl ||
          (activeBackground?.isVideo && activeBackground?.videoUrl ? activeBackground.videoUrl : undefined)
      : undefined;

  const fallbackBgVideoUrl =
    !isCurrentBgYouTube && !isCurrentBgDriveEmbed && isCurrentBgVideo
      ? activePlaylistItem
        ? playlistCuratedBg?.fallbackVideoUrl
        : !effectiveMediaUrl
        ? activeBackground?.fallbackVideoUrl
        : undefined
      : undefined;

  const currentBgVideoUrl = useMemo(() => {
    if (!rawPrimaryBgVideoUrl) return undefined;
    if (
      fallbackBgVideoUrl &&
      rawPrimaryBgVideoUrl.toLowerCase().includes('.webm') &&
      (!supportsWebm || bgVideoFallbackStage > 0)
    ) {
      return fallbackBgVideoUrl;
    }
    return rawPrimaryBgVideoUrl;
  }, [rawPrimaryBgVideoUrl, fallbackBgVideoUrl, supportsWebm, bgVideoFallbackStage]);

  // Reset transient video error / fallback flags whenever the active background source changes
  useEffect(() => {
    setHasVideoError(false);
    setBgVideoFallbackStage(0);
    setBgVideoTapNeeded(false);
    setBgVideoAutoplayMuted(false);
  }, [rawPrimaryBgVideoUrl, activePlaylistIndex, isPomodoroMode]);

  useEffect(() => {
    bgYouTubeReadyRef.current = false;
    setBgYouTubeState(-1);
    setBgYouTubeNeedsTap(false);
  }, [currentBgYouTubeId, activePlaylistIndex, isPomodoroMode]);

  const attemptPlayBgVideo = useCallback(
    (vid: HTMLVideoElement | null) => {
      if (!vid) return;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.setAttribute('webkit-playsinline', '');

      const effectiveMuted = isBgVideoMuted || bgVideoAutoplayMuted;
      vid.defaultMuted = effectiveMuted;
      vid.muted = effectiveMuted;
      vid.volume = effectiveMuted ? 0 : bgVideoVolume;
      applyMediaSpeedAndPitch(vid, bgVideoFx.speed, bgVideoFx.preservePitch);

      if (!isBgVideoPlaying) {
        vid.pause();
        setBgVideoTapNeeded(false);
        return;
      }

      const playPromise = vid.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setBgVideoTapNeeded(false);
          })
          .catch((err) => {
            const errName = (err as { name?: string })?.name;
            if (errName === 'NotAllowedError') {
              if (!vid.muted) {
                // Mobile browsers block unmuted autoplay; start muted so video plays immediately
                vid.defaultMuted = true;
                vid.muted = true;
                vid.volume = 0;
                setBgVideoAutoplayMuted(true);
                vid
                  .play()
                  .then(() => setBgVideoTapNeeded(false))
                  .catch(() => setBgVideoTapNeeded(true));
              } else {
                setBgVideoTapNeeded(true);
              }
            }
          });
      }
    },
    [isBgVideoMuted, bgVideoAutoplayMuted, bgVideoVolume, bgVideoFx.speed, bgVideoFx.preservePitch, isBgVideoPlaying]
  );

  // Synchronize background HTML5 video element properties & playback across all state/source changes
  useEffect(() => {
    if (bgVideoRef.current) {
      attemptPlayBgVideo(bgVideoRef.current);
    }
  }, [attemptPlayBgVideo, currentBgVideoUrl, hasVideoError, bgVideoCorsRetryNonce, isPomodoroMode]);

  // Retry blocked HTML5 background video playback on first valid mobile/desktop user gesture
  useEffect(() => {
    return soundEngine.onUserGesture(() => {
      if (bgVideoRef.current && isBgVideoPlaying && (bgVideoRef.current.paused || bgVideoTapNeeded)) {
        attemptPlayBgVideo(bgVideoRef.current);
      }
    });
  }, [attemptPlayBgVideo, isBgVideoPlaying, bgVideoTapNeeded]);

  // Surface tap-to-start hint if mobile browser blocks YouTube background autoplay
  useEffect(() => {
    if (!isCurrentBgYouTube || !currentBgYouTubeId || !isBgVideoPlaying) {
      setBgYouTubeNeedsTap(false);
      return;
    }
    if (bgYouTubeState === 1 || bgYouTubeState === 3) {
      setBgYouTubeNeedsTap(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (bgYouTubeStateRef.current !== 1 && bgYouTubeStateRef.current !== 3) {
        setBgYouTubeNeedsTap(true);
      }
    }, isMobileViewport ? 1200 : 2200);
    return () => window.clearTimeout(timer);
  }, [isCurrentBgYouTube, currentBgYouTubeId, isBgVideoPlaying, bgYouTubeState, isMobileViewport]);

  const currentBgMedia = activePlaylistItem
    ? (!isCurrentBgVideo && effectiveMediaUrl
        ? effectiveMediaUrl
        : activePlaylistItem.thumbnailUrl ||
          playlistCuratedBg?.imageUrl ||
          playlistCustomImg?.thumbnailDataUrl ||
          activeBackground?.imageUrl ||
          CURATED_BACKGROUNDS[0].imageUrl)
    : !isCurrentBgVideo && effectiveMediaUrl
    ? effectiveMediaUrl
    : singleMatchedCustomImg?.thumbnailDataUrl ||
      activeBackground?.imageUrl ||
      CURATED_BACKGROUNDS[0].imageUrl;

  // Background Video & YouTube Control Handlers (per mode)
  const handleToggleBgVideoPlay = () => {
    setHasInteractedAudio(true);
    soundEngine.init(true);
    const next = !isBgVideoPlaying;
    if (isPomodoroMode) {
      setPomodoroIsBgVideoPlaying(next);
      updatePreferences({ pomodoroBgVideoPlaying: next });
    } else {
      setCountdownIsBgVideoPlaying(next);
      updatePreferences({ bgVideoPlaying: next });
    }
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      sendYouTubeCommand(bgYouTubeIframeRef.current, next ? 'playVideo' : 'pauseVideo');
    } else if (bgVideoRef.current) {
      if (next) {
        const vid = bgVideoRef.current;
        vid.playsInline = true;
        vid.muted = isBgVideoMuted || bgVideoAutoplayMuted;
        vid.volume = vid.muted ? 0 : bgVideoVolume;
        vid
          .play()
          .then(() => setBgVideoTapNeeded(false))
          .catch((err) => {
            if ((err as { name?: string })?.name === 'NotAllowedError' && !vid.muted) {
              vid.muted = true;
              vid.volume = 0;
              setBgVideoAutoplayMuted(true);
              vid.play().then(() => setBgVideoTapNeeded(false)).catch(() => setBgVideoTapNeeded(true));
            }
          });
      } else {
        bgVideoRef.current.pause();
        setBgVideoTapNeeded(false);
      }
    }
  };

  const handleToggleBgVideoMute = () => {
    setHasInteractedAudio(true);
    soundEngine.init(true);
    const next = !isBgVideoMuted;
    setBgVideoAutoplayMuted(false);
    if (isPomodoroMode) {
      setPomodoroIsBgVideoMuted(next);
      updatePreferences({ pomodoroBgVideoMuted: next });
    } else {
      setCountdownIsBgVideoMuted(next);
      updatePreferences({ bgVideoMuted: next });
    }
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      if (next) {
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'mute');
      } else {
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'unMute');
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'setVolume', [Math.round(bgVideoVolume * 100)]);
        if (isBgVideoPlaying) {
          sendYouTubeCommand(bgYouTubeIframeRef.current, 'playVideo');
        }
      }
    } else if (bgVideoRef.current) {
      const vid = bgVideoRef.current;
      vid.defaultMuted = next;
      vid.muted = next;
      vid.volume = next ? 0 : bgVideoVolume;
      if (!next) {
        soundEngine.attachBgVideoElement(vid, currentBgVideoUrl);
        if (isBgVideoPlaying && vid.paused) {
          vid.play().then(() => setBgVideoTapNeeded(false)).catch(() => {});
        }
      }
    }
  };

  const handleBgVideoVolumeChange = (vol: number) => {
    setHasInteractedAudio(true);
    soundEngine.init(true);
    if (isPomodoroMode) {
      setPomodoroBgVideoVolume(vol);
      updatePreferences({ pomodoroBgVideoVolume: vol });
    } else {
      setCountdownBgVideoVolume(vol);
      updatePreferences({ bgVideoVolume: vol });
    }
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      sendYouTubeCommand(bgYouTubeIframeRef.current, 'setVolume', [Math.round(vol * 100)]);
      if (vol > 0 && isBgVideoMuted) {
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'unMute');
        if (isPomodoroMode) {
          setPomodoroIsBgVideoMuted(false);
          updatePreferences({ pomodoroBgVideoMuted: false });
        } else {
          setCountdownIsBgVideoMuted(false);
          updatePreferences({ bgVideoMuted: false });
        }
      }
    } else if (bgVideoRef.current) {
      bgVideoRef.current.volume = vol;
      if (vol > 0 && (isBgVideoMuted || bgVideoAutoplayMuted)) {
        setBgVideoAutoplayMuted(false);
        bgVideoRef.current.defaultMuted = false;
        bgVideoRef.current.muted = false;
        soundEngine.attachBgVideoElement(bgVideoRef.current, currentBgVideoUrl);
        if (isPomodoroMode) {
          setPomodoroIsBgVideoMuted(false);
          updatePreferences({ pomodoroBgVideoMuted: false });
        } else {
          setCountdownIsBgVideoMuted(false);
          updatePreferences({ bgVideoMuted: false });
        }
      }
    }
  };

  const handleBgVideoFxChange = (nextFx: AudioFxSettings) => {
    const normalized = normalizeAudioFx(nextFx);
    if (isPomodoroMode) {
      setPomodoroBgVideoFx(normalized);
      updatePreferences({
        pomodoroBgVideoFx: normalized,
        pomodoroBgVideoSpeed: normalized.speed,
      });
    } else {
      setCountdownBgVideoFx(normalized);
      updatePreferences({
        bgVideoFx: normalized,
        bgVideoSpeed: normalized.speed,
      });
    }
    soundEngine.setBgVideoFx(normalized, true);
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      sendYouTubeCommand(bgYouTubeIframeRef.current, 'setPlaybackRate', [snapYouTubePlaybackRate(normalized.speed)]);
    } else if (bgVideoRef.current) {
      applyMediaSpeedAndPitch(bgVideoRef.current, normalized.speed, normalized.preservePitch);
    }
  };

  const handleChangeMusicFx = (nextFx: AudioFxSettings) => {
    const normalized = normalizeAudioFx(nextFx);
    if (isPomodoroMode) {
      setPomodoroMusicFx(normalized);
      updatePreferences({ pomodoroMusicFx: normalized });
    } else {
      setCountdownMusicFx(normalized);
      updatePreferences({ musicFx: normalized });
    }
    soundEngine.setMusicFx(normalized, true);
    if (currentTrack.isYouTube && musicYouTubeIframeRef.current) {
      sendYouTubeCommand(musicYouTubeIframeRef.current, 'setPlaybackRate', [snapYouTubePlaybackRate(normalized.speed)]);
    }
  };

  useEffect(() => {
    if (!isCurrentBgVideo || isCurrentBgYouTube || isCurrentBgDriveEmbed || !currentBgVideoUrl || hasVideoError) {
      soundEngine.attachBgVideoElement(null);
    }
  }, [isCurrentBgVideo, isCurrentBgYouTube, isCurrentBgDriveEmbed, currentBgVideoUrl, hasVideoError]);

  const syncBgYouTubePlayer = useCallback(
    (iframe: HTMLIFrameElement | null) => {
      if (!iframe || !bgYouTubeReadyRef.current) return;
      if (isBgVideoPlaying) {
        sendYouTubeCommand(iframe, 'playVideo');
      } else {
        sendYouTubeCommand(iframe, 'pauseVideo');
      }
      if (!isBgVideoMuted && !isMobileViewport) {
        sendYouTubeCommand(iframe, 'unMute');
        sendYouTubeCommand(iframe, 'setVolume', [Math.round(bgVideoVolume * 100)]);
      } else if (isBgVideoMuted) {
        sendYouTubeCommand(iframe, 'mute');
      }
      sendYouTubeCommand(iframe, 'setPlaybackRate', [snapYouTubePlaybackRate(bgVideoSpeed)]);
    },
    [isBgVideoPlaying, isBgVideoMuted, isMobileViewport, bgVideoVolume, bgVideoSpeed]
  );

  // Background YouTube synchronizer pulse
  useEffect(() => {
    if (!isCurrentBgYouTube || !currentBgYouTubeId || !bgYouTubeIframeRef.current) return;

    syncBgYouTubePlayer(bgYouTubeIframeRef.current);

    if (isBgVideoPlaying) {
      const interval = setInterval(() => {
        syncBgYouTubePlayer(bgYouTubeIframeRef.current);
      }, 500);
      const timer = setTimeout(() => clearInterval(interval), 3200);
      return () => {
        clearInterval(interval);
        clearTimeout(timer);
      };
    }
  }, [isCurrentBgYouTube, currentBgYouTubeId, isBgVideoPlaying, syncBgYouTubePlayer]);

  // Global YouTube IFrame message listener for handshake, state sync & mobile recovery
  useEffect(() => {
    const handleYouTubeMessage = (event: MessageEvent) => {
      try {
        if (!event.origin.includes('youtube.com')) return;
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        const isMusicSource =
          Boolean(musicYouTubeIframeRef.current?.contentWindow) &&
          event.source === musicYouTubeIframeRef.current?.contentWindow;
        const isBgSource =
          Boolean(bgYouTubeIframeRef.current?.contentWindow) &&
          event.source === bgYouTubeIframeRef.current?.contentWindow;

        if (data?.event === 'onError') {
          if (isMusicSource && currentTrack.isYouTube && isMusicPlayingRef.current) {
            setMusicYouTubeNeedsTap(true);
            showToast('YouTube blocked embedded playback for this track — try another stream or synthetic theme');
          }
          if (isBgSource && isCurrentBgYouTube) {
            setBgYouTubeNeedsTap(true);
          }
          return;
        }

        const playerState =
          typeof data?.info?.playerState === 'number' ? (data.info.playerState as number) : undefined;
        const isReadySignal =
          data?.event === 'onReady' ||
          data?.event === 'initialDelivery' ||
          playerState !== undefined;

        if (!isReadySignal) return;

        if (isMusicSource && currentTrack.isYouTube && musicYouTubeIframeRef.current) {
          musicYouTubeReadyRef.current = true;
          if (playerState !== undefined) {
            const prevState = musicYouTubeStateRef.current;
            setMusicYouTubeState(playerState);
            if (playerState === 1 || playerState === 3) {
              setMusicYouTubeNeedsTap(false);
              if (playerState === 1 && !isMusicPlayingRef.current) {
                setActiveMusicPlaying(true);
              }
            } else if (playerState === 2 && prevState === 1 && isMusicPlayingRef.current) {
              setActiveMusicPlaying(false);
            }
          }
          if (
            data?.event === 'onReady' ||
            data?.event === 'initialDelivery' ||
            playerState === -1 ||
            playerState === 5
          ) {
            syncMusicYouTubePlayer(musicYouTubeIframeRef.current);
          }
        }

        if (isBgSource && isCurrentBgYouTube && bgYouTubeIframeRef.current) {
          bgYouTubeReadyRef.current = true;
          if (playerState !== undefined) {
            setBgYouTubeState(playerState);
            if (playerState === 1 || playerState === 3) {
              setBgYouTubeNeedsTap(false);
            }
          }
          if (playerState === 0 && isPlaylistLooping && activePlaylist.items.length > 1) {
            advancePlaylist(1);
            return;
          }
          if (
            data?.event === 'onReady' ||
            data?.event === 'initialDelivery' ||
            playerState === -1 ||
            playerState === 5
          ) {
            syncBgYouTubePlayer(bgYouTubeIframeRef.current);
          }
        }
      } catch {}
    };

    window.addEventListener('message', handleYouTubeMessage);
    return () => window.removeEventListener('message', handleYouTubeMessage);
  }, [
    currentTrack.isYouTube,
    isCurrentBgYouTube,
    setActiveMusicPlaying,
    syncMusicYouTubePlayer,
    syncBgYouTubePlayer,
    showToast,
    isPlaylistLooping,
    activePlaylist.items.length,
    advancePlaylist,
  ]);

  const handleSelectCuratedBackground = (bg: BackgroundItem, asMotion?: boolean) => {
    setHasVideoError(false);
    const isVid = asMotion !== undefined ? asMotion : Boolean(bg.isVideo);
    if (isPomodoroMode) {
      setPomodoroBg(bg);
      setPomodoroCustomUrl(undefined);
      updatePreferences({
        pomodoroBackgroundId: bg.id,
        pomodoroCustomImageUrl: undefined,
        pomodoroCustomImageId: undefined,
        pomodoroCustomMediaIsVideo: isVid,
        pomodoroCustomMediaIsYouTube: Boolean(bg.isYouTube),
        pomodoroCustomMediaYouTubeId: bg.youTubeId,
      });
    } else {
      setCountdownBg(bg);
      setCountdownCustomUrl(undefined);
      updatePreferences({
        activeBackgroundId: bg.id,
        activeCustomImageUrl: undefined,
        activeCustomImageId: undefined,
        activeCustomMediaIsVideo: isVid,
        activeCustomMediaIsYouTube: Boolean(bg.isYouTube),
        activeCustomMediaYouTubeId: bg.youTubeId,
        bgMotionEnabled: isVid,
      });
    }
    soundEngine.playSelect();
    showToast(`✓ ${isPomodoroMode ? 'Pomodoro' : 'Countdown'} wallpaper: ${bg.title}`);
  };

  const handleSelectCustomUrl = (url: string | undefined, mediaMeta?: { isVideo?: boolean; isYouTube?: boolean; youTubeId?: string; name?: string; id?: string }) => {
    setHasVideoError(false);
    if (isPomodoroMode) {
      setPomodoroCustomUrl(url);
      if (!url) {
        updatePreferences({
          pomodoroCustomImageUrl: undefined,
          pomodoroCustomImageId: undefined,
          pomodoroCustomMediaIsVideo: false,
          pomodoroCustomMediaIsYouTube: false,
          pomodoroCustomMediaYouTubeId: undefined,
        });
        return;
      }
      const matched = currentUser?.preferences?.customImages?.find(i => i.url === url || i.id === url || (mediaMeta?.id && i.id === mediaMeta.id));
      const ytId = mediaMeta?.youTubeId || matched?.youTubeId || extractYouTubeId(url) || undefined;
      const isYt = mediaMeta?.isYouTube !== undefined ? mediaMeta.isYouTube : Boolean(matched?.isYouTube || ytId);
      const isVid = mediaMeta?.isVideo !== undefined ? mediaMeta.isVideo : Boolean(matched?.isVideo || isYt || url.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i));
      updatePreferences({
        pomodoroCustomImageUrl: url,
        pomodoroCustomImageId: mediaMeta?.id || matched?.id,
        pomodoroCustomMediaIsVideo: isVid,
        pomodoroCustomMediaIsYouTube: isYt,
        pomodoroCustomMediaYouTubeId: ytId,
        pomodoroBackgroundId: undefined,
      });
      soundEngine.playSelect();
      showToast(`✓ Pomodoro wallpaper: ${mediaMeta?.name || matched?.name || 'Custom Media'}`);
      return;
    }

    setCountdownCustomUrl(url);
    if (!url) {
      updatePreferences({
        activeCustomImageUrl: undefined,
        activeCustomImageId: undefined,
        activeCustomMediaIsVideo: false,
        activeCustomMediaIsYouTube: false,
        activeCustomMediaYouTubeId: undefined,
        bgMotionEnabled: false,
      });
      return;
    }
    const matched = currentUser?.preferences?.customImages?.find(i => i.url === url || i.id === url || (mediaMeta?.id && i.id === mediaMeta.id));
    const ytId = mediaMeta?.youTubeId || matched?.youTubeId || extractYouTubeId(url) || undefined;
    const isYt = mediaMeta?.isYouTube !== undefined ? mediaMeta.isYouTube : Boolean(matched?.isYouTube || ytId);
    const isVid = mediaMeta?.isVideo !== undefined ? mediaMeta.isVideo : Boolean(matched?.isVideo || isYt || url.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i));
    updatePreferences({
      activeCustomImageUrl: url,
      activeCustomImageId: mediaMeta?.id || matched?.id,
      activeCustomMediaIsVideo: isVid,
      activeCustomMediaIsYouTube: isYt,
      activeCustomMediaYouTubeId: ytId,
      bgMotionEnabled: isVid,
      activeBackgroundId: undefined,
    });
    soundEngine.playSelect();
    showToast(`✓ Countdown wallpaper: ${mediaMeta?.name || matched?.name || 'Custom Media'}`);
  };

  // Compute Adaptive Theme cleanly from active playlist slide OR active mode preset & custom settings
  const backgroundPalette = activePlaylistItem
    ? playlistCuratedBg?.palette
    : activeCustomUrl
    ? undefined
    : activeBackground?.palette;
  const adaptedTheme = getAdaptedTheme(activeClockPreset, backgroundPalette, activeCustomSettings);

  // Multi-Background Playlist Slideshow & Video Clip Cap Timer
  useEffect(() => {
    if (!isPlaylistLooping || activePlaylist.items.length <= 1 || !isBgVideoPlaying) return;
    const currentItem = activePlaylistItem;
    if (!currentItem) return;

    const isDirectVideo =
      isCurrentBgVideo &&
      !isCurrentBgYouTube &&
      !isCurrentBgDriveEmbed &&
      Boolean(currentBgVideoUrl) &&
      !hasVideoError;

    // Wait for HTML5 <video onEnded> unless a clip duration cap is configured
    if (isDirectVideo && (activePlaylist.maxVideoDurationSec || 0) <= 0) {
      return;
    }

    const durationSec = isCurrentBgVideo
      ? activePlaylist.maxVideoDurationSec > 0
        ? activePlaylist.maxVideoDurationSec
        : Math.max(activePlaylist.photoDurationSec || 30, 60)
      : currentItem.durationSec || activePlaylist.photoDurationSec || 30;

    const timer = window.setTimeout(() => {
      advancePlaylist(1);
    }, Math.max(3, durationSec) * 1000);

    return () => window.clearTimeout(timer);
  }, [
    isPlaylistLooping,
    activePlaylist.items.length,
    activePlaylist.photoDurationSec,
    activePlaylist.maxVideoDurationSec,
    activePlaylistItem,
    isBgVideoPlaying,
    isCurrentBgVideo,
    isCurrentBgYouTube,
    isCurrentBgDriveEmbed,
    currentBgVideoUrl,
    hasVideoError,
    advancePlaylist,
  ]);

  // Study Actions & Helpers
  const handleToggleGoalComplete = useCallback(
    (goalId: string) => {
      const existing = activeCountdown.notes || [];
      const updated = existing.map(n => (n.id === goalId ? { ...n, completed: !n.completed } : n));
      updateCountdownNotes(activeCountdown.id, updated);
    },
    [activeCountdown.id, activeCountdown.notes, updateCountdownNotes]
  );

  const handleLogSessionToJournal = useCallback(
    (session: CompletedFocusSessionInfo, taskLabel: string) => {
      addJournalEntry({
        title: taskLabel
          ? `Cozy Study: ${taskLabel}`
          : `${session.phaseLabel} (${session.focusedMinutes}m)`,
        content: `Completed ${session.focusedMinutes} minutes of focused study${
          taskLabel ? ` on "${taskLabel}"` : ''
        } (${session.phaseLabel}).`,
        mood: '🧘 Mindful',
        tags: ['☕ Study Session'],
      });
      pomodoro.dismissLastCompleted();
      soundEngine.playSuccessCheck();
      showToast('✓ Study session saved to Visual Journal');
    },
    [addJournalEntry, pomodoro, showToast]
  );

  const handleQuickSaveGoal = useCallback(
    (text: string) => {
      const newNote = {
        id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        text,
        completed: false,
        createdAt: Date.now(),
      };
      updateCountdownNotes(activeCountdown.id, [newNote, ...(activeCountdown.notes || [])]);
      showToast(`✓ Added to ${activeCountdown.title} Goals`);
    },
    [activeCountdown.id, activeCountdown.notes, activeCountdown.title, updateCountdownNotes, showToast]
  );

  const handleQuickSaveJournal = useCallback(
    (text: string) => {
      addJournalEntry({
        title: text.length > 48 ? `${text.slice(0, 48)}…` : text,
        content: text,
        mood: appMode === 'pomodoro' ? '⚡ Hyperfocused' : '🧘 Mindful',
        tags: appMode === 'pomodoro' ? ['🪶 Brain-Dump'] : undefined,
      });
      showToast('✓ Quick note saved to Visual Journal');
    },
    [addJournalEntry, appMode, showToast]
  );

  const isBgVideoPlayingRef = useRef(isBgVideoPlaying);
  const isBgVideoMutedRef = useRef(isBgVideoMuted);
  isBgVideoPlayingRef.current = isBgVideoPlaying;
  isBgVideoMutedRef.current = isBgVideoMuted;

  const bgYouTubeEmbedUrl = useMemo(() => {
    if (!isCurrentBgYouTube || !currentBgYouTubeId) return '';
    return buildYouTubeEmbedUrl(currentBgYouTubeId, {
      autoplay: isBgVideoPlayingRef.current,
      mute: isBgVideoMutedRef.current || isMobileViewport,
      controls: isMobileViewport,
      loop: !(isPlaylistLooping && activePlaylist.items.length > 1),
    });
  }, [isCurrentBgYouTube, currentBgYouTubeId, isMobileViewport, isPlaylistLooping, activePlaylist.items.length]);

  const handleToggleMobileMusicPlay = useCallback(async () => {
    setHasInteractedAudio(true);
    soundEngine.init(true);
    if (currentTrack.isSpotify) return;
    const isPomo = appModeRef.current === 'pomodoro';
    const next = !isMusicPlaying;
    if (!next) {
      setActiveMusicPlaying(false);
      isMusicPlayingRef.current = false;
      soundEngine.pauseMusic();
      if (currentTrack.isYouTube && musicYouTubeIframeRef.current) {
        sendYouTubeCommand(musicYouTubeIframeRef.current, 'pauseVideo');
      }
      updatePreferences(
        isPomo
          ? { pomodoroIsMusicPlaying: false, pomodoroMusicTrackId: currentTrack.id }
          : { isMusicPlaying: false, currentMusicTrackId: currentTrack.id }
      );
      return;
    }

    let playable = currentTrack;
    const needsBlobHydration =
      currentTrack.isCustom &&
      !currentTrack.isYouTube &&
      !currentTrack.url.startsWith('synthetic:') &&
      (!currentTrack.url || (currentTrack.url.startsWith('blob:') && !isLiveBlobUrl(currentTrack.url)));
    if (needsBlobHydration) {
      try {
        const blob = await idbGet(`media_blob_${currentTrack.id}`);
        if (blob instanceof Blob) {
          playable = { ...currentTrack, url: createLiveObjectUrl(blob) };
          setActiveTrack(playable);
        }
      } catch {}
    }

    setActiveMusicPlaying(true);
    isMusicPlayingRef.current = true;
    if (playable.isYouTube) {
      setIsYouTubeMusicMinimized(false);
      if (musicYouTubeIframeRef.current) {
        syncMusicYouTubePlayer(musicYouTubeIframeRef.current);
      }
    } else {
      soundEngine.playTrack(playable);
    }
    updatePreferences(
      isPomo
        ? {
            pomodoroIsMusicPlaying: true,
            pomodoroMusicTrackId: playable.id,
            pomodoroMusicYouTubeId: playable.isYouTube ? playable.youTubeId : undefined,
          }
        : {
            isMusicPlaying: true,
            currentMusicTrackId: playable.id,
            currentMusicYouTubeId: playable.isYouTube ? playable.youTubeId : undefined,
          }
    );
  }, [currentTrack, isMusicPlaying, setActiveMusicPlaying, setActiveTrack, syncMusicYouTubePlayer, updatePreferences]);

  // Dual-layer smooth crossfade state when switching artwork/themes
  const [displayedBgMedia, setDisplayedBgMedia] = useState<string>(currentBgMedia);
  const displayedBgMediaRef = useRef<string>(displayedBgMedia);
  displayedBgMediaRef.current = displayedBgMedia;
  const [fadingOutBgMedia, setFadingOutBgMedia] = useState<string | null>(null);
  const [isCrossfadePreparing, setIsCrossfadePreparing] = useState(false);

  useEffect(() => {
    const prevMedia = displayedBgMediaRef.current;
    if (currentBgMedia === prevMedia) return;
    setFadingOutBgMedia(prevMedia);
    setDisplayedBgMedia(currentBgMedia);
    displayedBgMediaRef.current = currentBgMedia;
    if (prefersReducedMotion) {
      setFadingOutBgMedia(null);
      setIsCrossfadePreparing(false);
      return;
    }
    setIsCrossfadePreparing(true);
    let innerRaf = 0;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => {
        setIsCrossfadePreparing(false);
      });
    });
    const timer = window.setTimeout(() => {
      setFadingOutBgMedia(null);
    }, 750);
    return () => {
      cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
      window.clearTimeout(timer);
    };
  }, [currentBgMedia, prefersReducedMotion]);

  // Auto-hiding Zen HUD visibility
  const effectiveHudVisible = !isHudLockedHidden && (isHudActive || isAnyPanelOpen);

  const shouldUseBgVideoCors = Boolean(
    currentBgVideoUrl && !isSameOriginOrBlobUrl(currentBgVideoUrl) && !isNonCorsUrl(currentBgVideoUrl)
  );
  const isBgVideoCorsBlocked = Boolean(
    currentBgVideoUrl && !isSameOriginOrBlobUrl(currentBgVideoUrl) && isNonCorsUrl(currentBgVideoUrl)
  );
  const isMusicCorsBlocked = Boolean(
    currentTrack.url &&
    !currentTrack.url.startsWith('synthetic:') &&
    !currentTrack.isYouTube &&
    !currentTrack.isSpotify &&
    !isSameOriginOrBlobUrl(currentTrack.url) &&
    isNonCorsUrl(currentTrack.url)
  );

  const showYouTubeMusicCard = Boolean(
    currentTrack.isYouTube &&
      resolvedYouTubeMusicId &&
      !isAnyPanelOpen &&
      !isBgControlsExpanded &&
      (musicYouTubeNeedsTap || (isMobileViewport && isMusicPlaying && !isYouTubeMusicMinimized))
  );

  return (
    <div
      onDoubleClick={(e) => {
        if (isAnyPanelOpen) return;
        const target = e.target as HTMLElement;
        if (target.closest('button, input, textarea, select, a, header')) return;
        setIsHudLockedHidden(prev => {
          const next = !prev;
          if (!next) wakeHud();
          return next;
        });
      }}
      className="relative h-[100dvh] min-h-[100dvh] w-full flex flex-col items-center justify-center overflow-hidden bg-black text-white"
    >
      {/* YouTube Soundtrack Stream — valid player dimensions with mobile tap-to-play card when needed */}
      {currentTrack.isYouTube && resolvedYouTubeMusicId && musicYouTubeEmbedUrl && (
        <div
          onMouseEnter={() => {
            if (showYouTubeMusicCard) handleHudHoverChange(true);
          }}
          onMouseLeave={() => {
            if (showYouTubeMusicCard) handleHudHoverChange(false);
          }}
          className={
            showYouTubeMusicCard
              ? `fixed left-3 sm:left-4 z-40 transform-gpu w-[256px] sm:w-[296px] rounded-2xl overflow-hidden bg-black/80 backdrop-blur-xl border border-white/20 shadow-[0_14px_40px_rgba(0,0,0,0.65)] pointer-events-auto transition-all duration-300 ${
                  isCurrentBgVideo || (isPlaylistLooping && activePlaylist.items.length > 1)
                    ? 'bottom-[8.5rem] sm:bottom-[4.75rem]'
                    : 'bottom-[4.75rem] sm:bottom-4'
                }`
              : !isMusicPlaying
              ? 'fixed -left-[400px] -top-[400px] w-[200px] h-[112px] overflow-hidden pointer-events-none z-0 opacity-0'
              : `fixed right-2 bottom-2 w-[200px] h-[112px] overflow-hidden pointer-events-none ${
                  isMobileViewport && !isAnyPanelOpen && !isBgControlsExpanded
                    ? 'z-[3] opacity-[0.015]'
                    : 'z-0 opacity-0'
                }`
          }
          style={
            !showYouTubeMusicCard && (!isMusicPlaying || isAnyPanelOpen || isBgControlsExpanded || !isMobileViewport)
              ? { clipPath: 'inset(50%)' }
              : undefined
          }
          aria-hidden={!showYouTubeMusicCard}
        >
          {showYouTubeMusicCard && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-neutral-950/90 border-b border-white/10 text-[11px]">
              <span className="font-semibold text-white/95 truncate flex items-center gap-1.5">
                <Play className="w-3 h-3 text-rose-400 shrink-0" />
                <span className="truncate">
                  {musicYouTubeState === 1 || musicYouTubeState === 3
                    ? currentTrack.title
                    : 'Tap ▶ below to start YouTube audio'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsYouTubeMusicMinimized(true);
                  setMusicYouTubeNeedsTap(false);
                }}
                className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 shrink-0"
                title="Minimize YouTube mini-player"
                aria-label="Minimize YouTube mini-player"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <iframe
            ref={musicYouTubeIframeRef}
            key={`yt-audio-${resolvedYouTubeMusicId}`}
            src={musicYouTubeEmbedUrl}
            title="Background Music Player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className={showYouTubeMusicCard ? 'w-full h-[144px] sm:h-[166px] border-0 block' : 'w-full h-full border-0'}
            onLoad={() => {
              sendYouTubeListening(musicYouTubeIframeRef.current);
              [350, 950, 1800].forEach((delayMs) => {
                window.setTimeout(() => {
                  if (!musicYouTubeReadyRef.current) {
                    sendYouTubeListening(musicYouTubeIframeRef.current);
                  }
                }, delayMs);
              });
            }}
          />
        </div>
      )}

      {/* 1. Living Full-Bleed Artwork Canvas (Smooth Dual-Layer Crossfade) */}
      <div className="absolute inset-0 z-[1] bg-black pointer-events-none select-none overflow-hidden">
      {fadingOutBgMedia && (
        <img
          key={`bg-out-${fadingOutBgMedia}`}
          src={fadingOutBgMedia}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
          onError={(e) => {
            (e.target as HTMLImageElement).src = CURATED_BACKGROUNDS[0].imageUrl;
          }}
        />
      )}

      <img
        key={`bg-base-${displayedBgMedia}`}
        src={displayedBgMedia}
        alt="Background Artwork"
        className={`absolute inset-0 w-full h-full object-cover select-none pointer-events-none transition-opacity duration-700 ease-out motion-reduce:transition-none ${
          isCrossfadePreparing ? 'opacity-0' : 'opacity-100'
        } ${isBgVideoPlaying && !prefersReducedMotion ? 'animate-ambient-drift' : ''}`}
        style={{
          animationDuration: `${30 / bgVideoSpeed}s`,
          animationPlayState: isBgVideoPlaying && !prefersReducedMotion ? 'running' : 'paused',
        }}
        onError={(e) => {
          (e.target as HTMLImageElement).src = CURATED_BACKGROUNDS[0].imageUrl;
        }}
      />

      {/* Direct Video Loop Layer (HTML5 Video Element & Chunked Google Drive Streams) */}
      {isCurrentBgVideo && !isCurrentBgYouTube && !isCurrentBgDriveEmbed && currentBgVideoUrl && !hasVideoError && (
        <video
          ref={bgVideoRef}
          key={`bg-video-${currentBgVideoUrl}-${bgVideoCorsRetryNonce}`}
          src={currentBgVideoUrl}
          crossOrigin={shouldUseBgVideoCors ? 'anonymous' : undefined}
          autoPlay
          preload="auto"
          loop={!(isPlaylistLooping && activePlaylist.items.length > 1)}
          muted={isBgVideoMuted || bgVideoAutoplayMuted}
          playsInline
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none transition-opacity duration-700 motion-reduce:transition-none"
          onEnded={() => {
            if (isPlaylistLooping && activePlaylist.items.length > 1) {
              advancePlaylist(1);
            }
          }}
          onError={() => {
            if (shouldUseBgVideoCors) {
              soundEngine.markBgVideoUrlNonCors(currentBgVideoUrl);
              setBgVideoCorsRetryNonce((n) => n + 1);
              return;
            }
            if (fallbackBgVideoUrl && bgVideoFallbackStage === 0) {
              setBgVideoFallbackStage(1);
              return;
            }
            setHasVideoError(true);
            if (currentBgVideoUrl.startsWith('/api/gdrive-stream')) {
              showToast('Google Drive stream unavailable or expired — reconnect in Artworks > Google Drive');
            }
            if (isPlaylistLooping && activePlaylist.items.length > 1) {
              window.setTimeout(() => advancePlaylist(1), 1500);
            }
          }}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            soundEngine.attachBgVideoElement(vid, currentBgVideoUrl);
            attemptPlayBgVideo(vid);
          }}
          onCanPlay={(e) => {
            const vid = e.currentTarget;
            if (isBgVideoPlaying && vid.paused) {
              attemptPlayBgVideo(vid);
            }
          }}
        />
      )}

      {/* Google Drive Shared Preview Fallback Iframe Layer */}
      {isCurrentBgDriveEmbed && effectiveMediaUrl && (
        <div className="absolute inset-0 w-full h-full overflow-hidden select-none pointer-events-none transition-opacity duration-700 motion-reduce:transition-none">
          <iframe
            key={`gdrive-embed-${effectiveMediaUrl}`}
            src={effectiveMediaUrl}
            title="Google Drive Ambient Background"
            allow="autoplay; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute -top-[8%] -left-[8%] w-[116%] h-[116%] border-none pointer-events-none"
          />
        </div>
      )}
      </div>

      {/* YouTube 4K Ambient Stream Layer (Covers portrait & landscape edge-to-edge; unlocks direct tap if mobile blocks autoplay) */}
      {isCurrentBgYouTube && currentBgYouTubeId && bgYouTubeEmbedUrl && (
        <div
          className={`absolute inset-0 isolate overflow-hidden select-none transition-opacity duration-500 motion-reduce:transition-none ${
            bgYouTubeNeedsTap && !isAnyPanelOpen ? 'z-[8] pointer-events-auto' : 'z-[1] pointer-events-none'
          } ${
            isBgVideoPlaying && (bgYouTubeState === 1 || bgYouTubeState === 3)
              ? 'opacity-100'
              : bgYouTubeNeedsTap && !isAnyPanelOpen
              ? 'opacity-[0.02]'
              : 'opacity-0'
          }`}
        >
          <iframe
            ref={bgYouTubeIframeRef}
            key={`yt-bg-${currentBgYouTubeId}`}
            src={bgYouTubeEmbedUrl}
            title="Ambient Motion Background"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              width: 'max(100vw, 177.78dvh)',
              height: 'max(100dvh, 56.25vw)',
              transform: 'translate(-50%, -50%) scale(1.06)',
              border: 'none',
              pointerEvents: bgYouTubeNeedsTap && !isAnyPanelOpen ? 'auto' : 'none',
            }}
            onLoad={() => {
              sendYouTubeListening(bgYouTubeIframeRef.current);
              [350, 950, 1800].forEach((delayMs) => {
                window.setTimeout(() => {
                  if (bgYouTubeStateRef.current === -1) {
                    sendYouTubeListening(bgYouTubeIframeRef.current);
                  }
                }, delayMs);
              });
            }}
          />
        </div>
      )}

      {/* 2. Cardless Atmospheric Legibility Scrim — Wide-Feathered Radial Vignette Behind Text Band */}
      <div
        className="absolute inset-0 z-[2] pointer-events-none transition-all duration-700 motion-reduce:transition-none"
        style={{
          background: `radial-gradient(ellipse 86% 48% at 50% 50%, rgba(${adaptedTheme.scrimTint}, ${adaptedTheme.scrimOpacity}) 0%, rgba(${adaptedTheme.scrimTint}, ${(adaptedTheme.scrimOpacity * 0.5).toFixed(3)}) 46%, rgba(${adaptedTheme.scrimTint}, 0) 100%)`,
        }}
      />
      {/* Per-Mode Comfort Backdrop Layer (Dimmer + Soft Blur + Candlelight Warmth) */}
      <div
        className="absolute inset-0 z-[2] pointer-events-none transition-all duration-700 motion-reduce:transition-none"
        style={{
          backdropFilter: adaptedTheme.bgBlur > 0 ? `blur(${adaptedTheme.bgBlur}px)` : undefined,
          WebkitBackdropFilter: adaptedTheme.bgBlur > 0 ? `blur(${adaptedTheme.bgBlur}px)` : undefined,
          backgroundColor:
            adaptedTheme.bgDimmer > 0 ? `rgba(10, 8, 6, ${adaptedTheme.bgDimmer})` : 'transparent',
          backgroundImage:
            adaptedTheme.bgWarmth > 0
              ? `radial-gradient(ellipse 90% 60% at 50% 50%, rgba(245, 158, 11, ${(
                  adaptedTheme.bgWarmth * 0.45
                ).toFixed(3)}), rgba(120, 53, 15, ${(adaptedTheme.bgWarmth * 0.25).toFixed(3)}))`
              : undefined,
        }}
      />

      {/* Gentle edge gradient active while HUD is visible */}
      <div
        className={`absolute inset-0 z-[2] pointer-events-none transition-opacity duration-500 motion-reduce:transition-none ${
          effectiveHudVisible ? 'opacity-100' : 'opacity-15'
        }`}
        style={{
          background:
            'linear-gradient(to bottom, rgba(0,0,0,0.34) 0%, transparent 18%, transparent 82%, rgba(0,0,0,0.38) 100%)',
        }}
      />

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[70] px-4 py-1.5 rounded-full bg-neutral-950/80 border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur-xl text-xs font-medium text-white/95 animate-fade-in flex items-center gap-2 pointer-events-none whitespace-nowrap">
          <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 3. Auto-Hiding Peripheral Zen HUD Top Cluster */}
      <HeaderDock
        appMode={appMode}
        onChangeAppMode={handleChangeAppMode}
        activeCountdown={activeCountdown}
        isMuted={isClockMuted}
        onToggleMute={handleToggleClockMute}
        hasActiveAmbient={hasActiveAmbient}
        onOpenAmbientMixer={() => {
          setIsAmbientMixerOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenBrainDump={() => {
          setIsBrainDumpOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenCountdowns={() => {
          setIsCountdownModalOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenBackgrounds={() => handleOpenBackgrounds('curated')}
        onOpenCollections={() => {
          setIsCollectionsVaultOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenJournal={() => {
          setIsVisualJournalOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenSoundStudio={() => {
          setIsSoundStudioOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenClockCustomizer={() => {
          setIsClockCustomizerOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenNotes={() => {
          setIsNotesDrawerOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenSettings={() => {
          setIsSettingsOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenAuth={() => {
          setIsAuthOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onEnterCinemaMode={() => {
          setIsHudLockedHidden(true);
          showToast('HUD locked hidden (press H to restore)');
        }}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        isHudVisible={effectiveHudVisible}
        onHudHoverChange={handleHudHoverChange}
        onMenuOpenChange={setIsHeaderMoreOpen}
      />

      {/* 4. Central Raw, Borderless Editorial Typography Stage (Countdown or Cozy Focus) */}
      <main
        className={`relative z-10 transform-gpu pointer-events-none flex-1 flex flex-col items-center ${getVerticalAlignmentClass(
          adaptedTheme
        )} w-full no-scrollbar overflow-hidden pb-16 sm:pb-0`}
      >
        {appMode === 'countdown' ? (
          <CountdownDisplay
            targetDate={activeCountdown.targetDate}
            title={activeCountdown.title}
            subtitle={activeCountdown.subtitle}
            theme={adaptedTheme}
            includeYears={includeYears}
            onOpenCustomizer={() => {
              setIsClockCustomizerOpen(true);
              soundEngine.playTransitionWhoosh();
            }}
          />
        ) : (
          <PomodoroDisplay
            theme={adaptedTheme}
            phase={pomodoro.phase}
            isRunning={pomodoro.isRunning}
            remainingSeconds={pomodoro.remainingSeconds}
            elapsedFlowSeconds={pomodoro.elapsedFlowSeconds}
            progress={pomodoro.progress}
            completedCycleCount={pomodoro.completedCycleCount}
            lastCompletedSession={pomodoro.lastCompletedSession}
            settings={pomodoroSettings}
            studyStats={studyStats}
            activeCountdown={activeCountdown}
            hasActiveAmbient={hasActiveAmbient}
            isHudVisible={effectiveHudVisible}
            onHudHoverChange={handleHudHoverChange}
            onPopoverOpenChange={setIsPomodoroPopoverOpen}
            onToggleRun={pomodoro.toggleRun}
            onReset={pomodoro.reset}
            onExtendMinutes={pomodoro.extendMinutes}
            onSwitchPhase={pomodoro.switchPhase}
            onFinishFlow={pomodoro.finishFlowSession}
            onSelectPreset={pomodoro.selectPreset}
            onUpdateSettings={handleUpdatePomodoroSettings}
            onToggleGoalComplete={handleToggleGoalComplete}
            onOpenAmbientMixer={() => {
              setIsAmbientMixerOpen(true);
              soundEngine.playTransitionWhoosh();
            }}
            onOpenClockCustomizer={() => {
              setIsClockCustomizerOpen(true);
              soundEngine.playTransitionWhoosh();
            }}
            onOpenSoundStudio={() => {
              setIsSoundStudioOpen(true);
              soundEngine.playTransitionWhoosh();
            }}
            onOpenBackgrounds={() => handleOpenBackgrounds('curated')}
            onOpenBrainDump={() => {
              setIsBrainDumpOpen(true);
              soundEngine.playTransitionWhoosh();
            }}
            onLogSessionToJournal={handleLogSessionToJournal}
            onDismissLastCompleted={pomodoro.dismissLastCompleted}
          />
        )}
      </main>

      {/* 5. Peripheral Bottom-Left Background Motion & Loop Controls */}
      {(isCurrentBgVideo || (isPlaylistLooping && activePlaylist.items.length > 1)) && (
        <BackgroundVideoControls
          title={
            activePlaylistItem
              ? activePlaylistItem.title
              : activeCustomUrl
              ? (currentUser?.preferences?.customImages?.find(i => i.url === activeCustomUrl)?.name || 'Custom Motion Background')
              : (activeBackground?.title || 'Ambient Wallpaper')
          }
          isVideoMedia={isCurrentBgVideo}
          isYouTubeMedia={isCurrentBgYouTube}
          isDriveEmbed={isCurrentBgDriveEmbed}
          isCorsBlocked={isBgVideoCorsBlocked}
          isPlaying={isBgVideoPlaying}
          onTogglePlay={handleToggleBgVideoPlay}
          isMuted={isBgVideoMuted}
          onToggleMute={handleToggleBgVideoMute}
          volume={bgVideoVolume}
          onVolumeChange={handleBgVideoVolumeChange}
          audioFx={bgVideoFx}
          onAudioFxChange={handleBgVideoFxChange}
          hasPlaylist={isPlaylistLooping}
          playlistIndex={activePlaylistIndex}
          playlistCount={activePlaylist.items.length}
          onPlaylistPrev={() => advancePlaylist(-1)}
          onPlaylistNext={() => advancePlaylist(1)}
          onOpenPlaylistModal={() => handleOpenBackgrounds('playlist')}
          isHudVisible={effectiveHudVisible}
          onHudHoverChange={handleHudHoverChange}
          onExpandedChange={setIsBgControlsExpanded}
        />
      )}

      {/* 5b. Spotify Embedded Mini-Player (Bottom-Left StudyWithMe Card) */}
      {currentTrack.isSpotify && currentTrack.spotifyEmbedUrl && (
        <div
          onMouseEnter={() => handleHudHoverChange(true)}
          onMouseLeave={() => handleHudHoverChange(false)}
          className={`fixed left-3 sm:left-4 z-40 transition-all duration-500 motion-reduce:transition-none ${
            isCurrentBgVideo || (isPlaylistLooping && activePlaylist.items.length > 1)
              ? 'bottom-[8.5rem] sm:bottom-[4.75rem]'
              : 'bottom-[4.75rem] sm:bottom-4'
          } ${
            effectiveHudVisible
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
          aria-hidden={!effectiveHudVisible}
        >
          <div className="w-[280px] sm:w-[300px] h-[80px] rounded-xl overflow-hidden bg-black/60 backdrop-blur-xl border border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.55)]">
            <iframe
              key={`spotify-${currentTrack.id}-${currentTrack.spotifyEmbedUrl}`}
              src={currentTrack.spotifyEmbedUrl}
              title={currentTrack.title}
              width="100%"
              height="80"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              className="w-full h-[80px] border-0"
            />
          </div>
        </div>
      )}

      {/* 5c. Mobile / Autoplay Recovery Pills for Blocked Video or Music */}
      {!isAnyPanelOpen &&
        ((bgVideoTapNeeded && isCurrentBgVideo && !isCurrentBgYouTube && !hasVideoError && isBgVideoPlaying) ||
          (!bgVideoTapNeeded &&
            bgVideoAutoplayMuted &&
            !isBgVideoMuted &&
            isCurrentBgVideo &&
            !isCurrentBgYouTube &&
            !hasVideoError &&
            isBgVideoPlaying) ||
          (bgYouTubeNeedsTap && isCurrentBgYouTube && isBgVideoPlaying) ||
          (isMusicBlockedByBrowser && isMusicPlaying && !currentTrack.isYouTube && !currentTrack.isSpotify)) && (
          <div className="fixed bottom-[8.25rem] sm:bottom-20 left-1/2 -translate-x-1/2 z-[45] flex flex-wrap items-center justify-center gap-2 px-3 pointer-events-none">
            {bgVideoTapNeeded && isCurrentBgVideo && !isCurrentBgYouTube && !hasVideoError && isBgVideoPlaying && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.init(true);
                  setHasInteractedAudio(true);
                  attemptPlayBgVideo(bgVideoRef.current);
                }}
                className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 hover:bg-black/90 text-white border border-white/20 backdrop-blur-xl shadow-lg text-xs font-medium tracking-wide transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Tap to start background video</span>
              </button>
            )}

            {!bgVideoTapNeeded &&
              bgVideoAutoplayMuted &&
              !isBgVideoMuted &&
              isCurrentBgVideo &&
              !isCurrentBgYouTube &&
              !hasVideoError &&
              isBgVideoPlaying && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.init(true);
                    setHasInteractedAudio(true);
                    setBgVideoAutoplayMuted(false);
                    const vid = bgVideoRef.current;
                    if (vid) {
                      vid.muted = false;
                      vid.volume = bgVideoVolume;
                      soundEngine.attachBgVideoElement(vid, currentBgVideoUrl);
                      if (vid.paused) {
                        attemptPlayBgVideo(vid);
                      }
                    }
                  }}
                  className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 hover:bg-black/90 text-white border border-white/20 backdrop-blur-xl shadow-lg text-xs font-medium tracking-wide transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Video muted · Tap to unmute</span>
                </button>
              )}

            {bgYouTubeNeedsTap && isCurrentBgYouTube && isBgVideoPlaying && (
              <div className="pointer-events-none flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 text-white border border-white/20 backdrop-blur-xl shadow-lg text-xs font-medium tracking-wide">
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Tap background anywhere to start YouTube video</span>
              </div>
            )}

            {isMusicBlockedByBrowser && isMusicPlaying && !currentTrack.isYouTube && !currentTrack.isSpotify && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.init(true);
                  setHasInteractedAudio(true);
                  soundEngine.playTrack(currentTrack);
                }}
                className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/75 hover:bg-black/90 text-white border border-white/20 backdrop-blur-xl shadow-lg text-xs font-medium tracking-wide transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Tap to play music</span>
              </button>
            )}
          </div>
        )}

      {/* 6. Peripheral Bottom-Right Music Player Mini-Dock (Desktop/Tablet) */}
      <MusicPlayerDock
        appMode={appMode}
        currentTrack={currentTrack}
        setCurrentTrack={setActiveTrack}
        isMusicPlaying={isMusicPlaying}
        setIsMusicPlaying={setActiveMusicPlaying}
        isMusicMuted={isMusicMuted}
        onToggleMusicMuted={handleToggleMusicMute}
        musicFx={musicFx}
        onChangeMusicFx={handleChangeMusicFx}
        isMusicCorsBlocked={isMusicCorsBlocked}
        onAudioInteraction={() => setHasInteractedAudio(true)}
        onOpenSoundStudio={() => setIsSoundStudioOpen(true)}
        isHudVisible={effectiveHudVisible}
        onHudHoverChange={handleHudHoverChange}
      />

      {/* 7. Mobile Bottom Control Dock (< sm) */}
      <MobileBottomDock
        appMode={appMode}
        currentTrack={currentTrack}
        isMusicPlaying={isMusicPlaying}
        onToggleMusicPlay={() => { void handleToggleMobileMusicPlay(); }}
        isPomodoroRunning={pomodoro.isRunning}
        onTogglePomodoroRun={pomodoro.toggleRun}
        hasActiveAmbient={hasActiveAmbient}
        onOpenAmbientMixer={() => {
          setIsAmbientMixerOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenSoundStudio={() => {
          setIsSoundStudioOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenBrainDump={() => {
          setIsBrainDumpOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenJournal={() => {
          setIsVisualJournalOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenThemes={() => {
          setIsClockCustomizerOpen(true);
          soundEngine.playTransitionWhoosh();
        }}
        onOpenArtworks={() => handleOpenBackgrounds('curated')}
        isHudVisible={effectiveHudVisible}
        onHudHoverChange={handleHudHoverChange}
      />

      {/* 8. Ghost HUD Restore Pill (Appears only on direct top-right corner hover when HUD is locked hidden) */}
      {(isHudLockedHidden || isFullscreen) && !isAnyPanelOpen && (
        <div className="fixed top-4 right-4 z-50 opacity-80 sm:opacity-0 sm:hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300 flex items-center gap-2">
          {isHudLockedHidden && (
            <button
              onClick={() => {
                setIsHudLockedHidden(false);
                wakeHud();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/15 text-xs font-medium text-white transition-all shadow-xl backdrop-blur-md"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-300" />
              <span>Show HUD (H)</span>
            </button>
          )}
          {isFullscreen && !effectiveHudVisible && (
            <button
              onClick={() => {
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/15 text-xs font-medium text-white transition-all shadow-xl backdrop-blur-md"
            >
              <Minimize2 className="w-3.5 h-3.5 text-white/80" />
              <span>Exit Fullscreen (F)</span>
            </button>
          )}
        </div>
      )}

      {/* 9. First-Interaction Audio Unlock Toast */}
      {!hasInteractedAudio && effectiveHudVisible && (
        <AudioUnlockBanner
          liftForCenterDock={isPomodoroMode || isCurrentBgVideo || (isPlaylistLooping && activePlaylist.items.length > 1)}
          onDismiss={() => {
            setHasInteractedAudio(true);
            handleSetClockMuted(true);
          }}
          onEnableAudio={() => {
            setHasInteractedAudio(true);
            soundEngine.init(true);
            if (bgVideoRef.current && currentBgVideoUrl) {
              soundEngine.attachBgVideoElement(bgVideoRef.current, currentBgVideoUrl);
              if (isBgVideoPlaying && bgVideoRef.current.paused) {
                attemptPlayBgVideo(bgVideoRef.current);
              }
            } else if (bgVideoRef.current && isBgVideoPlaying && bgVideoRef.current.paused) {
              attemptPlayBgVideo(bgVideoRef.current);
            }
            if (!isPomodoroMode) {
              handleSetClockMuted(false);
              soundEngine.playTick();
            } else {
              soundEngine.setClockMuted(isClockMuted);
              soundEngine.playSelect();
            }
            if (ambientDrone) {
              soundEngine.toggleDrone(true);
            }
            if (isMusicPlaying) {
              if (!currentTrack.isYouTube && !currentTrack.isSpotify) {
                soundEngine.playTrack(currentTrack);
              } else if (currentTrack.isYouTube) {
                setIsYouTubeMusicMinimized(false);
                syncMusicYouTubePlayer(musicYouTubeIframeRef.current);
              }
            }
          }}
        />
      )}

      {/* 10. Modals */}
      <BackgroundModal
        isOpen={isBackgroundModalOpen}
        onClose={() => setIsBackgroundModalOpen(false)}
        initialTab={backgroundModalTab}
        appMode={appMode}
        onOpenInterests={() => setIsInterestModalOpen(true)}
        activeBackground={activeBackground}
        setActiveBackground={handleSelectCuratedBackground}
        activeCustomUrl={activeCustomUrl}
        setActiveCustomUrl={handleSelectCustomUrl}
        activeCountdown={activeCountdown}
        playlist={activePlaylist}
        playlistIndex={activePlaylistIndex}
        onUpdatePlaylist={handleUpdatePlaylist}
        onJumpPlaylistIndex={handleJumpPlaylistIndex}
      />

      <InterestModal
        isOpen={isInterestModalOpen}
        onClose={() => setIsInterestModalOpen(false)}
      />

      <CountdownModal
        isOpen={isCountdownModalOpen}
        onClose={() => setIsCountdownModalOpen(false)}
        activeCountdownId={activeCountdown.id}
        onSelectCountdown={(id) => {
          updatePreferences({ activeCountdownId: id });
          soundEngine.playSelect();
        }}
        onOpenNotes={() => setIsNotesDrawerOpen(true)}
      />

      <ClockCustomizerModal
        isOpen={isClockCustomizerOpen}
        onClose={() => setIsClockCustomizerOpen(false)}
        appMode={appMode}
        clockPreset={activeClockPreset}
        setClockPreset={(preset) => {
          applyThemePreset(preset, false, false);
        }}
        customSettings={activeCustomSettings}
        setCustomSettings={handleUpdateCustomSettings}
        activeCountdown={activeCountdown}
        onUpdateCountdown={(event) => {
          updatePreferences({
            customCountdowns: countdowns.map(c => c.id === event.id ? event : c)
          });
        }}
      />

      <NotesDrawer
        isOpen={isNotesDrawerOpen}
        onClose={() => setIsNotesDrawerOpen(false)}
        activeCountdown={activeCountdown}
        onSelectCountdown={(id) => {
          updatePreferences({ activeCountdownId: id });
          soundEngine.playSelect();
        }}
      />

      <SoundManagerModal
        isOpen={isSoundStudioOpen}
        onClose={() => setIsSoundStudioOpen(false)}
        appMode={appMode}
        soundType={soundType}
        setSoundType={handleSetSoundType}
        isMuted={isMusicMuted}
        onToggleMute={handleToggleMusicMute}
        isClockMuted={isClockMuted}
        onToggleClockMute={handleToggleClockMute}
        musicVolume={musicVolume}
        setMusicVolume={handleSetMusicVolume}
        currentTrack={currentTrack}
        setCurrentTrack={setActiveTrack}
        isMusicPlaying={isMusicPlaying}
        setIsMusicPlaying={setActiveMusicPlaying}
        musicFx={musicFx}
        onChangeMusicFx={handleChangeMusicFx}
        isMusicCorsBlocked={isMusicCorsBlocked}
        onAudioInteraction={() => setHasInteractedAudio(true)}
        ambientMix={ambientMix}
        onChangeAmbientMix={handleChangeAmbientMix}
      />

      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        appMode={appMode}
        clockVolume={clockVolume}
        setClockVolume={handleSetClockVolume}
        isClockMuted={isClockMuted}
        setIsClockMuted={handleSetClockMuted}
        soundType={soundType}
        setSoundType={handleSetSoundType}
        musicVolume={musicVolume}
        setMusicVolume={handleSetMusicVolume}
        isMusicMuted={isMusicMuted}
        setIsMusicMuted={handleSetMusicMuted}
        ambientDrone={ambientDrone}
        setAmbientDrone={handleSetAmbientDrone}
        clockPreset={activeClockPreset}
        setClockPreset={(preset: ClockStylePreset) => {
          applyThemePreset(preset, true, false);
        }}
        includeYears={includeYears}
        setIncludeYears={(inc: boolean) => {
          setIncludeYears(inc);
          updatePreferences({ includeYears: inc });
        }}
        pomodoroSettings={pomodoroSettings}
        onUpdatePomodoroSettings={handleUpdatePomodoroSettings}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
      />

      <CollectionsVaultModal
        isOpen={isCollectionsVaultOpen}
        onClose={() => setIsCollectionsVaultOpen(false)}
        activeBackground={activeBackground}
        onSelectBackground={handleSelectCustomUrl}
        currentClockPreset={activeClockPreset}
        onSelectClockPreset={(preset) => {
          applyThemePreset(preset, false, false);
        }}
        customSettings={activeCustomSettings}
        onUpdateCustomSettings={handleUpdateCustomSettings}
        currentTrack={currentTrack}
        onSelectMusicTrack={(track) => {
          setHasInteractedAudio(true);
          setActiveTrack(track);
          const autoPlay = !track.isSpotify;
          setActiveMusicPlaying(autoPlay);
          if (!track.isSpotify) {
            soundEngine.playTrack(track);
          } else {
            soundEngine.pauseMusic();
          }
          updatePreferences(
            isPomodoroMode
              ? {
                  pomodoroMusicTrackId: track.id,
                  pomodoroMusicYouTubeId: track.isYouTube ? track.youTubeId : undefined,
                  pomodoroIsMusicPlaying: autoPlay,
                }
              : {
                  currentMusicTrackId: track.id,
                  currentMusicYouTubeId: track.isYouTube ? track.youTubeId : undefined,
                  isMusicPlaying: autoPlay,
                }
          );
        }}
        isMusicPlaying={isMusicPlaying}
        onToggleMusicPlay={() => {
          if (currentTrack.isSpotify) return;
          setHasInteractedAudio(true);
          const next = !isMusicPlaying;
          setActiveMusicPlaying(next);
          if (next) {
            soundEngine.playTrack(currentTrack);
          } else {
            soundEngine.pauseMusic();
          }
          updatePreferences(
            isPomodoroMode
              ? { pomodoroIsMusicPlaying: next, pomodoroMusicTrackId: currentTrack.id }
              : { isMusicPlaying: next, currentMusicTrackId: currentTrack.id }
          );
        }}
        onShowToast={showToast}
      />

      <VisualJournalDrawer
        isOpen={isVisualJournalOpen}
        onClose={() => setIsVisualJournalOpen(false)}
        onShowToast={showToast}
      />

      <AmbientMixerPopover
        isOpen={isAmbientMixerOpen}
        onClose={() => setIsAmbientMixerOpen(false)}
        appMode={appMode}
        ambientMix={ambientMix}
        onChangeMix={handleChangeAmbientMix}
        pomodoroSettings={pomodoroSettings}
        onUpdatePomodoroSettings={handleUpdatePomodoroSettings}
        activeCustomSettings={activeCustomSettings}
        onUpdateCustomSettings={handleUpdateCustomSettings}
      />

      {isBrainDumpOpen && (
        <QuickBrainDumpModal
          isOpen={isBrainDumpOpen}
          onClose={() => setIsBrainDumpOpen(false)}
          activeCountdownTitle={activeCountdown.title}
          onSaveToGoal={handleQuickSaveGoal}
          onSaveToJournal={handleQuickSaveJournal}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
