// src/store/__tests__/migrationFixture.test.ts
// Task 2.11: fixture state version 2 with projectRuns must survive deserialize/validateState,
// and its runs must keep the same count and ids.
// Validates: Requirements 12.3, 12.4

import { deserialize, loadState, STORAGE_KEY, StorageLike, validateState } from '../../services/workspaceStorage';
import { STATE_VERSION } from '../seed';

// A version 2 state exactly as it is persisted under `qavolution.phase3.state`.
// It contains two ProjectRun entries: one with evidence and a 'sent' Confluence status,
// one with a 'failed' Confluence status and lastError.
const FIXTURE_V2_RAW = JSON.stringify({
  version: 2,
  activeProductId: 'brimo',
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects: [
    {
      id: 'proj-1',
      title: 'Scenario Login',
      productId: 'brimo',
      mode: 'manual',
      frdText: null,
      trdText: null,
      confluenceFolderUrl: null,
      status: 'Completed',
      createdAt: '2025-01-10T08:00:00.000Z',
    },
  ],
  scenarioTestCases: [
    {
      id: 'tc-1',
      projectId: 'proj-1',
      functionName: 'Login',
      name: 'Login dengan PIN benar',
      testData: 'PIN 123456',
      steps: ['Buka aplikasi', 'Masukkan PIN'],
      expectedResult: 'Berhasil masuk',
      order: 1,
    },
    {
      id: 'tc-2',
      projectId: 'proj-1',
      functionName: 'Login',
      name: 'Login dengan PIN salah',
      testData: 'PIN 000000',
      steps: ['Buka aplikasi', 'Masukkan PIN salah'],
      expectedResult: 'Muncul pesan gagal',
      order: 2,
    },
  ],
  projectRuns: [
    {
      id: 'run-old-1',
      projectId: 'proj-1',
      title: 'Scenario Login',
      productId: 'brimo',
      finishedAt: '2025-01-11T09:00:00.000Z',
      confirmedAt: '2025-01-11T09:05:00.000Z',
      testerPersonalNumber: '90187245',
      testerDisplayName: 'Tester Satu',
      results: [
        {
          scenarioTestCaseId: 'tc-1',
          result: 'Pass',
          evidence: [
            {
              id: 'ev-1',
              testCaseId: 'tc-1',
              type: 'image',
              uri: 'file:///data/user/0/app/files/evidence/ev-1.jpg',
              device: 'Android',
              capturedAt: '2025-01-11T08:55:00.000Z',
            },
          ],
        },
        { scenarioTestCaseId: 'tc-2', result: null, evidence: [] },
      ],
      pass: 1,
      fail: 0,
      blocked: 0,
      total: 2,
      confluence: {
        status: 'sent',
        pageId: '998877',
        pageUrl: 'https://confluence.example.internal/pages/998877',
        publishedAt: '2025-01-11T09:10:00.000Z',
      },
    },
    {
      id: 'run-old-2',
      projectId: 'proj-1',
      title: 'Scenario Login',
      productId: 'brimo',
      finishedAt: '2025-01-12T09:00:00.000Z',
      confirmedAt: '2025-01-12T09:05:00.000Z',
      testerPersonalNumber: '90187245',
      testerDisplayName: null,
      results: [
        { scenarioTestCaseId: 'tc-1', result: 'Fail', evidence: [] },
        { scenarioTestCaseId: 'tc-2', result: 'Blocked', evidence: [] },
      ],
      pass: 0,
      fail: 1,
      blocked: 1,
      total: 2,
      confluence: {
        status: 'failed',
        lastError: 'Gagal mengirim ke Confluence. Coba lagi.',
      },
    },
  ],
  lastFolderUrlByProduct: {},
});

function memoryStorage(initial: string | null): StorageLike & { value: string | null } {
  const store = { value: initial };
  return {
    get value() {
      return store.value;
    },
    async getItem(key: string) {
      return key === STORAGE_KEY ? store.value : null;
    },
    async setItem(key: string, value: string) {
      if (key === STORAGE_KEY) store.value = value;
    },
  };
}

describe('Phase 7 migration fixture: version 2 state with projectRuns', () => {
  const fixtureRuns: { id: string }[] = JSON.parse(FIXTURE_V2_RAW).projectRuns;

  it('keeps STATE_VERSION at 2', () => {
    expect(STATE_VERSION).toBe(2);
  });

  it('the fixture is a valid version 2 state for validateState', () => {
    expect(validateState(JSON.parse(FIXTURE_V2_RAW))).toBe(true);
  });

  it('deserialize accepts the fixture and does not return null', () => {
    expect(deserialize(FIXTURE_V2_RAW)).not.toBeNull();
  });

  it('deserialize keeps the same number and ids of projectRuns', () => {
    const restored = deserialize(FIXTURE_V2_RAW);
    expect(restored).not.toBeNull();
    expect(restored!.projectRuns).toHaveLength(fixtureRuns.length);
    expect(restored!.projectRuns.map((r) => r.id)).toEqual(fixtureRuns.map((r) => r.id));
    expect(restored!.projectRuns.map((r) => r.id)).toEqual(['run-old-1', 'run-old-2']);
  });

  it('deserialize keeps the evidence and the Confluence status of each run', () => {
    const restored = deserialize(FIXTURE_V2_RAW);
    expect(restored).not.toBeNull();
    const [first, second] = restored!.projectRuns;
    expect(first.confluence.status).toBe('sent');
    expect(first.confluence.pageUrl).toBe('https://confluence.example.internal/pages/998877');
    expect(first.results[0].evidence).toHaveLength(1);
    expect(first.results[0].evidence[0].uri).toBe('file:///data/user/0/app/files/evidence/ev-1.jpg');
    expect(second.confluence.status).toBe('failed');
    expect(second.confluence.lastError).toBe('Gagal mengirim ke Confluence. Coba lagi.');
  });

  it('loadState returns the stored runs unchanged and does not reseed', async () => {
    const storage = memoryStorage(FIXTURE_V2_RAW);
    const { state, seeded } = await loadState(storage, new Date('2025-02-01T00:00:00.000Z'));
    expect(seeded).toBe(false);
    expect(state.version).toBe(2);
    expect(state.projectRuns.map((r) => r.id)).toEqual(['run-old-1', 'run-old-2']);
    expect(storage.value).toBe(FIXTURE_V2_RAW);
  });
});
