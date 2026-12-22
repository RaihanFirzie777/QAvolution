// src/store/seed.ts
// Pure sample data for the Phase 3 workspace store (Req 11.1).
//
// createSeedData(now) returns a fresh AppState with sample Requirements,
// Test_Cases, Evidence and Activities for the original PRODUCT_APPS entries (BRImo
// and Qita by BRI). Products added later (BRILink Mobile) have no sample data. Timestamps are relative to `now`: some fall within the last few
// days (inside the current 14-working-day sprint), others are weeks older.
//
// Seed ids use the fixed format `<PREFIX>-<PRODUCT>-<NNN>` with a zero-padded
// three-digit number, e.g. REQ-BRIMO-001. nextId (src/utils/ids.ts) produces
// `<prefix>-<base36 now>-<base36 counter>`, and Number#toString(36) never emits
// a leading zero, so the last segment of a nextId result can never be "001".
// Seed ids therefore can never collide with ids generated later by nextId.

import type { Activity, AppState, Evidence, Requirement, TestCase } from '../types/workspace';

// Keep equal to STATE_VERSION in src/services/workspaceStorage.ts. It is declared here
// so seed.ts has no import cycle with workspaceStorage.ts (which imports the seed);
// workspaceStorage.ts may re-export it with `export { STATE_VERSION } from '../store/seed'`.
export const STATE_VERSION = 2;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** ISO timestamp `days` days and `hours` hours before `now`. */
function ago(now: Date, days: number, hours = 0): string {
  return new Date(now.getTime() - days * DAY_MS - hours * HOUR_MS).toISOString();
}

