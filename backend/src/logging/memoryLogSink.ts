import type { LogEntry } from './logEntry';
import type { LogSink } from './logger';

/** Keeps entries in memory. Used by tests so they never touch the disk. */
export class MemoryLogSink implements LogSink {
  readonly entries: LogEntry[] = [];

  write(entry: LogEntry): void {
    this.entries.push(entry);
  }
}
