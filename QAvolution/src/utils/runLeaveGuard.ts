// Penjaga saat keluar dari layar Continue testing (Requirement 105.1, 105.2, 105.3, 105.8).
// Logika murni: tanpa React dan tanpa native. Hanya status (result) yang dibandingkan, bukan evidence.

import type { RunResult, RunTestCaseResult } from '../types/scenario';

type Results = Record<string, RunTestCaseResult>;

function statusOf(source: Results, id: string): RunResult | null {
  return source[id]?.result ?? null;
}

/** True bila ada id di testCaseIds yang statusnya berbeda antara baseline dan current. */
export function hasUnsentStatusChanges(
  baseline: Results,
  current: Results,
  testCaseIds: readonly string[],
): boolean {
  return testCaseIds.some((id) => statusOf(baseline, id) !== statusOf(current, id));
}

/**
 * Objek baru berisi entri current, dengan status id di testCaseIds yang berbeda dikembalikan ke
 * status baseline. Evidence tetap dari current (Requirement 105.8). Input tidak diubah.
 */
export function revertStatuses(baseline: Results, current: Results, testCaseIds: readonly string[]): Results {
  const out: Results = { ...current };
  for (const id of testCaseIds) {
    const base = statusOf(baseline, id);
    if (base === statusOf(current, id)) continue;
    const existing = current[id];
    out[id] = existing
      ? { ...existing, result: base }
      : { scenarioTestCaseId: id, result: base, evidence: [] };
  }
  return out;
}

/** Salinan entri untuk dipakai sebagai kondisi dasar (evidence disalin sebagai array baru). */
export function snapshotStatuses(source: Results): Results {
  const out: Results = {};
  for (const id of Object.keys(source)) {
    const entry = source[id];
    out[id] = { ...entry, evidence: [...entry.evidence] };
  }
  return out;
}

/**
 * Keputusan saat user mencoba keluar dari layar Continue testing (Requirement 105.2, 105.9).
 * 'hold': pengiriman berjalan, back ditahan. 'leave': keluar langsung. 'confirm': tampilkan pop-up.
 */
export type LeaveDecision = 'hold' | 'leave' | 'confirm';

export function leaveDecision(input: { sending: boolean; hasChanges: boolean }): LeaveDecision {
  if (input.sending) return 'hold';
  return input.hasChanges ? 'confirm' : 'leave';
}
