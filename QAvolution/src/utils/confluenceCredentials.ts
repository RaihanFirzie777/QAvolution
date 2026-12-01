import * as SecureStore from 'expo-secure-store';
import type { ConfluenceCredential } from '../types/confluence';

// Hanya menyimpan Personal Access Token Confluence opsional (cadangan).
// Sesi BRIAM tidak pernah disimpan di sini. Tidak ada fungsi yang mencatat
// log, dan tidak ada pesan yang memuat token.

export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export const CONFLUENCE_KEY_PREFIX = 'qavolution.confluence.token.';

export const CREDENTIAL_MESSAGES = {
  pnInvalid: 'Personal Number tidak valid untuk penyimpanan token',
  tokenBlank: 'Token Confluence wajib diisi',
  saveFailed: 'Token Confluence gagal disimpan',
} as const;

// Karakter yang diterima SecureStore pada key: A-Z a-z 0-9 . - _
const PN_PATTERN = /^[A-Za-z0-9._-]+$/;

export function credentialKey(personalNumber: string): string | null {
  if (typeof personalNumber !== 'string' || !PN_PATTERN.test(personalNumber)) {
    return null;
  }
  return CONFLUENCE_KEY_PREFIX + personalNumber;
}

export type SaveResult = { ok: true } | { ok: false; message: string };

export interface ConfluenceCredentials {
  save(personalNumber: string, cred: { token: string }): Promise<SaveResult>;
  load(personalNumber: string): Promise<ConfluenceCredential | null>;
  clear(personalNumber: string): Promise<void>;
}

export function createConfluenceCredentials(store: SecureStoreLike): ConfluenceCredentials {
  return {
    async save(personalNumber, cred) {
      const key = credentialKey(personalNumber);
      if (key === null) return { ok: false, message: CREDENTIAL_MESSAGES.pnInvalid };
      const token = typeof cred?.token === 'string' ? cred.token.trim() : '';
      if (token === '') return { ok: false, message: CREDENTIAL_MESSAGES.tokenBlank };
      try {
        await store.setItemAsync(key, JSON.stringify({ token }));
        return { ok: true };
      } catch {
        return { ok: false, message: CREDENTIAL_MESSAGES.saveFailed };
      }
    },

    async load(personalNumber) {
      const key = credentialKey(personalNumber);
      if (key === null) return null;
      try {
        const raw = await store.getItemAsync(key);
        if (raw === null || raw === undefined) return null;
        const parsed: unknown = JSON.parse(raw);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          typeof (parsed as { token?: unknown }).token === 'string' &&
          (parsed as { token: string }).token !== ''
        ) {
          return { token: (parsed as { token: string }).token };
        }
        return null;
      } catch {
        return null;
      }
    },

    async clear(personalNumber) {
      const key = credentialKey(personalNumber);
      if (key === null) return;
      try {
        await store.deleteItemAsync(key);
      } catch {
        // diabaikan
      }
    },
  };
}

export const confluenceCredentials = createConfluenceCredentials(SecureStore);
