import * as fc from 'fast-check';
import {
  CONFLUENCE_KEY_PREFIX,
  createConfluenceCredentials,
  type SecureStoreLike,
} from '../confluenceCredentials';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

function makeFakeStore() {
  const data = new Map<string, string>();
  const calls: string[] = [];
  const writtenKeys = new Set<string>();
  const store: SecureStoreLike = {
    async getItemAsync(key) {
      calls.push(`get:${key}`);
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItemAsync(key, value) {
      calls.push(`set:${key}`);
      writtenKeys.add(key);
      data.set(key, value);
    },
    async deleteItemAsync(key) {
      calls.push(`delete:${key}`);
      data.delete(key);
    },
  };
  return { store, data, calls, writtenKeys };
}

const validPn = fc.stringMatching(/^[A-Za-z0-9._-]{1,20}$/);
const nonBlankToken = fc
  .string({ minLength: 1, maxLength: 60 })
  .filter((s) => s.trim() !== '');
// Contains at least one char outside [A-Za-z0-9._-], or is empty.
const invalidPn = fc.oneof(
  fc.constant(''),
  fc
    .tuple(
      fc.stringMatching(/^[A-Za-z0-9._-]{0,5}$/),
      fc.string({ minLength: 1, maxLength: 1 }).filter((c) => !/^[A-Za-z0-9._-]$/.test(c)),
      fc.stringMatching(/^[A-Za-z0-9._-]{0,5}$/),
    )
    .map(([a, b, c]) => a + b + c),
);

describe('confluenceCredentials Property 19', () => {
  // Feature: phase4-scenario-testing, Property 19: Credential round-trip and isolation per Personal Number
  // **Validates: Requirements 8.9, 8.10, 8.15, 8.16, 8.19**
  it('round-trips and isolates tokens per Personal Number', async () => {
    await fc.assert(
      fc.asyncProperty(validPn, validPn, nonBlankToken, nonBlankToken, async (p1, p2, t1, t2) => {
        fc.pre(p1 !== p2);
        const { store, writtenKeys } = makeFakeStore();
        const creds = createConfluenceCredentials(store);
        expect(await creds.save(p1, { token: t1 })).toEqual({ ok: true });
        expect(await creds.save(p2, { token: t2 })).toEqual({ ok: true });
        expect(await creds.load(p1)).toEqual({ token: t1.trim() });
        expect(await creds.load(p2)).toEqual({ token: t2.trim() });
        expect([...writtenKeys].sort()).toEqual(
          [CONFLUENCE_KEY_PREFIX + p1, CONFLUENCE_KEY_PREFIX + p2].sort(),
        );
        await creds.clear(p1);
        expect(await creds.load(p1)).toBeNull();
        expect(await creds.load(p2)).toEqual({ token: t2.trim() });
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase4-scenario-testing, Property 19: Credential round-trip and isolation per Personal Number
  // **Validates: Requirements 8.9, 8.10, 8.15, 8.16, 8.19**
  it('rejects an invalid Personal Number without touching the store', async () => {
    await fc.assert(
      fc.asyncProperty(invalidPn, nonBlankToken, async (pn, token) => {
        const { store, calls } = makeFakeStore();
        const creds = createConfluenceCredentials(store);
        const result = await creds.save(pn, { token });
        expect(result.ok).toBe(false);
        expect(await creds.load(pn)).toBeNull();
        await creds.clear(pn);
        expect(calls).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
