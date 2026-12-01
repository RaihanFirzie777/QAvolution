/**
 * Bug fix A, B, C, E (spec: qavolution-code-review-bugfix)
 *
 * Property 1: Bug Condition - logout tahan error, timeout request,
 *             klasifikasi callback OTP, validasi sesi.
 * Property 2: Preservation - perilaku di luar kondisi bug tidak berubah.
 *
 * **Validates: Requirements 2.1, 2.2, 2.3, 2.5, 3.1, 3.2, 3.3, 3.5**
 */
import fc from 'fast-check';
import * as SecureStore from 'expo-secure-store';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// Uji jalur BRIAM asli, bukan mode demo.
jest.mock('../constants/config', () => ({ ...jest.requireActual('../constants/config'), USE_MOCK_BRIAM: false }));

import { clearSessionQuietly, loadSession, Session } from '../utils/tokenStorage';
import { BriamError, REQUEST_TIMEOUT_MS, submitCredentials, submitOtp } from '../services/briam';

const store = SecureStore as jest.Mocked<typeof SecureStore>;

type Cb = { type: string; output: { name: string; value: unknown }[]; input: { name: string; value: unknown }[] };
const cb = (type: string, prompt: string): Cb => ({
  type,
  output: [{ name: 'prompt', value: prompt }],
  input: [{ name: `IDToken_${type}`, value: '' }],
});
const credentialStep = () => ({ authId: 'auth-1', callbacks: [cb('NameCallback', 'User Name'), cb('PasswordCallback', 'Password')] });
const otpStep = () => ({ authId: 'auth-2', callbacks: [cb('PasswordCallback', 'OTP')] });

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as unknown as Response;
}

const fetchMock = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  (globalThis as any).fetch = fetchMock;
});

// ---------------- Bug A: logout ----------------
describe('Bug A: logout tahan error SecureStore', () => {
  it('clearSessionQuietly tidak melempar saat deleteItemAsync gagal', async () => {
    store.deleteItemAsync.mockRejectedValueOnce(new Error('keystore unavailable'));
    await expect(clearSessionQuietly()).resolves.toBeUndefined();
    expect(store.deleteItemAsync).toHaveBeenCalledTimes(1);
  });

  it('preservation 3.1: logout sukses tetap menghapus sesi', async () => {
    store.deleteItemAsync.mockResolvedValueOnce(undefined);
    await expect(clearSessionQuietly()).resolves.toBeUndefined();
    expect(store.deleteItemAsync).toHaveBeenCalledWith('qavolution.session');
  });
});

// ---------------- Bug B: timeout ----------------
describe('Bug B: request BRIAM punya timeout', () => {
  afterEach(() => jest.useRealTimers());

  it('fetch yang tidak pernah merespons berakhir dengan BriamError timeout', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(() => new Promise(() => {}));
    let error: unknown = 'pending';
    submitCredentials('12345678', 'pw').catch((e) => (error = e));
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 1000);
    expect(error).toBeInstanceOf(BriamError);
    expect((error as BriamError).message).toMatch(/timeout/i);
  });

  it('fetch menerima AbortSignal agar koneksi benar-benar dibatalkan', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, credentialStep()));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { tokenId: 't' }));
    await submitCredentials('12345678', 'pw');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].signal).toBeDefined();
  });

  it('preservation 3.2: respons 401 dan pesan server tetap sama', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 400, max: 599 }),
        fc.option(fc.string({ minLength: 1 }), { nil: undefined }),
        async (status, message) => {
          fetchMock.mockReset();
          fetchMock.mockResolvedValueOnce(jsonResponse(status, message === undefined ? {} : { message }));
          const err = await submitCredentials('12345678', 'pw').catch((e) => e);
          expect(err).toBeInstanceOf(BriamError);
          const expected =
            status === 401 ? 'Personal Number, Password, atau OTP salah.' : message ?? `Permintaan gagal (${status}).`;
          expect(err.message).toBe(expected);
        },
      ),
      { numRuns: 50 },
    );
  });
});

