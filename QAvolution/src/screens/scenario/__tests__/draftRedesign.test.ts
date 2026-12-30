// Phase 13 Draft Redesign task 89.1 dan 91.1: header editor Draft, Sheet_Opsi_Draft, Form_Info_Draft, tombol tambah,
// pop-up approve, overlay loading, dan wiring ScenarioFlow. Tes sumber (tanpa react-native-testing-library).
// Validates: Requirements 91.1 sampai 91.5, 92.1 sampai 92.5, 93.1, 93.2, 94.1 sampai 94.7, 95.2, 97.1 sampai 97.4
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const editor = read('screens/scenario/ScenarioEditorScreen.tsx');
const flow = read('screens/scenario/ScenarioFlow.tsx');
const sheet = read('components/scenario/DraftOptionsSheet.tsx');
const info = read('components/scenario/DraftInfoDialog.tsx');
const dialog = read('components/scenario/ApproveDraftDialog.tsx');
const overlay = read('components/BlockingOverlay.tsx');
const hook = read('hooks/useApproveDraft.ts');
const dropdown = read('components/ScenarioTcDropdown.tsx');
const appBar = read('components/ui/index.tsx');

const NEW_FILES = [sheet, info, dialog, overlay, hook];

function expectOrder(src: string, markers: string[]) {
  const idx = markers.map((m) => src.indexOf(m));
  markers.forEach((m, i) => {
    if (idx[i] < 0) throw new Error(`penanda tidak ditemukan: ${m}`);
  });
  expect([...idx].sort((a, b) => a - b)).toEqual(idx);
}

