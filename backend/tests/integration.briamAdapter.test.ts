import { createBriamFetch, classifyBriamUrl } from '../src/integration/briamAdapter';
import { IntegrationBlockedError, IntegrationUnavailableError } from '../src/integration/integrationClient';
import { createLogger, type Logger } from '../src/logging/logger';
import type { LogEntry } from '../src/logging/logEntry';

const BASE = 'https://am.test/openam';
const REALM = `${BASE}/json/realms/root`;

type Responder = (url: string, init?: RequestInit) => Promise<Response>;

/** Builds the adapter with a fake fetch and a memory log sink. Sleep is instant. */
function setup(responder: Responder) {
  const fetch = jest.fn(responder);
  const entries: LogEntry[] = [];
  const logger: Logger = createLogger({ write: (e) => void entries.push(e) });
  const briamFetch = createBriamFetch(BASE, {
    fetch: (url, init) => fetch(url, init),
    logger,
    now: () => Date.now(),
    sleep: async () => undefined,
  });
  return { briamFetch, fetch, entries };
}

const ok = () => new Response('{}', { status: 200 });
const status = (code: number) => new Response('{}', { status: code });
const networkError = () => Promise.reject(new TypeError('fetch failed'));

describe('classifyBriamUrl', () => {
  it.each([
    [`${REALM}/authenticate`, 'authenticate', false],
    [`${REALM}/authenticate?authIndexType=service`, 'authenticate', false],
    [`${REALM}/sessions?_action=logout`, 'logout', true],
    [`${REALM}/users?_action=idFromSession`, 'userLookup', true],
    [`${REALM}/users/abc123`, 'userLookup', true],
    [`${REALM}/sessions/xyz`, 'other', false],
    [`${REALM}/serverinfo/*`, 'other', false],
    ['not a url', 'other', false],
  ])('maps %s to %s (idempotent %s)', (url, operation, idempotent) => {
    expect(classifyBriamUrl(url)).toEqual({ operation, idempotent });
  });
});

describe('createBriamFetch', () => {
  it('logs the operation name for each URL kind and never the URL', async () => {
    const { briamFetch, entries } = setup(async () => ok());
    await briamFetch(`${REALM}/authenticate`, { method: 'POST' });
    await briamFetch(`${REALM}/sessions?_action=logout`, { method: 'POST' });
    await briamFetch(`${REALM}/users/abc123`, { method: 'GET' });
    await briamFetch(`${REALM}/serverinfo/*`, { method: 'GET' });

    expect(entries.map((e) => e.operation)).toEqual(['authenticate', 'logout', 'userLookup', 'other']);
    expect(entries.every((e) => e.target === 'briam')).toBe(true);
    const dump = JSON.stringify(entries);
    expect(dump).not.toContain('https://');
    expect(dump).not.toContain('am.test');
  });

  it('never retries login: a 503 is returned after one call', async () => {
    const { briamFetch, fetch, entries } = setup(async () => status(503));
    const res = await briamFetch(`${REALM}/authenticate`, { method: 'POST' });
    expect(res.status).toBe(503);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(entries[0].attempts).toBe(1);
  });

  it('never retries login: a network error is thrown after one call', async () => {
    const { briamFetch, fetch } = setup(networkError);
    await expect(briamFetch(`${REALM}/authenticate`, { method: 'POST' })).rejects.toBeInstanceOf(
      IntegrationUnavailableError,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries logout on a network error up to 3 calls, then throws', async () => {
    const { briamFetch, fetch } = setup(networkError);
    await expect(briamFetch(`${REALM}/sessions?_action=logout`, { method: 'POST' })).rejects.toBeInstanceOf(
      IntegrationUnavailableError,
    );
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('retries logout on 503 and returns the first success', async () => {
    const replies = [status(503), status(503), status(200)];
    const { briamFetch, fetch } = setup(async () => replies.shift()!);
    const res = await briamFetch(`${REALM}/sessions?_action=logout`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('blocks a host that is not the BRIAM_BASE_URL host without calling fetch', async () => {
    const { briamFetch, fetch, entries } = setup(async () => ok());
    await expect(briamFetch('https://evil.example/json/realms/root/authenticate', { method: 'POST' })).rejects.toBeInstanceOf(
      IntegrationBlockedError,
    );
    await expect(briamFetch('https://sub.am.test/openam/users', { method: 'GET' })).rejects.toBeInstanceOf(
      IntegrationBlockedError,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(entries.map((e) => e.errorCode)).toEqual(['host_blocked', 'host_blocked']);
  });
});
