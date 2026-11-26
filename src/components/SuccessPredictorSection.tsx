import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  CheckCircle2,
  Compass,
  Gauge,
  HelpCircle,
  Info,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import { evaluateSubjectReadiness } from '../lib/predictor';
import {
  AnswerFormat,
  ReadinessCategory,
  StudyToolMode,
  SubjectActivity,
} from '../types/campus';

interface SuccessPredictorSectionProps {
  subjectActivity: Record<string, SubjectActivity>;
  completedTaskIds: string[];
  onQuickLogStudy: (subjectCode: string, minutes: number) => void;
  onQuickLogQuestion: (subjectCode: string) => void;
  onQuickLogRevision: (subjectCode: string) => void;
  onLaunchTool: (
    tool: StudyToolMode,
    prefillPrompt?: string,
    subjectLabel?: string,
    format?: AnswerFormat,
  ) => void;
  onLaunchQuiz: (topic: string, subjectLabel?: string) => void;
}

function getCategoryStyles(category: ReadinessCategory): {
  textClass: string;
  barClass: string;
  Icon: typeof Info;
} {
  switch (category) {
    case 'Well Prepared':
      return {
        textClass: 'text-emerald-600 dark:text-emerald-400',
        barClass: 'bg-emerald-500',
        Icon: CheckCircle2,
      };
    case 'Almost Ready':
      return {
        textClass: 'text-sky-600 dark:text-sky-400',
        barClass: 'bg-sky-500',
        Icon: TrendingUp,
      };
    case 'Developing':
      return {
        textClass: 'text-amber-600 dark:text-amber-400',
        barClass: 'bg-amber-500',
        Icon: Compass,
      };
    case 'Needs Improvement':
      return {
        textClass: 'text-rose-600 dark:text-rose-400',
        barClass: 'bg-rose-500',
        Icon: AlertCircle,
      };
    default:
      return {
        textClass: 'text-slate-500 dark:text-slate-400',
        barClass: 'bg-slate-400 dark:bg-slate-600',
        Icon: Info,
      };
  }
}

export function SuccessPredictorSection({
  subjectActivity,
  completedTaskIds,
  onQuickLogStudy,
  onQuickLogQuestion,
  onQuickLogRevision,
  onLaunchTool,
  onLaunchQuiz,
}: SuccessPredictorSectionProps) {
  const [branchFilter, setBranchFilter] = useState<'ALL' | 'CSE' | 'AI & ML'>('ALL');

  const predictions = useMemo(() => {
    return VTU_CSE_AIML_SUBJECTS.filter(
      (s) => branchFilter === 'ALL' || s.branch === branchFilter,
    ).map((subject) =>
      evaluateSubjectReadiness(
        subject,
        subjectActivity[subject.code],
        completedTaskIds,
      ),
    );
  }, [branchFilter, completedTaskIds, subjectActivity]);

  const trackedCount = predictions.filter((p) => p.hasEnoughData).length;

  return (
    <section
      id="my-success-predictor"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#121824]"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-sky-500" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              My Success Predictor
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preparation-based passing-readiness estimate from your study hours, sessions, practiced VTU questions, MCQ quiz scores, revisions, and module progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {trackedCount}/{predictions.length} subjects with data
          </span>
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80">
            {(['ALL', 'CSE', 'AI & ML'] as const).map((branch) => (
              <button
                key={branch}
                type="button"
                onClick={() => setBranchFilter(branch)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  branchFilter === branch
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#121824] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {branch === 'ALL' ? 'All' : branch}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mandatory Accuracy & Transparency Disclaimer */}
      <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-white">
            Preparation Estimate Notice:
          </strong>{' '}
          This indicator is a preparation-based estimate, not an actual exam result or scientifically validated passing probability. Study time alone cannot predict whether you will pass, and no marks or exam outcomes are guaranteed. Estimates update automatically as you complete study sessions and quizzes.
        </p>
      </div>

      {/* Subject Prediction Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        {predictions.map((pred) => {
          const { textClass, barClass, Icon } = getCategoryStyles(pred.category);
          const firstModule = pred.subject.modules[0];

          return (
            <div
              key={pred.subject.code}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-[#0B0F17]"
            >
              <div className="space-y-3">
                {/* Title & Category */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                        {pred.subject.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{pred.subject.semester}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pred.subject.branch}</span>
                    </div>
                    <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {pred.subject.title}
                    </h3>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${textClass}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{pred.category}</span>
                  </div>
                </div>

                {/* Estimated Passing-Readiness Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">
                      Estimated Passing-Readiness
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                      {pred.hasEnoughData && pred.readinessPercent !== null
                        ? `${pred.readinessPercent}%`
                        : 'Not enough data yet'}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                      style={{
                        width: `${pred.hasEnoughData && pred.readinessPercent !== null ? pred.readinessPercent : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Metrics Strip */}
                <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-[#121824]">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Study Hours
                    </div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                      {pred.totalStudyHours}h ({pred.sessionsCompleted} sess)
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Quiz Avg
                    </div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                      {pred.quizAveragePercent !== null
                        ? `${pred.quizAveragePercent}% (${pred.quizzesTaken})`
                        : 'No quiz yet'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Prep Signals
                    </div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                      {pred.importantQuestionsPracticed}Q · {pred.revisionCount}R · {pred.modulesCompleted}/{pred.totalModules}M
                    </div>
                  </div>
                </div>

                {/* Personalized Suggestion */}
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {pred.suggestion}
                </p>
              </div>

              {/* Action Row */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onQuickLogStudy(pred.subject.code, 30)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3 text-sky-500" />
                    <span>30m Study</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickLogQuestion(pred.subject.code)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3 text-sky-500" />
                    <span>1 Question</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickLogRevision(pred.subject.code)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#121824] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3 w-3 text-sky-500" />
                    <span>1 Revision</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {firstModule && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchTool(
                          'vtu-answer',
                          firstModule.sampleQuestion,
                          `${pred.subject.code} - ${pred.subject.title}`,
                          'Exam-Oriented Answer',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <BookCheck className="h-3 w-3 text-sky-500" />
                      <span>Practise</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchQuiz(
                        `${pred.subject.title}: ${firstModule?.topics.slice(0, 2).join(', ') ?? pred.subject.code}`,
                        `${pred.subject.code} - ${pred.subject.title}`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap"
                  >
                    <HelpCircle className="h-3 w-3" />
                    <span>Quiz</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
