import { LogEntry, LogLevel, pickAllowed, sanitizeText } from './logEntry';

/** Destination for log entries. A sink may throw or reject; the logger never propagates that. */
export interface LogSink {
  write(entry: LogEntry): void | Promise<void>;
}

/** Fields supplied by the caller. `ts` and `level` are set by the logger. */
export type LogInput = Omit<LogEntry, 'ts' | 'level'>;

export interface Logger {
  info(input: LogInput): void;
  warn(input: LogInput): void;
  error(input: LogInput): void;
}

/**
 * Builds a logger that writes to `sink`. Each call keeps only allowlisted fields, trims
 * text values (control characters removed, 500 characters max), sets `ts` to the current
 * time, and writes one entry. A failing sink never throws into the caller.
 */
export function createLogger(sink: LogSink): Logger {
  let sinkFailureReported = false;

  const reportSinkFailure = (err: unknown): void => {
    if (sinkFailureReported) return;
    sinkFailureReported = true;
    const name = err instanceof Error ? err.name : 'UnknownError';
    process.stderr.write(`[log] sink gagal menulis entri (${name}); pesan lanjutan tidak dilaporkan.\n`);
  };

  const emit = (level: LogLevel, input: LogInput): void => {
    const entry = buildEntry(level, input);
    try {
      Promise.resolve(sink.write(entry)).catch(reportSinkFailure);
    } catch (err) {
      reportSinkFailure(err);
    }
  };

  return {
    info: (input) => emit('info', input),
    warn: (input) => emit('warn', input),
    error: (input) => emit('error', input),
  };
}

function buildEntry(level: LogLevel, input: LogInput): LogEntry {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(pickAllowed(input))) {
    cleaned[key] = typeof value === 'string' ? sanitizeText(value) : value;
  }
  delete cleaned.ts;
  delete cleaned.level;
  return { ts: new Date().toISOString(), level, ...cleaned } as LogEntry;
}
