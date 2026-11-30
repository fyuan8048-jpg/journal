import type {
  ClockCustomSettings,
  ShadowStyleType,
  ClockSurfaceStyle,
  ClockSeparatorStyle,
  ClockVerticalPosition,
} from './countdown';

export type ClockStylePreset =
  | 'liquid_glass'
  | 'doomsday'
  | 'godemperor'
  | 'avengers'
  | 'stark'
  | 'ironman'
  | 'vibranium'
  | 'tva'
  | 'scarlet'
  | 'quantum'
  | 'cyberpunk'
  | 'solargold'
  | 'obsidian'
  | 'bloodmoon'
  | 'bifrost'
  | 'darkhold'
  | 'retrocomic'
  | 'wakanda_sunset'
  | 'kang_dynasty'
  | 'galactus_nebula'
  | 'midnight_noir'
  | 'sakura_zen'
  | 'cosmic_void'
  | 'electric_storm'
  | 'phantom_stealth'
  | 'candlelit_parchment'
  | 'matcha_moss'
  | 'espresso_velvet'
  | 'midnight_lamp'
  | 'seoul_sunrise';

export type ThemeTone = 'dark' | 'mid' | 'bright';

export interface ClockTheme {
  name: string;
  preset: ClockStylePreset;
  primaryColor: string;
  secondaryColor: string;
  digitColor: string;
  glowFilter: string;
  boxShadow: string;
  borderColor: string;
  badgeColor: string;
  bgCard: string;
  separatorColor: string;
  accentHex: string;
  brightness: number;
  scale: number;
  transparency: number;
  fontFamily: string;
  fontWeight: number;
  letterSpacing: string;
  tone: ThemeTone;
  scrimOpacity: number;
  scrimTint: string;
  // Enhanced Clock Options (Available in Both Modes)
  useGradientDigits: boolean;
  clockSurface: ClockSurfaceStyle;
  separatorStyle: ClockSeparatorStyle;
  pulseSeparator: boolean;
  showLabels: boolean;
  labelCase: 'uppercase' | 'lowercase';
  showSeconds: boolean;
  verticalPosition: ClockVerticalPosition;
  bgDimmer: number;
  bgBlur: number;
  bgWarmth: number;
  // Shadow Effects
  shadowStyle: ShadowStyleType;
  shadowBlur: number;
  shadowOpacity: number;
  // Title Specific Properties
  titleScale: number;
  titleBrightness: number;
  titleTransparency: number;
  titleColor: string;
  titleFontFamily: string;
}

export interface PresetInfo {
  label: string;
  desc: string;
  icon: string;
  primary: string;
  secondary: string;
  digitColor: string;
  titleColor: string;
  fontFamily: string;
  titleFontFamily: string;
  fontWeight: number;
  letterSpacing: string;
  tone: ThemeTone;
  scrimOpacity: number;
  scrimTint: string;
  defaultShadowStyle: ShadowStyleType;
  tag: string;
  isCozy?: boolean;
}

