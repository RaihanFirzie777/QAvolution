import fc from 'fast-check';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { cleanupOldLogs, FileLogSink } from '../src/logging/fileLogSink';
import { LogEntry } from '../src/logging/logEntry';
import { createLogger, LogInput, LogSink } from '../src/logging/logger';
import { MemoryLogSink } from '../src/logging/memoryLogSink';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2025-06-15T12:00:00Z');

/** Creates a fresh folder under the OS temp directory. Never the real LOG_DIR. */
function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'qa-log-sink-'));
}

const NON_MATCHING_NAMES = [
  '.env',
  'notes.txt',
  'log-x.log',
  'log-2025-01-01.log.bak',
  'log-2025-1-01.log',
  'app-x.log',
];

const isoDayOffset = (daysAgo: number): string =>
  new Date(Date.UTC(2025, 5, 15) - daysAgo * DAY_MS).toISOString().slice(0, 10);

describe('cleanupOldLogs', () => {
  // Feature: phase5-api-gateway, Property 6: retention deletes only matching old files
  it('deletes only log-YYYY-MM-DD.log files older than the retention period', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 365 }),
        fc.uniqueArray(fc.integer({ min: 0, max: 400 }), { maxLength: 15 }),
        fc.subarray(NON_MATCHING_NAMES),
        async (retentionDays, daysAgoList, otherNames) => {
          const dir = makeTempDir();
          try {
            const matching = daysAgoList.map((k) => ({ name: `log-${isoDayOffset(k)}.log`, k }));
            for (const { name } of matching) fs.writeFileSync(path.join(dir, name), 'x');
            for (const name of otherNames) fs.writeFileSync(path.join(dir, name), `keep:${name}`);

            const deleted = await cleanupOldLogs(dir, retentionDays, NOW);

            // A file dated k days before today is old when k >= retentionDays.
            const expectedDeleted = matching.filter((m) => m.k >= retentionDays).map((m) => m.name);
            const expectedKept = [
              ...matching.filter((m) => m.k < retentionDays).map((m) => m.name),
              ...otherNames,
            ];

            expect([...deleted].sort()).toEqual([...new Set(expectedDeleted)].sort());
            expect(fs.readdirSync(dir).sort()).toEqual([...new Set(expectedKept)].sort());
            for (const name of otherNames) {
              expect(fs.readFileSync(path.join(dir, name), 'utf8')).toBe(`keep:${name}`);
            }
          } finally {
            fs.rmSync(dir, { recursive: true, force: true });
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('returns an empty list when the folder does not exist', async () => {
    const missing = path.join(makeTempDir(), 'does-not-exist');
    await expect(cleanupOldLogs(missing, 14, NOW)).resolves.toEqual([]);
  });
});

describe('logger with failing sinks', () => {
  const arbFields = fc.record({
    source: fc.constantFrom('FE' as const, 'GATEWAY' as const, 'INTEGRATION' as const, 'APP' as const),
    event: fc.string({ unit: 'binary', maxLength: 40 }),
    requestId: fc.option(fc.string({ unit: 'binary', maxLength: 20 }), { nil: undefined }),
    status: fc.option(fc.integer({ min: 100, max: 599 }), { nil: undefined }),
    message: fc.option(fc.string({ unit: 'binary', maxLength: 200 }), { nil: undefined }),
  });

  // Feature: phase5-api-gateway, Property 9: a sink that throws does not change the outcome of logger.info
  it('returns normally when the sink throws, the same as with a healthy sink', () => {
    fc.assert(
      fc.property(arbFields, (fields) => {
        const throwing: LogSink = {
          write() {
            throw new Error('disk penuh');
          },
        };
        const healthy = new MemoryLogSink();

        let thrown = false;
        let failingOutcome: unknown;
        try {
          failingOutcome = createLogger(throwing).info(fields);
        } catch {
          thrown = true;
        }
        const healthyOutcome = createLogger(healthy).info(fields);

        expect(thrown).toBe(false);
        expect(failingOutcome).toBe(healthyOutcome);
        expect(healthy.entries).toHaveLength(1);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase5-api-gateway, Property 9: a sink that rejects does not change the outcome of logger.info
  it('does not throw or leave an unhandled rejection when the sink rejects', async () => {
    await fc.assert(
      fc.asyncProperty(arbFields, async (fields) => {
        const rejecting: LogSink = {
          write() {
            return Promise.reject(new Error('koneksi putus'));
          },
        };
        expect(() => createLogger(rejecting).error(fields)).not.toThrow();
        await new Promise((resolve) => setImmediate(resolve));
      }),
      { numRuns: 100 },
    );
  });
});

describe('logger and file sink (unit)', () => {
  it('drops unknown fields, sets ts and level, and writes one entry', () => {
    const sink = new MemoryLogSink();
    createLogger(sink).warn({
      source: 'GATEWAY',
      event: 'http_request',
      status: 401,
      password: 'hunter2',
      message: 'baris\nbaru',
    } as LogInput);

    expect(sink.entries).toHaveLength(1);
    const entry = sink.entries[0];
    expect(entry).toMatchObject({ level: 'warn', source: 'GATEWAY', event: 'http_request', status: 401 });
    expect(entry.message).toBe('barisbaru');
    expect(entry).not.toHaveProperty('password');
    expect(Number.isNaN(Date.parse(entry.ts))).toBe(false);
  });

  it('writes one JSON line per entry into the file for the entry date, in order', async () => {
    const dir = makeTempDir();
    try {
      const sink = new FileLogSink({ dir: path.join(dir, 'logs'), tz: 'Asia/Jakarta' });
      const entries: LogEntry[] = Array.from({ length: 50 }, (_, i): LogEntry => ({
        ts: new Date(Date.UTC(2025, 0, 31, 10, 0, i)).toISOString(),
        level: 'info',
        source: 'APP',
        event: `e${i}`,
      }));
      for (const entry of entries) sink.write(entry);
      await sink.flush();

      const lines = fs
        .readFileSync(path.join(dir, 'logs', 'log-2025-01-31.log'), 'utf8')
        .split('\n')
        .filter(Boolean);
      expect(lines.map((l) => JSON.parse(l).event)).toEqual(entries.map((e) => e.event));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reports a write failure to stderr once and keeps the process running', async () => {
    const dir = makeTempDir();
    const blocker = path.join(dir, 'not-a-folder');
    fs.writeFileSync(blocker, 'x');
    const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const sink = new FileLogSink({ dir: path.join(blocker, 'logs'), tz: 'Asia/Jakarta' });
      const entry: LogEntry = { ts: NOW.toISOString(), level: 'info', source: 'APP', event: 'x' };
      sink.write(entry);
      sink.write(entry);
      await expect(sink.flush()).resolves.toBeUndefined();

      const reports = stderr.mock.calls.filter(([chunk]) => String(chunk).includes('gagal menulis'));
      expect(reports).toHaveLength(1);
    } finally {
      stderr.mockRestore();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
