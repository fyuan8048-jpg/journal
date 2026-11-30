import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  RotateCcw,
  Plus,
  Coffee,
  Settings,
  CloudRain,
  Target,
  CheckCircle2,
  BookOpen,
  Edit3,
  Check,
  Sparkles,
  X,
  Volume2,
  Clock,
  Sliders,
  Music,
  Image as ImageIcon,
  Palette,
  Cloud,
  Home,
  Lightbulb,
  Play,
  Pause,
  Maximize2,
  Flame,
  Feather,
} from 'lucide-react';
import {
  type PomodoroPhase,
  type PomodoroPresetId,
  type PomodoroAlertSound,
  type PomodoroSettings,
  type CozyFocusViewMode,
  type CountdownEvent,
  type StudyStats,
  POMODORO_PRESETS,
  getDigitSlotWidth,
  padZero,
} from '../utils/countdown';
import { type ClockTheme, buildTextShadow, hexToRgba } from '../utils/themeAdapter';
import {
  EditorialTimeColumn,
  EditorialSeparator,
  getClockSurfaceContainerClass,
} from './CountdownDisplay';
import { StudyTrackerWidget } from './StudyTrackerWidget';
import type { CompletedFocusSessionInfo } from '../hooks/usePomodoro';
import { soundEngine } from '../audio/soundEngine';

interface PomodoroDisplayProps {
  theme: ClockTheme;
  phase: PomodoroPhase;
  isRunning: boolean;
  remainingSeconds: number;
  elapsedFlowSeconds: number;
  progress: number;
  completedCycleCount: number;
  lastCompletedSession: CompletedFocusSessionInfo | null;
  settings: PomodoroSettings;
  studyStats: StudyStats;
  activeCountdown: CountdownEvent;
  hasActiveAmbient: boolean;
  isHudVisible: boolean;
  onHudHoverChange?: (hovering: boolean) => void;
  onPopoverOpenChange?: (open: boolean) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onExtendMinutes: (deltaMin: number) => void;
  onSwitchPhase: (phase: PomodoroPhase) => void;
  onFinishFlow: () => void;
  onSelectPreset: (presetId: PomodoroPresetId) => void;
  onUpdateSettings: (partial: Partial<PomodoroSettings>) => void;
  onToggleGoalComplete: (goalId: string) => void;
  onOpenAmbientMixer: () => void;
  onOpenClockCustomizer: () => void;
  onOpenSoundStudio: () => void;
  onOpenBackgrounds: () => void;
  onOpenBrainDump?: () => void;
  onLogSessionToJournal: (session: CompletedFocusSessionInfo, taskLabel: string) => void;
  onDismissLastCompleted: () => void;
}

const BREAK_PROMPTS = [
  'Drop your shoulders · Unclench your jaw · Sip some water',
  'Look 20 feet away for 20 seconds to rest your eyes',
  'Breathe in slowly for 4 seconds, exhale softly for 4',
  'Stretch your neck gently · You are making steady progress',
];

const COZY_QUOTES = [
  "Don't wait for motivation. It shows up once you start gently.",
  'One quiet hour of deep focus outweighs a scattered day.',
  'Small progress repeated daily becomes effortless mastery.',
  'Breathe in clarity, exhale the urge to rush.',
  'Protect your attention like the scarce light it is.',
  'You only need to take the next calm step.',
  'Slow down to think deeply; stillness sharpens insight.',
  'Progress loves consistency far more than perfection.',
  'Set your intention softly, then stay with it.',
  'Every finished session is a promise kept to yourself.',
];

function getTimeGreeting(date: Date, displayName?: string): string {
  const h = date.getHours();
  let prefix = 'Good evening';
  if (h >= 5 && h < 12) prefix = 'Good morning';
  else if (h >= 12 && h < 17) prefix = 'Good afternoon';
  else if (h >= 22 || h < 5) prefix = 'Still up focusing';
  const cleanName = displayName?.trim();
  return cleanName ? `${prefix}, ${cleanName}` : prefix;
}

const ALERT_SOUND_OPTIONS: { id: PomodoroAlertSound; label: string; icon: string }[] = [
  { id: 'bowl', label: 'Tibetan Bowl', icon: '🥣' },
  { id: 'bell', label: 'Classic Bell', icon: '🔔' },
  { id: 'chime', label: 'Wind Chime', icon: '🎐' },
  { id: 'birds', label: 'Morning Birds', icon: '🐦' },
  { id: 'lofi', label: 'Lofi Chord', icon: '🎹' },
];

const COZY_VIEW_MODES: { id: CozyFocusViewMode; label: string; desc: string }[] = [
  { id: 'focus', label: 'Focus', desc: 'StudyWithMe center Pomodoro stack' },
  { id: 'ambient', label: 'Ambient', desc: 'Open full-bleed scenery + mini corner timer' },
  { id: 'home', label: 'Home', desc: 'Flocus live clock, greeting & quotes' },
];

