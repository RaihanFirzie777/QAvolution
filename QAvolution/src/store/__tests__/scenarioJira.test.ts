// Phase 9 task 123.1: tes murni untuk penentuan TC tanpa key Test, format bulan Working Months,
// dan project yang sudah punya Test Set. Klien Jira diganti port palsu, tanpa jaringan.
import type { JiraClient, JiraCreateTestIssueInput } from '../../services/jiraClient';
import type { Project, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { setProjectJiraTestKey, setProjectJiraTestSet } from '../scenario';
import {
  JIRA_MONTH_ABBR,
  JIRA_SYNC_UNEXPECTED_MESSAGE,
  jiraTestSetRowState,
  sanitizeJiraMessage,
  showJiraTestSetRow,
  syncJiraTestsForProject,
  testCasesWithoutJiraTest,
  testSetLinkFor,
  workingMonthsLabel,
} from '../scenarioJira';

function tc(id: string, order: number): ScenarioTestCase {
  return {
    id,
    projectId: 'p1',
    functionName: 'Login',
    name: `Scenario ${order}`,
    testData: '',
    steps: [`langkah ${order}`],
    expectedResult: `hasil ${order}`,
    order,
  };
}

const TCS = [tc('tc-1', 1), tc('tc-2', 2), tc('tc-3', 3)];

type FakeOptions = { epicType?: string; failTestAt?: number; failLink?: boolean };

/**
 * Port palsu untuk klien Jira. Mencatat panggilan tulis. Pembuatan Test gagal pada indeks
 * failTestAt (0-based) bila diisi.
 */
function fakeJira(options: FakeOptions = {}) {
  const calls = {
    getIssue: 0,
    createTestSet: 0,
    link: [] as { epicKey: string; issueKey: string }[],
    createTestIssue: [] as JiraCreateTestIssueInput[],
  };
  let seq = 100;
  const client: JiraClient = {
    async getMyself() {
      return { ok: true, value: { displayName: null } };
    },
    async getIssue(key) {
      calls.getIssue += 1;
      return {
        ok: true,
        value: { key, summary: 'Judul Epic', issueTypeName: options.epicType ?? 'Epic' },
      };
    },
    async listFields() {
      return { ok: true, value: [] };
    },
    async listIssueTypes() {
      return { ok: true, value: [] };
    },
    async listPriorities() {
      return { ok: true, value: [] };
    },
    async listStatuses() {
      return { ok: true, value: [] };
    },
    async createEpic() {
      return { ok: false, error: { kind: 'network' }, message: 'tidak dipakai' };
    },
    async createTestSet() {
      calls.createTestSet += 1;
      seq += 1;
      return { ok: true, value: `SQA-${seq}` };
    },
    async linkIssueToEpic(input) {
      calls.link.push(input);
      if (options.failLink) {
        return {
          ok: false,
          error: { kind: 'http', status: 400, duplicateTitle: false },
          message: 'Jira menolak data yang dikirim',
        };
      }
      return { ok: true, value: null };
    },
    async searchIssues() {
      return { ok: true, value: { total: 0, issues: [] } };
    },
    async searchTestSetsByEpic() {
      return { ok: true, value: [] };
    },
    async listTestsInTestSet(_key, startAt) {
      return { ok: true, value: { total: 0, keys: [], startAt } };
    },
    async countTestsInTestSet() {
      return { ok: true, value: 0 };
    },
    async searchUsers() {
      return { ok: true, value: [] };
    },
    async pickIssues() {
      return { ok: true, value: [] };
    },
    async createDefectIssue() {
      return { ok: true, value: 'SQA-1' };
    },
    async addAttachment() {
      return { ok: true, value: null };
    },
    async getIssueDetail() {
      return { ok: false, error: { kind: 'network' }, message: 'tidak dipakai' };
    },
    async updateIssue() {
      return { ok: true, value: null };
    },
    async deleteIssue() {
      return { ok: true, value: null };
    },
    async createDefectIssues() {
      return { ok: true, created: [], skipped: [] };
    },
    async createTestIssue(input) {
      calls.createTestIssue.push(input);
      const created: { tcId: string; key: string }[] = [];
      for (let i = 0; i < input.testCases.length; i += 1) {
        if (options.failTestAt === i) {
          return {
            ok: false,
            created,
            error: { kind: 'http', status: 500, duplicateTitle: false },
            message: 'Jira gagal',
          };
        }
        seq += 1;
        const key = `SQA-${seq}`;
        created.push({ tcId: input.testCases[i].id, key });
        input.onCreated(input.testCases[i].id, key);
      }
      return { ok: true, created };
    },
  };
  return { client, calls };
}

function hooksSink() {
  const saved = { testSet: [] as string[], linked: 0, tests: [] as { tcId: string; key: string }[] };
  return {
    saved,
    hooks: {
      onTestSetCreated: (key: string) => saved.testSet.push(key),
      onTestSetLinked: () => {
        saved.linked += 1;
      },
      onTestCreated: (tcId: string, key: string) => saved.tests.push({ tcId, key }),
    },
  };
}

function projectWith(
  overrides: Partial<Pick<Project, 'jiraEpicKey' | 'jiraTestSetKey' | 'jiraTestKeys' | 'jiraTestSetLinked'>>,
) {
  return { jiraEpicKey: 'SQABRIMO26-8976', ...overrides };
}

describe('testCasesWithoutJiraTest (Requirement 93.5)', () => {
  it('mengembalikan semua TC bila belum ada key Test sama sekali', () => {
    expect(testCasesWithoutJiraTest(TCS, undefined).map((t) => t.id)).toEqual(['tc-1', 'tc-2', 'tc-3']);
  });

  it('melewati TC yang sudah punya key dan mempertahankan urutan', () => {
    const left = testCasesWithoutJiraTest(TCS, { 'tc-2': 'SQABRIMO26-9002' });
    expect(left.map((t) => t.id)).toEqual(['tc-1', 'tc-3']);
  });

  it('menganggap key kosong atau spasi sebagai belum ada', () => {
    const left = testCasesWithoutJiraTest(TCS, { 'tc-1': '', 'tc-2': 'SQABRIMO26-9002', 'tc-3': '   ' });
    expect(left.map((t) => t.id)).toEqual(['tc-1', 'tc-3']);
  });

  it('mengembalikan daftar kosong bila semua TC sudah punya key', () => {
    expect(testCasesWithoutJiraTest(TCS, { 'tc-1': 'A-1', 'tc-2': 'A-2', 'tc-3': 'A-3' })).toEqual([]);
  });
});

describe('workingMonthsLabel (Requirement 93.2)', () => {
  it('memakai dua digit bulan dan singkatan Inggris untuk ke-12 bulan', () => {
    const expected = [
      '01-Jan', '02-Feb', '03-Mar', '04-Apr', '05-May', '06-Jun',
      '07-Jul', '08-Aug', '09-Sep', '10-Oct', '11-Nov', '12-Dec',
    ];
    const actual = Array.from({ length: 12 }, (_, m) => workingMonthsLabel(new Date(2026, m, 15, 12)));
    expect(actual).toEqual(expected);
  });

  it('daftar singkatan berurutan Jan sampai Dec', () => {
    expect(JIRA_MONTH_ABBR).toEqual([
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ]);
  });
});

describe('syncJiraTestsForProject (Requirement 93.1, 93.5, 93.7)', () => {
  it('project yang sudah punya jiraTestSetKey tidak membuat Test Set lagi', async () => {
    const { client, calls } = fakeJira();
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({ jiraTestSetKey: 'SQABRIMO26-9001' }), testCases: TCS, now: new Date(2026, 11, 1) },
      client,
      hooks,
    );

    expect(out).toEqual({ status: 'done' });
    expect(calls.getIssue).toBe(0);
    expect(calls.createTestSet).toBe(0);
    expect(saved.testSet).toEqual([]);
    expect(calls.createTestIssue).toHaveLength(1);
    expect(calls.createTestIssue[0].testSetKey).toBe('SQABRIMO26-9001');
    expect(calls.createTestIssue[0].workingMonths).toBe('12-Dec');
    expect(saved.tests.map((t) => t.tcId)).toEqual(['tc-1', 'tc-2', 'tc-3']);
  });

  it('link epic kosong dilewati tanpa panggilan Jira', async () => {
    const { client, calls } = fakeJira();
    const { hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: { jiraEpicKey: '  ' }, testCases: TCS, now: new Date() },
      client,
      hooks,
    );

    expect(out).toEqual({ status: 'skipped' });
    expect(calls.getIssue).toBe(0);
    expect(calls.createTestSet).toBe(0);
    expect(calls.createTestIssue).toHaveLength(0);
  });

  it('tipe issue epic bukan Epic menolak tanpa membuat Test Set', async () => {
    const { client, calls } = fakeJira({ epicType: 'Story' });
    const { hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({}), testCases: TCS, now: new Date() },
      client,
      hooks,
    );

    expect(out).toEqual({ status: 'failed', message: 'Jira Xray Epic bukan issue bertipe Epic' });
    expect(calls.createTestSet).toBe(0);
  });

  it('TC yang sudah punya key tidak dikirim lagi, dan key baru disimpan lewat hooks', async () => {
    const { client, calls } = fakeJira();
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      {
        project: projectWith({ jiraTestSetKey: 'SQABRIMO26-9001', jiraTestKeys: { 'tc-1': 'SQABRIMO26-9011' } }),
        testCases: TCS,
        now: new Date(),
      },
      client,
      hooks,
    );

    expect(out).toEqual({ status: 'done' });
    expect(calls.createTestIssue[0].testCases.map((t) => t.id)).toEqual(['tc-2', 'tc-3']);
    expect(saved.tests.map((t) => t.tcId)).toEqual(['tc-2', 'tc-3']);
  });

  it('kegagalan di tengah menyimpan key yang sudah berhasil dan mengembalikan failed', async () => {
    const { client } = fakeJira({ failTestAt: 1 });
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({}), testCases: TCS, now: new Date() },
      client,
      hooks,
    );

    expect(out.status).toBe('failed');
    expect(saved.testSet).toHaveLength(1);
    expect(saved.tests.map((t) => t.tcId)).toEqual(['tc-1']);
  });
});

