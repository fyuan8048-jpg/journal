import React, { useState } from 'react';
import {
  Sparkles,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  AudioWaveform,
  Orbit,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AUDIO_FX_PRESETS,
  DEFAULT_AUDIO_FX,
  isAudioFxActive,
  type AudioFxSettings,
} from '../utils/countdown';
import { soundEngine } from '../audio/soundEngine';

interface AudioFxControlsProps {
  fx: AudioFxSettings;
  onChange: (nextFx: AudioFxSettings) => void;
  accent?: 'violet' | 'emerald' | 'amber';
  compact?: boolean;
  title?: string;
  limitationNote?: string;
  speedOnly?: boolean;
}

const ACCENT_MAP = {
  violet: {
    icon: 'text-violet-300',
    slider: 'accent-violet-400',
    activePill: 'bg-violet-500/25 border-violet-400/50 text-violet-100',
    activeBadge: 'bg-violet-500/20 border-violet-400/35 text-violet-200',
    toggleOn: 'bg-violet-500 text-black border-violet-300',
  },
  emerald: {
    icon: 'text-emerald-300',
    slider: 'accent-emerald-400',
    activePill: 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100',
    activeBadge: 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200',
    toggleOn: 'bg-emerald-500 text-black border-emerald-300',
  },
  amber: {
    icon: 'text-amber-300',
    slider: 'accent-amber-400',
    activePill: 'bg-amber-500/25 border-amber-400/50 text-amber-100',
    activeBadge: 'bg-amber-500/20 border-amber-400/35 text-amber-200',
    toggleOn: 'bg-amber-400 text-black border-amber-200',
  },
} as const;

function matchesPreset(fx: AudioFxSettings, preset: AudioFxSettings): boolean {
  return (
    Math.abs(fx.speed - preset.speed) < 0.015 &&
    fx.preservePitch === preset.preservePitch &&
    Math.abs(fx.reverbMix - preset.reverbMix) < 1.5 &&
    Math.abs(fx.reverbDecay - preset.reverbDecay) < 0.25 &&
    Math.abs(fx.bassBoostDb - preset.bassBoostDb) < 0.3 &&
    fx.eightDEnabled === preset.eightDEnabled &&
    Math.abs(fx.pan - preset.pan) < 2
  );
}

function formatPanLabel(pan: number): string {
  if (Math.abs(pan) <= 2) return 'Center';
  return pan < 0 ? `L ${Math.abs(Math.round(pan))}%` : `R ${Math.round(pan)}%`;
}

