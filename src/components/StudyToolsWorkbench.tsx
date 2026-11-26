import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Code2,
  Copy,
  FileText,
  GraduationCap,
  ListChecks,
  RotateCcw,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import { AiErrorDetails, streamAiResponse } from '../lib/aiClient';
import { AnswerFormat, ExamMarks, StudyToolMode } from '../types/campus';
import { MarkdownRenderer } from './MarkdownRenderer';

interface StudyToolsWorkbenchProps {
  activeTool: StudyToolMode;
  onSelectTool: (tool: StudyToolMode) => void;
  prefillPrompt?: string;
  prefillSubject?: string;
  prefillFormat?: AnswerFormat;
  onBookmarkOutput: (
    title: string,
    subjectCode: string,
    format: AnswerFormat,
    content: string,
  ) => void;
  onToolCompleted?: (
    tool: StudyToolMode,
    prompt: string,
    subject?: string,
  ) => void;
}

const TOOL_TABS: Array<{
  id: StudyToolMode;
  label: string;
  description: string;
  placeholder: string;
  icon: typeof Sparkles;
}> = [
  {
    id: 'explain-zero',
    label: 'Explain from Zero',
    description: 'Build intuition from first principles using analogies and beginner-friendly steps.',
    placeholder: 'Enter a topic you want explained from scratch (e.g. Virtual Memory Paging, Gradient Descent)...',
    icon: Sparkles,
  },
  {
    id: 'summary',
    label: 'Chapter Summary',
    description: 'Paste chapter text or enter a VTU module topic to generate a structured summary.',
    placeholder: 'Paste textbook notes or type a module name (e.g. Module 2: Normalization & 2PL in DBMS)...',
    icon: FileText,
  },
  {
    id: 'important-topics',
    label: 'Important Topics',
    description: 'Extract high-probability exam questions, derivations, and numerical priorities.',
    placeholder: 'Enter subject or syllabus unit (e.g. BCS401 Dynamic Programming & Greedy Algorithms)...',
    icon: ListChecks,
  },
  {
    id: 'vtu-answer',
    label: 'VTU Exam Answer',
    description: 'Generate mark-calibrated answers (2, 5, 7, or 10 marks) ready for VTU answer sheets.',
    placeholder: 'Enter a VTU exam question (e.g. Explain Banker algorithm with safety sequence example)...',
    icon: GraduationCap,
  },
  {
    id: 'code-explainer',
    label: 'Code Explainer',
    description: 'Get line-by-line walkthroughs, dry runs, edge cases, and Big-O complexity.',
    placeholder: 'Paste your C, C++, Python, Java, or SQL code here...',
    icon: Code2,
  },
  {
    id: 'quick-revision',
    label: 'Quick Revision Notes',
    description: 'Ultra-scannable formulas, definitions, comparisons, and recall hooks.',
    placeholder: 'Enter topic for rapid revision cheat-sheet (e.g. Sorting Algorithms & Complexity)...',
    icon: Zap,
  },
];

const ANSWER_FORMATS: AnswerFormat[] = [
  'Simple English',
  'Hindi',
  'Hinglish',
  'Detailed Explanation',
  'Exam-Oriented Answer',
  'Quick Revision',
];

const EXAM_MARKS: ExamMarks[] = [2, 5, 7, 10];
const CODE_LANGUAGES = ['C', 'Python', 'C++', 'Java', 'SQL', 'JavaScript'];

