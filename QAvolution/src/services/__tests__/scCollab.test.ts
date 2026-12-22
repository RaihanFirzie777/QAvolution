// Phase 11 Part 2 task 19.2 (Requirement 12.1, 12.4, 12.6, 13.1, 13.4, 15.8): properti halaman SC
// (qav.share, qav.collab, qav.meta) dengan klien Confluence palsu yang menyimpan properti beserta versinya.
import * as fc from 'fast-check';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import type { PublishDeps } from '../confluencePublish';
import {
  ensureShareMeta,
  mergeCollaborator,
  readCollaborators,
  readScMeta,
  readShareMeta,
  registerCollaborator,
  rotateShareCode,
  updateScPageProperty,
  verifyShareCode,
  writeMeta,
} from '../scCollab';
import type { CollabMember } from '../scCollab';

const PAT = 'pat-secret-value';
const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=100';
const PAGE = '555';
const INPUT = { pageId: PAGE, folderUrl: FOLDER };
const CREATOR = { pn: '11111111', name: 'Pembuat Satu' };
const NOW = new Date('2025-03-04T05:06:07.000Z');

type Stored = { value: unknown; version: number };
type Write = { key: string; value: unknown; expectedVersion: number | null };

function http(status: number): ClientResult<never> {
  const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
  return { ok: false, error, message: `Confluence menolak permintaan (HTTP ${status})` };
}

function makeFake() {
  const props = new Map<string, Stored>();
  const writes: Write[] = [];
  const state = {
    /** Berapa put berikutnya yang dijawab 409 (versi basi). */
    conflicts: 0,
    /** Dipanggil saat sebuah 409 disimulasikan: meniru penulis lain yang mengubah properti lebih dulu. */
    onConflict: null as null | ((props: Map<string, Stored>) => void),
    getError: null as null | ClientResult<never>,
    putError: null as null | ClientResult<never>,
    connectError: null as null | ClientResult<never>,
  };
  const clone = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
  const client: ConfluenceClient = {
    async resolveShortLink() {
      return { ok: false, error: { kind: 'bad_response' }, message: 'tidak dipakai' };
    },
    async testConnection() {
      return state.connectError ?? { ok: true, value: { displayName: 'Tester' } };
    },
    async getPage(_b, _a, id) {
      return { ok: true, value: { id, spaceKey: 'MOA' } };
    },
    async getPageBody() {
      return { ok: true, value: '' };
    },
    async findPageByTitle() {
      return { ok: true, value: null };
    },
    async createPage() {
      return { ok: true, value: { id: 'NEW', url: 'u' } };
    },
    async uploadAttachment() {
      return { ok: true, value: null };
    },
    async findAttachment() {
      return { ok: true, value: null };
    },
    async deleteAttachment() {
      return { ok: true, value: null };
    },
    async updatePageBody() {
      return { ok: true, value: null };
    },
    async getContentProperty(_b, _a, _pageId, key) {
      if (state.getError) return state.getError;
      const cur = props.get(key);
      return { ok: true, value: cur ? { value: clone(cur.value), version: cur.version } : null };
    },
    async putContentProperty(_b, _a, _pageId, key, value, expectedVersion) {
      if (state.putError) return state.putError;
      writes.push({ key, value: clone(value), expectedVersion });
      if (state.conflicts > 0) {
        state.conflicts--;
        state.onConflict?.(props);
        return http(409);
      }
      const cur = props.get(key);
      if (expectedVersion === null) {
        if (cur) return http(409);
        props.set(key, { value: clone(value), version: 1 });
        return { ok: true, value: { version: 1 } };
      }
      if (!cur) return http(404);
      if (cur.version !== expectedVersion) return http(409);
      props.set(key, { value: clone(value), version: cur.version + 1 });
      return { ok: true, value: { version: cur.version + 1 } };
    },
    async deleteContentProperty() {
      return { ok: true, value: null };
    },
    async deletePage() {
      return { ok: true, value: null };
    },
    async getPageVersions() {
      return { ok: true, value: [] };
    },
    async getPageCreator() {
      return { ok: true, value: null };
    },
  };
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: PAT }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => NOW,
  };
  /** Menulis properti langsung (meniru pihak lain). */
  const seed = (key: string, value: unknown) => {
    const cur = props.get(key);
    props.set(key, { value: clone(value), version: (cur?.version ?? 0) + 1 });
  };
  return { props, writes, state, deps, seed };
}

