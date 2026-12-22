// Phase 10 Part 3 (revisi): model dan aturan murni Defect_Group.
// Satu kelompok = judul + Task SIT + sumber + daftar Defect_Draft. Tidak terikat project Workspace.
// Semua fungsi murni: tidak mengubah masukan, tanpa React, tanpa jaringan.

import { isValidIsoDate, nextDefectId, type DefectDraft } from './defectDraft';

export type DefectGroupStatus = 'draft' | 'partial' | 'sent';
export type DefectGroupSource = 'manual' | 'csv' | 'link';

export type DefectGroup = {
  id: string;
  title: string;
  sitTaskKey: string;
  sitTaskTitle: string;
  source: DefectGroupSource;
  createdAt: string;
  updatedAt: string;
  defects: DefectDraft[];
};

export type ReadinessReason = 'pn' | 'description' | 'date';
export type DefectReadiness =
  | { status: 'created'; reasons: [] }
  | { status: 'ready'; reasons: [] }
  | { status: 'incomplete'; reasons: ReadinessReason[] };

/** True bila defect sudah punya key Jira. */
export function hasJiraKey(draft: Pick<DefectDraft, 'jiraKey'>): boolean {
  return typeof draft.jiraKey === 'string' && draft.jiraKey.trim() !== '';
}

/** sent: ada defect dan semua ber-key; partial: sebagian ber-key; draft: tidak ada yang ber-key. */
export function groupStatus(group: Pick<DefectGroup, 'defects'>): DefectGroupStatus {
  const total = group.defects.length;
  const withKey = group.defects.filter(hasJiraKey).length;
  if (total > 0 && withKey === total) return 'sent';
  if (withKey > 0) return 'partial';
  return 'draft';
}

export type NewGroupInput = {
  id: string;
  title: string;
  sitTaskKey: string;
  sitTaskTitle: string;
  source: DefectGroupSource;
  defects: ReadonlyArray<DefectDraft>;
  /** ISO timestamp */
  now: string;
};

export function newGroup(input: NewGroupInput): DefectGroup {
  return {
    id: input.id,
    title: input.title.trim(),
    sitTaskKey: input.sitTaskKey.trim().toUpperCase(),
    sitTaskTitle: input.sitTaskTitle,
    source: input.source,
    createdAt: input.now,
    updatedAt: input.now,
    defects: input.defects.map((d) => ({ ...d })),
  };
}

/**
 * Menambah satu defect kosong di akhir kelompok. Defect ID = nextDefectId dari Defect ID di kelompok ini.
 * `today` YYYY-MM-DD menjadi Detected Date; `now` (ISO) menjadi createdAt, bawaan tengah malam UTC `today`.
 */
export function addBlankDefect(group: DefectGroup, today: string, now?: string): DefectGroup {
  const blank: DefectDraft = {
    defectId: nextDefectId(group.defects),
    detectedDate: isValidIsoDate(today) ? today : '',
    closedDate: null,
    description: '',
    assigneePn: '',
    severity: '3-Medium',
    screenshotUri: null,
    jiraKey: null,
    jiraStatus: null,
    createdAt: now ?? `${today}T00:00:00.000Z`,
  };
  return { ...group, defects: [...group.defects, blank] };
}

/** Menerapkan patch ke defect dengan Defect ID itu. Kelompok dikembalikan apa adanya bila tidak ditemukan. */
export function updateDefectInGroup(
  group: DefectGroup,
  defectId: string,
  patch: Partial<DefectDraft>,
): DefectGroup {
  const index = group.defects.findIndex((d) => d.defectId === defectId);
  if (index < 0) return group;
  const defects = group.defects.slice();
  defects[index] = { ...defects[index], ...patch };
  return { ...group, defects };
}

