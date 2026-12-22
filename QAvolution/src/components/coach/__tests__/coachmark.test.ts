// Phase 10 task 42.1: tes sumber ringan untuk komponen coachmark dan pemicunya (Requirement 42).
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('i18n', () => {
  it.each(['coach.next', 'coach.done', 'coach.skip', 'coach.stepOf'])('kunci %s ada di id dan en', (k) => {
    expect(DICT.id[k]).toBeTruthy();
    expect(DICT.en[k]).toBeTruthy();
  });
  it('id dan en punya kunci coach.* yang sama, tanpa kata SIT', () => {
    const keys = (d: Record<string, string>) => Object.keys(d).filter((k) => k.startsWith('coach.')).sort();
    expect(keys(DICT.id)).toEqual(keys(DICT.en));
    const texts = [...keys(DICT.id).map((k) => DICT.id[k]), ...keys(DICT.en).map((k) => DICT.en[k])];
    texts.forEach((txt) => expect(txt).not.toMatch(/\bSIT\b/));
  });
});

describe('CoachmarkOverlay', () => {
  const src = read('components/coach/CoachmarkOverlay.tsx');
  it('View absolut di jendela utama (tanpa Modal) dengan koreksi posisi lapisan', () => {
    expect(src).not.toMatch(/<Modal/);
    expect(src).not.toContain('<SafeAreaProvider>');
    expect(src).toMatch(/root: \{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0/);
    expect(src).toContain('toLocalRect');
    expect(src).toContain('measureInWindow');
  });
  it('sorotan dari empat panel; back sistem memanggil skip lewat BackHandler', () => {
    expect((src.match(/styles\.panel,/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(src).toContain("addEventListener('hardwareBackPress'");
    expect(src).toContain('onSkip();');
  });
  it('sorotan dijepit ke area aman (di bawah AppBar, di atas tab bar) lewat clampRectToArea', () => {
    expect(src).toContain('clampRectToArea');
    expect(src).toContain('safeAreaRect');
    expect(src).toContain('measureBounds');
  });
  it('aksesibilitas dan teks lewat t()', () => {
    expect(src).toContain('accessibilityViewIsModal');
    expect(src).toContain('announceForAccessibility');
    expect(src).toContain("t('coach.stepOf'");
    expect(src).toContain("t('coach.skip')");
  });
});

describe('CoachmarkProvider dan CoachTarget', () => {
  it('provider memakai measureInWindow dan menyimpan seen (sesuai jenis tur) saat selesai atau dilewati', () => {
    const src = read('components/coach/CoachmarkProvider.tsx');
    expect(src).toContain('measureInWindow');
    expect(src).toContain('saveTourSeen(cur.menu, cur.kind)');
    expect(src).toContain('scrollIntoView');
  });
  it('provider menggulir sasaran tinggi ke bawah AppBar lewat coachScrollOffset dan batas area gulir', () => {
    const src = read('components/coach/CoachmarkProvider.tsx');
    expect(src).toContain('coachScrollOffset');
    expect(src).toContain('measureBounds');
    expect(read('components/coach/useCoachScroller.ts')).toContain('measureInWindow');
  });
  it('CoachTarget collapsable={false} dan mendaftarkan ref', () => {
    const src = read('components/coach/CoachTarget.tsx');
    expect(src).toContain('collapsable={false}');
    expect(src).toContain('registerTarget');
  });
});

describe('MainTabBar', () => {
  it('pembungkus CoachTarget tidak meruntuhkan tinggi tab (Pressable tanpa flex:1)', () => {
    const src = read('navigation/MainTabBar.tsx');
    expect(src).toMatch(/tabTarget: \{[^}]*flex: 1[^}]*alignItems: 'stretch'/);
    expect(src).toMatch(/\n\s*tab: \{(?![^}]*flex: 1)[^}]*\}/);
  });
});

describe('MainTabNavigator', () => {
  const src = read('navigation/MainTabNavigator.tsx');
  it('memasang provider dan pemicu tur', () => {
    expect(src).toContain('<CoachmarkProvider>');
    expect(src).toContain('shouldStartTour');
    expect(src).toContain('loadCoachSeen');
    expect(src).toContain('planTour');
    expect(src).toContain('tourStepsFor');
  });
  it('back tidak diproses navigator saat tur aktif', () => {
    expect(src).toContain('coachActiveRef.current) return true');
  });
});

describe('tanpa paket baru', () => {
  it('berkas coach hanya mengimpor paket yang sudah ada di package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(SRC, '..', 'package.json'), 'utf8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const files = ['CoachmarkOverlay', 'CoachmarkProvider', 'CoachTarget'].map((f) => read(`components/coach/${f}.tsx`));
    files.push(read('utils/coachmark.ts'));
    for (const text of files) {
      for (const m of text.matchAll(/from '([^'.][^']*)'/g)) {
        const name = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0];
        expect(deps[name]).toBeDefined();
      }
    }
  });
});
