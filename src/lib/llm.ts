import { GoogleGenAI, type Schema, type GenerateContentResponse } from "@google/genai";
import type { UsageInfo } from "./types";

// ─── Google Gemini client + structured-output helper ─────────────────────────
// Uses the current @google/genai SDK. Structured output is requested via
// responseMimeType:"application/json" + responseSchema, then JSON.parse'd.
// The fit score is still computed in code (scoring.ts) — never by the model.

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
/** A stronger model for scoring and rewriting. If it's missing or out of quota we fall back to MODEL. */
export const SMART_MODEL = process.env.GEMINI_SMART_MODEL || "gemini-3.5-flash";
// Gemini 2.x lets us switch thinking off. Newer models think by default, so we
// leave their thinking alone and give them more room for output instead.
const isGemini2 = (m: string) => m.startsWith("gemini-2");
export const TEMPERATURE = clampTemp(parseFloat(process.env.GEMINI_TEMPERATURE ?? "0"));

function clampTemp(t: number): number {
  if (Number.isNaN(t)) return 0;
  // Keep low for stable, reproducible results.
  return Math.max(0, Math.min(0.2, t));
}

let _client: GoogleGenAI | null = null;
export function getClient(): GoogleGenAI {
  if (_client) return _client;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set. Copy .env.example to .env.local and add your key.",
    );
  }
  _client = new GoogleGenAI({ apiKey });
  return _client;
}

export interface CallResult<T> {
  data: T;
  usage: UsageInfo;
}

function usageFrom(resp: GenerateContentResponse, model = MODEL): UsageInfo {
  const u = resp.usageMetadata;
  const inputTokens = u?.promptTokenCount ?? 0;
  const outputTokens = u?.candidatesTokenCount ?? 0;
  const totalTokens = u?.totalTokenCount ?? inputTokens + outputTokens;
  return { inputTokens, outputTokens, totalTokens, model };
}

// ─── Transient-error retry ───────────────────────────────────────────────────
// Two distinct failure modes on the free tier, handled differently:
//   • 503 UNAVAILABLE / 5xx overload → transient capacity blip. Fast exponential
//     backoff (~1s/2s/4s + jitter), up to 3 retries.
//   • 429 RESOURCE_EXHAUSTED → per-minute quota exhausted. Fast retries only burn
//     more quota, so we honor the server's RetryInfo.retryDelay (e.g. "20s"), wait
//     that ONCE, retry a single time, then surface a clean message.
// Non-transient errors (400 invalid key, 401/403 auth) fail immediately.

const MAX_FAST_RETRIES = 3;
const FAST_BASE_MS = 1000;
const FAST_JITTER_MS = 300;
const DEFAULT_429_MS = 30_000; // used only if the server omits a retryDelay
const MAX_429_MS = 60_000; // never wait longer than this
const MAX_429_RETRIES = 2; // wait+retry up to twice → spans the ~1min free-tier window

export const RATE_LIMIT_MESSAGE =
  "Hit the Gemini free-tier rate limit — wait about a minute and try again.";
export const DAILY_LIMIT_MESSAGE =
  "Daily free-tier limit reached — resets at midnight Pacific (~10–11am Bahrain time).";

function errMessage(err: unknown): string {
  if (err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return String(err);
}

/** Best-effort extraction of an HTTP-ish status code from a GenAI SDK error. */
export function statusFromError(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const e = err as Record<string, unknown>;
  if (typeof e.status === "number") return e.status;
  if (typeof e.code === "number") return e.code;
  const msg = errMessage(err);
  // Errors often arrive as `{"error":{"code":503,"status":"UNAVAILABLE",...}}`.
  const byCode = msg.match(/"code"\s*:\s*(\d{3})/);
  if (byCode) return parseInt(byCode[1], 10);
  if (/RESOURCE_EXHAUSTED|too many requests|rate.?limit/i.test(msg)) return 429;
  if (/UNAVAILABLE|overloaded|high demand/i.test(msg)) return 503;
  const anyCode = msg.match(/\b(4\d\d|5\d\d)\b/);
  return anyCode ? parseInt(anyCode[1], 10) : null;
}

/** 429 and any 5xx are transient and worth retrying; 4xx (e.g. 400/401/403) are not. */
export function isTransient(err: unknown): boolean {
  const s = statusFromError(err);
  if (s === null) return false;
  return s === 429 || (s >= 500 && s < 600);
}

/** Parse RetryInfo.retryDelay (e.g. "20s", "5.5s") from a 429 error → ms, or null. */
export function retryDelayMs(err: unknown): number | null {
  const m = errMessage(err).match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i);
  return m ? Math.round(parseFloat(m[1]) * 1000) : null;
}

/**
 * Which quota a 429 hit, read from the error's QuotaFailure metric / message.
 * "rpd" = per-day cap (waiting won't help — resets at midnight Pacific);
 * "rpm" = per-minute cap (waiting ~a minute helps); null = unknown (treat as rpm).
 */
