import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import {
  CampusSubject,
  ReadinessCategory,
  SubjectActivity,
} from '../types/campus';

export interface SubjectPrediction {
  subject: CampusSubject;
  totalStudyHours: number;
  sessionsCompleted: number;
  importantQuestionsPracticed: number;
  revisionCount: number;
  modulesCompleted: number;
  totalModules: number;
  quizAveragePercent: number | null;
  quizzesTaken: number;
  hasEnoughData: boolean;
  readinessPercent: number | null;
  category: ReadinessCategory;
  suggestion: string;
}

export function resolveSubjectCodeFromText(text?: string): string | null {
  if (!text) return null;
  const upper = text.toUpperCase();
  for (const sub of VTU_CSE_AIML_SUBJECTS) {
    if (
      upper.includes(sub.code.toUpperCase()) ||
      upper.includes(sub.title.toUpperCase())
    ) {
      return sub.code;
    }
  }
  if (upper.includes('STACK') || upper.includes('QUEUE') || upper.includes('LINKED LIST') || upper.includes('BST') || upper.includes('TREE')) {
    return 'BCS304';
  }
  if (upper.includes('DIJKSTRA') || upper.includes('KNAPSACK') || upper.includes('DYNAMIC PROGRAMMING') || upper.includes('ALGORITHM')) {
    return 'BCS401';
  }
  if (upper.includes('NORMALIZATION') || upper.includes('BCNF') || upper.includes('DBMS') || upper.includes('SQL') || upper.includes('2PL')) {
    return 'BCS403';
  }
  if (upper.includes('DEADLOCK') || upper.includes('BANKER') || upper.includes('PAGING') || upper.includes('SEMAPHORE') || upper.includes('OPERATING SYSTEM')) {
    return 'BCS405A';
  }
  if (upper.includes('TCP') || upper.includes('OSPF') || upper.includes('ROUTING') || upper.includes('SUBNET')) {
    return 'BCS502';
  }
  if (upper.includes('ID3') || upper.includes('ENTROPY') || upper.includes('SVM') || upper.includes('NAIVE BAYES') || upper.includes('MACHINE LEARNING')) {
    return 'BAI601';
  }
  if (upper.includes('BACKPROPAGATION') || upper.includes('LSTM') || upper.includes('CNN') || upper.includes('NEURAL')) {
    return 'BAI602';
  }
  if (upper.includes('CYCLOMATIC') || upper.includes('AGILE') || upper.includes('COCOMO') || upper.includes('SOFTWARE ENGINEERING')) {
    return 'BCS501';
  }
  return null;
}

