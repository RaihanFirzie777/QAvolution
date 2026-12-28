// Phase 12 task 40.3 dan 41.5: tes sumber Preview SC Page (Detail Project, ScPreviewScreen, ScDocumentView) dan tes
// murni previewModesOf, localScDocumentOf, loadScPagePreviewOf, serta parity kunci scp.* id dan en. Pola tes sumber
// mengikuti defectTrackerScreen.test.ts (tanpa react-native-testing-library).
// **Validates: Requirements 32.1, 32.2, 32.3, 32.8, 32.9, 32.10, 33.1, 33.2, 33.3, 33.4, 33.5, 33.10, 33.11, 33.13**
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../i18n/locales';
import scPreview from '../../i18n/locales/scPreview';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../../services/confluence';
import type { ConfluenceAttachmentFetcher } from '../../services/confluenceAttachments';
import type { PublishDeps } from '../../services/confluencePublish';
import { loadScPagePreviewOf, localScDocumentOf } from '../../store/StoreProvider';
import type { ConfluenceAuth } from '../../types/confluence';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { Project, ProjectRun, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { previewModesOf } from '../../utils/scDocument';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const NEW_FILES = ['components/ScDocumentView.tsx', 'screens/ScPreviewScreen.tsx', 'utils/scDocument.ts'];

describe('ProjectDetailScreen: tombol dan sub-layar Preview SC Page', () => {
  const src = read('screens/ProjectDetailScreen.tsx');

  it('pd.preview tepat sebelum pd.share, satu kali (Requirement 32.1)', () => {
    const preview = src.indexOf('<CoachTarget id="pd.preview">');
    const share = src.indexOf('<CoachTarget id="pd.share">');
    expect(preview).toBeGreaterThan(0);
    expect(share).toBeGreaterThan(preview);
    expect(src.match(/<CoachTarget id="pd\.preview">/g)).toHaveLength(1);
    // Tidak ada sasaran coach lain di antara tombol Preview dan Share Project.
    const between = src.slice(preview + 1, share);
    expect(between).not.toContain('<CoachTarget');
    expect(between).toContain("label={t('scp.open')}");
    expect(between).toContain("accessibilityLabel={t('scp.open.a11y')}");
    expect(between).toContain('onPress={() => setPreviewOpen(true)}');
    expect(between).toContain(') : null}');
  });

  it('tombol hanya tampil bila project punya minimal satu test case (Requirement 32.1, 32.2)', () => {
    expect(src).toMatch(/\{testCases\.length > 0 \? \(\s*<CoachTarget id="pd\.preview">/);
    expect(src).toContain('const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);');
  });

  it('previewOpen didaftarkan ke useBackClosable sebelum return bersyarat (Requirement 32.3, 32.9)', () => {
    const state = src.indexOf('const [previewOpen, setPreviewOpen] = useState(false);');
    const hook = src.indexOf('useBackClosable(previewOpen, () => setPreviewOpen(false));');
    const early = src.indexOf('if (previewOpen) {');
    const notFound = src.indexOf('if (!project) {');
    expect(state).toBeGreaterThan(0);
    expect(hook).toBeGreaterThan(state);
    expect(early).toBeGreaterThan(hook);
    expect(notFound).toBeGreaterThan(early);
    // Aturan hook: tidak ada pemanggilan hook sesudah return awal Layar_Preview.
    expect(src.slice(early).match(/\buse[A-Z]\w*\(/g)).toBeNull();
  });

  it('return awal merender ScPreviewScreen yang menutup lewat setPreviewOpen(false) (Requirement 32.3, 32.9)', () => {
    const early = src.slice(src.indexOf('if (previewOpen) {'), src.indexOf('if (!project) {'));
    expect(early).toContain(
      'return <ScPreviewScreen projectId={projectId} session={session} onClose={() => setPreviewOpen(false)} />;',
    );
    expect(src).toContain("import ScPreviewScreen from './ScPreviewScreen';");
  });
});

describe('ScPreviewScreen: back menutup EvidenceViewer lebih dulu', () => {
  const src = read('screens/ScPreviewScreen.tsx');
  const detail = read('screens/ProjectDetailScreen.tsx');

  it('viewer didaftarkan lewat useBackClosable(viewerOpen, closeViewer) (Requirement 32.8)', () => {
    expect(src).toContain('const viewerOpen = viewing !== null;');
    expect(src).toContain('const closeViewer = useCallback(() => setViewing(null), []);');
    expect(src).toContain('useBackClosable(viewerOpen, closeViewer);');
    expect(src).toContain('<EvidenceViewer item={viewing} onClose={closeViewer} />');
    // Layar ini tidak mendaftarkan dirinya sendiri: entri previewOpen milik Detail Project.
    expect(src.match(/useBackClosable\(/g)).toHaveLength(1);
  });

  it('urutan pendaftaran: entri previewOpen di induk lebih dulu, viewer di anak sesudahnya (Requirement 32.8, 32.9)', () => {
    // ScPreviewScreen hanya dirender sesudah previewOpen true, jadi entri previewOpen (efek induk) sudah ada di
    // OverlayStack sebelum viewer dibuka. Viewer terdaftar hanya saat terbuka, sehingga menjadi entri teratas.
    expect(detail.indexOf('useBackClosable(previewOpen,')).toBeLessThan(detail.indexOf('<ScPreviewScreen'));
    expect(src).toContain('useState<EvidenceItem | null>(null)');
    expect(src).not.toMatch(/useBackClosable\(true\b/);
  });

  it('tombol kembali dan AppBar memanggil onClose (Requirement 32.9)', () => {
    expect(src).toContain("onBack={onClose} backLabel={t('scp.back.a11y')}");
    expect(src).toMatch(/label=\{t\('scp\.back'\)\}[\s\S]*?onPress=\{onClose\}/);
  });

  it('Versi_Lokal dari localScDocument (Requirement 32.3)', () => {
    expect(src).toContain('localScDocument(projectId, sessionPn)');
    expect(src).toContain('<ScDocumentView doc={doc} onOpenImage={openImage} />');
    expect(src).toContain("useState<ScPreviewMode>('local')");
  });
});

describe('ScPreviewScreen: Versi Confluence (Requirement 33.1 sampai 33.5, 33.10, 33.11, 33.13)', () => {
  const src = read('screens/ScPreviewScreen.tsx');
  const remoteBody = src.slice(src.indexOf('function RemoteBody('));

  it('pilihan versi dari previewModesOf, hanya bila ada Versi Confluence', () => {
    expect(src).toContain('previewModesOf(project)');
    expect(src).toContain("const hasConfluence = modes.includes('confluence');");
    expect(src).toMatch(/\{hasConfluence \? \(\s*<Segmented options=\{modeOptions\} value=\{mode\} onChange=\{selectMode\}/);
    expect(src).toContain("t(m === 'local' ? 'scp.mode.local' : 'scp.mode.confluence')");
  });

  it('Versi Confluence dibaca lewat loadScPagePreview saat dipilih; tanpa sesi tanpa request', () => {
    expect(src).toContain('await loadScPagePreview(projectId, session);');
    expect(src).toMatch(/if \(next === 'confluence' && \(remote\.status === 'idle' \|\| remote\.status === 'error'\)\) void loadRemote\(\);/);
    const load = src.slice(src.indexOf('const loadRemote = useCallback('), src.indexOf('const selectMode ='));
    expect(load.indexOf('if (!session) {')).toBeLessThan(load.indexOf('await loadScPagePreview('));
    expect(load).toContain("setRemote({ status: 'error', reason: 'pat', message: 'scp.noPat.body' });");
  });

  it('indikator memuat selama body dibaca, lalu ScDocumentView dengan loadImage', () => {
    expect(remoteBody).toContain("return <LoadingSkeleton label={t('scp.loading')} />;");
    expect(remoteBody).toContain('<ScDocumentView key="confluence" doc={remote.doc} onOpenImage={onOpenImage} loadImage={loadImage} />');
    expect(src).toContain('const res = await fetcher.fetch(item.filename);');
    expect(src).toContain('return res.ok ? res.uri : null;');
  });

  it('Notice tanpa PAT mengarah ke Profile; Notice galat dengan Coba lagi dan Kembali ke Lokal', () => {
    expect(remoteBody).toContain('<Notice tone="warn" icon="key-outline" text={t(remote.message)} />');
    expect(remoteBody).toContain('<Notice tone="danger" icon="alert-circle-outline" text={t(remote.message)} />');
    expect(remoteBody).toContain("label={t('scp.retry')} onPress={onRetry}");
    expect(remoteBody).toContain("label={t('scp.backToLocal')} onPress={onBackToLocal}");
    expect(src).toContain("const backToLocal = () => setMode('local');");
    expect(DICT.id['scp.noPat.body']).toContain('Profile');
    expect(DICT.en['scp.noPat.body']).toContain('Profile');
    expect(DICT.id['scp.error.pat']).toContain('Profile');
  });

  it('cleanup() fetcher saat unmount, termasuk hasil yang datang sesudah layar ditutup', () => {
    const effect = src.slice(src.indexOf('useEffect(() => {'), src.indexOf('const project = useMemo('));
    expect(effect).toContain('return () => {');
    expect(effect).toContain('mountedRef.current = false;');
    expect(effect).toContain('if (fetcher) void fetcher.cleanup();');
    expect(effect).toContain('}, []);');
    expect(src).toContain('if (res.ok && !mountedRef.current) void res.fetcher.cleanup();');
  });
});

describe('ScDocumentView: loadImage untuk Versi Confluence (Requirement 33.5, 33.9)', () => {
  const src = read('components/ScDocumentView.tsx');
  const remote = src.slice(src.indexOf('function RemoteImage('), src.indexOf('function ImageThumb('));

  it('gambar diunduh saat baris Capture_Device dibuka (RemoteImage hanya dirender di baris terbuka)', () => {
    expect(src).toContain('loadImage?: ScLoadImage;');
    const open = src.indexOf('{open ? (');
    expect(open).toBeGreaterThan(0);
    expect(src.indexOf('<RemoteImage', open)).toBeGreaterThan(open);
    expect(remote).toMatch(/useEffect\(\(\) => \{[\s\S]*?loadImage\(item\)\.then\(/);
    expect(remote).toContain('alive = false;');
  });

  it('indikator muat, lalu thumbnail atau nama berkas dengan label gagal', () => {
    expect(remote).toContain('<ActivityIndicator size="small" color={c.ink3} />');
    expect(remote).toContain('return <ImageThumb item={shown} onOpen={onOpen} />;');
    const thumb = src.slice(src.indexOf('function ImageThumb('));
    expect(thumb).toContain("t('scp.failed.label', { name: item.filename })");
    expect(thumb).toContain("if (uri === '' || failed) {");
  });
});

describe('ScDocumentView mengikuti tema (Requirement 32.10)', () => {
  const src = read('components/ScDocumentView.tsx');

  it('warna dari useTheme, tanpa warna literal', () => {
    expect(src).toContain("import { useTheme } from '../theme/ThemeProvider';");
    expect(src).toMatch(/const \{ c \} = useTheme\(\);/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/\brgba?\(/);
  });
});

describe('berkas baru Phase 12 tanpa dialog sistem', () => {
  it.each(NEW_FILES)('%s tidak memakai Alert', (rel) => {
    const src = read(rel);
    expect(src).not.toContain('Alert.alert');
    expect(src).not.toMatch(/\bAlert\b/);
  });
});

describe('kunci i18n scp.*', () => {
  const idKeys = Object.keys(scPreview.id).sort();
  const enKeys = Object.keys(scPreview.en).sort();

  it('id dan en identik, semua berawalan scp., nilai tidak kosong (Requirement 32.10)', () => {
    expect(idKeys.length).toBeGreaterThan(0);
    expect(idKeys).toEqual(enKeys);
    for (const k of idKeys) {
      expect(k.startsWith('scp.')).toBe(true);
      expect([k, (scPreview.id as Record<string, string>)[k].trim() !== '']).toEqual([k, true]);
      expect([k, (scPreview.en as Record<string, string>)[k].trim() !== '']).toEqual([k, true]);
    }
  });

  it('terdaftar di DICT', () => {
    for (const lang of ['id', 'en'] as const) {
      expect(Object.keys(DICT[lang]).filter((k) => k.startsWith('scp.')).sort()).toEqual(idKeys);
    }
    expect(DICT.id['scp.open']).toBe('Preview SC Page');
    expect(DICT.en['scp.open']).toBe('Preview SC Page');
  });

  it('setiap kunci scp.* yang dipakai di sumber tersedia di id dan en', () => {
    const files = [...NEW_FILES, 'screens/ProjectDetailScreen.tsx'];
    const used = new Set<string>();
    for (const rel of files) for (const m of read(rel).matchAll(/'(scp\.[^']+)'/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(0);
    for (const key of used) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
  });
});

describe('previewModesOf (Requirement 33.1, 33.2)', () => {
  it('tanpa SC_Page hanya Lokal', () => {
    expect(previewModesOf({})).toEqual(['local']);
    expect(previewModesOf({ scPage: undefined })).toEqual(['local']);
    expect(previewModesOf({ scPage: { pageId: '', pageUrl: 'https://confluence.bri.co.id/x/abc' } })).toEqual(['local']);
    expect(previewModesOf({ scPage: { pageId: '   ', pageUrl: '' } })).toEqual(['local']);
  });

  it('dengan SC_Page: Lokal lalu Versi Confluence', () => {
    expect(previewModesOf({ scPage: { pageId: '123456', pageUrl: 'https://confluence.bri.co.id/x/abc' } })).toEqual([
      'local',
      'confluence',
    ]);
  });
});

/* ================= localScDocumentOf (selector murni) ================= */

const NOW = new Date('2025-03-04T05:06:07.000Z');
const IMG = 'file:///data/app/files/evidence/a.jpg';

function project(partial: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    title: 'Login BRImo',
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Approved',
    createdAt: '2025-01-01T00:00:00.000Z',
    ...partial,
  };
}

function tc(id: string, order: number, projectId = 'p1'): ScenarioTestCase {
  return {
    id,
    projectId,
    functionName: `Fungsi ${id}`,
    name: `Skenario ${id}`,
    testData: '',
    steps: ['buka aplikasi'],
    expectedResult: 'berhasil',
    order,
  };
}

const passWithImage: RunTestCaseResult = {
  scenarioTestCaseId: 'tc1',
  result: 'Pass',
  evidence: [
    { id: 'ev1', testCaseId: 'tc1', type: 'image', uri: IMG, device: 'Android', capturedAt: '2025-01-02T00:00:00.000Z' },
  ],
};

function savedRun(pn: string, results: RunTestCaseResult[]): ProjectRun {
  return {
    id: 'r1',
    projectId: 'p1',
    title: 'Login BRImo',
    productId: 'brimo',
    finishedAt: '2025-01-02T00:00:00.000Z',
    confirmedAt: '2025-01-02T00:00:00.000Z',
    testerPersonalNumber: pn,
    testerDisplayName: null,
    results,
    pass: results.filter((r) => r.result === 'Pass').length,
    fail: 0,
    blocked: 0,
    total: results.length,
    confluence: { status: 'not_sent' },
  };
}

function stateWith(partial: Partial<AppState>): AppState {
  return {
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
    ...partial,
  };
}

describe('localScDocumentOf', () => {
  it('null bila project tidak ada atau tanpa test case', () => {
    expect(localScDocumentOf(stateWith({}), 'p1', '12345', NOW)).toBeNull();
    const noTc = stateWith({ projects: [project()], scenarioTestCases: [tc('x', 1, 'p2')] });
    expect(localScDocumentOf(noTc, 'p1', '12345', NOW)).toBeNull();
  });

  it('Versi_Lokal dari draft: urutan TC, ringkasan, meta, dan evidence lokal', () => {
    const state = stateWith({
      projects: [project({ draftResults: [passWithImage] })],
      scenarioTestCases: [tc('tc2', 2), tc('tc1', 1)],
    });
    const doc = localScDocumentOf(state, 'p1', '  98765 ', NOW);
    expect(doc).not.toBeNull();
    if (!doc) return;
    expect(doc.source).toBe('local');
    expect(doc.meta).toEqual({
      title: 'Login BRImo',
      productName: 'BRImo',
      status: 'Approved',
      testerPn: '98765',
      exportedAt: NOW.toISOString(),
    });
    expect(doc.tcs.map((t) => [t.no, t.name, t.result])).toEqual([
      [1, 'Skenario tc1', 'Pass'],
      [2, 'Skenario tc2', null],
    ]);
    expect(doc.summary).toEqual({ pass: 1, fail: 0, blocked: 0, notYet: 1, total: 2 });
    const android = doc.tcs[0].captures.find((c) => c.device === 'Android');
    expect(android?.items).toHaveLength(1);
    expect(android?.items[0]).toMatchObject({ kind: 'image', localUri: IMG });
    // Daftar Capture_Device sama untuk setiap TC; TC tanpa evidence tetap punya baris kosong.
    expect(doc.tcs[1].captures.map((c) => c.device)).toEqual(doc.tcs[0].captures.map((c) => c.device));
    expect(doc.tcs[1].captures.every((c) => c.items.length === 0)).toBe(true);
  });

  it('PN dari run tersimpan lebih dulu, cadangan session, kosong menjadi null', () => {
    const tcs = [tc('tc1', 1)];
    const withRun = stateWith({ projects: [project()], scenarioTestCases: tcs, projectRuns: [savedRun('12345', [passWithImage])] });
    expect(localScDocumentOf(withRun, 'p1', '98765', NOW)?.meta.testerPn).toBe('12345');
    expect(localScDocumentOf(withRun, 'p1', '98765', NOW)?.tcs[0].result).toBe('Pass');

    const blankRun = stateWith({ projects: [project()], scenarioTestCases: tcs, projectRuns: [savedRun('  ', [])] });
    expect(localScDocumentOf(blankRun, 'p1', '98765', NOW)?.meta.testerPn).toBe('98765');

    const noRun = stateWith({ projects: [project()], scenarioTestCases: tcs });
    expect(localScDocumentOf(noRun, 'p1', null, NOW)?.meta.testerPn).toBeNull();
    expect(localScDocumentOf(noRun, 'p1', '   ', NOW)?.meta.testerPn).toBeNull();
  });

  it('produk di luar katalog memakai id produk', () => {
    const state = stateWith({ projects: [project({ productId: 'xyz' })], scenarioTestCases: [tc('tc1', 1)] });
    expect(localScDocumentOf(state, 'p1', null, NOW)?.meta.productName).toBe('xyz');
  });

  it('tidak mengubah state', () => {
    const state = stateWith({
      projects: [project({ draftResults: [passWithImage] })],
      scenarioTestCases: [tc('tc2', 2), tc('tc1', 1)],
      projectRuns: [savedRun('12345', [passWithImage])],
    });
    const before = JSON.parse(JSON.stringify(state));
    localScDocumentOf(state, 'p1', '98765', NOW);
    expect(state).toEqual(before);
  });
});

/* ================= loadScPagePreviewOf (Versi_Confluence) ================= */

const CONF_BASE = 'https://confluence.bri.co.id';
const SC_PAGE = { pageId: '4242', pageUrl: `${CONF_BASE}/pages/viewpage.action?pageId=4242` };
const PREVIEW_PAT = 'pat-preview';
const PREVIEW_BODY = buildConfluenceStorageBody({
  run: { results: [passWithImage, { scenarioTestCaseId: 'tc2', result: 'Fail', evidence: [] }] },
  testCases: [tc('tc1', 1), tc('tc2', 2)],
  deviceLabels: ['Android', 'iOS'],
  testerPn: '12345',
});

type PreviewOpts = {
  token?: string | null;
  test?: ClientResult<{ displayName: string | null }>;
  body?: ClientResult<string>;
};

function previewDeps(opts: PreviewOpts = {}) {
  const calls: string[] = [];
  const fetchers: { base: string; pageId: string; auth: ConfluenceAuth }[] = [];
  // Hanya metode yang dipakai jalur baca; metode lain tidak boleh terpanggil.
  const client = {
    async testConnection() {
      calls.push('testConnection');
      return opts.test ?? { ok: true, value: { displayName: 'Tester' } };
    },
    async getPageBody(_b: string, _a: ConfluenceAuth, id: string) {
      calls.push(`getPageBody:${id}`);
      return opts.body ?? { ok: true, value: PREVIEW_BODY };
    },
    async getPage(_b: string, _a: ConfluenceAuth, id: string) {
      calls.push(`getPage:${id}`);
      return { ok: true, value: { id, spaceKey: 'MOA', title: 'SC - Login BRImo (Confluence)' } };
    },
    async findPageByTitle() {
      calls.push('findPageByTitle');
      return { ok: true, value: null };
    },
    async resolveShortLink() {
      calls.push('resolveShortLink');
      return { ok: false, error: { kind: 'bad_response' }, message: 'x' };
    },
  } as unknown as ConfluenceClient;
  const token = opts.token === undefined ? PREVIEW_PAT : opts.token;
  const publish: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    session: { tokenId: 'SESS' },
    loadToken: async () => (token === null ? null : { token }),
    onPatRejected: async () => undefined,
    fileExists: async () => true,
    save: () => {
      calls.push('save');
    },
    now: () => NOW,
  };
  const fetcher: ConfluenceAttachmentFetcher = {
    fetch: async () => ({ ok: false, kind: 'http', status: 404 }),
    cleanup: async () => undefined,
  };
  const deps = {
    publish,
    makeFetcher: (a: { base: string; pageId: string; auth: ConfluenceAuth }) => {
      fetchers.push(a);
      return fetcher;
    },
    now: NOW,
  };
  return { calls, fetchers, fetcher, deps };
}

const http401: ConfluenceError = { kind: 'http', status: 401, duplicateTitle: false };
const http404: ConfluenceError = { kind: 'http', status: 404, duplicateTitle: false };

describe('loadScPagePreviewOf', () => {
  const scProject = project({ scPage: SC_PAGE });

  it('sukses: ScDocument Versi_Confluence dan fetcher untuk pageId project; hanya membaca', async () => {
    const p = previewDeps();
    const before = JSON.parse(JSON.stringify(scProject));
    const out = await loadScPagePreviewOf(scProject, p.deps);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.fetcher).toBe(p.fetcher);
    expect(p.fetchers).toEqual([{ base: CONF_BASE, pageId: '4242', auth: { kind: 'pat', token: PREVIEW_PAT } }]);
    expect(out.doc.source).toBe('confluence');
    expect(out.doc.meta).toEqual({
      title: 'Login BRImo (Confluence)',
      productName: 'BRImo',
      status: 'Approved',
      testerPn: null,
      exportedAt: NOW.toISOString(),
    });
    expect(out.doc.tcs.map((t) => [t.no, t.name, t.result])).toEqual([
      [1, 'Skenario tc1', 'Pass'],
      [2, 'Skenario tc2', 'Fail'],
    ]);
    const android = out.doc.tcs[0].captures.find((c) => c.device === 'Android');
    expect(android?.items.map((i) => i.kind)).toEqual(['image']);
    expect(android?.items[0].localUri).toBeUndefined();
    expect(p.calls).toEqual(expect.arrayContaining(['getPageBody:4242', 'getPage:4242']));
    expect(p.calls).not.toContain('save');
    expect(p.calls).not.toContain('findPageByTitle');
    expect(scProject).toEqual(before);
  });

  it('tanpa PAT: pat dengan pesan ke Profile, tanpa request dan tanpa fetcher', async () => {
    for (const token of [null, '  ']) {
      const p = previewDeps({ token });
      expect(await loadScPagePreviewOf(scProject, p.deps)).toEqual({
        ok: false,
        reason: 'pat',
        message: 'scp.noPat.body',
      });
      expect(p.calls).toHaveLength(0);
      expect(p.fetchers).toHaveLength(0);
    }
  });

  it('PAT ditolak: pat dengan scp.error.pat', async () => {
    const p = previewDeps({ test: { ok: false, error: http401, message: 'x' } });
    expect(await loadScPagePreviewOf(scProject, p.deps)).toEqual({ ok: false, reason: 'pat', message: 'scp.error.pat' });
  });

  it('body tanpa TC: notSc tanpa fetcher', async () => {
    const p = previewDeps({ body: { ok: true, value: '<p>bukan SC</p>' } });
    expect(await loadScPagePreviewOf(scProject, p.deps)).toEqual({
      ok: false,
      reason: 'notSc',
      message: 'scp.error.notSc',
    });
    expect(p.fetchers).toHaveLength(0);
  });

  it('404 atau project tanpa SC_Page: read', async () => {
    const notFound = previewDeps({ body: { ok: false, error: http404, message: 'x' } });
    expect(await loadScPagePreviewOf(scProject, notFound.deps)).toEqual({
      ok: false,
      reason: 'read',
      message: 'scp.error.read',
    });

    const none = previewDeps();
    expect(await loadScPagePreviewOf(project(), none.deps)).toMatchObject({ ok: false, reason: 'read' });
    expect(await loadScPagePreviewOf(undefined, none.deps)).toMatchObject({ ok: false, reason: 'read' });
    expect(none.calls).toHaveLength(0);
  });
});
