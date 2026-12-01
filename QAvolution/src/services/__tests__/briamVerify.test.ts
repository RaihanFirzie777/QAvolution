import AsyncStorage from '@react-native-async-storage/async-storage';
import { BriamError, type AuthStep, type LoginStepResult } from '../briam';
import { createBriamVerifier, VERIFY_MESSAGES, type BriamVerifyDeps } from '../briamVerify';

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('../../constants/config', () => ({
  ...jest.requireActual('../../constants/config'),
  USE_MOCK_BRIAM: false,
}));

const PN = 'QA.user-01';
const PASSWORD = 'Sup3r-Secret-Pw!';
const OTP = '482913';
const TOKEN = 'SSO-TOKEN-7f3a9c';
const BRIAM_401_TEXT = 'Personal Number, Password, atau OTP salah.';
const BRIAM_OTP_TEXT = 'OTP tidak valid atau diminta ulang.';
const BRIAM_NETWORK_TEXT = 'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.';

const CHALLENGE: AuthStep = {
  authId: 'AUTH-ID-XYZ',
  callbacks: [{ type: 'PasswordCallback', output: [], input: [{ name: 'IDToken1', value: '' }] }],
};
const OTP_REQUIRED: LoginStepResult = { status: 'otp_required', session: CHALLENGE };
const VERIFIED_STEP: LoginStepResult = { status: 'success', result: { tokenId: TOKEN } };

function haystack(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

// Mencari secret dalam bentuk mentah dan dalam bentuk escape JSON.
function containsSecret(value: unknown, secret: string): boolean {
  const text = haystack(value);
  return text.includes(secret) || text.includes(JSON.stringify(secret).slice(1, -1));
}

function makeDeps() {
  return {
    submitCredentials: jest.fn().mockResolvedValue(OTP_REQUIRED),
    submitOtp: jest.fn().mockResolvedValue({ tokenId: TOKEN }),
    logoutBriam: jest.fn().mockResolvedValue(undefined),
  };
}

const asDeps = (d: ReturnType<typeof makeDeps>) => d as unknown as BriamVerifyDeps;

let consoleSpies: jest.SpyInstance[] = [];
let storageSpies: jest.SpyInstance[] = [];

beforeEach(() => {
  consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    jest.spyOn(console, m).mockImplementation(() => {}),
  );
  storageSpies = (['setItem', 'multiSet', 'mergeItem', 'multiMerge'] as const).map((m) =>
    jest.spyOn(AsyncStorage, m),
  );
});

afterEach(() => {
  const captured = [...consoleSpies, ...storageSpies].flatMap((s) => s.mock.calls);
  expect(containsSecret(captured, PASSWORD)).toBe(false);
  expect(containsSecret(captured, OTP)).toBe(false);
  expect(storageSpies.every((s) => s.mock.calls.length === 0)).toBe(true);
  jest.restoreAllMocks();
});

