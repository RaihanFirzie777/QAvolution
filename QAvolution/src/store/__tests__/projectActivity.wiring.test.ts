// Phase 11 Part 3 findings, Task 3: stempel interaksi project hanya dicatat pada aksi yang dimulai user.
// StoreProvider tidak dirender di tes ini; penyambungannya diperiksa lewat sumber (pola tes lain di folder ini).
import * as fs from 'fs';
import * as path from 'path';
import { recentProjects, touchProject } from '../projectActivity';
import { saveProjectDraft } from '../scenario';
import { STATE_VERSION } from '../seed';
import type { Project } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const provider = read('store/StoreProvider.tsx');
const scenarioStore = read('store/scenario.ts');
const nav = read('navigation/MainTabNavigator.tsx');

/** Badan `const <name> = useCallback(` sampai deklarasi `const ... = useCallback(` berikutnya di kolom yang sama. */
function bodyOf(name: string): string {
  const start = provider.indexOf(`  const ${name} = useCallback(`);
  expect(start).toBeGreaterThan(-1);
  const rest = provider.slice(start + 10);
  const next = rest.search(/\n {2}const \w+ = useCallback\(/);
  return next === -1 ? rest : rest.slice(0, next);
}

describe('StoreProvider: stempel pada aksi user', () => {
  it('helper touched memakai touchProject dengan waktu sekarang', () => {
    expect(provider).toMatch(/import \{ touchProject \} from '\.\/projectActivity'/);
    expect(provider).toMatch(/function touched\(next: AppState, projectId: string\): AppState \{\s*return touchProject\(next, projectId, new Date\(\)\);/);
  });

  it.each([
    'approveProject',
    'addScenarioTestCase',
    'updateScenarioTestCase',
    'deleteScenarioTestCase',
    'confirmRun',
    'saveRunDraft',
    'markProjectCompleted',
    'renameProject',
    'sendTcEvidence',
    'resolveSyncConflict',
  ])('%s mencatat stempel', (name) => {
    expect(bodyOf(name)).toMatch(/touched\(/);
  });

  it('openProject memakai touchProject lewat dispatch dan terdaftar di value dan dependensi', () => {
    expect(bodyOf('openProject')).toMatch(/dispatch\(\(s\) => touchProject\(s, projectId, new Date\(\)\)\)/);
    expect(provider).toMatch(/openProject: \(projectId: string\) => void;/);
    expect(provider.match(/\n {6}openProject,\r?\n/g)?.length).toBe(2);
  });

  it.each([
    'applyRemoteResults',
    'applyRemoteContent',
    'markSentResults',
    'setSyncMarkers',
    'setProjectCollaborators',
    'setProjectShareCode',
    'linkProjectToExistingSc',
    'syncSharedProject',
    'refreshCollaborators',
    'registerSelfCollaborator',
  ])('%s (sinkronisasi atau cache latar) tidak mencatat stempel', (name) => {
    const start = provider.indexOf(`  const ${name} = useCallback(`);
    if (start === -1) return; // aksi ini tidak dibungkus useCallback di berkas ini
    expect(bodyOf(name)).not.toMatch(/touched\(|touchProject\(/);
  });

  it('updateOpenProject di store/scenario.ts tidak menyentuh stempel (idempotensi sinkronisasi)', () => {
    const start = scenarioStore.indexOf('function updateOpenProject(');
    expect(start).toBeGreaterThan(-1);
    const rest = scenarioStore.slice(start);
    const end = rest.search(/\r?\n\}\r?\n/); // akhir fungsi (berkas bisa memakai CRLF)
    expect(end).toBeGreaterThan(0);
    const body = rest.slice(0, end);
    expect(body).not.toMatch(/lastActivityAt|touchProject/);
  });
});

describe('MainTabNavigator: titik buka project', () => {
  it('mengambil openProject dari store', () => {
    expect(nav).toMatch(/const \{ state, loading, saveError, openProject \} = useStore\(\);/);
  });

  it('changeFlow mencatat pembukaan editor, review, dan run', () => {
    const start = nav.indexOf('const changeFlow = ');
    const body = nav.slice(start, nav.indexOf('const openWorkspaceProject', start));
    // Phase 13 Draft Redesign: step review dihapus.
    expect(body).toMatch(/next\.step === 'editor' \|\| next\.step === 'run'/);
    expect(body).not.toMatch(/'review'/);
    expect(body).toMatch(/openProject\(next\.projectId\)/);
  });

  it('openWorkspaceProject mencatat pembukaan editor dan detail', () => {
    const start = nav.indexOf('const openWorkspaceProject');
    const body = nav.slice(start, nav.indexOf('const stackRef', start));
    expect(body.match(/openProject\(projectId\)/g)?.length).toBe(2);
  });
});

describe('urutan tabel mengikuti interaksi (alur store)', () => {
  const stateWith = (projects: Project[]): AppState => ({
    version: STATE_VERSION,
    activeProductId: 'brimo',
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects,
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  });
  const project = (id: string, stamp: string): Project => ({
    id,
    title: id,
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt: stamp,
    lastActivityAt: stamp,
  });

  it('buka project B lalu ubah project C: urutan menjadi C, B, A', () => {
    const t0 = Date.parse('2025-03-01T00:00:00.000Z');
    let state = stateWith([
      project('A', new Date(t0 + 3000).toISOString()),
      project('B', new Date(t0 + 2000).toISOString()),
      project('C', new Date(t0 + 1000).toISOString()),
    ]);
    expect(recentProjects(state, 'brimo').map((p) => p.id)).toEqual(['A', 'B', 'C']);
    state = touchProject(state, 'B', new Date(t0 + 60_000));
    expect(recentProjects(state, 'brimo').map((p) => p.id)).toEqual(['B', 'A', 'C']);
    state = touchProject(saveProjectDraft(state, 'C', []), 'C', new Date(t0 + 120_000));
    expect(recentProjects(state, 'brimo').map((p) => p.id)).toEqual(['C', 'B', 'A']);
  });
});
