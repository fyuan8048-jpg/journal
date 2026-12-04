// Reusable Web Audio DSP Processor for Slowed + Reverb, Bass Boost, 8D Orbit, and 3D Pan
// Shared by both Background Video (<video>) and Background Music (<audio>/synthetic) channels.

import { DEFAULT_AUDIO_FX, type AudioFxSettings } from '../utils/countdown';

const nonCorsMediaUrls = new Set<string>();
const elementSourceMap = new WeakMap<
  HTMLMediaElement,
  { ctx: AudioContext; source: MediaElementAudioSourceNode }
>();

export function isSameOriginOrBlobUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('synthetic:')) {
    return true;
  }
  if (url.startsWith('/') && !url.startsWith('//')) {
    return true;
  }
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

export function markNonCorsUrl(url?: string): void {
  if (url) nonCorsMediaUrls.add(url);
}

export function isNonCorsUrl(url?: string): boolean {
  return Boolean(url && nonCorsMediaUrls.has(url));
}

export function applyMediaSpeedAndPitch(
  media: HTMLMediaElement | null,
  speed: number,
  preservePitch: boolean
): void {
  if (!media) return;
  const clamped = Math.max(0.25, Math.min(2.0, Number.isFinite(speed) ? speed : 1.0));
  try {
    media.defaultPlaybackRate = clamped;
    media.playbackRate = clamped;
  } catch {}

  // Set preservesPitch & vendor flags so slowed/nightcore naturally shifts pitch like vinyl/tape when false
  const pitchCapable = media as HTMLMediaElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  try {
    pitchCapable.preservesPitch = preservePitch;
  } catch {}
  try {
    pitchCapable.mozPreservesPitch = preservePitch;
  } catch {}
  try {
    pitchCapable.webkitPreservesPitch = preservePitch;
  } catch {}
}

export function hasActiveWebAudioDsp(fx?: AudioFxSettings | null): boolean {
  if (!fx) return false;
  return (
    fx.reverbMix > 0.5 ||
    fx.bassBoostDb > 0.1 ||
    fx.eightDEnabled ||
    Math.abs(fx.pan) > 1
  );
}

const YOUTUBE_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function snapYouTubePlaybackRate(speed: number): number {
  const clamped = Math.max(0.25, Math.min(2.0, Number.isFinite(speed) ? speed : 1.0));
  let best: number = 1;
  let minDiff = Infinity;
  for (const r of YOUTUBE_RATES) {
    const diff = Math.abs(r - clamped);
    if (diff < minDiff) {
      minDiff = diff;
      best = r;
    }
  }
  return best;
}

/**
 * Generates a warm stereo exponential-decay impulse response for lush slowed-reverb space.
 */
function buildStereoImpulseResponse(ctx: AudioContext, decaySec: number): AudioBuffer {
  const safeDecay = Math.max(0.5, Math.min(8.0, decaySec));
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * safeDecay));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const fadeInSamples = Math.min(length, Math.floor(sampleRate * 0.015));

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lpState = 0;
    for (let i = 0; i < length; i++) {
      const progress = i / length;
      const fadeIn = i < fadeInSamples ? i / fadeInSamples : 1;
      const envelope = fadeIn * Math.pow(1 - progress, 2.7);
      // Gentle one-pole smoothing gives a warmer hall tail without metallic fizz
      const white = Math.random() * 2 - 1;
      lpState = lpState * 0.35 + white * 0.65;
      data[i] = lpState * envelope;
    }
  }

  return impulse;
}

export class AudioFxChannel {
  private readonly ctx: AudioContext;
  private readonly inputGain: GainNode;
  private readonly bassFilter: BiquadFilterNode;
  private readonly limiter: DynamicsCompressorNode;
  private readonly dryGain: GainNode;
  private readonly convolver: ConvolverNode;
  private readonly reverbToneFilter: BiquadFilterNode;
  private readonly wetGain: GainNode;
  private readonly panner: StereoPannerNode;
  private readonly outputGain: GainNode;

  private currentSettings: AudioFxSettings = { ...DEFAULT_AUDIO_FX };
  private builtImpulseDecay: number | null = null;
  private eightDLfo: { osc: OscillatorNode; depth: GainNode } | null = null;
  private connectedSource: MediaElementAudioSourceNode | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;

    this.inputGain = ctx.createGain();
    this.inputGain.gain.value = 1;

    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 110;
    this.bassFilter.Q.value = 0.7;
    this.bassFilter.gain.value = 0;

    // Gentle soft limiter prevents clipping when stacking +15dB bass boost + wet reverb
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 14;
    this.limiter.ratio.value = 4;
    this.limiter.attack.value = 0.005;
    this.limiter.release.value = 0.16;

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.convolver = ctx.createConvolver();
    this.reverbToneFilter = ctx.createBiquadFilter();
    this.reverbToneFilter.type = 'lowpass';
    this.reverbToneFilter.frequency.value = 4800;
    this.reverbToneFilter.Q.value = 0.5;

    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0;

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = 0;

