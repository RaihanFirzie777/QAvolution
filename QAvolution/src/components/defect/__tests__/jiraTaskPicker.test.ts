// Phase 12 (task 55.6, Requirement 55.1, 55.3, 55.4, 55.5, 55.6, 55.7): tes sumber untuk Pilihan_Jira_Task
// (pola tes komponen yang ada). Opsi project dihitung projectTaskOptions di utils/defectScope.
import * as fs from 'fs';
import * as path from 'path';
import ticket from '../../../i18n/locales/defectTicket';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const picker = read('components/defect/JiraTaskPicker.tsx');
const draftPage = read('components/defect/DefectDraftPage.tsx');
const generate = read('components/defect/DefectGenerateStep.tsx');
const modal = read('components/defect/DefectTicketModal.tsx');
const tracker = read('screens/DefectTrackerScreen.tsx');

/** Potongan sumber dari `start` sampai kemunculan `end` berikutnya. */
const slice = (text: string, start: string, end: string): string => {
  const from = text.indexOf(start);
  expect([start, from]).not.toEqual([start, -1]);
  const to = text.indexOf(end, from + start.length);
  expect([end, to]).not.toEqual([end, -1]);
  return text.slice(from, to);
};

const FIELD = "<Field label={t('defect.ticket.sit.label')}";

describe('JiraTaskPicker component', () => {
  it('is hidden when there are no options (Req 55.5)', () => {
    expect(picker).toMatch(/if \(options\.length === 0\) return null;/);
    // Pemeriksaan kosong terjadi sebelum JSX dirender.
    expect(picker.indexOf('if (options.length === 0) return null;')).toBeLessThan(picker.indexOf('<Field'));
  });

  it('renders a SelectField with the taskPick label and placeholder, options "<project title> · <key>"', () => {
    expect(picker).toMatch(/<Field label=\{t\('defect\.ticket\.taskPick\.label'\)\}>/);
    expect(picker).toMatch(/<SelectField/);
    expect(picker).toMatch(/label=\{t\('defect\.ticket\.taskPick\.label'\)\}/);
    expect(picker).toMatch(/placeholder=\{t\('defect\.ticket\.taskPick\.ph'\)\}/);
    expect(picker).toContain('label: `${o.projectTitle} · ${o.taskKey}`');
    // Nilai opsi projectId (unik), dipetakan kembali ke key Jira Task saat dipilih.
    expect(picker).toMatch(/value: o\.projectId/);
    expect(picker).toMatch(/options\.find\(\(o\) => o\.projectId === projectId\)/);
    expect(picker).toMatch(/onPick\(found\.taskKey\)/);
    // Picker tidak menyimpan pilihan: field Jira Task Link yang menjadi sumber nilai.
    expect(picker).toMatch(/value=\{null\}/);
    expect(picker).toMatch(/disabled=\{disabled\}/);
    expect(picker).not.toMatch(/Alert\.alert/);
  });
});

describe('Pilihan_Jira_Task on the draft page (DefectDraftPage + DefectTicketModal)', () => {
  it('sits right above the Jira Task Link field (Req 55.1)', () => {
    const at = draftPage.indexOf('<JiraTaskPicker');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(draftPage.indexOf(FIELD));
    // Tidak ada elemen lain di antara picker dan field.
    const between = draftPage.slice(at, draftPage.indexOf(FIELD));
    expect(between.match(/</g)).toHaveLength(1);
    expect(draftPage.match(/<JiraTaskPicker/g)).toHaveLength(1);
  });

  it('is disabled while the Jira Task is verified or the modal is busy (Req 55.6)', () => {
    expect(draftPage).toMatch(
      /<JiraTaskPicker options=\{p\.taskOptions\} disabled=\{p\.task !== null \|\| p\.busy\} onPick=\{p\.onPickTask\} \/>/,
    );
    expect(draftPage).toMatch(/taskOptions: readonly ProjectTaskOption\[\];/);
    expect(draftPage).toMatch(/onPickTask: \(key: string\) => void;/);
  });

  it('keeps the field typeable by hand (Req 55.7)', () => {
    expect(draftPage).toMatch(/onChangeText=\{p\.onTaskInputChange\}/);
    expect(draftPage).toMatch(/editable=\{!p\.busy\}/);
  });

  it('a pick fills the field and runs the same check as the Check button (Req 55.3)', () => {
    const pick = slice(modal, 'const pickTask = (key: string) => {', '\n  };');
    expect(pick).toMatch(/if \(busyRef\.current\) return;/);
    expect(pick).toMatch(/changeTaskInput\(key\);/);
    expect(pick).toMatch(/taskInputRef\.current = key;/);
    expect(pick).toMatch(/taskRef\.current = null;/);
    expect(pick).toMatch(/void checkTask\(true\);/);
    // Ref diisi sebelum pemeriksaan agar checkTask membaca key terpilih.
    expect(pick.indexOf('changeTaskInput(key)')).toBeLessThan(pick.indexOf('taskInputRef.current = key'));
    expect(pick.indexOf('taskInputRef.current = key')).toBeLessThan(pick.indexOf('void checkTask(true)'));
    expect(modal).toMatch(/onCheck=\{\(\) => void checkTask\(true\)\}\s*taskOptions=\{taskOptions\}\s*onPickTask=\{pickTask\}/);
  });

  it('DefectTicketModal takes taskOptions as a prop and passes it to both pages', () => {
    expect(modal).toMatch(/taskOptions: readonly ProjectTaskOption\[\];/);
    expect(modal.match(/taskOptions=\{taskOptions\}/g)).toHaveLength(2);
    const gen = slice(modal, '<DefectGenerateStep', '/>');
    expect(gen).toMatch(/taskOptions=\{taskOptions\}/);
  });
});