describe('header editor Draft (Requirement 91.1)', () => {
  it('AppBar menerima badge opsional sebaris sebelum subtitle', () => {
    expect(appBar).toMatch(/badge\?: React\.ReactNode;/);
    expect(appBar).toMatch(
      /\{badge \? \(\s*<View style=\{\{ flexDirection: 'row'[^}]*\}\}>\s*\{badge\}\s*\{subtitle \? \(\s*<Txt variant="subtitle"/,
    );
  });

  it('judul, tag status (Draft warn), subtitle mode dan jumlah TC, serta ⋮ hanya untuk Draft', () => {
    expect(editor).toContain('title={project.title.trim()}');
    expect(editor).toContain('subtitle={formatDraftSubtitle(t(projectModeKey(project)), testCases.length)}');
    expect(editor).toContain("badge={<Tag label={t(`hist.project.status.${project.status}`)} tone={isDraft ? 'warn' : 'neutral'} />}");
    expect(editor).toMatch(
      /right=\{\s*isDraft \? \(\s*<CoachTarget id="ed\.more">\s*<IconButton icon="ellipsis-vertical" label=\{t\('sc\.draft\.more'\)\} onPress=\{\(\) => setOptionsOpen\(true\)\} \/>/,
    );
  });

  it('state sheet, form, dan pop-up serta hook approve dideklarasikan sebelum return bersyarat', () => {
    const guard = editor.indexOf('if (!project) {');
    for (const decl of [
      'const [optionsOpen, setOptionsOpen] = useState(false);',
      'const [infoOpen, setInfoOpen] = useState(false);',
      'const [approveOpen, setApproveOpen] = useState(false);',
      'const approve = useApproveDraft({ projectId, session, onApproved, onBusyChange });',
    ]) {
      expect(editor.indexOf(decl)).toBeGreaterThan(-1);
      expect(editor.indexOf(decl)).toBeLessThan(guard);
    }
  });
});

// Requirement 97.1 sampai 97.4: subtitle AppBar memakai IBM Plex Sans (varian `subtitle`), bukan font.mono dari `meta`.
describe('font metadata header (Requirement 97)', () => {
  const palette = read('theme/palette.ts');
  const appBarFn = appBar.slice(appBar.indexOf('export function AppBar('), appBar.indexOf('/* ================= Form'));

  it('varian subtitle memakai font.medium, 13, lineHeight 18, c.ink3 dan terdaftar di TxtVariant', () => {
    expect(appBar).toMatch(
      /case 'subtitle':\s*return \{ fontFamily: font\.medium, fontSize: 13, lineHeight: 18, color: c\.ink3 \};/,
    );
    expect(appBar).not.toMatch(/case 'subtitle':\s*return \{ fontFamily: font\.mono/);
    expect(appBar).toMatch(/export type TxtVariant = [^;]*'subtitle'[^;]*;/);
  });

  it('kedua cabang subtitle AppBar (dengan dan tanpa badge) memakai varian subtitle, bukan meta', () => {
    expect(appBar.indexOf('export function AppBar(')).toBeGreaterThan(-1);
    expect(appBarFn.length).toBeGreaterThan(0);
    expect(appBarFn.match(/<Txt variant="subtitle"/g)).toHaveLength(2);
    expect(appBarFn).not.toContain('variant="meta"');
  });

  it('varian meta tetap font.mono dan font.medium berasal dari theme/palette.ts', () => {
    expect(appBar).toMatch(/case 'meta':\s*return \{ fontFamily: font\.mono/);
    expect(palette).toMatch(/medium: 'IBMPlexSans_500Medium'/);
  });
});

describe('Sheet_Opsi_Draft (Requirement 91.2 sampai 91.5)', () => {
  it('dua baris: Edit (pencil) lalu Delete (danger, alasan saat terkunci); sheet ditutup dulu', () => {
    expectOrder(sheet, ["t('sc.draft.options.edit')", "t('sc.draft.options.delete')"]);
    expect(sheet).toContain('<SheetActionRow icon="pencil" label={t(\'sc.draft.options.edit\')} onPress={pick(onEdit)} />');
    expect(sheet).toMatch(/icon="trash-outline"\s+tone="danger"\s+label=\{t\('sc\.draft\.options\.delete'\)\}/);
    expect(sheet).toMatch(/const pick = \(fn: \(\) => void\) => \(\) => \{\s*onClose\(\);\s*fn\(\);\s*\};/);
    expect(sheet).toMatch(/<FilterSheetFrame[^>]*title=\{t\('sc\.draft\.options\.title'\)\}[^>]*hideClose>/);
  });

  it('editor membuka Form_Info_Draft dan HapusDialog dari sheet; tombol Hapus dan Tinjau lama hilang dari isi', () => {
    expect(editor).toMatch(/<DraftOptionsSheet\s+visible=\{optionsOpen\}\s+onClose=\{\(\) => setOptionsOpen\(false\)\}\s+onEdit=\{\(\) => setInfoOpen\(true\)\}\s+onDelete=\{\(\) => setProjectDeleteOpen\(true\)\}\s+deleteLocked=\{deleteLocked\}/);
    expect(editor).toMatch(/<HapusDialog\s+visible=\{projectDeleteOpen\}/);
    const content = editor.slice(editor.indexOf('<Content'), editor.indexOf('</Content>'));
    expect(content).not.toMatch(/hist\.project\.delete|sc\.editor\.review|onReview/);
  });
});

describe('Form_Info_Draft (Requirement 92)', () => {
  it('layar penuh ModalFrame: Product read-only, Nama, folder, Epic, Jira Task, lalu Simpan', () => {
    expect(info).toMatch(/<Modal visible=\{visible\} animationType="slide"[^>]*onRequestClose=\{close\}>\s*<ModalFrame>/);
    expectOrder(info, [
      "label={t('sc.lbl.product')}",
      'editable={false}',
      "label={t('sc.new.titleLabel')}",
      "label={t('sc.new.folder')}",
      "label={t('sc.new.epic')}",
      '<JiraTaskField',
      "label={t('common.save')}",
    ]);
  });

  it('Epic diisi dari key tersimpan dalam bentuk link browse', () => {
    expect(info).toContain('return k === \'\' ? \'\' : `https://${JIRA_EPIC_HOST}/browse/${k}`;');
    expect(info).toContain('useState(epicLinkOf(project.jiraEpicKey))');
  });

  it('format semua field dicek lokal sebelum request (semua wajib)', () => {
    const save = info.slice(info.indexOf('const save = async'), info.indexOf('const err = '));
    const firstRequest = save.indexOf('checkJiraEpicLink(');
    for (const marker of [
      'pre.title = SCENARIO_MESSAGES.titleBlank',
      'pre.confluenceFolderUrl = FOLDER_URL_MESSAGES.blank',
      'parseConfluenceFolderUrl(folderUrl)',
      'parseJiraEpicLink(epicLink)',
      "'sc.new.jiraTaskRequired'",
      "'defect.sit.invalid'",
    ]) {
      expect(save.indexOf(marker)).toBeGreaterThan(-1);
      expect(save.indexOf(marker)).toBeLessThan(firstRequest);
    }
  });

  it('Epic dan Jira Task hanya diperiksa ke Jira bila key berubah; warning Epic tetap menyimpan', () => {
    expect(info).toMatch(/if \(epic\.key !== \(project\.jiraEpicKey \?\? ''\)\.trim\(\)\) \{\s*const check = await checkJiraEpicLink\(/);
    expect(info).toMatch(/if \(check\.status === 'invalid'\) \{[\s\S]*?return;\s*\}\s*if \(check\.status === 'warning'\) warning = check\.message;/);
    expect(info).toMatch(/let taskTitle: string \| null = project\.jiraTaskTitle \?\? null;\s*if \(taskKey !== project\.jiraTaskKey\) \{\s*const task = await checkJiraTask\(taskInput, jiraTaskCheckDeps\(personalNumber\)\);/);
    expect(info).toMatch(/if \(!task\.ok\) \{\s*haptic\.error\(\);\s*setTaskErrorKey\(task\.errorKey\);\s*return;/);
    expect(info).toContain("snackbar.show(warning !== null ? tm(warning) : t('sc.draftInfo.saved'));");
  });

  it('menyimpan lewat updateDraftInfo; galat store dipetakan ke field; back ditahan saat menyimpan', () => {
    expect(info).toMatch(/updateDraftInfo\(project\.id, \{\s*title,\s*confluenceFolderUrl: folderUrl,\s*jiraEpicKey: epic\.key,\s*jiraTaskKey: taskKey,\s*jiraTaskTitle: taskTitle,\s*\}\)/);
    expect(info).toContain('jiraEpicLink: jiraEpicKey');
    expect(info).toContain('useBackClosable(visible && !saving, onClose);');
    expect(editor).toMatch(/<DraftInfoDialog\s+visible=\{infoOpen\}\s+project=\{project\}\s+personalNumber=\{session\.personalNumber\}/);
  });
});

describe('daftar TC dan tombol tambah (Requirement 93)', () => {
  it('kartu TC memakai caret kecil', () => {
    expect(dropdown).toMatch(/name="caret-down"\s+size=\{14\}/);
    expect(dropdown).not.toContain('chevron-down');
  });

  it('tombol "+ Add test case" bergaris putus-putus dengan teks brand', () => {
    expect(editor).toContain("borderStyle: 'dashed'");
    expect(editor).toMatch(/<Pressable\s+onPress=\{openNew\}[\s\S]*?style=\{\(\{ pressed \}\) => \[s\.addBtn, pressed \? s\.addPressed : null\]\}\s*>\s*<Txt variant="rowTitle" color=\{c\.brand\}>\s*\{t\('sc\.editor\.add'\)\}/);
  });
});

describe('approve dari editor (Requirement 94)', () => {
  it('footer di luar Content, tersembunyi saat form terbuka, nonaktif bila belum siap atau sibuk', () => {
    expect(editor.indexOf('{showFooter ? (')).toBeGreaterThan(editor.indexOf('</Content>'));
    expect(editor).toContain('const ready = validateReadyForApproval(state, projectId);');
    expect(editor).toContain('disabled={!ready.ok || approve.busy}');
    expect(editor).toContain("{!ready.ok ? <Notice text={tm(ready.message)} tone=\"warn\" icon=\"alert-circle-outline\" /> : null}");
    expect(editor).toContain('paddingBottom: insets.bottom + 12');
  });

  it('Approve & Continue membuka pop-up; Approve & Start menutup pop-up lalu menjalankan approve', () => {
    expect(editor).toMatch(/onPress=\{\(\) => \{\s*approve\.clearError\(\);\s*setApproveOpen\(true\);\s*\}\}/);
    expect(editor).toMatch(/const startApprove = \(\) => \{\s*setApproveOpen\(false\);\s*void approve\.run\(\);\s*\};/);
    expect(editor).toMatch(/<ApproveDraftDialog\s+visible=\{approveOpen\}\s+projectTitle=\{project\.title\}\s+productName=\{productName\}\s+testCaseCount=\{testCases\.length\}\s+onCancel=\{\(\) => setApproveOpen\(false\)\}\s+onConfirm=\{startApprove\}/);
  });

  it('overlay tampil selama approve; galat tampil sebagai Notice danger di atas tombol', () => {
    expect(editor).toContain("<BlockingOverlay visible={approve.busy} label={t('sc.approve.loadingA11y')} />");
    expectOrder(editor, ['{approve.error !== null ? <Notice text={approve.error} tone="danger"', '<CoachTarget id="ed.approve">']);
  });

  it('pop-up: judul, ringkasan Project/Product/Total, status tebal, Batal dan Approve & Start', () => {
    expectOrder(dialog, [
      "t('sc.approve.title')",
      "t('sc.approve.project')",
      "t('sc.approve.product')",
      "t('sc.approve.total')",
      '{before}',
      "t('sc.approve.status')",
      '{after}',
      "t('common.cancel')",
      "t('sc.approve.start')",
    ]);
    expect(dialog).toContain("const [before, after = ''] = t('sc.approve.message').split('{status}');");
    expect(dialog).toMatch(/<Txt variant="body" color=\{c\.ink\} style=\{\{ fontWeight: '700' \}\}>\s*\{t\('sc\.approve\.status'\)\}/);
    expect(dialog).toMatch(/<Modal visible=\{visible\} transparent animationType="fade"/);
    expect(dialog).toContain('useBackClosable(visible, onCancel);');
  });

  it('overlay: hanya spinner tanpa teks, label aksesibilitas, back diabaikan', () => {
    expect(overlay).toContain('const ignoreBack = () => {};');
    expect(overlay).toContain('onRequestClose={ignoreBack}');
    expect(overlay).toContain('<ActivityIndicator size="large" color={c.brand} />');
    expect(overlay).toContain('accessibilityLabel={label}');
    expect(overlay).not.toMatch(/<Txt|<Text/);
  });

  it('hook: penanda sibuk dan onBusyChange selama proses; galat ke error dan snackbar; onApproved setelah overlay hilang', () => {
    expect(hook).toMatch(/const setWorking = \(value: boolean\) => \{\s*busyRef\.current = value;\s*setOperationBusy\('upload', value\);\s*onBusyChange\?\.\(value\);/);
    expect(hook).toMatch(/const fail = \(text: string\) => \{\s*haptic\.error\(\);\s*setError\(text\);\s*snackbar\.show\(text\);\s*\};/);
    expect(hook.indexOf('setWorking(false);')).toBeLessThan(hook.indexOf('onApproved(approved.message'));
    expect(hook).toMatch(/if \(busyRef\.current\) return;/);
    expect(hook).toContain("t('sc.jira.syncFailedKeepPage', { msg: approved.jiraWarning })");
  });

  it('ScenarioFlow: editor menerima session, onApproved ke run, dan onBusyChange mengisi uploadBusyRef', () => {
    const editorJsx = flow.slice(flow.indexOf('<ScenarioEditorScreen'), flow.indexOf('/>', flow.indexOf('deleteLocked={isDeleteLocked')));
    expect(editorJsx).toContain('session={session}');
    expect(editorJsx).toMatch(/onApproved=\{\(_openMessage, scCreated, scLinked\) => \{\s*onChange\(\{ step: 'run', projectId, fromGenerate: true, scChoice: scCreated \}\);/);
    expect(editorJsx).toMatch(/onBusyChange=\{\(busy\) => \{\s*uploadBusyRef\.current = busy;\s*\}\}/);
    expect(flow).toContain('if (uploadBusyRef.current) return;');
  });

  it('Generate Project membuka editor; tidak ada step review (Requirement 95)', () => {
    expect(flow).toContain("onImported={(importedId) => onChange({ step: 'editor', projectId: importedId })}");
    expect(flow).not.toMatch(/'review'|ScenarioReviewScreen/);
  });
});

describe('batasan berkas baru', () => {
  it('tanpa hex, tanpa literal rgba, dan tanpa Alert', () => {
    for (const src of [...NEW_FILES, editor]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(src).not.toMatch(/\bAlert\b/);
    }
  });
});

describe('kunci i18n editor Draft', () => {
  const KEYS = [
    'sc.editor.approve',
    'sc.draft.more',
    'sc.draft.options.title',
    'sc.draft.options.edit',
    'sc.draft.options.delete',
    'sc.draftInfo.title',
    'sc.draftInfo.back',
    'sc.draftInfo.saved',
    'sc.approve.title',
    'sc.approve.project',
    'sc.approve.product',
    'sc.approve.total',
    'sc.approve.totalValue',
    'sc.approve.message',
    'sc.approve.status',
    'sc.approve.start',
    'sc.approve.loadingA11y',
    'sc.approve.busy',
    'sc.approve.unexpected',
  ];

  it('ada di id dan en dan dipakai kode', () => {
    const code = [editor, ...NEW_FILES].join('\n');
    for (const k of KEYS) {
      expect([k, typeof DICT.id[k], typeof DICT.en[k]]).toEqual([k, 'string', 'string']);
      expect([k, code.includes(`'${k}'`)]).toEqual([k, true]);
    }
  });

  it('teks sesuai mockup', () => {
    expect(DICT.id['sc.approve.title']).toBe('Approve Draft & Mulai Testing?');
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['sc.editor.approve']).toBe('Approve & Continue');
      expect(DICT[lang]['sc.approve.start']).toBe('Approve & Start');
      expect(DICT[lang]['sc.approve.status']).toBe('In Progress');
      expect(DICT[lang]['sc.approve.message']).toContain('({status})');
      expect(DICT[lang]['sc.approve.totalValue']).toBe('{n} Test Cases');
    }
    expect(DICT.id['sc.draft.options.title']).toBe('Opsi Draft');
    expect(DICT.id['sc.draft.options.edit']).toBe('Edit Nama & Info Draft');
    expect(DICT.id['sc.draft.options.delete']).toBe('Delete Draft');
  });

  it('kunci layar Review dihapus kecuali dialog selisih', () => {
    for (const k of Object.keys(DICT.id)) {
      if (k.startsWith('sc.review.')) expect(k.startsWith('sc.review.diff.')).toBe(true);
    }
    for (const gone of ['sc.editor.review', 'ws.crumb.reviewPage', 'sc.review.approve', 'sc.review.nameSave']) {
      expect(DICT.id[gone]).toBeUndefined();
      expect(DICT.en[gone]).toBeUndefined();
    }
  });
});
