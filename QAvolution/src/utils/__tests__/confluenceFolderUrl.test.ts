import { FOLDER_URL_MESSAGES, isAllowedHost, parseConfluenceFolderUrl } from '../confluenceFolderUrl';

function ok(url: string) {
  const r = parseConfluenceFolderUrl(url);
  if (!r.ok) throw new Error(`expected ok for ${url}: ${r.message}`);
  return r.link;
}

function err(url: string) {
  const r = parseConfluenceFolderUrl(url);
  if (r.ok) throw new Error(`expected error for ${url}`);
  return r.message;
}

describe('parseConfluenceFolderUrl examples', () => {
  it('pins the real BRI link', () => {
    const url =
      'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding+Qita+dari+Feature+QRIS+BRImo';
    expect(ok(url)).toEqual({
      baseUrl: 'https://confluence.bri.co.id',
      spaceKey: 'MOA',
      pageId: '2230651492',
      titleHint: 'SC - Fast Onboarding Qita dari Feature QRIS BRImo',
    });
    expect(isAllowedHost('confluence.bri.co.id', ['.bri.co.id'])).toBe(true);
  });

  it('parses viewpage.action', () => {
    expect(ok('https://confluence.bri.co.id/pages/viewpage.action?pageId=123')).toEqual({
      baseUrl: 'https://confluence.bri.co.id',
      pageId: '123',
    });
  });

  it('parses the spaces form without title', () => {
    expect(ok('https://confluence.bri.co.id/spaces/MOA/pages/55')).toEqual({
      baseUrl: 'https://confluence.bri.co.id',
      spaceKey: 'MOA',
      pageId: '55',
    });
  });

  it('parses the Cloud /wiki spaces form and keeps the context path', () => {
    expect(ok('https://x.bri.co.id/wiki/spaces/ABC/pages/9/Judul')).toEqual({
      baseUrl: 'https://x.bri.co.id/wiki',
      spaceKey: 'ABC',
      pageId: '9',
      titleHint: 'Judul',
    });
  });

  it('parses the display form without pageId and decodes + and %20', () => {
    const a = ok('https://confluence.bri.co.id/display/MOA/Fast+Onboarding%20Qita');
    expect(a).toEqual({
      baseUrl: 'https://confluence.bri.co.id',
      spaceKey: 'MOA',
      titleHint: 'Fast Onboarding Qita',
    });
    expect('pageId' in a).toBe(false);
  });

  it('keeps a /confluence context path', () => {
    expect(ok('https://confluence.bri.co.id/confluence/pages/viewpage.action?pageId=7').baseUrl).toBe(
      'https://confluence.bri.co.id/confluence',
    );
  });

  it('drops trailing slash, query and fragment', () => {
    const link = ok('https://confluence.bri.co.id/spaces/MOA/pages/55/Judul/?a=b#frag');
    expect(link).toEqual({
      baseUrl: 'https://confluence.bri.co.id',
      spaceKey: 'MOA',
      pageId: '55',
      titleHint: 'Judul',
    });
  });

  it('accepts the exact host bri.co.id', () => {
    expect(ok('https://bri.co.id/pages/viewpage.action?pageId=1').baseUrl).toBe('https://bri.co.id');
  });

  it('rejects a blank link', () => {
    expect(err('   ')).toBe(FOLDER_URL_MESSAGES.blank);
  });

  it('rejects http://', () => {
    expect(err('http://confluence.bri.co.id/pages/viewpage.action?pageId=1')).toBe(
      FOLDER_URL_MESSAGES.notHttps,
    );
  });

  it('rejects credentials in the URL', () => {
    expect(err('https://user:pass@confluence.bri.co.id/pages/viewpage.action?pageId=1')).toBe(
      FOLDER_URL_MESSAGES.credentialsInUrl,
    );
  });

  it('rejects IPv4 and IPv6 literals', () => {
    expect(err('https://10.1.2.3/pages/viewpage.action?pageId=1')).toBe(FOLDER_URL_MESSAGES.hostNotAllowed);
    expect(err('https://[::1]/pages/viewpage.action?pageId=1')).toBe(FOLDER_URL_MESSAGES.hostNotAllowed);
  });

  it('rejects look-alike hosts', () => {
    expect(err('https://evilbri.co.id/pages/viewpage.action?pageId=1')).toBe(FOLDER_URL_MESSAGES.hostNotAllowed);
    expect(err('https://bri.co.id.evil.com/pages/viewpage.action?pageId=1')).toBe(
      FOLDER_URL_MESSAGES.hostNotAllowed,
    );
  });

  it('rejects an unrecognized path on an allowed host', () => {
    expect(err('https://confluence.bri.co.id/dashboard')).toBe(FOLDER_URL_MESSAGES.unrecognized);
  });
});
