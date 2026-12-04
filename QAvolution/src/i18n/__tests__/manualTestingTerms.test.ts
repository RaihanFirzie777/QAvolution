import { DICT } from '../locales';

// Task 30.1: istilah "run" dan "automation" di teks UI diganti "testing" (manual testing).
describe('istilah manual testing di kamus (task 30.1)', () => {
  it('tombol lanjut Approved memakai "Approve" dan "continue to testing" (en)', () => {
    expect(DICT.en['dash.resumeApproved']).toBe('Approve · continue to testing');
  });

  it('tombol lanjut Disetujui memakai "lanjut ke testing" (id)', () => {
    expect(DICT.id['dash.resumeApproved']).toBe('Disetujui · lanjut ke testing');
  });

  it('teks konfirmasi keluar dan label perangkat memakai "testing" di id dan en', () => {
    expect(DICT.id['sc.flow.discardBody']).toBe('Hasil testing yang belum dikirim ke Confluence akan hilang.');
    expect(DICT.en['sc.flow.discardBody']).toBe('Testing results not yet sent to Confluence will be lost.');
    expect(DICT.id['sc.run.runDevice']).toBe('Perangkat testing (untuk evidence dari overlay)');
    expect(DICT.en['sc.run.runDevice']).toBe('Testing device (for overlay evidence)');
  });

  it('pesan hapus scenario memakai "testing results" di en dan "hasil testing" di id', () => {
    expect(DICT.id['ws.delete.message']).toContain('hasil testing');
    expect(DICT.en['ws.delete.message']).toContain('testing results');
  });

  it('nilai yang diubah tidak lagi memuat kata "run" atau "Continue to run"', () => {
    const changed = [
      DICT.id['dash.resumeApproved'],
      DICT.en['dash.resumeApproved'],
      DICT.id['sc.flow.discardBody'],
      DICT.en['sc.flow.discardBody'],
      DICT.id['sc.run.runDevice'],
      DICT.en['sc.run.runDevice'],
      DICT.id['ws.delete.message'],
      DICT.en['ws.delete.message'],
    ];
    for (const value of changed) {
      expect(value).not.toMatch(/\brun\b/i);
      expect(value).not.toMatch(/continue to run/i);
    }
  });
});