describe('Pilihan_Jira_Task on the Generate step (DefectGenerateStep)', () => {
  it('sits right above the Jira Task Link field and is disabled while busy (Req 55.1, 55.6)', () => {
    const at = generate.indexOf('<JiraTaskPicker');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(generate.indexOf(FIELD));
    const between = generate.slice(at, generate.indexOf(FIELD));
    expect(between.match(/</g)).toHaveLength(1);
    expect(generate).toMatch(/<JiraTaskPicker options=\{taskOptions\} disabled=\{busy\} onPick=\{pickTask\} \/>/);
    expect(generate).toMatch(/taskOptions\?: readonly ProjectTaskOption\[\];/);
    expect(generate).toMatch(/taskOptions = NO_TASK_OPTIONS,/);
  });

  it('a pick only fills the field and clears its error; Jira is checked on Import (Req 55.4)', () => {
    const pick = slice(generate, 'const pickTask = (key: string) => {', '\n  };');
    expect(pick).toMatch(/if \(busy\) return;/);
    expect(pick).toMatch(/setTaskInput\(key\);/);
    expect(pick).toMatch(/setTaskError\(null\);/);
    expect(pick).not.toMatch(/getIssue|decideSitLookup|checkJiraTask|handleImport|parseJiraIssueKey|loadPat/);
    // getIssue tetap di jalur Import.
    const imp = slice(generate, 'const handleImport = async () => {', 'const sourceCard');
    expect(imp).toMatch(/jira\.getIssue\(key\)/);
  });

  it('keeps the field typeable by hand (Req 55.7)', () => {
    const field = slice(generate, FIELD, '</Field>');
    expect(field).toMatch(/onChangeText=\{\(v\) => \{\s*setTaskInput\(v\);\s*setTaskError\(null\);\s*\}\}/);
    expect(field).toMatch(/editable=\{!busy\}/);
  });
});

describe('DefectTrackerScreen passes the Produk_Aktif task options to the modal', () => {
  it('computes taskOptions with projectTaskOptions and hands them to DefectTicketModal', () => {
    expect(tracker).toMatch(/projectTaskOptions\(state\.projects, state\.activeProductId\)/);
    const block = slice(tracker, '<DefectTicketModal', '/>');
    expect(block).toMatch(/taskOptions=\{taskOptions\}/);
  });
});

describe('defect.ticket.taskPick.* locale', () => {
  it('has the same non-empty keys in id and en', () => {
    const id = Object.keys(ticket.id).filter((k) => k.startsWith('defect.ticket.taskPick.')).sort();
    const en = Object.keys(ticket.en).filter((k) => k.startsWith('defect.ticket.taskPick.')).sort();
    expect(id).toEqual(['defect.ticket.taskPick.label', 'defect.ticket.taskPick.ph']);
    expect(en).toEqual(id);
    for (const k of id) {
      const vid = (ticket.id as Record<string, string>)[k];
      const ven = (ticket.en as Record<string, string>)[k];
      expect([k, typeof vid, vid.trim().length > 0]).toEqual([k, 'string', true]);
      expect([k, typeof ven, ven.trim().length > 0]).toEqual([k, 'string', true]);
    }
    // Setiap kunci taskPick yang dipakai picker ada di kamus.
    const used = new Set([...picker.matchAll(/'(defect\.ticket\.taskPick\.[A-Za-z0-9_.-]+)'/g)].map((m) => m[1]));
    expect([...used].sort()).toEqual(id);
  });
});
