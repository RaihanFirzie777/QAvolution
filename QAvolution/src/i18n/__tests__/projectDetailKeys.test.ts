import * as fs from 'fs';
import * as path from 'path';
import projectDetail from '../locales/projectDetail';
import { DICT, MODULES } from '../locales';

// Phase 13 task 70.4 dan Phase 13 Part 2: kamus Detail Project (Requirement 81.4, 81.5, 89.5).

const EXPECTED: Record<string, [string, string]> = {
  'pd.summary.executed': ['{n}% dieksekusi', '{n}% executed'],
  'pd.summary.viewConfluence': ['Lihat di Confluence ↗', 'View in Confluence ↗'],
  'pd.more': ['Aksi proyek', 'Project actions'],
  'pd.status.completed': ['✓ Selesai', '✓ Completed'],
  'pd.actions.title': ['Aksi Proyek', 'Project Actions'],
  'pd.actions.share.title': ['Share Project & Code', 'Share Project & Code'],
  'pd.actions.delete.locked': ['Project sedang dipakai di alur testing', 'Project is in use in the testing flow'],
  'pd.jira.openTask': ['Buka di Jira', 'Open in Jira'],
  'pd.jira.editTask': ['Ubah Jira Task', 'Edit Jira Task'],
  'pd.jira.copyKey': ['Salin Key Jira', 'Copy Jira Key'],
  'pd.testSet.desc': ['Kumpulan skenario pengujian untuk {title}.', 'Test scenario collection for {title}.'],
  'pd.testSet.open': ['Buka Test Set di Jira', 'Open Test Set in Jira'],
  'pd.testSet.copyKey': ['Salin Key Test Set', 'Copy Test Set Key'],
  'pd.collab.code': ['Kode Share Saat Ini', 'Current Share Code'],
  'pd.collab.members': ['Daftar Anggota', 'Member List'],
  'pd.activity.title': ['Aktivitas Terbaru (3 Terakhir)', 'Recent Activity (Last 3 Updated)'],
  'pd.activity.empty': ['Belum ada aktivitas', 'No activity yet'],
  'pd.time.min': ['{n} menit lalu', '{n} min ago'],
  'pd.tests.title': ['Test Case ({done}/{total})', 'Test Cases ({done}/{total})'],
  'pd.tests.viewAll': ['Lihat semua hasil test →', 'View all test results →'],
};

/** Kunci yang dihapus di Phase 13 Part 2 (tombol split, subjudul aksi aktif, Section Jira lama). */
const REMOVED = [
  'pd.continue.view',
  'pd.continue.more',
  'pd.actions.done.sub',
  'pd.actions.preview.sub',
  'pd.actions.share.sub',
  'pd.actions.share.subNoCode',
  'pd.jira.task',
  'pd.jira.testSet',
  'pd.jira.edit.a11y',
  'pd.jira.open.a11y',
  'pd.jira.copy.a11y',
];

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

const SRC = path.resolve(__dirname, '..', '..');
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'locales') continue;
      out.push(...sourceFiles(path.join(dir, entry.name)));
    } else if (/\.tsx?$/.test(entry.name)) out.push(path.join(dir, entry.name));
  }
  return out;
}

describe('kamus projectDetail (pd.)', () => {
  it('terdaftar sebagai modul locale', () => {
    expect(MODULES.projectDetail).toBe(projectDetail);
  });

  it('kunci id dan en identik, semuanya berprefiks pd., placeholder sama', () => {
    const id = Object.keys(projectDetail.id).sort();
    expect(Object.keys(projectDetail.en).sort()).toEqual(id);
    for (const k of id) {
      expect(k.startsWith('pd.')).toBe(true);
      expect(placeholders((projectDetail.en as Record<string, string>)[k])).toEqual(
        placeholders((projectDetail.id as Record<string, string>)[k]),
      );
    }
  });

  it('nilai utama sesuai design.md', () => {
    for (const [k, [id, en]] of Object.entries(EXPECTED)) {
      expect([k, DICT.id[k]]).toEqual([k, id]);
      expect([k, DICT.en[k]]).toEqual([k, en]);
    }
  });

  it('kunci lama dihapus', () => {
    for (const k of REMOVED) {
      expect(DICT.id[k]).toBeUndefined();
      expect(DICT.en[k]).toBeUndefined();
    }
  });

  it('setiap kunci pd. dipakai di sumber, dan setiap kunci pd. di sumber ada di kamus', () => {
    const files = sourceFiles(SRC);
    const text = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    for (const k of Object.keys(projectDetail.id)) expect([k, text.includes(`'${k}'`)]).toEqual([k, true]);
    // Sasaran coachmark (pd.summary, pd.chips, ...) ada di constants; kunci teks dicek di komponen dan layar.
    const uiText = files
      .filter((f) => /[\\/](components|screens)[\\/]/.test(f))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');
    for (const m of uiText.matchAll(/'(pd\.[a-zA-Z0-9.]+)'/g)) {
      if (m[1].endsWith('.')) continue;
      expect([m[1], typeof DICT.id[m[1]]]).toEqual([m[1], 'string']);
    }
  });

  it('tidak ada kunci pd. di modul locale lain', () => {
    for (const [name, mod] of Object.entries(MODULES)) {
      if (name === 'projectDetail') continue;
      expect(Object.keys(mod.id).filter((k) => k.startsWith('pd.'))).toEqual([]);
    }
  });
});
