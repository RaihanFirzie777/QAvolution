// Phase 12 task 51.2: Jira_Task project di store (Requirement 48.6, 48.7, 48.8, 48.9).
import fc from 'fast-check';
import { createProject, SCENARIO_MESSAGES, setProjectJiraTask, type ProjectJiraTask } from '../scenario';
import { createImportedProject } from '../scenarioImport';
import { STATE_VERSION } from '../seed';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import type { ImportedCaseDraft } from '../../utils/scenarioImport';
import type { Project, ProjectInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };

const project = (id: string, over: Record<string, unknown> = {}): Project =>
  ({
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt: '2025-01-02T03:00:00.000Z',
    ...over,
  }) as Project;

const stateWith = (projects: Project[]): AppState => ({
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects,
  scenarioTestCases: [],
  projectRuns: [],
  lastFolderUrlByProduct: {},
});

const TASK_FIELDS = ['jiraTaskKey', 'jiraTaskTitle'];
function withoutTask(p: Project): Record<string, unknown> {
  return Object.fromEntries(Object.entries(p).filter(([k]) => !TASK_FIELDS.includes(k)));
}

const validKey = fc
  .tuple(fc.stringMatching(/^[A-Z][A-Z0-9_]{0,9}$/), fc.nat({ max: 99999 }))
  .map(([code, n]) => `${code}-${n}`);

/** Masukan key: bentuk key, huruf kecil, link /browse/, link ?selectedIssue=, atau teks tidak valid. */
const keyInput = fc.oneof(
  validKey,
  validKey.map((k) => k.toLowerCase()),
  validKey.map((k) => `https://jira.bri.co.id/browse/${k}`),
  validKey.map((k) => `https://jira.bri.co.id/secure/RapidBoard.jspa?rapidView=1&selectedIssue=${k}`),
  fc.string().filter((s) => parseJiraIssueKey(s) === null),
);
const space = fc.constantFrom('', ' ', '  ', '\t', ' \n ');
const titleInput = fc.tuple(space, fc.string(), space).map(([a, b, c]) => `${a}${b}${c}`);
const taskInput: fc.Arbitrary<ProjectJiraTask | null> = fc.option(fc.record({ key: keyInput, title: titleInput }), {
  nil: null,
});

/** Project acak, sebagian sudah punya Jira_Task. */
const projectsArb = fc
  .array(fc.option(fc.record({ key: validKey, title: fc.string() }), { nil: null }), { minLength: 1, maxLength: 5 })
  .map((tasks) =>
    tasks.map((t, i) =>
      t === null ? project(`P${i}`) : project(`P${i}`, { jiraTaskKey: t.key, jiraTaskTitle: t.title }),
    ),
  );

describe('setProjectJiraTask', () => {
  // Feature: phase12-enhancement, Property 11: Mutasi setProjectJiraTask
  // **Validates: Requirements 48.6, 48.7, 48.8**
  it('Property 11: menyimpan, menghapus, idempoten, dan menolak tanpa mengubah state', () => {
    fc.assert(
      fc.property(projectsArb, fc.nat(), fc.boolean(), taskInput, (projects, pick, unknownId, task) => {
        const state = stateWith(projects);
        const projectId = unknownId ? 'UNKNOWN' : projects[pick % projects.length].id;
        const once = setProjectJiraTask(state, projectId, task);
        const twice = setProjectJiraTask(once, projectId, task);
        expect(twice).toBe(once);

        const index = state.projects.findIndex((p) => p.id === projectId);
        if (index < 0) {
          expect(once).toBe(state);
          return;
        }
        const before = state.projects[index];
        const after = once.projects[index];
        expect(once.projects.length).toBe(state.projects.length);
        once.projects.forEach((p, i) => {
          if (i !== index) expect(p).toBe(state.projects[i]);
        });

        if (task === null) {
          if (!('jiraTaskKey' in before) && !('jiraTaskTitle' in before)) expect(once).toBe(state);
          expect('jiraTaskKey' in after).toBe(false);
          expect('jiraTaskTitle' in after).toBe(false);
          expect(withoutTask(after)).toEqual(withoutTask(before));
          return;
        }
        const parsed = parseJiraIssueKey(task.key);
        if (parsed === null) {
          expect(once).toBe(state);
          return;
        }
        expect(after.jiraTaskKey).toBe(parsed);
        expect(after.jiraTaskTitle).toBe(task.title.trim());
        expect(withoutTask(after)).toEqual(withoutTask(before));
        if (before.jiraTaskKey === parsed && before.jiraTaskTitle === task.title.trim()) expect(once).toBe(state);
      }),
      { numRuns: 300 },
    );
  });
});