/** Kode 6 digit lain yang pasti berbeda. */
const otherCode = (code: string) => String((Number(code) + 1) % 1000000).padStart(6, '0');

const keysOf = (v: unknown) => Object.keys(v as Record<string, unknown>).sort();

describe('qav.share', () => {
  it('properti belum ada: readShareMeta null dan verify notShared', async () => {
    const f = makeFake();
    expect(await readShareMeta(INPUT, f.deps)).toEqual({ ok: true, share: null });
    expect(await verifyShareCode({ ...INPUT, code: '123456' }, f.deps)).toEqual({ ok: true, status: 'notShared' });
  });

  it('ensureShareMeta membuat sekali: kode 6 digit, hash berbumbu, info pembuat, tanpa kode asli', async () => {
    const f = makeFake();
    const r = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    expect(r).toMatchObject({ ok: true, needsRotate: false, created: true });
    if (!r.ok || r.needsRotate) throw new Error('tidak terduga');
    expect(r.code).toMatch(/^\d{6}$/);
    expect(f.writes).toHaveLength(1);
    expect(f.writes[0]).toMatchObject({ key: 'qav.share', expectedVersion: null });
    const stored = f.writes[0].value as Record<string, string>;
    expect(keysOf(stored)).toEqual(['createdAt', 'creatorName', 'creatorPn', 'hash', 'salt']);
    expect(stored).toMatchObject({ creatorPn: CREATOR.pn, creatorName: CREATOR.name, createdAt: NOW.toISOString() });
    expect(stored.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(stored.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.hash).not.toBe(r.code);
    expect(Object.values(stored)).not.toContain(r.code);
    expect(await readShareMeta(INPUT, f.deps)).toMatchObject({ ok: true, share: { creatorPn: CREATOR.pn } });
  });

  it('ensureShareMeta kedua dengan kode lokal yang cocok tidak membuat ulang', async () => {
    const f = makeFake();
    const first = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    if (!first.ok || first.needsRotate) throw new Error('tidak terduga');
    const second = await ensureShareMeta({ ...INPUT, creator: CREATOR, existingCode: first.code }, f.deps);
    expect(second).toEqual({ ok: true, needsRotate: false, code: first.code, created: false });
    expect(f.writes).toHaveLength(1);
  });

  it('properti ada tetapi kode lokal tidak ada atau tidak cocok: needsRotate tanpa menulis', async () => {
    const f = makeFake();
    const first = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    if (!first.ok || first.needsRotate) throw new Error('tidak terduga');
    expect(await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps)).toEqual({ ok: true, needsRotate: true });
    expect(await ensureShareMeta({ ...INPUT, creator: CREATOR, existingCode: null }, f.deps)).toEqual({ ok: true, needsRotate: true });
    expect(
      await ensureShareMeta({ ...INPUT, creator: CREATOR, existingCode: otherCode(first.code) }, f.deps),
    ).toEqual({ ok: true, needsRotate: true });
    expect(await ensureShareMeta({ ...INPUT, creator: CREATOR, existingCode: 'abc' }, f.deps)).toEqual({
      ok: true,
      needsRotate: true,
    });
    expect(f.writes).toHaveLength(1);
  });

  it('konflik versi sekali lalu sukses: properti dibaca ulang dan ditulis lagi', async () => {
    const f = makeFake();
    f.state.conflicts = 1;
    const r = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    expect(r).toMatchObject({ ok: true, created: true });
    expect(f.writes).toHaveLength(2);
    expect(f.props.get('qav.share')?.version).toBe(1);
  });

  it('konflik karena pihak lain membuat properti lebih dulu: hasil needsRotate, properti pihak lain utuh', async () => {
    const f = makeFake();
    f.state.conflicts = 1;
    f.state.onConflict = (props) =>
      props.set('qav.share', {
        value: { salt: 's', hash: 'h', creatorPn: '22222222', creatorName: 'Lain', createdAt: 't' },
        version: 1,
      });
    const r = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    expect(r).toEqual({ ok: true, needsRotate: true });
    expect((f.props.get('qav.share')?.value as { creatorPn: string }).creatorPn).toBe('22222222');
  });

  it('tiga konflik berturut-turut: galat jelas setelah 3 percobaan', async () => {
    const f = makeFake();
    f.state.conflicts = 3;
    const r = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    expect(r).toMatchObject({ ok: false, reason: 'error' });
    if (!r.ok) expect(r.message).toMatch(/diubah/);
    expect(f.writes).toHaveLength(3);
    expect(f.props.has('qav.share')).toBe(false);
  });

  it('verifyShareCode: valid, invalid, dan format salah', async () => {
    const f = makeFake();
    const made = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    if (!made.ok || made.needsRotate) throw new Error('tidak terduga');
    expect(await verifyShareCode({ ...INPUT, code: made.code }, f.deps)).toEqual({
      ok: true,
      status: 'valid',
      creatorPn: CREATOR.pn,
      creatorName: CREATOR.name,
    });
    expect(await verifyShareCode({ ...INPUT, code: otherCode(made.code) }, f.deps)).toEqual({ ok: true, status: 'invalid' });
    expect(await verifyShareCode({ ...INPUT, code: '12ab' }, f.deps)).toEqual({ ok: true, status: 'invalid' });
    expect(await verifyShareCode({ ...INPUT, code: '' }, f.deps)).toEqual({ ok: true, status: 'invalid' });
  });

  it('nilai properti yang rusak dianggap belum dibagikan, dan ensure menimpanya dengan versi yang dibaca', async () => {
    const f = makeFake();
    f.seed('qav.share', { salt: 5 });
    expect(await verifyShareCode({ ...INPUT, code: '123456' }, f.deps)).toEqual({ ok: true, status: 'notShared' });
    const r = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    expect(r).toMatchObject({ ok: true, created: true });
    expect(f.writes[0].expectedVersion).toBe(1);
  });

  it('rotateShareCode: kode lama tidak berlaku, kode baru berlaku, pembuat dan collaborator tetap', async () => {
    const f = makeFake();
    const made = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    if (!made.ok || made.needsRotate) throw new Error('tidak terduga');
    await registerCollaborator({ ...INPUT, member: CREATOR }, f.deps);
    await registerCollaborator({ ...INPUT, member: { pn: '22222222', name: 'Anggota' } }, f.deps);
    const collabBefore = JSON.stringify(f.props.get('qav.collab'));
    const saltBefore = (f.props.get('qav.share')?.value as { salt: string }).salt;

    const rotated = await rotateShareCode({ ...INPUT, creator: { pn: '99999999', name: 'Bukan Pembuat' } }, f.deps);
    if (!rotated.ok) throw new Error('rotasi gagal');
    expect(rotated.code).toMatch(/^\d{6}$/);
    expect(await verifyShareCode({ ...INPUT, code: made.code }, f.deps)).toEqual({ ok: true, status: 'invalid' });
    expect(await verifyShareCode({ ...INPUT, code: rotated.code }, f.deps)).toMatchObject({
      ok: true,
      status: 'valid',
      creatorPn: CREATOR.pn,
      creatorName: CREATOR.name,
    });
    const share = f.props.get('qav.share')?.value as { salt: string; creatorPn: string };
    expect(share.salt).not.toBe(saltBefore);
    expect(share.creatorPn).toBe(CREATOR.pn);
    expect(JSON.stringify(f.props.get('qav.collab'))).toBe(collabBefore);
    // Kode HP pembuat yang lama kini menghasilkan needsRotate, kode baru dikenali.
    expect(await ensureShareMeta({ ...INPUT, creator: CREATOR, existingCode: made.code }, f.deps)).toEqual({
      ok: true,
      needsRotate: true,
    });
    expect(await ensureShareMeta({ ...INPUT, creator: CREATOR, existingCode: rotated.code }, f.deps)).toMatchObject({
      ok: true,
      created: false,
    });
  });

  it('rotateShareCode pada halaman tanpa properti memakai info pembuat dari input', async () => {
    const f = makeFake();
    const r = await rotateShareCode({ ...INPUT, creator: CREATOR }, f.deps);
    expect(r.ok).toBe(true);
    expect(await readShareMeta(INPUT, f.deps)).toMatchObject({ ok: true, share: { creatorPn: CREATOR.pn } });
  });

  it('kode asli tidak pernah ada pada nilai yang ditulis (kunci dan nilai)', async () => {
    const f = makeFake();
    const made = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    if (!made.ok || made.needsRotate) throw new Error('tidak terduga');
    const rotated = await rotateShareCode({ ...INPUT, creator: CREATOR }, f.deps);
    if (!rotated.ok) throw new Error('rotasi gagal');
    for (const w of f.writes) {
      const v = w.value as Record<string, unknown>;
      expect(Object.keys(v).some((k) => /code/i.test(k))).toBe(false);
      expect(Object.values(v)).not.toContain(made.code);
      expect(Object.values(v)).not.toContain(rotated.code);
    }
  });
});

