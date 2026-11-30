import React, { useState, useEffect, useRef } from 'react';
import {
  calculateTimeRemaining,
  type TimeRemaining,
  padZero,
  getDigitSlotWidth,
  type ClockSeparatorStyle,
} from '../utils/countdown';
import { type ClockTheme, buildTextShadow, hexToRgba } from '../utils/themeAdapter';
import { soundEngine } from '../audio/soundEngine';
import confetti from 'canvas-confetti';
import { Sparkles, Edit3 } from 'lucide-react';

interface CountdownDisplayProps {
  targetDate: string;
  title: string;
  subtitle: string;
  theme: ClockTheme;
  includeYears: boolean;
  onGlitch?: () => void;
  onOpenCustomizer?: () => void;
}

export interface EditorialTimeColumnProps {
  value: number;
  label: string;
  theme: ClockTheme;
  digitFontSize: string;
  labelColor: string;
  digitSlotWidth: string;
  digitTextShadow: string;
}

export function getSeparatorGlyph(style: ClockSeparatorStyle): string {
  switch (style) {
    case 'dot':
      return '·';
    case 'slash':
      return '/';
    case 'pipe':
      return '|';
    case 'none':
      return '';
    case 'colon':
    default:
      return ':';
  }
}

export function getClockSurfaceContainerClass(theme: ClockTheme): string {
  if (theme.clockSurface === 'glass_pill') {
    return 'px-5 py-3.5 sm:px-8 sm:py-5 rounded-3xl sm:rounded-[2rem] bg-black/25 border border-white/15 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.38)]';
  }
  return '';
}

export function getVerticalAlignmentClass(theme: ClockTheme): string {
  switch (theme.verticalPosition) {
    case 'top':
      return 'justify-start pt-20 sm:pt-24';
    case 'bottom':
      return 'justify-end pb-24 sm:pb-20';
    case 'center':
    default:
      return 'justify-center';
  }
}

interface EditorialSeparatorProps {
  theme: ClockTheme;
  separatorFontSize: string;
}

export const EditorialSeparator: React.FC<EditorialSeparatorProps> = ({
  theme,
  separatorFontSize,
}) => {
  const glyph = getSeparatorGlyph(theme.separatorStyle);
  if (!glyph) {
    return <span aria-hidden="true" className="inline-block w-2 sm:w-4 shrink-0" />;
  }

  return (
    <span
      aria-hidden="true"
      className={`select-none shrink-0 font-normal leading-none transition-colors duration-500 motion-reduce:transition-none ${
        theme.pulseSeparator ? 'animate-pulse' : ''
      }`}
      style={{
        fontFamily: theme.fontFamily,
        fontSize: separatorFontSize,
        color: theme.separatorColor || theme.digitColor || '#ffffff',
        opacity: Math.max(0.18, Math.min(0.65, 0.52 * theme.transparency)),
        transform: theme.separatorStyle === 'colon' ? 'translateY(-0.08em)' : 'translateY(0)',
        textShadow: `0 2px 6px rgba(0, 0, 0, 0.42), 0 8px 20px ${hexToRgba(theme.primaryColor, 0.16)}`,
      }}
    >
      {glyph}
    </span>
  );
};

/**
 * EditorialTimeColumn — Borderless or frosted-pod editorial typography block for a single unit.
 * Supports gradient fill, outline stroke, custom font weights, and zero-jitter `tabular-nums`.
 */
