import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import {
  CampusSubject,
  StudySessionLog,
  SubjectActivity,
  Weekday,
} from '../types/campus';

export type AnalyticsDateRange = '7d' | '30d' | 'all';

export interface WeeklyStudyPoint {
  day: Weekday;
  hours: number;
  minutes: number;
  sessions: number;
}

export interface QuizTrendPoint {
  index: number;
  label: string;
  dateLabel: string;
  subjectCode: string;
  topic: string;
  percentage: number;
  score: number;
  total: number;
}

export interface StudyDistributionPoint {
  subjectCode: string;
  subjectTitle: string;
  minutes: number;
  hours: number;
  percentage: number;
  color: string;
}

export interface SubjectRadarPoint {
  subjectCode: string;
  subjectTitle: string;
  modulePercent: number;
  quizPercent: number;
  activityPercent: number;
  modulesCompleted: number;
  totalModules: number;
  quizCount: number;
  revisions: number;
  questions: number;
  studyHours: number;
}

export interface MonthlyProgressPoint {
  label: string;
  fullDate: string;
  hours: number;
  minutes: number;
  sessions: number;
}

export interface ModuleCompletionRow {
  subject: CampusSubject;
  completedModules: number;
  remainingModules: number;
  totalModules: number;
  percentage: number;
}

export interface SmartInsight {
  id: string;
  kind: 'strength' | 'weakness' | 'trend' | 'low-activity' | 'next-step';
  title: string;
  detail: string;
}

export interface CampusAnalyticsReport {
  dateRange: AnalyticsDateRange;
  totalStudyMinutes: number;
  totalStudyHours: number;
  completedSessionsCount: number;
  totalQuizzesCount: number;
  averageQuizPercent: number | null;
  quizDeltaPercent: number | null;
  totalModulesCompleted: number;
  totalModulesCount: number;
  hasAnyStudyLogs: boolean;
  hasAnyQuizData: boolean;
  hasAnyRadarData: boolean;
  hasSufficientInsightsData: boolean;
  weeklyHours: WeeklyStudyPoint[];
  quizTrend: QuizTrendPoint[];
  studyDistribution: StudyDistributionPoint[];
  subjectRadar: SubjectRadarPoint[];
  monthlyProgress: MonthlyProgressPoint[];
  moduleCompletion: ModuleCompletionRow[];
  insights: SmartInsight[];
}

const WEEKDAYS_MON_SUN: Weekday[] = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

const JS_DAY_TO_WEEKDAY: Weekday[] = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

const SUBJECT_PALETTE = [
  '#0EA5E9', // sky-500
  '#10B981', // emerald-500
  '#F59E0B', // amber-500
  '#6366F1', // indigo-500
  '#EC4899', // pink-500
  '#14B8A6', // teal-500
  '#F97316', // orange-500
  '#8B5CF6', // violet-500
];