describe('qav.collab', () => {
  const mk = (pn: string, name: string) => ({ ...INPUT, member: { pn, name } });

  it('mendaftarkan collaborator; peran creator bila PN = creatorPn pada qav.share', async () => {
    const f = makeFake();
    await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    await registerCollaborator(mk(CREATOR.pn, CREATOR.name), f.deps);
    const r = await registerCollaborator(mk('22222222', 'Anggota'), f.deps);
    expect(r).toMatchObject({ ok: true, changed: true });
    const read = await readCollaborators(INPUT, f.deps);
    expect(read).toEqual({
      ok: true,
      creator: CREATOR,
      members: [
        { pn: CREATOR.pn, name: CREATOR.name, role: 'creator', joinedAt: NOW.toISOString() },
        { pn: '22222222', name: 'Anggota', role: 'collaborator', joinedAt: NOW.toISOString() },
      ],
    });
  });

  it('tanpa qav.share semua anggota collaborator, dan creator null', async () => {
    const f = makeFake();
    await registerCollaborator(mk('22222222', 'A'), f.deps);
    expect(await readCollaborators(INPUT, f.deps)).toMatchObject({
      ok: true,
      creator: null,
      members: [{ pn: '22222222', role: 'collaborator' }],
    });
  });

  it('PN ganda tidak diduplikasi, nama diperbarui, joinedAt awal dipertahankan, tanpa tulis bila tidak berubah', async () => {
    const f = makeFake();
    await registerCollaborator({ ...mk('22222222', 'Nama Lama'), member: { pn: '22222222', name: 'Nama Lama', joinedAt: 'T1' } }, f.deps);
    const same = await registerCollaborator({ ...mk('22222222', 'Nama Lama'), member: { pn: '22222222', name: 'Nama Lama', joinedAt: 'T2' } }, f.deps);
    expect(same).toMatchObject({ ok: true, changed: false });
    expect(f.writes).toHaveLength(1);
    const renamed = await registerCollaborator(mk('22222222', 'Nama Baru'), f.deps);
    expect(renamed).toMatchObject({ ok: true, changed: true, members: [{ pn: '22222222', name: 'Nama Baru', joinedAt: 'T1' }] });
    const read = await readCollaborators(INPUT, f.deps);
    expect(read.ok && read.members).toHaveLength(1);
  });

  it('konflik versi: anggota dari penulis lain tetap ada setelah penulisan ulang', async () => {
    const f = makeFake();
    f.state.conflicts = 1;
    f.state.onConflict = () =>
      f.seed('qav.collab', { members: [{ pn: '33333333', name: 'Lain', role: 'collaborator', joinedAt: 'TX' }] });
    const r = await registerCollaborator(mk('22222222', 'Saya'), f.deps);
    expect(r).toMatchObject({ ok: true, changed: true });
    const pns = (f.props.get('qav.collab')?.value as { members: CollabMember[] }).members.map((m) => m.pn);
    expect(pns).toEqual(['33333333', '22222222']);
    expect(f.writes).toHaveLength(2);
  });

  it('tiga konflik berturut-turut: galat jelas', async () => {
    const f = makeFake();
    f.state.conflicts = 3;
    expect(await registerCollaborator(mk('22222222', 'Saya'), f.deps)).toMatchObject({ ok: false, reason: 'error' });
    expect(f.writes).toHaveLength(3);
  });

  it('PN kosong ditolak tanpa panggilan jaringan', async () => {
    const f = makeFake();
    expect(await registerCollaborator(mk('  ', 'X'), f.deps)).toMatchObject({ ok: false, reason: 'error' });
    expect(f.writes).toHaveLength(0);
  });
});

