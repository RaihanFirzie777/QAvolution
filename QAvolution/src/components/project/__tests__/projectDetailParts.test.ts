import * as fs from 'fs';
import * as path from 'path';

// Phase 13 Part 2 task 81.1 dan 82.1: Tes_Sumber sheet Jira Task, Jira Test Set, chip, Recent Activity, dan kartu
// Test Cases (Requirement 83.1 sampai 83.3, 83.5, 85.7, 85.8, 89.5).

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const jiraSheet = read('components/project/JiraTaskSheet.tsx');
const setSheet = read('components/project/JiraTestSetSheet.tsx');
const chips = read('components/project/ProjectChips.tsx');
const activity = read('components/project/RecentActivityList.tsx');
const tests = read('components/project/TestCasesCard.tsx');

function expectOrder(src: string, markers: string[]) {
  const idx = markers.map((m) => src.indexOf(m));
  idx.forEach((i, n) => expect([markers[n], i > -1]).toEqual([markers[n], true]));
  expect([...idx].sort((a, b) => a - b)).toEqual(idx);
}

describe('JiraTaskSheet', () => {
  it('chip key di header, judul task, lalu Open (utama), Edit, Copy', () => {
    expect(jiraSheet).toContain('headerRight={key !== null ? <SheetKeyChip text={key} /> : null}');
    expect(jiraSheet).toContain('hideClose');
    expectOrder(jiraSheet, [
      "{title !== '' ? <Txt variant=\"sub\">{title}</Txt> : null}",
      '<SheetActionRow icon="open-outline" tone="primary" label={t(\'pd.jira.openTask\')}',
      '<SheetActionRow icon="pencil" label={t(\'pd.jira.editTask\')} onPress={pick(onEdit)} />',
      '<SheetActionRow icon="copy-outline" label={t(\'pd.jira.copyKey\')} onPress={() => onCopy(key)} />',
    ]);
  });

  it('tanpa key: teks kosong dan Tambah; Edit dan Tambah menutup sheet dulu', () => {
    expect(jiraSheet).toContain("t('pd.jira.taskEmpty')");
    expect(jiraSheet).toContain('<SheetActionRow icon="add" tone="primary" label={t(\'pd.jira.addTask\')} onPress={pick(onEdit)} />');
    expect(jiraSheet).toMatch(/const pick = \(fn: \(\) => void\) => \(\) => \{\s*onClose\(\);\s*fn\(\);\s*\};/);
  });
});

describe('JiraTestSetSheet', () => {
  it('deskripsi, Open Test Set (utama) dan Copy Key untuk kind link', () => {
    expect(setSheet).toContain("t('pd.testSet.desc', { title: projectTitle.trim() })");
    expect(setSheet).toContain("const url = row.kind === 'link' ? row.url : null;");
    expectOrder(setSheet, ["label={t('pd.testSet.open')}", "label={t('pd.testSet.copyKey')}"]);
  });

  it('belum ada: teks status dan Buat Test Set (loading, nonaktif tanpa session)', () => {
    expect(setSheet).toContain("t(row.kind === 'notCreated' ? 'sc.run.jiraNotCreated' : 'sc.run.jiraNoEpic')");
    expect(setSheet).toMatch(/\{row\.showCreateButton \? \(\s*<SheetActionRow\s+icon="cloud-upload-outline"\s+label=\{t\('sc\.run\.jiraCreate'\)\}\s+loading=\{creating\}\s+disabled=\{createDisabled\}/);
  });
});

describe('ProjectChips', () => {
  it('chip Jira selalu, Set dan Collaborators bersyarat, tinggi minimal 44, "–" bila kosong', () => {
    expect(chips).toContain("t('pd.chip.jira')");
    expect(chips).toMatch(/\{testSet \? \(\s*<Chip/);
    expect(chips).toMatch(/\{collab \? \(\s*<Chip/);
    expect(chips).toContain('<Ionicons name="people" size={18} color={c.brand} />');
    expect(chips).toContain('{collab.code ? (');
    expect(chips).toContain('minHeight: 44');
    expect(chips).toContain("const empty = t('pd.chip.empty');");
    expect(chips).toContain('accessibilityRole="button"');
  });
});

describe('RecentActivityList', () => {
  it('judul, paling banyak 3 baris, label TC, waktu relatif dan nama, status, chevron', () => {
    expect(activity).toContain("<SectionLabel text={t('pd.activity.title')} />");
    expect(activity).toContain('items.slice(0, 3).map');
    expect(activity).toContain('formatTcLabel(item.no, item.name)');
    expect(activity).toContain("t('pd.activity.by', { time, name: who })");
    expect(activity).toContain('<ResultChip result={item.result} readOnly />');
    expect(activity).toContain('<Ionicons name="chevron-forward"');
    expect(activity).toContain('minHeight: 56');
    expect(activity).toContain('onPress={() => onOpen(item.tcId)}');
    expect(activity).toContain("t('pd.activity.empty')");
    for (const k of ['pd.time.now', 'pd.time.min', 'pd.time.hour', 'pd.time.day']) expect(activity).toContain(`'${k}'`);
    expect(activity).toContain('formatPageDate(iso)');
  });
});

describe('TestCasesCard', () => {
  it('header lipat terbuka bawaan, 4 TC teratas, tombol lihat semua', () => {
    expect(tests).toContain('useState(true)');
    expect(tests).toContain('accessibilityState={{ expanded }}');
    expect(tests).toContain("t('pd.tests.title', { done, total })");
    expect(tests).toContain('export const TEST_CASES_PREVIEW = 4;');
    expect(tests).toContain('rows.slice(0, TEST_CASES_PREVIEW)');
    expect(tests).toContain('onPress={() => onOpen(row.tcId)}');
    expect(tests).toContain("label={t('pd.tests.viewAll')} onPress={onViewAll}");
  });
});

describe('tanpa hex dan tanpa Alert', () => {
  it.each([
    ['JiraTaskSheet', jiraSheet],
    ['JiraTestSetSheet', setSheet],
    ['ProjectChips', chips],
    ['RecentActivityList', activity],
    ['TestCasesCard', tests],
  ])('%s', (_name, src) => {
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/\bAlert\b/);
  });
});
