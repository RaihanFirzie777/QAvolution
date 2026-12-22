// Phase 4 task 2.3: unit examples for src/store/scenario.ts
import {
  SCENARIO_MESSAGES,
  addScenarioTestCase,
  buildProjectRun,
  confirmProjectRun,
  createProject,
  deleteScenarioTestCase,
  folderUrlPrefill,
  retagEvidenceDevice,
  scenarioTestCasesForProject,
  setProjectStatus,
  setRunConfluence,
  updateScenarioTestCase,
  validateReadyForApproval,
} from '../scenario';
import { createSeedData } from '../seed';
import type {
  Project,
  ProjectInput,
  RunTestCaseResult,
  ScenarioTestCaseInput,
} from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const VALID_LINK = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const TESTER = { personalNumber: '90187245', displayName: 'Tester' };

function baseState(): AppState {
  return createSeedData(NOW);
}

function manualInput(overrides: Partial<ProjectInput> = {}): ProjectInput {
  return {
    title: 'Login',
    productId: 'brimo',
    mode: 'manual',
    frdText: '',
    trdText: '',
    confluenceFolderUrl: '',
    ...overrides,
  };
}

function tcInput(overrides: Partial<ScenarioTestCaseInput> = {}): ScenarioTestCaseInput {
  return {
    jiraKey: '',
    functionName: 'Login',
    name: 'Login berhasil',
    testData: '',
    steps: ['Buka aplikasi'],
    expectedResult: 'Masuk beranda',
    ...overrides,
  };
}

function withProject(overrides: Partial<ProjectInput> = {}): { state: AppState; project: Project } {
  const out = createProject(baseState(), manualInput(overrides), NOW, SEED);
  if (!out.result.ok) throw new Error('fixture project failed');
  return { state: out.state, project: out.result.value };
}

function errorsOf(result: { ok: boolean; errors?: Record<string, string> }): Record<string, string> {
  if (result.ok) throw new Error('expected failure');
  return result.errors ?? {};
}

describe('createProject validation messages', () => {
  it('rejects a blank title', () => {
    const s = baseState();
    const out = createProject(s, manualInput({ title: '   ' }), NOW, SEED);
    expect(errorsOf(out.result).title).toBe(SCENARIO_MESSAGES.titleBlank);
    expect(out.state).toBe(s);
  });

  it('rejects a missing mode', () => {
    const out = createProject(baseState(), manualInput({ mode: null }), NOW, SEED);
    expect(errorsOf(out.result).mode).toBe(SCENARIO_MESSAGES.modeMissing);
  });

  it('rejects a blank FRD in AI mode', () => {
    const out = createProject(baseState(), manualInput({ mode: 'ai', frdText: '  ' }), NOW, SEED);
    expect(errorsOf(out.result).frdText).toBe(SCENARIO_MESSAGES.frdBlank);
  });

  it('manual project ignores FRD and TRD input', () => {
    const { project } = withProject({ frdText: 'abc', trdText: 'def' });
    expect(project.frdText).toBeNull();
    expect(project.trdText).toBeNull();
    expect(project.status).toBe('Draft');
  });

  it('AI project stores a blank TRD as null and trims FRD', () => {
    const { project } = withProject({ mode: 'ai', frdText: '  FRD isi  ', trdText: '   ' });
    expect(project.frdText).toBe('FRD isi');
    expect(project.trdText).toBeNull();
  });
});

describe('createProject folder link', () => {
  it('stores a blank link as null', () => {
    expect(withProject({ confluenceFolderUrl: '   ' }).project.confluenceFolderUrl).toBeNull();
  });

  it('stores a valid link trimmed', () => {
    const { project } = withProject({ confluenceFolderUrl: `  ${VALID_LINK}  ` });
    expect(project.confluenceFolderUrl).toBe(VALID_LINK);
  });

  it('rejects an invalid link and leaves state unchanged', () => {
    const s = baseState();
    const out = createProject(s, manualInput({ confluenceFolderUrl: 'http://evil.example.com/x' }), NOW, SEED);
    expect(typeof errorsOf(out.result).confluenceFolderUrl).toBe('string');
    expect(out.state).toBe(s);
  });
});

