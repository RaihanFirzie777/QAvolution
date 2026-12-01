import { BriamError, logoutBriam, submitCredentials, submitOtp } from '../briam';

const OLD = 'OLD-SECRET-TOKEN';
const nameStep = {
  authId: 'a1',
  callbacks: [
    { type: 'NameCallback', output: [], input: [{ name: 'IDToken1', value: '' }] },
    { type: 'PasswordCallback', output: [], input: [{ name: 'IDToken2', value: '' }] },
  ],
};
const otpStep = {
  authId: 'a2',
  callbacks: [{ type: 'PasswordCallback', output: [], input: [{ name: 'IDToken1', value: '' }] }],
};
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json });

let fetchMock: jest.Mock;
let spies: jest.SpyInstance[];

beforeEach(() => {
  fetchMock = jest.fn();
  (global as any).fetch = fetchMock;
  spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  const logged = JSON.stringify(spies.map((s) => s.mock.calls));
  expect(logged).not.toContain(OLD);
  jest.restoreAllMocks();
});

describe('logoutBriam', () => {
  it('POSTs the logout URL with the token header', async () => {
    fetchMock.mockResolvedValue(ok({}));
    await logoutBriam(OLD);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://am.bri.co.id/openam/json/realms/root/sessions?_action=logout');
    expect(init.method).toBe('POST');
    expect(init.headers.iPlanetDirectoryPro).toBe(OLD);
    expect(init.headers['Accept-API-Version']).toBe('resource=3.1, protocol=1.0');
    expect(init.credentials).toBe('omit');
    expect(init.body).toBe('{}');
  });

  it('does nothing for empty or mock tokens', async () => {
    await logoutBriam('');
    await logoutBriam('mock-token-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resolves when fetch rejects or returns 500', async () => {
    fetchMock.mockRejectedValueOnce(new Error(`network ${OLD}`));
    await expect(logoutBriam(OLD)).resolves.toBeUndefined();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    await expect(logoutBriam(OLD)).resolves.toBeUndefined();
  });
});

describe('submitCredentials with a stale SSO session', () => {
  it('logs the old session out, restarts, and requires credentials', async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ tokenId: OLD, successUrl: '/x' })) // initial POST
      .mockResolvedValueOnce(ok({})) // logout
      .mockResolvedValueOnce(ok(nameStep)) // restart
      .mockResolvedValueOnce(ok(otpStep)); // filled credentials
    const r = await submitCredentials('1', 'x');
    expect(r.status).toBe('otp_required');
    expect(fetchMock.mock.calls[1][0]).toContain('/sessions?_action=logout');
    expect(fetchMock.mock.calls[1][1].headers.iPlanetDirectoryPro).toBe(OLD);
    expect(fetchMock.mock.calls[2][0]).toContain('/authenticate');
    expect(fetchMock.mock.calls[2][1].credentials).toBe('omit');
  });

  it('rejects when the restart still returns a tokenId', async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ tokenId: OLD }))
      .mockResolvedValueOnce(ok({}))
      .mockResolvedValueOnce(ok({ tokenId: OLD }));
    const p = submitCredentials('1', 'x');
    await expect(p).rejects.toBeInstanceOf(BriamError);
    await expect(p).rejects.toThrow('Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.');
  });
});

describe('normal flow', () => {
  it('callbacks -> credentials -> OTP step -> token', async () => {
    fetchMock
      .mockResolvedValueOnce(ok(nameStep))
      .mockResolvedValueOnce(ok(otpStep))
      .mockResolvedValueOnce(ok({ tokenId: 'NEW', successUrl: '/s' }));
    const r = await submitCredentials('1', 'x');
    expect(r.status).toBe('otp_required');
    const filledBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(filledBody.callbacks[0].input[0].value).toBe('1');
    expect(filledBody.callbacks[1].input[0].value).toBe('x');
    if (r.status !== 'otp_required') throw new Error('unreachable');
    const t = await submitOtp(r.session, '123456');
    expect(t.tokenId).toBe('NEW');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
