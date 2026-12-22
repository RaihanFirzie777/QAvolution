// Phase 11 task 8.1: keputusan tampilan sinkronisasi project bersama.
// Validates: Requirements 2.3, 3.2, 5.3
import * as fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../i18n/locales';
import type { RunTestCaseResult } from '../../types/scenario';
import {
  PAGE_DELETED_KEY,
  adoptStoredStatuses,
  autoUpdatedCount,
  conflictRows,
  excludedFromSend,
  formatSyncTime,
  isPageGone,
  shouldAnnounceUpdate,
  showSyncBar,
  splitSendableNos,
  syncBarView,
  syncErrorDetailKey,
  tcSyncMarkers,
  type SyncViewReason,
  type SyncViewStatus,
} from '../sharedSyncView';

const localIso = (h: number, m: number) => new Date(2025, 2, 4, h, m, 0).toISOString();

describe('showSyncBar', () => {
  it('hanya untuk project tertaut yang belum Completed', () => {
    expect(showSyncBar({ status: 'Approved', scShared: true })).toBe(true);
    expect(showSyncBar({ status: 'Draft', scShared: true })).toBe(true);
    expect(showSyncBar({ status: 'Completed', scShared: true })).toBe(false);
    expect(showSyncBar({ status: 'Approved' })).toBe(false);
    expect(showSyncBar({ status: 'Approved', scShared: false })).toBe(false);
    expect(showSyncBar(undefined)).toBe(false);
    expect(showSyncBar(null)).toBe(false);
  });
});

describe('formatSyncTime', () => {
  it('memformat jam lokal HH:mm dengan nol di depan', () => {
    expect(formatSyncTime(localIso(9, 5))).toBe('09:05');
    expect(formatSyncTime(localIso(23, 40))).toBe('23:40');
  });
  it('kosong atau tidak valid menghasilkan string kosong', () => {
    expect(formatSyncTime(null)).toBe('');
    expect(formatSyncTime('')).toBe('');
    expect(formatSyncTime('bukan tanggal')).toBe('');
  });
});

describe('syncBarView', () => {
  it('tersinkron: teks dengan jam, tone ok, tombol aktif', () => {
    const v = syncBarView({ status: 'synced', lastSyncedAt: localIso(14, 7) });
    expect(v).toEqual({
      textKey: 'sc.sync.synced',
      textParams: { time: '14:07' },
      tone: 'ok',
      checkDisabled: false,
    });
  });
  it('memeriksa: tombol nonaktif', () => {
    const v = syncBarView({ status: 'checking', lastSyncedAt: localIso(14, 7) });
    expect(v.textKey).toBe('sc.sync.checking');
    expect(v.checkDisabled).toBe(true);
  });
  it('ada perubahan: tone brand, tombol aktif', () => {
    const v = syncBarView({ status: 'changed', lastSyncedAt: null });
    expect(v).toMatchObject({ textKey: 'sc.sync.changed', tone: 'brand', checkDisabled: false });
  });
  it('gagal: tone danger dengan keterangan menurut alasan', () => {
    const cases: Array<[SyncViewReason, string]> = [
      ['pat', 'sc.sync.err.pat'],
      ['forbidden', 'sc.sync.err.forbidden'],
      ['network', 'sc.sync.err.network'],
      ['config', 'sc.sync.err.generic'],
      ['error', 'sc.sync.err.generic'],
    ];
    for (const [reason, key] of cases) {
      const v = syncBarView({ status: 'error', lastSyncedAt: null, reason });
      expect(v).toMatchObject({ textKey: 'sc.sync.failed', tone: 'danger', detailKey: key, checkDisabled: false });
    }
    expect(syncBarView({ status: 'error', lastSyncedAt: null }).detailKey).toBe('sc.sync.err.generic');
    expect(syncErrorDetailKey(null)).toBe('sc.sync.err.generic');
  });
  // Requirement 15.6: halaman SC terhapus tampil sebagai info netral, bukan galat merah, dan tombol cek nonaktif.
  it('notFound: info netral "Halaman SC sudah dihapus" tanpa keterangan galat', () => {
    const v = syncBarView({ status: 'error', lastSyncedAt: localIso(14, 7), reason: 'notFound' });
    expect(v).toEqual({ textKey: 'sc.sync.pageDeleted', tone: 'neutral', checkDisabled: true });
    expect(v.detailKey).toBeUndefined();
    expect(PAGE_DELETED_KEY).toBe('sc.sync.pageDeleted');
    expect(DICT.id[PAGE_DELETED_KEY]).toBe('Halaman SC sudah dihapus');
    expect(DICT.en[PAGE_DELETED_KEY]).toBeTruthy();
  });
  it('isPageGone hanya benar untuk notFound', () => {
    expect(isPageGone('notFound')).toBe(true);
    for (const r of ['config', 'pat', 'forbidden', 'network', 'error', 'skipped'] as SyncViewReason[]) {
      expect(isPageGone(r)).toBe(false);
    }
    expect(isPageGone(null)).toBe(false);
    expect(isPageGone(undefined)).toBe(false);
  });
  it('useSharedSync menghentikan penjadwal saat notFound dan tidak menaikkan jeda', () => {
    const hook = fs.readFileSync(path.resolve(__dirname, '..', '..', 'hooks', 'useSharedSync.ts'), 'utf8');
    expect(hook).toMatch(/if \(isPageGone\(out\.reason\)\) \{[\s\S]*?schedulerRef\.current\?\.stop\(\);[\s\S]*?return true;/);
  });
  it('idle: waktu tersimpan tampil sebagai tersinkron, tanpa waktu sebagai belum diperiksa', () => {
    expect(syncBarView({ status: 'idle', lastSyncedAt: localIso(8, 0) }).textKey).toBe('sc.sync.synced');
    expect(syncBarView({ status: 'idle', lastSyncedAt: null }).textKey).toBe('sc.sync.idle');
  });
  it('hanya status checking yang menonaktifkan tombol (properti)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<SyncViewStatus>('idle', 'checking', 'synced', 'changed', 'error'),
        fc.option(fc.constantFrom<SyncViewReason>('config', 'pat', 'forbidden', 'notFound', 'network', 'error', 'skipped')),
        (status, reason) => {
          const v = syncBarView({ status, lastSyncedAt: null, reason });
          const gone = status === 'error' && reason === 'notFound';
          expect(v.checkDisabled).toBe(status === 'checking' || gone);
          expect(v.detailKey !== undefined).toBe(status === 'error' && !gone);
        },
      ),
    );
  });
});

