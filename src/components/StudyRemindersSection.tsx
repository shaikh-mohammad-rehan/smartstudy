import { useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import { StudyReminder, StudySessionLog, Weekday } from '../types/campus';

interface StudyRemindersSectionProps {
  reminders: StudyReminder[];
  sessionLogs: StudySessionLog[];
  dueReminders: StudyReminder[];
  motivationalMessage: string | null;
  onDismissMotivation: () => void;
  onAddReminder: (input: {
    subjectCode: string;
    subjectTitle: string;
    days: Weekday[];
    time: string;
    durationMinutes: number;
  }) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onCompleteReminderSession: (reminder: StudyReminder) => void;
  onSnoozeReminder: (id: string, minutes: number) => void;
  onRescheduleReminder: (id: string, newTime: string, newDays?: Weekday[]) => void;
  onMarkMissedSession: (reminder: StudyReminder) => void;
}

const WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const JS_DAY_TO_WEEKDAY: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DURATIONS = [15, 30, 45, 60, 90];

function getNextOccurrenceMs(reminder: StudyReminder, nowMs: number): number {
  if (!reminder.enabled || reminder.days.length === 0) {
    return Number.MAX_SAFE_INTEGER;
  }
  if (reminder.snoozedUntil && reminder.snoozedUntil > nowMs) {
    return reminder.snoozedUntil;
  }

  const [hhStr, mmStr] = reminder.time.split(':');
  const hh = Number(hhStr) || 0;
  const mm = Number(mmStr) || 0;
  const base = new Date(nowMs);

  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(base);
    candidate.setDate(base.getDate() + offset);
    candidate.setHours(hh, mm, 0, 0);
    const dayLabel = JS_DAY_TO_WEEKDAY[candidate.getDay()];
    if (reminder.days.includes(dayLabel) && candidate.getTime() >= nowMs - 60_000) {
      return candidate.getTime();
    }
  }
  return Number.MAX_SAFE_INTEGER;
}

