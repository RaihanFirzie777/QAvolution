// Phase 12 task 44.8: PDF_Lokal lewat PdfPort tiruan (Requirement 35.9, 36.2, 36.5, 40.1).
// Phase 12 task 45.2: Endpoint_PDF_Confluence dan cadangan lokal (Requirement 35.1-35.9, 40.3).
// Phase 12 task 46.2: exportFromLink (Mode_Link) dengan klien Confluence dan port palsu (Requirement 37.1-37.8).
import fc from 'fast-check';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../../constants/config';
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import { isAllowedHost } from '../../utils/confluenceFolderUrl';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import { isCachePath } from '../evidenceStorage';
import type { PdfDownloadRequest, PdfDownloadResult } from '../expoAdapters';
import { PDF_UNAVAILABLE, type PdfPort } from '../pdfAdapters';
import type { CacheDownloadPort } from '../confluenceAttachments';
import type { PublishDeps } from '../confluencePublish';
import {
  CONFLUENCE_PDF_TIMEOUT_MS,
  SCX_ERROR_NOT_SC,
  SCX_ERROR_PAT,
  SCX_ERROR_READ,
  SC_EXPORT_DIR,
  SC_EXPORT_IMG_DIR,
  buildLocalPdf,
  clearExportCache,
  confluencePdfUrl,
  downloadConfluencePdf,
  exportFromLink,
  exportFromProject,
  isPdfMagic,
  localImageSource,
  scExportDir,
  type ExportStep,
  type ScExportDeps,
} from '../scPdfExport';
import { PDF_PAGE_SIZE, pdfFileName, type ScPdfLabels } from '../../utils/scPdfHtml';
import type { ScDocument } from '../../utils/scDocument';

const CACHE = 'file:///data/user/0/app/cache/';
const DOCS = 'file:///data/user/0/app/files/';
const PRINTED = `${CACHE}Print/print-1.pdf`;
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUg==';

const LABELS: ScPdfLabels = {
  product: 'Produk',
  status: 'Status',
  tester: 'PN Tester',
  exportedAt: 'Tanggal export',
  summary: 'Ringkasan',
  pass: 'Pass',
  fail: 'Fail',
  blocked: 'Blocked',
  notYet: 'Not yet',
  total: 'Total',
  no: 'No. Test Case',
  functionName: 'Function',
  scenario: 'Scenario',
  testData: 'Input Data',
  steps: 'Steps',
  expectedResult: 'Expected Result',
  result: 'Result',
  screenCapture: 'Screen Capture',
  imageFailed: 'gagal dimuat',
};

function makeDoc(): ScDocument {
  return {
    source: 'local',
    meta: {
      title: 'Login <A&B>',
      productName: 'BRImo',
      status: 'Draft',
      testerPn: '00123456',
      exportedAt: '2025-01-02T03:04:05.000Z',
    },
    summary: { pass: 1, fail: 1, blocked: 0, notYet: 0, total: 2 },
    tcs: [
      {
        no: 1,
        jiraKey: 'QA-1',
        functionName: 'Login',
        name: 'Login dengan PIN benar',
        testData: 'PIN 123456',
        steps: ['Buka aplikasi', 'Masukkan PIN'],
        expectedResult: 'Masuk ke beranda',
        result: 'Pass',
        missing: false,
        captures: [
          {
            device: 'Android',
            items: [
              { filename: 'TC01_Android_1.png', kind: 'image', localUri: `${DOCS}evidence/ev1.png` },
              { filename: 'TC01_Android_2.jpg', kind: 'image', localUri: `${DOCS}evidence/hilang.jpg` },
              { filename: 'TC01_Android_3.mp4', kind: 'video', localUri: `${DOCS}evidence/ev3.mp4` },
            ],
          },
        ],
      },
      {
        no: 2,
        jiraKey: null,
        functionName: 'Login',
        name: 'Login dengan PIN salah',
        testData: '',
        steps: [],
        expectedResult: 'Pesan galat tampil',
        result: 'Fail',
        missing: false,
        captures: [
          { device: 'iOS', items: [{ filename: 'TC02_iOS_1.png', kind: 'image' }] }, // tanpa localUri
        ],
      },
    ],
  };
}

type Calls = {
  printed: { html: string; size: { width: number; height: number } }[];
  read: string[];
  moved: [string, string][];
  ensured: string[];
  removed: string[];
  downloads: unknown[];
};

/** PdfPort tiruan. `files` adalah isi base64 per uri; uri lain gagal dibaca. */
function makePort(over: Partial<PdfPort> = {}, files: Record<string, string> = {}) {
  const calls: Calls = { printed: [], read: [], moved: [], ensured: [], removed: [], downloads: [] };
  const port: PdfPort = {
    printToFile: async (html, size) => {
      calls.printed.push({ html, size });
      return PRINTED;
    },
    readBase64: async (uri) => {
      calls.read.push(uri);
      const data = files[uri];
      if (data === undefined) throw new Error('ENOENT');
      return data;
    },
    move: async (from, to) => void calls.moved.push([from, to]),
    ensureDir: async (uri) => void calls.ensured.push(uri),
    remove: async (uri) => void calls.removed.push(uri),
    download: async (req) => {
      calls.downloads.push(req);
      throw new Error('unexpected download');
    },
    saveViaSaf: async () => 'failed',
    openPdf: async () => false,
    cacheRoot: () => CACHE,
    ...over,
  };
  return { port, calls };
}

const IMAGE_FILES = { [`${DOCS}evidence/ev1.png`]: PNG_BASE64 };

/** Folder tab Cache_Export (Phase 12 Enhancement task 48.1): PDF hasil dan berkas sementara per tab. */
const PROJECT_DIR = `${CACHE}${SC_EXPORT_DIR}project/`;
const LINK_DIR = `${CACHE}${SC_EXPORT_DIR}link/`;

