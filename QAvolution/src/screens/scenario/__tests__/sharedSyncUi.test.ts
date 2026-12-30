// Phase 11 task 8.1: UI sinkronisasi project bersama di layar testing dan Detail project.
// Tes berbasis sumber dan i18n.
// Validates: Requirements 2.3, 3.2, 5.3
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (...parts: string[]): string => fs.readFileSync(path.join(SRC, ...parts), 'utf8');

const runScreen = read('screens', 'scenario', 'ScenarioRunScreen.tsx');
const detailScreen = read('screens', 'ProjectDetailScreen.tsx');
const bar = read('components', 'SharedSyncBar.tsx');
const sheet = read('components', 'SyncConflictSheet.tsx');

describe('layar testing (ScenarioRunScreen)', () => {
  it('memanggil useSharedSync dengan session layar dan memasang bar hanya untuk project tertaut', () => {
    expect(runScreen).toMatch(/useSharedSync\(projectId, session\)/);
    expect(runScreen).toMatch(/const syncLinked = showSyncBar\(project\)/);
    expect(runScreen).toMatch(/\{syncLinked \? \(\s*<SharedSyncBar/);
  });

  it('daftar TC yang dikirim mengecualikan missing dan mismatched, termasuk Send dan Update and Send All', () => {
    const handle = runScreen.slice(runScreen.indexOf('function handleSend('));
    const split = handle.indexOf('splitSendableNos(testCases, testCaseNos, excludedFromSend(project))');
    const send = handle.indexOf('checkPatThenSend(split.sendable, all)');
    expect(split).toBeGreaterThan(0);
    expect(send).toBeGreaterThan(split);
    // Semua jalur kirim (per TC, semua, dan dari pop-up keluar) lewat handleSend.
    expect(runScreen).not.toMatch(/return checkPatThenSend\(testCaseNos/);
    expect(runScreen.match(/checkPatThenSend\(/g)).toHaveLength(2); // deklarasi + satu pemanggilan dari handleSend
    expect(runScreen).toMatch(/handleSend\(\[index \+ 1\], false\)/);
    expect(runScreen).toMatch(/sendDisabled=\{sendBlocked \|\| !canSend \|\| excludedIds\.has\(tc\.id\)\}/);
  });

  it('memberi keterangan bila ada TC yang dikecualikan dan penanda per TC', () => {
    expect(runScreen).toMatch(/excludedCount > 0/);
    expect(runScreen).toMatch(/t\('sc\.sync\.excluded', \{ n: excludedCount \}\)/);
    expect(runScreen).toMatch(/t\('sc\.sync\.noneSendable'\)/);
    expect(runScreen).toMatch(/syncMarkers=\{tcSyncMarkers\(tc\.id, sync\)\}/);
  });

  it('menyamakan draft layar dengan hasil yang diterapkan sinkronisasi ke store', () => {
    expect(runScreen).toMatch(/adoptStoredStatuses\(/);
    expect(runScreen).toMatch(/onResultsChange\(next\)/);
  });
});

describe('Detail project (ProjectDetailScreen)', () => {
  it('memanggil useSharedSync dengan session layar dan memasang bar hanya untuk project tertaut', () => {
    expect(detailScreen).toMatch(/useSharedSync\(projectId, session\)/);
    expect(detailScreen).toMatch(/\{showSyncBar\(project\) \? \(\s*<SharedSyncBar/);
  });

  it('penanda per TC tampil di layar testing (Phase 13 Part 2: daftar TC Detail diganti Recent Activity)', () => {
    expect(detailScreen).not.toMatch(/syncMarkersOf|tcSyncMarkers|RunTcList/);
    expect(runScreen.match(/syncMarkers=\{tcSyncMarkers\(tc\.id, sync\)\}/g)).toHaveLength(1);
    expect(read('components', 'RunTestCaseDropdown.tsx')).toMatch(/<TcSyncTags\b/);
  });

  it('aksi Bagikan dari task 10.1 ada di Detail (Phase 13: useShareProject dan Sheet_Aksi_Proyek), tidak di testing', () => {
    expect(detailScreen).toMatch(/useShareProject\(\{/);
    expect(detailScreen).toMatch(/<ProjectActionsSheet\s/);
    expect(runScreen).not.toMatch(/ShareProjectButton/);
  });
});

describe('SharedSyncBar dan SyncConflictSheet', () => {
  it('bar tanpa tombol Cek sinkronisasi: tanpa sc.sync.check, checkNow, checkDisabled; status dan aksi bentrok tetap', () => {
    expect(bar).not.toMatch(/sc\.sync\.check'/);
    expect(bar).not.toMatch(/checkNow/);
    expect(bar).not.toMatch(/checkDisabled/);
    expect(bar).toMatch(/syncBarView\(/);
    expect(bar).toMatch(/accessibilityLiveRegion="polite"/);
    expect(bar).toMatch(/sc\.sync\.conflictBanner/);
    expect(bar).toMatch(/sc\.sync\.conflictAction/);
  });

  it('snackbar pembaruan otomatis sekali per hasil pembacaan', () => {
    expect(bar).toMatch(/shouldAnnounceUpdate\(outcome, announcedRef\.current\)/);
    expect(bar).toMatch(/announcedRef\.current = outcome/);
    expect(bar).toMatch(/snackbar\.show\(t\('sc\.sync\.updated', \{ n: autoUpdatedCount\(outcome\) \}\)\)/);
    // Pengumuman hanya bergantung pada hasil pembacaan, bukan pada tiap render.
    expect(bar).toMatch(/\}, \[sync\.lastOutcome, snackbar, t\]\)/);
  });

  it('banner bentrok membuka sheet, dan pilihan memanggil resolveSyncConflict dengan nilai halaman', () => {
    expect(bar).toMatch(/sc\.sync\.conflictBanner/);
    expect(bar).toMatch(/setSheetOpen\(true\)/);
    expect(bar).toMatch(/resolveSyncConflict\(projectId, row\.tcId, choice, row\.remote\)/);
    expect(sheet).toMatch(/onResolve\(row, 'remote'\)/);
    expect(sheet).toMatch(/onResolve\(row, 'local'\)/);
    expect(sheet).toMatch(/sc\.sync\.useRemote/);
    expect(sheet).toMatch(/sc\.sync\.keepMine/);
  });
});

describe('kunci locale sinkronisasi', () => {
  const keysOf = (lang: 'id' | 'en') => Object.keys(DICT[lang]).filter((k) => k.startsWith('sc.sync.')).sort();

  it('id dan en memiliki kunci yang identik', () => {
    expect(keysOf('id')).toEqual(keysOf('en'));
    expect(keysOf('id').length).toBeGreaterThan(20);
  });

  it('semua kunci sc.sync yang dipakai kode ada di id dan en', () => {
    const used = new Set<string>();
    for (const file of [runScreen, detailScreen, bar, sheet, read('utils', 'sharedSyncView.ts'), read('components', 'TcSyncTags.tsx')]) {
      for (const m of file.matchAll(/'(sc\.sync\.[A-Za-z.]+)'/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(0);
    for (const key of used) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
  });

  it('teks id sesuai spesifikasi', () => {
    expect(DICT.id['sc.sync.synced']).toBe('Tersinkron {time}');
    expect(DICT.id['sc.sync.checking']).toBe('Memeriksa...');
    expect(DICT.id['sc.sync.changed']).toBe('Ada perubahan');
    expect(DICT.id['sc.sync.failed']).toBe('Gagal');
    expect(DICT.id['sc.sync.check']).toBeUndefined();
    expect(DICT.en['sc.sync.check']).toBeUndefined();
    expect(DICT.id['sc.sync.tag.conflict']).toBe('Bentrok');
    expect(DICT.id['sc.sync.tag.missing']).toBe('Tidak ada di halaman');
    expect(DICT.id['sc.sync.tag.mismatched']).toBe('Berbeda dari halaman');
    expect(DICT.id['sc.sync.useRemote']).toBe('Pakai Confluence');
    expect(DICT.id['sc.sync.keepMine']).toBe('Kirim punya saya');
    expect(DICT.id['sc.sync.updated']).toBe('{n} TC diperbarui dari Confluence');
  });
});
