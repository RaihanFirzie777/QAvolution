// Feature: phase4-scenario-testing, Property 13: Corrupt-state fallback unchanged. deserialize returns null for non-JSON, for JSON that is neither a valid state nor a valid version-1 state, and for a state with a malformed Phase 4 item; loadState then returns the seed with seeded: true.
// **Validates: Requirements 11.2, 11.4**

import fc from 'fast-check';
import {
  createEmptyState,
  deserialize,
  loadState,
  migrateState,
  serialize,
  STATE_VERSION,
  STORAGE_KEY,
  validateState,
  type StorageLike,
} from '../workspaceStorage';
import { createSeedData } from '../../store/seed';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2025-06-15T10:00:00.000Z');

/** A fully valid current-version state with one item of every Phase 4 kind. */
function validState(): Record<string, any> {
  const state = {
    ...createSeedData(NOW),
    projects: [
      {
        id: 'PRJ-1',
        title: 'Proyek',
        productId: 'brimo',
        mode: 'manual',
        status: 'Draft',
        frdText: null,
        trdText: null,
        confluenceFolderUrl: null,
        createdAt: NOW.toISOString(),
      },
      {
        id: 'PRJ-2',
        title: 'Proyek AI',
        productId: 'qita',
        mode: 'ai',
        status: 'Approved',
        frdText: 'FRD',
        trdText: null,
        confluenceFolderUrl: 'https://confluence.bri.co.id/display/QA/Folder',
        createdAt: NOW.toISOString(),
      },
    ],
    scenarioTestCases: [
      {
        id: 'STC-1',
        projectId: 'PRJ-1',
        functionName: 'Login',
        name: 'Login berhasil',
        testData: '',
        steps: ['Buka'],
        expectedResult: 'Masuk',
        order: 1,
        jiraKey: 'SQA-12',
      },
    ],
    projectRuns: [
      {
        id: 'RUN-1',
        projectId: 'PRJ-1',
        title: 'Proyek',
        productId: 'brimo',
        finishedAt: NOW.toISOString(),
        confirmedAt: NOW.toISOString(),
        testerPersonalNumber: '12345',
        testerDisplayName: null,
        pass: 1,
        fail: 0,
        blocked: 0,
        total: 1,
        results: [
          {
            scenarioTestCaseId: 'STC-1',
            result: 'Pass',
            evidence: [
              {
                id: 'E-1',
                testCaseId: 'STC-1',
                type: 'image',
                uri: 'file:///a.jpg',
                capturedAt: NOW.toISOString(),
                device: 'Huawei',
              },
            ],
          },
        ],
        confluence: { status: 'not_sent' },
      },
    ],
    lastFolderUrlByProduct: { brimo: 'https://confluence.bri.co.id/x' },
  };
  return JSON.parse(JSON.stringify(state));
}

/** Each corruption turns the valid state into one with a malformed Phase 4 item. */
const CORRUPTIONS: Array<[string, (s: Record<string, any>) => void]> = [
  ['manual project with non-null frdText', (s) => (s.projects[0].frdText = 'FRD')],
  ['manual project with non-null trdText', (s) => (s.projects[0].trdText = 'TRD')],
  ['ai project with blank frdText', (s) => (s.projects[1].frdText = '   ')],
  ['project with non-string confluenceFolderUrl', (s) => (s.projects[0].confluenceFolderUrl = 42)],
  ['project with unknown mode', (s) => (s.projects[0].mode = 'hybrid')],
  ['project with unknown status', (s) => (s.projects[0].status = 'Done')],
  ['test case without functionName', (s) => delete s.scenarioTestCases[0].functionName],
  ['test case with invalid jiraKey', (s) => (s.scenarioTestCases[0].jiraKey = 'abc')],
  ['test case with non-string jiraKey', (s) => (s.scenarioTestCases[0].jiraKey = 7)],
  ['test case with order 0', (s) => (s.scenarioTestCases[0].order = 0)],
  [
    'evidence item without device',
    (s) => delete s.projectRuns[0].results[0].evidence[0].device,
  ],
  ['evidence item with blank device', (s) => (s.projectRuns[0].results[0].evidence[0].device = ' ')],
  ['non-record lastFolderUrlByProduct (array)', (s) => (s.lastFolderUrlByProduct = [])],
  ['non-record lastFolderUrlByProduct (string)', (s) => (s.lastFolderUrlByProduct = 'x')],
  ['lastFolderUrlByProduct with non-string value', (s) => (s.lastFolderUrlByProduct.brimo = 1)],
  ['lastFolderUrlByProduct missing', (s) => delete s.lastFolderUrlByProduct],
  ['run without confirmedAt', (s) => delete s.projectRuns[0].confirmedAt],
  ['run with unknown confluence status', (s) => (s.projectRuns[0].confluence = { status: 'weird' })],
  ['run with negative count', (s) => (s.projectRuns[0].pass = -1)],
  ['projects not an array', (s) => (s.projects = {})],
  ['scenarioTestCases missing', (s) => delete s.scenarioTestCases],
  ['projectRuns missing', (s) => delete s.projectRuns],
];

