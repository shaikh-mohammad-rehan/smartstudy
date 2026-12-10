import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Bookmark,
  GraduationCap,
  HelpCircle,
  Home,
  Menu,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { ChatWorkspace } from './components/ChatWorkspace';
import {
  CustomTimerStatus,
  CustomTimerWorkbench,
} from './components/CustomTimerWorkbench';
import { HomeDashboard } from './components/HomeDashboard';
import { LibraryPanel } from './components/LibraryPanel';
import { QuizWorkbench } from './components/QuizWorkbench';
import { StudyToolsWorkbench } from './components/StudyToolsWorkbench';
import { fetchHealthStatus } from './lib/aiClient';
import { resolveSubjectCodeFromText } from './lib/predictor';
import {
  addBookmarkEntry,
  addStudyGoalEntry,
  appendSessionLog,
  applyThemeClass,
  clearAllLocalData,
  createReminderEntry,
  loadLocalState,
  pushRecentMaterial,
  recordSubjectQuestionPractice,
  recordSubjectQuizScore,
  recordSubjectRevision,
  recordSubjectStudySession,
  saveLocalState,
} from './lib/storage';
import {
  AnswerFormat,
  ApiHealthStatus,
  CampusLocalState,
  CampusView,
  ChatMessage,
  RecentMaterial,
  StudyReminder,
  StudyToolMode,
  Weekday,
} from './types/campus';