    this.outputGain = ctx.createGain();
    this.outputGain.gain.value = 1;

    // Wire DSP graph
    this.inputGain.connect(this.bassFilter);
    this.bassFilter.connect(this.limiter);

    // Dry path
    this.limiter.connect(this.dryGain);
    this.dryGain.connect(this.panner);

    // Wet reverb path
    this.limiter.connect(this.convolver);
    this.convolver.connect(this.reverbToneFilter);
    this.reverbToneFilter.connect(this.wetGain);
    this.wetGain.connect(this.panner);

    // Output
    this.panner.connect(this.outputGain);
    this.outputGain.connect(this.ctx.destination);
  }

  public getInputNode(): GainNode {
    return this.inputGain;
  }

  public getSettings(): AudioFxSettings {
    return this.currentSettings;
  }

  public isMediaElementAttached(media: HTMLMediaElement | null): boolean {
    if (!media) return false;
    const existing = elementSourceMap.get(media);
    return Boolean(existing && existing.ctx === this.ctx && this.connectedSource === existing.source);
  }

  public attachMediaElement(media: HTMLMediaElement, url: string): boolean {
    if (!media || !url) return false;

    const canCapture =
      isSameOriginOrBlobUrl(url) ||
      (media.crossOrigin === 'anonymous' && !isNonCorsUrl(url));
    if (!canCapture) {
      this.disconnectCurrentMediaSource();
      return false;
    }

    try {
      let existing = elementSourceMap.get(media);
      if (!existing) {
        const source = this.ctx.createMediaElementSource(media);
        existing = { ctx: this.ctx, source };
        elementSourceMap.set(media, existing);
      } else if (existing.ctx !== this.ctx) {
        return false;
      }

      if (this.connectedSource !== existing.source) {
        this.disconnectCurrentMediaSource();
        existing.source.connect(this.inputGain);
        this.connectedSource = existing.source;
      }
      return true;
    } catch (e) {
      console.warn('Web Audio FX attachment bypassed for media element:', e);
      return false;
    }
  }

  public disconnectCurrentMediaSource(): void {
    if (this.connectedSource) {
      try {
        this.connectedSource.disconnect(this.inputGain);
      } catch {}
      this.connectedSource = null;
    }
  }

  public applySettings(settings: AudioFxSettings): void {
    this.currentSettings = settings;
    const now = this.ctx.currentTime;

    // 1. Bass boost (0 to +15 dB at 110Hz)
    const bassDb = Math.max(0, Math.min(15, settings.bassBoostDb));
    this.bassFilter.gain.setTargetAtTime(bassDb, now, 0.04);

    // 2. Reverb wet/dry balance + lazy impulse response generation
    const mixNorm = Math.max(0, Math.min(1, settings.reverbMix / 100));
    const quantizedDecay = Math.round(Math.max(0.5, Math.min(8.0, settings.reverbDecay)) * 10) / 10;

    if (mixNorm > 0.005) {
      if (
        this.builtImpulseDecay === null ||
        Math.abs(this.builtImpulseDecay - quantizedDecay) >= 0.1
      ) {
        this.convolver.buffer = buildStereoImpulseResponse(this.ctx, quantizedDecay);
        this.builtImpulseDecay = quantizedDecay;
      }
    }

    // Equal-power-inspired blend with full clarity at 0% and spacious wash up to 100%
    const dryLevel = 1 - mixNorm * 0.48;
    const wetLevel = mixNorm * 1.15;
    this.dryGain.gain.setTargetAtTime(dryLevel, now, 0.04);
    this.wetGain.gain.setTargetAtTime(wetLevel, now, 0.04);

    // 3. 8D Audio Auto-Orbit vs Static 3D Pan
    if (settings.eightDEnabled) {
      const period = Math.max(2, Math.min(20, settings.eightDPeriodSec || 8));
      const freq = 1 / period;
      this.panner.pan.setTargetAtTime(0, now, 0.05);

      if (!this.eightDLfo) {
        const osc = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        depth.gain.setValueAtTime(0.92, now);
        osc.connect(depth);
        depth.connect(this.panner.pan);
        osc.start(now);
        this.eightDLfo = { osc, depth };
      } else {
        this.eightDLfo.osc.frequency.setTargetAtTime(freq, now, 0.08);
      }
    } else {
      if (this.eightDLfo) {
        const { osc, depth } = this.eightDLfo;
        this.eightDLfo = null;
        try {
          depth.disconnect();
          osc.stop();
          osc.disconnect();
        } catch {}
      }
      const panVal = Math.max(-1, Math.min(1, (settings.pan || 0) / 100));
      this.panner.pan.setTargetAtTime(panVal, now, 0.04);
    }
  }
}