export const AudioFxControls: React.FC<AudioFxControlsProps> = ({
  fx,
  onChange,
  accent = 'emerald',
  compact = false,
  title = 'Slowed • Reverb • Bass FX',
  limitationNote,
  speedOnly = false,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const styles = ACCENT_MAP[accent];
  const active = isAudioFxActive(fx);

  const patch = (partial: Partial<AudioFxSettings>) => {
    onChange({ ...fx, ...partial });
  };

  return (
    <div className={`space-y-3 ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className={`w-3.5 h-3.5 shrink-0 ${styles.icon}`} />
          <span className="font-bold text-white/95 truncate text-[11px] sm:text-xs tracking-wide">
            {title}
          </span>
          {active && (
            <span className={`px-1.5 py-0.5 rounded-full border text-[9px] font-mono uppercase ${styles.activeBadge}`}>
              FX On
            </span>
          )}
        </div>
        {active && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onChange({ ...DEFAULT_AUDIO_FX });
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] text-neutral-300 hover:text-white transition-colors shrink-0"
            title="Reset all FX to Normal"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {limitationNote && (
        <p className="text-[10px] leading-relaxed text-amber-200/85 bg-amber-500/10 border border-amber-400/25 rounded-xl px-2.5 py-1.5">
          {limitationNote}
        </p>
      )}

      {/* Quick Presets */}
      {!speedOnly && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {AUDIO_FX_PRESETS.map((preset) => {
            const isMatched = matchesPreset(fx, preset.settings);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  soundEngine.playSelect();
                  onChange({ ...preset.settings });
                }}
                className={`px-2.5 py-1 rounded-full border text-[10px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                  isMatched
                    ? styles.activePill
                    : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/15 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 1. Playback Speed + Vinyl Pitch Shift Toggle */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-300">
          <span className="flex items-center gap-1.5">
            <span>Speed</span>
            {!speedOnly && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  patch({ preservePitch: !fx.preservePitch });
                }}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition-colors ${
                  !fx.preservePitch
                    ? styles.activeBadge
                    : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'
                }`}
                title={
                  fx.preservePitch
                    ? 'Pitch locked (time-stretch only). Click for Vinyl Pitch shift.'
                    : 'Vinyl Pitch mode: slowing down lowers pitch naturally.'
                }
              >
                {fx.preservePitch ? 'Keep Pitch' : 'Vinyl Pitch'}
              </button>
            )}
          </span>
          <span className="font-mono text-[10px] text-white/90 font-semibold">
            {fx.speed.toFixed(2)}×
          </span>
        </div>
        <input
          type="range"
          min="0.5"
          max="2.0"
          step="0.01"
          value={fx.speed}
          onChange={(e) => patch({ speed: parseFloat(e.target.value) })}
          className={`w-full ${styles.slider} cursor-pointer h-1.5 bg-white/15 rounded-lg`}
        />
        <div className="flex justify-between text-[9px] font-mono text-neutral-500">
          <span>0.50×</span>
          <span>1.00×</span>
          <span>2.00×</span>
        </div>
      </div>

      {/* 2. Reverb Mix + 3. Bass Boost */}
      {!speedOnly && (
        <>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-neutral-300">
              <span className="flex items-center gap-1.5">
                <AudioWaveform className={`w-3 h-3 ${styles.icon}`} />
                <span>Reverb</span>
              </span>
              <span className="font-mono text-[10px] text-white/90 font-semibold">
                {Math.round(fx.reverbMix)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={fx.reverbMix}
              onChange={(e) => patch({ reverbMix: parseFloat(e.target.value) })}
              className={`w-full ${styles.slider} cursor-pointer h-1.5 bg-white/15 rounded-lg`}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-neutral-300">
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className={`w-3 h-3 ${styles.icon}`} />
                <span>Bass Boost</span>
              </span>
              <span className="font-mono text-[10px] text-white/90 font-semibold">
                +{fx.bassBoostDb.toFixed(1)} dB
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="15"
              step="0.5"
              value={fx.bassBoostDb}
              onChange={(e) => patch({ bassBoostDb: parseFloat(e.target.value) })}
              className={`w-full ${styles.slider} cursor-pointer h-1.5 bg-white/15 rounded-lg`}
            />
          </div>

          {/* Advanced FX Toggle */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setShowAdvanced((prev) => !prev);
            }}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-semibold text-neutral-300 hover:text-white transition-colors"
          >
            <span>Advanced Space (Decay • 8D Orbit • 3D Pan)</span>
            {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showAdvanced && (
            <div className="space-y-3 pt-1 pl-2 border-l border-white/10 animate-fade-in">
              {/* Reverb Decay */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-neutral-300">
                  <span>Reverb Decay</span>
                  <span className="font-mono text-[10px] text-white/90">
                    {fx.reverbDecay.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="8.0"
                  step="0.1"
                  value={fx.reverbDecay}
                  onChange={(e) => patch({ reverbDecay: parseFloat(e.target.value) })}
                  className={`w-full ${styles.slider} cursor-pointer h-1.5 bg-white/15 rounded-lg`}
                />
              </div>

              {/* 8D Spatial Orbit */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-300">
                    <Orbit className={`w-3.5 h-3.5 ${styles.icon}`} />
                    <span>8D Audio Orbit</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSelect();
                      patch({ eightDEnabled: !fx.eightDEnabled });
                    }}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase transition-all ${
                      fx.eightDEnabled
                        ? styles.toggleOn
                        : 'bg-white/5 border-white/15 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {fx.eightDEnabled ? 'On' : 'Off'}
                  </button>
                </div>

                {fx.eightDEnabled && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-neutral-400">
                      <span>Orbit Speed</span>
                      <span className="font-mono text-white/85">{fx.eightDPeriodSec.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="20"
                      step="0.5"
                      value={fx.eightDPeriodSec}
                      onChange={(e) => patch({ eightDPeriodSec: parseFloat(e.target.value) })}
                      className={`w-full ${styles.slider} cursor-pointer h-1.5 bg-white/15 rounded-lg`}
                    />
                  </div>
                )}
              </div>

              {/* Manual 3D Stereo Pan */}
              <div className={`space-y-1 ${fx.eightDEnabled ? 'opacity-45 pointer-events-none' : ''}`}>
                <div className="flex items-center justify-between text-[11px] text-neutral-300">
                  <span>3D Stereo Pan</span>
                  <span className="font-mono text-[10px] text-white/90">
                    {fx.eightDEnabled ? 'Auto (8D)' : formatPanLabel(fx.pan)}
                  </span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  step="5"
                  value={fx.pan}
                  onChange={(e) => patch({ pan: parseFloat(e.target.value) })}
                  className={`w-full ${styles.slider} cursor-pointer h-1.5 bg-white/15 rounded-lg`}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
