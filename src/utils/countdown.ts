export interface TimeRemaining {
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  isComplete: boolean;
}

export interface CountdownNote {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
}

export type ShadowStyleType = 'deep' | 'halo' | 'hard' | 'ambient' | 'none';
export type ClockSurfaceStyle = 'borderless' | 'glass_pill' | 'glass_pods' | 'outline';
export type ClockSeparatorStyle = 'colon' | 'dot' | 'slash' | 'pipe' | 'none';
export type ClockVerticalPosition = 'top' | 'center' | 'bottom';
export type PomodoroAlertSound = 'bowl' | 'bell' | 'chime' | 'birds' | 'lofi';

export interface ClockCustomSettings {
  primaryColor: string;
  digitColor?: string;         // independent digit text color
  useGradientDigits?: boolean; // gradient text fill using digitColor -> primaryColor
  glowColor: string;
  brightness: number;     // 0.0 to 4.0
  scale: number;          // 0.6 to 1.6
  transparency: number;   // 0.05 to 1.0
  fontFamily: string;     // 'Orbitron' | 'Cinzel' | 'Montserrat' | 'Rajdhani' | 'Share Tech Mono' | 'Space Grotesk' | ...
  fontWeight?: number;    // 300 to 900
  letterSpacing?: string; // e.g. '-0.05em', '-0.02em', '0.02em', '0.08em'
  // Surface, Separator & Layout Controls (Available in Both Modes)
  clockSurface?: ClockSurfaceStyle;
  separatorStyle?: ClockSeparatorStyle;
  pulseSeparator?: boolean;
  showLabels?: boolean;
  labelCase?: 'uppercase' | 'lowercase';
  showSeconds?: boolean;
  verticalPosition?: ClockVerticalPosition;
  // Background Comfort Controls (Per-Mode)
  bgDimmer?: number;      // 0.0 to 0.65
  bgBlur?: number;        // 0 to 14 px
  bgWarmth?: number;      // 0.0 to 0.45
  // Shadow Effects Controls
  shadowStyle?: ShadowStyleType; // 'deep' | 'halo' | 'hard' | 'ambient' | 'none'
  shadowBlur?: number;           // 0 to 40 px
  shadowOpacity?: number;        // 0.0 to 1.0
  // Title & Header Customization Controls
  titleScale?: number;         // 0.5 to 2.2
  titleBrightness?: number;    // 0.0 to 4.0
  titleTransparency?: number;  // 0.05 to 1.0
  titleColor?: string;         // custom hex or empty
  titleFontFamily?: string;    // specific font for title
}

export const DEFAULT_CLOCK_CUSTOM_SETTINGS: ClockCustomSettings = {
  primaryColor: '',
  digitColor: '',
  useGradientDigits: false,
  glowColor: 'rgba(56, 189, 248, 0.7)',
  brightness: 1.0,
  scale: 1.0,
  transparency: 1.0,
  fontFamily: '',
  fontWeight: undefined,
  letterSpacing: '',
  clockSurface: 'borderless',
  separatorStyle: 'colon',
  pulseSeparator: false,
  showLabels: true,
  labelCase: 'uppercase',
  showSeconds: true,
  verticalPosition: 'center',
  bgDimmer: 0,
  bgBlur: 0,
  bgWarmth: 0,
  shadowStyle: undefined,
  shadowBlur: 14,
  shadowOpacity: 0.85,
  titleScale: 1.0,
  titleBrightness: 1.0,
  titleTransparency: 1.0,
  titleColor: '',
  titleFontFamily: '',
};

export const DEFAULT_POMODORO_CLOCK_CUSTOM_SETTINGS: ClockCustomSettings = {
  ...DEFAULT_CLOCK_CUSTOM_SETTINGS,
  digitColor: '#ffffff',
  fontFamily: 'Space Grotesk',
  fontWeight: 700,
  letterSpacing: '-0.03em',
  brightness: 0.7,
  shadowStyle: 'deep',
  shadowBlur: 16,
  shadowOpacity: 0.75,
  showLabels: true,
  labelCase: 'lowercase',
  showSeconds: true,
  bgDimmer: 0.14,
  bgBlur: 0,
  bgWarmth: 0.08,
};

