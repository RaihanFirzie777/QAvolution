// Perbaikan temuan keamanan data lokal: state per PN dan kode bagikan di SecureStore.
import {
  createWorkspaceStorage,
  safeKeyPart,
  scopedStateKey,
  shareCodeKey,
  type BaseStorage,
  type SecureKv,
} from '../workspaceSecureStorage';
import { STORAGE_KEY, deserialize, serialize, saveState, loadState, validateState } from '../workspaceStorage';
import { STATE_VERSION } from '../../store/seed';
import type { Project } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

function fakeBase(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  const base: BaseStorage = {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
  return { base, data };
}

function fakeSecure(opts: { failSet?: boolean; failGet?: boolean } = {}) {
  const data = new Map<string, string>();
  const secure: SecureKv = {
    getItemAsync: async (k) => {
      if (opts.failGet) throw new Error('boom');
      return data.get(k) ?? null;
    },
    setItemAsync: async (k, v) => {
      if (opts.failSet) throw new Error('boom');
      data.set(k, v);
    },
    deleteItemAsync: async (k) => void data.delete(k),
  };
  return { secure, data };
}

const project = (id: string, over: Record<string, unknown> = {}): Project =>
  ({
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt: '2025-01-02T03:00:00.000Z',
    ...over,
  }) as Project;

const stateWith = (projects: Project[]): AppState => ({
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects,
  scenarioTestCases: [],
  projectRuns: [],
  lastFolderUrlByProduct: {},
});

describe('kunci', () => {
  it('state per PN dan kode per project memakai karakter yang diterima SecureStore', () => {
    expect(scopedStateKey('90187245')).toBe(`${STORAGE_KEY}.90187245`);
    expect(shareCodeKey('90187245', 'PRJ-1')).toBe('qavolution.sharecode.90187245.PRJ-1');
    expect(safeKeyPart('a b/c:d')).toBe('a_b_c_d');
    expect(safeKeyPart('')).toBe('_');
    expect(shareCodeKey('A.B', 'P R')).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it('PN berbeda menghasilkan kunci berbeda', () => {
    expect(scopedStateKey('111')).not.toBe(scopedStateKey('222'));
    expect(shareCodeKey('111', 'P')).not.toBe(shareCodeKey('222', 'P'));
  });
});

describe('pemisahan per PN', () => {
  it('PN lain tidak melihat state PN sebelumnya', async () => {
    const { base, data } = fakeBase();
    const { secure } = fakeSecure();
    const a = createWorkspaceStorage(base, secure, '111');
    const b = createWorkspaceStorage(base, secure, '222');
    await a.setItem(STORAGE_KEY, serialize(stateWith([project('P-1')])));
    expect(await b.getItem(STORAGE_KEY)).toBeNull();
    expect(JSON.parse((await a.getItem(STORAGE_KEY)) as string).projects).toHaveLength(1);
    expect(data.has(scopedStateKey('111'))).toBe(true);
    expect(data.has(STORAGE_KEY)).toBe(false);
  });

  it('kunci selain STORAGE_KEY diteruskan apa adanya', async () => {
    const { base, data } = fakeBase();
    const { secure } = fakeSecure();
    const s = createWorkspaceStorage(base, secure, '111');
    await s.setItem('qavolution.other', 'x');
    expect(data.get('qavolution.other')).toBe('x');
    expect(await s.getItem('qavolution.other')).toBe('x');
  });
});

describe('migrasi data lama', () => {
  it('PN pertama mengambil alih kunci global, kunci lama dihapus, PN berikutnya tidak melihatnya', async () => {
    const legacy = serialize(stateWith([project('P-1')]));
    const { base, data } = fakeBase({ [STORAGE_KEY]: legacy });
    const { secure } = fakeSecure();
    const first = createWorkspaceStorage(base, secure, '111');
    const loaded = await first.getItem(STORAGE_KEY);
    expect(JSON.parse(loaded as string).projects).toHaveLength(1);
    expect(data.has(STORAGE_KEY)).toBe(false);
    expect(data.has(scopedStateKey('111'))).toBe(true);
    const second = createWorkspaceStorage(base, secure, '222');
    expect(await second.getItem(STORAGE_KEY)).toBeNull();
  });

  it('kode bagikan polos di data lama dipindah ke SecureStore saat migrasi', async () => {
    const legacy = serialize(stateWith([project('P-1', { shareCode: '123456' })]));
    const { base, data } = fakeBase({ [STORAGE_KEY]: legacy });
    const { secure, data: secureData } = fakeSecure();
    const s = createWorkspaceStorage(base, secure, '111');
    const loaded = JSON.parse((await s.getItem(STORAGE_KEY)) as string);
    expect(loaded.projects[0].shareCode).toBe('123456'); // state di memori tetap lengkap
    expect(secureData.get(shareCodeKey('111', 'P-1'))).toBe('123456');
    expect(data.get(scopedStateKey('111'))).not.toContain('123456');
  });
});

describe('kode bagikan', () => {
  it('tidak tertulis di JSON, tersimpan di SecureStore, dan digabung kembali saat dimuat', async () => {
    const { base, data } = fakeBase();
    const { secure, data: secureData } = fakeSecure();
    const s = createWorkspaceStorage(base, secure, '111');
    await s.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: '654321' }), project('P-2')])));
    const persisted = data.get(scopedStateKey('111')) as string;
    expect(persisted).not.toContain('654321');
    expect(persisted).not.toContain('shareCode');
    expect(secureData.get(shareCodeKey('111', 'P-1'))).toBe('654321');
    expect(secureData.has(shareCodeKey('111', 'P-2'))).toBe(false);

    const reloaded = createWorkspaceStorage(base, secure, '111');
    const merged = JSON.parse((await reloaded.getItem(STORAGE_KEY)) as string);
    expect(merged.projects.find((p: Project) => p.id === 'P-1').shareCode).toBe('654321');
    expect('shareCode' in merged.projects.find((p: Project) => p.id === 'P-2')).toBe(false);
  });

  it('kode di SecureStore PN lain tidak terbawa', async () => {
    const { base } = fakeBase();
    const { secure } = fakeSecure();
    const a = createWorkspaceStorage(base, secure, '111');
    await a.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: '111111' })])));
    const b = createWorkspaceStorage(base, secure, '222');
    await b.setItem(STORAGE_KEY, serialize(stateWith([project('P-1')])));
    const loaded = JSON.parse((await b.getItem(STORAGE_KEY)) as string);
    expect('shareCode' in loaded.projects[0]).toBe(false);
  });

  it('SecureStore gagal menulis: kode tetap ikut di JSON supaya tidak hilang', async () => {
    const { base, data } = fakeBase();
    const { secure } = fakeSecure({ failSet: true });
    const s = createWorkspaceStorage(base, secure, '111');
    await s.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: '123456' })])));
    expect(data.get(scopedStateKey('111'))).toContain('123456');
  });

  it('SecureStore gagal membaca: state tetap termuat tanpa kode', async () => {
    const { base } = fakeBase();
    const writer = fakeSecure();
    const s1 = createWorkspaceStorage(base, writer.secure, '111');
    await s1.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: '123456' })])));
    const s2 = createWorkspaceStorage(base, fakeSecure({ failGet: true }).secure, '111');
    const loaded = JSON.parse((await s2.getItem(STORAGE_KEY)) as string);
    expect(loaded.projects).toHaveLength(1);
    expect('shareCode' in loaded.projects[0]).toBe(false);
  });

  it('kode dibuang dari state atau project dihapus: kunci SecureStore ikut dihapus', async () => {
    const { base } = fakeBase();
    const { secure, data: secureData } = fakeSecure();
    const s = createWorkspaceStorage(base, secure, '111');
    await s.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: '111111' }), project('P-2', { shareCode: '222222' })])));
    expect(secureData.size).toBe(2);
    await s.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: '111111' })]))); // P-2 dihapus
    expect(secureData.has(shareCodeKey('111', 'P-2'))).toBe(false);
    expect(secureData.has(shareCodeKey('111', 'P-1'))).toBe(true);
    await s.setItem(STORAGE_KEY, serialize(stateWith([project('P-1')]))); // kode dibuang
    expect(secureData.size).toBe(0);
  });

  it('kode yang sama tidak ditulis ulang ke SecureStore pada tiap simpan', async () => {
    const { base } = fakeBase();
    const { secure } = fakeSecure();
    const set = jest.spyOn(secure, 'setItemAsync');
    const s = createWorkspaceStorage(base, secure, '111');
    const json = serialize(stateWith([project('P-1', { shareCode: '123456' })]));
    await s.setItem(STORAGE_KEY, json);
    await s.setItem(STORAGE_KEY, json);
    await s.setItem(STORAGE_KEY, json);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('kode yang bukan 6 digit tidak dipindah dan tidak dibaca', async () => {
    const { base, data } = fakeBase();
    const { secure, data: secureData } = fakeSecure();
    const s = createWorkspaceStorage(base, secure, '111');
    await s.setItem(STORAGE_KEY, serialize(stateWith([project('P-1', { shareCode: 'abc' })])));
    expect(secureData.size).toBe(0);
    expect(data.get(scopedStateKey('111'))).toContain('abc');
  });
});