const baseInput = (over: Partial<ProjectInput> = {}): ProjectInput => ({
  title: 'Login Test',
  productId: 'brimo',
  mode: 'manual',
  frdText: '',
  trdText: '',
  confluenceFolderUrl: '',
  ...over,
});

describe('createProject dengan Jira_Task', () => {
  it('key valid disimpan bersama judul yang dipangkas', () => {
    const state = stateWith([]);
    const out = createProject(
      state,
      baseInput({ jiraTaskKey: 'SQABRIMO26-9000', jiraTaskTitle: '  SIT Login  ' }),
      NOW,
      SEED,
    );
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    expect(out.result.value.jiraTaskKey).toBe('SQABRIMO26-9000');
    expect(out.result.value.jiraTaskTitle).toBe('SIT Login');
    expect(out.state.projects).toContain(out.result.value);
  });

  it('key huruf kecil disimpan huruf besar', () => {
    const input = baseInput({ jiraTaskKey: ' sqabrimo26-9000 ', jiraTaskTitle: 'T' });
    const out = createProject(stateWith([]), input, NOW, SEED);
    expect(out.result.ok).toBe(true);
    if (out.result.ok) expect(out.result.value.jiraTaskKey).toBe('SQABRIMO26-9000');
  });

  it('key tidak valid menjadi galat jiraTaskKey dan state tidak berubah', () => {
    const state = stateWith([]);
    const out = createProject(state, baseInput({ jiraTaskKey: 'bukan key', jiraTaskTitle: 'T' }), NOW, SEED);
    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(out.result.errors.jiraTaskKey).toBe(SCENARIO_MESSAGES.jiraTaskInvalid);
    expect(out.state).toBe(state);
  });

  it('tanpa key: project dibuat tanpa kedua field', () => {
    const out = createProject(stateWith([]), baseInput({ jiraTaskTitle: 'Judul tanpa key' }), NOW, SEED);
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    expect('jiraTaskKey' in out.result.value).toBe(false);
    expect('jiraTaskTitle' in out.result.value).toBe(false);
  });
});

describe('createImportedProject meneruskan Jira_Task', () => {
  const draft: ImportedCaseDraft = {
    functionName: 'Login',
    name: 'Login berhasil',
    testData: 'user',
    steps: ['Buka aplikasi'],
    expectedResult: 'Masuk ke beranda',
  };

  it('key dan judul tersimpan di project impor', () => {
    const out = createImportedProject(
      stateWith([]),
      { title: 'Impor', productId: 'brimo', jiraTaskKey: 'sqabrimo26-9000', jiraTaskTitle: ' SIT Impor ' },
      [draft],
      SEED,
    );
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    const { projectId } = out.result.value;
    const created = out.state.projects.find((p) => p.id === projectId);
    expect(created).toBeDefined();
    expect(created?.jiraTaskKey).toBe('SQABRIMO26-9000');
    expect(created?.jiraTaskTitle).toBe('SIT Impor');
    expect(created?.source).toBe('import');
  });

  it('key tidak valid menolak impor dan state tidak berubah', () => {
    const state = stateWith([]);
    const out = createImportedProject(
      state,
      { title: 'Impor', productId: 'brimo', jiraTaskKey: 'xx', jiraTaskTitle: 'T' },
      [draft],
      SEED,
    );
    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(out.result.errors.jiraTaskKey).toBe(SCENARIO_MESSAGES.jiraTaskInvalid);
    expect(out.state).toBe(state);
  });
});
