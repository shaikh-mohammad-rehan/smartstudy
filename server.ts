import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ALLOWED_FORMATS,
  ALLOWED_MARKS,
  ALLOWED_MODES,
  buildSystemInstruction,
  ServerAiMode,
  ServerAnswerFormat,
  ServerExamMarks,
} from './server/aiPrompts.js';
import {
  authenticateOrClaimAdmin,
  deleteAchieverEntry,
  getAdminConfigStatus,
  getAllAchieversForAdmin,
  getPendingSubmissionsForIds,
  getPublicAchievers,
  isValidAdminToken,
  sanitizePhotoUrl,
  submitAchieverEntry,
  verifyAchieverEntry,
} from './server/achieversStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';
const PORT = Number(process.env.PORT) || 3000;
const MAX_PROMPT_LENGTH = 12000;
const MAX_HISTORY_TURNS = 16;

// In-memory sliding window rate limiter: 20 AI requests per 60 seconds per client IP
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
const MIN_REQUEST_INTERVAL_MS = 800;
const rateBuckets = new Map<string, number[]>();
const lastRequestAt = new Map<string, number>();
const activeClientRequests = new Map<string, number>();

function getOpenRouterApiKey(): string | null {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key || key === 'MY_OPENROUTER_API_KEY') {
    return null;
  }
  return key;
}

function getOpenRouterModel(): string {
  const configured = process.env.OPENROUTER_MODEL?.trim();
  return configured || DEFAULT_OPENROUTER_MODEL;
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'local-client';
}

function aiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const key = getClientKey(req);
  const now = Date.now();

  const prevAt = lastRequestAt.get(key) ?? 0;
  if (now - prevAt < MIN_REQUEST_INTERVAL_MS) {
    res.setHeader('Retry-After', '2');
    res.status(429).json({
      code: 'THROTTLED',
      retryable: true,
      retryAfterSeconds: 2,
      error: 'Please wait a moment before sending another request.',
    });
    return;
  }

  const inFlight = activeClientRequests.get(key) ?? 0;
  if (inFlight >= 2) {
    res.setHeader('Retry-After', '3');
    res.status(429).json({
      code: 'REQUEST_IN_PROGRESS',
      retryable: true,
      retryAfterSeconds: 3,
      error: 'An AI request is already running. Please wait for it to finish.',
    });
    return;
  }

  const timestamps = (rateBuckets.get(key) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS,
  );

  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000),
    );
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      code: 'RATE_LIMITED',
      retryable: true,
      retryAfterSeconds: retryAfterSec,
      error: `Request rate limit reached. Please wait ${retryAfterSec} seconds and retry.`,
    });
    return;
  }

  lastRequestAt.set(key, now);
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  activeClientRequests.set(key, inFlight + 1);

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    const current = activeClientRequests.get(key) ?? 1;
    if (current <= 1) {
      activeClientRequests.delete(key);
    } else {
      activeClientRequests.set(key, current - 1);
    }
  };
  res.on('finish', release);
  res.on('close', release);

  next();
}

interface OpenRouterHttpError {
  status: number;
  message: string;
  retryAfterSeconds?: number;
  rawBody?: string;
}

class OpenRouterRequestError extends Error {
  status: number;
  retryAfterSeconds?: number;
  rawBody?: string;

  constructor(info: OpenRouterHttpError) {
    super(info.message);
    this.name = 'OpenRouterRequestError';
    this.status = info.status;
    this.retryAfterSeconds = info.retryAfterSeconds;
    this.rawBody = info.rawBody;
  }
}

interface MappedAiError {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  quotaReason?: string;
}

function parseRetryAfterHeader(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const trimmed = headerVal.trim();
  const num = Number(trimmed);
  if (Number.isFinite(num) && num > 0) {
    return Math.ceil(num);
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    if (diffSec > 0) return diffSec;
  }
  return undefined;
}

function sanitizeErrorText(text: string): string {
  return text
    .replace(/sk-or-v1-[0-9A-Za-z_-]+/g, '[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]');
}

