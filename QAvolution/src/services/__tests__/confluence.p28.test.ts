import fc from 'fast-check';
import { createConfluenceClient, type FetchLike, type UploadLike } from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const SUFFIXES = ['.bri.co.id'] as const;
const isAllowlisted = (h: string) => h === 'bri.co.id' || h.endsWith('.bri.co.id');

const label = fc.stringMatching(/^[a-z0-9]{1,8}$/);

const genericHost = fc
  .tuple(fc.array(label, { minLength: 1, maxLength: 3 }), fc.constantFrom('com', 'net', 'org', 'id', 'co.id', 'io'))
  .map(([labels, tld]) => `${labels.join('.')}.${tld}`)
  .filter((h) => !isAllowlisted(h));
const ipv4 = fc.tuple(...[0, 1, 2, 3].map(() => fc.integer({ min: 0, max: 255 }))).map((p) => p.join('.'));
const ipv6 = fc.constantFrom('[::1]', '[2001:db8::1]', '[fe80::1]');

const badHost = fc.oneof(
  genericHost,
  fc.constantFrom('bri.co.id.evil.com', 'evilbri.co.id', 'xbri.co.id', 'bri.co.id.evil.co.id'),
  label.map((l) => `${l}.bri.co.id.evil.com`),
  label.map((l) => `${l}bri.co.id`).filter((h) => !isAllowlisted(h)),
  ipv4,
  ipv6,
);

const badBase = fc.oneof(
  fc.tuple(badHost, fc.constantFrom('', '/confluence', '/wiki', '/'), fc.constantFrom('', ':8443')).map(([h, p, port]) => `https://${h}${port}${p}`),
  // http:// even with an allowlisted host
  fc.tuple(label, fc.constantFrom('', '/confluence')).map(([l, p]) => `http://${l}.bri.co.id${p}`),
  // credentials in the authority
  fc.tuple(label, label).map(([u, p]) => `https://${u}:${p}@confluence.bri.co.id`),
);

const authArb: fc.Arbitrary<ConfluenceAuth> = fc.oneof(
  fc.stringMatching(/^[A-Za-z0-9]{1,20}$/).map((tokenId): ConfluenceAuth => ({ kind: 'sso', tokenId })),
  fc.stringMatching(/^[A-Za-z0-9]{1,20}$/).map((token): ConfluenceAuth => ({ kind: 'pat', token })),
);

// Feature: phase4-scenario-testing, Property 28: Allowlist safety (client half): non-allowlisted baseUrl yields host_not_allowed and fetch is never called
// **Validates: Requirements 13.1, 13.10, 13.14**
describe('Property 28 (client half): allowlist safety', () => {
  it('every client method returns host_not_allowed and never calls fetch', async () => {
    await fc.assert(
      fc.asyncProperty(badBase, authArb, label, async (base, auth, text) => {
        let calls = 0;
        const fetchImpl: FetchLike = async () => {
          calls += 1;
          throw new Error('fetch must not be called');
        };
        const uploadImpl: UploadLike = async () => {
          calls += 1;
          throw new Error('upload must not be called');
        };
        const client = createConfluenceClient({ allowedHostSuffixes: SUFFIXES }, fetchImpl, undefined, uploadImpl);
        const results = [
          await client.testConnection(base, auth),
          await client.getPage(base, auth, '123'),
          await client.findPageByTitle(base, auth, text, text),
          await client.createPage(base, auth, { spaceKey: text, parentPageId: '1', title: text, storageBody: '' }),
          await client.uploadAttachment(base, auth, '1', { uri: 'u', filename: 'a.png', contentType: 'image/png', kind: 'image' }),
        ];
        for (const r of results) {
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error).toEqual({ kind: 'host_not_allowed' });
        }
        expect(calls).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});
