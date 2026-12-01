import {
  BRIAM_AUTH_SERVICE,
  BRIAM_BASE_URL,
  BRIAM_REALM_PATH,
  MOCK_CREDENTIALS,
  USE_MOCK_BRIAM,
} from '../constants/config';

/**
 * Klien autentikasi OpenAM (BRIAM) via REST /json/authenticate.
 * Alur: (1) kirim Personal Number + Password, (2) server meminta OTP,
 * (3) kirim OTP dari authenticator -> server mengembalikan tokenId (SSO token).
 */

type Callback = {
  type: string;
  output: { name: string; value: unknown }[];
  input: { name: string; value: unknown }[];
  _id?: number;
};

type AuthStep = {
  authId: string;
  callbacks: Callback[];
  stage?: string;
  header?: string;
  template?: string;
};

export type AuthSuccess = { tokenId: string; successUrl?: string; realm?: string };

export type LoginStepResult =
  | { status: 'otp_required'; session: AuthStep }
  | { status: 'success'; result: AuthSuccess };

export class BriamError extends Error {
  constructor(message: string, public code?: number) {
    super(message);
  }
}

const HEADERS = {
  'Content-Type': 'application/json',
  'Accept-API-Version': 'resource=2.0, protocol=1.0',
};

function endpoint(): string {
  const q = BRIAM_AUTH_SERVICE ? `?authIndexType=service&authIndexValue=${encodeURIComponent(BRIAM_AUTH_SERVICE)}` : '';
  return `${BRIAM_BASE_URL}${BRIAM_REALM_PATH}${q}`;
}

/** Batas waktu satu request ke BRIAM (termasuk membaca body respons). */
export const REQUEST_TIMEOUT_MS = 15000;

const TIMEOUT_MESSAGE = 'Koneksi ke BRIAM timeout. Periksa koneksi/VPN Anda.';

