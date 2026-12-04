// Phase 8 task 12.2: tes validateImportForm (Revisi R1, Requirement 19.3).
import { parseConfluenceFolderUrl } from '../confluenceFolderUrl';
import { validateImportForm } from '../scenarioImport';

const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';

describe('validateImportForm', () => {
  it('accepts a title and a product from the catalog, with the folder optional', () => {
    const r = validateImportForm({ title: 'Login', productId: 'brimo', confluenceFolderUrl: '' });
    expect(r).toEqual({ ok: true, value: { title: 'Login', productId: 'brimo', confluenceFolderUrl: '' } });
  });

  it('accepts Qita as a product', () => {
    const r = validateImportForm({ title: 'Login', productId: 'qita', confluenceFolderUrl: '' });
    expect(r.ok).toBe(true);
  });

  it('trims the title and the folder value', () => {
    const r = validateImportForm({ title: '  Login  ', productId: 'brimo', confluenceFolderUrl: `  ${FOLDER}  ` });
    expect(r).toEqual({ ok: true, value: { title: 'Login', productId: 'brimo', confluenceFolderUrl: FOLDER } });
  });

  it.each([[''], ['   '], ['\n\t']])('rejects a blank title %j with the required message', (title) => {
    const r = validateImportForm({ title, productId: 'brimo', confluenceFolderUrl: '' });
    expect(r).toEqual({ ok: false, errors: { title: 'Judul project wajib diisi' } });
  });

  it('rejects a missing product with the required message', () => {
    const r = validateImportForm({ title: 'Login', productId: null, confluenceFolderUrl: '' });
    expect(r).toEqual({ ok: false, errors: { productId: 'Produk wajib dipilih' } });
  });

  it('rejects a product outside BRImo and Qita', () => {
    const r = validateImportForm({ title: 'Login', productId: 'produk-lain', confluenceFolderUrl: '' });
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
