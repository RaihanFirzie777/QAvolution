// Phase 11 Part 2 task 23.2 (Requirement 15.1, 15.2, 15.4, 15.5, 15.7): alur "Hapus semua" (startSharedDelete,
// runSharedDeletion) dengan dependensi palsu, ditambah teks progres dan ringkasan.
import { PRODUCT_APPS } from '../../constants/config';
import type { PublishDeps } from '../../services/confluencePublish';
import type { ReadCollaboratorsResult, ReadScMetaResult, ScMeta } from '../../services/scCollab';
import { executeProjectDeletion } from '../../services/scDelete';
import type { DeletionDeps, DeletionReport, RequestProjectDeleteInput, RequestProjectDeleteResult } from '../../services/scDelete';
import type { Project } from '../../types/scenario';
import { createDeleteRequest } from '../../utils/deleteApproval';
import {
  membersOfCollab,
  othersOf,
  planCounts,
  progressText,
  reportLines,
  runSharedDeletion,
  startSharedDelete,
} from '../collabDelete';

const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=100';
const T0 = new Date('2025-03-04T05:06:07.000Z');
const SELF = { pn: '10000001', name: 'Ani' };
const publish = { now: () => T0 } as unknown as PublishDeps;
const jira = { deleteIssue: jest.fn(async () => ({ ok: true as const, value: null })) };

function project(over: Partial<Project> = {}): Project {
  return {
    id: 'P1',
    title: ' Transfer ',
    productId: PRODUCT_APPS[0].id,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: FOLDER,
    status: 'Approved',
    createdAt: T0.toISOString(),
    scPage: { pageId: '555', pageUrl: 'u' },
    jiraTestSetKey: 'QA-1',
    jiraTestKeys: { tc1: 'QA-10', tc2: 'QA-11' },
    ...over,
  };
}

const collab = (members: { pn: string; name: string }[], creator: { pn: string; name: string } | null): (() => Promise<ReadCollaboratorsResult>) => async () => ({
  ok: true,
  members: members.map((m) => ({ ...m, role: 'collaborator' as const, joinedAt: '' })),
  creator,
});
const metaOk = (meta: ScMeta): (() => Promise<ReadMetaResult>) => async () => ({ ok: true, meta });
type ReadMetaResult = ReadScMetaResult;

describe('membersOfCollab dan othersOf', () => {
  it('menggabungkan Pembuat dan collaborator tanpa duplikat PN, nama kosong memakai PN', () => {
    const members = membersOfCollab({
      creator: { pn: '1', name: 'Pembuat' },
      members: [
        { pn: '1', name: 'Pembuat' },
        { pn: '2', name: '' },
        { pn: ' 3 ', name: 'Cici' },
      ],
    });
    expect(members).toEqual([
      { pn: '1', name: 'Pembuat' },
      { pn: '2', name: '2' },
      { pn: '3', name: 'Cici' },
    ]);
    expect(othersOf(members, '1').map((m) => m.pn)).toEqual(['2', '3']);
    expect(othersOf(members, '9')).toHaveLength(3);
  });
});

describe('startSharedDelete', () => {
  const base = { project: project(), tcIds: ['tc1', 'tc2', 'tc3'], self: SELF, newId: () => 'REQ-1' };

  it('gagal membaca collaborator: galat jelas, tidak lanjut (tanpa permintaan dan tanpa baca meta)', async () => {
    const request = jest.fn();
    const readMeta = jest.fn();
    const out = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: async () => ({ ok: false, reason: 'network', message: 'Tidak ada koneksi' }),
      request,
      readMeta,
    });
    expect(out).toEqual({ kind: 'failed', stage: 'collaborators', message: 'Tidak ada koneksi' });
    expect(request).not.toHaveBeenCalled();
    expect(readMeta).not.toHaveBeenCalled();
  });

  it('project tanpa halaman SC: gagal tanpa panggilan jaringan', async () => {
    const readCollab = jest.fn();
    const out = await startSharedDelete({ ...base, project: project({ scPage: undefined }) }, { publish, jira, readCollab });
    expect(out.kind).toBe('failed');
    expect(readCollab).not.toHaveBeenCalled();
  });

  const soloCases: [string, { pn: string; name: string }[], { pn: string; name: string } | null][] = [
    ['tanpa collaborator sama sekali', [], null],
    ['hanya diri sendiri sebagai Pembuat', [], SELF],
    ['hanya diri sendiri sebagai collaborator', [SELF], null],
  ];
  it.each(soloCases)('%s: jalur solo dengan rencana dari dry run (tanpa menghapus apa pun)', async (_name, members, creator) => {
    const request = jest.fn();
    const out = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: collab(members, creator),
      readMeta: metaOk({ testSetKey: null, testKeys: { tc3: 'QA-12' } }),
      request,
    });
    expect(request).not.toHaveBeenCalled();
    expect(jira.deleteIssue).not.toHaveBeenCalled();
    expect(out.kind).toBe('solo');
    if (out.kind !== 'solo') return;
    expect(out.plan.testKeys).toEqual(['QA-10', 'QA-11', 'QA-12']);
    expect(out.plan.testSetKey).toBe('QA-1');
    expect(out.plan.pageId).toBe('555');
    expect(planCounts(out.plan)).toEqual({ tests: 3, testSets: 1 });
  });

  it('solo dengan meta tidak terbaca: gagal pada tahap meta', async () => {
    const out = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: collab([], null),
      readMeta: async () => ({ ok: false, reason: 'network', message: 'putus' }),
    });
    expect(out).toEqual({ kind: 'failed', stage: 'meta', message: 'putus' });
  });

  it('ada collaborator lain: membuat permintaan dengan anggota dari qav.collab dan Pembuat', async () => {
    const calls: RequestProjectDeleteInput[] = [];
    const request = async (_input: unknown, req: RequestProjectDeleteInput): Promise<RequestProjectDeleteResult> => {
      calls.push(req);
      return { ok: true, request: createDeleteRequest(req.members, req.requester, req.projectTitle, req.now, req.id), existing: false };
    };
    const out = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: collab([{ pn: '10000002', name: 'Budi' }, SELF], { pn: '10000003', name: 'Cici' }),
      request,
    });
    expect(out.kind).toBe('requested');
    expect(calls).toHaveLength(1);
    expect(calls[0].projectTitle).toBe('Transfer');
    expect(calls[0].id).toBe('REQ-1');
    expect(calls[0].members.map((m) => m.pn)).toEqual(['10000003', '10000002', '10000001']);
    if (out.kind !== 'requested') return;
    expect(out.request.approvals['10000001'].decision).toBe('approved');
    expect(out.request.approvals['10000002'].decision).toBe('pending');
  });

  it('permintaan aktif yang sudah ada dikembalikan apa adanya (existing true); galat tulis menjadi gagal tahap request', async () => {
    const existing = createDeleteRequest([SELF, { pn: '2', name: 'B' }], SELF, 'Transfer', T0, 'OLD');
    const members = [{ pn: '2', name: 'B' }];
    const reused = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: collab(members, null),
      request: async () => ({ ok: true, request: existing, existing: true }),
    });
    expect(reused).toEqual({ kind: 'requested', request: existing, existing: true });
    const failed = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: collab(members, null),
      request: async () => ({ ok: false, reason: 'error', message: 'konflik' }),
    });
    expect(failed).toEqual({ kind: 'failed', stage: 'request', message: 'konflik' });
  });

  it('tidak pernah throw', async () => {
    const out = await startSharedDelete(base, {
      publish,
      jira,
      readCollab: async () => {
        throw new Error('boom');
      },
    });
    expect(out.kind).toBe('failed');
  });
});

