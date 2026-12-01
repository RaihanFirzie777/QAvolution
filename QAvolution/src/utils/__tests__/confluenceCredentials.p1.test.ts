import * as fc from 'fast-check';
import {
  createConfluenceCredentials,
  type MetaStoreLike,
  type SecureStoreLike,
} from '../confluenceCredentials';
import { CONFLUENCE_ATTEMPTS_PREFIX, CONFLUENCE_META_PREFIX } from '../patLock';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// The fakes embed the token in the error they throw, so a module that surfaced
// a thrown error would leak it. Writes to the secure fake fail only when flagged.
function makeSecure(leakHint: string) {
  const data = new Map<string, string>();
  const state = { failWrites: false };
  const store: SecureStoreLike = {
    async getItemAsync(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItemAsync(key, value) {
      if (state.failWrites) throw new Error(`secure write rejected: ${leakHint}`);
      data.set(key, value);
    },
    async deleteItemAsync(key) {
      data.delete(key);
    },
  };
  return { store, data, state };
}

function makeMeta(leakHint: string) {
  const data = new Map<string, string>();
  const state = { failWrites: false };
  const store: MetaStoreLike = {
    async getItem(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItem(key, value) {
      if (state.failWrites) throw new Error(`meta write rejected: ${leakHint}`);
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
  return { store, data, state };
}

const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

// True when the secret appears in a string, an Error message or stack, or any nested value.
function mentions(value: unknown, secret: string): boolean {
  if (typeof value === 'string') return value.includes(secret);
  if (value instanceof Error) {
    return value.message.includes(secret) || (value.stack ?? '').includes(secret);
  }
  if (Array.isArray(value)) return value.some((v) => mentions(v, secret));
  if (value !== null && typeof value === 'object') {
    return Object.values(value).some((v) => mentions(v, secret));
  }
  return false;
}

const validPn = fc.stringMatching(/^[A-Za-z0-9._-]{1,20}$/);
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
const pnArb = fc.oneof(validPn, invalidPn);
// At least 16 characters after trimming. Metadata holds only fixed key names, literals and
// numbers, so a token this long cannot occur in it by accident. Save trims, so the trimmed
// value is the token that must stay out of the outputs.
const tokenArb = fc
  .string({ minLength: 16, maxLength: 48 })
  .map((s) => s.trim())
  .filter((s) => s.length >= 16);

const OP_KINDS = [
  'save',
  'saveFailing',
  'lock',
  'lockFailing',
  'verify',
  'expire',
  'clear',
  'load',
  'loadMeta',
] as const;

const opArb = fc.record({
  kind: fc.constantFrom(...OP_KINDS),
  pn: pnArb,
  now: fc.integer({ min: 0, max: 2_000_000_000_000 }),
});

type Op = { kind: (typeof OP_KINDS)[number]; pn: string; now: number };

async function runSequence(token: string, ops: ReadonlyArray<Op>): Promise<void> {
  const sec = makeSecure(token);
  const meta = makeMeta(token);
  const creds = createConfluenceCredentials(sec.store, meta.store);
  const observed: unknown[] = [];
  const spies = CONSOLE_METHODS.map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
  try {
    for (const op of ops) {
      switch (op.kind) {
        case 'save':
          observed.push(await creds.save(op.pn, { token }));
          break;
        case 'saveFailing':
          sec.state.failWrites = true;
          try {
            observed.push(await creds.save(op.pn, { token }));
          } finally {
            sec.state.failWrites = false;
          }
          break;
        case 'lock':
          await creds.markLocked(op.pn, op.now);
          break;
        case 'lockFailing':
          meta.state.failWrites = true;
          try {
            await creds.markLocked(op.pn, op.now);
          } finally {
            meta.state.failWrites = false;
          }
          break;
        case 'verify':
          await creds.markVerified(op.pn, op.now);
          break;
        case 'expire':
          await creds.markExpired(op.pn);
          break;
        case 'clear':
          await creds.clear(op.pn);
          break;
        case 'load':
          observed.push(await creds.load(op.pn));
          break;
        case 'loadMeta':
          observed.push(await creds.loadMeta(op.pn));
          break;
      }
    }

    // Results and messages returned to callers.
    for (const value of observed) {
      expect(mentions(value, token)).toBe(false);
    }
    // Metadata store: values, and keys only under the metadata prefix (never attempts).
    for (const [key, value] of meta.data) {
      expect(key.startsWith(CONFLUENCE_META_PREFIX)).toBe(true);
      expect(key.startsWith(CONFLUENCE_ATTEMPTS_PREFIX)).toBe(false);
      expect(key.includes(token)).toBe(false);
      expect(value.includes(token)).toBe(false);
    }
    // Console output of every level.
    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(mentions(call, token)).toBe(false);
      }
    }
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
}

describe('confluenceCredentials Property 1', () => {
  // Feature: phase5-pat-lock, Property 1: PAT never leaks
  // **Validates: Requirements 2.2, 2.3, 9.5**
  it('the PAT never appears in metadata, results, messages or console output', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArb, fc.array(opArb, { minLength: 1, maxLength: 20 }), async (token, ops) => {
        await runSequence(token, ops);
      }),
      { numRuns: 100 },
    );
  });
});
