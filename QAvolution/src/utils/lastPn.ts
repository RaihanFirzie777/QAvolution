// PN (Personal Number) terakhir yang berhasil login, supaya field PN terisi otomatis
// saat layar login dibuka lagi. Bukan data rahasia: password dan OTP tidak pernah
// disimpan di sini. Memakai AsyncStorage, sama seperti utils/prefsStorage.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'qavolution.lastPn.v1';
const MAX_LENGTH = 64;

// Membersihkan nilai mentah dari storage atau dari input: dipangkas spasinya,
// dan nilai kosong atau terlalu panjang dianggap tidak ada.
export function normalizeLastPn(raw: string | null | undefined): string {
  const pn = (raw ?? '').trim();
  return pn.length > 0 && pn.length <= MAX_LENGTH ? pn : '';
}

export async function loadLastPn(): Promise<string> {
  try {
    return normalizeLastPn(await AsyncStorage.getItem(KEY));
  } catch {
    return '';
  }
}

export async function saveLastPn(pn: string): Promise<void> {
  const value = normalizeLastPn(pn);
  if (!value) return;
  try {
    await AsyncStorage.setItem(KEY, value);
  } catch {
    // Gagal menyimpan PN tidak boleh mengganggu alur login.
  }
}

// Menghapus PN tersimpan, dipakai tombol "Ganti PN" di layar login.
export async function clearLastPn(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Gagal menghapus tidak boleh mengganggu layar login.
  }
}
