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

  it('accepts token lengths 4 and 32 only', () => {
    expect(parseConfluenceFolderUrl(`${BASE}/x/abcd`).ok).toBe(true);
    expect(parseConfluenceFolderUrl(`${BASE}/x/${'a'.repeat(32)}`).ok).toBe(true);
    for (const t of ['abc', 'a'.repeat(33)]) {
      const r = parseConfluenceFolderUrl(`${BASE}/x/${t}`);
      expect(r).toEqual({ ok: false, message: FOLDER_URL_MESSAGES.unrecognized });
    }
  });

  it('accepts a token containing a hyphen (Requirement 90.1)', () => {
    expect(parseConfluenceFolderUrl(`${BASE}/x/iV-1j`)).toEqual({
      ok: true,
      link: { kind: 'short', baseUrl: BASE, token: 'iV-1j' },
    });
  });

  it('accepts a token containing an underscore (Requirement 90.1)', () => {
    expect(parseConfluenceFolderUrl(`${BASE}/x/ab_cd`)).toEqual({
      ok: true,
      link: { kind: 'short', baseUrl: BASE, token: 'ab_cd' },
    });
  });

  it('rejects a hyphen or underscore token when the host is not a BRI domain', () => {
    expect(parseConfluenceFolderUrl('https://evil.example.com/x/iV-1j')).toEqual({
      ok: false,
      message: FOLDER_URL_MESSAGES.hostNotAllowed,
    });
    expect(parseConfluenceFolderUrl('https://bri.co.id.evil.com/x/ab_cd')).toEqual({
      ok: false,
      message: FOLDER_URL_MESSAGES.hostNotAllowed,
    });
  });

  it('rejects tokens with invalid characters or extra segments', () => {
    for (const p of ['/x/ab%20cd', '/x/ab.cd', '/x/ab+cd', '/x/abcd/extra', '/x/']) {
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
