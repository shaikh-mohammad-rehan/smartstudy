import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { AiClientError, AiErrorDetails, generateQuiz } from '../lib/aiClient';
import {
  AnswerFormat,
  GeneratedQuiz,
  QuizCount,
  QuizDifficulty,
} from '../types/campus';

interface QuizWorkbenchProps {
  initialTopic?: string;
  initialSubject?: string;
  onQuizCompleted?: (
    topic: string,
    score: number,
    total: number,
    subject?: string,
  ) => void;
}

const QUIZ_COUNTS: QuizCount[] = [5, 10, 20];
const DIFFICULTIES: QuizDifficulty[] = [
  'Foundational',
  'VTU Exam Standard',
  'Placement & GATE',
];
const QUIZ_LANGUAGES: AnswerFormat[] = ['Simple English', 'Hindi', 'Hinglish'];

const SUGGESTED_TOPICS = [
  'Binary Search Trees & AVL Rotations',
  'Deadlocks, Banker Algorithm & Paging',
  'DBMS Normalization (3NF & BCNF)',
  'ID3 Decision Trees, Entropy & SVM',
  'TCP Congestion Control & OSPF Routing',
  'Backpropagation, CNNs & LSTM Gates',
];

export function QuizWorkbench({
  initialTopic,
  initialSubject,
  onQuizCompleted,
}: QuizWorkbenchProps) {
  const [topic, setTopic] = useState(
    initialTopic || 'Binary Search Trees & Graph Traversals',
  );
  const [count, setCount] = useState<QuizCount>(5);
  const [difficulty, setDifficulty] =
    useState<QuizDifficulty>('VTU Exam Standard');
  const [format, setFormat] = useState<AnswerFormat>('Simple English');

  const [quiz, setQuiz] = useState<GeneratedQuiz | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, number>
  >({});
  const [submitted, setSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<AiErrorDetails | null>(null);
  const inFlightRef = useRef(false);
  const reportedQuizRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setTopic(initialTopic);
    }
  }, [initialTopic]);

  const handleStartQuiz = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!topic.trim() || isLoading || inFlightRef.current) return;
    inFlightRef.current = true;

    setIsLoading(true);
    setError(null);
    setSubmitted(false);
    setSelectedAnswers({});
    setCurrentIndex(0);

    try {
      const generated = await generateQuiz({
        topic: topic.trim(),
        count,
        difficulty,
        format,
        subject: initialSubject,
      });
      setQuiz(generated);
    } catch (err) {
      if (err instanceof AiClientError) {
        setError({
          message: err.message,
          code: err.code,
          retryable: err.retryable,
          retryAfterSeconds: err.retryAfterSeconds,
          quotaReason: err.quotaReason,
        });
      } else {
        setError({
          message:
            err instanceof Error
              ? err.message
              : 'Failed to generate MCQ quiz.',
          retryable: true,
        });
      }
    } finally {
      setIsLoading(false);
      inFlightRef.current = false;
    }
  };

  const handleSelectOption = (questionIdx: number, optionIdx: number) => {
    if (submitted) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionIdx]: optionIdx }));
  };

  const handleRetrySameQuiz = () => {
    setSelectedAnswers({});
    setCurrentIndex(0);
    setSubmitted(false);
    reportedQuizRef.current = null;
  };

  const handleResetToSetup = () => {
    setQuiz(null);
    setSelectedAnswers({});
    setCurrentIndex(0);
    setSubmitted(false);
    setError(null);
    reportedQuizRef.current = null;
  };

  const handleSubmitQuiz = () => {
    if (!quiz) return;
    setSubmitted(true);
    if (onQuizCompleted && reportedQuizRef.current !== quiz.id) {
      reportedQuizRef.current = quiz.id;
      let score = 0;
      quiz.questions.forEach((q, idx) => {
        if (selectedAnswers[idx] === q.correctIndex) {
          score += 1;
        }
      });
      onQuizCompleted(quiz.topic, score, quiz.questions.length, initialSubject);
    }
  };

  // Setup View
  if (!quiz) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121824]">
          <div className="flex items-start gap-3">
            <HelpCircle className="mt-0.5 h-5 w-5 text-sky-500 shrink-0" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Interactive MCQ Quiz Generator
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Generate 5, 10, or 20 VTU-calibrated multiple-choice questions with instant scoring, correct answer keys, and explanations for missed questions.
              </p>
            </div>
          </div>

          <form onSubmit={handleStartQuiz} className="mt-6 space-y-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Quiz Topic or Syllabus Module
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Enter topic (e.g. Dynamic Programming, SVM, Banker Algorithm)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <div className="flex flex-wrap gap-1.5 pt-1.5">
                {SUGGESTED_TOPICS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTopic(item)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition-colors hover:border-sky-500/60 hover:text-sky-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Question Count
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUIZ_COUNTS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCount(c)}
                      className={`rounded-lg border py-2 font-mono text-xs font-semibold transition-colors ${
                        count === c
                          ? 'border-sky-500 bg-sky-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300'
                      }`}
                    >
                      {c} Qs
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as QuizDifficulty)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Language Mode
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as AnswerFormat)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                >
                  {QUIZ_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-semibold">
                      {error.code === 'MISSING_API_KEY'
                        ? 'OpenRouter API Key Required'
                        : error.code === 'DAILY_QUOTA_EXCEEDED' ||
                            error.code === 'QUOTA_PROJECT_RESTRICTED'
                          ? 'OpenRouter Quota or Credits Exhausted'
                          : error.code === 'TPM_RATE_LIMIT' ||
                              error.code === 'RPM_RATE_LIMIT' ||
                              error.code === 'RATE_LIMITED'
                            ? 'Temporary Rate Limit Reached'
                            : 'Quiz Generation Failed'}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed">{error.message}</p>
                    {error.quotaReason && (
                      <p className="mt-1 text-[11px] opacity-80">
                        Cause: {error.quotaReason}
                      </p>
                    )}
                  </div>
                </div>
                {error.retryable && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handleStartQuiz()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:bg-[#121824] dark:text-red-300 dark:hover:bg-red-500/20 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {error.retryAfterSeconds
                        ? `Retry (${error.retryAfterSeconds}s)`
                        : 'Retry'}
                    </span>
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={!topic.trim() || isLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating {count} MCQs with AI...</span>
                </>
              ) : (
                <span>Generate {count}-Question Quiz</span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const totalQuestions = quiz.questions.length;
  const answeredCount = Object.keys(selectedAnswers).length;

  // Results & Explanations View
  if (submitted) {
    let correctCount = 0;
    quiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correctIndex) {
        correctCount += 1;
      }
    });
    const percentage = Math.round((correctCount / totalQuestions) * 100);

    let performanceTitle = 'Review Core Concepts';
    let performanceSubtext =
      'Revisit the explanations below and retry this quiz after a quick Explain from Zero session.';
    if (percentage >= 85) {
      performanceTitle = 'Distinction Ready';
      performanceSubtext =
        'Strong command of core concepts and edge-case reasoning.';
    } else if (percentage >= 65) {
      performanceTitle = 'Strong Understanding';
      performanceSubtext =
        'Solid exam readiness—review the missed questions below to lock in full marks.';
    } else if (percentage >= 45) {
      performanceTitle = 'Needs Targeted Revision';
      performanceSubtext =
        'You grasp the basics; focus on the highlighted rationales for missed items.';
    }

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Score Summary Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121824]">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Award className="h-4 w-4 text-sky-500" />
                <span>Quiz Results</span>
                <span aria-hidden="true">·</span>
                <span>{quiz.topic}</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                {performanceTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {performanceSubtext}
              </p>
            </div>

            <div className="flex items-center gap-6 border-t border-slate-200 pt-4 sm:border-t-0 sm:pt-0 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Score</div>
                <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {correctCount} / {totalQuestions}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Accuracy
                </div>
                <div className="font-mono text-2xl font-bold text-sky-600 tabular-nums dark:text-sky-400">
                  {percentage}%
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={handleRetrySameQuiz}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry Same Quiz</span>
            </button>
            <button
              type="button"
              onClick={handleResetToSetup}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <span>Generate New Quiz</span>
            </button>
          </div>
        </div>

        {/* Question-by-Question Review */}
        <div className="space-y-4">
          {quiz.questions.map((q, qIdx) => {
            const chosen = selectedAnswers[qIdx];
            const isCorrect = chosen === q.correctIndex;
            const optionLetters = ['A', 'B', 'C', 'D'];

            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#121824]"
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                    <span className="mr-2 font-mono text-slate-400">
                      Q{qIdx + 1}.
                    </span>
                    {q.question}
                  </h3>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      isCorrect
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />
                        <span>{chosen === undefined ? 'Unanswered' : 'Incorrect'}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oIdx) => {
                    const isRightOpt = oIdx === q.correctIndex;
                    const isChosenOpt = oIdx === chosen;
                    let optStyle =
                      'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300';
                    if (isRightOpt) {
                      optStyle =
                        'border-emerald-500/60 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200';
                    } else if (isChosenOpt && !isRightOpt) {
                      optStyle =
                        'border-red-500/60 bg-red-500/10 text-red-800 dark:text-red-200';
                    }

                    return (
                      <div
                        key={oIdx}
                        className={`rounded-lg border px-3 py-2 text-xs ${optStyle}`}
                      >
                        <span className="mr-2 font-mono font-semibold">
                          {optionLetters[oIdx]}.
                        </span>
                        <span>{opt}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Explanation:{' '}
                  </span>
                  {q.explanation}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Active Quiz Stage
  const currentQ = quiz.questions[currentIndex];
  const optionLetters = ['A', 'B', 'C', 'D'];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Quiz Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-[#121824]">
        <div className="text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-white">
            {quiz.topic}
          </span>
          <span className="mx-1.5">·</span>
          <span className="font-mono tabular-nums">
            Question {currentIndex + 1} of {totalQuestions}
          </span>
          <span className="mx-1.5">·</span>
          <span className="font-mono tabular-nums">
            {answeredCount} answered
          </span>
        </div>

        <button
          type="button"
          onClick={handleResetToSetup}
          className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap shrink-0"
        >
          Exit Quiz
        </button>
      </div>

      {/* Question Index Palette */}
      <div className="flex flex-wrap gap-1.5">
        {quiz.questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = selectedAnswers[idx] !== undefined;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`h-8 w-9 rounded-md border font-mono text-xs font-medium transition-colors tabular-nums ${
                isCurrent
                  ? 'border-sky-500 bg-sky-600 text-white'
                  : isAnswered
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-[#121824] dark:text-slate-400'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Question Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121824]">
        <h2 className="text-base font-semibold leading-relaxed text-slate-900 sm:text-lg dark:text-white">
          <span className="mr-2 font-mono text-sky-600 dark:text-sky-400">
            Q{currentIndex + 1}.
          </span>
          {currentQ.question}
        </h2>

        <div className="mt-5 space-y-2.5">
          {currentQ.options.map((option, optIdx) => {
            const isSelected = selectedAnswers[currentIndex] === optIdx;
            return (
              <button
                key={optIdx}
                type="button"
                onClick={() => handleSelectOption(currentIndex, optIdx)}
                className={`flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors ${
                  isSelected
                    ? 'border-sky-500 bg-sky-500/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-xs font-semibold ${
                    isSelected
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {optionLetters[optIdx]}
                </span>
                <span className="leading-relaxed">{option}</span>
              </button>
            );
          })}
        </div>

        {/* Navigation Footer */}
        <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2">
            {currentIndex < totalQuestions - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setCurrentIndex((i) => Math.min(totalQuestions - 1, i + 1))
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Submit Quiz</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