describe('penanda per TC', () => {
  const lists = { conflicts: ['a', 'b'], missing: ['b', 'c'], mismatched: ['d'] };
  it('menyusun penanda menurut daftar', () => {
    expect(tcSyncMarkers('a', lists)).toEqual(['conflict']);
    expect(tcSyncMarkers('b', lists)).toEqual(['conflict', 'missing']);
    expect(tcSyncMarkers('c', lists)).toEqual(['missing']);
    expect(tcSyncMarkers('d', lists)).toEqual(['mismatched']);
    expect(tcSyncMarkers('z', lists)).toEqual([]);
    expect(tcSyncMarkers('a', {})).toEqual([]);
  });
});

describe('pengecualian TC dari pengiriman (Requirement 2.3)', () => {
  const tcs = [{ id: 't1' }, { id: 't2' }, { id: 't3' }, { id: 't4' }];
  const project = { scSync: { missingTcIds: ['t2'], mismatchedTcIds: ['t4'], conflictTcIds: ['t3'] } };

  it('mengecualikan missing dan mismatched, bukan bentrok', () => {
    expect([...excludedFromSend(project)].sort()).toEqual(['t2', 't4']);
    expect(excludedFromSend(undefined).size).toBe(0);
    expect(excludedFromSend({}).size).toBe(0);
  });

  it('memisahkan nomor TC dan mempertahankan urutan', () => {
    const out = splitSendableNos(tcs, [1, 2, 3, 4], excludedFromSend(project));
    expect(out).toEqual({ sendable: [1, 3], excluded: [2, 4] });
    expect(splitSendableNos(tcs, [2], excludedFromSend(project))).toEqual({ sendable: [], excluded: [2] });
    expect(splitSendableNos(tcs, [4, 1], new Set())).toEqual({ sendable: [4, 1], excluded: [] });
  });

  it('sendable dan excluded membagi masukan tanpa sisa (properti)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 8 }), { maxLength: 8 }),
        fc.uniqueArray(fc.integer({ min: 0, max: 7 }), { maxLength: 8 }),
        (nos, excludedIdx) => {
          const list = Array.from({ length: 8 }, (_, i) => ({ id: `x${i}` }));
          const excluded = new Set(excludedIdx.map((i) => `x${i}`));
          const out = splitSendableNos(list, nos, excluded);
          expect([...out.sendable, ...out.excluded].sort()).toEqual([...nos].sort());
          expect(out.sendable.every((n) => !excluded.has(list[n - 1].id))).toBe(true);
          expect(out.excluded.every((n) => excluded.has(list[n - 1].id))).toBe(true);
        },
      ),
    );
  });
});

