import fc from 'fast-check';
import { pageTitle } from '../confluenceBody';
import type { ScCaptureItem, ScDocTc, ScDocument } from '../scDocument';
import {
  PDF_PAGE_SIZE,
  buildScPdfHtml,
  escapeHtml,
  pdfFileName,
  type ImageDataUriOf,
  type ScPdfLabels,
} from '../scPdfHtml';

const LABELS: ScPdfLabels = {
  product: 'Product',
  status: 'Status',
  tester: 'Tester',
  exportedAt: 'Exported at',
  summary: 'Summary',
  pass: 'Pass',
  fail: 'Fail',
  blocked: 'Blocked',
  notYet: 'Not yet',
  total: 'Total',
  no: 'No',
  functionName: 'Function',
  scenario: 'Scenario',
  testData: 'Test Data',
  steps: 'Steps',
  expectedResult: 'Expected Result',
  result: 'Result',
  screenCapture: 'Screen Capture',
  imageFailed: 'failed to load',
};

/** Dekode lima entitas dari escapeHtml; `&amp;` terakhir supaya tidak mendekode dua kali. */
function unescapeHtml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function countOf(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

// Potongan teks berbahaya dan teks acak.
const dangerArb = fc.constantFrom(
  '<script>alert(1)</script>',
  '<SCRIPT src=x>',
  '<ScRiPt>',
  '"><img src=x onerror=alert(1)>',
  "' onmouseover='x",
  '</td></tr></table>',
  '&',
  '&amp;',
  '&lt;',
  '&#39;',
  '<',
  '>',
  '"',
  "'",
  ' ',
  '\n',
);
const textArb = fc
  .array(fc.oneof(dangerArb, fc.string({ maxLength: 8 })), { maxLength: 4 })
  .map((parts) => parts.join(''));

type UriKind = 'valid' | 'broken' | 'null';
type GenItem = { filename: string; kind: 'image' | 'video'; uriKind: UriKind; validUri: string; brokenUri: string };

const validUriArb = fc
  .tuple(fc.constantFrom('jpeg', 'png', 'gif', 'webp'), fc.base64String({ minLength: 4, maxLength: 24 }))
  .map(([ext, b64]) => `data:image/${ext};base64,${b64}`);
const brokenUriArb = fc.constantFrom(
  'data:image/png;base64,',
  'data:image/png;base64,abc"><script>alert(1)</script>',
  'data:text/html;base64,PHNjcmlwdD4=',
  'file:///data/evidence/TC01_Android_1.png',
  'javascript:alert(1)',
  '',
);

const itemArb: fc.Arbitrary<GenItem> = fc.record({
  filename: textArb,
  kind: fc.constantFrom<'image' | 'video'>('image', 'video'),
  uriKind: fc.constantFrom<UriKind>('valid', 'broken', 'null'),
  validUri: validUriArb,
  brokenUri: brokenUriArb,
});

const tcArb = fc.record({
  no: fc.integer({ min: 1, max: 120 }),
  jiraKey: fc.option(textArb, { nil: null }),
  functionName: textArb,
  name: textArb,
  testData: textArb,
  steps: fc.array(textArb, { maxLength: 4 }),
  expectedResult: textArb,
  result: fc.constantFrom<ScDocTc['result']>('Pass', 'Fail', 'Blocked', null),
  missing: fc.boolean(),
  captures: fc.array(fc.record({ device: textArb, items: fc.array(itemArb, { maxLength: 3 }) }), { maxLength: 3 }),
});

const docArb = fc.record({
  source: fc.constantFrom<ScDocument['source']>('local', 'confluence'),
  meta: fc.record({
    title: textArb,
    productName: fc.option(textArb, { nil: null }),
    status: fc.option(fc.constantFrom<'Draft' | 'Approved' | 'Completed'>('Draft', 'Approved', 'Completed'), { nil: null }),
    testerPn: fc.option(textArb, { nil: null }),
    exportedAt: fc.integer({ min: 0, max: 4102444800000 }).map((ms) => new Date(ms).toISOString()),
  }),
  summary: fc.record({ pass: fc.nat(50), fail: fc.nat(50), blocked: fc.nat(50), notYet: fc.nat(50), total: fc.nat(200) }),
  tcs: fc.array(tcArb, { maxLength: 4 }),
});

type RawDoc = typeof docArb extends fc.Arbitrary<infer T> ? T : never;
type Built = { doc: ScDocument; imageDataUriOf: ImageDataUriOf; gen: Map<ScCaptureItem, GenItem> };

/** ScDocument dari data acak; imageDataUriOf memetakan setiap item ke data URI valid, rusak, atau null. */
function buildDoc(raw: RawDoc): Built {
  const gen = new Map<ScCaptureItem, GenItem>();
  const tcs: ScDocTc[] = raw.tcs.map((tc) => ({
    ...tc,
    captures: tc.captures.map((c) => ({
      device: c.device,
      items: c.items.map((g) => {
        const item: ScCaptureItem = { filename: g.filename, kind: g.kind };
        gen.set(item, g);
        return item;
      }),
    })),
  }));
  const doc: ScDocument = { source: raw.source, meta: raw.meta, summary: raw.summary, tcs };
  const imageDataUriOf: ImageDataUriOf = (item) => {
    const g = gen.get(item);
    if (!g || g.uriKind === 'null') return null;
    return g.uriKind === 'valid' ? g.validUri : g.brokenUri;
  };
  return { doc, imageDataUriOf, gen };
}

function emptyTc(overrides: Partial<ScDocTc> = {}): ScDocTc {
  return {
    no: 1,
    jiraKey: null,
    functionName: '',
    name: '',
    testData: '',
    steps: [],
    expectedResult: '',
    result: null,
    missing: false,
    captures: [],
    ...overrides,
  };
}

function docWith(tcs: ScDocTc[], meta: Partial<ScDocument['meta']> = {}): ScDocument {
  return {
    source: 'local',
    meta: {
      title: 'Login',
      productName: null,
      status: null,
      testerPn: null,
      exportedAt: '2024-05-01T08:30:00.000Z',
      ...meta,
    },
    summary: { pass: 0, fail: 0, blocked: 0, notYet: tcs.length, total: tcs.length },
    tcs,
  };
}

describe('scPdfHtml', () => {
  // Feature: phase12-sc-preview-pdf, Property 11: Escape HTML round-trip
  // **Validates: Requirements 36.3**
  it('Property 11: escapeHtml tanpa karakter khusus, & hanya mengawali entitas, dan dekode mengembalikan masukan', () => {
    const anyText = fc.oneof(
      textArb,
      fc.string({ maxLength: 40 }),
      fc.string({ unit: 'binary', maxLength: 40 }),
    );
    fc.assert(
      fc.property(anyText, (s) => {
        const e = escapeHtml(s);
        expect(/[<>"']/.test(e)).toBe(false);
        expect(/&(?!(amp|lt|gt|quot|#39);)/.test(e)).toBe(false);
        expect(unescapeHtml(e)).toBe(s);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phase12-enhancement, Property 5: Isi HTML PDF ter-escape (menggantikan Property 12 Phase 12)
  // **Validates: Requirements 43.1, 43.6**
  it('Property 5: setiap teks dokumen muncul ter-escape, nama gambar sukses hanya di alt, tanpa <script dan tanpa <p> sebelum <h1>', () => {
    fc.assert(
      fc.property(docArb, (raw) => {
        const { doc, imageDataUriOf, gen } = buildDoc(raw);
        const html = buildScPdfHtml(doc, imageDataUriOf, LABELS);
        const expectEscaped = (t: string | null) => {
          if (typeof t === 'string' && t.trim() !== '') expect(html).toContain(escapeHtml(t));
        };
        expectEscaped(doc.meta.title);
        expectEscaped(doc.meta.productName);
        expectEscaped(doc.meta.status);
        expectEscaped(doc.meta.testerPn);
        for (const tc of doc.tcs) {
          expectEscaped(tc.jiraKey);
          expectEscaped(tc.functionName);
          expectEscaped(tc.name);
          expectEscaped(tc.testData);
          tc.steps.forEach(expectEscaped);
          expectEscaped(tc.expectedResult);
          for (const c of tc.captures) {
            expect(html).toContain(escapeHtml(c.device));
            for (const it of c.items) {
              const name = escapeHtml(it.filename);
              if (it.kind === 'image' && gen.get(it)!.uriKind === 'valid') {
                // Gambar sukses: nama hanya sebagai atribut alt, tanpa teks terlihat.
                expect(html).toContain(`alt="${name}"/></div>`);
              } else {
                // Video dan gambar gagal: nama sebagai teks terlihat.
                expect(html).toContain(`<span class="text${it.kind === 'image' ? ' failed' : ''}">${name}`);
              }
            }
          }
        }
        expect(html.toLowerCase()).not.toContain('<script');
        // Sampul dimulai dari <h1>: tidak ada <p> sebelum <h1> pertama (Requirement 43.1).
        expect(html.slice(0, html.indexOf('<h1>')).toLowerCase()).not.toMatch(/<p[\s>]/);
        expect(html).toContain('<section class="cover"><h1>');
      }),
      { numRuns: 150 },
    );
  });

  // Feature: phase12-enhancement, Property 4: Perlakuan evidence di HTML PDF (menggantikan Property 14 Phase 12)
  // **Validates: Requirements 43.2, 43.3, 43.4**
  it('Property 4: <img tanpa caption nama hanya untuk gambar dengan data URI valid, gambar lain bertanda gagal, video sebagai nama berkas', () => {
    const failedLabel = escapeHtml(LABELS.imageFailed);
    fc.assert(
      fc.property(docArb, (raw) => {
        const { doc, imageDataUriOf, gen } = buildDoc(raw);
        const html = buildScPdfHtml(doc, imageDataUriOf, LABELS);
        const items = doc.tcs.flatMap((tc) => tc.captures.flatMap((c) => c.items));
        const embedded = items.filter((it) => it.kind === 'image' && gen.get(it)!.uriKind === 'valid');
        const failed = items.filter((it) => it.kind === 'image' && gen.get(it)!.uriKind !== 'valid');
        const videos = items.filter((it) => it.kind === 'video');

        expect(countOf(html, '<img')).toBe(embedded.length);
        expect(countOf(html, 'class="text failed"')).toBe(failed.length);
        for (const it of embedded) {
          // Gambar sukses tanpa <div class="text"> caption nama berkas (Requirement 43.2).
          expect(html).toContain(
            `<div class="evidence"><img src="${gen.get(it)!.validUri}" alt="${escapeHtml(it.filename)}"/></div>`,
          );
        }
        expect(countOf(html, '<div class="text">')).toBe(0);
        for (const it of failed) {
          expect(html).toContain(`<span class="text failed">${escapeHtml(it.filename)} (${failedLabel})</span>`);
        }
        for (const it of videos) {
          expect(html).toContain(`<div class="evidence"><span class="text">${escapeHtml(it.filename)}</span></div>`);
        }
      }),
      { numRuns: 150 },
    );
  });

  // Feature: phase12-sc-preview-pdf, Property 15: Nama berkas PDF aman
  // **Validates: Requirements 36.8**
  it('Property 15: pdfFileName hanya karakter aman, berakhiran .pdf, paling banyak 124 karakter, dan sama dengan pageTitle untuk judul aman', () => {
    const safeChar = fc.constantFrom(
      ...'ABCXYZabcxyz0189 ._-'.split(''),
    );
    const unsafeChar = fc.constantFrom('/', '\\', ':', '*', '?', '"', '<', '>', '|', '\n', '\t', '\u00a0', 'é', '😀', '\u0000', '#', '%');
    const titleArb = fc.string({ unit: fc.oneof(safeChar, unsafeChar, fc.string({ minLength: 1, maxLength: 1 })), maxLength: 200 });
    // Judul aman yang tidak kosong setelah trim; judul kosong atau hanya spasi menjadi "SC.pdf" (contoh di bawah).
    const safeTitleArb = fc.string({ unit: safeChar, maxLength: 200 }).filter((t) => t.trim() !== '');

    const checkSafe = (name: string) => {
      expect(name.endsWith('.pdf')).toBe(true);
      expect(/^[A-Za-z0-9 ._-]+$/.test(name)).toBe(true);
      expect(name.length).toBeLessThanOrEqual(124);
      const base = name.slice(0, -4);
      expect(base.length).toBeGreaterThan(0);
      expect(base.startsWith('.')).toBe(false);
    };

    fc.assert(
      fc.property(titleArb, (title) => {
        checkSafe(pdfFileName(title));
      }),
      { numRuns: 200 },
    );
    fc.assert(
      fc.property(safeTitleArb, (title) => {
        const name = pdfFileName(title);
        checkSafe(name);
        expect(name).toBe(pageTitle(title).trim().slice(0, 120) + '.pdf');
      }),
      { numRuns: 200 },
    );
  });

  describe('contoh', () => {
    it('ukuran A4: PDF_PAGE_SIZE 595 x 842 dan @page A4', () => {
      expect(PDF_PAGE_SIZE).toEqual({ width: 595, height: 842 });
      const html = buildScPdfHtml(docWith([emptyTc()]), () => null, LABELS);
      expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
      expect(html).toContain('@page { size: A4; margin: 16mm }');
    });

    it('satu <table class="tc"> per TC dengan page-break-inside: avoid, sampul dengan page-break-after: always', () => {
      const html = buildScPdfHtml(docWith([emptyTc({ no: 1 }), emptyTc({ no: 2 }), emptyTc({ no: 3 })]), () => null, LABELS);
      expect(html).toContain('.tc { page-break-inside: avoid }');
      expect(html).toContain('.cover { page-break-after: always }');
      expect(countOf(html, '<table class="tc">')).toBe(3);
      expect(countOf(html, '<section class="cover">')).toBe(1);
    });

    it('sampul dimulai dari <h1> judul project dan tidak memuat "Screen Capture" (Requirement 43.1)', () => {
      const tc = emptyTc({ captures: [{ device: 'Android', items: [] }] });
      const html = buildScPdfHtml(docWith([tc]), () => null, LABELS);
      const cover = html.slice(html.indexOf('<section class="cover">'), html.indexOf('</section>'));
      expect(cover.startsWith('<section class="cover"><h1>Login</h1>')).toBe(true);
      expect(cover).not.toContain('Screen Capture');
      expect(cover).not.toContain('<p>');
      // "Screen Capture" tetap ada sebagai label baris Capture_Device di tabel TC.
      expect(html).toContain('Screen Capture (Android)');
    });

    it('gambar sukses tanpa caption nama, gambar gagal dan video tetap menampilkan nama (Requirement 43.2, 43.3, 43.4)', () => {
      const ok: ScCaptureItem = { filename: 'TC01_Android_1.png', kind: 'image' };
      const bad: ScCaptureItem = { filename: 'TC01_Android_2.png', kind: 'image' };
      const vid: ScCaptureItem = { filename: 'TC01_Android_3.mp4', kind: 'video' };
      const tc = emptyTc({ captures: [{ device: 'Android', items: [ok, bad, vid] }] });
      const uri = 'data:image/png;base64,iVBORw0KGgo=';
      const html = buildScPdfHtml(docWith([tc]), (it) => (it === ok ? uri : null), LABELS);
      expect(html).toContain(`<div class="evidence"><img src="${uri}" alt="TC01_Android_1.png"/></div>`);
      expect(countOf(html, 'TC01_Android_1.png')).toBe(1);
      expect(html).toContain('<div class="evidence"><span class="text failed">TC01_Android_2.png (failed to load)</span></div>');
      expect(html).toContain('<div class="evidence"><span class="text">TC01_Android_3.mp4</span></div>');
    });

    it('nilai kosong menjadi "-" dan Result null menjadi label Not yet', () => {
      const tc = emptyTc({ functionName: '   ', captures: [{ device: 'Android', items: [] }] });
      const html = buildScPdfHtml(docWith([tc], { productName: null, testerPn: '' }), () => null, LABELS);
      expect(html).toContain('<td class="label">Product</td><td>-</td>');
      expect(html).toContain('<td class="label">Status</td><td>-</td>');
      expect(html).toContain('<td class="label">Tester</td><td>-</td>');
      expect(html).toContain('<td class="label">Function</td><td><span class="text">-</span></td>');
      expect(html).toContain('<td class="label">Scenario</td><td><span class="text">-</span></td>');
      expect(html).toContain('<td class="label">Test Data</td><td><span class="text">-</span></td>');
      expect(html).toContain('<td class="label">Steps</td><td>-</td>');
      expect(html).toContain('<td class="label">Expected Result</td><td><span class="text">-</span></td>');
      expect(html).toContain('<tr class="result"><td class="label">Result</td><td>Not yet</td></tr>');
      expect(html).toContain('<tr class="capture"><td class="label">Screen Capture (Android)</td><td>-</td></tr>');
      expect(html).toContain('<tr class="no"><td class="label">No</td><td>TC01</td></tr>');
    });

    it('pdfFileName memakai pageTitle: judul biasa, karakter tidak aman, dan judul kosong', () => {
      expect(pdfFileName('Login BRImo')).toBe('SC - Login BRImo.pdf');
      expect(pdfFileName('  Transfer/QRIS: v2  ')).toBe('SC - Transfer_QRIS_ v2.pdf');
      // Judul kosong atau hanya spasi menghasilkan "SC.pdf".
      expect(pdfFileName('')).toBe('SC.pdf');
      expect(pdfFileName('   ')).toBe('SC.pdf');
    });
  });
});
