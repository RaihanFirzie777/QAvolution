// Phase 12 (Requirement 33.5 sampai 33.9, 40.3): fetcher lampiran evidence Confluence dengan port tiruan.
import fc from 'fast-check';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../../constants/config';
import type { ConfluenceAuth } from '../../types/confluence';
import { isEvidenceFilename } from '../../utils/confluenceBody';
import { isAllowedHost } from '../../utils/confluenceFolderUrl';
import {
  attachmentDownloadUrl,
  createConfluenceAttachmentFetcher,
  type CacheDownloadPort,
} from '../confluenceAttachments';

type PortCall = Parameters<CacheDownloadPort>[0];

const PAT = 'conf-pat-Hk7Qw3Zt';
const BASE = 'https://confluence.bri.co.id';
const DIR = 'file:///data/cache/sc-preview/12345/';
const NAME = 'TC1_Android_1.png';

/** Port tiruan: mencatat setiap request dan menjawab dengan `respond`. */
function recordingPort(respond: (req: PortCall) => { status: number; uri: string | null } | Promise<never>) {
  const calls: PortCall[] = [];
  const port: CacheDownloadPort = async (req) => {
    calls.push(req);
    return respond(req);
  };
  return { calls, port };
}

function makeFetcher(over: Partial<Parameters<typeof createConfluenceAttachmentFetcher>[0]> = {}) {
  return createConfluenceAttachmentFetcher({
    base: BASE,
    pageId: '12345',
    auth: { kind: 'pat', token: PAT },
    allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
    dir: DIR,
    port: async () => ({ status: 200, uri: 'file:///x' }),
    removeDir: async () => undefined,
    ...over,
  });
}

// Generator
const evidenceNameArb = fc.stringMatching(/^TC\d{1,4}_[A-Za-z0-9]{1,10}_\d{1,3}(?:_[A-Za-z0-9]{1,6})?\.[A-Za-z0-9]{1,5}$/);
const patArb = fc.stringMatching(/^[A-Za-z0-9._~+-]{8,40}$/);
const pageIdArb = fc.stringMatching(/^[1-9]\d{0,11}$/);
const allowedBaseArb = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/),
    fc.constantFrom('', '/confluence', '/wiki'),
    fc.constantFrom('', '/', '//'),
  )
  .map(([label, ctx, tail]) => `https://${label}.bri.co.id${ctx}${tail}`);
const statusArb = fc.oneof(fc.constant(200), fc.integer({ min: 100, max: 599 }));

describe('attachmentDownloadUrl', () => {
  it('builds the v2 download URL and drops trailing slashes from base', () => {
    expect(attachmentDownloadUrl('https://confluence.bri.co.id//', '987', 'TC2_iOS_3.jpg')).toBe(
      'https://confluence.bri.co.id/download/attachments/987/TC2_iOS_3.jpg?api=v2',
    );
  });
});

