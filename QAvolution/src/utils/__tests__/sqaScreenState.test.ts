// Phase 11 Part 4 task 36.3: logika murni layar SQA Generate, tes sumber layar dan Workspace, dan kamus.
// Pola tes yang ada (tanpa react-native-testing-library).
// **Validates: Requirements 27.1, 27.5, 27.6, 28.1, 28.2, 28.3, 28.4**
import * as fs from 'fs';
import * as path from 'path';
import * as fc from 'fast-check';

import { PRODUCT_APPS } from '../../constants/config';
import { MODULES, DICT } from '../../i18n/locales';
import { PUBLISH_MESSAGES } from '../../services/confluencePublish';
import { SQA_RUN_KEYS, SQA_STEPS } from '../../services/sqaGenerate';
import type { SqaFailReason, SqaGenerateFail, SqaGenerateOk, SqaKeys, SqaStep } from '../../services/sqaGenerate';
import { createEmptyState } from '../../services/workspaceStorage';
import { createProjectFromSharedPage } from '../../store/scenarioSharedImport';
import type { ParsedScTc } from '../confluenceTcParse';
import { SQA_ERROR_KEYS, suggestProjectKey } from '../sqaGenerate';
import {
  SQA_STEP_LABEL_KEYS,
  SQA_STEP_STATUS_KEYS,
  applyStepEvent,
  canGenerate,
  failureView,
  formState,
  hasCreatedKeys,
  initialKeyField,
  initialStepStatuses,
  isPreRunFailure,
  keyFieldAfterEdit,
  keyFieldAfterProduct,
  projectFailKey,
  sqaBrowseUrl,
  sqaProjectInput,
  stepStatusesOf,
  tcsWithSqaKeys,
  type SqaKeyField,
} from '../sqaScreenState';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const screen = read('screens/SqaGenerateScreen.tsx');
const ws = read('screens/WorkspaceScreen.tsx');

const NOW = new Date(2026, 5, 1);
const EMPTY_KEYS: SqaKeys = { epicKey: null, testSetKey: null, linked: false, testKeys: {} };
const ALL_REASONS: SqaFailReason[] = [
  'invalidKey',
  'invalidLink',
  'jiraPatMissing',
  'readFailed',
  'noTestCases',
  'alreadySqa',
  'jiraFailed',
  'confluenceFailed',
  'busy',
  'unexpected',
];

function tc(n: number, over: Partial<ParsedScTc> = {}): ParsedScTc {
  return {
    position: n,
    testCaseNo: n,
    jiraKey: null,
    functionName: `Fungsi ${n}`,
    name: `Skenario ${n}`,
    testData: '',
    steps: ['Buka'],
    expectedResult: `Hasil ${n}`,
    result: null,
    complete: true,
    ...over,
  };
}

function failOf(over: Partial<SqaGenerateFail> = {}): SqaGenerateFail {
  return {
    ok: false,
    failedStep: 'epic',
    reason: 'jiraFailed',
    message: 'Jira menolak',
    keys: { ...EMPTY_KEYS, testKeys: {} },
    completedSteps: ['read'],
    page: null,
    ...over,
  };
}

const PAGE = {
  pageId: '777',
  pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=777',
  baseUrl: 'https://confluence.bri.co.id',
  parentId: '700',
  title: 'SC - Transfer',
  epicTitle: 'Transfer',
  tcs: [tc(1), tc(2, { result: 'Pass' }), tc(3)],
};

function okOf(): SqaGenerateOk {
  return {
    ok: true,
    keys: {
      epicKey: 'SQABRIMO26-1',
      testSetKey: 'SQABRIMO26-2',
      linked: true,
      testKeys: { 'tc-1': 'SQABRIMO26-3', 'tc-2': 'SQABRIMO26-4', 'tc-3': 'SQABRIMO26-5' },
    },
    page: PAGE,
    completedSteps: [...SQA_STEPS],
    missingMacros: [],
  };
}

