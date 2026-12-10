import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Circle,
  Code2,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  ListChecks,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import {
  AnswerFormat,
  CampusView,
  RecentMaterial,
  StudyGoal,
  StudyReminder,
  StudySessionLog,
  StudyToolMode,
  SubjectActivity,
  SubjectModule,
  Weekday,
} from '../types/campus';
import { SmartAnalyticsSection } from './SmartAnalyticsSection';
import { StudentAchieversSection } from './StudentAchieversSection';
import { StudyRemindersSection } from './StudyRemindersSection';
import { SuccessPredictorSection } from './SuccessPredictorSection';

interface HomeDashboardProps {
  theme: 'dark' | 'light';
  goals: StudyGoal[];
  completedTaskIds: string[];
  bookmarkedTitles: Set<string>;
  recentMaterials: RecentMaterial[];
  reminders: StudyReminder[];
  sessionLogs: StudySessionLog[];
  dueReminders: StudyReminder[];
  motivationalMessage: string | null;
  subjectActivity: Record<string, SubjectActivity>;
  submittedAchieverIds: string[];
  onNavigateView: (view: CampusView) => void;
  onLaunchTool: (
    tool: StudyToolMode,
    prefillPrompt?: string,
    subjectLabel?: string,
    format?: AnswerFormat,
  ) => void;
  onLaunchQuiz: (topic: string, subjectLabel?: string) => void;
  onToggleModuleComplete: (moduleId: string) => void;
  onBookmarkModule: (
    subjectCode: string,
    moduleTitle: string,
    content: string,
  ) => void;
  onRecordRecent: (material: Omit<RecentMaterial, 'viewedAt'>) => void;
  onAddGoal: (title: string, subjectCode: string, targetDate: string) => void;
  onToggleGoal: (goalId: string) => void;
  onDeleteGoal: (goalId: string) => void;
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
  onQuickLogStudy: (subjectCode: string, minutes: number) => void;
  onQuickLogQuestion: (subjectCode: string) => void;
  onQuickLogRevision: (subjectCode: string) => void;
  onRecordSubmittedAchieverId: (id: string) => void;
}

const FEATURE_TILES: Array<{
  id: string;
  title: string;
  description: string;
  actionType: 'chat' | 'quiz' | StudyToolMode;
  icon: typeof MessageSquare;
}> = [
  {
    id: 'chat',
    title: 'Academic Chatbot',
    description: 'Multi-turn VTU tutor with live streaming and Hindi/Hinglish/English modes.',
    actionType: 'chat',
    icon: MessageSquare,
  },
  {
    id: 'explain-zero',
    title: 'Explain from Zero',
    description: 'Intuitive step-by-step foundations with analogies for tough CS concepts.',
    actionType: 'explain-zero',
    icon: Sparkles,
  },
  {
    id: 'summary',
    title: 'Chapter Summary',
    description: 'Distill dense textbook modules or lecture notes into structured overviews.',
    actionType: 'summary',
    icon: FileText,
  },
  {
    id: 'important-topics',
    title: 'Important Topics',
    description: 'Extract high-probability VTU exam questions and derivation priorities.',
    actionType: 'important-topics',
    icon: ListChecks,
  },
  {
    id: 'vtu-answer',
    title: 'VTU Exam Answer',
    description: 'Generate 2, 5, 7, or 10-mark answers structured with diagrams and traces.',
    actionType: 'vtu-answer',
    icon: GraduationCap,
  },
  {
    id: 'quiz',
    title: 'MCQ Quiz Generator',
    description: 'Practice 5, 10, or 20 questions with instant scoring and answer rationales.',
    actionType: 'quiz',
    icon: HelpCircle,
  },
  {
    id: 'code-explainer',
    title: 'Code Explainer',
    description: 'Dry-run walkthroughs, edge cases, and Big-O complexity for C, Python, Java.',
    actionType: 'code-explainer',
    icon: Code2,
  },
  {
    id: 'quick-revision',
    title: 'Quick Revision Notes',
    description: 'Rapid recall sheets, formulas, and exam traps for night-before prep.',
    actionType: 'quick-revision',
    icon: Zap,
  },
];

