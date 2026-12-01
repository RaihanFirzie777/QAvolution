import fc from 'fast-check';
import { createConfluenceClient, type FetchLike } from '../confluence';
import {
  createConfluenceCredentials,
  credentialKey,
  type MetaStoreLike,
  type SecureStoreLike,
} from '../../utils/confluenceCredentials';
import { patMetaKey } from '../../utils/patLock';
import { validateAndStorePat, type PatValidatorDeps } from '../patValidator';

// Feature: phase5-pat-lock, Property 5: Validator rejects an invalid PAT and never locks it
// **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 3.2, 3.6**

const BASE = 'https://confluence.bri.co.id';
const OLD_PAT = 'old-pat-9Zk4xQ';
const OLD_META = JSON.stringify({ lockedAt: 1, lastVerifiedAt: 1, expired: false });
const NOW = 1_700_000_000_000;

const REJECTED = 'PAT tidak valid atau ditolak Confluence';
const UNREACHABLE = 'Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda.';

type Reply = {
  status?: number;
  contentType?: string;
  body?: string;
  location?: string;
  throws?: 'network' | 'timeout';
};

// Semua respons yang bukan 200 JSON pengguna non-anonim.
const invalidReply: fc.Arbitrary<Reply> = fc.oneof(
  fc.constantFrom(401, 403).map((status) => ({
    status,
    contentType: 'application/json',
    body: '{"message":"denied"}',
  })),
  fc.constantFrom(301, 302, 303, 307).map((status) => ({
    status,
    location: 'https://sso.bri.co.id/login',
  })),
  fc.constantFrom(
    '<html><body>Login</body></html>',
    '',
    '<!doctype html>',
  ).map((body) => ({ status: 200, contentType: 'text/html; charset=utf-8', body })),
  fc.constantFrom(
    '{"type":"anonymous"}',
    '{"type":"anonymous","displayName":"Anonymous"}',
  ).map((body) => ({ status: 200, contentType: 'application/json', body })),
  fc.constantFrom('not json', '[]', 'null', '"text"', '{}', '{"displayName":""}').map(
    (body) => ({ status: 200, contentType: 'application/json', body }),
  ),
  fc.constantFrom<Reply>({ throws: 'network' }, { throws: 'timeout' }),
);

const newToken = fc
  .stringMatching(/^[A-Za-z0-9]{12,40}$/)
  .filter((t) => t !== OLD_PAT);

const personalNumber = fc.stringMatching(/^[A-Za-z0-9._-]{1,16}$/);

function buildFetch(reply: Reply): FetchLike {
  return (_url, init) => {
    if (reply.throws === 'network') {
      return Promise.reject(new TypeError('Network request failed'));
    }
    if (reply.throws === 'timeout') {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
        );
      });
    }
    const headers: Record<string, string> = {};
    if (reply.contentType) headers['content-type'] = reply.contentType;
    if (reply.location) headers['location'] = reply.location;
    return Promise.resolve({
      status: reply.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
      text: async () => reply.body ?? '',
    } as unknown as Response);
  };
}

function memoryStores() {
  const secureData = new Map<string, string>();
  const metaData = new Map<string, string>();
  const secure: SecureStoreLike = {
    async getItemAsync(key) {
      return secureData.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      secureData.set(key, value);
    },
    async deleteItemAsync(key) {
      secureData.delete(key);
    },
  };
  const meta: MetaStoreLike = {
    async getItem(key) {
      return metaData.get(key) ?? null;
    },
    async setItem(key, value) {
      metaData.set(key, value);
    },
    async removeItem(key) {
      metaData.delete(key);
    },
  };
  return { secureData, metaData, secure, meta };
}

describe('Property 5: Validator rejects an invalid PAT and never locks it', () => {
  it('for any non-valid Confluence response, nothing is saved or locked and the old PAT is unchanged', async () => {
    await fc.assert(
      fc.asyncProperty(invalidReply, newToken, personalNumber, async (reply, token, pn) => {
        const stores = memoryStores();
        const key = credentialKey(pn)!;
        const metaKey = patMetaKey(pn)!;
        stores.secureData.set(key, JSON.stringify({ token: OLD_PAT }));
        stores.metaData.set(metaKey, OLD_META);

        const real = createConfluenceCredentials(stores.secure, stores.meta);
        let saveCalls = 0;
        let lockCalls = 0;
        const credentials = {
          ...real,
          save: (pnArg: string, cred: { token: string }) => {
            saveCalls += 1;
            return real.save(pnArg, cred);
          },
          markLocked: (pnArg: string, now: number) => {
            lockCalls += 1;
            return real.markLocked(pnArg, now);
          },
        };
        const client = createConfluenceClient(
          { allowedHostSuffixes: ['.bri.co.id'] },
          buildFetch(reply),
          { requestMs: 5, videoUploadMs: 5 },
        );
        const deps: PatValidatorDeps = { client, credentials, now: () => NOW };

        const result = await validateAndStorePat(deps, pn, BASE, token);

        if (result.ok) return false;
        const expectedMessage = reply.throws ? UNREACHABLE : REJECTED;
        return (
          result.message === expectedMessage &&
          !result.message.includes(token) &&
          saveCalls === 0 &&
          lockCalls === 0 &&
          stores.secureData.get(key) === JSON.stringify({ token: OLD_PAT }) &&
          stores.metaData.get(metaKey) === OLD_META
        );
      }),
      { numRuns: 100 },
    );
  });
});
