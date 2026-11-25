// Structured, privacy-aware logging (Phase 4A). One JSON object per line on stdout (info/debug) or stderr (warn/error),
// which container platforms collect as-is. Values under sensitive keys (passwords, tokens, cookies, authorization
// headers, secrets) are replaced with "[REDACTED]" at any depth, and long strings are truncated, so a log line can
// never carry a credential. Callers log identifiers (user id, request id), never request bodies or employee details.
import type { LogLevel } from "../config.js";

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };
const SENSITIVE = /pass(word)?|secret|token|cookie|authori[sz]ation|session|jwt|api[-_]?key|credential|hash|smtp_pass/i;
const MAX_STRING = 500;
const MAX_DEPTH = 5;

/** A copy of `value` that is safe to log. */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…[truncated]` : value;
  if (typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[depth limit]";
  if (value instanceof Error) return { name: value.name, message: redact(value.message, depth + 1) };
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = SENSITIVE.test(k) ? "[REDACTED]" : redact(v, depth + 1);
  return out;
}

type Fields = Record<string, unknown>;
export type LogSink = (line: string, level: LogLevel) => void;

const defaultSink: LogSink = (line, level) => (level === "warn" || level === "error" ? process.stderr : process.stdout).write(`${line}\n`);

export interface Logger {
  debug(msg: string, fields?: Fields): void;
  info(msg: string, fields?: Fields): void;
  warn(msg: string, fields?: Fields): void;
  error(msg: string, fields?: Fields): void;
}

export function createLogger(level: LogLevel, sink: LogSink = defaultSink, base: Fields = {}): Logger {
  const write = (lvl: Exclude<LogLevel, "silent">, msg: string, fields?: Fields) => {
    if (ORDER[lvl] < ORDER[level]) return;
    const entry = { time: new Date().toISOString(), level: lvl, msg, ...base, ...(redact(fields ?? {}) as Fields) };
    sink(JSON.stringify(entry), lvl);
  };
  return {
    debug: (m, f) => write("debug", m, f),
    info: (m, f) => write("info", m, f),
    warn: (m, f) => write("warn", m, f),
    error: (m, f) => write("error", m, f),
  };
}

// The process-wide logger. The level is read here (not from config.ts) so logging works even while the
// configuration is being validated; config.ts validates the same variable.
const envLevel = (process.env.LOG_LEVEL?.trim().toLowerCase() || (process.env.NODE_ENV === "test" ? "silent" : "info")) as LogLevel;
export const logger = createLogger(envLevel in ORDER ? envLevel : "info", defaultSink, { service: "jrp-api" });
