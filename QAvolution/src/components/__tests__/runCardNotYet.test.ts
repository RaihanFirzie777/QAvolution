// Phase 9 task 115.1: Requirement 89 (Not yet di ringkasan Detail project).
// Phase 13 (Requirement 73): ringkasan pindah ke Kartu_Ringkasan_Run (components/project/RunSummaryCard.tsx);
// RunCard lama dihapus. Status Confluence dan header run tidak tampil di Detail project (Requirement 89.4, 89.5).
// Batas: tidak ada react-native-testing-library di proyek ini, jadi tes memeriksa teks sumber
// (wiring) layar dan komponen, dengan pola yang sama seperti preservation.expogo.test.ts.
// Validates: Requirements 89.1, 89.2, 89.3, 89.4, 89.5, 73.3, 73.12
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const card = read('components/project/RunSummaryCard.tsx');
const detail = read('screens/ProjectDetailScreen.tsx');

describe('Requirement 89.1: Detail project tanpa baris ringkasan atas lama', () => {
  it('ProjectDetailScreen tidak menampilkan Stats sendiri (Total TC, Pass, Fail, Blocked, Not yet)', () => {
    expect(detail).not.toMatch(/ws\.detail\.statTotal/);
    expect(detail).not.toMatch(/<Stats\b/);
    expect(detail).not.toMatch(/resultTone\(/);
    expect(detail).not.toMatch(/\bStats\b|\bresultTone\b/);
  });

  // Phase 13 Part 2 (Requirement 85.1, 85.7): daftar TC Run_Terbaru diganti Recent Activity atau kartu Test Cases.
  it('ProjectDetailScreen menampilkan RunSummaryCard dan RecentActivityList/TestCasesCard, tanpa RunCard dan ProjectTestCaseDropdown', () => {
    expect(detail).toMatch(/<RunSummaryCard\b/);
    expect(detail).toMatch(/<RecentActivityList\b/);
    expect(detail).toMatch(/<TestCasesCard\b/);
    expect(detail).not.toMatch(/RunTcList/);
    expect(fs.existsSync(path.join(SRC, 'components/project/RunTcList.tsx'))).toBe(false);
    expect(detail).not.toMatch(/\bRunCard\b/);
    expect(detail).not.toMatch(/ProjectTestCaseDropdown/);
    expect(fs.existsSync(path.join(SRC, 'components/RunCard.tsx'))).toBe(false);
  });
});

describe('Requirement 89.2: ringkasan Detail project menampilkan Not yet', () => {
  it('ProjectDetailScreen mengirim progress ke RunSummaryCard', () => {
    const call = detail.match(/<RunSummaryCard\b[\s\S]*?\/>/);
    expect(call).not.toBeNull();
    expect(call![0]).toMatch(/progress=\{progress\}/);
  });

  it('RunSummaryCard menampilkan Not yet dari progress.notRecorded', () => {
    expect(card).toContain("{ key: 'dash.statNotYet', value: progress.notRecorded, color: c.ink3 }");
  });

  it('Not yet berada sebelum Total, setelah Pass, Fail, dan Blocked', () => {
    const order = ['result.Pass', 'result.Fail', 'result.Blocked', 'dash.statNotYet', 'hist.total'].map((k) =>
      card.indexOf(k),
    );
    order.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('Requirement 89.4: status Confluence tidak tampil di Detail project', () => {
  it('RunSummaryCard tidak merender badge status Confluence', () => {
    expect(card).not.toMatch(/ConfluenceBadge|cmp\.conf\./);
    expect(fs.existsSync(path.join(SRC, 'components/ConfluenceBadge.tsx'))).toBe(false);
  });
});

describe('Requirement 89.3: teks Not yet memakai kunci dash.statNotYet', () => {
  it('kunci dash.statNotYet ada di id dan en', () => {
    expect(DICT.id['dash.statNotYet']).toBe('Belum dinilai');
    expect(DICT.en['dash.statNotYet']).toBe('Not yet');
  });

  it('RunSummaryCard tidak menulis teks Not yet secara literal', () => {
    expect(card).not.toMatch(/['"]Not yet['"]/);
  });
});

describe('Requirement 89.5: header run tidak tampil di Detail project', () => {
  it('RunSummaryCard tidak menampilkan tag produk, tanggal, dan judul run', () => {
    expect(card).not.toMatch(/productName|finishedAt|run\.title/);
  });
});
