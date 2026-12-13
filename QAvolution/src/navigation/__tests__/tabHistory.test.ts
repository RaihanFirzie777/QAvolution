// Requirement 115.1, 115.2, 115.4, 115.5: riwayat tab murni.
import { HistoryTab, TAB_HISTORY_LIMIT, peekTab, popTab, pushTab } from '../tabHistory';

const TABS: readonly HistoryTab[] = ['dashboard', 'workspace', 'history', 'profil'];

describe('tabHistory: contoh', () => {
  it('push mencatat tab asal', () => {
    expect(pushTab([], 'dashboard', 'workspace')).toEqual(['dashboard']);
    expect(pushTab(['dashboard'], 'workspace', 'profil')).toEqual(['dashboard', 'workspace']);
  });

  it('tab sama tidak mengubah riwayat', () => {
    expect(pushTab(['dashboard'], 'workspace', 'workspace')).toEqual(['dashboard']);
  });

  it('tidak menambah duplikat berturut-turut', () => {
    expect(pushTab(['dashboard'], 'dashboard', 'workspace')).toEqual(['dashboard']);
  });

  it('membuang entri terlama di atas 10', () => {
    const full: HistoryTab[] = [];
    for (let i = 0; i < TAB_HISTORY_LIMIT; i++) full.push(i % 2 === 0 ? 'dashboard' : 'workspace');
    const next = pushTab(full, 'history', 'profil');
    expect(next).toHaveLength(TAB_HISTORY_LIMIT);
    expect(next[next.length - 1]).toBe('history');
    expect(next.slice(0, -1)).toEqual(full.slice(1));
  });

  it('pop mengambil entri terakhir dan menghapusnya', () => {
    expect(popTab(['dashboard', 'workspace'])).toEqual({ tab: 'workspace', history: ['dashboard'] });
  });

  it('pop dan peek pada riwayat kosong jatuh ke dashboard', () => {
    expect(popTab([])).toEqual({ tab: 'dashboard', history: [] });
    expect(peekTab([])).toBe('dashboard');
  });

  it('tidak mengubah input', () => {
    const h: HistoryTab[] = ['dashboard'];
    pushTab(h, 'workspace', 'profil');
    popTab(h);
    expect(h).toEqual(['dashboard']);
  });
});

describe('tabHistory: properti', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fc = require('fast-check');
  const tabArb = fc.constantFrom(...TABS);
  const opts = { numRuns: 100 };

  it('Property: setiap urutan perpindahan menjaga batas 10 dan tanpa duplikat berturut-turut', () => {
    fc.assert(
      fc.property(fc.array(tabArb, { maxLength: 60 }), (visits: HistoryTab[]) => {
        let h: HistoryTab[] = [];
        let cur: HistoryTab = 'dashboard';
        for (const to of visits) {
          h = pushTab(h, cur, to);
          cur = to;
          if (h.length > TAB_HISTORY_LIMIT) return false;
          for (let i = 1; i < h.length; i++) if (h[i] === h[i - 1]) return false;
        }
        return true;
      }),
      opts,
    );
  });

  it('Property: push ke tab yang sama tidak mengubah riwayat', () => {
    fc.assert(
      fc.property(fc.array(tabArb, { maxLength: 10 }), tabArb, (h: HistoryTab[], t: HistoryTab) => {
        expect(pushTab(h, t, t)).toEqual(h);
      }),
      opts,
    );
  });

  it('Property: pop menghapus tepat satu entri dan mengembalikan entri teratas', () => {
    fc.assert(
      fc.property(fc.array(tabArb, { minLength: 1, maxLength: 10 }), (h: HistoryTab[]) => {
        const r = popTab(h);
        expect(r.tab).toBe(h[h.length - 1]);
        expect(r.history).toEqual(h.slice(0, -1));
      }),
      opts,
    );
  });
});
