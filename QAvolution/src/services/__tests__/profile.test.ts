import { BRIAM_BASE_URL } from '../../constants/config';
import { fetchDisplayName, type FetchLike } from '../profile';

// Unit tests for fetchDisplayName with a fake fetch (no real network call).
// _Requirements: 10.5, 10.6, 10.7, 10.10, 10.11_

const TOKEN = 'SECRET-token-AQIC5wM2LY4Sfcz*';
const USERS_URL = `${BRIAM_BASE_URL}/json/realms/root/users`;

type Call = { url: string; method?: string; headers: Record<string, string>; signal?: AbortSignal };
type Reply = { status: number; body?: unknown } | Error | 'hang';

/** Minimal Response-like object. A body of undefined makes json() reject (not JSON). */
function response(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === undefined) throw new SyntaxError('Unexpected end of JSON input');
      return body;
    },
  } as unknown as Response;
}

/** Fake fetch that records every call and answers with the scripted replies in order. */
function fakeFetch(replies: Reply[]): { fetchImpl: FetchLike; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    const signal = init?.signal ?? undefined;
    calls.push({
      url,
      method: init?.method,
      headers: { ...((init?.headers ?? {}) as Record<string, string>) },
      signal,
    });
    const reply = replies[calls.length - 1];
    if (reply === undefined) return Promise.reject(new Error('unexpected extra fetch call'));
    if (reply === 'hang') {
      // Never resolves on its own; rejects only when aborted.
      return new Promise<Response>((_, reject) => {
        signal?.addEventListener('abort', () => reject(new Error(`aborted ${url}`)));
      });
    }
    if (reply instanceof Error) return Promise.reject(reply);
    return Promise.resolve(response(reply.status, reply.body));
  };
  return { fetchImpl, calls };
}

const ID_OK: Reply = { status: 200, body: { id: 'u12345', realm: '/' } };
const RECORD_OK: Reply = { status: 200, body: { username: 'u12345', cn: ['Budi Santoso'] } };

