// Phase 12 (task 53.1): cakupan Defect Tracker dari Jira_Task project (Requirement 51, 52).
// Phase 13 (task 96.4, Requirement 98.3-98.6): Cakupan_Bawaan = project Produk_Aktif dengan key Jira Task valid
// yang berstatus 'Approved' (In Progress) berapa pun tanggalnya, atau 'Completed' (Done) dengan createdAt di
// Jendela_Sprint menurut isInSprintWindow. Project 'Draft' tidak ikut. defaultScopeKeys = key unik project itu,
// urut naik. Filter key Jira Task atau Project menggantikan cakupan itu (prioritas taskKey > projectId > bawaan),
// dan Jendela_Sprint hanya dipakai di cabang bawaan. JQL memakai format yang sama dengan buildGroupScopeJql lama.
// Semua fungsi murni: tanpa React, tanpa import native, dan tanpa request jaringan.
//
// Impor store/scenario aman: store/scenario tidak mengimpor modul ini (langsung maupun tidak langsung), dan
// modul itu sudah diimpor oleh tes jest lain tanpa modul native. utils/sprint hanya mengimpor constants/config.
import { compareProjectsByActivity } from '../store/scenario';
import type { Project, ProjectStatus } from '../types/scenario';
import { parseJiraIssueKey } from './jiraIssueLink';
import { isInSprintWindow, type SprintWindow } from './sprint';

export type ProjectTaskOption = {
  projectId: string;
  projectTitle: string;
  status: ProjectStatus;
  taskKey: string;
  taskTitle: string;
};

export type ScopeSource = 'default' | 'project' | 'key';

export type ScopeResolution = { keys: string[]; source: ScopeSource };

/**
 * Field filter yang dibaca cakupan. Setara dengan `Pick<DefectFilters, 'projectId' | 'taskKey'>` setelah
 * task 53.3 menambahkan kedua field itu ke DefectFilters (tipe struktural, jadi DefectFilters tetap cocok).
 */
export type ScopeFilter = { projectId: string | null; taskKey: string | null };

/** Status Project_In_Progress. */
const IN_PROGRESS: ProjectStatus = 'Approved';

/** Status project Done (ikut Cakupan_Bawaan hanya bila createdAt di Jendela_Sprint). */
const DONE: ProjectStatus = 'Completed';

/** Key valid project (lolos `parseJiraIssueKey(key) === key`) atau null. */
export function projectTaskKey(p: Pick<Project, 'jiraTaskKey'>): string | null {
  const key = p.jiraTaskKey;
  if (typeof key !== 'string') return null;
  return parseJiraIssueKey(key) === key ? key : null;
}

/** Project Produk_Aktif dengan key valid (status apa pun), urut `compareProjectsByActivity`. productId null -> []. */
export function projectTaskOptions(projects: readonly Project[], productId: string | null): ProjectTaskOption[] {
  if (productId === null) return [];
  const options: ProjectTaskOption[] = [];
  for (const p of [...projects].filter((x) => x.productId === productId).sort(compareProjectsByActivity)) {
    const taskKey = projectTaskKey(p);
    if (taskKey === null) continue;
    options.push({
      projectId: p.id,
      projectTitle: p.title,
      status: p.status,
      taskKey,
      taskTitle: typeof p.jiraTaskTitle === 'string' ? p.jiraTaskTitle : '',
    });
  }
  return options;
}

/**
 * Cakupan_Bawaan: project Produk_Aktif dengan key valid yang berstatus Approved berapa pun tanggalnya, atau
 * Completed dengan `isInSprintWindow(p.createdAt, window)`. Draft tidak ikut. Urutan `projects` dipertahankan.
 * productId null -> [].
 */
export function defaultScopeProjects(
  projects: readonly Project[],
  productId: string | null,
  window: SprintWindow,
): Project[] {
  if (productId === null) return [];
  return projects.filter(
    (p) =>
      p.productId === productId &&
      projectTaskKey(p) !== null &&
      (p.status === IN_PROGRESS || (p.status === DONE && isInSprintWindow(p.createdAt, window))),
  );
}

/** Key unik `defaultScopeProjects`, urut naik. productId null -> []. */
export function defaultScopeKeys(
  projects: readonly Project[],
  productId: string | null,
  window: SprintWindow,
): string[] {
  const keys = new Set<string>();
  for (const p of defaultScopeProjects(projects, productId, window)) {
    const key = projectTaskKey(p);
    if (key !== null) keys.add(key);
  }
  return [...keys].sort();
}

/**
 * Prioritas: taskKey valid > projectId > bawaan. taskKey dibaca lewat `parseJiraIssueKey` (hasil huruf besar).
 * projectId yang tidak ditemukan di Produk_Aktif atau project tanpa key valid menghasilkan keys [].
 * `window` hanya dipakai di cabang bawaan (`defaultScopeKeys`).
 */
export function scopeKeysFor(
  projects: readonly Project[],
  productId: string | null,
  f: ScopeFilter,
  window: SprintWindow,
): ScopeResolution {
  const taskKey = typeof f.taskKey === 'string' ? parseJiraIssueKey(f.taskKey) : null;
  if (taskKey !== null) return { keys: [taskKey], source: 'key' };
  if (typeof f.projectId === 'string' && f.projectId !== '') {
    const project =
      productId === null ? undefined : projects.find((p) => p.id === f.projectId && p.productId === productId);
    const key = project ? projectTaskKey(project) : null;
    return { keys: key === null ? [] : [key], source: 'project' };
  }
  return { keys: defaultScopeKeys(projects, productId, window), source: 'default' };
}

/**
 * Label_Cakupan untuk subtitle Kartu_Grafik (Requirement 100.7).
 * - `default` -> `allLabel` (teks `defect.chart.scope.all`).
 * - `key` -> key terpilih (`scope.keys[0]`); keys kosong -> `allLabel`.
 * - `project` -> `projectTitle` yang sudah di-trim bila tidak kosong, selain itu `scope.keys[0]`, selain itu `allLabel`.
 * Fungsi murni.
 */
export function chartScopeLabel(scope: ScopeResolution, projectTitle: string | null, allLabel: string): string {
  const firstKey = scope.keys[0];
  if (scope.source === 'key') return firstKey ?? allLabel;
  if (scope.source === 'project') {
    const title = typeof projectTitle === 'string' ? projectTitle.trim() : '';
    if (title !== '') return title;
    return firstKey ?? allLabel;
  }
  return allLabel;
}

/**
 * `parent = K` untuk satu key unik atau `parent in (K1, K2)` untuk lebih. `extraJql` digabung dengan `AND`
 * dalam tanda kurung; bila ia memuat `ORDER BY`, bagian itu dipindah ke akhir (aturan yang sama dengan buildGroupScopeJql lama, Requirement 51.3).
 * keys kosong -> null (pemanggil tidak boleh memanggil Jira).
 */
export function buildDefectScopeJql(keys: readonly string[], extraJql: string): string | null {
  const unique = [...new Set(keys)];
  if (unique.length === 0) return null;
  let jql = unique.length === 1 ? `parent = ${unique[0]}` : `parent in (${unique.join(', ')})`;
  const extra = (extraJql ?? '').trim();
  if (extra !== '') {
    const m = /\border\s+by\b/i.exec(extra);
    const cond = (m ? extra.slice(0, m.index) : extra).trim();
    const order = m ? extra.slice(m.index).trim() : '';
    if (cond !== '') jql += ` AND (${cond})`;
    if (order !== '') jql += ` ${order}`;
  }
  return jql;
}