describe('runSharedDeletion', () => {
  const input = { project: project(), tcIds: ['tc1', 'tc2'] };

  it('meta tidak terbaca: tidak memulai penghapusan', async () => {
    const execute = jest.fn();
    const out = await runSharedDeletion(input, {
      publish,
      jira,
      readMeta: async () => ({ ok: false, reason: 'pat', message: 'PAT ditolak' }),
      execute,
    });
    expect(out).toEqual({ ok: false, stage: 'meta', message: 'PAT ditolak' });
    expect(execute).not.toHaveBeenCalled();
  });

  it('membaca meta bila belum ada lalu menjalankan penghapusan dengan meta itu', async () => {
    const execute = jest.fn(executeProjectDeletion);
    const out = await runSharedDeletion(input, {
      publish,
      jira,
      readMeta: metaOk({ testSetKey: null, testKeys: { tc9: 'QA-99' } }),
      execute,
    });
    expect(execute).toHaveBeenCalledTimes(1);
    expect((execute.mock.calls[0][0].meta as ScMeta).testKeys).toEqual({ tc9: 'QA-99' });
    // Halaman tidak bisa dipersiapkan (publish palsu): berhenti pada tahap page setelah Test dan Test Set.
    expect(out.ok).toBe(false);
    if (!out.ok && out.stage !== 'meta') {
      expect(out.report.tests.map((t) => t.key)).toEqual(['QA-10', 'QA-11', 'QA-99']);
      expect(out.report.testSet).toBe('deleted');
    }
  });

  it('meta yang sudah dibaca tidak dibaca ulang; progres diteruskan', async () => {
    const readMeta = jest.fn();
    const onProgress = jest.fn();
    const execute = jest.fn(async (_i: unknown, deps: DeletionDeps) => {
      deps.onProgress?.({ stage: 'tests', done: 1, total: 2, key: 'QA-10' });
      return { ok: true as const, dryRun: false, plan: {} as never, report: {} as never };
    });
    const meta: ScMeta = { testSetKey: null, testKeys: {} };
    const out = await runSharedDeletion({ ...input, meta }, { publish, jira, readMeta, execute, onProgress });
    expect(out.ok).toBe(true);
    expect(readMeta).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledWith({ stage: 'tests', done: 1, total: 2, key: 'QA-10' });
  });
});

describe('teks progres dan ringkasan (kunci i18n)', () => {
  it('progressText per tahap', () => {
    expect(progressText(null)).toEqual({ key: 'cdel.run.start' });
    expect(progressText({ stage: 'tests', done: 3, total: 10 })).toEqual({ key: 'cdel.run.tests', params: { done: 3, total: 10 } });
    expect(progressText({ stage: 'testSet', done: 1, total: 1 }).key).toBe('cdel.run.testSet');
    expect(progressText({ stage: 'page', done: 1, total: 1 }).key).toBe('cdel.run.page');
  });

  it('reportLines menghitung Test, status Test Set dan halaman, dan TC tanpa key', () => {
    const report: DeletionReport = {
      tests: [
        { key: 'A-1', status: 'deleted' },
        { key: 'A-2', status: 'notFound' },
        { key: 'A-3', status: 'failed' },
      ],
      testSet: 'skipped',
      page: 'skipped',
      skippedTcWithoutKey: 2,
      testsNotAttempted: 4,
    };
    expect(reportLines(report)).toEqual([
      { key: 'cdel.report.tests', params: { deleted: 1, gone: 1, failed: 1, left: 4 } },
      { key: 'cdel.report.testSet.skipped' },
      { key: 'cdel.report.page.skipped' },
      { key: 'cdel.report.skippedTc', params: { n: 2 } },
    ]);
    expect(reportLines({ ...report, skippedTcWithoutKey: 0 })).toHaveLength(3);
  });
});