describe('start (step 1: Personal Number + password)', () => {
  it('maps BRIAM 401 to wrong_password and never uses the BRIAM message', async () => {
    const deps = makeDeps();
    deps.submitCredentials.mockRejectedValueOnce(new BriamError(BRIAM_401_TEXT, 401));

    const result = await createBriamVerifier(asDeps(deps)).start(PN, PASSWORD);

    expect(result).toEqual({ ok: false, reason: 'wrong_password' });
    expect(VERIFY_MESSAGES.wrong_password).toBe('Password salah');
    expect(JSON.stringify(result)).not.toContain('atau OTP salah');
    expect(deps.submitCredentials).toHaveBeenCalledWith(PN, PASSWORD);
    expect(containsSecret(result, PASSWORD)).toBe(false);
  });

  it('maps a network failure to network, not wrong_password', async () => {
    const deps = makeDeps();
    deps.submitCredentials.mockRejectedValueOnce(new BriamError(BRIAM_NETWORK_TEXT));
    const verifier = createBriamVerifier(asDeps(deps));

    expect(await verifier.start(PN, PASSWORD)).toEqual({ ok: false, reason: 'network' });

    deps.submitCredentials.mockRejectedValueOnce(new TypeError('Network request failed'));
    expect(await verifier.start(PN, PASSWORD)).toEqual({ ok: false, reason: 'network' });
  });

  it('maps an unrecognized BRIAM response to network', async () => {
    const deps = makeDeps();
    deps.submitCredentials.mockRejectedValueOnce(new BriamError('Respons BRIAM tidak dikenali.'));

    expect(await createBriamVerifier(asDeps(deps)).start(PN, PASSWORD)).toEqual({ ok: false, reason: 'network' });
  });

  it('returns the OTP challenge and does not end any session when BRIAM asks for OTP', async () => {
    const deps = makeDeps();

    const result = await createBriamVerifier(asDeps(deps)).start(PN, PASSWORD);

    expect(result).toEqual({ ok: true, stage: 'otp', challenge: CHALLENGE });
    expect(deps.logoutBriam).not.toHaveBeenCalled();
  });

  it('treats a step-1 success as verified and ends that session exactly once', async () => {
    const deps = makeDeps();
    deps.submitCredentials.mockResolvedValueOnce(VERIFIED_STEP);

    const result = await createBriamVerifier(asDeps(deps)).start(PN, PASSWORD);

    expect(result).toEqual({ ok: true, stage: 'verified' });
    expect(deps.logoutBriam).toHaveBeenCalledTimes(1);
    expect(deps.logoutBriam).toHaveBeenCalledWith(TOKEN);
  });

  it('still reports verified when logoutBriam rejects in step 1', async () => {
    const deps = makeDeps();
    deps.submitCredentials.mockResolvedValueOnce(VERIFIED_STEP);
    deps.logoutBriam.mockRejectedValueOnce(new Error(`boom ${TOKEN}`));

    expect(await createBriamVerifier(asDeps(deps)).start(PN, PASSWORD)).toEqual({ ok: true, stage: 'verified' });
  });
});

describe('finish (step 2: OTP)', () => {
  it('maps BRIAM 401 to wrong_otp and ends no session because no token was issued', async () => {
    const deps = makeDeps();
    deps.submitOtp.mockRejectedValueOnce(new BriamError(BRIAM_401_TEXT, 401));

    const result = await createBriamVerifier(asDeps(deps)).finish(CHALLENGE, OTP);

    expect(result).toEqual({ ok: false, reason: 'wrong_otp' });
    expect(VERIFY_MESSAGES.wrong_otp).toBe('Kode OTP salah');
    expect(deps.logoutBriam).not.toHaveBeenCalled();
  });

  it('maps other OTP errors to network and does not expose the BRIAM text', async () => {
    const deps = makeDeps();
    deps.submitOtp.mockRejectedValueOnce(new BriamError(BRIAM_OTP_TEXT));

    const result = await createBriamVerifier(asDeps(deps)).finish(CHALLENGE, OTP);

    expect(result).toEqual({ ok: false, reason: 'network' });
    expect(JSON.stringify(result)).not.toContain('diminta ulang');
    expect(deps.logoutBriam).not.toHaveBeenCalled();
  });

  it('on success calls logoutBriam exactly once with the obtained token', async () => {
    const deps = makeDeps();

    const result = await createBriamVerifier(asDeps(deps)).finish(CHALLENGE, OTP);

    expect(result).toEqual({ ok: true });
    expect(deps.submitOtp).toHaveBeenCalledWith(CHALLENGE, OTP);
    expect(deps.logoutBriam).toHaveBeenCalledTimes(1);
    expect(deps.logoutBriam).toHaveBeenCalledWith(TOKEN);
  });

  it('keeps the success result when logoutBriam rejects', async () => {
    const deps = makeDeps();
    deps.logoutBriam.mockRejectedValueOnce(new Error('logout down'));

    expect(await createBriamVerifier(asDeps(deps)).finish(CHALLENGE, OTP)).toEqual({ ok: true });
    expect(deps.logoutBriam).toHaveBeenCalledTimes(1);
  });
});

