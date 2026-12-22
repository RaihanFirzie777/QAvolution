import * as fc from 'fast-check';
import {
  CLEANUP_MAX_CONCURRENCY,
  createCancelToken,
  planCleanup,
  runCleanup,
  type CleanupClient,
  type CleanupMode,
  type CleanupProgress,
} from '../testSetCleanup';
import type { ClientResult } from '../../services/confluence';

type Sets = Record<string, string[]>;
type FakeOptions = {
  /** Key -> status HTTP yang dikembalikan deleteIssue. */
  failWith?: Record<string, number>;
  /** Ukuran halaman maksimum server. */
  pageCap?: number;
  /** Dipanggil sebelum deleteIssue menjawab. */
  onDelete?: (key: string) => void;
};

const http = (status: number): ClientResult<null> => ({
  ok: false,
  error: { kind: 'http', status, duplicateTitle: false },
  message: `HTTP ${status}: gagal`,
});

/** Menyerahkan giliran beberapa kali (microtask) agar penghapusan bersamaan benar-benar tumpang tindih. */
async function tick(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
}

/** Jira palsu: Test Set menyimpan daftar Test, penghapusan Test memutasi daftar, mencatat urutan panggilan. */
function fakeJira(initial: Sets, options: FakeOptions = {}) {
  const sets: Sets = Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, [...v]]));
  const existing = new Set<string>([...Object.keys(sets), ...Object.values(sets).flat()]);
  const log: string[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const client: CleanupClient = {
    async listTestsInTestSet(testSetKey, startAt, maxResults) {
      log.push(`list:${testSetKey}:${startAt}`);
      const all = (sets[testSetKey] ?? []).filter((k) => existing.has(k));
      const size = Math.min(maxResults, options.pageCap ?? 1000);
      return { ok: true, value: { total: all.length, keys: all.slice(startAt, startAt + size), startAt } };
    },
    async deleteIssue(key) {
      log.push(`delete:${key}`);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      options.onDelete?.(key);
      await tick();
      inFlight -= 1;
      const status = options.failWith?.[key];
      if (status !== undefined) return http(status);
      if (!existing.has(key)) return http(404);
      existing.delete(key);
      return { ok: true, value: null };
    },
  };
  return { client, log, existing, stats: () => ({ maxInFlight }) };
}

/** Key valid ala Jira: PRJ-<angka>. */
const keys = (from: number, n: number): string[] => Array.from({ length: n }, (_, i) => `PRJ-${from + i}`);

describe('planCleanup', () => {
  it('plans test deletions only or tests plus set, deduplicating test keys', () => {
    const input = [
      { key: 'PRJ-1', testKeys: ['PRJ-10', 'PRJ-11', 'PRJ-10'] },
      { key: 'PRJ-2', testKeys: [] },
      { key: 'PRJ-1', testKeys: ['PRJ-99'] },
    ];
    const a = planCleanup(input, 'testsOnly');
    expect(a.sets).toEqual([
      { key: 'PRJ-1', testKeys: ['PRJ-10', 'PRJ-11'], deleteSet: false },
      { key: 'PRJ-2', testKeys: [], deleteSet: false },
    ]);
    expect([a.totalTests, a.totalSets, a.totalOperations]).toEqual([2, 0, 2]);
    const b = planCleanup(input, 'testsAndSet');
    expect([b.totalTests, b.totalSets, b.totalOperations]).toEqual([2, 2, 4]);
    expect(b.sets.every((s) => s.deleteSet)).toBe(true);
  });
});