describe('qav.meta', () => {
  it('writeMeta menggabungkan testSetKey dan testKeys ke yang sudah ada', async () => {
    const f = makeFake();
    expect(await readScMeta(INPUT, f.deps)).toEqual({ ok: true, meta: { testSetKey: null, testKeys: {} } });
    await writeMeta({ ...INPUT, testSetKey: 'QA-1', testKeys: { TC01: 'QA-10', TC02: 'QA-11' } }, f.deps);
    const r = await writeMeta({ ...INPUT, testKeys: { TC02: 'QA-12', TC03: 'QA-13' } }, f.deps);
    expect(r).toEqual({
      ok: true,
      changed: true,
      meta: { testSetKey: 'QA-1', testKeys: { TC01: 'QA-10', TC02: 'QA-12', TC03: 'QA-13' } },
    });
    expect(await readScMeta(INPUT, f.deps)).toEqual({ ok: true, meta: (r as { meta: unknown }).meta });
  });

  it('writeMeta tanpa perubahan tidak menulis; testSetKey null menghapus', async () => {
    const f = makeFake();
    await writeMeta({ ...INPUT, testSetKey: 'QA-1', testKeys: { TC01: 'QA-10' } }, f.deps);
    const again = await writeMeta({ ...INPUT, testSetKey: 'QA-1', testKeys: { TC01: 'QA-10' } }, f.deps);
    expect(again).toMatchObject({ ok: true, changed: false });
    expect(f.writes).toHaveLength(1);
    const cleared = await writeMeta({ ...INPUT, testSetKey: null }, f.deps);
    expect(cleared).toMatchObject({ ok: true, meta: { testSetKey: null, testKeys: { TC01: 'QA-10' } } });
  });

  it('writeMeta mengulang pada konflik dan menggabung ke versi terbaru', async () => {
    const f = makeFake();
    f.state.conflicts = 1;
    f.state.onConflict = () => f.seed('qav.meta', { testSetKey: 'QA-9', testKeys: { TC09: 'QA-90' } });
    const r = await writeMeta({ ...INPUT, testKeys: { TC01: 'QA-10' } }, f.deps);
    expect(r).toMatchObject({ ok: true, meta: { testSetKey: 'QA-9', testKeys: { TC09: 'QA-90', TC01: 'QA-10' } } });
  });
});