describe('penautan Test Set ke epic (Requirement 98.1, 98.4)', () => {
  const NOW = new Date(2026, 11, 1);

  it('Test Set baru: key disimpan, lalu ditautkan, lalu Test dibuat', async () => {
    const { client, calls } = fakeJira();
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject({ project: projectWith({}), testCases: TCS, now: NOW }, client, hooks);

    expect(out).toEqual({ status: 'done' });
    expect(saved.testSet).toEqual(['SQA-101']);
    expect(calls.link).toEqual([{ epicKey: 'SQABRIMO26-8976', issueKey: 'SQA-101' }]);
    expect(saved.linked).toBe(1);
    expect(calls.createTestIssue).toHaveLength(1);
  });

  it('link gagal: key Test Set tersimpan, status failed, Test tidak dibuat', async () => {
    const { client, calls } = fakeJira({ failLink: true });
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject({ project: projectWith({}), testCases: TCS, now: NOW }, client, hooks);

    expect(out).toEqual({
      status: 'failed',
      message: 'Menautkan Test Set ke epic: Jira menolak data yang dikirim',
    });
    expect(saved.testSet).toEqual(['SQA-101']);
    expect(saved.linked).toBe(0);
    expect(calls.createTestIssue).toHaveLength(0);
  });

  it('sinkronisasi ulang dengan key tanpa penanda hanya menaut, tanpa Test Set baru, lalu membuat Test', async () => {
    const { client, calls } = fakeJira();
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({ jiraTestSetKey: 'SQABRIMO26-9001' }), testCases: TCS, now: NOW },
      client,
      hooks,
    );

    expect(out).toEqual({ status: 'done' });
    expect(calls.createTestSet).toBe(0);
    expect(calls.getIssue).toBe(0);
    expect(saved.testSet).toEqual([]);
    expect(calls.link).toEqual([{ epicKey: 'SQABRIMO26-8976', issueKey: 'SQABRIMO26-9001' }]);
    expect(saved.linked).toBe(1);
    expect(calls.createTestIssue[0].testSetKey).toBe('SQABRIMO26-9001');
  });

  it('sudah linked: link tidak dipanggil lagi', async () => {
    const { client, calls } = fakeJira();
    const { saved, hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({ jiraTestSetKey: 'SQABRIMO26-9001', jiraTestSetLinked: true }), testCases: TCS, now: NOW },
      client,
      hooks,
    );

    expect(out).toEqual({ status: 'done' });
    expect(calls.link).toHaveLength(0);
    expect(saved.linked).toBe(0);
    expect(calls.createTestIssue).toHaveLength(1);
  });

  it('tombol tampil bila key ada tetapi belum linked, walau semua Test lengkap', () => {
    const keys = { 'tc-1': 'A-1', 'tc-2': 'A-2', 'tc-3': 'A-3' };
    const base = { jiraEpicKey: 'SQABRIMO26-8976', jiraTestSetKey: 'SQABRIMO26-9001', jiraTestKeys: keys };
    expect(jiraTestSetRowState(base, TCS).showCreateButton).toBe(true);
    expect(jiraTestSetRowState({ ...base, jiraTestSetLinked: true }, TCS).showCreateButton).toBe(false);
  });

  it('tombol tampil bila semua key lengkap dan ada SC Page yang belum ditandai ter-update (Requirement 100.5)', () => {
    const keys = { 'tc-1': 'A-1', 'tc-2': 'A-2', 'tc-3': 'A-3' };
    const done = {
      jiraEpicKey: 'SQABRIMO26-8976',
      jiraTestSetKey: 'SQABRIMO26-9001',
      jiraTestSetLinked: true,
      jiraTestKeys: keys,
    };
    const scPage = { pageId: '1', pageUrl: 'https://c/1' };
    expect(jiraTestSetRowState({ ...done, scPage }, TCS).showCreateButton).toBe(true);
    expect(jiraTestSetRowState({ ...done, scPage, jiraScPagePatched: true }, TCS).showCreateButton).toBe(false);
    expect(jiraTestSetRowState(done, TCS).showCreateButton).toBe(false);
    // Tanpa epic tombol tidak tampil walau SC Page belum ter-update.
    expect(jiraTestSetRowState({ ...done, jiraEpicKey: undefined, scPage }, TCS).showCreateButton).toBe(false);
  });
});

