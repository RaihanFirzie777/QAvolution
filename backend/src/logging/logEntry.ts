import { createHash } from 'crypto';

/** Field names that may appear in a log line. Anything else is dropped by pickAllowed. */
export const LOG_FIELDS = [
  'ts',
  'level',
  'source',
  'event',
  'requestId',
  'method',
  'path',
  'status',
  'durationMs',
  'errorCode',
  'sessionRef',
  'target',
  'operation',
  'attempts',
  'screen',
  'appVersion',
  'platform',
  'message',
] as const;

export type LogField = (typeof LOG_FIELDS)[number];
export type LogLevel = 'info' | 'warn' | 'error';
export type LogSource = 'FE' | 'GATEWAY' | 'INTEGRATION' | 'APP';

export interface LogEntry {
  /** ISO timestamp with zone offset. */
  ts: string;
  level: LogLevel;
  source: LogSource;
  event: string;
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  errorCode?: string;
  sessionRef?: string;
  target?: string;
  operation?: string;
  attempts?: number;
  screen?: string;
  appVersion?: string;
  platform?: string;
  message?: string;
}

/**
 * Copies only the allowlisted fields that are present and not undefined.
 * Values are copied as they are; sanitizing text is the caller's job (see sanitizeText).
 */
export function pickAllowed(entry: object): Partial<LogEntry> {
  const source = entry as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of LOG_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out as Partial<LogEntry>;
}

/**
 * Removes control characters (C0, DEL, C1, and the Unicode line/paragraph separators),
 * then truncates to `max` code points. Removing \r and \n keeps a value on one log line.
 */
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;

export function sanitizeText(value: string, max = 500): string {
  const cleaned = value.replace(CONTROL_CHARS, '');
  return Array.from(cleaned).slice(0, max).join('');
}

/** First 8 hex characters of SHA-256(sessionId). Identifies a session without exposing it. */
export function sessionRef(sessionId: string): string {
  return createHash('sha256').update(sessionId, 'utf8').digest('hex').slice(0, 8);
}

/**
 * Name of the daily log file for the local calendar date of `date` in timezone `tz`.
 * Example: log-2025-01-31.log
 */
export function logFileName(date: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: 'year' | 'month' | 'day'): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `log-${pick('year')}-${pick('month')}-${pick('day')}.log`;
}
