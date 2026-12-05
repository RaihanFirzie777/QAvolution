// Phase 8 task 12.2: tes validateImportForm (Revisi R1, Requirement 19.3).
import { parseConfluenceFolderUrl } from '../confluenceFolderUrl';
import { validateImportForm } from '../scenarioImport';

const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';

describe('validateImportForm', () => {
  it('accepts a title, a product from the catalog, and a valid folder link', () => {
    const r = validateImportForm({ title: 'Login', productId: 'brimo', confluenceFolderUrl: FOLDER });
    expect(r).toEqual({ ok: true, value: { title: 'Login', productId: 'brimo', confluenceFolderUrl: FOLDER } });
  });

  it('accepts Qita as a product', () => {
    const r = validateImportForm({ title: 'Login', productId: 'qita', confluenceFolderUrl: FOLDER });
    expect(r.ok).toBe(true);
  });

  it.each([[''], ['   '], ['\n\t']])('rejects a blank folder link %j with the required message (Req 43.3)', (folder) => {
    const r = validateImportForm({ title: 'Login', productId: 'brimo', confluenceFolderUrl: folder });
    expect(r).toEqual({ ok: false, errors: { confluenceFolderUrl: 'Link folder Confluence wajib diisi' } });
  });

  it('trims the title and the folder value', () => {
    const r = validateImportForm({ title: '  Login  ', productId: 'brimo', confluenceFolderUrl: `  ${FOLDER}  ` });
    expect(r).toEqual({ ok: true, value: { title: 'Login', productId: 'brimo', confluenceFolderUrl: FOLDER } });
  });

  // Folder sekarang wajib (Req 43.3). Fixture ini memakai FOLDER yang valid agar hanya error judul
  // yang diuji. Folder kosong sudah diuji di tes "blank folder link" di atas.
  it.each([[''], ['   '], ['\n\t']])(
    'rejects a blank title %j with the required message (folder valid, Req 43.3 wajib diisi terpisah)',
    (title) => {
      const r = validateImportForm({ title, productId: 'brimo', confluenceFolderUrl: FOLDER });
      expect(r).toEqual({ ok: false, errors: { title: 'Judul project wajib diisi' } });
    },
  );

  it('rejects a missing product with the required message (folder valid, Req 43.3 wajib diisi terpisah)', () => {
    const r = validateImportForm({ title: 'Login', productId: null, confluenceFolderUrl: FOLDER });
    expect(r).toEqual({ ok: false, errors: { productId: 'Produk wajib dipilih' } });
  });

  it('rejects a product outside BRImo and Qita (folder valid, Req 43.3 wajib diisi terpisah)', () => {
    const r = validateImportForm({ title: 'Login', productId: 'produk-lain', confluenceFolderUrl: FOLDER });
    expect(r).toEqual({ ok: false, errors: { productId: 'Produk wajib dipilih' } });
  });

  it('rejects an invalid folder link with the parser message', () => {
    const bad = 'http://evil.example.com/x';
    const parsed = parseConfluenceFolderUrl(bad);
    if (parsed.ok) throw new Error('fixture folder link should be rejected');

    const r = validateImportForm({ title: 'Login', productId: 'brimo', confluenceFolderUrl: bad });
    expect(r).toEqual({ ok: false, errors: { confluenceFolderUrl: parsed.message } });
  });

  it('reports every failing field together', () => {
    const r = validateImportForm({ title: ' ', productId: null, confluenceFolderUrl: 'http://evil.example.com/x' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(['confluenceFolderUrl', 'productId', 'title']);
    }
  });

  it('does not mutate its input', () => {
    const input = { title: '  Login ', productId: 'brimo', confluenceFolderUrl: ' ' };
    validateImportForm(input);
    expect(input).toEqual({ title: '  Login ', productId: 'brimo', confluenceFolderUrl: ' ' });
  });
});