describe('buildLocalPdf', () => {
  it('mencetak HTML yang memuat Sampul lalu satu tabel per TC, ukuran A4, dan dipindah ke sc-export/', async () => {
    const doc = makeDoc();
    const { port, calls } = makePort({}, IMAGE_FILES);
    const res = await buildLocalPdf(doc, port, 'SC - Login.pdf', LABELS, localImageSource);

    expect(res).toEqual({ ok: true, uri: `${CACHE}${SC_EXPORT_DIR}SC - Login.pdf` });
    expect(calls.printed).toHaveLength(1);
    const { html, size } = calls.printed[0];
    expect(size).toEqual({ width: 595, height: 842 });
    expect(size).toEqual({ width: PDF_PAGE_SIZE.width, height: PDF_PAGE_SIZE.height });

    const cover = html.indexOf('class="cover"');
    const firstTc = html.indexOf('<table class="tc">');
    expect(cover).toBeGreaterThan(-1);
    expect(firstTc).toBeGreaterThan(cover);
    expect(html.split('<table class="tc">')).toHaveLength(doc.tcs.length + 1);
    expect(html).toContain('Login &lt;A&amp;B&gt;');
    expect(html).not.toContain('Login <A&B>');
    expect(html).toContain('00123456');
    expect(html.indexOf('Login dengan PIN benar')).toBeGreaterThan(cover);
    expect(html.indexOf('Login dengan PIN salah')).toBeGreaterThan(html.indexOf('Login dengan PIN benar'));

    expect(calls.ensured).toEqual([`${CACHE}${SC_EXPORT_DIR}`]);
    expect(calls.moved).toEqual([[PRINTED, `${CACHE}${SC_EXPORT_DIR}SC - Login.pdf`]]);
  });

  it('gambar yang gagal dibaca tetap menghasilkan PDF dengan nama berkas dan label gagal; video hanya nama', async () => {
    const { port, calls } = makePort({}, IMAGE_FILES);
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, localImageSource);

    expect(res.ok).toBe(true);
    const { html } = calls.printed[0];
    expect(html).toContain(`data:image/png;base64,${PNG_BASE64}`);
    expect(html).toContain('TC01_Android_2.jpg (gagal dimuat)'); // readBase64 melempar
    expect(html).toContain('TC02_iOS_1.png (gagal dimuat)'); // tanpa localUri, tidak dibaca
    expect(html).toContain('TC01_Android_3.mp4');
    expect(html).not.toContain('TC01_Android_3.mp4 (gagal dimuat)');
    // Hanya gambar dengan uri yang dibaca, satu kali per item; video tidak pernah dibaca.
    expect(calls.read).toEqual([`${DOCS}evidence/ev1.png`, `${DOCS}evidence/hilang.jpg`]);
  });

  it('sumber gambar yang melempar diperlakukan sebagai gambar gagal dimuat', async () => {
    const { port, calls } = makePort({}, IMAGE_FILES);
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, async () => {
      throw new Error('sumber rusak');
    });
    expect(res.ok).toBe(true);
    expect(calls.printed[0].html).toContain('TC01_Android_1.png (gagal dimuat)');
    expect(calls.printed[0].html).not.toContain('data:image/');
  });

  it('modul expo-print tidak ada menjadi scx.error.pdfUnavailable yang tidak retryable', async () => {
    const { port, calls } = makePort({
      printToFile: async () => {
        throw new Error(PDF_UNAVAILABLE);
      },
    });
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, localImageSource);
    expect(res).toEqual({ ok: false, messageKey: 'scx.error.pdfUnavailable', retryable: false });
    expect(calls.moved).toEqual([]);
  });

  it('galat cetak lain menjadi scx.error.build yang retryable', async () => {
    const { port, calls } = makePort({
      printToFile: async () => {
        throw new Error('WebView crash');
      },
    });
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, localImageSource);
    expect(res).toEqual({ ok: false, messageKey: 'scx.error.build', retryable: true });
    expect(calls.moved).toEqual([]);
  });

  it('pindah berkas gagal menjadi scx.error.build dan berkas cetak dihapus', async () => {
    const { port, calls } = makePort({
      move: async () => {
        throw new Error('disk penuh');
      },
    });
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, localImageSource);
    expect(res).toEqual({ ok: false, messageKey: 'scx.error.build', retryable: true });
    expect(calls.removed).toContain(PRINTED);
  });

  it('tanpa cacheDirectory tidak mencetak dan gagal', async () => {
    const { port, calls } = makePort({ cacheRoot: () => null });
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, localImageSource);
    expect(res).toEqual({ ok: false, messageKey: 'scx.error.build', retryable: true });
    expect(calls.printed).toEqual([]);
  });

  it('nama berkas tidak aman diganti SC.pdf sehingga target tetap di dalam sc-export/', async () => {
    for (const bad of ['../evil.pdf', 'a/b.pdf', '.hidden.pdf', 'tanpa-ekstensi', '']) {
      const { port } = makePort();
      const res = await buildLocalPdf(makeDoc(), port, bad, LABELS, localImageSource);
      expect(res).toEqual({ ok: true, uri: `${CACHE}${SC_EXPORT_DIR}SC.pdf` });
    }
  });
});

