import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  HelpCircle,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { VTU_CSE_AIML_SUBJECTS } from '../data/vtuCurriculum';
import { AiErrorDetails, streamAiResponse } from '../lib/aiClient';
import {
  AiRequestMode,
  AnswerFormat,
  ChatMessage,
  ChatTurn,
  ExamMarks,
} from '../types/campus';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onBookmarkAnswer: (title: string, subjectCode: string, format: AnswerFormat, content: string) => void;
  onOpenQuizWithTopic: (topic: string, subject?: string) => void;
}

const ANSWER_FORMATS: AnswerFormat[] = [
  'Simple English',
  'Hindi',
  'Hinglish',
  'Detailed Explanation',
  'Exam-Oriented Answer',
  'Quick Revision',
];

const EXAM_MARKS: ExamMarks[] = [2, 5, 7, 10];

interface QuickPromptPreset {
  label: string;
  mode: AiRequestMode;
  format?: AnswerFormat;
  marks?: ExamMarks;
  templatePrompt: string;
  defaultTopic: string;
}

const QUICK_PROMPTS: QuickPromptPreset[] = [
  {
    label: 'Explain from Zero',
    mode: 'explain-zero',
    format: 'Simple English',
    templatePrompt: 'Explain from zero with an everyday analogy and simple example: ',
    defaultTopic: 'Backpropagation in Neural Networks',
  },
  {
    label: 'Summarize This Topic',
    mode: 'summary',
    format: 'Simple English',
    templatePrompt: 'Summarize this topic into structured key modules and takeaways: ',
    defaultTopic: 'Database Normalization (1NF to BCNF)',
  },
  {
    label: 'Important Topics',
    mode: 'important-topics',
    format: 'Exam-Oriented Answer',
    templatePrompt: 'List the most important VTU exam topics and likely questions for: ',
    defaultTopic: 'Operating Systems Process Synchronization & Deadlocks',
  },
  {
    label: 'Generate 7-Mark Answer',
    mode: 'vtu-answer',
    format: 'Exam-Oriented Answer',
    marks: 7,
    templatePrompt: 'Write a structured 7-mark VTU exam answer for: ',
    defaultTopic: 'Dijkstra Shortest Path Algorithm with example trace',
  },
  {
    label: 'Generate MCQs',
    mode: 'chat',
    format: 'Simple English',
    templatePrompt:
      'Generate 5 VTU-level MCQ practice questions (4 options each, mark the correct answer, and explain each briefly) on: ',
    defaultTopic: 'TCP Congestion Control & Slow Start',
  },
  {
    label: 'Explain My Code',
    mode: 'code-explainer',
    format: 'Detailed Explanation',
    templatePrompt: 'Explain this code line-by-line with dry run and time/space complexity:\n\n',
    defaultTopic: `int binarySearch(int arr[], int n, int target) {\n  int low = 0, high = n - 1;\n  while (low <= high) {\n    int mid = low + (high - low) / 2;\n    if (arr[mid] == target) return mid;\n    if (arr[mid] < target) low = mid + 1;\n    else high = mid - 1;\n  }\n  return -1;\n}`,
  },
];

