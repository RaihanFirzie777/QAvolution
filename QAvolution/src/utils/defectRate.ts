// Phase 12 Enhancement 2 (task 68.1): Defect Rate (Requirement 68).
// Phase 13 (task 97.1, Requirement 99): Defect_Rate = Total_Defect (semua status) / Jumlah_Scenario * 100,
// contoh 5 defect / 100 scenario -> 5,0%. Jumlah_Scenario = total TC Project_Cakupan, dengan Project_Cakupan
// ditentukan dari Cakupan_Aktif (`scope.source`).
// Kategori_Status: Done dan In Progress dihitung lewat JQL `statusCategory`; Open = total - done - inProgress,
// unresolved = open + inProgress.
// Semua fungsi murni: tanpa React, tanpa import native, dan tanpa request jaringan.
import type { Project } from '../types/scenario';
import { defaultScopeProjects, projectTaskKey, type ScopeResolution } from './defectScope';
import type { SprintWindow } from './sprint';

/** Klausa JQL Kategori_Status Done. */
export const DONE_DEFECT_JQL = 'statusCategory = Done';
/** Klausa JQL Kategori_Status In Progress. */
export const IN_PROGRESS_DEFECT_JQL = 'statusCategory = "In Progress"';
/** Tanda_Kosong (en dash). */
export const RATE_EMPTY = '–';

export type ScenarioScope =
  | { kind: 'ok'; count: number; projects: string[] }
  | { kind: 'unlinked' }
  | { kind: 'noScenario' };

export type StatusCategoryCounts = { open: number; inProgress: number; done: number; total: number; unresolved: number };
/** Hasil satu pencarian jumlah (Pencarian_Grafik atau Pencarian_Kategori). */
export type CountResult = { kind: 'loading' } | { kind: 'ok'; count: number } | { kind: 'error' };
export type CategoryView = { kind: 'loading' } | { kind: 'ok'; counts: StatusCategoryCounts } | { kind: 'error' };

export type DefectRateView =
  | { kind: 'loading' }
  | {
      kind: 'ok';
      total: number;
      open: number;
      inProgress: number;
      done: number;
      unresolved: number;
      scenarios: number;
      value: number;
    }
  | { kind: 'unlinked' }
  | { kind: 'noScenario' }
  | { kind: 'error' };

/** Kunci keterangan Kartu_Defect_Rate untuk tampilan yang menampilkan Tanda_Kosong. */
export const RATE_NOTE_KEY = {
  unlinked: 'defect.rate.unlinked',
  noScenario: 'defect.rate.noScenario',
  error: 'defect.rate.failed',
} as const;

export type ScopeScenarioInput = {
  projects: readonly Project[];
  productId: string | null;
  scope: ScopeResolution;
  /** Project terpilih di filter (DefectFilters.projectId). Hanya dibaca untuk scope.source 'project'. */
  projectId: string | null;
  /** Jendela sprint berjalan. Hanya dibaca untuk scope.source 'default' (Completed di jendela ikut). */
  window: SprintWindow;
  /** Jumlah TC satu project (pemanggil: scenarioTestCasesForProject(state, id).length). */
  tcCountOf: (projectId: string) => number;
};

/**
 * Project_Cakupan sesuai `scope.source`, urutan mengikuti `projects`. productId null -> [].
 * - `default`: Cakupan_Bawaan `defaultScopeProjects(projects, productId, window)`, yaitu project Produk_Aktif
 *   dengan Jira_Task_Valid yang berstatus 'Approved' berapa pun tanggalnya, atau 'Completed' dengan `createdAt`
 *   di jendela sprint. Sama dengan sumber `defaultScopeKeys`, sehingga Jumlah_Scenario dan JQL membaca project
 *   yang sama.
 * - `key`: project Produk_Aktif dengan Jira_Task_Valid sama dengan `scope.keys[0]` (sudah huruf besar).
 * - `project`: project Produk_Aktif dengan id `projectId` dan Jira_Task_Valid (paling banyak satu).
 */