describe('scExportDir dan clearExportCache', () => {
  it('scExportDir memakai cacheRoot dengan atau tanpa garis miring akhir, null tanpa cache', () => {
    expect(scExportDir({ cacheRoot: () => CACHE })).toBe(`${CACHE}sc-export/`);
    expect(scExportDir({ cacheRoot: () => CACHE.slice(0, -1) })).toBe(`${CACHE}sc-export/`);
    expect(scExportDir({ cacheRoot: () => null })).toBeNull();
    expect(scExportDir({ cacheRoot: () => '' })).toBeNull();
  });

  it('menghapus tepat folder cache/sc-export/ yang berada di dalam cacheDirectory', async () => {
    const { port, calls } = makePort();
    await clearExportCache(port);
    expect(calls.removed).toEqual([`${CACHE}sc-export/`]);
    for (const uri of calls.removed) expect(isCachePath(uri, CACHE)).toBe(true);
  });

  it('tanpa cacheDirectory tidak menghapus apa pun', async () => {
    for (const root of [null, '']) {
      const { port, calls } = makePort({ cacheRoot: () => root });
      await clearExportCache(port);
      expect(calls.removed).toEqual([]);
    }
  });

  it('galat hapus tidak dilempar ke pemanggil', async () => {
    const { port } = makePort({
      remove: async () => {
        throw new Error('terkunci');
      },
    });
    await expect(clearExportCache(port)).resolves.toBeUndefined();
  });

  // Phase 12 Enhancement task 48.2 (Requirement 42.4, 42.5): folder per tab.
  it("scExportDir dengan tab 'project' dan 'link' memberi sc-export/<tab>/; tab tidak dikenal null", () => {
    expect(scExportDir({ cacheRoot: () => CACHE }, 'project')).toBe(PROJECT_DIR);
    expect(scExportDir({ cacheRoot: () => CACHE }, 'link')).toBe(LINK_DIR);
    expect(scExportDir({ cacheRoot: () => CACHE.slice(0, -1) }, 'link')).toBe(LINK_DIR);
    expect(scExportDir({ cacheRoot: () => null }, 'project')).toBeNull();
    for (const bad of ['../', 'img', '', 'toString', '__proto__']) {
      expect([bad, scExportDir({ cacheRoot: () => CACHE }, bad as 'project')]).toEqual([bad, null]);
    }
  });

  it.each(['project', 'link'] as const)('clearExportCache dengan tab %s hanya menghapus folder tab itu', async (tab) => {
    const { port, calls } = makePort();
    await clearExportCache(port, tab);
    expect(calls.removed).toEqual([tab === 'project' ? PROJECT_DIR : LINK_DIR]);
    expect(calls.removed).not.toContain(`${CACHE}${SC_EXPORT_DIR}`);
    for (const uri of calls.removed) expect(isCachePath(uri, CACHE)).toBe(true);
  });

  it('clearExportCache tanpa tab menghapus seluruh sc-export/ (kedua folder tab ikut)', async () => {
    const { port, calls } = makePort();
    await clearExportCache(port);
    expect(calls.removed).toEqual([`${CACHE}${SC_EXPORT_DIR}`]);
    expect(PROJECT_DIR.startsWith(calls.removed[0])).toBe(true);
    expect(LINK_DIR.startsWith(calls.removed[0])).toBe(true);
  });

  it('clearExportCache dengan tab tanpa cacheDirectory tidak menghapus apa pun', async () => {
    const { port, calls } = makePort({ cacheRoot: () => null });
    await clearExportCache(port, 'project');
    await clearExportCache(port, 'link');
    expect(calls.removed).toEqual([]);
  });

  it.each(['project', 'link'] as const)('buildLocalPdf dengan tab %s memindahkan PDF ke folder tab', async (tab) => {
    const dir = tab === 'project' ? PROJECT_DIR : LINK_DIR;
    const { port, calls } = makePort({}, IMAGE_FILES);
    const res = await buildLocalPdf(makeDoc(), port, 'SC - Login.pdf', LABELS, localImageSource, tab);
    expect(res).toEqual({ ok: true, uri: `${dir}SC - Login.pdf` });
    expect(calls.ensured).toEqual([dir]);
    expect(calls.moved).toEqual([[PRINTED, `${dir}SC - Login.pdf`]]);
    expect(calls.removed).toEqual([`${dir}SC - Login.pdf`]); // berkas lama di folder tab saja
  });
});

