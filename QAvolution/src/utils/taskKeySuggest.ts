// Phase 12 Enhancement 2 (task 67.1): saran key Jira Task di sheet filter Defect Tracker (Requirement 67).
// Pola_Saran = input yang setelah di-trim cocok SUGGEST_PATTERN. Saran_Lokal berasal dari ProjectTaskOption
// Produk_Aktif yang taskKey-nya berawalan input (huruf besar); Saran_Remote berasal dari pickIssues (Jira issue
// picker). Penggabungan menaruh Saran_Lokal lebih dulu, unik per key (huruf besar), paling banyak Batas_Saran.
// Semua fungsi murni: tanpa React, tanpa import native, dan tanpa request jaringan.
import type { ProjectTaskOption } from './defectScope';

export type TaskKeySuggestion = { key: string; title: string };

/** Batas_Saran. */
export const SUGGEST_LIMIT = 3;

/** Jeda_Saran sebelum pickIssues. */
export const SUGGEST_DELAY_MS = 400;

/** Pola_Saran. */
export const SUGGEST_PATTERN = /^[A-Za-z][A-Za-z0-9_]*-\d{3,}$/;

/** Benar tepat bila input string dan input.trim() cocok SUGGEST_PATTERN. */
export function shouldSuggest(input: unknown): boolean {
  return typeof input === 'string' && SUGGEST_PATTERN.test(input.trim());
}

/**
 * Prefiks = input.trim().toUpperCase(); prefiks kosong: []. Option dengan taskKey.toUpperCase() berawalan prefiks,
 * urutan options, satu per taskKey, title = taskTitle.trim() atau projectTitle bila kosong.
 */
export function localSuggestions(options: readonly ProjectTaskOption[], input: string): TaskKeySuggestion[] {
  const prefix = typeof input === 'string' ? input.trim().toUpperCase() : '';
  if (prefix === '') return [];
  const seen = new Set<string>();
  const out: TaskKeySuggestion[] = [];
  for (const o of options) {
    if (!o.taskKey.toUpperCase().startsWith(prefix)) continue;
    if (seen.has(o.taskKey)) continue;
    seen.add(o.taskKey);
    const taskTitle = o.taskTitle.trim();
    out.push({ key: o.taskKey, title: taskTitle !== '' ? taskTitle : o.projectTitle });
  }
  return out;
}

/** Lokal lalu remote, unik per key.toUpperCase(), paling banyak limit (limit <= 0: []). */
export function mergeSuggestions(
  local: readonly TaskKeySuggestion[],
  remote: readonly TaskKeySuggestion[],
  limit: number = SUGGEST_LIMIT,
): TaskKeySuggestion[] {
  if (!(limit > 0)) return [];
  const seen = new Set<string>();
  const out: TaskKeySuggestion[] = [];
  for (const item of [...local, ...remote]) {
    if (out.length >= limit) break;
    const k = item.key.toUpperCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

/** shouldSuggest(input) && unik(local) < SUGGEST_LIMIT. */
export function needsRemote(input: string, local: readonly TaskKeySuggestion[]): boolean {
  if (!shouldSuggest(input)) return false;
  const unique = new Set(local.map((s) => s.key.toUpperCase()));
  return unique.size < SUGGEST_LIMIT;
}
