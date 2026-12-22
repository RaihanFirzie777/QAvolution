// Phase 10 task 39.1 dan 41.1: logika onboarding (Requirement 40 dan 41).
// **Validates: Requirements 40.1, 40.2, 40.3, 40.6, 40.8, 41.2, 41.5**
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import {
  ONBOARDING_KEY,
  ONBOARDING_SLIDES,
  clampSlide,
  isLastSlide,
  loadOnboardingSeen,
  nextSlide,
  prevSlide,
  primaryLabelKey,
  saveOnboardingSeen,
  shouldMarkSeenOnLogin,
  shouldShowOnboarding,
  showSkip,
  slideIndexFromOffset,
} from '../onboarding';

const RUNS = { numRuns: 100 };
const countArb = fc.integer({ min: 1, max: 12 });

describe('slides', () => {
  it('memuat lima slide (termasuk kolaborasi) dengan kunci i18n onboarding.sN.*', () => {
    expect(ONBOARDING_SLIDES.map((s) => s.id)).toEqual(['benefit', 'scenario', 'testing', 'collab', 'defect']);
    ONBOARDING_SLIDES.forEach((s, i) => {
      expect(s.titleKey).toBe(`onboarding.s${i + 1}.title`);
      expect(s.bodyKey).toBe(`onboarding.s${i + 1}.body`);
    });
  });
});

describe('navigasi slide (contoh)', () => {
  it('next dan prev berhenti di ujung', () => {
    expect(nextSlide(0, 4)).toBe(1);
    expect(nextSlide(3, 4)).toBe(3);
    expect(prevSlide(0)).toBe(0);
    expect(prevSlide(2)).toBe(1);
  });

  it('Lewati hanya tersembunyi di slide terakhir dan label utama berganti', () => {
    expect(showSkip(2, 4)).toBe(true);
    expect(showSkip(3, 4)).toBe(false);
    expect(primaryLabelKey(0, 4)).toBe('onboarding.next');
    expect(primaryLabelKey(3, 4)).toBe('onboarding.toLogin');
  });

  it('slideIndexFromOffset membulatkan ke slide terdekat', () => {
    expect(slideIndexFromOffset(0, 400, 4)).toBe(0);
    expect(slideIndexFromOffset(790, 400, 4)).toBe(2);
    expect(slideIndexFromOffset(5000, 400, 4)).toBe(3);
    expect(slideIndexFromOffset(100, 0, 4)).toBe(0);
  });
});

describe('navigasi slide (properti)', () => {
  it('next dan prev tidak keluar dari [0, count-1]', () => {
    fc.assert(
      fc.property(countArb, fc.integer({ min: -5, max: 20 }), (count, i) => {
        const n = nextSlide(i, count);
        const p = prevSlide(clampSlide(i, count));
        return n >= 0 && n <= count - 1 && p >= 0 && p <= count - 1;
      }),
      RUNS,
    );
  });

  it('isLastSlide benar tepat di count-1', () => {
    fc.assert(
      fc.property(countArb, fc.integer({ min: 0, max: 11 }), (count, i) => {
        fc.pre(i < count);
        return isLastSlide(i, count) === (i === count - 1);
      }),
      RUNS,
    );
  });

  it('showSkip false hanya di slide terakhir', () => {
    fc.assert(
      fc.property(countArb, fc.integer({ min: 0, max: 11 }), (count, i) => {
        fc.pre(i < count);
        return showSkip(i, count) === (i !== count - 1);
      }),
      RUNS,
    );
  });

  it('slideIndexFromOffset selalu dalam rentang', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1000, max: 10000, noNaN: true }),
        fc.integer({ min: 0, max: 1200 }),
        countArb,
        (x, w, count) => {
          const i = slideIndexFromOffset(x, w, count);
          return Number.isInteger(i) && i >= 0 && i <= count - 1;
        },
      ),
      RUNS,
    );
  });

  it('shouldShowOnboarding benar tepat bila semua flag false', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), (seen, hasLastPn, biometricEnabled, hasSession) => {
        const expected = !seen && !hasLastPn && !biometricEnabled && !hasSession;
        return shouldShowOnboarding({ seen, hasLastPn, biometricEnabled, hasSession }) === expected;
      }),
      RUNS,
    );
  });
});

describe('shouldMarkSeenOnLogin', () => {
  it('true tepat bila belum ditandai (Requirement 41)', () => {
    fc.assert(fc.property(fc.boolean(), (seen) => shouldMarkSeenOnLogin(seen) === !seen), RUNS);
  });
});

describe('teks slide mengikuti fitur terbaru (Phase 11 Part 3 findings)', () => {
  it('slide 2 menyebut tombol + New Project, project terakhir di Dashboard, dan Workspace', () => {
    for (const lang of ['id', 'en'] as const) {
      const body = (DICT[lang] as Record<string, string>)['onboarding.s2.body'];
      expect(body).toContain('+ New Project');
      expect(body).toContain('Dashboard');
      expect(body).toContain('Workspace');
    }
  });

  it('slide 4 menjelaskan kolaborasi: link dan kode 6 digit, Collab - Join Project, halaman SC, dan Restore', () => {
    for (const lang of ['id', 'en'] as const) {
      const d = DICT[lang] as Record<string, string>;
      const body = d['onboarding.s4.body'];
      expect(body).toMatch(/6[- ]digit/);
      expect(body).toContain('Collab - Join Project');
      expect(body).toContain('Restore From SC Page');
      expect(body).toMatch(/SC/);
      expect(d['onboarding.s4.title']).toBeTruthy();
    }
  });

  it('slide 5 tetap tentang Defect Tracker dan slide 1 menyebut Pusat Bantuan di Profile', () => {
    expect(DICT.en['onboarding.s5.body']).toContain('Defect Tracker');
    expect(DICT.id['onboarding.s5.body']).toContain('Defect Tracker');
    expect(DICT.id['onboarding.s1.body']).toContain('Pusat Bantuan');
    expect(DICT.en['onboarding.s1.body']).toContain('Help Center');
  });
});

describe('teks slide 3', () => {
  it('tidak menyebut video', () => {
    for (const lang of ['id', 'en'] as const) {
      const d = DICT[lang] as Record<string, string>;
      expect(`${d['onboarding.s3.title']} ${d['onboarding.s3.body']}`.toLowerCase()).not.toContain('video');
    }
  });

  it('berbunyi persis sesuai Requirement 41.5', () => {
    expect(DICT.en['onboarding.s3.body']).toBe(
      'Run your tests, attach screenshots as evidence, then send the results to Confluence and Jira without copy-paste.',
    );
    expect(DICT.id['onboarding.s3.body']).toBe(
      'Jalankan testing, lampirkan screenshot sebagai evidence, lalu kirim hasilnya ke Confluence dan Jira tanpa salin-tempel.',
    );
  });
});

describe('loadOnboardingSeen / saveOnboardingSeen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('false bila belum pernah disimpan, true setelah disimpan', async () => {
    expect(await loadOnboardingSeen()).toBe(false);
    await saveOnboardingSeen();
    expect(await AsyncStorage.getItem(ONBOARDING_KEY)).toBe('true');
    expect(await loadOnboardingSeen()).toBe(true);
  });

  it('gagal membaca dianggap sudah lihat (langsung ke login)', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(new Error('storage down'));
    expect(await loadOnboardingSeen()).toBe(true);
  });

  it('gagal menyimpan tidak melempar', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('storage down'));
    await expect(saveOnboardingSeen()).resolves.toBeUndefined();
  });
});