describe('snackbar pembaruan otomatis (Requirement 4.2)', () => {
  const ok = (applied: number, contentApplied: number) => ({ ok: true as const, applied, contentApplied });
  it('menghitung dari applied dan contentApplied', () => {
    expect(autoUpdatedCount(ok(2, 0))).toBe(2);
    expect(autoUpdatedCount(ok(0, 3))).toBe(3);
    expect(autoUpdatedCount(ok(1, 3))).toBe(3);
    expect(autoUpdatedCount(ok(0, 0))).toBe(0);
    expect(autoUpdatedCount({ ok: false })).toBe(0);
    expect(autoUpdatedCount(null)).toBe(0);
  });
  it('diumumkan sekali per objek hasil, dan tidak untuk hasil tanpa pembaruan', () => {
    const a = ok(1, 0);
    expect(shouldAnnounceUpdate(a, null)).toBe(true);
    expect(shouldAnnounceUpdate(a, a)).toBe(false);
    const b = ok(0, 0);
    expect(shouldAnnounceUpdate(b, a)).toBe(false);
    expect(shouldAnnounceUpdate({ ok: false }, null)).toBe(false);
    expect(shouldAnnounceUpdate(null, null)).toBe(false);
  });
});

describe('conflictRows', () => {
  const tcs = [
    { id: 'a', name: 'Satu' },
    { id: 'b', name: 'Dua' },
    { id: 'c', name: 'Tiga' },
  ];
  it('hanya TC bentrok, berurutan menurut daftar TC, dengan nilai halaman', () => {
    const rows = conflictRows(tcs, ['c', 'a'], (id) => (id === 'a' ? 'Pass' : null), { a: 'Fail', c: null });
    expect(rows).toEqual([
      { tcId: 'a', number: 1, name: 'Satu', local: 'Pass', remote: 'Fail', canResolve: true },
      { tcId: 'c', number: 3, name: 'Tiga', local: null, remote: null, canResolve: true },
    ]);
  });
  it('nilai halaman belum diketahui: aksi tidak dapat dipilih', () => {
    const [row] = conflictRows(tcs, ['b'], () => 'Pass', {});
    expect(row).toMatchObject({ tcId: 'b', remote: undefined, canResolve: false });
  });
  it('tcId bentrok yang sudah tidak ada di daftar TC diabaikan', () => {
    expect(conflictRows(tcs, ['zzz'], () => null, { zzz: 'Pass' })).toEqual([]);
  });
});

describe('adoptStoredStatuses', () => {
  const entry = (id: string, result: RunTestCaseResult['result']): RunTestCaseResult => ({
    scenarioTestCaseId: id,
    result,
    evidence: [],
  });
  it('menyalin status dari store yang berbeda, evidence draft tetap', () => {
    const withEvidence: RunTestCaseResult = {
      scenarioTestCaseId: 'a',
      result: 'Pass',
      evidence: [{ id: 'E1' } as RunTestCaseResult['evidence'][number]],
    };
    const draft = { a: withEvidence, b: entry('b', 'Fail') };
    const out = adoptStoredStatuses(draft, [entry('a', 'Blocked'), entry('b', 'Fail')], ['a', 'b']);
    expect(out.adopted).toEqual(['a']);
    expect(out.next.a).toEqual({ ...withEvidence, result: 'Blocked' });
    expect(out.next.b).toBe(draft.b);
    expect(draft.a.result).toBe('Pass');
  });
  it('TC tanpa entri di store dianggap NOT RUN, dan TC baru dibuat bila perlu', () => {
    const out = adoptStoredStatuses({ a: entry('a', 'Pass') }, [entry('c', 'Pass')], ['a', 'c']);
    expect(out.adopted.sort()).toEqual(['a', 'c']);
    expect(out.next.a.result).toBeNull();
    expect(out.next.c).toEqual(entry('c', 'Pass'));
  });
  it('tanpa draft di store: tidak ada perubahan', () => {
    const draft = { a: entry('a', 'Pass') };
    const out = adoptStoredStatuses(draft, undefined, ['a']);
    expect(out.adopted).toEqual([]);
    expect(out.next).toEqual(draft);
  });
  it('idempoten: menerapkan dua kali sama dengan sekali', () => {
    const stored = [entry('a', 'Fail')];
    const once = adoptStoredStatuses({ a: entry('a', 'Pass') }, stored, ['a']);
    const twice = adoptStoredStatuses(once.next, stored, ['a']);
    expect(twice.adopted).toEqual([]);
    expect(twice.next).toEqual(once.next);
  });
});