describe('updateScPageProperty (properti lain, mis. qav.delete)', () => {
  it('membuat lalu mengubah dengan versi yang dibaca', async () => {
    const f = makeFake();
    const make = (n: number) => (cur: { value: unknown; version: number } | null) => ({
      write: true as const,
      value: { n, prev: cur?.version ?? 0 },
      result: n,
    });
    expect(await updateScPageProperty(INPUT, f.deps, 'qav.delete', make(1))).toEqual({ ok: true, result: 1 });
    expect(await updateScPageProperty(INPUT, f.deps, 'qav.delete', make(2))).toEqual({ ok: true, result: 2 });
    expect(f.writes.map((w) => w.expectedVersion)).toEqual([null, 1]);
    expect(f.props.get('qav.delete')).toEqual({ value: { n: 2, prev: 1 }, version: 2 });
  });
});

describe('galat dan kebocoran PAT', () => {
  it('PAT belum ada: reason pat; link kosong: config; pageId kosong: notFound', async () => {
    const f = makeFake();
    f.deps.loadToken = async () => null;
    expect(await readShareMeta(INPUT, f.deps)).toMatchObject({ ok: false, reason: 'pat' });
    const g = makeFake();
    expect(await readShareMeta({ pageId: PAGE, folderUrl: null }, g.deps)).toMatchObject({ ok: false, reason: 'config' });
    expect(await readShareMeta({ pageId: ' ', folderUrl: FOLDER }, g.deps)).toMatchObject({ ok: false, reason: 'notFound' });
  });

  it('PAT ditolak saat uji koneksi: reason pat', async () => {
    const f = makeFake();
    f.state.connectError = http(401);
    expect(await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps)).toMatchObject({ ok: false, reason: 'pat' });
  });

  it('403 saat baca atau tulis: forbidden; jaringan: network; tidak ada PAT di hasil atau nilai tulis', async () => {
    const f = makeFake();
    f.state.getError = http(403);
    const a = await readShareMeta(INPUT, f.deps);
    expect(a).toMatchObject({ ok: false, reason: 'forbidden' });
    f.state.getError = null;
    f.state.putError = http(403);
    const b = await ensureShareMeta({ ...INPUT, creator: CREATOR }, f.deps);
    expect(b).toMatchObject({ ok: false, reason: 'forbidden' });
    f.state.putError = { ok: false, error: { kind: 'network' }, message: 'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN' };
    const c = await registerCollaborator({ ...INPUT, member: { pn: '1', name: 'x' } }, f.deps);
    expect(c).toMatchObject({ ok: false, reason: 'network' });
    for (const r of [a, b, c]) expect(JSON.stringify(r)).not.toContain(PAT);
    expect(JSON.stringify(f.writes)).not.toContain(PAT);
  });

  it('klien yang melempar menghasilkan galat, bukan exception', async () => {
    const f = makeFake();
    f.deps.client.getContentProperty = async () => {
      throw new Error(`boom ${PAT}`);
    };
    const r = await readShareMeta(INPUT, f.deps);
    expect(r).toMatchObject({ ok: false, reason: 'error' });
    expect(JSON.stringify(r)).not.toContain(PAT);
  });
});