describe('runCleanup', () => {
  it('reads 250 tests with paging, deletes all and then the Test Set', async () => {
    const t = keys(1000, 250);
    const jira = fakeJira({ 'PRJ-1': t }, { pageCap: 100 });
    const progress: CleanupProgress[] = [];
    const s = await runCleanup({
      client: jira.client,
      testSetKeys: ['PRJ-1'],
      mode: 'testsAndSet',
      onProgress: (p) => progress.push({ ...p }),
    });
    expect(s.sets).toHaveLength(1);
    expect(s.sets[0]).toMatchObject({ key: 'PRJ-1', total: 250, deleted: 250, notFound: 0, failed: 0, setDeleted: true });
    expect(s.stopped).toBeUndefined();
    expect(s.setsDeleted).toBe(1);
    expect(jira.existing.size).toBe(0);
    expect(jira.log.filter((l) => l.startsWith('list:'))).toEqual(['list:PRJ-1:0', 'list:PRJ-1:100', 'list:PRJ-1:200']);
    expect(jira.log[jira.log.length - 1]).toBe('delete:PRJ-1');
    expect(progress[0]).toEqual({ done: 0, total: 251, current: null });
    expect(progress[progress.length - 1]).toEqual({ done: 251, total: 251, current: 'PRJ-1' });
    expect(jira.stats().maxInFlight).toBeLessThanOrEqual(3);
  });

  it('keeps the Test Set in testsOnly mode', async () => {
    const jira = fakeJira({ 'PRJ-1': keys(10, 5) });
    const s = await runCleanup({ client: jira.client, testSetKeys: ['PRJ-1'], mode: 'testsOnly' });
    expect(s.sets[0]).toMatchObject({ deleted: 5, setDeleted: 'skipped' });
    expect(jira.existing.has('PRJ-1')).toBe(true);
    expect(jira.log).not.toContain('delete:PRJ-1');
  });

  it('counts a 404 as notFound and still deletes the set', async () => {
    const jira = fakeJira({ 'PRJ-1': keys(10, 4) });
    // PRJ-99 terbaca di daftar tetapi sudah dihapus pihak lain sebelum giliran hapus.
    const client: CleanupClient = {
      listTestsInTestSet: async (k, a, m) => {
        const r = await jira.client.listTestsInTestSet(k, a, m);
        if (r.ok) {
          r.value.keys.push('PRJ-99');
          r.value.total += 1;
        }
        return r;
      },
      deleteIssue: jira.client.deleteIssue,
    };
    const s = await runCleanup({ client, testSetKeys: ['PRJ-1'], mode: 'testsAndSet' });
    expect(s.sets[0]).toMatchObject({ notFound: 1, failed: 0, setDeleted: true });
    expect(s.notFound).toBe(1);
  });

  it('skips the Test Set with a reason when a test fails, and retry finishes the job', async () => {
    const jira = fakeJira({ 'PRJ-1': keys(10, 6) }, { failWith: { 'PRJ-13': 500 } });
    const s = await runCleanup({ client: jira.client, testSetKeys: ['PRJ-1'], mode: 'testsAndSet' });
    expect(s.sets[0]).toMatchObject({ deleted: 5, failed: 1, setDeleted: 'skipped' });
    expect(s.sets[0].reason).toBeTruthy();
    expect(s.sets[0].failures).toEqual([{ key: 'PRJ-13', message: 'HTTP 500: gagal' }]);
    expect(s.stopped).toBeUndefined();
    expect(jira.existing.has('PRJ-1')).toBe(true);

    const healthy = fakeJira({ 'PRJ-1': keys(10, 6) });
    for (const k of keys(10, 6)) if (k !== 'PRJ-13') healthy.existing.delete(k);
    const retry = await runCleanup({ client: healthy.client, testSetKeys: ['PRJ-1'], mode: 'testsAndSet' });
    expect(retry.sets[0]).toMatchObject({ total: 1, deleted: 1, failed: 0, setDeleted: true });
  });

  it('stops everything on 403 and reports the auth reason', async () => {
    const jira = fakeJira({ 'PRJ-1': keys(10, 20), 'PRJ-2': keys(100, 5) }, { failWith: { 'PRJ-10': 403 } });
    const s = await runCleanup({ client: jira.client, testSetKeys: ['PRJ-1', 'PRJ-2'], mode: 'testsAndSet', concurrency: 1 });
    expect(s.stopped).toBe('auth');
    expect(s.message).toContain('403');
    expect(s.sets[0]).toMatchObject({ failed: 1, setDeleted: 'skipped', stopped: 'auth' });
    expect(s.sets[1]).toMatchObject({ deleted: 0, setDeleted: 'skipped', stopped: 'auth' });
    expect(jira.log.filter((l) => l.startsWith('delete:'))).toEqual(['delete:PRJ-10']);
  });

  it('cancelling stops new items, lets running ones finish, and keeps the Test Set', async () => {
    const token = createCancelToken();
    const jira = fakeJira({ 'PRJ-1': keys(10, 30) }, { onDelete: (k) => k === 'PRJ-12' && token.cancel() });
    const s = await runCleanup({ client: jira.client, testSetKeys: ['PRJ-1'], mode: 'testsAndSet', signal: token });
    expect(s.stopped).toBe('cancelled');
    expect(s.sets[0].setDeleted).toBe('skipped');
    expect(s.sets[0].stopped).toBe('cancelled');
    expect(s.deleted).toBeGreaterThanOrEqual(3);
    expect(s.deleted).toBeLessThan(30);
    expect(jira.existing.has('PRJ-1')).toBe(true);
  });

  it('accepts an AbortSignal and does nothing when it is already aborted', async () => {
    const ac = new AbortController();
    ac.abort();
    const jira = fakeJira({ 'PRJ-1': keys(10, 3) });
    const s = await runCleanup({ client: jira.client, testSetKeys: ['PRJ-1'], mode: 'testsAndSet', signal: ac.signal });
    expect(s.stopped).toBe('cancelled');
    expect(jira.log).toEqual([]);
  });

  it('never throws when the client throws or the progress callback throws', async () => {
    const boom: CleanupClient = {
      listTestsInTestSet: async () => {
        throw new Error('x');
      },
      deleteIssue: async () => {
        throw new Error('y');
      },
    };
    const a = await runCleanup({ client: boom, testSetKeys: ['PRJ-1'], mode: 'testsAndSet' });
    expect(a.sets[0].stopped).toBe('error');

    const jira = fakeJira({ 'PRJ-1': keys(10, 2) });
    const b = await runCleanup({
      client: jira.client,
      testSetKeys: ['PRJ-1'],
      mode: 'testsAndSet',
      onProgress: () => {
        throw new Error('ui');
      },
    });
    expect(b.sets[0].setDeleted).toBe(true);
  });

  it('marks a Test Set as error when its listing is incomplete', async () => {
    const client: CleanupClient = {
      listTestsInTestSet: async (_k, startAt) => ({ ok: true, value: { total: 5, keys: [], startAt } }),
      deleteIssue: async () => ({ ok: true, value: null }),
    };
    const s = await runCleanup({ client, testSetKeys: ['PRJ-1'], mode: 'testsAndSet' });
    expect(s.sets[0]).toMatchObject({ setDeleted: 'skipped', stopped: 'error' });
  });

  it('uses the injected clock', async () => {
    const jira = fakeJira({ 'PRJ-1': keys(10, 1) });
    let t = 100;
    const s = await runCleanup({ client: jira.client, testSetKeys: ['PRJ-1'], mode: 'testsOnly', now: () => (t += 5) });
    expect(s.startedAt).toBe(105);
    expect(s.finishedAt).toBe(110);
  });
});