export function StudyToolsWorkbench({
  activeTool,
  onSelectTool,
  prefillPrompt,
  prefillSubject,
  prefillFormat,
  onBookmarkOutput,
  onToolCompleted,
}: StudyToolsWorkbenchProps) {
  const [promptInput, setPromptInput] = useState(prefillPrompt ?? '');
  const [subject, setSubject] = useState(prefillSubject ?? 'BCS304 - Data Structures & Applications');
  const [format, setFormat] = useState<AnswerFormat>(
    prefillFormat ?? (activeTool === 'vtu-answer' ? 'Exam-Oriented Answer' : 'Simple English'),
  );
  const [marks, setMarks] = useState<ExamMarks>(7);
  const [codeLanguage, setCodeLanguage] = useState('C');
  const [output, setOutput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<AiErrorDetails | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (prefillPrompt !== undefined) {
      setPromptInput(prefillPrompt);
    }
  }, [prefillPrompt]);

  useEffect(() => {
    if (prefillSubject) {
      setSubject(prefillSubject);
    }
  }, [prefillSubject]);

  useEffect(() => {
    if (prefillFormat) {
      setFormat(prefillFormat);
    } else if (activeTool === 'vtu-answer') {
      setFormat('Exam-Oriented Answer');
    } else if (activeTool === 'quick-revision') {
      setFormat('Quick Revision');
    }
  }, [activeTool, prefillFormat]);

  const currentMeta = TOOL_TABS.find((t) => t.id === activeTool) ?? TOOL_TABS[0];

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!promptInput.trim() || isStreaming || inFlightRef.current) return;
    inFlightRef.current = true;

    setOutput('');
    setError(null);
    setSaved(false);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const effectiveMarks =
      activeTool === 'vtu-answer' || format === 'Exam-Oriented Answer'
        ? marks
        : undefined;

    await streamAiResponse({
      mode: activeTool,
      format,
      marks: effectiveMarks,
      prompt: promptInput.trim(),
      subject,
      codeLanguage: activeTool === 'code-explainer' ? codeLanguage : undefined,
      signal: controller.signal,
      onChunk: (delta) => {
        setOutput((prev) => prev + delta);
      },
      onDone: () => {
        setIsStreaming(false);
        inFlightRef.current = false;
        abortRef.current = null;
        onToolCompleted?.(activeTool, promptInput.trim(), subject);
      },
      onError: (details) => {
        setIsStreaming(false);
        inFlightRef.current = false;
        setError(details);
        abortRef.current = null;
      },
    });
  };

  const handleCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveBookmark = () => {
    if (!output) return;
    const title = `${currentMeta.label}: ${promptInput.trim().slice(0, 56)}`;
    onBookmarkOutput(title, subject.split(' ')[0] || 'STUDY', format, output);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const showMarksBar =
    activeTool === 'vtu-answer' || format === 'Exam-Oriented Answer';

  return (
    <div className="space-y-5">
      {/* Tool Switcher Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#121824]">
        {TOOL_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeTool;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTool(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Split: Input Controls + Live Streaming Output */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Input Form (5 cols) */}
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#121824]"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {currentMeta.label}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {currentMeta.description}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Subject Context
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            >
              {VTU_CSE_AIML_SUBJECTS.map((s) => (
                <option key={s.code} value={`${s.code} - ${s.title}`}>
                  {s.code} · {s.title}
                </option>
              ))}
              <option value="General Computer Science & AI/ML">
                General Computer Science &amp; AI/ML
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Answer Format &amp; Language
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {ANSWER_FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors truncate ${
                    format === fmt
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          {showMarksBar && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                VTU Exam Mark Depth
              </label>
              <div className="grid grid-cols-4 gap-2">
                {EXAM_MARKS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMarks(m)}
                    className={`rounded-lg border py-2 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
                      marks === m
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300'
                    }`}
                  >
                    {m} Marks
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'code-explainer' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Programming Language
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CODE_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setCodeLanguage(lang)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                      codeLanguage === lang
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {activeTool === 'code-explainer' ? 'Code Snippet' : 'Topic, Question, or Notes'}
            </label>
            <textarea
              rows={activeTool === 'code-explainer' ? 8 : 5}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={currentMeta.placeholder}
              className={`w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 ${
                activeTool === 'code-explainer' ? 'font-mono text-[13px]' : ''
              }`}
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            {isStreaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-500/20 dark:text-red-400"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>Stop Generating</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!promptInput.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Generate {currentMeta.label}</span>
              </button>
            )}
          </div>
        </form>

        {/* Output Panel (7 cols) */}
        <div className="flex min-h-[460px] flex-col rounded-xl border border-slate-200 bg-white lg:col-span-7 dark:border-slate-800 dark:bg-[#121824]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white">
                Generated Output
              </span>
              <span aria-hidden="true">·</span>
              <span>{format}</span>
              {showMarksBar && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{marks} Marks</span>
                </>
              )}
            </div>

            {output && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSaveBookmark}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>{saved ? 'Bookmarked' : 'Bookmark'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {error ? (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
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
                            : 'Unable to Generate Response'}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed">{error.message}</p>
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
                    disabled={isStreaming}
                    onClick={() => void handleGenerate()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:bg-[#121824] dark:text-red-300 dark:hover:bg-red-500/20 whitespace-nowrap shrink-0"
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
            ) : output ? (
              <div className="space-y-3">
                <MarkdownRenderer content={output} />
                {isStreaming && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-sky-500">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />
                    <span>Streaming live...</span>
                  </div>
                )}
              </div>
            ) : isStreaming ? (
              <div className="flex h-full items-center justify-center py-16">
                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500" />
                  <span className="ml-2">Preparing structured response...</span>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
                  Select your answer format on the left and enter a topic, syllabus module, or code snippet to stream a live AI response.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