export interface CountdownEvent {
  id: string;
  title: string;
  subtitle: string;
  targetDate: string; // ISO string e.g. "2026-12-18T00:00:00"
  category: 'marvel' | 'gaming' | 'scifi' | 'personal' | 'holiday';
  customBackground?: string;
  themePreset?: string;
  notes?: CountdownNote[];
}

export const DEFAULT_COUNTDOWN_EVENTS: CountdownEvent[] = [
  {
    id: 'doomsday',
    title: 'AVENGERS: DOOMSDAY',
    subtitle: 'THE DOOMSDAY CLOCK IS TICKING • IN THEATERS WORLDWIDE',
    targetDate: '2026-12-18T00:00:00',
    category: 'marvel',
    themePreset: 'doomsday',
    notes: [
      { id: 'n1', text: 'Book opening night IMAX 70mm tickets', completed: false, createdAt: Date.now() - 3600000 },
      { id: 'n2', text: 'Rewatch Avengers: Infinity War and Endgame', completed: true, createdAt: Date.now() - 7200000 },
      { id: 'n3', text: 'Read Jonathan Hickman Secret Wars run', completed: false, createdAt: Date.now() - 10800000 },
    ]
  },
  {
    id: 'secret-wars',
    title: 'AVENGERS: SECRET WARS',
    subtitle: 'THE MULTIVERSE COLLIDES • THE FINAL BATTLE',
    targetDate: '2027-05-07T00:00:00',
    category: 'marvel',
    themePreset: 'quantum',
    notes: [
      { id: 'n4', text: 'Track trailer and San Diego Comic-Con reveals', completed: false, createdAt: Date.now() - 5000000 },
    ]
  },
  {
    id: 'new-year-2027',
    title: 'NEW YEAR 2027',
    subtitle: 'ENTERING THE NEXT SOLAR CYCLE',
    targetDate: '2027-01-01T00:00:00',
    category: 'holiday',
    themePreset: 'stark',
    notes: [
      { id: 'n5', text: 'Review 2026 milestones and set new vision', completed: false, createdAt: Date.now() - 2000000 },
    ]
  }
];

/**
 * Calculates the exact remaining time breakdown in Years, Months, Days, Hours, Minutes, Seconds.
 * Accounts for leap years and calendar days.
 */
