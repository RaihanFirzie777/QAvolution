import { GOOGLE_SHEETS_LABEL, fileReadySummary } from '../fileReadyModel';

describe('fileReadySummary (kartu File siap, Req 20.1)', () => {
  it('memakai nama berkas CSV dan menghitung jumlah baris data', () => {
    const out = fileReadySummary(
      { kind: 'file', fileName: 'scenario-login.csv' },
      { imported: 3, skipped: 1, rejected: 2 },
    );
    expect(out).toEqual({ sourceName: 'scenario-login.csv', isLink: false, gid: null, rowCount: 6 });
  });

  it('menghapus spasi di ujung nama berkas dan menganggap nama kosong sebagai tidak ada nama', () => {
    const summary = { imported: 1, skipped: 0, rejected: 0 };
    expect(fileReadySummary({ kind: 'file', fileName: '  data.csv  ' }, summary).sourceName).toBe('data.csv');
    expect(fileReadySummary({ kind: 'file', fileName: '   ' }, summary).sourceName).toBeNull();
    expect(fileReadySummary({ kind: 'file', fileName: null }, summary).sourceName).toBeNull();
  });

  it('memakai label "Google Sheets" untuk link, dengan gid bila ada', () => {
    const summary = { imported: 2, skipped: 0, rejected: 0 };
    expect(GOOGLE_SHEETS_LABEL).toBe('Google Sheets');
    expect(fileReadySummary({ kind: 'link', gid: '987' }, summary)).toEqual({
      sourceName: 'Google Sheets',
      isLink: true,
      gid: '987',
      rowCount: 2,
    });
    expect(fileReadySummary({ kind: 'link', gid: null }, summary)).toEqual({
      sourceName: 'Google Sheets',
      isLink: true,
      gid: null,
      rowCount: 2,
    });
  });

  it('menghasilkan jumlah nol bila ringkasan nol', () => {
    expect(fileReadySummary({ kind: 'file', fileName: 'a.csv' }, { imported: 0, skipped: 0, rejected: 0 }).rowCount).toBe(0);
  });
});
