// Phase 12 task 50.4: tes sumber TablePager (Requirement 47.1, 47.5, 47.6) dan parity kunci ws.showing
// (Requirement 47.7). Komponen tidak dirender di Jest, jadi tes memeriksa isi berkas.
// Phase 12 Enhancement 2 task 65.1 (Requirement 70.1, 70.2, 70.3): Pager memakai kunci umum pager.* dari
// i18n/locales/common.ts, dan kunci ws.pager.* sudah dihapus dari id dan en.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import common from '../../i18n/locales/common';
import locale from '../../i18n/locales/workspace';

const src = fs.readFileSync(path.resolve(__dirname, '..', 'TablePager.tsx'), 'utf8').replace(/\r\n/g, '\n');
const id: Record<string, string> = locale.id;
const en: Record<string, string> = locale.en;
const commonId: Record<string, string> = common.id;
const commonEn: Record<string, string> = common.en;

const PAGER_KEYS = ['pager.next', 'pager.page', 'pager.perPage', 'pager.prev', 'pager.rowsPerPage'];

/** Placeholder `{x}` dalam teks, diurutkan. */
function placeholders(text: string): string[] {
  return (text.match(/\{\w+\}/g) ?? []).slice().sort();
}

describe('TablePager: sumber komponen', () => {
  it('mengekspor props page, total, pageSize, sizes, onPage, dan onPageSize', () => {
    expect(src).toContain('export type TablePagerProps');
    for (const prop of ['page: number', 'total: number', 'pageSize: number', 'sizes: readonly number[]']) {
      expect(src).toContain(prop);
    }
    expect(src).toContain('onPage: (page: number) => void');
    expect(src).toContain('onPageSize: (size: number) => void');
    expect(src).toContain('export default function TablePager(');
  });

  it('nomor halaman dari visiblePages(page, pageCount(total, pageSize)) dengan elipsis', () => {
    expect(src).toMatch(/import \{[^}]*\bvisiblePages\b[^}]*\} from '\.\.\/utils\/pagination'/);
    expect(src).toContain('const count = pageCount(total, pageSize)');
    expect(src).toContain('visiblePages(page, count)');
    expect(src).toContain('p === ELLIPSIS');
    expect(src).toContain('onPress={() => onPage(p)}');
  });

  it('tombol < memakai hasPrevPage dan tombol > memakai hasNextPage', () => {
    expect(src).toContain('const canPrev = hasPrevPage(page)');
    expect(src).toContain('const canNext = hasNextPage(page, count)');
    expect(src).toContain('disabled={!canPrev}');
    expect(src).toContain('disabled={!canNext}');
    const back = src.indexOf('chevron-back');
    const pages = src.indexOf('visiblePages(page, count)');
    const forward = src.indexOf('chevron-forward');
    const select = src.indexOf('<SelectField');
    expect(back).toBeGreaterThan(-1);
    expect(back).toBeLessThan(pages);
    expect(pages).toBeLessThan(forward);
    expect(forward).toBeLessThan(select);
  });

  it('jumlah baris per halaman memakai SelectField dari ./defect/SelectField', () => {
    expect(src).toContain("import SelectField from './defect/SelectField'");
    expect(src).toContain('value={String(pageSize)}');
    expect(src).toContain('sizes.map(');
    expect(src).toContain('onPageSize(Number(v))');
  });

  it('memakai useTheme dan makeStyles, tanpa state dan tanpa Alert.alert', () => {
    expect(src).toMatch(/import \{[^}]*\bmakeStyles\b[^}]*\buseTheme\b[^}]*\} from '\.\.\/theme\/ThemeProvider'/);
    expect(src).toContain('useTheme()');
    expect(src).toContain('makeStyles(');
    expect(src).not.toContain('useState');
    expect(src).not.toContain('Alert.alert');
    expect(src).not.toMatch(/\bAlert\b/);
  });

  it('setiap kunci pager.* yang dipakai komponen ada di id dan en common.ts', () => {
    const used = Array.from(src.matchAll(/t\('(pager\.[\w.]+)'/g), (m) => m[1]);
    expect(new Set(used)).toEqual(new Set(PAGER_KEYS));
    for (const key of used) {
      expect(commonId[key]).toBeTruthy();
      expect(commonEn[key]).toBeTruthy();
    }
  });

  it('tidak lagi memakai kunci ws.pager.*', () => {
    expect(src).not.toContain('ws.pager.');
  });
});

describe('TablePager: parity i18n', () => {
  it('kunci pager.* di id dan en common.ts sama persis', () => {
    const idKeys = Object.keys(commonId).filter((k) => k.startsWith('pager.')).sort();
    const enKeys = Object.keys(commonEn).filter((k) => k.startsWith('pager.')).sort();
    expect(idKeys).toEqual(PAGER_KEYS);
    expect(enKeys).toEqual(PAGER_KEYS);
    for (const key of PAGER_KEYS) {
      expect(placeholders(commonId[key])).toEqual(placeholders(commonEn[key]));
    }
    expect(placeholders(commonId['pager.page'])).toEqual(['{n}']);
    expect(placeholders(commonEn['pager.page'])).toEqual(['{n}']);
    expect(placeholders(commonId['pager.perPage'])).toEqual(['{n}']);
    expect(placeholders(commonEn['pager.perPage'])).toEqual(['{n}']);
  });

  it('teks pager.* sesuai Requirement 70.2 dan terdaftar di kamus gabungan', () => {
    const expected: Record<string, [string, string]> = {
      'pager.prev': ['Halaman sebelumnya', 'Previous page'],
      'pager.next': ['Halaman berikutnya', 'Next page'],
      'pager.page': ['Halaman {n}', 'Page {n}'],
      'pager.rowsPerPage': ['Baris per halaman', 'Rows per page'],
      'pager.perPage': ['{n} / halaman', '{n} / page'],
    };
    for (const [key, [idText, enText]] of Object.entries(expected)) {
      expect(commonId[key]).toBe(idText);
      expect(commonEn[key]).toBe(enText);
      expect(DICT.id[key]).toBe(idText);
      expect(DICT.en[key]).toBe(enText);
    }
  });

  it('kunci ws.pager.* tidak ada di id dan en', () => {
    for (const dict of [id, en, commonId, commonEn, DICT.id, DICT.en] as Record<string, string>[]) {
      expect(Object.keys(dict).filter((k) => k.startsWith('ws.pager.'))).toEqual([]);
    }
  });

  it('ws.showing memakai {from}, {to}, dan {n} di id dan en', () => {
    expect(id['ws.showing']).toBe('Menampilkan {from}–{to} dari {n} project');
    expect(en['ws.showing']).toBe('Showing {from}–{to} of {n} projects');
    expect(placeholders(id['ws.showing'])).toEqual(['{from}', '{n}', '{to}']);
    expect(placeholders(en['ws.showing'])).toEqual(placeholders(id['ws.showing']));
  });

  it('seluruh kunci locale workspace di id dan en identik', () => {
    expect(Object.keys(id).sort()).toEqual(Object.keys(en).sort());
  });
});
