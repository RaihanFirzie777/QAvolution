// Requirement 111.1 sampai 111.7: Detail project tanpa run menampilkan run pratinjau di memori.
// Phase 13 (Requirement 73): run pratinjau dipakai Kartu_Ringkasan_Run (RunSummaryCard) sebagai Run_Terbaru;
// RunCard lama dihapus. Phase 13 Part 2: daftar TC Detail diganti Recent Activity atau kartu Test Cases.
// Tes sumber (tanpa react-native-testing-library) ditambah tes fungsi murni previewRunFor dan runFooterAction.
// Validates: Requirements 111.1, 111.2, 111.3, 111.4, 111.5, 111.6, 111.7, 73.7
import * as fs from 'fs';
import * as path from 'path';
import { PREVIEW_RUN_PREFIX, previewRunFor } from '../../store/scenario';
import type { Project, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import { runFooterAction } from '../../utils/projectSummary';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const card = read('components/project/RunSummaryCard.tsx');
const detail = read('screens/ProjectDetailScreen.tsx');

const project = { id: 'P1', title: 'Judul', productId: 'x', status: 'Approved' } as unknown as Project;
const tcs = [2, 1, 3].map((order) => ({ id: `T${order}`, order })) as unknown as ScenarioTestCase[];
const tester = { personalNumber: '123', displayName: null };

describe('previewRunFor', () => {
  it('total sama dengan jumlah TC, semua result null saat draft kosong, id berawalan preview-', () => {
    const run = previewRunFor(project, tcs, [], tester, new Date('2025-01-01T00:00:00Z'));
    expect(run.total).toBe(3);
    expect(run.results.map((r) => r.scenarioTestCaseId)).toEqual(['T1', 'T2', 'T3']);
    expect(run.results.every((r) => r.result === null)).toBe(true);
    expect(run.id).toBe(`${PREVIEW_RUN_PREFIX}P1`);
    expect(run.id.startsWith('preview-')).toBe(true);
  });

  it('memakai hasil draft dan tidak mengubah input', () => {
    const results: RunTestCaseResult[] = [{ scenarioTestCaseId: 'T2', result: 'Pass', evidence: [] }];
    const before = JSON.stringify({ project, tcs, results });
    const run = previewRunFor(project, tcs, results, tester, new Date());
    expect(run.pass).toBe(1);
    expect(JSON.stringify({ project, tcs, results })).toBe(before);
  });
});

describe('ProjectDetailScreen (Requirement 111.1 sampai 111.7)', () => {
  it('membuat run pratinjau lewat previewRunFor di useMemo dan memakainya sebagai Run_Terbaru bila belum ada run', () => {
    expect(detail).toMatch(/previewRunFor\(/);
    expect(detail).toMatch(/useMemo\(\(\) => \{\s*if \(!project \|\| runs\.length > 0 \|\| testCases\.length === 0\)/);
    expect(detail).toContain('const latestRun: ProjectRun | null = runs[0] ?? previewRun;');
  });

  it('kartu ringkasan diberi isPreview hanya bila belum ada run', () => {
    const call = detail.match(/<RunSummaryCard\b[\s\S]*?\/>/)![0];
    expect(call).toMatch(/run=\{latestRun\}/);
    expect(call).toMatch(/isPreview=\{runs\.length === 0\}/);
  });

  it('tidak memanggil mutasi store untuk membuat pratinjau', () => {
    const memo = detail.slice(detail.indexOf('const previewRun'), detail.indexOf('const locked'));
    expect(memo).not.toMatch(/saveProjectDraft|markProjectCompleted|publishRun|retryPublish|setState|dispatch/);
  });

  it('tetap menampilkan ws.tc.none bila tidak ada TC dan tidak merender ProjectTestCaseDropdown', () => {
    expect(detail).toMatch(/t\('ws\.tc\.none'\)/);
    expect(detail).not.toMatch(/ProjectTestCaseDropdown/);
  });
});

describe('RunSummaryCard isPreview', () => {
  it('prop opsional default false', () => {
    expect(card).toMatch(/isPreview\?\s*:\s*boolean/);
    expect(card).toMatch(/isPreview = false/);
  });

  it('run pratinjau hanya membuka SC Page (tanpa kirim); send diblokir', () => {
    expect(runFooterAction({ isPreview: true, status: 'not_sent', scPageUrl: null, hasSession: true })).toBeNull();
    expect(runFooterAction({ isPreview: true, status: 'failed', scPageUrl: 'https://c/p', hasSession: true })).toBe(
      'openScPage',
    );
    expect(card).toMatch(/if \(!session \|\| isPreview\) return;/);
  });
});