describe('end to end through the real briam.ts with a fake fetch', () => {
  const BRIAM_AUTHENTICATE = 'https://am.bri.co.id/openam/json/realms/root/authenticate';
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
  const reply = (status: number, body: unknown = {}) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });

  let fetchMock: jest.Mock;
  const originalFetch = global.fetch;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
  });

  afterAll(() => {
    (global as any).fetch = originalFetch;
  });

  const bodiesWithPassword = () =>
    fetchMock.mock.calls.filter(([, init]) => String(init?.body ?? '').includes(PASSWORD));

  it('returns wrong_password when BRIAM answers 401 to the password', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, nameStep))
      .mockResolvedValueOnce(reply(401, { message: BRIAM_401_TEXT }));

    const result = await createBriamVerifier().start(PN, PASSWORD);

    expect(result).toEqual({ ok: false, reason: 'wrong_password' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodiesWithPassword()).toHaveLength(1);
    expect(bodiesWithPassword()[0][0]).toBe(BRIAM_AUTHENTICATE);
    expect(containsSecret(result, PASSWORD)).toBe(false);
  });

  it('returns network when the password request fails at the transport layer', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, nameStep)).mockRejectedValueOnce(new TypeError('offline'));

    expect(await createBriamVerifier().start(PN, PASSWORD)).toEqual({ ok: false, reason: 'network' });
  });

  it('returns network when BRIAM answers with an unrecognized body', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, nameStep)).mockResolvedValueOnce(reply(200, { unexpected: true }));

    expect(await createBriamVerifier().start(PN, PASSWORD)).toEqual({ ok: false, reason: 'network' });
  });

  it('verifies password and OTP, then logs out the issued token once', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, nameStep)) // callbacks
      .mockResolvedValueOnce(reply(200, otpStep)) // password accepted, OTP requested
      .mockResolvedValueOnce(reply(200, { tokenId: TOKEN })) // OTP accepted
      .mockResolvedValueOnce(reply(200, {})); // logout

    const verifier = createBriamVerifier();
    const started = await verifier.start(PN, PASSWORD);
    expect(started).toEqual({ ok: true, stage: 'otp', challenge: otpStep });
    if (!started.ok || started.stage !== 'otp') throw new Error('expected OTP stage');

    const finished = await verifier.finish(started.challenge, OTP);

    expect(finished).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const logout = fetchMock.mock.calls[3];
    expect(logout[0]).toContain('/sessions?_action=logout');
    expect(logout[1].headers.iPlanetDirectoryPro).toBe(TOKEN);
    expect(bodiesWithPassword()).toHaveLength(1);
    expect(String(logout[1].body)).not.toContain(OTP);
    expect(containsSecret(finished, OTP)).toBe(false);
  });

  it('returns wrong_otp on a 401 to the OTP and sends no logout', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, nameStep))
      .mockResolvedValueOnce(reply(200, otpStep))
      .mockResolvedValueOnce(reply(401, {}));

    const verifier = createBriamVerifier();
    const started = await verifier.start(PN, PASSWORD);
    if (!started.ok || started.stage !== 'otp') throw new Error('expected OTP stage');

    expect(await verifier.finish(started.challenge, OTP)).toEqual({ ok: false, reason: 'wrong_otp' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('returns network when the OTP request fails at the transport layer', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, nameStep))
      .mockResolvedValueOnce(reply(200, otpStep))
      .mockRejectedValueOnce(new TypeError('offline'));

    const verifier = createBriamVerifier();
    const started = await verifier.start(PN, PASSWORD);
    if (!started.ok || started.stage !== 'otp') throw new Error('expected OTP stage');

    expect(await verifier.finish(started.challenge, OTP)).toEqual({ ok: false, reason: 'network' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