function getCutoffTimestamp(range: AnalyticsDateRange, nowMs: number): number {
  if (range === '7d') return nowMs - 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return nowMs - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildCampusAnalytics(
  sessionLogs: StudySessionLog[],
  subjectActivity: Record<string, SubjectActivity>,
  completedTaskIds: string[],
  dateRange: AnalyticsDateRange,
  nowMs = Date.now(),
): CampusAnalyticsReport {
  const cutoff = getCutoffTimestamp(dateRange, nowMs);

  const completedLogs = sessionLogs.filter(
    (log) => log.status === 'completed' && log.timestamp >= cutoff,
  );

  // 1. Weekly Study Hours (Mon -> Sun)
  const weekdayMap = new Map<Weekday, { minutes: number; sessions: number }>();
  for (const day of WEEKDAYS_MON_SUN) {
    weekdayMap.set(day, { minutes: 0, sessions: 0 });
  }
  for (const log of completedLogs) {
    const day = JS_DAY_TO_WEEKDAY[new Date(log.timestamp).getDay()];
    const bucket = weekdayMap.get(day);
    if (bucket) {
      bucket.minutes += Math.max(0, log.durationMinutes);
      bucket.sessions += 1;
    }
  }
  const weeklyHours: WeeklyStudyPoint[] = WEEKDAYS_MON_SUN.map((day) => {
    const bucket = weekdayMap.get(day)!;
    return {
      day,
      minutes: bucket.minutes,
      hours: Math.round((bucket.minutes / 60) * 100) / 100,
      sessions: bucket.sessions,
    };
  });

  // 2. Quiz Performance Line Graph
  const allQuizzes: Array<{
    subjectCode: string;
    topic: string;
    score: number;
    total: number;
    percentage: number;
    timestamp: number;
  }> = [];

  for (const [code, activity] of Object.entries(subjectActivity)) {
    for (const q of activity.quizScores ?? []) {
      if (q.timestamp >= cutoff) {
        allQuizzes.push({
          subjectCode: code,
          topic: q.topic,
          score: q.score,
          total: q.total,
          percentage: q.percentage,
          timestamp: q.timestamp,
        });
      }
    }
  }
  allQuizzes.sort((a, b) => a.timestamp - b.timestamp);

  const quizTrend: QuizTrendPoint[] = allQuizzes.map((q, idx) => {
    const d = new Date(q.timestamp);
    const shortDate = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return {
      index: idx + 1,
      label: `#${idx + 1} · ${q.subjectCode}`,
      dateLabel: shortDate,
      subjectCode: q.subjectCode,
      topic: q.topic,
      percentage: q.percentage,
      score: q.score,
      total: q.total,
    };
  });

  const totalQuizzesCount = quizTrend.length;
  const averageQuizPercent =
    totalQuizzesCount > 0
      ? Math.round(
          quizTrend.reduce((sum, q) => sum + q.percentage, 0) / totalQuizzesCount,
        )
      : null;

  let quizDeltaPercent: number | null = null;
  if (totalQuizzesCount >= 2) {
    if (totalQuizzesCount >= 4) {
      const mid = Math.floor(totalQuizzesCount / 2);
      const firstHalf =
        quizTrend.slice(0, mid).reduce((s, q) => s + q.percentage, 0) / mid;
      const secondHalf =
        quizTrend.slice(mid).reduce((s, q) => s + q.percentage, 0) /
        (totalQuizzesCount - mid);
      quizDeltaPercent = Math.round(secondHalf - firstHalf);
    } else {
      quizDeltaPercent = Math.round(
        quizTrend[totalQuizzesCount - 1].percentage - quizTrend[0].percentage,
      );
    }
  }

  // 3. Subject-wise Study Time Distribution (Donut Chart)
  const minutesBySubject = new Map<string, number>();
  for (const log of completedLogs) {
    minutesBySubject.set(
      log.subjectCode,
      (minutesBySubject.get(log.subjectCode) ?? 0) + Math.max(0, log.durationMinutes),
    );
  }
  // In "all" mode, also ensure any subjectActivity totalStudyMinutes without matching logs are represented
  if (dateRange === 'all') {
    for (const [code, activity] of Object.entries(subjectActivity)) {
      const logged = minutesBySubject.get(code) ?? 0;
      if (activity.totalStudyMinutes > logged) {
        minutesBySubject.set(code, activity.totalStudyMinutes);
      }
    }
  }

  const totalStudyMinutes = Array.from(minutesBySubject.values()).reduce(
    (s, m) => s + m,
    0,
  );
  const totalStudyHours = Math.round((totalStudyMinutes / 60) * 10) / 10;

  const studyDistribution: StudyDistributionPoint[] = VTU_CSE_AIML_SUBJECTS.map(
    (sub, idx) => {
      const mins = minutesBySubject.get(sub.code) ?? 0;
      return {
        subjectCode: sub.code,
        subjectTitle: sub.title,
        minutes: mins,
        hours: Math.round((mins / 60) * 100) / 100,
        percentage:
          totalStudyMinutes > 0
            ? Math.round((mins / totalStudyMinutes) * 1000) / 10
            : 0,
        color: SUBJECT_PALETTE[idx % SUBJECT_PALETTE.length],
      };
    },
  ).filter((entry) => entry.minutes > 0);

  // 4 & 6. Radar Chart (All 8 VTU Subjects) + Module Completion Progress Bars
  const moduleCompletion: ModuleCompletionRow[] = [];
  const subjectRadar: SubjectRadarPoint[] = [];

  for (const sub of VTU_CSE_AIML_SUBJECTS) {
    const totalModules = sub.modules.length;
    const completedModules = sub.modules.filter((m) =>
      completedTaskIds.includes(m.id),
    ).length;
    const remainingModules = Math.max(0, totalModules - completedModules);
    const modulePercent =
      totalModules > 0 ? Math.round((completedModules / totalModules) * 100) : 0;

    moduleCompletion.push({
      subject: sub,
      completedModules,
      remainingModules,
      totalModules,
      percentage: modulePercent,
    });

    const act = subjectActivity[sub.code];
    const subjectQuizzes = (act?.quizScores ?? []).filter(
      (q) => q.timestamp >= cutoff,
    );
    const quizPercent =
      subjectQuizzes.length > 0
        ? Math.round(
            subjectQuizzes.reduce((s, q) => s + q.percentage, 0) /
              subjectQuizzes.length,
          )
        : 0;

    const rangeMinutes = minutesBySubject.get(sub.code) ?? 0;
    const revisions = act?.revisionCount ?? 0;
    const questions = act?.importantQuestionsPracticed ?? 0;
    const activityRatio =
      Math.min(1, rangeMinutes / 180) * 0.4 +
      Math.min(1, questions / 5) * 0.35 +
      Math.min(1, revisions / 4) * 0.25;
    const activityPercent = Math.round(activityRatio * 100);

    subjectRadar.push({
      subjectCode: sub.code,
      subjectTitle: sub.title,
      modulePercent,
      quizPercent,
      activityPercent,
      modulesCompleted: completedModules,
      totalModules,
      quizCount: subjectQuizzes.length,
      revisions,
      questions,
      studyHours: Math.round((rangeMinutes / 60) * 10) / 10,
    });
  }

  // 5. Area Chart – Monthly / Period Study Progress
  const dayBuckets = new Map<string, { minutes: number; sessions: number }>();
  for (const log of completedLogs) {
    const key = toLocalDateKey(new Date(log.timestamp));
    const current = dayBuckets.get(key) ?? { minutes: 0, sessions: 0 };
    current.minutes += Math.max(0, log.durationMinutes);
    current.sessions += 1;
    dayBuckets.set(key, current);
  }

  const monthlyProgress: MonthlyProgressPoint[] = [];
  if (completedLogs.length > 0) {
    const spanDays = dateRange === '7d' ? 7 : 30;
    if (dateRange === 'all' && completedLogs.length > 0) {
      const oldestTs = Math.min(...completedLogs.map((l) => l.timestamp));
      const diffDays = Math.ceil((nowMs - oldestTs) / (24 * 60 * 60 * 1000));
      if (diffDays > 35) {
        // Group chronologically by week when All Time exceeds ~1 month
        const weekMap = new Map<
          string,
          { startTs: number; minutes: number; sessions: number }
        >();
        for (const log of completedLogs) {
          const d = new Date(log.timestamp);
          const dayOffset = (d.getDay() + 6) % 7; // Monday = 0
          const weekStart = new Date(d);
          weekStart.setDate(d.getDate() - dayOffset);
          weekStart.setHours(0, 0, 0, 0);
          const key = toLocalDateKey(weekStart);
          const curr = weekMap.get(key) ?? {
            startTs: weekStart.getTime(),
            minutes: 0,
            sessions: 0,
          };
          curr.minutes += Math.max(0, log.durationMinutes);
          curr.sessions += 1;
          weekMap.set(key, curr);
        }
        const sortedWeeks = Array.from(weekMap.values()).sort(
          (a, b) => a.startTs - b.startTs,
        );
        for (const w of sortedWeeks) {
          const dt = new Date(w.startTs);
          const lbl = dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
          monthlyProgress.push({
            label: lbl,
            fullDate: `Week of ${lbl}`,
            minutes: w.minutes,
            hours: Math.round((w.minutes / 60) * 100) / 100,
            sessions: w.sessions,
          });
        }
      } else {
        for (let i = spanDays - 1; i >= 0; i--) {
          const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
          const key = toLocalDateKey(d);
          const bucket = dayBuckets.get(key) ?? { minutes: 0, sessions: 0 };
          const lbl = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
          monthlyProgress.push({
            label: lbl,
            fullDate: d.toLocaleDateString([], {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            }),
            minutes: bucket.minutes,
            hours: Math.round((bucket.minutes / 60) * 100) / 100,
            sessions: bucket.sessions,
          });
        }
      }
    } else {
      for (let i = spanDays - 1; i >= 0; i--) {
        const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
        const key = toLocalDateKey(d);
        const bucket = dayBuckets.get(key) ?? { minutes: 0, sessions: 0 };
        const lbl = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
        monthlyProgress.push({
          label: lbl,
          fullDate: d.toLocaleDateString([], {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          }),
          minutes: bucket.minutes,
          hours: Math.round((bucket.minutes / 60) * 100) / 100,
          sessions: bucket.sessions,
        });
      }
    }
  }

  const totalModulesCompleted = moduleCompletion.reduce(
    (s, r) => s + r.completedModules,
    0,
  );
  const totalModulesCount = moduleCompletion.reduce(
    (s, r) => s + r.totalModules,
    0,
  );

  const hasAnyStudyLogs = totalStudyMinutes > 0;
  const hasAnyQuizData = totalQuizzesCount > 0;
  const hasAnyRadarData = subjectRadar.some(
    (s) =>
      s.modulePercent > 0 ||
      s.quizPercent > 0 ||
      s.activityPercent > 0 ||
      s.studyHours > 0,
  );

  // 7. Smart Analytics Insights (strictly gated on real sufficient data)
  const insights: SmartInsight[] = [];
  const activeSubjects = subjectRadar.filter(
    (s) =>
      s.studyHours > 0 ||
      s.quizCount > 0 ||
      s.revisions > 0 ||
      s.questions > 0 ||
      s.modulesCompleted > 0,
  );

  const hasSufficientInsightsData =
    hasAnyStudyLogs ||
    hasAnyQuizData ||
    subjectRadar.some((s) => s.revisions > 0 || s.questions > 0);

  if (hasSufficientInsightsData) {
    // Most studied subject (only if study time > 0)
    if (studyDistribution.length > 0) {
      const top = [...studyDistribution].sort((a, b) => b.minutes - a.minutes)[0];
      insights.push({
        id: 'most-studied',
        kind: 'strength',
        title: `Most Studied: ${top.subjectCode}`,
        detail: `${top.subjectTitle} accounts for ${top.hours}h (${top.percentage}%) of your logged study time in this period.`,
      });
    }

    // Quiz improvement or decline (requires >= 2 quizzes)
    if (quizDeltaPercent !== null && totalQuizzesCount >= 2) {
      if (quizDeltaPercent > 0) {
        insights.push({
          id: 'quiz-trend',
          kind: 'trend',
          title: `Quiz Scores Up +${quizDeltaPercent}%`,
          detail: `Your recent MCQ quiz accuracy improved by ${quizDeltaPercent} percentage points compared to earlier attempts (avg ${averageQuizPercent}%).`,
        });
      } else if (quizDeltaPercent < 0) {
        insights.push({
          id: 'quiz-trend',
          kind: 'weakness',
          title: `Quiz Accuracy Dipped ${quizDeltaPercent}%`,
          detail: `Recent quiz scores are ${Math.abs(quizDeltaPercent)} points lower than earlier attempts. Revisit missed explanations before starting new topics.`,
        });
      } else {
        insights.push({
          id: 'quiz-trend',
          kind: 'trend',
          title: `Steady Quiz Performance (${averageQuizPercent}%)`,
          detail: `Your quiz accuracy has remained consistent across ${totalQuizzesCount} quizzes. Try Placement & GATE difficulty to challenge yourself.`,
        });
      }
    }

    // Weakest subject (only when >= 2 subjects have activity or a subject has low quiz avg < 60%)
    const scoredSubjects = subjectRadar.map((s) => ({
      ...s,
      composite:
        s.modulePercent * 0.25 +
        (s.quizCount > 0 ? s.quizPercent : 0) * 0.4 +
        s.activityPercent * 0.35,
    }));

    const lowQuizSubject = [...scoredSubjects]
      .filter((s) => s.quizCount > 0 && s.quizPercent < 60)
      .sort((a, b) => a.quizPercent - b.quizPercent)[0];

    if (lowQuizSubject) {
      insights.push({
        id: 'weakest-subject',
        kind: 'weakness',
        title: `Needs Attention: ${lowQuizSubject.subjectCode}`,
        detail: `${lowQuizSubject.subjectTitle} has an average quiz score of ${lowQuizSubject.quizPercent}%. Use Explain from Zero and revise core modules.`,
      });
    } else if (activeSubjects.length >= 2) {
      const weakestActive = [...scoredSubjects]
        .filter(
          (s) =>
            s.studyHours > 0 ||
            s.quizCount > 0 ||
            s.revisions > 0 ||
            s.questions > 0,
        )
        .sort((a, b) => a.composite - b.composite)[0];

      if (weakestActive) {
        insights.push({
          id: 'weakest-subject',
          kind: 'weakness',
          title: `Weakest Active Subject: ${weakestActive.subjectCode}`,
          detail: `${weakestActive.subjectTitle} trails your other active subjects (${weakestActive.studyHours}h studied, ${weakestActive.modulesCompleted}/${weakestActive.totalModules} modules).`,
        });
      }
    }

    // Low activity detection across the 8 subjects
    const untouched = subjectRadar.filter(
      (s) =>
        s.studyHours === 0 &&
        s.quizCount === 0 &&
        s.revisions === 0 &&
        s.questions === 0 &&
        s.modulesCompleted === 0,
    );
    if (untouched.length > 0) {
      const codes = untouched
        .slice(0, 3)
        .map((s) => s.subjectCode)
        .join(', ');
      const extra = untouched.length > 3 ? ` +${untouched.length - 3} more` : '';
      insights.push({
        id: 'low-activity',
        kind: 'low-activity',
        title: `${untouched.length} Subject${untouched.length === 1 ? '' : 's'} With No Logged Activity`,
        detail: `${codes}${extra} currently have zero study hours, revisions, or quizzes logged.`,
      });
    }

    // Next recommended action
    const noQuizActive = subjectRadar.find(
      (s) => (s.studyHours > 0 || s.revisions > 0) && s.quizCount === 0,
    );
    const nextSubject =
      lowQuizSubject ??
      noQuizActive ??
      untouched[0] ??
      [...scoredSubjects].sort((a, b) => a.composite - b.composite)[0];

    if (nextSubject) {
      const actionReason = lowQuizSubject
        ? `retake a 5-question quiz in ${nextSubject.subjectCode} to raise your ${nextSubject.quizPercent}% average`
        : noQuizActive
          ? `take an MCQ quiz in ${nextSubject.subjectCode} to verify retention after your recent study`
          : `schedule a 30-minute starter session and review Module 1 of ${nextSubject.subjectCode} (${nextSubject.subjectTitle})`;

      insights.push({
        id: 'next-recommendation',
        kind: 'next-step',
        title: `Recommended Next: ${nextSubject.subjectCode}`,
        detail: `Focus next on ${nextSubject.subjectTitle}—${actionReason}.`,
      });
    }
  }

  return {
    dateRange,
    totalStudyMinutes,
    totalStudyHours,
    completedSessionsCount: completedLogs.length,
    totalQuizzesCount,
    averageQuizPercent,
    quizDeltaPercent,
    totalModulesCompleted,
    totalModulesCount,
    hasAnyStudyLogs,
    hasAnyQuizData,
    hasAnyRadarData,
    hasSufficientInsightsData,
    weeklyHours,
    quizTrend,
    studyDistribution,
    subjectRadar,
    monthlyProgress,
    moduleCompletion,
    insights,
  };
}
