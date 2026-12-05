// Unit tests for the persistence adapter (task 7.3).
// Uses a fake in-memory StorageLike, so no AsyncStorage is involved.
// Requirements: 2.5, 2.6, 11.1, 11.2, 11.5, 11.6.

import {
  createEmptyState,
  loadState,
  saveState,
  serialize,
  STATE_VERSION,
  STORAGE_KEY,
  type StorageLike,
} from '../workspaceStorage';
import { createSeedData } from '../../store/seed';
import type { AppState } from '../../types/workspace';

const NOW = new Date(2026, 5, 15, 10, 0, 0);

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();
  setCalls = 0;
  failSet: Error | null = null;

  async getItem(key: string): Promise<string | null> {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.setCalls += 1;
    if (this.failSet) throw this.failSet;
    this.data.set(key, value);
  }
}

/** A small valid state that differs from the seed. */
function customState(activeProductId: string | null): AppState {
  return {
    version: STATE_VERSION,
    activeProductId,
    requirements: [
      {
        id: 'REQ-X-1',
        productId: 'brimo',
        title: 'Requirement khusus',
        description: 'Deskripsi',
        status: 'Draft',
        priority: 'Rendah',
        createdAt: '2026-06-01T00:00:00.000Z',
      },
    ],
    testCases: [],
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

describe('loadState', () => {
  // Diubah mengikuti Revisi R3 (phase8-scenario-generator): instalasi baru dimulai dengan
  // state kosong dan tidak ada penulisan ke storage. Sebelumnya tes ini mengharapkan seed.
  it('starts with an empty store and writes nothing on first run (Req 11.1, R3)', async () => {
    const storage = new MemoryStorage();
    const { state, seeded } = await loadState(storage, NOW);

    expect(seeded).toBe(false);
    expect(state).toEqual(createEmptyState());
    expect(storage.setCalls).toBe(0);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });

  it('keeps existing valid data and skips the seed (Req 11.2)', async () => {
    const storage = new MemoryStorage();
    const stored = customState(null);
    storage.data.set(STORAGE_KEY, serialize(stored));

    const { state, seeded } = await loadState(storage, NOW);

    expect(seeded).toBe(false);
    expect(state).toEqual(stored);
    expect(storage.setCalls).toBe(0);
    expect(storage.data.get(STORAGE_KEY)).toBe(serialize(stored));
  });

  it('reseeds and overwrites unparseable JSON (Req 11.5)', async () => {
    const storage = new MemoryStorage();
    storage.data.set(STORAGE_KEY, '{not valid json');

    const { state, seeded } = await loadState(storage, NOW);

    expect(seeded).toBe(true);
    expect(state).toEqual(createSeedData(NOW));
    expect(JSON.parse(storage.data.get(STORAGE_KEY) as string)).toEqual(createSeedData(NOW));
  });

  it.each<[string, unknown]>([
    ['a non-object value', 42],
    ['a wrong version', { ...customState(null), version: STATE_VERSION + 1 }],
    ['a missing array', { ...customState(null), testCases: undefined }],
    [
      'an invalid enum value',
      {
        ...customState(null),
        requirements: [{ ...customState(null).requirements[0], status: 'Unknown' }],
      },
    ],
    ['a non-string activeProductId', { ...customState(null), activeProductId: 7 }],
  ])('reseeds and overwrites %s (Req 11.5)', async (_label, value) => {
    const storage = new MemoryStorage();
    storage.data.set(STORAGE_KEY, JSON.stringify(value));

    const { state, seeded } = await loadState(storage, NOW);

    expect(seeded).toBe(true);
    expect(state).toEqual(createSeedData(NOW));
    expect(JSON.parse(storage.data.get(STORAGE_KEY) as string)).toEqual(createSeedData(NOW));
  });

  it('restores a known active product id (Req 2.5)', async () => {
    const storage = new MemoryStorage();
    storage.data.set(STORAGE_KEY, serialize(customState('qita')));

    const { state, seeded } = await loadState(storage, NOW);

    expect(seeded).toBe(false);
    expect(state.activeProductId).toBe('qita');
  });

  it('treats an unknown active product id as not selected (Req 2.6)', async () => {
    const storage = new MemoryStorage();
    const stored = customState('produk-hilang');
    storage.data.set(STORAGE_KEY, serialize(stored));

    const { state, seeded } = await loadState(storage, NOW);

    expect(seeded).toBe(false);
    expect(state.activeProductId).toBeNull();
    expect(state.requirements).toEqual(stored.requirements);
  });
});

describe('saveState', () => {
  it('writes the serialized state under STORAGE_KEY', async () => {
    const storage = new MemoryStorage();
    const state = customState('brimo');

    await saveState(storage, state);

    expect(storage.data.get(STORAGE_KEY)).toBe(serialize(state));
  });

  it('propagates a rejected setItem (Req 11.6)', async () => {
    const storage = new MemoryStorage();
    const failure = new Error('disk full');
    storage.failSet = failure;

    await expect(saveState(storage, customState(null))).rejects.toBe(failure);
  });
});