function mapOpenRouterError(err: unknown): MappedAiError {
  if (err instanceof OpenRouterRequestError) {
    const status = err.status;
    const sanitized = sanitizeErrorText(err.rawBody || err.message);
    const upper = sanitized.toUpperCase();

    console.error('[CAMPUSNEX OpenRouter Diagnostic]', {
      httpStatus: status,
      retryAfterSeconds: err.retryAfterSeconds,
      detail: sanitized.slice(0, 350),
    });

    if (status === 401) {
      return {
        status: 401,
        code: 'API_KEY_INVALID',
        retryable: false,
        message:
          'The configured OPENROUTER_API_KEY was rejected as invalid. Verify your key in Settings > Secrets.',
      };
    }

    if (status === 402 || upper.includes('INSUFFICIENT CREDITS') || upper.includes('PAYMENT REQUIRED')) {
      return {
        status: 402,
        code: 'QUOTA_PROJECT_RESTRICTED',
        retryable: false,
        quotaReason: 'OpenRouter account credits or spending limit exhausted',
        message:
          'Your OpenRouter account has insufficient credits for the selected model. Add credits on OpenRouter or use a free model.',
      };
    }

    if (status === 403) {
      return {
        status: 403,
        code: 'PERMISSION_DENIED',
        retryable: false,
        message:
          'OpenRouter denied access to this request or model. Check your key permissions in Settings > Secrets.',
      };
    }

    if (status === 404) {
      return {
        status: 502,
        code: 'MODEL_NOT_FOUND',
        retryable: false,
        message: `Configured OpenRouter model (${getOpenRouterModel()}) was not found or is unavailable.`,
      };
    }

    if (status === 429) {
      const isDaily =
        upper.includes('PER DAY') ||
        upper.includes('DAILY') ||
        upper.includes('FREE-MODELS-PER-DAY');

      if (isDaily) {
        return {
          status: 429,
          code: 'DAILY_QUOTA_EXCEEDED',
          retryable: false,
          quotaReason: 'Daily OpenRouter free-tier request limit reached',
          message:
            'Daily OpenRouter free-tier request limit reached. Wait for the daily reset or add credits in your OpenRouter account.',
        };
      }

      const waitHint = err.retryAfterSeconds
        ? ` Please wait ${err.retryAfterSeconds}s and retry.`
        : ' Wait a moment and retry.';
      return {
        status: 429,
        code: 'RPM_RATE_LIMIT',
        retryable: true,
        retryAfterSeconds: err.retryAfterSeconds ?? 10,
        quotaReason: 'OpenRouter rate limit reached',
        message: `OpenRouter rate limit reached.${waitHint}`,
      };
    }

    if (status === 502 || status === 503 || status === 504) {
      return {
        status: 503,
        code: 'MODEL_OVERLOADED',
        retryable: true,
        retryAfterSeconds: err.retryAfterSeconds ?? 4,
        message:
          'Upstream model provider on OpenRouter is temporarily busy. Please retry in a few seconds.',
      };
    }

    return {
      status: status >= 400 && status < 600 ? status : 500,
      code: 'AI_GENERATION_FAILED',
      retryable: true,
      message: 'Unable to complete the OpenRouter AI request. Please try again.',
    };
  }

  const msg = sanitizeErrorText(err instanceof Error ? err.message : String(err));
  const upper = msg.toUpperCase();
  if (
    upper.includes('ENOTFOUND') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('NETWORK')
  ) {
    return {
      status: 503,
      code: 'NETWORK_ERROR',
      retryable: true,
      retryAfterSeconds: 3,
      message:
        'Network issue while contacting OpenRouter API. Please retry in a moment.',
    };
  }

  console.error('[CAMPUSNEX AI Error]', msg.slice(0, 350));
  return {
    status: 500,
    code: 'AI_GENERATION_FAILED',
    retryable: true,
    message: 'Unable to complete the AI request right now. Please try again.',
  };
}

