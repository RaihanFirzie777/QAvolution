import type { Express } from 'express';
import fc from 'fast-check';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { LogEntry, sessionRef } from '../src/logging/logEntry';
import { createLogger } from '../src/logging/logger';
import { MemoryLogSink } from '../src/logging/memoryLogSink';
import { Session } from '../src/models/Session';
import { BRIAM_TOKEN, makeTestApp, OTP, PASSWORD } from './helpers';

const PERSONAL_NUMBER = '00012345';

interface Harness {
  gateway: Express;
  sink: MemoryLogSink;
  dataSource: DataSource;
}

/**
 * App lengkap dari createApp, yang sudah memasang requestContext dan accessLog (tugas 2.4),
 * dengan sink di memori dan klien BRIAM palsu.
 */
async function buildGateway(): Promise<Harness> {
  const sink = new MemoryLogSink();
  const { app, dataSource } = await makeTestApp({ authRateLimitMax: 100_000, logger: createLogger(sink) });
  return { gateway: app, sink, dataSource };
}

/** Beri kesempatan event 'finish' pada respons berjalan sebelum log dibaca. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Seluruh isi log kecuali ts (stempel waktu bisa kebetulan memuat deret digit). */
const logText = (entries: LogEntry[]): string =>
  entries.map(({ ts: _ts, ...rest }) => JSON.stringify(rest)).join('\n');

let harness: Harness | undefined;
afterEach(async () => {
  await harness?.dataSource.destroy();
  harness = undefined;
});

describe('Property 2: no secrets in access logs (gateway.accessLog)', () => {
  // Feature: phase5-api-gateway, Property 2: requests to /api/auth/login and /api/auth/otp that send a password, OTP, or token produce no log line containing those values
  it('never writes the password, OTP, or token sent to login and otp into any log line', async () => {
    harness = await buildGateway();
    const { gateway, sink } = harness;

    const passwordArb = fc.stringMatching(/^[A-Za-z0-9!#$%&*+=?@^_-]{12,40}$/);
    const otpArb = fc.stringMatching(/^\d{6}$/);
    const tokenArb = fc.stringMatching(/^[A-Za-z0-9._-]{12,80}$/);

    await fc.assert(
      fc.asyncProperty(passwordArb, otpArb, tokenArb, async (wrongPassword, wrongOtp, token) => {
        sink.entries.length = 0;

        // Password salah, dikirim bersama token di header Authorization.
        const bad = await request(gateway)
          .post('/api/auth/login')
          .set('Authorization', `Bearer ${token}`)
          .send({ personalNumber: PERSONAL_NUMBER, password: wrongPassword });
        expect(bad.status).toBe(401);

        // Login yang benar, lalu OTP acak. Kedua nilai ikut dicek di log.
        const login = await request(gateway)
          .post('/api/auth/login')
          .set('Authorization', `Bearer ${token}`)
          .send({ personalNumber: PERSONAL_NUMBER, password: PASSWORD });
        expect(login.status).toBe(200);

        const otp = await request(gateway)
          .post('/api/auth/otp')
          .set('Authorization', `Bearer ${token}`)
          .send({ challengeId: login.body.challengeId, otp: wrongOtp });
        expect(otp.status).toBe(wrongOtp === OTP ? 200 : 401);

        await settle();
        expect(sink.entries.filter((e) => e.event === 'http_request')).toHaveLength(3);

        const text = logText(sink.entries);
        for (const secret of [wrongPassword, PASSWORD, wrongOtp, token, BRIAM_TOKEN]) {
          expect(text).not.toContain(secret);
        }
      }),
      { numRuns: 100 },
    );
  }, 120_000);
});

describe('gateway.accessLog', () => {
  it('returns the same requestId in the error body, the X-Request-Id header, and the access log line', async () => {
    harness = await buildGateway();
    const id = 'req-abc12345';

    const res = await request(harness.gateway)
      .post('/api/auth/login')
      .set('X-Request-Id', id)
      .send({ personalNumber: PERSONAL_NUMBER, password: 'salah' });
    expect(res.status).toBe(401);
    expect(res.headers['x-request-id']).toBe(id);
    expect(res.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Personal Number, Password, atau OTP salah.',
      requestId: id,
    });

    await settle();
    const line = harness.sink.entries.find((e) => e.event === 'http_request' && e.requestId === id);
    expect(line).toMatchObject({
      level: 'warn',
      source: 'GATEWAY',
      method: 'POST',
      path: '/api/auth/login',
      status: 401,
      errorCode: 'INVALID_CREDENTIALS',
    });
    expect(line?.requestId).toBe(res.body.error.requestId);
    expect(line?.durationMs).toEqual(expect.any(Number));
  });

  it('includes requestId in the error body for unmatched routes and logs them at warn level', async () => {
    harness = await buildGateway();
    const res = await request(harness.gateway).get('/api/tidak-ada');
    expect(res.status).toBe(404);
    expect(res.body.error.requestId).toEqual(expect.any(String));

    await settle();
    const line = harness.sink.entries.find((e) => e.requestId === res.body.error.requestId);
    expect(line).toMatchObject({ level: 'warn', status: 404, errorCode: 'NOT_FOUND', path: '/api/tidak-ada' });
  });

  it('logs the path without the query string and sessionRef without the session token', async () => {
    harness = await buildGateway();
    const { gateway, sink, dataSource } = harness;

    const login = await request(gateway).post('/api/auth/login').send({ personalNumber: PERSONAL_NUMBER, password: PASSWORD });
    const otp = await request(gateway).post('/api/auth/otp').send({ challengeId: login.body.challengeId, otp: OTP });
    const accessToken: string = otp.body.accessToken;

    const profile = await request(gateway)
      .get('/api/profile?lihat=RAHASIA-QUERY')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(profile.status).toBe(200);

    await settle();
    const session = await dataSource.getRepository(Session).findOneByOrFail({});
    const line = sink.entries.find((e) => e.event === 'http_request' && e.path === '/api/profile');
    expect(line).toMatchObject({ level: 'info', status: 200, method: 'GET', sessionRef: sessionRef(session.id) });
    expect(logText(sink.entries)).not.toContain('RAHASIA-QUERY');
    expect(logText(sink.entries)).not.toContain(accessToken);
  });
});
