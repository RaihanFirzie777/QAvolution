// Phase 10 Part 3: agregasi murni untuk grafik defect (Requirement 7.1, 7.3).
// Tanpa React, tanpa import native, dan tanpa request jaringan.
import type { IssueRow } from './defectIssueRow';

export type CountItem = { label: string; count: number };
export type DayCount = { /** YYYY-MM-DD */ date: string; count: number };

/** Label untuk Status atau Priority yang kosong. */
export const UNKNOWN_LABEL = '-';

function countBy(issues: readonly IssueRow[], pick: (i: IssueRow) => string): CountItem[] {
  const map = new Map<string, number>();
  for (const issue of issues) {
    const label = pick(issue).trim() || UNKNOWN_LABEL;
    map.set(label, (map.get(label) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Jumlah per Status Jira, terbanyak dahulu. Jumlah seluruh bagian = jumlah masukan. */
export function countByStatus(issues: readonly IssueRow[]): CountItem[] {
  return countBy(issues, (i) => i.status);
}

/** Jumlah per Priority, terbanyak dahulu. Jumlah seluruh bagian = jumlah masukan. */
export function countByPriority(issues: readonly IssueRow[]): CountItem[] {
  return countBy(issues, (i) => i.priority);
}

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * Jumlah tiket dibuat per hari untuk `days` hari terakhir yang berakhir di `today` (YYYY-MM-DD),
 * dari yang terlama. Tanggal diambil dari 10 karakter pertama `created` (tanggal menurut Jira).
 * Tiket di luar jendela atau tanpa tanggal tidak dihitung, jadi jumlahnya bisa kurang dari masukan.
 */
export function countPerDay(issues: readonly IssueRow[], days: number, today: string): DayCount[] {
  if (!(days > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return [];
  const n = Math.trunc(days);
  const out: DayCount[] = Array.from({ length: n }, (_, i) => ({ date: shiftDay(today, i - (n - 1)), count: 0 }));
  const index = new Map(out.map((d, i) => [d.date, i]));
  for (const issue of issues) {
    const at = index.get(issue.created.slice(0, 10));
    if (at !== undefined) out[at].count += 1;
  }
  return out;
}
