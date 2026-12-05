import request from 'supertest';
import { DataSource } from 'typeorm';
import { LogEntry } from '../src/logging/logEntry';
import { createLogger } from '../src/logging/logger';
import { MemoryLogSink } from '../src/logging/memoryLogSink';
import { makeTestApp, OTP, PASSWORD } from './helpers';

let dataSource: DataSource | undefined;
afterEach(async () => {
  await dataSource?.destroy();
  dataSource = undefined;
});

async function setup() {
  const sink = new MemoryLogSink();
  const ctx = await makeTestApp({ logger: createLogger(sink) });
  dataSource = ctx.dataSource;
  return { app: ctx.app, sink };
}

/** Entri dari klien FE saja. Setiap request juga menulis satu baris http_request (source GATEWAY). */
const feEntries = (sink: MemoryLogSink): LogEntry[] => sink.entries.filter((e) => e.source === 'FE');

const post = (app: Awaited<ReturnType<typeof setup>>['app'], body: object, auth?: string) => {
  const r = request(app).post('/api/logs');
  return auth ? r.set('Authorization', auth).send(body) : r.send(body);
};

describe('POST /api/logs', () => {
  it('returns 204 and writes each entry with source FE', async () => {
    const { app, sink } = await setup();
    const res = await post(app, {
      entries: [
        { event: 'login_failed', level: 'warn', screen: 'Login', requestId: 'abc12345-req', message: 'gagal\nFAKE line' },
        { event: 'crash' },
      ],
    });

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    const fe = feEntries(sink);
    expect(fe).toHaveLength(2);
    expect(fe[0]).toMatchObject({
      source: 'FE',
      level: 'warn',
      event: 'login_failed',
      screen: 'Login',
      requestId: 'abc12345-req',
      message: 'gagalFAKE line',
    });
    // level default info; source tidak bisa diatur klien.
    expect(fe[1]).toMatchObject({ source: 'FE', level: 'info', event: 'crash' });
    expect(fe[1]?.sessionRef).toBeUndefined();
  });

  it('ignores an invalid Authorization header and still returns 204', async () => {
    const { app, sink } = await setup();
    const res = await post(app, { entries: [{ event: 'ping' }] }, 'Bearer token-palsu-123');

    expect(res.status).toBe(204);
    const fe = feEntries(sink);
    expect(fe).toHaveLength(1);
    expect(fe[0]?.sessionRef).toBeUndefined();
  });

  it('sets sessionRef from a valid Authorization header', async () => {
    const { app, sink } = await setup();
    const login = await request(app).post('/api/auth/login').send({ personalNumber: '00012345', password: PASSWORD });
    const otp = await request(app).post('/api/auth/otp').send({ challengeId: login.body.challengeId, otp: OTP });

    const res = await post(app, { entries: [{ event: 'ping' }] }, `Bearer ${otp.body.accessToken}`);
    expect(res.status).toBe(204);
    expect(feEntries(sink)[0]?.sessionRef).toMatch(/^[0-9a-f]{8}$/);
    expect(JSON.stringify(sink.entries)).not.toContain(otp.body.accessToken);
  });

  it('returns 400 for a batch with 21 entries and writes nothing', async () => {
    const { app, sink } = await setup();
    const entries = Array.from({ length: 21 }, () => ({ event: 'ping' }));
    const res = await post(app, { entries });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(feEntries(sink)).toHaveLength(0);
  });

  it('returns 400 when an entry has an unknown field', async () => {
    const { app, sink } = await setup();
    const res = await post(app, { entries: [{ event: 'ping', password: 'rahasia' }] });

    expect(res.status).toBe(400);
    expect(feEntries(sink)).toHaveLength(0);
  });

  it('returns 429 with the standard error body after 30 requests from one IP', async () => {
    const { app } = await setup();
    for (let i = 0; i < 30; i++) {
      const ok = await post(app, { entries: [{ event: 'ping' }] });
      expect(ok.status).toBe(204);
    }
    const limited = await post(app, { entries: [{ event: 'ping' }] });

    expect(limited.status).toBe(429);
    expect(limited.body.error).toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      message: 'Terlalu banyak permintaan, coba lagi nanti.',
    });
  });
});