export const EditorialTimeColumn: React.FC<EditorialTimeColumnProps> = ({
  value,
  label,
  theme,
  digitFontSize,
  labelColor,
  digitSlotWidth,
  digitTextShadow,
}) => {
  const formatted = padZero(value);
  const digits = formatted.split('');
  const isOutline = theme.clockSurface === 'outline';
  const isPods = theme.clockSurface === 'glass_pods';
  const isGradient = theme.useGradientDigits && !isOutline;

  const digitStyle: React.CSSProperties = {
    fontFamily: theme.fontFamily,
    fontWeight: theme.fontWeight,
    fontSize: digitFontSize,
    letterSpacing: theme.letterSpacing,
    fontVariantNumeric: 'tabular-nums',
    ...(isOutline
      ? {
          color: 'transparent',
          WebkitTextStroke: `1.5px ${theme.digitColor || '#ffffff'}`,
          filter: theme.glowFilter,
        }
      : isGradient
      ? {
          backgroundImage: `linear-gradient(135deg, ${theme.digitColor || '#ffffff'} 10%, ${theme.primaryColor} 95%)`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: theme.glowFilter,
        }
      : {
          color: theme.digitColor || '#ffffff',
          textShadow: digitTextShadow,
        }),
  };

  return (
    <div
      className={`flex flex-col items-center select-none shrink-0 transition-all duration-300 ${
        isPods
          ? 'px-2.5 py-2 sm:px-4 sm:py-3 rounded-2xl sm:rounded-3xl bg-black/25 border border-white/15 backdrop-blur-xl shadow-[0_8px_28px_rgba(0,0,0,0.32)]'
          : ''
      }`}
      style={{ opacity: theme.transparency }}
    >
      <div
        className="inline-flex items-baseline justify-center tabular-nums leading-[0.95] transition-colors duration-500 motion-reduce:transition-none"
        style={digitStyle}
      >
        {digits.map((ch, idx) => (
          <span
            key={`${idx}-${ch}`}
            className="inline-block text-center animate-digit-tick"
            style={{ width: digitSlotWidth }}
          >
            {ch}
          </span>
        ))}
      </div>

      {theme.showLabels && (
        <span
          className={`block font-semibold select-none transition-colors duration-500 motion-reduce:transition-none ${
            theme.labelCase === 'lowercase' ? 'lowercase' : 'uppercase'
          }`}
          style={{
            fontFamily: theme.titleFontFamily || theme.fontFamily,
            fontSize: 'clamp(0.55rem, 0.95vw, 0.85rem)',
            letterSpacing: theme.labelCase === 'lowercase' ? '0.12em' : '0.2em',
            paddingLeft: theme.labelCase === 'lowercase' ? '0.12em' : '0.2em',
            marginTop: 'clamp(0.35rem, 0.9vw, 0.75rem)',
            color: labelColor,
            opacity: 0.78,
            textShadow: '0 1px 4px rgba(0, 0, 0, 0.55), 0 4px 12px rgba(0, 0, 0, 0.35)',
          }}
        >
          {theme.labelCase === 'lowercase' ? label.toLowerCase() : label}
        </span>
      )}
    </div>
  );
};

