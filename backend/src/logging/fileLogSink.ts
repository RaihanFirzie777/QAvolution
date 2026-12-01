import * as fs from 'fs/promises';
import * as path from 'path';
import { LogEntry, logFileName } from './logEntry';
import type { LogSink } from './logger';

const DAY_MS = 24 * 60 * 60 * 1000;
const LOG_FILE_PATTERN = /^log-\d{4}-\d{2}-\d{2}\.log$/;

export interface FileLogSinkOptions {
  /** Folder for log files (LOG_DIR). Created on first write if missing. */
  dir: string;
  /** Timezone used to pick the daily file name (LOG_TZ). */
  tz: string;
}

/**
 * Appends each entry as one JSON line to `dir/log-YYYY-MM-DD.log`. Writes go through a
 * single queue, so lines from concurrent calls never interleave. A failed write is
 * reported to stderr once per error code and does not stop later writes.
 */
export class FileLogSink implements LogSink {
  private queue: Promise<void> = Promise.resolve();
  private dirReady = false;
  private readonly reportedCodes = new Set<string>();

  constructor(private readonly options: FileLogSinkOptions) {}

  write(entry: LogEntry): void {
    const line = `${JSON.stringify(entry)}\n`;
    this.queue = this.queue
      .then(() => this.append(entry, line))
      .catch((err: unknown) => this.report(err));
  }

  /** Resolves after every write queued so far has finished, successfully or not. */
  flush(): Promise<void> {
    return this.queue;
  }

  private async append(entry: LogEntry, line: string): Promise<void> {
    if (!this.dirReady) {
      await fs.mkdir(this.options.dir, { recursive: true });
      this.dirReady = true;
    }
    const file = path.join(this.options.dir, logFileName(new Date(entry.ts), this.options.tz));
    await fs.appendFile(file, line, 'utf8');
  }

  private report(err: unknown): void {
    const code = errorCode(err);
    if (this.reportedCodes.has(code)) return;
    this.reportedCodes.add(code);
    process.stderr.write(`[log] gagal menulis file log (${code}); galat serupa tidak dilaporkan lagi.\n`);
  }
}

/**
 * Deletes `log-YYYY-MM-DD.log` files in `dir` whose date is `retentionDays` or more days
 * before the UTC date of `now`. Other files are never touched, including names that
 * look similar (log-x.log, log-2025-01-01.log.bak). A missing folder means nothing to delete.
 * Returns the names of the deleted files.
 */
export async function cleanupOldLogs(dir: string, retentionDays: number, now: Date): Promise<string[]> {
  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return [];
    throw err;
  }

  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const cutoff = todayUtc - retentionDays * DAY_MS;
  const deleted: string[] = [];

  for (const name of names) {
    if (!LOG_FILE_PATTERN.test(name)) continue;
    const [year, month, day] = name.slice(4, 14).split('-').map(Number);
    const fileDay = Date.UTC(year, month - 1, day);
    if (fileDay > cutoff) continue;

    const full = path.join(dir, name);
    try {
      const stat = await fs.lstat(full);
      if (!stat.isFile()) continue;
      await fs.unlink(full);
      deleted.push(name);
    } catch (err) {
      process.stderr.write(`[log] gagal menghapus file log lama (${errorCode(err)}).\n`);
    }
  }
  return deleted;
}

function errorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    if (err instanceof Error) return err.name;
  }
  return 'UNKNOWN';
}
