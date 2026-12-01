import fc from 'fast-check';
import type { Request, Response as ExpressResponse } from 'express';
import { requestContext } from '../src/gateway/requestContext';
import {
  IntegrationBlockedError,
  IntegrationClient,
  IntegrationTarget,
  IntegrationUnavailableError,
} from '../src/integration/integrationClient';
import { createLogger } from '../src/logging/logger';
import { MemoryLogSink } from '../src/logging/memoryLogSink';

const ALLOWED_HOST = 'am.test';
const URL_OK = `https://${ALLOWED_HOST}/openam/json/realms/root/authenticate`;

function makeTarget(overrides: Partial<IntegrationTarget> = {}): IntegrationTarget {
  return {
    name: 'briam',
    allowedHosts: [ALLOWED_HOST],
    timeoutMs: 1,
    forwardRequestId: false,
    breaker: { failureThreshold: 3, openMs: 60_000 },
    ...overrides,
  };
}

/** Fetch yang tidak pernah menjawab; hanya selesai saat signal timeout menolaknya. */
function hangingFetch(counter: { calls: number }) {
  return (_url: string, init?: RequestInit): Promise<Response> => {
    counter.calls += 1;
    return new Promise((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return;
      if (signal.aborted) return reject(signal.reason);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  };
}

function makeClient(target: IntegrationTarget, fetch: (url: string, init?: RequestInit) => Promise<Response>) {
  const sink = new MemoryLogSink();
  const sleeps: number[] = [];
  const clock = { t: 0 };
  const client = new IntegrationClient(target, {
    fetch,
    logger: createLogger(sink),
    now: () => clock.t,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
  return { client, sink, sleeps };
}

describe('IntegrationClient', () => {
  // Feature: phase5-api-gateway, Property 7: a login (idempotent false) that always times out is called exactly once; a logout (idempotent true) is called 3 times
  // **Validates: Requirements 3.5**
  it('Property 7: non-idempotent calls that time out are never retried; idempotent calls are retried up to 3 times', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 10 }), async (failureThreshold) => {
        const target = makeTarget({ breaker: { failureThreshold, openMs: 60_000 } });

        const login = { calls: 0 };
        const loginHarness = makeClient(target, hangingFetch(login));
        await expect(
          loginHarness.client.request(URL_OK, { method: 'POST' }, { operation: 'startLogin', idempotent: false }),
        ).rejects.toMatchObject({ code: 'timeout' });
        expect(login.calls).toBe(1);

        const logout = { calls: 0 };
        const logoutHarness = makeClient(target, hangingFetch(logout));
        await expect(
          logoutHarness.client.request(
            `https://${ALLOWED_HOST}/openam/json/realms/root/sessions?_action=logout`,
            { method: 'POST' },
            { operation: 'logout', idempotent: true },
          ),
        ).rejects.toBeInstanceOf(IntegrationUnavailableError);
        expect(logout.calls).toBe(3);
        expect(logoutHarness.sleeps).toEqual([200, 400]);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase5-api-gateway, Property 8: 401 responses never open the breaker
  // **Validates: Requirements 3.6**
  it('Property 8: 401 responses never open the breaker', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 30 }),
        async (failureThreshold, n) => {
          let calls = 0;
          const fetch = async () => {
            calls += 1;
            return new Response('unauthorized', { status: 401 });
          };
          const { client } = makeClient(makeTarget({ breaker: { failureThreshold, openMs: 60_000 } }), fetch);

          for (let i = 0; i < n; i += 1) {
            const res = await client.request(URL_OK, { method: 'POST' }, { operation: 'completeOtp', idempotent: false });
            expect(res.status).toBe(401);
          }
          expect(calls).toBe(n);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase5-api-gateway, Property 10: a URL whose host is not in allowedHosts never calls fetch
  // **Validates: Requirements 3.7**
  it('Property 10: a URL whose host is not in allowedHosts is blocked before fetch is called', async () => {
    const otherHost = fc.oneof(
      fc.domain().filter((host) => host.toLowerCase() !== ALLOWED_HOST),
      fc.stringMatching(/^[a-z]{1,8}$/).map((label) => `${label}.${ALLOWED_HOST}`),
    );

    await fc.assert(
      fc.asyncProperty(
        otherHost,
        fc.constantFrom('/', '/openam/json/realms/root/authenticate', '/sessions?_action=logout'),
        async (host, path) => {
          const counter = { calls: 0 };
          const fetch = async () => {
            counter.calls += 1;
            return new Response('ok', { status: 200 });
          };
          const { client } = makeClient(makeTarget(), fetch);

          await expect(
            client.request(`https://${host}${path}`, { method: 'POST' }, { operation: 'startLogin', idempotent: true }),
          ).rejects.toBeInstanceOf(IntegrationBlockedError);
          expect(counter.calls).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('opens the breaker after repeated 5xx responses, then rejects without calling fetch', async () => {
    let calls = 0;
    const fetch = async () => {
      calls += 1;
      return new Response('down', { status: 500 });
    };
    const { client } = makeClient(makeTarget({ breaker: { failureThreshold: 2, openMs: 60_000 } }), fetch);
    const opts = { operation: 'startLogin', idempotent: false };

    await client.request(URL_OK, { method: 'POST' }, opts);
    await client.request(URL_OK, { method: 'POST' }, opts);
    await expect(client.request(URL_OK, { method: 'POST' }, opts)).rejects.toMatchObject({ code: 'circuit_open' });
    expect(calls).toBe(2);
  });

  it('logs one outbound_call entry without the URL', async () => {
    const fetch = async () => new Response('ok', { status: 200 });
    const { client, sink } = makeClient(makeTarget(), fetch);

    await client.request(URL_OK, { method: 'POST' }, { operation: 'startLogin', idempotent: false });

    expect(sink.entries).toHaveLength(1);
    const entry = sink.entries[0];
    expect(entry).toMatchObject({
      source: 'INTEGRATION',
      event: 'outbound_call',
      target: 'briam',
      operation: 'startLogin',
      status: 200,
      attempts: 1,
      level: 'info',
    });
    expect(JSON.stringify(entry)).not.toContain('authenticate');
    expect(JSON.stringify(entry)).not.toContain(ALLOWED_HOST);
  });

  it('forwards X-Request-Id from the current request only when forwardRequestId is true', async () => {
    const seen: (string | null)[] = [];
    const fetch = async (_url: string, init?: RequestInit) => {
      seen.push(new Headers(init?.headers).get('X-Request-Id'));
      return new Response('ok', { status: 200 });
    };
    const incoming = 'abcd1234-req';
    const req = { get: (name: string) => (name === 'X-Request-Id' ? incoming : undefined) } as unknown as Request;
    const res = { setHeader: () => undefined } as unknown as ExpressResponse;

    const run = (forwardRequestId: boolean) =>
      new Promise<void>((resolve, reject) => {
        const { client } = makeClient(makeTarget({ forwardRequestId }), fetch);
        requestContext()(req, res, () => {
          client
            .request(URL_OK, { method: 'POST' }, { operation: 'startLogin', idempotent: false })
            .then(() => resolve(), reject);
        });
      });

    await run(true);
    await run(false);
    expect(seen).toEqual([incoming, null]);
  });
});
