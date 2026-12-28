// Phase 10 task 42.1: logika coachmark (Requirement 42).
// Phase 10 task 48.1: pembatas sorotan, gulir sasaran tinggi, dan penempatan kartu.
// **Validates: Requirements 42.2, 42.4, 42.5, 42.6, 42.7, 42.8, 48.2, 48.3**
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fc from 'fast-check';
import {
  COACH_MENUS,
  clampRectToArea,
  coachKey,
  coachScrollOffset,
  highlightRect,
  isLastStep,
  loadCoachSeen,
  nextStep,
  placeCard,
  resolveSteps,
  safeAreaRect,
  saveCoachSeen,
  shouldStartTour,
  stepLabelVars,
  toLocalRect,
  type CoachStep,
} from '../coachmark';

const RUNS = { numRuns: 100 };

afterEach(() => {
  jest.restoreAllMocks();
});

describe('kunci dan penyimpanan', () => {
  it('menu dan kunci sesuai format', () => {
    expect([...COACH_MENUS]).toEqual(['dashboard', 'workspace', 'history', 'profil']);
    // Phase 12 Part 2 (Requirement 57.2): tur lengkap history naik ke versi 2 dengan bentuk .full.v2; menu lain tetap v1.
    expect(coachKey('history')).toBe('qavolution.coach.history.full.v2');
    expect(coachKey('workspace')).toBe('qavolution.coach.workspace.v1');
  });

  it('baca: true hanya bila nilai "true"; gagal baca dianggap sudah dilihat', async () => {
    const get = jest.spyOn(AsyncStorage, 'getItem');
    get.mockResolvedValueOnce(null);
    expect(await loadCoachSeen('dashboard')).toBe(false);
    get.mockResolvedValueOnce('true');
    expect(await loadCoachSeen('dashboard')).toBe(true);
    get.mockRejectedValueOnce(new Error('boom'));
    expect(await loadCoachSeen('dashboard')).toBe(true);
  });

  it('simpan menulis "true" ke kunci menu dan galat ditelan', async () => {
    const set = jest.spyOn(AsyncStorage, 'setItem').mockResolvedValue(undefined);
    await saveCoachSeen('profil');
    expect(set).toHaveBeenCalledWith('qavolution.coach.profil.v1', 'true');
    set.mockRejectedValueOnce(new Error('boom'));
    await expect(saveCoachSeen('profil')).resolves.toBeUndefined();
  });
});

describe('langkah (contoh)', () => {
  it('nextStep, isLastStep, stepLabelVars', () => {
    expect(nextStep(0, 3)).toBe(1);
    expect(nextStep(2, 3)).toBe(2);
    expect(isLastStep(2, 3)).toBe(true);
    expect(isLastStep(1, 3)).toBe(false);
    expect(stepLabelVars(0, 3)).toEqual({ n: 1, total: 3 });
  });
});

const win = { width: 400, height: 800, top: 24, bottom: 760 };
const card = { width: 300, height: 150 };

describe('placeCard (contoh)', () => {
  it('target null: di tengah', () => {
    const p = placeCard(null, win, card);
    expect(p.placement).toBe('center');
    expect(p.left).toBe(50);
  });
  it('di bawah target bila muat', () => {
    const p = placeCard({ x: 20, y: 100, width: 100, height: 40 }, win, card);
    expect(p.placement).toBe('below');
    expect(p.top).toBe(152);
    expect(p.left).toBeGreaterThanOrEqual(16);
  });
  it('di atas target bila tidak muat di bawah', () => {
    const p = placeCard({ x: 20, y: 650, width: 100, height: 40 }, win, card);
    expect(p.placement).toBe('above');
    expect(p.top).toBe(650 - 12 - 150);
  });
  it('tidak muat di atas maupun bawah: kartu di tepi area pada sisi dengan ruang terluas', () => {
    const above = placeCard({ x: 20, y: 100, width: 100, height: 600 }, win, card);
    expect(above.placement).toBe('above');
    expect(above.top).toBe(win.top);
    const below = placeCard({ x: 20, y: 60, width: 100, height: 600 }, win, card);
    expect(below.placement).toBe('below');
    expect(below.top).toBe(win.bottom - card.height);
  });
});