describe('testSetLinkFor (Requirement 97.2)', () => {
  it('membentuk tautan Jira dari key Test Set yang terisi', () => {
    expect(testSetLinkFor({ jiraTestSetKey: 'SQABRIMO26-9001' })).toBe(
      'https://jira.bri.co.id/browse/SQABRIMO26-9001',
    );
  });

  it('key kosong atau hanya spasi mengembalikan null', () => {
    expect(testSetLinkFor({ jiraTestSetKey: '' })).toBeNull();
    expect(testSetLinkFor({ jiraTestSetKey: '   ' })).toBeNull();
    expect(testSetLinkFor({})).toBeNull();
  });

  it('project null mengembalikan null', () => {
    expect(testSetLinkFor(null)).toBeNull();
    expect(testSetLinkFor(undefined)).toBeNull();
  });
});

describe('jiraTestSetRowState (Requirement 99.2, 99.3, 99.6)', () => {
  const EPIC = 'SQABRIMO26-8976';

  it('tanpa jiraEpicKey: teks link epic belum diisi dan tombol tidak tampil', () => {
    const state = jiraTestSetRowState({}, TCS);
    expect(state).toEqual({ kind: 'noEpic', url: null, showCreateButton: false });
  });

  it('epic ada tapi Test Set belum ada: belum dibuat dan tombol tampil', () => {
    const state = jiraTestSetRowState({ jiraEpicKey: EPIC }, TCS);
    expect(state.kind).toBe('notCreated');
    expect(state.url).toBeNull();
    expect(state.showCreateButton).toBe(true);
  });

  it('Test Set ada tapi ada TC tanpa key: tautan dan tombol tampil', () => {
    const state = jiraTestSetRowState(
      {
        jiraEpicKey: EPIC,
        jiraTestSetKey: 'SQABRIMO26-9001',
        jiraTestSetLinked: true,
        jiraTestKeys: { 'tc-1': 'A-1' },
      },
      TCS,
    );
    expect(state.kind).toBe('link');
    expect(state.url).toBe('https://jira.bri.co.id/browse/SQABRIMO26-9001');
    expect(state.showCreateButton).toBe(true);
  });

  it('Test Set dan semua Test lengkap: tautan tanpa tombol', () => {
    const state = jiraTestSetRowState(
      {
        jiraEpicKey: EPIC,
        jiraTestSetKey: 'SQABRIMO26-9001',
        jiraTestSetLinked: true,
        jiraTestKeys: { 'tc-1': 'A-1', 'tc-2': 'A-2', 'tc-3': 'A-3' },
      },
      TCS,
    );
    expect(state).toEqual({
      kind: 'link',
      url: 'https://jira.bri.co.id/browse/SQABRIMO26-9001',
      showCreateButton: false,
    });
  });

  it('project null dianggap tanpa epic', () => {
    expect(jiraTestSetRowState(null, TCS).kind).toBe('noEpic');
  });
});

