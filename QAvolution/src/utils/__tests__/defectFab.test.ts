// Phase 12 Part 2 task 55.4 (Requirement 54.1 sampai 54.4, 54.8): logika murni FAB Defect Tracker dan kamus defect.fab.*.
// **Validates: Requirements 54.1, 54.2, 54.3, 54.4, 54.8**
import * as fc from 'fast-check';

import { DICT, MODULES } from '../../i18n/locales';
import { DEFECT_FAB_ITEMS, DEFECT_FAB_TARGET, runDefectFabItem, type DefectFabKey } from '../defectFab';

describe('item dan target FAB Defect (Requirement 54.1, 54.2)', () => {
  it('target tombol FAB adalah hist.fab', () => {
    expect(DEFECT_FAB_TARGET).toBe('hist.fab');
  });

  it('dua item berurutan: Manual lalu Generate, dengan target coachmark dan kunci i18n masing-masing', () => {
    expect(DEFECT_FAB_ITEMS).toEqual([
      {
        key: 'manual',
        targetId: 'hist.fabManual',
        labelKey: 'defect.fab.manual',
        subtitleKey: 'defect.fab.manual.subtitle',
        a11yKey: 'defect.fab.manual.a11y',
      },
      {
        key: 'generate',
        targetId: 'hist.fabGenerate',
        labelKey: 'defect.fab.generate',
        subtitleKey: 'defect.fab.generate.subtitle',
        a11yKey: 'defect.fab.generate.a11y',
      },
    ]);
    expect(DEFECT_FAB_ITEMS.map((i) => i.targetId)).not.toContain(DEFECT_FAB_TARGET);
  });
});

describe('runDefectFabItem (Requirement 54.3, 54.4)', () => {
  it.each<DefectFabKey>(['manual', 'generate'])('canAct benar: membuka modal dengan entry %s', (key) => {
    const opened: DefectFabKey[] = [];
    expect(runDefectFabItem(key, true, (e) => opened.push(e))).toBe(true);
    expect(opened).toEqual([key]);
  });

  it.each<DefectFabKey>(['manual', 'generate'])('canAct salah: %s tidak membuka modal', (key) => {
    const opened: DefectFabKey[] = [];
    expect(runDefectFabItem(key, false, (e) => opened.push(e))).toBe(false);
    expect(opened).toEqual([]);
  });

  it('setiap urutan pilihan membuka modal tepat sekali per pilihan yang diizinkan, dengan entry yang sama', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.constantFrom<DefectFabKey>('manual', 'generate'), fc.boolean()), { maxLength: 20 }),
        (picks) => {
          const opened: DefectFabKey[] = [];
          const results = picks.map(([key, canAct]) => runDefectFabItem(key, canAct, (e) => opened.push(e)));
          expect(results).toEqual(picks.map(([, canAct]) => canAct));
          expect(opened).toEqual(picks.filter(([, canAct]) => canAct).map(([key]) => key));
        },
      ),
    );
  });
});

describe('kamus defect.fab.* (Requirement 54.8)', () => {
  const fabKeys = (table: Record<string, string>) => Object.keys(table).filter((k) => k.startsWith('defect.fab.')).sort();

  it('kunci defect.fab.* id dan en identik dan lengkap', () => {
    const mod = MODULES.defectTrackerPage;
    expect(fabKeys(mod.en)).toEqual(fabKeys(mod.id));
    expect(fabKeys(DICT.en)).toEqual(fabKeys(DICT.id));
    expect(fabKeys(DICT.id)).toEqual(
      [
        'defect.fab.a11y',
        'defect.fab.close',
        'defect.fab.generate',
        'defect.fab.generate.a11y',
        'defect.fab.generate.subtitle',
        'defect.fab.manual',
        'defect.fab.manual.a11y',
        'defect.fab.manual.subtitle',
      ].sort(),
    );
  });

  it('kunci item dan kunci aksesibilitas FAB punya teks di id dan en, tanpa kata SIT', () => {
    const keys = [
      'defect.fab.a11y',
      'defect.fab.close',
      ...DEFECT_FAB_ITEMS.flatMap((i) => [i.labelKey, i.subtitleKey, i.a11yKey]),
    ];
    for (const lang of ['id', 'en'] as const) {
      for (const key of keys) {
        expect([lang, key, typeof DICT[lang][key]]).toEqual([lang, key, 'string']);
        expect(DICT[lang][key]).not.toMatch(/\bSIT\b/);
      }
    }
    expect(DICT.id['defect.fab.manual']).toBe('Manual');
    expect(DICT.en['defect.fab.generate']).toBe('Generate');
  });
});