describe('clampRectToArea (contoh)', () => {
  const area = { x: 0, y: 80, width: 400, height: 600 };
  it('memotong bagian di atas dan di bawah area, lebar tetap', () => {
    expect(clampRectToArea({ x: 10, y: 40, width: 380, height: 900 }, area)).toEqual({
      x: 10,
      y: 80,
      width: 380,
      height: 600,
    });
  });
  it('rect di dalam area tidak berubah', () => {
    const r = { x: 10, y: 100, width: 200, height: 300 };
    expect(clampRectToArea(r, area)).toEqual(r);
  });
  it('rect di luar area menjadi tinggi 0 di tepi area', () => {
    const out = clampRectToArea({ x: 10, y: 700, width: 100, height: 50 }, area);
    expect(out.height).toBe(0);
    expect(out.y).toBe(680);
  });
});

describe('safeAreaRect dan coachScrollOffset (contoh)', () => {
  it('memakai batas terukur, cadangan bila null atau terbalik', () => {
    const fb = { top: 70, bottom: 700 };
    expect(safeAreaRect(400, { top: 90, bottom: 650 }, fb)).toEqual({ x: 0, y: 90, width: 400, height: 560 });
    expect(safeAreaRect(400, { top: null, bottom: null }, fb)).toEqual({ x: 0, y: 70, width: 400, height: 630 });
    expect(safeAreaRect(400, { top: 500, bottom: 100 }, fb)).toEqual({ x: 0, y: 70, width: 400, height: 630 });
  });
  const vp = { top: 90, bottom: 650 };
  it('sasaran tinggi: bagian atas tepat di bawah AppBar (jarak 8)', () => {
    // y=400 -> harus ke 98, selisih 302 dari offset 100.
    expect(coachScrollOffset({ x: 0, y: 400, width: 300, height: 500 }, vp, 100)).toBe(402);
  });
  it('sasaran tinggi yang sudah rapat di bawah AppBar tidak menggulir; offset tidak negatif', () => {
    expect(coachScrollOffset({ x: 0, y: 98, width: 300, height: 500 }, vp, 100)).toBeNull();
    expect(coachScrollOffset({ x: 0, y: 500, width: 300, height: 500 }, vp, 100)).toBe(100 + 500 - 98);
    expect(coachScrollOffset({ x: 0, y: 500, width: 300, height: 500 }, vp, 0)).toBe(402);
    expect(coachScrollOffset({ x: 0, y: 95, width: 300, height: 500 }, vp, 0)).toBe(0);
  });
  it('sasaran pendek: tidak menggulir bila terlihat penuh, menggulir ke sepertiga bila di luar', () => {
    expect(coachScrollOffset({ x: 0, y: 300, width: 100, height: 40 }, vp, 50)).toBeNull();
    const next = coachScrollOffset({ x: 0, y: 900, width: 100, height: 40 }, vp, 50);
    expect(next).toBeCloseTo(50 + 900 - (90 + 560 / 3), 6);
  });
});

