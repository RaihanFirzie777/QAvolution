// src/store/__tests__/markProjectCompleted.test.ts
// Phase 9 task 118.1: markProjectCompleted membuat ProjectRun bila belum ada (Requirement 91.1, 91.3)
// dan tidak membuat run baru bila sudah ada (Requirement 91.2). Status tetap Completed.

import { createEmptyState } from '../../services/workspaceStorage';
import type { RunTestCaseResult, ScenarioTestCaseInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { addScenarioTestCase, confirmProjectRun, createProject, markProjectCompleted, saveProjectDraft, setProjectStatus } from '../scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const LATER = new Date('2025-03-11T09:30:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const LINK = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const TESTER = { personalNumber: '90187245', displayName: 'Tester' };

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

/** Project Approved dengan tiga test case, dibuat dari state kosong. */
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
  for (let i = 0; i < 3; i++) {
    const out = addScenarioTestCase(state, projectId, tcInput(`Kasus ${i + 1}`), { counter: 10 + i, now: SEED.now });
    if (!out.result.ok) throw new Error('fixture: test case gagal dibuat');
    state = out.state;
    tcIds.push(out.result.value.id);
  }
  const approved = setProjectStatus(state, projectId, 'Approved');
  if (!approved.result.ok) throw new Error('fixture: approve gagal');
  return { state: approved.state, projectId, tcIds };
}

describe('markProjectCompleted membuat ProjectRun bila belum ada (Req 91.1, 91.3)', () => {
  it('membuat run dengan total TC yang benar dan menghitung hasil dari draftResults', () => {
    const { state, projectId, tcIds } = approvedProject();
    const drafted = saveProjectDraft(state, projectId, [
      { scenarioTestCaseId: tcIds[0], result: 'Pass', evidence: [] },
      { scenarioTestCaseId: tcIds[1], result: 'Fail', evidence: [] },
    ]);

    const out = markProjectCompleted(drafted, projectId, TESTER, LATER, SEED);

    expect(out.result.ok).toBe(true);
    expect(out.state.projects.find((p) => p.id === projectId)?.status).toBe('Completed');
    expect(out.state.projectRuns).toHaveLength(1);
    const run = out.state.projectRuns[0];
    expect(run.id).toMatch(/^RUN/);
    expect(run.projectId).toBe(projectId);
    expect([run.pass, run.fail, run.blocked, run.total]).toEqual([1, 1, 0, 3]);
    expect(run.results.map((r) => r.scenarioTestCaseId)).toEqual(tcIds);
    expect(run.results[2]).toEqual({ scenarioTestCaseId: tcIds[2], result: null, evidence: [] });
    expect(run.finishedAt).toBe(LATER.toISOString());
    expect(run.confirmedAt).toBe(LATER.toISOString());
    expect(run.testerPersonalNumber).toBe(TESTER.personalNumber);
    expect(run.testerDisplayName).toBe(TESTER.displayName);
    expect(run.confluence).toEqual({ status: 'not_sent' });
  });

  it('tanpa draft, semua TC menjadi not run dan total tetap jumlah TC', () => {
    const { state, projectId } = approvedProject();

    const out = markProjectCompleted(state, projectId, TESTER, NOW, SEED);

    expect(out.result.ok).toBe(true);
    expect(out.state.projectRuns).toHaveLength(1);
    const run = out.state.projectRuns[0];
    expect([run.pass, run.fail, run.blocked, run.total]).toEqual([0, 0, 0, 3]);
    expect(run.results.every((r) => r.result === null)).toBe(true);
  });
});

describe('markProjectCompleted dengan run yang sudah ada (Req 91.2)', () => {
  it('tidak membuat run baru dan mempertahankan run lama, status tetap Completed', () => {
    const { state, projectId, tcIds } = approvedProject();
    const results: RunTestCaseResult[] = [{ scenarioTestCaseId: tcIds[0], result: 'Blocked', evidence: [] }];
    const confirmed = confirmProjectRun(state, projectId, results, NOW, NOW, TESTER, LINK, SEED);
    if (!confirmed.result.ok) throw new Error('fixture: confirm gagal');
    const before = confirmed.state.projectRuns;

    const out = markProjectCompleted(confirmed.state, projectId, TESTER, LATER, SEED);

    expect(out.result.ok).toBe(true);
    expect(out.state.projects.find((p) => p.id === projectId)?.status).toBe('Completed');
    expect(out.state.projectRuns).toEqual(before);
    expect(out.state.projectRuns).toHaveLength(1);
  });
});

describe('markProjectCompleted pada status yang tidak valid', () => {
  it('menolak project Draft dan mengembalikan state yang sama tanpa membuat run', () => {
    const created = createProject(
      createEmptyState(),
      { title: 'Draft', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    if (!created.result.ok) throw new Error('fixture: project gagal dibuat');

    const out = markProjectCompleted(created.state, created.result.value.id, TESTER, NOW, SEED);

    expect(out.result.ok).toBe(false);
    expect(out.state).toBe(created.state);
    expect(out.state.projectRuns).toHaveLength(0);
  });
});