/**
 * Converts a `#rgb` or `#rrggbb` hex color to `rgba(r, g, b, a)`.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  let full = clean;
  if (full.length === 3) {
    full = full[0] + full[0] + full[1] + full[1] + full[2] + full[2];
  }
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    return `rgba(255, 255, 255, ${Math.max(0, Math.min(1, alpha))})`;
  }
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export const CLOCK_PRESETS: Record<ClockStylePreset, PresetInfo> = {
  liquid_glass: {
    label: 'Editorial Crystal',
    desc: 'Razor-sharp Swiss editorial numerals with soft arctic sheen calibrated for unobstructed artwork',
    icon: '🫧',
    primary: '#bae6fd',
    secondary: '#38bdf8',
    digitColor: '#ffffff',
    titleColor: '#f8fafc',
    fontFamily: 'Inter',
    titleFontFamily: 'Inter',
    fontWeight: 700,
    letterSpacing: '-0.04em',
    tone: 'mid',
    scrimOpacity: 0.30,
    scrimTint: '4, 8, 16',
    defaultShadowStyle: 'ambient',
    tag: 'Signature Minimal',
  },
  doomsday: {
    label: 'Avengers: Doomsday',
    desc: 'Official Latverian emerald titanium glow paired with imperial Cinzel title typography',
    icon: '👑',
    primary: '#00ff88',
    secondary: '#059669',
    digitColor: '#f8fffb',
    titleColor: '#6ee7b7',
    fontFamily: 'Orbitron',
    titleFontFamily: 'Cinzel',
    fontWeight: 800,
    letterSpacing: '-0.02em',
    tone: 'dark',
    scrimOpacity: 0.24,
    scrimTint: '2, 10, 6',
    defaultShadowStyle: 'ambient',
    tag: 'Official Marvel',
  },
  godemperor: {
    label: 'God Emperor Doom',
    desc: 'Celestial 24K gold starlight palette with refined Cormorant Garamond editorial numerals',
    icon: '✨',
    primary: '#fbbf24',
    secondary: '#d97706',
    digitColor: '#fffbeb',
    titleColor: '#fef08a',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    tone: 'dark',
    scrimOpacity: 0.26,
    scrimTint: '12, 8, 2',
    defaultShadowStyle: 'ambient',
    tag: 'Secret Wars',
  },
  avengers: {
    label: 'Avengers: Obsidian Monolith',
    desc: 'Heavy geometric steel display type with restrained battle-crimson warmth',
    icon: '🛡️',
    primary: '#f87171',
    secondary: '#991b1b',
    digitColor: '#ffffff',
    titleColor: '#f1f5f9',
    fontFamily: 'Montserrat',
    titleFontFamily: 'Montserrat',
    fontWeight: 800,
    letterSpacing: '-0.04em',
    tone: 'dark',
    scrimOpacity: 0.26,
    scrimTint: '10, 4, 4',
    defaultShadowStyle: 'ambient',
    tag: 'Cinematic',
  },
  stark: {
    label: 'Arc Reactor Mark 85',
    desc: 'Nanotech unibeam cyan with precision-engineered Rajdhani chronometer geometry',
    icon: '🤖',
    primary: '#38bdf8',
    secondary: '#0284c7',
    digitColor: '#f0f9ff',
    titleColor: '#bae6fd',
    fontFamily: 'Rajdhani',
    titleFontFamily: 'Space Grotesk',
    fontWeight: 700,
    letterSpacing: '-0.015em',
    tone: 'mid',
    scrimOpacity: 0.30,
    scrimTint: '2, 10, 20',
    defaultShadowStyle: 'ambient',
    tag: 'Stark Tech',
  },
  ironman: {
    label: 'Iron Man: Hot-Rod Gold',
    desc: 'Gleaming gold titanium accent with crisp futuristic precision digits',
    icon: '🦾',
    primary: '#f59e0b',
    secondary: '#b45309',
    digitColor: '#fffdf7',
    titleColor: '#fde68a',
    fontFamily: 'Orbitron',
    titleFontFamily: 'Montserrat',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    tone: 'mid',
    scrimOpacity: 0.28,
    scrimTint: '14, 6, 2',
    defaultShadowStyle: 'ambient',
    tag: 'Avenger',
  },
  vibranium: {
    label: 'Wakanda: Royal Vibranium',
    desc: 'Kinetic violet luminance paired with contemporary Space Grotesk & royal Cinzel lettering',
    icon: '🔮',
    primary: '#c084fc',
    secondary: '#7e22ce',
    digitColor: '#faf5ff',
    titleColor: '#e9d5ff',
    fontFamily: 'Space Grotesk',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.035em',
    tone: 'dark',
    scrimOpacity: 0.24,
    scrimTint: '10, 4, 18',
    defaultShadowStyle: 'ambient',
    tag: 'Wakanda',
  },
  tva: {
    label: 'TVA: Sacred Timeline',
    desc: '1970s analog phosphor amber with crisp monospaced archivist precision',
    icon: '⏳',
    primary: '#fbbf24',
    secondary: '#b45309',
    digitColor: '#fef9c3',
    titleColor: '#fde68a',
    fontFamily: 'Share Tech Mono',
    titleFontFamily: 'Share Tech Mono',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    tone: 'mid',
    scrimOpacity: 0.32,
    scrimTint: '14, 10, 4',
    defaultShadowStyle: 'deep',
    tag: 'Multiverse',
  },
  scarlet: {
    label: 'Scarlet Witch: Chaos Hex',
    desc: 'Eldritch ruby shimmer with sculptural Cormorant Garamond serif presence',
    icon: '🩸',
    primary: '#fb7185',
    secondary: '#9f1239',
    digitColor: '#fff1f2',
    titleColor: '#fecdd3',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    tone: 'dark',
    scrimOpacity: 0.25,
    scrimTint: '16, 2, 6',
    defaultShadowStyle: 'halo',
    tag: 'Dark Magic',
  },
  quantum: {
    label: 'Quantum Realm Subatomic',
    desc: 'Ultraviolet subatomic cyan clarity set in futuristic geometric Space Grotesk',
    icon: '🌀',
    primary: '#22d3ee',
    secondary: '#ec4899',
    digitColor: '#ecfeff',
    titleColor: '#a5f3fc',
    fontFamily: 'Space Grotesk',
    titleFontFamily: 'Orbitron',
    fontWeight: 700,
    letterSpacing: '-0.035em',
    tone: 'dark',
    scrimOpacity: 0.24,
    scrimTint: '2, 12, 18',
    defaultShadowStyle: 'halo',
    tag: 'Quantum',
  },
  cyberpunk: {
    label: 'Midnight Synthwave',
    desc: 'Electric magenta highlight tuned for neon-drenched urban backdrops',
    icon: '🌆',
    primary: '#f472b6',
    secondary: '#9333ea',
    digitColor: '#fdf2f8',
    titleColor: '#f9a8d4',
    fontFamily: 'Space Grotesk',
    titleFontFamily: 'Orbitron',
    fontWeight: 700,
    letterSpacing: '-0.03em',
    tone: 'mid',
    scrimOpacity: 0.30,
    scrimTint: '14, 4, 18',
    defaultShadowStyle: 'halo',
    tag: 'Cyber Neon',
  },
  solargold: {
    label: 'Solar Royal Chronometer',
    desc: 'High-fashion 24K champagne gold calibrated with atmospheric contrast for sunlit skies',
    icon: '👑',
    primary: '#eab308',
    secondary: '#a16207',
    digitColor: '#fefce8',
    titleColor: '#fef08a',
    fontFamily: 'Cinzel',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.015em',
    tone: 'bright',
    scrimOpacity: 0.40,
    scrimTint: '12, 8, 2',
    defaultShadowStyle: 'deep',
    tag: 'Luxury',
  },
  obsidian: {
    label: 'Obsidian Pure Diamond',
    desc: 'Ultra-clean alabaster gallery numerals engineered for bright or high-detail photography',
    icon: '💎',
    primary: '#e2e8f0',
    secondary: '#94a3b8',
    digitColor: '#ffffff',
    titleColor: '#f8fafc',
    fontFamily: 'Inter',
    titleFontFamily: 'Montserrat',
    fontWeight: 600,
    letterSpacing: '-0.045em',
    tone: 'bright',
    scrimOpacity: 0.38,
    scrimTint: '0, 0, 0',
    defaultShadowStyle: 'deep',
    tag: 'Editorial Light',
  },
  bloodmoon: {
    label: 'Blood Moon Incursion',
    desc: 'Burning volcanic ember warmth with sweeping obsidian theatrical contrast',
    icon: '🌑',
    primary: '#fb923c',
    secondary: '#9a3412',
    digitColor: '#fff7ed',
    titleColor: '#fed7aa',
    fontFamily: 'Cinzel',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.015em',
    tone: 'dark',
    scrimOpacity: 0.25,
    scrimTint: '16, 5, 2',
    defaultShadowStyle: 'ambient',
    tag: 'Incursion',
  },
  bifrost: {
    label: 'Bifrost Asgardian Frost',
    desc: 'Arctic diamond frost serif balanced over bright glacial panoramas',
    icon: '❄️',
    primary: '#67e8f9',
    secondary: '#0e7490',
    digitColor: '#f0fdff',
    titleColor: '#cffafe',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Cinzel',
    fontWeight: 600,
    letterSpacing: '-0.02em',
    tone: 'bright',
    scrimOpacity: 0.44,
    scrimTint: '4, 14, 22',
    defaultShadowStyle: 'deep',
    tag: 'Asgardian',
  },
  darkhold: {
    label: 'Darkhold Arcane Grimoire',
    desc: 'Ancient mystic parchment & forest emerald typography preserved with quiet mystery',
    icon: '📖',
    primary: '#34d399',
    secondary: '#064e3b',
    digitColor: '#ecfdf5',
    titleColor: '#a7f3d0',
    fontFamily: 'Cinzel',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.015em',
    tone: 'dark',
    scrimOpacity: 0.20,
    scrimTint: '2, 10, 6',
    defaultShadowStyle: 'ambient',
    tag: 'Dark Arts',
  },
  retrocomic: {
    label: 'Vintage Comic 1984',
    desc: 'Bold halftone comic poster lettering with crisp editorial offset shadow',
    icon: '🎨',
    primary: '#fb7185',
    secondary: '#ca8a04',
    digitColor: '#fefce8',
    titleColor: '#fef08a',
    fontFamily: 'Montserrat',
    titleFontFamily: 'Montserrat',
    fontWeight: 900,
    letterSpacing: '-0.04em',
    tone: 'bright',
    scrimOpacity: 0.38,
    scrimTint: '10, 4, 8',
    defaultShadowStyle: 'hard',
    tag: 'Retro Ink',
  },
  wakanda_sunset: {
    label: 'Wakanda Sunset',
    desc: 'Warm twilight amber and cream calligraphy made to float gently over golden skies',
    icon: '🌅',
    primary: '#fbbf24',
    secondary: '#7e22ce',
    digitColor: '#fffbeb',
    titleColor: '#fde68a',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Cinzel',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    tone: 'mid',
    scrimOpacity: 0.34,
    scrimTint: '14, 6, 10',
    defaultShadowStyle: 'deep',
    tag: 'Wakanda',
  },
  kang_dynasty: {
    label: 'Kang Dynasty',
    desc: 'Temporal steel-blue telemetry numerals in monospaced chrono-instrument proportions',
    icon: '⏳',
    primary: '#60a5fa',
    secondary: '#8b5cf6',
    digitColor: '#eff6ff',
    titleColor: '#bfdbfe',
    fontFamily: 'Share Tech Mono',
    titleFontFamily: 'Space Grotesk',
    fontWeight: 600,
    letterSpacing: '-0.015em',
    tone: 'dark',
    scrimOpacity: 0.24,
    scrimTint: '4, 8, 20',
    defaultShadowStyle: 'ambient',
    tag: 'Multiverse',
  },
  galactus_nebula: {
    label: 'Galactus Nebula',
    desc: 'Cosmic ultraviolet accent paired with crisp high-velocity Orbitron numerals',
    icon: '🌌',
    primary: '#c084fc',
    secondary: '#f97316',
    digitColor: '#faf5ff',
    titleColor: '#e9d5ff',
    fontFamily: 'Orbitron',
    titleFontFamily: 'Orbitron',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    tone: 'dark',
    scrimOpacity: 0.22,
    scrimTint: '8, 4, 16',
    defaultShadowStyle: 'halo',
    tag: 'Cosmic',
  },
  midnight_noir: {
    label: 'Midnight Noir',
    desc: 'Pure cinema-title silver and white typography with clean nocturnal restraint',
    icon: '🕵️',
    primary: '#cbd5e1',
    secondary: '#64748b',
    digitColor: '#ffffff',
    titleColor: '#f8fafc',
    fontFamily: 'Montserrat',
    titleFontFamily: 'Montserrat',
    fontWeight: 700,
    letterSpacing: '-0.04em',
    tone: 'dark',
    scrimOpacity: 0.26,
    scrimTint: '0, 0, 0',
    defaultShadowStyle: 'ambient',
    tag: 'Noir',
  },
  sakura_zen: {
    label: 'Sakura Zen',
    desc: 'Delicate blossom rose and ivory serif with calibrated mist scrim for bright daylight art',
    icon: '🌸',
    primary: '#f9a8d4',
    secondary: '#fef3c7',
    digitColor: '#fffbfa',
    titleColor: '#fce7f3',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Cormorant Garamond',
    fontWeight: 600,
    letterSpacing: '-0.02em',
    tone: 'bright',
    scrimOpacity: 0.45,
    scrimTint: '16, 8, 14',
    defaultShadowStyle: 'deep',
    tag: 'Zen',
  },
  cosmic_void: {
    label: 'Cosmic Void',
    desc: 'Minimalist deep-space ice blue set in sleek slender Rajdhani numerals',
    icon: '☄️',
    primary: '#e0f2fe',
    secondary: '#1e3a5f',
    digitColor: '#f0f9ff',
    titleColor: '#e0f2fe',
    fontFamily: 'Rajdhani',
    titleFontFamily: 'Rajdhani',
    fontWeight: 600,
    letterSpacing: '-0.015em',
    tone: 'dark',
    scrimOpacity: 0.20,
    scrimTint: '2, 6, 16',
    defaultShadowStyle: 'ambient',
    tag: 'Cosmic',
  },
  electric_storm: {
    label: 'Electric Storm',
    desc: 'High-contrast azure storm light with punchy Space Grotesk display proportions',
    icon: '⚡',
    primary: '#60a5fa',
    secondary: '#ffffff',
    digitColor: '#f8fafc',
    titleColor: '#dbeafe',
    fontFamily: 'Space Grotesk',
    titleFontFamily: 'Space Grotesk',
    fontWeight: 700,
    letterSpacing: '-0.035em',
    tone: 'mid',
    scrimOpacity: 0.32,
    scrimTint: '2, 8, 22',
    defaultShadowStyle: 'ambient',
    tag: 'Storm',
  },
  phantom_stealth: {
    label: 'Phantom Stealth',
    desc: 'Low-visibility olive & pale titanium tactical HUD typography',
    icon: '🥷',
    primary: '#a3e635',
    secondary: '#1a2e05',
    digitColor: '#f7fee7',
    titleColor: '#d9f99d',
    fontFamily: 'Rajdhani',
    titleFontFamily: 'Rajdhani',
    fontWeight: 600,
    letterSpacing: '-0.015em',
    tone: 'dark',
    scrimOpacity: 0.22,
    scrimTint: '4, 10, 2',
    defaultShadowStyle: 'ambient',
    tag: 'Stealth',
  },
  candlelit_parchment: {
    label: 'Candlelit Parchment',
    desc: 'Warm cream numerals with soft amber hearth aura calibrated for long cozy study sessions',
    icon: '🕯️',
    primary: '#fcd34d',
    secondary: '#b45309',
    digitColor: '#fffbeb',
    titleColor: '#fef3c7',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Cormorant Garamond',
    fontWeight: 600,
    letterSpacing: '-0.02em',
    tone: 'dark',
    scrimOpacity: 0.28,
    scrimTint: '16, 10, 4',
    defaultShadowStyle: 'ambient',
    tag: 'Cozy Study',
    isCozy: true,
  },
  matcha_moss: {
    label: 'Matcha & Moss',
    desc: 'Soft botanical sage and warm stone typography for calm, low-fatigue daytime reading',
    icon: '🍵',
    primary: '#bef264',
    secondary: '#4d7c0f',
    digitColor: '#f7fee7',
    titleColor: '#ecfccb',
    fontFamily: 'Inter',
    titleFontFamily: 'Cormorant Garamond',
    fontWeight: 600,
    letterSpacing: '-0.03em',
    tone: 'mid',
    scrimOpacity: 0.30,
    scrimTint: '8, 14, 8',
    defaultShadowStyle: 'ambient',
    tag: 'Cozy Study',
    isCozy: true,
  },
  espresso_velvet: {
    label: 'Espresso Velvet',
    desc: 'Toasted caramel warmth and soft almond serif numerals evoking a quiet rainy café desk',
    icon: '☕',
    primary: '#fdba74',
    secondary: '#9a3412',
    digitColor: '#fff7ed',
    titleColor: '#ffedd5',
    fontFamily: 'Cormorant Garamond',
    titleFontFamily: 'Inter',
    fontWeight: 700,
    letterSpacing: '-0.025em',
    tone: 'dark',
    scrimOpacity: 0.32,
    scrimTint: '14, 8, 5',
    defaultShadowStyle: 'deep',
    tag: 'Cozy Study',
    isCozy: true,
  },
  midnight_lamp: {
    label: 'Midnight Desk Lamp',
    desc: 'Low-glare warm peach amber tuned specifically to minimize blue-light eye strain at night',
    icon: '🌙',
    primary: '#fb923c',
    secondary: '#7c2d12',
    digitColor: '#ffedd5',
    titleColor: '#fed7aa',
    fontFamily: 'Space Grotesk',
    titleFontFamily: 'Space Grotesk',
    fontWeight: 600,
    letterSpacing: '-0.03em',
    tone: 'dark',
    scrimOpacity: 0.36,
    scrimTint: '12, 7, 4',
    defaultShadowStyle: 'ambient',
    tag: 'Night Study',
    isCozy: true,
  },
  seoul_sunrise: {
    label: 'Seoul Sunrise',
    desc: 'Crisp pure-white Space Grotesk numerals floating effortlessly over twilight dusk backdrops',
    icon: '🌅',
    primary: '#f9a8d4',
    secondary: '#a78bfa',
    digitColor: '#ffffff',
    titleColor: '#ffffff',
    fontFamily: 'Space Grotesk',
    titleFontFamily: 'Space Grotesk',
    fontWeight: 700,
    letterSpacing: '-0.03em',
    tone: 'mid',
    scrimOpacity: 0.22,
    scrimTint: '12, 8, 22',
    defaultShadowStyle: 'deep',
    tag: 'StudyWithMe Vibe',
    isCozy: true,
  },
};

export function getAdaptedTheme(
  preset: ClockStylePreset,
  backgroundPalette?: {
    primary: string;
    secondary: string;
    glowColor: string;
    badgeBg: string;
    accentHex: string;
  },
  customSettings?: ClockCustomSettings
): ClockTheme {
  const custom = customSettings || {
    primaryColor: '',
    glowColor: '',
    brightness: 1.0,
    scale: 1.0,
    transparency: 1.0,
    fontFamily: '',
  };

  const presetConfig = CLOCK_PRESETS[preset] || CLOCK_PRESETS.liquid_glass;
  let primary = custom.primaryColor;
  if (!primary || (preset === 'liquid_glass' && primary === '#00ff88')) {
    primary = presetConfig.primary;
  }
  let secondary = presetConfig.secondary;
  let accentHex = presetConfig.primary;

  // When using default dynamic presets with a curated artwork palette, gently weave accent hues if unset
  if ((preset === 'doomsday' || preset === 'liquid_glass') && backgroundPalette && !custom.primaryColor) {
    primary = preset === 'liquid_glass' ? presetConfig.primary : backgroundPalette.primary;
    secondary = backgroundPalette.secondary;
    accentHex = backgroundPalette.accentHex;
  }

  const brightnessMultiplier = custom.brightness ?? 1.0;
  const glowBlur1 = Math.round(14 * brightnessMultiplier);
  const glowBlur2 = Math.round(32 * brightnessMultiplier);

  const shadowStyle: ShadowStyleType = custom.shadowStyle || presetConfig.defaultShadowStyle || 'ambient';
  const shadowBlur = custom.shadowBlur ?? 14;
  const shadowOpacity = custom.shadowOpacity ?? 0.85;

  const titleScale = custom.titleScale ?? 1.0;
  const titleBrightness = custom.titleBrightness ?? brightnessMultiplier;
  const titleTransparency = custom.titleTransparency ?? (custom.transparency ?? 1.0);
  const titleColor = custom.titleColor || presetConfig.titleColor || '#ffffff';
  const titleFontFamily = custom.titleFontFamily || presetConfig.titleFontFamily || presetConfig.fontFamily;
  const fontFamily = custom.fontFamily || presetConfig.fontFamily || 'Inter';
  const digitColor = custom.digitColor || presetConfig.digitColor || '#ffffff';
  const fontWeight = custom.fontWeight || presetConfig.fontWeight || 700;
  const letterSpacing = custom.letterSpacing || presetConfig.letterSpacing || '-0.02em';

  return {
    name: presetConfig.label,
    preset,
    primaryColor: primary,
    secondaryColor: secondary,
    digitColor,
    glowFilter: `drop-shadow(0 0 ${glowBlur1}px ${hexToRgba(primary, 0.35)}) drop-shadow(0 0 ${glowBlur2}px ${hexToRgba(primary, 0.18)})`,
    boxShadow: 'none',
    borderColor: 'transparent',
    badgeColor: 'transparent',
    bgCard: 'transparent',
    separatorColor: custom.primaryColor ? primary : digitColor,
    accentHex,
    brightness: brightnessMultiplier,
    scale: custom.scale ?? 1.0,
    transparency: custom.transparency ?? 1.0,
    fontFamily,
    fontWeight,
    letterSpacing,
    tone: presetConfig.tone,
    scrimOpacity: presetConfig.scrimOpacity,
    scrimTint: presetConfig.scrimTint,
    useGradientDigits: Boolean(custom.useGradientDigits),
    clockSurface: custom.clockSurface || 'borderless',
    separatorStyle: custom.separatorStyle || 'colon',
    pulseSeparator: Boolean(custom.pulseSeparator),
    showLabels: custom.showLabels !== false,
    labelCase: custom.labelCase || 'uppercase',
    showSeconds: custom.showSeconds !== false,
    verticalPosition: custom.verticalPosition || 'center',
    bgDimmer: custom.bgDimmer ?? 0,
    bgBlur: custom.bgBlur ?? 0,
    bgWarmth: custom.bgWarmth ?? 0,
    shadowStyle,
    shadowBlur,
    shadowOpacity,
    titleScale,
    titleBrightness,
    titleTransparency,
    titleColor,
    titleFontFamily,
  };
}

/**
 * Refined multi-layered diffuse text-shadow builder for borderless legibility
 * over bright, dark, and high-contrast artwork without harsh outlines or cards.
 */
