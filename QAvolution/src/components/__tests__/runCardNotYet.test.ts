// Phase 9 task 115.1: Requirement 89 (Not yet di ringkasan Run_Card Detail project) dan
// Requirement 3.11 (Run_Card tidak berubah selain tempat pemakaiannya).
// Batas: tidak ada react-native-testing-library di proyek ini, jadi tes memeriksa teks sumber
// (wiring) layar dan komponen, dengan pola yang sama seperti preservation.expogo.test.ts.
// Validates: Requirements 89.1, 89.2, 89.3, 89.4, 3.11
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const runCard = read('components/RunCard.tsx');
const detail = read('screens/ProjectDetailScreen.tsx');

describe('Requirement 89.1: Detail project tanpa baris ringkasan atas', () => {
  it('ProjectDetailScreen tidak lagi menampilkan Stats atas (Total TC, Pass, Fail, Blocked, Not yet)', () => {
    expect(detail).not.toMatch(/ws\.detail\.statTotal/);
    expect(detail).not.toMatch(/<Stats\b/);
    expect(detail).not.toMatch(/resultTone\(/);
    expect(detail).not.toMatch(/\bStats\b|\bresultTone\b/);
  });

  it('ProjectDetailScreen tetap menampilkan Run_Card dan tidak lagi merender daftar TC dropdown', () => {
    expect(detail).toMatch(/<RunCard\b/);
    expect(detail).not.toMatch(/ProjectTestCaseDropdown/);
  });
});

describe('Requirement 89.2: Run_Card di Detail project menampilkan Not yet', () => {
  it('ProjectDetailScreen mengaktifkan showNotYet dan mengirim progress', () => {
    const call = detail.match(/<RunCard\b[\s\S]*?\/>/);
    expect(call).not.toBeNull();
    expect(call![0]).toMatch(/\bshowNotYet\b/);
    expect(call![0]).toMatch(/progress=\{progress\}/);
  });

  it('RunCard menambah stat Not yet hanya saat showNotYet aktif, memakai progress.notRecorded', () => {
    expect(runCard).toMatch(/showNotYet\s*=\s*false/);
    expect(runCard).toMatch(
      /\.\.\.\(showNotYet && progress \? \[\{ label: t\('dash\.statNotYet'\), value: progress\.notRecorded \}\] : \[\]\)/,
    );
  });

  it('Not yet berada di ringkasan bawah sebelum Total, setelah Pass, Fail, dan Blocked', () => {
    const stats = runCard.slice(runCard.indexOf('<Stats'), runCard.indexOf('/>', runCard.indexOf('<Stats')));
    const order = ['result.Pass', 'result.Fail', 'result.Blocked', 'dash.statNotYet', 'hist.total'].map((k) =>
      stats.indexOf(k),
    );
    order.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('Requirement 89.4: status Confluence tidak tampil di Detail project', () => {
  it('ProjectDetailScreen mengirim showConfluenceStatus={false} ke RunCard', () => {
    const call = detail.match(/<RunCard\b[\s\S]*?\/>/);
    expect(call).not.toBeNull();
    expect(call![0]).toMatch(/showConfluenceStatus=\{false\}/);
  });

  it('RunCard punya prop showConfluenceStatus default true dan menjaga ConfluenceBadge dengannya', () => {
    expect(runCard).toMatch(/showConfluenceStatus\?\s*:\s*boolean/);
    expect(runCard).toMatch(/showConfluenceStatus\s*=\s*true/);
    expect(runCard).toMatch(/showConfluenceStatus && !\(hideNotSentBadge && status === 'not_sent'\)\s*\?\s*\(\s*<ConfluenceBadge/);
  });
});

describe('Requirement 89.3: teks Not yet memakai kunci dash.statNotYet', () => {
  it('kunci dash.statNotYet ada di id dan en', () => {
    expect(DICT.id['dash.statNotYet']).toBe('Belum dinilai');
    expect(DICT.en['dash.statNotYet']).toBe('Not yet');
  });

  it('RunCard tidak menulis teks Not yet secara literal', () => {
    expect(runCard).not.toMatch(/['"]Not yet['"]/);
  });
});

describe('Requirement 89.5: header Run_Card tidak tampil di Detail project', () => {
  it('ProjectDetailScreen mengirim showHeader={false} ke RunCard', () => {
    const call = detail.match(/<RunCard\b[\s\S]*?\/>/);
    expect(call).not.toBeNull();
    expect(call![0]).toMatch(/showHeader=\{false\}/);
  });

  it('RunCard punya prop showHeader default true dan menjaga header dengannya', () => {
    expect(runCard).toMatch(/showHeader\?\s*:\s*boolean/);
    expect(runCard).toMatch(/showHeader\s*=\s*true/);
    expect(runCard).toMatch(/\{showHeader \? \(\s*<>\s*<View[\s\S]*?<Tag label=\{productName[\s\S]*?run\.title/);
  });
});
