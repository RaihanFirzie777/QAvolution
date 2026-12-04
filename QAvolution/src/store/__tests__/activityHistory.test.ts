// src/store/__tests__/activityHistory.test.ts
// Phase 9 task 45.1 (Requirement 26): aksi user pada project masuk ke Recent History lewat
// Activity di state.activities. Tes memakai recordProjectActivity dan selector quickHistory yang ada.

import { PROJECT_ACTIVITY_TYPE, recordProjectActivity, type ProjectAction } from '../scenario';
import { quickHistory } from '../selectors';
import type { AppState } from '../../types/workspace';

const PRODUCT = 'brimo';
const ACTIONS: ProjectAction[] = ['create', 'draft', 'approve', 'send', 'complete', 'delete'];

function emptyState(): AppState {
  return {
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

const project = { productId: PRODUCT, title: 'Transfer BI-FAST' };
const SEED_NOW = Date.UTC(2025, 0, 1);

describe('Recent History mencatat aksi project', () => {
  it.each(ACTIONS)('aksi %s menambah tepat satu entri dengan jenis yang sesuai', (action) => {
    const before = emptyState();
    const after = recordProjectActivity(before, project, action, new Date(SEED_NOW), { counter: 0, now: SEED_NOW });
    expect(after.activities).toHaveLength(before.activities.length + 1);
    expect(after.activities[0].type).toBe(PROJECT_ACTIVITY_TYPE[action]);
  });

  it('keenam aksi memakai enam jenis aksi yang berbeda', () => {
    const types = new Set(ACTIONS.map((a) => PROJECT_ACTIVITY_TYPE[a]));
    expect(types.size).toBe(ACTIONS.length);
  });

  it('setiap entri memuat waktu, jenis aksi, dan nama project', () => {
    const at = new Date('2025-03-10T08:30:00.000Z');
    const state = recordProjectActivity(emptyState(), project, 'approve', at, { counter: 0, now: SEED_NOW });
    const entry = state.activities[0];
    expect(entry.createdAt).toBe('2025-03-10T08:30:00.000Z');
    expect(entry.type).toBe('Project disetujui');
    expect(entry.description).toBe('Transfer BI-FAST');
    expect(entry.productId).toBe(PRODUCT);
    expect(entry.archived).toBe(false);
  });

  it('id entri tidak bentrok ketika aksi berurutan memakai seed yang sama', () => {
    let state = emptyState();
    const seed = { counter: 0, now: SEED_NOW };
    for (const action of ACTIONS) {
      state = recordProjectActivity(state, project, action, new Date(SEED_NOW), seed);
    }
    const ids = new Set(state.activities.map((a) => a.id));
    expect(ids.size).toBe(ACTIONS.length);
  });

  it('quickHistory menampilkan entri terbaru di atas', () => {
    let state = emptyState();
    const seed = { counter: 0, now: SEED_NOW };
    // Dicatat dalam urutan waktu, lalu dibaca dengan urutan terbalik.
    const steps: [ProjectAction, string][] = [
      ['create', '2025-01-01T09:00:00.000Z'],
      ['draft', '2025-01-01T10:00:00.000Z'],
      ['approve', '2025-01-01T11:00:00.000Z'],
      ['send', '2025-01-01T12:00:00.000Z'],
    ];
    for (const [action, iso] of steps) {
      state = recordProjectActivity(state, project, action, new Date(iso), seed);
    }
    const types = quickHistory(state, PRODUCT).map((a) => a.type);
    expect(types).toEqual([
      'Evidence dikirim',
      'Project disetujui',
      'Project disimpan ke Draft',
      'Project dibuat',
    ]);
  });

  it('urutan mengikuti createdAt, bukan urutan penambahan', () => {
    const seed = { counter: 0, now: SEED_NOW };
    let state = recordProjectActivity(emptyState(), project, 'delete', new Date('2025-02-02T00:00:00.000Z'), seed);
    state = recordProjectActivity(state, project, 'create', new Date('2025-01-01T00:00:00.000Z'), seed);
    const types = quickHistory(state, PRODUCT).map((a) => a.type);
    expect(types).toEqual(['Project dihapus', 'Project dibuat']);
  });
});