export function createSeedData(now: Date): AppState {
  const requirements: Requirement[] = [
    // ---- BRImo ----
    {
      id: 'REQ-BRIMO-001',
      productId: 'brimo',
      title: 'Login dengan biometrik sidik jari',
      description:
        'Nasabah dapat masuk ke BRImo memakai sidik jari yang terdaftar di perangkat setelah aktivasi biometrik di menu Pengaturan.',
      status: 'Aktif',
      priority: 'Tinggi',
      createdAt: ago(now, 45),
    },
    {
      id: 'REQ-BRIMO-002',
      productId: 'brimo',
      title: 'Transfer antar bank via BI-FAST',
      description:
        'Nasabah dapat mentransfer dana ke rekening bank lain melalui BI-FAST dengan biaya Rp2.500 dan konfirmasi PIN sebelum transaksi diproses.',
      status: 'Aktif',
      priority: 'Tinggi',
      createdAt: ago(now, 3, 5),
    },
    {
      id: 'REQ-BRIMO-003',
      productId: 'brimo',
      title: 'Pembayaran QRIS dari kamera',
      description:
        'Nasabah dapat memindai kode QRIS merchant, melihat nama merchant dan nominal, lalu membayar dengan PIN.',
      status: 'Draft',
      priority: 'Sedang',
      createdAt: ago(now, 2, 3),
    },
    {
      id: 'REQ-BRIMO-004',
      productId: 'brimo',
      title: 'Unduh e-statement bulanan',
      description:
        'Nasabah dapat mengunduh mutasi rekening bulanan dalam format PDF untuk tiga bulan terakhir.',
      status: 'Selesai',
      priority: 'Rendah',
      createdAt: ago(now, 60),
    },
    // ---- Qita by BRI ----
    {
      id: 'REQ-QITA-001',
      productId: 'qita',
      title: 'Registrasi akun dengan verifikasi OTP',
      description:
        'Pengguna baru mendaftar dengan nomor ponsel dan menerima OTP 6 digit lewat SMS yang berlaku selama 5 menit.',
      status: 'Selesai',
      priority: 'Tinggi',
      createdAt: ago(now, 50),
    },
    {
      id: 'REQ-QITA-002',
      productId: 'qita',
      title: 'Pengajuan pinjaman usaha mikro',
      description:
        'Pelaku usaha dapat mengajukan pinjaman dengan mengisi data usaha, mengunggah foto KTP, dan memilih tenor 6 sampai 24 bulan.',
      status: 'Aktif',
      priority: 'Tinggi',
      createdAt: ago(now, 4, 2),
    },
    {
      id: 'REQ-QITA-003',
      productId: 'qita',
      title: 'Notifikasi jatuh tempo angsuran',
      description:
        'Aplikasi mengirim notifikasi push tiga hari dan satu hari sebelum tanggal jatuh tempo angsuran.',
      status: 'Draft',
      priority: 'Sedang',
      createdAt: ago(now, 1, 4),
    },
  ];

  const testCases: TestCase[] = [
    // ---- BRImo ----
    {
      id: 'TC-BRIMO-001',
      productId: 'brimo',
      requirementId: 'REQ-BRIMO-001',
      title: 'Login berhasil dengan sidik jari terdaftar',
      steps: [
        'Aktifkan login biometrik di menu Pengaturan',
        'Tutup lalu buka kembali aplikasi BRImo',
        'Tempelkan jari yang terdaftar pada sensor',
      ],
      expectedResult: 'Nasabah masuk ke halaman beranda tanpa memasukkan password.',
      createdAt: ago(now, 40),
    },
    {
      id: 'TC-BRIMO-002',
      productId: 'brimo',
      requirementId: 'REQ-BRIMO-002',
      title: 'Transfer BI-FAST dengan saldo cukup',
      steps: [
        'Buka menu Transfer lalu pilih Transfer Antar Bank',
        'Pilih bank tujuan dan isi nomor rekening',
        'Isi nominal Rp100.000 dan pilih metode BI-FAST',
        'Konfirmasi dengan PIN',
      ],
      expectedResult:
        'Transaksi berhasil, saldo berkurang Rp102.500, dan bukti transfer ditampilkan.',
      createdAt: ago(now, 2, 6),
    },
    {
      id: 'TC-BRIMO-003',
      productId: 'brimo',
      requirementId: 'REQ-BRIMO-002',
      title: 'Transfer BI-FAST ditolak saat PIN salah',
      steps: [
        'Buka menu Transfer lalu pilih Transfer Antar Bank',
        'Isi data tujuan dan nominal',
        'Masukkan PIN yang salah',
      ],
      expectedResult: 'Muncul pesan "PIN salah" dan transaksi tidak diproses.',
      createdAt: ago(now, 2, 4),
    },
    {
      id: 'TC-BRIMO-004',
      productId: 'brimo',
      requirementId: 'REQ-BRIMO-004',
      title: 'Unduh e-statement bulan lalu',
      steps: ['Buka menu Mutasi Rekening', 'Pilih e-Statement bulan lalu', 'Tekan Unduh'],
      expectedResult: 'File PDF e-statement tersimpan dan dapat dibuka di perangkat.',
      createdAt: ago(now, 55),
    },
    // ---- Qita by BRI ----
    {
      id: 'TC-QITA-001',
      productId: 'qita',
      requirementId: 'REQ-QITA-001',
      title: 'Registrasi berhasil dengan OTP valid',
      steps: [
        'Buka aplikasi Qita lalu pilih Daftar',
        'Isi nomor ponsel aktif',
        'Masukkan OTP yang diterima lewat SMS',
      ],
      expectedResult: 'Akun berhasil dibuat dan pengguna diarahkan ke halaman buat PIN.',
      createdAt: ago(now, 48),
    },
    {
      id: 'TC-QITA-002',
      productId: 'qita',
      requirementId: 'REQ-QITA-002',
      title: 'Pengajuan pinjaman dengan dokumen lengkap',
      steps: [
        'Buka menu Pinjaman lalu pilih Ajukan Pinjaman',
        'Isi data usaha dan unggah foto KTP',
        'Pilih tenor 12 bulan lalu kirim pengajuan',
      ],
      expectedResult: 'Pengajuan terkirim dan status berubah menjadi "Sedang diverifikasi".',
      createdAt: ago(now, 3, 1),
    },
  ];

  const evidence: Evidence[] = [
    // ---- BRImo ----
    {
      id: 'EV-BRIMO-001',
      productId: 'brimo',
      testCaseId: 'TC-BRIMO-001',
      status: 'Pass',
      note: 'Diuji di Samsung A54 Android 14, login biometrik berjalan normal.',
      createdAt: ago(now, 38),
    },
    {
      id: 'EV-BRIMO-002',
      productId: 'brimo',
      testCaseId: 'TC-BRIMO-002',
      status: 'Pass',
      note: 'Transfer ke rekening BCA berhasil, bukti transfer sesuai.',
      createdAt: ago(now, 1, 6),
    },
    {
      id: 'EV-BRIMO-003',
      productId: 'brimo',
      testCaseId: 'TC-BRIMO-003',
      status: 'Fail',
      note: 'Pesan error tampil "Terjadi kesalahan" alih-alih "PIN salah".',
      createdAt: ago(now, 1, 5),
    },
    // ---- Qita by BRI ----
    {
      id: 'EV-QITA-001',
      productId: 'qita',
      testCaseId: 'TC-QITA-001',
      status: 'Pass',
      note: 'OTP diterima dalam 10 detik, registrasi berhasil.',
      createdAt: ago(now, 47),
    },
    {
      id: 'EV-QITA-002',
      productId: 'qita',
      testCaseId: 'TC-QITA-002',
      status: 'Blocked',
      note: 'Server staging verifikasi KTP tidak dapat diakses.',
      createdAt: ago(now, 2, 2),
    },
  ];

  const activities: Activity[] = [
    // ---- BRImo ----
    {
      id: 'ACT-BRIMO-001',
      productId: 'brimo',
      type: 'Requirement ditambahkan',
      description: 'REQ-BRIMO-001 Login dengan biometrik sidik jari',
      createdAt: ago(now, 45),
      archived: true,
    },
    {
      id: 'ACT-BRIMO-002',
      productId: 'brimo',
      type: 'Evidence dicatat',
      description: 'Pass untuk TC-BRIMO-001 Login berhasil dengan sidik jari terdaftar',
      createdAt: ago(now, 38),
      archived: false,
    },
    {
      id: 'ACT-BRIMO-003',
      productId: 'brimo',
      type: 'Requirement ditambahkan',
      description: 'REQ-BRIMO-002 Transfer antar bank via BI-FAST',
      createdAt: ago(now, 3, 5),
      archived: false,
    },
    {
      id: 'ACT-BRIMO-004',
      productId: 'brimo',
      type: 'Test case dibuat',
      description: 'TC-BRIMO-002 Transfer BI-FAST dengan saldo cukup',
      createdAt: ago(now, 2, 6),
      archived: false,
    },
    {
      id: 'ACT-BRIMO-005',
      productId: 'brimo',
      type: 'Evidence dicatat',
      description: 'Fail untuk TC-BRIMO-003 Transfer BI-FAST ditolak saat PIN salah',
      createdAt: ago(now, 1, 5),
      archived: false,
    },
    // ---- Qita by BRI ----
    {
      id: 'ACT-QITA-001',
      productId: 'qita',
      type: 'Test case dibuat',
      description: 'TC-QITA-001 Registrasi berhasil dengan OTP valid',
      createdAt: ago(now, 48),
      archived: true,
    },
    {
      id: 'ACT-QITA-002',
      productId: 'qita',
      type: 'Requirement ditambahkan',
      description: 'REQ-QITA-002 Pengajuan pinjaman usaha mikro',
      createdAt: ago(now, 4, 2),
      archived: false,
    },
    {
      id: 'ACT-QITA-003',
      productId: 'qita',
      type: 'Evidence dicatat',
      description: 'Blocked untuk TC-QITA-002 Pengajuan pinjaman dengan dokumen lengkap',
      createdAt: ago(now, 2, 2),
      archived: false,
    },
  ];

  return {
    version: STATE_VERSION,
    activeProductId: null,
    requirements,
    testCases,
    evidence,
    activities,
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}
