// Task 148.1: produk awal layar Generate Project. Tes murni dan berbasis sumber.
// Validates: Requirements 109.1, 109.2, 109.3, 109.4, 109.5
import * as fs from 'fs';
import * as path from 'path';
import { PRODUCT_APPS } from '../../../constants/config';
import { DICT } from '../../../i18n/locales';
import { initialImportProductId, validateImportForm } from '../../../utils/scenarioImport';

const src = fs.readFileSync(path.resolve(__dirname, '..', 'ScenarioImportScreen.tsx'), 'utf8');

describe('initialImportProductId', () => {
  it('memakai produk aktif yang dikenal', () => {
    const id = PRODUCT_APPS[0].id;
    expect(initialImportProductId(id, PRODUCT_APPS)).toBe(id);
  });
  it('null bila produk aktif tidak dikenal', () => {
    expect(initialImportProductId('tidak-ada', PRODUCT_APPS)).toBeNull();
  });
  it('null bila tidak ada produk aktif', () => {
    expect(initialImportProductId(null, PRODUCT_APPS)).toBeNull();
    expect(initialImportProductId(undefined, PRODUCT_APPS)).toBeNull();
  });
  it('produk awal null tetap ditolak validasi form', () => {
    const r = validateImportForm({ title: 'x', productId: null, confluenceFolderUrl: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.productId).toBeTruthy();
  });
});

describe('ScenarioImportScreen', () => {
  it('tidak mengubah produk aktif', () => {
    expect(src).not.toMatch(/setActiveProduct/);
  });
  it('memakai field Product read-only bila ada produk aktif', () => {
    expect(src).toMatch(/initialImportProductId\(/);
    expect(src).toMatch(/<Input editable=\{false\}/);
  });
});

describe('judul layar Generate Project', () => {
  it('sama di id dan en', () => {
    expect(DICT.id['sc.import.title']).toBe('Generate Project');
    expect(DICT.en['sc.import.title']).toBe('Generate Project');
  });
});
