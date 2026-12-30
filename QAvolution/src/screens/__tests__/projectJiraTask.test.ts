// Phase 12 task 52.4: Jira Task di + New Project, Generate Project, dan Detail Project. Tes berbasis sumber dan i18n.
// Validates: Requirements 49.1, 49.2, 49.3, 49.4, 49.5, 49.6, 49.7, 49.8, 50.1, 50.2, 50.3, 50.4, 50.5, 50.6, 50.7,
// 50.8, 50.9
import * as fs from 'fs';
import * as path from 'path';
import historyLocale from '../../i18n/locales/history';
import scenarioLocale from '../../i18n/locales/scenario';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string): string => fs.readFileSync(path.resolve(SRC, rel), 'utf8').replace(/\r\n/g, '\n');

const newProject = read('screens/scenario/NewProjectScreen.tsx');
const importScreen = read('screens/scenario/ScenarioImportScreen.tsx');
const shareImport = read('screens/scenario/ScenarioShareImportScreen.tsx');
const sqaGenerate = read('screens/SqaGenerateScreen.tsx');
const sharedImportStore = read('store/scenarioSharedImport.ts');
const storeProvider = read('store/StoreProvider.tsx');
const detail = read('screens/ProjectDetailScreen.tsx');
const dialog = read('components/JiraTaskDialog.tsx');
// Phase 13 Part 2: baris Jira Task lama diganti chip Jira (ProjectChips) dan sheet Jira Task (JiraTaskSheet).
const row = read('components/project/ProjectChips.tsx');
const jiraSheet = read('components/project/JiraTaskSheet.tsx');
const field = read('components/JiraTaskField.tsx');

/** Potongan sumber dari `start` sampai kemunculan pertama `end` sesudahnya. */
function slice(src: string, start: string, end: string): string {
  const from = src.indexOf(start);
  expect(from).toBeGreaterThanOrEqual(0);
  const to = src.indexOf(end, from + start.length);
  expect(to).toBeGreaterThan(from);
  return src.slice(from, to);
}

/** Posisi berurutan: setiap pola harus muncul sesudah pola sebelumnya. */
function expectInOrder(src: string, patterns: string[]): void {
  let at = -1;
  for (const p of patterns) {
    const next = src.indexOf(p, at + 1);
    expect({ pattern: p, found: next > at }).toEqual({ pattern: p, found: true });
    at = next;
  }
}

const saveProjectBody = slice(newProject, 'const saveProject = async', '\n  return (');
const handleSaveBody = slice(importScreen, 'const handleSave = (', '\n  return (');

describe('JiraTaskField (Requirement 49.1, 49.7)', () => {
  it('label, placeholder, dan input tanpa koreksi otomatis', () => {
    expect(field).toMatch(/label=\{t\('sc\.new\.jiraTask'\)\}/);
    expect(field).toMatch(/placeholder=\{t\('sc\.new\.jiraTaskPh'\)\}/);
    expect(field).toMatch(/autoCapitalize="none"/);
    expect(field).toMatch(/autoCorrect=\{false\}/);
    expect(field).not.toMatch(/useState/);
  });
});

