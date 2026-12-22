import { deserialize, sanitizeProjectActivity, serialize, validateState } from '../workspaceStorage';
import { STATE_VERSION } from '../../store/seed';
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

describe('lastActivityAt saat dimuat', () => {
  it('STATE_VERSION tetap 2', () => {
    expect(STATE_VERSION).toBe(2);
  });

  it('data lama tanpa field tetap valid dan tidak diubah', () => {
    const state = stateWith([project('A')]);
    expect(validateState(state)).toBe(true);
    const restored = deserialize(serialize(state));
    expect(restored).toEqual(state);
    expect('lastActivityAt' in (restored?.projects[0] ?? {})).toBe(false);
  });

  it('nilai valid dipertahankan lewat serialize dan deserialize', () => {
    const state = stateWith([project('A', { lastActivityAt: '2025-02-03T04:05:06.000Z' })]);
    expect(deserialize(serialize(state))).toEqual(state);
  });

  it('nilai rusak dibuang dari project itu tanpa menolak state', () => {
    const state = stateWith([
      project('A', { lastActivityAt: 12345 }),
      project('B', { lastActivityAt: 'bukan tanggal' }),
      project('C', { lastActivityAt: null }),
      project('D', { lastActivityAt: '2025-02-03T04:05:06.000Z' }),
    ]);
    const restored = deserialize(JSON.stringify(state));
    expect(restored).not.toBeNull();
    const byId = new Map((restored?.projects ?? []).map((p) => [p.id, p]));
    for (const id of ['A', 'B', 'C']) expect('lastActivityAt' in (byId.get(id) ?? {})).toBe(false);
    expect(byId.get('D')?.lastActivityAt).toBe('2025-02-03T04:05:06.000Z');
    expect(restored?.projects.length).toBe(4);
  });

  it('sanitizeProjectActivity mengembalikan objek yang sama bila semua valid', () => {
    const clean = stateWith([project('A'), project('B', { lastActivityAt: '2025-02-03T04:05:06.000Z' })]);
    expect(sanitizeProjectActivity(clean)).toBe(clean);
  });

  it('sanitizeProjectActivity tidak mengubah project yang valid saat ada yang rusak', () => {
    const good = project('G', { lastActivityAt: '2025-02-03T04:05:06.000Z' });
    const state = stateWith([good, project('B', { lastActivityAt: 7 })]);
    const next = sanitizeProjectActivity(state);
    expect(next).not.toBe(state);
    expect(next.projects[0]).toBe(good);
  });
});