// ---------------- Bug C: klasifikasi OTP ----------------
describe('Bug C: hanya callback OTP yang membuka langkah OTP', () => {
  it('respons kredensial yang diulang (NameCallback + PasswordCallback) tidak dianggap OTP', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, credentialStep()));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, credentialStep()));
    await expect(submitCredentials('12345678', 'pw')).rejects.toBeInstanceOf(BriamError);
  });

  it('respons awal tanpa NameCallback tidak dilewati tanpa mengirim kredensial', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, otpStep()));
    await expect(submitCredentials('12345678', 'pw')).rejects.toBeInstanceOf(BriamError);
  });

  it('daftar callback acak yang berisi NameCallback tidak pernah menghasilkan otp_required', async () => {
    const types = fc.constantFrom('NameCallback', 'PasswordCallback', 'StringAttributeInputCallback', 'TextOutputCallback');
    await fc.assert(
      fc.asyncProperty(fc.array(types, { maxLength: 4 }), async (extra) => {
        fetchMock.mockReset();
        fetchMock.mockResolvedValueOnce(jsonResponse(200, credentialStep()));
        fetchMock.mockResolvedValueOnce(
          jsonResponse(200, { authId: 'a', callbacks: [cb('NameCallback', 'User Name'), ...extra.map((t) => cb(t, 'x'))] }),
        );
        const res = await submitCredentials('12345678', 'pw').catch((e) => e);
        expect(res).toBeInstanceOf(BriamError);
      }),
      { numRuns: 30 },
    );
  });

  it('preservation 3.3: callback OTP membuka langkah OTP, OTP benar menghasilkan tokenId', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, credentialStep()));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, otpStep()));
    const res = await submitCredentials('12345678', 'pw');
    expect(res.status).toBe('otp_required');

    const sentCreds = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(sentCreds.callbacks.map((c: Cb) => c.input[0].value)).toEqual(['12345678', 'pw']);

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { tokenId: 'sso-token', realm: '/' }));
    if (res.status !== 'otp_required') throw new Error('unreachable');
    await expect(submitOtp(res.session, '123456')).resolves.toMatchObject({ tokenId: 'sso-token' });
  });

  it('langkah TOTP asli BRIAM (header "Verifikasi TOTP", NameCallback "Enter verification code") membuka langkah OTP', async () => {
    const totpStep = {
      authId: 'auth-3',
      header: 'Verifikasi TOTP',
      callbacks: [
        cb('NameCallback', 'Enter verification code'),
        { type: 'ConfirmationCallback', output: [{ name: 'prompt', value: '' }], input: [{ name: 'IDToken2', value: 0 }] },
      ],
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, credentialStep()));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, totpStep));
    const res = await submitCredentials('12345678', 'pw');
    expect(res.status).toBe('otp_required');
    if (res.status !== 'otp_required') throw new Error('unreachable');

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { tokenId: 'sso-token' }));
    await expect(submitOtp(res.session, '123456')).resolves.toMatchObject({ tokenId: 'sso-token' });
    const sent = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(sent.callbacks[0].input[0].value).toBe('123456');
  });

  it('preservation 3.3: OTP salah yang diminta ulang tetap memberi pesan lama', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, otpStep()));
    await expect(submitOtp(otpStep() as any, '000000')).rejects.toThrow('OTP tidak valid atau diminta ulang.');
  });
});

// ---------------- Bug E: validasi sesi ----------------
describe('Bug E: loadSession menolak data sesi tidak valid', () => {
  const invalidRaw = ['{', 'null', '[]', '"teks"', '42', '{"personalNumber":"1"}', '{"personalNumber":"1","tokenId":"","loginAt":"x"}'];

  it.each(invalidRaw)('nilai %s menghasilkan null dan sesi dihapus', async (raw) => {
    store.getItemAsync.mockResolvedValueOnce(raw);
    store.deleteItemAsync.mockResolvedValueOnce(undefined);
    await expect(loadSession()).resolves.toBeNull();
    expect(store.deleteItemAsync).toHaveBeenCalledTimes(1);
  });

  it('objek sesi acak dengan field hilang/salah tipe ditolak', async () => {
    const field = fc.oneof(fc.constant(undefined), fc.constant(''), fc.integer(), fc.constant(null));
    await fc.assert(
      fc.asyncProperty(
        fc.record({ personalNumber: fc.oneof(field, fc.string({ minLength: 1 })), tokenId: field, loginAt: fc.string() }),
        async (obj) => {
          store.getItemAsync.mockResolvedValueOnce(JSON.stringify(obj));
          store.deleteItemAsync.mockResolvedValueOnce(undefined);
          await expect(loadSession()).resolves.toBeNull();
        },
      ),
      { numRuns: 50 },
    );
  });

  it('gagal menghapus sesi rusak tidak membuat loadSession melempar', async () => {
    store.getItemAsync.mockResolvedValueOnce('{');
    store.deleteItemAsync.mockRejectedValueOnce(new Error('keystore unavailable'));
    await expect(loadSession()).resolves.toBeNull();
  });

  it('preservation 3.5: sesi valid dimuat apa adanya', async () => {
    const nonEmpty = fc.string({ minLength: 1 });
    await fc.assert(
      fc.asyncProperty(fc.record({ personalNumber: nonEmpty, tokenId: nonEmpty, loginAt: nonEmpty }), async (s: Session) => {
        store.getItemAsync.mockResolvedValueOnce(JSON.stringify(s));
        await expect(loadSession()).resolves.toEqual(s);
      }),
      { numRuns: 50 },
    );
    expect(store.deleteItemAsync).not.toHaveBeenCalled();
  });

  it('preservation 3.5: tidak ada sesi tersimpan menghasilkan null', async () => {
    store.getItemAsync.mockResolvedValueOnce(null);
    await expect(loadSession()).resolves.toBeNull();
    expect(store.deleteItemAsync).not.toHaveBeenCalled();
  });
});
