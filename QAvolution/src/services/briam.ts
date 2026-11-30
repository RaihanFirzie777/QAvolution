import {
  BRIAM_AUTH_SERVICE,
  BRIAM_BASE_URL,
  BRIAM_REALM_PATH,
  MOCK_CREDENTIALS,
  USE_MOCK_BRIAM,
} from '../config';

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

async function post(body?: unknown): Promise<any> {
  let res: Response;
  try {
    res = await fetch(endpoint(), {
      method: 'POST',
      headers: HEADERS,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new BriamError('Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.');
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* body kosong */
  }

  if (!res.ok) {
    if (res.status === 401) throw new BriamError('Personal Number, Password, atau OTP salah.', 401);
    throw new BriamError(json?.message ?? `Permintaan gagal (${res.status}).`, res.status);
  }
  return json;
}

function fillCallbacks(step: AuthStep, values: string[]): AuthStep {
  // Isi setiap callback input (NameCallback / PasswordCallback / dst.) berurutan.
  let i = 0;
  const callbacks = step.callbacks.map((cb) => {
    const isInput = cb.type === 'NameCallback' || cb.type === 'PasswordCallback' || cb.type === 'StringAttributeInputCallback';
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
  if (json?.authId && Array.isArray(json.callbacks)) {
    return { status: 'otp_required', session: json as AuthStep };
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
  const first: AuthStep = await post(); // minta callback awal
  if (first.callbacks?.some((c) => c.type === 'NameCallback')) {
    const filled = fillCallbacks(first, [personalNumber, password]);
    return interpret(await post(filled));
  }
  return interpret(first);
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
