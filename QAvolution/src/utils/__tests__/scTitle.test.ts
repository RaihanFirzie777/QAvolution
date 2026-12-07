import fc from 'fast-check';
import { buildScPageTitle, isDuplicateScTitle, normalizeScTitle } from '../scTitle';

const DATE_PATTERN = /\d{2}[/-]\d{2}/;
const TIME_PATTERN = /\d{1,2}:\d{2}/;

// Karakter yang memungkinkan pola tanggal, jam, spasi berganda, dan tab muncul di judul.
const titleChar = fc.constantFrom('a', 'Z', 'k', ' ', '  ', '\t', '1', '2', '3', '-', '/', ':', '.', 'x');
const titleArb = fc.array(titleChar, { maxLength: 40 }).map((cs) => cs.join(''));

const wordArb = fc.stringMatching(/^[A-Za-z0-9]{1,8}$/);
const gapArb = fc.stringMatching(/^ {1,3}$/);

describe('buildScPageTitle', () => {
  it('prefixes the project title with "SC - "', () => {
    expect(buildScPageTitle('Transfer BRImo')).toBe('SC - Transfer BRImo');
  });

  it('trims edges and collapses repeated spaces', () => {
    expect(buildScPageTitle('   Transfer    BRImo  ')).toBe('SC - Transfer BRImo');
    expect(buildScPageTitle('\tLogin\t\tQita\n')).toBe('SC - Login Qita');
  });

  it('does not add a date or time', () => {
    const title = buildScPageTitle('Sprint Mei');
    expect(title).not.toMatch(DATE_PATTERN);
    expect(title).not.toMatch(TIME_PATTERN);
  });

  it('property: never adds a date or time pattern that the project title did not contain', () => {
    // Feature: phase9-workspace-defect-tracker, Property 24: Judul SC
    // **Validates: Requirements 15.1, 15.11**
    fc.assert(
      fc.property(titleArb, (projectTitle) => {
        const out = buildScPageTitle(projectTitle);
        expect(out.startsWith('SC - ')).toBe(true);
        if (!DATE_PATTERN.test(projectTitle) && !TIME_PATTERN.test(projectTitle)) {
          expect(out).not.toMatch(DATE_PATTERN);
          expect(out).not.toMatch(TIME_PATTERN);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('property: is idempotent for repeated spaces at the edges', () => {
    // Feature: phase9-workspace-defect-tracker, Property 24: Judul SC
    // **Validates: Requirements 15.1, 15.11**
    fc.assert(
      fc.property(titleArb, fc.nat({ max: 5 }), fc.nat({ max: 5 }), (projectTitle, left, right) => {
        const padded = ' '.repeat(left) + projectTitle + ' '.repeat(right);
        expect(buildScPageTitle(padded)).toBe(buildScPageTitle(projectTitle));
      }),
      { numRuns: 100 },
    );
  });
});

describe('normalizeScTitle and isDuplicateScTitle', () => {
  it('treats a different letter case as the same title', () => {
    expect(isDuplicateScTitle('SC - Transfer BRImo', ['sc - transfer brimo'])).toBe(true);
  });

  it('treats repeated spaces as one space', () => {
    expect(isDuplicateScTitle('SC -  Transfer   BRImo ', ['SC - Transfer BRImo'])).toBe(true);
    expect(normalizeScTitle('  A   B  ')).toBe('a b');
  });

  it('returns false for a different title and for an empty list', () => {
    expect(isDuplicateScTitle('SC - Transfer', ['SC - Transfer 2'])).toBe(false);
    expect(isDuplicateScTitle('SC - Transfer', [])).toBe(false);
  });

  it('property: an empty list never reports a duplicate', () => {
    // Feature: phase9-workspace-defect-tracker, Property 25: Duplikat
    // **Validates: Requirements 15.2, 15.4, 15.11**
    fc.assert(
      fc.property(titleArb, (candidate) => {
        expect(isDuplicateScTitle(candidate, [])).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('property: case and repeated spaces do not change the result', () => {
    // Feature: phase9-workspace-defect-tracker, Property 25: Duplikat
    // **Validates: Requirements 15.2, 15.4, 15.11**
    fc.assert(
      fc.property(
        fc.array(wordArb, { minLength: 1, maxLength: 5 }),
        fc.array(gapArb, { minLength: 4, maxLength: 4 }),
        fc.array(fc.boolean(), { minLength: 60, maxLength: 60 }),
        (words, gaps, upperFlags) => {
          const base = words.join(' ');
          const spaced = words.reduce((acc, w, i) => (i === 0 ? w : `${acc}${gaps[i - 1]}${w}`), '');
          const variant = `  ${spaced.split('').map((c, i) => (upperFlags[i] ? c.toUpperCase() : c.toLowerCase())).join('')}  `;
          expect(isDuplicateScTitle(variant, [base])).toBe(true);
          expect(normalizeScTitle(variant)).toBe(normalizeScTitle(base));
        },
      ),
      { numRuns: 100 },
    );
  });

  it('property: true exactly when a normalized entry matches', () => {
    // Feature: phase9-workspace-defect-tracker, Property 25: Duplikat
    // **Validates: Requirements 15.2, 15.4, 15.11**
    fc.assert(
      fc.property(fc.array(titleArb, { maxLength: 6 }), titleArb, (list, candidate) => {
        const expected = list.some((t) => normalizeScTitle(t) === normalizeScTitle(candidate));
        expect(isDuplicateScTitle(candidate, list)).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });
});
