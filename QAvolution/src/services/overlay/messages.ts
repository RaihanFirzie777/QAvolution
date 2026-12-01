// Phase 6: teks untuk pengguna. Dipakai oleh JavaScript dan dikirim ke kode native
// lewat StartOverlayInput.messages, sehingga pesan overlay sama dengan pesan aplikasi.
// Teks di bawah ini persis sama dengan requirements.md, kecuali bagian yang ditandai usulan O-5.
export const OverlayMessages = {
  // R1.2: penjelasan sebelum meminta izin overlay
  overlayPermissionExplanation:
    'QAvolution memerlukan izin tampil di atas aplikasi lain untuk menampilkan kontrol pengujian.',
  // R2.1: izin overlay ditolak
  overlayPermissionDenied: 'Izin overlay ditolak. Run dilanjutkan tanpa kontrol melayang.',
  // R5.1, R5.3: label tombol dan status pada kontrol
  recordStart: 'Rekam',
  recordStop: 'Stop',
  recordingStatus: 'Merekam',
  // R7.2: perekaman terhenti oleh sistem, file parsial tersimpan
  recordingPartial: 'Perekaman terhenti. Video tersimpan sebagian.',
  // R8.3: ruang penyimpanan kosong rendah
  lowStorage: 'Ruang penyimpanan hampir penuh.',
  // R10.1: peringatan data sensitif, ditampilkan sekali per run
  sensitiveWarning: 'Pastikan tidak ada data sensitif yang terekam',
  // R11.1: persetujuan perekaman ditolak
  consentDenied: 'Izin perekaman layar ditolak.',
  // R11.2: MediaProjection gagal
  projectionFailed: 'Perekaman layar gagal dimulai.',
  // R11.3: screenshot gagal, test case tetap ditandai selesai
  screenshotFailed: 'Screenshot gagal diambil.',
  // R12.2: Expo Go tidak mendukung overlay dan perekaman
  expoGoSkip: 'Fitur overlay dan perekaman hanya tersedia di APK.',

  // O-5 (usulan, belum disetujui): pesan baru di luar requirements.md
  iosSkip: 'Fitur overlay hanya tersedia di Android.', // USULAN O-5
  buildSkip: 'Fitur overlay belum tersedia di build ini.', // USULAN O-5
  notificationMissing: 'Notifikasi diperlukan untuk merekam layar.', // USULAN O-5
} as const;

export type OverlayMessages = typeof OverlayMessages;
