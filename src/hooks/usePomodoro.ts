import { useState, useEffect, useRef, useCallback } from 'react';
import {
  type AppMode,
  type PomodoroPhase,
  type PomodoroPresetId,
  type PomodoroSettings,
  POMODORO_PRESETS,
  padZero,
} from '../utils/countdown';
import { soundEngine } from '../audio/soundEngine';

const DEFAULT_DOCUMENT_TITLE = 'Journal — Avengers: Doomsday & Temporal Countdown';

export interface CompletedFocusSessionInfo {
  id: string;
  focusedMinutes: number;
  phaseLabel: string;
  completedAt: number;
}

interface UsePomodoroOptions {
  appMode: AppMode;
  settings: PomodoroSettings;
  onUpdateSettings: (partial: Partial<PomodoroSettings>) => void;
  onRecordStudySession: (minutes: number, incrementSessionCount?: boolean) => void;
  onPhaseToast?: (message: string) => void;
}

export function usePomodoro({
  appMode,
  settings,
  onUpdateSettings,
  onRecordStudySession,
  onPhaseToast,
}: UsePomodoroOptions) {
  const [phase, setPhase] = useState<PomodoroPhase>(
    settings.presetId === 'flowtime' ? 'flow' : 'focus'
  );
  const [isRunning, setIsRunning] = useState<boolean>(false);
  // Null when untouched at start of phase so live duration changes reflect immediately
  const [pausedRemainingSeconds, setPausedRemainingSeconds] = useState<number | null>(null);
  const [extendedSeconds, setExtendedSeconds] = useState<number>(0);
  const [elapsedFlowSeconds, setElapsedFlowSeconds] = useState<number>(0);
  const [completedCycleCount, setCompletedCycleCount] = useState<number>(0);
  const [lastCompletedSession, setLastCompletedSession] =
    useState<CompletedFocusSessionInfo | null>(null);

  const endTimestampRef = useRef<number | null>(null);
  const flowStartedAtRef = useRef<number | null>(null);
  const flowAccumulatedMsRef = useRef<number>(0);
  const lastTickSecondRef = useRef<number>(-1);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const phaseCompleteLockRef = useRef<boolean>(false);

  const getDurationForPhase = useCallback(
    (targetPhase: PomodoroPhase, cfg: PomodoroSettings = settings): number => {
      switch (targetPhase) {
        case 'short_break':
          return Math.max(60, Math.round((cfg.shortBreakMinutes || 5) * 60));
        case 'long_break':
          return Math.max(60, Math.round((cfg.longBreakMinutes || 15) * 60));
        case 'focus':
        default:
          return Math.max(60, Math.round((cfg.focusMinutes || 25) * 60));
      }
    },
    [settings]
  );

  const basePhaseDuration = getDurationForPhase(phase);
  const phaseTotalSeconds = Math.max(60, basePhaseDuration + extendedSeconds);
  const remainingSeconds =
    pausedRemainingSeconds !== null ? pausedRemainingSeconds : phaseTotalSeconds;
  const remainingSecondsRef = useRef<number>(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;

  const sendDesktopNotification = useCallback(
    (title: string, body: string) => {
      if (!settings.enableNotifications || typeof window === 'undefined' || !('Notification' in window)) {
        return;
      }
      if (Notification.permission === 'granted' && document.hidden) {
        try {
          new Notification(title, { body, silent: true });
        } catch {}
      }
    },
    [settings.enableNotifications]
  );

  const handlePhaseFinished = useCallback(
    (finishedPhase: PomodoroPhase) => {
      if (phaseCompleteLockRef.current) return;
      phaseCompleteLockRef.current = true;

      if (finishedPhase === 'focus') {
        const focusedMins = Math.max(1, Math.round(phaseTotalSeconds / 60));
        if (settings.playAlertOnFinish !== false) {
          soundEngine.playPomodoroAlert(settings.alertSound || 'bowl', settings.alertVolume ?? 0.8);
        }
        onRecordStudySession(focusedMins, true);
        setLastCompletedSession({
          id: `study_${Date.now()}`,
          focusedMinutes: focusedMins,
          phaseLabel: POMODORO_PRESETS[settings.presetId]?.label || 'Cozy Focus',
          completedAt: Date.now(),
        });

        const nextCycle = completedCycleCount + 1;
        const cycleMax = Math.max(1, settings.sessionsBeforeLongBreak || 4);
        const hitsLongBreak = nextCycle >= cycleMax;
        const nextPhase: PomodoroPhase = settings.useSequence === false
          ? 'focus'
          : hitsLongBreak
          ? 'long_break'
          : 'short_break';
        const nextDuration = getDurationForPhase(nextPhase);

        setCompletedCycleCount(hitsLongBreak ? cycleMax : nextCycle);
        setPhase(nextPhase);
        setExtendedSeconds(0);
        setPausedRemainingSeconds(null);

        if (settings.autoStartBreaks && nextPhase !== 'focus') {
          endTimestampRef.current = Date.now() + nextDuration * 1000;
          setIsRunning(true);
        } else {
          endTimestampRef.current = null;
          setIsRunning(false);
        }

        const msg =
          nextPhase === 'focus'
            ? `☕ ${focusedMins}m focus complete`
            : hitsLongBreak
            ? `🌙 ${focusedMins}m focus complete — time for a cozy long break`
            : `🌿 ${focusedMins}m focus complete — take a gentle breather`;
        onPhaseToast?.(msg);
        sendDesktopNotification('Cozy Focus Complete', msg);
      } else {
        if (settings.playAlertOnFinish !== false) {
          soundEngine.playPomodoroAlert(settings.alertSound || 'bowl', settings.alertVolume ?? 0.8);
        }
        const nextPhase: PomodoroPhase = settings.useSequence === false ? finishedPhase : 'focus';
        const nextDuration = getDurationForPhase(nextPhase);
        if (finishedPhase === 'long_break') {
          setCompletedCycleCount(0);
        }
        setPhase(nextPhase);
        setExtendedSeconds(0);
        setPausedRemainingSeconds(null);

        if (settings.autoStartFocus && nextPhase === 'focus') {
          endTimestampRef.current = Date.now() + nextDuration * 1000;
          setIsRunning(true);
        } else {
          endTimestampRef.current = null;
          setIsRunning(false);
        }

        const msg = '☕ Break finished — ready when you are';
        onPhaseToast?.(msg);
        sendDesktopNotification('Break Complete', msg);
      }

      window.setTimeout(() => {
        phaseCompleteLockRef.current = false;
      }, 400);
    },
    [
      completedCycleCount,
      getDurationForPhase,
      onPhaseToast,
      onRecordStudySession,
      phaseTotalSeconds,
      sendDesktopNotification,
      settings.autoStartBreaks,
      settings.autoStartFocus,
      settings.presetId,
      settings.sessionsBeforeLongBreak,
      settings.useSequence,
      settings.playAlertOnFinish,
      settings.alertSound,
      settings.alertVolume,
    ]
  );

  // Core drift-free tick loop (does not recreate interval on every second)
  useEffect(() => {
    if (!isRunning) return;

    if (phase === 'flow') {
      if (!flowStartedAtRef.current) {
        flowStartedAtRef.current = Date.now();
      }
      const interval = window.setInterval(() => {
        const startedAt = flowStartedAtRef.current ?? Date.now();
        const totalMs = flowAccumulatedMsRef.current + (Date.now() - startedAt);
        const sec = Math.floor(totalMs / 1000);
        setElapsedFlowSeconds(sec);

        if (appMode === 'pomodoro' && sec !== lastTickSecondRef.current) {
          lastTickSecondRef.current = sec;
          soundEngine.playTick();
        }
      }, 250);

      return () => window.clearInterval(interval);
    }

    if (!endTimestampRef.current) {
      endTimestampRef.current = Date.now() + remainingSecondsRef.current * 1000;
    }

    const interval = window.setInterval(() => {
      const target = endTimestampRef.current;
      if (!target) return;
      const diffMs = target - Date.now();
      const nextSec = Math.max(0, Math.ceil(diffMs / 1000));

      setPausedRemainingSeconds(nextSec);

      if (appMode === 'pomodoro' && phase === 'focus' && nextSec !== lastTickSecondRef.current && nextSec > 0) {
        lastTickSecondRef.current = nextSec;
        soundEngine.playTick();
      }

      if (diffMs <= 0) {
        endTimestampRef.current = null;
        handlePhaseFinished(phase);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [isRunning, phase, appMode, handlePhaseFinished]);

  // Live Browser Tab Title Sync
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (appMode !== 'pomodoro') {
      document.title = DEFAULT_DOCUMENT_TITLE;
      return;
    }

    const isFlow = phase === 'flow';
    const hasStarted = isRunning || (isFlow ? elapsedFlowSeconds > 0 : pausedRemainingSeconds !== null);
    if (!hasStarted) {
      document.title = 'Cozy Focus — Journal';
      return;
    }

    const displaySec = isFlow ? elapsedFlowSeconds : remainingSeconds;
    const mins = Math.floor(displaySec / 60);
    const secs = displaySec % 60;
    const label =
      phase === 'focus'
        ? 'Focus'
        : phase === 'flow'
        ? 'Flow'
        : phase === 'long_break'
        ? 'Long Break'
        : 'Break';

    document.title = `${padZero(mins)}:${padZero(secs)} · ${label} — Journal`;
  }, [appMode, phase, isRunning, remainingSeconds, pausedRemainingSeconds, elapsedFlowSeconds]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.title = DEFAULT_DOCUMENT_TITLE;
      }
    };
  }, []);

  // Screen Wake Lock while actively focusing
  useEffect(() => {
    const shouldHoldLock =
      appMode === 'pomodoro' && isRunning && settings.enableWakeLock && 'wakeLock' in navigator;

    const releaseLock = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {}
        wakeLockRef.current = null;
      }
    };

    const requestLock = async () => {
      if (!shouldHoldLock || document.hidden) return;
      try {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } catch {}
    };

    if (shouldHoldLock) {
      void requestLock();
    } else {
      void releaseLock();
    }

    const handleVisibility = () => {
      if (!document.hidden && shouldHoldLock && !wakeLockRef.current) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseLock();
    };
  }, [appMode, isRunning, settings.enableWakeLock]);

  const start = useCallback(() => {
    soundEngine.init();
    if (phase === 'flow') {
      flowStartedAtRef.current = Date.now();
    } else {
      const startSec = pausedRemainingSeconds !== null ? pausedRemainingSeconds : phaseTotalSeconds;
      endTimestampRef.current = Date.now() + startSec * 1000;
      setPausedRemainingSeconds(startSec);
    }
    lastTickSecondRef.current = -1;
    setIsRunning(true);
    soundEngine.playUiClick();
  }, [phase, pausedRemainingSeconds, phaseTotalSeconds]);

  const pause = useCallback(() => {
    if (phase === 'flow' && flowStartedAtRef.current) {
      flowAccumulatedMsRef.current += Date.now() - flowStartedAtRef.current;
      flowStartedAtRef.current = null;
    } else if (endTimestampRef.current) {
      const left = Math.max(0, Math.ceil((endTimestampRef.current - Date.now()) / 1000));
      setPausedRemainingSeconds(left);
      endTimestampRef.current = null;
    }
    setIsRunning(false);
    soundEngine.playUiClick();
  }, [phase]);

  const toggleRun = useCallback(() => {
    if (isRunning) pause();
    else start();
  }, [isRunning, pause, start]);

  const reset = useCallback(() => {
    endTimestampRef.current = null;
    flowStartedAtRef.current = null;
    flowAccumulatedMsRef.current = 0;
    setIsRunning(false);
    setExtendedSeconds(0);
    setPausedRemainingSeconds(null);
    if (phase === 'flow') {
      setElapsedFlowSeconds(0);
    }
    soundEngine.playUiClick();
  }, [phase]);

  const extendMinutes = useCallback(
    (deltaMin: number) => {
      if (phase === 'flow') return;
      const deltaSec = Math.round(deltaMin * 60);
      setExtendedSeconds(prev => prev + deltaSec);
      const currentLeft = pausedRemainingSeconds !== null ? pausedRemainingSeconds : phaseTotalSeconds;
      const next = Math.max(60, currentLeft + deltaSec);
      if (isRunning) {
        endTimestampRef.current = Date.now() + next * 1000;
      }
      if (pausedRemainingSeconds !== null || isRunning) {
        setPausedRemainingSeconds(next);
      }
      soundEngine.playSelect();
      onPhaseToast?.(`+${deltaMin}m added to current session`);
    },
    [phase, pausedRemainingSeconds, phaseTotalSeconds, isRunning, onPhaseToast]
  );

  const switchPhase = useCallback((nextPhase: PomodoroPhase) => {
    endTimestampRef.current = null;
    flowStartedAtRef.current = null;
    flowAccumulatedMsRef.current = 0;
    setIsRunning(false);
    setPhase(nextPhase);
    setExtendedSeconds(0);
    setPausedRemainingSeconds(null);
    if (nextPhase === 'flow') {
      setElapsedFlowSeconds(0);
    }
    soundEngine.playUiClick();
  }, []);

  const skipPhase = useCallback(() => {
    endTimestampRef.current = null;
    setIsRunning(false);
    setExtendedSeconds(0);
    setPausedRemainingSeconds(null);
    if (phase === 'focus') {
      const nextCycle = completedCycleCount + 1;
      const isLong = nextCycle >= Math.max(1, settings.sessionsBeforeLongBreak || 4);
      setPhase(isLong ? 'long_break' : 'short_break');
    } else {
      if (phase === 'long_break') setCompletedCycleCount(0);
      setPhase('focus');
    }
    soundEngine.playUiClick();
  }, [phase, completedCycleCount, settings.sessionsBeforeLongBreak]);

  const finishFlowSession = useCallback(() => {
    if (phase !== 'flow') return;
    const totalMs =
      flowAccumulatedMsRef.current + (flowStartedAtRef.current ? Date.now() - flowStartedAtRef.current : 0);
    const totalSecs = Math.floor(totalMs / 1000);
    const mins = Math.max(1, Math.round(totalSecs / 60));

    endTimestampRef.current = null;
    flowStartedAtRef.current = null;
    flowAccumulatedMsRef.current = 0;
    setIsRunning(false);
    setElapsedFlowSeconds(0);

    if (totalSecs >= 5) {
      if (settings.playAlertOnFinish !== false) {
        soundEngine.playPomodoroAlert(settings.alertSound || 'bowl', settings.alertVolume ?? 0.8);
      }
      onRecordStudySession(mins, true);
      setLastCompletedSession({
        id: `flow_${Date.now()}`,
        focusedMinutes: mins,
        phaseLabel: 'Open Flow',
        completedAt: Date.now(),
      });
      onPhaseToast?.(`✨ Open Flow complete — ${mins}m recorded`);
    } else {
      soundEngine.playUiClick();
    }
  }, [
    phase,
    onRecordStudySession,
    onPhaseToast,
    settings.playAlertOnFinish,
    settings.alertSound,
    settings.alertVolume,
  ]);

  const selectPreset = useCallback(
    (presetId: PomodoroPresetId) => {
      const info = POMODORO_PRESETS[presetId];
      endTimestampRef.current = null;
      flowStartedAtRef.current = null;
      flowAccumulatedMsRef.current = 0;
      setIsRunning(false);
      setExtendedSeconds(0);
      setPausedRemainingSeconds(null);

      if (info.isFlow) {
        onUpdateSettings({ presetId });
        setPhase('flow');
        setElapsedFlowSeconds(0);
      } else if (presetId === 'custom') {
        onUpdateSettings({ presetId });
        setPhase('focus');
      } else {
        onUpdateSettings({
          presetId,
          focusMinutes: info.focusMinutes,
          shortBreakMinutes: info.shortBreakMinutes,
          longBreakMinutes: info.longBreakMinutes,
        });
        setPhase('focus');
      }
      soundEngine.playSelect();
    },
    [onUpdateSettings]
  );

  const dismissLastCompleted = useCallback(() => {
    setLastCompletedSession(null);
  }, []);

  const progress =
    phase === 'flow'
      ? (elapsedFlowSeconds % 60) / 60
      : phaseTotalSeconds > 0
      ? Math.max(0, Math.min(1, (phaseTotalSeconds - remainingSeconds) / phaseTotalSeconds))
      : 0;

  return {
    phase,
    isRunning,
    remainingSeconds,
    phaseTotalSeconds,
    elapsedFlowSeconds,
    progress,
    completedCycleCount,
    lastCompletedSession,
    start,
    pause,
    toggleRun,
    reset,
    extendMinutes,
    switchPhase,
    skipPhase,
    finishFlowSession,
    selectPreset,
    dismissLastCompleted,
  };
}
