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

export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as Session) : null;
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
