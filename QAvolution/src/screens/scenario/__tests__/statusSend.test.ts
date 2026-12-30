// Phase 11 task 15.1: kirim perubahan status dan tanpa penguncian. Tes berbasis sumber.
// Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (...parts: string[]): string => fs.readFileSync(path.join(SRC, ...parts), 'utf8');

const run = read('screens', 'scenario', 'ScenarioRunScreen.tsx');
const dropdown = read('components', 'RunTestCaseDropdown.tsx');
const provider = read('store', 'StoreProvider.tsx');
const publish = read('services', 'confluencePublish.ts');

describe('tombol kirim per TC', () => {
  it('memakai needsSend dengan status terkirim terakhir, bukan hanya evidence belum terkirim', () => {
    expect(run).toMatch(/import \{[^}]*needsSend[^}]*\} from '\.\.\/\.\.\/utils\/needsSend'/);
    expect(run).toMatch(/const canSend = needsSend\(\{/);
    expect(run).toMatch(/lastSentResult: lastSentResultOf\(project, tc\.id\)/);
    expect(run).toMatch(/completed: project\.status === 'Completed'/);
    expect(run).toMatch(/sendDisabled=\{sendBlocked \|\| !canSend \|\| excludedIds\.has\(tc\.id\)\}/);
    expect(run).not.toMatch(/hasUnsent\b/);
  });

  it('pengiriman satu TC tetap lewat handleSend (TC dikecualikan tetap tersaring)', () => {
    expect(run).toMatch(/handleSend\(\[index \+ 1\], false\)/);
    expect(run).toMatch(/splitSendableNos\(testCases, testCaseNos, excludedFromSend\(project\)\)/);
  });
});

