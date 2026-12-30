// src/utils/tcFilter.ts
// Phase 13 Part 2 (Requirement 87): pencarian dan filter status daftar TC di Continue Testing.
// Murni: tanpa React, tanpa import native, dan tanpa request jaringan.

import type { RunResult, ScenarioTestCase } from '../types/scenario';

export type TcStatusFilter = 'all' | 'notYet' | 'pass' | 'fail' | 'blocked';
export const TC_STATUS_FILTERS: readonly TcStatusFilter[] = ['all', 'notYet', 'pass', 'fail', 'blocked'];

const NUMBER_QUERY = /^(?:tc\s*-?\s*)?0*(\d+)$/;

/** Isi TC yang dicari (huruf kecil), tanpa label nomor. */
function fieldsOf(tc: ScenarioTestCase): string {
  return [tc.name, tc.functionName, tc.testData, ...(tc.steps ?? []), tc.expectedResult]
    .filter((v): v is string => typeof v === 'string')
    .join('\n')
    .toLowerCase();
}

/**
 * Requirement 87.3: query kosong cocok dengan semua TC. Query berbentuk nomor ("TC 04", "TC04", "04", "4") cocok
 * dengan TC bernomor itu, atau dengan TC yang isinya memuat angka itu (mis. key atau nomor HP). Selain itu substring
 * (tanpa beda huruf besar) pada label "TC NN - judul", Function, Data test, Test step, dan Expected result.
 */
export function matchesTcQuery(tc: ScenarioTestCase, no: number, query: string): boolean {
  const q = (typeof query === 'string' ? query : '').trim().toLowerCase();
  if (q === '') return true;
  const num = NUMBER_QUERY.exec(q);
  if (num) {
    if (Number(num[1]) === no) return true;
    // Bentuk "tc 04" hanya mencari nomor; angka polos juga dicari di isi TC.
    return /^\d+$/.test(q) && fieldsOf(tc).includes(q);
  }
  const label = `tc ${String(no).padStart(2, '0')} - `;
  return label.includes(q) || `${label}${fieldsOf(tc)}`.includes(q);
}

function statusKey(result: RunResult | null | undefined): Exclude<TcStatusFilter, 'all'> {
  if (result === 'Pass') return 'pass';
  if (result === 'Fail') return 'fail';
  if (result === 'Blocked') return 'blocked';
  return 'notYet';
}

/** Jumlah TC per chip filter. `all` = jumlah semua TC. */
export function tcStatusCounts(results: readonly (RunResult | null | undefined)[]): Record<TcStatusFilter, number> {
  const counts: Record<TcStatusFilter, number> = { all: 0, notYet: 0, pass: 0, fail: 0, blocked: 0 };
  for (const r of results) {
    counts.all += 1;
    counts[statusKey(r)] += 1;
  }
  return counts;
}

/** True bila status TC cocok dengan filter. */
export function matchesStatusFilter(result: RunResult | null | undefined, filter: TcStatusFilter): boolean {
  return filter === 'all' || statusKey(result) === filter;
}

export type TcFilterItem = { id: string; no: number; tc: ScenarioTestCase; result: RunResult | null };

/** Id TC yang tampil setelah filter status dan pencarian, urutan sama dengan `items`. */
export function filterTestCaseIds(items: readonly TcFilterItem[], filter: TcStatusFilter, query: string): string[] {
  return items
    .filter((it) => matchesStatusFilter(it.result, filter) && matchesTcQuery(it.tc, it.no, query))
    .map((it) => it.id);
}