describe('progres per langkah', () => {
  it('awal: semua langkah menunggu, urut SQA_STEPS, dengan label dan status di kamus', () => {
    const s = initialStepStatuses();
    expect(Object.keys(s)).toEqual([...SQA_STEPS]);
    expect(Object.values(s).every((v) => v === 'pending')).toBe(true);
    for (const key of [...Object.values(SQA_STEP_LABEL_KEYS), ...Object.values(SQA_STEP_STATUS_KEYS)]) {
      expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
    }
  });

  it('properti: urutan kejadian onStep menghasilkan status terakhir per langkah tanpa mengubah masukan', () => {
    const ev = fc.record({ step: fc.constantFrom<SqaStep>(...SQA_STEPS), status: fc.constantFrom<'running' | 'done'>('running', 'done') });
    fc.assert(
      fc.property(fc.array(ev, { maxLength: 30 }), (events) => {
        const start = initialStepStatuses();
        const snapshot = { ...start };
        const end = events.reduce((acc, e) => applyStepEvent(acc, e.step, e.status), start);
        expect(start).toEqual(snapshot);
        for (const step of SQA_STEPS) {
          const last = [...events].reverse().find((e) => e.step === step);
          expect(end[step]).toBe(last ? last.status : 'pending');
        }
      }),
    );
  });

  it('hasil sukses: semua selesai; gagal: langkah gagal ditandai, sebelumnya selesai, sisanya menunggu', () => {
    expect(Object.values(stepStatusesOf(okOf())).every((v) => v === 'done')).toBe(true);
    const s = stepStatusesOf(failOf({ failedStep: 'tests', completedSteps: ['read', 'epic', 'testSet', 'link'] }));
    expect(s).toEqual({ read: 'done', epic: 'done', testSet: 'done', link: 'done', tests: 'failed', page: 'pending', meta: 'pending' });
  });

  it('kegagalan sebelum berjalan (key, link, PAT Jira, busy) tidak menandai langkah gagal', () => {
    for (const reason of ['invalidKey', 'invalidLink', 'jiraPatMissing', 'busy'] as const) {
      expect(isPreRunFailure(reason)).toBe(true);
      const s = stepStatusesOf(failOf({ reason, failedStep: 'read', completedSteps: [] }));
      expect(Object.values(s).every((v) => v === 'pending')).toBe(true);
    }
    expect(isPreRunFailure('readFailed')).toBe(false);
  });
});

describe('pesan galat per kasus', () => {
  it('key dan link tidak valid tampil di kolom, tanpa Coba lagi', () => {
    expect(failureView(failOf({ reason: 'invalidKey', message: SQA_ERROR_KEYS.keyInvalid }))).toMatchObject({
      field: 'key',
      canRetry: false,
      messageIsKey: true,
    });
    expect(failureView(failOf({ reason: 'invalidLink', message: SQA_ERROR_KEYS.linkBlank }))).toMatchObject({
      field: 'link',
      canRetry: false,
    });
  });

  it('PAT Jira kosong mengarahkan ke Profile; PAT Confluence kosong atau ditolak juga', () => {
    expect(failureView(failOf({ reason: 'jiraPatMissing', message: SQA_RUN_KEYS.jiraPatMissing }))).toMatchObject({
      field: null,
      titleKey: 'sqa.fail.jiraPat.title',
      toProfile: 'jira',
      canRetry: false,
    });
    for (const message of [PUBLISH_MESSAGES.patMissing, PUBLISH_MESSAGES.patRejected]) {
      expect(failureView(failOf({ reason: 'readFailed', message }))).toMatchObject({
        titleKey: 'sqa.fail.confluencePat.title',
        toProfile: 'confluence',
        canRetry: false,
        messageIsKey: false,
      });
    }
  });

  it('halaman ber-SQA dan tanpa TC ditolak tanpa Coba lagi; akses Confluence gagal dapat dicoba lagi', () => {
    expect(failureView(failOf({ reason: 'alreadySqa', message: SQA_ERROR_KEYS.alreadySqa }))).toMatchObject({
      titleKey: 'sqa.fail.alreadySqa.title',
      canRetry: false,
    });
    expect(failureView(failOf({ reason: 'noTestCases', message: SQA_ERROR_KEYS.noTestCases }))).toMatchObject({
      titleKey: 'sqa.fail.noTestCases.title',
      canRetry: false,
    });
    expect(failureView(failOf({ reason: 'readFailed', message: 'Halaman tidak ditemukan' }))).toMatchObject({
      titleKey: 'sqa.fail.read.title',
      canRetry: true,
      messageIsKey: false,
    });
  });

  it('gagal di langkah Jira, Confluence, atau tak terduga: judul langkah dan Coba lagi', () => {
    for (const reason of ['jiraFailed', 'confluenceFailed', 'unexpected'] as const) {
      expect(failureView(failOf({ reason }))).toMatchObject({ titleKey: 'sqa.fail.step.title', canRetry: true });
    }
  });

  it('setiap alasan menghasilkan judul (bila ada) yang ada di kamus id dan en', () => {
    for (const reason of ALL_REASONS) {
      const v = failureView(failOf({ reason }));
      if (v.titleKey !== null) expect([v.titleKey, typeof DICT.id[v.titleKey], typeof DICT.en[v.titleKey]]).toEqual([v.titleKey, 'string', 'string']);
    }
  });
});

