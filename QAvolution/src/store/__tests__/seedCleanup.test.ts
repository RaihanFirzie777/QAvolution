// src/store/__tests__/seedCleanup.test.ts
// Phase 8 task 12.3: empty first-run state and removal of sample records (Req 19.4 to 19.7).

import { createSeedData } from '../seed';
import { removeSeedRecords } from '../seedCleanup';
import { createEmptyState, loadState, STORAGE_KEY, type StorageLike } from '../../services/workspaceStorage';
import type { AppState, Requirement } from '../../types/workspace';

const NOW = new Date('2026-03-10T09:30:00.000Z');
const LATER_INSTALL = new Date('2025-01-15T10:00:00.000Z');

function memoryStorage(): StorageLike & { writes: number } {
  const data = new Map<string, string>();
  const storage = {
    writes: 0,
    getItem: async (key: string) => data.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      storage.writes += 1;
      data.set(key, value);
    },
  };
  return storage;
}

/** A record the user created with ids that seed.ts never produces. */
function userRequirement(): Requirement {
  return {
    id: 'REQ-USER-001',
    productId: 'brimo',
    title: 'Requirement buatan user',
    description: 'Dibuat sendiri oleh tester.',
    status: 'Draft',
    priority: 'Sedang',
    createdAt: '2026-03-01T08:00:00.000Z',
  };
}

describe('empty first-run state (Req 19.4)', () => {
  it('loadState on an empty store returns no records and does not write seed data', async () => {
    const storage = memoryStorage();
    const { state } = await loadState(storage, NOW);

    expect(state.requirements).toEqual([]);
    expect(state.testCases).toEqual([]);
    expect(state.evidence).toEqual([]);
    expect(state.activities).toEqual([]);
    expect(state.projects).toEqual([]);
    expect(state.version).toBe(2);
    expect(storage.writes).toBe(0);
  });

  it('createEmptyState matches the first-run state', async () => {
    const { state } = await loadState(memoryStorage(), NOW);
    expect(state).toEqual(createEmptyState());
  });

  it('createSeedData still returns the sample records for tests', () => {
    const seed = createSeedData(NOW);
    expect(seed.requirements.length).toBeGreaterThan(0);
    expect(seed.testCases.length).toBeGreaterThan(0);
    expect(seed.evidence.length).toBeGreaterThan(0);
    expect(seed.activities.length).toBeGreaterThan(0);
  });
});

describe('removeSeedRecords (Req 19.5 to 19.7)', () => {
  it('removes every unchanged seed record', () => {
    const cleaned = removeSeedRecords(createSeedData(NOW));

    expect(cleaned.requirements).toEqual([]);
    expect(cleaned.testCases).toEqual([]);
    expect(cleaned.evidence).toEqual([]);
    expect(cleaned.activities).toEqual([]);
  });

  it('removes seed records saved by an install at another time', () => {
    const cleaned = removeSeedRecords(createSeedData(LATER_INSTALL));

    expect(cleaned.requirements).toEqual([]);
    expect(cleaned.activities).toEqual([]);
  });

  it('keeps a seed record whose content the user changed, even though its id matches', () => {
    const seed = createSeedData(NOW);
    const edited = seed.requirements.map((r) =>
      r.id === 'REQ-BRIMO-001' ? { ...r, title: 'Judul sudah diubah user' } : r,
    );
    const cleaned = removeSeedRecords({ ...seed, requirements: edited });

    expect(cleaned.requirements.map((r) => r.id)).toEqual(['REQ-BRIMO-001']);
    expect(cleaned.requirements[0].title).toBe('Judul sudah diubah user');
    expect(cleaned.testCases).toEqual([]);
  });

  it('keeps a seed record whose createdAt the user changed', () => {
    const seed = createSeedData(NOW);
    const edited = seed.requirements.map((r) =>
      r.id === 'REQ-QITA-003' ? { ...r, createdAt: '2026-03-09T00:00:00.000Z' } : r,
    );
    const cleaned = removeSeedRecords({ ...seed, requirements: edited });

    expect(cleaned.requirements.map((r) => r.id)).toEqual(['REQ-QITA-003']);
  });

  it('keeps records the user created', () => {
    const seed = createSeedData(NOW);
    const withUser: AppState = {
      ...seed,
      requirements: [...seed.requirements, userRequirement()],
    };
    const cleaned = removeSeedRecords(withUser);

    expect(cleaned.requirements).toEqual([userRequirement()]);
    expect(cleaned.testCases).toEqual([]);
  });

  it('returns the same object when the state has no seed records', () => {
    const userOnly: AppState = { ...createEmptyState(), requirements: [userRequirement()] };
    expect(removeSeedRecords(userOnly)).toBe(userOnly);

    const empty = createEmptyState();
    expect(removeSeedRecords(empty)).toBe(empty);
  });

  it('gives the same result when run twice', () => {
    const seed = createSeedData(NOW);
    const edited = seed.requirements.map((r) =>
      r.id === 'REQ-BRIMO-001' ? { ...r, title: 'Judul sudah diubah user' } : r,
    );
    const input: AppState = { ...seed, requirements: [...edited, userRequirement()] };

    const once = removeSeedRecords(input);
    const twice = removeSeedRecords(once);

    expect(twice).toEqual(once);
    expect(twice).toBe(once);
  });

  it('keeps the version unchanged', () => {
    expect(removeSeedRecords(createSeedData(NOW)).version).toBe(2);
  });
});
