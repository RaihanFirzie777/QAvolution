import fc from 'fast-check';
import { computeSprintWindow } from '../sprint';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function key(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// Tanggal "sekarang" acak (waktu lokal) antara 2000 dan 2099, dengan jam acak.
const nowArb = fc
  .record({
    year: fc.integer({ min: 2000, max: 2099 }),
    dayOfYear: fc.integer({ min: 0, max: 365 }),
    ms: fc.integer({ min: 0, max: 24 * 60 * 60 * 1000 - 1 }),
  })
  .map(({ year, dayOfYear, ms }) => {
    const d = new Date(year, 0, 1 + dayOfYear);
    return new Date(d.getTime() + ms);
  });

// Daftar libur yang sebagian besar jatuh di sekitar jendela sprint (0..60 hari ke belakang),
// ditambah beberapa tanggal jauh, agar libur benar-benar memengaruhi perhitungan.
function holidaysArb(now: Date): fc.Arbitrary<string[]> {
  const near = fc
    .integer({ min: -3, max: 60 })
    .map((offset) => key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)));
  const far = fc
    .integer({ min: -2000, max: 2000 })
    .map((offset) => key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)));
  return fc.array(fc.oneof({ arbitrary: near, weight: 4 }, { arbitrary: far, weight: 1 }), {
    maxLength: 30,
  });
}

const inputArb = nowArb.chain((now) => holidaysArb(now).map((holidays) => ({ now, holidays })));

describe('computeSprintWindow', () => {
  // Feature: phase3-workspace-navigation, Property 2: For any current date and Office_Holiday_List, computeSprintWindow returns exactly 14 working days
  // **Validates: Requirements 4.8**
  it('Property 2: sprint window contains exactly 14 working days', () => {
    fc.assert(
      fc.property(inputArb, ({ now, holidays }) => {
        const w = computeSprintWindow(now, holidays);

        // Hasil yang dikembalikan: tepat 14 hari kerja yang berbeda.
        expect(w.workingDays).toHaveLength(14);
        expect(new Set(w.workingDays.map(key)).size).toBe(14);

        // Hitung ulang secara independen: jumlah hari kerja (Senin-Jumat, bukan libur)
        // dalam rentang kalender Sprint_Start_Date..Sprint_End_Date harus tepat 14.
        const holidaySet = new Set(holidays);
        let count = 0;
        let day = new Date(
          w.startDate.getFullYear(),
          w.startDate.getMonth(),
          w.startDate.getDate(),
        );
        const endKey = key(w.endDate);
        for (let guard = 0; guard < 400; guard++) {
          const wd = day.getDay();
          if (wd !== 0 && wd !== 6 && !holidaySet.has(key(day))) count++;
          if (key(day) === endKey) break;
          day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
        }
        expect(key(day)).toBe(endKey);
        expect(count).toBe(14);
      }),
      { numRuns: 200 },
    );
  });
});
