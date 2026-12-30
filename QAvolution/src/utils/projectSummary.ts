// src/utils/projectSummary.ts
// Phase 13 (Requirement 73): angka dan aksi Kartu_Ringkasan_Run di Detail Project.
// Murni: tanpa React, tanpa import native, dan tanpa request jaringan.

import type { ProjectProgress } from '../store/projectProgress';

export type SummaryCounts = Pick<ProjectProgress, 'pass' | 'fail' | 'blocked' | 'total'>;

/** Nilai hingga dan tidak negatif; selain itu 0. */
function safe(v: number): number {
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/**
 * Persen TC yang sudah dinilai (Pass, Fail, atau Blocked) dari Total, dibulatkan dan dijepit 0..100.
 * 0 bila Total tidak lebih dari 0 atau bukan bilangan hingga (Requirement 73.5).
 */
export function executedPercent(p: SummaryCounts): number {
  const total = p.total;
  if (!Number.isFinite(total) || total <= 0) return 0;
  const done = safe(p.pass) + safe(p.fail) + safe(p.blocked);
  const pct = Math.round((done / total) * 100);
  if (!Number.isFinite(pct)) return 0;
  return Math.min(100, Math.max(0, pct));
}

/**
 * Lebar persen segmen progress bar bertumpuk (Requirement 73.2, 73.6). Setiap segmen tidak negatif dan
 * jumlahnya tidak lebih dari 100; data tidak konsisten dipotong berurutan Pass, Fail, lalu Blocked.
 */
export function runSegments(p: SummaryCounts): { pass: number; fail: number; blocked: number } {
  const total = p.total;
  if (!Number.isFinite(total) || total <= 0) return { pass: 0, fail: 0, blocked: 0 };
  let left = 100;
  const take = (v: number): number => {
    const w = Math.min(left, (safe(v) / total) * 100);
    left -= w;
    return w;
  };
  const pass = take(p.pass);
  const fail = take(p.fail);
  const blocked = take(p.blocked);
  return { pass, fail, blocked };
}

export type FooterAction = 'openScPage' | 'openRun' | 'noSession' | 'send' | 'resend' | null;

/**
 * Aksi di kanan footer kartu (Requirement 73.7). Urutan prioritas sama dengan RunCard lama: run pratinjau hanya
 * membuka SC Page; run terkirim membuka halamannya; SC Page; tanpa session; belum terkirim; selain itu kirim ulang.
 */
export function runFooterAction(input: {
  isPreview: boolean;
  status: string;
  scPageUrl: string | null | undefined;
  hasSession: boolean;
}): FooterAction {
  const hasScPage = (input.scPageUrl ?? '').trim() !== '';
  if (input.isPreview) return hasScPage ? 'openScPage' : null;
  if (input.status === 'sent') return 'openRun';
  if (hasScPage) return 'openScPage';
  if (!input.hasSession) return 'noSession';
  if (input.status === 'not_sent') return 'send';
  return 'resend';
}

/** Key issue dari link Jira `.../browse/KEY` (tanpa query dan hash). Null bila tidak ada. */
export function keyFromUrl(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  const m = /\/browse\/([^/?#\s]+)/.exec(url.trim());
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}
