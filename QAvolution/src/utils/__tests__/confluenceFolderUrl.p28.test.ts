import fc from 'fast-check';
import { parseConfluenceFolderUrl } from '../confluenceFolderUrl';

const label = fc.stringMatching(/^[a-z0-9]{1,8}$/);
const isAllowlisted = (h: string) => h === 'bri.co.id' || h.endsWith('.bri.co.id');

const genericHost = fc
  .tuple(fc.array(label, { minLength: 1, maxLength: 3 }), fc.constantFrom('com', 'net', 'org', 'id', 'co.id', 'io'))
  .map(([labels, tld]) => `${labels.join('.')}.${tld}`)
  .filter((h) => !isAllowlisted(h));

const ipv4 = fc.tuple(...[0, 1, 2, 3].map(() => fc.integer({ min: 0, max: 255 }))).map((p) => p.join('.'));
const ipv6 = fc.constantFrom('[::1]', '[2001:db8::1]', '[fe80::1]');

const badHost = fc.oneof(
  genericHost,
  label.map((l) => `${l}bri.co.id`.replace(/^$/, 'evilbri.co.id')).filter((h) => !isAllowlisted(h)),
  fc.constantFrom('bri.co.id.evil.com', 'evilbri.co.id', 'xbri.co.id', 'bri.co.id.evil.co.id'),
  label.map((l) => `${l}.bri.co.id.evil.com`),
  ipv4,
  ipv6,
);

const pathArb = fc.constantFrom(
  '/pages/viewpage.action?pageId=123',
  '/spaces/MOA/pages/123/Judul',
  '/wiki/spaces/MOA/pages/123',
  '/display/MOA/Judul',
);

describe('Property 28: Allowlist safety (parser half)', () => {
  it('never returns ok for a non-allowlisted host', () => {
    // Feature: phase4-scenario-testing, Property 28: Allowlist safety
    // **Validates: Requirements 13.1, 13.8, 13.9, 13.14**
    fc.assert(
      fc.property(badHost, fc.option(fc.integer({ min: 1, max: 65535 }), { nil: undefined }), pathArb, (host, port, path) => {
        const authority = port === undefined ? host : `${host}:${port}`;
        expect(parseConfluenceFolderUrl(`https://${authority}${path}`).ok).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it('rejects http:// even for an allowlisted host', () => {
    // Feature: phase4-scenario-testing, Property 28: Allowlist safety
    fc.assert(
      fc.property(label, pathArb, (l, path) => {
        expect(parseConfluenceFolderUrl(`http://${l}.bri.co.id${path}`).ok).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects user:pass@ forms, whatever the host', () => {
    // Feature: phase4-scenario-testing, Property 28: Allowlist safety
    fc.assert(
      fc.property(label, label, fc.oneof(badHost, label.map((l) => `${l}.bri.co.id`)), pathArb, (u, p, host, path) => {
        expect(parseConfluenceFolderUrl(`https://${u}:${p}@${host}${path}`).ok).toBe(false);
        expect(parseConfluenceFolderUrl(`https://confluence.bri.co.id@${host}${path}`).ok).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