describe('showJiraTestSetRow (Phase 11, Requirement 11)', () => {
  it('project tertaut (scShared) menyembunyikan seluruh baris', () => {
    expect(showJiraTestSetRow({ scShared: true })).toBe(false);
  });

  it('project non-shared tetap menampilkan baris untuk semua kondisi', () => {
    expect(showJiraTestSetRow({})).toBe(true);
    expect(showJiraTestSetRow({ scShared: false })).toBe(true);
    expect(showJiraTestSetRow(null)).toBe(true);
    expect(showJiraTestSetRow(undefined)).toBe(true);
  });

  it('keadaan baris project non-shared tidak berubah (tanpa epic, belum dibuat, sudah dibuat)', () => {
    expect(jiraTestSetRowState({ scShared: false }, TCS)).toEqual({ kind: 'noEpic', url: null, showCreateButton: false });
    expect(jiraTestSetRowState({ jiraEpicKey: 'SQABRIMO26-8976' }, TCS)).toEqual({
      kind: 'notCreated',
      url: null,
      showCreateButton: true,
    });
    expect(
      jiraTestSetRowState(
        {
          jiraEpicKey: 'SQABRIMO26-8976',
          jiraTestSetKey: 'SQABRIMO26-9001',
          jiraTestSetLinked: true,
          jiraTestKeys: { 'tc-1': 'A-1', 'tc-2': 'A-2', 'tc-3': 'A-3' },
        },
        TCS,
      ),
    ).toEqual({ kind: 'link', url: 'https://jira.bri.co.id/browse/SQABRIMO26-9001', showCreateButton: false });
  });
});

