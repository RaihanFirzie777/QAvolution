// Phase 11 task 7.1: penyambungan sinkronisasi project bersama.
// Validates: Requirements 3.3, 5.1, 5.2, 5.5, 5.6, 2.1
// StoreProvider dan hook tidak dirender di tes ini (tanpa react-native-testing-library): logika murninya diuji
// langsung, penyambungannya diperiksa lewat sumber.
import * as fs from 'fs';
import * as path from 'path';
import { jiraTestSetRowState, runJiraSyncUnlessShared, type JiraSyncResult } from '../scenarioJira';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('runJiraSyncUnlessShared (Continue testing, project tertaut)', () => {
  const done: JiraSyncResult = { status: 'done' };

  it('project tertaut: Jira tidak dipanggil dan hasilnya skipped', async () => {
    const run = jest.fn(async () => done);
    await expect(runJiraSyncUnlessShared({ scShared: true }, run)).resolves.toEqual({ status: 'skipped' });
    expect(run).not.toHaveBeenCalled();
  });

  it('project biasa atau tidak ditemukan: sinkronisasi berjalan seperti semula', async () => {
    for (const p of [{ scShared: false }, {}, undefined, null]) {
      const run = jest.fn(async () => done);
      await expect(runJiraSyncUnlessShared(p, run)).resolves.toBe(done);
      expect(run).toHaveBeenCalledTimes(1);
    }
  });

  it('tombol "Buat Test Set dan Test" tidak tampil untuk project tertaut', () => {
    const base = { jiraEpicKey: 'SQABRIMO26-1' };
    expect(jiraTestSetRowState(base, []).showCreateButton).toBe(true);
    expect(jiraTestSetRowState({ ...base, scShared: true }, []).showCreateButton).toBe(false);
  });
});

describe('penyambungan', () => {
  const provider = read('store/StoreProvider.tsx');
  const hook = read('hooks/useSharedSync.ts');
  const run = read('screens/scenario/ScenarioRunScreen.tsx');

  it('StoreProvider: Continue testing lewat penjaga, pengiriman memperbarui Base_Hasil, aksi syncSharedProject', () => {
    expect(provider).toMatch(/runJiraSyncUnlessShared\(/);
    expect(provider).toMatch(/writtenResultsOf\(args\.results, sentTestCases, out\)/);
    // Phase 13 task 115.3: tertaut dan Pembuat memperbarui Base_Hasil lewat recordSentToPage (scenario.ts).
    expect(provider).toMatch(/recordSentToPageCommand\(stateRef\.current, args\.projectId, written\)/);
    expect(provider).toMatch(/syncSharedProjectCore\(projectId,/);
  });

  // Phase 13 (Requirement 79.1): tombol Buat Test Set pindah ke Detail Project.
  it('ScenarioRunScreen tidak lagi memanggil syncJiraTestsForProjectNow', () => {
    expect(run).not.toMatch(/syncJiraTestsForProjectNow/);
  });

  it('Phase 13: Detail Project memanggil syncJiraTestsForProjectNow dari tombol Buat Test Set (Requirement 76.8)', () => {
    const detail = read('screens/ProjectDetailScreen.tsx');
    expect(detail).toMatch(/const out = await syncJiraTestsForProjectNow\(projectId, session\);/);
    expect(detail).toMatch(/if \(jiraSyncingRef\.current \|\| !session\) return;/);
    // Phase 13 Part 2 (Requirement 83.3): tombol pindah ke sheet Test Set (JiraTestSetSheet).
    expect(detail).toMatch(/<JiraTestSetSheet[\s\S]*?onCreate=\{\(\) => void createJiraTests\(\)\}[\s\S]*?\/>/);
    expect(detail).toContain('createDisabled={session === null}');
  });

  it('hook: penjadwal, AppState aktif, tanpa setInterval, dibersihkan saat unmount', () => {
    expect(hook).toMatch(/createSyncScheduler\(/);
    expect(hook).toMatch(/AppState\.addEventListener\('change'/);
    expect(hook).toMatch(/next === 'active'/);
    expect(hook).toMatch(/subscription\.remove\(\)/);
    expect(hook).toMatch(/scheduler\.stop\(\)/);
    expect(hook).not.toMatch(/setInterval/);
    expect(hook).toMatch(/syncRole\(project\) !== null/);
  });
});