describe('integrasi dengan loadState dan saveState', () => {
  it('state lolos validasi, kode kembali utuh setelah muat, dan berkas tersimpan tanpa kode', async () => {
    const { base, data } = fakeBase();
    const { secure } = fakeSecure();
    const s = createWorkspaceStorage(base, secure, '90187245');
    const state = stateWith([project('P-1', { shareCode: '246810', status: 'Approved' })]);
    expect(validateState(state)).toBe(true);
    await saveState(s, state);
    expect(data.get(scopedStateKey('90187245'))).not.toContain('246810');

    const { state: loaded, seeded } = await loadState(createWorkspaceStorage(base, secure, '90187245'));
    expect(seeded).toBe(false);
    expect(loaded.projects[0].shareCode).toBe('246810');
    expect(deserialize(serialize(loaded))).toEqual(loaded);
  });

  it('PN baru tanpa data memulai dari kosong (bukan data PN lain)', async () => {
    const { base } = fakeBase();
    const { secure } = fakeSecure();
    await saveState(createWorkspaceStorage(base, secure, '111'), stateWith([project('P-1')]));
    const { state } = await loadState(createWorkspaceStorage(base, secure, '222'));
    expect(state.projects.find((p) => p.id === 'P-1')).toBeUndefined();
  });
});
