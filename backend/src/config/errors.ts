/** Galat aplikasi yang aman ditampilkan ke klien (pesan berbahasa Indonesia). */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const Errors = {
  invalidCredentials: () => new AppError(401, 'INVALID_CREDENTIALS', 'Personal Number, Password, atau OTP salah.'),
  challengeInvalid: () => new AppError(401, 'CHALLENGE_INVALID', 'Sesi login kedaluwarsa, silakan login ulang.'),
  sessionInvalid: () => new AppError(401, 'SESSION_INVALID', 'Sesi tidak valid, silakan login ulang.'),
  briamUnavailable: () =>
    new AppError(502, 'BRIAM_UNAVAILABLE', 'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.'),
  validation: (detail?: string) =>
    new AppError(400, 'VALIDATION_ERROR', detail ? `Data tidak valid: ${detail}` : 'Data tidak valid.'),
  notFound: () => new AppError(404, 'NOT_FOUND', 'Sumber daya tidak ditemukan.'),
  tooManyRequests: () => new AppError(429, 'TOO_MANY_REQUESTS', 'Terlalu banyak permintaan, coba lagi nanti.'),
};
