// In-process operational counters (Phase 4A). They live in memory, reset when the process restarts, and describe this
// one instance only; a hosted deployment exports them (GET /api/metrics, token-protected) or scrapes the structured logs.
// No request content, user names or employee data are recorded: only counts and durations.

const BUCKETS_MS = [50, 100, 250, 500, 1000, 2500] as const;

const state = {
  startedAt: new Date(),
  requests: 0,
  byStatusClass: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 } as Record<string, number>,
  latency: new Array<number>(BUCKETS_MS.length + 1).fill(0),
  latencySumMs: 0,
  authFailures: 0,
  rateLimited: 0,
  readinessFailures: 0,
};

export function recordRequest(status: number, durationMs: number) {
  state.requests++;
  const cls = `${Math.floor(status / 100)}xx`;
  if (cls in state.byStatusClass) state.byStatusClass[cls]++;
  const i = BUCKETS_MS.findIndex((b) => durationMs <= b);
  state.latency[i === -1 ? BUCKETS_MS.length : i]++;
  state.latencySumMs += durationMs;
  if (status === 429) state.rateLimited++;
}

/** A failed sign-in (wrong credentials or deactivated account); never the identifier that was tried. */
export const recordAuthFailure = () => void state.authFailures++;
export const recordReadinessFailure = () => void state.readinessFailures++;

export function metricsSnapshot() {
  const mem = process.memoryUsage();
  return {
    startedAt: state.startedAt.toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    requests: { total: state.requests, byStatusClass: { ...state.byStatusClass }, rateLimited: state.rateLimited },
    latencyMs: {
      buckets: Object.fromEntries([...BUCKETS_MS.map((b, i) => [`le_${b}`, state.latency[i]]), ["gt_2500", state.latency[BUCKETS_MS.length]]]),
      average: state.requests ? Math.round(state.latencySumMs / state.requests) : null,
    },
    authFailures: state.authFailures,
    readinessFailures: state.readinessFailures,
    memoryMb: { rss: Math.round(mem.rss / 1048576), heapUsed: Math.round(mem.heapUsed / 1048576) },
  };
}

/** Tests only. */
export function resetMetrics() {
  state.requests = 0;
  state.byStatusClass = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 };
  state.latency.fill(0);
  state.latencySumMs = 0;
  state.authFailures = 0;
  state.rateLimited = 0;
  state.readinessFailures = 0;
}
