// src/store/__tests__/projectDraftProgress.test.ts
// Phase 9 task 36.1: draft hasil TC tersimpan per project, progres dihitung dari data tersimpan,
// dan Completed hanya diubah oleh markProjectCompleted.
//
// **Validates: Requirements 10.1, 20.5**

import fc from 'fast-check';

import { createEmptyState, deserialize, serialize, validateState } from '../../services/workspaceStorage';
import type { EvidenceItem, RunResult, RunTestCaseResult, ScenarioTestCaseInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { allRecordedPassOrFail, projectProgress, savedEvidenceOf, savedResultOf } from '../projectProgress';
import {
  addScenarioTestCase,
  confirmProjectRun,
  createProject,
  markProjectCompleted,
  saveProjectDraft,
  setProjectStatus,
} from '../scenario';
import { deleteScenarioProject } from '../deletion';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const LINK = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const TESTER = { personalNumber: '90187245', displayName: 'Tester' };
const TC_COUNT = 3;

function tcInput(name: string): ScenarioTestCaseInput {
  return {
    jiraKey: '',
    functionName: 'Login',
    name,
    testData: '',
    steps: ['Buka aplikasi'],
    expectedResult: 'Masuk beranda',
  };
}

function evidence(id: string, testCaseId: string, uri = `file:///app/evidence/${id}.jpg`): EvidenceItem {
  return {
    id,
    testCaseId,
    type: 'image',
    uri,
    device: 'Android',
    capturedAt: NOW.toISOString(),
  };
}

/** Project Approved dengan TC_COUNT test case, dibuat dari state kosong. */
function approvedProject(): { state: AppState; projectId: string; tcIds: string[] } {
  const created = createProject(
    createEmptyState(),
    { title: 'Login', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
    NOW,
    SEED,
  );
  if (!created.result.ok) throw new Error('fixture: project gagal dibuat');
  const projectId = created.result.value.id;
  let state = created.state;
  const tcIds: string[] = [];
  for (let i = 0; i < TC_COUNT; i++) {
    const out = addScenarioTestCase(state, projectId, tcInput(`Kasus ${i + 1}`), { counter: 10 + i, now: SEED.now });
    if (!out.result.ok) throw new Error('fixture: test case gagal dibuat');
    state = out.state;
    tcIds.push(out.result.value.id);
  }
  const approved = setProjectStatus(state, projectId, 'Approved');
  if (!approved.result.ok) throw new Error('fixture: approve gagal');
  return { state: approved.state, projectId, tcIds };
}

/** Serialize lalu deserialize, seperti saat aplikasi ditutup dan dibuka lagi. */
function roundTrip(state: AppState): AppState {
  const reloaded = deserialize(serialize(state));
  if (reloaded === null) throw new Error('state tidak valid setelah serialize');
  return reloaded;
}

describe('draft hasil TC per project (task 36.1)', () => {
  it('progres draft tersimpan dan terhitung ulang setelah serialize dan deserialize', () => {
    const { state, projectId, tcIds } = approvedProject();
    const draft: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [evidence('EV-1', tcIds[0])] },
      { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
    ];

    const reloaded = roundTrip(saveProjectDraft(state, projectId, draft));

    expect(projectProgress(reloaded, projectId)).toEqual({
      total: TC_COUNT,
      pass: 1,
      fail: 1,
      blocked: 0,
      notRecorded: 1,
    });
    expect(savedResultOf(reloaded, tcIds[0], projectId)).toBe('Pass');
    expect(savedResultOf(reloaded, tcIds[2], projectId)).toBeNull();
    expect(reloaded.projects[0].draftResults?.[0].evidence.map((e) => e.id)).toEqual(['EV-1']);
  });

  it('entri tanpa status dan tanpa evidence, serta TC dari project lain, tidak disimpan', () => {
    const { state, projectId, tcIds } = approvedProject();
    const draft: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: null, evidence: [] },
      { scenarioTestCaseId: 'STC-TIDAK-ADA', result: 'Pass', evidence: [] },
    ];

    const saved = saveProjectDraft(state, projectId, draft);

    expect(saved.projects[0].draftResults).toEqual([]);
    expect(projectProgress(roundTrip(saved), projectId).pass).toBe(0);
  });

  it('draft dengan evidence tanpa status tetap disimpan, progres menganggapnya belum dicatat', () => {
    const { state, projectId, tcIds } = approvedProject();
    const draft: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: null, evidence: [evidence('EV-9', tcIds[0])] },
    ];

    const reloaded = roundTrip(saveProjectDraft(state, projectId, draft));

    expect(reloaded.projects[0].draftResults?.[0].evidence).toHaveLength(1);
    expect(projectProgress(reloaded, projectId).notRecorded).toBe(TC_COUNT);
  });

  it('status Completed tidak berubah otomatis saat run dikonfirmasi', () => {
    const { state, projectId, tcIds } = approvedProject();
    const draft: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
      { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
      { scenarioTestCaseId: tcIds[2], result: 'Blocked', evidence: [] },
    ];

    const out = confirmProjectRun(state, projectId, draft, NOW, NOW, TESTER, LINK, SEED);
    if (!out.result.ok) throw new Error('confirm gagal');
    const reloaded = roundTrip(out.state);

    expect(reloaded.projects[0].status).toBe('Approved');
    expect(reloaded.projectRuns).toHaveLength(1);
    expect(reloaded.projectRuns[0].pass).toBe(1);
  });

  it('konfirmasi kedua memperbarui satu run per project, bukan menambah run baru', () => {
    const { state, projectId, tcIds } = approvedProject();
    const first = confirmProjectRun(
      state,
      projectId,
      [{ scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] }],
      NOW,
      NOW,
      TESTER,
      LINK,
      SEED,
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
      SEED,
    );
    if (!second.result.ok) throw new Error('confirm kedua gagal');

    expect(second.state.projectRuns).toHaveLength(1);
    expect(second.state.projectRuns[0].id).toBe(first.state.projectRuns[0].id);
    expect(second.state.projectRuns[0].fail).toBe(1);
  });

  it('tombol Tandai selesai hanya mengubah status saat dipanggil', () => {
    const { state, projectId, tcIds } = approvedProject();
    const withDraft = roundTrip(
      saveProjectDraft(state, projectId, [
        { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
        { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
        { scenarioTestCaseId: tcIds[2], result: 'Pass', evidence: [] },
      ]),
    );
    expect(withDraft.projects[0].status).toBe('Approved');
    expect(allRecordedPassOrFail(projectProgress(withDraft, projectId))).toBe(true);

    const done = markProjectCompleted(withDraft, projectId, TESTER, NOW, SEED);
    if (!done.result.ok) throw new Error('markProjectCompleted gagal');
    const reloaded = roundTrip(done.state);

    expect(reloaded.projects[0].status).toBe('Completed');
    expect(projectProgress(reloaded, projectId)).toEqual(projectProgress(withDraft, projectId));
  });

  it('markProjectCompleted menolak project yang belum Approved', () => {
    const created = createProject(
      createEmptyState(),
      { title: 'Draft', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    if (!created.result.ok) throw new Error('fixture gagal');
    const out = markProjectCompleted(created.state, created.result.value.id, TESTER, NOW, SEED);
    expect(out.result.ok).toBe(false);
    expect(out.state).toBe(created.state);
  });

  it('progres run lama tanpa draft dibaca dari run terbaru', () => {
    const { state, projectId, tcIds } = approvedProject();
    const out = confirmProjectRun(
      state,
      projectId,
      [
        { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
        { scenarioTestCaseId: tcIds[1], result: 'Blocked', evidence: [] },
      ],
      NOW,
      NOW,
      TESTER,
      LINK,
      SEED,
    );
    if (!out.result.ok) throw new Error('confirm gagal');
    const reloaded = roundTrip(out.state);

    expect(reloaded.projects[0].draftResults).toBeUndefined();
    expect(projectProgress(reloaded, projectId)).toEqual({ total: TC_COUNT, pass: 1, fail: 0, blocked: 1, notRecorded: 1 });
  });

  it('draftResults yang rusak membuat state tidak valid', () => {
    const { state, projectId } = approvedProject();
    const saved = saveProjectDraft(state, projectId, []);
    const broken: AppState = {
      ...saved,
      projects: saved.projects.map((p) => ({ ...p, draftResults: [{ scenarioTestCaseId: 'X', result: 'Skip', evidence: [] }] as never })),
    };
    expect(validateState(broken)).toBe(false);
  });

  it('file evidence dari draft ikut terdaftar saat project dihapus', () => {
    const { state, projectId, tcIds } = approvedProject();
    const withDraft = saveProjectDraft(state, projectId, [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [evidence('EV-D1', tcIds[0], 'file:///app/evidence/EV-D1.jpg')] },
    ]);

    const out = deleteScenarioProject(withDraft, projectId, 'file:///app/');

    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    expect(out.result.value.evidenceUris).toEqual(['file:///app/evidence/EV-D1.jpg']);
  });
});

describe('progres dari data tersimpan (property)', () => {
  it('setelah serialize dan deserialize, progres sama dengan hitung langsung dari status', () => {
    const { state, projectId, tcIds } = approvedProject();
    const statusArb = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);

    fc.assert(
      fc.property(fc.array(statusArb, { minLength: TC_COUNT, maxLength: TC_COUNT }), (statuses) => {
        const draft: RunTestCaseResult[] = tcIds.map((id, i) => ({
          scenarioTestCaseId: id,
          result: statuses[i],
          evidence: [],
        }));
        const reloaded = roundTrip(saveProjectDraft(state, projectId, draft));
        const count = (s: RunResult) => statuses.filter((x) => x === s).length;
        const pass = count('Pass');
        const fail = count('Fail');
        const blocked = count('Blocked');

        expect(projectProgress(reloaded, projectId)).toEqual({
          total: TC_COUNT,
          pass,
          fail,
          blocked,
          notRecorded: TC_COUNT - pass - fail - blocked,
        });
      }),
      { numRuns: 100 },
    );
  });
});

describe('evidence tersimpan per TC untuk detail project (Phase 9 Requirement 36)', () => {
  it('mengembalikan evidence draft milik TC itu saja, dan kosong bila TC belum punya evidence', () => {
    const { state, projectId, tcIds } = approvedProject();
    const ev = evidence('EV-A', tcIds[0]);
    const draft: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [ev] },
      { scenarioTestCaseId: tcIds[1], result: null, evidence: [] },
    ];
    const saved = saveProjectDraft(state, projectId, draft);

    expect(savedEvidenceOf(saved, tcIds[0], projectId)).toEqual([ev]);
    expect(savedEvidenceOf(saved, tcIds[1], projectId)).toEqual([]);
    expect(savedEvidenceOf(saved, tcIds[2], projectId)).toEqual([]);
  });
});