/** Menghapus defect. Ditolak (kelompok dikembalikan apa adanya) bila defect punya key atau tidak ditemukan. */
export function removeDefectFromGroup(group: DefectGroup, defectId: string): DefectGroup {
  const target = group.defects.find((d) => d.defectId === defectId);
  if (!target || hasJiraKey(target)) return group;
  return { ...group, defects: group.defects.filter((d) => d.defectId !== defectId) };
}

const PN_PATTERN = /^\d{5,12}$/;

/** PN hanya angka, 5 sampai 12 digit (Asumsi A3). Spasi di tepi diabaikan. */
export function isValidPn(text: string): boolean {
  return PN_PATTERN.test(text.trim());
}

/**
 * Status satu defect untuk langkah Review.
 * Tanggal tidak valid: Detected Date bukan tanggal nyata, Closed Date (bila ada) bukan tanggal nyata,
 * Closed Date sebelum Detected Date, atau tanggal setelah `today` (bila `today` valid).
 */
export function defectReadiness(draft: DefectDraft, today?: string): DefectReadiness {
  if (hasJiraKey(draft)) return { status: 'created', reasons: [] };
  const reasons: ReadinessReason[] = [];
  if (!isValidPn(draft.assigneePn)) reasons.push('pn');
  if (draft.description.trim() === '') reasons.push('description');
  if (!datesValid(draft, today)) reasons.push('date');
  return reasons.length === 0 ? { status: 'ready', reasons: [] } : { status: 'incomplete', reasons };
}

function datesValid(draft: DefectDraft, today?: string): boolean {
  if (!isValidIsoDate(draft.detectedDate)) return false;
  const limit = today !== undefined && isValidIsoDate(today) ? today : null;
  // String YYYY-MM-DD valid (tahun 4 digit) dapat dibandingkan secara leksikografis.
  if (limit !== null && draft.detectedDate > limit) return false;
  if (draft.closedDate !== null) {
    if (!isValidIsoDate(draft.closedDate)) return false;
    if (draft.closedDate < draft.detectedDate) return false;
    if (limit !== null && draft.closedDate > limit) return false;
  }
  return true;
}

/** Defect yang belum punya key, urutan dipertahankan. */
export function pendingDefects(group: Pick<DefectGroup, 'defects'>): DefectDraft[] {
  return group.defects.filter((d) => !hasJiraKey(d));
}

/** Ada minimal satu defect tanpa key dan semua defect tanpa key berstatus siap. */
export function canProceedToSend(group: Pick<DefectGroup, 'defects'>, today?: string): boolean {
  const pending = pendingDefects(group);
  return pending.length > 0 && pending.every((d) => defectReadiness(d, today).status === 'ready');
}

/** Jumlah defect tanpa key per PN (di-trim), terbanyak dahulu lalu PN naik. */
export function pnBreakdown(group: Pick<DefectGroup, 'defects'>): Array<{ pn: string; count: number }> {
  const counts = new Map<string, number>();
  for (const d of pendingDefects(group)) {
    const pn = d.assigneePn.trim();
    counts.set(pn, (counts.get(pn) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([pn, count]) => ({ pn, count }))
    .sort((a, b) => b.count - a.count || (a.pn < b.pn ? -1 : a.pn > b.pn ? 1 : 0));
}

/** Kelompok berstatus draft atau partial, terbaru (createdAt) dahulu. */
export function draftGroups(groups: ReadonlyArray<DefectGroup>): DefectGroup[] {
  return groups
    .filter((g) => groupStatus(g) !== 'sent')
    .sort((a, b) => compareDesc(a.createdAt, b.createdAt) || compareDesc(a.updatedAt, b.updatedAt));
}

function compareDesc(a: string, b: string): number {
  return a < b ? 1 : a > b ? -1 : 0;
}

/** Kelompok boleh dihapus hanya bila belum ada tiket dibuat. */
export function canDeleteGroup(group: Pick<DefectGroup, 'defects'>): boolean {
  return !group.defects.some(hasJiraKey);
}
