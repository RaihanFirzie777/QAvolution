// Phase 10 Part 3 (revisi, task 8.3): cakupan Defect_Group untuk filter dan JQL Defect Tracker
// (Requirement 13.1 sampai 13.3, 13.6).
// Semua fungsi murni: tanpa React, tanpa import native, dan tanpa request jaringan.
import { hasJiraKey, type DefectGroup } from './defectGroup';
import { parseJiraIssueKey } from './jiraIssueLink';

type ScopeGroup = Pick<DefectGroup, 'id' | 'title' | 'sitTaskKey' | 'createdAt' | 'defects'>;

/** Nilai filter "Semua" kelompok. */
export const ALL_GROUPS = 'all' as const;

/** `'all'` atau id Defect_Group. */
export type GroupFilter = typeof ALL_GROUPS | string;

export type GroupFilterOption = { id: string; label: string };

/** Key SIT_Task kelompok (huruf besar) atau null bila tidak valid. */
function sitKeyOf(group: Pick<DefectGroup, 'sitTaskKey'>): string | null {
  return typeof group.sitTaskKey === 'string' ? parseJiraIssueKey(group.sitTaskKey) : null;
}

/**
 * Kelompok bertiket: minimal satu defect punya key Jira dan key SIT_Task-nya valid.
 * Kelompok dengan SIT_Task tidak valid tidak bisa dipakai di JQL, jadi tidak dihitung.
 */
export function isTicketedGroup(group: Pick<DefectGroup, 'sitTaskKey' | 'defects'>): boolean {
  return sitKeyOf(group) !== null && group.defects.some(hasJiraKey);
}

/** True bila ada minimal satu kelompok bertiket (masukan status halaman, Requirement 13.3). */
export function hasTicketedGroup(groups: ReadonlyArray<Pick<DefectGroup, 'sitTaskKey' | 'defects'>>): boolean {
  return groups.some(isTicketedGroup);
}

function compareDesc(a: string, b: string): number {
  return a < b ? 1 : a > b ? -1 : 0;
}

/** Opsi filter: kelompok bertiket, terbaru (createdAt) dahulu, label `judul · KEY` (Requirement 13.1). */
export function groupFilterOptions(groups: ReadonlyArray<ScopeGroup>): GroupFilterOption[] {
  return groups
    .filter(isTicketedGroup)
    .slice()
    .sort((a, b) => compareDesc(a.createdAt, b.createdAt))
    .map((g) => ({ id: g.id, label: `${g.title} · ${sitKeyOf(g)}` }));
}

/**
 * JQL cakupan (Requirement 13.2): `parent = KEY` untuk satu kelompok, `parent in (K1, K2)` tanpa
 * duplikat untuk `'all'`. Hanya kelompok bertiket yang dipakai. `extraJql` (listJql) digabung dengan
 * `AND` dalam tanda kurung; bila ia memuat `ORDER BY`, bagian itu dipindah ke akhir. Mengembalikan null bila tidak ada kelompok bertiket atau id kelompok tidak
 * dikenal (pemanggil tidak boleh memanggil Jira, Requirement 13.3).
 */
export function buildGroupScopeJql(
  groups: ReadonlyArray<ScopeGroup>,
  filter: GroupFilter,
  extraJql?: string,
): string | null {
  const ticketed = groups.filter(isTicketedGroup);
  let jql: string;
  if (filter === ALL_GROUPS) {
    const keys = [...new Set(ticketed.map((g) => sitKeyOf(g) as string))];
    if (keys.length === 0) return null;
    jql = `parent in (${keys.join(', ')})`;
  } else {
    const target = ticketed.find((g) => g.id === filter);
    if (!target) return null;
    jql = `parent = ${sitKeyOf(target) as string}`;
  }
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

/** Pilihan filter yang berlaku: kembali ke `'all'` bila id tidak ada di opsi (Requirement 13.6). */
export function resolveGroupFilter(filter: GroupFilter, options: ReadonlyArray<GroupFilterOption>): GroupFilter {
  if (filter === ALL_GROUPS) return ALL_GROUPS;
  return options.some((o) => o.id === filter) ? filter : ALL_GROUPS;
}