export const CountdownDisplay: React.FC<CountdownDisplayProps> = ({
  targetDate,
  title,
  subtitle,
  theme,
  includeYears,
  onGlitch,
  onOpenCustomizer,
}) => {
  const [time, setTime] = useState<TimeRemaining>(() => calculateTimeRemaining(targetDate, includeYears));
  const [showCompletionOverlay, setShowCompletionOverlay] = useState(false);
  const prevSecondsRef = useRef<number>(time.seconds);
  const confettiTriggeredRef = useRef(false);

  useEffect(() => {
    confettiTriggeredRef.current = false;
    setTime(calculateTimeRemaining(targetDate, includeYears));
  }, [targetDate, includeYears]);

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = calculateTimeRemaining(targetDate, includeYears);
      setTime(remaining);

      if (remaining.seconds !== prevSecondsRef.current) {
        prevSecondsRef.current = remaining.seconds;
        soundEngine.playTick();
      }

      if (remaining.isComplete && !confettiTriggeredRef.current) {
        confettiTriggeredRef.current = true;
        setShowCompletionOverlay(true);
        soundEngine.playCinematicArrivalFanfare();

        confetti({
          particleCount: 150,
          spread: 90,
          origin: { y: 0.6 },
          colors: ['#00ff88', '#fbbf24', '#ffffff', '#ef4444', '#38bdf8'],
        });
        setTimeout(() => {
          confetti({
            particleCount: 100,
            spread: 120,
            origin: { y: 0.4 },
            colors: ['#c084fc', '#22d3ee', '#fbbf24', '#00ff88'],
          });
        }, 400);
      }
    }, 200);

    return () => clearInterval(timer);
  }, [targetDate, includeYears, onGlitch]);

  const scale = Math.max(0.55, Math.min(1.6, theme.scale || 1));
  const baseDigitClamp = includeYears
    ? 'clamp(1.65rem, 6.2vw, 7.25rem)'
    : 'clamp(2.05rem, 7.6vw, 8.25rem)';
  const digitFontSize = `calc(${baseDigitClamp} * ${scale})`;
  const separatorFontSize = `calc(${baseDigitClamp} * ${(scale * 0.64).toFixed(3)})`;

  const digitSlotWidth = getDigitSlotWidth(theme.fontFamily);
  const digitTextShadow = buildTextShadow(
    theme.primaryColor,
    theme.brightness,
    theme.shadowStyle,
    theme.shadowBlur,
    theme.shadowOpacity
  );
  const labelColor = theme.primaryColor || '#e2e8f0';
  const surfaceClass = getClockSurfaceContainerClass(theme);

  return (
    <div className="flex flex-col items-center justify-center text-center px-3 sm:px-6 z-10 w-full max-w-7xl mx-auto pointer-events-none">
      {/* Minimal Borderless Event Header */}
      <div
        onClick={onOpenCustomizer}
        className={`mb-5 sm:mb-8 md:mb-10 pointer-events-auto transition-all duration-300 motion-reduce:transition-none ${
          onOpenCustomizer ? 'cursor-pointer group relative inline-flex flex-col items-center' : ''
        }`}
        style={{
          opacity: theme.titleTransparency,
          transform: `scale(${theme.titleScale})`,
          transformOrigin: 'center center',
        }}
        title={onOpenCustomizer ? 'Click to customize timer title, schedule & styling' : undefined}
      >
        <div className="relative inline-flex items-center justify-center">
          <h1
            className="text-lg xs:text-xl sm:text-2xl md:text-3xl lg:text-4xl font-bold tracking-[0.18em] sm:tracking-[0.22em] uppercase transition-colors duration-500 motion-reduce:transition-none"
            style={{
              fontFamily: theme.titleFontFamily || theme.fontFamily,
              color: theme.titleColor || '#ffffff',
              textShadow: buildTextShadow(
                theme.titleColor || theme.primaryColor,
                Math.min(2.2, theme.titleBrightness),
                theme.shadowStyle === 'hard' ? 'hard' : 'ambient',
                Math.max(8, Math.round(theme.shadowBlur * 0.75)),
                theme.shadowOpacity
              ),
            }}
          >
            {title}
          </h1>

          {onOpenCustomizer && (
            <Edit3
              className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-0 group-hover:opacity-75 transition-opacity duration-200 absolute -right-5 sm:-right-6 text-white/80 drop-shadow"
              aria-hidden="true"
            />
          )}
        </div>

        {subtitle && (
          <p
            className="mt-1.5 sm:mt-2 text-[10px] sm:text-xs font-semibold tracking-[0.2em] sm:tracking-[0.24em] uppercase max-w-xl mx-auto transition-colors duration-500 motion-reduce:transition-none"
            style={{
              fontFamily: theme.titleFontFamily || theme.fontFamily,
              color: theme.primaryColor,
              opacity: 0.78,
              textShadow: '0 1px 6px rgba(0, 0, 0, 0.55), 0 4px 16px rgba(0, 0, 0, 0.35)',
            }}
          >
            {subtitle}
          </p>
        )}
      </div>

      {/* Single Horizontal Row — Raw Editorial or Liquid Glass Surface */}
      <div
        className={`flex flex-nowrap items-baseline justify-center max-w-full select-none pointer-events-none transition-all duration-300 ${surfaceClass}`}
        style={{
          gap: includeYears
            ? 'clamp(0.35rem, 1.5vw, 1.5rem)'
            : 'clamp(0.45rem, 2.1vw, 2rem)',
        }}
        role="timer"
        aria-label={`${title} countdown`}
      >
        {includeYears && (
          <>
            <EditorialTimeColumn
              value={time.years}
              label="YRS"
              theme={theme}
              digitFontSize={digitFontSize}
              labelColor={labelColor}
              digitSlotWidth={digitSlotWidth}
              digitTextShadow={digitTextShadow}
            />
            <EditorialSeparator theme={theme} separatorFontSize={separatorFontSize} />
          </>
        )}

        <EditorialTimeColumn
          value={time.months}
          label="MOS"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        <EditorialSeparator theme={theme} separatorFontSize={separatorFontSize} />

        <EditorialTimeColumn
          value={time.days}
          label="DAYS"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        <EditorialSeparator theme={theme} separatorFontSize={separatorFontSize} />

        <EditorialTimeColumn
          value={time.hours}
          label="HRS"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        <EditorialSeparator theme={theme} separatorFontSize={separatorFontSize} />

        <EditorialTimeColumn
          value={time.minutes}
          label="MIN"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />

        {theme.showSeconds && (
          <>
            <EditorialSeparator theme={theme} separatorFontSize={separatorFontSize} />
            <EditorialTimeColumn
              value={time.seconds}
              label="SEC"
              theme={theme}
              digitFontSize={digitFontSize}
              labelColor={labelColor}
              digitSlotWidth={digitSlotWidth}
              digitTextShadow={digitTextShadow}
            />
          </>
        )}
      </div>

      {/* Zero-Hour Completion Overlay */}
      {showCompletionOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in pointer-events-auto">
          <div className="max-w-md w-full p-8 rounded-3xl bg-neutral-950/95 border border-emerald-500/50 shadow-[0_0_50px_rgba(0,255,136,0.35)] text-center text-white space-y-4 animate-scale-up">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center mx-auto text-emerald-400">
              <Sparkles className="w-8 h-8 animate-pulse" />
            </div>

            <div className="inline-block px-3 py-1 rounded-full bg-emerald-500 text-black text-xs font-black uppercase tracking-wider">
              ZERO HOUR REACHED • EVENT COMPLETE
            </div>

            <h2 className="text-3xl font-black font-display uppercase tracking-wide">
              {title}
            </h2>

            <p className="text-sm text-neutral-300">
              The countdown has completed! The moment has arrived.
            </p>

            <div className="pt-2 flex gap-3 justify-center">
              <button
                onClick={() => setShowCompletionOverlay(false)}
                className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(0,255,136,0.4)]"
              >
                Continue Viewing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
