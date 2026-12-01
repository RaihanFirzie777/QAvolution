import * as SecureStore from 'expo-secure-store';
import type { Session } from '../types/session';

// Disimpan di Keychain (iOS) / Keystore (Android) via SecureStore.
// Password TIDAK disimpan; hanya token sesi BRIAM + Personal Number
// yang nantinya dipakai untuk mengakses Jira & Confluence.
const KEY = 'qavolution.session';

export type { Session } from '../types/session';

export async function saveSession(s: Session): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(s));
}

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function isValidSession(v: unknown): v is Session {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return isNonEmptyString(s.personalNumber) && isNonEmptyString(s.tokenId) && isNonEmptyString(s.loginAt);
}

export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (isValidSession(parsed)) {
    return { personalNumber: parsed.personalNumber, tokenId: parsed.tokenId, loginAt: parsed.loginAt };
  }

  // Data sesi rusak atau tidak lengkap: hapus agar pengguna diarahkan ke login.
  await clearSessionQuietly();
  return null;
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

/** Seperti clearSession, tetapi tidak pernah melempar error (mis. Keystore tidak tersedia). */
export async function clearSessionQuietly(): Promise<void> {
  try {
    await clearSession();
  } catch {
    /* abaikan: sesi tetap dianggap berakhir di sisi aplikasi */
  }
}