describe('setProjectStatus', () => {
  it('walks Draft -> Approved -> Completed', () => {
    const { state, project } = withProject();
    const a = setProjectStatus(state, project.id, 'Approved');
    expect(a.result.ok).toBe(true);
    expect(a.state.projects[0].status).toBe('Approved');
    const c = setProjectStatus(a.state, project.id, 'Completed');
    expect(c.result.ok).toBe(true);
    expect(c.state.projects[0].status).toBe('Completed');
  });

  it('rejects Draft -> Completed with the same state', () => {
    const { state, project } = withProject();
    const out = setProjectStatus(state, project.id, 'Completed');
    expect(errorsOf(out.result).status).toBe(SCENARIO_MESSAGES.badTransition);
    expect(out.state).toBe(state);
  });

  it('rejects an unknown project', () => {
    const { state } = withProject();
    const out = setProjectStatus(state, 'nope', 'Approved');
    expect(errorsOf(out.result).projectId).toBe(SCENARIO_MESSAGES.projectNotFound);
  });
});

describe('addScenarioTestCase validation', () => {
  it.each([
    ['functionName', { functionName: ' ' }, SCENARIO_MESSAGES.functionBlank],
    ['name', { name: '' }, SCENARIO_MESSAGES.nameBlank],
    ['steps', { steps: ['  ', ''] }, SCENARIO_MESSAGES.stepsBlank],
    ['expectedResult', { expectedResult: ' ' }, SCENARIO_MESSAGES.expectedBlank],
  ])('rejects blank %s with the exact message', (key, override, message) => {
    const { state, project } = withProject();
    const out = addScenarioTestCase(state, project.id, tcInput(override as Partial<ScenarioTestCaseInput>), SEED);
    expect(errorsOf(out.result)[key]).toBe(message);
    expect(out.state).toBe(state);
  });

  // Requirement 88.1: field Jira menerima link, bukan kunci. Link tidak di-uppercase karena path dan huruf URL dipakai apa adanya.
  it('accepts a Jira link and keeps it as typed, trimmed', () => {
    const { state, project } = withProject();
    const link = 'https://jira.bri.co.id/browse/SQABRIMO26-8934';
    const out = addScenarioTestCase(state, project.id, tcInput({ jiraKey: ` ${link} ` }), SEED);
    expect(out.result.ok && out.result.value.jiraKey).toBe(link);
  });

  // Alasan: validasi link memeriksa awalan https:// dan bagian /browse/. Satu pengecualian: kunci polos
  // bentuk lama (lihat tes berikutnya) tetap diterima karena Ubah meneruskan jiraKey TC lama.
  it.each([
    'http://jira.bri.co.id/browse/SQABRIMO26-8934',
    'https://jira.bri.co.id/projects/SQABRIMO26',
    'jira.bri.co.id/browse/SQABRIMO26-8934',
    'sqabrimo26-8934',
    'SQABRIMO26-',
    'SQABRIMO26 8934',
  ])('rejects a Jira value that is neither an https link with /browse/ nor a legacy key: %s', (jiraKey) => {
    const { state, project } = withProject();
    const out = addScenarioTestCase(state, project.id, tcInput({ jiraKey }), SEED);
    expect(errorsOf(out.result).jiraKey).toBe(SCENARIO_MESSAGES.jiraInvalid);
  });

  // Form TC manual tidak punya field Jira, tetapi Ubah meneruskan jiraKey TC lama (Requirement 51.1, 51.4, 51.5).
  it('saves a test case that still carries a legacy plain Jira key on edit', () => {
    const { state, project } = withProject();
    const added = addScenarioTestCase(state, project.id, tcInput({ jiraKey: ' SQABRIMO26-7385 ' }), SEED);
    expect(added.result.ok && added.result.value.jiraKey).toBe('SQABRIMO26-7385');
    if (!added.result.ok) return;
    const edited = updateScenarioTestCase(added.state, added.result.value.id, tcInput({ name: 'Diubah', jiraKey: 'SQABRIMO26-7385' }));
    expect(edited.result.ok).toBe(true);
    if (edited.result.ok) {
      expect(edited.result.value.name).toBe('Diubah');
      expect(edited.result.value.jiraKey).toBe('SQABRIMO26-7385');
    }
  });

  it('still rejects an invalid new Jira link on edit and keeps the state', () => {
    const { state, project } = withProject();
    const added = addScenarioTestCase(state, project.id, tcInput({ jiraKey: 'SQABRIMO26-7385' }), SEED);
    if (!added.result.ok) throw new Error('setup failed');
    const edited = updateScenarioTestCase(added.state, added.result.value.id, tcInput({ jiraKey: 'http://jira.bri.co.id/browse/X-1' }));
    expect(errorsOf(edited.result).jiraKey).toBe(SCENARIO_MESSAGES.jiraInvalid);
    expect(edited.state).toBe(added.state);
  });

  it('omits a blank Jira key (no property at all)', () => {
    const { state, project } = withProject();
    const out = addScenarioTestCase(state, project.id, tcInput({ jiraKey: '  ' }), SEED);
    expect(out.result.ok).toBe(true);
    if (out.result.ok) expect('jiraKey' in out.result.value).toBe(false);
  });

  it('trims steps and drops blank ones', () => {
    const { state, project } = withProject();
    const out = addScenarioTestCase(state, project.id, tcInput({ steps: ['  a  ', '', '   ', 'b'] }), SEED);
    expect(out.result.ok && out.result.value.steps).toEqual(['a', 'b']);
  });

  it('reports an unknown project under projectId', () => {
    const { state } = withProject();
    const out = addScenarioTestCase(state, 'nope', tcInput(), SEED);
    expect(errorsOf(out.result).projectId).toBe(SCENARIO_MESSAGES.projectNotFound);
  });

  it('reports a locked project under projectId', () => {
    const { state, project } = withProject();
    const approved = setProjectStatus(state, project.id, 'Approved').state;
    const out = addScenarioTestCase(approved, project.id, tcInput(), SEED);
    expect(errorsOf(out.result).projectId).toBe(SCENARIO_MESSAGES.locked);
    expect(out.state).toBe(approved);
  });
});

