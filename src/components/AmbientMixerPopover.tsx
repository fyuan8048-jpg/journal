import React from 'react';
import {
  X,
  CloudRain,
  Flame,
  Disc,
  BookOpen,
  Sparkles,
  Sun,
  VolumeX,
} from 'lucide-react';
import {
  type AmbientLayerId,
  type AmbientMixState,
  type AppMode,
  type ClockCustomSettings,
  type PomodoroSettings,
  DEFAULT_AMBIENT_MIX,
} from '../utils/countdown';
import { soundEngine } from '../audio/soundEngine';

interface AmbientMixerPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  appMode: AppMode;
  ambientMix: AmbientMixState;
  onChangeMix: (next: AmbientMixState) => void;
  pomodoroSettings: PomodoroSettings;
  onUpdatePomodoroSettings: (partial: Partial<PomodoroSettings>) => void;
  activeCustomSettings: ClockCustomSettings;
  onUpdateCustomSettings: (next: ClockCustomSettings) => void;
}

const AMBIENT_LAYERS: {
  id: AmbientLayerId;
  label: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'rain',
    label: 'Rain on Window',
    desc: 'Soft windowpane rainfall',
    icon: <CloudRain className="w-4 h-4 text-sky-300" />,
  },
  {
    id: 'fireplace',
    label: 'Crackling Hearth',
    desc: 'Warm fireplace embers',
    icon: <Flame className="w-4 h-4 text-amber-300" />,
  },
  {
    id: 'vinyl',
    label: 'Lo-Fi Vinyl',
    desc: 'Gentle vintage needle warmth',
    icon: <Disc className="w-4 h-4 text-rose-300" />,
  },
  {
    id: 'library',
    label: 'Quiet Library',
    desc: 'Distant nocturnal study room',
    icon: <BookOpen className="w-4 h-4 text-emerald-300" />,
  },
];

const QUICK_MIX_SCENES: {
  id: string;
  label: string;
  mix: AmbientMixState;
}[] = [
  {
    id: 'rainy_desk',
    label: '🌧️ Rainy Desk',
    mix: { rain: 0.42, fireplace: 0, vinyl: 0.16, library: 0.12 },
  },
  {
    id: 'cabin_hearth',
    label: '🔥 Cabin Hearth',
    mix: { rain: 0.18, fireplace: 0.45, vinyl: 0.12, library: 0 },
  },
  {
    id: 'midnight_library',
    label: '📚 Library Night',
    mix: { rain: 0.15, fireplace: 0.1, vinyl: 0, library: 0.38 },
  },
  {
    id: 'clear',
    label: '🔇 Silence',
    mix: { ...DEFAULT_AMBIENT_MIX },
  },
];

export const AmbientMixerPopover: React.FC<AmbientMixerPopoverProps> = ({
  isOpen,
  onClose,
  appMode,
  ambientMix,
  onChangeMix,
  pomodoroSettings,
  onUpdatePomodoroSettings,
  activeCustomSettings,
  onUpdateCustomSettings,
}) => {
  if (!isOpen) return null;

  const hasActiveAmbient = Object.values(ambientMix).some((v) => v > 0.01);

  const handleSliderChange = (layer: AmbientLayerId, value: number) => {
    const next = { ...ambientMix, [layer]: value };
    onChangeMix(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:items-end sm:justify-center p-4 sm:pb-24 bg-black/30 backdrop-blur-[2px] animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-neutral-950/90 border border-white/15 backdrop-blur-2xl shadow-[0_20px_70px_rgba(0,0,0,0.85)] text-white p-5 space-y-5 animate-scale-up overflow-hidden">
        {/* Specular top edge */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-200/40 to-transparent" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-wide text-white">
                Cozy Soundscape &amp; Comfort
              </h3>
              <p className="text-[11px] text-neutral-400">
                Layers gently under your YouTube Lofi or soundtrack
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {hasActiveAmbient && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChangeMix({ ...DEFAULT_AMBIENT_MIX });
                }}
                className="p-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 text-neutral-400 hover:text-rose-200 transition-colors"
                title="Mute all ambient layers"
              >
                <VolumeX className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-neutral-400 hover:text-white transition-colors"
              aria-label="Close Ambient Mixer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Cozy Presets */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_MIX_SCENES.map((scene) => (
            <button
              key={scene.id}
              type="button"
              onClick={() => {
                soundEngine.playSelect();
                onChangeMix(scene.mix);
              }}
              className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/40 text-[11px] font-medium text-neutral-200 hover:text-white transition-all"
            >
              {scene.label}
            </button>
          ))}
        </div>

        {/* 4 Independent Layer Sliders */}
        <div className="space-y-3">
          {AMBIENT_LAYERS.map((layer) => {
            const val = ambientMix[layer.id] || 0;
            const active = val > 0.01;
            return (
              <div
                key={layer.id}
                className={`p-3 rounded-2xl border transition-all ${
                  active
                    ? 'bg-amber-950/20 border-amber-400/30'
                    : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    {layer.icon}
                    <div>
                      <span className="text-xs font-semibold text-white">{layer.label}</span>
                      <span className="text-[10px] text-neutral-500 ml-2 hidden xs:inline">
                        {layer.desc}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-amber-200/80 w-9 text-right">
                    {Math.round(val * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={val}
                  onChange={(e) => handleSliderChange(layer.id, parseFloat(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            );
          })}
        </div>

        {/* Study Auto-Shift & Per-Mode Backdrop Comfort */}
        <div className="pt-3 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                Backdrop Comfort
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-semibold uppercase tracking-wider text-neutral-300">
                  {appMode === 'pomodoro' ? 'Pomodoro' : 'Countdown'}
                </span>
              </p>
              <p className="text-[10px] text-neutral-400">
                Per-mode warmth, dimmer &amp; soft blur for effortless reading
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onUpdatePomodoroSettings({ cozyAutoShift: !pomodoroSettings.cozyAutoShift });
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-medium border transition-colors shrink-0 ${
                pomodoroSettings.cozyAutoShift
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-neutral-900 border-white/10 text-neutral-400 hover:text-white'
              }`}
              title="Automatically enable your study ambient mix when switching to Cozy Focus"
              aria-label="Toggle Study Auto-Shift"
            >
              {pomodoroSettings.cozyAutoShift ? 'Auto-Mix On' : 'Auto-Mix Off'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-neutral-400">
                <span>Warmth</span>
                <span className="font-mono">
                  {Math.round((activeCustomSettings.bgWarmth ?? (appMode === 'pomodoro' ? 0.12 : 0.08)) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.45"
                step="0.02"
                value={activeCustomSettings.bgWarmth ?? (appMode === 'pomodoro' ? 0.12 : 0.08)}
                onChange={(e) =>
                  onUpdateCustomSettings({
                    ...activeCustomSettings,
                    bgWarmth: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-neutral-400">
                <span>Dimmer</span>
                <span className="font-mono">
                  {Math.round((activeCustomSettings.bgDimmer ?? (appMode === 'pomodoro' ? 0.18 : 0.25)) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="0.6"
                step="0.02"
                value={activeCustomSettings.bgDimmer ?? (appMode === 'pomodoro' ? 0.18 : 0.25)}
                onChange={(e) =>
                  onUpdateCustomSettings({
                    ...activeCustomSettings,
                    bgDimmer: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-neutral-400">
                <span>Soft Blur</span>
                <span className="font-mono">{activeCustomSettings.bgBlur ?? 0}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="12"
                step="1"
                value={activeCustomSettings.bgBlur ?? 0}
                onChange={(e) =>
                  onUpdateCustomSettings({
                    ...activeCustomSettings,
                    bgBlur: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