function getRetryDelayIfTemporary(err: unknown, attempt: number): number | null {
  if (err instanceof OpenRouterRequestError) {
    // Never retry auth, credits, forbidden, or bad requests
    if (err.status === 400 || err.status === 401 || err.status === 402 || err.status === 403 || err.status === 404) {
      return null;
    }

    if (err.status === 429) {
      const upper = (err.rawBody || err.message).toUpperCase();
      if (upper.includes('PER DAY') || upper.includes('DAILY') || upper.includes('FREE-MODELS-PER-DAY')) {
        return null;
      }
      if (err.retryAfterSeconds && err.retryAfterSeconds > 15) {
        return null;
      }
      const baseMs = (err.retryAfterSeconds ?? 1) * 1000;
      return Math.min(15_000, Math.max(baseMs, 800 * Math.pow(2, attempt)));
    }

    if (err.status === 502 || err.status === 503 || err.status === 504) {
      const headerMs = (err.retryAfterSeconds ?? 0) * 1000;
      const backoffMs = 700 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
      return Math.min(12_000, Math.max(headerMs, backoffMs));
    }

    return null;
  }

  const msg = (err instanceof Error ? err.message : String(err)).toUpperCase();
  if (msg.includes('ETIMEDOUT') || msg.includes('ECONNRESET') || msg.includes('FETCH FAILED')) {
    return 700 * Math.pow(2, attempt) + Math.floor(Math.random() * 200);
  }
  return null;
}

async function withRetry<T>(
  operation: () => Promise<T>,
  signal?: AbortSignal,
  maxRetries = 3,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      throw new Error('Request aborted');
    }
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) {
        throw err;
      }
      const delayMs = getRetryDelayIfTemporary(err, attempt);
      if (delayMs === null) {
        throw err;
      }
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            reject(new Error('Request aborted'));
          },
          { once: true },
        );
      });
    }
  }
  throw lastError;
}

async function callOpenRouter(
  apiKey: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<globalThis.Response> {
  const referer = process.env.APP_URL?.trim() || 'http://localhost:3000';
  const response = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': referer,
      'X-Title': 'CAMPUSNEX',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const rawBody = await response.text();
    const retryAfterSeconds = parseRetryAfterHeader(
      response.headers.get('retry-after'),
    );
    let parsedMessage = `OpenRouter error ${response.status}`;
    try {
      const json = JSON.parse(rawBody) as { error?: { message?: string } };
      if (json.error?.message) parsedMessage = json.error.message;
    } catch {
      // Keep fallback message
    }
    throw new OpenRouterRequestError({
      status: response.status,
      message: parsedMessage,
      retryAfterSeconds,
      rawBody,
    });
  }

  return response;
}

