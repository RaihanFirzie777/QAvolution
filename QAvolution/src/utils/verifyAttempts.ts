// Pembatas percobaan verifikasi password untuk gerbang PAT (Phase 5, D2).
// Modul ini murni: tidak ada React, tidak ada modul native. Waktu dan
// penyimpanan disuntikkan dari luar. Tidak ada password, OTP, atau token
// yang disimpan di sini; hanya hitungan gagal dan waktu berakhir masa tunggu.

import { attemptsKey } from './patLock';

export const MAX_FAILURES = 3;
export const COOLDOWN_MS = 5 * 60 * 1000;

export type AttemptState = { failures: number; blockedUntil: number | null };

// Bentuk yang sama dengan MetaStoreLike di confluenceCredentials.ts (AsyncStorage).
export interface MetaStoreLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export function emptyAttempts(): AttemptState {
  return { failures: 0, blockedUntil: null };
}

export function isBlocked(s: AttemptState, now: number): boolean {
  return s.blockedUntil !== null && now < s.blockedUntil;
}

export function remainingMs(s: AttemptState, now: number): number {
  if (s.blockedUntil === null) return 0;
  return Math.max(0, s.blockedUntil - now);
}

// shortcut: cool-down is wall-clock, so changing the device clock bypasses it, upgrade by also checking a server date if the user asks
export function recordFailure(s: AttemptState, now: number): AttemptState {
  if (isBlocked(s, now)) return s;
  const failures = s.failures + 1;
  if (failures >= MAX_FAILURES) {
    return { failures: 0, blockedUntil: now + COOLDOWN_MS };
  }
  return { failures, blockedUntil: null };
}

export function recordSuccess(_s: AttemptState): AttemptState {
  return emptyAttempts();
}

export interface AttemptStore {
  load(personalNumber: string): Promise<AttemptState>;
  save(personalNumber: string, s: AttemptState): Promise<void>;
}

function isValidState(value: unknown): value is AttemptState {
  if (typeof value !== 'object' || value === null) return false;
  const { failures, blockedUntil } = value as { failures?: unknown; blockedUntil?: unknown };
  if (typeof failures !== 'number' || !Number.isInteger(failures)) return false;
  if (failures < 0 || failures > MAX_FAILURES) return false;
  if (blockedUntil === null) return true;
  return typeof blockedUntil === 'number' && Number.isFinite(blockedUntil);
}

export function createAttemptStore(storage: MetaStoreLike): AttemptStore {
  return {
    async load(personalNumber) {
      const key = attemptsKey(personalNumber);
      if (key === null) return emptyAttempts();
      try {
        const raw = await storage.getItem(key);
        if (raw === null || raw === undefined) return emptyAttempts();
        const parsed: unknown = JSON.parse(raw);
        if (!isValidState(parsed)) return emptyAttempts();
        return { failures: parsed.failures, blockedUntil: parsed.blockedUntil };
      } catch {
        return emptyAttempts();
      }
    },

    async save(personalNumber, s) {
      const key = attemptsKey(personalNumber);
      if (key === null) return;
      await storage.setItem(key, JSON.stringify({ failures: s.failures, blockedUntil: s.blockedUntil }));
    },
  };
}
