// Task 47.2: klausa pencarian tabel tiket. **Validates: Requirements 47.2, 47.3, 47.4, 47.5**
import * as fc from 'fast-check';
import { buildSearchClause, isTicketKeyTerm, normalizeSearchTerm, SEARCH_MAX_LENGTH } from '../defectSearch';

/** Membaca semua string berkutip dari klausa; null bila ada kutip yang tidak tertutup atau sisa di luar kutip tidak sah. */
function quoted(clause: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  let outside = '';
  while (i < clause.length) {
    const ch = clause[i];
    if (ch !== '"') {
      outside += ch;
      i += 1;
      continue;
    }
    let cur = '';
    i += 1;
    let closed = false;
    while (i < clause.length) {
      if (clause[i] === '\\') {
        cur += clause.slice(i, i + 2);
        i += 2;
      } else if (clause[i] === '"') {
        closed = true;
        i += 1;
        break;
      } else {
        cur += clause[i];
        i += 1;
      }
    }
    if (!closed) return null;
    out.push(cur);
    outside += '""';
  }
  // Di luar kutip hanya kerangka JQL yang kita susun sendiri.
  const skeleton = /^\((key = ""|summary ~ ""|assignee = ""|assignee in \(("",?)+\)| OR )+\)$/;
  return skeleton.test(outside) ? out : null;
}

describe('buildSearchClause', () => {
  it('empty or blank text adds no clause', () => {
    expect(buildSearchClause('')).toBe('');
    expect(buildSearchClause('   \t ')).toBe('');
    expect(buildSearchClause('  ', ['u1'])).toBe('');
  });

  it('ticket number becomes an upper-case key match', () => {
    expect(buildSearchClause('brimo25-1234')).toBe('(key = "BRIMO25-1234")');
    expect(isTicketKeyTerm('BRIMO25-1')).toBe(true);
    expect(isTicketKeyTerm('25-1')).toBe(false);
    expect(isTicketKeyTerm('login bug-1')).toBe(false);
  });

  it('other text becomes a summary match, escaped', () => {
    expect(buildSearchClause('login gagal')).toBe('(summary ~ "login gagal")');
    expect(buildSearchClause('say "hi" \\ ok')).toBe('(summary ~ "say \\"hi\\" \\\\ ok")');
  });

  it('digits-only text (PN) also matches the assignee', () => {
    expect(buildSearchClause('12345678')).toBe('(summary ~ "12345678" OR assignee = "12345678")');
  });

  it('adds assignee in (...) for resolved usernames, deduped and escaped', () => {
    expect(buildSearchClause('budi', ['u1', 'u2', 'u1', ' '])).toBe(
      '(summary ~ "budi" OR assignee in ("u1","u2"))',
    );
    expect(buildSearchClause('BRIMO25-9', ['a"b'])).toBe('(key = "BRIMO25-9" OR assignee in ("a\\"b"))');
    expect(buildSearchClause('budi', [])).toBe('(summary ~ "budi")');
  });

  it('trims and caps the term at 100 characters', () => {
    const long = 'a'.repeat(150);
    expect(normalizeSearchTerm(`  ${long}  `)).toHaveLength(SEARCH_MAX_LENGTH);
    expect(buildSearchClause(long)).toBe(`(summary ~ "${'a'.repeat(100)}")`);
    expect(normalizeSearchTerm(undefined)).toBe('');
  });
});

describe('buildSearchClause properties', () => {
  it('never leaves an unescaped quote, whatever the text and usernames', () => {
    fc.assert(
      fc.property(fc.string(), fc.array(fc.string(), { maxLength: 4 }), (term, users) => {
        const clause = buildSearchClause(term, users);
        if (clause === '') return true;
        return quoted(clause) !== null;
      }),
    );
  });

  it('blank text never adds a clause, even with usernames', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: fc.constantFrom(' ', '\t', '\n') }),
        fc.array(fc.string(), { maxLength: 3 }),
        (blank, users) => buildSearchClause(blank, users) === '',
      ),
    );
  });

  it('ticket keys are always upper-case', () => {
    const keyArb = fc
      .tuple(
        fc.string({
          unit: fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')),
          minLength: 1,
          maxLength: 6,
        }),
        fc.string({ unit: fc.constantFrom(...'0123456789'.split('')), maxLength: 3 }),
        fc.integer({ min: 0, max: 99999 }),
      )
      .map(([letters, digits, n]) => `${letters}${digits}-${n}`);
    fc.assert(
      fc.property(keyArb, (key) => {
        const m = /key = "([^"]*)"/.exec(buildSearchClause(key));
        return m !== null && m[1] === key.toUpperCase();
      }),
    );
  });
});
