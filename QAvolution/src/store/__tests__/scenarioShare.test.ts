// src/store/__tests__/scenarioShare.test.ts
// Phase 11 Part 2 task 20.1 (Requirement 12.1, 12.5, 12.6): Project.shareCode (sanitasi dan fungsi store murni),
// alur bagikan Pembuat (kode dibuat sekali dan dipakai ulang, rotasi, link berkode, key Test dan Test Set) dengan klien
// Confluence palsu, dan wiring aksi di StoreProvider.
import * as fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';

import { PRODUCT_APPS } from '../../constants/config';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../../services/confluence';
import type { PublishDeps } from '../../services/confluencePublish';
import { registerCollaborator, verifyShareCode } from '../../services/scCollab';
import { createEmptyState, deserialize, sanitizeProjectSharing, serialize, STATE_VERSION } from '../../services/workspaceStorage';
import type { Project } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { buildShareLink, isValidShareCode, parseShareLink } from '../../utils/shareCode';
import { setProjectShareCode } from '../scenario';
import { metaInputOf, shareProjectLink, SHARE_MESSAGES, type ShareDeps } from '../scenarioShare';

const SRC = path.resolve(__dirname, '..', '..');
const PAT = 'pat-secret-value';
const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/pages/viewpage.action?pageId=100`;
const PAGE_ID = '555';
const PAGE_URL = `${BASE}/pages/viewpage.action?pageId=${PAGE_ID}`;
const PN = '11111111';
const NOW = new Date('2025-03-04T05:06:07.000Z');
const PRODUCT = PRODUCT_APPS[0].id;

// ---------------------------------------------------------------------------
// Helper state
// ---------------------------------------------------------------------------

function project(over: Partial<Project> = {}): Project {
  return {
    id: 'P1',
    title: 'Transfer',
    productId: PRODUCT,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: FOLDER,
    status: 'Approved',
    createdAt: NOW.toISOString(),
    scPage: { pageId: PAGE_ID, pageUrl: PAGE_URL },
    ...over,
  };
}

function stateWith(...projects: Project[]): AppState {
  return { ...createEmptyState(), projects };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

// ---------------------------------------------------------------------------
// setProjectShareCode
// ---------------------------------------------------------------------------

describe('setProjectShareCode', () => {
  it('menyimpan kode 6 digit di project yang dituju saja, tanpa mengubah state masukan', () => {
    const state = deepFreeze(stateWith(project(), project({ id: 'P2' })));
    const next = setProjectShareCode(state, 'P1', '012345');
    expect(next).not.toBe(state);
    expect(next.projects.find((p) => p.id === 'P1')?.shareCode).toBe('012345');
    expect(next.projects.find((p) => p.id === 'P2')?.shareCode).toBeUndefined();
    expect(state.projects[0].shareCode).toBeUndefined();
    expect(next.version).toBe(state.version);
  });

  it('mengganti kode lama (rotasi)', () => {
    const state = stateWith(project({ shareCode: '111111' }));
    expect(setProjectShareCode(state, 'P1', '222222').projects[0].shareCode).toBe('222222');
  });

  it('null membuang kode; tanpa kode sebelumnya state tidak berubah', () => {
    const withCode = deepFreeze(stateWith(project({ shareCode: '111111' })));
    const cleared = setProjectShareCode(withCode, 'P1', null);
    expect('shareCode' in cleared.projects[0]).toBe(false);
    expect(withCode.projects[0].shareCode).toBe('111111');
    const without = stateWith(project());
    expect(setProjectShareCode(without, 'P1', null)).toBe(without);
  });

  it('state yang sama dikembalikan bila project tidak ada, kode bukan 6 digit, atau kode sudah sama', () => {
    const state = stateWith(project({ shareCode: '111111' }));
    expect(setProjectShareCode(state, 'NOPE', '222222')).toBe(state);
    for (const bad of ['', '12345', '1234567', 'abcdef', '12 456']) {
      expect(setProjectShareCode(state, 'P1', bad)).toBe(state);
    }
    expect(setProjectShareCode(state, 'P1', '111111')).toBe(state);
  });

  /** **Validates: Requirements 12.1, 12.6** */
  it('properti: kode valid tersimpan persis, project lain tidak berubah, dan masukan tidak dimutasi', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 999999 }).map((n) => String(n).padStart(6, '0')),
        fc.option(fc.integer({ min: 0, max: 999999 }).map((n) => String(n).padStart(6, '0')), { nil: undefined }),
        (code, previous) => {
          const state = deepFreeze(stateWith(project(previous ? { shareCode: previous } : {}), project({ id: 'P2', shareCode: '999999' })));
          const next = setProjectShareCode(state, 'P1', code);
          expect(next.projects[0].shareCode).toBe(code);
          expect(next.projects[1]).toBe(state.projects[1]);
          if (previous === code) expect(next).toBe(state);
        },
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// Sanitasi di workspaceStorage
// ---------------------------------------------------------------------------

describe('sanitizeProjectSharing: shareCode', () => {
  const withRaw = (raw: unknown): AppState => stateWith({ ...project(), shareCode: raw } as unknown as Project);

  it('mempertahankan kode 6 digit dan mengembalikan objek yang sama', () => {
    const state = withRaw('012345');
    expect(sanitizeProjectSharing(state)).toBe(state);
  });

  it('membuang nilai yang bukan string 6 digit tanpa menolak state', () => {
    for (const bad of [123456, null, true, '', '12345', '1234567', 'abcdef', ' 12345', ['123456'], { a: 1 }]) {
      const state = withRaw(bad);
      const clean = sanitizeProjectSharing(state);
      expect('shareCode' in clean.projects[0]).toBe(false);
      expect(clean.projects[0].id).toBe('P1');
    }
  });

  it('deserialize: STATE_VERSION tetap 2, kode valid ikut termuat, kode rusak dibuang dan state diterima', () => {
    expect(STATE_VERSION).toBe(2);
    const ok = deserialize(serialize(stateWith(project({ shareCode: '654321' }))));
    expect(ok?.projects[0].shareCode).toBe('654321');
    expect(ok?.version).toBe(2);
    const bad = deserialize(JSON.stringify(withRaw(42)));
    expect(bad).not.toBeNull();
    expect(bad?.projects[0].shareCode).toBeUndefined();
    expect(bad?.projects).toHaveLength(1);
  });

  it('project lain dan field lain tidak terpengaruh', () => {
    const state = stateWith(
      { ...project(), shareCode: 'xx', scShared: true } as unknown as Project,
      project({ id: 'P2', shareCode: '111111' }),
    );
    const clean = sanitizeProjectSharing(state);
    expect(clean.projects[0].scShared).toBe(true);
    expect('shareCode' in clean.projects[0]).toBe(false);
    expect(clean.projects[1]).toBe(state.projects[1]);
  });
});

// ---------------------------------------------------------------------------
// Klien Confluence palsu
// ---------------------------------------------------------------------------

type Stored = { value: unknown; version: number };

function http(status: number): ClientResult<never> {
  const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
  return { ok: false, error, message: `Confluence menolak permintaan (HTTP ${status})` };
}

function makeFake() {
  const props = new Map<string, Stored>();
  const writes: { key: string; value: unknown }[] = [];
  const counts = { calls: 0 };
  const state = {
    getError: null as null | ClientResult<never>,
    putErrorForKey: {} as Record<string, ClientResult<never>>,
    putError: null as null | ClientResult<never>,
  };
  const clone = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
  const client: ConfluenceClient = {
    async resolveShortLink() {
      counts.calls++;
      return { ok: false, error: { kind: 'bad_response' }, message: 'tidak dipakai' };
    },
    async testConnection() {
      counts.calls++;
      return { ok: true, value: { displayName: 'Tester' } };
    },
    async getPage(_b, _a, id) {
      counts.calls++;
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
      counts.calls++;
      if (state.getError) return state.getError;
      const cur = props.get(key);
      return { ok: true, value: cur ? { value: clone(cur.value), version: cur.version } : null };
    },
    async putContentProperty(_b, _a, _pageId, key, value, expectedVersion) {
      counts.calls++;
      if (state.putErrorForKey[key]) return state.putErrorForKey[key];
      if (state.putError) return state.putError;
      writes.push({ key, value: clone(value) });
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
  const publishDeps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: PAT }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => NOW,
  };
  return { props, writes, counts, state, publishDeps };
}

/** Harness: state yang berubah lewat setShareCode, seperti StoreProvider. */
function harness(initial: AppState, fetchName?: () => Promise<string | null>) {
  const fake = makeFake();
  const holder = { state: initial };
  const setCalls: Array<{ id: string; code: string | null }> = [];
  const deps: ShareDeps = {
    getState: () => holder.state,
    setShareCode: (id, code) => {
      setCalls.push({ id, code });
      holder.state = setProjectShareCode(holder.state, id, code);
    },
    publishDeps: fake.publishDeps,
    ...(fetchName ? { fetchDisplayName: fetchName } : {}),
  };
  const codeOf = () => holder.state.projects.find((p) => p.id === 'P1')?.shareCode;
  const verify = (code: string) =>
    verifyShareCode({ pageId: PAGE_ID, folderUrl: FOLDER, code }, fake.publishDeps);
  return { fake, holder, deps, setCalls, codeOf, verify };
}

const shareWrites = (h: ReturnType<typeof harness>) => h.fake.writes.filter((w) => w.key === 'qav.share');

// ---------------------------------------------------------------------------
// shareProjectLink
// ---------------------------------------------------------------------------

describe('shareProjectLink: Pembuat', () => {
  it('pertama kali: membuat kode, menyimpannya di project, menulis hash dan info pembuat, dan menyusun link berkode', async () => {
    const h = harness(stateWith(project()));
    const out = await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', h.deps);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.created).toBe(true);
    expect(isValidShareCode(out.code)).toBe(true);
    expect(out.link).toBe(buildShareLink(PAGE_URL, out.code, PN));
    expect(out.link).toBe(`${PAGE_URL}#QAV${out.code}.${PN}`);
    expect(parseShareLink(out.link)).toEqual({ link: PAGE_URL, code: out.code, pn: PN });
    expect(h.codeOf()).toBe(out.code);

    const share = h.fake.props.get('qav.share')?.value as Record<string, unknown>;
    expect(share).toMatchObject({ creatorPn: PN, creatorName: 'Pembuat Satu' });
    expect(Object.keys(share).sort()).toEqual(['createdAt', 'creatorName', 'creatorPn', 'hash', 'salt']);
    // Kode asli tidak pernah ditulis ke Confluence.
    expect(JSON.stringify([...h.fake.props.entries()])).not.toContain(out.code);
    expect(JSON.stringify(h.fake.writes)).not.toContain(out.code);
    expect(await h.verify(out.code)).toMatchObject({ ok: true, status: 'valid', creatorPn: PN, creatorName: 'Pembuat Satu' });
  });

  it('kedua kali: kode yang sama dipakai ulang, tanpa penulisan baru dan tanpa kode baru', async () => {
    const h = harness(stateWith(project()));
    const first = await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', h.deps);
    const again = await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', h.deps);
    const third = await shareProjectLink('ensure', 'P1', PN, undefined, h.deps);
    if (!first.ok || !again.ok || !third.ok) throw new Error('expected ok');
    expect(again.code).toBe(first.code);
    expect(third.code).toBe(first.code);
    expect(again.created).toBe(false);
    expect(again.link).toBe(first.link);
    expect(shareWrites(h)).toHaveLength(1);
    expect(h.setCalls).toHaveLength(1);
  });

  it('nama kosong atau tidak diberikan memakai PN; nama diambil dari BRIAM hanya bila belum ada kode di HP', async () => {
    const noName = harness(stateWith(project()));
    await shareProjectLink('ensure', 'P1', PN, null, noName.deps);
    expect((noName.fake.props.get('qav.share')?.value as { creatorName: string }).creatorName).toBe(PN);

    const fetchName = jest.fn(async () => '  Nama BRIAM ');
    const fetched = harness(stateWith(project()), fetchName);
    await shareProjectLink('ensure', 'P1', PN, undefined, fetched.deps);
    expect(fetchName).toHaveBeenCalledTimes(1);
    expect((fetched.fake.props.get('qav.share')?.value as { creatorName: string }).creatorName).toBe('Nama BRIAM');
    await shareProjectLink('ensure', 'P1', PN, undefined, fetched.deps);
    expect(fetchName).toHaveBeenCalledTimes(1); // kode sudah ada di HP

    const failing = harness(stateWith(project()), async () => {
      throw new Error('x');
    });
    await shareProjectLink('ensure', 'P1', PN, undefined, failing.deps);
    expect((failing.fake.props.get('qav.share')?.value as { creatorName: string }).creatorName).toBe(PN);
  });

  it('key Test Set dan Test ditulis ke qav.meta hanya bila ada', async () => {
    const without = harness(stateWith(project()));
    await shareProjectLink('ensure', 'P1', PN, 'X', without.deps);
    expect(without.fake.props.has('qav.meta')).toBe(false);

    const withKeys = harness(
      stateWith(project({ jiraTestSetKey: 'SQA-10', jiraTestKeys: { T1: 'SQA-11', T2: ' ', T3: 'SQA-13' } })),
    );
    const out = await shareProjectLink('ensure', 'P1', PN, 'X', withKeys.deps);
    expect(out.ok).toBe(true);
    expect(withKeys.fake.props.get('qav.meta')?.value).toEqual({
      testSetKey: 'SQA-10',
      testKeys: { T1: 'SQA-11', T3: 'SQA-13' },
    });

    const onlySet = harness(stateWith(project({ jiraTestSetKey: 'SQA-10' })));
    await shareProjectLink('ensure', 'P1', PN, 'X', onlySet.deps);
    expect(onlySet.fake.props.get('qav.meta')?.value).toEqual({ testSetKey: 'SQA-10', testKeys: {} });
  });

  it('metaInputOf hanya memuat yang ada', () => {
    expect(metaInputOf({})).toEqual({});
    expect(metaInputOf({ jiraTestSetKey: ' ', jiraTestKeys: {} })).toEqual({});
    expect(metaInputOf({ jiraTestSetKey: 'S-1', jiraTestKeys: { a: 'K-1', b: '' } })).toEqual({
      testSetKey: 'S-1',
      testKeys: { a: 'K-1' },
    });
  });

  it('kode lokal hilang tetapi properti ada: kode baru dibuat (rotasi), kode lama tidak berlaku, tersimpan di project', async () => {
    const h = harness(stateWith(project()));
    const first = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    if (!first.ok) throw new Error('expected ok');
    // Pemasangan ulang: project kehilangan kode di HP.
    h.holder.state = setProjectShareCode(h.holder.state, 'P1', null);
    expect(h.codeOf()).toBeUndefined();
    const second = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    if (!second.ok) throw new Error('expected ok');
    expect(second.created).toBe(true);
    expect(second.code).not.toBe(first.code);
    expect(h.codeOf()).toBe(second.code);
    expect(await h.verify(first.code)).toEqual({ ok: true, status: 'invalid' });
    expect(await h.verify(second.code)).toMatchObject({ ok: true, status: 'valid' });
  });

  it('"Buat kode baru": kode lama langsung tidak berlaku, kode baru berlaku, collaborator tidak terpengaruh', async () => {
    const h = harness(stateWith(project()));
    const first = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    if (!first.ok) throw new Error('expected ok');
    const members = { members: [{ pn: '22222222', name: 'Rekan', role: 'collaborator', joinedAt: NOW.toISOString() }] };
    h.fake.props.set('qav.collab', { value: members, version: 1 });

    const rotated = await shareProjectLink('rotate', 'P1', PN, 'X', h.deps);
    if (!rotated.ok) throw new Error('expected ok');
    expect(rotated.created).toBe(true);
    expect(rotated.code).not.toBe(first.code);
    expect(rotated.link).toBe(`${PAGE_URL}#QAV${rotated.code}.${PN}`);
    expect(h.codeOf()).toBe(rotated.code);
    expect(await h.verify(first.code)).toEqual({ ok: true, status: 'invalid' });
    expect(await h.verify(rotated.code)).toMatchObject({ ok: true, status: 'valid', creatorPn: PN });
    expect(h.fake.props.get('qav.collab')?.value).toEqual(members);
    expect(h.fake.props.get('qav.collab')?.version).toBe(1);
    // Berbagi lagi setelah rotasi memakai kode baru tanpa menulis ulang.
    const writesBefore = shareWrites(h).length;
    const shared = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    if (!shared.ok) throw new Error('expected ok');
    expect(shared.code).toBe(rotated.code);
    expect(shareWrites(h)).toHaveLength(writesBefore);
  });

  it('"Buat kode baru" sebelum pernah dibagikan membuat properti dan kode', async () => {
    const h = harness(stateWith(project()));
    const out = await shareProjectLink('rotate', 'P1', PN, 'X', h.deps);
    if (!out.ok) throw new Error('expected ok');
    expect(h.codeOf()).toBe(out.code);
    expect(await h.verify(out.code)).toMatchObject({ status: 'valid' });
  });

  it('memakai link folder project untuk host, dan link halaman bila folder kosong', async () => {
    const h = harness(stateWith(project({ confluenceFolderUrl: null })));
    const out = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    expect(out.ok).toBe(true);
  });
});