describe('deleteScenarioTestCase', () => {
  it('renumbers after deleting the middle test case', () => {
    const { state: s0, project } = withProject();
    let state = s0;
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const out = addScenarioTestCase(state, project.id, tcInput({ name: `TC ${i}` }), { counter: i, now: SEED.now });
      if (!out.result.ok) throw new Error('add failed');
      state = out.state;
      ids.push(out.result.value.id);
    }
    const del = deleteScenarioTestCase(state, ids[1]);
    expect(del.result.ok).toBe(true);
    const rest = scenarioTestCasesForProject(del.state, project.id);
    expect(rest.map((t) => [t.id, t.order])).toEqual([
      [ids[0], 1],
      [ids[2], 2],
    ]);
  });

  it('reports unknown test case under testCaseId', () => {
    const { state } = withProject();
    expect(errorsOf(deleteScenarioTestCase(state, 'nope').result).testCaseId).toBe(
      SCENARIO_MESSAGES.testCaseNotFound,
    );
  });
});

describe('validateReadyForApproval', () => {
  it('fails for a project without test cases', () => {
    const { state, project } = withProject();
    const r = validateReadyForApproval(state, project.id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message.length).toBeGreaterThan(0);
  });

  it('passes with one complete test case', () => {
    const { state, project } = withProject();
    const out = addScenarioTestCase(state, project.id, tcInput(), SEED);
    expect(validateReadyForApproval(out.state, project.id)).toEqual({ ok: true });
  });
});