async function post(body?: unknown): Promise<any> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Promise.race memastikan request berhenti walau fetch tidak menghormati AbortSignal.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new BriamError(TIMEOUT_MESSAGE));
    }, REQUEST_TIMEOUT_MS);
  });
  timeout.catch(() => {}); // cegah unhandled rejection jika tidak sedang di-await

  try {
    let res: Response;
    try {
      res = await Promise.race([
        fetch(endpoint(), {
          method: 'POST',
          headers: HEADERS,
          body: body ? JSON.stringify(body) : undefined,
          // Jangan kirim/simpan cookie SSO (iPlanetDirectoryPro) dari cookie jar native.
          credentials: 'omit',
          signal: controller.signal,
        }),
        timeout,
      ]);
    } catch (e) {
      if (e instanceof BriamError || controller.signal.aborted) throw new BriamError(TIMEOUT_MESSAGE);
      throw new BriamError('Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.');
    }

    let json: any = null;
    try {
      json = await Promise.race([res.json(), timeout]);
    } catch (e) {
      if (e instanceof BriamError || controller.signal.aborted) throw new BriamError(TIMEOUT_MESSAGE);
      /* body kosong */
    }

    if (!res.ok) {
      if (res.status === 401) throw new BriamError('Personal Number, Password, atau OTP salah.', 401);
      throw new BriamError(json?.message ?? `Permintaan gagal (${res.status}).`, res.status);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

const INPUT_CALLBACK_TYPES = ['NameCallback', 'PasswordCallback', 'StringAttributeInputCallback'];

const isInputCallback = (cb: Callback) => INPUT_CALLBACK_TYPES.includes(cb.type);

function hasNameCallback(step: { callbacks?: Callback[] }): boolean {
  return Array.isArray(step?.callbacks) && step.callbacks.some((c) => c.type === 'NameCallback');
}

/**
 * Langkah OTP: ada callback input, tetapi tidak meminta nama pengguna lagi.
 * Respons yang masih berisi NameCallback berarti BRIAM meminta kredensial ulang.
 * TODO: konfirmasi bentuk callback OTP dengan respons BRIAM asli.
 */
// BRIAM menampilkan langkah TOTP dengan header "Verifikasi TOTP" dan NameCallback
// berprompt "Enter verification code" (respons asli yang teramati).
const OTP_HINT = /totp|otp|verification code|kode verifikasi|one[- ]?time/i;

function promptOf(cb: Callback): string {
  return String(cb.output?.find((o) => o.name === 'prompt')?.value ?? '');
}

function hasOtpCallback(step: { callbacks?: Callback[]; header?: string }): boolean {
  if (!Array.isArray(step?.callbacks) || !step.callbacks.some(isInputCallback)) return false;
  if (!hasNameCallback(step)) return true;
  // Ada NameCallback: OTP hanya jika header atau prompt-nya jelas meminta kode verifikasi.
  return (
    OTP_HINT.test(step.header ?? '') ||
    step.callbacks.some((c) => c.type === 'NameCallback' && OTP_HINT.test(promptOf(c)))
  );
}

function fillCallbacks(step: AuthStep, values: string[]): AuthStep {
  // Isi setiap callback input (NameCallback / PasswordCallback / dst.) berurutan.
  let i = 0;
  const callbacks = step.callbacks.map((cb) => {
    const isInput = isInputCallback(cb);
    if (isInput && i < values.length) {
      return { ...cb, input: [{ name: cb.input[0].name, value: values[i++] }] };
    }
    return cb;
  });
  return { ...step, callbacks };
}

function interpret(json: any): LoginStepResult {
  if (json?.tokenId) {
    return { status: 'success', result: { tokenId: json.tokenId, successUrl: json.successUrl, realm: json.realm } };
  }
  if (json?.authId && hasOtpCallback(json)) {
    return { status: 'otp_required', session: json as AuthStep };
  }
  if (json?.authId && hasNameCallback(json)) {
    throw new BriamError('Login ditolak BRIAM. Periksa Personal Number dan Password, lalu coba lagi.');
  }
  throw new BriamError('Respons BRIAM tidak dikenali.');
}

// ---------- Mode demo (tanpa koneksi ke BRIAM) ----------
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mockCredentials(personalNumber: string, password: string): Promise<LoginStepResult> {
  await delay(900);
  if (personalNumber !== MOCK_CREDENTIALS.personalNumber || password !== MOCK_CREDENTIALS.password) {
    throw new BriamError('Personal Number atau Password salah.', 401);
  }
  return {
    status: 'otp_required',
    session: {
      authId: 'mock-auth-id',
      stage: 'OTP',
      callbacks: [{ type: 'PasswordCallback', output: [{ name: 'prompt', value: 'OTP' }], input: [{ name: 'IDToken1', value: '' }] }],
    },
  };
}

async function mockOtp(otp: string): Promise<AuthSuccess> {
  await delay(900);
  if (otp !== MOCK_CREDENTIALS.otp) throw new BriamError('Kode OTP salah.', 401);
  return { tokenId: `mock-token-${Date.now()}`, realm: '/' };
}

/** Langkah 1: Personal Number + Password. */
export async function submitCredentials(personalNumber: string, password: string): Promise<LoginStepResult> {
  if (USE_MOCK_BRIAM) return mockCredentials(personalNumber, password);
  let first: any = await post(); // minta callback awal
  if (first?.tokenId) {
    // Sesi SSO lama masih aktif: akhiri, lalu mulai ulang. Jangan pernah dianggap login sukses.
    await logoutBriam(first.tokenId);
    first = await post();
  }
  if (!first?.authId || !hasNameCallback(first)) {
    // Kredensial belum terkirim, jadi jangan lompat ke langkah OTP.
    throw new BriamError('Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.');
  }
  const filled = fillCallbacks(first as AuthStep, [personalNumber, password]);
  return interpret(await post(filled));
}

/** Akhiri sesi SSO di server BRIAM. Tidak pernah melempar error dan tidak mencatat token. */
export async function logoutBriam(tokenId: string): Promise<void> {
  if (USE_MOCK_BRIAM || !tokenId || tokenId.startsWith('mock-')) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    await fetch(`${BRIAM_BASE_URL}${BRIAM_REALM_PATH.replace(/\/authenticate$/, '/sessions')}?_action=logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept-API-Version': 'resource=3.1, protocol=1.0',
        iPlanetDirectoryPro: tokenId,
      },
      body: '{}',
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch {
    /* abaikan: logout lokal tetap dilakukan */
  } finally {
    clearTimeout(timer);
  }
}

/** Langkah 2: OTP dari authenticator. */
export async function submitOtp(session: AuthStep, otp: string): Promise<AuthSuccess> {
  if (USE_MOCK_BRIAM) return mockOtp(otp);
  const filled = fillCallbacks(session, [otp]);
  const out = interpret(await post(filled));
  if (out.status !== 'success') throw new BriamError('OTP tidak valid atau diminta ulang.');
  return out.result;
}

export type { AuthStep };
