import AsyncStorage from '@react-native-async-storage/async-storage';
import fc from 'fast-check';
import * as SecureStore from 'expo-secure-store';
import { BriamError, type AuthStep, type LoginStepResult } from '../briam';
import { createBriamVerifier, type BriamVerifyDeps } from '../briamVerify';

jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('../../constants/config', () => ({
  ...jest.requireActual('../../constants/config'),
  USE_MOCK_BRIAM: false,
}));

// Feature: phase5-pat-lock, Property 2: Password never persisted or logged
// **Validates: Requirements 4.2, 4.3, 4.9**

const PN = 'QA.user-01';
const TOKEN = 'SSO-TOKEN-7f3a9c';
const BRIAM_401_TEXT = 'Personal Number, Password, atau OTP salah.';
const BRIAM_OTP_TEXT = 'OTP tidak valid atau diminta ulang.';
const NETWORK_TEXT = 'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.';

const CHALLENGE: AuthStep = {
  authId: 'AUTH-ID-XYZ',
  callbacks: [{ type: 'PasswordCallback', output: [], input: [{ name: 'IDToken1', value: '' }] }],
};
const OTP_REQUIRED: LoginStepResult = { status: 'otp_required', session: CHALLENGE };
const VERIFIED: LoginStepResult = { status: 'success', result: { tokenId: TOKEN } };

type Step1 = 'challenge' | 'verified' | 'unauthorized' | 'network';
type Step2 = 'ok' | 'unauthorized' | 'network';

// Password minimal 12 karakter agar tidak kebetulan cocok dengan teks tetap di kode.
const passwordArb = fc.string({ minLength: 12, maxLength: 40 });
const otpArb = fc.integer({ min: 0, max: 999999 }).map((n) => String(n).padStart(6, '0'));
const step1Arb: fc.Arbitrary<Step1> = fc.constantFrom('challenge', 'verified', 'unauthorized', 'network');
const step2Arb: fc.Arbitrary<Step2> = fc.constantFrom('ok', 'unauthorized', 'network');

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

function fakeDeps(step1: Step1, step2: Step2) {
  return {
    submitCredentials: jest.fn(async (_pn: string, _password: string): Promise<LoginStepResult> => {
      if (step1 === 'unauthorized') throw new BriamError(BRIAM_401_TEXT, 401);
      if (step1 === 'network') throw new BriamError(NETWORK_TEXT);
      return step1 === 'verified' ? VERIFIED : OTP_REQUIRED;
    }),
    submitOtp: jest.fn(async (_session: AuthStep, _code: string): Promise<{ tokenId: string }> => {
      if (step2 === 'unauthorized') throw new BriamError(BRIAM_OTP_TEXT, 401);
      if (step2 === 'network') throw new BriamError(NETWORK_TEXT);
      return { tokenId: TOKEN };
    }),
    logoutBriam: jest.fn(async (_tokenId: string): Promise<void> => undefined),
  };
}

type Settled<T> = { value: T } | { thrown: string };

async function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  try {
    return { value: await p };
  } catch (err) {
    return { thrown: String(err) };
  }
}

describe('Property 2: Password never persisted or logged', () => {
  it('password and OTP never reach storage writes, console, returned results or thrown values', async () => {
    await fc.assert(
      fc.asyncProperty(passwordArb, otpArb, step1Arb, step2Arb, async (password, otp, s1, s2) => {
        const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
          jest.spyOn(console, m).mockImplementation(() => {}),
        );
        const storageSpies = (['setItem', 'multiSet', 'mergeItem', 'multiMerge'] as const).map((m) =>
          jest.spyOn(AsyncStorage, m),
        );
        const secureWrite = (SecureStore as unknown as { setItemAsync: jest.Mock }).setItemAsync;
        secureWrite.mockClear();

        try {
          const deps = fakeDeps(s1, s2);
          const verifier = createBriamVerifier(deps as unknown as BriamVerifyDeps);

          const started = await settle(verifier.start(PN, password));
          let finished: Settled<{ ok: boolean }> | undefined;
          if (!('thrown' in started) && started.value.ok && started.value.stage === 'otp') {
            finished = await settle(verifier.finish(started.value.challenge, otp));
          }

          // Password hanya boleh sampai ke langkah 1 BRIAM.
          expect(deps.submitCredentials.mock.calls).toEqual([[PN, password]]);
          expect(started).not.toHaveProperty('thrown');
          if (finished) expect(finished).not.toHaveProperty('thrown');

          const passwordSeen = [
            started,
            finished,
            consoleSpies.map((s) => s.mock.calls),
            storageSpies.map((s) => s.mock.calls),
            secureWrite.mock.calls,
            deps.submitOtp.mock.calls,
            deps.logoutBriam.mock.calls,
          ];
          for (const value of passwordSeen) {
            expect(containsSecret(value, password)).toBe(false);
          }

          const otpSeen = [
            started,
            finished,
            consoleSpies.map((s) => s.mock.calls),
            storageSpies.map((s) => s.mock.calls),
            secureWrite.mock.calls,
            deps.logoutBriam.mock.calls,
          ];
          for (const value of otpSeen) {
            expect(containsSecret(value, otp)).toBe(false);
          }

          // Tidak ada penulisan penyimpanan sama sekali pada verifikasi.
          expect(storageSpies.every((s) => s.mock.calls.length === 0)).toBe(true);
          expect(secureWrite).not.toHaveBeenCalled();
        } finally {
          [...consoleSpies, ...storageSpies].forEach((s) => s.mockRestore());
        }
      }),
      { numRuns: 200 },
    );
  });
});