describe('+ New Project (Requirement 49.1 sampai 49.6)', () => {
  it('CoachTarget np.jiraTask berisi JiraTaskField tepat sesudah np.epic', () => {
    const epicAt = newProject.indexOf('<CoachTarget id="np.epic">');
    const taskAt = newProject.indexOf('<CoachTarget id="np.jiraTask">');
    expect(epicAt).toBeGreaterThanOrEqual(0);
    expect(taskAt).toBeGreaterThan(epicAt);
    // Tidak ada CoachTarget lain di antara np.epic dan np.jiraTask.
    const between = newProject.slice(epicAt + 1, taskAt);
    expect(between.match(/<CoachTarget /g)).toBeNull();
    const target = slice(newProject, '<CoachTarget id="np.jiraTask">', '</CoachTarget>');
    expect(target).toMatch(/<JiraTaskField/);
  });

  it('kosong dan format salah berhenti sebelum request Jira', () => {
    expect(saveProjectBody).toMatch(/jiraTaskInput\.trim\(\)\.length === 0\s*\?\s*'sc\.new\.jiraTaskRequired'/);
    expect(saveProjectBody).toMatch(/parseJiraIssueKey\(jiraTaskInput\) === null\s*\?\s*'defect\.sit\.invalid'/);
    const guard = saveProjectBody.indexOf('taskFormatKey !== null)');
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(saveProjectBody.indexOf('return;', guard)).toBeLessThan(saveProjectBody.indexOf('checkJiraEpicLink('));
  });

  it('checkJiraTask dipanggil sesudah checkJiraEpicLink dan sebelum createProject', () => {
    expectInOrder(saveProjectBody, [
      'checkJiraEpicLink(',
      'checkJiraTask(jiraTaskInput, jiraTaskCheckDeps(pn))',
      'createProject(',
    ]);
    expect(saveProjectBody.match(/checkJiraTask\(/g)).toHaveLength(1);
  });

  it('galat checkJiraTask tampil di field dan menghentikan simpan', () => {
    expect(saveProjectBody).toMatch(
      /if \(!task\.ok\) \{\s*haptic\.error\(\);[\s\S]*?setJiraTaskErrorKey\(task\.errorKey\);\s*return;\s*\}/,
    );
    expect(saveProjectBody.indexOf('if (!task.ok) {')).toBeLessThan(saveProjectBody.indexOf('createProject('));
  });

  it('hasil pemeriksaan diteruskan ke createProject', () => {
    const call = slice(saveProjectBody, 'createProject(', "kind === 'draft'");
    expect(call).toMatch(/jiraTaskKey: task\.key,/);
    expect(call).toMatch(/jiraTaskTitle: task\.title,/);
  });

  it('galat store jiraTaskKey dipetakan ke field Jira Task', () => {
    expect(newProject).toMatch(/const jiraTaskError = jiraTaskErrorKey \? t\(jiraTaskErrorKey\) : err\('jiraTaskKey'\)/);
    expect(slice(newProject, '<CoachTarget id="np.jiraTask">', '</CoachTarget>')).toMatch(/error=\{jiraTaskError\}/);
  });

  it('tombol simpan nonaktif selama proses lewat mekanisme sibuk yang ada (Requirement 49.6)', () => {
    expect(newProject).toMatch(/void runOnce\(savingRef,/);
    const actions = slice(newProject, '<CoachTarget id="np.actions">', '</CoachTarget>');
    expect(actions.match(/disabled=\{saving !== null\}/g)).toHaveLength(2);
    expect(actions.match(/checkingTask \? t\('sc\.new\.jiraTaskChecking'\)/g)).toHaveLength(2);
  });
});

describe('Generate Project (Requirement 49.7)', () => {
  it('JiraTaskField sesudah field Epic di dalam CoachTarget imp.form', () => {
    const form = slice(importScreen, '<CoachTarget id="imp.form">', '</CoachTarget>');
    expectInOrder(form, ["t('sc.new.epic')", '<JiraTaskField']);
    expect(form).toMatch(/error=\{jiraTaskError\}/);
  });

  it('validasi format berhenti sebelum request Jira', () => {
    expect(handleSaveBody).toMatch(/jiraTaskInput\.trim\(\)\.length === 0\s*\?\s*'sc\.new\.jiraTaskRequired'/);
    expect(handleSaveBody).toMatch(/parseJiraIssueKey\(jiraTaskInput\) === null\s*\?\s*'defect\.sit\.invalid'/);
    const guard = handleSaveBody.indexOf('taskFormatKey !== null)');
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(handleSaveBody.indexOf('return;', guard)).toBeLessThan(handleSaveBody.indexOf('checkJiraEpicLink('));
  });

  it('checkJiraTask dipanggil sesudah checkJiraEpicLink dan sebelum createProjectFromImport', () => {
    expectInOrder(handleSaveBody, [
      'checkJiraEpicLink(',
      'checkJiraTask(jiraTaskInput, jiraTaskCheckDeps(pn))',
      'createProjectFromImport(',
    ]);
    expect(handleSaveBody.match(/checkJiraTask\(/g)).toHaveLength(1);
  });

  it('galat checkJiraTask menghentikan simpan', () => {
    expect(handleSaveBody).toMatch(
      /if \(!task\.ok\) \{\s*haptic\.error\(\);\s*setJiraTaskErrorKey\(task\.errorKey\);\s*return;\s*\}/,
    );
    expect(handleSaveBody.indexOf('if (!task.ok) {')).toBeLessThan(handleSaveBody.indexOf('createProjectFromImport('));
  });

  it('hasil pemeriksaan diteruskan, galat store jiraTaskKey tampil di field', () => {
    const call = slice(handleSaveBody, 'createProjectFromImport(', 'pending.drafts');
    expect(call).toMatch(/jiraTaskKey: task\.key,/);
    expect(call).toMatch(/jiraTaskTitle: task\.title,/);
    expect(handleSaveBody).toMatch(/setJiraTaskStoreError\(saved\.errors\.jiraTaskKey\)/);
  });

  it('simpan berjalan sekali lewat busyRef', () => {
    expect(handleSaveBody).toMatch(/void runOnce\(busyRef,/);
  });
});

describe('alur createProjectFromSharedPage tanpa Jira Task (Requirement 49.8)', () => {
  it.each([
    ['ScenarioShareImportScreen', shareImport],
    ['SqaGenerateScreen', sqaGenerate],
    ['store/scenarioSharedImport', sharedImportStore],
  ])('%s tidak memeriksa atau mengisi Jira Task', (_name, src) => {
    expect(src).toMatch(/createProjectFromSharedPage/);
    expect(src).not.toMatch(/checkJiraTask|jiraTaskCheck|JiraTaskField|jiraTaskKey|jiraTaskTitle/);
  });

  it('callback store createProjectFromSharedPage tidak memanggil checkJiraTask', () => {
    const body = slice(storeProvider, 'const createProjectFromSharedPage = useCallback', '\n  );');
    expect(body).not.toMatch(/checkJiraTask|jiraTask/);
  });
});

describe('Detail Project (Requirement 50.1 sampai 50.9)', () => {
  // Phase 13 Part 2 (Requirement 83.1, 83.2): chip Jira selalu tampil di baris chip tepat sesudah tombol Continue,
  // tanpa syarat scShared, dan membuka sheet Jira Task.
  it('chip Jira (baris chip) tepat sesudah tombol Continue tanpa syarat scShared', () => {
    const continueAt = detail.indexOf('<CoachTarget id="pd.continue">');
    const chipsAt = detail.indexOf('<CoachTarget id="pd.chips">');
    expect(continueAt).toBeGreaterThanOrEqual(0);
    expect(chipsAt).toBeGreaterThan(continueAt);
    // Di antara tombol Continue dan baris chip hanya penutup render bersyarat tombol dan komentar.
    const between = detail.slice(detail.indexOf('</CoachTarget>', continueAt), chipsAt);
    expect(between).not.toMatch(/scShared|&&/);
    const chipsJsx = slice(detail, '<ProjectChips', '/>');
    expect(chipsJsx).toMatch(/taskKey=\{project\.jiraTaskKey \?\? null\}/);
    expect(chipsJsx).toMatch(/onJira=\{\(\) => setJiraSheetOpen\(true\)\}/);
    expect(detail.match(/<ProjectChips/g)).toHaveLength(1);
    expect(detail).not.toMatch(/ProjectJiraTaskRow|ProjectJiraSection/);
    // Chip Jira tidak bersyarat di ProjectChips: dirender sebelum chip Set yang bersyarat.
    expect(row).toMatch(/<View style=\{s\.wrap\}>\s*<Chip a11y=\{t\('pd\.chip\.jira\.a11y'/);
    expect(row.indexOf("t('pd.chip.jira')")).toBeLessThan(row.indexOf('{testSet ? ('));
  });

  it('sheet Jira Task meneruskan key, judul, buka, ubah (dialog), dan salin', () => {
    const sheetJsx = slice(detail, '<JiraTaskSheet', '/>');
    expect(sheetJsx).toMatch(/visible=\{jiraSheetOpen\}/);
    expect(sheetJsx).toMatch(/taskKey=\{project\.jiraTaskKey \?\? null\}/);
    expect(sheetJsx).toMatch(/taskTitle=\{project\.jiraTaskTitle \?\? null\}/);
    expect(sheetJsx).toMatch(/onEdit=\{\(\) => setJiraTaskOpen\(true\)\}/);
    expect(sheetJsx).toMatch(/onOpen=\{\(key\) => void openJiraTask\(key\)\}/);
    expect(sheetJsx).toMatch(/onCopy=\{\(key\) => void copyKey\(key\)\}/);
    expect(detail.match(/<JiraTaskSheet/g)).toHaveLength(1);
  });

  // Phase 13 Part 2 (Requirement 83.2, 83.5): sheet menggantikan baris chip dan tombol ikon persegi.
  it('sheet menampilkan chip key, judul, Open/Edit/Copy bila ada key; teks kosong dan Tambah bila belum', () => {
    expect(jiraSheet).toMatch(/headerRight=\{key !== null \? <SheetKeyChip text=\{key\} \/> : null\}/);
    expect(jiraSheet).toMatch(/\{title !== '' \? <Txt variant="sub">\{title\}<\/Txt> : null\}/);
    expectInOrder(jiraSheet, ["t('pd.jira.openTask')", "t('pd.jira.editTask')", "t('pd.jira.copyKey')", "t('pd.jira.taskEmpty')", "t('pd.jira.addTask')"]);
    expect(jiraSheet).toMatch(/icon="open-outline" tone="primary" label=\{t\('pd\.jira\.openTask'\)\} onPress=\{pick\(\(\) => onOpen\(key\)\)\}/);
    expect(jiraSheet).toMatch(/icon="pencil" label=\{t\('pd\.jira\.editTask'\)\} onPress=\{pick\(onEdit\)\}/);
    expect(jiraSheet).toMatch(/icon="add" tone="primary" label=\{t\('pd\.jira\.addTask'\)\} onPress=\{pick\(onEdit\)\}/);
    expect(jiraSheet).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(row).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('dialog Jira Task dirender dengan key saat ini dan onSaved menyimpan lewat setProjectJiraTask', () => {
    const dialogJsx = slice(detail, '<JiraTaskDialog', '/>');
    expect(dialogJsx).toMatch(/visible=\{jiraTaskOpen\}/);
    expect(dialogJsx).toMatch(/initialKey=\{project\.jiraTaskKey \?\? null\}/);
    expect(dialogJsx).toMatch(/onSaved=\{saveJiraTask\}/);
    const save = slice(detail, 'const saveJiraTask = ', '};');
    expectInOrder(save, ['setProjectJiraTask(projectId, task)', 'setJiraTaskOpen(false)', "t('hist.project.jiraTask.saved')"]);
  });

  it('state dialog dideklarasikan sebelum return bersyarat', () => {
    const stateAt = detail.indexOf('const [jiraTaskOpen, setJiraTaskOpen] = useState(false)');
    expect(stateAt).toBeGreaterThanOrEqual(0);
    expect(stateAt).toBeLessThan(detail.indexOf('if (previewOpen) {'));
    expect(stateAt).toBeLessThan(detail.indexOf('if (!project) {'));
  });

  it('tombol buka memakai jiraBrowseUrl dengan snackbar galat bila gagal', () => {
    const open = slice(detail, 'const openJiraTask = async', '\n  };');
    expect(open).toMatch(/await Linking\.openURL\(jiraBrowseUrl\(key\)\)/);
    expect(open).toMatch(/catch \{[\s\S]*?snackbar\.show\(t\('hist\.project\.jiraTask\.openFailed'\)\)/);
  });
});

describe('JiraTaskDialog (Requirement 50.4 sampai 50.7)', () => {
  it('memakai useBackClosable yang dinonaktifkan selama pemeriksaan', () => {
    expect(dialog).toMatch(/useBackClosable\(visible && !checking, onClose\)/);
    // Hook dipanggil tanpa syarat sebelum return komponen.
    expect(dialog.indexOf('useBackClosable(')).toBeLessThan(dialog.indexOf('\n  return ('));
  });

  it('pola ModalFrame dan input berisi key saat ini setiap kali dibuka', () => {
    expect(dialog).toMatch(/<ModalFrame>/);
    expect(dialog).toMatch(/useState\(initialKey \?\? ''\)/);
    expect(dialog).toMatch(/if \(!visible\) return;\s*setInput\(initialKey \?\? ''\);/);
  });

  it('Simpan memanggil checkJiraTask; berhasil memanggil onSaved, gagal menampilkan galat di bawah input', () => {
    const save = slice(dialog, 'const save = async', '\n  };');
    expect(save).toMatch(/checkJiraTask\(input, jiraTaskCheckDeps\(personalNumber\)\)/);
    expect(save).toMatch(/if \(checked\.ok\) onSaved\(\{ key: checked\.key, title: checked\.title \}\)/);
    expect(save).toMatch(/else setErrorKey\(checked\.errorKey\)/);
    expect(dialog).toMatch(/error=\{errorKey !== null \? t\(errorKey\) : null\}/);
  });

  it.each([
    ['JiraTaskDialog', dialog],
    ['ProjectChips', row],
    ['JiraTaskSheet', jiraSheet],
    ['JiraTaskField', field],
  ])('%s tanpa Alert.alert', (_name, src) => {
    expect(src).not.toMatch(/Alert\.alert|\bAlert\b/);
  });
});

describe('parity kunci i18n', () => {
  const pick = (dict: Record<string, string>, prefix: string): string[] =>
    Object.keys(dict)
      .filter((k) => k.startsWith(prefix))
      .sort();

  it('sc.new.jiraTask* id dan en identik', () => {
    const id = pick(scenarioLocale.id, 'sc.new.jiraTask');
    expect(id).toEqual(['sc.new.jiraTask', 'sc.new.jiraTaskChecking', 'sc.new.jiraTaskPh', 'sc.new.jiraTaskRequired']);
    expect(pick(scenarioLocale.en, 'sc.new.jiraTask')).toEqual(id);
    expect(scenarioLocale.id['sc.new.jiraTaskPh']).toBe('Jira SIT, UAT dll');
  });

  it('hist.project.jiraTask.* id dan en identik dan memuat semua kunci yang dipakai', () => {
    const id = pick(historyLocale.id, 'hist.project.jiraTask.');
    expect(pick(historyLocale.en, 'hist.project.jiraTask.')).toEqual(id);
    expect(historyLocale.id['hist.project.jiraTask.saved']).toBe('Jira Task disimpan');
    // Phase 13 task 74.1: label, teks kosong, Ubah, dan Buka diganti label pd.jira.* dan tombol ikon.
    // Phase 13 Part 2 (Requirement 83.5): Tambah diganti pd.jira.addTask di sheet Jira Task.
    for (const gone of ['label', 'empty', 'edit', 'open', 'add']) {
      expect((historyLocale.id as Record<string, string>)[`hist.project.jiraTask.${gone}`]).toBeUndefined();
      expect((historyLocale.en as Record<string, string>)[`hist.project.jiraTask.${gone}`]).toBeUndefined();
    }
    const used = new Set<string>();
    for (const src of [detail, dialog, row]) {
      for (const m of src.matchAll(/'(hist\.project\.jiraTask\.[A-Za-z.]+)'/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(0);
    for (const k of used) expect(id).toContain(k);
    for (const k of id) expect(used.has(k)).toBe(true);
  });

  it('semua kunci sc.new.jiraTask* yang dipakai layar dan field ada di locale', () => {
    const keys = pick(scenarioLocale.id, 'sc.new.jiraTask');
    for (const src of [field, newProject, importScreen]) {
      for (const m of src.matchAll(/'(sc\.new\.jiraTask[A-Za-z]*)'/g)) expect(keys).toContain(m[1]);
    }
  });
});