const JS_DAY_TO_WEEKDAY: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getTodayDateSlotKey(date: Date, timeStr: string): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}_${timeStr}`;
}

function isReminderCurrentlyDue(reminder: StudyReminder, nowMs: number): boolean {
  if (!reminder.enabled) return false;
  if (reminder.snoozedUntil && reminder.snoozedUntil > nowMs) return false;
  if (reminder.snoozedUntil && reminder.snoozedUntil <= nowMs) return true;

  const now = new Date(nowMs);
  const todayLabel = JS_DAY_TO_WEEKDAY[now.getDay()];
  if (!reminder.days.includes(todayLabel)) return false;

  const [hhStr, mmStr] = reminder.time.split(':');
  const scheduled = new Date(now);
  scheduled.setHours(Number(hhStr) || 0, Number(mmStr) || 0, 0, 0);

  const diffMs = nowMs - scheduled.getTime();
  // Due within a 60-minute window after scheduled time unless already dismissed/handled for this slot
  const slotKey = getTodayDateSlotKey(now, reminder.time);
  return diffMs >= 0 && diffMs <= 60 * 60 * 1000 && reminder.lastTriggeredKey !== slotKey;
}

const NAV_ITEMS: Array<{
  id: CampusView;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'dashboard', label: 'Home Dashboard', icon: Home },
  { id: 'chat', label: 'Academic Chat', icon: MessageSquare },
  { id: 'tools', label: 'AI Study Tools', icon: Sparkles },
  { id: 'quiz', label: 'MCQ Quiz', icon: HelpCircle },
  { id: 'timer', label: 'TIMER', icon: Timer },
  { id: 'library', label: 'Saved Library', icon: Bookmark },
];

const VIEW_TITLES: Record<CampusView, string> = {
  dashboard: 'Home Dashboard',
  chat: 'Academic Chatbot',
  tools: 'Campus AI Study Tools',
  quiz: 'MCQ Quiz Generator',
  timer: 'Custom Timer',
  library: 'Saved Library & Storage',
};

function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(659.25, now, 0.22);
    playTone(880, now + 0.24, 0.35);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore audio context restrictions
  }
}

export default function App() {
  const [localState, setLocalState] = useState<CampusLocalState>(() => {
    const loaded = loadLocalState();
    applyThemeClass(loaded.theme);
    return loaded;
  });

  const [activeView, setActiveView] = useState<CampusView>('dashboard');
  const [activeTool, setActiveTool] = useState<StudyToolMode>('explain-zero');
  const [toolPrefillPrompt, setToolPrefillPrompt] = useState<string | undefined>(
    undefined,
  );
  const [toolPrefillSubject, setToolPrefillSubject] = useState<
    string | undefined
  >(undefined);
  const [toolPrefillFormat, setToolPrefillFormat] = useState<
    AnswerFormat | undefined
  >(undefined);
  const [quizTopicPrefill, setQuizTopicPrefill] = useState<string | undefined>(
    undefined,
  );
  const [quizSubjectPrefill, setQuizSubjectPrefill] = useState<
    string | undefined
  >(undefined);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showEraseModal, setShowEraseModal] = useState(false);
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [dueReminders, setDueReminders] = useState<StudyReminder[]>([]);
  const [motivationalMessage, setMotivationalMessage] = useState<string | null>(null);

  // Custom Timer state (anchored to wall-clock Date.now() for background tab accuracy)
  const [timerHours, setTimerHours] = useState(0);
  const [timerMinutes, setTimerMinutes] = useState(15);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerStatus, setTimerStatus] = useState<CustomTimerStatus>('idle');
  const [timerRemainingMs, setTimerRemainingMs] = useState(15 * 60 * 1000);
  const [timerAlertVisible, setTimerAlertVisible] = useState(false);
  const timerEndMsRef = useRef<number | null>(null);

  const totalConfiguredMs =
    (timerHours * 3600 + timerMinutes * 60 + timerSeconds) * 1000;

  useEffect(() => {
    if (timerStatus !== 'running' || timerEndMsRef.current === null) {
      return;
    }

    const syncRemaining = () => {
      if (timerEndMsRef.current === null) return;
      const left = Math.max(0, timerEndMsRef.current - Date.now());
      setTimerRemainingMs(left);

      if (left <= 0) {
        timerEndMsRef.current = null;
        setTimerStatus('completed');
        setTimerAlertVisible(true);
        playTimerChime();

        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          try {
            new window.Notification('CAMPUSNEX · Timer Complete', {
              body: 'Your custom countdown timer has reached 00:00:00.',
            });
          } catch {
            // Ignore browser notification errors
          }
        }
      }
    };

    syncRemaining();
    const intervalId = window.setInterval(syncRemaining, 200);
    const handleVisibilityOrFocus = () => syncRemaining();
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [timerStatus]);

  useEffect(() => {
    applyThemeClass(localState.theme);
    saveLocalState(localState);
  }, [localState]);

  // Smart reminder scheduler: checks every 30s without firing duplicate notifications per time slot
  useEffect(() => {
    const evaluateDue = () => {
      const nowMs = Date.now();
      const nowDate = new Date(nowMs);
      const newlyDue: StudyReminder[] = [];
      const newlyNotifiedIds = new Map<string, string>();

      for (const rem of localState.reminders) {
        if (!isReminderCurrentlyDue(rem, nowMs)) continue;
        newlyDue.push(rem);
        const slotKey = getTodayDateSlotKey(nowDate, rem.time);
        if (rem.lastTriggeredKey !== slotKey) {
          newlyNotifiedIds.set(rem.id, slotKey);
        }
      }

      setDueReminders(newlyDue);

      if (newlyNotifiedIds.size > 0) {
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          for (const rem of newlyDue) {
            if (newlyNotifiedIds.has(rem.id)) {
              try {
                new window.Notification(`CAMPUSNEX · Study ${rem.subjectCode}`, {
                  body: `Time to study ${rem.subjectTitle}! Even ${rem.durationMinutes} minutes today can make a difference.`,
                });
              } catch {
                // Ignore browser notification restrictions
              }
            }
          }
        }

        setLocalState((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) => {
            const key = newlyNotifiedIds.get(r.id);
            return key ? { ...r, lastTriggeredKey: key } : r;
          }),
        }));
      }
    };

    evaluateDue();
    const timer = window.setInterval(evaluateDue, 30_000);
    return () => window.clearInterval(timer);
  }, [localState.reminders]);

  useEffect(() => {
    let mounted = true;
    fetchHealthStatus()
      .then((status) => {
        if (mounted) {
          setHealth(status);
          setHealthError(null);
        }
      })
      .catch((err) => {
        if (mounted) {
          setHealthError(
            err instanceof Error
              ? err.message
              : 'Unable to check server configuration.',
          );
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const bookmarkedTitles = useMemo(
    () => new Set(localState.bookmarks.map((b) => b.title)),
    [localState.bookmarks],
  );

  const toggleTheme = () => {
    setLocalState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleNavigate = (view: CampusView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleLaunchTool = (
    tool: StudyToolMode,
    prefillPrompt?: string,
    subjectLabel?: string,
    format?: AnswerFormat,
  ) => {
    setActiveTool(tool);
    setToolPrefillPrompt(prefillPrompt);
    setToolPrefillSubject(subjectLabel);
    setToolPrefillFormat(format);
    setActiveView('tools');
    setMobileMenuOpen(false);
  };

  const handleLaunchQuiz = (topic: string, subjectLabel?: string) => {
    setQuizTopicPrefill(topic);
    setQuizSubjectPrefill(subjectLabel);
    setActiveView('quiz');
    setMobileMenuOpen(false);
  };

  const handleToggleModuleComplete = (moduleId: string) => {
    setLocalState((prev) => {
      const exists = prev.completedTaskIds.includes(moduleId);
      return {
        ...prev,
        completedTaskIds: exists
          ? prev.completedTaskIds.filter((id) => id !== moduleId)
          : [...prev.completedTaskIds, moduleId],
      };
    });
  };

  const handleBookmark = (
    title: string,
    subjectCode: string,
    format: AnswerFormat,
    content: string,
  ) => {
    setLocalState((prev) => {
      const existing = prev.bookmarks.find((b) => b.title === title);
      if (existing) {
        return prev;
      }
      return {
        ...prev,
        bookmarks: addBookmarkEntry(prev.bookmarks, {
          title,
          subjectCode,
          category: 'Study Note',
          format,
          content,
        }),
      };
    });
  };

  const handleRemoveBookmark = (id: string) => {
    setLocalState((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.filter((b) => b.id !== id),
    }));
  };

  const handleRecordRecent = (material: Omit<RecentMaterial, 'viewedAt'>) => {
    setLocalState((prev) => ({
      ...prev,
      recentMaterials: pushRecentMaterial(prev.recentMaterials, material),
    }));
  };

  const handleAddGoal = (
    title: string,
    subjectCode: string,
    targetDate: string,
  ) => {
    setLocalState((prev) => ({
      ...prev,
      goals: addStudyGoalEntry(prev.goals, title, subjectCode, targetDate),
    }));
  };

  const handleToggleGoal = (goalId: string) => {
    setLocalState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId ? { ...g, completed: !g.completed } : g,
      ),
    }));
  };

  const handleDeleteGoal = (goalId: string) => {
    setLocalState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  };

  const handleEraseAllLocalData = () => {
    const fresh = clearAllLocalData();
    setLocalState(fresh);
    setChatMessages([]);
    setDueReminders([]);
    setMotivationalMessage(null);
    setShowEraseModal(false);
  };

  // Smart Study Reminder handlers
  const handleAddReminder = (input: {
    subjectCode: string;
    subjectTitle: string;
    days: Weekday[];
    time: string;
    durationMinutes: number;
  }) => {
    const entry = createReminderEntry(input);
    setLocalState((prev) => ({
      ...prev,
      reminders: [entry, ...prev.reminders],
    }));
  };

  const handleToggleReminder = (id: string) => {
    setLocalState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r,
      ),
    }));
  };

  const handleDeleteReminder = (id: string) => {
    setLocalState((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== id),
    }));
    setDueReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleCompleteReminderSession = (reminder: StudyReminder) => {
    const slotKey = getTodayDateSlotKey(new Date(), reminder.time);
    setLocalState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === reminder.id
          ? {
              ...r,
              completedCount: r.completedCount + 1,
              snoozedUntil: undefined,
              lastTriggeredKey: slotKey,
            }
          : r,
      ),
      sessionLogs: appendSessionLog(prev.sessionLogs, {
        subjectCode: reminder.subjectCode,
        durationMinutes: reminder.durationMinutes,
        status: 'completed',
      }),
      subjectActivity: recordSubjectStudySession(
        prev.subjectActivity,
        reminder.subjectCode,
        reminder.durationMinutes,
      ),
    }));
    setDueReminders((prev) => prev.filter((r) => r.id !== reminder.id));
    setMotivationalMessage(
      `Great consistency in ${reminder.subjectCode}! ${reminder.durationMinutes} focused minutes logged toward ${reminder.subjectTitle}.`,
    );
  };

  const handleSnoozeReminder = (id: string, minutes: number) => {
    const snoozedUntil = Date.now() + minutes * 60_000;
    setLocalState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, snoozedUntil } : r,
      ),
    }));
    setDueReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleRescheduleReminder = (
    id: string,
    newTime: string,
    newDays?: Weekday[],
  ) => {
    setLocalState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id
          ? {
              ...r,
              time: newTime,
              days: newDays ?? r.days,
              snoozedUntil: undefined,
              lastTriggeredKey: undefined,
            }
          : r,
      ),
    }));
  };

  const handleMarkMissedSession = (reminder: StudyReminder) => {
    const slotKey = getTodayDateSlotKey(new Date(), reminder.time);
    setLocalState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === reminder.id
          ? {
              ...r,
              missedCount: r.missedCount + 1,
              snoozedUntil: undefined,
              lastTriggeredKey: slotKey,
            }
          : r,
      ),
      sessionLogs: appendSessionLog(prev.sessionLogs, {
        subjectCode: reminder.subjectCode,
        durationMinutes: reminder.durationMinutes,
        status: 'missed',
      }),
    }));
    setDueReminders((prev) => prev.filter((r) => r.id !== reminder.id));
  };

  // Activity tracking for My Success Predictor
  const handleQuickLogStudy = (subjectCode: string, minutes: number) => {
    setLocalState((prev) => ({
      ...prev,
      subjectActivity: recordSubjectStudySession(
        prev.subjectActivity,
        subjectCode,
        minutes,
      ),
      sessionLogs: appendSessionLog(prev.sessionLogs, {
        subjectCode,
        durationMinutes: minutes,
        status: 'completed',
      }),
    }));
  };

  const handleQuickLogQuestion = (subjectCode: string) => {
    setLocalState((prev) => ({
      ...prev,
      subjectActivity: recordSubjectQuestionPractice(
        prev.subjectActivity,
        subjectCode,
        1,
      ),
    }));
  };

  const handleQuickLogRevision = (subjectCode: string) => {
    setLocalState((prev) => ({
      ...prev,
      subjectActivity: recordSubjectRevision(
        prev.subjectActivity,
        subjectCode,
        1,
      ),
    }));
  };

  const handleQuizCompleted = (
    topic: string,
    score: number,
    total: number,
    subject?: string,
  ) => {
    const code =
      resolveSubjectCodeFromText(subject) ?? resolveSubjectCodeFromText(topic);
    if (!code) return;
    setLocalState((prev) => ({
      ...prev,
      subjectActivity: recordSubjectQuizScore(
        prev.subjectActivity,
        code,
        topic,
        score,
        total,
      ),
    }));
  };

  const handleToolCompleted = (
    tool: StudyToolMode,
    prompt: string,
    subject?: string,
  ) => {
    const code =
      resolveSubjectCodeFromText(subject) ?? resolveSubjectCodeFromText(prompt);
    if (!code) return;
    setLocalState((prev) => {
      if (tool === 'vtu-answer' || tool === 'important-topics') {
        return {
          ...prev,
          subjectActivity: recordSubjectQuestionPractice(
            prev.subjectActivity,
            code,
            1,
          ),
        };
      }
      if (
        tool === 'quick-revision' ||
        tool === 'summary' ||
        tool === 'explain-zero'
      ) {
        return {
          ...prev,
          subjectActivity: recordSubjectRevision(
            prev.subjectActivity,
            code,
            1,
          ),
        };
      }
      return prev;
    });
  };

  // Custom Timer handlers
  const handleTimerDurationChange = (
    nextHours: number,
    nextMinutes: number,
    nextSeconds: number,
  ) => {
    if (timerStatus !== 'idle') return;
    setTimerHours(nextHours);
    setTimerMinutes(nextMinutes);
    setTimerSeconds(nextSeconds);
    setTimerRemainingMs((nextHours * 3600 + nextMinutes * 60 + nextSeconds) * 1000);
    setTimerAlertVisible(false);
  };

  const handleTimerStart = () => {
    if (totalConfiguredMs <= 0) return;
    setTimerAlertVisible(false);
    setTimerRemainingMs(totalConfiguredMs);
    timerEndMsRef.current = Date.now() + totalConfiguredMs;
    setTimerStatus('running');
  };

  const handleTimerPause = () => {
    if (timerStatus !== 'running' || timerEndMsRef.current === null) return;
    const left = Math.max(0, timerEndMsRef.current - Date.now());
    timerEndMsRef.current = null;
    setTimerRemainingMs(left);
    setTimerStatus(left <= 0 ? 'completed' : 'paused');
  };

  const handleTimerResume = () => {
    if (timerStatus !== 'paused' || timerRemainingMs <= 0) return;
    timerEndMsRef.current = Date.now() + timerRemainingMs;
    setTimerStatus('running');
  };

  const handleTimerReset = () => {
    timerEndMsRef.current = null;
    setTimerStatus('idle');
    setTimerRemainingMs(totalConfiguredMs);
    setTimerAlertVisible(false);
  };

  const handleRecordSubmittedAchieverId = (id: string) => {
    setLocalState((prev) => {
      if (prev.submittedAchieverIds.includes(id)) return prev;
      return {
        ...prev,
        submittedAchieverIds: [id, ...prev.submittedAchieverIds].slice(0, 20),
      };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4 lg:flex dark:border-slate-800 dark:bg-[#0E141F]">
          <div className="space-y-6">
            {/* Brand Mark */}
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="flex w-full items-center gap-2.5 px-2 py-1 text-left"
            >
              <GraduationCap className="h-6 w-6 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                CAMPUSNEX
              </span>
            </button>

            {/* Primary Workspace Nav */}
            <nav className="space-y-1" aria-label="Primary Navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'library' && localState.bookmarks.length > 0 && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isActive
                            ? 'text-sky-100'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {localState.bookmarks.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer Controls */}
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80"
            >
              <span className="flex items-center gap-2">
                {localState.theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-600" />
                )}
                <span>
                  {localState.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowEraseModal(true)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>Erase Local Data</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 flex w-72 flex-col justify-between bg-white p-4 dark:bg-[#0E141F]">
              <div className="space-y-6">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="h-6 w-6 text-sky-500" />
                    <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      CAMPUSNEX
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {localState.theme === 'dark' ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                  <span>
                    {localState.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowEraseModal(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Erase Local Data</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Breadcrumb Bar */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-[#0B0F17]/95">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {VIEW_TITLES[activeView]}
                </span>
                <span className="hidden text-slate-400 sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400 whitespace-nowrap">
                  VTU CSE &amp; AI/ML
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {localState.theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('chat')}
                className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
              >
                Ask AI
              </button>
            </div>
          </header>

          {/* Main Workspace Container */}
          <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6 lg:p-8">
            {/* Server / AI Configuration Alert if Missing */}
            {(health && !(health.aiConfigured ?? health.geminiConfigured)) || healthError ? (
              <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                <div>
                  <div className="font-semibold">
                    {healthError
                      ? 'Backend Connection Error'
                      : 'OpenRouter API Key Configuration Required'}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed">
                    {healthError
                      ? healthError
                      : 'OPENROUTER_API_KEY is not configured in server environment secrets. Add OPENROUTER_API_KEY in Settings > Secrets to enable live AI responses and quiz generation.'}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Global Custom Timer Zero-Completion Banner when browsing other tabs */}
            {timerAlertVisible && activeView !== 'timer' && (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-200"
              >
                <div className="flex items-center gap-3">
                  <BellRing className="h-5 w-5 shrink-0 text-emerald-500" />
                  <div>
                    <div className="font-semibold">Custom Timer Complete</div>
                    <p className="text-xs">
                      Your countdown reached 00:00:00.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavigate('timer')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    Open Timer
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimerAlertVisible(false)}
                    aria-label="Dismiss timer alert"
                    className="rounded p-1 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {activeView === 'dashboard' && (
              <HomeDashboard
                theme={localState.theme}
                goals={localState.goals}
                completedTaskIds={localState.completedTaskIds}
                bookmarkedTitles={bookmarkedTitles}
                recentMaterials={localState.recentMaterials}
                reminders={localState.reminders}
                sessionLogs={localState.sessionLogs}
                dueReminders={dueReminders}
                motivationalMessage={motivationalMessage}
                subjectActivity={localState.subjectActivity}
                submittedAchieverIds={localState.submittedAchieverIds}
                onNavigateView={handleNavigate}
                onLaunchTool={handleLaunchTool}
                onLaunchQuiz={handleLaunchQuiz}
                onToggleModuleComplete={handleToggleModuleComplete}
                onBookmarkModule={(code, title, content) =>
                  handleBookmark(title, code, 'Simple English', content)
                }
                onRecordRecent={handleRecordRecent}
                onAddGoal={handleAddGoal}
                onToggleGoal={handleToggleGoal}
                onDeleteGoal={handleDeleteGoal}
                onDismissMotivation={() => setMotivationalMessage(null)}
                onAddReminder={handleAddReminder}
                onToggleReminder={handleToggleReminder}
                onDeleteReminder={handleDeleteReminder}
                onCompleteReminderSession={handleCompleteReminderSession}
                onSnoozeReminder={handleSnoozeReminder}
                onRescheduleReminder={handleRescheduleReminder}
                onMarkMissedSession={handleMarkMissedSession}
                onQuickLogStudy={handleQuickLogStudy}
                onQuickLogQuestion={handleQuickLogQuestion}
                onQuickLogRevision={handleQuickLogRevision}
                onRecordSubmittedAchieverId={handleRecordSubmittedAchieverId}
              />
            )}

            {activeView === 'chat' && (
              <ChatWorkspace
                messages={chatMessages}
                setMessages={setChatMessages}
                onBookmarkAnswer={(title, code, format, content) =>
                  handleBookmark(title, code, format, content)
                }
                onOpenQuizWithTopic={handleLaunchQuiz}
              />
            )}

            {activeView === 'tools' && (
              <StudyToolsWorkbench
                activeTool={activeTool}
                onSelectTool={(tool) => setActiveTool(tool)}
                prefillPrompt={toolPrefillPrompt}
                prefillSubject={toolPrefillSubject}
                prefillFormat={toolPrefillFormat}
                onBookmarkOutput={(title, code, format, content) =>
                  handleBookmark(title, code, format, content)
                }
                onToolCompleted={handleToolCompleted}
              />
            )}

            {activeView === 'quiz' && (
              <QuizWorkbench
                initialTopic={quizTopicPrefill}
                initialSubject={quizSubjectPrefill}
                onQuizCompleted={handleQuizCompleted}
              />
            )}

            {activeView === 'timer' && (
              <CustomTimerWorkbench
                hours={timerHours}
                minutes={timerMinutes}
                seconds={timerSeconds}
                remainingMs={timerRemainingMs}
                totalConfiguredMs={totalConfiguredMs}
                status={timerStatus}
                completedAlertVisible={timerAlertVisible}
                onChangeDuration={handleTimerDurationChange}
                onStart={handleTimerStart}
                onPause={handleTimerPause}
                onResume={handleTimerResume}
                onReset={handleTimerReset}
                onDismissCompletedAlert={() => setTimerAlertVisible(false)}
              />
            )}

            {activeView === 'library' && (
              <LibraryPanel
                bookmarks={localState.bookmarks}
                goals={localState.goals}
                recentMaterials={localState.recentMaterials}
                completedTaskIds={localState.completedTaskIds}
                onRemoveBookmark={handleRemoveBookmark}
                onLaunchTool={handleLaunchTool}
                onEraseAllLocalData={handleEraseAllLocalData}
              />
            )}
          </main>

          <footer className="border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-500 sm:px-6 dark:border-slate-800 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              CAMPUSNEX
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>NEVER MISS. ALWAYS PROGRESS.</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Team SHADOW SYNTAX</span>
          </footer>
        </div>
      </div>

      {/* Erase Local Data Confirmation Modal */}
      {showEraseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#121824]">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Erase Locally Stored Data?
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  This will permanently remove your saved bookmarks, study goals, completed VTU modules, recently viewed history, and active chat messages from this browser.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEraseModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleEraseAllLocalData}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-500"
              >
                Confirm Erase
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
