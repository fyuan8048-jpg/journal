import React from 'react';
import { Coffee, Flame, Clock } from 'lucide-react';
import {
  type StudyStats,
  formatMinutesCompact,
  getLocalDateKey,
} from '../utils/countdown';

interface StudyTrackerWidgetProps {
  stats: StudyStats;
  compact?: boolean;
}

/**
 * StudyTrackerWidget — Gentle, guilt-free daily study progress & teacup rhythm tracker.
 */
export const StudyTrackerWidget: React.FC<StudyTrackerWidgetProps> = ({
  stats,
  compact = false,
}) => {
  const todayKey = getLocalDateKey();
  const records = stats?.records || [];
  const todayRecord = records.find((r) => r.dateKey === todayKey);
  const todayMinutes = todayRecord?.focusedMinutes || 0;
  const todaySessions = todayRecord?.completedSessions || 0;

  // Build last 7 local days (oldest -> today)
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = getLocalDateKey(d);
    const rec = records.find((r) => r.dateKey === key);
    const weekday = d.toLocaleDateString(undefined, { weekday: 'narrow' });
    return {
      key,
      weekday,
      minutes: rec?.focusedMinutes || 0,
      sessions: rec?.completedSessions || 0,
      isToday: key === todayKey,
    };
  });

  const displayCups = Math.min(8, todaySessions);

  return (
    <div
      className={`rounded-2xl bg-white/[0.04] border border-white/10 ${
        compact ? 'p-3' : 'p-4'
      } space-y-2.5`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Coffee className="w-3.5 h-3.5 text-amber-300" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100/90">
            Today&apos;s Cozy Focus
          </span>
        </div>

        {(stats?.currentStreakDays || 0) > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-[10px] font-semibold text-amber-200">
            <Flame className="w-3 h-3 text-amber-300" />
            {stats.currentStreakDays}d rhythm
          </span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-lg sm:text-xl font-bold text-white tabular-nums">
            {formatMinutesCompact(todayMinutes)}
          </span>
          <span className="text-[11px] text-neutral-400 flex items-center gap-1">
            <Clock className="w-3 h-3 text-neutral-500" />
            {todaySessions} {todaySessions === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        {/* Visual warm teacup dots */}
        <div className="flex items-center gap-1" title={`${todaySessions} sessions completed today`}>
          {displayCups === 0 ? (
            <span className="text-[10px] text-neutral-500 italic">First cup awaiting</span>
          ) : (
            <>
              {Array.from({ length: displayCups }).map((_, idx) => (
                <span key={idx} className="text-xs leading-none" aria-hidden="true">
                  ☕
                </span>
              ))}
              {todaySessions > 8 && (
                <span className="text-[10px] font-mono text-amber-200/80">
                  +{todaySessions - 8}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Calm 7-day dot rhythm */}
      <div className="flex items-center justify-between pt-1 border-t border-white/5">
        {last7Days.map((day) => {
          const hasFocus = day.minutes > 0;
          const isDeep = day.minutes >= 60;
          return (
            <div key={day.key} className="flex flex-col items-center gap-1">
              <div
                className={`w-2.5 h-2.5 rounded-full transition-all ${
                  isDeep
                    ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.6)]'
                    : hasFocus
                    ? 'bg-amber-400/65'
                    : day.isToday
                    ? 'border border-amber-300/40 bg-white/5'
                    : 'bg-white/10'
                }`}
                title={`${day.key}: ${formatMinutesCompact(day.minutes)} (${day.sessions} sessions)`}
              />
              <span
                className={`text-[9px] font-mono ${
                  day.isToday ? 'text-amber-200 font-bold' : 'text-neutral-500'
                }`}
              >
                {day.weekday}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