describe('runCleanup properties', () => {
  const modeArb = fc.constantFrom<CleanupMode>('testsOnly', 'testsAndSet');
  /** 1 sampai 3 Test Set, masing-masing 0 sampai 12 Test dengan key unik global. */
  const layoutArb = fc
    .array(fc.integer({ min: 0, max: 12 }), { minLength: 1, maxLength: 3 })
    .map((sizes) => {
      const sets: Sets = {};
      let next = 1000;
      sizes.forEach((n, i) => {
        sets[`PRJ-${i + 1}`] = keys(next, n);
        next += n;
      });
      return sets;
    });

  it('Feature phase11-collab-part2, property: a Test Set is deleted only after all its Tests, and concurrency never exceeds 3', async () => {
    // **Validates: Requirements 14.3, 14.4, 14.5**
    await fc.assert(
      fc.asyncProperty(
        layoutArb,
        modeArb,
        fc.integer({ min: 1, max: 8 }),
        fc.array(fc.integer({ min: 0, max: 40 }), { maxLength: 4 }),
        fc.constantFrom(500, 400),
        async (layout, mode, concurrency, failPicks, failStatus) => {
          const all = Object.values(layout).flat();
          const failWith: Record<string, number> = {};
          for (const p of failPicks) if (all.length > 0) failWith[all[p % all.length]] = failStatus;
          const jira = fakeJira(layout, { failWith });
          const s = await runCleanup({ client: jira.client, testSetKeys: Object.keys(layout), mode, concurrency });
          expect(jira.stats().maxInFlight).toBeLessThanOrEqual(CLEANUP_MAX_CONCURRENCY);
          for (const [setKey, testKeys] of Object.entries(layout)) {
            const setIdx = jira.log.indexOf(`delete:${setKey}`);
            if (setIdx >= 0) {
              expect(mode).toBe('testsAndSet');
              for (const tk of testKeys) {
                expect(jira.existing.has(tk)).toBe(false);
                const idx = jira.log.indexOf(`delete:${tk}`);
                expect(idx).toBeGreaterThanOrEqual(0);
                expect(idx).toBeLessThan(setIdx);
              }
            }
            const anyFailed = testKeys.some((k) => failWith[k] !== undefined);
            if (anyFailed) expect(setIdx).toBe(-1);
            const r = s.sets.find((x) => x.key === setKey);
            expect(r?.total).toBe(testKeys.length);
            expect((r?.deleted ?? 0) + (r?.notFound ?? 0) + (r?.failed ?? 0)).toBe(testKeys.length);
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it('Feature phase11-collab-part2, property: cancelling means no Test Set is deleted', async () => {
    // **Validates: Requirements 14.4, 14.5**
    await fc.assert(
      fc.asyncProperty(layoutArb, fc.integer({ min: 0, max: 20 }), async (layout, cancelAfter) => {
        const token = createCancelToken();
        const testKeys = new Set(Object.values(layout).flat());
        let testDeletes = 0;
        let logRef: string[] = [];
        let cancelPos = -1;
        const jira = fakeJira(layout, {
          onDelete: (k) => {
            if (!testKeys.has(k)) return;
            testDeletes += 1;
            if (testDeletes === cancelAfter) {
              token.cancel();
              cancelPos = logRef.length;
            }
          },
        });
        logRef = jira.log;
        const s = await runCleanup({ client: jira.client, testSetKeys: Object.keys(layout), mode: 'testsAndSet', signal: token });
        if (cancelPos >= 0) {
          expect(s.stopped).toBe('cancelled');
          // Setelah pembatalan tidak ada Test Set yang dihapus.
          const afterCancel = jira.log.slice(cancelPos).filter((l) => l.startsWith('delete:'));
          for (const l of afterCancel) expect(Object.keys(layout)).not.toContain(l.slice('delete:'.length));
          for (const set of s.sets) {
            const complete = set.deleted + set.notFound === set.total;
            if (!complete) expect(set.setDeleted).toBe('skipped');
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it('Feature phase11-collab-part2, property: a 403 stops all further deletes', async () => {
    // **Validates: Requirements 14.4**
    await fc.assert(
      fc.asyncProperty(layoutArb, fc.integer({ min: 0, max: 40 }), modeArb, async (layout, pick, mode) => {
        const all = Object.values(layout).flat();
        fc.pre(all.length > 0);
        const bad = all[pick % all.length];
        const jira = fakeJira(layout, { failWith: { [bad]: 403 } });
        const s = await runCleanup({ client: jira.client, testSetKeys: Object.keys(layout), mode });
        expect(s.stopped).toBe('auth');
        const deletes = jira.log.filter((l) => l.startsWith('delete:'));
        const badIdx = deletes.indexOf(`delete:${bad}`);
        // Hanya item yang sudah berjalan bersamaan (maks. 3 termasuk yang gagal) yang boleh menyusul.
        expect(deletes.length - 1 - badIdx).toBeLessThan(CLEANUP_MAX_CONCURRENCY);
        // Tidak ada Test Set yang dihapus setelah galat 403.
        const afterBad = deletes.slice(badIdx + 1);
        for (const setKey of Object.keys(layout)) expect(afterBad).not.toContain(`delete:${setKey}`);
        // Test Set milik Test yang gagal tidak pernah dihapus.
        const owner = Object.keys(layout).find((k) => layout[k].includes(bad));
        expect(deletes).not.toContain(`delete:${owner}`);
      }),
      { numRuns: 60 },
    );
  });
});