function memoryStorage(initial: string | null): StorageLike & { value: string | null } {
  const store = {
    value: initial,
    async getItem(key: string) {
      return key === STORAGE_KEY ? store.value : null;
    },
    async setItem(key: string, v: string) {
      if (key === STORAGE_KEY) store.value = v;
    },
  };
  return store;
}

describe('Property 13: corrupt-state fallback unchanged', () => {
  it('the baseline state is valid and round-trips', () => {
    const base = validState();
    expect(validateState(base)).toBe(true);
    expect(deserialize(JSON.stringify(base))).toEqual(base);
  });

  it('deserialize returns null for any malformed Phase 4 item, and loadState reseeds', async () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: CORRUPTIONS.length - 1 }),
        fc.integer({ min: 0, max: 2 }),
        (index, extra) => {
          const state = validState();
          CORRUPTIONS[index][1](state);
          // Optionally stack a second corruption; the result must still be rejected.
          if (extra === 1) state.activeProductId = 5;
          const raw = JSON.stringify(state);
          expect(deserialize(raw)).toBeNull();
        },
      ),
      { numRuns: 200 },
    );

    for (const [name, corrupt] of CORRUPTIONS) {
      const state = validState();
      corrupt(state);
      const storage = memoryStorage(JSON.stringify(state));
      const result = await loadState(storage, NOW);
      expect({ name, seeded: result.seeded }).toEqual({ name, seeded: true });
      expect(result.state).toEqual(createSeedData(NOW));
      expect(storage.value).toBe(serialize(createSeedData(NOW)));
    }
  });

  it('deserialize returns null for non-JSON strings', () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => {
          try {
            JSON.parse(s);
            return false;
          } catch {
            return true;
          }
        }),
        (raw) => {
          expect(deserialize(raw)).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('deserialize returns null for JSON that is neither a valid state nor a valid version-1 state', () => {
    fc.assert(
      fc.property(
        fc.json().filter((raw) => {
          const parsed = JSON.parse(raw);
          return !validateState(parsed) && migrateState(parsed) === null;
        }),
        (raw) => {
          expect(deserialize(raw)).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('deserialize returns null for a version-2 state whose Phase 3 fields are corrupt', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('requirements', 'testCases', 'evidence', 'activities'),
        fc.oneof(fc.constant(null), fc.integer(), fc.string(), fc.constant({})),
        (key, bad) => {
          const state = validState();
          state[key] = bad;
          expect(state.version).toBe(STATE_VERSION);
          expect(deserialize(JSON.stringify(state))).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  // Diubah mengikuti Revisi R3 (phase8-scenario-generator): storage null (instalasi baru)
  // sekarang menghasilkan state kosong, seeded: false, dan tidak ada penulisan.
  // Sebelumnya kasus null ini ikut diuji sebagai reseed.
  it('loadState starts empty and writes nothing for null storage (R3)', async () => {
    const storage = memoryStorage(null);
    const { state, seeded } = await loadState(storage, NOW);
    expect(seeded).toBe(false);
    expect(state).toEqual(createEmptyState());
    expect(storage.value).toBeNull();
  });

  it('loadState reseeds and overwrites garbage and invalid JSON', async () => {
    // Kasus null dipisahkan ke tes di atas (Revisi R3); asersi reseed di sini tidak berubah.
    for (const initial of ['not json {', '{"version":2}', '[]', 'null']) {
      const storage = memoryStorage(initial);
      const { state, seeded }: { state: AppState; seeded: boolean } = await loadState(storage, NOW);
      expect(seeded).toBe(true);
      expect(state).toEqual(createSeedData(NOW));
      expect(storage.value).toBe(serialize(createSeedData(NOW)));
    }
  });
});