describe('exportFromProject tanpa SC_Page', () => {
  function makeDeps(port: PdfPort) {
    const requests: string[] = [];
    const client = new Proxy(
      {},
      {
        get: (_target, prop) => () => {
          requests.push(`client.${String(prop)}`);
          return Promise.reject(new Error('unexpected request'));
        },
      },
    ) as unknown as PublishDeps['client'];
    const publish: PublishDeps = {
      client,
      allowedHostSuffixes: ['.bri.co.id'],
      session: { tokenId: 'token-1' },
      loadToken: async () => {
        requests.push('loadToken');
        return null;
      },
      fileExists: async () => {
        requests.push('fileExists');
        return true;
      },
      save: () => void requests.push('save'),
      now: () => new Date('2025-01-02T03:04:05.000Z'),
    };
    const attachmentPort: CacheDownloadPort = async () => {
      requests.push('attachmentPort');
      throw new Error('unexpected request');
    };
    const deps: ScExportDeps = {
      publish,
      pdf: port,
      attachmentPort,
      labels: LABELS,
      now: () => new Date('2025-01-02T03:04:05.000Z'),
      tab: 'project',
    };
    return { deps, requests };
  }

  it('langsung membuat PDF_Lokal dengan reason no_sc_page tanpa request ke Confluence', async () => {
    const doc = makeDoc();
    const { port, calls } = makePort({}, IMAGE_FILES);
    const { deps, requests } = makeDeps(port);
    const steps: ExportStep[] = [];

    const out = await exportFromProject({ doc, linkUrl: null }, deps, (s) => void steps.push(s));

    const fileName = pdfFileName(doc.meta.title);
    expect(out).toEqual({
      ok: true,
      source: 'local',
      uri: `${PROJECT_DIR}${fileName}`,
      fileName,
      reason: { kind: 'no_sc_page' },
    });
    expect(calls.moved).toEqual([[PRINTED, `${PROJECT_DIR}${fileName}`]]);
    expect(requests).toEqual([]); // tanpa loadToken, client, atau unduhan lampiran
    expect(calls.downloads).toEqual([]); // tanpa unduhan Endpoint_PDF_Confluence
    expect(calls.printed).toHaveLength(1);
    expect(steps).toContain('building');
    expect(steps).not.toContain('confluence');
    expect(steps).not.toContain('resolving');
  });

  it('galat cetak diteruskan sebagai ExportOutcome gagal, tetap tanpa request', async () => {
    const { port } = makePort({
      printToFile: async () => {
        throw new Error(PDF_UNAVAILABLE);
      },
    });
    const { deps, requests } = makeDeps(port);
    const out = await exportFromProject({ doc: makeDoc(), linkUrl: null }, deps, () => undefined);
    expect(out).toEqual({ ok: false, messageKey: 'scx.error.pdfUnavailable', retryable: false });
    expect(requests).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Endpoint_PDF_Confluence dan cadangan lokal (task 45.2)
// ---------------------------------------------------------------------------

const BASE = 'https://confluence.bri.co.id';
const PAT = 'pat-token-rahasia';
const DL_TARGET = `${CACHE}${SC_EXPORT_DIR}dl/confluence.pdf`;
const SC_PAGE = { pageId: '555', pageUrl: `${BASE}/pages/viewpage.action?pageId=555` };
const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PDF_CONTENT = new Uint8Array(Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n', 'latin1'));
const HTML_CONTENT = new Uint8Array(Buffer.from('<!DOCTYPE html><html><body>Log in</body></html>', 'utf8'));

const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64');
const startsWithMagic = (bytes: Uint8Array): boolean =>
  bytes.length >= PDF_MAGIC_BYTES.length && PDF_MAGIC_BYTES.every((b, i) => bytes[i] === b);

/** Isi berkas acak: byte acak, PDF valid, HTML, dan nyaris PDF (4 byte pertama `%PDF`). */
const bytesArb: fc.Arbitrary<Uint8Array> = fc.oneof(
  fc.uint8Array({ maxLength: 64 }),
  fc.uint8Array({ maxLength: 64 }).map((rest) => Uint8Array.from([...PDF_MAGIC_BYTES, ...rest])),
  fc.string({ maxLength: 40 }).map((s) => new Uint8Array(Buffer.from(`<html>${s}`, 'utf8'))),
  fc.uint8Array({ maxLength: 4 }).map((rest) => Uint8Array.from([...PDF_MAGIC_BYTES.slice(0, 4), ...rest])),
);

/** Respons download tiruan; boleh melempar untuk mensimulasikan galat jaringan. */
type DownloadResponder = (req: PdfDownloadRequest) => PdfDownloadResult;
const ok200: DownloadResponder = (req) => ({ status: 200, uri: req.target });

/**
 * PdfPort tiruan untuk Endpoint_PDF_Confluence: `download` direkam dan dijawab `respond`; berkas unduhan (target
 * salah satu `download` yang sudah diminta) dibaca dari `content` sesuai position/length; berkas lain dari `files`
 * (bawaan IMAGE_FILES).
 * `download` dan `printToFile` dicatat berurutan ke `events`.
 */
function downloadPort(
  respond: DownloadResponder,
  content: Uint8Array,
  events: string[] = [],
  files: Record<string, string> = IMAGE_FILES,
) {
  const { port, calls } = makePort({}, files);
  const readFile = port.readBase64;
  const print = port.printToFile;
  port.download = async (req) => {
    events.push('download');
    calls.downloads.push(req);
    return respond(req);
  };
  port.readBase64 = async (uri, opts) => {
    if (!(calls.downloads as PdfDownloadRequest[]).some((d) => d.target === uri)) return readFile(uri, opts);
    calls.read.push(uri);
    const start = opts?.position ?? 0;
    const end = opts ? start + opts.length : content.length;
    return b64(content.subarray(start, end));
  };
  port.printToFile = async (html, size) => {
    events.push('printToFile');
    return print(html, size);
  };
  return { port, calls, downloads: calls.downloads as PdfDownloadRequest[] };
}

describe('isPdfMagic', () => {
  // Feature: phase12-sc-preview-pdf, Property 9: Klasifikasi hasil unduhan PDF Confluence
  // **Validates: Requirements 35.2**
  it('isPdfMagic(base64(bytes)) benar tepat bila bytes diawali %PDF-', () => {
    fc.assert(
      fc.property(bytesArb, (bytes) => {
        expect(isPdfMagic(b64(bytes))).toBe(startsWithMagic(bytes));
      }),
      { numRuns: 300 },
    );
  });

  it('contoh: awalan base64 dengan spasi, %PDF tanpa tanda hubung, kosong, dan base64 rusak', () => {
    expect(isPdfMagic(b64(PDF_CONTENT.subarray(0, 8)))).toBe(true);
    expect(isPdfMagic('JVBE Ri0x\nLjcK')).toBe(true);
    expect(isPdfMagic('JVBERg==')).toBe(false); // "%PDF" saja
    expect(isPdfMagic(b64(HTML_CONTENT.subarray(0, 8)))).toBe(false);
    expect(isPdfMagic('')).toBe(false);
    expect(isPdfMagic('JV*ERi0x')).toBe(false); // karakter di luar alfabet base64
  });
});

describe('downloadConfluencePdf', () => {
  const auth = { kind: 'pat' as const, token: PAT };
  const run = (port: PdfPort, base = BASE) =>
    downloadConfluencePdf({
      base,
      pageId: '555',
      auth,
      allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
      port,
      target: DL_TARGET,
    });

  // Feature: phase12-sc-preview-pdf, Property 9: Klasifikasi hasil unduhan PDF Confluence
  // **Validates: Requirements 35.2, 35.3, 35.4**
  it('ok tepat bila status 200 dan isi diawali %PDF-; selain itu not_pdf atau http, dan berkas target dihapus', async () => {
    const statusArb = fc.oneof(fc.constant(200), fc.integer({ min: 100, max: 599 }));
    await fc.assert(
      fc.asyncProperty(statusArb, bytesArb, fc.boolean(), async (status, bytes, uriIsTarget) => {
        const { port, calls, downloads } = downloadPort(
          (req) => ({ status, uri: uriIsTarget ? req.target : null }),
          bytes,
        );
        const res = await run(port);
        expect(downloads).toHaveLength(1);
        if (status === 200 && startsWithMagic(bytes)) {
          expect(res).toEqual({ ok: true, uri: DL_TARGET });
          expect(calls.removed).not.toContain(DL_TARGET);
        } else {
          expect(res).toEqual(status === 200 ? { ok: false, kind: 'not_pdf' } : { ok: false, kind: 'http', status });
          expect(calls.removed).toContain(DL_TARGET);
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phase12-sc-preview-pdf, Property 8: PAT hanya dikirim ke host yang diizinkan
  // **Validates: Requirements 35.7, 40.3**
  it('port hanya dipanggil untuk host yang diizinkan; host lain host_not_allowed tanpa header Authorization', async () => {
    const label = fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/);
    const hostArb = fc.oneof(
      fc.domain(),
      label.map((l) => `${l}.bri.co.id`),
      label.map((l) => `bri.co.id.${l}.com`),
      label.map((l) => `${l}bri.co.id`),
      fc.constantFrom('bri.co.id', 'BRI.CO.ID', 'CONFLUENCE.BRI.CO.ID', 'localhost', '127.0.0.1', 'bri.co.id.evil.com'),
    );
    const baseArb = fc
      .tuple(
        hostArb,
        fc.constantFrom('https://', 'http://', 'ftp://', 'https://user@'),
        fc.constantFrom('', '/', ':8443', '/confluence'),
      )
      .map(([host, scheme, suffix]) => ({ host, base: `${scheme}${host}${suffix}` }));
    const patArb = fc.string({ minLength: 8, maxLength: 40 }).filter((s) => s.trim() !== '');
    await fc.assert(
      fc.asyncProperty(baseArb, patArb, async ({ host, base }, pat) => {
        const { port, calls, downloads } = downloadPort(ok200, PDF_CONTENT);
        const res = await downloadConfluencePdf({
          base,
          pageId: '555',
          auth: { kind: 'pat', token: pat },
          allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
          port,
          target: DL_TARGET,
        });
        const allowed =
          base.startsWith('https://') &&
          !base.includes('@') &&
          isAllowedHost(host.toLowerCase(), CONFLUENCE_ALLOWED_HOST_SUFFIXES);
        if (allowed) {
          expect(res).toEqual({ ok: true, uri: DL_TARGET });
          expect(downloads).toHaveLength(1);
          expect(downloads[0].headers.Authorization).toBe(`Bearer ${pat}`);
          expect(downloads[0].url).toBe(confluencePdfUrl(base.replace(/\/+$/, ''), '555'));
        } else {
          expect(res).toEqual({ ok: false, kind: 'host_not_allowed' });
          expect(downloads).toHaveLength(0);
          expect(downloads.some((d) => 'Authorization' in d.headers)).toBe(false);
          expect(calls.ensured).toEqual([]);
          expect(calls.read).toEqual([]);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('mengirim authHeaders, X-Atlassian-Token, dan Accept ke URL flyingpdf dengan batas waktu 60 detik', async () => {
    const { port, calls, downloads } = downloadPort(ok200, PDF_CONTENT);
    expect(await run(port)).toEqual({ ok: true, uri: DL_TARGET });
    expect(CONFLUENCE_PDF_TIMEOUT_MS).toBe(60_000);
    expect(calls.ensured).toEqual([`${CACHE}${SC_EXPORT_DIR}dl/`]);
    expect(downloads).toEqual([
      {
        url: `${BASE}/spaces/flyingpdf/pdfpageexport.action?pageId=555`,
        target: DL_TARGET,
        headers: { Authorization: `Bearer ${PAT}`, 'X-Atlassian-Token': 'no-check', Accept: 'application/pdf' },
        timeoutMs: CONFLUENCE_PDF_TIMEOUT_MS,
      },
    ]);
    expect(calls.read).toEqual([DL_TARGET]);
    expect(calls.removed).toEqual([]);
  });

  it('timeout menghapus berkas sebagian dan menjadi timeout', async () => {
    const { port, calls } = downloadPort(() => ({ timedOut: true }), PDF_CONTENT);
    expect(await run(port)).toEqual({ ok: false, kind: 'timeout' });
    expect(calls.removed).toContain(DL_TARGET);
    expect(calls.read).toEqual([]);
  });

  it('galat jaringan menjadi network dan berkas dihapus', async () => {
    const { port, calls } = downloadPort(() => {
      throw new Error('ECONNRESET');
    }, PDF_CONTENT);
    expect(await run(port)).toEqual({ ok: false, kind: 'network' });
    expect(calls.removed).toContain(DL_TARGET);
  });
});

describe('exportFromProject dengan SC_Page', () => {
  const DOC_FILE = pdfFileName(makeDoc().meta.title);
  const FINAL = `${PROJECT_DIR}${DOC_FILE}`;
  const PROJECT_DL = `${PROJECT_DIR}dl/confluence.pdf`;

  type ProjectOpts = { token?: string | null; test?: ClientResult<{ displayName: string | null }> };

  /** PublishDeps tiruan: client hanya menjawab testConnection; panggilan lain dicatat dan ditolak. */
  function makeProjectDeps(port: PdfPort, opts: ProjectOpts, events: string[]): ScExportDeps {
    const token = opts.token === undefined ? PAT : opts.token;
    const client = new Proxy(
      {},
      {
        get: (_target, prop) => async () => {
          events.push(`client.${String(prop)}`);
          if (prop === 'testConnection') return opts.test ?? { ok: true, value: { displayName: 'Tester' } };
          throw new Error('unexpected request');
        },
      },
    ) as unknown as PublishDeps['client'];
    const publish: PublishDeps = {
      client,
      allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
      session: { tokenId: 'SESS' },
      loadToken: async () => {
        events.push('loadToken');
        return token === null ? null : { token };
      },
      onPatRejected: async () => undefined,
      fileExists: async () => true,
      save: () => void events.push('save'),
      now: () => new Date('2025-01-02T03:04:05.000Z'),
    };
    const attachmentPort: CacheDownloadPort = async () => {
      events.push('attachmentPort');
      throw new Error('unexpected request');
    };
    return {
      publish,
      pdf: port,
      attachmentPort,
      labels: LABELS,
      now: () => new Date('2025-01-02T03:04:05.000Z'),
      tab: 'project',
    };
  }

  async function runExport(
    respond: DownloadResponder,
    content: Uint8Array,
    opts: ProjectOpts = {},
    scPage: { pageId: string; pageUrl: string } | null = SC_PAGE, // null: project tanpa scPage
  ) {
    const events: string[] = [];
    const { port, calls, downloads } = downloadPort(respond, content, events);
    const deps = makeProjectDeps(port, opts, events);
    const steps: ExportStep[] = [];
    const input = { doc: makeDoc(), scPage: scPage ?? undefined, linkUrl: null };
    const out = await exportFromProject(input, deps, (s) => {
      steps.push(s);
      events.push(`step:${s}`);
    });
    return { out, calls, downloads, events, steps };
  }

  const local = (reason: object) => ({ ok: true, source: 'local', uri: FINAL, fileName: DOC_FILE, reason });

  it('200 PDF: sumber Confluence tanpa reason, berkas dipindah ke sc-export/<pdfFileName>, tanpa cetak lokal', async () => {
    const { out, calls, downloads, events, steps } = await runExport(ok200, PDF_CONTENT);
    expect(out).toEqual({ ok: true, source: 'confluence', uri: FINAL, fileName: DOC_FILE });
    expect(out).not.toHaveProperty('reason');
    expect(calls.moved).toEqual([[PROJECT_DL, FINAL]]);
    expect(downloads[0].target).toBe(PROJECT_DL);
    expect(calls.printed).toEqual([]);
    expect(steps).toEqual(['confluence']);
    expect(events).toEqual(['step:confluence', 'loadToken', 'client.testConnection', 'download']);
    expect(downloads[0].url).toBe(`${BASE}/spaces/flyingpdf/pdfpageexport.action?pageId=555`);
    expect(downloads[0].headers.Authorization).toBe(`Bearer ${PAT}`);
  });

  it('200 HTML: PDF_Lokal dengan reason not_pdf dan berkas unduhan dihapus', async () => {
    const { out, calls, steps } = await runExport(ok200, HTML_CONTENT);
    expect(out).toEqual(local({ kind: 'not_pdf' }));
    expect(calls.removed).toContain(PROJECT_DL);
    expect(calls.printed).toHaveLength(1);
    expect(steps).toEqual(['confluence', 'building']);
  });

  it('403: PDF_Lokal dengan reason http 403', async () => {
    const { out, calls } = await runExport((req) => ({ status: 403, uri: req.target }), HTML_CONTENT);
    expect(out).toEqual(local({ kind: 'http', status: 403 }));
    expect(calls.removed).toContain(PROJECT_DL);
  });

  it('timeout: PDF_Lokal dengan reason timeout dan berkas sebagian dihapus', async () => {
    const { out, calls } = await runExport(() => ({ timedOut: true }), PDF_CONTENT);
    expect(out).toEqual(local({ kind: 'timeout' }));
    expect(calls.removed).toContain(PROJECT_DL);
  });

  it('galat jaringan: PDF_Lokal dengan reason network', async () => {
    const { out } = await runExport(() => {
      throw new Error('ECONNRESET');
    }, PDF_CONTENT);
    expect(out).toEqual(local({ kind: 'network' }));
  });

  it('host link SC_Page ditolak: host_not_allowed tanpa membaca PAT, tanpa client, tanpa unduhan', async () => {
    for (const pageUrl of [
      'https://confluence.bri.co.id.evil.com/pages/viewpage.action?pageId=555',
      'http://confluence.bri.co.id/pages/viewpage.action?pageId=555',
      'https://example.com/pages/viewpage.action?pageId=555',
    ]) {
      const { out, downloads, events } = await runExport(ok200, PDF_CONTENT, {}, { pageId: '555', pageUrl });
      expect(out).toEqual(local({ kind: 'host_not_allowed' }));
      expect(downloads).toEqual([]);
      expect(events).toEqual(['step:confluence', 'step:building', 'printToFile']);
    }
  });

  it('tanpa PAT: reason no_pat, client dan port unduh tidak dipanggil', async () => {
    for (const token of [null, '', '   ']) {
      const { out, downloads, events } = await runExport(ok200, PDF_CONTENT, { token });
      expect(out).toEqual(local({ kind: 'no_pat' }));
      expect(downloads).toEqual([]);
      expect(events).toEqual(['step:confluence', 'loadToken', 'step:building', 'printToFile']);
    }
  });

  it.each([401, 403])('PAT ditolak HTTP %i: reason http dengan status yang sama, tanpa unduhan dan tanpa PAT di hasil', async (status) => {
    const test: ClientResult<{ displayName: string | null }> = {
      ok: false,
      error: { kind: 'http', status, duplicateTitle: false },
      message: 'ditolak',
    };
    const { out, downloads, events } = await runExport(ok200, PDF_CONTENT, { test });
    expect(out).toEqual(local({ kind: 'http', status }));
    expect(downloads).toEqual([]);
    expect(events).toEqual(['step:confluence', 'loadToken', 'client.testConnection', 'step:building', 'printToFile']);
    expect(JSON.stringify(out)).not.toContain(PAT);
  });

  it('tanpa SC_Page (tidak ada atau pageId kosong): reason no_sc_page tanpa request', async () => {
    for (const scPage of [null, { pageId: '', pageUrl: SC_PAGE.pageUrl }, { pageId: '  ', pageUrl: SC_PAGE.pageUrl }]) {
      const { out, downloads, events, steps } = await runExport(ok200, PDF_CONTENT, {}, scPage);
      expect(out).toEqual(local({ kind: 'no_sc_page' }));
      expect(downloads).toEqual([]);
      expect(events).toEqual(['step:building', 'printToFile']);
      expect(steps).toEqual(['building']);
    }
  });

  it('urutan panggilan: Confluence dulu, cetak lokal hanya setelah unduhan gagal', async () => {
    const failures: [DownloadResponder, Uint8Array][] = [
      [(req) => ({ status: 500, uri: req.target }), PDF_CONTENT],
      [ok200, HTML_CONTENT],
      [() => ({ timedOut: true }), PDF_CONTENT],
      [
        () => {
          throw new Error('ECONNRESET');
        },
        PDF_CONTENT,
      ],
    ];
    for (const [respond, content] of failures) {
      const { out, events } = await runExport(respond, content);
      expect(out).toMatchObject({ ok: true, source: 'local' });
      expect(events).toEqual([
        'step:confluence',
        'loadToken',
        'client.testConnection',
        'download',
        'step:building',
        'printToFile',
      ]);
    }
    const success = await runExport(ok200, PDF_CONTENT);
    expect(success.events).not.toContain('printToFile');
    expect(success.events).not.toContain('step:building');
  });
});

// ---------------------------------------------------------------------------
// Mode_Link: exportFromLink (task 46.2)
// ---------------------------------------------------------------------------

describe('exportFromLink', () => {
  const PAGE_ID = '555';
  const PAGE_TITLE = 'SC - Fast Onboarding';
  const LINK_TITLE = 'Fast Onboarding';
  const LINK_FILE = pdfFileName(LINK_TITLE);
  const LINK_FINAL = `${LINK_DIR}${LINK_FILE}`;
  const LINK_DL = `${LINK_DIR}dl/confluence.pdf`;
  const IMG_DIR = `${LINK_DIR}${SC_EXPORT_IMG_DIR}`;
  const LINKS: Record<string, string> = {
    short: `${BASE}/x/AbCdEf`,
    display: `${BASE}/display/MOA/SC+-+Fast+Onboarding`,
    spaces: `${BASE}/spaces/MOA/pages/${PAGE_ID}/SC+-+Fast+Onboarding`,
    viewpage: `${BASE}/pages/viewpage.action?pageId=${PAGE_ID}`,
  };
  const VIEW_LINK = LINKS.viewpage;
  // Nama lampiran dari body SC sungguhan (Pola_Nama_Evidence dengan sufiks PN 12345; indeks berurutan per TC).
  const IMG_OK = 'TC01_Android_1_12345.jpg';
  const IMG_404 = 'TC01_Android_2_12345.jpg';
  const IMG_NET = 'TC01_iOS_3_12345.jpg';

  function scTc(n: number): ScenarioTestCase {
    return {
      id: `tc${n}`,
      projectId: 'PRJ1',
      functionName: 'Onboarding',
      name: `Skenario ${n}`,
      testData: '',
      steps: ['Langkah'],
      expectedResult: 'Berhasil',
      order: n,
    };
  }

  function evidence(id: string, device: string, file: string) {
    return {
      id,
      testCaseId: 'tc1',
      type: 'image' as const,
      uri: `file:///data/evidence/${file}`,
      device,
      capturedAt: '2025-01-02T00:00:00.000Z',
    };
  }

  const RESULTS: RunTestCaseResult[] = [
    {
      scenarioTestCaseId: 'tc1',
      result: 'Pass',
      evidence: [evidence('ev1', 'Android', 'a.jpg'), evidence('ev2', 'Android', 'b.jpg'), evidence('ev3', 'iOS', 'c.jpg')],
    },
    { scenarioTestCaseId: 'tc2', result: 'Fail', evidence: [] },
  ];

  const SC_BODY = buildConfluenceStorageBody({
    run: { results: RESULTS },
    testCases: [scTc(1), scTc(2)],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    testerPn: '12345',
  });
  const NOT_SC_BODY = '<p>Catatan rapat</p><table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>';

  function okR<T>(value: T): ClientResult<T> {
    return { ok: true, value };
  }
  function errR<T>(error: ConfluenceError): ClientResult<T> {
    return { ok: false, error, message: 'gagal' };
  }
  const httpErr = (status: number): ConfluenceError => ({ kind: 'http', status, duplicateTitle: false });

  type LinkOpts = {
    token?: string | null;
    test?: ClientResult<{ displayName: string | null }>;
    body?: ClientResult<string>;
  };

  /**
   * ConfluenceClient palsu: short link `AbCdEf` dan judul display `SC - Fast Onboarding` di space MOA menunjuk
   * pageId 555. Panggilan dicatat ke `events`; metode lain (tulis) dicatat lalu ditolak.
   */
  function linkClient(opts: LinkOpts, events: string[]): ConfluenceClient {
    const impl: Partial<ConfluenceClient> = {
      async testConnection() {
        events.push('client.testConnection');
        return opts.test ?? okR({ displayName: 'Tester' });
      },
      async resolveShortLink(_base, token) {
        events.push(`client.resolveShortLink:${token}`);
        return token === 'AbCdEf' ? okR({ baseUrl: BASE, pageId: PAGE_ID }) : errR(httpErr(404));
      },
      async findPageByTitle(_base, _auth, space, title) {
        events.push(`client.findPageByTitle:${space}:${title}`);
        return okR(space === 'MOA' && title === PAGE_TITLE ? { id: PAGE_ID, spaceKey: 'MOA' } : null);
      },
      async getPageBody(_base, _auth, id) {
        events.push(`client.getPageBody:${id}`);
        return opts.body ?? okR(SC_BODY);
      },
      async getPage(_base, _auth, id) {
        events.push(`client.getPage:${id}`);
        return okR({ id, spaceKey: 'MOA', title: PAGE_TITLE, parentId: null });
      },
    };
    return new Proxy(impl, {
      get: (target, prop) =>
        target[prop as keyof ConfluenceClient] ??
        (async () => {
          events.push(`client.${String(prop)}`);
          throw new Error('unexpected request');
        }),
    }) as ConfluenceClient;
  }

  type AttachmentReq = Parameters<CacheDownloadPort>[0];

  /**
   * Port lampiran palsu: IMG_OK berhasil (status 200, berkas di target), IMG_404 status 404, nama lain melempar
   * (jaringan). Berkas unduhan dibaca PdfPort palsu sebagai PNG_BASE64.
   */
  function linkAttachmentPort(events: string[], requests: AttachmentReq[]): CacheDownloadPort {
    return async (req) => {
      const name = req.target.slice(req.target.lastIndexOf('/') + 1);
      events.push(`attachment:${name}`);
      requests.push(req);
      if (name === IMG_OK) return { status: 200, uri: req.target };
      if (name === IMG_404) return { status: 404, uri: null };
      throw new Error('ECONNRESET');
    };
  }

  async function runLink(url: string, respond: DownloadResponder, content: Uint8Array, opts: LinkOpts = {}) {
    const events: string[] = [];
    const attachments: AttachmentReq[] = [];
    const { port, calls, downloads } = downloadPort(respond, content, events, { [`${IMG_DIR}${IMG_OK}`]: PNG_BASE64 });
    const token = opts.token === undefined ? PAT : opts.token;
    const publish: PublishDeps = {
      client: linkClient(opts, events),
      allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
      session: { tokenId: 'SESS' },
      loadToken: async () => {
        events.push('loadToken');
        return token === null ? null : { token };
      },
      onPatRejected: async () => undefined,
      fileExists: async () => true,
      save: () => void events.push('save'),
      now: () => new Date('2025-01-02T03:04:05.000Z'),
    };
    const deps: ScExportDeps = {
      publish,
      pdf: port,
      attachmentPort: linkAttachmentPort(events, attachments),
      labels: LABELS,
      now: () => new Date('2025-01-02T03:04:05.000Z'),
      tab: 'link',
    };
    const steps: ExportStep[] = [];
    const out = await exportFromLink(url, deps, (s) => {
      steps.push(s);
      events.push(`step:${s}`);
    });
    return { out, calls, downloads, events, steps, attachments };
  }

  const READ_EVENTS = ['loadToken', 'client.testConnection', `client.getPageBody:${PAGE_ID}`, `client.getPage:${PAGE_ID}`];

  it('link short, display, spaces, dan viewpage menghasilkan pageId yang sama untuk unduhan PDF Confluence', async () => {
    expect(LINK_FILE).toBe('SC - Fast Onboarding.pdf');
    for (const [kind, url] of Object.entries(LINKS)) {
      const { out, downloads, events, calls } = await runLink(url, ok200, PDF_CONTENT);
      expect([kind, out]).toEqual([kind, { ok: true, source: 'confluence', uri: LINK_FINAL, fileName: LINK_FILE }]);
      expect([kind, downloads.map((d) => d.url)]).toEqual([kind, [confluencePdfUrl(BASE, PAGE_ID)]]);
      expect(downloads[0].url).toContain(`pageId=${PAGE_ID}`);
      expect(downloads[0].headers.Authorization).toBe(`Bearer ${PAT}`);
      expect(events).toEqual(expect.arrayContaining([`client.getPageBody:${PAGE_ID}`, `client.getPage:${PAGE_ID}`]));
      expect(calls.moved).toEqual([[LINK_DL, LINK_FINAL]]);
      expect(calls.printed).toEqual([]);
    }
    const short = await runLink(LINKS.short, ok200, PDF_CONTENT);
    expect(short.events).toContain('client.resolveShortLink:AbCdEf');
    const display = await runLink(LINKS.display, ok200, PDF_CONTENT);
    expect(display.events).toContain(`client.findPageByTitle:MOA:${PAGE_TITLE}`);
    const spaces = await runLink(LINKS.spaces, ok200, PDF_CONTENT);
    expect(spaces.events.some((e) => e.startsWith('client.findPageByTitle'))).toBe(false);
  });

  it('Confluence dulu lalu cadangan: PDF_Lokal hanya setelah unduhan gagal, tanpa menulis ke Confluence', async () => {
    const failed = await runLink(VIEW_LINK, (req) => ({ status: 500, uri: req.target }), PDF_CONTENT);
    expect(failed.out).toEqual({
      ok: true,
      source: 'local',
      uri: LINK_FINAL,
      fileName: LINK_FILE,
      reason: { kind: 'http', status: 500 },
    });
    expect(failed.steps).toEqual(['resolving', 'confluence', 'building']);
    const download = failed.events.indexOf('download');
    const print = failed.events.indexOf('printToFile');
    expect(failed.events.slice(0, download + 1)).toEqual(['step:resolving', ...READ_EVENTS, 'step:confluence', 'download']);
    expect(failed.events[download + 1]).toBe('step:building');
    expect(print).toBeGreaterThan(download);
    expect(failed.events.filter((e) => e.startsWith('attachment:')).every((e) => failed.events.indexOf(e) < print)).toBe(true);
    expect(failed.events.filter((e) => e.startsWith('client.')).every((e) => /getPage|testConnection/.test(e))).toBe(true);
    expect(failed.events).not.toContain('save');

    const ok = await runLink(VIEW_LINK, ok200, PDF_CONTENT);
    expect(ok.steps).toEqual(['resolving', 'confluence']);
    expect(ok.events).toEqual(['step:resolving', ...READ_EVENTS, 'step:confluence', 'download']);
    expect(ok.attachments).toEqual([]);
  });

  it('halaman tanpa TC menjadi scx.error.notSc tanpa printToFile dan tanpa unduhan PDF', async () => {
    const { out, calls, downloads, events, steps, attachments } = await runLink(VIEW_LINK, ok200, PDF_CONTENT, {
      body: okR(NOT_SC_BODY),
    });
    expect(out).toEqual({ ok: false, messageKey: SCX_ERROR_NOT_SC, retryable: false });
    expect(SCX_ERROR_NOT_SC).toBe('scx.error.notSc');
    expect(downloads).toEqual([]);
    expect(calls.printed).toEqual([]);
    expect(attachments).toEqual([]);
    expect(steps).toEqual(['resolving']);
    expect(events).toEqual(['step:resolving', ...READ_EVENTS]);
  });

  it('sebagian gambar gagal tetap menghasilkan PDF dengan nama gambar gagal; img/ dihapus setelah PDF dibuat', async () => {
    const { out, calls, attachments } = await runLink(VIEW_LINK, ok200, HTML_CONTENT);
    expect(out).toEqual({ ok: true, source: 'local', uri: LINK_FINAL, fileName: LINK_FILE, reason: { kind: 'not_pdf' } });

    expect(attachments.map((a) => a.target).sort()).toEqual([IMG_404, IMG_OK, IMG_NET].map((n) => `${IMG_DIR}${n}`).sort());
    for (const a of attachments) {
      const name = a.target.slice(IMG_DIR.length);
      expect(a.url).toBe(`${BASE}/download/attachments/${PAGE_ID}/${encodeURIComponent(name)}?api=v2`);
      expect(a.headers.Authorization).toBe(`Bearer ${PAT}`);
    }

    expect(calls.printed).toHaveLength(1);
    const { html } = calls.printed[0];
    expect(html).toContain(`data:image/jpeg;base64,${PNG_BASE64}`);
    expect(html).toContain(`alt="${IMG_OK}"`);
    expect(html).toContain(`${IMG_404} (gagal dimuat)`);
    expect(html).toContain(`${IMG_NET} (gagal dimuat)`);
    expect(html).not.toContain(`${IMG_OK} (gagal dimuat)`);
    expect(html.split('<table class="tc">')).toHaveLength(3);

    // Gambar gagal tidak dibaca; folder img/ dihapus sesudah berkas PDF dipindah.
    expect(calls.read).not.toContain(`${IMG_DIR}${IMG_404}`);
    expect(calls.read).not.toContain(`${IMG_DIR}${IMG_NET}`);
    expect(calls.moved).toEqual([[PRINTED, LINK_FINAL]]);
    expect(calls.removed).toContain(IMG_DIR);
    expect(calls.removed.lastIndexOf(IMG_DIR)).toBeGreaterThan(calls.removed.indexOf(LINK_FINAL));
    for (const uri of calls.removed) expect(isCachePath(uri, CACHE)).toBe(true);
  });

  it('tanpa PAT: scx.error.pat tanpa request; PAT ditolak juga scx.error.pat tanpa membaca halaman', async () => {
    expect(SCX_ERROR_PAT).toBe('scx.error.pat');
    for (const token of [null, '', '   ']) {
      const { out, calls, downloads, events, attachments } = await runLink(VIEW_LINK, ok200, PDF_CONTENT, { token });
      expect(out).toEqual({ ok: false, messageKey: SCX_ERROR_PAT, retryable: false });
      expect(events).toEqual(['step:resolving', 'loadToken']); // tanpa client, unduhan, atau lampiran
      expect(downloads).toEqual([]);
      expect(attachments).toEqual([]);
      expect(calls.printed).toEqual([]);
    }

    const rejected = await runLink(VIEW_LINK, ok200, PDF_CONTENT, { test: errR(httpErr(401)) });
    expect(rejected.out).toEqual({ ok: false, messageKey: SCX_ERROR_PAT, retryable: false });
    expect(rejected.events.some((e) => e.startsWith('client.getPage'))).toBe(false);
    expect(rejected.downloads).toEqual([]);
    expect(JSON.stringify(rejected.out)).not.toContain(PAT);
  });

  it('galat baca lain menjadi scx.error.read yang retryable tanpa PDF', async () => {
    for (const body of [errR<string>(httpErr(500)), errR<string>({ kind: 'network' })]) {
      const { out, downloads, calls } = await runLink(VIEW_LINK, ok200, PDF_CONTENT, { body });
      expect(out).toEqual({ ok: false, messageKey: SCX_ERROR_READ, retryable: true });
      expect(downloads).toEqual([]);
      expect(calls.printed).toEqual([]);
    }
  });

  it("Sampul memakai judul tanpa 'SC - ' dan '-' untuk produk, status, dan PN", async () => {
    const { calls } = await runLink(VIEW_LINK, () => ({ timedOut: true }), PDF_CONTENT);
    expect(calls.printed).toHaveLength(1);
    const { html } = calls.printed[0];
    const cover = html.slice(html.indexOf('<section class="cover">'), html.indexOf('</section>'));
    expect(cover).toContain(`<h1>${LINK_TITLE}</h1>`);
    expect(cover).not.toContain(PAGE_TITLE);
    expect(cover).toContain(`<tr><td class="label">${LABELS.product}</td><td>-</td></tr>`);
    expect(cover).toContain(`<tr><td class="label">${LABELS.status}</td><td>-</td></tr>`);
    expect(cover).toContain(`<tr><td class="label">${LABELS.tester}</td><td>-</td></tr>`);
    expect(cover).not.toContain(`<tr><td class="label">${LABELS.exportedAt}</td><td>-</td></tr>`);
    expect(html).toContain(`<title>${LINK_TITLE}</title>`);
  });
});