export function calculateTimeRemaining(targetIso: string, includeYears: boolean = true): TimeRemaining {
  const target = new Date(targetIso).getTime();
  const now = new Date().getTime();
  const diffMs = target - now;

  if (diffMs <= 0) {
    return {
      years: 0,
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalSeconds: 0,
      isComplete: true,
    };
  }

  const currentDate = new Date(now);
  const targetDate = new Date(target);

  let years = 0;
  let months = 0;

  if (includeYears) {
    years = targetDate.getFullYear() - currentDate.getFullYear();
    const tempDate = new Date(currentDate);
    tempDate.setFullYear(tempDate.getFullYear() + years);

    if (tempDate > targetDate) {
      years--;
      tempDate.setFullYear(currentDate.getFullYear() + years);
    }

    currentDate.setFullYear(currentDate.getFullYear() + years);
  }

  // Calculate remaining months
  while (true) {
    const nextMonth = new Date(currentDate);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    if (nextMonth <= targetDate) {
      months++;
      currentDate.setMonth(currentDate.getMonth() + 1);
    } else {
      break;
    }
  }

  // Remaining days, hours, mins, secs
  const remainingDiffMs = targetDate.getTime() - currentDate.getTime();
  const days = Math.floor(remainingDiffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((remainingDiffMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((remainingDiffMs / (1000 * 60)) % 60);
  const seconds = Math.floor((remainingDiffMs / 1000) % 60);

  return {
    years,
    months,
    days,
    hours,
    minutes,
    seconds,
    totalSeconds: Math.floor(diffMs / 1000),
    isComplete: false,
  };
}

export function padZero(num: number, digits: number = 2): string {
  return num.toString().padStart(digits, '0');
}

/**
 * Calibrated per-font fixed digit slot advance width (eliminates horizontal jitter).
 */
export function getDigitSlotWidth(fontFamily: string): string {
  switch (fontFamily) {
    case 'Orbitron':
      return '0.70em';
    case 'Share Tech Mono':
    case 'Cormorant Garamond':
      return '0.56em';
    case 'Cinzel':
      return '0.64em';
    default:
      return '0.62em';
  }
}

export type AppMode = 'countdown' | 'pomodoro';

export type CozyFocusViewMode = 'focus' | 'ambient' | 'home';

export type PomodoroPhase = 'focus' | 'short_break' | 'long_break' | 'flow';

export type PomodoroPresetId =
  | 'gentle'
  | 'classic'
  | 'slow_flow'
  | 'deep_study'
  | 'flowtime'
  | 'custom';

export type AmbientLayerId = 'rain' | 'fireplace' | 'vinyl' | 'library';

export interface AmbientMixState {
  rain: number;      // 0.0 to 1.0
  fireplace: number; // 0.0 to 1.0
  vinyl: number;     // 0.0 to 1.0
  library: number;   // 0.0 to 1.0
}

export const DEFAULT_AMBIENT_MIX: AmbientMixState = {
  rain: 0,
  fireplace: 0,
  vinyl: 0,
  library: 0,
};

export interface PomodoroPresetInfo {
  id: PomodoroPresetId;
  label: string;
  icon: string;
  desc: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  isFlow?: boolean;
}

export const POMODORO_PRESETS: Record<PomodoroPresetId, PomodoroPresetInfo> = {
  gentle: {
    id: 'gentle',
    label: 'Gentle Start',
    icon: '🪶',
    desc: 'Low-friction 15m focus with 3m breather',
    focusMinutes: 15,
    shortBreakMinutes: 3,
    longBreakMinutes: 10,
  },
  classic: {
    id: 'classic',
    label: 'Classic Cozy',
    icon: '☕',
    desc: 'Balanced 25m focus & 5m warm pause',
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
  },
  slow_flow: {
    id: 'slow_flow',
    label: 'Slow Flow',
    icon: '🌙',
    desc: 'Calm 45m rhythm & unhurried 15m rest',
    focusMinutes: 45,
    shortBreakMinutes: 15,
    longBreakMinutes: 25,
  },
  deep_study: {
    id: 'deep_study',
    label: 'Deep Study',
    icon: '📖',
    desc: 'Immersive 50m lecture or problem set block',
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 20,
  },
  flowtime: {
    id: 'flowtime',
    label: 'Open Flow',
    icon: '✨',
    desc: 'Count up gently with zero clock pressure',
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    isFlow: true,
  },
  custom: {
    id: 'custom',
    label: 'Custom Rhythm',
    icon: '🎛️',
    desc: 'Tailored focus & break intervals',
    focusMinutes: 30,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
  },
};

export interface PomodoroSettings {
  presetId: PomodoroPresetId;
  viewMode: CozyFocusViewMode;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  useSequence: boolean;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  enableNotifications: boolean;
  enableWakeLock: boolean;
  cozyAutoShift: boolean;
  studyPreset: string;       // ClockStylePreset id applied during Auto-Shift
  studyWarmth: number;       // 0.0 to 0.45 amber comfort tint
  studyDimmer: number;       // 0.0 to 0.55 soft dark scrim
  studyBlur: number;         // 0 to 12 px background blur
  studyAmbientMix: AmbientMixState;
  alertSound: PomodoroAlertSound;
  alertVolume: number;       // 0.0 to 1.0
  playAlertOnFinish: boolean;
  showPhasePills: boolean;
  showProgressBar: boolean;
  showSessionDots: boolean;
  showStudyIntention: boolean;
  showDeadlineAnchor: boolean;
  clock24h: boolean;
  displayName: string;
  showQuotes: boolean;
  pinnedGoalId: string;
  pinnedCountdownId: string;
  customTaskLabel: string;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  presetId: 'classic',
  viewMode: 'focus',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  useSequence: true,
  autoStartBreaks: false,
  autoStartFocus: false,
  enableNotifications: false,
  enableWakeLock: true,
  cozyAutoShift: false,
  studyPreset: 'seoul_sunrise',
  studyWarmth: 0.08,
  studyDimmer: 0.14,
  studyBlur: 0,
  studyAmbientMix: {
    rain: 0,
    fireplace: 0,
    vinyl: 0,
    library: 0,
  },
  alertSound: 'bowl',
  alertVolume: 0.8,
  playAlertOnFinish: true,
  showPhasePills: true,
  showProgressBar: true,
  showSessionDots: true,
  showStudyIntention: true,
  showDeadlineAnchor: true,
  clock24h: false,
  displayName: '',
  showQuotes: true,
  pinnedGoalId: '',
  pinnedCountdownId: '',
  customTaskLabel: '',
};

export interface DailyStudyRecord {
  dateKey: string;          // YYYY-MM-DD in local time
  focusedMinutes: number;
  completedSessions: number;
}

export interface StudyStats {
  records: DailyStudyRecord[];
  currentStreakDays: number;
  longestStreakDays: number;
  lastStudyDate: string;
}

export const DEFAULT_STUDY_STATS: StudyStats = {
  records: [],
  currentStreakDays: 0,
  longestStreakDays: 0,
  lastStudyDate: '',
};

/**
 * Returns local calendar date formatted as `YYYY-MM-DD`.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a minute total into a concise human string (e.g. `1h 45m` or `35m`).
 */
export function formatMinutesCompact(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export type BackgroundPlaylistSourceType =
  | 'curated'
  | 'custom'
  | 'gdrive'
  | 'youtube'
  | 'video'
  | 'image';

export interface BackgroundPlaylistItem {
  id: string;
  title: string;
  url: string;
  thumbnailUrl?: string;
  sourceType: BackgroundPlaylistSourceType;
  curatedId?: string;
  customMediaId?: string;
  driveFileId?: string;
  driveMimeType?: string;
  isVideo?: boolean;
  isYouTube?: boolean;
  youTubeId?: string;
  isGoogleDrive?: boolean;
  durationSec?: number; // Custom photo/clip duration override
}

export interface BackgroundPlaylistConfig {
  enabled: boolean;
  shuffle: boolean;
  photoDurationSec: number; // Default 30s per photo
  maxVideoDurationSec: number; // 0 = play full video until ended, >0 = advance after max seconds
  items: BackgroundPlaylistItem[];
}

export const DEFAULT_BACKGROUND_PLAYLIST_CONFIG: BackgroundPlaylistConfig = {
  enabled: false,
  shuffle: false,
  photoDurationSec: 30,
  maxVideoDurationSec: 0,
  items: [],
};

export interface AudioFxSettings {
  speed: number;          // 0.50 to 2.00 playback rate
  preservePitch: boolean; // false = tape/vinyl pitch shift with speed, true = keep original pitch
  reverbMix: number;      // 0 to 100 (%)
  reverbDecay: number;    // 0.5 to 8.0 (seconds)
  bassBoostDb: number;    // 0 to 15 (dB)
  eightDEnabled: boolean; // Auto-panning 8D orbit sweep
  eightDPeriodSec: number;// 2 to 20 (seconds per orbit)
  pan: number;            // -100 to 100 (manual stereo pan when 8D is off)
}

export const DEFAULT_AUDIO_FX: AudioFxSettings = {
  speed: 1.0,
  preservePitch: false,
  reverbMix: 0,
  reverbDecay: 3.0,
  bassBoostDb: 0,
  eightDEnabled: false,
  eightDPeriodSec: 8,
  pan: 0,
};

export interface AudioFxPreset {
  id: string;
  label: string;
  settings: AudioFxSettings;
}

export const AUDIO_FX_PRESETS: AudioFxPreset[] = [
  {
    id: 'normal',
    label: 'Normal',
    settings: { ...DEFAULT_AUDIO_FX },
  },
  {
    id: 'slowed_reverb',
    label: 'Slowed + Reverb',
    settings: {
      speed: 0.84,
      preservePitch: false,
      reverbMix: 45,
      reverbDecay: 3.8,
      bassBoostDb: 4.5,
      eightDEnabled: false,
      eightDPeriodSec: 8,
      pan: 0,
    },
  },
  {
    id: 'midnight_8d',
    label: 'Midnight 8D',
    settings: {
      speed: 0.86,
      preservePitch: false,
      reverbMix: 52,
      reverbDecay: 4.5,
      bassBoostDb: 6.0,
      eightDEnabled: true,
      eightDPeriodSec: 8,
      pan: 0,
    },
  },
  {
    id: 'deep_bass',
    label: 'Deep Bass',
    settings: {
      speed: 0.94,
      preservePitch: false,
      reverbMix: 18,
      reverbDecay: 2.4,
      bassBoostDb: 10.5,
      eightDEnabled: false,
      eightDPeriodSec: 8,
      pan: 0,
    },
  },
  {
    id: 'nightcore',
    label: 'Nightcore',
    settings: {
      speed: 1.22,
      preservePitch: false,
      reverbMix: 16,
      reverbDecay: 2.0,
      bassBoostDb: 2.0,
      eightDEnabled: false,
      eightDPeriodSec: 8,
      pan: 0,
    },
  },
];

export function normalizeAudioFx(
  partial?: Partial<AudioFxSettings> | null,
  fallbackSpeed?: number
): AudioFxSettings {
  const baseSpeed = typeof fallbackSpeed === 'number' && Number.isFinite(fallbackSpeed) ? fallbackSpeed : DEFAULT_AUDIO_FX.speed;
  return {
    speed: Math.max(0.5, Math.min(2.0, typeof partial?.speed === 'number' ? partial.speed : baseSpeed)),
    preservePitch: typeof partial?.preservePitch === 'boolean' ? partial.preservePitch : DEFAULT_AUDIO_FX.preservePitch,
    reverbMix: Math.max(0, Math.min(100, typeof partial?.reverbMix === 'number' ? partial.reverbMix : DEFAULT_AUDIO_FX.reverbMix)),
    reverbDecay: Math.max(0.5, Math.min(8.0, typeof partial?.reverbDecay === 'number' ? partial.reverbDecay : DEFAULT_AUDIO_FX.reverbDecay)),
    bassBoostDb: Math.max(0, Math.min(15, typeof partial?.bassBoostDb === 'number' ? partial.bassBoostDb : DEFAULT_AUDIO_FX.bassBoostDb)),
    eightDEnabled: typeof partial?.eightDEnabled === 'boolean' ? partial.eightDEnabled : DEFAULT_AUDIO_FX.eightDEnabled,
    eightDPeriodSec: Math.max(2, Math.min(20, typeof partial?.eightDPeriodSec === 'number' ? partial.eightDPeriodSec : DEFAULT_AUDIO_FX.eightDPeriodSec)),
    pan: Math.max(-100, Math.min(100, typeof partial?.pan === 'number' ? partial.pan : DEFAULT_AUDIO_FX.pan)),
  };
}

export function isAudioFxActive(fx?: AudioFxSettings | null): boolean {
  if (!fx) return false;
  return (
    Math.abs(fx.speed - 1.0) > 0.005 ||
    fx.reverbMix > 0.5 ||
    fx.bassBoostDb > 0.1 ||
    fx.eightDEnabled ||
    Math.abs(fx.pan) > 1
  );
}
