// Comprehensive Audio & Music Engine with Separate Volume & Mute Controls
// Independent channels for:
// 1. Clock Ticking Sound (volume & mute)
// 2. Background Soundtrack / Music (volume & mute)

export type SoundEffectType = 'doomsday' | 'heartbeat' | 'grandfather' | 'tachyon' | 'custom' | 'none';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  url: string; // Blob URL, web URL, YouTube URL, or synthetic generator identifier
  isCustom?: boolean;
  isVideo?: boolean;
  isYouTube?: boolean;
  youTubeId?: string;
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
    title: 'Marvel Lofi Radio: Beats to Relax / Study',
    artist: 'Lofi Girl 24/7 (YouTube)',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    isYouTube: true,
    youTubeId: 'jfKfPfyJRdk',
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
  private synthMusicNodes: { oscs: OscillatorNode[]; gain: GainNode } | null = null;

  // Ambient Drone (linked to music or independent)
  private droneNodes: { oscs: OscillatorNode[]; gain: GainNode } | null = null;
  private isDroneActive: boolean = false;

  private attachAutoResume() {
    if (this.autoResumeAttached || typeof window === 'undefined') return;
    this.autoResumeAttached = true;

    const handleFirstGesture = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.bgMusicMedia && this.isMusicPlaying && this.bgMusicMedia.paused) {
        this.bgMusicMedia.play().catch(() => {});
      }
      if (this.isDroneActive && !this.droneNodes) {
        this.startDrone();
      }
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true, capture: true });
  }

  public init() {
    this.attachAutoResume();
    if (!this.ctx) {
      try {
        const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioContextClass();
      } catch (e) {
        console.warn('Web Audio not available:', e);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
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
      this.init();
      if (!this.ctx) return;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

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

  // --- MUSIC TRACK MANAGEMENT ---
  public getCurrentTrack(): MusicTrack {
    return this.currentTrack;
  }

  public isMusicActive(): boolean {
    return this.isMusicPlaying;
  }

  public playTrack(track: MusicTrack) {
    this.stopMusic();
    this.currentTrack = track;
    this.isMusicPlaying = true;
    this.trackGeneration += 1;
    const generation = this.trackGeneration;
    this.init();

    if (track.url.startsWith('synthetic:')) {
      void this.startSyntheticTrack(track.url, generation);
    } else if (track.isYouTube) {
      // YouTube tracks are rendered and controlled via YouTube IFrame in React
      return;
    } else {
      if (!track.url) {
        console.warn('Cannot play track with empty media URL:', track.title);
        return;
      }
      try {
        if (track.isVideo) {
          const video = document.createElement('video');
          video.src = track.url;
          video.loop = true;
          video.playsInline = true;
          video.volume = this.musicVolume;
          video.muted = this.isMusicMuted;
          video.style.display = 'none';
          this.bgMusicMedia = video;
          video.play().catch(err => {
            console.warn('Video audio playback failed, attempting audio fallback:', err);
            try {
              const audio = new Audio(track.url);
              audio.loop = true;
              audio.volume = this.musicVolume;
              audio.muted = this.isMusicMuted;
              this.bgMusicMedia = audio;
              audio.play().catch(() => {});
            } catch {}
          });
        } else {
          const audio = new Audio(track.url);
          audio.loop = true;
          audio.volume = this.musicVolume;
          audio.muted = this.isMusicMuted;
          this.bgMusicMedia = audio;
          audio.play().catch(err => {
            console.warn('Audio play failed:', err);
          });
        }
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
    if (this.bgMusicMedia) {
      try {
        this.bgMusicMedia.pause();
        this.bgMusicMedia.currentTime = 0;
        this.bgMusicMedia.removeAttribute('src');
        this.bgMusicMedia = null;
      } catch {}
    }
    if (this.synthMusicNodes && this.ctx) {
      try {
        this.synthMusicNodes.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
        const nodes = this.synthMusicNodes;
        setTimeout(() => {
          nodes.oscs.forEach(o => {
            try { o.stop(); o.disconnect(); } catch {}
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
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {}
    }

    // Abort if paused, unmounted, or superseded while waiting for AudioContext.resume()
    if (!this.ctx || generation !== this.trackGeneration || !this.isMusicPlaying) return;

    const now = this.ctx.currentTime;
    const masterGain = this.ctx.createGain();
    const targetGain = this.isMusicMuted ? 0 : this.musicVolume * SoundEngine.SYNTH_MUSIC_GAIN_SCALE;
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, targetGain), now + 0.85);
    masterGain.connect(this.ctx.destination);

    const oscs: OscillatorNode[] = [];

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
      osc.frequency.setValueAtTime(freq, now);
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
      oscs.push(osc);
      return filter;
    };

    const addFilterLfo = (filter: BiquadFilterNode | undefined, rateHz: number, depthHz: number) => {
      if (!this.ctx || !filter) return;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(rateHz, now);
      lfoGain.gain.setValueAtTime(depthHz, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      oscs.push(lfo);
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

    this.synthMusicNodes = { oscs, gain: masterGain };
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
    this.init();
    if (!this.ctx || this.droneNodes) return;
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
    this.init();
    if (!this.ctx) return;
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
