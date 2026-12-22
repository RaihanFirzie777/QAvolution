import fc from 'fast-check';
import { createProject, projectsForResume, activityStampOf } from '../scenario';
import { RECENT_PROJECTS_LIMIT, TOUCH_MIN_INTERVAL_MS, recentProjects, touchProject } from '../projectActivity';
import { STATE_VERSION } from '../seed';
import type { Project, ProjectInput, ProjectStatus } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const EMPTY: AppState = {
  version: STATE_VERSION,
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
const BASE = Date.parse('2025-01-02T03:00:00.000Z');
const iso = (offsetMs: number) => new Date(BASE + offsetMs).toISOString();

function makeProject(id: string, over: Partial<Project> = {}): Project {
  return {
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft' as ProjectStatus,
    createdAt: iso(0),
    ...over,
  };
}
const withProjects = (projects: Project[]): AppState => ({ ...EMPTY, projects });

describe('activityStampOf', () => {
  it('memakai lastActivityAt yang valid, selain itu createdAt', () => {
    expect(activityStampOf(makeProject('A', { lastActivityAt: iso(5000) }))).toBe(iso(5000));
    expect(activityStampOf(makeProject('A'))).toBe(iso(0));
    expect(activityStampOf(makeProject('A', { lastActivityAt: 'bukan tanggal' }))).toBe(iso(0));
    expect(activityStampOf(makeProject('A', { lastActivityAt: 123 as unknown as string }))).toBe(iso(0));
  });
});

describe('recentProjects', () => {
  it('batas bawaan 3 baris', () => {
    expect(RECENT_PROJECTS_LIMIT).toBe(3);
  });

  it('mengurutkan semua status menurut interaksi terakhir, lalu id menurun', () => {
    const state = withProjects([
      makeProject('P-1', { status: 'Draft', lastActivityAt: iso(1000) }),
      makeProject('P-2', { status: 'Approved', lastActivityAt: iso(3000) }),
      makeProject('P-3', { status: 'Completed', lastActivityAt: iso(2000) }),
      makeProject('P-4', { status: 'Completed', lastActivityAt: iso(2000) }),
    ]);
    expect(recentProjects(state, 'brimo').map((p) => p.id)).toEqual(['P-2', 'P-4', 'P-3']);
  });

  it('hanya produk yang diminta dan project tanpa stempel jatuh ke createdAt', () => {
    const state = withProjects([
      makeProject('P-1', { createdAt: iso(100) }),
      makeProject('P-2', { createdAt: iso(50), lastActivityAt: iso(500) }),
      makeProject('P-3', { productId: 'qita', createdAt: iso(900) }),
      makeProject('P-4', { createdAt: iso(10), lastActivityAt: 'rusak' }),
    ]);
    expect(recentProjects(state, 'brimo').map((p) => p.id)).toEqual(['P-2', 'P-1', 'P-4']);
    expect(recentProjects(state, 'qita').map((p) => p.id)).toEqual(['P-3']);
    expect(recentProjects(state, 'tidak-ada')).toEqual([]);
  });

  it('limit nol atau tidak valid menghasilkan daftar kosong', () => {
    const state = withProjects([makeProject('P-1')]);
    expect(recentProjects(state, 'brimo', 0)).toEqual([]);
    expect(recentProjects(state, 'brimo', Number.NaN)).toEqual([]);
    expect(recentProjects(state, 'brimo', -2)).toEqual([]);
  });

  it('properti: terurut menurun, panjang <= limit, hanya produk itu, tidak mengubah state', () => {
    const projectArb = fc.record({
      n: fc.integer({ min: 1, max: 40 }),
      productId: fc.constantFrom('brimo', 'qita'),
      created: fc.integer({ min: 0, max: 1_000_000 }),
      stamp: fc.option(fc.oneof(fc.integer({ min: 0, max: 1_000_000 }), fc.constant('rusak')), { nil: undefined }),
      status: fc.constantFrom<ProjectStatus>('Draft', 'Approved', 'Completed'),
    });
    fc.assert(
      fc.property(fc.uniqueArray(projectArb, { selector: (p) => p.n, maxLength: 12 }), fc.integer({ min: 0, max: 6 }), (rows, limit) => {
        const projects = rows.map((r) =>
          makeProject(`P-${String(r.n).padStart(3, '0')}`, {
            productId: r.productId,
            status: r.status,
            createdAt: iso(r.created),
            ...(r.stamp === undefined ? {} : { lastActivityAt: typeof r.stamp === 'number' ? iso(r.stamp) : r.stamp }),
          }),
        );
        const state = withProjects(projects);
        const snapshot = JSON.stringify(state);
        const result = recentProjects(state, 'brimo', limit);
        expect(JSON.stringify(state)).toBe(snapshot);
        expect(result.length).toBeLessThanOrEqual(limit);
        expect(result.every((p) => p.productId === 'brimo')).toBe(true);
        for (let i = 1; i < result.length; i += 1) {
          const prev = Date.parse(activityStampOf(result[i - 1]));
          const cur = Date.parse(activityStampOf(result[i]));
          expect(prev >= cur).toBe(true);
          if (prev === cur) expect(result[i - 1].id > result[i].id).toBe(true);
        }
        const expectedCount = Math.min(limit, projects.filter((p) => p.productId === 'brimo').length);
        expect(result.length).toBe(expectedCount);
      }),
      { numRuns: 100 },
    );
  });
});

describe('touchProject', () => {
  const state = withProjects([
    makeProject('A', { createdAt: iso(0), lastActivityAt: iso(1000) }),
    makeProject('B', { createdAt: iso(0), lastActivityAt: iso(2000) }),
    makeProject('C', { status: 'Completed', createdAt: iso(0), lastActivityAt: iso(3000) }),
  ]);
  const later = (ms: number) => new Date(BASE + ms);

  it('ambang beberapa detik', () => {
    expect(TOUCH_MIN_INTERVAL_MS).toBeGreaterThanOrEqual(1000);
  });

  it('memindahkan project paling lama ke teratas dan tidak mengubah project lain', () => {
    const next = touchProject(state, 'A', later(60_000));
    expect(next).not.toBe(state);
    expect(next.projects.find((p) => p.id === 'A')?.lastActivityAt).toBe(iso(60_000));
    expect(next.projects.find((p) => p.id === 'B')).toBe(state.projects.find((p) => p.id === 'B'));
    expect(recentProjects(next, 'brimo').map((p) => p.id)).toEqual(['A', 'C', 'B']);
  });

  it('project Completed tetap bisa disentuh', () => {
    const next = touchProject(state, 'C', later(60_000));
    expect(next.projects.find((p) => p.id === 'C')?.lastActivityAt).toBe(iso(60_000));
  });

  it('menerima string ISO', () => {
    const next = touchProject(state, 'A', iso(60_000));
    expect(next.projects.find((p) => p.id === 'A')?.lastActivityAt).toBe(iso(60_000));
  });

  it('state sama bila project tidak ada, waktu rusak, atau di bawah ambang', () => {
    expect(touchProject(state, 'TIDAK-ADA', later(60_000))).toBe(state);
    expect(touchProject(state, 'A', 'bukan tanggal')).toBe(state);
    expect(touchProject(state, 'A', new Date(Number.NaN))).toBe(state);
    expect(touchProject(state, 'A', later(1000 + TOUCH_MIN_INTERVAL_MS - 1))).toBe(state);
    expect(touchProject(state, 'A', later(1000))).toBe(state);
  });

  it('idempoten: dua kali dengan waktu yang sama sama dengan sekali', () => {
    const once = touchProject(state, 'A', later(60_000));
    const twice = touchProject(once, 'A', later(60_000));
    expect(twice).toBe(once);
  });

  it('project tanpa stempel memakai createdAt sebagai pembanding', () => {
    const legacy = withProjects([makeProject('L', { createdAt: iso(0) })]);
    expect(touchProject(legacy, 'L', later(1000))).toBe(legacy);
    expect(touchProject(legacy, 'L', later(TOUCH_MIN_INTERVAL_MS))).not.toBe(legacy);
  });
});

describe('projectsForResume mengikuti stempel interaksi', () => {
  it('Draft dan Approved saja, interaksi terbaru lebih dulu', () => {
    const state = withProjects([
      makeProject('P-1', { status: 'Draft', createdAt: iso(1000) }),
      makeProject('P-2', { status: 'Approved', createdAt: iso(500), lastActivityAt: iso(9000) }),
      makeProject('P-3', { status: 'Completed', createdAt: iso(5000), lastActivityAt: iso(99_000) }),
    ]);
    expect(projectsForResume(state, 'brimo').map((p) => p.id)).toEqual(['P-2', 'P-1']);
  });
});

describe('createProject mengisi lastActivityAt', () => {
  it('stempel awal sama dengan waktu pembuatan', () => {
    const now = new Date('2025-01-02T03:04:05.000Z');
    const input = {
      title: 'Transfer',
      productId: 'brimo',
      mode: 'manual',
      frdText: '',
      trdText: '',
      confluenceFolderUrl: '',
    } as unknown as ProjectInput;
    const { result } = createProject(EMPTY, input, now, { counter: 0, now: now.getTime() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.createdAt).toBe(now.toISOString());
    expect(result.value.lastActivityAt).toBe(now.toISOString());
  });
});