describe('pesan gagal sinkronisasi Jira (Requirement 99.1, 99.4)', () => {
  it('memuat nama langkah dan pesan dari klien Jira', async () => {
    const { client } = fakeJira();
    client.createTestSet = async () => ({
      ok: false,
      error: { kind: 'http', status: 400, duplicateTitle: false },
      message: 'Jira menolak field: customfield_10100',
    });
    const { hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({}), testCases: TCS, now: new Date() },
      client,
      hooks,
    );
    expect(out).toEqual({
      status: 'failed',
      message: 'Membuat Test Set: Jira menolak field: customfield_10100',
    });
  });

  it('galat tak terduga dari klien menjadi failed tanpa isi galat', async () => {
    const { client } = fakeJira();
    client.getIssue = async () => {
      throw new Error('Bearer secret-pat-123 gagal');
    };
    const { hooks } = hooksSink();
    const out = await syncJiraTestsForProject(
      { project: projectWith({}), testCases: TCS, now: new Date() },
      client,
      hooks,
    );
    expect(out).toEqual({ status: 'failed', message: JIRA_SYNC_UNEXPECTED_MESSAGE });
  });

  it('sanitizeJiraMessage menyamarkan token Bearer dan pat=', () => {
    const clean = sanitizeJiraMessage('gagal Bearer abc123 dan pat=xyz789 selesai');
    expect(clean).not.toContain('abc123');
    expect(clean).not.toContain('xyz789');
  });
});

describe('commit berurutan Test Set lalu Test dari state yang sama (Requirement 99.5)', () => {
  it('key Test Set tidak hilang saat key Test ditulis setelahnya dari hasil commit sebelumnya', () => {
    const base = {
      projects: [{ id: 'p1', jiraEpicKey: 'SQABRIMO26-8976' }],
    } as unknown as AppState;
    const s1 = setProjectJiraTestSet(base, 'p1', 'SQA-1');
    const s2 = setProjectJiraTestKey(s1, 'p1', 'tc-1', 'SQA-2');
    const s3 = setProjectJiraTestKey(s2, 'p1', 'tc-2', 'SQA-3');
    expect(s3.projects[0]).toMatchObject({
      jiraTestSetKey: 'SQA-1',
      jiraTestKeys: { 'tc-1': 'SQA-2', 'tc-2': 'SQA-3' },
    });
  });
});