export function HomeDashboard({
  theme,
  goals,
  completedTaskIds,
  bookmarkedTitles,
  recentMaterials,
  reminders,
  sessionLogs,
  dueReminders,
  motivationalMessage,
  subjectActivity,
  submittedAchieverIds,
  onNavigateView,
  onLaunchTool,
  onLaunchQuiz,
  onToggleModuleComplete,
  onBookmarkModule,
  onRecordRecent,
  onAddGoal,
  onToggleGoal,
  onDeleteGoal,
  onDismissMotivation,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onCompleteReminderSession,
  onSnoozeReminder,
  onRescheduleReminder,
  onMarkMissedSession,
  onQuickLogStudy,
  onQuickLogQuestion,
  onQuickLogRevision,
  onRecordSubmittedAchieverId,
}: HomeDashboardProps) {
  const [branchFilter, setBranchFilter] = useState<'ALL' | 'CSE' | 'AI & ML'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjectCode, setSelectedSubjectCode] = useState(
    VTU_CSE_AIML_SUBJECTS[0].code,
  );
  const [goalTitle, setGoalTitle] = useState('');
  const [goalSubject, setGoalSubject] = useState('BCS304');
  const [goalTarget, setGoalTarget] = useState('This Week');

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VTU_CSE_AIML_SUBJECTS.filter((sub) => {
      const matchesBranch = branchFilter === 'ALL' || sub.branch === branchFilter;
      if (!matchesBranch) return false;
      if (!q) return true;
      return (
        sub.code.toLowerCase().includes(q) ||
        sub.title.toLowerCase().includes(q) ||
        sub.modules.some(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.topics.some((t) => t.toLowerCase().includes(q)),
        )
      );
    });
  }, [branchFilter, searchQuery]);

  const activeSubject = useMemo(() => {
    return (
      filteredSubjects.find((s) => s.code === selectedSubjectCode) ??
      filteredSubjects[0] ??
      VTU_CSE_AIML_SUBJECTS[0]
    );
  }, [filteredSubjects, selectedSubjectCode]);

  const totalModules = useMemo(
    () => VTU_CSE_AIML_SUBJECTS.reduce((acc, s) => acc + s.modules.length, 0),
    [],
  );

  const completedGoalsCount = goals.filter((g) => g.completed).length;

  const handleOpenModule = (mod: SubjectModule) => {
    onRecordRecent({
      id: mod.id,
      title: mod.title,
      subjectCode: activeSubject.code,
      semester: activeSubject.semester,
      branch: activeSubject.branch,
    });
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    onAddGoal(goalTitle, goalSubject, goalTarget);
    setGoalTitle('');
  };

  return (
    <div className="space-y-8">
      {/* Primary Hero Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 md:p-8 dark:border-slate-800 dark:bg-[#121824]">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold tracking-wide text-sky-600 dark:text-sky-400">
                NEVER MISS. ALWAYS PROGRESS.
              </span>
              <span aria-hidden="true">·</span>
              <span>Login-Free Academic Workspace</span>
              <span aria-hidden="true">·</span>
              <span>VTU CSE &amp; AI/ML</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white [text-wrap:balance]">
              Study smarter for VTU Computer Science &amp; AI/ML exams
            </h1>
            <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
              Instant explanations from zero, 2 to 10-mark exam-structured answers, interactive MCQ quizzes, smart study reminders, and preparation readiness tracking—saved directly in your browser.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium">
              <a
                href="#smart-analytics"
                className="text-sky-600 hover:underline dark:text-sky-400"
              >
                Smart Analytics
              </a>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <a
                href="#smart-study-reminders"
                className="text-sky-600 hover:underline dark:text-sky-400"
              >
                Study Reminders ({reminders.length})
              </a>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <a
                href="#my-success-predictor"
                className="text-sky-600 hover:underline dark:text-sky-400"
              >
                My Success Predictor
              </a>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <a
                href="#student-achievers"
                className="text-sky-600 hover:underline dark:text-sky-400"
              >
                Student Achievers
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateView('chat')}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Open AI Chat</span>
            </button>
            <button
              type="button"
              onClick={() => onLaunchQuiz('Data Structures & Binary Search Trees', 'BCS304')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <HelpCircle className="h-4 w-4 text-sky-500" />
              <span>Start Quick Quiz</span>
            </button>
          </div>
        </div>

        {/* Clean 4-column Progress Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-4 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Modules Completed</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {completedTaskIds.length} / {totalModules}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Study Goals Done</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {completedGoalsCount} / {goals.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Saved Bookmarks</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {bookmarkedTitles.size}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Recently Viewed</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {recentMaterials.length}
            </div>
          </div>
        </div>
      </section>

      {/* 8 Campus AI Features Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Campus AI Toolkit
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Choose a specialized generator or jump into multi-turn academic chat.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_TILES.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => {
                  if (tile.actionType === 'chat') {
                    onNavigateView('chat');
                  } else if (tile.actionType === 'quiz') {
                    onNavigateView('quiz');
                  } else {
                    onLaunchTool(tile.actionType);
                  }
                }}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-[#121824] dark:hover:border-sky-500/50 dark:hover:bg-[#161E2E]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Icon className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                    <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-500" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    {tile.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {tile.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: VTU CSE & AI/ML Curriculum Hub + Goals & Recently Viewed */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 columns: VTU CSE & AI/ML Subject Hub */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                VTU CSE &amp; AI/ML Quick-Start Hub
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a subject module to mark progress, bookmark, or launch AI study tools.
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80 self-start">
              {(['ALL', 'CSE', 'AI & ML'] as const).map((branch) => (
                <button
                  key={branch}
                  type="button"
                  onClick={() => setBranchFilter(branch)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    branchFilter === branch
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#121824] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {branch === 'ALL' ? 'All Branches' : branch}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter subjects or topics (e.g. BCS403, Backpropagation, Dijkstra, BCNF)..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-[#121824] dark:text-slate-100"
            />
          </div>

          {filteredSubjects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#121824]">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No VTU subjects matched &ldquo;{searchQuery}&rdquo;. Clear the search filter to browse all modules.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Subject Tabs */}
              <div className="flex flex-wrap gap-2">
                {filteredSubjects.map((sub) => {
                  const isActive = sub.code === activeSubject.code;
                  return (
                    <button
                      key={sub.code}
                      type="button"
                      onClick={() => setSelectedSubjectCode(sub.code)}
                      className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#121824] dark:text-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span className="font-mono font-semibold">{sub.code}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span>{sub.title}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Subject Details & Modules */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#121824]">
                <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-medium text-sky-600 dark:text-sky-400">
                        {activeSubject.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeSubject.semester}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeSubject.branch}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{activeSubject.credits} Credits</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                      {activeSubject.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {activeSubject.overview}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activeSubject.modules.map((mod) => {
                    const isCompleted = completedTaskIds.includes(mod.id);
                    const isBookmarked = bookmarkedTitles.has(
                      `${activeSubject.code}: ${mod.title}`,
                    );

                    return (
                      <div key={mod.id} className="py-4 first:pt-4 last:pb-0">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onToggleModuleComplete(mod.id);
                                  handleOpenModule(mod);
                                }}
                                aria-label={
                                  isCompleted
                                    ? 'Mark module incomplete'
                                    : 'Mark module completed'
                                }
                                className="text-slate-400 transition-colors hover:text-emerald-500"
                              >
                                {isCompleted ? (
                                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                                ) : (
                                  <Circle className="h-5 w-5" />
                                )}
                              </button>
                              <h4
                                className={`text-sm font-semibold ${
                                  isCompleted
                                    ? 'text-slate-500 line-through dark:text-slate-400'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                Module {mod.moduleNumber}: {mod.title}
                              </h4>
                            </div>

                            <div className="pl-7 text-xs text-slate-500 dark:text-slate-400">
                              {mod.topics.join(' · ')}
                            </div>
                            <p className="pl-7 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              Exam Focus: {mod.vtuFocus}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                handleOpenModule(mod);
                                onBookmarkModule(
                                  activeSubject.code,
                                  `${activeSubject.code}: ${mod.title}`,
                                  `Topics: ${mod.topics.join(', ')}\n\nVTU Focus: ${mod.vtuFocus}\n\nSample Question: ${mod.sampleQuestion}`,
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              {isBookmarked ? (
                                <>
                                  <BookmarkCheck className="h-3.5 w-3.5 text-sky-500" />
                                  <span>Saved</span>
                                </>
                              ) : (
                                <>
                                  <Bookmark className="h-3.5 w-3.5" />
                                  <span>Save</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleOpenModule(mod);
                                onLaunchTool(
                                  'explain-zero',
                                  `${mod.title}: ${mod.topics.join(', ')}`,
                                  `${activeSubject.code} - ${activeSubject.title}`,
                                );
                              }}
                              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              Explain Zero
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleOpenModule(mod);
                                onLaunchTool(
                                  'vtu-answer',
                                  mod.sampleQuestion,
                                  `${activeSubject.code} - ${activeSubject.title}`,
                                  'Exam-Oriented Answer',
                                );
                              }}
                              className="rounded-md bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
                            >
                              7-Mark Answer
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleOpenModule(mod);
                                onLaunchQuiz(
                                  `${mod.title} (${mod.topics.slice(0, 2).join(', ')})`,
                                  `${activeSubject.code} - ${activeSubject.title}`,
                                );
                              }}
                              className="rounded-md border border-sky-500/40 px-2.5 py-1.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-500/10 dark:text-sky-300 whitespace-nowrap shrink-0"
                            >
                              Quiz
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 columns: Study Goals & Recently Viewed */}
        <div className="space-y-6 lg:col-span-4">
          {/* Study Goals Tracker */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#121824]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Study Goals
                </h2>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {completedGoalsCount}/{goals.length} done
              </span>
            </div>

            <form onSubmit={handleGoalSubmit} className="mt-4 space-y-2.5">
              <input
                type="text"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Add a study goal (e.g. Solve 5 Dijkstra problems)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <div className="flex gap-2">
                <select
                  value={goalSubject}
                  onChange={(e) => setGoalSubject(e.target.value)}
                  aria-label="Goal subject code"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-200"
                >
                  {VTU_CSE_AIML_SUBJECTS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code}
                    </option>
                  ))}
                  <option value="GENERAL">GENERAL</option>
                </select>
                <input
                  type="text"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="When?"
                  className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-200"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>

            <div className="mt-4 space-y-2">
              {goals.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No study goals yet. Add one above to track your semester prep.
                </p>
              ) : (
                goals.map((goal) => (
                  <div
                    key={goal.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-200/80 px-3 py-2.5 dark:border-slate-800/80"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleGoal(goal.id)}
                      className="flex flex-1 items-start gap-2.5 text-left"
                    >
                      {goal.completed ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div>
                        <div
                          className={`text-sm ${
                            goal.completed
                              ? 'text-slate-400 line-through'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {goal.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{goal.subjectCode}</span>
                          <span className="mx-1.5">·</span>
                          <span>{goal.targetDate}</span>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label="Delete study goal"
                      className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recently Viewed Materials */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#121824]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-sky-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recently Viewed
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateView('library')}
                className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400 whitespace-nowrap shrink-0"
              >
                View Library
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {recentMaterials.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Modules you open or study will appear here automatically.
                </p>
              ) : (
                recentMaterials.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onLaunchTool(
                        'summary',
                        `${item.title} (${item.subjectCode})`,
                        `${item.subjectCode}`,
                      )
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{item.subjectCode}</span>
                        <span className="mx-1.5">·</span>
                        <span>{item.semester}</span>
                        <span className="mx-1.5">·</span>
                        <span>{item.branch}</span>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 1. Smart Study Reminders */}
      <StudyRemindersSection
        reminders={reminders}
        sessionLogs={sessionLogs}
        dueReminders={dueReminders}
        motivationalMessage={motivationalMessage}
        onDismissMotivation={onDismissMotivation}
        onAddReminder={onAddReminder}
        onToggleReminder={onToggleReminder}
        onDeleteReminder={onDeleteReminder}
        onCompleteReminderSession={onCompleteReminderSession}
        onSnoozeReminder={onSnoozeReminder}
        onRescheduleReminder={onRescheduleReminder}
        onMarkMissedSession={onMarkMissedSession}
      />

      {/* 2. Smart Analytics & Data Visualization */}
      <SmartAnalyticsSection
        theme={theme}
        sessionLogs={sessionLogs}
        subjectActivity={subjectActivity}
        completedTaskIds={completedTaskIds}
        onLaunchQuiz={onLaunchQuiz}
        onLaunchTool={onLaunchTool}
      />

      {/* 3. AI Subject Passing Prediction: My Success Predictor */}
      <SuccessPredictorSection
        subjectActivity={subjectActivity}
        completedTaskIds={completedTaskIds}
        onQuickLogStudy={onQuickLogStudy}
        onQuickLogQuestion={onQuickLogQuestion}
        onQuickLogRevision={onQuickLogRevision}
        onLaunchTool={onLaunchTool}
        onLaunchQuiz={onLaunchQuiz}
      />

      {/* 4. CAMPUSNEX Student Achievers */}
      <StudentAchieversSection
        submittedAchieverIds={submittedAchieverIds}
        onRecordSubmittedId={onRecordSubmittedAchieverId}
      />
    </div>
  );
}