describe('pengiriman hanya-status', () => {
  it('StoreProvider meneruskan sentEvidenceIds ke layanan dan mencatat status terkirim', () => {
    expect(provider).toMatch(/sentEvidenceIds: project\.sentEvidenceIds \?\? \[\]/);
    // Phase 13 task 115.3: satu pintu recordSentToPage (tertaut: Base_Hasil; Pembuat: keduanya; lainnya: sentResults).
    expect(provider).toMatch(/recordSentToPageCommand\(stateRef\.current, args\.projectId, written\)/);
  });

  it('layanan membuang evidence yang sudah terkirim dari rencana unggah', () => {
    expect(publish).toMatch(/\.filter\(\s*\(p\) => !alreadySent\.has\(p\.evidenceId\)/);
  });

  it('layar melaporkan TC hanya-status sebagai sukses, bukan galat "belum ada evidence"', () => {
    expect(run).toMatch(/splitStatusOnlyItems\(/);
    expect(run).toMatch(/t\('sc\.send\.statusSent'\)/);
    expect(run).toMatch(/sendAllMessages\(reported\.items, out\.pageError\)/);
    expect(DICT.id['sc.send.statusSent']).toBeTruthy();
    expect(DICT.en['sc.send.statusSent']).toBeTruthy();
  });
});

describe('Update and Send All', () => {
  it('hanya mengirim TC yang berubah (termasuk yang hanya berubah status) lewat sendAllTargets dan handleSend', () => {
    expect(run).toMatch(/import \{[^}]*sendAllTargets[^}]*\} from '\.\.\/\.\.\/utils\/needsSend'/);
    expect(run).toMatch(/function confirmSendAll\(\)\s*\{\s*const nos = sendAllConfirmNos \?\? \[\];\s*setSendAllConfirmNos\(null\);\s*void handleSend\(nos, true\);\s*\}/);
  });

  it('tidak lagi memetakan semua testCases untuk Send All', () => {
    expect(run).not.toMatch(/testCases\.map\(\(_, i\) => i \+ 1\)\s*,\s*true/);
    const fn = run.slice(run.indexOf('function currentSendAllNos()'), run.indexOf('function openSendAllConfirm()'));
    expect(fn).toMatch(/sendAllTargets\(\{/);
    expect(fn).toMatch(/excludedIds: excludedFromSend\(project\)/);
    expect(fn).toMatch(/sentIds: new Set\(project\?\.sentEvidenceIds \?\? \[\]\)/);
  });

  it('tanpa TC berubah: snackbar "Tidak ada perubahan" tanpa dialog dan tanpa sendTcEvidence', () => {
    const open = run.slice(run.indexOf('function openSendAllConfirm()'), run.indexOf('function confirmSendAll()'));
    expect(open).toMatch(/nos\.length === 0/);
    expect(open).toMatch(/snackbar\.show\(t\('sc\.send\.noChanges'\)\)/);
    expect(open).not.toMatch(/sendTcEvidence|handleSend/);
    expect(DICT.id['sc.send.noChanges']).toBe('Tidak ada perubahan untuk dikirim');
    expect(DICT.en['sc.send.noChanges']).toBe('No changes to send');
  });

  it('ringkasan hanya memuat TC yang dikirim: layanan menerima nomor TC terpilih', () => {
    expect(run).toMatch(/\{ projectId, results: runResults, folderUrl: prepared\.folderUrl, testCaseNos, logActivity: !savedNow \}/);
    expect(run).toMatch(/sendAllMessages\(reported\.items, out\.pageError\)/);
  });

  it('tombol Update and Send All tidak bergantung pada evidence belum terkirim', () => {
    const btn = run.match(/<Button\s+label=\{t\('sc\.send\.all'\)\}[\s\S]*?\/>/);
    expect(btn).not.toBeNull();
    expect(btn![0]).not.toMatch(/sentIds|hasUnsent|canSend/);
    expect(btn![0]).toMatch(/disabled=\{sendBlocked\}/);
  });
});

describe('tanpa penguncian status atau penambahan evidence (Requirement 9.1)', () => {
  it('chip status tidak bergantung pada TC terkirim dan tidak nonaktif', () => {
    const chip = dropdown.match(/<ResultChip\s+key=\{opt\}[\s\S]*?\/>/);
    expect(chip).not.toBeNull();
    expect(chip![0]).not.toMatch(/disabled|sentEvidenceIds|locked/i);
    expect(chip![0]).toMatch(/onPress=\{\(\) => onSetResult\(result === opt \? null : opt\)\}/);
  });

  it('tombol Tambah evidence dan tombol sumber media tidak mempertimbangkan evidence terkirim', () => {
    const add = dropdown.match(/label="Tambah evidence"[\s\S]*?\/>/);
    expect(add).not.toBeNull();
    expect(add![0]).not.toMatch(/disabled|sentEvidenceIds/);
    // Satu-satunya pemakaian sentEvidenceIds di dropdown adalah menyembunyikan Remove (task 16.1 yang mengubahnya).
    expect(dropdown.match(/sentEvidenceIds\.has\(/g)).toHaveLength(1);
  });

  it('addEvidence dan onSetResult di layar tidak menolak TC yang sudah terkirim', () => {
    const add = run.slice(run.indexOf('async function addEvidence('), run.indexOf('async function removeEvidence('));
    expect(add).not.toMatch(/sentIds|sentEvidenceIds/);
    // Phase 13 Part 2 (Requirement 85.9, 86.2): status lewat setResult yang menstempel aktivitas; hanya Mode_Baca
    // yang menolak, bukan status kirim.
    expect(run).toMatch(/onSetResult=\{\(value: RunResult \| null\) => setResult\(tc\.id, value\)\}/);
    const start = run.indexOf('function commitEntry(');
    const commit = (run.slice(start).match(/^[\s\S]*?\r?\n {2}\}\r?\n/) ?? [''])[0];
    expect(commit).toContain('onResultsChange(next);');
    expect(commit).not.toMatch(/sentIds|sentEvidenceIds|status/);
    const setResult = run.slice(run.indexOf('function setResult('), run.indexOf('function setMessage('));
    expect(setResult).toMatch(/if \(readOnlyRef\.current\) return;\s*commitEntry\(tcId, stamp\(\{ \.\.\.entryFor\(tcId\), result: value \}\)\);/);
    expect(setResult).not.toMatch(/sentIds|sentEvidenceIds/);
  });

  it('project Completed tidak punya tombol Done dan needsSend memberi false', () => {
    expect(run).toMatch(/canShowRunDoneButton\(project\.status\)/);
  });
});
