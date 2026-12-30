// Phase 11 Part 3 task 28.2: Select Product (Requirement 20.1 sampai 20.4, 20.6, 20.7). Tes sumber dan kamus.
import * as fs from 'fs';
import * as path from 'path';
import { COACH_STEPS_BY_MENU } from '../../constants/coachSteps';
import { PRODUCT_APPS } from '../../constants/config';
import { getProductLogo } from '../../constants/productLogos';
import { DICT } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const dash = read('screens/DashboardScreen.tsx');
const select = read('screens/SelectProductScreen.tsx');

describe('SelectProductScreen', () => {
  it('merender semua produk (termasuk brilink) dari PRODUCT_APPS dengan logo', () => {
    expect(PRODUCT_APPS.map((p) => p.id)).toEqual(expect.arrayContaining(['brimo', 'qita', 'brilink']));
    expect(select).toContain('PRODUCT_APPS.map');
    expect(select).toContain('getProductLogo');
    for (const p of PRODUCT_APPS) expect(getProductLogo(p.id)).not.toBeNull();
  });
  it('mengetuk kartu langsung memanggil onSelect, tanpa tombol konfirmasi; ada penanda terpilih', () => {
    expect(select).toContain('onPress={() => onSelect(app.id)}');
    expect(select).not.toContain('<Button');
    expect(select).toContain('accessibilityState={{ selected }}');
    expect(select).toContain('checkmark-circle');
    expect(select).toContain('onBack={onBack}');
  });
});

describe('Dashboard Product_Picker satu baris', () => {
  it('tanpa produk aktif: hanya baris pilih, tidak ada daftar produk; Open hanya di cabang produk aktif', () => {
    expect(dash).not.toContain('PRODUCT_APPS.map');
    expect(dash).toContain("title={t('dash.selectProduct')}");
    expect(dash.match(/<Button\s+label=\{t\('dash\.open'\)\}/g)).toHaveLength(1);
    const openAt = dash.indexOf("label={t('dash.open')}");
    expect(dash.lastIndexOf('{activeProduct ? (', openAt)).toBeGreaterThan(dash.indexOf('<CoachTarget id="dash.product">'));
    expect(dash.indexOf("title={t('dash.selectProduct')}")).toBeGreaterThan(openAt);
  });
  it('tombol Buka tanpa ikon tambahan; accessibilityLabel dash.openA11y tetap (Requirement 105.2)', () => {
    const openAt = dash.indexOf("label={t('dash.open')}");
    const start = dash.lastIndexOf('<Button', openAt);
    const end = dash.indexOf('/>', openAt);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(openAt);
    const block = dash.slice(start, end);
    expect(block).not.toContain('icon=');
    expect(block).toContain("accessibilityLabel={t('dash.openA11y', { name: activeProduct.name })}");
  });
  it('SelectProductScreen memakai dash.selectedProduct untuk penanda terpilih (Requirement 105.3)', () => {
    expect(select).toContain("t('dash.selectedProduct')");
    expect(select).not.toContain("t('dash.activeProduct')");
  });
  it('Open memakai openProductApp; pesan galat tetap ditampilkan', () => {
    expect(dash).toContain('openProductApp(app)');
    expect(dash).toContain('onPress={() => handleOpen(activeProduct)}');
    expect(dash).toContain("tm(message.text)");
  });
  it('memilih memanggil setActiveProduct dan menutup layar pilih; back tidak mengubah pilihan', () => {
    expect(dash).toMatch(/dispatch\(\(s\) => setActiveProduct\(s, id\)\);\s*setSelectOpen\(false\);/);
    expect(dash).toContain('useBackClosable(selectOpen, () => setSelectOpen(false))');
    expect(dash).toMatch(/if \(selectOpen\) \{\s*return \(\s*<SelectProductScreen/);
    expect(dash).toContain('onBack={() => setSelectOpen(false)}');
    expect(dash.indexOf('useBackClosable(selectOpen')).toBeLessThan(dash.indexOf('if (selectOpen)'));
  });
  it('pendingStart tetap bekerja: item Manual tanpa produk membuka layar pilih, lalu onStartScenario', () => {
    expect(dash).toMatch(/setPendingStart\(true\);\s*setSelectOpen\(true\);/);
    expect(dash).toMatch(/if \(pendingStart\) \{\s*setPendingStart\(false\);\s*onStartScenario\?\.\(id\);/);
    expect(dash).toContain("t('dash.noProduct')");
  });
  it('target dash.product tetap ada dan tur dashboard 5 langkah (produk, tombol, tabel, tautan, sprint)', () => {
    expect(dash).toContain('<CoachTarget id="dash.product">');
    expect(COACH_STEPS_BY_MENU.dashboard).toHaveLength(5);
    expect(COACH_STEPS_BY_MENU.dashboard[0]!.targetId).toBe('dash.product');
  });
});

describe('teks', () => {
  const keys = ['dash.selectProduct', 'dash.selectTitle', 'dash.selectHint', 'dash.selectA11y', 'dash.changeA11y'];
  it('kunci baru ada di id dan en; kunci lama dihapus; set kunci id sama dengan en', () => {
    for (const k of keys) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    for (const k of ['dash.tapToSelect', 'dash.pickHint']) {
      expect(DICT.id[k]).toBeUndefined();
      expect(DICT.en[k]).toBeUndefined();
    }
    expect(Object.keys(DICT.id).sort()).toEqual(Object.keys(DICT.en).sort());
  });
  it('langkah coach dashboard.1 menyebut ketiga produk dan tombol Open', () => {
    for (const lang of ['id', 'en'] as const) {
      const body = DICT[lang]['coach.dashboard.1.body']!;
      expect(body).toMatch(/BRImo/);
      expect(body).toMatch(/Qita by BRI/);
      expect(body).toMatch(/BRILink Mobile/);
      expect(body).toMatch(/Open/);
    }
  });
});