function validateHistory(
  rawHistory: unknown,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(rawHistory)) return [];
  const valid: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const item of rawHistory.slice(-MAX_HISTORY_TURNS)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if ((role === 'user' || role === 'model') && typeof text === 'string' && text.trim()) {
      valid.push({
        role: role === 'model' ? 'assistant' : 'user',
        content: text.trim().slice(0, 4000),
      });
    }
  }
  return valid;
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const apiKey = getOpenRouterApiKey();
    res.json({
      ok: true,
      provider: 'openrouter',
      geminiConfigured: Boolean(apiKey),
      aiConfigured: Boolean(apiKey),
      model: getOpenRouterModel(),
    });
  });

  app.post('/api/ai/stream', aiRateLimiter, async (req: Request, res: Response) => {
    const apiKey = getOpenRouterApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        retryable: false,
        error:
          'OPENROUTER_API_KEY is not configured on the server. Add OPENROUTER_API_KEY in Settings > Secrets to enable AI responses.',
      });
      return;
    }

    const body = req.body as {
      mode?: unknown;
      format?: unknown;
      marks?: unknown;
      prompt?: unknown;
      subject?: unknown;
      codeLanguage?: unknown;
      history?: unknown;
    };

    const mode: ServerAiMode = ALLOWED_MODES.includes(body.mode as ServerAiMode)
      ? (body.mode as ServerAiMode)
      : 'chat';

    const format: ServerAnswerFormat = ALLOWED_FORMATS.includes(
      body.format as ServerAnswerFormat,
    )
      ? (body.format as ServerAnswerFormat)
      : 'Simple English';

    const marksNum = Number(body.marks);
    const marks: ServerExamMarks | undefined = ALLOWED_MARKS.includes(
      marksNum as ServerExamMarks,
    )
      ? (marksNum as ServerExamMarks)
      : undefined;

    if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        retryable: false,
        error: 'Please enter a valid topic, question, or code snippet.',
      });
      return;
    }

    const cleanPrompt = body.prompt.trim();
    if (cleanPrompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({
        code: 'PROMPT_TOO_LONG',
        retryable: false,
        error: `Input is too long (${cleanPrompt.length} characters). Maximum allowed is ${MAX_PROMPT_LENGTH} characters.`,
      });
      return;
    }

    const subjectContext =
      typeof body.subject === 'string' && body.subject.trim()
        ? `Subject Context: ${body.subject.trim().slice(0, 120)}\n\n`
        : '';

    const codeLanguageContext =
      mode === 'code-explainer' &&
      typeof body.codeLanguage === 'string' &&
      body.codeLanguage.trim()
        ? `Programming Language: ${body.codeLanguage.trim().slice(0, 40)}\n\n`
        : '';

    const userMessage = `${subjectContext}${codeLanguageContext}${cleanPrompt}`;
    const systemInstruction = buildSystemInstruction(mode, format, marks);
    const history = mode === 'chat' ? validateHistory(body.history) : [];

    const messages = [
      { role: 'system', content: systemInstruction },
      ...history,
      { role: 'user', content: userMessage },
    ];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const upstream = await withRetry(
        () =>
          callOpenRouter(
            apiKey,
            {
              model: getOpenRouterModel(),
              stream: true,
              messages,
            },
            abortController.signal,
          ),
        abortController.signal,
        3,
      );

      const reader = upstream.body?.getReader();
      if (!reader) {
        throw new Error('OpenRouter stream body unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        if (abortController.signal.aborted) break;
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(dataStr) as {
              error?: { message?: string; code?: number };
              choices?: Array<{ delta?: { content?: string } }>;
            };
            if (parsed.error?.message) {
              throw new OpenRouterRequestError({
                status: parsed.error.code || 502,
                message: parsed.error.message,
                rawBody: dataStr,
              });
            }
            const deltaText = parsed.choices?.[0]?.delta?.content;
            if (deltaText) {
              res.write(`data: ${JSON.stringify({ text: deltaText })}\n\n`);
            }
          } catch (err) {
            if (err instanceof OpenRouterRequestError) throw err;
            // Ignore partial SSE comment/keepalive frames
          }
        }
      }

      if (!abortController.signal.aborted) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const mapped = mapOpenRouterError(err);
      res.write(
        `data: ${JSON.stringify({
          error: mapped.message,
          code: mapped.code,
          retryable: mapped.retryable,
          retryAfterSeconds: mapped.retryAfterSeconds,
          quotaReason: mapped.quotaReason,
        })}\n\n`,
      );
      res.end();
    }
  });

  app.post('/api/ai/quiz', aiRateLimiter, async (req: Request, res: Response) => {
    const apiKey = getOpenRouterApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        retryable: false,
        error:
          'OPENROUTER_API_KEY is not configured on the server. Add OPENROUTER_API_KEY in Settings > Secrets to generate quizzes.',
      });
      return;
    }

    const body = req.body as {
      topic?: unknown;
      count?: unknown;
      difficulty?: unknown;
      format?: unknown;
      subject?: unknown;
    };

    if (typeof body.topic !== 'string' || !body.topic.trim()) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        retryable: false,
        error: 'Please enter a valid topic for the MCQ quiz.',
      });
      return;
    }

    const topic = body.topic.trim();
    if (topic.length > 2000) {
      res.status(400).json({
        code: 'PROMPT_TOO_LONG',
        retryable: false,
        error: 'Quiz topic is too long. Please keep it under 2000 characters.',
      });
      return;
    }

    const countNum = Number(body.count);
    const count = countNum === 5 || countNum === 10 || countNum === 20 ? countNum : 5;

    const difficulty =
      body.difficulty === 'Foundational' ||
      body.difficulty === 'VTU Exam Standard' ||
      body.difficulty === 'Placement & GATE'
        ? body.difficulty
        : 'VTU Exam Standard';

    const format: ServerAnswerFormat = ALLOWED_FORMATS.includes(
      body.format as ServerAnswerFormat,
    )
      ? (body.format as ServerAnswerFormat)
      : 'Simple English';

    const subjectText =
      typeof body.subject === 'string' && body.subject.trim()
        ? `Subject: ${body.subject.trim().slice(0, 120)}. `
        : '';

    const languageNote =
      format === 'Hindi'
        ? 'Write questions, options, and explanations in Hindi (with standard CS/AI technical terms in English where natural).'
        : format === 'Hinglish'
          ? 'Write explanations in clear Hinglish and questions in crisp English/Hinglish.'
          : 'Write clear, unambiguous engineering MCQ questions and explanations in English.';

    const prompt = `${subjectText}Generate exactly ${count} multiple-choice questions on the topic: "${topic}".
Difficulty level: ${difficulty}.
${languageNote}
Return ONLY valid JSON with this exact structure (no extra prose):
{
  "questions": [
    {
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Concise explanation of why the correct option is right."
    }
  ]
}
Requirements:
- Each question must have exactly 4 distinct options.
- correctIndex must be an integer 0, 1, 2, or 3.
- Cover conceptual understanding, algorithmic/architectural reasoning, and applied VTU exam scenarios.`;

    try {
      const upstream = await withRetry(
        () =>
          callOpenRouter(apiKey, {
            model: getOpenRouterModel(),
            stream: false,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'You are CAMPUSNEX, an academic assessment generator for VTU Computer Science & AI/ML engineering students. Output strictly valid JSON matching the requested schema.',
              },
              { role: 'user', content: prompt },
            ],
          }),
        undefined,
        3,
      );

      const completion = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = completion.choices?.[0]?.message?.content ?? '';
      const jsonText = extractJsonObject(rawText);
      const parsed = JSON.parse(jsonText) as {
        questions?: Array<{
          question?: unknown;
          options?: unknown;
          correctIndex?: unknown;
          explanation?: unknown;
        }>;
      };

      const sanitized = (parsed.questions ?? [])
        .filter(
          (q) =>
            typeof q.question === 'string' &&
            Array.isArray(q.options) &&
            q.options.length >= 4 &&
            typeof q.correctIndex === 'number' &&
            q.correctIndex >= 0 &&
            q.correctIndex <= 3 &&
            typeof q.explanation === 'string',
        )
        .slice(0, count)
        .map((q, idx) => ({
          id: idx + 1,
          question: String(q.question).trim(),
          options: (q.options as unknown[]).slice(0, 4).map((o) => String(o).trim()) as [
            string,
            string,
            string,
            string,
          ],
          correctIndex: Math.floor(Number(q.correctIndex)),
          explanation: String(q.explanation).trim(),
        }));

      if (sanitized.length === 0) {
        res.status(502).json({
          code: 'INVALID_QUIZ_RESPONSE',
          retryable: true,
          error: 'The AI returned an incomplete quiz structure. Please retry.',
        });
        return;
      }

      res.json({
        topic,
        count: sanitized.length,
        difficulty,
        format,
        questions: sanitized,
      });
    } catch (err) {
      const mapped = mapOpenRouterError(err);
      if (mapped.retryAfterSeconds) {
        res.setHeader('Retry-After', String(mapped.retryAfterSeconds));
      }
      res.status(mapped.status).json({
        code: mapped.code,
        retryable: mapped.retryable,
        retryAfterSeconds: mapped.retryAfterSeconds,
        quotaReason: mapped.quotaReason,
        error: mapped.message,
      });
    }
  });

  // Student Achievers API (verified public entries + authenticated admin review)
  app.get('/api/achievers', (req: Request, res: Response) => {
    const rawIds = typeof req.query.submittedIds === 'string' ? req.query.submittedIds : '';
    const submittedIds = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('ach-') && s.length <= 64)
      .slice(0, 20);

    res.json({
      verified: getPublicAchievers(),
      myPending: getPendingSubmissionsForIds(submittedIds),
      adminStatus: getAdminConfigStatus(),
    });
  });

  app.post('/api/achievers', (req: Request, res: Response) => {
    const body = req.body as {
      displayName?: unknown;
      photoUrl?: unknown;
      branch?: unknown;
      semester?: unknown;
      examPeriod?: unknown;
      marksObtained?: unknown;
      maxMarks?: unknown;
      story?: unknown;
      consentGiven?: unknown;
    };

    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const branch = typeof body.branch === 'string' ? body.branch.trim() : '';
    const semester = typeof body.semester === 'string' ? body.semester.trim() : '';
    const examPeriod = typeof body.examPeriod === 'string' ? body.examPeriod.trim() : '';
    const marksObtained = Number(body.marksObtained);
    const maxMarks = Number(body.maxMarks);
    const consentGiven = body.consentGiven === true;

    if (!displayName || displayName.length < 2 || displayName.length > 80) {
      res.status(400).json({ error: 'Please provide a valid display name (2–80 characters).' });
      return;
    }
    if (!branch || !semester || !examPeriod) {
      res.status(400).json({ error: 'Branch, semester, and examination period are required.' });
      return;
    }
    if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 10000) {
      res.status(400).json({ error: 'Maximum marks must be a positive number.' });
      return;
    }
    if (!Number.isFinite(marksObtained) || marksObtained <= 0 || marksObtained > maxMarks) {
      res.status(400).json({ error: 'Obtained marks must be greater than 0 and cannot exceed maximum marks.' });
      return;
    }
    if (!consentGiven) {
      res.status(400).json({
        error: 'Explicit public display consent is required before submitting an achiever profile.',
      });
      return;
    }

    const safePhotoUrl = sanitizePhotoUrl(body.photoUrl);
    if (typeof body.photoUrl === 'string' && body.photoUrl.trim() && !safePhotoUrl) {
      res.status(400).json({ error: 'Profile photo URL must be a valid http(s) URL.' });
      return;
    }

    const story = typeof body.story === 'string' ? body.story.trim().slice(0, 400) : undefined;

    const created = submitAchieverEntry({
      displayName,
      photoUrl: safePhotoUrl,
      branch,
      semester,
      examPeriod,
      marksObtained,
      maxMarks,
      story,
      consentGiven: true,
    });

    res.status(201).json({
      achiever: created,
      message: 'Submission received and marked Pending Verification until an admin approves it.',
    });
  });

  app.post('/api/achievers/admin/auth', (req: Request, res: Response) => {
    const passcode = typeof (req.body as { passcode?: unknown })?.passcode === 'string'
      ? (req.body as { passcode: string }).passcode
      : '';
    const result = authenticateOrClaimAdmin(passcode);
    if (!result.ok) {
      res.status(401).json({ error: result.error || 'Authentication failed.' });
      return;
    }
    res.json({
      token: result.token,
      claimedNow: Boolean(result.claimedNow),
      adminStatus: getAdminConfigStatus(),
    });
  });

  app.get('/api/achievers/admin/all', (req: Request, res: Response) => {
    if (!isValidAdminToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    res.json({ achievers: getAllAchieversForAdmin() });
  });

  app.patch('/api/achievers/:id/verify', (req: Request, res: Response) => {
    if (!isValidAdminToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const status = (req.body as { status?: unknown })?.status === 'pending' ? 'pending' : 'verified';
    const updated = verifyAchieverEntry(String(req.params.id), status);
    if (!updated) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    res.json({ achiever: updated });
  });

  app.delete('/api/achievers/:id', (req: Request, res: Response) => {
    if (!isValidAdminToken(req.headers.authorization)) {
      res.status(401).json({ error: 'Admin authorization required.' });
      return;
    }
    const removed = deleteAchieverEntry(String(req.params.id));
    if (!removed) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAMPUSNEX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CAMPUSNEX server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