export function scopeProjects(input: Omit<ScopeScenarioInput, 'tcCountOf'>): Project[] {
  const { projects, productId, scope, projectId, window } = input;
  if (productId === null) return [];
  const candidates = projects.filter((p) => p.productId === productId);
  switch (scope.source) {
    case 'default':
      return defaultScopeProjects(projects, productId, window);
    case 'key': {
      const key = scope.keys[0];
      if (typeof key !== 'string') return [];
      return candidates.filter((p) => projectTaskKey(p) === key);
    }
    case 'project': {
      if (typeof projectId !== 'string' || projectId === '') return [];
      const found = candidates.find((p) => p.id === projectId && projectTaskKey(p) !== null);
      return found ? [found] : [];
    }
    default:
      return [];
  }
}

/** Jumlah TC satu project yang aman: tidak hingga atau NaN -> 0, pecahan dipotong, negatif -> 0. */
function safeCount(n: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.trunc(n));
}

/** Jumlah_Scenario Project_Cakupan, atau `unlinked`/`noScenario` bila Defect_Rate tidak dapat dihitung. */
export function scopeScenarioCount(input: ScopeScenarioInput): ScenarioScope {
  const list = scopeProjects(input);
  if (list.length === 0) {
    return input.scope.source === 'default' ? { kind: 'noScenario' } : { kind: 'unlinked' };
  }
  let count = 0;
  for (const p of list) count += safeCount(input.tcCountOf(p.id));
  if (count === 0) return { kind: 'noScenario' };
  return { kind: 'ok', count, projects: list.map((p) => p.id) };
}

/** Bilangan bulat >= 0 (NaN, tidak hingga, pecahan, dan negatif ditolak). */
function isCount(n: number): boolean {
  return Number.isInteger(n) && n >= 0;
}

/**
 * Pembagian Kategori_Status dari Total_Defect dan dua hitungan Pencarian_Kategori.
 * null bila salah satu nilai bukan bulat >= 0 atau `done + inProgress > total`.
 */
export function statusCategoryCounts(total: number, done: number, inProgress: number): StatusCategoryCounts | null {
  if (!isCount(total) || !isCount(done) || !isCount(inProgress)) return null;
  if (done + inProgress > total) return null;
  const open = total - done - inProgress;
  return { open, inProgress, done, total, unresolved: open + inProgress };
}

/** Gabungan tiga hasil pencarian: `error` menang atas `loading`; semua `ok` -> hitungan, tidak konsisten -> `error`. */
export function categoryView(total: CountResult, done: CountResult, inProgress: CountResult): CategoryView {
  if (total.kind === 'error' || done.kind === 'error' || inProgress.kind === 'error') return { kind: 'error' };
  if (total.kind === 'loading' || done.kind === 'loading' || inProgress.kind === 'loading') return { kind: 'loading' };
  const counts = statusCategoryCounts(total.count, done.count, inProgress.count);
  return counts === null ? { kind: 'error' } : { kind: 'ok', counts };
}

/** `total / scenarios * 100` (total semua status), atau null bila `scenarios` bukan bulat > 0 atau `total` bukan bulat >= 0. */
export function defectRate(total: number, scenarios: number): number | null {
  if (!Number.isInteger(scenarios) || scenarios <= 0 || !isCount(total)) return null;
  return (total / scenarios) * 100;
}

/** Satu angka desimal diikuti `%`; koma desimal untuk `id`, titik untuk `en`. Nilai tidak hingga -> Tanda_Kosong. */
export function formatRate(value: number, locale: 'id' | 'en'): string {
  if (!Number.isFinite(value)) return RATE_EMPTY;
  const fixed = value.toFixed(1);
  return `${locale === 'id' ? fixed.replace('.', ',') : fixed}%`;
}

/** Gabungan Jumlah_Scenario dan hitungan Kategori_Status menjadi tampilan Kartu_Defect_Rate. */
export function defectRateView(scenario: ScenarioScope, categories: CategoryView): DefectRateView {
  if (scenario.kind === 'unlinked') return { kind: 'unlinked' };
  if (scenario.kind === 'noScenario') return { kind: 'noScenario' };
  if (categories.kind === 'loading') return { kind: 'loading' };
  if (categories.kind === 'error') return { kind: 'error' };
  const { counts } = categories;
  const value = defectRate(counts.total, scenario.count);
  if (value === null) return { kind: 'error' };
  return {
    kind: 'ok',
    total: counts.total,
    open: counts.open,
    inProgress: counts.inProgress,
    done: counts.done,
    unresolved: counts.unresolved,
    scenarios: scenario.count,
    value,
  };
}
