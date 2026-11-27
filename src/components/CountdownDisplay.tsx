import React, { useState, useEffect, useRef } from 'react';
import { calculateTimeRemaining, type TimeRemaining, padZero } from '../utils/countdown';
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

interface TimeUnitColumnProps {
  value: number;
  label: string;
  theme: ClockTheme;
  digitFontSize: string;
  labelColor: string;
  digitSlotWidth: string;
  digitTextShadow: string;
}

/**
 * TimeUnitColumn — Borderless editorial typography block for a single unit.
 * Uses per-digit fixed `em` slots + `tabular-nums` so numbers never jitter
 * and only changed digits animate with a subtle <170ms fade/slide.
 */
const TimeUnitColumn: React.FC<TimeUnitColumnProps> = ({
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

  return (
    <div
      className="flex flex-col items-center select-none shrink-0"
      style={{ opacity: theme.transparency }}
    >
      {/* First child in column establishes baseline for optical `:` alignment */}
      <div
        className="inline-flex items-baseline justify-center tabular-nums leading-[0.95] transition-colors duration-500 motion-reduce:transition-none"
        style={{
          fontFamily: theme.fontFamily,
          fontWeight: theme.fontWeight,
          fontSize: digitFontSize,
          letterSpacing: theme.letterSpacing,
          color: theme.digitColor || '#ffffff',
          fontVariantNumeric: 'tabular-nums',
          textShadow: digitTextShadow,
        }}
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

      {/* Editorial uppercase unit label cleanly aligned beneath digits */}
      <span
        className="block uppercase font-semibold select-none transition-colors duration-500 motion-reduce:transition-none"
        style={{
          fontFamily: theme.titleFontFamily || theme.fontFamily,
          fontSize: 'clamp(0.5rem, 0.92vw, 0.82rem)',
          letterSpacing: '0.2em',
          paddingLeft: '0.2em', // optical centering offset for wide tracking
          marginTop: 'clamp(0.35rem, 0.9vw, 0.75rem)',
          color: labelColor,
          opacity: 0.7,
          textShadow: '0 1px 4px rgba(0, 0, 0, 0.55), 0 4px 12px rgba(0, 0, 0, 0.35)',
        }}
      >
        {label}
      </span>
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

  // Calibrated per-font fixed digit slot advance width (eliminates 0.00px horizontal jitter)
  const digitSlotWidth =
    theme.fontFamily === 'Orbitron'
      ? '0.70em'
      : theme.fontFamily === 'Share Tech Mono'
      ? '0.56em'
      : theme.fontFamily === 'Cormorant Garamond'
      ? '0.56em'
      : theme.fontFamily === 'Cinzel'
      ? '0.64em'
      : '0.62em';

  const digitTextShadow = buildTextShadow(
    theme.primaryColor,
    theme.brightness,
    theme.shadowStyle,
    theme.shadowBlur,
    theme.shadowOpacity
  );

  const labelColor = theme.primaryColor || '#e2e8f0';

  const renderSeparator = () => (
    <span
      aria-hidden="true"
      className="select-none shrink-0 font-normal leading-none transition-colors duration-500 motion-reduce:transition-none"
      style={{
        fontFamily: theme.fontFamily,
        fontSize: separatorFontSize,
        color: theme.separatorColor || theme.digitColor || '#ffffff',
        opacity: Math.max(0.15, Math.min(0.52, 0.46 * theme.transparency)),
        transform: 'translateY(-0.1em)',
        textShadow: `0 2px 6px rgba(0, 0, 0, 0.42), 0 8px 20px ${hexToRgba(theme.primaryColor, 0.16)}`,
      }}
    >
      :
    </span>
  );

  return (
    <div className="flex flex-col items-center justify-center text-center px-3 sm:px-6 z-10 w-full max-w-7xl mx-auto pointer-events-none">
      {/* Minimal Borderless Event Header (Generous negative space, click to customize) */}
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

      {/* Single Horizontal Row — Raw, Borderless Editorial Typography */}
      <div
        className="flex flex-nowrap items-baseline justify-center w-full max-w-full select-none pointer-events-none"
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
            <TimeUnitColumn
              value={time.years}
              label="YRS"
              theme={theme}
              digitFontSize={digitFontSize}
              labelColor={labelColor}
              digitSlotWidth={digitSlotWidth}
              digitTextShadow={digitTextShadow}
            />
            {renderSeparator()}
          </>
        )}

        <TimeUnitColumn
          value={time.months}
          label="MOS"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        {renderSeparator()}

        <TimeUnitColumn
          value={time.days}
          label="DAYS"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        {renderSeparator()}

        <TimeUnitColumn
          value={time.hours}
          label="HRS"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        {renderSeparator()}

        <TimeUnitColumn
          value={time.minutes}
          label="MIN"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
        {renderSeparator()}

        <TimeUnitColumn
          value={time.seconds}
          label="SEC"
          theme={theme}
          digitFontSize={digitFontSize}
          labelColor={labelColor}
          digitSlotWidth={digitSlotWidth}
          digitTextShadow={digitTextShadow}
        />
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