export function ChatWorkspace({
  messages,
  setMessages,
  onBookmarkAnswer,
  onOpenQuizWithTopic,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<AnswerFormat>('Simple English');
  const [selectedMarks, setSelectedMarks] = useState<ExamMarks>(7);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [isStreaming, setIsStreaming] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bookmarkedId, setBookmarkedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (
    rawText: string,
    overrideMode: AiRequestMode = 'chat',
    overrideFormat?: AnswerFormat,
    overrideMarks?: ExamMarks,
    retryTargetId?: string,
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed || isStreaming || inFlightRef.current) return;
    inFlightRef.current = true;

    const activeFormat = overrideFormat ?? selectedFormat;
    const activeMarks =
      overrideMarks ??
      (overrideMode === 'vtu-answer' || activeFormat === 'Exam-Oriented Answer'
        ? selectedMarks
        : undefined);

    const historySource = retryTargetId
      ? messages.slice(
          0,
          Math.max(
            0,
            messages.findIndex((m) => m.id === retryTargetId) - 1,
          ),
        )
      : messages;

    const historyTurns: ChatTurn[] = historySource
      .filter((m) => !m.error && m.text.trim().length > 0)
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    const assistantId = retryTargetId ?? `m-${Date.now() + 1}`;

    if (retryTargetId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === retryTargetId
            ? {
                ...m,
                text: '',
                error: undefined,
                errorCode: undefined,
                retryable: undefined,
                retryAfterSeconds: undefined,
                quotaReason: undefined,
                isStreaming: true,
              }
            : m,
        ),
      );
    } else {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
        mode: overrideMode,
        format: activeFormat,
        marks: activeMarks,
        timestamp: Date.now(),
      };

      const placeholderMsg: ChatMessage = {
        id: assistantId,
        role: 'model',
        text: '',
        mode: overrideMode,
        format: activeFormat,
        marks: activeMarks,
        timestamp: Date.now(),
        isStreaming: true,
        failedPrompt: trimmed,
      };

      setMessages((prev) => [...prev, userMsg, placeholderMsg]);
      setInput('');
    }

    setIsStreaming(true);
    setConfirmClear(false);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamAiResponse({
      mode: overrideMode,
      format: activeFormat,
      marks: activeMarks,
      prompt: trimmed,
      subject: selectedSubject === 'ALL' ? undefined : selectedSubject,
      history: overrideMode === 'chat' ? historyTurns : undefined,
      signal: controller.signal,
      onChunk: (delta) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: m.text + delta } : m,
          ),
        );
      },
      onDone: () => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, isStreaming: false } : m,
          ),
        );
        setIsStreaming(false);
        inFlightRef.current = false;
        abortRef.current = null;
      },
      onError: (details: AiErrorDetails) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isStreaming: false,
                  error: details.message,
                  errorCode: details.code,
                  retryable: details.retryable,
                  retryAfterSeconds: details.retryAfterSeconds,
                  quotaReason: details.quotaReason,
                  failedPrompt: m.failedPrompt ?? trimmed,
                }
              : m,
          ),
        );
        setIsStreaming(false);
        inFlightRef.current = false;
        abortRef.current = null;
      },
    });
  };

  const handleQuickPrompt = (preset: QuickPromptPreset) => {
    if (isStreaming) return;
    if (preset.format) setSelectedFormat(preset.format);
    if (preset.marks) setSelectedMarks(preset.marks);

    const current = input.trim();
    const fullPrompt = current
      ? `${preset.templatePrompt}${current}`
      : `${preset.templatePrompt}${preset.defaultTopic}`;

    void sendMessage(fullPrompt, preset.mode, preset.format, preset.marks);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleBookmark = (msg: ChatMessage, idx: number) => {
    const prevUser = messages
      .slice(0, idx)
      .reverse()
      .find((m) => m.role === 'user');
    const title = prevUser
      ? prevUser.text.slice(0, 64)
      : `Academic Note (${new Date(msg.timestamp).toLocaleTimeString()})`;
    onBookmarkAnswer(
      title,
      selectedSubject === 'ALL' ? 'CHAT' : selectedSubject.split(' ')[0],
      msg.format,
      msg.text,
    );
    setBookmarkedId(msg.id);
    window.setTimeout(() => setBookmarkedId(null), 2000);
  };

  const handleClearChat = () => {
    if (isStreaming) handleStop();
    setMessages([]);
    setConfirmClear(false);
  };

  const showMarksSelector = selectedFormat === 'Exam-Oriented Answer';

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[540px] flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#121824]">
      {/* Chat Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label="Subject context"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200"
          >
            <option value="ALL">All CSE &amp; AI/ML Subjects</option>
            {VTU_CSE_AIML_SUBJECTS.map((s) => (
              <option key={s.code} value={`${s.code} ${s.title}`}>
                {s.code} · {s.title}
              </option>
            ))}
          </select>

          <select
            value={selectedFormat}
            onChange={(e) => setSelectedFormat(e.target.value as AnswerFormat)}
            aria-label="Answer format"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200"
          >
            {ANSWER_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>
                Format: {fmt}
              </option>
            ))}
          </select>

          {showMarksSelector && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-[#0B0F17]">
              {EXAM_MARKS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMarks(m)}
                  className={`rounded-md px-2 py-1 text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedMarks === m
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {m}M
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clear Chat with Confirmation */}
        <div className="flex items-center gap-2">
          {messages.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-500/40 hover:text-red-500 dark:border-slate-700 dark:text-slate-300 dark:hover:text-red-400 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Clear session?
              </span>
              <button
                type="button"
                onClick={handleClearChat}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-500 whitespace-nowrap shrink-0"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Conversation Area */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              CAMPUSNEX Academic Chat
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Ask any VTU Computer Science or AI/ML question, paste code for complexity analysis, or switch answer format between Simple English, Hindi, Hinglish, and Exam-Oriented structures.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {QUICK_PROMPTS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleQuickPrompt(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-500/60 hover:text-sky-600 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200 dark:hover:border-sky-500/60 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-4 py-3 sm:max-w-[85%] ${
                      isUser
                        ? 'bg-sky-600 text-white'
                        : 'w-full border border-slate-200 bg-slate-50/70 text-slate-900 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-100'
                    }`}
                  >
                    <div
                      className={`mb-1.5 flex items-center justify-between gap-4 text-[11px] ${
                        isUser
                          ? 'text-sky-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">
                          {isUser ? 'You' : 'CAMPUSNEX'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.format}</span>
                        {msg.marks && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{msg.marks} Marks</span>
                          </>
                        )}
                      </div>

                      {!isUser && !msg.isStreaming && msg.text && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookmark(msg, idx)}
                            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <Bookmark className="h-3 w-3" />
                            <span>{bookmarkedId === msg.id ? 'Saved' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const prevUser = messages
                                .slice(0, idx)
                                .reverse()
                                .find((m) => m.role === 'user');
                              onOpenQuizWithTopic(
                                prevUser?.text.slice(0, 120) || 'VTU Computer Science',
                                selectedSubject === 'ALL' ? undefined : selectedSubject,
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-sky-600 transition-colors hover:bg-sky-500/10 dark:text-sky-400 whitespace-nowrap shrink-0"
                          >
                            <HelpCircle className="h-3 w-3" />
                            <span>Quiz</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {isUser ? (
                      <div className="whitespace-pre-wrap text-[15px] leading-relaxed">
                        {msg.text}
                      </div>
                    ) : msg.error ? (
                      <div className="flex items-start justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <div>
                            <div className="font-semibold">
                              {msg.errorCode === 'MISSING_API_KEY'
                                ? 'OpenRouter API Key Missing'
                                : msg.errorCode === 'DAILY_QUOTA_EXCEEDED' ||
                                    msg.errorCode === 'QUOTA_PROJECT_RESTRICTED'
                                  ? 'OpenRouter Quota or Credits Exhausted'
                                  : msg.errorCode === 'TPM_RATE_LIMIT' ||
                                      msg.errorCode === 'RPM_RATE_LIMIT' ||
                                      msg.errorCode === 'RATE_LIMITED'
                                    ? 'Temporary Rate Limit Reached'
                                    : 'AI Request Error'}
                            </div>
                            <p className="mt-0.5 text-xs leading-relaxed">{msg.error}</p>
                            {msg.quotaReason && (
                              <p className="mt-1 text-[11px] opacity-80">
                                Cause: {msg.quotaReason}
                              </p>
                            )}
                          </div>
                        </div>
                        {msg.retryable !== false && msg.failedPrompt && (
                          <button
                            type="button"
                            disabled={isStreaming}
                            onClick={() =>
                              void sendMessage(
                                msg.failedPrompt!,
                                msg.mode,
                                msg.format,
                                msg.marks,
                                msg.id,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 dark:bg-[#121824] dark:text-red-300 dark:hover:bg-red-500/20 whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>
                              {msg.retryAfterSeconds
                                ? `Retry (${msg.retryAfterSeconds}s)`
                                : 'Retry'}
                            </span>
                          </button>
                        )}
                      </div>
                    ) : msg.text ? (
                      <MarkdownRenderer content={msg.text} />
                    ) : (
                      <div className="flex items-center gap-1.5 py-2" aria-label="Generating response">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.3s]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.15s]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500" />
                        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                          Thinking and writing...
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Quick Prompts Bar + Composer */}
      <div className="border-t border-slate-200 p-3 sm:p-4 dark:border-slate-800">
        {messages.length > 0 && (
          <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {QUICK_PROMPTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={isStreaming}
                onClick={() => handleQuickPrompt(preset)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-sky-500/50 hover:text-sky-600 disabled:opacity-50 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-300 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Ask a VTU CSE / AI&ML question, paste syllabus text, or drop code to explain... (Enter to send)"
            className="max-h-36 min-h-[52px] flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex h-[52px] items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-4 text-sm font-medium text-red-600 transition-colors hover:bg-red-500/20 dark:text-red-400 whitespace-nowrap shrink-0"
            >
              <Square className="h-4 w-4 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-[52px] items-center gap-1.5 rounded-lg bg-sky-600 px-4 text-sm font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
