// Comprehensive Audio & Music Engine with Separate Volume & Mute Controls
// Independent channels for:
// 1. Clock Ticking Sound (volume & mute)
// 2. Background Soundtrack / Music (volume & mute)

import {
  DEFAULT_AUDIO_FX,
  type AmbientLayerId,
  type AmbientMixState,
  type AudioFxSettings,
  type PomodoroAlertSound,
} from '../utils/countdown';
import {
  AudioFxChannel,
  applyMediaSpeedAndPitch,
  hasActiveWebAudioDsp,
  isNonCorsUrl,
  isSameOriginOrBlobUrl,
  markNonCorsUrl,
} from './audioFxProcessor';

export type SoundEffectType =
  | 'doomsday'
  | 'heartbeat'
  | 'grandfather'
  | 'tachyon'
  | 'wooden_tap'
  | 'felt_piano'
  | 'raindrop'
  | 'custom'
  | 'none';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  url: string; // Blob URL, web URL, YouTube URL, Spotify URL, or synthetic generator identifier
  isCustom?: boolean;
  isVideo?: boolean;
  isYouTube?: boolean;
  youTubeId?: string;
  isSpotify?: boolean;
  spotifyEmbedUrl?: string;
  fileType?: string;
}

export const BUILTIN_MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'doomsday-theme',
    title: 'Avengers: Doomsday Theme (Cinematic Ambience)',
    artist: 'Latverian Orchestra',
    url: 'synthetic:doomsday',
  },
  {
    id: 'doomsday-stream-drone',
    title: 'Doomsday Clock 24/7 Livestream Drone',
    artist: 'Marvel Studios Ambient Feed',
    url: 'synthetic:stream',
  },
  {
    id: 'incursion-tension',
    title: 'Multiversal Incursion Tension Score',
    artist: 'Marvel Cinematic Soundscape',
    url: 'synthetic:incursion',
  },
  {
    id: 'battleworld-requiem',
    title: 'God Emperor Doom: Battleworld Requiem',
    artist: 'Doomstadt Choir',
    url: 'synthetic:requiem',
  },
  {
    id: 'marvel-lofi-chill',
    title: 'Lofi Study Radio: Beats to Relax / Study',
    artist: 'Lofi Girl 24/7 (YouTube)',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    isYouTube: true,
    youTubeId: 'jfKfPfyJRdk',
  },
  {
    id: 'spotify-flocus-lofi',
    title: 'lofi • for study, chill, and more',
    artist: 'StudyWithMe / Flocus (Spotify)',
    url: 'https://open.spotify.com/playlist/4Zjli1P13J5mmSCD5iKAXK',
    isSpotify: true,
    spotifyEmbedUrl: 'https://open.spotify.com/embed/playlist/4Zjli1P13J5mmSCD5iKAXK?theme=0',
  },
  {
    id: 'cyberpunk-synthwave-stream',
    title: 'Night City Synthwave Radio (24/7 Live Stream)',
    artist: 'Lofi Girl Synthwave (YouTube)',
    url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    isYouTube: true,
    youTubeId: '4xDzrJKXOOY',
  },
  {
    id: 'sleep-chill-lofi',
    title: 'Multiversal Sleep & Chill Beats',
    artist: 'Lofi Girl Chill (YouTube)',
    url: 'https://www.youtube.com/watch?v=DWcJFNfaw9c',
    isYouTube: true,
    youTubeId: 'DWcJFNfaw9c',
  }
];

class SoundEngine {
  private static readonly SYNTH_MUSIC_GAIN_SCALE = 0.42;
  private ctx: AudioContext | null = null;
  private autoResumeAttached: boolean = false;
  private hasUserGesture: boolean = false;
  private gestureCallbacks = new Set<() => void>();
  private musicBlockedCallbacks = new Set<(blocked: boolean) => void>();
  private musicPlaybackBlocked: boolean = false;

  // Channel 1: Clock Ticking
  private clockVolume: number = 0.6; // 0.0 to 1.0
  private isClockMuted: boolean = false;
  private soundType: SoundEffectType = 'doomsday';
  private customTickAudio: HTMLAudioElement | null = null;

  // Channel 2: Background Music / Soundtrack (Supports Audio & Video Formats)
  private musicVolume: number = 0.5; // 0.0 to 1.0
  private isMusicMuted: boolean = false;
  private bgMusicMedia: HTMLMediaElement | null = null;
  private currentTrack: MusicTrack = BUILTIN_MUSIC_TRACKS[0];
  private isMusicPlaying: boolean = false;
  private trackGeneration: number = 0;
  private synthMusicNodes: {
    voices: Array<{ osc: OscillatorNode; baseFreq: number }>;
    lfos: Array<{ lfo: OscillatorNode; baseRate: number }>;
    gain: GainNode;
  } | null = null;
  private musicFx: AudioFxSettings = { ...DEFAULT_AUDIO_FX };
  private musicFxChannel: AudioFxChannel | null = null;
  private musicCorsBlocked: boolean = false;

  // Channel 3: Background Motion Video Audio DSP
  private bgVideoFx: AudioFxSettings = { ...DEFAULT_AUDIO_FX };
  private bgVideoFxChannel: AudioFxChannel | null = null;
  private bgVideoEl: HTMLVideoElement | null = null;
  private bgVideoUrl: string = '';
  private bgVideoCorsBlocked: boolean = false;

  // Ambient Drone (linked to music or independent)
  private droneNodes: { oscs: OscillatorNode[]; gain: GainNode } | null = null;
  private isDroneActive: boolean = false;

  // Layerable Cozy Ambient Soundscape Mixer
  private ambientMix: AmbientMixState = {
    rain: 0,
    fireplace: 0,
    vinyl: 0,
    library: 0,
  };
  private ambientLayerNodes: Partial<
    Record<AmbientLayerId, { sources: AudioScheduledSourceNode[]; gain: GainNode }>
  > = {};

  private ensureFxChannels() {
    if (!this.ctx) return;
    if (!this.musicFxChannel) {
      this.musicFxChannel = new AudioFxChannel(this.ctx);
      this.musicFxChannel.applySettings(this.musicFx);
    }
    if (!this.bgVideoFxChannel) {
      this.bgVideoFxChannel = new AudioFxChannel(this.ctx);
      this.bgVideoFxChannel.applySettings(this.bgVideoFx);
    }
  }

  private configureMobileAudioSession() {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav?.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {}
  }