describe('kolom Project_Key_SQA', () => {
  it('saran dari produk aktif dan tahun berjalan; tanpa produk kosong', () => {
    expect(initialKeyField('brimo', NOW)).toEqual({ value: 'SQABRIMO26', edited: false });
    expect(initialKeyField(null, NOW)).toEqual({ value: '', edited: false });
  });

  it('ganti produk sebelum edit mengikuti saran; setelah edit tidak ditimpa; dikosongkan kembali ke saran', () => {
    const f0 = initialKeyField('brimo', NOW);
    expect(keyFieldAfterProduct(f0, 'qita', NOW)).toEqual({ value: 'SQAQITA26', edited: false });
    const edited = keyFieldAfterEdit('SQAXYZ26');
    expect(keyFieldAfterProduct(edited, 'qita', NOW)).toBe(edited);
    expect(keyFieldAfterEdit('  ')).toEqual({ value: '  ', edited: false });
    expect(keyFieldAfterProduct(keyFieldAfterEdit(''), 'brilink', NOW)).toEqual({ value: 'SQABRILINK26', edited: false });
  });

  it('properti: key yang diedit (tidak kosong) tidak pernah ditimpa oleh pergantian produk apa pun', () => {
    const ids = PRODUCT_APPS.map((p) => p.id);
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }).filter((s) => s.trim() !== ''),
        fc.array(fc.constantFrom(...ids), { maxLength: 10 }),
        (text, products) => {
          let f: SqaKeyField = keyFieldAfterEdit(text);
          for (const p of products) f = keyFieldAfterProduct(f, p, NOW);
          expect(f).toEqual({ value: text, edited: true });
        },
      ),
    );
  });

  it('properti: tanpa edit, kolom selalu sama dengan saran produk terakhir', () => {
    const ids = PRODUCT_APPS.map((p) => p.id);
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...ids), { minLength: 1, maxLength: 10 }), (products) => {
        let f = initialKeyField(null, NOW);
        for (const p of products) f = keyFieldAfterProduct(f, p, NOW);
        expect(f.value).toBe(suggestProjectKey(products[products.length - 1], NOW));
      }),
    );
  });
});

describe('kunci form dan tombol', () => {
  it('form: input terbuka, Generate tampil; berjalan: semua terkunci; selesai: link dan key terkunci, produk bebas', () => {
    expect(formState('form', null)).toEqual({ inputsLocked: false, productLocked: false, showGenerate: true, showRetry: false });
    expect(formState('running', null)).toEqual({ inputsLocked: true, productLocked: true, showGenerate: true, showRetry: false });
    expect(formState('done', null)).toEqual({ inputsLocked: true, productLocked: false, showGenerate: false, showRetry: false });
  });

  it('gagal dengan key yang sudah dibuat: link dan key dikunci, hanya Coba lagi', () => {
    const f = failOf({ keys: { ...EMPTY_KEYS, epicKey: 'SQABRIMO26-1', testKeys: {} } });
    expect(hasCreatedKeys(f.keys)).toBe(true);
    expect(formState('failed', f)).toEqual({ inputsLocked: true, productLocked: false, showGenerate: false, showRetry: true });
  });

  it('gagal tanpa key: input terbuka; Coba lagi bila dapat dicoba, selain itu Generate', () => {
    expect(formState('failed', failOf())).toMatchObject({ inputsLocked: false, showRetry: true, showGenerate: false });
    const pat = failOf({ reason: 'jiraPatMissing', message: SQA_RUN_KEYS.jiraPatMissing });
    expect(formState('failed', pat)).toMatchObject({ inputsLocked: false, showRetry: false, showGenerate: true });
  });

  it('Generate butuh link dan key terisi dan tidak sedang berjalan', () => {
    expect(canGenerate({ link: 'x', key: 'K', running: false })).toBe(true);
    expect(canGenerate({ link: ' ', key: 'K', running: false })).toBe(false);
    expect(canGenerate({ link: 'x', key: '', running: false })).toBe(false);
    expect(canGenerate({ link: 'x', key: 'K', running: true })).toBe(false);
  });
});

