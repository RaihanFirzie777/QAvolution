// Onboarding pengguna baru (Phase 10, Requirement 40 dan 41). Logika murni, kecuali baca dan simpan flag
// "sudah lihat" (disimpan saat login berhasil, bukan saat dilewati) lewat AsyncStorage (non-rahasia, pola sama dengan utils/biometric.ts dan utils/lastPn.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';

export const ONBOARDING_KEY = 'qavolution.onboarding.seen.v1';

export type OnboardingSlide = {
  id: string;
  /** Nama ikon Ionicons. */
  icon: string;
  titleKey: string;
  bodyKey: string;
};

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  { id: 'benefit', icon: 'rocket-outline', titleKey: 'onboarding.s1.title', bodyKey: 'onboarding.s1.body' },
  { id: 'scenario', icon: 'document-text-outline', titleKey: 'onboarding.s2.title', bodyKey: 'onboarding.s2.body' },
  { id: 'testing', icon: 'camera-outline', titleKey: 'onboarding.s3.title', bodyKey: 'onboarding.s3.body' },
  { id: 'collab', icon: 'people-outline', titleKey: 'onboarding.s4.title', bodyKey: 'onboarding.s4.body' },
  { id: 'defect', icon: 'bug-outline', titleKey: 'onboarding.s5.title', bodyKey: 'onboarding.s5.body' },
];

/** Indeks dijepit ke [0, count - 1]. count < 1 menghasilkan 0. */
export function clampSlide(i: number, count: number): number {
  if (!Number.isFinite(i) || count < 1) return 0;
  return Math.min(Math.max(Math.trunc(i), 0), count - 1);
}

export function nextSlide(i: number, count: number): number {
  return clampSlide(clampSlide(i, count) + 1, count);
}

export function prevSlide(i: number): number {
  return Math.max(Math.trunc(Number.isFinite(i) ? i : 0) - 1, 0);
}

export function isLastSlide(i: number, count: number): boolean {
  return count >= 1 && i === count - 1;
}

/** Tombol Lewati tampil di semua slide kecuali yang terakhir. */
export function showSkip(i: number, count: number): boolean {
  return !isLastSlide(i, count);
}

export function primaryLabelKey(i: number, count: number): 'onboarding.next' | 'onboarding.toLogin' {
  return isLastSlide(i, count) ? 'onboarding.toLogin' : 'onboarding.next';
}

/** Indeks slide dari posisi gulir horizontal, untuk sinkronisasi saat swipe. */
export function slideIndexFromOffset(offsetX: number, width: number, count: number): number {
  if (!(width > 0) || !Number.isFinite(offsetX)) return 0;
  return clampSlide(Math.round(offsetX / width), count);
}

/** Gagal membaca dianggap sudah lihat, supaya pengguna langsung ke login (Requirement 40.8). */
export async function loadOnboardingSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDING_KEY)) === 'true';
  } catch {
    return true;
  }
}

/** Penanda disimpan saat login berhasil (Requirement 41), bukan saat onboarding dilewati atau selesai. */
export function shouldMarkSeenOnLogin(seen: boolean): boolean {
  return !seen;
}

export async function saveOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
  } catch {
    // Gagal menyimpan flag tidak boleh mengganggu aplikasi.
  }
}

/** Onboarding hanya untuk pengguna baru: belum pernah lihat, belum ada PN tersimpan, tanpa biometrik, tanpa sesi. */
export function shouldShowOnboarding(p: {
  seen: boolean;
  hasLastPn: boolean;
  biometricEnabled: boolean;
  hasSession: boolean;
}): boolean {
  return !p.seen && !p.hasLastPn && !p.biometricEnabled && !p.hasSession;
}
