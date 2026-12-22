// Phase 11 Part 3 task 27.1 (Requirement 19.2, 19.3): readPageCreator menggabungkan qav.share dan riwayat halaman.
import type { ClientResult, ConfluenceClient, ConfluenceError, PageCreator } from '../confluence';
import type { PublishDeps } from '../confluencePublish';
import { readPageCreator } from '../scCollab';

const PAT = 'pat-secret-value';
const INPUT = { pageId: '555', folderUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=100' };

const fail = (error: ConfluenceError, message: string): ClientResult<never> => ({ ok: false, error, message });
const NETWORK = fail({ kind: 'network' }, 'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN');
const FORBIDDEN = fail({ kind: 'http', status: 403, duplicateTitle: false }, 'Tidak punya izin');

type Opts = {
  share?: unknown;
  shareResult?: ClientResult<never>;
  creator?: PageCreator | null;
  creatorResult?: ClientResult<never>;
  creatorThrows?: boolean;
};

function makeDeps(o: Opts) {
  const calls = { creator: 0, share: 0 };
  const unused = async () => ({ ok: true as const, value: null });
  const client: ConfluenceClient = {
    async resolveShortLink() {
      return fail({ kind: 'bad_response' }, 'tidak dipakai');
    },
    async testConnection() {
      return { ok: true, value: { displayName: 'Tester' } };
    },
    async getPage(_b, _a, id) {
      return { ok: true, value: { id, spaceKey: 'MOA' } };
    },
    async getPageBody() {
      return { ok: true, value: '' };
    },
    findPageByTitle: unused,
    async createPage() {
      return { ok: true, value: { id: 'NEW', url: 'u' } };
    },
    uploadAttachment: unused,
    findAttachment: unused,
    deleteAttachment: unused,
    updatePageBody: unused,
    async getContentProperty(_b, _a, _p, key) {
      calls.share++;
      if (key !== 'qav.share') return { ok: true, value: null };
      if (o.shareResult) return o.shareResult;
      return { ok: true, value: o.share === undefined ? null : { value: o.share, version: 1 } };
    },
    async putContentProperty() {
      return { ok: true, value: { version: 1 } };
    },
    deleteContentProperty: unused,
    deletePage: unused,
    async getPageVersions() {
      return { ok: true, value: [] };
    },
    async getPageCreator() {
      calls.creator++;
      if (o.creatorThrows) throw new Error(`boom ${PAT}`);
      if (o.creatorResult) return o.creatorResult;
      return { ok: true, value: o.creator ?? null };
    },
  };
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: PAT }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
  return { deps, calls };
}

const SHARE = { salt: 's', hash: 'h', creatorPn: '11111111', creatorName: 'Pembuat Satu', createdAt: 'x' };
const HISTORY: PageCreator = { displayName: 'Budi Santoso', username: '22222222', userKey: 'k-2', createdAt: 'y' };

describe('readPageCreator', () => {
  it('qav.share ada: sumber share, meskipun riwayat juga ada', async () => {
    const { deps, calls } = makeDeps({ share: SHARE, creator: HISTORY });
    expect(await readPageCreator(INPUT, deps)).toEqual({
      ok: true,
      creator: { source: 'share', pn: '11111111', name: 'Pembuat Satu', candidate: { pn: '11111111', displayName: 'Pembuat Satu' } },
    });
    expect(calls).toEqual({ creator: 1, share: 1 });
  });

  it('qav.share tidak ada tetapi riwayat ada: sumber history', async () => {
    const { deps } = makeDeps({ creator: HISTORY });
    expect(await readPageCreator(INPUT, deps)).toMatchObject({
      ok: true,
      creator: { source: 'history', pn: '22222222', name: 'Budi Santoso' },
    });
  });

  it('keduanya tidak ada, atau riwayat tanpa createdBy (null): unknown', async () => {
    const { deps } = makeDeps({ creator: null });
    expect(await readPageCreator(INPUT, deps)).toEqual({
      ok: true,
      creator: { source: 'unknown', pn: null, name: null, candidate: {} },
    });
    // qav.share rusak dianggap tidak ada.
    const bad = makeDeps({ share: { foo: 1 }, creator: null });
    expect(await readPageCreator(INPUT, bad.deps)).toMatchObject({ ok: true, creator: { source: 'unknown' } });
  });

  it('galat pada salah satu sumber tidak menggagalkan bila yang lain terbaca', async () => {
    const shareDown = makeDeps({ shareResult: NETWORK, creator: HISTORY });
    expect(await readPageCreator(INPUT, shareDown.deps)).toMatchObject({ ok: true, creator: { source: 'history' } });
    const historyDown = makeDeps({ share: SHARE, creatorResult: FORBIDDEN });
    expect(await readPageCreator(INPUT, historyDown.deps)).toMatchObject({ ok: true, creator: { source: 'share' } });
    const historyThrows = makeDeps({ share: SHARE, creatorThrows: true });
    expect(await readPageCreator(INPUT, historyThrows.deps)).toMatchObject({ ok: true, creator: { source: 'share' } });
    const shareDownNoHistory = makeDeps({ shareResult: FORBIDDEN, creator: null });
    expect(await readPageCreator(INPUT, shareDownNoHistory.deps)).toMatchObject({ ok: true, creator: { source: 'unknown' } });
  });

  it('galat jaringan atau izin pada keduanya: gagal tanpa throw dan tanpa membocorkan PAT', async () => {
    const net = makeDeps({ shareResult: NETWORK, creatorResult: NETWORK });
    const r1 = await readPageCreator(INPUT, net.deps);
    expect(r1).toMatchObject({ ok: false, reason: 'network' });
    const perm = makeDeps({ shareResult: FORBIDDEN, creatorThrows: true });
    const r2 = await readPageCreator(INPUT, perm.deps);
    expect(r2).toMatchObject({ ok: false, reason: 'forbidden' });
    for (const r of [r1, r2]) expect(JSON.stringify(r)).not.toContain(PAT);
  });

  it('pageId kosong gagal notFound tanpa memanggil klien', async () => {
    const { deps, calls } = makeDeps({ share: SHARE });
    expect(await readPageCreator({ ...INPUT, pageId: ' ' }, deps)).toMatchObject({ ok: false, reason: 'notFound' });
    expect(calls).toEqual({ creator: 0, share: 0 });
  });
});