describe('hasil dan "Buat project di Workspace"', () => {
  it('tautan Jira per key', () => {
    expect(sqaBrowseUrl('SQABRIMO26-1')).toBe('https://jira.bri.co.id/browse/SQABRIMO26-1');
  });

  it('tcsWithSqaKeys mengisi jiraKey dari tc-<position> tanpa mengubah masukan', () => {
    const tcs = [tc(1), tc(2), tc(3, { jiraKey: 'OLD-1' })];
    const out = tcsWithSqaKeys(tcs, { 'tc-1': 'K-1', 'tc-2': ' K-2 ' });
    expect(out.map((x) => x.jiraKey)).toEqual(['K-1', 'K-2', 'OLD-1']);
    expect(tcs.map((x) => x.jiraKey)).toEqual([null, null, 'OLD-1']);
  });

  it('sqaProjectInput: mode pembuat dengan key Epic, Test Set, tertaut, dan halaman sudah ditulis', () => {
    const input = sqaProjectInput(okOf(), 'brimo');
    expect(input).toMatchObject({
      productId: 'brimo',
      title: 'Transfer',
      page: { pageId: '777', pageUrl: PAGE.pageUrl, parentId: '700', baseUrl: PAGE.baseUrl },
      asCreator: true,
      jiraEpicKey: 'SQABRIMO26-1',
      jiraTestSetKey: 'SQABRIMO26-2',
      jiraTestSetLinked: true,
      jiraScPagePatched: true,
    });
    expect(input.tcs.map((x) => x.jiraKey)).toEqual(['SQABRIMO26-3', 'SQABRIMO26-4', 'SQABRIMO26-5']);
  });

  it('project dari hasil: Approved tanpa scShared, jiraTestKeys per TC; pageId sama dibuka tanpa duplikasi', () => {
    const seed = { counter: 0, now: NOW.getTime() };
    const first = createProjectFromSharedPage(createEmptyState(), sqaProjectInput(okOf(), 'brimo'), NOW, seed);
    if (!first.result.ok) throw new Error('expected ok');
    const projectId = first.result.projectId;
    const project = first.state.projects.find((p) => p.id === projectId);
    expect(project).toMatchObject({
      status: 'Approved',
      jiraEpicKey: 'SQABRIMO26-1',
      jiraTestSetKey: 'SQABRIMO26-2',
      jiraTestSetLinked: true,
      jiraScPagePatched: true,
      confluenceFolderUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=700',
    });
    expect(project && 'scShared' in project).toBe(false);
    const cases = first.state.scenarioTestCases.filter((c) => c.projectId === projectId);
    expect(project?.jiraTestKeys).toEqual({
      [cases[0].id]: 'SQABRIMO26-3',
      [cases[1].id]: 'SQABRIMO26-4',
      [cases[2].id]: 'SQABRIMO26-5',
    });
    const again = createProjectFromSharedPage(first.state, sqaProjectInput(okOf(), 'brimo'), NOW, seed);
    expect(again.result).toEqual({ ok: true, projectId, existing: true });
    expect(again.state).toBe(first.state);
  });

  it('alasan penolakan project dipetakan ke kunci yang ada di kamus', () => {
    for (const reason of ['notSc', 'incomplete', 'product', 'title', 'loading'] as const) {
      const key = projectFailKey(reason);
      expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
    }
  });
});