describe('shareProjectLink: bukan Pembuat dan galat', () => {
  it('project tertaut (scShared) ditolak tanpa jaringan', async () => {
    const h = harness(stateWith(project({ scShared: true })));
    for (const mode of ['ensure', 'rotate'] as const) {
      const out = await shareProjectLink(mode, 'P1', PN, 'X', h.deps);
      expect(out).toEqual({ ok: false, reason: 'notCreator', message: SHARE_MESSAGES.notCreator });
    }
    expect(h.fake.counts.calls).toBe(0);
    expect(h.setCalls).toHaveLength(0);
    expect(h.fake.props.size).toBe(0);
  });

  it('Draft tanpa SC Page ditolak tanpa jaringan', async () => {
    const draft = project({ status: 'Draft' });
    delete (draft as { scPage?: unknown }).scPage;
    const h = harness(stateWith(draft));
    expect(await shareProjectLink('ensure', 'P1', PN, 'X', h.deps)).toEqual({
      ok: false,
      reason: 'noPage',
      message: SHARE_MESSAGES.noPage,
    });
    expect(h.fake.counts.calls).toBe(0);
  });

  it('project tidak ada dan PN kosong ditolak', async () => {
    const h = harness(stateWith(project()));
    expect(await shareProjectLink('ensure', 'NOPE', PN, 'X', h.deps)).toMatchObject({ ok: false, reason: 'noProject' });
    expect(await shareProjectLink('ensure', 'P1', '  ', 'X', h.deps)).toMatchObject({ ok: false, reason: 'error' });
    expect(h.fake.counts.calls).toBe(0);
  });

  it('galat PAT, izin, dan jaringan menjadi hasil gagal yang jelas, kode tidak disimpan, tanpa melempar', async () => {
    const cases: Array<[string, (f: ReturnType<typeof makeFake>) => void]> = [
      ['pat', (f) => (f.state.getError = http(401))],
      ['forbidden', (f) => (f.state.putError = http(403))],
      ['network', (f) => (f.state.getError = { ok: false, error: { kind: 'network' }, message: 'x' })],
    ];
    for (const [reason, arrange] of cases) {
      const h = harness(stateWith(project()));
      arrange(h.fake);
      const out = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
      expect(out).toMatchObject({ ok: false, reason });
      expect(h.codeOf()).toBeUndefined();
    }
  });

  it('PAT belum ada menjadi galat pat', async () => {
    const h = harness(stateWith(project()));
    h.deps.publishDeps.loadToken = async () => null;
    expect(await shareProjectLink('ensure', 'P1', PN, 'X', h.deps)).toMatchObject({ ok: false, reason: 'pat' });
  });

  it('gagal menulis qav.meta: kode tetap tersimpan di project dan mengulang berhasil memakai kode yang sama', async () => {
    const h = harness(stateWith(project({ jiraTestSetKey: 'SQA-10' })));
    h.fake.state.putErrorForKey['qav.meta'] = http(403);
    const failed = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    expect(failed).toMatchObject({ ok: false, reason: 'forbidden' });
    const saved = h.codeOf();
    expect(isValidShareCode(saved ?? '')).toBe(true);
    delete h.fake.state.putErrorForKey['qav.meta'];
    const retry = await shareProjectLink('ensure', 'P1', PN, 'X', h.deps);
    if (!retry.ok) throw new Error('expected ok');
    expect(retry.code).toBe(saved);
    expect(retry.created).toBe(false);
  });

  it('tidak pernah melempar walau dependensi melempar', async () => {
    const h = harness(stateWith(project()));
    h.deps.getState = () => {
      throw new Error('boom');
    };
    expect(await shareProjectLink('ensure', 'P1', PN, 'X', h.deps)).toMatchObject({ ok: false, reason: 'error' });
  });
});