export const PomodoroDisplay: React.FC<PomodoroDisplayProps> = ({
  theme,
  phase,
  isRunning,
  remainingSeconds,
  elapsedFlowSeconds,
  progress,
  completedCycleCount,
  lastCompletedSession,
  settings,
  studyStats,
  activeCountdown,
  hasActiveAmbient,
  isHudVisible,
  onHudHoverChange,
  onPopoverOpenChange,
  onToggleRun,
  onReset,
  onExtendMinutes,
  onSwitchPhase,
  onFinishFlow,
  onSelectPreset,
  onUpdateSettings,
  onToggleGoalComplete,
  onOpenAmbientMixer,
  onOpenClockCustomizer,
  onOpenSoundStudio,
  onOpenBackgrounds,
  onOpenBrainDump,
  onLogSessionToJournal,
  onDismissLastCompleted,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'timers' | 'sounds' | 'display'>('timers');
  const [isGoalPickerOpen, setIsGoalPickerOpen] = useState(false);
  const [isEditingTask, setIsEditingTask] = useState(false);
  const [taskDraft, setTaskDraft] = useState(settings.customTaskLabel || '');
  const taskInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onPopoverOpenChange?.(isSettingsOpen || isGoalPickerOpen || isEditingTask);
  }, [isSettingsOpen, isGoalPickerOpen, isEditingTask, onPopoverOpenChange]);

  useEffect(() => {
    if (!isSettingsOpen && !isGoalPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSettingsOpen(false);
        setIsGoalPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, isGoalPickerOpen]);

  useEffect(() => {
    if (isEditingTask) {
      const t = window.setTimeout(() => taskInputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [isEditingTask]);

  const [totalDaysLeft, setTotalDaysLeft] = useState<number>(() => {
    const diff = new Date(activeCountdown.targetDate).getTime() - Date.now();
    return diff <= 0 ? 0 : Math.ceil(diff / (1000 * 60 * 60 * 24));
  });

  useEffect(() => {
    const computeDays = () => {
      const diff = new Date(activeCountdown.targetDate).getTime() - Date.now();
      setTotalDaysLeft(diff <= 0 ? 0 : Math.ceil(diff / (1000 * 60 * 60 * 24)));
    };
    computeDays();
    const timer = window.setInterval(computeDays, 60000);
    return () => window.clearInterval(timer);
  }, [activeCountdown.targetDate]);

  const pinnedGoal = useMemo(() => {
    if (!settings.pinnedGoalId) return null;
    return (activeCountdown.notes || []).find((n) => n.id === settings.pinnedGoalId) || null;
  }, [activeCountdown.notes, settings.pinnedGoalId]);

  const activeTaskLabel = pinnedGoal?.text || settings.customTaskLabel || '';

  const isFlow = phase === 'flow';
  const isBreak = phase === 'short_break' || phase === 'long_break';

  const displaySec = isFlow ? elapsedFlowSeconds : remainingSeconds;
  const hours = Math.floor(displaySec / 3600);
  const minutes = isFlow && hours > 0 ? Math.floor((displaySec % 3600) / 60) : Math.floor(displaySec / 60);
  const seconds = displaySec % 60;

  const scale = Math.max(0.55, Math.min(1.5, theme.scale || 1));
  const baseClamp = isFlow && hours > 0
    ? 'clamp(2.55rem, 9vw, 7.6rem)'
    : !theme.showSeconds
    ? 'clamp(4.1rem, 14vw, 10.6rem)'
    : 'clamp(3.75rem, 12.8vw, 9.6rem)';
  const digitFontSize = `calc(${baseClamp} * ${scale})`;
  const separatorFontSize = `calc(${baseClamp} * ${(scale * 0.72).toFixed(3)})`;
  const digitSlotWidth = getDigitSlotWidth(theme.fontFamily);

  const digitTextShadow = buildTextShadow(
    theme.primaryColor,
    theme.brightness,
    theme.shadowStyle,
    theme.shadowBlur,
    theme.shadowOpacity
  );
  const labelColor = theme.primaryColor || '#ffffff';
  const surfaceClass = getClockSurfaceContainerClass(theme);

  const breakPrompt = BREAK_PROMPTS[completedCycleCount % BREAK_PROMPTS.length];
  const cycleLength = Math.max(1, settings.sessionsBeforeLongBreak || 4);
  const viewMode: CozyFocusViewMode = settings.viewMode || 'focus';

  const [now, setNow] = useState<Date>(() => new Date());
  const [quoteIdx, setQuoteIdx] = useState<number>(
    () => Math.floor(Date.now() / 3600000) % COZY_QUOTES.length
  );

  useEffect(() => {
    if (viewMode !== 'home') return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [viewMode]);

  const homeHours24 = now.getHours();
  const homeMinutes = now.getMinutes();
  const homeSeconds = now.getSeconds();
  const homeAmPm = homeHours24 >= 12 ? 'PM' : 'AM';
  const homeDisplayHours = settings.clock24h ? homeHours24 : homeHours24 % 12 || 12;
  const homeDateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const homeGreeting = getTimeGreeting(now, settings.displayName);

  const phaseDisplayLabel =
    phase === 'focus'
      ? 'FOCUS'
      : phase === 'short_break'
      ? 'SHORT BREAK'
      : phase === 'long_break'
      ? 'LONG BREAK'
      : 'OPEN FLOW';

  const compactTimerText =
    isFlow && hours > 0
      ? `${padZero(hours)}:${padZero(minutes)}:${padZero(seconds)}`
      : `${padZero(minutes)}:${padZero(seconds)}`;

  const cyclePhase = () => {
    const order: PomodoroPhase[] = ['focus', 'short_break', 'long_break', 'flow'];
    const next = order[(order.indexOf(phase) + 1) % order.length];
    if (next === 'flow') {
      onSelectPreset('flowtime');
    } else {
      if (settings.presetId === 'flowtime') {
        onUpdateSettings({ presetId: 'classic' });
      }
      onSwitchPhase(next);
    }
  };

  const activeQuote = COZY_QUOTES[quoteIdx % COZY_QUOTES.length];

  const saveInlineTask = () => {
    const clean = taskDraft.trim();
    onUpdateSettings({
      customTaskLabel: clean,
      pinnedGoalId: clean ? '' : settings.pinnedGoalId,
    });
    setIsEditingTask(false);
    soundEngine.playUiClick();
  };

  const phasePills: { id: PomodoroPhase; label: string }[] = [
    { id: 'focus', label: 'pomodoro' },
    { id: 'short_break', label: 'short break' },
    { id: 'long_break', label: 'long break' },
    { id: 'flow', label: 'open flow' },
  ];

  // Shared Whispered Study Intention + Goal Pin block (reused cleanly in Focus & Home views)
  const renderIntentionControl = () =>
    settings.showStudyIntention !== false && (
      <div className="mt-4 relative pointer-events-auto max-w-md w-full flex flex-col items-center">
        {isEditingTask ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveInlineTask();
            }}
            className="flex items-center gap-1.5 w-full max-w-sm px-3 py-1.5 rounded-full bg-black/60 border border-white/20 backdrop-blur-xl"
          >
            <input
              ref={taskInputRef}
              type="text"
              value={taskDraft}
              onChange={(e) => setTaskDraft(e.target.value)}
              placeholder="What are you focusing on?"
              className="flex-1 bg-transparent text-xs text-white placeholder-white/40 focus:outline-none text-center"
            />
            <button
              type="submit"
              className="p-1 rounded-full bg-white text-black hover:bg-neutral-200"
              title="Save intention"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setIsEditingTask(false)}
              className="p-1 rounded-full text-white/60 hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </form>
        ) : (
          <div
            className={`flex items-center justify-center gap-1.5 flex-wrap transition-opacity duration-500 ${
              activeTaskLabel || isHudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {pinnedGoal && (
              <button
                type="button"
                onClick={() => {
                  onToggleGoalComplete(pinnedGoal.id);
                  soundEngine.playSuccessCheck();
                }}
                className={`p-1 rounded-full transition-colors ${
                  pinnedGoal.completed
                    ? 'text-emerald-300'
                    : 'text-white/65 hover:text-emerald-300'
                }`}
                title={pinnedGoal.completed ? 'Goal completed!' : 'Mark pinned goal complete'}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setTaskDraft(activeTaskLabel);
                setIsEditingTask(true);
              }}
              className="group inline-flex items-center gap-1.5 px-3 py-1 rounded-full hover:bg-black/30 border border-transparent hover:border-white/15 transition-all text-xs sm:text-sm text-white/85"
              style={{ textShadow: '0 1px 6px rgba(0,0,0,0.65)' }}
              title="Click to set your study intention"
            >
              <span className={pinnedGoal?.completed ? 'line-through opacity-60' : ''}>
                {activeTaskLabel ? `focusing on: ${activeTaskLabel}` : 'add a study intention...'}
              </span>
              <Edit3 className="w-3 h-3 opacity-0 group-hover:opacity-75 transition-opacity" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setIsGoalPickerOpen((prev) => !prev);
              }}
              className={`p-1.5 rounded-full transition-all border ${
                isGoalPickerOpen || pinnedGoal
                  ? 'bg-black/40 border-white/25 text-amber-200'
                  : 'border-transparent text-white/55 hover:text-white hover:bg-black/30'
              }`}
              title="Pin a Goal from Notes"
            >
              <Target className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isGoalPickerOpen && (
          <div className="mt-2 w-full max-w-sm rounded-2xl bg-neutral-950/92 border border-white/15 backdrop-blur-2xl shadow-2xl p-3 text-left space-y-2 z-40 animate-scale-up">
            <div className="flex items-center justify-between text-[11px] font-semibold text-white/80">
              <span>Pin Goal from {activeCountdown.title}</span>
              <button
                type="button"
                onClick={() => setIsGoalPickerOpen(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {(activeCountdown.notes || []).length === 0 ? (
              <p className="text-[11px] text-neutral-400 py-2">
                No goals added yet for this countdown. Press N to quick-add one!
              </p>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1">
                {(activeCountdown.notes || []).map((note) => {
                  const isPinned = settings.pinnedGoalId === note.id;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playSelect();
                        onUpdateSettings({
                          pinnedGoalId: isPinned ? '' : note.id,
                          customTaskLabel: isPinned ? '' : note.text,
                        });
                        setIsGoalPickerOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors ${
                        isPinned
                          ? 'bg-amber-500/20 border border-amber-400/40 text-amber-100'
                          : 'bg-white/5 hover:bg-white/10 text-neutral-200'
                      }`}
                    >
                      <span className={`truncate ${note.completed ? 'line-through opacity-55' : ''}`}>
                        {note.text}
                      </span>
                      {isPinned && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );

  // Shared 1-Click Session Completion Banner
  const renderCompletedSessionBanner = () =>
    lastCompletedSession && (
      <div className="mt-4 pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-950/85 border border-white/20 backdrop-blur-xl text-xs text-white shadow-lg animate-fade-in">
        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        <span>{lastCompletedSession.focusedMinutes}m complete!</span>
        <button
          type="button"
          onClick={() => onLogSessionToJournal(lastCompletedSession, activeTaskLabel)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white hover:bg-neutral-200 text-black font-bold text-[11px] transition-colors"
        >
          <BookOpen className="w-3 h-3" />
          <span>Log to Journal</span>
        </button>
        <button
          type="button"
          onClick={onDismissLastCompleted}
          className="text-white/60 hover:text-white p-0.5"
          aria-label="Dismiss"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );

  const showCornerMiniTimer = viewMode === 'ambient' || (viewMode === 'home' && isRunning);
  const showFloatingQuote =
    settings.showQuotes !== false &&
    (viewMode === 'focus' || (viewMode === 'home' && !isRunning));

  return (
    <div className="flex flex-col items-center justify-center text-center px-3 sm:px-6 pt-24 sm:pt-0 z-10 w-full max-w-5xl mx-auto pointer-events-none">
      {/* SUB-VIEW A: FLOCUS AMBIENT (Center intentionally open for scenery; timer lives in corner mini-card) */}
      {viewMode === 'ambient' && (
        <div
          className="flex flex-col items-center justify-center pointer-events-none"
          aria-label="Flocus Ambient Sanctuary View"
        >
          {renderCompletedSessionBanner()}
        </div>
      )}

      {/* SUB-VIEW B: FLOCUS HOME (Dynamic Greeting + Giant Live Clock + Intention) */}
      {viewMode === 'home' && (
        <>
          <div
            className="mb-3 sm:mb-4 px-3.5 py-1 rounded-full bg-black/25 border border-white/10 backdrop-blur-md text-xs sm:text-base font-semibold text-white/95 tracking-wide pointer-events-none animate-fade-in"
            style={{
              fontFamily: theme.titleFontFamily || theme.fontFamily,
              textShadow: '0 2px 12px rgba(0,0,0,0.65)',
            }}
          >
            {homeGreeting}
          </div>

          {/* Live Wall Clock (Respects full Clock Studio typography, surface, gradient & separator) */}
          <div
            onClick={onOpenClockCustomizer}
            className={`flex flex-nowrap items-baseline justify-center max-w-full select-none pointer-events-auto cursor-pointer transition-all duration-300 ${surfaceClass}`}
            style={{ gap: 'clamp(0.45rem, 2vw, 1.85rem)' }}
            role="timer"
            aria-label="Flocus Live Clock"
            title="Click to customize clock typography, surface, gradient & position"
          >
            <EditorialTimeColumn
              value={homeDisplayHours}
              label={settings.clock24h ? 'HRS' : homeAmPm}
              theme={theme}
              digitFontSize={digitFontSize}
              labelColor={labelColor}
              digitSlotWidth={digitSlotWidth}
              digitTextShadow={digitTextShadow}
            />
            <EditorialSeparator theme={theme} separatorFontSize={separatorFontSize} />
            <EditorialTimeColumn
              value={homeMinutes}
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
                  value={homeSeconds}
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

          {/* Date + Deadline Anchor + 12h/24h Pill */}
          <div
            className="mt-3 sm:mt-4 flex flex-wrap items-center justify-center gap-2 pointer-events-auto"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.65)' }}
          >
            <span className="text-[11px] sm:text-xs font-medium tracking-wider uppercase text-white/80">
              {homeDateLabel}
              {settings.showDeadlineAnchor !== false && totalDaysLeft > 0
                ? ` · ⏳ ${totalDaysLeft}d to ${activeCountdown.title}`
                : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onUpdateSettings({ clock24h: !settings.clock24h });
              }}
              className="px-2 py-0.5 rounded-full bg-black/35 hover:bg-black/55 border border-white/15 text-[10px] font-bold tracking-wider text-white/85 transition-colors"
              title="Toggle 12-hour / 24-hour clock format"
            >
              {settings.clock24h ? '24H' : '12H'}
            </button>
          </div>

          {renderIntentionControl()}

          {/* Quick Start Focus CTA from Home View */}
          {!isRunning && (
            <div className="mt-5 flex items-center justify-center gap-2.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  onToggleRun();
                }}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white hover:bg-neutral-100 text-black font-bold text-xs sm:text-sm tracking-wide shadow-[0_8px_28px_rgba(0,0,0,0.38)] hover:scale-[1.03] active:scale-95 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>start {settings.focusMinutes}m focus</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setIsSettingsOpen(true);
                }}
                className="p-2 rounded-full bg-black/35 hover:bg-black/55 border border-white/15 text-white/90 transition-colors"
                title="Pomodoro Settings & Rhythm"
                aria-label="Pomodoro Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          )}

          {renderCompletedSessionBanner()}
        </>
      )}

      {/* SUB-VIEW C: STUDYWITHME FOCUS TIMER STACK */}
      {viewMode === 'focus' && (
        <>
          {/* Subtle Deadline Anchor */}
          {settings.showDeadlineAnchor !== false && totalDaysLeft > 0 && (
            <div className="mb-3 pointer-events-none">
              <span
                className="text-[10px] sm:text-[11px] tracking-[0.14em] uppercase font-medium px-2.5 py-0.5 rounded-full bg-black/20 border border-white/10 text-white/80 backdrop-blur-sm"
                style={{ textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}
              >
                ⏳ {totalDaysLeft}d to {activeCountdown.title}
              </span>
            </div>
          )}

          {/* Row 1: StudyWithMe-Style Mode Pills Above Digits */}
          {settings.showPhasePills !== false && (
            <div
              className="mb-5 sm:mb-7 flex flex-wrap items-center justify-center gap-2 sm:gap-3 pointer-events-auto"
              style={{
                fontFamily: theme.titleFontFamily || theme.fontFamily,
                opacity: theme.titleTransparency,
              }}
            >
              {phasePills.map((pill) => {
                const isActive = phase === pill.id;
                return (
                  <div key={pill.id} className="flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => {
                        if (pill.id === 'flow') {
                          onSelectPreset('flowtime');
                        } else {
                          if (settings.presetId === 'flowtime') {
                            onUpdateSettings({ presetId: 'classic' });
                          }
                          onSwitchPhase(pill.id);
                        }
                      }}
                      className={`px-4 sm:px-5 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold lowercase tracking-wide transition-all duration-200 border ${
                        isActive
                          ? 'bg-white text-black border-white shadow-[0_6px_24px_rgba(255,255,255,0.28)] scale-[1.03]'
                          : 'bg-black/15 text-white border-white/80 hover:bg-white hover:text-black backdrop-blur-sm'
                      }`}
                    >
                      {pill.label}
                    </button>

                    {/* StudyWithMe-style subtle cycle dots under active pomodoro pill */}
                    {pill.id === 'focus' && settings.showSessionDots !== false && settings.useSequence !== false && (
                      <div className="mt-2 flex items-center justify-center gap-1.5 h-3">
                        {Array.from({ length: cycleLength }).map((_, idx) => {
                          const filled = idx < completedCycleCount;
                          const current = idx === completedCycleCount && phase === 'focus' && isRunning;
                          return (
                            <span
                              key={idx}
                              className={`transition-all duration-300 rounded-full ${
                                filled
                                  ? 'w-2 h-2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]'
                                  : current
                                  ? 'w-2 h-2 animate-pulse bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]'
                                  : 'w-1.5 h-1.5 bg-white/35'
                              }`}
                              title={`Session ${idx + 1} of ${cycleLength}`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Row 2: Giant Borderless / Glass Surface Timer Numerals */}
          <div
            onClick={onOpenClockCustomizer}
            className={`flex flex-nowrap items-baseline justify-center max-w-full select-none pointer-events-auto cursor-pointer transition-all duration-300 ${surfaceClass}`}
            style={{ gap: 'clamp(0.45rem, 2vw, 1.85rem)' }}
            role="timer"
            aria-label="Cozy Focus Timer"
            title="Click to customize font, color, surface, separator & size"
          >
            {isFlow && hours > 0 && (
              <>
                <EditorialTimeColumn
                  value={hours}
                  label="HRS"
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
              value={minutes}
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
                  value={seconds}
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

          {/* Optional Hairline "Silk Thread" Progress Filament */}
          {settings.showProgressBar !== false && (
            <div className="w-full max-w-xs sm:max-w-md mt-4 sm:mt-5 px-2 pointer-events-none">
              <div className="relative h-[2px] w-full rounded-full bg-white/15 overflow-hidden backdrop-blur-sm">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none"
                  style={{
                    width: `${isFlow ? (isRunning ? 100 : 12) : Math.max(2, Math.round(progress * 100))}%`,
                    background: isFlow
                      ? `linear-gradient(90deg, ${hexToRgba(theme.primaryColor, 0.25)}, ${theme.primaryColor}, ${hexToRgba(theme.primaryColor, 0.25)})`
                      : `linear-gradient(90deg, ${hexToRgba(theme.primaryColor, 0.55)}, ${theme.primaryColor})`,
                    boxShadow: `0 0 12px ${hexToRgba(theme.primaryColor, 0.75)}`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Row 3: StudyWithMe-Style Primary Actions (`start / pause` + `reset` + `settings`) */}
          <div
            onMouseEnter={() => onHudHoverChange?.(true)}
            onMouseLeave={() => onHudHoverChange?.(false)}
            className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4 pointer-events-auto"
          >
            {/* Solid Capsule Start / Pause */}
            <button
              type="button"
              onClick={onToggleRun}
              className="min-w-[122px] sm:min-w-[136px] px-7 py-2.5 sm:py-3 rounded-full bg-white hover:bg-neutral-100 text-black font-bold text-base sm:text-lg lowercase tracking-wide transition-all shadow-[0_8px_30px_rgba(0,0,0,0.35)] hover:scale-[1.03] active:scale-95"
              style={{ fontFamily: theme.titleFontFamily || theme.fontFamily }}
              title={isRunning ? 'Pause (Space)' : 'Start (Space)'}
            >
              {isRunning ? 'pause' : isFlow && elapsedFlowSeconds > 0 ? 'resume' : 'start'}
            </button>

            {/* Clean Reset Arrow */}
            <button
              type="button"
              onClick={onReset}
              className="p-2.5 rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-all"
              title="Reset Timer"
              aria-label="Reset Timer"
              style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.5))' }}
            >
              <RotateCcw className="w-6 h-6 sm:w-7 sm:h-7" />
            </button>

            {/* Clean Settings Gear */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setIsSettingsOpen(true);
                setIsGoalPickerOpen(false);
              }}
              className="p-2.5 rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-all"
              title="Pomodoro Timers, Alert Sounds & Appearance"
              aria-label="Pomodoro Settings"
              style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.5))' }}
            >
              <Settings className="w-6 h-6 sm:w-7 sm:h-7" />
            </button>

            {/* Subtle Auto-Hiding Cozy Utilities (+5m / Finish Flow / Ambient) */}
            <div
              className={`flex items-center gap-1.5 transition-all duration-500 motion-reduce:transition-none ${
                isHudVisible
                  ? 'opacity-100 translate-x-0 pointer-events-auto'
                  : 'opacity-0 -translate-x-1 pointer-events-none'
              }`}
            >
              {!isFlow && (
                <button
                  type="button"
                  onClick={() => onExtendMinutes(isBreak ? 2 : 5)}
                  className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-full bg-black/30 hover:bg-black/50 border border-white/20 text-white/90 text-xs font-semibold backdrop-blur-md transition-colors"
                  title={isBreak ? 'Add 2 minutes to break' : 'Add 5 minutes to focus'}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isBreak ? '2m' : '5m'}</span>
                </button>
              )}

              {isFlow && elapsedFlowSeconds >= 5 && (
                <button
                  type="button"
                  onClick={onFinishFlow}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-amber-400/25 hover:bg-amber-400/35 border border-amber-300/45 text-amber-100 text-xs font-semibold backdrop-blur-md transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>finish &amp; log</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenAmbientMixer();
                }}
                className={`p-2 rounded-full border backdrop-blur-md transition-colors ${
                  hasActiveAmbient
                    ? 'bg-amber-400/25 border-amber-300/50 text-amber-100'
                    : 'bg-black/30 hover:bg-black/50 border-white/20 text-white/85'
                }`}
                title="Cozy Ambient Soundscape Mixer (Rain, Hearth, Vinyl, Library)"
                aria-label="Cozy Ambient Mixer"
              >
                <CloudRain className="w-4 h-4" />
              </button>
            </div>
          </div>

          {renderIntentionControl()}

          {/* Gentle Break Companion */}
          {isBreak && (
            <div
              className="mt-3 flex items-center gap-2.5 pointer-events-none animate-fade-in"
              style={{ textShadow: '0 1px 6px rgba(0,0,0,0.65)' }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full animate-breathe-slow"
                style={{
                  backgroundColor: theme.primaryColor,
                  boxShadow: `0 0 12px ${theme.primaryColor}`,
                }}
              />
              <span className="text-[11px] sm:text-xs text-white/85 font-medium tracking-wide">
                {breakPrompt}
              </span>
            </div>
          )}

          {renderCompletedSessionBanner()}
        </>
      )}

      {/* PORTAL 1: Flocus Ambient Top-Right Frosted Mini-Timer Card */}
      {showCornerMiniTimer &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onMouseEnter={() => onHudHoverChange?.(true)}
            onMouseLeave={() => onHudHoverChange?.(false)}
            className="fixed top-40 sm:top-20 right-4 sm:right-6 z-20 w-[208px] sm:w-[236px] px-4 py-4 rounded-2xl bg-black/45 hover:bg-black/55 border border-white/15 backdrop-blur-2xl shadow-[0_18px_50px_rgba(0,0,0,0.48)] text-white flex flex-col items-center gap-2.5 transition-all duration-300 pointer-events-auto animate-fade-in"
            role="timer"
            aria-label="Ambient Mini Focus Timer"
          >
            <div className="w-full flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  cyclePhase();
                }}
                className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-bold tracking-[0.16em] uppercase text-white/90 transition-colors"
                title="Click to switch focus / short break / long break / open flow"
              >
                {phaseDisplayLabel}
              </button>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSelect();
                    onUpdateSettings({ viewMode: 'focus' });
                  }}
                  className="p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                  title="Expand to full Focus view (V)"
                  aria-label="Expand to Focus view"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setIsSettingsOpen(true);
                  }}
                  className="p-1 rounded-md text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                  title="Pomodoro Settings"
                  aria-label="Pomodoro Settings"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              onClick={onOpenClockCustomizer}
              className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums leading-none cursor-pointer select-none py-0.5 hover:opacity-85 transition-opacity"
              style={{
                fontFamily: theme.fontFamily,
                color: theme.digitColor || '#ffffff',
              }}
              title="Click to customize clock style & color"
            >
              {compactTimerText}
            </div>

            {/* Mini silk progress filament */}
            {settings.showProgressBar !== false && (
              <div className="w-full h-[2px] rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${isFlow ? (isRunning ? 100 : 12) : Math.max(2, Math.round(progress * 100))}%`,
                    backgroundColor: theme.primaryColor || '#ffffff',
                  }}
                />
              </div>
            )}

            {/* Flocus Ambient Control Cluster */}
            <div className="flex items-center justify-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onReset}
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-white/75 hover:text-white flex items-center justify-center transition-colors"
                title="Reset Timer"
                aria-label="Reset Timer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleRun}
                className="w-11 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-white flex items-center justify-center transition-all active:scale-95 shadow-sm"
                title={isRunning ? 'Pause (Space)' : 'Start (Space)'}
                aria-label={isRunning ? 'Pause' : 'Start'}
              >
                {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>

              {isFlow && elapsedFlowSeconds >= 5 ? (
                <button
                  type="button"
                  onClick={onFinishFlow}
                  className="h-8 px-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/35 text-amber-100 text-[10px] font-bold flex items-center gap-1 transition-colors"
                  title="Finish & Log Flow session"
                >
                  <Check className="w-3 h-3" />
                  <span>Log</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onExtendMinutes(isBreak ? 2 : 5)}
                  className="h-8 px-2 rounded-lg bg-white/5 hover:bg-white/15 text-white/80 hover:text-white text-[10px] font-bold transition-colors"
                  title={isBreak ? 'Add 2m' : 'Add 5m'}
                >
                  +{isBreak ? '2m' : '5m'}
                </button>
              )}
            </div>

            {activeTaskLabel && (
              <p className="w-full text-center text-[10px] text-white/70 truncate px-1 pt-0.5 border-t border-white/10">
                {activeTaskLabel}
              </p>
            )}
          </div>,
          document.body
        )}

      {/* PORTAL 2: Flocus Study Quote Whisper (Top-Right in Focus & idle Home views on desktop) */}
      {showFloatingQuote &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setQuoteIdx((q) => (q + 1) % COZY_QUOTES.length);
            }}
            onMouseEnter={() => onHudHoverChange?.(true)}
            onMouseLeave={() => onHudHoverChange?.(false)}
            className={`hidden lg:flex fixed top-20 right-7 z-20 max-w-[270px] flex-col items-end text-right transition-all duration-500 motion-reduce:transition-none ${
              isHudVisible
                ? 'opacity-80 hover:opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
            title="Click for next calm focus quote"
          >
            <p
              className="text-xs italic leading-relaxed text-white/90"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.7)' }}
            >
              “{activeQuote}”
            </p>
          </button>,
          document.body
        )}

      {/* PORTAL 3: Flocus Cozy View Switcher Dock (Focus | Ambient | Home) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            onMouseEnter={() => onHudHoverChange?.(true)}
            onMouseLeave={() => onHudHoverChange?.(false)}
            className={`fixed top-[6.6rem] sm:top-auto sm:bottom-4 left-1/2 -translate-x-1/2 z-30 transition-all duration-500 motion-reduce:transition-none ${
              isHudVisible
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-2 pointer-events-none'
            }`}
            aria-label="Cozy Focus View Switcher"
          >
            <div className="flex items-center gap-1 p-1 rounded-full bg-black/55 border border-white/15 backdrop-blur-2xl shadow-[0_12px_36px_rgba(0,0,0,0.55)] text-white">
              {[
                { id: 'focus' as CozyFocusViewMode, label: 'Focus', icon: <Lightbulb className="w-3.5 h-3.5" /> },
                { id: 'ambient' as CozyFocusViewMode, label: 'Ambient', icon: <Cloud className="w-3.5 h-3.5" /> },
                { id: 'home' as CozyFocusViewMode, label: 'Home', icon: <Home className="w-3.5 h-3.5" /> },
              ].map((item) => {
                const active = viewMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playSelect();
                      onUpdateSettings({ viewMode: item.id });
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-violet-600 text-white shadow-[0_4px_18px_rgba(124,58,237,0.55)]'
                        : 'text-white/75 hover:text-white hover:bg-white/10'
                    }`}
                    title={`${item.label} view (Shortcut: V)`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {/* Desktop Quick Flocus Corner Tools */}
              <div className="hidden sm:flex items-center gap-0.5 pl-1 ml-0.5 border-l border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenAmbientMixer();
                  }}
                  className={`p-1.5 rounded-full transition-colors ${
                    hasActiveAmbient
                      ? 'text-sky-300 bg-sky-500/15'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                  title="Ambient Soundscapes Mixer"
                  aria-label="Ambient Soundscapes Mixer"
                >
                  <CloudRain className="w-3.5 h-3.5" />
                </button>

                {onOpenBrainDump && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onOpenBrainDump();
                    }}
                    className="p-1.5 rounded-full text-amber-200/80 hover:text-amber-100 hover:bg-white/10 transition-colors"
                    title="Quick Brain-Dump Note (N)"
                    aria-label="Quick Brain-Dump Note"
                  >
                    <Feather className="w-3.5 h-3.5" />
                  </button>
                )}

                {studyStats.currentStreakDays > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setIsSettingsOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-orange-500/15 border border-orange-400/25 text-orange-200 text-[11px] font-bold hover:bg-orange-500/25 transition-colors"
                    title={`${studyStats.currentStreakDays}-day study streak`}
                  >
                    <Flame className="w-3 h-3 text-orange-400" />
                    <span>{studyStats.currentStreakDays}</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* StudyWithMe-Inspired 3-Tab Pomodoro Settings Overlay (Portaled above HUD) */}
      {isSettingsOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-fade-in pointer-events-auto">
            <div
              className="absolute inset-0 pointer-events-auto"
              onClick={() => setIsSettingsOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-xl max-h-[86dvh] flex flex-col rounded-3xl bg-neutral-950/96 border border-white/15 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.9)] text-white overflow-hidden animate-scale-up pointer-events-auto">
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <Coffee className="w-5 h-5 text-amber-300" />
                  <h2 className="text-base sm:text-lg font-bold tracking-wide text-white">
                    Pomodoro Settings &amp; Rhythm
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Close Pomodoro Settings"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Clean Tab Navigation */}
              <div className="flex items-center gap-1 px-6 py-2.5 border-b border-white/10 bg-white/[0.02]">
                {(
                  [
                    { id: 'timers', label: 'Timers & Rhythm', icon: <Clock className="w-3.5 h-3.5" /> },
                    { id: 'sounds', label: 'Sounds & Alerts', icon: <Volume2 className="w-3.5 h-3.5" /> },
                    { id: 'display', label: 'Display & Shortcuts', icon: <Sliders className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSettingsTab(tab.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      settingsTab === tab.id
                        ? 'bg-white text-black'
                        : 'text-neutral-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {settingsTab === 'timers' && (
                  <>
                    {/* Study Presets Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {(Object.keys(POMODORO_PRESETS) as PomodoroPresetId[]).map((pid) => {
                        const p = POMODORO_PRESETS[pid];
                        const active = settings.presetId === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onSelectPreset(pid)}
                            className={`p-2.5 rounded-2xl border text-left transition-all ${
                              active
                                ? 'bg-white/15 border-white text-white'
                                : 'bg-white/[0.04] border-white/10 hover:border-white/25 text-neutral-300'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>
                                {p.icon} {p.label}
                              </span>
                              {!p.isFlow && pid !== 'custom' && (
                                <span className="text-[10px] font-mono text-amber-200/80">
                                  {p.focusMinutes}/{p.shortBreakMinutes}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-neutral-400 mt-1 leading-snug">{p.desc}</p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Minute Inputs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] text-neutral-300 font-medium block">Pomodoro</span>
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={settings.focusMinutes}
                          onChange={(e) =>
                            onUpdateSettings({
                              presetId: 'custom',
                              focusMinutes: Math.max(1, Math.min(180, Number(e.target.value) || 25)),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-sm text-white font-mono"
                        />
                        <span className="text-[10px] text-neutral-500 block">minutes</span>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-neutral-300 font-medium block">Short Break</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={settings.shortBreakMinutes}
                          onChange={(e) =>
                            onUpdateSettings({
                              presetId: 'custom',
                              shortBreakMinutes: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-sm text-white font-mono"
                        />
                        <span className="text-[10px] text-neutral-500 block">minutes</span>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-neutral-300 font-medium block">Long Break</span>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={settings.longBreakMinutes}
                          onChange={(e) =>
                            onUpdateSettings({
                              presetId: 'custom',
                              longBreakMinutes: Math.max(1, Math.min(90, Number(e.target.value) || 15)),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-sm text-white font-mono"
                        />
                        <span className="text-[10px] text-neutral-500 block">minutes</span>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-neutral-300 font-medium block">Cycle Repeat</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={settings.sessionsBeforeLongBreak}
                          onChange={(e) =>
                            onUpdateSettings({
                              sessionsBeforeLongBreak: Math.max(1, Math.min(10, Number(e.target.value) || 4)),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-sm text-white font-mono"
                        />
                        <span className="text-[10px] text-neutral-500 block">sessions</span>
                      </label>
                    </div>

                    {/* StudyWithMe Sequence & Auto-Start Toggles */}
                    <div className="space-y-2.5 text-xs">
                      <label className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer">
                        <div>
                          <p className="font-semibold text-white">Use Pomodoro sequence</p>
                          <p className="text-[10px] text-neutral-400">
                            Pomodoro → short break, repeat {cycleLength}×, then one long break
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.useSequence !== false}
                          onChange={(e) => onUpdateSettings({ useSequence: e.target.checked })}
                          className="accent-white w-4 h-4 rounded"
                        />
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer">
                          <span className="font-medium text-neutral-200">Auto-start breaks</span>
                          <input
                            type="checkbox"
                            checked={settings.autoStartBreaks}
                            onChange={(e) => onUpdateSettings({ autoStartBreaks: e.target.checked })}
                            className="accent-white w-4 h-4 rounded"
                          />
                        </label>
                        <label className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer">
                          <span className="font-medium text-neutral-200">Auto-start focus</span>
                          <input
                            type="checkbox"
                            checked={settings.autoStartFocus}
                            onChange={(e) => onUpdateSettings({ autoStartFocus: e.target.checked })}
                            className="accent-white w-4 h-4 rounded"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Daily Cozy Study Tracker */}
                    <StudyTrackerWidget stats={studyStats} compact />
                  </>
                )}

                {settingsTab === 'sounds' && (
                  <>
                    {/* Finish Alert Sound Toggle & Picker */}
                    <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-white">Play sound when timer finishes</p>
                          <p className="text-[10px] text-neutral-400">
                            Gently ducks background music while ringing
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={settings.playAlertOnFinish !== false}
                          onChange={(e) => onUpdateSettings({ playAlertOnFinish: e.target.checked })}
                          className="accent-white w-4 h-4 rounded cursor-pointer"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-neutral-300">
                            Select Alert Sound
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              soundEngine.playPomodoroAlert(
                                settings.alertSound || 'bowl',
                                settings.alertVolume ?? 0.8
                              )
                            }
                            className="px-2.5 py-1 rounded-full bg-white text-black text-[11px] font-bold hover:bg-neutral-200 transition-colors"
                          >
                            🔊 Test Sound
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {ALERT_SOUND_OPTIONS.map((opt) => {
                            const selected = (settings.alertSound || 'bowl') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  onUpdateSettings({ alertSound: opt.id });
                                  soundEngine.playPomodoroAlert(opt.id, settings.alertVolume ?? 0.8);
                                }}
                                className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                                  selected
                                    ? 'bg-white/15 border-white text-white font-semibold'
                                    : 'bg-black/40 border-white/10 text-neutral-400 hover:text-white'
                                }`}
                              >
                                {opt.icon} {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-neutral-300 font-medium">Alert Volume</span>
                          <span className="font-mono text-white">
                            {Math.round((settings.alertVolume ?? 0.8) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={settings.alertVolume ?? 0.8}
                          onChange={(e) =>
                            onUpdateSettings({ alertVolume: parseFloat(e.target.value) })
                          }
                          className="w-full accent-white cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Separate Pomodoro Music & Ambient Shortcuts */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenSoundStudio();
                        }}
                        className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left flex items-center gap-3 transition-colors"
                      >
                        <Music className="w-5 h-5 text-emerald-300 shrink-0" />
                        <div>
                          <p className="text-xs font-bold text-white">Pomodoro Soundtrack &amp; Ticks</p>
                          <p className="text-[10px] text-neutral-400">
                            Spotify, YouTube Lofi &amp; dedicated study audio
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenAmbientMixer();
                        }}
                        className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left flex items-center gap-3 transition-colors"
                      >
                        <CloudRain className="w-5 h-5 text-sky-300 shrink-0" />
                        <div>
                          <p className="text-xs font-bold text-white">Ambient Soundscape Mixer</p>
                          <p className="text-[10px] text-neutral-400">
                            Rain, hearth, vinyl &amp; quiet library layers
                          </p>
                        </div>
                      </button>
                    </div>
                  </>
                )}

                {settingsTab === 'display' && (
                  <>
                    {/* Flocus Cozy View Selector */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
                        Cozy Focus Layout Mode (Shortcut: V)
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {COZY_VIEW_MODES.map((m) => {
                          const selected = viewMode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                soundEngine.playSelect();
                                onUpdateSettings({ viewMode: m.id });
                              }}
                              className={`p-2.5 rounded-2xl border text-left transition-all ${
                                selected
                                  ? 'bg-violet-600/25 border-violet-400 text-white shadow-[0_0_20px_rgba(124,58,237,0.3)]'
                                  : 'bg-white/[0.04] border-white/10 text-neutral-300 hover:border-white/25'
                              }`}
                            >
                              <div className="text-xs font-bold flex items-center gap-1.5">
                                {m.id === 'focus' && <Lightbulb className="w-3.5 h-3.5 text-amber-300" />}
                                {m.id === 'ambient' && <Cloud className="w-3.5 h-3.5 text-sky-300" />}
                                {m.id === 'home' && <Home className="w-3.5 h-3.5 text-violet-300" />}
                                <span>{m.label}</span>
                              </div>
                              <p className="text-[10px] text-neutral-400 mt-1 leading-snug">{m.desc}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Home Greeting & Quote Personalization */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1">
                        <span className="text-[11px] font-medium text-neutral-300 block">
                          Home View Greeting Name
                        </span>
                        <input
                          type="text"
                          value={settings.displayName || ''}
                          onChange={(e) => onUpdateSettings({ displayName: e.target.value })}
                          placeholder="Optional (e.g. Alex)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-violet-400"
                        />
                      </label>

                      <div className="space-y-2 text-xs flex flex-col justify-between">
                        <label className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer">
                          <span className="text-neutral-200 font-medium">24-hour clock in Home view</span>
                          <input
                            type="checkbox"
                            checked={Boolean(settings.clock24h)}
                            onChange={(e) => onUpdateSettings({ clock24h: e.target.checked })}
                            className="accent-white w-4 h-4 rounded"
                          />
                        </label>
                        <label className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer">
                          <span className="text-neutral-200 font-medium">Show inspiring focus quotes</span>
                          <input
                            type="checkbox"
                            checked={settings.showQuotes !== false}
                            onChange={(e) => onUpdateSettings({ showQuotes: e.target.checked })}
                            className="accent-white w-4 h-4 rounded"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      {[
                        { key: 'showPhasePills', label: 'Show mode pills above timer (pomodoro / break)' },
                        { key: 'showProgressBar', label: 'Show hairline progress bar under digits' },
                        { key: 'showSessionDots', label: 'Show sequence progress dots' },
                        { key: 'showStudyIntention', label: 'Show study intention & goal pin line' },
                        { key: 'showDeadlineAnchor', label: 'Show countdown deadline anchor badge' },
                        { key: 'enableWakeLock', label: 'Keep screen awake while timer runs' },
                      ].map((item) => {
                        const val = settings[item.key as keyof PomodoroSettings] !== false;
                        return (
                          <label
                            key={item.key}
                            className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer"
                          >
                            <span className="text-neutral-200 font-medium">{item.label}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) =>
                                onUpdateSettings({ [item.key]: e.target.checked } as Partial<PomodoroSettings>)
                              }
                              className="accent-white w-4 h-4 rounded"
                            />
                          </label>
                        );
                      })}

                      <label className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer">
                        <span className="text-neutral-200 font-medium">
                          Show browser notification when timer finishes
                        </span>
                        <input
                          type="checkbox"
                          checked={Boolean(settings.enableNotifications)}
                          onChange={async (e) => {
                            const next = e.target.checked;
                            if (next && typeof window !== 'undefined' && 'Notification' in window) {
                              if (Notification.permission === 'default') {
                                try {
                                  await Notification.requestPermission();
                                } catch {}
                              }
                            }
                            onUpdateSettings({ enableNotifications: next });
                          }}
                          className="accent-white w-4 h-4 rounded"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenBackgrounds();
                        }}
                        className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left flex items-center gap-3 transition-colors"
                      >
                        <ImageIcon className="w-5 h-5 text-pink-300 shrink-0" />
                        <div>
                          <p className="text-xs font-bold text-white">Pomodoro Wallpaper</p>
                          <p className="text-[10px] text-neutral-400">
                            Seoul Sunrise, Tokyo Sakura, Rainy Paris &amp; uploads
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsSettingsOpen(false);
                          onOpenClockCustomizer();
                        }}
                        className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left flex items-center gap-3 transition-colors"
                      >
                        <Palette className="w-5 h-5 text-amber-300 shrink-0" />
                        <div>
                          <p className="text-xs font-bold text-white">Pomodoro Clock Studio</p>
                          <p className="text-[10px] text-neutral-400">
                            Fonts, surface pills, separators, colors &amp; comfort blur
                          </p>
                        </div>
                      </button>
                    </div>

                    <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 text-[10px] text-neutral-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span><strong className="text-neutral-200">Space</strong> Start/Pause</span>
                      <span><strong className="text-neutral-200">V</strong> Focus / Ambient / Home</span>
                      <span><strong className="text-neutral-200">N</strong> Quick Brain-Dump</span>
                      <span><strong className="text-neutral-200">P</strong> Countdown Mode</span>
                      <span><strong className="text-neutral-200">T</strong> Cycle Theme</span>
                      <span><strong className="text-neutral-200">H</strong> Zen HUD</span>
                    </div>
                  </>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-white/10 bg-black/50 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-6 py-2 rounded-full bg-white hover:bg-neutral-200 text-black font-bold text-xs uppercase tracking-wider transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