export function buildTextShadow(
  primaryColor: string,
  brightness: number,
  shadowStyle: ShadowStyleType = 'ambient',
  shadowBlur: number = 14,
  shadowOpacity: number = 0.85
): string {
  const op = Math.max(0, Math.min(1, shadowOpacity));
  const blur = Math.max(0, shadowBlur);
  // Keep default ambient aura tasteful; scale up gracefully when brightness > 1
  const auraAlpha = Math.min(0.85, 0.18 + Math.max(0, brightness - 0.5) * 0.2);
  const glow1 = Math.round(12 * brightness);
  const glow2 = Math.round(30 * brightness);

  switch (shadowStyle) {
    case 'ambient':
      // Refined editorial diffuse stack: tight contact shadow + wide atmospheric shadow + subtle tint aura
      return [
        `0 2px ${Math.max(4, Math.round(blur * 0.45))}px rgba(0, 0, 0, ${(0.44 * op).toFixed(3)})`,
        `0 10px ${Math.max(18, Math.round(blur * 2.3))}px rgba(0, 0, 0, ${(0.34 * op).toFixed(3)})`,
        brightness > 0.05 ? `0 0 ${glow1 + 6}px ${hexToRgba(primaryColor, auraAlpha)}` : null,
      ]
        .filter(Boolean)
        .join(', ');

    case 'deep':
      // Calibrated stronger contact + wide atmospheric diffuser for bright daylight artwork
      return [
        `0 2px ${Math.max(5, Math.round(blur * 0.5))}px rgba(0, 0, 0, ${(0.58 * op).toFixed(3)})`,
        `0 8px ${Math.max(18, Math.round(blur * 1.9))}px rgba(0, 0, 0, ${(0.48 * op).toFixed(3)})`,
        `0 16px ${Math.max(28, Math.round(blur * 3.0))}px rgba(0, 0, 0, ${(0.32 * op).toFixed(3)})`,
        brightness > 0.05 ? `0 0 ${glow1 + 8}px ${hexToRgba(primaryColor, auraAlpha * 0.9)}` : null,
      ]
        .filter(Boolean)
        .join(', ');

    case 'halo':
      // Luminous radiant aura with soft contact grounding
      return [
        `0 2px 6px rgba(0, 0, 0, ${(0.42 * op).toFixed(3)})`,
        `0 12px ${Math.max(20, Math.round(blur * 2.2))}px rgba(0, 0, 0, ${(0.34 * op).toFixed(3)})`,
        `0 0 ${Math.round(blur * 0.9 + glow1)}px ${hexToRgba(primaryColor, Math.min(0.85, auraAlpha * 1.45))}`,
        `0 0 ${Math.round(blur * 2.0 + glow2)}px ${hexToRgba(primaryColor, Math.min(0.6, auraAlpha * 0.9))}`,
      ].join(', ');

    case 'hard': {
      // Classic comic book editorial offset ink + soft ground
      const offset = Math.max(2, Math.round(blur / 4));
      return [
        `${offset}px ${offset}px 0px rgba(0, 0, 0, ${(0.72 * op).toFixed(3)})`,
        `0 6px ${Math.max(12, blur)}px rgba(0, 0, 0, ${(0.4 * op).toFixed(3)})`,
        brightness > 0.05 ? `0 0 ${glow1}px ${hexToRgba(primaryColor, auraAlpha)}` : null,
      ]
        .filter(Boolean)
        .join(', ');
    }

    case 'none':
    default:
      return brightness > 0.2 ? `0 0 ${glow1}px ${hexToRgba(primaryColor, auraAlpha * 0.7)}` : 'none';
  }
}