export function evaluateSubjectReadiness(
  subject: CampusSubject,
  activity: SubjectActivity | undefined,
  completedTaskIds: string[],
): SubjectPrediction {
  const totalStudyMinutes = activity?.totalStudyMinutes ?? 0;
  const totalStudyHours = Math.round((totalStudyMinutes / 60) * 10) / 10;
  const sessionsCompleted = activity?.sessionsCompleted ?? 0;
  const importantQuestionsPracticed =
    activity?.importantQuestionsPracticed ?? 0;
  const revisionCount = activity?.revisionCount ?? 0;
  const quizScores = activity?.quizScores ?? [];

  const totalModules = subject.modules.length;
  const modulesCompleted = subject.modules.filter((m) =>
    completedTaskIds.includes(m.id),
  ).length;

  const quizzesTaken = quizScores.length;
  const quizAveragePercent =
    quizzesTaken > 0
      ? Math.round(
          quizScores.reduce((sum, q) => sum + q.percentage, 0) / quizzesTaken,
        )
      : null;

  // Require meaningful multi-signal or repeated activity before estimating readiness
  const signalCount =
    (totalStudyMinutes >= 15 ? 1 : 0) +
    (sessionsCompleted >= 1 ? 1 : 0) +
    (importantQuestionsPracticed >= 1 ? 1 : 0) +
    (quizzesTaken >= 1 ? 1 : 0) +
    (revisionCount >= 1 ? 1 : 0) +
    (modulesCompleted >= 1 ? 1 : 0);

  const hasEnoughData = signalCount >= 2 || quizzesTaken >= 1 || totalStudyMinutes >= 30;

  if (!hasEnoughData) {
    const firstTopic = subject.modules[0]?.topics[0] ?? subject.title;
    return {
      subject,
      totalStudyHours,
      sessionsCompleted,
      importantQuestionsPracticed,
      revisionCount,
      modulesCompleted,
      totalModules,
      quizAveragePercent,
      quizzesTaken,
      hasEnoughData: false,
      readinessPercent: null,
      category: 'Not enough data yet',
      suggestion: `Log a study session, practise ${firstTopic}, or take a quick MCQ quiz in ${subject.code} to start estimating preparation readiness.`,
    };
  }

  // Weighted preparation readiness score (strictly reflects logged preparation signals, not guaranteed exam probability)
  const moduleRatio = totalModules > 0 ? modulesCompleted / totalModules : 0;
  const studyHoursScore = Math.min(1, totalStudyMinutes / 240); // 4h target benchmark per subject block
  const sessionsScore = Math.min(1, sessionsCompleted / 5);
  const questionScore = Math.min(1, importantQuestionsPracticed / 6);
  const revisionScore = Math.min(1, revisionCount / 4);
  const quizScoreNormalized =
    quizAveragePercent !== null ? quizAveragePercent / 100 : 0.25; // Conservative placeholder if no quiz taken yet

  // Cap upper readiness if student has never verified understanding via a quiz
  let rawScore =
    (moduleRatio * 0.22 +
      quizScoreNormalized * 0.30 +
      studyHoursScore * 0.16 +
      sessionsScore * 0.10 +
      questionScore * 0.12 +
      revisionScore * 0.10) *
    100;

  if (quizzesTaken === 0) {
    rawScore = Math.min(rawScore, 68);
  }

  const readinessPercent = Math.max(5, Math.min(96, Math.round(rawScore)));

  let category: ReadinessCategory = 'Needs Improvement';
  if (readinessPercent >= 85) {
    category = 'Well Prepared';
  } else if (readinessPercent >= 65) {
    category = 'Almost Ready';
  } else if (readinessPercent >= 40) {
    category = 'Developing';
  }

  const weakModule =
    subject.modules.find((m) => !completedTaskIds.includes(m.id)) ??
    subject.modules[0];
  const focusTopic = weakModule?.topics[0] ?? subject.title;

  let suggestion = '';
  if (quizzesTaken === 0) {
    suggestion = `Your ${subject.code} study log is growing, but you have not taken an MCQ quiz yet. Practise ${focusTopic} and take a 5 or 10-question quiz to test recall.`;
  } else if (quizAveragePercent !== null && quizAveragePercent < 60) {
    suggestion = `Your ${subject.code} quiz average is ${quizAveragePercent}%. Revisit ${focusTopic} with Explain from Zero and retake a quiz before moving on.`;
  } else if (importantQuestionsPracticed < 3) {
    suggestion = `Your ${subject.code} preparation is ${category.toLowerCase()}. Practise 7-mark VTU exam questions on ${focusTopic} to strengthen written structure.`;
  } else if (revisionCount < 2) {
    suggestion = `Good progress in ${subject.code}. Generate Quick Revision Notes for ${weakModule?.title ?? subject.title} to sharpen retention.`;
  } else if (modulesCompleted < totalModules) {
    suggestion = `Keep momentum in ${subject.code}—focus next on Module ${weakModule.moduleNumber}: ${weakModule.title} and verify with a fresh quiz.`;
  } else {
    suggestion = `Consistent preparation across ${subject.code}. Continue spaced revision and timed 10-mark question drills to stay sharp.`;
  }

  return {
    subject,
    totalStudyHours,
    sessionsCompleted,
    importantQuestionsPracticed,
    revisionCount,
    modulesCompleted,
    totalModules,
    quizAveragePercent,
    quizzesTaken,
    hasEnoughData: true,
    readinessPercent,
    category,
    suggestion,
  };
}
