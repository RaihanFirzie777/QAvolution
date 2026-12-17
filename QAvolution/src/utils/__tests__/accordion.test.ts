// Requirement 53: satu test case terbuka dalam satu waktu.
// Validates: Requirements 53.1, 53.2, 53.3
import * as fc from 'fast-check';

import { toggleOpenId } from '../accordion';

const idArb = fc.string({ minLength: 1, maxLength: 12 });

describe('toggleOpenId', () => {
  it('membuka id saat tidak ada yang terbuka, dan menutupnya saat diketuk lagi', () => {
    expect(toggleOpenId(null, 'a')).toBe('a');
    expect(toggleOpenId('a', 'a')).toBeNull();
  });

  it('mengetuk id lain pindah ke id itu (yang lama tertutup)', () => {
    expect(toggleOpenId('a', 'b')).toBe('b');
  });

  it('hasil selalu null atau id yang diketuk', () => {
    fc.assert(
      fc.property(fc.option(idArb, { nil: null }), idArb, (current, id) => {
        const next = toggleOpenId(current, id);
        expect(next === null || next === id).toBe(true);
        expect(next === null).toBe(current === id);
      }),
    );
  });

  it('dua kali ketuk id yang sama dari kondisi tertutup kembali ke null', () => {
    fc.assert(
      fc.property(idArb, (id) => {
        expect(toggleOpenId(toggleOpenId(null, id), id)).toBeNull();
      }),
    );
  });

  it('urutan ketukan apa pun menyisakan paling banyak satu terbuka, yaitu hasil ketukan terakhir', () => {
    fc.assert(
      fc.property(fc.array(idArb, { minLength: 1, maxLength: 20 }), (taps) => {
        let current: string | null = null;
        for (const id of taps) {
          const before = current;
          current = toggleOpenId(current, id);
          expect(current).toBe(before === id ? null : id);
        }
      }),
    );
  });

  it('tidak mengubah masukan (string tidak berubah, tidak ada efek samping)', () => {
    fc.assert(
      fc.property(fc.option(idArb, { nil: null }), idArb, (current, id) => {
        const snapshot = current;
        toggleOpenId(current, id);
        toggleOpenId(current, id);
        expect(current).toBe(snapshot);
      }),
    );
  });
});
