// src/utils/dashboardView.ts
// Phase 13 Dashboard Redesign (Requirement 103): Helper_Tampilan murni untuk Dashboard.
// Murni: tanpa React, tanpa import native, dan tanpa request jaringan.
//
// Aturan tiap fungsi:
// - sprintExecution(counts): nilai tidak hingga atau ≤ 0 dihitung 0 (aturan `safe` sama dengan projectSummary.ts).
//   Total tidak valid atau 0 → semua 0. executed = min(total, pass + fail + blocked); percent = executed ÷ total × 100
//   tanpa pembulatan, dijepit 0..100; segments = runSegments(counts).
// - formatPercent1(value, locale): satu desimal diikuti `%`; koma desimal untuk `id`, titik untuk `en`;
//   nilai tidak hingga diformat sebagai 0.
// - formatHistoryTime(iso, locale, now): `<tanggal> <bulan singkat>[ <tahun>] • <HH><pemisah><mm>` menurut waktu lokal.
//   Bulan dari tabel manual id/en, jam dan menit dua digit, pemisah `.` (id) atau `:` (en), tahun hanya bila berbeda
//   dari tahun lokal `now`. ISO yang tidak bisa dibaca → teks masukan apa adanya.
// - historyDescriptionParts(text): Pola_Status `Scenario "<judul>": <sisa>` → bold judul + plain `: <sisa>`;
//   Pola_Tiket `<n> tiket|ticket|tickets · <KEY>` → plain `<n> <kata>` + plain ` • ` + mono KEY;
//   selain itu satu bagian plain dengan teks persis masukan.

import type { SummaryCounts } from './projectSummary';
import { runSegments } from './projectSummary';

export type DashLocale = 'id' | 'en';

export type SprintExecution = {
  /** Pass + Fail + Blocked, dijepit ke total. */
  executed: number;
  /** Total TC (0 bila tidak valid). */
  total: number;
  /** executed ÷ total × 100 tanpa pembulatan, 0..100; 0 bila total 0. */
  percent: number;
  /** Persen segmen bar, sama dengan runSegments. */
  segments: { pass: number; fail: number; blocked: number };
};

export type DescriptionPart = { kind: 'bold' | 'mono' | 'plain'; text: string };

/** Nilai hingga dan tidak negatif; selain itu 0. */
function safe(v: number): number {
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Angka eksekusi sprint untuk Progres_Sprint (Requirement 103.2, 103.3). */
export function sprintExecution(counts: SummaryCounts): SprintExecution {
  const total = safe(counts.total);
  if (total === 0) {
    return { executed: 0, total: 0, percent: 0, segments: { pass: 0, fail: 0, blocked: 0 } };
  }
  const executed = Math.min(total, safe(counts.pass) + safe(counts.fail) + safe(counts.blocked));
  const percent = Math.min(100, Math.max(0, (executed / total) * 100));
  return { executed, total, percent, segments: runSegments(counts) };
}

/** Persen satu desimal, mis. `6,9%` (id) atau `6.9%` (en) (Requirement 103.4, 103.5). */
export function formatPercent1(value: number, locale: DashLocale): string {
  const v = Number.isFinite(value) ? value : 0;
  const fixed = v.toFixed(1);
  return `${locale === 'id' ? fixed.replace('.', ',') : fixed}%`;
}

const MONTHS: Record<DashLocale, readonly string[]> = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Waktu entri Riwayat_Terakhir, mis. `30 Des • 06.53` atau `30 Dec 2024 • 06:53` (Requirement 103.7–103.9). */
export function formatHistoryTime(iso: string, locale: DashLocale, now: Date): string {
  if (typeof iso !== 'string') return String(iso);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = locale === 'id' ? MONTHS.id : MONTHS.en;
  const sep = locale === 'id' ? '.' : ':';
  const year = d.getFullYear();
  const yearPart = year !== now.getFullYear() ? ` ${year}` : '';
  return `${d.getDate()} ${months[d.getMonth()]}${yearPart} • ${pad2(d.getHours())}${sep}${pad2(d.getMinutes())}`;
}

const STATUS_PATTERN = /^Scenario "(.+)"(: [^"]*)$/s;
const TICKET_PATTERN = /^(\d+ (?:tiket|tickets?)) · (.+)$/s;

/** Pecah deskripsi riwayat menjadi Bagian_Deskripsi (Requirement 103.10–103.12). */
export function historyDescriptionParts(text: string): DescriptionPart[] {
  const status = STATUS_PATTERN.exec(text);
  if (status) {
    return [
      { kind: 'bold', text: status[1] },
      { kind: 'plain', text: status[2] },
    ];
  }
  const ticket = TICKET_PATTERN.exec(text);
  if (ticket) {
    return [
      { kind: 'plain', text: ticket[1] },
      { kind: 'plain', text: ' • ' },
      { kind: 'mono', text: ticket[2] },
    ];
  }
  return [{ kind: 'plain', text }];
}
