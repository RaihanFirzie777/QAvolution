// Phase 11 Part 3 task 27.1 (Requirement 19.2, 19.7): identitas pembuat SC Page.
import * as fc from 'fast-check';
import { isCreatorOf, matchesUser, normalizeIdentity, resolveCreator } from '../creatorIdentity';

const ACCENTS: Record<string, string> = { a: 'á', e: 'é', i: 'ï', o: 'ö', u: 'ü', n: 'ñ', c: 'ç' };
/** Variasi huruf besar, aksen, dan spasi dari sebuah nama ASCII. */
const variantOf = (name: string, seed: number[]) =>
  '  ' +
  name
    .split('')
    .map((ch, i) => {
      const k = seed[i % seed.length] ?? 0;
      let out = ACCENTS[ch] && k % 3 === 0 ? ACCENTS[ch] : ch;
      if (k % 2 === 0) out = out.toUpperCase();
      return ch === ' ' && k % 4 === 0 ? '   ' : out;
    })
    .join('') +
  ' ';

const asciiName = fc
  .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz '.split('')), { minLength: 1, maxLength: 20 })
  .map((a) => a.join(''))
  .filter((s) => s.trim() !== '');

describe('normalizeIdentity', () => {
  it('contoh: spasi, huruf, aksen, dan nol di depan PN numerik', () => {
    expect(normalizeIdentity('  Budi   SANTÓSO ')).toBe('budi santoso');
    expect(normalizeIdentity('José Ñúñez')).toBe('jose nunez');
    expect(normalizeIdentity('00012345')).toBe('12345');
    expect(normalizeIdentity('000')).toBe('0');
    expect(normalizeIdentity('00ab')).toBe('00ab');
    expect(normalizeIdentity(null)).toBe('');
  });

  it('properti: idempoten', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary' }), (s) => normalizeIdentity(normalizeIdentity(s)) === normalizeIdentity(s)));
    fc.assert(fc.property(fc.string(), (s) => normalizeIdentity(normalizeIdentity(s)) === normalizeIdentity(s)));
  });

  it('cadangan tanpa String.prototype.normalize tetap membuang aksen umum', () => {
    const orig = String.prototype.normalize;
    try {
      // @ts-expect-error simulasi runtime tanpa normalize
      String.prototype.normalize = undefined;
      expect(normalizeIdentity('José Ñúñez')).toBe('jose nunez');
    } finally {
      String.prototype.normalize = orig;
    }
  });
});

describe('matchesUser', () => {
  it('properti: tidak peka huruf besar kecil, aksen, dan spasi pada nama tampilan', () => {
    fc.assert(
      fc.property(asciiName, fc.array(fc.nat(11), { minLength: 1, maxLength: 8 }), (name, seed) =>
        matchesUser({ pn: '999', name }, { displayName: variantOf(name, seed) }),
      ),
    );
  });

  it('properti: PN cocok dengan pn, username, atau userKey tanpa peka huruf dan nol di depan', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 99999999 }), fc.nat(3), fc.constantFrom('pn', 'username', 'userKey'), (n, zeros, field) => {
        const pn = String(n);
        return matchesUser({ pn, name: null }, { [field]: ' ' + '0'.repeat(zeros) + pn + ' ' });
      }),
    );
    expect(matchesUser({ pn: 'AbC9', name: null }, { username: 'abc9' })).toBe(true);
  });

  it('properti: nama kosong (atau hanya spasi) tidak pernah cocok', () => {
    fc.assert(
      fc.property(fc.constantFrom('', ' ', '   ', '\t', null), fc.constantFrom('', ' ', '  ', null, undefined), (name, dn) =>
        !matchesUser({ pn: '', name }, { displayName: dn }),
      ),
    );
    expect(matchesUser({ pn: '', name: '' }, { pn: '', username: '', userKey: '', displayName: '' })).toBe(false);
  });

  it('PN atau nama yang berbeda tidak cocok', () => {
    expect(matchesUser({ pn: '123', name: 'Ani' }, { username: '124', displayName: 'Ana' })).toBe(false);
  });
});

describe('resolveCreator dan isCreatorOf', () => {
  const pnArb = fc.string({ unit: fc.constantFrom(...'0123456789'.split('')), minLength: 1, maxLength: 10 });
  const historyArb = fc.record({
    displayName: fc.option(asciiName, { nil: null }),
    username: fc.option(pnArb, { nil: null }),
    userKey: fc.option(pnArb, { nil: null }),
  });

  it('properti: qav.share selalu diprioritaskan di atas riwayat', () => {
    fc.assert(
      fc.property(pnArb, asciiName, fc.option(historyArb, { nil: null }), (pn, name, history) => {
        const r = resolveCreator({ shareCreator: { pn, name }, historyCreator: history });
        return r.source === 'share' && r.pn === pn && r.name === name.trim();
      }),
    );
  });

  it('riwayat dipakai bila qav.share tidak ada', () => {
    const r = resolveCreator({ shareCreator: null, historyCreator: { displayName: 'Budi', username: '0042', userKey: 'k' } });
    expect(r).toEqual({
      source: 'history',
      pn: '0042',
      name: 'Budi',
      candidate: { username: '0042', displayName: 'Budi', userKey: 'k' },
    });
    expect(isCreatorOf({ pn: '42', name: null }, r)).toBe(true);
    expect(isCreatorOf({ pn: '7', name: 'budi' }, r)).toBe(true);
    expect(isCreatorOf({ pn: '7', name: 'Citra' }, r)).toBe(false);
  });

  it('properti: unknown bila keduanya kosong, dan unknown tidak pernah cocok', () => {
    const empty = fc.constantFrom(null, { displayName: null, username: null, userKey: null }, { displayName: ' ', username: '', userKey: null });
    const emptyShare = fc.constantFrom(null, { pn: '', name: 'X' }, { pn: '  ', name: '' });
    fc.assert(
      fc.property(emptyShare, empty, pnArb, asciiName, (share, history, pn, name) => {
        const r = resolveCreator({ shareCreator: share, historyCreator: history });
        return r.source === 'unknown' && r.pn === null && r.name === null && !isCreatorOf({ pn, name }, r);
      }),
    );
  });

  it('share dengan PN kosong jatuh ke riwayat', () => {
    const r = resolveCreator({ shareCreator: { pn: ' ', name: 'X' }, historyCreator: { displayName: 'Y', username: null, userKey: null } });
    expect(r.source).toBe('history');
  });
});
