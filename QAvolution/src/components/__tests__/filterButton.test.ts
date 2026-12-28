// Phase 12 Enhancement Filter (task 59.3): tes sumber Tombol_Filter bersama (FilterButton).
// Komponen tidak dirender di Jest, jadi isi berkas diperiksa sebagai teks.
// **Validates: Requirements 59.1, 59.2, 59.3, 59.4, 59.5, 59.6, 59.7, 59.8, 59.9, 59.10, 59.11, 59.12**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import common from '../../i18n/locales/common';

const src = fs.readFileSync(path.resolve(__dirname, '..', 'FilterButton.tsx'), 'utf8');
// Blok JSX yang dikembalikan komponen (setelah `return (`), agar urutan tidak tertukar dengan teks di luar JSX.
const jsx = src.slice(src.indexOf('return ('));

describe('FilterButton source', () => {
  it('memiliki blok JSX setelah return (', () => {
    expect(src).toContain('return (');
    expect(jsx).toContain('<Pressable');
  });

  it('isi berurutan: ikon funnel-outline, teks filter.button, lalu Lencana (Requirement 59.1, 59.2)', () => {
    const icon = jsx.indexOf('<Ionicons name="funnel-outline"');
    const text = jsx.indexOf("{t('filter.button')}");
    const badge = jsx.indexOf('view.showBadge ?');
    expect(icon).toBeGreaterThanOrEqual(0);
    expect(text).toBeGreaterThan(icon);
    expect(badge).toBeGreaterThan(text);
  });

  it('teks "Filter" huruf biasa: tidak memakai Txt variant="label" (uppercase)', () => {
    expect(src).not.toContain('variant="label"');
    expect(src).not.toContain('uppercase');
    expect(jsx).toContain("<Txt style={s.labelText}>{t('filter.button')}</Txt>");
    expect(src).toMatch(/labelText: \{[^}]*fontFamily: font\.semibold[^}]*color: c\.ink[^}]*\}/);
  });

  it('Lencana dan label aksesibilitas mengikuti filterButtonView(count) (Requirement 59.5 sampai 59.8)', () => {
    expect(src).toContain('filterButtonView(count)');
    expect(jsx).toContain('{view.showBadge ? (');
    expect(jsx).toContain('{view.badgeText}');
    expect(src).toContain("t('filter.button.a11y', { n: count })");
    expect(jsx).toContain('accessibilityLabel={label}');
    expect(jsx).toContain('importantForAccessibility="no-hide-descendants"');
  });

  it('pil 44 dp bergaris tepi dengan warna tema (Requirement 59.3, 59.4, 59.11)', () => {
    expect(src).toContain('minHeight: 44');
    expect(src).toContain('borderRadius: 22');
    expect(src).toContain('borderWidth: 1');
    expect(src).toContain('borderColor: c.lineStrong');
    expect(src).toContain('backgroundColor: c.surface,');
    expect(src).toContain('backgroundColor: c.surface2');
    expect(src).toContain('backgroundColor: c.brand');
    expect(src).toContain('color: c.onBrand');
    expect(src).toContain('useTheme()');
    expect(src).toContain('makeStyles(');
  });

  it('aksesibilitas tombol dan keadaan nonaktif (Requirement 59.9, 59.10)', () => {
    expect(jsx).toContain('accessibilityRole="button"');
    expect(jsx).toContain('accessibilityState={{ disabled }}');
    expect(jsx).toContain('disabled={disabled}');
    expect(jsx).toContain('onPress={onPress}');
    expect(jsx).toContain('hitSlop={4}');
    expect(src).toContain('opacity: 0.5');
  });

  it('tanpa state, tanpa warna hex, tanpa Alert.alert (Requirement 59.12)', () => {
    expect(src).not.toContain('useState');
    expect(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? []).toEqual([]);
    expect(src).not.toContain('Alert.alert');
  });
});

describe('filter.button i18n', () => {
  const keys = ['filter.button', 'filter.button.a11y'] as const;

  it('kunci ada di id dan en dengan placeholder sama', () => {
    for (const k of keys) {
      expect(k in common.id).toBe(true);
      expect(k in common.en).toBe(true);
    }
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    expect(ph(common.id['filter.button.a11y'])).toEqual(ph(common.en['filter.button.a11y']));
  });

  it('nilai sesuai desain dan terdaftar di DICT', () => {
    expect(common.id['filter.button']).toBe('Filter');
    expect(common.en['filter.button']).toBe('Filter');
    expect(common.id['filter.button.a11y']).toBe('Filter, {n} aktif');
    expect(common.en['filter.button.a11y']).toBe('Filter, {n} active');
    for (const k of keys) {
      expect(DICT.id[k]).toBe(common.id[k]);
      expect(DICT.en[k]).toBe(common.en[k]);
    }
  });
});
