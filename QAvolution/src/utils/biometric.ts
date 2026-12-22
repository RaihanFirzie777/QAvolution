/**
 * Login biometrik (Phase 9, Requirement 86.1 dan 87.2).
 *
 * Bagian murni (detectBiometricSupport, loadBiometricEnabled, saveBiometricEnabled, biometricPromptOptions)
 * bisa diuji tanpa perangkat. checkBiometricDevice dan authenticateBiometric hanya tipis di atas
 * expo-local-authentication. Opsi yang dikirim ke authenticateAsync diuji lewat mock di
 * biometric.authenticate.test.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AuthenticationType,
  authenticateAsync,
  hasHardwareAsync,
  isEnrolledAsync,
  supportedAuthenticationTypesAsync,
  type LocalAuthenticationOptions,
  type LocalAuthenticationResult,
} from 'expo-local-authentication';
import type { Session } from './tokenStorage';

export type BiometricSupport = 'face' | 'fingerprint' | 'none';

export type BiometricDeviceInfo = {
  hasHardware: boolean;
  isEnrolled: boolean;
  supportedTypes: AuthenticationType[];
};

/**
 * Memetakan hasil pemeriksaan perangkat ke jenis biometrik yang dipakai.
 * Tanpa sensor atau tanpa data biometrik yang terdaftar, hasilnya 'none'.
 * Bila perangkat mendukung wajah dan sidik jari sekaligus, wajah dipilih.
 */
export function detectBiometricSupport(info: BiometricDeviceInfo): BiometricSupport {
  if (!info.hasHardware || !info.isEnrolled) return 'none';
  if (info.supportedTypes.includes(AuthenticationType.FACIAL_RECOGNITION)) return 'face';
  if (info.supportedTypes.includes(AuthenticationType.FINGERPRINT)) return 'fingerprint';
  return 'none';
}

/**
 * Tombol login biometrik tampil selama perangkat mendukung biometrik (Requirement 86.1).
 * Sesi tersimpan dan flag Profile tidak ikut diperiksa di sini.
 */
export function shouldShowBiometricLogin(support: BiometricSupport): boolean {
  return support !== 'none';
}

/**
 * Verifikasi biometrik hanya boleh dimulai bila ada sesi tersimpan dan biometrik sudah diaktifkan
 * di Profile (Requirement 86.2). Bila false, layar login menampilkan pesan dan tidak memanggil
 * authenticateBiometric.
 */
export function canStartBiometricLogin(saved: Session | null, enabled: boolean): boolean {
  return saved !== null && enabled;
}

/**
 * Sesi yang boleh dibuka setelah pemeriksaan biometrik. Hanya mengembalikan sesi bila verifikasi
 * berhasil. Verifikasi gagal atau dibatalkan, atau sesi tidak ada, menghasilkan null.
 */
export function sessionAfterBiometric(authSuccess: boolean, saved: Session | null): Session | null {
  return authSuccess && saved !== null ? saved : null;
}

// Flag non-rahasia: hanya menandai apakah pengguna mengaktifkan login biometrik.
// Token dan PN tidak disimpan di sini (itu tugas SecureStore).
const BIOMETRIC_ENABLED_KEY = 'qavolution.biometric.enabled.v1';

/** True hanya bila flag tersimpan bernilai 'true'. Nilai lain atau gagal baca dianggap false. */
export async function loadBiometricEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(BIOMETRIC_ENABLED_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function saveBiometricEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Gagal menyimpan flag tidak boleh mengganggu aplikasi.
  }
}

/** Membaca kemampuan perangkat dari expo-local-authentication. Tidak diuji unit. */
export async function checkBiometricDevice(): Promise<BiometricDeviceInfo> {
  const [hasHardware, isEnrolled, supportedTypes] = await Promise.all([
    hasHardwareAsync(),
    isEnrolledAsync(),
    supportedAuthenticationTypesAsync(),
  ]);
  return { hasHardware, isEnrolled, supportedTypes };
}

/**
 * Opsi prompt biometrik. disableDeviceFallback true mematikan fallback ke PIN atau pola perangkat,
 * sehingga hanya verifikasi biometrik yang bisa membuka sesi (Requirement 86.4).
 */
export function biometricPromptOptions(promptMessage: string): LocalAuthenticationOptions {
  return { promptMessage, disableDeviceFallback: true };
}

/** Menampilkan prompt verifikasi biometrik tanpa fallback PIN atau pola perangkat. */
export function authenticateBiometric(promptMessage: string): Promise<LocalAuthenticationResult> {
  return authenticateAsync(biometricPromptOptions(promptMessage));
}