function formatNextSessionLabel(reminder: StudyReminder): string {
  const now = Date.now();
  if (!reminder.enabled) return 'Paused';
  if (reminder.snoozedUntil && reminder.snoozedUntil > now) {
    const d = new Date(reminder.snoozedUntil);
    return `Snoozed until ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }

  const nextMs = getNextOccurrenceMs(reminder, now);
  if (nextMs === Number.MAX_SAFE_INTEGER) return 'No active days';
  const nextDate = new Date(nextMs);
  const todayStr = new Date(now).toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const timeFormatted = nextDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (nextDate.toDateString() === todayStr) {
    return `Today at ${timeFormatted}`;
  }
  if (nextDate.toDateString() === tomorrow.toDateString()) {
    return `Tomorrow at ${timeFormatted}`;
  }
  return `${JS_DAY_TO_WEEKDAY[nextDate.getDay()]} at ${timeFormatted}`;
}

export function StudyRemindersSection({
  reminders,
  sessionLogs,
  dueReminders,
  motivationalMessage,
  onDismissMotivation,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onCompleteReminderSession,
  onSnoozeReminder,
  onRescheduleReminder,
  onMarkMissedSession,
}: StudyRemindersSectionProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedCode, setSelectedCode] = useState(VTU_CSE_AIML_SUBJECTS[0].code);
  const [selectedDays, setSelectedDays] = useState<Weekday[]>(['Mon', 'Wed', 'Fri']);
  const [time, setTime] = useState('19:00');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState('19:00');
  const [notificationPermission, setNotificationPermission] = useState<string>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return window.Notification.permission;
    }
    return 'unsupported';
  });

  const totalCompleted = useMemo(
    () =>
      sessionLogs.filter((l) => l.status === 'completed').length ||
      reminders.reduce((sum, r) => sum + r.completedCount, 0),
    [reminders, sessionLogs],
  );

  const totalMissed = useMemo(
    () =>
      sessionLogs.filter((l) => l.status === 'missed').length ||
      reminders.reduce((sum, r) => sum + r.missedCount, 0),
    [reminders, sessionLogs],
  );

  const sortedReminders = useMemo(() => {
    const now = Date.now();
    return [...reminders].sort(
      (a, b) => getNextOccurrenceMs(a, now) - getNextOccurrenceMs(b, now),
    );
  }, [reminders]);

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      // Ignore permission rejection
    }
  };

  const toggleDay = (day: Weekday) => {
    setSelectedDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day],
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const subject =
      VTU_CSE_AIML_SUBJECTS.find((s) => s.code === selectedCode) ??
      VTU_CSE_AIML_SUBJECTS[0];
    onAddReminder({
      subjectCode: subject.code,
      subjectTitle: subject.title,
      days: selectedDays,
      time,
      durationMinutes,
    });
    setShowAddForm(false);
  };

  const startReschedule = (r: StudyReminder) => {
    setEditingId(r.id);
    setEditTime(r.time);
  };

  const saveReschedule = (id: string) => {
    if (editTime) {
      onRescheduleReminder(id, editTime);
    }
    setEditingId(null);
  };

  return (
    <section
      id="smart-study-reminders"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#121824]"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <AlarmClock className="h-5 w-5 text-sky-500" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Smart Study Reminders
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Schedule preferred study days and times, log completed or missed sessions, and snooze without duplicate alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 mr-1">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {totalCompleted} completed
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-600 dark:text-amber-400">
              <XCircle className="h-3.5 w-3.5" />
              {totalMissed} missed
            </span>
          </div>

          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5 text-sky-500" />
              <span>Enable Browser Alerts</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            {showAddForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Add Reminder</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Motivational Completion Message */}
      {motivationalMessage && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-800 dark:text-emerald-200">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide">
                Session Logged
              </div>
              <p className="mt-0.5 text-xs leading-relaxed">
                {motivationalMessage}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissMotivation}
            aria-label="Dismiss motivational message"
            className="rounded p-1 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active Due Reminder Alerts */}
      {dueReminders.length > 0 && (
        <div className="mt-4 space-y-2.5">
          {dueReminders.map((rem) => (
            <div
              key={rem.id}
              className="flex flex-col gap-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
                <div>
                  <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                    Study Reminder Due · {rem.subjectCode}
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-white">
                    Time to study {rem.subjectTitle}! Even {rem.durationMinutes} minutes today can make a difference.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onCompleteReminderSession(rem)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Complete Session</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSnoozeReminder(rem.id, 15)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Snooze 15m
                </button>
                <button
                  type="button"
                  onClick={() => onSnoozeReminder(rem.id, 60)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Snooze 1h
                </button>
                <button
                  type="button"
                  onClick={() => onMarkMissedSession(rem)}
                  className="rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/10 dark:text-amber-300 whitespace-nowrap shrink-0"
                >
                  Mark Missed
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Study Reminder Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                VTU Subject
              </label>
              <select
                value={selectedCode}
                onChange={(e) => setSelectedCode(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#121824] dark:text-slate-100"
              >
                {VTU_CSE_AIML_SUBJECTS.map((sub) => (
                  <option key={sub.code} value={sub.code}>
                    {sub.code} · {sub.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reminder Time
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#121824] dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Session Duration
              </label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#121824] dark:text-slate-100"
              >
                {DURATIONS.map((mins) => (
                  <option key={mins} value={mins}>
                    {mins} minutes
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Preferred Study Days
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-sky-500 bg-sky-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-300'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0 self-end"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save Study Schedule</span>
            </button>
          </div>
        </form>
      )}

      {/* Upcoming Sessions & Recent History Split */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Upcoming Study Sessions</span>
            <span className="font-mono tabular-nums">{reminders.length} scheduled</span>
          </div>

          {sortedReminders.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No study reminders scheduled yet. Click &ldquo;Add Reminder&rdquo; above to pick a VTU subject, preferred days, and reminder time.
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedReminders.map((rem) => {
                const isEditing = editingId === rem.id;
                return (
                  <div
                    key={rem.id}
                    className={`flex flex-col gap-3 rounded-lg border p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      rem.enabled
                        ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0B0F17]'
                        : 'border-slate-200/60 bg-slate-50/30 opacity-70 dark:border-slate-800/60 dark:bg-[#0B0F17]/50'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                          {rem.subjectCode}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {rem.subjectTitle}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                          <CalendarClock className="h-3.5 w-3.5 text-sky-500" />
                          {formatNextSessionLabel(rem)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{rem.days.join(', ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{rem.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {rem.completedCount} done / {rem.missedCount} missed
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="time"
                            value={editTime}
                            onChange={(e) => setEditTime(e.target.value)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => saveReschedule(rem.id)}
                            className="rounded bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onCompleteReminderSession(rem)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-emerald-500 whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Done</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSnoozeReminder(rem.id, 15)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            Snooze
                          </button>
                          <button
                            type="button"
                            onClick={() => startReschedule(rem)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkMissedSession(rem)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/10 dark:border-slate-700 dark:bg-[#121824] dark:text-amber-400 whitespace-nowrap"
                          >
                            Missed
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleReminder(rem.id)}
                            aria-label={rem.enabled ? 'Pause reminder' : 'Enable reminder'}
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:text-slate-900 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-400 dark:hover:text-white"
                          >
                            {rem.enabled ? (
                              <Bell className="h-3.5 w-3.5 text-sky-500" />
                            ) : (
                              <BellOff className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteReminder(rem.id)}
                            aria-label="Delete reminder"
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:text-red-500 dark:border-slate-700 dark:bg-[#121824]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Study Session Log */}
        <div className="space-y-3 lg:col-span-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Session History</span>
            <span className="font-mono tabular-nums">{sessionLogs.length} logged</span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B0F17]">
            {sessionLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <Clock className="h-5 w-5 text-slate-400" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Completed or missed sessions will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {sessionLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {log.status === 'completed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      )}
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {log.subjectCode}
                      </span>
                      <span className="truncate text-slate-500 dark:text-slate-400">
                        {log.status === 'completed'
                          ? `${log.durationMinutes}m completed`
                          : 'Marked missed'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {new Date(log.timestamp).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