  private setMusicPlaybackBlocked(blocked: boolean) {
    if (this.musicPlaybackBlocked === blocked) return;
    this.musicPlaybackBlocked = blocked;
    this.musicBlockedCallbacks.forEach((cb) => {
      try {
        cb(blocked);
      } catch {}
    });
  }

  public isMusicPlaybackBlocked(): boolean {
    return this.musicPlaybackBlocked;
  }

  public onMusicPlaybackBlockedChange(cb: (blocked: boolean) => void): () => void {
    this.musicBlockedCallbacks.add(cb);
    cb(this.musicPlaybackBlocked);
    return () => {
      this.musicBlockedCallbacks.delete(cb);
    };
  }

  public onUserGesture(cb: () => void): () => void {
    this.attachAutoResume();
    this.gestureCallbacks.add(cb);
    return () => {
      this.gestureCallbacks.delete(cb);
    };
  }

  private onContextResumed() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.ensureFxChannels();

    if (this.isMusicPlaying && this.currentTrack.url.startsWith('synthetic:') && !this.synthMusicNodes) {
      void this.startSyntheticTrack(this.currentTrack.url, this.trackGeneration);
    }
    if (this.isMusicPlaying && this.bgMusicMedia && this.bgMusicMedia.paused) {
      this.bgMusicMedia
        .play()
        .then(() => this.setMusicPlaybackBlocked(false))
        .catch(() => {});
    }
    if (
      this.bgMusicMedia &&
      this.musicFxChannel &&
      !this.musicCorsBlocked &&
      (hasActiveWebAudioDsp(this.musicFx) || this.musicFxChannel.isMediaElementAttached(this.bgMusicMedia))
    ) {
      this.musicFxChannel.attachMediaElement(this.bgMusicMedia, this.currentTrack.url);
      this.musicFxChannel.applySettings(this.musicFx);
    }
    if (
      this.bgVideoEl &&
      this.bgVideoUrl &&
      !this.bgVideoCorsBlocked &&
      this.bgVideoFxChannel &&
      (hasActiveWebAudioDsp(this.bgVideoFx) || this.bgVideoFxChannel.isMediaElementAttached(this.bgVideoEl))
    ) {
      this.bgVideoFxChannel.attachMediaElement(this.bgVideoEl, this.bgVideoUrl);
      this.bgVideoFxChannel.applySettings(this.bgVideoFx);
    }
    if (this.isDroneActive && !this.droneNodes) {
      this.startDrone();
    }
    (Object.keys(this.ambientMix) as AmbientLayerId[]).forEach((layer) => {
      if (this.ambientMix[layer] > 0.005 && !this.ambientLayerNodes[layer]) {
        this.startAmbientLayer(layer, this.ambientMix[layer]);
      }
    });
  }

  private attachAutoResume() {
    if (this.autoResumeAttached || typeof window === 'undefined') return;
    this.autoResumeAttached = true;

    const handleGesture = () => {
      this.hasUserGesture = true;
      this.configureMobileAudioSession();

      if (this.ctx && this.ctx.state !== 'running') {
        this.ctx
          .resume()
          .then(() => {
            this.onContextResumed();
          })
          .catch(() => {});
      } else if (this.ctx && this.ctx.state === 'running') {
        this.onContextResumed();
      }

      if (this.bgMusicMedia && this.isMusicPlaying && this.bgMusicMedia.paused) {
        this.bgMusicMedia
          .play()
          .then(() => this.setMusicPlaybackBlocked(false))
          .catch(() => {});
      }

      this.gestureCallbacks.forEach((cb) => {
        try {
          cb();
        } catch {}
      });
    };

    window.addEventListener('touchend', handleGesture, { passive: true, capture: true });
    window.addEventListener('click', handleGesture, { passive: true, capture: true });
    window.addEventListener('pointerdown', handleGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleGesture, { passive: true, capture: true });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.hasUserGesture) {
          if (this.ctx && this.ctx.state !== 'running') {
            this.ctx
              .resume()
              .then(() => this.onContextResumed())
              .catch(() => {});
          }
          if (this.bgMusicMedia && this.isMusicPlaying && this.bgMusicMedia.paused) {
            this.bgMusicMedia
              .play()
              .then(() => this.setMusicPlaybackBlocked(false))
              .catch(() => {});
          }
        }
      });
    }
  }

  public init(fromGesture: boolean = false) {
    this.attachAutoResume();
    if (fromGesture) {
      this.hasUserGesture = true;
      this.configureMobileAudioSession();
    }
    if (!this.ctx) {
      try {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioContextClass();
      } catch (e) {
        console.warn('Web Audio not available:', e);
      }
    }
    this.ensureFxChannels();
    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx
        .resume()
        .then(() => {
          this.onContextResumed();
        })
        .catch(() => {});
    }
  }

  // --- CHANNEL 1: CLOCK TICKING SOUND CONTROLS ---
  public setClockVolume(vol: number) {
    this.clockVolume = Math.max(0, Math.min(1, vol));
  }

  public getClockVolume(): number {
    return this.clockVolume;
  }

  public setClockMuted(muted: boolean) {
    this.isClockMuted = muted;
  }

  public getClockMuted(): boolean {
    return this.isClockMuted;
  }

  private customTickAudioName: string = '';

  public setSoundType(type: SoundEffectType) {
    this.soundType = type;
  }

  public getSoundType(): SoundEffectType {
    return this.soundType;
  }

  public setCustomTickAudio(url: string, name?: string) {
    try {
      this.customTickAudio = new Audio(url);
      this.customTickAudio.preload = 'auto';
      if (name) {
        this.customTickAudioName = name;
      }
    } catch (e) {
      console.warn('Failed to initialize custom tick audio:', e);
    }
  }

  public getCustomTickAudioName(): string {
    return this.customTickAudioName || 'Custom Uploaded Sound';
  }

  public hasCustomTickAudio(): boolean {
    return !!this.customTickAudio;
  }

  // --- CHANNEL 2: MUSIC SOUND CONTROLS ---
  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.bgMusicMedia) {
      this.bgMusicMedia.volume = this.musicVolume;
    }
    if (this.synthMusicNodes && this.ctx && !this.isMusicMuted) {
      this.synthMusicNodes.gain.gain.setTargetAtTime(
        this.musicVolume * SoundEngine.SYNTH_MUSIC_GAIN_SCALE,
        this.ctx.currentTime,
        0.05
      );
    }
    if (this.droneNodes && this.ctx && !this.isMusicMuted) {
      this.droneNodes.gain.gain.setTargetAtTime(this.musicVolume * 0.16, this.ctx.currentTime, 0.05);
    }
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setMusicMuted(muted: boolean) {
    this.isMusicMuted = muted;
    if (this.bgMusicMedia) {
      this.bgMusicMedia.muted = muted;
    }
    if (this.synthMusicNodes && this.ctx) {
      this.synthMusicNodes.gain.gain.setTargetAtTime(
        muted ? 0 : this.musicVolume * SoundEngine.SYNTH_MUSIC_GAIN_SCALE,
        this.ctx.currentTime,
        0.05
      );
    }
    if (this.droneNodes && this.ctx) {
      this.droneNodes.gain.gain.setTargetAtTime(muted ? 0 : this.musicVolume * 0.16, this.ctx.currentTime, 0.05);
    }
  }

  public getMusicMuted(): boolean {
    return this.isMusicMuted;
  }

  // Play Clock Tick (Respects Clock Volume & Clock Mute)
  public playTick() {
    if (this.isClockMuted || this.clockVolume <= 0.001 || this.soundType === 'none') return;

    if (this.soundType === 'custom' && this.customTickAudio) {
      try {
        const clone = this.customTickAudio.cloneNode() as HTMLAudioElement;
        clone.volume = this.clockVolume;
        clone.currentTime = 0;
        const playPromise = clone.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              // Smooth clamp at 500ms so uploaded songs don't overlap into a cacophony
              setTimeout(() => {
                try {
                  clone.pause();
                  clone.currentTime = 0;
                } catch {}
              }, 500);
            })
            .catch(() => {});
        }
        return;
      } catch {}
    }

    if (!this.ctx) {
      this.init(false);
      if (!this.ctx) return;
    }

    if (this.ctx.state !== 'running') {
      if (!this.hasUserGesture) {
        return;
      }
      this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running' && !this.isClockMuted && this.clockVolume > 0.001 && this.soundType !== 'none') {
            this.dispatchCurrentTick();
          }
        })
        .catch(() => {});
      return;
    }

    this.dispatchCurrentTick();
  }

  private dispatchCurrentTick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      switch (this.soundType) {
        case 'doomsday':
          this.playDoomsdayTick();
          break;
        case 'heartbeat':
          this.playHeartbeatTick();
          break;
        case 'grandfather':
          this.playGrandfatherTick();
          break;
        case 'tachyon':
          this.playTachyonTick();
          break;
        case 'wooden_tap':
          this.playWoodenTapTick();
          break;
        case 'felt_piano':
          this.playFeltPianoTick();
          break;
        case 'raindrop':
          this.playRaindropTick();
          break;
      }
    } catch {}
  }

  private playDoomsdayTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.9, now);
    masterGain.connect(this.ctx.destination);

    // Cinematic refined chronometer escapement (subtle, non-harsh)
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    const clickFilter = this.ctx.createBiquadFilter();

    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(1200, now);
    clickOsc.frequency.exponentialRampToValueAtTime(600, now + 0.03);

    clickFilter.type = 'lowpass';
    clickFilter.frequency.setValueAtTime(1500, now);

    clickGain.gain.setValueAtTime(0.28, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    clickOsc.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.035);

    // Heavy iron escapement body
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(110, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(45, now + 0.08);

    bodyGain.gain.setValueAtTime(0.45, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.09);

    // Sub-bass tension
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(58, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.12);

    subGain.gain.setValueAtTime(0.35, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    subOsc.connect(subGain);
    subGain.connect(masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.13);
  }

  private playHeartbeatTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.8, now);
    masterGain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.12);

    gain.gain.setValueAtTime(0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private playGrandfatherTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.7, now);
    masterGain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'square';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.035);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  private playTachyonTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.6, now);
    masterGain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2400, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.025);

    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  private playWoodenTapTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.48, now);
    masterGain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.028);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  private playFeltPianoTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.42, now);
    masterGain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(440, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(filter);
    overtone.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.1);
    overtone.stop(now + 0.1);
  }

  private playRaindropTick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.clockVolume * 0.36, now);
    masterGain.connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1280, now + 0.04);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // --- LAYERABLE COZY AMBIENT SOUNDSCAPE MIXER ---
  public getAmbientMix(): AmbientMixState {
    return { ...this.ambientMix };
  }

  public setAmbientMix(mix: AmbientMixState) {
    (Object.keys(mix) as AmbientLayerId[]).forEach((layer) => {
      this.setAmbientLayerVolume(layer, mix[layer]);
    });
  }

  public setAmbientLayerVolume(layer: AmbientLayerId, volume: number) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    this.ambientMix = { ...this.ambientMix, [layer]: clamped };

    if (clamped <= 0.005) {
      this.stopAmbientLayer(layer);
      return;
    }

    const existing = this.ambientLayerNodes[layer];
    if (existing && this.ctx) {
      const scale = this.getAmbientGainScale(layer);
      existing.gain.gain.setTargetAtTime(clamped * scale, this.ctx.currentTime, 0.12);
      return;
    }

    this.startAmbientLayer(layer, clamped);
  }

  public stopAllAmbient() {
    (Object.keys(this.ambientMix) as AmbientLayerId[]).forEach((layer) => {
      this.ambientMix[layer] = 0;
      this.stopAmbientLayer(layer);
    });
  }

  private getAmbientGainScale(layer: AmbientLayerId): number {
    switch (layer) {
      case 'rain':
        return 0.28;
      case 'fireplace':
        return 0.34;
      case 'vinyl':
        return 0.24;
      case 'library':
        return 0.22;
    }
  }

  private createNoiseBuffer(durationSec: number, mode: 'pink' | 'brown' | 'crackle' | 'vinyl'): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (mode === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
      }
      return buffer;
    }

    if (mode === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      return buffer;
    }

    // Organic sparse pops for fireplace or delicate dust ticks for vinyl
    const popRate = mode === 'crackle' ? 4.5 : 7.0;
    const decayRate = mode === 'crackle' ? 0.008 : 0.0025;
    let env = 0;
    for (let i = 0; i < length; i++) {
      if (Math.random() < popRate / sampleRate) {
        env = (0.35 + Math.random() * 0.65) * (Math.random() > 0.5 ? 1 : -1);
      }
      env *= Math.exp(-1 / (sampleRate * decayRate));
      const floorNoise = (Math.random() * 2 - 1) * (mode === 'vinyl' ? 0.045 : 0.015);
      data[i] = Math.max(-1, Math.min(1, env + floorNoise));
    }
    return buffer;
  }

  private startAmbientLayer(layer: AmbientLayerId, volume: number) {
    this.init();
    if (!this.ctx || this.ambientLayerNodes[layer]) return;

    const startNow = async () => {
      if (!this.ctx) return;
      if (this.ctx.state !== 'running') {
        try { await this.ctx.resume(); } catch {}
      }
      if (!this.ctx || this.ctx.state !== 'running' || this.ambientMix[layer] <= 0.005 || this.ambientLayerNodes[layer]) return;

      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      const targetGain = this.ambientMix[layer] * this.getAmbientGainScale(layer);
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.6);
      master.connect(this.ctx.destination);

      const sources: AudioScheduledSourceNode[] = [];

      if (layer === 'rain') {
        const pinkBuf = this.createNoiseBuffer(5, 'pink');
        if (pinkBuf) {
          const src = this.ctx.createBufferSource();
          src.buffer = pinkBuf;
          src.loop = true;

          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(1150, now);

          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(220, now);

          const lfo = this.ctx.createOscillator();
          const lfoGain = this.ctx.createGain();
          lfo.frequency.setValueAtTime(0.09, now);
          lfoGain.gain.setValueAtTime(240, now);
          lfo.connect(lfoGain);
          lfoGain.connect(lp.frequency);

          src.connect(hp);
          hp.connect(lp);
          lp.connect(master);
          src.start(now);
          lfo.start(now);
          sources.push(src, lfo);
        }
      } else if (layer === 'fireplace') {
        const hearthBuf = this.createNoiseBuffer(5, 'brown');
        const crackleBuf = this.createNoiseBuffer(6, 'crackle');
        if (hearthBuf) {
          const rumbleSrc = this.ctx.createBufferSource();
          rumbleSrc.buffer = hearthBuf;
          rumbleSrc.loop = true;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(190, now);
          const rumbleGain = this.ctx.createGain();
          rumbleGain.gain.setValueAtTime(0.85, now);

          const lfo = this.ctx.createOscillator();
          const lfoGain = this.ctx.createGain();
          lfo.frequency.setValueAtTime(0.22, now);
          lfoGain.gain.setValueAtTime(55, now);
          lfo.connect(lfoGain);
          lfoGain.connect(lp.frequency);

          rumbleSrc.connect(lp);
          lp.connect(rumbleGain);
          rumbleGain.connect(master);
          rumbleSrc.start(now);
          lfo.start(now);
          sources.push(rumbleSrc, lfo);
        }
        if (crackleBuf) {
          const popSrc = this.ctx.createBufferSource();
          popSrc.buffer = crackleBuf;
          popSrc.loop = true;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2200, now);
          bp.Q.setValueAtTime(0.9, now);
          const popGain = this.ctx.createGain();
          popGain.gain.setValueAtTime(0.55, now);
          popSrc.connect(bp);
          bp.connect(popGain);
          popGain.connect(master);
          popSrc.start(now);
          sources.push(popSrc);
        }
      } else if (layer === 'vinyl') {
        const vinylBuf = this.createNoiseBuffer(5, 'vinyl');
        if (vinylBuf) {
          const src = this.ctx.createBufferSource();
          src.buffer = vinylBuf;
          src.loop = true;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1900, now);
          bp.Q.setValueAtTime(0.65, now);
          const warmth = this.ctx.createBiquadFilter();
          warmth.type = 'lowpass';
          warmth.frequency.setValueAtTime(3400, now);
          src.connect(bp);
          bp.connect(warmth);
          warmth.connect(master);
          src.start(now);
          sources.push(src);
        }
      } else if (layer === 'library') {
        const airBuf = this.createNoiseBuffer(6, 'pink');
        if (airBuf) {
          const src = this.ctx.createBufferSource();
          src.buffer = airBuf;
          src.loop = true;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(520, now);
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(130, now);

          const lfo = this.ctx.createOscillator();
          const lfoGain = this.ctx.createGain();
          lfo.frequency.setValueAtTime(0.14, now);
          lfoGain.gain.setValueAtTime(90, now);
          lfo.connect(lfoGain);
          lfoGain.connect(lp.frequency);

          src.connect(hp);
          hp.connect(lp);
          lp.connect(master);
          src.start(now);
          lfo.start(now);
          sources.push(src, lfo);
        }
      }

      if (sources.length > 0) {
        this.ambientLayerNodes[layer] = { sources, gain: master };
      } else {
        try { master.disconnect(); } catch {}
      }
    };

    if (volume > 0.005) {
      void startNow();
    }
  }

  private stopAmbientLayer(layer: AmbientLayerId) {
    const active = this.ambientLayerNodes[layer];
    if (!active || !this.ctx) {
      delete this.ambientLayerNodes[layer];
      return;
    }
    delete this.ambientLayerNodes[layer];
    try {
      const now = this.ctx.currentTime;
      active.gain.gain.setTargetAtTime(0, now, 0.14);
      setTimeout(() => {
        active.sources.forEach((s) => {
          try { s.stop(); s.disconnect(); } catch {}
        });
        try { active.gain.disconnect(); } catch {}
      }, 280);
    } catch {}
  }

  // --- COZY STUDY BELL & MUSIC DUCKING ---
  public duckMusicTemporarily(durationMs = 2200) {
    if (this.isMusicMuted || this.musicVolume <= 0.02) return;
    const targetVol = this.musicVolume * 0.35;
    if (this.bgMusicMedia) {
      this.bgMusicMedia.volume = targetVol;
      setTimeout(() => {
        if (this.bgMusicMedia && !this.isMusicMuted) {
          this.bgMusicMedia.volume = this.musicVolume;
        }
      }, durationMs);
    }
    if (this.synthMusicNodes && this.ctx) {
      const now = this.ctx.currentTime;
      this.synthMusicNodes.gain.gain.setTargetAtTime(
        targetVol * SoundEngine.SYNTH_MUSIC_GAIN_SCALE,
        now,
        0.15
      );
      setTimeout(() => {
        if (this.synthMusicNodes && this.ctx && !this.isMusicMuted) {
          this.synthMusicNodes.gain.gain.setTargetAtTime(
            this.musicVolume * SoundEngine.SYNTH_MUSIC_GAIN_SCALE,
            this.ctx.currentTime,
            0.4
          );
        }
      }, durationMs);
    }
  }

  public playPomodoroAlert(sound: PomodoroAlertSound = 'bowl', volume: number = 0.8) {
    this.init(this.hasUserGesture);
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }

    const vol = Math.max(0.05, Math.min(1, volume));
    this.duckMusicTemporarily(2400);

    try {
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(vol * 0.55, now);
      master.connect(this.ctx.destination);

      if (sound === 'bell') {
        // Clear classic desk study bell
        [880, 1760, 2637.02].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.36 / (idx + 1), now + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8 - idx * 0.35);
          osc.connect(g);
          g.connect(master);
          osc.start(now);
          osc.stop(now + 1.85);
        });
        return;
      }

      if (sound === 'chime') {
        // Ascending gentle wind chime arpeggio
        [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          const t0 = now + idx * 0.12;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.24, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
          osc.connect(g);
          g.connect(master);
          osc.start(t0);
          osc.stop(t0 + 1.65);
        });
        return;
      }

      if (sound === 'birds') {
        // Two calm morning songbird chirps
        [0, 0.36, 0.72].forEach((offset, idx) => {
          if (!this.ctx) return;
          const t0 = now + offset;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          const base = idx === 1 ? 2650 : 2150;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base, t0);
          osc.frequency.exponentialRampToValueAtTime(base * 1.38, t0 + 0.09);
          osc.frequency.exponentialRampToValueAtTime(base * 0.92, t0 + 0.19);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.22, t0 + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          osc.connect(g);
          g.connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.24);
        });
        return;
      }

      if (sound === 'lofi') {
        // Warm Fmaj9 lofi electric piano swell
        [174.61, 220.0, 261.63, 329.63, 392.0].forEach((freq) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const lp = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(950, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.14, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
          osc.connect(lp);
          lp.connect(g);
          g.connect(master);
          osc.start(now);
          osc.stop(now + 2.25);
        });
        return;
      }

      // Default: Tibetan Singing Bowl
      [349.23, 523.25, 698.46, 1046.5].forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const delay = idx * 0.06;
        const decay = 2.6 - idx * 0.35;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(0.32 / (idx + 1), now + delay + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + decay);
        osc.connect(g);
        g.connect(master);
        osc.start(now + delay);
        osc.stop(now + delay + decay + 0.05);
      });
    } catch {}
  }

  public playCozyBell(kind: 'focus_end' | 'break_end' = 'focus_end') {
    this.init(this.hasUserGesture);
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
    if (this.isClockMuted && this.isMusicMuted) return;

    this.duckMusicTemporarily(2400);

    try {
      const now = this.ctx.currentTime;
      const level = Math.max(0.28, Math.min(0.8, Math.max(this.clockVolume, this.musicVolume)));
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(level * 0.45, now);
      master.connect(this.ctx.destination);

      // Warm resonant Tibetan bowl / chime partials
      const notes =
        kind === 'focus_end'
          ? [349.23, 523.25, 698.46, 1046.5] // Grounding F4 singing bowl chord
          : [523.25, 659.25, 783.99];        // Gentle uplifting C5 triad

      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const delay = idx * (kind === 'focus_end' ? 0.06 : 0.11);
        const decay = kind === 'focus_end' ? 2.6 - idx * 0.35 : 1.7 - idx * 0.2;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);

        gain.gain.setValueAtTime(0.0001, now + delay);
        gain.gain.linearRampToValueAtTime(0.32 / (idx + 1), now + delay + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + decay);

        osc.connect(gain);
        gain.connect(master);
        osc.start(now + delay);
        osc.stop(now + delay + decay + 0.05);
      });
    } catch {}
  }

  public playGlitchEffect() {
    if (this.isClockMuted || this.clockVolume <= 0.001 || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.linearRampToValueAtTime(450, now + 0.08);
      osc.frequency.linearRampToValueAtTime(80, now + 0.16);

      gain.gain.setValueAtTime(this.clockVolume * 0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {}
  }

  // --- AUDIO FX CHANNELS (SPEED / PITCH / REVERB / BASS / 8D) ---
  public setMusicFx(fx: AudioFxSettings, fromInteraction: boolean = false) {
    this.musicFx = fx;
    if (fromInteraction || this.isMusicPlaying) {
      this.init(fromInteraction);
    } else {
      this.ensureFxChannels();
    }

    if (this.bgMusicMedia) {
      applyMediaSpeedAndPitch(this.bgMusicMedia, fx.speed, fx.preservePitch);
      if (
        this.ctx?.state === 'running' &&
        this.musicFxChannel &&
        !this.musicCorsBlocked &&
        (hasActiveWebAudioDsp(fx) || this.musicFxChannel.isMediaElementAttached(this.bgMusicMedia))
      ) {
        this.musicFxChannel.attachMediaElement(this.bgMusicMedia, this.currentTrack.url);
      }
    }
    this.musicFxChannel?.applySettings(fx);

    if (this.synthMusicNodes && this.ctx) {
      const now = this.ctx.currentTime;
      const pitchRatio = fx.preservePitch ? 1 : Math.max(0.25, Math.min(2.0, fx.speed));
      const rateRatio = Math.max(0.25, Math.min(2.0, fx.speed));
      this.synthMusicNodes.voices.forEach(({ osc, baseFreq }) => {
        try {
          osc.frequency.setTargetAtTime(baseFreq * pitchRatio, now, 0.05);
        } catch {}
      });
      this.synthMusicNodes.lfos.forEach(({ lfo, baseRate }) => {
        try {
          lfo.frequency.setTargetAtTime(baseRate * rateRatio, now, 0.05);
        } catch {}
      });
    }
  }

  public getMusicFx(): AudioFxSettings {
    return this.musicFx;
  }

  public isMusicCorsBlocked(): boolean {
    return this.musicCorsBlocked;
  }

  public setBgVideoFx(fx: AudioFxSettings, fromInteraction: boolean = false) {
    this.bgVideoFx = fx;
    if (fromInteraction) {
      this.init(true);
    } else {
      this.ensureFxChannels();
    }
    if (this.bgVideoEl) {
      applyMediaSpeedAndPitch(this.bgVideoEl, fx.speed, fx.preservePitch);
      if (
        this.ctx?.state === 'running' &&
        this.bgVideoFxChannel &&
        this.bgVideoUrl &&
        !this.bgVideoCorsBlocked &&
        (hasActiveWebAudioDsp(fx) || this.bgVideoFxChannel.isMediaElementAttached(this.bgVideoEl))
      ) {
        this.bgVideoFxChannel.attachMediaElement(this.bgVideoEl, this.bgVideoUrl);
      }
    }
    this.bgVideoFxChannel?.applySettings(fx);
  }

  public getBgVideoFx(): AudioFxSettings {
    return this.bgVideoFx;
  }

  public attachBgVideoElement(videoEl: HTMLVideoElement | null, url?: string) {
    this.attachAutoResume();
    this.bgVideoEl = videoEl;
    this.bgVideoUrl = url || '';
    if (!videoEl) {
      this.bgVideoCorsBlocked = false;
      this.bgVideoFxChannel?.disconnectCurrentMediaSource();
      return;
    }

    this.bgVideoCorsBlocked = Boolean(url && isNonCorsUrl(url));
    applyMediaSpeedAndPitch(videoEl, this.bgVideoFx.speed, this.bgVideoFx.preservePitch);

    // Only route HTML5 video audio through Web Audio when DSP FX are actually enabled and AudioContext is running;
    // otherwise mobile Safari/Chrome can mute or stall <video> via a suspended MediaElementAudioSourceNode.
    const needsDsp =
      hasActiveWebAudioDsp(this.bgVideoFx) || Boolean(this.bgVideoFxChannel?.isMediaElementAttached(videoEl));

    if (this.ctx && this.ctx.state === 'running' && needsDsp) {
      this.ensureFxChannels();
      if (this.bgVideoFxChannel && url && !this.bgVideoCorsBlocked) {
        this.bgVideoFxChannel.attachMediaElement(videoEl, url);
        this.bgVideoFxChannel.applySettings(this.bgVideoFx);
      } else {
        this.bgVideoFxChannel?.disconnectCurrentMediaSource();
      }
    }
  }

  public markBgVideoUrlNonCors(url?: string) {
    markNonCorsUrl(url);
    this.bgVideoCorsBlocked = true;
    this.bgVideoFxChannel?.disconnectCurrentMediaSource();
  }

  public isBgVideoCorsBlocked(): boolean {
    return this.bgVideoCorsBlocked;
  }

  // --- MUSIC TRACK MANAGEMENT ---
  public getCurrentTrack(): MusicTrack {
    return this.currentTrack;
  }

  public isMusicActive(): boolean {
    return this.isMusicPlaying;
  }

  private mountHiddenMediaElement(el: HTMLMediaElement) {
    if (typeof document === 'undefined' || !document.body) return;
    el.style.position = 'fixed';
    el.style.right = '0';
    el.style.bottom = '0';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.opacity = '0.001';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '-1';
    if (!el.parentNode) {
      document.body.appendChild(el);
    }
  }

  private createPlayableMusicMedia(
    url: string,
    preferVideo: boolean,
    allowCors: boolean,
    generation: number
  ): HTMLMediaElement {
    const media: HTMLMediaElement = preferVideo ? document.createElement('video') : new Audio();
    if (allowCors) {
      media.crossOrigin = 'anonymous';
    }
    media.preload = 'auto';
    media.src = url;
    media.loop = true;
    media.volume = this.musicVolume;
    media.muted = this.isMusicMuted;
    if (preferVideo && media instanceof HTMLVideoElement) {
      media.playsInline = true;
      media.setAttribute('playsinline', '');
      media.setAttribute('webkit-playsinline', '');
      this.mountHiddenMediaElement(media);
    }
    applyMediaSpeedAndPitch(media, this.musicFx.speed, this.musicFx.preservePitch);

    media.addEventListener('loadedmetadata', () => {
      if (this.bgMusicMedia !== media || generation !== this.trackGeneration) return;
      if (
        this.ctx?.state === 'running' &&
        this.musicFxChannel &&
        !this.musicCorsBlocked &&
        (hasActiveWebAudioDsp(this.musicFx) || this.musicFxChannel.isMediaElementAttached(media))
      ) {
        this.musicFxChannel.attachMediaElement(media, url);
        this.musicFxChannel.applySettings(this.musicFx);
      }
      applyMediaSpeedAndPitch(media, this.musicFx.speed, this.musicFx.preservePitch);
    });

    media.addEventListener('playing', () => {
      if (this.bgMusicMedia === media && generation === this.trackGeneration) {
        this.setMusicPlaybackBlocked(false);
      }
    });

    media.addEventListener('error', () => {
      if (this.bgMusicMedia !== media || generation !== this.trackGeneration) return;
      if (allowCors) {
        markNonCorsUrl(url);
        this.musicCorsBlocked = true;
        this.musicFxChannel?.disconnectCurrentMediaSource();
        const fallback = this.createPlayableMusicMedia(url, false, false, generation);
        try {
          media.remove();
        } catch {}
        this.bgMusicMedia = fallback;
        fallback
          .play()
          .then(() => this.setMusicPlaybackBlocked(false))
          .catch((err) => {
            if ((err as { name?: string })?.name === 'NotAllowedError') {
              this.setMusicPlaybackBlocked(true);
            }
          });
      }
    });

    return media;
  }

  public playTrack(track: MusicTrack) {
    this.stopMusic();
    this.currentTrack = track;
    this.isMusicPlaying = true;
    this.trackGeneration += 1;
    const generation = this.trackGeneration;
    this.musicCorsBlocked = false;
    this.setMusicPlaybackBlocked(false);
    this.init(this.hasUserGesture);

    if (track.url.startsWith('synthetic:')) {
      void this.startSyntheticTrack(track.url, generation);
    } else if (track.isYouTube || track.isSpotify) {
      // YouTube and Spotify tracks are rendered via React iframe embeds
      return;
    } else {
      if (!track.url) {
        console.warn('Cannot play track with empty media URL:', track.title);
        return;
      }
      try {
        const canTryCors = !isSameOriginOrBlobUrl(track.url) && !isNonCorsUrl(track.url);
        this.musicCorsBlocked = Boolean(!isSameOriginOrBlobUrl(track.url) && isNonCorsUrl(track.url));
        const media = this.createPlayableMusicMedia(
          track.url,
          Boolean(track.isVideo),
          canTryCors,
          generation
        );
        this.bgMusicMedia = media;
        media
          .play()
          .then(() => {
            if (this.bgMusicMedia === media && generation === this.trackGeneration) {
              this.setMusicPlaybackBlocked(false);
            }
          })
          .catch(err => {
            const errName = (err as { name?: string })?.name;
            if (errName === 'NotAllowedError') {
              // Autoplay blocked by mobile policy; keep media element intact for instant gesture resume
              this.setMusicPlaybackBlocked(true);
              return;
            }
            if (track.isVideo && this.bgMusicMedia === media && generation === this.trackGeneration) {
              console.warn('Video audio playback failed, attempting audio fallback:', err);
              try {
                try {
                  media.remove();
                } catch {}
                const fallbackAudio = this.createPlayableMusicMedia(
                  track.url,
                  false,
                  !isSameOriginOrBlobUrl(track.url) && !isNonCorsUrl(track.url),
                  generation
                );
                this.bgMusicMedia = fallbackAudio;
                fallbackAudio
                  .play()
                  .then(() => this.setMusicPlaybackBlocked(false))
                  .catch((fallbackErr) => {
                    if ((fallbackErr as { name?: string })?.name === 'NotAllowedError') {
                      this.setMusicPlaybackBlocked(true);
                    }
                  });
              } catch {}
            } else {
              console.warn('Audio play failed:', err);
            }
          });
      } catch (e) {
        console.warn('Failed to start media track:', e);
      }
    }
  }

  public toggleMusic() {
    if (this.isMusicPlaying) {
      this.pauseMusic();
    } else {
      this.playTrack(this.currentTrack);
    }
    return this.isMusicPlaying;
  }

  public pauseMusic() {
    this.trackGeneration += 1;
    this.stopMusic();
    this.isMusicPlaying = false;
  }

  private stopMusic() {
    this.setMusicPlaybackBlocked(false);
    this.musicFxChannel?.disconnectCurrentMediaSource();
    if (this.bgMusicMedia) {
      try {
        this.bgMusicMedia.pause();
        this.bgMusicMedia.currentTime = 0;
        this.bgMusicMedia.removeAttribute('src');
        if (this.bgMusicMedia.parentNode) {
          this.bgMusicMedia.parentNode.removeChild(this.bgMusicMedia);
        }
        this.bgMusicMedia = null;
      } catch {}
    }
    if (this.synthMusicNodes && this.ctx) {
      try {
        this.synthMusicNodes.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
        const nodes = this.synthMusicNodes;
        setTimeout(() => {
          nodes.voices.forEach(({ osc }) => {
            try { osc.stop(); osc.disconnect(); } catch {}
          });
          nodes.lfos.forEach(({ lfo }) => {
            try { lfo.stop(); lfo.disconnect(); } catch {}
          });
          try { nodes.gain.disconnect(); } catch {}
        }, 220);
        this.synthMusicNodes = null;
      } catch {
        this.synthMusicNodes = null;
      }
    }
    this.isMusicPlaying = false;
  }

  private async startSyntheticTrack(type: string, generation: number) {
    if (!this.ctx) return;
    this.configureMobileAudioSession();
    if (this.ctx.state !== 'running') {
      try {
        await this.ctx.resume();
      } catch {}
    }

    // Abort if paused, unmounted, superseded, or still suspended (gesture handler will start it on unlock)
    if (!this.ctx || this.ctx.state !== 'running' || generation !== this.trackGeneration || !this.isMusicPlaying) {
      return;
    }

    this.ensureFxChannels();
    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    const targetGain = this.isMusicMuted ? 0 : this.musicVolume * SoundEngine.SYNTH_MUSIC_GAIN_SCALE;
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.85);
    masterGain.connect(this.musicFxChannel ? this.musicFxChannel.getInputNode() : this.ctx.destination);

    const voices: Array<{ osc: OscillatorNode; baseFreq: number }> = [];
    const lfos: Array<{ lfo: OscillatorNode; baseRate: number }> = [];
    const pitchRatio = this.musicFx.preservePitch ? 1 : Math.max(0.25, Math.min(2.0, this.musicFx.speed));
    const rateRatio = Math.max(0.25, Math.min(2.0, this.musicFx.speed));

    const createWarmPadVoice = (
      freq: number,
      waveform: OscillatorType,
      weight: number,
      filterCutoff: number,
      detuneCents = 0
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const voiceGain = this.ctx.createGain();

      osc.type = waveform;
      osc.frequency.setValueAtTime(freq * pitchRatio, now);
      if (detuneCents !== 0) {
        osc.detune.setValueAtTime(detuneCents, now);
      }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterCutoff, now);
      filter.Q.setValueAtTime(1.4, now);

      voiceGain.gain.setValueAtTime(weight, now);

      osc.connect(filter);
      filter.connect(voiceGain);
      voiceGain.connect(masterGain);

      osc.start(now);
      voices.push({ osc, baseFreq: freq });
      return filter;
    };

    const addFilterLfo = (filter: BiquadFilterNode | undefined, rateHz: number, depthHz: number) => {
      if (!this.ctx || !filter) return;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(rateHz * rateRatio, now);
      lfoGain.gain.setValueAtTime(depthHz, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      lfos.push({ lfo, baseRate: rateHz });
    };

    if (type === 'synthetic:doomsday') {
      // Rich D minor Latverian brass & string ambience — warm, deep, and clearly audible
      const fSub = createWarmPadVoice(73.42, 'sawtooth', 0.34, 480, -4);
      createWarmPadVoice(110.0, 'sawtooth', 0.24, 620, 4);
      const fLead = createWarmPadVoice(174.61, 'triangle', 0.28, 920, -2);
      const fOct = createWarmPadVoice(293.66, 'sawtooth', 0.16, 760, 5);
      createWarmPadVoice(440.0, 'sine', 0.11, 1400, 0);
      addFilterLfo(fSub, 0.14, 150);
      addFilterLfo(fLead, 0.09, 260);
      addFilterLfo(fOct, 0.11, 220);
    } else if (type === 'synthetic:stream') {
      // Continuous 24/7 analog cosmos ambient chord (A minor 9th warmth)
      const fBase = createWarmPadVoice(110.0, 'sawtooth', 0.30, 560, -3);
      createWarmPadVoice(164.81, 'triangle', 0.26, 780, 3);
      const fAir = createWarmPadVoice(220.0, 'sawtooth', 0.18, 840, -5);
      createWarmPadVoice(329.63, 'sine', 0.16, 1200, 4);
      createWarmPadVoice(493.88, 'sine', 0.09, 1500, 0);
      addFilterLfo(fBase, 0.08, 180);
      addFilterLfo(fAir, 0.12, 240);
    } else if (type === 'synthetic:incursion') {
      // Multiversal incursion tension pulse with slow harmonic detune sweep
      const fRoot = createWarmPadVoice(87.31, 'sawtooth', 0.30, 620, -6);
      createWarmPadVoice(130.81, 'triangle', 0.25, 860, 0);
      const fTritone = createWarmPadVoice(185.0, 'sawtooth', 0.18, 780, 7);
      createWarmPadVoice(261.63, 'sine', 0.15, 1300, -4);
      addFilterLfo(fRoot, 0.28, 220);
      addFilterLfo(fTritone, 0.22, 260);
    } else {
      // Battleworld Requiem: warm cathedral C minor choir/organ resonance
      const fBass = createWarmPadVoice(65.41, 'sawtooth', 0.30, 460, 0);
      createWarmPadVoice(130.81, 'triangle', 0.26, 820, -3);
      const fThird = createWarmPadVoice(155.56, 'sawtooth', 0.20, 760, 4);
      createWarmPadVoice(196.0, 'triangle', 0.20, 960, -2);
      const fTop = createWarmPadVoice(311.13, 'sine', 0.14, 1400, 5);
      addFilterLfo(fBass, 0.10, 140);
      addFilterLfo(fThird, 0.07, 220);
      addFilterLfo(fTop, 0.13, 180);
    }

    this.synthMusicNodes = { voices, lfos, gain: masterGain };
  }

  public toggleDrone(enable?: boolean) {
    const target = enable !== undefined ? enable : !this.isDroneActive;
    this.isDroneActive = target;
    if (target) {
      this.startDrone();
    } else {
      this.stopDrone();
    }
    return this.isDroneActive;
  }

  public getDroneActive(): boolean {
    return this.isDroneActive;
  }

  private startDrone() {
    this.init(this.hasUserGesture);
    if (!this.ctx || this.droneNodes) return;
    if (this.ctx.state !== 'running') {
      this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running' && this.isDroneActive && !this.droneNodes) {
            this.startDrone();
          }
        })
        .catch(() => {});
      return;
    }
    try {
      const now = this.ctx.currentTime;
      const droneGain = this.ctx.createGain();
      droneGain.gain.setValueAtTime(0.0001, now);
      const targetGain = this.isMusicMuted ? 0 : this.musicVolume * 0.16;
      droneGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 1.5);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(55, now);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(110, now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(droneGain);
      droneGain.connect(this.ctx.destination);

      osc1.start();
      osc2.start();
      this.droneNodes = { oscs: [osc1, osc2], gain: droneGain };
    } catch {}
  }

  private stopDrone() {
    if (this.droneNodes && this.ctx) {
      try {
        const nodes = this.droneNodes;
        nodes.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
        setTimeout(() => {
          nodes.oscs.forEach(o => {
            try { o.stop(); o.disconnect(); } catch {}
          });
          try { nodes.gain.disconnect(); } catch {}
        }, 250);
        this.droneNodes = null;
      } catch {
        this.droneNodes = null;
      }
    }
  }

  // --- CINEMATIC SEQUENCES & FEEDBACK ---
  public playDisintegrationEffect() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.clockVolume * 0.9, now);
      master.connect(this.ctx.destination);

      // Deep sub-bass drop (Reality collapse)
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(110, now);
      subOsc.frequency.exponentialRampToValueAtTime(22, now + 1.2);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(40, now + 1.2);

      subGain.gain.setValueAtTime(0.7, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      subOsc.connect(filter);
      filter.connect(subGain);
      subGain.connect(master);
      subOsc.start(now);
      subOsc.stop(now + 1.25);

      // Quantum glitch shatter / static burst
      const bufferSize = this.ctx.sampleRate * 0.8;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(800, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(80, now + 0.9);
      noiseFilter.Q.setValueAtTime(3, now);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.35, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      whiteNoise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      whiteNoise.start(now);
      whiteNoise.stop(now + 0.9);
    } catch (e) {
      console.warn('Disintegration audio failed:', e);
    }
  }

  public playCinematicArrivalFanfare() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.clockVolume * 0.85, now);
      master.connect(this.ctx.destination);

      // Sub boom impact
      const boom = this.ctx.createOscillator();
      const boomGain = this.ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(90, now);
      boom.frequency.exponentialRampToValueAtTime(28, now + 1.8);
      boomGain.gain.setValueAtTime(0.8, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      boom.connect(boomGain);
      boomGain.connect(master);
      boom.start(now);
      boom.stop(now + 1.85);

      // Harmonic chords (Resonant cinematic fanfare)
      const freqs = [130.81, 196.0, 261.63, 329.63, 392.0, 523.25];
      freqs.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const chordFilter = this.ctx.createBiquadFilter();
        chordFilter.type = 'lowpass';
        chordFilter.frequency.setValueAtTime(600, now);
        chordFilter.frequency.linearRampToValueAtTime(1400, now + 0.6);
        chordFilter.frequency.exponentialRampToValueAtTime(200, now + 2.5);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);

        osc.connect(chordFilter);
        chordFilter.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + 2.5);
      });
    } catch (e) {
      console.warn('Cinematic arrival fanfare audio failed:', e);
    }
  }

  // Smooth modern UI micro-interactions (No harsh wooden "tuk tuk" clicks)
  public playUiClick() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      // Silky glass tap (no low wooden drop)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1920, now);
      osc.frequency.exponentialRampToValueAtTime(2400, now + 0.025);

      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1200, now);

      gain.gain.setValueAtTime(this.clockVolume * 0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {}
  }

  // Melodic, ethereal selection sound for choosing themes, wallpapers & countdowns
  public playSelect() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      osc1.frequency.exponentialRampToValueAtTime(1108.73, now + 0.05);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1320, now);
      osc2.frequency.exponentialRampToValueAtTime(1661.22, now + 0.05);

      gain.gain.setValueAtTime(this.clockVolume * 0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.07);
      osc2.stop(now + 0.07);
    } catch {}
  }

  // Soft crystalline micro-shimmer on element hover
  public playUiHover() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200, now);
      osc.frequency.exponentialRampToValueAtTime(2600, now + 0.015);

      gain.gain.setValueAtTime(this.clockVolume * 0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.02);
    } catch {}
  }

  // Subtle atmospheric whoosh for modal and panel transitions
  public playTransitionWhoosh() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.05);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, now);

      gain.gain.setValueAtTime(this.clockVolume * 0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {}
  }

  public playSuccessCheck() {
    if (this.isClockMuted || this.clockVolume <= 0.001) return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(783.99, now + 0.08);

      gain.gain.setValueAtTime(this.clockVolume * 0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } catch {}
  }
}

export const soundEngine = new SoundEngine();
