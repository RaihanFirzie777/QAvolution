import * as SecureStore from 'expo-secure-store';
import { maskedHint } from './patLock';

// Penyimpanan PAT Jira. Memakai SecureStore yang sama dengan PAT Confluence, tetapi
// dengan prefix kunci sendiri, sehingga kedua PAT tidak saling menimpa.
// Token tidak pernah dicatat ke log. Di layar hanya bentuk masked yang ditampilkan.

/**
 * Bentuk masked PAT Jira untuk tampilan: hanya empat karakter terakhir yang terlihat.
 * Token 4 karakter atau kurang tidak pernah tampil utuh. Token kosong menghasilkan string kosong.
 */
export function maskJiraPat(token: string): string {
  return maskedHint(token);
}

export interface JiraSecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export const JIRA_KEY_PREFIX = 'qavolution.jira.token.';

// Karakter yang diterima SecureStore pada key: A-Z a-z 0-9 . - _
const PN_PATTERN = /^[A-Za-z0-9._-]+$/;

export function jiraCredentialKey(personalNumber: string): string | null {
  if (typeof personalNumber !== 'string' || !PN_PATTERN.test(personalNumber)) return null;
  return JIRA_KEY_PREFIX + personalNumber;
}

export interface JiraCredentials {
  /** false bila Personal Number tidak valid atau penyimpanan gagal. */
  save(personalNumber: string, token: string): Promise<boolean>;
  /** Token tersimpan, atau null bila belum ada. */
  load(personalNumber: string): Promise<string | null>;
  /** Menghapus PAT tersimpan. false bila Personal Number tidak valid atau penghapusan gagal. */
  clear(personalNumber: string): Promise<boolean>;
}

export function createJiraCredentials(store: JiraSecureStoreLike): JiraCredentials {
  return {
    async clear(personalNumber) {
      const key = jiraCredentialKey(personalNumber);
      if (key === null) return false;
      try {
        await store.deleteItemAsync(key);
        return true;
      } catch {
        return false;
      }
    },

    async save(personalNumber, token) {
      const key = jiraCredentialKey(personalNumber);
      const value = typeof token === 'string' ? token.trim() : '';
      if (key === null || value === '') return false;
      try {
        await store.setItemAsync(key, JSON.stringify({ token: value }));
        return true;
      } catch {
        return false;
      }
    },

    async load(personalNumber) {
      const key = jiraCredentialKey(personalNumber);
      if (key === null) return null;
      try {
        const raw = await store.getItemAsync(key);
        if (raw === null || raw === undefined) return null;
        const parsed: unknown = JSON.parse(raw);
        const token = (parsed as { token?: unknown } | null)?.token;
        return typeof token === 'string' && token !== '' ? token : null;
      } catch {
        return null;
      }
    },
  };
}

export const jiraCredentials = createJiraCredentials(SecureStore);