export function quotaKind(err: unknown): "rpm" | "rpd" | null {
  const m = errMessage(err);
  if (/per[-_\s]?day/i.test(m)) return "rpd";
  if (/per[-_\s]?minute/i.test(m)) return "rpm";
  return null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface RetryOpts {
  maxFastRetries?: number;
  fastBaseMs?: number;
  fastJitterMs?: number;
  default429Ms?: number;
  max429Ms?: number;
  /** How many times a 429 may be retried (each honoring RetryInfo.retryDelay). */
  max429Retries?: number;
  /** Injectable for tests so the policy can be verified without real waits. */
  sleepFn?: (ms: number) => Promise<void>;
}

/**
 * Run `fn` with the Gemini retry policy. 5xx → fast exponential backoff; 429 →
 * wait the server's RetryInfo.retryDelay and retry (up to max429Retries times,
 * which spans the ~1min free-tier window so it self-heals) then a clean rate-limit
 * message; everything else fails immediately. Timing is injectable for testing.
 */
export async function runWithGeminiRetry<T>(fn: () => Promise<T>, opts: RetryOpts = {}): Promise<T> {
  const maxFast = opts.maxFastRetries ?? MAX_FAST_RETRIES;
  const fastBase = opts.fastBaseMs ?? FAST_BASE_MS;
  const fastJitter = opts.fastJitterMs ?? FAST_JITTER_MS;
  const def429 = opts.default429Ms ?? DEFAULT_429_MS;
  const max429 = opts.max429Ms ?? MAX_429_MS;
  const max429Retries = opts.max429Retries ?? MAX_429_RETRIES;
  const doSleep = opts.sleepFn ?? sleep;

  let fastUsed = 0;
  let rateLimitRetries = 0;

  for (;;) {
    try {
      return await fn();
    } catch (err) {
      const status = statusFromError(err);

      // 429: distinguish the per-DAY cap (waiting won't help — fail fast with the
      // daily message) from the per-MINUTE cap (wait the server's retryDelay and
      // retry; never fast-retry, which just burns the tiny per-minute quota).
      if (status === 429) {
        if (quotaKind(err) === "rpd") throw new Error(DAILY_LIMIT_MESSAGE);
        if (rateLimitRetries >= max429Retries) throw new Error(RATE_LIMIT_MESSAGE);
        rateLimitRetries++;
        const delay = Math.min(retryDelayMs(err) ?? def429, max429);
        await doSleep(delay);
        continue;
      }

      // 5xx overload: fast exponential backoff.
      if (status !== null && status >= 500 && status < 600) {
        if (fastUsed >= maxFast) throw err;
        const backoff = fastBase * 2 ** fastUsed;
        fastUsed++;
        const jitter = fastJitter > 0 ? Math.floor(Math.random() * fastJitter) : 0;
        await doSleep(backoff + jitter);
        continue;
      }

      // Non-transient (400/401/403/unknown): fail immediately.
      throw err;
    }
  }
}

type Request = Parameters<GoogleGenAI["models"]["generateContent"]>[0];

/** True when trying the next model could help: the model doesn't exist, isn't allowed, or is out of quota. */
export function shouldFallBack(err: unknown): boolean {
  const msg = errMessage(err);
  const s = statusFromError(err);
  return (
    s === 404 ||
    s === 403 ||
    msg === DAILY_LIMIT_MESSAGE ||
    msg === RATE_LIMIT_MESSAGE ||
    /not found|not supported|is not available|unknown model|does not exist/i.test(msg)
  );
}

/** Try each model in turn. Returns the response and the model that answered. */
async function generate(
  models: string[],
  build: (model: string) => Request,
): Promise<{ resp: GenerateContentResponse; model: string }> {
  const ai = getClient();
  const list = Array.from(new Set(models));
  for (let i = 0; ; i++) {
    const model = list[i];
    try {
      const resp = await runWithGeminiRetry(() => ai.models.generateContent(build(model)), {
        // Don't sit out a rate limit on the stronger model when a fallback exists.
        max429Retries: i < list.length - 1 ? 0 : undefined,
      });
      return { resp, model };
    } catch (err) {
      if (i >= list.length - 1 || !shouldFallBack(err)) throw err;
    }
  }
}

/**
 * Call Gemini and force JSON output matching `responseSchema`, returning the
 * parsed object. Extraction and matching run at temperature 0 (and with thinking
 * disabled) so the same inputs yield the same structured result for scoring.
 */
export async function callStructured<T>(opts: {
  system: string;
  user: string;
  responseSchema: Schema;
  maxTokens?: number;
  /** Use the stronger model first. */
  smart?: boolean;
}): Promise<CallResult<T>> {
  const { resp, model } = await generate(opts.smart ? [SMART_MODEL, MODEL] : [MODEL], (m) => ({
    model: m,
    contents: opts.user,
    config: {
      systemInstruction: opts.system,
      temperature: 0,
      maxOutputTokens: (opts.maxTokens ?? 8192) * (isGemini2(m) ? 1 : 2),
      responseMimeType: "application/json",
      responseSchema: opts.responseSchema,
      // On Gemini 2.x, disable thinking so extract/match output is stable.
      ...(isGemini2(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  }));

  const text = resp.text;
  if (!text || !text.trim()) {
    throw new Error("Model returned no content for the structured request.");
  }
  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new Error("Model did not return valid JSON: " + text.slice(0, 300));
  }
  return { data, usage: usageFrom(resp, model) };
}

/** Plain text generation (for rewrites / cover letters). */
export async function callText(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  smart?: boolean;
}): Promise<CallResult<string>> {
  const { resp, model } = await generate(opts.smart ? [SMART_MODEL, MODEL] : [MODEL], (m) => ({
    model: m,
    contents: opts.user,
    config: {
      systemInstruction: opts.system,
      temperature: TEMPERATURE,
      maxOutputTokens: (opts.maxTokens ?? 4096) * (isGemini2(m) ? 1 : 2),
    },
  }));

  return { data: (resp.text ?? "").trim(), usage: usageFrom(resp, model) };
}

export function mergeUsage(parts: UsageInfo[]): UsageInfo {
  const inputTokens = parts.reduce((a, p) => a + p.inputTokens, 0);
  const outputTokens = parts.reduce((a, p) => a + p.outputTokens, 0);
  const totalTokens = parts.reduce((a, p) => a + p.totalTokens, 0);
  return { inputTokens, outputTokens, totalTokens, model: parts[0]?.model ?? MODEL };
}
