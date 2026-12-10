import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Compass,
  Lightbulb,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Radar as RadarIcon,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnalyticsDateRange,
  buildCampusAnalytics,
  SmartInsight,
} from '../lib/analytics';
import {
  AnswerFormat,
  StudySessionLog,
  StudyToolMode,
  SubjectActivity,
} from '../types/campus';

interface SmartAnalyticsSectionProps {
  theme: 'dark' | 'light';
  sessionLogs: StudySessionLog[];
  subjectActivity: Record<string, SubjectActivity>;
  completedTaskIds: string[];
  onLaunchQuiz: (topic: string, subjectLabel?: string) => void;
  onLaunchTool: (
    tool: StudyToolMode,
    prefillPrompt?: string,
    subjectLabel?: string,
    format?: AnswerFormat,
  ) => void;
}

const DATE_RANGES: Array<{ id: AnalyticsDateRange; label: string }> = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
];

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

function ChartTooltip({
  active,
  payload,
  label,
  unitSuffix = '',
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
  unitSuffix?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const firstPayload = payload[0]?.payload;
  const displayTitle =
    (typeof firstPayload?.fullDate === 'string' && firstPayload.fullDate) ||
    (typeof firstPayload?.topic === 'string' &&
      `${String(firstPayload.subjectCode ?? '')} · ${firstPayload.topic}`) ||
    (typeof firstPayload?.subjectTitle === 'string' &&
      `${String(firstPayload.subjectCode ?? '')} · ${firstPayload.subjectTitle}`) ||
    label;

  return (
    <div className="max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-[#0B0F17]">
      {displayTitle && (
        <div className="mb-1 font-semibold text-slate-900 dark:text-white truncate">
          {displayTitle}
        </div>
      )}
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name ?? idx}`}
            className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300"
          >
            <span className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#0EA5E9' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
              {entry.value}
              {unitSuffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChartEmptyState({
  message,
  actionLabel,
  onAction,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex h-[220px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center dark:border-slate-800 dark:bg-[#0B0F17]">
      <p className="max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {message}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function getInsightAppearance(kind: SmartInsight['kind']) {
  switch (kind) {
    case 'strength':
      return {
        Icon: TrendingUp,
        iconColor: 'text-emerald-600 dark:text-emerald-400',
        borderClass: 'border-emerald-500/30 bg-emerald-500/5',
      };
    case 'weakness':
      return {
        Icon: AlertCircle,
        iconColor: 'text-rose-600 dark:text-rose-400',
        borderClass: 'border-rose-500/30 bg-rose-500/5',
      };
    case 'trend':
      return {
        Icon: ArrowUpRight,
        iconColor: 'text-sky-600 dark:text-sky-400',
        borderClass: 'border-sky-500/30 bg-sky-500/5',
      };
    case 'low-activity':
      return {
        Icon: Compass,
        iconColor: 'text-amber-600 dark:text-amber-400',
        borderClass: 'border-amber-500/30 bg-amber-500/5',
      };
    default:
      return {
        Icon: Lightbulb,
        iconColor: 'text-sky-600 dark:text-sky-400',
        borderClass: 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0B0F17]',
      };
  }
}

export function SmartAnalyticsSection({
  theme,
  sessionLogs,
  subjectActivity,
  completedTaskIds,
  onLaunchQuiz,
  onLaunchTool,
}: SmartAnalyticsSectionProps) {
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>('30d');

  const report = useMemo(
    () =>
      buildCampusAnalytics(
        sessionLogs,
        subjectActivity,
        completedTaskIds,
        dateRange,
      ),
    [completedTaskIds, dateRange, sessionLogs, subjectActivity],
  );

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';

  const scrollToReminders = () => {
    document
      .getElementById('smart-study-reminders')
      ?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      id="smart-analytics"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#121824]"
    >
      {/* Header & Date Filter */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-sky-500" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              SMART ANALYTICS
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Understand your progress. Improve your preparation.
          </p>
        </div>

        {/* Date Filter Segmented Control */}
        <div
          className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start sm:self-auto dark:bg-slate-800/80"
          role="group"
          aria-label="Analytics date range filter"
        >
          {DATE_RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDateRange(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                dateRange === item.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#121824] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real-Data KPI Summary Strip */}
      <div className="mt-4 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-[#0B0F17]">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Study Time Logged
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {report.totalStudyHours}h
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {report.completedSessionsCount} completed session
            {report.completedSessionsCount === 1 ? '' : 's'}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Average Quiz Score
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
            <span>
              {report.averageQuizPercent !== null
                ? `${report.averageQuizPercent}%`
                : '—'}
            </span>
            {report.quizDeltaPercent !== null && (
              <span
                className={`inline-flex items-center text-xs font-medium ${
                  report.quizDeltaPercent >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {report.quizDeltaPercent >= 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                )}
                {report.quizDeltaPercent > 0
                  ? `+${report.quizDeltaPercent}%`
                  : `${report.quizDeltaPercent}%`}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {report.totalQuizzesCount} quiz
            {report.totalQuizzesCount === 1 ? '' : 'zes'} recorded
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Active Subjects
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {report.studyDistribution.length} / 8
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            VTU CSE &amp; AI/ML
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Modules Completed
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {report.totalModulesCompleted} / {report.totalModulesCount}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {report.totalModulesCount > 0
              ? `${Math.round(
                  (report.totalModulesCompleted / report.totalModulesCount) * 100,
                )}% syllabus`
              : '0% syllabus'}
          </div>
        </div>
      </div>

      {/* Smart Analytics Insights */}
      <div className="mt-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Lightbulb className="h-3.5 w-3.5 text-sky-500" />
            <span>Smart Analytics Insights</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Generated strictly from your browser study logs
          </span>
        </div>

        {!report.hasSufficientInsightsData ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400">
            Start studying to see your analytics. Log a study session, practise VTU questions, or complete an MCQ quiz to unlock automated weakest-subject, trend, and next-step insights.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {report.insights.map((insight) => {
              const { Icon, iconColor, borderClass } = getInsightAppearance(
                insight.kind,
              );
              return (
                <div
                  key={insight.id}
                  className={`rounded-lg border p-3.5 ${borderClass}`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                      {insight.title}
                    </h3>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {insight.detail}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6 Visualizations Grid */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Bar Graph – Weekly Study Hours */}
        <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <BarChart3 className="h-4 w-4 text-sky-500" />
                <span>Weekly Study Hours (Mon–Sun)</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Daily comparison across Monday to Sunday
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {report.totalStudyHours}h total
            </span>
          </div>

          {!report.hasAnyStudyLogs ? (
            <ChartEmptyState
              message="Start studying to see your analytics. Complete a scheduled reminder session or log study minutes to compare Monday–Sunday hours."
              actionLabel="Go to Study Reminders"
              onAction={scrollToReminders}
            />
          ) : (
            <div className="h-[230px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={report.weeklyHours}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals
                  />
                  <Tooltip content={<ChartTooltip unitSuffix="h" />} />
                  <Bar
                    dataKey="hours"
                    name="Study Hours"
                    fill="#0EA5E9"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* 2. Line Graph – Quiz Performance */}
        <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <LineChartIcon className="h-4 w-4 text-emerald-500" />
                <span>Quiz Performance Trend</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                MCQ accuracy % across submitted quizzes over time
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {report.averageQuizPercent !== null
                ? `Avg ${report.averageQuizPercent}%`
                : 'No quizzes yet'}
            </span>
          </div>

          {!report.hasAnyQuizData ? (
            <ChartEmptyState
              message="Start studying to see your analytics. Complete an MCQ quiz to track score improvements or dips over time."
              actionLabel="Take an MCQ Quiz"
              onAction={() =>
                onLaunchQuiz('Data Structures & Binary Search Trees', 'BCS304')
              }
            />
          ) : (
            <div className="space-y-1">
              <div className="h-[215px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={report.quizTrend}
                    margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisTickColor, fontSize: 11 }}
                      axisLine={{ stroke: gridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: axisTickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip unitSuffix="%" />} />
                    <Line
                      type="monotone"
                      dataKey="percentage"
                      name="Score"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#10B981', strokeWidth: 0 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {report.quizTrend.length === 1 && (
                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                  1 quiz recorded. Take another quiz to track improvement over time.
                </p>
              )}
            </div>
          )}
        </article>

        {/* 3. Donut Chart – Subject Study Distribution */}
        <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <PieChartIcon className="h-4 w-4 text-sky-500" />
                <span>Study Distribution by Subject</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Share of total study time across VTU subjects
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {report.studyDistribution.length} active
            </span>
          </div>

          {report.studyDistribution.length === 0 ? (
            <ChartEmptyState
              message="Start studying to see your analytics. Your subject-wise time split will appear once study sessions are logged."
              actionLabel="Log Study Time"
              onAction={scrollToReminders}
            />
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
              <div className="h-[220px] w-full min-w-0 sm:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={report.studyDistribution}
                      dataKey="minutes"
                      nameKey="subjectCode"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {report.studyDistribution.map((entry) => (
                        <Cell key={entry.subjectCode} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload[0]) return null;
                        const row = payload[0].payload as (typeof report.studyDistribution)[number];
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-[#0B0F17]">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {row.subjectCode} · {row.subjectTitle}
                            </div>
                            <div className="mt-0.5 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                              {row.hours}h ({row.percentage}%)
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 sm:col-span-6">
                {report.studyDistribution.map((item) => (
                  <div
                    key={item.subjectCode}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {item.subjectCode}
                      </span>
                      <span className="truncate text-slate-500 dark:text-slate-400">
                        {item.subjectTitle}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0 dark:text-white">
                      {item.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* 4. Radar Chart – Subject Performance (All 8 VTU Subjects) */}
        <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <RadarIcon className="h-4 w-4 text-sky-500" />
                <span>Subject Performance Radar (8 VTU Subjects)</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Modules %, Quiz Avg %, and Practice/Revision activity %
              </p>
            </div>
          </div>

          {!report.hasAnyRadarData ? (
            <ChartEmptyState
              message="Start studying to see your analytics. Complete modules, practise VTU answers, or take quizzes to compare all 8 subjects."
              actionLabel="Open 7-Mark Answer Tool"
              onAction={() =>
                onLaunchTool(
                  'vtu-answer',
                  'Explain Binary Search Tree deletion cases with diagrams',
                  'BCS304 - Data Structures & Applications',
                  'Exam-Oriented Answer',
                )
              }
            />
          ) : (
            <div className="h-[245px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart
                  cx="50%"
                  cy="50%"
                  outerRadius="72%"
                  data={report.subjectRadar}
                >
                  <PolarGrid stroke={gridColor} />
                  <PolarAngleAxis
                    dataKey="subjectCode"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tick={{ fill: axisTickColor, fontSize: 10 }}
                    axisLine={false}
                  />
                  <Radar
                    name="Modules %"
                    dataKey="modulePercent"
                    stroke="#0EA5E9"
                    fill="#0EA5E9"
                    fillOpacity={0.22}
                  />
                  <Radar
                    name="Quiz Avg %"
                    dataKey="quizPercent"
                    stroke="#10B981"
                    fill="#10B981"
                    fillOpacity={0.22}
                  />
                  <Radar
                    name="Practice & Revision %"
                    dataKey="activityPercent"
                    stroke="#F59E0B"
                    fill="#F59E0B"
                    fillOpacity={0.18}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Tooltip content={<ChartTooltip unitSuffix="%" />} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* 5. Area Chart – Monthly Study Progress */}
        <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <TrendingUp className="h-4 w-4 text-sky-500" />
                <span>
                  {dateRange === '7d'
                    ? '7-Day Study Progress'
                    : dateRange === '30d'
                      ? 'Monthly Study Progress (30 Days)'
                      : 'Cumulative Study Progress'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Study-hour trend over the selected timeframe
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {report.completedSessionsCount} sessions
            </span>
          </div>

          {report.monthlyProgress.length === 0 ? (
            <ChartEmptyState
              message="Start studying to see your analytics. Daily and monthly study-hour trends will plot automatically as sessions are completed."
              actionLabel="Log Study Session"
              onAction={scrollToReminders}
            />
          ) : (
            <div className="h-[230px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={report.monthlyProgress}
                  margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="campusnexAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickColor, fontSize: 10 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    minTickGap={22}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals
                  />
                  <Tooltip content={<ChartTooltip unitSuffix="h" />} />
                  <Area
                    type="monotone"
                    dataKey="hours"
                    name="Study Hours"
                    stroke="#0EA5E9"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#campusnexAreaFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        {/* 6. Progress Bars – Module Completion */}
        <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <BookOpen className="h-4 w-4 text-emerald-500" />
                <span>Module Completion Across VTU Subjects</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Completed vs remaining syllabus modules per subject
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {report.totalModulesCompleted}/{report.totalModulesCount} done
            </span>
          </div>

          <div className="space-y-3">
            {report.moduleCompletion.map((row) => (
              <div key={row.subject.code} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                      {row.subject.code}
                    </span>
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      {row.subject.title}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0 dark:text-slate-400">
                    {row.completedModules}/{row.totalModules} done ·{' '}
                    {row.remainingModules} left ({row.percentage}%)
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      row.percentage === 100
                        ? 'bg-emerald-500'
                        : row.percentage > 0
                          ? 'bg-sky-500'
                          : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    style={{ width: `${row.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
