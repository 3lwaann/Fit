// Tests for the transient-error retry policy. Run with:  npm run test:llm
import {
  isTransient,
  statusFromError,
  retryDelayMs,
  quotaKind,
  runWithGeminiRetry,
  RATE_LIMIT_MESSAGE,
  DAILY_LIMIT_MESSAGE,
} from "./llm";

let passed = 0;
let failed = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// Mimic how the @google/genai SDK surfaces errors (message holds the JSON body).
const err = (body: object) => new Error(JSON.stringify({ error: body }));
const e429 = (retryDelay?: string, kind?: "rpm" | "rpd") =>
  err({
    code: 429,
    status: "RESOURCE_EXHAUSTED",
    message:
      kind === "rpd"
        ? "Quota exceeded: requests per day"
        : kind === "rpm"
          ? "Quota exceeded: requests per minute"
          : "Quota exceeded",
    details: [
      ...(kind
        ? [
            {
              "@type": "type.googleapis.com/google.rpc.QuotaFailure",
              violations: [
                {
                  quotaId:
                    kind === "rpd"
                      ? "GenerateRequestsPerDayPerProjectPerModel-FreeTier"
                      : "GenerateRequestsPerMinutePerProjectPerModel-FreeTier",
                },
              ],
            },
          ]
        : []),
      ...(retryDelay ? [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay }] : []),
    ],
  });
const e503 = () => err({ code: 503, status: "UNAVAILABLE" });

// ── Classification ────────────────────────────────────────────────────────────
assert("503 UNAVAILABLE is transient", isTransient(e503()));
assert("429 RESOURCE_EXHAUSTED is transient", isTransient(e429("20s")));
assert("500 is transient", isTransient(err({ code: 500 })));
assert("400 invalid key is NOT transient", !isTransient(err({ code: 400, status: "INVALID_ARGUMENT" })));
assert("401 is NOT transient", !isTransient(err({ code: 401 })));
assert("403 is NOT transient", !isTransient(err({ code: 403 })));
assert("unknown error is NOT transient (fail safe)", !isTransient(new Error("boom")));

// ── retryDelay parsing ──────────────────────────────────────────────────────
assert("parses retryDelay '20s' → 20000ms", retryDelayMs(e429("20s")) === 20000, `${retryDelayMs(e429("20s"))}`);
assert("parses fractional '5.5s' → 5500ms", retryDelayMs(e429("5.5s")) === 5500);
assert("no retryDelay → null", retryDelayMs(e429()) === null);
assert("retryDelay absent on 503 → null", retryDelayMs(e503()) === null);

// ── quota kind (RPM vs RPD) ──────────────────────────────────────────────────
assert("per-day quota → 'rpd'", quotaKind(e429("31s", "rpd")) === "rpd");
assert("per-minute quota → 'rpm'", quotaKind(e429("20s", "rpm")) === "rpm");
assert("unknown quota → null", quotaKind(e429("20s")) === null);
assert("'per day' message text → rpd", quotaKind(new Error("You exceeded your quota: requests per day")) === "rpd");