describe('buildProjectRun', () => {
  it('treats a missing result as not run and ignores unknown ids', () => {
    const { state, project } = withProject();
    let s = state;
    for (let i = 0; i < 2; i++) {
      const out = addScenarioTestCase(s, project.id, tcInput({ name: `TC ${i}` }), { counter: i, now: SEED.now });
      s = out.state;
    }
    const tcs = scenarioTestCasesForProject(s, project.id);
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: tcs[0].id, result: 'Pass', evidence: [] },
      { scenarioTestCaseId: 'unknown', result: 'Fail', evidence: [] },
    ];
    const run = buildProjectRun(project, tcs, results, NOW, NOW, TESTER, 'RUN-1');
    expect(run.results).toHaveLength(2);
    expect(run.results[1]).toEqual({ scenarioTestCaseId: tcs[1].id, result: null, evidence: [] });
    expect([run.pass, run.fail, run.blocked, run.total]).toEqual([1, 0, 0, 2]);
    expect(run.confluence).toEqual({ status: 'not_sent' });
  });
});

describe('confirmProjectRun', () => {
  it('rejects a Draft project with the unchanged state', () => {
    const { state, project } = withProject();
    const out = confirmProjectRun(state, project.id, [], NOW, NOW, TESTER, VALID_LINK, SEED);
    expect(errorsOf(out.result).projectId).toBe(SCENARIO_MESSAGES.notApproved);
    expect(out.state).toBe(state);
  });

  it('rejects a bad link with errors.confluenceFolderUrl and unchanged state', () => {
    const { state, project } = withProject();
    const approved = setProjectStatus(state, project.id, 'Approved').state;
    const out = confirmProjectRun(approved, project.id, [], NOW, NOW, TESTER, 'http://evil.example.com', SEED);
    expect(typeof errorsOf(out.result).confluenceFolderUrl).toBe('string');
    expect(out.state).toBe(approved);
  });

  it('confirms an Approved project with a valid link', () => {
    const { state, project } = withProject();
    const approved = setProjectStatus(state, project.id, 'Approved').state;
    const out = confirmProjectRun(approved, project.id, [], NOW, NOW, TESTER, VALID_LINK, SEED);
    expect(out.result.ok).toBe(true);
    expect(out.state.projects[0].status).toBe('Approved');
    expect(out.state.projectRuns).toHaveLength(1);
    expect(out.state.lastFolderUrlByProduct.brimo).toBe(VALID_LINK);
  });
});

describe('retagEvidenceDevice', () => {
  const item = {
    id: 'EV1',
    testCaseId: 'T1',
    type: 'image' as const,
    uri: 'file:///a.jpg',
    device: 'Huawei',
    capturedAt: NOW.toISOString(),
  };
  const results: RunTestCaseResult[] = [{ scenarioTestCaseId: 'T1', result: 'Pass', evidence: [item] }];

  it('moves the item to a valid label', () => {
    const out = retagEvidenceDevice(results, 'T1', 'EV1', 'iOS');
    expect(out).not.toBe(results);
    expect(out[0].evidence[0].device).toBe('iOS');
    expect(results[0].evidence[0].device).toBe('Huawei');
  });

  it('returns the input for an unknown label', () => {
    expect(retagEvidenceDevice(results, 'T1', 'EV1', 'Nokia')).toBe(results);
  });

  it('returns the input for an unknown evidence id', () => {
    expect(retagEvidenceDevice(results, 'T1', 'nope', 'iOS')).toBe(results);
  });
});

describe('folderUrlPrefill', () => {
  it('prefers the project link, then the last link of the product, then empty', () => {
    const { state, project } = withProject();
    expect(folderUrlPrefill(state, project)).toBe('');
    const withLast: AppState = { ...state, lastFolderUrlByProduct: { brimo: 'https://last.bri.co.id/x' } };
    expect(folderUrlPrefill(withLast, project)).toBe('https://last.bri.co.id/x');
    expect(folderUrlPrefill(withLast, { ...project, confluenceFolderUrl: VALID_LINK })).toBe(VALID_LINK);
  });
});

describe('setRunConfluence', () => {
  it('returns the same state for an unknown run', () => {
    const state = baseState();
    expect(setRunConfluence(state, 'nope', { status: 'sent' })).toBe(state);
  });
});
