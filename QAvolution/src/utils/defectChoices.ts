// Phase 10 Part 3 (task 33.1): satu sumber pilihan Priority dan Demand untuk form tiket, form Update, dan
// filter Defect Tracker (Requirement 34). Murni: tanpa React, tanpa import native, tanpa jaringan.
import { DEFECT_DEMAND_OPTIONS } from '../constants/defectJira';

/** Daftar Priority cadangan bila Jira tidak memberi daftar. */
export const FALLBACK_PRIORITY_NAMES: readonly string[] = ['Highest', 'Critical', 'Medium', 'Low'];

/** Pilihan Demand filter (satu sumber dengan form tiket). */
export const DEMAND_FILTER_OPTIONS = DEFECT_DEMAND_OPTIONS;

/**
 * Daftar nama Priority: urutan dari Jira dipertahankan, di-trim, entri kosong dan duplikat dibuang.
 * Hasil kosong (atau masukan null/undefined) memakai `fallback`.
 */
export function priorityChoices(
  jiraNames: readonly string[] | null | undefined,
  fallback: readonly string[] = FALLBACK_PRIORITY_NAMES,
): string[] {
  const out: string[] = [];
  for (const raw of Array.isArray(jiraNames) ? jiraNames : []) {
    if (typeof raw !== 'string') continue;
    const name = raw.trim();
    if (name !== '' && !out.includes(name)) out.push(name);
  }
  if (out.length > 0) return out;
  const fb: string[] = [];
  for (const raw of fallback) {
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (name !== '' && !fb.includes(name)) fb.push(name);
  }
  return fb;
}

/**
 * Priority terpilih bawaan: nama yang sama dengan 'Medium' (tanpa peka huruf besar), bila tidak ada
 * satu-satunya yang diawali 'Medium', bila tidak opsi pertama. Daftar kosong: 'Medium'.
 */
export function defaultPriorityName(choices: readonly string[]): string {
  const list = choices.filter((c) => typeof c === 'string' && c.trim() !== '');
  if (list.length === 0) return 'Medium';
  const exact = list.find((c) => c.trim().toLowerCase() === 'medium');
  if (exact !== undefined) return exact;
  const prefixed = list.filter((c) => c.trim().toLowerCase().startsWith('medium'));
  if (prefixed.length === 1) return prefixed[0];
  return list[0];
}

/** Jumlah pilihan Priority terbanyak yang masih ditampilkan sebagai chip; lebih dari ini memakai dropdown. */
export const PRIORITY_CHIP_MAX = 5;

/** True bila pilihan cukup sedikit untuk chip, false bila perlu dropdown selebar penuh. */
export function showPriorityAsChips(choiceCount: number): boolean {
  return choiceCount <= PRIORITY_CHIP_MAX;
}

/**
 * Mengisi Priority bawaan dari daftar pilihan yang sudah dimuat. Bila user sudah mengubah Priority
 * (`userChanged`), form dikembalikan apa adanya (objek yang sama). Bila tidak, Priority menjadi
 * defaultPriorityName(choices); objek yang sama dikembalikan bila nilainya sudah sama.
 */
export function ensureDefaultPriority<T extends { priority: string }>(
  form: T,
  choices: readonly string[],
  userChanged: boolean,
): T {
  if (userChanged) return form;
  const next = defaultPriorityName(choices);
  return form.priority === next ? form : { ...form, priority: next };
}