describe('mergeCollaborator (properti)', () => {
  const pnArb = fc.constantFrom('1001', '1002', '1003', '1004');
  const memberArb = fc.record({
    pn: pnArb,
    name: fc.constantFrom('', 'Ani', 'Budi', 'Citra'),
    joinedAt: fc.constantFrom('T1', 'T2', 'T3'),
  });
  const creatorArb = fc.option(pnArb, { nil: null });

  function fold(seq: { pn: string; name: string; joinedAt: string }[], creatorPn: string | null) {
    return seq.reduce<CollabMember[]>((acc, m) => mergeCollaborator(acc, m, creatorPn), []);
  }

  // **Validates: Requirements 13.1**
  it('urutan pendaftaran apa pun tidak menghasilkan PN ganda dan memuat semua PN', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { maxLength: 20 }), creatorArb, (seq, creatorPn) => {
        const out = fold(seq, creatorPn);
        const pns = out.map((m) => m.pn);
        expect(new Set(pns).size).toBe(pns.length);
        expect(new Set(pns)).toEqual(new Set(seq.map((m) => m.pn)));
        for (const m of out) expect(m.role === 'creator').toBe(m.pn === creatorPn);
      }),
    );
  });

  // **Validates: Requirements 13.1**
  it('mendaftarkan anggota yang sama lagi tidak mengubah daftar (idempoten)', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { maxLength: 20 }), memberArb, creatorArb, (seq, extra, creatorPn) => {
        const once = mergeCollaborator(fold(seq, creatorPn), extra, creatorPn);
        expect(mergeCollaborator(once, extra, creatorPn)).toEqual(once);
      }),
    );
  });

  // **Validates: Requirements 13.1**
  it('nama terakhir yang tidak kosong untuk PN yang sama menang, dan joinedAt pertama dipertahankan', () => {
    fc.assert(
      fc.property(fc.array(memberArb, { minLength: 1, maxLength: 20 }), (seq) => {
        const out = fold(seq, null);
        for (const m of out) {
          const mine = seq.filter((s) => s.pn === m.pn);
          const named = mine.filter((s) => s.name !== '');
          expect(m.name).toBe(named.length > 0 ? named[named.length - 1].name : '');
          expect(m.joinedAt).toBe(mine[0].joinedAt);
        }
      }),
    );
  });
});
