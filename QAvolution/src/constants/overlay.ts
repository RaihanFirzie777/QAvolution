// Phase 6: batas dan nilai konfigurasi untuk overlay dan perekaman layar.
// Sengaja tidak ditaruh di config.ts (lihat design.md, bagian Konfigurasi).
export const OVERLAY_LIMITS = {
  recordMaxMs: 5 * 60 * 1000, // R8.1, usulan Q3: 5 menit per rekaman
  lowStorageBytes: 500 * 1024 * 1024, // O-6: usulan 500 MB
  screenshotTimeoutMs: 3000,
  outboxPollMs: 1000,
  storageCheckMs: 10000,
} as const;