describe('SqaGenerateScreen sumber', () => {
  it('kolom link dengan Tempel (getStringAsync), produk dari PRODUCT_APPS dengan bawaan produk aktif, key, Generate', () => {
    expect(screen).toContain("import { getStringAsync } from 'expo-clipboard'");
    expect(screen).toContain('text = await getStringAsync();');
    expect(screen).toContain("label={t('sqa.paste')}");
    expect(screen).toContain('PRODUCT_APPS.map((app) => (');
    expect(screen).toContain('initialImportProductId(state.activeProductId, PRODUCT_APPS)');
    expect(screen).toContain('initialKeyField(productId, new Date())');
    expect(screen).toContain('keyFieldAfterProduct(f, id, new Date())');
    expect(screen).toContain('setKeyField(keyFieldAfterEdit(value))');
    expect(screen).toContain("label={t('sqa.generate')}");
  });

  it('CoachTarget sqa.link, sqa.key, dan sqa.generate terpasang', () => {
    for (const id of ['sqa.link', 'sqa.key', 'sqa.generate']) expect(screen).toContain(`<CoachTarget id="${id}">`);
  });

  it('input dikunci saat berjalan dan progres dari onStep dan SQA_STEPS', () => {
    expect(screen).toContain('editable={!form.inputsLocked}');
    expect(screen).toContain('disabled={form.productLocked}');
    expect(screen).toContain('applyStepEvent(prev, step, status)');
    expect(screen).toContain('SQA_STEPS.map((step) =>');
    expect(screen).toContain('setSteps(stepStatusesOf(out))');
  });

  it('Coba lagi memakai resumeOf dari hasil gagal terakhir', () => {
    expect(screen).toContain('void run(resumeOf(lastFail));');
    expect(screen).toContain("label={t('sqa.retry')}");
    expect(screen).toContain('{form.showRetry ? (');
  });

  it('back saat berjalan diblokir (entri OverlayStack dipasang ulang), tanpa Alert.alert', () => {
    expect(screen).toContain('useBackClosable(true, onBlocked)');
    expect(screen).toContain('{running ? <BackBlock key={blockTick} onBlocked={blockedBack} /> : null}');
    expect(screen).toMatch(/function handleBack\(\) \{\s*if \(runningRef\.current\) \{/);
    expect(screen).not.toContain('Alert.alert');
    expect(screen).toContain('setOperationBusy(SQA_BUSY_NAME, true)');
  });

  it('ringkasan: key Epic, Test Set, jumlah Test, tautan Jira, dan dua tombol hasil', () => {
    expect(screen).toContain("'sqa.result.epic'");
    expect(screen).toContain("'sqa.result.testSet'");
    expect(screen).toContain("t('sqa.result.tests')");
    expect(screen).toContain('Linking.openURL(sqaBrowseUrl(key))');
    expect(screen).toContain("label={t('sqa.result.createProject')}");
    expect(screen).toContain("label={t('sqa.result.jiraOnly')}");
    expect(screen).toContain('createProjectFromSharedPage(sqaProjectInput(result, productId))');
    expect(screen).toMatch(/if \(onOpenProject\) onOpenProject\(created\.projectId\);\s*else onBack\(\);/);
    expect(screen).toMatch(/function finishJiraOnly\(\) \{\s*onBack\(\);\s*\}/);
  });

  it('pesan klien diterjemahkan dengan tm, kunci sqa.* dengan t', () => {
    expect(screen).toContain('fail.messageIsKey ? t(fail.message) : tm(fail.message)');
  });

  it('semua kunci t() literal di layar ada di id dan en', () => {
    const keys = [...screen.matchAll(/t\('([a-z][\w.]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
  });
});

describe('WorkspaceScreen merender SQA Generate saat sqaOpen', () => {
  it('sub-layar dengan session, back ke Workspace, dan onOpenProject diteruskan', () => {
    expect(ws).toContain("import SqaGenerateScreen from './SqaGenerateScreen'");
    expect(ws).toContain('if (sqaOpen && session !== null) {');
    expect(ws).toContain('onBack={() => setSqaOpen(false)}');
    expect(ws).toMatch(/setSqaOpen\(false\);\s*onOpenProject\(projectId\);/);
    expect(ws).not.toContain('TODO(36.3)');
  });
});

describe('kamus sqa (Requirement 28.4)', () => {
  it('kunci id dan en identik', () => {
    expect(Object.keys(MODULES.sqa.en).sort()).toEqual(Object.keys(MODULES.sqa.id).sort());
  });
});
