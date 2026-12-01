// Feature: phase6-test-overlay, Property 7: Progress snapshot round trip
// **Validates: Requirements 4.3**
import fc from 'fast-check';
import type { ProgressState } from '../progress';
import {
  PROGRESS_STORAGE_KEY,
  createProgressStorage,
  parseProgress,
  serializeProgress,
  type ProgressStoragePort,
} from '../progressStorage';

const stateArb: fc.Arbitrary<ProgressState> = fc
  .uniqueArray(fc.integer({ min: 0, max: 100000 }), { minLength: 1, maxLength: 30 })
  .chain((nums) => {
    const ids = nums.map((n) => `tc-${n}`);
    return fc.record({
      projectId: fc.string({ maxLength: 20 }),
      revision: fc.nat({ max: 1000000 }),
      index: fc.integer({ min: 0, max: ids.length - 1 }),
      total: fc.constant(ids.length),
      testCaseIds: fc.constant(ids),
      done: fc.subarray(ids),
      runDevice: fc.option(fc.string({ maxLength: 20 }), { nil: null }),
      sensitiveWarningShown: fc.boolean(),
      updatedAt: fc
        .date({ min: new Date('2000-01-01'), max: new Date('2100-01-01'), noInvalidDate: true })
        .map((d) => d.toISOString()),
    });
  });

function fakePort(): ProgressStoragePort & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    async getItem(k) {
      return store.has(k) ? (store.get(k) as string) : null;
    },
    async setItem(k, v) {
      store.set(k, v);
    },
    async removeItem(k) {
      store.delete(k);
    },
  };
}

describe('Property 7: progress snapshot round trip', () => {
  it('parse(serialize(x)) equals x', () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        expect(parseProgress(serializeProgress(s))).toEqual(s);
      }),
      { numRuns: 100 },
    );
  });

  it('save then load through the storage port returns the same state', async () => {
    await fc.assert(
      fc.asyncProperty(stateArb, async (s) => {
        const port = fakePort();
        const storage = createProgressStorage(port);
        await storage.save(s);
        expect(port.store.has(PROGRESS_STORAGE_KEY)).toBe(true);
        expect(await storage.load()).toEqual(s);
        await storage.clear();
        expect(await storage.load()).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  it('arbitrary strings that are not valid snapshots yield null without throwing', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (raw) => {
        fc.pre(!isValidSnapshotJson(raw));
        expect(() => parseProgress(raw)).not.toThrow();
        expect(parseProgress(raw)).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  it('corrupted snapshots (truncated, wrong types, inconsistent) yield null without throwing', () => {
    fc.assert(
      fc.property(
        stateArb,
        fc.constantFrom('truncate', 'indexOutOfRange', 'totalMismatch', 'doneDuplicate', 'doneForeign', 'wrongType'),
        fc.nat({ max: 1000 }),
        (s, kind, n) => {
          let raw: string;
          switch (kind) {
            case 'truncate': {
              const full = serializeProgress(s);
              raw = full.slice(0, Math.min(n, full.length - 1));
              break;
            }
            case 'indexOutOfRange':
              raw = JSON.stringify({ ...s, index: s.total + n });
              break;
            case 'totalMismatch':
              raw = JSON.stringify({ ...s, total: s.total + 1 + n });
              break;
            case 'doneDuplicate':
              raw = JSON.stringify({ ...s, done: [s.testCaseIds[0], s.testCaseIds[0]] });
              break;
            case 'doneForeign':
              raw = JSON.stringify({ ...s, done: [...s.done, 'not-in-list'] });
              break;
            default:
              raw = JSON.stringify({ ...s, revision: String(n) });
          }
          expect(() => parseProgress(raw)).not.toThrow();
          expect(parseProgress(raw)).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('non-string inputs and non-object JSON yield null', () => {
    expect(parseProgress(null)).toBeNull();
    expect(parseProgress(undefined)).toBeNull();
    for (const raw of ['', 'null', '[]', '42', '"x"', '{}', 'true']) {
      expect(parseProgress(raw)).toBeNull();
    }
  });

  it('load returns null when the port throws or holds garbage', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 100 }), async (raw) => {
        fc.pre(!isValidSnapshotJson(raw));
        const port = fakePort();
        port.store.set(PROGRESS_STORAGE_KEY, raw);
        expect(await createProgressStorage(port).load()).toBeNull();
      }),
      { numRuns: 100 },
    );
    const failing: ProgressStoragePort = {
      getItem: () => Promise.reject(new Error('boom')),
      setItem: () => Promise.resolve(),
      removeItem: () => Promise.resolve(),
    };
    expect(await createProgressStorage(failing).load()).toBeNull();
  });
});

// Independent of parseProgress: a string can only be a snapshot if it is a JSON object.
function isValidSnapshotJson(raw: string): boolean {
  try {
    const v = JSON.parse(raw);
    return typeof v === 'object' && v !== null && !Array.isArray(v);
  } catch {
    return false;
  }
}
