// Requirement 53: satu test case terbuka dalam satu waktu di keempat daftar TC. Tes berbasis sumber.
// Validates: Requirements 53.1, 53.2, 53.3, 53.4, 53.5
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const FILES: Record<string, string> = {
  ScenarioEditorScreen: 'screens/scenario/ScenarioEditorScreen.tsx',
  // Phase 13 Draft Redesign (Requirement 95.1): ScenarioReviewScreen dihapus; daftar TC Draft hanya di editor.
  ScenarioRunScreen: 'screens/scenario/ScenarioRunScreen.tsx',
  // Phase 13 Part 2 (Requirement 85.1, 85.7): Detail project tidak lagi punya daftar TC yang bisa dibuka (RunTcList
  // dihapus); baris Recent Activity dan kartu Test Cases membuka layar testing.
};

describe('Detail project: tanpa daftar TC yang bisa dibuka', () => {
  it('RunTcList dihapus; RecentActivityList dan TestCasesCard tidak menyimpan TC terbuka', () => {
    expect(fs.existsSync(path.join(root, 'components/project/RunTcList.tsx'))).toBe(false);
    expect(read('screens/ProjectDetailScreen.tsx')).not.toMatch(/openId|toggleOpenId|expanded=/);
    for (const rel of ['components/project/RecentActivityList.tsx', 'components/project/TestCasesCard.tsx']) {
      const src = read(rel);
      expect(src).not.toMatch(/openId|toggleOpenId|expanded=\{/);
      expect(src).toMatch(/onPress=\{\(\) => onOpen\((row|item)\.tcId\)\}/);
    }
  });
});

describe.each(Object.entries(FILES))('%s: satu TC terbuka', (_name, rel) => {
  const src = read(rel);

  it('memakai toggleOpenId dan state openId tunggal', () => {
    expect(src).toMatch(/import \{ toggleOpenId \} from '[./]+\/utils\/accordion'/);
    // Phase 13 Part 2 (Requirement 86.1): layar run mulai dengan TC fokus terbuka (atau semua tertutup).
    expect(src).toMatch(/useState<string \| null>\((null|focusTcId \?\? null)\)/);
    expect(src).toMatch(/setOpenId\(\(prev\) => toggleOpenId\(prev, /);
    expect(src).toMatch(/expanded=\{openId === /);
  });

  it('tidak menyisakan openIds atau Set untuk TC terbuka', () => {
    expect(src).not.toMatch(/openIds|setOpenIds/i);
    expect(src).not.toMatch(/useState<(Readonly)?Set<string>>/);
  });
});

describe('ScenarioEditorScreen openEdit', () => {
  const src = read(FILES.ScenarioEditorScreen);
  it('menjadikan TC yang diubah satu-satunya yang terbuka', () => {
    expect(src).toMatch(/setErrors\(\{\}\);\s*setOpenId\(tc\.id\);\s*setFormOpen\(true\)/);
  });
});

describe('ScenarioRunScreen: data TC tetap di induk saat TC ditutup', () => {
  const run = read(FILES.ScenarioRunScreen);
  const dropdown = read('components/RunTestCaseDropdown.tsx');
  it('hasil dan evidence per TC berasal dari draft induk lewat commitEntry', () => {
    expect(run).toMatch(/result=\{entry\.result\}/);
    expect(run).toMatch(/evidence=\{entry\.evidence\}/);
    // Phase 13 Part 2 (Requirement 85.9): lewat setResult yang menstempel lalu commitEntry.
    expect(run).toMatch(/onSetResult=\{\(value: RunResult \| null\) => setResult\(tc\.id, value\)\}/);
    expect(run).toMatch(/commitEntry\(tcId, stamp\(\{ \.\.\.entryFor\(tcId\), result: value \}\)\)/);
  });
  it('dropdown tetap terpasang saat tertutup dan hanya menyimpan state tampilan lokal', () => {
    // Hanya state UI panel tambah evidence; hasil dan evidence tidak disimpan lokal.
    const locals = [...dropdown.matchAll(/= useState[^(]*\(/g)].length;
    expect(locals).toBe(3);
    expect(dropdown).toMatch(/\[addOpen, setAddOpen\]/);
    expect(dropdown).toMatch(/\[addDevice, setAddDevice\]/);
    expect(dropdown).toMatch(/\[needDevice, setNeedDevice\]/);
    expect(run).toMatch(/<RunTestCaseDropdown\s+key=\{tc\.id\}/);
  });
});
