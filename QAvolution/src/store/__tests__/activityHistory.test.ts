// src/store/__tests__/activityHistory.test.ts
// Phase 9 task 45.1 (Requirement 26): aksi user pada project masuk ke Recent History lewat
// Activity di state.activities. Tes memakai recordProjectActivity dan selector quickHistory yang ada.
// Phase 9 task 49.1 (Requirement 29): satu aksi menghasilkan satu entri dengan label Create scenario,
// Update status, atau Delete project. Label lama (Project dibuat, Project disimpan ke Draft,
// Project dihapus) tidak lagi dipakai untuk aksi baru.

import { createEmptyState, deserialize, serialize } from '../../services/workspaceStorage';
import type { ScenarioTestCaseInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { deleteScenarioProject } from '../deletion';
import {
  addScenarioTestCase,
  confirmProjectRun,
  createProject,
  PROJECT_ACTIVITY_TYPE,
  recordProjectActivity,
  saveProjectDraft,
  setProjectStatus,
  type ProjectAction,
} from '../scenario';
import { quickHistory } from '../selectors';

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
const NOW = new Date('2025-01-01T08:00:00.000Z');
const LINK = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const TESTER = { personalNumber: '90187245', displayName: 'Tester' };
const DOC_DIR = 'file:///app/';

function tcInput(name: string): ScenarioTestCaseInput {
  return {
    jiraKey: '',
    functionName: 'Transfer',
    name,
    testData: '',
    steps: ['Buka menu transfer'],
    expectedResult: 'Transfer berhasil',
  };
}

/** Project Approved bernama "Transfer BI-FAST" dengan tiga test case, dibuat lewat command store. */
function approvedProjectWithThreeTc(): { state: AppState; projectId: string; tcIds: string[] } {
  const created = createProject(
    createEmptyState(),
    { title: project.title, productId: PRODUCT, mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
    NOW,
    { counter: 0, now: SEED_NOW },
  );
  if (!created.result.ok) throw new Error('fixture: project gagal dibuat');
  const projectId = created.result.value.id;
  let state = created.state;
  const tcIds: string[] = [];
  for (let i = 0; i < 3; i++) {
    const out = addScenarioTestCase(state, projectId, tcInput(`Kasus ${i + 1}`), { counter: 10 + i, now: SEED_NOW });
    if (!out.result.ok) throw new Error('fixture: test case gagal dibuat');
    state = out.state;
    tcIds.push(out.result.value.id);
  }
  const approved = setProjectStatus(state, projectId, 'Approved');
  if (!approved.result.ok) throw new Error('fixture: approve gagal');
  return { state: approved.state, projectId, tcIds };
}

describe('Recent History mencatat aksi project', () => {
  it.each(ACTIONS)('aksi %s menambah tepat satu entri dengan jenis yang sesuai', (action) => {
    const before = emptyState();
    const after = recordProjectActivity(before, project, action, new Date(SEED_NOW), { counter: 0, now: SEED_NOW });
    expect(after.activities).toHaveLength(before.activities.length + 1);
    expect(after.activities[0].type).toBe(PROJECT_ACTIVITY_TYPE[action]);
  });

  // Simpan ke Draft juga membuat project, jadi create dan draft memakai label Create scenario
  // (Requirement 29.1). Jenis lain tetap berbeda satu sama lain.
  it('create dan draft memakai label Create scenario, aksi lain memakai jenis sendiri', () => {
    expect(PROJECT_ACTIVITY_TYPE.create).toBe('Create scenario');
    expect(PROJECT_ACTIVITY_TYPE.draft).toBe('Create scenario');
    const others = new Set<string>([
      PROJECT_ACTIVITY_TYPE.approve,
      PROJECT_ACTIVITY_TYPE.send,
      PROJECT_ACTIVITY_TYPE.complete,
      PROJECT_ACTIVITY_TYPE.delete,
    ]);
    expect(others.size).toBe(4);
    expect(others.has('Create scenario')).toBe(false);
  });

  it('label aksi delete adalah Delete project', () => {
    expect(PROJECT_ACTIVITY_TYPE.delete).toBe('Delete project');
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

  // Diubah dari create, draft, approve, send: draft kini memakai label yang sama dengan create,
  // sehingga urutan diuji dengan complete sebagai pengganti draft.
  it('quickHistory menampilkan entri terbaru di atas', () => {
    let state = emptyState();
    const seed = { counter: 0, now: SEED_NOW };
    // Dicatat dalam urutan waktu, lalu dibaca dengan urutan terbalik.
    const steps: [ProjectAction, string][] = [
      ['create', '2025-01-01T09:00:00.000Z'],
      ['complete', '2025-01-01T10:00:00.000Z'],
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
      'Project ditandai selesai',
      'Create scenario',
    ]);
  });

  // Diubah: dihapus sekarang berlabel Delete project dan dibuat berlabel Create scenario.
  it('urutan mengikuti createdAt, bukan urutan penambahan', () => {
    const seed = { counter: 0, now: SEED_NOW };
    let state = recordProjectActivity(emptyState(), project, 'delete', new Date('2025-02-02T00:00:00.000Z'), seed);
    state = recordProjectActivity(state, project, 'create', new Date('2025-01-01T00:00:00.000Z'), seed);
    const types = quickHistory(state, PRODUCT).map((a) => a.type);
    expect(types).toEqual(['Delete project', 'Create scenario']);
  });
});

describe('Recent History: satu aksi, satu entri (Requirement 29)', () => {
  it('Update status: satu simpan hasil TC menambah tepat satu entri dengan ringkasan Pass, Fail, Blocked', () => {
    const { state, projectId, tcIds } = approvedProjectWithThreeTc();
    const out = confirmProjectRun(
      state,
      projectId,
      [
        { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
        { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
        { scenarioTestCaseId: tcIds[2], result: 'Blocked', evidence: [] },
      ],
      NOW,
      NOW,
      TESTER,
      LINK,
      { counter: 50, now: SEED_NOW },
    );
    if (!out.result.ok) throw new Error('confirm gagal');

    expect(out.state.activities).toHaveLength(state.activities.length + 1);
    const entry = out.state.activities[out.state.activities.length - 1];
    expect(entry.type).toBe('Update status');
    expect(entry.description).toBe('Scenario "Transfer BI-FAST": 1 Pass, 1 Fail, 1 Blocked dari 3 test case');
  });

  it('Update status: setiap simpan hasil menambah satu entri, tidak mengganti entri sebelumnya', () => {
    const { state, projectId, tcIds } = approvedProjectWithThreeTc();
    const seed = { counter: 50, now: SEED_NOW };
    const first = confirmProjectRun(
      state,
      projectId,
      [{ scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] }],
      NOW,
      NOW,
      TESTER,
      LINK,
      seed,
    );
    if (!first.result.ok) throw new Error('confirm pertama gagal');
    const second = confirmProjectRun(
      first.state,
      projectId,
      [{ scenarioTestCaseId: tcIds[0], result: 'Fail', evidence: [] }],
      NOW,
      NOW,
      TESTER,
      LINK,
      seed,
    );
    if (!second.result.ok) throw new Error('confirm kedua gagal');

    const types = second.state.activities.map((a) => a.type);
    expect(types.filter((t) => t === 'Update status')).toHaveLength(2);
    expect(types.filter((t) => t === 'Evidence dicatat')).toHaveLength(0);
  });

  it('command store untuk create, draft, simpan draft, dan hapus tidak menambah entri sendiri', () => {
    // Entri Recent History ditulis oleh StoreProvider sekali per aksi. Command di sini tidak boleh
    // menulis entri tambahan, supaya tidak ada entri ganda untuk aksi yang sama.
    const { state, projectId, tcIds } = approvedProjectWithThreeTc();
    const withDraft = saveProjectDraft(state, projectId, [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
    ]);
    expect(withDraft.activities).toEqual(state.activities);

    const deleted = deleteScenarioProject(withDraft, projectId, DOC_DIR);
    if (!deleted.result.ok) throw new Error('hapus gagal');
    expect(deleted.state.activities).toEqual(state.activities);
  });

  it('alur lengkap: create, approve, simpan hasil, lalu hapus menghasilkan satu entri per aksi', () => {
    // Urutan entri mengikuti pemanggilan recordProjectActivity seperti di StoreProvider.
    const created = createProject(
      createEmptyState(),
      { title: project.title, productId: PRODUCT, mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      { counter: 0, now: SEED_NOW },
    );
    if (!created.result.ok) throw new Error('create gagal');
    const projectId = created.result.value.id;
    const seed = { counter: 0, now: SEED_NOW };
    let state = recordProjectActivity(created.state, project, 'create', NOW, seed);

    const tc = addScenarioTestCase(state, projectId, tcInput('Kasus 1'), { counter: 5, now: SEED_NOW });
    if (!tc.result.ok) throw new Error('tambah TC gagal');
    state = tc.state;
    const approved = setProjectStatus(state, projectId, 'Approved');
    if (!approved.result.ok) throw new Error('approve gagal');
    state = recordProjectActivity(approved.state, project, 'approve', NOW, seed);

    const run = confirmProjectRun(
      state,
      projectId,
      [{ scenarioTestCaseId: tc.result.value.id, result: 'Pass', evidence: [] }],
      NOW,
      NOW,
      TESTER,
      LINK,
      { counter: 20, now: SEED_NOW },
    );
    if (!run.result.ok) throw new Error('simpan hasil gagal');
    state = run.state;

    const deleted = deleteScenarioProject(state, projectId, DOC_DIR);
    if (!deleted.result.ok) throw new Error('hapus gagal');
    state = recordProjectActivity(deleted.state, project, 'delete', NOW, seed);

    expect(state.activities.map((a) => a.type)).toEqual([
      'Create scenario',
      'Project disetujui',
      'Update status',
      'Delete project',
    ]);
  });
});

describe('jenis aktivitas tetap diterima saat state dimuat ulang', () => {
  it('jenis baru dan jenis lama lolos serialize lalu deserialize tanpa migrasi', () => {
    const types = [
      'Create scenario',
      'Update status',
      'Delete project',
      'Project disetujui',
      'Evidence dikirim',
      'Project ditandai selesai',
      'Project dibuat',
      'Project disimpan ke Draft',
      'Project dihapus',
    ] as const;
    const state: AppState = {
      ...emptyState(),
      activities: types.map((type, i) => ({
        id: `ACT-${i}`,
        productId: PRODUCT,
        type,
        description: 'Transfer BI-FAST',
        createdAt: NOW.toISOString(),
        archived: false,
      })),
    };

    const reloaded = deserialize(serialize(state));

    expect(reloaded).not.toBeNull();
    expect(reloaded?.version).toBe(2);
    expect(reloaded?.activities.map((a) => a.type)).toEqual(types);
  });
});
