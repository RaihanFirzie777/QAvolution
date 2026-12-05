import fc from 'fast-check';
import { extractDisplayName } from '../profile';

// Feature: phase3-workspace-navigation, Property 20: Name extraction follows the attribute preference order
// **Validates: Requirements 10.9**

type AttrValue = string | string[] | undefined;
type NameRecord = Partial<Record<'cn' | 'displayName' | 'givenName' | 'sn', AttrValue>>;

/** Model: first element of an array (or the string itself), trimmed; '' when absent. */
function modelAttr(v: AttrValue): string {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === 'string' ? x.trim() : '';
}

/** Model of the preference order: cn, displayName, then the non-empty parts of givenName + sn. */
function modelName(r: NameRecord): string | null {
  const cn = modelAttr(r.cn);
  if (cn) return cn;
  const dn = modelAttr(r.displayName);
  if (dn) return dn;
  const full = [modelAttr(r.givenName), modelAttr(r.sn)].filter((s) => s !== '').join(' ');
  return full !== '' ? full : null;
}

// Strings biased toward empty / whitespace-only / padded values so every branch is hit.
const nameString = fc.oneof(
  fc.constantFrom('', ' ', '  \t'),
  fc.string({ maxLength: 12 }),
  fc
    .tuple(fc.constantFrom('', ' ', '  '), fc.string({ minLength: 1, maxLength: 10 }), fc.constantFrom('', ' '))
    .map(([a, b, c]) => a + b + c),
);

const attrValue: fc.Arbitrary<AttrValue> = fc.oneof(
  fc.constant(undefined),
  nameString,
  fc.array(nameString, { maxLength: 3 }),
);

const recordArb: fc.Arbitrary<NameRecord> = fc.record(
  { cn: attrValue, displayName: attrValue, givenName: attrValue, sn: attrValue },
  { requiredKeys: [] },
);

describe('Property 20: extractDisplayName preference order', () => {
  it('returns the first non-empty of cn, displayName, givenName + sn, or null', () => {
    fc.assert(
      fc.property(recordArb, (record) => {
        expect(extractDisplayName(record)).toBe(modelName(record));
      }),
      { numRuns: 200 },
    );
  });

  it('returns null for non-object records', () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.constant(null), fc.constant(undefined), fc.string(), fc.integer(), fc.boolean(), fc.array(fc.string())),
        (record) => {
          expect(extractDisplayName(record)).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });
});
