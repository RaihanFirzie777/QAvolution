import type * as GatewayModule from '../gateway';

// Basis URL palsu. Tes tidak menyentuh BACKEND_URL asli maupun jaringan.
const BASE_URL = 'https://gateway.test';

type Sent = { url: string; body: { entries: Array<{ event: string; message?: string }> } };

/** fetch palsu: mencatat setiap panggilan dan mengembalikan status yang diberikan. */
function fakeFetch(status: number) {
  const sent: Sent[] = [];
  const fetchImpl = jest.fn(async (url: string, init: { body: string }) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return { status, ok: status >= 200 && status < 300 };
  });
  return { fetchImpl, sent };
}

let gw: typeof GatewayModule;

beforeEach(() => {
  // Antrean di gateway.ts berada di level modul, jadi tiap tes memuat modul baru.
  jest.resetModules();
  gw = require('../gateway') as typeof GatewayModule;
});

describe('reportError queue', () => {
  it('holds at most 50 entries: the oldest entries are dropped once the queue is full', async () => {
    const failing = fakeFetch(500);
    for (let i = 0; i < 60; i++) {
      await gw.reportError({ event: `e${i}` }, { baseUrl: BASE_URL, fetchImpl: failing.fetchImpl });
    }

    // Kirim berhasil sampai antrean kosong. Setiap batch memuat paling banyak 20 entri.
    const ok = fakeFetch(204);
    for (let i = 0; i < 10; i++) {
      await gw.reportError({ event: `flush${i}` }, { baseUrl: BASE_URL, fetchImpl: ok.fetchImpl });
    }

    const delivered = new Set<string>();
    for (const batch of ok.sent) {
      for (const entry of batch.body.entries) delivered.add(entry.event);
    }
    // Antrean berisi 50 termasuk entri terbaru. Saat flush0 masuk, e10 ikut terbuang,
    // sehingga yang terkirim adalah e11..e59 (49 entri). e0..e10 tidak pernah terkirim.
    for (let i = 11; i < 60; i++) expect(delivered.has(`e${i}`)).toBe(true);
    for (let i = 0; i <= 10; i++) expect(delivered.has(`e${i}`)).toBe(false);
  });

  it('never sends more than 20 entries in one request', async () => {
    const failing = fakeFetch(500);
    for (let i = 0; i < 30; i++) {
      await gw.reportError({ event: `e${i}` }, { baseUrl: BASE_URL, fetchImpl: failing.fetchImpl });
    }
    const ok = fakeFetch(204);
    await gw.reportError({ event: 'last' }, { baseUrl: BASE_URL, fetchImpl: ok.fetchImpl });
    expect(ok.sent[0].body.entries.length).toBeLessThanOrEqual(20);
    expect(ok.sent[0].body.entries[ok.sent[0].body.entries.length - 1].event).toBe('last');
  });
});

describe('reportError failure handling', () => {
  it('resolves without throwing when fetch rejects', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new Error('network down');
    });
    await expect(
      gw.reportError({ event: 'login_failed' }, { baseUrl: BASE_URL, fetchImpl }),
    ).resolves.toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('resolves without throwing when the server returns 500', async () => {
    const { fetchImpl } = fakeFetch(500);
    await expect(
      gw.reportError({ event: 'login_failed' }, { baseUrl: BASE_URL, fetchImpl }),
    ).resolves.toBeUndefined();
  });

  it('posts to /api/logs on the given base URL with X-Request-Id', async () => {
    const { fetchImpl, sent } = fakeFetch(204);
    await gw.reportError(
      { event: 'login_failed', screen: 'Login', requestId: 'abc123XYZ_-r' },
      { baseUrl: `${BASE_URL}/`, fetchImpl },
    );
    expect(sent[0].url).toBe(`${BASE_URL}/api/logs`);
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      headers: { 'X-Request-Id': 'abc123XYZ_-r' },
    });
  });
});

describe('sanitizeForLog', () => {
  it('removes a password value', () => {
    const out = gw.sanitizeForLog('login failed password=hunter2-SECRET for user');
    expect(out).not.toContain('hunter2-SECRET');
    expect(out).toContain('[redacted]');
  });

  it('removes a JSON-style OTP value', () => {
    const out = gw.sanitizeForLog('body {"otp":"987654"}');
    expect(out).not.toContain('987654');
  });

  it('removes a JWT', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    const out = gw.sanitizeForLog(`token ${jwt} rejected`);
    expect(out).not.toContain(jwt);
    expect(out).not.toContain('eyJzdWIiOi');
  });

  it('removes control characters so the message stays on one line', () => {
    const out = gw.sanitizeForLog('line one\nfake log\r\nline three');
    expect(out).not.toMatch(/[\r\n]/);
  });

  it('truncates to 500 characters', () => {
    // Teks dengan spasi agar tidak terkena aturan sensor token panjang.
    expect([...gw.sanitizeForLog('word '.repeat(300))].length).toBe(500);
  });
});

describe('newRequestId', () => {
  it('returns a 22-character base64url value', () => {
    const id = gw.newRequestId();
    expect(id).toHaveLength(22);
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it('returns a different value on each call', () => {
    expect(gw.newRequestId()).not.toBe(gw.newRequestId());
  });
});
