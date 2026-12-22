// Task 142.2: penjaga keluar layar Continue testing. Tes berbasis sumber (tanpa react-native-testing-library).
// Validates: Requirements 105.1, 105.2, 105.4, 105.5, 105.6, 105.7, 105.9, 105.10
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import { leaveDecision } from '../../../utils/runLeaveGuard';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const run = read('screens/scenario/ScenarioRunScreen.tsx');
const flow = read('screens/scenario/ScenarioFlow.tsx');

describe('leaveDecision', () => {
  it('menahan back selama pengiriman, walau ada perubahan', () => {
    expect(leaveDecision({ sending: true, hasChanges: true })).toBe('hold');
    expect(leaveDecision({ sending: true, hasChanges: false })).toBe('hold');
  });
  it('keluar langsung tanpa perubahan, konfirmasi dengan perubahan', () => {
    expect(leaveDecision({ sending: false, hasChanges: false })).toBe('leave');
    expect(leaveDecision({ sending: false, hasChanges: true })).toBe('confirm');
  });
});

describe('ScenarioRunScreen memakai penjaga keluar', () => {
  it('memakai fungsi murni runLeaveGuard', () => {
    expect(run).toMatch(/hasUnsentStatusChanges\(/);
    expect(run).toMatch(/revertStatuses\(/);
    expect(run).toMatch(/snapshotStatuses\(/);
    expect(run).toMatch(/leaveDecision\(/);
  });

  it('AppBar onBack memanggil requestLeave', () => {
    const bar = run.match(/<AppBar\s+title=\{project\.title\}[\s\S]*?backLabel/);
    expect(bar).not.toBeNull();
    expect(bar![0]).toMatch(/requestLeave\(\)/);
  });

  it('pop-up tidak dapat ditutup dan memakai kunci i18n sc.leave', () => {
    expect(run).toMatch(/\{\s*cancelable:\s*false\s*\}/);
    for (const k of ['title', 'body', 'update', 'cancel']) expect(run).toContain(`sc.leave.${k}`);
  });

  it('opsi update mengirim TC yang berubah (sendAllTargets) lewat handleSend dan menutup layar hanya bila berhasil', () => {
    expect(run).toMatch(/const nos = currentSendAllNos\(\);/);
    expect(run).toMatch(/if \(nos\.length === 0\) \{\s*leaveNow\(\);\s*return;\s*\}/);
    expect(run).toMatch(/handleSend\(nos, true\)\.then\(\(ok\) => \{\s*if \(ok\) leaveNow\(\)/);
  });

  it('mendaftarkan penjaga back dan membersihkannya saat unmount', () => {
    expect(run).toMatch(/onRegisterBackGuard\(null\)/);
  });
});

describe('ScenarioFlow memanggil penjaga di jalur back', () => {
  it('stepBack (dipakai BackHandler) memanggil penjaga sebelum closeRun pada step run', () => {
    expect(flow).toMatch(/hardwareBackPress[\s\S]*?stepBackRef\.current\(\)/);
    const idx = flow.indexOf('runBackGuardRef.current?.()');
    expect(idx).toBeGreaterThan(-1);
    expect(idx).toBeLessThan(flow.indexOf("case 'run':"));
    expect(flow).toMatch(/onRegisterBackGuard=\{registerRunBackGuard\}/);
  });
});

describe('i18n sc.leave', () => {
  it('id dan en punya kunci yang sama', () => {
    for (const k of ['title', 'body', 'update', 'cancel']) {
      expect(DICT.id[`sc.leave.${k}`]).toBeTruthy();
      expect(DICT.en[`sc.leave.${k}`]).toBeTruthy();
    }
  });
});
