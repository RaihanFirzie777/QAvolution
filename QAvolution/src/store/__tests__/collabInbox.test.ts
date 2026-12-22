// Phase 11 Part 2 task 23.2 (Requirement 15.3, 15.4, 15.6): kotak masuk persetujuan hapus project.
// Fungsi murni (urutan, penanda dilihat) dan checkDeleteRequests dengan pembaca dan probe palsu.
import { PRODUCT_APPS } from '../../constants/config';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../../services/confluence';
import type { PublishDeps } from '../../services/confluencePublish';
import type { ReadDeleteRequestResult } from '../../services/scDelete';
import type { Project } from '../../types/scenario';
import { createDeleteRequest, decide } from '../../utils/deleteApproval';
import type { DeleteRequest } from '../../utils/deleteApproval';
import {
  checkDeleteRequests,
  createInboxMemory,
  createSeenTracker,
  filterUnseen,
  inboxEligible,
  inboxItemKey,
  inboxPriority,
  probeScPage,
  rejecterOf,
  sortInbox,
} from '../collabInbox';
import type { InboxItem, InboxKind } from '../collabInbox';

const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=100';
const T0 = new Date('2025-03-04T05:06:07.000Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const DAY = 24 * 60 * 60 * 1000;
const A = { pn: '10000001', name: 'Ani' };
const B = { pn: '10000002', name: 'Budi' };
const C = { pn: '10000003', name: 'Cici' };

function project(over: Partial<Project> = {}): Project {
  return {
    id: 'P1',
    title: 'Transfer',
    productId: PRODUCT_APPS[0].id,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: FOLDER,
    status: 'Approved',
    createdAt: T0.toISOString(),
    scPage: { pageId: '555', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=555' },
    scShared: true,
    ...over,
  };
}

const publishAt = (now: Date): PublishDeps => ({ now: () => now }) as unknown as PublishDeps;
const request = (over: { id?: string; requester?: typeof A } = {}): DeleteRequest =>
  createDeleteRequest([A, B, C], over.requester ?? A, 'Transfer', T0, over.id ?? 'R1');
const readOk = (r: DeleteRequest | null) => async (): Promise<ReadDeleteRequestResult> => ({ ok: true, request: r });
const kinds = (items: InboxItem[]) => items.map((i) => i.kind);

describe('inboxPriority dan sortInbox (murni)', () => {
  it('urutan prioritas: keputusan, eksekusi, dihapus orang lain, ditolak, kedaluwarsa', () => {
    const order: InboxKind[] = ['approvalNeeded', 'readyToExecute', 'deletedByOther', 'rejected', 'expired'];
    expect(order.map(inboxPriority)).toEqual([0, 1, 2, 3, 4]);
  });

  it('mengurutkan menurut prioritas lalu permintaan terbaru, tanpa mengubah masukan', () => {
    const older = createDeleteRequest([A, B], A, 'X', T0, 'old');
    const newer = createDeleteRequest([A, B], A, 'X', at(1000), 'new');
    const input: InboxItem[] = [
      { kind: 'expired', projectId: 'p1', request: older },
      { kind: 'approvalNeeded', projectId: 'p2', request: older },
      { kind: 'deletedByOther', projectId: 'p3', byName: 'Ani' },
      { kind: 'approvalNeeded', projectId: 'p4', request: newer },
    ];
    const copy = [...input];
    const sorted = sortInbox(input);
    expect(input).toEqual(copy);
    expect(sorted.map((i) => i.projectId)).toEqual(['p4', 'p2', 'p3', 'p1']);
  });
});

describe('penanda dilihat (di memori)', () => {
  it('kunci memuat projectId, id permintaan, dan status', () => {
    const r = request();
    expect(inboxItemKey({ kind: 'rejected', projectId: 'p1', request: r })).toBe('p1|R1|rejected');
    expect(inboxItemKey({ kind: 'approvalNeeded', projectId: 'p1', request: r })).toBe('p1|R1|pending');
    expect(inboxItemKey({ kind: 'deletedByOther', projectId: 'p1', byName: '' })).toBe('p1|page|deleted');
  });

  it('item sekali-tampil yang sudah dilihat dibuang; yang menunggu keputusan tetap ada', () => {
    const r = request();
    const rejected: InboxItem = { kind: 'rejected', projectId: 'p1', request: r };
    const pending: InboxItem = { kind: 'approvalNeeded', projectId: 'p1', request: r };
    const seen = createSeenTracker();
    expect(filterUnseen([rejected, pending], seen)).toHaveLength(2);
    seen.mark(inboxItemKey(rejected));
    seen.mark(inboxItemKey(pending));
    expect(kinds(filterUnseen([rejected, pending], seen))).toEqual(['approvalNeeded']);
    seen.clear();
    expect(filterUnseen([rejected], seen)).toHaveLength(1);
  });

  it('rejecterOf memberi nama penolak, atau null bila tidak ada', () => {
    const r = request();
    expect(rejecterOf(r)).toBeNull();
    expect(rejecterOf(decide(r, B.pn, 'rejected', at(1000)))).toBe('Budi');
  });
});

describe('inboxEligible', () => {
  it('hanya project ber-SC Page, bukan Completed, yang tertaut atau sudah punya collaborator', () => {
    expect(inboxEligible(project())).toBe(true);
    expect(inboxEligible(project({ scShared: undefined, collaborators: [{ pn: '1', name: 'A', role: 'creator', joinedAt: '' }] }))).toBe(true);
    expect(inboxEligible(project({ scShared: undefined }))).toBe(false);
    expect(inboxEligible(project({ status: 'Completed' }))).toBe(false);
    expect(inboxEligible(project({ scPage: undefined }))).toBe(false);
  });
});

describe('checkDeleteRequests', () => {
  it('approvalNeeded untuk anggota yang belum memutuskan, dan hilang setelah dia memutuskan', async () => {
    const r = request();
    const publish = publishAt(at(1000));
    const first = await checkDeleteRequests([project()], { personalNumber: B.pn }, { publish, read: readOk(r) });
    expect(first.items).toEqual([{ kind: 'approvalNeeded', projectId: 'P1', request: r }]);
    expect(first.requests.P1).toBe(r);

    const decided = decide(r, B.pn, 'approved', at(1000));
    const second = await checkDeleteRequests([project()], { personalNumber: B.pn }, { publish, read: readOk(decided) });
    expect(second.items).toEqual([]);
  });

  it('pengaju tidak mendapat approvalNeeded untuk permintaannya sendiri', async () => {
    const out = await checkDeleteRequests([project()], { personalNumber: A.pn }, { publish: publishAt(at(1000)), read: readOk(request()) });
    expect(out.items).toEqual([]);
  });

  it('readyToExecute hanya untuk pengaju setelah semua setuju', async () => {
    let r = request();
    r = decide(r, B.pn, 'approved', at(1000));
    r = decide(r, C.pn, 'approved', at(2000));
    const publish = publishAt(at(3000));
    const forRequester = await checkDeleteRequests([project()], { personalNumber: A.pn }, { publish, read: readOk(r) });
    expect(forRequester.items).toEqual([{ kind: 'readyToExecute', projectId: 'P1', request: r }]);
    const forOther = await checkDeleteRequests([project()], { personalNumber: B.pn }, { publish, read: readOk(r) });
    expect(forOther.items).toEqual([]);
  });

  it('rejected untuk pengaju saja, sekali tampil setelah ditandai dilihat', async () => {
    const r = decide(request(), B.pn, 'rejected', at(1000));
    const memory = createInboxMemory();
    const deps = { publish: publishAt(at(2000)), read: readOk(r), memory };
    const first = await checkDeleteRequests([project()], { personalNumber: A.pn }, deps);
    expect(kinds(first.items)).toEqual(['rejected']);
    expect(kinds((await checkDeleteRequests([project()], { personalNumber: C.pn }, deps)).items)).toEqual([]);
    memory.seen.mark(inboxItemKey(first.items[0]));
    expect((await checkDeleteRequests([project()], { personalNumber: A.pn }, deps)).items).toEqual([]);
  });

  it('expired untuk pengaju bila melewati batas waktu 7 hari', async () => {
    const r = request();
    const late = publishAt(at(7 * DAY + 1));
    expect(kinds((await checkDeleteRequests([project()], { personalNumber: A.pn }, { publish: late, read: readOk(r) })).items)).toEqual(['expired']);
    expect((await checkDeleteRequests([project()], { personalNumber: B.pn }, { publish: late, read: readOk(r) })).items).toEqual([]);
  });

  it('deletedByOther hanya bila halaman pasti tidak ada (notFound), dengan nama pengaju terakhir yang terlihat', async () => {
    const memory = createInboxMemory();
    const pn = { personalNumber: B.pn };
    const publish = publishAt(at(1000));
    // Permintaan terlihat dahulu: nama pengaju diingat.
    await checkDeleteRequests([project()], pn, { publish, read: readOk(request()), memory });
    let probeResult: 'exists' | 'notFound' | 'unknown' = 'notFound';
    const probe = jest.fn(async () => probeResult);
    const deps = { publish, read: readOk(null), probe, memory, probeIntervalMs: 0 };

    const out = await checkDeleteRequests([project()], pn, deps);
    expect(out.items).toEqual([{ kind: 'deletedByOther', projectId: 'P1', byName: 'Ani' }]);

    probeResult = 'unknown';
    expect((await checkDeleteRequests([project()], pn, deps)).items).toEqual([]);
    probeResult = 'exists';
    expect((await checkDeleteRequests([project()], pn, deps)).items).toEqual([]);
  });

  it('galat baca (jaringan, PAT, notFound dari persiapan link) tidak menghasilkan item dan dihitung sebagai galat', async () => {
    const probe = jest.fn(async () => 'notFound' as const);
    const read = async (): Promise<ReadDeleteRequestResult> => ({ ok: false, reason: 'notFound', message: 'x' });
    const out = await checkDeleteRequests([project()], { personalNumber: B.pn }, { publish: publishAt(T0), read, probe });
    expect(out).toMatchObject({ items: [], checked: 1, errors: 1, requests: {} });
    expect(probe).not.toHaveBeenCalled();
    const thrown = async (): Promise<ReadDeleteRequestResult> => {
      throw new Error('boom');
    };
    expect((await checkDeleteRequests([project()], { personalNumber: B.pn }, { publish: publishAt(T0), read: thrown })).errors).toBe(1);
  });

  it('probe dibatasi jedanya, dan hasil terakhir dipakai ulang selama jeda', async () => {
    const probe = jest.fn(async () => 'notFound' as const);
    const memory = createInboxMemory();
    let now = T0;
    const publish = { now: () => now } as unknown as PublishDeps;
    const deps = { publish, read: readOk(null), probe, memory };
    const first = await checkDeleteRequests([project()], { personalNumber: B.pn }, deps);
    now = at(30_000);
    const second = await checkDeleteRequests([project()], { personalNumber: B.pn }, deps);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(kinds(first.items)).toEqual(['deletedByOther']);
    expect(kinds(second.items)).toEqual(['deletedByOther']);
    now = at(3 * 60_000);
    await checkDeleteRequests([project()], { personalNumber: B.pn }, deps);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('melewati project yang tidak memenuhi syarat tanpa membaca', async () => {
    const read = jest.fn(readOk(request()));
    const projects = [project({ id: 'done', status: 'Completed' }), project({ id: 'own', scShared: undefined }), project({ id: 'nopage', scPage: undefined })];
    const out = await checkDeleteRequests(projects, { personalNumber: B.pn }, { publish: publishAt(T0), read });
    expect(read).not.toHaveBeenCalled();
    expect(out).toMatchObject({ items: [], checked: 0, errors: 0 });
  });

  it('memeriksa satu project demi satu dan mengurutkan hasil menurut prioritas', async () => {
    const pending = request({ id: 'R-pending' });
    const rejected = decide(request({ id: 'R-rej' }), B.pn, 'rejected', at(1000));
    const byProject: Record<string, DeleteRequest> = { p1: rejected, p2: pending };
    let active = 0;
    let maxActive = 0;
    const read = async (input: { pageId: string }): Promise<ReadDeleteRequestResult> => {
      active++;
      maxActive = Math.max(maxActive, active);
      await Promise.resolve();
      active--;
      return { ok: true, request: byProject[input.pageId === '1' ? 'p1' : 'p2'] };
    };
    const projects = [
      project({ id: 'p1', scPage: { pageId: '1', pageUrl: 'u' } }),
      project({ id: 'p2', scPage: { pageId: '2', pageUrl: 'u' } }),
    ];
    // Pengguna A (pengaju) melihat 'rejected' untuk p1; B melihat approvalNeeded untuk p2 dan tidak ada untuk p1 (sudah menolak).
    const asA = await checkDeleteRequests(projects, { personalNumber: A.pn }, { publish: publishAt(at(2000)), read });
    expect(asA.items.map((i) => i.projectId + ':' + i.kind)).toEqual(['p1:rejected']);
    const asC = await checkDeleteRequests(projects, { personalNumber: C.pn }, { publish: publishAt(at(2000)), read });
    expect(asC.items.map((i) => i.projectId)).toEqual(['p2']);
    expect(maxActive).toBe(1);
  });
});

describe('probeScPage (klien Confluence palsu)', () => {
  function deps(getPage: ConfluenceClient['getPage']): PublishDeps {
    const client = {
      testConnection: async () => ({ ok: true, value: { displayName: 'Tester' } }),
      getPage,
    } as unknown as ConfluenceClient;
    return {
      client,
      allowedHostSuffixes: ['.bri.co.id'],
      session: { tokenId: 'SESS' },
      loadToken: async () => ({ token: 'pat-secret' }),
      fileExists: async () => true,
      save: () => undefined,
      now: () => T0,
    } as unknown as PublishDeps;
  }
  const http = (status: number): ClientResult<never> => {
    const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
    return { ok: false, error, message: `HTTP ${status}` };
  };
  const input = { pageId: '555', folderUrl: FOLDER };

  it('exists bila halaman terbaca; notFound hanya untuk HTTP 404', async () => {
    expect(await probeScPage(input, deps(async (_b, _a, id) => ({ ok: true, value: { id, spaceKey: 'MOA' } })))).toBe('exists');
    expect(await probeScPage(input, deps(async () => http(404)))).toBe('notFound');
  });

  it('unknown untuk 401, 403, 500, jaringan, dan exception', async () => {
    for (const status of [401, 403, 500]) expect(await probeScPage(input, deps(async () => http(status)))).toBe('unknown');
    const network: ClientResult<never> = { ok: false, error: { kind: 'network' }, message: 'net' };
    expect(await probeScPage(input, deps(async () => network))).toBe('unknown');
    expect(await probeScPage(input, deps(async () => { throw new Error('boom'); }))).toBe('unknown');
  });

  it('unknown bila link folder tidak valid atau pageId kosong (tanpa panggilan jaringan)', async () => {
    const getPage = jest.fn(async () => http(404));
    expect(await probeScPage({ pageId: '', folderUrl: FOLDER }, deps(getPage))).toBe('unknown');
    expect(await probeScPage({ pageId: '555', folderUrl: null }, deps(getPage))).toBe('unknown');
    expect(getPage).not.toHaveBeenCalled();
  });
});
