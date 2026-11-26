import { DEFAULT_STUDY_GOALS } from '../data/vtuCurriculum';
import {
  BookmarkItem,
  CampusLocalState,
  RecentMaterial,
  StudyGoal,
  StudyReminder,
  StudySessionLog,
  SubjectActivity,
  Weekday,
} from '../types/campus';

const STORAGE_KEY = 'campusnex_storage_v1';

const DEFAULT_REMINDERS: StudyReminder[] = [
  {
    id: 'rem-dsa-default',
    subjectCode: 'BCS304',
    subjectTitle: 'Data Structures & Applications',
    days: ['Mon', 'Wed', 'Fri'],
    time: '19:00',
    durationMinutes: 30,
    enabled: true,
    completedCount: 0,
    missedCount: 0,
    createdAt: 1732500000000,
  },
];

export function getInitialLocalState(): CampusLocalState {
  return {
    version: 1,
    theme: 'dark',
    bookmarks: [],
    goals: DEFAULT_STUDY_GOALS,
    completedTaskIds: ['bcs403-m2'],
    recentMaterials: [],
    reminders: DEFAULT_REMINDERS,
    sessionLogs: [],
    subjectActivity: {},
    submittedAchieverIds: [],
  };
}

export function loadLocalState(): CampusLocalState {
  if (typeof window === 'undefined') {
    return getInitialLocalState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return getInitialLocalState();
    }
    const parsed = JSON.parse(raw) as Partial<CampusLocalState>;
    return {
      version: 1,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : DEFAULT_STUDY_GOALS,
      completedTaskIds: Array.isArray(parsed.completedTaskIds)
        ? parsed.completedTaskIds
        : [],
      recentMaterials: Array.isArray(parsed.recentMaterials)
        ? parsed.recentMaterials
        : [],
      reminders: Array.isArray(parsed.reminders)
        ? parsed.reminders
        : DEFAULT_REMINDERS,
      sessionLogs: Array.isArray(parsed.sessionLogs) ? parsed.sessionLogs : [],
      subjectActivity:
        parsed.subjectActivity && typeof parsed.subjectActivity === 'object'
          ? parsed.subjectActivity
          : {},
      submittedAchieverIds: Array.isArray(parsed.submittedAchieverIds)
        ? parsed.submittedAchieverIds
        : [],
    };
  } catch {
    return getInitialLocalState();
  }
}

export function saveLocalState(state: CampusLocalState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearAllLocalData(): CampusLocalState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  const fresh: CampusLocalState = {
    version: 1,
    theme: 'dark',
    bookmarks: [],
    goals: [],
    completedTaskIds: [],
    recentMaterials: [],
    reminders: [],
    sessionLogs: [],
    subjectActivity: {},
    submittedAchieverIds: [],
  };
  saveLocalState(fresh);
  return fresh;
}

export function applyThemeClass(theme: 'dark' | 'light'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function addBookmarkEntry(
  bookmarks: BookmarkItem[],
  item: Omit<BookmarkItem, 'id' | 'createdAt'>,
): BookmarkItem[] {
  const newItem: BookmarkItem = {
    ...item,
    id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };
  return [newItem, ...bookmarks].slice(0, 50);
}

export function addStudyGoalEntry(
  goals: StudyGoal[],
  title: string,
  subjectCode: string,
  targetDate: string,
): StudyGoal[] {
  const newGoal: StudyGoal = {
    id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: title.trim(),
    subjectCode: subjectCode.trim() || 'GENERAL',
    targetDate: targetDate.trim() || 'This Week',
    completed: false,
    createdAt: Date.now(),
  };
  return [newGoal, ...goals].slice(0, 40);
}

export function pushRecentMaterial(
  recent: RecentMaterial[],
  material: Omit<RecentMaterial, 'viewedAt'>,
): RecentMaterial[] {
  const filtered = recent.filter((entry) => entry.id !== material.id);
  return [{ ...material, viewedAt: Date.now() }, ...filtered].slice(0, 8);
}

export function createReminderEntry(input: {
  subjectCode: string;
  subjectTitle: string;
  days: Weekday[];
  time: string;
  durationMinutes: number;
}): StudyReminder {
  return {
    id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    subjectCode: input.subjectCode,
    subjectTitle: input.subjectTitle,
    days: input.days.length > 0 ? input.days : ['Mon', 'Wed', 'Fri'],
    time: input.time || '19:00',
    durationMinutes: Math.max(10, Math.min(240, input.durationMinutes || 30)),
    enabled: true,
    completedCount: 0,
    missedCount: 0,
    createdAt: Date.now(),
  };
}

function ensureSubjectActivity(
  map: Record<string, SubjectActivity>,
  subjectCode: string,
): SubjectActivity {
  return (
    map[subjectCode] ?? {
      subjectCode,
      totalStudyMinutes: 0,
      sessionsCompleted: 0,
      importantQuestionsPracticed: 0,
      revisionCount: 0,
      quizScores: [],
    }
  );
}

export function recordSubjectStudySession(
  map: Record<string, SubjectActivity>,
  subjectCode: string,
  durationMinutes: number,
): Record<string, SubjectActivity> {
  const current = ensureSubjectActivity(map, subjectCode);
  return {
    ...map,
    [subjectCode]: {
      ...current,
      totalStudyMinutes: current.totalStudyMinutes + Math.max(5, durationMinutes),
      sessionsCompleted: current.sessionsCompleted + 1,
    },
  };
}

export function recordSubjectQuestionPractice(
  map: Record<string, SubjectActivity>,
  subjectCode: string,
  count = 1,
): Record<string, SubjectActivity> {
  const current = ensureSubjectActivity(map, subjectCode);
  return {
    ...map,
    [subjectCode]: {
      ...current,
      importantQuestionsPracticed: current.importantQuestionsPracticed + count,
    },
  };
}

export function recordSubjectRevision(
  map: Record<string, SubjectActivity>,
  subjectCode: string,
  count = 1,
): Record<string, SubjectActivity> {
  const current = ensureSubjectActivity(map, subjectCode);
  return {
    ...map,
    [subjectCode]: {
      ...current,
      revisionCount: current.revisionCount + count,
    },
  };
}

export function recordSubjectQuizScore(
  map: Record<string, SubjectActivity>,
  subjectCode: string,
  topic: string,
  score: number,
  total: number,
): Record<string, SubjectActivity> {
  const current = ensureSubjectActivity(map, subjectCode);
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  return {
    ...map,
    [subjectCode]: {
      ...current,
      quizScores: [
        { topic, score, total, percentage, timestamp: Date.now() },
        ...current.quizScores,
      ].slice(0, 20),
    },
  };
}

export function appendSessionLog(
  logs: StudySessionLog[],
  entry: Omit<StudySessionLog, 'id' | 'timestamp'>,
): StudySessionLog[] {
  return [
    {
      ...entry,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    },
    ...logs,
  ].slice(0, 60);
}
