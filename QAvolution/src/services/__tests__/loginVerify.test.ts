import {
  base64Utf8,
  verifyCredentials,
  JIRA_MYSELF_URL,
  type VerifyFetch,
  type VerifyFetchResponse,
} from '../loginVerify';

// Fetch palsu. Mencatat pemanggilan terakhir dan mengembalikan respons yang diberikan.
function fakeFetch(response: VerifyFetchResponse | Error) {
  const calls: { url: string; init: { method: string; headers: Record<string, string> } }[] = [];
  const fn: VerifyFetch = async (url, init) => {
    calls.push({ url, init });
    if (response instanceof Error) throw response;
    return response;
  };
  return { fn, calls };
}

const PN = '90123456';
const PASSWORD = 'pässwörd🔒';

describe('verifyCredentials', () => {
  it('returns ok with displayName on 200 when the body has displayName', async () => {
    const { fn } = fakeFetch({
      status: 200,
      json: async () => ({ displayName: 'Budi Santoso', name: '90123456' }),
    });
    await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({
      ok: true,
      displayName: 'Budi Santoso',
    });
  });

  it('returns ok without displayName on 200 when the body has no displayName', async () => {
    const { fn } = fakeFetch({ status: 200, json: async () => ({ name: '90123456' }) });
    await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({ ok: true });
  });

  it('returns ok without throwing on 200 when the body cannot be read', async () => {
    const { fn } = fakeFetch({
      status: 200,
      json: async () => {
        throw new SyntaxError('bad json');
      },
    });
    await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({ ok: true });
  });

  it('returns invalid on 401', async () => {
    const { fn } = fakeFetch({ status: 401 });
    await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('returns invalid on 403', async () => {
    const { fn } = fakeFetch({ status: 403 });
    await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('returns network when fetch throws, without rejecting', async () => {
    const { fn } = fakeFetch(new TypeError('Network request failed'));
    await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({
      ok: false,
      reason: 'network',
    });
  });

  it('returns unknown for other statuses', async () => {
    for (const status of [404, 500, 503]) {
      const { fn } = fakeFetch({ status });
      await expect(verifyCredentials(fn, PN, PASSWORD)).resolves.toEqual({
        ok: false,
        reason: 'unknown',
      });
    }
  });

  it('sends GET to the Jira myself endpoint with Basic auth of pn:password in UTF-8', async () => {
    const { fn, calls } = fakeFetch({ status: 401 });
    await verifyCredentials(fn, PN, PASSWORD);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/myself');
    expect(calls[0].url).toBe(JIRA_MYSELF_URL);
    expect(calls[0].init.method).toBe('GET');
    const expected = Buffer.from(`${PN}:${PASSWORD}`, 'utf8').toString('base64');
    expect(calls[0].init.headers.Authorization).toBe(`Basic ${expected}`);
  });
});

describe('base64Utf8', () => {
  it('matches Node Buffer base64 for empty, ASCII, and non-ASCII input', () => {
    const samples = ['', 'a', 'ab', 'abc', '90123456:secret', 'pässwörd', '日本語', '🔒 emoji'];
    for (const s of samples) {
      expect(base64Utf8(s)).toBe(Buffer.from(s, 'utf8').toString('base64'));
    }
  });

  it('replaces a lone surrogate with U+FFFD like TextEncoder does', () => {
    const lone = '\uD800';
    expect(base64Utf8(lone)).toBe(Buffer.from('\uFFFD', 'utf8').toString('base64'));
  });
});