describe('sumber status TC di detail project (Phase 9 Requirement 55)', () => {
  it('tanpa draft, status TC dan angka progres memakai hasil run', () => {
    const { state, projectId, tcIds } = approvedProject();
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
      { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
      { scenarioTestCaseId: tcIds[2], result: 'Blocked', evidence: [] },
    ];
    const run = confirmProjectRun(state, projectId, results, NOW, NOW, TESTER, LINK, SEED);
    if (!run.result.ok) throw new Error('fixture: run gagal');

    expect(savedResultOf(run.state, tcIds[0], projectId)).toBe('Pass');
    expect(savedResultOf(run.state, tcIds[1], projectId)).toBe('Fail');
    expect(projectProgress(run.state, projectId)).toEqual({ total: TC_COUNT, pass: 1, fail: 1, blocked: 1, notRecorded: 0 });
  });

  it('draft yang ada menggantikan hasil run untuk TC yang sudah diubah di Continue testing', () => {
    const { state, projectId, tcIds } = approvedProject();
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
      { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
      { scenarioTestCaseId: tcIds[2], result: 'Blocked', evidence: [] },
    ];
    const run = confirmProjectRun(state, projectId, results, NOW, NOW, TESTER, LINK, SEED);
    if (!run.result.ok) throw new Error('fixture: run gagal');
    const withDraft = saveProjectDraft(run.state, projectId, [
      { scenarioTestCaseId: tcIds[0], result: 'Fail', evidence: [] },
      { scenarioTestCaseId: tcIds[1], result: 'Pass', evidence: [] },
    ]);

    expect(savedResultOf(withDraft, tcIds[0], projectId)).toBe('Fail');
    expect(savedResultOf(withDraft, tcIds[1], projectId)).toBe('Pass');
    expect(projectProgress(withDraft, projectId)).toEqual({ total: TC_COUNT, pass: 1, fail: 1, blocked: 0, notRecorded: 1 });
  });
});
