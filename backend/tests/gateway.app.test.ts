import request from 'supertest';
import { DataSource } from 'typeorm';
import { createLogger } from '../src/logging/logger';
import { MemoryLogSink } from '../src/logging/memoryLogSink';
import { LogEntry } from '../src/logging/logEntry';
import { makeTestApp, PASSWORD } from './helpers';

let ds: DataSource;
let sink: MemoryLogSink;

afterEach(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

/** Log is written on response 'finish', which can land just after supertest resolves. */
async function waitForEntry(
  predicate: (e: LogEntry) => boolean,
  timeoutMs = 1000,
): Promise<LogEntry | undefined> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = sink.entries.find(predicate);
    if (found || Date.now() > deadline) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function buildApp(authRateLimitMax: number) {
  sink = new MemoryLogSink();
  const ctx = await makeTestApp({ logger: createLogger(sink), authRateLimitMax });
  ds = ctx.dataSource;
  return ctx.app;
}

describe('gateway wiring in createApp', () => {
  it('gives a rate-limited request an X-Request-Id and an http_request line with status 429 and the same requestId', async () => {
    const app = await buildApp(2);
    const id = 'ratelimit-req-01';
    const login = () =>
      request(app).post('/api/auth/login').send({ personalNumber: '00012345', password: 'salah' });

    await login();
    await login();
    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Request-Id', id)
      .send({ personalNumber: '00012345', password: PASSWORD });

    expect(res.status).toBe(429);
    expect(res.headers['x-request-id']).toBe(id);
    expect(res.body.error).toMatchObject({ code: 'TOO_MANY_REQUESTS', requestId: id });

    const line = await waitForEntry((e) => e.event === 'http_request' && e.requestId === id);
    expect(line).toMatchObject({
      source: 'GATEWAY',
      level: 'warn',
      method: 'POST',
      path: '/api/auth/login',
      status: 429,
      requestId: id,
    });
  });

  it('writes exactly one info http_request line for a normal /api/health request', async () => {
    const app = await buildApp(1000);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    const id = res.headers['x-request-id'];
    expect(id).toEqual(expect.any(String));

    const line = await waitForEntry((e) => e.requestId === id);
    expect(line).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const lines = sink.entries.filter((e) => e.path === '/api/health');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'info',
      event: 'http_request',
      method: 'GET',
      path: '/api/health',
      status: 200,
      requestId: id,
    });
  });
});
