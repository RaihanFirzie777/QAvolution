import { BriamAuthError, BriamClient, BriamPendingStep, BriamUnavailableError } from './briamClient';

type Callback = {
  type: string;
  output?: { name: string; value: unknown }[];
  input: { name: string; value: unknown }[];
  _id?: number;
};
type AuthStep = { authId: string; callbacks: Callback[] };
type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 10_000;
const INPUT_CALLBACKS = new Set(['NameCallback', 'PasswordCallback', 'StringAttributeInputCallback']);

/** Isi callback input (Name/Password/...) berurutan; callback lain (Text/Confirmation) dibiarkan. */
function fillCallbacks(step: AuthStep, values: string[]): AuthStep {
  let i = 0;
  const callbacks = step.callbacks.map((cb) => {
    if (INPUT_CALLBACKS.has(cb.type) && i < values.length) {
      return { ...cb, input: [{ name: cb.input[0].name, value: values[i++] }] };
    }
    return cb;
  });
  return { ...step, callbacks };
}

const isAuthStep = (j: any): j is AuthStep => typeof j?.authId === 'string' && Array.isArray(j.callbacks);

/** Klien OpenAM REST. Token dan password tidak pernah dicatat di log atau dimasukkan ke pesan galat. */
export class HttpBriamClient implements BriamClient {
  constructor(
    private readonly baseUrl: string,
    private readonly realm: string,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
  ) {}

  private get realmUrl(): string {
    return `${this.baseUrl}/json/realms/${encodeURIComponent(this.realm)}`;
  }

  private async request(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new BriamUnavailableError('network');
    }
  }

  private async authenticate(body?: unknown): Promise<any> {
    const res = await this.request(`${this.realmUrl}/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-API-Version': 'resource=2.0, protocol=1.0' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 || res.status === 403) throw new BriamAuthError('rejected');
    if (!res.ok) throw new BriamUnavailableError(`status ${res.status}`);
    try {
      return await res.json();
    } catch {
      throw new BriamUnavailableError('bad body');
    }
  }

  async startLogin(personalNumber: string, password: string): Promise<BriamPendingStep> {
    let first = await this.authenticate();
    if (first?.tokenId) {
      // Sesi SSO lama masih aktif: akhiri, lalu mulai ulang. Bukan login yang sah.
      await this.logout(first.tokenId);
      first = await this.authenticate();
      if (first?.tokenId) {
        await this.logout(first.tokenId);
        throw new BriamUnavailableError('stale session');
      }
    }
    if (!isAuthStep(first) || !first.callbacks.some((c) => c.type === 'NameCallback')) {
      throw new BriamUnavailableError('unexpected first step');
    }
    const next = await this.authenticate(fillCallbacks(first, [personalNumber, password]));
    if (next?.tokenId) {
      // Alur wajib memakai OTP; token tanpa OTP tidak diterima.
      await this.logout(next.tokenId);
      throw new BriamUnavailableError('otp step skipped');
    }
    if (!isAuthStep(next)) throw new BriamUnavailableError('unexpected otp step');
    return next;
  }

  async completeOtp(pending: BriamPendingStep, otp: string): Promise<string> {
    if (!isAuthStep(pending)) throw new BriamUnavailableError('bad pending step');
    const out = await this.authenticate(fillCallbacks(pending, [otp]));
    if (typeof out?.tokenId !== 'string' || out.tokenId === '') throw new BriamAuthError('otp rejected');
    return out.tokenId;
  }

  async logout(tokenId: string): Promise<void> {
    if (!tokenId) return;
    try {
      await this.request(`${this.realmUrl}/sessions?_action=logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-API-Version': 'resource=3.1, protocol=1.0',
          iPlanetDirectoryPro: tokenId,
        },
        body: '{}',
      });
    } catch {
      /* best effort */
    }
  }

  async fetchDisplayName(tokenId: string): Promise<string | null> {
    if (!tokenId) return null;
    const headers = {
      'Content-Type': 'application/json',
      'Accept-API-Version': 'resource=2.0, protocol=1.0',
      iPlanetDirectoryPro: tokenId,
    };
    try {
      const idRes = await this.request(`${this.realmUrl}/users?_action=idFromSession`, {
        method: 'POST',
        headers,
        body: '{}',
      });
      if (!idRes.ok) return null;
      const idJson = (await idRes.json()) as Record<string, unknown>;
      const id = typeof idJson.id === 'string' && idJson.id !== '' ? idJson.id : idJson._id;
      if (typeof id !== 'string' || id === '') return null;
      const userRes = await this.request(`${this.realmUrl}/users/${encodeURIComponent(id)}`, { method: 'GET', headers });
      if (!userRes.ok) return null;
      return extractDisplayName(await userRes.json());
    } catch {
      return null;
    }
  }
}

const attr = (v: unknown): string => {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === 'string' ? x.trim() : '';
};

/** Nilai pertama yang tidak kosong dari cn, displayName, atau givenName + sn. */
export function extractDisplayName(record: unknown): string | null {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return null;
  const r = record as Record<string, unknown>;
  const direct = attr(r.cn) || attr(r.displayName);
  if (direct) return direct;
  const full = [attr(r.givenName), attr(r.sn)].filter(Boolean).join(' ');
  return full || null;
}
