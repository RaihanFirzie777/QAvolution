// Phase 12 task 51.2: Jira_Task project saat dimuat dari storage (Requirement 48.2, 48.3, 48.5).
import fc from 'fast-check';
import { deserialize, sanitizeProjectJiraTask, serialize } from '../workspaceStorage';
import { STATE_VERSION } from '../../store/seed';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import type { Project } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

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

/** Key Jira huruf besar yang valid, mis. SQABRIMO26-9000. */
const validKey = fc
  .tuple(fc.stringMatching(/^[A-Z][A-Z0-9_]{0,9}$/), fc.nat({ max: 99999 }))
  .map(([code, n]) => `${code}-${n}`);

/** Nilai mentah satu field: undefined berarti field tidak ada. */
const rawKey = fc.oneof(
  validKey,
  validKey.map((k) => k.toLowerCase()),
  fc.string(),
  fc.integer(),
  fc.object(),
  fc.constant(null),
  fc.constant(undefined),
);
const rawTitle = fc.oneof(fc.string(), fc.integer(), fc.object(), fc.constant(null), fc.constant(undefined));

function withFields(id: string, key: unknown, title: unknown): Project {
  const over: Record<string, unknown> = {};
  if (key !== undefined) over.jiraTaskKey = key;
  if (title !== undefined) over.jiraTaskTitle = title;
  return project(id, over);
}

const isValidKey = (v: unknown): v is string => typeof v === 'string' && parseJiraIssueKey(v) === v;

describe('Jira_Task saat dimuat dari storage', () => {
  // Feature: phase12-enhancement, Property 9: Sanitizer Jira_Task tidak menolak state
  // **Validates: Requirements 48.2, 48.3**
  it('Property 9: nilai acak tidak pernah menolak state dan yang tersisa selalu valid', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(rawKey, rawTitle), { minLength: 1, maxLength: 6 }), (fields) => {
        const input = fields.map(([key, title], i) => withFields(`P${i}`, key, title));
        const restored = deserialize(JSON.stringify(stateWith(input)));
        expect(restored).not.toBeNull();
        if (restored === null) return;
        expect(restored.projects.length).toBe(input.length);
        restored.projects.forEach((p, i) => {
          const rec = p as unknown as Record<string, unknown>;
          if ('jiraTaskKey' in rec) expect(isValidKey(rec.jiraTaskKey)).toBe(true);
          if ('jiraTaskTitle' in rec) {
            expect(typeof rec.jiraTaskTitle).toBe('string');
            expect('jiraTaskKey' in rec).toBe(true);
          }
          const [key, title] = fields[i];
          if (isValidKey(key)) {
            expect(p.jiraTaskKey).toBe(key);
            if (typeof title === 'string') expect(p.jiraTaskTitle).toBe(title);
          } else {
            expect('jiraTaskKey' in rec).toBe(false);
            expect('jiraTaskTitle' in rec).toBe(false);
          }
        });
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phase12-enhancement, Property 10: Round-trip Jira_Task
  // **Validates: Requirements 48.5**
  it('Property 10: Jira_Task valid sama setelah serialize lalu deserialize', () => {
    const task = fc.option(fc.record({ key: validKey, title: fc.string() }), { nil: null });
    fc.assert(
      fc.property(fc.array(task, { minLength: 1, maxLength: 6 }), (tasks) => {
        const input = tasks.map((t, i) =>
          t === null ? project(`P${i}`) : project(`P${i}`, { jiraTaskKey: t.key, jiraTaskTitle: t.title }),
        );
        const restored = deserialize(serialize(stateWith(input)));
        expect(restored).not.toBeNull();
        if (restored === null) return;
        expect(restored.projects.length).toBe(input.length);
        restored.projects.forEach((p, i) => {
          const t = tasks[i];
          if (t === null) {
            expect('jiraTaskKey' in p).toBe(false);
            expect('jiraTaskTitle' in p).toBe(false);
          } else {
            expect(p.jiraTaskKey).toBe(t.key);
            expect(p.jiraTaskTitle).toBe(t.title);
          }
        });
      }),
      { numRuns: 200 },
    );
  });

  it('state dengan field rusak tetap dimuat dan field rusak dibuang per project', () => {
    const state = stateWith([
      project('A', { jiraTaskKey: 123, jiraTaskTitle: 'Judul A' }),
      project('B', { jiraTaskKey: 'sqabrimo26-9000', jiraTaskTitle: 'Judul B' }),
      project('C', { jiraTaskKey: 'SQABRIMO26-9000', jiraTaskTitle: 42 }),
      project('D', { jiraTaskTitle: 'Judul tanpa key' }),
      project('E', { jiraTaskKey: 'https://jira.bri.co.id/browse/SQA-1' }),
      project('F', { jiraTaskKey: 'SQABRIMO26-9001', jiraTaskTitle: 'Judul F' }),
    ]);
    const restored = deserialize(JSON.stringify(state));
    expect(restored).not.toBeNull();
    const byId = new Map((restored?.projects ?? []).map((p) => [p.id, p]));
    expect(restored?.projects.length).toBe(6);
    for (const id of ['A', 'B', 'D', 'E']) {
      expect('jiraTaskKey' in (byId.get(id) ?? {})).toBe(false);
      expect('jiraTaskTitle' in (byId.get(id) ?? {})).toBe(false);
    }
    expect(byId.get('C')?.jiraTaskKey).toBe('SQABRIMO26-9000');
    expect('jiraTaskTitle' in (byId.get('C') ?? {})).toBe(false);
    expect(byId.get('F')?.jiraTaskKey).toBe('SQABRIMO26-9001');
    expect(byId.get('F')?.jiraTaskTitle).toBe('Judul F');
  });

  it('sanitizeProjectJiraTask mengembalikan objek yang sama bila tidak ada yang dibuang', () => {
    const clean = stateWith([project('A'), project('B', { jiraTaskKey: 'SQA-1', jiraTaskTitle: 'Task' })]);
    expect(sanitizeProjectJiraTask(clean)).toBe(clean);
  });

  it('sanitizeProjectJiraTask tidak mengubah project valid saat ada yang rusak', () => {
    const good = project('G', { jiraTaskKey: 'SQA-1', jiraTaskTitle: 'Task' });
    const state = stateWith([good, project('B', { jiraTaskKey: null })]);
    const next = sanitizeProjectJiraTask(state);
    expect(next).not.toBe(state);
    expect(next.projects[0]).toBe(good);
    expect(STATE_VERSION).toBe(2);
  });
});
