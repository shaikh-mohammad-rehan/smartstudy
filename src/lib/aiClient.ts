import {
  AiRequestMode,
  AnswerFormat,
  ApiHealthStatus,
  ChatTurn,
  ExamMarks,
  GeneratedQuiz,
  QuizCount,
  QuizDifficulty,
} from '../types/campus';

export interface AiErrorDetails {
  message: string;
  code?: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  quotaReason?: string;
}

export class AiClientError extends Error {
  code?: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  quotaReason?: string;

  constructor(details: AiErrorDetails) {
    super(details.message);
    this.name = 'AiClientError';
    this.code = details.code;
    this.retryable = details.retryable;
    this.retryAfterSeconds = details.retryAfterSeconds;
    this.quotaReason = details.quotaReason;
  }
}

export async function fetchHealthStatus(): Promise<ApiHealthStatus> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Unable to reach the CAMPUSNEX backend server.');
  }
  return (await res.json()) as ApiHealthStatus;
}

export interface StreamAiOptions {
  mode: AiRequestMode;
  format: AnswerFormat;
  marks?: ExamMarks;
  prompt: string;
  subject?: string;
  codeLanguage?: string;
  history?: ChatTurn[];
  signal?: AbortSignal;
  onChunk: (deltaText: string) => void;
  onDone: () => void;
  onError: (details: AiErrorDetails) => void;
}

export async function streamAiResponse(options: StreamAiOptions): Promise<void> {
  const {
    mode,
    format,
    marks,
    prompt,
    subject,
    codeLanguage,
    history,
    signal,
    onChunk,
    onDone,
    onError,
  } = options;

  let response: Response;
  try {
    response = await fetch('/api/ai/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        format,
        marks,
        prompt,
        subject,
        codeLanguage,
        history,
      }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) {
      onDone();
      return;
    }
    const msg =
      err instanceof Error && err.message
        ? `Network error: ${err.message}`
        : 'Unable to connect to the server. Please check your connection.';
    onError({ message: msg, code: 'NETWORK_ERROR', retryable: true });
    return;
  }

  if (!response.ok) {
    const headerRetryAfter = Number(response.headers.get('Retry-After'));
    try {
      const payload = (await response.json()) as {
        error?: string;
        code?: string;
        retryable?: boolean;
        retryAfterSeconds?: number;
        quotaReason?: string;
      };
      onError({
        message:
          payload.error || `Request failed with status ${response.status}.`,
        code: payload.code,
        retryable: payload.retryable ?? response.status >= 500,
        retryAfterSeconds:
          payload.retryAfterSeconds ??
          (Number.isFinite(headerRetryAfter) && headerRetryAfter > 0
            ? headerRetryAfter
            : undefined),
        quotaReason: payload.quotaReason,
      });
    } catch {
      onError({
        message: `Request failed with status ${response.status}.`,
        code: 'HTTP_ERROR',
        retryable: response.status >= 500 || response.status === 429,
        retryAfterSeconds:
          Number.isFinite(headerRetryAfter) && headerRetryAfter > 0
            ? headerRetryAfter
            : undefined,
      });
    }
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    onError({
      message: 'Streaming is not supported by this browser response.',
      code: 'STREAM_UNAVAILABLE',
      retryable: true,
    });
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonPart = trimmed.slice(5).trim();
        if (!jsonPart) continue;

        try {
          const event = JSON.parse(jsonPart) as {
            text?: string;
            done?: boolean;
            error?: string;
            code?: string;
            retryable?: boolean;
            retryAfterSeconds?: number;
            quotaReason?: string;
          };

          if (event.error) {
            onError({
              message: event.error,
              code: event.code,
              retryable: event.retryable ?? false,
              retryAfterSeconds: event.retryAfterSeconds,
              quotaReason: event.quotaReason,
            });
            return;
          }
          if (event.text) {
            onChunk(event.text);
          }
          if (event.done) {
            onDone();
            return;
          }
        } catch {
          // Ignore incomplete SSE JSON line
        }
      }
    }
    onDone();
  } catch (err) {
    if (signal?.aborted) {
      onDone();
      return;
    }
    onError({
      message:
        err instanceof Error ? err.message : 'Stream interrupted unexpectedly.',
      code: 'STREAM_INTERRUPTED',
      retryable: true,
    });
  } finally {
    reader.releaseLock();
  }
}

export interface GenerateQuizOptions {
  topic: string;
  count: QuizCount;
  difficulty: QuizDifficulty;
  format: AnswerFormat;
  subject?: string;
}

export async function generateQuiz(
  options: GenerateQuizOptions,
): Promise<GeneratedQuiz> {
  const response = await fetch('/api/ai/quiz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });

  const headerRetryAfter = Number(response.headers.get('Retry-After'));
  const payload = (await response.json()) as {
    error?: string;
    code?: string;
    retryable?: boolean;
    retryAfterSeconds?: number;
    quotaReason?: string;
    topic?: string;
    count?: QuizCount;
    difficulty?: QuizDifficulty;
    format?: AnswerFormat;
    questions?: GeneratedQuiz['questions'];
  };

  if (!response.ok) {
    throw new AiClientError({
      message: payload.error || 'Failed to generate quiz.',
      code: payload.code,
      retryable: payload.retryable ?? response.status >= 500,
      retryAfterSeconds:
        payload.retryAfterSeconds ??
        (Number.isFinite(headerRetryAfter) && headerRetryAfter > 0
          ? headerRetryAfter
          : undefined),
      quotaReason: payload.quotaReason,
    });
  }

  return {
    id: `quiz-${Date.now()}`,
    topic: payload.topic ?? options.topic,
    count: (payload.count ?? options.count) as QuizCount,
    difficulty: (payload.difficulty ?? options.difficulty) as QuizDifficulty,
    format: (payload.format ?? options.format) as AnswerFormat,
    questions: payload.questions ?? [],
    createdAt: Date.now(),
  };
}
