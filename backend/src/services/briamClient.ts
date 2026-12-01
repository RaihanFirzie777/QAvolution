/** Langkah autentikasi OpenAM yang tertunda (berisi authId); buram bagi pemanggil, hanya disimpan di server. */
export type BriamPendingStep = unknown;

export interface BriamClient {
  /** Langkah 1: Personal Number + Password. Hasilnya langkah OTP yang tertunda. */
  startLogin(personalNumber: string, password: string): Promise<BriamPendingStep>;
  /** Langkah 2: kirim OTP, mengembalikan tokenId (token SSO). */
  completeOtp(pending: BriamPendingStep, otp: string): Promise<string>;
  /** Nama tampilan, best effort (null bila gagal). Tidak pernah melempar. */
  fetchDisplayName(tokenId: string): Promise<string | null>;
  /** Akhiri sesi SSO, best effort. Tidak pernah melempar. */
  logout(tokenId: string): Promise<void>;
}

/** Kredensial/OTP ditolak BRIAM. */
export class BriamAuthError extends Error {}
/** BRIAM tidak terjangkau, timeout, atau responsnya tidak dikenali. */
export class BriamUnavailableError extends Error {}
