// Task 147.1: dialog konfirmasi "Update and Send All" disederhanakan. Tes berbasis sumber ringan.
// Validates: Requirements 108.2, 108.3, 108.4, 108.7, 108.11
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const run = read('screens/scenario/ScenarioRunScreen.tsx');
const dialog = read('components/SendAllConfirmDialog.tsx');

const KEYS = ['title', 'question', 'confirm', 'cancel'].map((k) => `sc.sendAll.${k}`);

describe('ScenarioRunScreen memakai dialog konfirmasi', () => {
  it('memakai SendAllConfirmDialog tanpa preview', () => {
    expect(run).toMatch(/<SendAllConfirmDialog/);
    expect(run).not.toMatch(/buildSendAllPreview|sendAllPreview/);
  });

  it('tombol sc.send.all memanggil openSendAllConfirm, bukan handleSend langsung', () => {
    const btn = run.match(/<Button\s+label=\{t\('sc\.send\.all'\)\}[\s\S]*?\/>/);
    expect(btn).not.toBeNull();
    expect(btn![0]).toMatch(/onPress=\{openSendAllConfirm\}/);
    expect(btn![0]).not.toMatch(/handleSend/);
  });

  it('openSendAllConfirm hanya membuka dialog dan ditolak saat mengirim atau sudah terbuka', () => {
    expect(run).toMatch(
      /function openSendAllConfirm\(\)\s*\{\s*if \(sendingRef\.current \|\| sendAllConfirmOpen\) return;\s*setSendAllConfirmOpen\(true\);\s*\}/,
    );
  });

  it('Ya memanggil handleSend semua TC dengan all=true; Batal hanya menutup dialog', () => {
    expect(run).toMatch(
      /function confirmSendAll\(\)\s*\{\s*setSendAllConfirmOpen\(false\);\s*void handleSend\(\s*testCases\.map\(\(_, i\) => i \+ 1\),\s*true,?\s*\);/,
    );
    expect(run).toMatch(/onCancel=\{\(\) => setSendAllConfirmOpen\(false\)\}/);
  });

  it('requestLeave tetap memanggil handleSend tanpa dialog', () => {
    const leave = run.slice(run.indexOf('function requestLeave()'), run.indexOf('const requestLeaveRef'));
    expect(leave).toMatch(/handleSend\(/);
    expect(leave).not.toMatch(/openSendAllConfirm|setSendAllConfirmOpen/);
  });
});

describe('SendAllConfirmDialog', () => {
  it('backdrop tidak menutup dialog; back sistem sama dengan Batal', () => {
    expect(dialog).not.toMatch(/Pressable/);
    expect(dialog).not.toMatch(/TouchableWithoutFeedback/);
    expect(dialog).toMatch(/onRequestClose=\{onCancel\}/);
  });

  it('tidak memuat daftar TC atau ringkasan', () => {
    expect(dialog).not.toMatch(/ScrollView/);
    expect(dialog).not.toMatch(/tcLabelOf/);
    expect(dialog).not.toMatch(/preview/);
  });
});

describe('i18n sc.sendAll', () => {
  it('kunci tersisa ada di id dan en dengan jumlah kunci sama', () => {
    for (const k of KEYS) {
      expect(DICT.id[k as keyof typeof DICT.id]).toBeTruthy();
      expect(DICT.en[k as keyof typeof DICT.en]).toBeTruthy();
    }
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
    expect(DICT.id['sc.sendAll.confirm' as keyof typeof DICT.id]).toBe('Ya, update');
    expect(DICT.en['sc.sendAll.confirm' as keyof typeof DICT.en]).toBe('Yes, update');
  });

  it('kunci ringkasan lama sudah dihapus', () => {
    const ids = Object.keys(DICT.id).filter((k) => k.startsWith('sc.sendAll.'));
    expect(ids.sort()).toEqual([...KEYS].sort());
  });
});