describe('createConfluenceAttachmentFetcher properties', () => {
  // Feature: phase12-sc-preview-pdf, Property 6: URL dan target unduhan lampiran
  // **Validates: Requirements 33.5, 33.6, 33.9**
  it('calls the port once with the attachment URL, Bearer header and a target inside the folder', async () => {
    await fc.assert(
      fc.asyncProperty(
        allowedBaseArb,
        pageIdArb,
        evidenceNameArb,
        patArb,
        fc.boolean(),
        statusArb,
        async (base, pageId, name, pat, slashDir, status) => {
          const folder = `file:///data/cache/sc-preview/${pageId}/`;
          const { calls, port } = recordingPort((req) => ({
            status,
            uri: status === 200 ? req.target : null,
          }));
          const fetcher = makeFetcher({
            base,
            pageId,
            auth: { kind: 'pat', token: pat },
            dir: slashDir ? folder : folder.slice(0, -1),
            port,
          });
          const result = await fetcher.fetch(name);

          expect(calls).toHaveLength(1);
          const { url, target, headers } = calls[0];
          const cleanBase = base.replace(/\/+$/, '');
          expect(url).toBe(`${cleanBase}/download/attachments/${pageId}/${encodeURIComponent(name)}?api=v2`);
          const lastSegment = url.slice(0, url.indexOf('?')).split('/').pop() ?? '';
          expect(decodeURIComponent(lastSegment)).toBe(name);
          expect(headers).toEqual({ Authorization: `Bearer ${pat}` });
          expect(target.startsWith(folder)).toBe(true);
          expect(target.slice(folder.length)).toBe(name);

          if (status === 200) {
            expect(result).toEqual({ ok: true, uri: target });
          } else {
            expect(result).toEqual({ ok: false, kind: 'http', status });
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase12-sc-preview-pdf, Property 7: Nama berkas tidak valid ditolak tanpa request
  // **Validates: Requirements 33.7**
  it('rejects names that fail isEvidenceFilename without calling the port', async () => {
    const badChar = fc.constantFrom('/', '\\', '..', '%', ' ', '%2F', '\n');
    const invalidNameArb = fc
      .oneof(
        fc.string(),
        fc.constant(''),
        fc
          .tuple(evidenceNameArb, badChar, fc.nat())
          .map(([name, bad, at]) => {
            const i = at % (name.length + 1);
            return `${name.slice(0, i)}${bad}${name.slice(i)}`;
          }),
        evidenceNameArb.map((name) => `../${name}`),
      )
      .filter((name) => !isEvidenceFilename(name));

    await fc.assert(
      fc.asyncProperty(invalidNameArb, async (name) => {
        const { calls, port } = recordingPort(() => ({ status: 200, uri: 'file:///x' }));
        const result = await makeFetcher({ port }).fetch(name);
        expect(result).toEqual({ ok: false, kind: 'bad_name' });
        expect(calls).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase12-sc-preview-pdf, Property 8: PAT hanya dikirim ke host yang diizinkan
  // **Validates: Requirements 33.8, 40.3**
  it('only calls the port for allowed hosts and never sends Authorization elsewhere', async () => {
    const hostArb = fc.oneof(
      fc.domain(),
      fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/).map((l) => `${l}.bri.co.id`),
      fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/).map((l) => `bri.co.id.${l}.com`),
      fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/).map((l) => `${l}bri.co.id`),
      fc.constantFrom('bri.co.id', 'BRI.CO.ID', 'localhost', '127.0.0.1', 'bri.co.id.evil.com'),
    );
    const baseArb = fc
      .tuple(hostArb, fc.constantFrom('https://', 'http://', 'ftp://', 'https://user@'))
      .map(([host, scheme]) => ({ host, base: `${scheme}${host}` }));

    await fc.assert(
      fc.asyncProperty(baseArb, evidenceNameArb, patArb, async ({ host, base }, name, pat) => {
        const { calls, port } = recordingPort(() => ({ status: 200, uri: 'file:///x' }));
        const result = await makeFetcher({ base, auth: { kind: 'pat', token: pat }, port }).fetch(name);
        const allowed = base.startsWith('https://') && !base.includes('@') &&
          isAllowedHost(host.toLowerCase(), CONFLUENCE_ALLOWED_HOST_SUFFIXES);

        if (allowed) {
          expect(calls).toHaveLength(1);
          expect(calls[0].headers).toEqual({ Authorization: `Bearer ${pat}` });
        } else {
          expect(result).toEqual({ ok: false, kind: 'host_not_allowed' });
          expect(calls).toHaveLength(0);
          expect(calls.some((c) => 'Authorization' in c.headers)).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('createConfluenceAttachmentFetcher examples', () => {
  it('caches the result per name, including in-flight requests and failures', async () => {
    const { calls, port } = recordingPort((req) =>
      req.target.endsWith(NAME) ? { status: 200, uri: req.target } : { status: 404, uri: null },
    );
    const fetcher = makeFetcher({ port });

    const [a, b] = await Promise.all([fetcher.fetch(NAME), fetcher.fetch(NAME)]);
    expect(a).toEqual({ ok: true, uri: `${DIR}${NAME}` });
    expect(b).toBe(a);
    expect(calls).toHaveLength(1);

    const other = 'TC2_Android_1.png';
    expect(await fetcher.fetch(other)).toEqual({ ok: false, kind: 'http', status: 404 });
    expect(await fetcher.fetch(other)).toEqual({ ok: false, kind: 'http', status: 404 });
    expect(calls).toHaveLength(2);
  });

  it('maps an empty uri on status 200 to http', async () => {
    const fetcher = makeFetcher({ port: async () => ({ status: 200, uri: '' }) });
    expect(await fetcher.fetch(NAME)).toEqual({ ok: false, kind: 'http', status: 200 });
  });

  it('maps a thrown port error to network without leaking the PAT', async () => {
    const fetcher = makeFetcher({
      port: async () => {
        throw new Error(`socket closed ${PAT}`);
      },
    });
    const result = await fetcher.fetch(NAME);
    expect(result).toEqual({ ok: false, kind: 'network' });
    expect(JSON.stringify(result)).not.toContain(PAT);
  });

  it('sends the SSO cookie instead of Authorization for sso auth', async () => {
    const { calls, port } = recordingPort(() => ({ status: 200, uri: 'file:///x' }));
    const auth: ConfluenceAuth = { kind: 'sso', tokenId: 'sso-token-1' };
    await makeFetcher({ auth, port }).fetch(NAME);
    expect(calls[0].headers).toEqual({ Cookie: 'iPlanetDirectoryPro=sso-token-1' });
  });

  it('cleanup removes the folder, clears the cache and swallows removeDir errors', async () => {
    const removed: string[] = [];
    const { calls, port } = recordingPort((req) => ({ status: 200, uri: req.target }));
    const fetcher = makeFetcher({
      port,
      removeDir: async (dir) => {
        removed.push(dir);
      },
    });
    await fetcher.fetch(NAME);
    await fetcher.cleanup();
    expect(removed).toEqual([DIR]);

    await fetcher.fetch(NAME);
    expect(calls).toHaveLength(2);

    const failing = makeFetcher({
      removeDir: async () => {
        throw new Error('io');
      },
    });
    await expect(failing.cleanup()).resolves.toBeUndefined();
  });
});