// ---------------------------------------------------------------------------
// Wiring StoreProvider (tes sumber)
// ---------------------------------------------------------------------------

describe('StoreProvider: aksi bagikan', () => {
  const store = fs.readFileSync(path.join(SRC, 'store', 'StoreProvider.tsx'), 'utf8');

  it('tipe dan aksi terdaftar di value dan dependensi useMemo', () => {
    expect(store).toMatch(/setProjectShareCode: \(projectId: string, code: string \| null\) => void/);
    expect(store).toMatch(
      /prepareShareLink: \(projectId: string, session: Session, displayName\?: string \| null\) => Promise<ShareOutcome>/,
    );
    expect(store).toMatch(
      /rotateShareLink: \(projectId: string, session: Session, displayName\?: string \| null\) => Promise<ShareOutcome>/,
    );
    for (const name of ['setProjectShareCode', 'prepareShareLink', 'rotateShareLink']) {
      expect(store.match(new RegExp(`^\\s+${name},$`, 'gm'))).toHaveLength(2);
    }
  });

  it('memakai shareProjectLink, mode ensure dan rotate, satu penyiapan per project, dan setProjectShareCode murni', () => {
    expect(store).toMatch(/shareProjectLink\(mode, projectId, session\.personalNumber, displayName, \{/);
    expect(store).toMatch(/runShare\('ensure', projectId, session, displayName\)/);
    expect(store).toMatch(/runShare\('rotate', projectId, session, displayName\)/);
    expect(store).toMatch(/sharingRef\.current\.has\(projectId\)/);
    expect(store).toMatch(/setProjectShareCodeCommand\(s, projectId, code\)/);
    expect(store).toMatch(/fetchDisplayName\(session\.tokenId\)/);
  });
});

// Phase 11 Part 3 task 27.2 (Requirement 19.6, 19.7): bagikan setelah import ulang oleh pembuat.
describe('shareProjectLink: project hasil import ulang oleh pembuat', () => {
  it('hash lama ada di halaman, kode lokal kosong, scShared tidak diset: kode baru otomatis, kode lama tidak berlaku, collaborator tetap', async () => {
    const before = harness(stateWith(project()));
    const first = await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', before.deps);
    if (!first.ok) throw new Error('expected ok');
    const joined = await registerCollaborator(
      { pageId: PAGE_ID, folderUrl: FOLDER, member: { pn: '22222222', name: 'Teman' } },
      before.fake.publishDeps,
    );
    expect(joined.ok).toBe(true);
    // Import ulang: project baru tanpa shareCode dan tanpa scShared, halaman yang sama.
    const reimported = stateWith(project({ id: 'P2' }));
    const holder = { state: reimported };
    const setCalls: Array<string | null> = [];
    const deps: ShareDeps = {
      getState: () => holder.state,
      setShareCode: (id, code) => {
        setCalls.push(code);
        holder.state = setProjectShareCode(holder.state, id, code);
      },
      publishDeps: before.fake.publishDeps,
    };
    expect(holder.state.projects[0].scShared).toBeUndefined();
    expect(holder.state.projects[0].shareCode).toBeUndefined();
    const out = await shareProjectLink('ensure', 'P2', PN, 'Pembuat Satu', deps);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.created).toBe(true);
    expect(isValidShareCode(out.code)).toBe(true);
    expect(out.code).not.toBe(first.code);
    expect(holder.state.projects[0].shareCode).toBe(out.code);
    expect(setCalls).toEqual([out.code]);
    const verifyWith = (code: string) =>
      verifyShareCode({ pageId: PAGE_ID, folderUrl: FOLDER, code }, before.fake.publishDeps);
    expect(await verifyWith(out.code)).toMatchObject({ ok: true, status: 'valid', creatorPn: PN });
    expect(await verifyWith(first.code)).toMatchObject({ ok: true, status: 'invalid' });
    const members = (before.fake.props.get('qav.collab')?.value as { members: Array<{ pn: string; role: string }> }).members;
    expect(members.filter((m) => m.pn === '22222222')).toEqual([expect.objectContaining({ role: 'collaborator' })]);
    expect(members.filter((m) => m.pn === PN)).toHaveLength(1);
  });
  it('mencatat pembuat sebagai creator tanpa duplikat: lewat riwayat (qav.share belum ada) dan lewat qav.share', async () => {
    const fake = makeFake();
    const reg = (asCreator?: boolean) =>
      registerCollaborator(
        { pageId: PAGE_ID, folderUrl: FOLDER, member: { pn: PN, name: 'Pembuat Satu' }, ...(asCreator && { asCreator }) },
        fake.publishDeps,
      );
    const noProof = await reg();
    expect(noProof.ok && noProof.members.find((m) => m.pn === PN)?.role).toBe('collaborator');
    const proven = await reg(true);
    expect(proven.ok && proven.members.filter((m) => m.pn === PN)).toEqual([expect.objectContaining({ role: 'creator' })]);
    const again = await reg(true);
    expect(again.ok && again.members.filter((m) => m.pn === PN)).toHaveLength(1);
    expect(again.ok && again.changed).toBe(false);
  });
});
