// Phase 11 Part 2 task 22.2 (Requirement 14.1 sampai 14.6): keputusan tampilan murni Doc Trasher.
// **Validates: Requirements 14.1, 14.2, 14.3, 14.4, 14.5, 14.6**
import * as fc from 'fast-check';

import {
  CONFIRM_WORD,
  allSelected,
  canSearch,
  canStartDelete,
  epicState,
  isAuthFailure,
  isDeleteConfirmed,
  mapLimit,
  mergeSummaries,
  planTotals,
  progressPercent,
  remainingSetKeys,
  resultView,
  selectAllKeys,
  toggleSelected,
  type TestSetRow,
} from '../docTrasherView';
import { JIRA_EPIC_LINK_MESSAGES } from '../jiraEpicLink';
import type { CleanupSetResult, CleanupSummary } from '../testSetCleanup';

const LINK = 'https://jira.bri.co.id/browse/SQABRIMO26-8976';

function set(key: string, over: Partial<CleanupSetResult> = {}): CleanupSetResult {
  return { key, total: 0, deleted: 0, notFound: 0, failed: 0, setDeleted: 'skipped', failures: [], ...over };
}

function summary(sets: CleanupSetResult[], over: Partial<CleanupSummary> = {}): CleanupSummary {
  const sum = (pick: (s: CleanupSetResult) => number) => sets.reduce((n, s) => n + pick(s), 0);
  return {
    mode: 'testsOnly',
    sets,
    total: sum((s) => s.total),
    deleted: sum((s) => s.deleted),
    notFound: sum((s) => s.notFound),
    failed: sum((s) => s.failed),
    setsDeleted: sets.filter((s) => s.setDeleted === true).length,
    startedAt: 1,
    finishedAt: 2,
    ...over,
  };
}

const rows: TestSetRow[] = [
  { key: 'BRIMO26-1', summary: 'A', count: 10 },
  { key: 'BRIMO26-2', summary: 'B', count: 5 },
  { key: 'BRIMO26-3', summary: 'C', count: null },
];

describe('epicState', () => {
  it('link valid memberi key', () => {
    expect(epicState(LINK)).toEqual({ ok: true, key: 'SQABRIMO26-8976', message: null });
  });
  it('kosong tidak valid tetapi belum menampilkan galat', () => {
    expect(epicState('  ')).toEqual({ ok: false, key: null, message: null });
  });
  it('link salah memberi pesan dari parseJiraEpicLink', () => {
    expect(epicState('http://jira.bri.co.id/browse/X-1')).toEqual({
      ok: false,
      key: null,
      message: JIRA_EPIC_LINK_MESSAGES.notHttps,
    });
  });
});

describe('canSearch', () => {
  it('aktif hanya bila PAT ada, link valid, dan tidak sibuk', () => {
    expect(canSearch({ patSaved: true, epicOk: true, busy: false })).toBe(true);
    expect(canSearch({ patSaved: false, epicOk: true, busy: false })).toBe(false);
    expect(canSearch({ patSaved: null, epicOk: true, busy: false })).toBe(false);
    expect(canSearch({ patSaved: true, epicOk: false, busy: false })).toBe(false);
    expect(canSearch({ patSaved: true, epicOk: true, busy: true })).toBe(false);
  });
});

describe('isDeleteConfirmed', () => {
  it('cocok untuk HAPUS tanpa beda huruf besar kecil dan spasi tepi', () => {
    expect(isDeleteConfirmed('HAPUS')).toBe(true);
    expect(isDeleteConfirmed('  hapus ')).toBe(true);
    expect(isDeleteConfirmed('Hapus')).toBe(true);
  });
  it('menolak kosong, sebagian, dan tambahan', () => {
    for (const bad of ['', 'HAPU', 'HAPUSS', 'HAP US', 'delete']) expect(isDeleteConfirmed(bad)).toBe(false);
  });
  it('properti: hanya teks yang setelah trim dan huruf besar sama dengan HAPUS yang cocok', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 12 }), (s) => {
        expect(isDeleteConfirmed(s)).toBe(s.trim().toUpperCase() === CONFIRM_WORD);
      }),
    );
  });
});

describe('pilihan dan total', () => {
  it('toggleSelected menambah dan menghapus, selectAll dan allSelected konsisten', () => {
    expect(toggleSelected([], 'A')).toEqual(['A']);
    expect(toggleSelected(['A', 'B'], 'A')).toEqual(['B']);
    expect(allSelected(rows, selectAllKeys(rows))).toBe(true);
    expect(allSelected(rows, ['BRIMO26-1'])).toBe(false);
    expect(allSelected([], [])).toBe(false);
  });

  it('planTotals: Test dari yang terpilih, Test Set hanya pada mode testsAndSet, jumlah tak diketahui dihitung', () => {
    const sel = ['BRIMO26-1', 'BRIMO26-3'];
    expect(planTotals(rows, sel, 'testsOnly')).toEqual({ tests: 10, testSets: 0, unknown: 1, selected: 2 });
    expect(planTotals(rows, sel, 'testsAndSet')).toEqual({ tests: 10, testSets: 2, unknown: 1, selected: 2 });
    expect(planTotals(rows, [], 'testsAndSet')).toEqual({ tests: 0, testSets: 0, unknown: 0, selected: 0 });
  });

  it('canStartDelete: butuh fase form, pilihan, dan jumlah sudah selesai dihitung', () => {
    expect(canStartDelete({ phase: 'form', rows, selected: ['BRIMO26-1'] })).toBe(true);
    expect(canStartDelete({ phase: 'form', rows, selected: [] })).toBe(false);
    expect(canStartDelete({ phase: 'running', rows, selected: ['BRIMO26-1'] })).toBe(false);
    expect(canStartDelete({ phase: 'form', rows: null, selected: ['BRIMO26-1'] })).toBe(false);
    const counting = [{ key: 'X-1', summary: '', count: undefined }];
    expect(canStartDelete({ phase: 'form', rows: counting, selected: ['X-1'] })).toBe(false);
  });
});

