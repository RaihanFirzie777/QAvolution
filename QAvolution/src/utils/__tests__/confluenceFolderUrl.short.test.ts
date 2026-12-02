import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../confluenceFolderUrl';

const BASE = 'https://confluence.bri.co.id';

describe('parseConfluenceFolderUrl short (Share) links', () => {
  it('accepts a valid short link', () => {
    expect(parseConfluenceFolderUrl(`${BASE}/x/vxX3iw`)).toEqual({
      ok: true,
      link: { kind: 'short', baseUrl: BASE, token: 'vxX3iw' },
    });
  });

  it('ignores trailing slash, query and fragment, and keeps a context path', () => {
    const r = parseConfluenceFolderUrl(`${BASE}/wiki/x/vxX3iw/?a=1#frag`);
    expect(r).toEqual({ ok: true, link: { kind: 'short', baseUrl: `${BASE}/wiki`, token: 'vxX3iw' } });
  });

  it('accepts token lengths 4 and 16 only', () => {
    expect(parseConfluenceFolderUrl(`${BASE}/x/abcd`).ok).toBe(true);
    expect(parseConfluenceFolderUrl(`${BASE}/x/${'a'.repeat(16)}`).ok).toBe(true);
    for (const t of ['abc', 'a'.repeat(17)]) {
      const r = parseConfluenceFolderUrl(`${BASE}/x/${t}`);
      expect(r).toEqual({ ok: false, message: FOLDER_URL_MESSAGES.unrecognized });
    }
  });

  it('rejects tokens with invalid characters or extra segments', () => {
    for (const p of ['/x/ab-cd', '/x/ab_cd', '/x/ab%20cd', '/x/abcd/extra', '/x/']) {
      expect(parseConfluenceFolderUrl(BASE + p)).toEqual({
        ok: false,
        message: FOLDER_URL_MESSAGES.unrecognized,
      });
    }
  });

  it('keeps host, scheme, credential and IP rules', () => {
    expect(parseConfluenceFolderUrl('https://evil.example.com/x/vxX3iw')).toEqual({
      ok: false,
      message: FOLDER_URL_MESSAGES.hostNotAllowed,
    });
    expect(parseConfluenceFolderUrl('http://confluence.bri.co.id/x/vxX3iw')).toEqual({
      ok: false,
      message: FOLDER_URL_MESSAGES.notHttps,
    });
    expect(parseConfluenceFolderUrl('https://u:p@confluence.bri.co.id/x/vxX3iw')).toEqual({
      ok: false,
      message: FOLDER_URL_MESSAGES.credentialsInUrl,
    });
    expect(parseConfluenceFolderUrl('https://10.1.2.3/x/vxX3iw')).toEqual({
      ok: false,
      message: FOLDER_URL_MESSAGES.hostNotAllowed,
    });
  });
});
