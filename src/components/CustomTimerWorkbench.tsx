import { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Timer as TimerIcon,
  X,
} from 'lucide-react';

export type CustomTimerStatus = 'idle' | 'running' | 'paused' | 'completed';

interface CustomTimerWorkbenchProps {
  hours: number;
  minutes: number;
  seconds: number;
  remainingMs: number;
  totalConfiguredMs: number;
  status: CustomTimerStatus;
  completedAlertVisible: boolean;
  onChangeDuration: (hours: number, minutes: number, seconds: number) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onDismissCompletedAlert: () => void;
}

export function formatCountdownHhMmSs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [
    String(hrs).padStart(2, '0'),
    String(mins).padStart(2, '0'),
    String(secs).padStart(2, '0'),
  ].join(':');
}

function clampInt(raw: string, min: number, max: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(min, Math.min(max, parsed));
}

export function CustomTimerWorkbench({
  hours,
  minutes,
  seconds,
  remainingMs,
  totalConfiguredMs,
  status,
  completedAlertVisible,
  onChangeDuration,
  onStart,
  onPause,
  onResume,
  onReset,
  onDismissCompletedAlert,
}: CustomTimerWorkbenchProps) {
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return window.Notification.permission;
    }
    return 'unsupported';
  });

  const canEditDuration = status === 'idle';
  const hasDuration = hours * 3600 + minutes * 60 + seconds > 0;
  const displayTime = formatCountdownHhMmSs(
    status === 'idle' ? totalConfiguredMs : remainingMs,
  );

  const progressPercent =
    totalConfiguredMs > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((totalConfiguredMs -
                (status === 'idle' ? totalConfiguredMs : remainingMs)) /
                totalConfiguredMs) *
                100,
            ),
          ),
        )
      : 0;

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission dialog cancellation
    }
  };

  const statusMeta = (() => {
    switch (status) {
      case 'running':
        return {
          label: 'Running',
          textClass: 'text-sky-600 dark:text-sky-400',
          barClass: 'bg-sky-500',
          Icon: TimerIcon,
        };
      case 'paused':
        return {
          label: 'Paused',
          textClass: 'text-amber-600 dark:text-amber-400',
          barClass: 'bg-amber-500',
          Icon: Pause,
        };
      case 'completed':
        return {
          label: "Time's Up",
          textClass: 'text-emerald-600 dark:text-emerald-400',
          barClass: 'bg-emerald-500',
          Icon: CheckCircle2,
        };
      default:
        return {
          label: 'Ready',
          textClass: 'text-slate-600 dark:text-slate-400',
          barClass: 'bg-slate-400 dark:bg-slate-600',
          Icon: TimerIcon,
        };
    }
  })();

  const StatusIcon = statusMeta.Icon;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#121824]">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <TimerIcon className="h-5 w-5 text-sky-500" />
              <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
                Custom Timer
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Set hours, minutes, and seconds for an accurate countdown that stays on time even in background tabs.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            {notifPermission === 'default' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Bell className="h-3.5 w-3.5 text-sky-500" />
                <span>Enable Desktop Alert</span>
              </button>
            )}
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${statusMeta.textClass}`}
            >
              <StatusIcon className="h-4 w-4" />
              <span>{statusMeta.label}</span>
            </span>
          </div>
        </div>

        {/* Zero Completion Notification Banner */}
        {completedAlertVisible && (
          <div
            role="alert"
            className="mt-5 flex items-start justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <div className="flex items-start gap-3">
              <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
              <div>
                <div className="font-semibold">Countdown Complete</div>
                <p className="mt-0.5 text-xs leading-relaxed">
                  Your custom timer has reached 00:00:00. Click Reset to set a new duration or start again.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissCompletedAlert}
              aria-label="Dismiss timer notification"
              className="rounded p-1 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Large HH:MM:SS Countdown Display */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center sm:px-8 sm:py-10 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Remaining Time (HH:MM:SS)
          </div>
          <div
            aria-live="polite"
            className={`mt-2 font-mono text-5xl font-bold tracking-tight tabular-nums sm:text-7xl ${
              status === 'completed'
                ? 'text-emerald-600 dark:text-emerald-400'
                : status === 'running'
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {displayTime}
          </div>

          <div className="mx-auto mt-6 max-w-md space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-200 ${statusMeta.barClass}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Duration Inputs (Hours, Minutes, Seconds) */}
        <div className="mt-6 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Set Timer Duration
            </span>
            {!canEditDuration && (
              <span>Reset timer to change duration</span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Hours
              </span>
              <input
                type="number"
                min={0}
                max={99}
                inputMode="numeric"
                disabled={!canEditDuration}
                value={hours}
                onChange={(e) =>
                  onChangeDuration(
                    clampInt(e.target.value, 0, 99),
                    minutes,
                    seconds,
                  )
                }
                aria-label="Hours"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-center font-mono text-lg font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Minutes
              </span>
              <input
                type="number"
                min={0}
                max={59}
                inputMode="numeric"
                disabled={!canEditDuration}
                value={minutes}
                onChange={(e) =>
                  onChangeDuration(
                    hours,
                    clampInt(e.target.value, 0, 59),
                    seconds,
                  )
                }
                aria-label="Minutes"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-center font-mono text-lg font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Seconds
              </span>
              <input
                type="number"
                min={0}
                max={59}
                inputMode="numeric"
                disabled={!canEditDuration}
                value={seconds}
                onChange={(e) =>
                  onChangeDuration(
                    hours,
                    minutes,
                    clampInt(e.target.value, 0, 59),
                  )
                }
                aria-label="Seconds"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-center font-mono text-lg font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        {/* Timer Controls: Start, Pause, Resume, Reset */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            type="button"
            onClick={onStart}
            disabled={
              !hasDuration || status === 'running' || status === 'paused'
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            <Play className="h-4 w-4" />
            <span>Start</span>
          </button>

          <button
            type="button"
            onClick={onPause}
            disabled={status !== 'running'}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Pause className="h-4 w-4" />
            <span>Pause</span>
          </button>

          <button
            type="button"
            onClick={onResume}
            disabled={status !== 'paused'}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            <Play className="h-4 w-4" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={status === 'idle' && !completedAlertVisible}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset</span>
          </button>
        </div>
      </section>
    </div>
  );
}
