import request from 'supertest';
import { DataSource } from 'typeorm';
import { Session } from '../src/models/Session';
import { BRIAM_TOKEN, FakeBriamClient, makeTestApp, OTP, PASSWORD } from './helpers';

type Ctx = Awaited<ReturnType<typeof makeTestApp>>;
let ctx: Ctx;
let ds: DataSource;
let clock = new Date('2025-01-01T00:00:00Z');

beforeEach(async () => {
  clock = new Date('2025-01-01T00:00:00Z');
  ctx = await makeTestApp({ now: () => clock });
  ds = ctx.dataSource;
});
afterEach(async () => {
  await ds.destroy();
  jest.restoreAllMocks();
});

const login = (app: Ctx['app'], password = PASSWORD) =>
  request(app).post('/api/auth/login').send({ personalNumber: '00012345', password });
const otp = (app: Ctx['app'], challengeId: string, code = OTP) =>
  request(app).post('/api/auth/otp').send({ challengeId, otp: code });

async function fullLogin(app: Ctx['app']) {
  const l = await login(app);
  const o = await otp(app, l.body.challengeId);
  return o.body.accessToken as string;
}

describe('auth flow', () => {
  it('health', async () => {
    const r = await request(ctx.app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: 'ok' });
  });

  it('login -> otp -> profile', async () => {
    const l = await login(ctx.app);
    expect(l.status).toBe(200);
    expect(l.body).toEqual({ challengeId: expect.any(String), next: 'otp' });
    expect(JSON.stringify(l.body)).not.toContain('authId');

    const o = await otp(ctx.app, l.body.challengeId);
    expect(o.status).toBe(200);
    expect(o.body.expiresIn).toBe(8 * 3600);
    expect(o.body.user).toEqual({ id: expect.any(String), personalNumber: '00012345', displayName: 'Budi Santoso' });
    expect(JSON.stringify(o.body)).not.toContain(BRIAM_TOKEN);

    const p = await request(ctx.app).get('/api/profile').set('Authorization', `Bearer ${o.body.accessToken}`);
    expect(p.status).toBe(200);
    expect(p.body).toEqual({
      id: o.body.user.id,
      personalNumber: '00012345',
      displayName: 'Budi Santoso',
      lastLoginAt: clock.toISOString(),
    });
    expect(JSON.stringify(p.body)).not.toContain(BRIAM_TOKEN);
  });

  it('second login reuses the same user', async () => {
    await fullLogin(ctx.app);
    await fullLogin(ctx.app);
    expect(await ds.getRepository('User').count()).toBe(1);
    expect(await ds.getRepository(Session).count()).toBe(2);
  });

  it('wrong password gives 401', async () => {
    const r = await login(ctx.app, 'salah');
    expect(r.status).toBe(401);
    expect(r.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Personal Number, Password, atau OTP salah.',
      requestId: expect.any(String),
    });
  });

  it('wrong OTP gives 401 and the challenge cannot be retried', async () => {
    const l = await login(ctx.app);
    const bad = await otp(ctx.app, l.body.challengeId, '000000');
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    const retry = await otp(ctx.app, l.body.challengeId);
    expect(retry.status).toBe(401);
    expect(retry.body.error.code).toBe('CHALLENGE_INVALID');
  });

  it('reused challengeId is rejected', async () => {
    const l = await login(ctx.app);
    expect((await otp(ctx.app, l.body.challengeId)).status).toBe(200);
    const again = await otp(ctx.app, l.body.challengeId);
    expect(again.status).toBe(401);
    expect(again.body.error.code).toBe('CHALLENGE_INVALID');
  });

  it('expired challengeId is rejected', async () => {
    const l = await login(ctx.app);
    clock = new Date(clock.getTime() + 5 * 60_000 + 1000);
    const r = await otp(ctx.app, l.body.challengeId);
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('CHALLENGE_INVALID');
  });

  it('unknown challengeId is rejected', async () => {
    const r = await otp(ctx.app, '3b241101-e2bb-4255-8caf-4136c566a962');
    expect(r.status).toBe(401);
  });

  it('profile without token or with bad token gives 401', async () => {
    const none = await request(ctx.app).get('/api/profile');
    expect(none.status).toBe(401);
    expect(none.body.error).toEqual({
      code: 'SESSION_INVALID',
      message: 'Sesi tidak valid, silakan login ulang.',
      requestId: expect.any(String),
    });
    const bad = await request(ctx.app).get('/api/profile').set('Authorization', 'Bearer not.a.jwt');
    expect(bad.status).toBe(401);
  });

  it('JWT with a non-HS256 algorithm (alg none) is rejected', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'x', sid: 'y' })}.`;
    const r = await request(ctx.app).get('/api/profile').set('Authorization', `Bearer ${forged}`);
    expect(r.status).toBe(401);
  });

  it('token stops working after logout, and BRIAM logout is called', async () => {
    const token = await fullLogin(ctx.app);
    const out = await request(ctx.app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(out.status).toBe(204);
    expect((ctx.briam as FakeBriamClient).loggedOut).toEqual([BRIAM_TOKEN]);
    const p = await request(ctx.app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    expect(p.status).toBe(401);
  });

  it('expired session is rejected', async () => {
    const token = await fullLogin(ctx.app);
    clock = new Date(clock.getTime() + 9 * 3600 * 1000);
    const p = await request(ctx.app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    expect(p.status).toBe(401);
  });

  it('DTO validation errors give 400', async () => {
    const a = await request(ctx.app).post('/api/auth/login').send({ personalNumber: '' });
    expect(a.status).toBe(400);
    expect(a.body.error.code).toBe('VALIDATION_ERROR');
    const l = await login(ctx.app);
    const b = await otp(ctx.app, l.body.challengeId, '12ab');
    expect(b.status).toBe(400);
    const c = await otp(ctx.app, 'bukan-uuid');
    expect(c.status).toBe(400);
    const d = await request(ctx.app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(d.status).toBe(400);
    expect(JSON.stringify(d.body)).not.toMatch(/stack|at /);
  });

  it('never logs tokens or passwords', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation());
    const token = await fullLogin(ctx.app);
    await request(ctx.app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    await login(ctx.app, 'salah');
    await request(ctx.app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    for (const secret of [token, BRIAM_TOKEN, PASSWORD, 'salah']) expect(logged).not.toContain(secret);
  });
});