describe('progressPercent', () => {
  it('membulatkan dan membatasi 0 sampai 100', () => {
    expect(progressPercent(0, 0)).toBe(0);
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(5, 4)).toBe(100);
    expect(progressPercent(-1, 4)).toBe(0);
  });
});

describe('isAuthFailure', () => {
  it('401, 403, dan sso_rejected adalah galat izin', () => {
    expect(isAuthFailure({ kind: 'http', status: 401, duplicateTitle: false })).toBe(true);
    expect(isAuthFailure({ kind: 'http', status: 403, duplicateTitle: false })).toBe(true);
    expect(isAuthFailure({ kind: 'sso_rejected' })).toBe(true);
    expect(isAuthFailure({ kind: 'http', status: 500, duplicateTitle: false })).toBe(false);
    expect(isAuthFailure({ kind: 'network' })).toBe(false);
  });
});

describe('remainingSetKeys dan resultView', () => {
  it('testsOnly: sisa hanya Test Set dengan gagal atau berhenti', () => {
    const s = summary([
      set('A', { total: 2, deleted: 2 }),
      set('B', { total: 2, deleted: 1, failed: 1, failures: [{ key: 'T-1', message: 'x' }] }),
      set('C', { stopped: 'cancelled' }),
    ]);
    expect(remainingSetKeys(s)).toEqual(['B', 'C']);
    const v = resultView(s);
    expect(v.canRetry).toBe(true);
    expect(v.allDone).toBe(false);
    expect(v.setsSkipped).toBe(0);
    expect(v.failures).toEqual([{ key: 'T-1', message: 'x', setKey: 'B' }]);
  });

  it('testsAndSet: Test Set yang tidak terhapus masih punya sisa dan dihitung dilewati', () => {
    const s = summary(
      [
        set('A', { total: 1, deleted: 1, setDeleted: true }),
        set('B', { total: 1, deleted: 1, setDeleted: false, reason: 'ditolak' }),
        set('C', { total: 2, failed: 2, setDeleted: 'skipped', reason: '2 Test gagal dihapus, Test Set dilewati' }),
      ],
      { mode: 'testsAndSet' },
    );
    const v = resultView(s);
    expect(v.remaining).toEqual(['B', 'C']);
    expect(v.setsSkipped).toBe(2);
    expect(v.setsDeleted).toBe(1);
    expect(v.setReasons.map((r) => r.key)).toEqual(['B', 'C']);
  });

  it('semua selesai: tanpa sisa, tanpa tombol ulang, allDone true', () => {
    const v = resultView(summary([set('A', { total: 1, deleted: 1, setDeleted: true })], { mode: 'testsAndSet' }));
    expect(v).toMatchObject({ canRetry: false, allDone: true, stopped: null, remaining: [] });
  });

  it('berhenti karena izin: stopped auth, allDone false', () => {
    const v = resultView(summary([set('A', { failed: 1, stopped: 'auth' })], { stopped: 'auth' }));
    expect(v.stopped).toBe('auth');
    expect(v.allDone).toBe(false);
  });
});

describe('mergeSummaries', () => {
  it('menjumlahkan berhasil dan sudah tidak ada, sisa gagal dari pengulangan terbaru', () => {
    const prev = summary(
      [
        set('A', { total: 3, deleted: 3, setDeleted: true }),
        set('B', { total: 4, deleted: 2, failed: 2, setDeleted: 'skipped', failures: [{ key: 'T-1', message: 'x' }, { key: 'T-2', message: 'y' }] }),
      ],
      { mode: 'testsAndSet', stopped: 'auth', message: 'ditolak' },
    );
    const next = summary([set('B', { total: 2, deleted: 1, failed: 1, setDeleted: 'skipped', failures: [{ key: 'T-2', message: 'y' }] })], {
      mode: 'testsAndSet',
      startedAt: 5,
      finishedAt: 9,
    });
    const m = mergeSummaries(prev, next);
    expect(m.sets.map((s) => [s.key, s.deleted, s.failed])).toEqual([
      ['A', 3, 0],
      ['B', 3, 1],
    ]);
    expect(m.deleted).toBe(6);
    expect(m.failed).toBe(1);
    expect(m.total).toBe(7);
    expect(m.setsDeleted).toBe(1);
    expect(m.stopped).toBeUndefined();
    expect(m.startedAt).toBe(1);
    expect(m.finishedAt).toBe(9);
    expect(remainingSetKeys(m)).toEqual(['B']);
  });

  it('pengulangan yang menghapus Test Set menghilangkan sisa', () => {
    const prev = summary([set('B', { total: 1, deleted: 1, setDeleted: false, reason: 'x' })], { mode: 'testsAndSet' });
    const next = summary([set('B', { setDeleted: true })], { mode: 'testsAndSet' });
    const m = mergeSummaries(prev, next);
    expect(remainingSetKeys(m)).toEqual([]);
    expect(m.setsDeleted).toBe(1);
  });
});

describe('mapLimit', () => {
  it('menjaga urutan hasil dan tidak melebihi batas konkurensi', async () => {
    let active = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 1));
      active -= 1;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(peak).toBeLessThanOrEqual(3);
  });

  it('daftar kosong menghasilkan daftar kosong', async () => {
    expect(await mapLimit([], 3, async () => 1)).toEqual([]);
  });
});