async function run() {
  // ── 503: fast exponential backoff ────────────────────────────────────────────
  {
    let calls = 0;
    const delays: number[] = [];
    const out = await runWithGeminiRetry(
      async () => {
        calls++;
        if (calls < 3) throw e503();
        return "ok";
      },
      { fastBaseMs: 1000, fastJitterMs: 0, sleepFn: async (ms) => void delays.push(ms) },
    );
    assert("503 succeeds after fast retries", out === "ok");
    assert("503 used exponential backoff 1s,2s", delays.join(",") === "1000,2000", delays.join(","));
  }

  {
    let calls = 0;
    let thrown: unknown;
    const delays: number[] = [];
    try {
      await runWithGeminiRetry(async () => { calls++; throw e503(); }, {
        fastBaseMs: 1000,
        fastJitterMs: 0,
        sleepFn: async (ms) => void delays.push(ms),
      });
    } catch (e) {
      thrown = e;
    }
    assert("503 gives up after 3 fast retries (4 calls)", calls === 4, `got ${calls}`);
    assert("503 backoff was 1s,2s,4s", delays.join(",") === "1000,2000,4000", delays.join(","));
    assert("503 rethrows the original error", thrown instanceof Error);
  }

  // ── 429: honor retryDelay, single retry, NOT fast backoff ────────────────────
  {
    let calls = 0;
    const delays: number[] = [];
    const out = await runWithGeminiRetry(
      async () => {
        calls++;
        if (calls < 2) throw e429("20s");
        return "ok";
      },
      { sleepFn: async (ms) => void delays.push(ms) },
    );
    assert("429 then success", out === "ok");
    assert("429 waited the server retryDelay (20s), not 1s", delays.join(",") === "20000", delays.join(","));
    assert("429 recovered on first retry (2 calls)", calls === 2, `got ${calls}`);
  }

  {
    // 429 that keeps failing → wait+retry up to the cap, then a clean message.
    let calls = 0;
    let thrown: Error | null = null;
    const delays: number[] = [];
    try {
      await runWithGeminiRetry(async () => { calls++; throw e429("20s"); }, {
        sleepFn: async (ms) => void delays.push(ms),
      });
    } catch (e) {
      thrown = e as Error;
    }
    assert("429 persists → throws clean rate-limit message", thrown?.message === RATE_LIMIT_MESSAGE);
    assert("429 clean message is not raw JSON", !/RESOURCE_EXHAUSTED|\{/.test(thrown?.message ?? ""));
    assert("429 retried up to the cap (2 retries → 3 calls)", calls === 3, `got ${calls}`);
    assert("429 waited each retry with the server delay", delays.join(",") === "20000,20000", delays.join(","));
    assert("429 never uses fast backoff (no 1s/2s waits)", !delays.includes(1000));
  }

  {
    // 429 caused by the per-DAY cap → fail fast with the daily message, NO waiting.
    let calls = 0;
    let thrown: Error | null = null;
    const delays: number[] = [];
    try {
      await runWithGeminiRetry(async () => { calls++; throw e429("31s", "rpd"); }, {
        sleepFn: async (ms) => void delays.push(ms),
      });
    } catch (e) {
      thrown = e as Error;
    }
    assert("RPD → throws the DAILY-limit message", thrown?.message === DAILY_LIMIT_MESSAGE);
    assert("RPD message mentions resets/midnight", /resets|midnight/i.test(thrown?.message ?? ""));
    assert("RPD does NOT wait (waiting won't help)", delays.length === 0);
    assert("RPD does NOT retry (1 call)", calls === 1, `got ${calls}`);
  }

  {
    // 429 from the per-MINUTE cap → still wait + retry as before.
    let calls = 0;
    const delays: number[] = [];
    const out = await runWithGeminiRetry(
      async () => { calls++; if (calls < 2) throw e429("20s", "rpm"); return "ok"; },
      { sleepFn: async (ms) => void delays.push(ms) },
    );
    assert("RPM recovers by waiting + retrying", out === "ok" && delays[0] === 20000);
  }

  {
    // The 429 retry budget is configurable (e.g. back to a single retry).
    let calls = 0;
    try {
      await runWithGeminiRetry(async () => { calls++; throw e429("1s"); }, {
        max429Retries: 1,
        sleepFn: async () => {},
      });
    } catch {
      /* expected */
    }
    assert("max429Retries=1 → exactly 2 calls", calls === 2, `got ${calls}`);
  }

  {
    // 429 with no retryDelay falls back to the default wait.
    let calls = 0;
    const delays: number[] = [];
    await runWithGeminiRetry(
      async () => { calls++; if (calls < 2) throw e429(); return "ok"; },
      { default429Ms: 12345, sleepFn: async (ms) => void delays.push(ms) },
    );
    assert("429 without retryDelay uses default wait", delays[0] === 12345, delays.join(","));
  }

  {
    // retryDelay larger than the cap is clamped.
    let calls = 0;
    const delays: number[] = [];
    await runWithGeminiRetry(
      async () => { calls++; if (calls < 2) throw e429("120s"); return "ok"; },
      { max429Ms: 60000, sleepFn: async (ms) => void delays.push(ms) },
    );
    assert("429 wait is capped at max429Ms", delays[0] === 60000, delays.join(","));
  }

  // ── Non-transient: fail fast, no retry ───────────────────────────────────────
  {
    let calls = 0;
    let threw = false;
    try {
      await runWithGeminiRetry(async () => { calls++; throw err({ code: 400, status: "INVALID_ARGUMENT" }); }, {
        sleepFn: async () => {},
      });
    } catch {
      threw = true;
    }
    assert("400 fails immediately", threw && calls === 1, `calls=${calls}`);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run();
