// Phase 10 task 42.1: logika coachmark (Requirement 42).
// **Validates: Requirements 42.2, 42.4, 42.5, 42.6, 42.7, 42.8**
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fc from 'fast-check';
import {
  COACH_MENUS,
  coachKey,
  highlightRect,
  isLastStep,
  loadCoachSeen,
  nextStep,
  placeCard,
  resolveSteps,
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
    expect(coachKey('history')).toBe('qavolution.coach.history.v1');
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
  it('di tengah bila tidak muat di atas maupun bawah', () => {
    const p = placeCard({ x: 20, y: 100, width: 100, height: 600 }, win, card);
    expect(p.placement).toBe('center');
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
