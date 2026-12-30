// src/utils/recentActivity.ts
// Phase 13 Part 2 (Requirement 85): waktu aktivitas TC, daftar Recent Activity di Detail Project, waktu relatif,
// stempel aktivitas, dan pembersih field aktivitas saat state dimuat.
// Murni: tanpa React, tanpa import native, dan tanpa request jaringan.

import type { RunResult, RunTestCaseResult, ScenarioTestCase } from '../types/scenario';

export type ActivityBy = { pn: string; name: string | null };

function validIso(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Date.parse(v));
}

/**
 * Waktu aktivitas satu TC (Requirement 85.4): `updatedAt` bila valid, selain itu `capturedAt` evidence terbaru
 * (data lama), selain itu null.
 */
export function activityTimeOf(entry: RunTestCaseResult | undefined | null): string | null {
  if (!entry) return null;
  if (validIso(entry.updatedAt)) return entry.updatedAt;
  let best: string | null = null;
  let bestMs = Number.NEGATIVE_INFINITY;
  for (const ev of entry.evidence ?? []) {
    if (!validIso(ev?.capturedAt)) continue;
    const ms = Date.parse(ev.capturedAt);
    if (ms > bestMs) {
      bestMs = ms;
      best = ev.capturedAt;
    }
  }
  return best;
}

export type RecentActivityItem = {
  tcId: string;
  /** Nomor TC (urutan di project, mulai 1). */
  no: number;
  name: string;
  result: RunResult | null;
  at: string;
  by: ActivityBy | null;
};

/**
 * Paling banyak `limit` TC yang terakhir diubah (Requirement 85.5): urut waktu menurun, waktu sama urut nomor
 * menaik. TC tanpa waktu aktivitas tidak masuk daftar.
 */
export function recentActivity(
  testCases: readonly ScenarioTestCase[],
  results: readonly RunTestCaseResult[],
  limit = 3,
): RecentActivityItem[] {
  const max = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 0;
  if (max === 0) return [];
  const byId = new Map<string, RunTestCaseResult>();
  for (const r of results) if (r && !byId.has(r.scenarioTestCaseId)) byId.set(r.scenarioTestCaseId, r);
  const items: (RecentActivityItem & { ms: number })[] = [];
  testCases.forEach((tc, index) => {
    const entry = byId.get(tc.id);
    const at = activityTimeOf(entry);
    if (at === null || !entry) return;
    const by = entry.updatedBy && typeof entry.updatedBy.pn === 'string' ? entry.updatedBy : null;
    items.push({ tcId: tc.id, no: index + 1, name: tc.name, result: entry.result ?? null, at, by, ms: Date.parse(at) });
  });
  items.sort((a, b) => b.ms - a.ms || a.no - b.no);
  return items.slice(0, max).map(({ ms: _ms, ...rest }) => rest);
}

export type RelativeTime = { kind: 'now' } | { kind: 'min' | 'hour' | 'day'; n: number } | { kind: 'date' };

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Bagian waktu relatif (Requirement 85.6). ISO tidak valid: null. */
export function relativeTimeParts(iso: string, now: Date): RelativeTime | null {
  if (!validIso(iso)) return null;
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) return null;
  const diff = nowMs - Date.parse(iso);
  if (diff < MIN) return { kind: 'now' };
  if (diff < HOUR) return { kind: 'min', n: Math.floor(diff / MIN) };
  if (diff < DAY) return { kind: 'hour', n: Math.floor(diff / HOUR) };
  if (diff < 7 * DAY) return { kind: 'day', n: Math.floor(diff / DAY) };
  return { kind: 'date' };
}

/** Stempel aktivitas (Requirement 85.9): entri baru dengan `updatedAt` dan `updatedBy`. */
export function stampEntry(entry: RunTestCaseResult, by: ActivityBy, now: Date): RunTestCaseResult {
  const name = typeof by.name === 'string' && by.name.trim() !== '' ? by.name.trim() : null;
  return { ...entry, updatedAt: now.toISOString(), updatedBy: { pn: by.pn, name } };
}

function validBy(v: unknown): v is ActivityBy {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return typeof r.pn === 'string' && (r.name === null || typeof r.name === 'string');
}

/**
 * Membuang `updatedAt` yang bukan tanggal valid dan `updatedBy` yang bentuknya salah (Requirement 85.3).
 * Mengembalikan objek yang sama bila tidak ada yang dibuang.
 */
export function sanitizeResultActivity<T extends RunTestCaseResult>(entry: T): T {
  const rec = entry as T & Record<string, unknown>;
  const badAt = 'updatedAt' in rec && !validIso(rec.updatedAt);
  const badBy = 'updatedBy' in rec && !validBy(rec.updatedBy);
  if (!badAt && !badBy) return entry;
  const next = { ...rec };
  if (badAt) delete next.updatedAt;
  if (badBy) delete next.updatedBy;
  return next as T;
}
