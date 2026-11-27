import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { get as idbGet } from 'idb-keyval';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CountdownDisplay } from './components/CountdownDisplay';
import { HeaderDock } from './components/HeaderDock';
import { BackgroundModal } from './components/BackgroundModal';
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
import { CURATED_BACKGROUNDS, getDailyBackground, type BackgroundItem } from './data/curatedBackgrounds';
import { CLOCK_PRESETS, getAdaptedTheme, type ClockStylePreset } from './utils/themeAdapter';
import { soundEngine, type SoundEffectType, type MusicTrack, BUILTIN_MUSIC_TRACKS } from './audio/soundEngine';
import {
  DEFAULT_COUNTDOWN_EVENTS,
  type CountdownEvent,
  DEFAULT_CLOCK_CUSTOM_SETTINGS,
  type ClockCustomSettings,
} from './utils/countdown';
import { Eye, Minimize2, Check } from 'lucide-react';
import { extractYouTubeId, sendYouTubeCommand, sendYouTubeListening, buildYouTubeEmbedUrl } from './utils/mediaUrlParser';

function AppContent() {
  const { currentUser, updatePreferences } = useAuth();

  // Preferences from currentUser
  const preferences = currentUser?.preferences;

  // Background State
  const initialDaily = getDailyBackground(preferences?.interests || ['doom', 'marvel'], 0);
  const [activeBackground, setActiveBackground] = useState<BackgroundItem>(() => {
    if (preferences?.activeBackgroundId) {
      const found = CURATED_BACKGROUNDS.find(b => b.id === preferences.activeBackgroundId);
      if (found) return found;
    }
    return initialDaily;
  });
  const [activeCustomUrl, setActiveCustomUrl] = useState<string | undefined>(preferences?.activeCustomImageUrl);
  const [hasVideoError, setHasVideoError] = useState(false);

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

  // Independent Dual Audio Channels
  // Channel 1: Clock Ticking Sound
  const [clockVolume, setClockVolume] = useState<number>(preferences?.volume ?? 0.6);
  const [isClockMuted, setIsClockMuted] = useState<boolean>(preferences?.isMuted ?? false);
  const [soundType, setSoundType] = useState<SoundEffectType>(preferences?.soundType ?? 'doomsday');

  // Channel 2: Background Music Sound
  const [musicVolume, setMusicVolume] = useState<number>(preferences?.musicVolume ?? 0.5);
  const [isMusicMuted, setIsMusicMuted] = useState<boolean>(preferences?.isMusicMuted ?? false);
  const [ambientDrone, setAmbientDrone] = useState<boolean>(preferences?.ambientDrone ?? false);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack>(() => {
    if (preferences?.currentMusicTrackId) {
      const found = BUILTIN_MUSIC_TRACKS.find(t => t.id === preferences.currentMusicTrackId);
      if (found) return found;
      const savedCustom = preferences?.customMusicTracks?.find(t => t.id === preferences.currentMusicTrackId);
      if (savedCustom) return savedCustom;
    }
    return BUILTIN_MUSIC_TRACKS[0];
  });
  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(preferences?.isMusicPlaying ?? false);
  const [hasInteractedAudio, setHasInteractedAudio] = useState(false);

  const isMusicPlayingRef = useRef(isMusicPlaying);
  const isMusicMutedRef = useRef(isMusicMuted);
  const musicVolumeRef = useRef(musicVolume);
  const musicYouTubeReadyRef = useRef(false);
  isMusicPlayingRef.current = isMusicPlaying;
  isMusicMutedRef.current = isMusicMuted;
  musicVolumeRef.current = musicVolume;

  const resolvedYouTubeMusicId = useMemo(() => {
    if (!currentTrack.isYouTube || !currentTrack.youTubeId) return '';
    // Migrate retired legacy Lofi Girl livestream ID to active stream ID
    return currentTrack.youTubeId === '5qap5aO4i9A' ? 'jfKfPfyJRdk' : currentTrack.youTubeId;
  }, [currentTrack.isYouTube, currentTrack.youTubeId]);

  useEffect(() => {
    musicYouTubeReadyRef.current = false;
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
      controls: false,
      loop: !isLiveStream,
      isLive: isLiveStream,
    });
  }, [currentTrack.id, resolvedYouTubeMusicId]);

  // Background Video Controls & State
  const [bgVideoVolume, setBgVideoVolume] = useState<number>(preferences?.bgVideoVolume ?? 0.7);
  const [isBgVideoMuted, setIsBgVideoMuted] = useState<boolean>(preferences?.bgVideoMuted ?? true);
  const [isBgVideoPlaying, setIsBgVideoPlaying] = useState<boolean>(preferences?.bgVideoPlaying ?? true);
  const [bgVideoSpeed, setBgVideoSpeed] = useState<number>(preferences?.bgVideoSpeed ?? 1.0);
  const bgVideoRef = useRef<HTMLVideoElement>(null);
  const bgYouTubeIframeRef = useRef<HTMLIFrameElement>(null);
  const musicYouTubeIframeRef = useRef<HTMLIFrameElement>(null);

  // Clock Style & Display Settings
  const [clockPreset, setClockPreset] = useState<ClockStylePreset>(preferences?.clockPreset ?? 'liquid_glass');
  const [includeYears, setIncludeYears] = useState<boolean>(preferences?.includeYears ?? true);
  const [customSettings, setCustomSettings] = useState<ClockCustomSettings>(
    preferences?.clockCustomSettings || DEFAULT_CLOCK_CUSTOM_SETTINGS
  );

  // Synchronize clock preset theme when preferences update from cloud / login
  useEffect(() => {
    if (preferences?.clockPreset) {
      setClockPreset(preferences.clockPreset);
    }
  }, [preferences?.clockPreset]);

  // Synchronize includeYears when preferences update
  useEffect(() => {
    if (typeof preferences?.includeYears === 'boolean') {
      setIncludeYears(preferences.includeYears);
    }
  }, [preferences?.includeYears]);

  // Sync customSettings if preferences update
  useEffect(() => {
    if (preferences?.clockCustomSettings) {
      setCustomSettings(preferences.clockCustomSettings);
    }
  }, [preferences?.clockCustomSettings]);

  // Synchronize audio and video preferences when user profile loads from cloud
  useEffect(() => {
    if (preferences?.volume !== undefined) {
      setClockVolume(preferences.volume);
      soundEngine.setClockVolume(preferences.volume);
    }
    if (preferences?.isMuted !== undefined) {
      setIsClockMuted(preferences.isMuted);
      soundEngine.setClockMuted(preferences.isMuted);
    }
    if (preferences?.soundType) {
      setSoundType(preferences.soundType);
      soundEngine.setSoundType(preferences.soundType);
    }
    if (preferences?.ambientDrone !== undefined) {
      setAmbientDrone(preferences.ambientDrone);
      soundEngine.toggleDrone(preferences.ambientDrone);
    }
    if (preferences?.musicVolume !== undefined) {
      setMusicVolume(preferences.musicVolume);
      soundEngine.setMusicVolume(preferences.musicVolume);
    }
    if (preferences?.isMusicMuted !== undefined) {
      setIsMusicMuted(preferences.isMusicMuted);
      soundEngine.setMusicMuted(preferences.isMusicMuted);
    }
    if (preferences?.isMusicPlaying !== undefined) {
      setIsMusicPlaying(preferences.isMusicPlaying);
    }
    if (preferences?.currentMusicTrackId) {
      const found = BUILTIN_MUSIC_TRACKS.find(t => t.id === preferences.currentMusicTrackId);
      if (found) {
        setCurrentTrack(found);
      } else {
        const savedCustom = preferences?.customMusicTracks?.find(
          t => t.id === preferences.currentMusicTrackId
        );
        if (savedCustom) {
          if (!savedCustom.isYouTube && !savedCustom.url.startsWith('synthetic:') && (!savedCustom.url || savedCustom.url.startsWith('blob:'))) {
            void idbGet(`media_blob_${savedCustom.id}`).then(blob => {
              if (blob instanceof Blob) {
                setCurrentTrack({ ...savedCustom, url: URL.createObjectURL(blob) });
              } else {
                setCurrentTrack(savedCustom);
              }
            }).catch(() => setCurrentTrack(savedCustom));
          } else {
            setCurrentTrack(savedCustom);
          }
        } else if (preferences.currentMusicYouTubeId) {
          const ytId = preferences.currentMusicYouTubeId === '5qap5aO4i9A'
            ? 'jfKfPfyJRdk'
            : preferences.currentMusicYouTubeId;
          setCurrentTrack({
            id: preferences.currentMusicTrackId,
            title: 'Custom YouTube Soundtrack',
            artist: 'YouTube Stream',
            url: `https://www.youtube.com/watch?v=${ytId}`,
            isCustom: true,
            isVideo: true,
            isYouTube: true,
            youTubeId: ytId,
          });
        }
      }
    }
    if (preferences?.bgVideoVolume !== undefined) setBgVideoVolume(preferences.bgVideoVolume);
    if (preferences?.bgVideoMuted !== undefined) setIsBgVideoMuted(preferences.bgVideoMuted);
    if (preferences?.bgVideoPlaying !== undefined) setIsBgVideoPlaying(preferences.bgVideoPlaying);
    if (preferences?.bgVideoSpeed !== undefined) setBgVideoSpeed(preferences.bgVideoSpeed);
  }, [
    preferences?.volume,
    preferences?.isMuted,
    preferences?.soundType,
    preferences?.ambientDrone,
    preferences?.musicVolume,
    preferences?.isMusicMuted,
    preferences?.isMusicPlaying,
    preferences?.currentMusicTrackId,
    preferences?.currentMusicYouTubeId,
    preferences?.customMusicTracks,
    preferences?.bgVideoVolume,
    preferences?.bgVideoMuted,
    preferences?.bgVideoPlaying,
    preferences?.bgVideoSpeed,
  ]);

  // Synchronize SoundEngine playback state with React music state (handles initial mount & persisted sessions)
  useEffect(() => {
    if (isMusicPlaying) {
      if (!currentTrack.isYouTube) {
        const active = soundEngine.getCurrentTrack();
        const needsStart =
          !soundEngine.isMusicActive() ||
          active.id !== currentTrack.id ||
          active.url !== currentTrack.url;
        if (needsStart && currentTrack.url) {
          soundEngine.playTrack(currentTrack);
        }
      } else {
        // Ensure any previously running synthetic/HTML audio stops cleanly when YouTube takes over
        if (soundEngine.isMusicActive() && !soundEngine.getCurrentTrack().isYouTube) {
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
  }, [isMusicPlaying, isMusicMuted, musicVolume, currentTrack.isYouTube, resolvedYouTubeMusicId, syncMusicYouTubePlayer]);

  // Synchronize video element properties directly
  useEffect(() => {
    if (bgVideoRef.current) {
      bgVideoRef.current.volume = isBgVideoMuted ? 0 : bgVideoVolume;
      bgVideoRef.current.muted = isBgVideoMuted;
      bgVideoRef.current.playbackRate = bgVideoSpeed;
      if (isBgVideoPlaying) {
        bgVideoRef.current.play().catch(() => {});
      } else {
        bgVideoRef.current.pause();
      }
    }
  }, [bgVideoVolume, isBgVideoMuted, isBgVideoPlaying, bgVideoSpeed]);

  const handleUpdateCustomSettings = (newSettings: ClockCustomSettings) => {
    setCustomSettings(newSettings);
    updatePreferences({ clockCustomSettings: newSettings });
  };

  // Active Countdown Event
  const countdowns = preferences?.customCountdowns || DEFAULT_COUNTDOWN_EVENTS;
  const activeEventId = preferences?.activeCountdownId || 'doomsday';
  const activeCountdown: CountdownEvent = countdowns.find(c => c.id === activeEventId) || countdowns[0] || DEFAULT_COUNTDOWN_EVENTS[0];

  // Modals & UI States
  const [isBackgroundModalOpen, setIsBackgroundModalOpen] = useState(false);
  const [backgroundModalTab, setBackgroundModalTab] = useState<'daily' | 'curated' | 'custom' | 'web'>('curated');
  const [isCollectionsVaultOpen, setIsCollectionsVaultOpen] = useState(false);
  const [isVisualJournalOpen, setIsVisualJournalOpen] = useState(false);
  const [isInterestModalOpen, setIsInterestModalOpen] = useState(false);
  const [isCountdownModalOpen, setIsCountdownModalOpen] = useState(false);

  const handleOpenBackgrounds = (tab: 'daily' | 'curated' | 'custom' | 'web' = 'curated') => {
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
    isAuthOpen;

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
  }, []);

  // Track reduced-motion media preference
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setPrefersReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Theme selection helper (updates preset + clears conflicting per-preset overrides cleanly)
  const applyThemePreset = useCallback(
    (preset: ClockStylePreset, clearOverrides = true, silent = false) => {
      setClockPreset(preset);
      let nextCustom = customSettings;
      if (clearOverrides) {
        nextCustom = {
          ...customSettings,
          primaryColor: '',
          titleColor: '',
          fontFamily: '',
          titleFontFamily: '',
          shadowStyle: undefined,
        };
        setCustomSettings(nextCustom);
      }
      updatePreferences({
        clockPreset: preset,
        ...(clearOverrides ? { clockCustomSettings: nextCustom } : {}),
      });
      if (!silent) {
        soundEngine.playSelect();
        const info = CLOCK_PRESETS[preset];
        showToast(`${info?.icon || '🎨'} Theme: ${info?.label || preset}`);
      }
    },
    [customSettings, showToast, updatePreferences]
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

  // Synchronize audio engine channels on mount
  useEffect(() => {
    soundEngine.setSoundType(soundType);
    soundEngine.setClockVolume(clockVolume);
    soundEngine.setClockMuted(isClockMuted);
    soundEngine.setMusicVolume(musicVolume);
    soundEngine.setMusicMuted(isMusicMuted);
    if (ambientDrone) {
      soundEngine.toggleDrone(true);
    }
  }, []);

  // 24-Hour Auto-Rotation Background Engine (Only runs if user explicitly opted in to daily auto-rotation)
  useEffect(() => {
    if (preferences?.autoRotate24h === true && !activeCustomUrl && preferences?.activeBackgroundId?.startsWith('daily-')) {
      const lastRot = preferences?.lastRotationTimestamp || 0;
      const now = Date.now();
      const oneDayMs = 24 * 60 * 60 * 1000;
      
      if (now - lastRot > oneDayMs) {
        const daily = getDailyBackground(preferences?.interests || ['doom', 'marvel'], 0);
        setActiveBackground(daily);
        updatePreferences({
          activeBackgroundId: daily.id,
          lastRotationTimestamp: now
        });
      }
    }
  }, [preferences?.autoRotate24h, activeCustomUrl, preferences?.activeBackgroundId]);

  // Synchronize active wallpaper whenever preferences update from cloud / storage
  useEffect(() => {
    if (preferences?.activeCustomImageUrl) {
      setActiveCustomUrl(preferences.activeCustomImageUrl);
    } else {
      setActiveCustomUrl(undefined);
      if (preferences?.activeBackgroundId) {
        const found = CURATED_BACKGROUNDS.find(b => b.id === preferences.activeBackgroundId);
        if (found) {
          setActiveBackground(found);
          return;
        }
      }
      const daily = getDailyBackground(preferences?.interests || ['doom', 'marvel'], 0);
      setActiveBackground(daily);
    }
  }, [preferences?.activeCustomImageUrl, preferences?.activeBackgroundId, preferences?.interests]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // Fullscreen listener & Ergonomic Keyboard Shortcuts (F, H, T, Esc)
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
        const idx = presetKeys.indexOf(clockPreset);
        const step = e.shiftKey ? -1 : 1;
        const nextIdx = (idx + step + presetKeys.length) % presetKeys.length;
        applyThemePreset(presetKeys[nextIdx], true);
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
    clockPreset,
    closeAllPanels,
    wakeHud,
    toggleFullscreen,
    applyThemePreset,
    showToast,
  ]);

  const handleToggleClockMute = () => {
    const next = !isClockMuted;
    setIsClockMuted(next);
    soundEngine.setClockMuted(next);
    updatePreferences({ isMuted: next });
    soundEngine.playSelect();
  };

  const handleToggleMusicMute = () => {
    const next = !isMusicMuted;
    setIsMusicMuted(next);
    soundEngine.setMusicMuted(next);
    updatePreferences({ isMusicMuted: next });
    soundEngine.playSelect();
  };

  // Background Media Detection (YouTube vs Video vs Motion Artwork vs Still Image)
  const isCurrentBgYouTube = Boolean(
    (activeCustomUrl && (
      preferences?.activeCustomMediaIsYouTube ||
      extractYouTubeId(activeCustomUrl) !== null ||
      currentUser?.preferences?.customImages?.find(
        i => i.url === activeCustomUrl || i.id === preferences?.activeCustomImageId
      )?.isYouTube
    )) ||
    (!activeCustomUrl && activeBackground?.isYouTube)
  );

  const currentBgYouTubeId =
    (activeCustomUrl && (preferences?.activeCustomMediaYouTubeId || extractYouTubeId(activeCustomUrl))) ||
    (!activeCustomUrl && activeBackground?.youTubeId) ||
    '';

  const isCurrentBgVideo = isCurrentBgYouTube || Boolean(
    (activeCustomUrl && (
      activeCustomUrl.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i) ||
      preferences?.activeCustomMediaIsVideo ||
      currentUser?.preferences?.customImages?.find(
        i => i.url === activeCustomUrl || i.id === preferences?.activeCustomImageId
      )?.isVideo
    )) ||
    (!activeCustomUrl && (activeBackground?.isVideo || Boolean(activeBackground?.videoUrl) || preferences?.bgMotionEnabled))
  );

  const currentBgVideoUrl = activeCustomUrl && (
    activeCustomUrl.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i) ||
    currentUser?.preferences?.customImages?.find(i => i.url === activeCustomUrl || i.id === preferences?.activeCustomImageId)?.isVideo
  )
    ? activeCustomUrl
    : (!activeCustomUrl && activeBackground?.isVideo && activeBackground?.videoUrl ? activeBackground.videoUrl : undefined);

  const currentBgMedia = activeCustomUrl && !activeCustomUrl.match(/\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i)
    ? activeCustomUrl
    : (activeBackground?.imageUrl || CURATED_BACKGROUNDS[0].imageUrl);

  // Background Video & YouTube Control Handlers
  const handleToggleBgVideoPlay = () => {
    const next = !isBgVideoPlaying;
    setIsBgVideoPlaying(next);
    updatePreferences({ bgVideoPlaying: next });
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      sendYouTubeCommand(bgYouTubeIframeRef.current, next ? 'playVideo' : 'pauseVideo');
    } else if (bgVideoRef.current) {
      if (next) bgVideoRef.current.play().catch(() => {});
      else bgVideoRef.current.pause();
    }
  };

  const handleToggleBgVideoMute = () => {
    const next = !isBgVideoMuted;
    setIsBgVideoMuted(next);
    updatePreferences({ bgVideoMuted: next });
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      if (next) {
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'mute');
      } else {
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'unMute');
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'setVolume', [Math.round(bgVideoVolume * 100)]);
      }
    } else if (bgVideoRef.current) {
      bgVideoRef.current.muted = next;
      bgVideoRef.current.volume = next ? 0 : bgVideoVolume;
    }
  };

  const handleBgVideoVolumeChange = (vol: number) => {
    setBgVideoVolume(vol);
    updatePreferences({ bgVideoVolume: vol });
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      sendYouTubeCommand(bgYouTubeIframeRef.current, 'setVolume', [Math.round(vol * 100)]);
      if (vol > 0 && isBgVideoMuted) {
        setIsBgVideoMuted(false);
        sendYouTubeCommand(bgYouTubeIframeRef.current, 'unMute');
        updatePreferences({ bgVideoMuted: false });
      }
    } else if (bgVideoRef.current) {
      bgVideoRef.current.volume = vol;
      if (vol > 0 && isBgVideoMuted) {
        setIsBgVideoMuted(false);
        bgVideoRef.current.muted = false;
        updatePreferences({ bgVideoMuted: false });
      }
    }
  };

  const handleBgVideoSpeedChange = (spd: number) => {
    setBgVideoSpeed(spd);
    updatePreferences({ bgVideoSpeed: spd });
    if (isCurrentBgYouTube && bgYouTubeIframeRef.current) {
      sendYouTubeCommand(bgYouTubeIframeRef.current, 'setPlaybackRate', [spd]);
    } else if (bgVideoRef.current) {
      bgVideoRef.current.playbackRate = spd;
    }
  };

  // Background YouTube synchronizer pulse
  useEffect(() => {
    if (!isCurrentBgYouTube || !currentBgYouTubeId || !bgYouTubeIframeRef.current) return;

    const syncBg = () => {
      const iframe = bgYouTubeIframeRef.current;
      if (!iframe) return;
      if (isBgVideoPlaying) {
        sendYouTubeCommand(iframe, 'playVideo');
      } else {
        sendYouTubeCommand(iframe, 'pauseVideo');
      }
      if (!isBgVideoMuted) {
        sendYouTubeCommand(iframe, 'unMute');
        sendYouTubeCommand(iframe, 'setVolume', [Math.round(bgVideoVolume * 100)]);
      } else {
        sendYouTubeCommand(iframe, 'mute');
      }
      sendYouTubeCommand(iframe, 'setPlaybackRate', [bgVideoSpeed]);
      sendYouTubeCommand(iframe, 'setPlaybackQuality', ['highres']);
      sendYouTubeCommand(iframe, 'setPlaybackQualityRange', ['hd1080', 'highres']);
    };

    syncBg();

    if (isBgVideoPlaying) {
      const interval = setInterval(syncBg, 400);
      const timer = setTimeout(() => clearInterval(interval), 3200);
      return () => {
        clearInterval(interval);
        clearTimeout(timer);
      };
    }
  }, [isCurrentBgYouTube, currentBgYouTubeId, isBgVideoPlaying, isBgVideoMuted, bgVideoVolume, bgVideoSpeed]);

  // Global YouTube IFrame message listener for handshake and onReady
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
            showToast('YouTube blocked embedded playback for this track — try another stream or synthetic theme');
          }
          return;
        }

        const isReadySignal =
          data?.event === 'onReady' ||
          data?.event === 'initialDelivery' ||
          data?.info?.playerState !== undefined;

        if (!isReadySignal) return;

        if (isMusicSource && currentTrack.isYouTube && musicYouTubeIframeRef.current) {
          musicYouTubeReadyRef.current = true;
          if (data?.event === 'onReady' || data?.event === 'initialDelivery' || data?.info?.playerState === -1) {
            syncMusicYouTubePlayer(musicYouTubeIframeRef.current);
          }
        }

        if (isBgSource && isCurrentBgYouTube && bgYouTubeIframeRef.current) {
          if (isBgVideoPlaying) {
            sendYouTubeCommand(bgYouTubeIframeRef.current, 'playVideo');
          } else {
            sendYouTubeCommand(bgYouTubeIframeRef.current, 'pauseVideo');
          }
          if (!isBgVideoMuted) {
            sendYouTubeCommand(bgYouTubeIframeRef.current, 'unMute');
            sendYouTubeCommand(bgYouTubeIframeRef.current, 'setVolume', [Math.round(bgVideoVolume * 100)]);
          } else {
            sendYouTubeCommand(bgYouTubeIframeRef.current, 'mute');
          }
          sendYouTubeCommand(bgYouTubeIframeRef.current, 'setPlaybackRate', [bgVideoSpeed]);
        }
      } catch {}
    };

    window.addEventListener('message', handleYouTubeMessage);
    return () => window.removeEventListener('message', handleYouTubeMessage);
  }, [currentTrack.isYouTube, isCurrentBgYouTube, isBgVideoPlaying, isBgVideoMuted, bgVideoVolume, bgVideoSpeed, syncMusicYouTubePlayer, showToast]);

  const handleSelectCuratedBackground = (bg: BackgroundItem, asMotion?: boolean) => {
    setActiveBackground(bg);
    setActiveCustomUrl(undefined);
    setHasVideoError(false);
    const isVid = asMotion !== undefined ? asMotion : Boolean(bg.isVideo);
    updatePreferences({
      activeBackgroundId: bg.id,
      activeCustomImageUrl: undefined,
      activeCustomImageId: undefined,
      activeCustomMediaIsVideo: isVid,
      activeCustomMediaIsYouTube: Boolean(bg.isYouTube),
      activeCustomMediaYouTubeId: bg.youTubeId,
      bgMotionEnabled: isVid,
    });
    soundEngine.playSelect();
    showToast(`✓ Wallpaper applied: ${bg.title}`);
  };

  const handleSelectCustomUrl = (url: string | undefined, mediaMeta?: { isVideo?: boolean; isYouTube?: boolean; youTubeId?: string; name?: string; id?: string }) => {
    setActiveCustomUrl(url);
    setHasVideoError(false);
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
    showToast(`✓ Wallpaper applied: ${mediaMeta?.name || matched?.name || 'Custom Media'}`);
  };

  // Compute Adaptive Theme with full customizer settings
  const backgroundPalette = activeCustomUrl ? undefined : activeBackground?.palette;
  const adaptedTheme = getAdaptedTheme(clockPreset, backgroundPalette, customSettings);

  // Dual-layer smooth crossfade state when switching artwork/themes
  const [displayedBgMedia, setDisplayedBgMedia] = useState<string>(currentBgMedia);
  const [fadingOutBgMedia, setFadingOutBgMedia] = useState<string | null>(null);
  const [isCrossfadePreparing, setIsCrossfadePreparing] = useState(false);

  useEffect(() => {
    if (currentBgMedia === displayedBgMedia) return;
    setFadingOutBgMedia(displayedBgMedia);
    setDisplayedBgMedia(currentBgMedia);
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
  }, [currentBgMedia, displayedBgMedia, prefersReducedMotion]);

  // Auto-hiding Zen HUD visibility
  const effectiveHudVisible = !isHudLockedHidden && (isHudActive || isAnyPanelOpen);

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
      {/* YouTube Soundtrack Stream (2px viewport-anchored layer physically behind opaque z-[1] backdrop so Chromium keeps audio active with zero visual leak) */}
      {currentTrack.isYouTube && resolvedYouTubeMusicId && musicYouTubeEmbedUrl && (
        <div
          className="absolute right-0 bottom-0 w-0.5 h-0.5 overflow-hidden pointer-events-none z-0 opacity-[0.001]"
          aria-hidden="true"
        >
          <iframe
            ref={musicYouTubeIframeRef}
            key={`yt-audio-${resolvedYouTubeMusicId}`}
            src={musicYouTubeEmbedUrl}
            title="Background Music Player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-[2px] h-[2px] border-none"
            onLoad={() => {
              sendYouTubeListening(musicYouTubeIframeRef.current);
              window.setTimeout(() => {
                if (!musicYouTubeReadyRef.current) {
                  sendYouTubeListening(musicYouTubeIframeRef.current);
                }
              }, 450);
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

      {/* Direct Video Loop Layer (HTML5 Video Element) */}
      {isCurrentBgVideo && !isCurrentBgYouTube && currentBgVideoUrl && !hasVideoError && (
        <video
          ref={bgVideoRef}
          key={`bg-video-${currentBgVideoUrl}`}
          src={currentBgVideoUrl}
          autoPlay
          loop
          muted={isBgVideoMuted}
          playsInline
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none transition-opacity duration-700 motion-reduce:transition-none"
          onError={() => setHasVideoError(true)}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            vid.volume = isBgVideoMuted ? 0 : bgVideoVolume;
            vid.playbackRate = bgVideoSpeed;
            if (isBgVideoPlaying) {
              vid.play().catch(() => {});
            } else {
              vid.pause();
            }
          }}
        />
      )}

      {/* YouTube 4K Ambient Stream Layer */}
      {isCurrentBgYouTube && currentBgYouTubeId && (
        <div className="absolute inset-0 w-full h-full overflow-hidden select-none pointer-events-none transition-opacity duration-700 motion-reduce:transition-none">
          <iframe
            ref={bgYouTubeIframeRef}
            key={`yt-bg-${currentBgYouTubeId}`}
            src={buildYouTubeEmbedUrl(currentBgYouTubeId, {
              autoplay: isBgVideoPlaying,
              mute: isBgVideoMuted,
              controls: false,
              loop: true,
            })}
            title="Ambient Motion Background"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute -top-[12%] -left-[12%] w-[124%] h-[124%] object-cover pointer-events-none border-none scale-105"
            style={{ pointerEvents: 'none' }}
            onLoad={() => {
              sendYouTubeListening(bgYouTubeIframeRef.current);
            }}
          />
        </div>
      )}
      </div>

      {/* 2. Cardless Atmospheric Legibility Scrim — Wide-Feathered Radial Vignette Behind Text Band */}
      <div
        className="absolute inset-0 z-[2] pointer-events-none transition-all duration-700 motion-reduce:transition-none"
        style={{
          background: `radial-gradient(ellipse 86% 48% at 50% 50%, rgba(${adaptedTheme.scrimTint}, ${adaptedTheme.scrimOpacity}) 0%, rgba(${adaptedTheme.scrimTint}, ${(adaptedTheme.scrimOpacity * 0.5).toFixed(3)}) 46%, rgba(${adaptedTheme.scrimTint}, 0) 100%)`,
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
        activeCountdown={activeCountdown}
        isMuted={isClockMuted}
        onToggleMute={handleToggleClockMute}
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
      />

      {/* 4. Central Raw, Borderless Editorial Countdown Typography */}
      <main className="relative z-10 flex-1 flex items-center justify-center w-full no-scrollbar overflow-hidden">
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
      </main>

      {/* 5. Peripheral Bottom-Left Background Motion Controls */}
      {isCurrentBgVideo && (
        <BackgroundVideoControls
          title={
            activeCustomUrl
              ? (currentUser?.preferences?.customImages?.find(i => i.url === activeCustomUrl)?.name || 'Custom Motion Background')
              : (activeBackground?.title || 'Ambient Wallpaper')
          }
          isPlaying={isBgVideoPlaying}
          onTogglePlay={handleToggleBgVideoPlay}
          isMuted={isBgVideoMuted}
          onToggleMute={handleToggleBgVideoMute}
          volume={bgVideoVolume}
          onVolumeChange={handleBgVideoVolumeChange}
          speed={bgVideoSpeed}
          onSpeedChange={handleBgVideoSpeedChange}
          isHudVisible={effectiveHudVisible}
          onHudHoverChange={handleHudHoverChange}
        />
      )}

      {/* 6. Peripheral Bottom-Right Music Player Mini-Dock */}
      <MusicPlayerDock
        currentTrack={currentTrack}
        setCurrentTrack={setCurrentTrack}
        isMusicPlaying={isMusicPlaying}
        setIsMusicPlaying={setIsMusicPlaying}
        isMusicMuted={isMusicMuted}
        onToggleMusicMuted={handleToggleMusicMute}
        onAudioInteraction={() => setHasInteractedAudio(true)}
        onOpenSoundStudio={() => setIsSoundStudioOpen(true)}
        isHudVisible={effectiveHudVisible}
        onHudHoverChange={handleHudHoverChange}
      />

      {/* 8. Ghost HUD Restore Pill (Appears only on direct top-right corner hover when HUD is locked hidden) */}
      {(isHudLockedHidden || isFullscreen) && !isAnyPanelOpen && (
        <div className="fixed top-4 right-4 z-50 opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300 flex items-center gap-2">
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
          onDismiss={() => {
            setHasInteractedAudio(true);
            setIsClockMuted(true);
            soundEngine.setClockMuted(true);
          }}
          onEnableAudio={() => {
            setHasInteractedAudio(true);
            setIsClockMuted(false);
            soundEngine.init();
            soundEngine.setClockMuted(false);
            soundEngine.playTick();
            if (ambientDrone) {
              soundEngine.toggleDrone(true);
            }
            if (isMusicPlaying) {
              if (!currentTrack.isYouTube) {
                soundEngine.playTrack(currentTrack);
              } else if (musicYouTubeIframeRef.current) {
                if (!isMusicMuted) {
                  sendYouTubeCommand(musicYouTubeIframeRef.current, 'unMute');
                  sendYouTubeCommand(musicYouTubeIframeRef.current, 'setVolume', [Math.round(musicVolume * 100)]);
                }
                sendYouTubeCommand(musicYouTubeIframeRef.current, 'playVideo');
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
        onOpenInterests={() => setIsInterestModalOpen(true)}
        activeBackground={activeBackground}
        setActiveBackground={handleSelectCuratedBackground}
        activeCustomUrl={activeCustomUrl}
        setActiveCustomUrl={handleSelectCustomUrl}
        activeCountdown={activeCountdown}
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
        clockPreset={clockPreset}
        setClockPreset={(preset) => {
          applyThemePreset(preset, false, false);
        }}
        customSettings={customSettings}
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
        soundType={soundType}
        setSoundType={(type) => {
          setSoundType(type);
          soundEngine.setSoundType(type);
          updatePreferences({ soundType: type });
        }}
        isMuted={isMusicMuted}
        onToggleMute={() => {
          const next = !isMusicMuted;
          setIsMusicMuted(next);
          soundEngine.setMusicMuted(next);
          updatePreferences({ isMusicMuted: next });
        }}
        isClockMuted={isClockMuted}
        onToggleClockMute={handleToggleClockMute}
        musicVolume={musicVolume}
        setMusicVolume={(vol) => {
          setMusicVolume(vol);
          soundEngine.setMusicVolume(vol);
          updatePreferences({ musicVolume: vol });
        }}
        currentTrack={currentTrack}
        setCurrentTrack={setCurrentTrack}
        isMusicPlaying={isMusicPlaying}
        setIsMusicPlaying={setIsMusicPlaying}
        onAudioInteraction={() => setHasInteractedAudio(true)}
      />

      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        clockVolume={clockVolume}
        setClockVolume={(vol: number) => {
          setClockVolume(vol);
          soundEngine.setClockVolume(vol);
          updatePreferences({ volume: vol });
        }}
        isClockMuted={isClockMuted}
        setIsClockMuted={(muted: boolean) => {
          setIsClockMuted(muted);
          soundEngine.setClockMuted(muted);
          updatePreferences({ isMuted: muted });
        }}
        soundType={soundType}
        setSoundType={(type: SoundEffectType) => {
          setSoundType(type);
          soundEngine.setSoundType(type);
          updatePreferences({ soundType: type });
        }}
        musicVolume={musicVolume}
        setMusicVolume={(vol: number) => {
          setMusicVolume(vol);
          soundEngine.setMusicVolume(vol);
          updatePreferences({ musicVolume: vol });
        }}
        isMusicMuted={isMusicMuted}
        setIsMusicMuted={(muted: boolean) => {
          setIsMusicMuted(muted);
          soundEngine.setMusicMuted(muted);
          updatePreferences({ isMusicMuted: muted });
        }}
        ambientDrone={ambientDrone}
        setAmbientDrone={(active: boolean) => {
          setAmbientDrone(active);
          soundEngine.toggleDrone(active);
          updatePreferences({ ambientDrone: active });
        }}
        clockPreset={clockPreset}
        setClockPreset={(preset: ClockStylePreset) => {
          applyThemePreset(preset, true, false);
        }}
        includeYears={includeYears}
        setIncludeYears={(inc: boolean) => {
          setIncludeYears(inc);
          updatePreferences({ includeYears: inc });
        }}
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
        currentClockPreset={clockPreset}
        onSelectClockPreset={(preset) => {
          setClockPreset(preset);
          updatePreferences({ clockPreset: preset });
        }}
        customSettings={customSettings}
        onUpdateCustomSettings={handleUpdateCustomSettings}
        currentTrack={currentTrack}
        onSelectMusicTrack={(track) => {
          setHasInteractedAudio(true);
          setCurrentTrack(track);
          setIsMusicPlaying(true);
          soundEngine.playTrack(track);
          updatePreferences({
            currentMusicTrackId: track.id,
            currentMusicYouTubeId: track.isYouTube ? track.youTubeId : undefined,
            isMusicPlaying: true,
          });
        }}
        isMusicPlaying={isMusicPlaying}
        onToggleMusicPlay={() => {
          setHasInteractedAudio(true);
          const next = !isMusicPlaying;
          setIsMusicPlaying(next);
          if (next) {
            soundEngine.playTrack(currentTrack);
          } else {
            soundEngine.pauseMusic();
          }
          updatePreferences({ isMusicPlaying: next, currentMusicTrackId: currentTrack.id });
        }}
        onShowToast={showToast}
      />

      <VisualJournalDrawer
        isOpen={isVisualJournalOpen}
        onClose={() => setIsVisualJournalOpen(false)}
        onShowToast={showToast}
      />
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
