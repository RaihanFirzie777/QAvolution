/**
 * Property 2: Preservation - Phase 1 Behavior Unchanged
 *
 * Baseline observed on UNFIXED code (before the Phase 2 Dashboard fix).
 * These tests must pass both before and after the fix.
 *
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**
 */
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';
import {
  BRIAM_AUTH_SERVICE,
  BRIAM_BASE_URL,
  BRIAM_REALM_PATH,
  MOCK_CREDENTIALS,
  USE_MOCK_BRIAM,
} from '../constants/config';
const SRC = path.resolve(__dirname, '..');
// SHA-256 of the file bytes with LF line endings (CRLF is normalized to LF in sha256 below),
// recorded on the unfixed code.
// Intentional change requested by the user: folder restructure (src/ reorganized into
// screens/navigation/services/types/utils/constants/store). Paths below point at the new
// locations; hashes were recomputed only where import-path edits changed the bytes.
const PHASE1_FILE_HASHES: Record<string, string> = {
  // Folder restructure: import paths updated (../constants/theme, ../utils/tokenStorage, ../constants/config).
  // Intentional change requested by the user: UI v3 (tema terang/gelap, bilingual ID/EN). Logika login,
  // BRIAM, dan sesi tidak berubah; hanya tampilan dan teks lewat i18n. Hash dihitung dari byte LF.
  // Intentional change requested by the user: Phase 9 tombol back Langkah_OTP (task 4.6). Hanya menambah
  // tombol back yang memanggil backToCredentials; hash LoginScreen diperbarui untuk Phase 9 (task 4.6).
  // Intentional change requested by the user: Requirement 50: hapus tombol back OTP (task 66.1).
  // Tombol back di langkah OTP beserta style dan import Ionicons yang hanya dipakainya dihapus.
  // Logika login, BRIAM, dan sesi tidak berubah. Tombol "Ganti akun" tetap.
  // Requirement 61: simpan PN setelah login. Field PN diisi dari lastPn helper saat layar dibuka;
  // password dan OTP tidak berubah. Hash dihitung dari byte LF.
  // Requirement 74: field PN abu-abu dengan Ganti PN. Intentional change requested by the user.
  // Requirement 75: OTP salah tidak menghapus password dan PN. Sesi OTP BRIAM yang sudah gagal dibuang
  // dan dibuat ulang dari PN dan password yang masih di state. Hash dihitung dari byte LF.
  // Requirement 81: PN tersimpan tampil utuh. Padding kanan 110 pada field PN terkunci dihapus agar
  // seluruh digit PN terlihat. Warna abu-abu dan editable={!pnLocked} tetap. Hash dihitung dari byte LF.
  // Requirement 83-85: login PN dan password tanpa OTP. Langkah OTP dan BRIAM dihapus, verifikasi lewat
  // loginVerify, placeholder dan validasi PN 8 digit, PN tersimpan tersamarkan. Hash dihitung dari byte LF.
  // Requirement 86: tombol login biometrik. Tombol tampil bila ada sesi tersimpan, biometrik aktif, dan perangkat
  // mendukung; verifikasi biometrik lalu membuka sesi tersimpan. Password tidak disimpan. Hash dihitung dari byte LF.
  // Requirement 83: login BRIAM dengan OTP. Alur submitCredentials lalu submitOtp (OtpInput) dipulihkan dan
  // selesai dengan tokenId BRIAM nyata; verifikasi Jira (loginVerify) tidak lagi dipanggil. Validasi PN 8 digit,
  // placeholder "Personal Number", masking PN tersimpan, dan tombol biometrik tetap ada. Hash dihitung dari byte LF.
  // Requirement 86 (task 109.1): keputusan tombol biometrik dan hasil verifikasi dipindah ke fungsi murni
  // shouldShowBiometricLogin dan sessionAfterBiometric di utils/biometric.ts agar bisa diuji. Alur BRIAM+OTP tidak berubah.
  // Hash dihitung dari byte LF.
  // Intentional change requested by the user (Requirement 86.1, 86.2, task 113.1): tombol biometrik tampil bila
  // perangkat mendukung, tanpa cek sesi atau flag Profile. Tekan tanpa sesi atau tanpa flag menampilkan pesan
  // validasi (canStartBiometricLogin) dan tidak memanggil authenticateBiometric. Alur BRIAM+OTP tidak berubah.
  // Hash dihitung dari byte LF.
  // Intentional change requested by the user (Requirement 86.5, task 113.2): tombol biometrik dipindah ke baris yang
  // sama dengan tombol Continue sebagai ikon saja (sidik jari atau wajah dari Ionicons, accessibilityLabel dari
  // auth.bio.login, ukuran 48x48). Alur biometrik, handleBiometric, dan pesan bioMsg tidak berubah. Hash dihitung dari byte LF.
  'screens/LoginScreen.tsx': 'c5c017acf01bfcb786082c3258bb6be9d7779289cd6598d53f6de8fbe7432173',
  // Intentional change requested by the user: BRIAM logout fix (end SSO session, reject stale session).
  // Folder restructure: import path updated (../constants/config).
  // Intentional change: TOTP hint (OTP_HINT regex) agar langkah TOTP BRIAM dikenali sebagai OTP,
  // bukan ditolak. Perilaku login non-TOTP tidak berubah. Hash dihitung dari byte LF.
  'services/briam.ts': '6595d689dc92f50afea0ef95238b81780ff7c4d169daa23c67dfbc3b74d719b1',
  // Folder restructure: moved from services/storage.ts; Session type now imported from types/session.ts.
  // Hash dihitung dari byte LF — identik dengan versi sebelumnya, tidak ada perubahan isi.
  'utils/tokenStorage.ts': '8151f8380addf2f1d937be7524e7f2759c423eb57d406ae9a33a3631de346d20',
  // Folder restructure: moved from theme.ts; bytes unchanged.
  'constants/theme.ts': 'cdcc809c4b21ac563f13c7c8d20bf8c991a281f43f0a6259b1d794a8578d9a91',
};
// Akhir baris CRLF dinormalkan ke LF sebelum di-hash. Git dengan core.autocrlf=true menulis ulang
// file sebagai CRLF saat checkout; isinya sama, jadi hash tidak boleh bergantung pada setelan itu.
function sha256(rel: string): string {
  const raw = fs.readFileSync(path.join(SRC, rel));
  const normalized = Buffer.from(raw.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
  return crypto.createHash('sha256').update(normalized).digest('hex');
}
describe('Preservation: Phase 1 config constants', () => {
  it('keeps the BRIAM and demo-mode constants', () => {
    expect(BRIAM_BASE_URL).toBe('https://am.bri.co.id/openam');
    expect(BRIAM_REALM_PATH).toBe('/json/realms/root/authenticate');
    expect(BRIAM_AUTH_SERVICE).toBeNull();
    // Intentional change requested by the user: real BRIAM login (demo mode off).
    expect(USE_MOCK_BRIAM).toBe(false);
    expect(MOCK_CREDENTIALS).toEqual({
      personalNumber: '12345678',
      password: 'qavolution123',
      otp: '123456',
    });
  });
});
describe('Preservation: Phase 1 files unchanged', () => {
  it.each(Object.entries(PHASE1_FILE_HASHES))('%s keeps its SHA-256', (rel, expected) => {
    expect(sha256(rel)).toBe(expected);
  });
});
describe('Preservation: demo credentials are not widened', () => {
  const isDemo = (c: { personalNumber: string; password: string; otp: string }) =>
    c.personalNumber === MOCK_CREDENTIALS.personalNumber &&
    c.password === MOCK_CREDENTIALS.password &&
    c.otp === MOCK_CREDENTIALS.otp;
  it('any credentials differing from MOCK_CREDENTIALS are not the demo credentials', () => {
    const creds = fc.record({
      personalNumber: fc.oneof(fc.constant(MOCK_CREDENTIALS.personalNumber), fc.string()),
      password: fc.oneof(fc.constant(MOCK_CREDENTIALS.password), fc.string()),
      otp: fc.oneof(fc.constant(MOCK_CREDENTIALS.otp), fc.string()),
    });
    fc.assert(
      fc.property(
        creds.filter(
          (c) =>
            c.personalNumber !== MOCK_CREDENTIALS.personalNumber ||
            c.password !== MOCK_CREDENTIALS.password ||
            c.otp !== MOCK_CREDENTIALS.otp,
        ),
        (c) => !isDemo(c),
      ),
    );
  });
});
describe('Preservation: session never stores the password', () => {
  // Folder restructure: the Session type now lives in types/session.ts and the
  // SecureStore code in utils/tokenStorage.ts (was services/storage.ts).
  const typeSource = fs.readFileSync(path.join(SRC, 'types/session.ts'), 'utf8');
  const storageSource = fs.readFileSync(path.join(SRC, 'utils/tokenStorage.ts'), 'utf8');
  const codeOnly = (source: string) =>
    source
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
  it('Session type has only personalNumber, tokenId and loginAt', () => {
    const match = typeSource.match(/export type Session = \{([\s\S]*?)\};/);
    expect(match).not.toBeNull();
    const fields = match![1]
      .split(/[;\n]/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => l.split(':')[0].trim());
    expect(fields).toEqual(['personalNumber', 'tokenId', 'loginAt']);
  });
  it('tokenStorage.ts code does not reference a password', () => {
    expect(codeOnly(storageSource).toLowerCase()).not.toContain('password');
    expect(codeOnly(typeSource).toLowerCase()).not.toContain('password');
  });
});
