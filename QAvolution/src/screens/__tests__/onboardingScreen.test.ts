// Phase 10 task 39.1: pemeriksaan sumber OnboardingScreen (Requirement 40), pola tes sumber yang ada.
// **Validates: Requirements 40.1, 40.2, 40.3, 40.4, 40.5, 40.7**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('OnboardingScreen', () => {
  const src = read('screens/OnboardingScreen.tsx');

  it('semua kunci t() ada di id dan en', () => {
    const keys = [...src.matchAll(/t\('([a-zA-Z]+\.[^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
  });

  it('kunci slide dari ONBOARDING_SLIDES ada di id dan en, dan kunci onboarding.* identik', () => {
    const idKeys = Object.keys(DICT.id).filter((k) => k.startsWith('onboarding.')).sort();
    const enKeys = Object.keys(DICT.en).filter((k) => k.startsWith('onboarding.')).sort();
    expect(idKeys).toEqual(enKeys);
    expect(idKeys).toHaveLength(14); // 4 teks umum + 5 slide x (judul, isi)
    expect(DICT.id['onboarding.skip']).toBe('Lewati');
    expect(DICT.id['onboarding.toLogin']).toBe('Lanjut ke login');
    expect(DICT.id['onboarding.slideOf']).toBe('Slide {n} dari {total}');
  });

  it('memakai slide, paging, BackHandler, dan memanggil onDone dari Lewati dan Lanjut ke login', () => {
    expect(src).toContain('ONBOARDING_SLIDES');
    expect(src).toContain('pagingEnabled');
    expect(src).toContain('showsHorizontalScrollIndicator={false}');
    expect(src).toContain('onMomentumScrollEnd');
    expect(src).toContain('BackHandler.addEventListener');
    expect(src).toContain('sub.remove()');
    expect(src).toContain("t('onboarding.skip')");
    expect(src).toMatch(/onPress=\{onDone\}/);
    expect(src).toContain("accessibilityRole=\"progressbar\"");
  });

  it('tidak menyimpan penanda sendiri (Requirement 41.1)', () => {
    expect(src).not.toContain('saveOnboardingSeen');
    expect(src).not.toContain('AsyncStorage');
  });

  it('tombol Lewati hanya dirender di luar slide terakhir', () => {
    expect(src).toContain('showSkip(index, COUNT)');
    expect(src).toContain('isLastSlide(index, COUNT)');
  });

  it('tidak mengimpor LoginScreen dan tidak memuat kata SIT', () => {
    expect(src).not.toContain('LoginScreen');
    expect(src).not.toMatch(/\bSIT\b/);
    const text = Object.entries(DICT.id)
      .concat(Object.entries(DICT.en))
      .filter(([k]) => k.startsWith('onboarding.'))
      .map(([, v]) => v)
      .join(' ');
    expect(text).not.toMatch(/\bSIT\b/);
  });
});
