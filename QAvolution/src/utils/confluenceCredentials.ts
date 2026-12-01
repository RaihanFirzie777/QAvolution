import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ConfluenceCredential } from '../types/confluence';
import { patMetaKey } from './patLock';

// Hanya menyimpan Personal Access Token Confluence opsional (cadangan).
// Sesi BRIAM tidak pernah disimpan di sini. Tidak ada fungsi yang mencatat
// log, dan tidak ada pesan yang memuat token.

export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

// Penyimpanan metadata (AsyncStorage). Bentuknya sama dengan MetaStoreLike di verifyAttempts.ts.
export interface MetaStoreLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

// Metadata kunci PAT. Tidak memuat token, password, atau hint token.
export type PatMetadata = {
  lockedAt: number;              // epoch ms
  lastVerifiedAt: number | null; // epoch ms, terakhir kali PAT lolos validasi
  expired: boolean;
};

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
  loadMeta(personalNumber: string): Promise<PatMetadata | null>;
  markLocked(personalNumber: string, now: number): Promise<void>;
  markVerified(personalNumber: string, now: number): Promise<void>;
  // Tanpa parameter waktu. Bila metadata belum ada, lockedAt diisi 0 (waktu kunci tidak diketahui).
  markExpired(personalNumber: string): Promise<void>;
}

function isPatMetadata(value: unknown): value is PatMetadata {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { lockedAt?: unknown; lastVerifiedAt?: unknown; expired?: unknown };
  if (typeof v.lockedAt !== 'number' || !Number.isFinite(v.lockedAt)) return false;
  if (v.lastVerifiedAt !== null && (typeof v.lastVerifiedAt !== 'number' || !Number.isFinite(v.lastVerifiedAt))) {
    return false;
  }
  return typeof v.expired === 'boolean';
}

// meta opsional. Tanpa meta, metode metadata menjadi no-op dan loadMeta mengembalikan null,
// sehingga pemanggil lama (Fase 4) tetap berjalan seperti sebelumnya.
export function createConfluenceCredentials(store: SecureStoreLike, meta?: MetaStoreLike): ConfluenceCredentials {
  async function readMeta(personalNumber: string): Promise<PatMetadata | null> {
    if (!meta) return null;
    const key = patMetaKey(personalNumber);
    if (key === null) return null;
    try {
      const raw = await meta.getItem(key);
      if (raw === null || raw === undefined) return null;
      const parsed: unknown = JSON.parse(raw);
      return isPatMetadata(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async function writeMeta(personalNumber: string, value: PatMetadata): Promise<void> {
    if (!meta) return;
    const key = patMetaKey(personalNumber);
    if (key === null) return;
    try {
      await meta.setItem(key, JSON.stringify(value));
    } catch {
      // diabaikan: metadata tanpa PAT tidak mengubah keamanan token
    }
  }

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
      if (meta) {
        const metaKey = patMetaKey(personalNumber);
        if (metaKey !== null) {
          try {
            await meta.removeItem(metaKey);
          } catch {
            // diabaikan
          }
        }
      }
    },

    loadMeta: readMeta,

    async markLocked(personalNumber, now) {
      await writeMeta(personalNumber, { lockedAt: now, lastVerifiedAt: now, expired: false });
    },

    async markVerified(personalNumber, now) {
      if (!meta) return;
      const current = await readMeta(personalNumber);
      await writeMeta(personalNumber, {
        lockedAt: current?.lockedAt ?? now,
        lastVerifiedAt: now,
        expired: current?.expired ?? false,
      });
    },

    async markExpired(personalNumber) {
      if (!meta) return;
      const current = await readMeta(personalNumber);
      await writeMeta(personalNumber, {
        lockedAt: current?.lockedAt ?? 0,
        lastVerifiedAt: current?.lastVerifiedAt ?? null,
        expired: true,
      });
    },
  };
}

export const confluenceCredentials = createConfluenceCredentials(SecureStore, AsyncStorage);