describe('fetchDisplayName', () => {
  let consoleSpies: jest.SpyInstance[];

  beforeEach(() => {
    consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation(() => undefined),
    );
  });

  afterEach(() => {
    // Req 10.11: the tokenId never reaches console output.
    for (const spy of consoleSpies) {
      for (const args of spy.mock.calls) {
        expect(JSON.stringify(args.map(String))).not.toContain(TOKEN);
      }
      spy.mockRestore();
    }
    jest.useRealTimers();
  });

  it('sends POST idFromSession then GET user record with the session header and returns the name', async () => {
    const { fetchImpl, calls } = fakeFetch([ID_OK, RECORD_OK]);

    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBe('Budi Santoso');

    expect(calls).toHaveLength(2);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe(`${USERS_URL}?_action=idFromSession`);
    expect(calls[1].method).toBe('GET');
    expect(calls[1].url).toBe(`${USERS_URL}/u12345`);
    for (const call of calls) {
      expect(call.headers.iPlanetDirectoryPro).toBe(TOKEN);
      expect(call.headers['Accept-API-Version']).toEqual(expect.any(String));
      expect(call.headers['Accept-API-Version']).not.toBe('');
      expect(call.signal).toBeDefined();
    }
    // Both requests share one AbortController.
    expect(calls[0].signal).toBe(calls[1].signal);
  });

  it('honours a custom baseUrl', async () => {
    const { fetchImpl, calls } = fakeFetch([ID_OK, RECORD_OK]);
    await fetchDisplayName(TOKEN, { fetchImpl, baseUrl: 'https://example.test/am' });
    expect(calls.map((c) => c.url)).toEqual([
      'https://example.test/am/json/realms/root/users?_action=idFromSession',
      'https://example.test/am/json/realms/root/users/u12345',
    ]);
  });

  it('URL-encodes an id with special characters in the GET path', async () => {
    const id = 'budi santoso/ä#?&=%';
    const { fetchImpl, calls } = fakeFetch([{ status: 200, body: { id } }, RECORD_OK]);

    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBe('Budi Santoso');
    expect(calls[1].url).toBe(`${USERS_URL}/${encodeURIComponent(id)}`);
    expect(calls[1].url).toBe(`${USERS_URL}/budi%20santoso%2F%C3%A4%23%3F%26%3D%25`);
  });

  it('falls back to _id when id is absent', async () => {
    const { fetchImpl, calls } = fakeFetch([{ status: 200, body: { _id: 'u777' } }, RECORD_OK]);
    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBe('Budi Santoso');
    expect(calls[1].url).toBe(`${USERS_URL}/u777`);
  });

  describe.each([401, 403, 404, 500])('non-2xx status %i', (status) => {
    it('returns null when idFromSession fails, without a second request', async () => {
      const { fetchImpl, calls } = fakeFetch([{ status, body: { code: status } }]);
      await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBeNull();
      expect(calls).toHaveLength(1);
    });

    it('returns null when the user record request fails', async () => {
      const { fetchImpl, calls } = fakeFetch([ID_OK, { status, body: { cn: 'Budi' } }]);
      await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBeNull();
      expect(calls).toHaveLength(2);
    });
  });

  it('returns null (no throw) on a network error in idFromSession, even if the error mentions the token', async () => {
    const { fetchImpl, calls } = fakeFetch([new TypeError(`Network request failed ${TOKEN}`)]);
    const result = await fetchDisplayName(TOKEN, { fetchImpl });
    expect(result).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('returns null (no throw) on a network error in the user record request', async () => {
    const { fetchImpl, calls } = fakeFetch([ID_OK, new TypeError(`Network request failed ${TOKEN}`)]);
    const result = await fetchDisplayName(TOKEN, { fetchImpl });
    expect(result).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it('returns null when a synchronous throw happens inside fetchImpl', async () => {
    const fetchImpl: FetchLike = () => {
      throw new Error(`boom ${TOKEN}`);
    };
    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBeNull();
  });

  it.each([
    ['an empty object', {}],
    ['an empty id', { id: '' }],
    ['a non-string id', { id: 42 }],
    ['a non-object body', 'u12345'],
    ['a non-JSON body', undefined],
  ])('returns null on a missing id (%s) without a second request', async (_label, body) => {
    const { fetchImpl, calls } = fakeFetch([{ status: 200, body }]);
    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('returns null when the user record has no usable name', async () => {
    const { fetchImpl } = fakeFetch([ID_OK, { status: 200, body: { cn: ['  '], sn: [] } }]);
    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBeNull();
  });

  it('returns null without any request for an empty tokenId', async () => {
    const { fetchImpl, calls } = fakeFetch([]);
    await expect(fetchDisplayName('', { fetchImpl })).resolves.toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('aborts the pending request and returns null after the 10 s default budget', async () => {
    jest.useFakeTimers();
    const { fetchImpl, calls } = fakeFetch(['hang']);
    let settled = false;
    const pending = fetchDisplayName(TOKEN, { fetchImpl }).then((v) => {
      settled = true;
      return v;
    });

    await jest.advanceTimersByTimeAsync(9_999);
    expect(settled).toBe(false);
    expect(calls[0].signal?.aborted).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toBeNull();
    expect(calls[0].signal?.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('counts the budget across both requests (total, not per request)', async () => {
    jest.useFakeTimers();
    const replies: Reply[] = [ID_OK, 'hang'];
    const { fetchImpl, calls } = fakeFetch(replies);
    const pending = fetchDisplayName(TOKEN, { fetchImpl, timeoutMs: 10_000 });

    await jest.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toBeNull();
    expect(calls).toHaveLength(2);
    expect(calls[1].signal?.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('returns null on timeout even when fetchImpl ignores the abort signal', async () => {
    jest.useFakeTimers();
    const fetchImpl: FetchLike = () => new Promise<Response>(() => undefined);
    const pending = fetchDisplayName(TOKEN, { fetchImpl, timeoutMs: 50 });
    await jest.advanceTimersByTimeAsync(50);
    await expect(pending).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('clears its timer after a successful call (no open handles)', async () => {
    jest.useFakeTimers();
    const { fetchImpl } = fakeFetch([ID_OK, RECORD_OK]);
    await expect(fetchDisplayName(TOKEN, { fetchImpl })).resolves.toBe('Budi Santoso');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('never includes the tokenId in any returned value', async () => {
    // Failure paths where errors or error bodies contain the token: nothing is thrown and
    // the returned value (null) carries no trace of it.
    const scenarios: Reply[][] = [
      [new Error(`fail ${TOKEN}`)],
      [{ status: 401, body: { message: TOKEN } }],
      [ID_OK, new Error(`fail ${TOKEN}`)],
      [ID_OK, { status: 500, body: { message: TOKEN } }],
      [{ status: 200, body: {} }],
    ];
    for (const replies of scenarios) {
      const { fetchImpl } = fakeFetch(replies);
      let thrown: unknown;
      let result: unknown;
      try {
        result = await fetchDisplayName(TOKEN, { fetchImpl });
      } catch (e) {
        thrown = e;
      }
      expect(thrown).toBeUndefined();
      expect(result).toBeNull();
      expect(String(result)).not.toContain(TOKEN);
    }
  });
});
