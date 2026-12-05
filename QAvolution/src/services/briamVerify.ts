// Verifikasi password + OTP BRIAM untuk gerbang PAT Confluence (Phase 5, D1).
// Alur: langkah password (submitCredentials), lalu langkah OTP (submitOtp).
// Sesi BRIAM yang dihasilkan langsung diakhiri dengan logoutBriam. Token tidak disimpan.
//
// Password dan OTP hanya berupa parameter fungsi. Modul ini tidak menyimpannya di
// variabel modul, closure, log, atau hasil. Pemanggil (gerbang) mengosongkan state-nya
// sendiri segera setelah pemanggilan selesai.

import {
  BriamError,
  logoutBriam,
  submitCredentials,
  submitOtp,
  type AuthStep,
} from './briam';

export type VerifyFailReason = 'wrong_password' | 'wrong_otp' | 'network';

// Teks untuk pengguna. Sengaja tidak memakai BriamError.message (Requirement 4.9).
export const VERIFY_MESSAGES: Record<VerifyFailReason, string> = {
  wrong_password: 'Password salah',
  wrong_otp: 'Kode OTP salah',
  network: 'Verifikasi gagal, coba lagi',
};

export type VerifyResult = { ok: true } | { ok: false; reason: VerifyFailReason };

export type StartResult =
  | { ok: true; stage: 'otp'; challenge: AuthStep }
  | { ok: true; stage: 'verified' }
  | { ok: false; reason: 'wrong_password' | 'network' };

export interface BriamVerifyDeps {
  submitCredentials: typeof submitCredentials;
  submitOtp: typeof submitOtp;
  logoutBriam: typeof logoutBriam;
}

export interface BriamVerifier {
  start(personalNumber: string, password: string): Promise<StartResult>;
  finish(challenge: AuthStep, otp: string): Promise<VerifyResult>;
}

const REAL_DEPS: BriamVerifyDeps = { submitCredentials, submitOtp, logoutBriam };

function isUnauthorized(err: unknown): boolean {
  return err instanceof BriamError && err.code === 401;
}

// logoutBriam tidak melempar error, tetapi tetap dijaga agar hasil verifikasi tidak ikut gagal.
async function endSessionQuietly(logout: BriamVerifyDeps['logoutBriam'], tokenId: string): Promise<void> {
  try {
    await logout(tokenId);
  } catch {
    /* abaikan: sesi akan kedaluwarsa di server */
  }
}

export function createBriamVerifier(deps: BriamVerifyDeps = REAL_DEPS): BriamVerifier {
  return {
    async start(personalNumber, password) {
      let result: Awaited<ReturnType<typeof submitCredentials>>;
      try {
        result = await deps.submitCredentials(personalNumber, password);
      } catch (err) {
        return { ok: false, reason: isUnauthorized(err) ? 'wrong_password' : 'network' };
      }

      if (result.status === 'success') {
        // Tidak ada langkah OTP, tetapi sesi tetap harus diakhiri.
        await endSessionQuietly(deps.logoutBriam, result.result.tokenId);
        return { ok: true, stage: 'verified' };
      }

      return { ok: true, stage: 'otp', challenge: result.session };
    },

    async finish(challenge, otp) {
      let tokenId: string | null = null;
      try {
        const session = await deps.submitOtp(challenge, otp);
        tokenId = session.tokenId;
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: isUnauthorized(err) ? 'wrong_otp' : 'network' };
      } finally {
        if (tokenId !== null) {
          await endSessionQuietly(deps.logoutBriam, tokenId);
        }
      }
    },
  };
}
