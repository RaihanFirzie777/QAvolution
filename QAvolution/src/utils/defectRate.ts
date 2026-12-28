// Phase 12 Enhancement 2 (task 68.1): Defect Rate (Requirement 68).
// Defect_Rate = Jumlah_Defect_Terbuka / Jumlah_Scenario * 100. Jumlah_Scenario = total TC Project_Cakupan,
// dengan Project_Cakupan ditentukan dari Cakupan_Aktif (`scope.source`).
// Semua fungsi murni: tanpa React, tanpa import native, dan tanpa request jaringan.
import type { Project } from '../types/scenario';
import { projectTaskKey, type ScopeResolution } from './defectScope';

/** Klausa JQL tiket yang belum selesai. */
export const OPEN_DEFECT_JQL = 'statusCategory != Done';
/** Tanda_Kosong (en dash). */
export const RATE_EMPTY = '–';

export type ScenarioScope =
  | { kind: 'ok'; count: number; projects: string[] }
  | { kind: 'unlinked' }
  | { kind: 'noScenario' };

export type OpenCount = { kind: 'loading' } | { kind: 'ok'; count: number } | { kind: 'error' };

export type DefectRateView =
  | { kind: 'loading' }
  | { kind: 'ok'; open: number; scenarios: number; value: number }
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
  /** Jumlah TC satu project (pemanggil: scenarioTestCasesForProject(state, id).length). */
  tcCountOf: (projectId: string) => number;
};

/** Status Project_In_Progress. */
const IN_PROGRESS: Project['status'] = 'Approved';

/**
 * Project_Cakupan sesuai `scope.source`, urutan mengikuti `projects`. productId null -> [].
 * - `default`: project Produk_Aktif berstatus 'Approved' dengan Jira_Task_Valid.
 * - `key`: project Produk_Aktif dengan Jira_Task_Valid sama dengan `scope.keys[0]` (sudah huruf besar).
 * - `project`: project Produk_Aktif dengan id `projectId` dan Jira_Task_Valid (paling banyak satu).
 */
export function scopeProjects(input: Omit<ScopeScenarioInput, 'tcCountOf'>): Project[] {
  const { projects, productId, scope, projectId } = input;
  if (productId === null) return [];
  const candidates = projects.filter((p) => p.productId === productId);
  switch (scope.source) {
    case 'default':
      return candidates.filter((p) => p.status === IN_PROGRESS && projectTaskKey(p) !== null);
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

/** `open / scenarios * 100`, atau null bila `scenarios` bukan bulat > 0 atau `open` bukan bulat >= 0. */
export function defectRate(open: number, scenarios: number): number | null {
  if (!Number.isInteger(scenarios) || scenarios <= 0 || !Number.isInteger(open) || open < 0) return null;
  return (open / scenarios) * 100;
}

/** Satu angka desimal diikuti `%`; koma desimal untuk `id`, titik untuk `en`. Nilai tidak hingga -> Tanda_Kosong. */
export function formatRate(value: number, locale: 'id' | 'en'): string {
  if (!Number.isFinite(value)) return RATE_EMPTY;
  const fixed = value.toFixed(1);
  return `${locale === 'id' ? fixed.replace('.', ',') : fixed}%`;
}

/** Gabungan Jumlah_Scenario dan status Jumlah_Defect_Terbuka menjadi tampilan Kartu_Defect_Rate. */
export function defectRateView(scenario: ScenarioScope, open: OpenCount): DefectRateView {
  if (scenario.kind === 'unlinked') return { kind: 'unlinked' };
  if (scenario.kind === 'noScenario') return { kind: 'noScenario' };
  if (open.kind === 'loading') return { kind: 'loading' };
  if (open.kind === 'error') return { kind: 'error' };
  const value = defectRate(open.count, scenario.count);
  if (value === null) return { kind: 'error' };
  return { kind: 'ok', open: open.count, scenarios: scenario.count, value };
}
