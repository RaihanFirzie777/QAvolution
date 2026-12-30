// Phase 11 task 16.1: hapus evidence terkirim dari layar run. Tes berbasis sumber.
// Validates: Requirements 10.1, 10.2, 10.4, 10.5, 10.7
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const run = read('screens/scenario/ScenarioRunScreen.tsx');
const dropdown = read('components/RunTestCaseDropdown.tsx');
const provider = read('store/StoreProvider.tsx');

// Isi fungsi removeEvidence dan deleteSentEvidence di layar.
const block = run.slice(run.indexOf('async function removeLocalEvidence'), run.indexOf('/** Teks hasil satu TC.'));

const KEYS = ['title', 'message', 'confirm', 'cancel', 'deleting', 'failed', 'unexpected'].map((k) => `sc.evdel.${k}`);

describe('ScenarioRunScreen: hapus evidence terkirim', () => {
  it('tombol hapus hanya terkunci untuk evidence yang tidak boleh dihapus dari halaman SC', () => {
    expect(run).toMatch(/lockedSentEvidenceIds\(project\)/);
    expect(run).toMatch(/sentEvidenceIds=\{lockedIds\}/);
    expect(run).not.toMatch(/sentEvidenceIds=\{sentIds\}/);
    // needsSend tetap memakai semua id terkirim.
    expect(run).toMatch(/sentIds,\s*\n\s*lastSentResult/);
    // Phase 13 Part 2 (Requirement 86.2): Mode_Baca juga tanpa tombol hapus.
    expect(dropdown).toMatch(/readOnly \|\| sentEvidenceIds\.has\(item\.id\) \|\| removeDisabled\s*\?\s*undefined/);
  });

  it('evidence belum terkirim dihapus lokal tanpa jaringan dan tanpa dialog', () => {
    const removeFn = block.slice(block.indexOf('async function removeEvidence'), block.indexOf('async function deleteSentEvidence'));
    expect(removeFn).toMatch(/if \(!isDeletableSentEvidence\(project, evidenceId\)\) \{\s*await removeLocalEvidence\(tcId, evidenceId\);\s*return;/);
  });

  it('konfirmasi lewat useConfirmDialog (tone danger), bukan Alert.alert', () => {
    expect(run).toMatch(/useConfirmDialog\(\)/);
    expect(run).toMatch(/\{confirmDialogView\}/);
    expect(block).toMatch(/confirmDialog\(\{/);
    expect(block).toMatch(/tone: 'danger'/);
    expect(block).toMatch(/title: t\('sc\.evdel\.title'\)/);
    expect(block).toMatch(/message: t\('sc\.evdel\.message'\)/);
    expect(block).toMatch(/confirmLabel: t\('sc\.evdel\.confirm'\)/);
    expect(block).toMatch(/cancelLabel: t\('sc\.evdel\.cancel'\)/);
    expect(block).not.toMatch(/Alert\.alert/);
  });

  it('memanggil aksi store deleteScEvidence dan menghapus lokal hanya setelah ok', () => {
    const del = block.slice(block.indexOf('async function deleteSentEvidence'));
    expect(del).toMatch(/deleteScEvidence\(projectId, \{ tcId, evidenceIds: \[evidenceId\] \}, session\)/);
    const failIdx = del.indexOf('if (!out.ok)');
    const localIdx = del.indexOf('await removeLocalEvidence(tcId, evidenceId)');
    expect(failIdx).toBeGreaterThan(-1);
    expect(localIdx).toBeGreaterThan(failIdx);
    // Cabang gagal kembali sebelum penghapusan lokal.
    expect(del.slice(failIdx, localIdx)).toMatch(/return;/);
    // Hanya ada satu pemanggilan penghapusan lokal di jalur sukses.
    expect(del.match(/removeLocalEvidence\(/g)).toHaveLength(1);
  });

  it('gagal mempertahankan evidence dan menampilkan galat (snackbar dan Notice)', () => {
    const del = block.slice(block.indexOf('async function deleteSentEvidence'));
    expect(del).toMatch(/const fail = \(text: string\) => \{[\s\S]*snackbar\.show\(text\)[\s\S]*setSendNotes\([\s\S]*ok: false/);
    expect(del).toMatch(/t\('sc\.evdel\.failed', \{ msg: tm\(out\.message\) \}\)/);
    expect(del).toMatch(/t\('sc\.send\.patMissing'\)/);
    expect(del).toMatch(/catch \{\s*fail\(t\('sc\.evdel\.unexpected'\)\);/);
  });

  it('memakai pola sibuk yang sama dengan kirim dan mencegah ganda', () => {
    const del = block.slice(block.indexOf('async function deleteSentEvidence'));
    expect(del).toMatch(/if \(sendingRef\.current \|\| deletingRef\.current\) return;/);
    expect(del).toMatch(/setOperationBusy\('upload', true\)/);
    expect(del).toMatch(/onBusyChange\(true\)/);
    expect(del).toMatch(/finally \{[\s\S]*setOperationBusy\('upload', false\)[\s\S]*onBusyChange\(false\)/);
    expect(run).toMatch(/const sendBlocked = sendingNos\.length > 0 \|\| deleting !== null;/);
    expect(run).toMatch(/if \(sendingRef\.current \|\| deletingRef\.current \|\| testCaseNos\.length === 0\)/);
    expect(run).toMatch(/removeDisabled=\{deleting !== null\}/);
    expect(run).toMatch(/removing=\{deleting\?\.tcId === tc\.id\}/);
  });

  it('penghapusan tidak mengubah Result TC dan tidak memanggil sendTcEvidence', () => {
    const local = block.slice(block.indexOf('async function removeLocalEvidence'), block.indexOf('async function removeEvidence'));
    // Phase 13 Part 2 (Requirement 85.9): entri distempel (waktu dan pengubah), Result tetap.
    expect(local).toMatch(/commitEntry\(tcId, stamp\(\{ \.\.\.entry, evidence: entry\.evidence\.filter/);
    expect(local).not.toMatch(/result:/);
    expect(block).not.toMatch(/sendTcEvidence|handleSend/);
  });
});

describe('StoreProvider: aksi deleteScEvidence', () => {
  it('tersedia di konteks dan memakai makePublishDeps serta removeSentEvidenceIds', () => {
    expect(provider).toMatch(/deleteScEvidence: \(\s*projectId: string,\s*input: \{ tcId: string; evidenceIds: string\[\] \},\s*session: Session,/);
    expect(provider).toMatch(/deleteScEvidenceForProject\(projectId, input, session\.personalNumber, \{/);
    expect(provider).toMatch(/onDeleted: \(ids\) => dispatch\(\(s\) => removeSentEvidenceIds\(s, projectId, ids\)\)/);
    expect(provider.match(/\n\s+deleteScEvidence,\r?\n/g)?.length).toBe(2);
  });
});

describe('i18n sc.evdel', () => {
  it('kunci ada di id dan en dengan jumlah kunci sama', () => {
    for (const k of KEYS) {
      expect(DICT.id[k as keyof typeof DICT.id]).toBeTruthy();
      expect(DICT.en[k as keyof typeof DICT.en]).toBeTruthy();
    }
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });

  it('teks dialog sesuai spesifikasi', () => {
    expect(DICT.id['sc.evdel.title' as keyof typeof DICT.id]).toBe('Hapus evidence?');
    expect(DICT.id['sc.evdel.message' as keyof typeof DICT.id]).toBe('Evidence juga akan dihapus dari halaman SC di Confluence.');
    expect(DICT.id['sc.evdel.confirm' as keyof typeof DICT.id]).toBe('Hapus');
    expect(DICT.id['sc.evdel.cancel' as keyof typeof DICT.id]).toBe('Batal');
  });

  it('placeholder {msg} sama di id dan en', () => {
    const has = (s: string) => s.includes('{msg}');
    expect(has(DICT.id['sc.evdel.failed' as keyof typeof DICT.id] as string)).toBe(true);
    expect(has(DICT.en['sc.evdel.failed' as keyof typeof DICT.en] as string)).toBe(true);
  });
});