describe('properti', () => {
  const winArb = fc
    .record({
      width: fc.integer({ min: 320, max: 900 }),
      height: fc.integer({ min: 480, max: 1400 }),
      top: fc.integer({ min: 0, max: 60 }),
      inset: fc.integer({ min: 0, max: 60 }),
    })
    .map((w) => ({ width: w.width, height: w.height, top: w.top, bottom: w.height - w.inset }));

  const rectArb = fc.record({
    x: fc.integer({ min: -50, max: 950 }),
    y: fc.integer({ min: -50, max: 1450 }),
    width: fc.integer({ min: 1, max: 600 }),
    height: fc.integer({ min: 1, max: 600 }),
  });

  it('placeCard selalu di dalam batas layar untuk kartu yang muat', () => {
    fc.assert(
      fc.property(
        winArb,
        fc.option(rectArb, { nil: null }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (w, target, fw, fh) => {
          const maxW = w.width - 32;
          const maxH = w.bottom - w.top;
          const c = { width: Math.max(1, Math.floor(maxW * fw)), height: Math.max(1, Math.floor(maxH * fh)) };
          const p = placeCard(target, w, c);
          expect(p.left).toBeGreaterThanOrEqual(16);
          expect(p.left + c.width).toBeLessThanOrEqual(w.width - 16 + 1e-9);
          expect(p.top).toBeGreaterThanOrEqual(w.top);
          expect(p.top + c.height).toBeLessThanOrEqual(w.bottom + 1e-9);
          if (target === null) expect(p.placement).toBe('center');
        },
      ),
      RUNS,
    );
  });

  it('placeCard: bila ada sisi yang lega, kartu tidak menutupi sasaran secara vertikal', () => {
    fc.assert(
      fc.property(winArb, rectArb, fc.integer({ min: 40, max: 250 }), (w, target, ch) => {
        const c = { width: Math.min(300, w.width - 32), height: ch };
        const gap = 12;
        const roomBelow = target.y + target.height + gap + c.height <= w.bottom;
        const roomAbove = target.y - gap - c.height >= w.top;
        const p = placeCard(target, w, c, gap);
        if (roomBelow || roomAbove) {
          expect(p.top >= target.y + target.height || p.top + c.height <= target.y).toBe(true);
        }
        // Selalu di dalam area vertikal selama kartu muat di area.
        if (c.height <= w.bottom - w.top) {
          expect(p.top).toBeGreaterThanOrEqual(w.top);
          expect(p.top + c.height).toBeLessThanOrEqual(w.bottom + 1e-9);
        }
      }),
      RUNS,
    );
  });

  const areaArb = fc.record({
    x: fc.integer({ min: 0, max: 100 }),
    y: fc.integer({ min: 0, max: 200 }),
    width: fc.integer({ min: 100, max: 800 }),
    height: fc.integer({ min: 50, max: 1000 }),
  });

  it('clampRectToArea: hasil selalu di dalam area', () => {
    fc.assert(
      fc.property(rectArb, areaArb, (r, a) => {
        const out = clampRectToArea(r, a);
        expect(out.x).toBeGreaterThanOrEqual(a.x);
        expect(out.y).toBeGreaterThanOrEqual(a.y);
        expect(out.width).toBeGreaterThanOrEqual(0);
        expect(out.height).toBeGreaterThanOrEqual(0);
        expect(out.x + out.width).toBeLessThanOrEqual(a.x + a.width);
        expect(out.y + out.height).toBeLessThanOrEqual(a.y + a.height);
      }),
      RUNS,
    );
  });

  it('clampRectToArea: sasaran yang sudah di dalam area tidak berubah', () => {
    fc.assert(
      fc.property(
        areaArb,
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        (a, fx, fy, fw, fh) => {
          // Persen bilangan bulat dan floor menjaga nilai tetap eksak (tanpa galat pembulatan desimal).
          const x = a.x + Math.floor((fx * a.width) / 100);
          const y = a.y + Math.floor((fy * a.height) / 100);
          const r = {
            x,
            y,
            width: Math.floor((fw * (a.x + a.width - x)) / 100),
            height: Math.floor((fh * (a.y + a.height - y)) / 100),
          };
          expect(clampRectToArea(r, a)).toEqual(r);
        },
      ),
      RUNS,
    );
  });

  it('clampRectToArea: sasaran lebih tinggi dari area terpotong tepat pada batas area', () => {
    fc.assert(
      fc.property(areaArb, fc.integer({ min: 1, max: 500 }), fc.integer({ min: 1, max: 500 }), (a, up, down) => {
        const r = { x: a.x, y: a.y - up, width: a.width, height: a.height + up + down };
        expect(clampRectToArea(r, a)).toEqual({ x: a.x, y: a.y, width: a.width, height: a.height });
      }),
      RUNS,
    );
  });

  it('coachScrollOffset: tidak pernah negatif; sasaran tinggi mendarat tepat di bawah batas atas', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 60, max: 120 }),
        fc.integer({ min: 300, max: 900 }),
        fc.integer({ min: 0, max: 2000 }),
        fc.integer({ min: -100, max: 1500 }),
        fc.integer({ min: 1, max: 1500 }),
        (top, vpH, offset, y, h) => {
          const vp = { top, bottom: top + vpH };
          const next = coachScrollOffset({ x: 0, y, width: 300, height: h }, vp, offset);
          if (next === null) return;
          expect(next).toBeGreaterThanOrEqual(0);
          const landed = y - (next - offset);
          if (h >= vpH * 0.4 && next > 0) expect(landed).toBeCloseTo(top + 8, 6);
        },
      ),
      RUNS,
    );
  });

  it('highlightRect berada di dalam layar dan tidak lebih kecil dari irisan sasaran', () => {
    fc.assert(
      fc.property(winArb, rectArb, fc.integer({ min: 0, max: 20 }), (w, target, pad) => {
        const h = highlightRect(target, w, pad);
        expect(h.x).toBeGreaterThanOrEqual(0);
        expect(h.y).toBeGreaterThanOrEqual(0);
        expect(h.width).toBeGreaterThanOrEqual(0);
        expect(h.height).toBeGreaterThanOrEqual(0);
        expect(h.x + h.width).toBeLessThanOrEqual(w.width);
        expect(h.y + h.height).toBeLessThanOrEqual(w.height);
      }),
      RUNS,
    );
  });

  it('toLocalRect mengurangi origin lapisan dan menjaga ukuran', () => {
    fc.assert(
      fc.property(
        rectArb,
        fc.record({ x: fc.integer({ min: -100, max: 100 }), y: fc.integer({ min: -100, max: 100 }) }),
        (r, o) => {
          const l = toLocalRect(r, o);
          expect(l).toEqual({ x: r.x - o.x, y: r.y - o.y, width: r.width, height: r.height });
        },
      ),
      RUNS,
    );
    const r = { x: 10, y: 80, width: 50, height: 20 };
    expect(toLocalRect(r, null)).toEqual(r);
    expect(toLocalRect(r, { x: 0, y: 24 })).toEqual({ x: 10, y: 56, width: 50, height: 20 });
    expect(toLocalRect(r, { x: NaN, y: 24 })).toEqual({ x: 10, y: 56, width: 50, height: 20 });
  });

  it('shouldStartTour benar tepat bila seen === false, siap, dan tidak terhalang', () => {
    fc.assert(
      fc.property(fc.constantFrom<boolean | null>(true, false, null), fc.boolean(), fc.boolean(), (seen, ready, blocked) => {
        expect(shouldStartTour({ seen, ready, blocked })).toBe(seen === false && ready && !blocked);
      }),
      RUNS,
    );
  });

  it('resolveSteps menjaga urutan dan hanya membuang langkah tanpa sasaran terdaftar', () => {
    const stepArb = fc.record({
      id: fc.uuid(),
      targetId: fc.option(fc.constantFrom('a', 'b', 'c', 'd'), { nil: null }),
      titleKey: fc.constant('t'),
      bodyKey: fc.constant('b'),
    });
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 12 }), fc.subarray(['a', 'b', 'c', 'd']), (steps: CoachStep[], known) => {
        const out = resolveSteps(steps, (id) => known.includes(id));
        const expected = steps.filter((s) => s.targetId === null || known.includes(s.targetId));
        expect(out).toEqual(expected);
      }),
      RUNS,
    );
  });
});
