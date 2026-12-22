// src/store/defectGroups.ts
// Phase 10 Part 3 (revisi): perintah murni untuk Defect_Group di store.
//
// Tanpa React dan tanpa import native. Setiap fungsi mengembalikan AppState baru, tidak mengubah
// masukan, dan mengembalikan state yang sama bila tidak ada yang berubah. STATE_VERSION tetap 2:
// state lama tanpa `defectGroups` dibaca sebagai [] lewat defectGroupsOf(), dan field tidak
// ditambahkan saat baca agar round trip state lama tetap sama persis (pola sprintRanges).
import type { AppState } from '../types/workspace';
import type { DefectDraft } from '../utils/defectDraft';
import { SEVERITIES } from '../utils/defectDraft';
import type { IssueRow } from '../utils/defectIssueRow';
import { canDeleteGroup, hasJiraKey, type DefectGroup } from '../utils/defectGroup';

/** Catatan bawaan bila lampiran gagal dan pemanggil tidak memberi catatan. */
export const ATTACHMENT_FAILED_NOTE = 'Lampiran gagal diunggah';

const SOURCES: readonly string[] = ['manual', 'csv', 'link'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isStrOrNull = (v: unknown): boolean => v === null || typeof v === 'string';
const isOptStr = (v: unknown): boolean => v === undefined || typeof v === 'string';

/**
 * Defect di dalam kelompok. Task SIT berada di kelompok, bukan di defect. Kunci tambahan dari build
 * lama (mis. `projectId`, `sitTaskKey`) tidak membuat defect ditolak.
 */
function isGroupDefectLike(v: unknown): v is DefectDraft {
  if (!isRecord(v)) return false;
  return (
    isStr(v.defectId) &&
    isStr(v.detectedDate) &&
    isStrOrNull(v.closedDate) &&
    isStr(v.description) &&
    isStr(v.assigneePn) &&
    isStr(v.severity) &&
    (SEVERITIES as readonly string[]).includes(v.severity) &&
    isStrOrNull(v.screenshotUri) &&
    isStrOrNull(v.jiraKey) &&
    isStrOrNull(v.jiraStatus) &&
    isStr(v.createdAt) &&
    isOptStr(v.assigneeNote) &&
    isOptStr(v.screenshotUrl) &&
    isOptStr(v.attachmentNote)
  );
}

/** Kerangka kelompok tanpa memeriksa isi `defects` (cukup array). */
function isGroupShell(v: unknown): v is Omit<DefectGroup, 'defects'> & { defects: unknown[] } {
  if (!isRecord(v)) return false;
  return (
    isStr(v.id) &&
    isStr(v.title) &&
    isStr(v.sitTaskKey) &&
    isStr(v.sitTaskTitle) &&
    isStr(v.source) &&
    SOURCES.includes(v.source) &&
    isStr(v.createdAt) &&
    isStr(v.updatedAt) &&
    Array.isArray(v.defects)
  );
}

/**
 * Membersihkan `defectGroups` tersimpan: nilai bukan array membuat field dihapus, kelompok rusak dibuang,
 * dan defect rusak di dalam kelompok dibuang. State tanpa field dibiarkan apa adanya.
 * Mengembalikan objek yang sama bila tidak ada yang berubah.
 */
export function normalizeDefectGroups(state: AppState): AppState {
  if (!('defectGroups' in state)) return state;
  const raw: unknown = (state as { defectGroups?: unknown }).defectGroups;
  if (!Array.isArray(raw)) {
    const { defectGroups: _drop, ...rest } = state;
    return rest;
  }
  let changed = false;
  const groups: DefectGroup[] = [];
  for (const entry of raw) {
    if (!isGroupShell(entry)) {
      changed = true;
      continue;
    }
    const defects = entry.defects.filter(isGroupDefectLike);
    if (defects.length !== entry.defects.length) {
      changed = true;
      groups.push({ ...entry, defects });
    } else {
      groups.push(entry as DefectGroup);
    }
  }
  return changed ? { ...state, defectGroups: groups } : state;
}

/**
 * Membuang kunci lama `defects` (Defect_Draft dari build sebelum revisi Defect_Group) tanpa galat,
 * apa pun isinya (Req 10.5). State tanpa kunci itu dikembalikan sebagai objek yang sama.
 */
export function dropLegacyDefects(state: AppState): AppState {
  if (!('defects' in state)) return state;
  const { defects: _legacy, ...rest } = state as AppState & { defects?: unknown };
  return rest;
}

/** Daftar Defect_Group; [] untuk state lama tanpa field `defectGroups`. */
export function defectGroupsOf(state: AppState): DefectGroup[] {
  return state.defectGroups ?? [];
}

/** Satu kelompok menurut id, atau null. */
export function defectGroupById(state: AppState, groupId: string): DefectGroup | null {
  return defectGroupsOf(state).find((g) => g.id === groupId) ?? null;
}

/**
 * Menyimpan kelompok (upsert per id) dengan `updatedAt = now`. Kelompok baru ditambahkan di akhir,
 * kelompok yang ada diganti di tempatnya.
 */
export function saveDefectGroup(state: AppState, group: DefectGroup, now: string): AppState {
  const groups = defectGroupsOf(state);
  const saved: DefectGroup = { ...group, updatedAt: now };
  const index = groups.findIndex((g) => g.id === group.id);
  if (index < 0) return { ...state, defectGroups: [...groups, saved] };
  const next = groups.slice();
  next[index] = saved;
  return { ...state, defectGroups: next };
}

/** Menghapus kelompok. Ditolak (state sama) bila tidak ditemukan atau sudah ada tiket dibuat (Req 12.3). */
export function deleteDefectGroup(state: AppState, groupId: string): AppState {
  const groups = defectGroupsOf(state);
  const target = groups.find((g) => g.id === groupId);
  if (!target || !canDeleteGroup(target)) return state;
  return { ...state, defectGroups: groups.filter((g) => g.id !== groupId) };
}

/** Mengubah satu defect di satu kelompok lewat `change`. Tidak ada perubahan: state sama. */
function updateGroupDefect(
  state: AppState,
  groupId: string,
  defectId: string,
  change: (d: DefectDraft) => DefectDraft,
  now?: string,
): AppState {
  const groups = defectGroupsOf(state);
  const gi = groups.findIndex((g) => g.id === groupId);
  if (gi < 0) return state;
  const group = groups[gi];
  const di = group.defects.findIndex((d) => d.defectId === defectId);
  if (di < 0) return state;
  const updated = change(group.defects[di]);
  if (updated === group.defects[di]) return state;
  const defects = group.defects.slice();
  defects[di] = updated;
  const nextGroups = groups.slice();
  nextGroups[gi] = { ...group, defects, updatedAt: now ?? group.updatedAt };
  return { ...state, defectGroups: nextGroups };
}

/**
 * Mencatat key Jira tiket yang baru dibuat (Req 6.3: key tersimpan walau tiket berikutnya gagal).
 * Defect yang sudah punya key lain tidak ditimpa (Req 6.4). Key sama atau kosong: state sama.
 */
export function markDefectCreated(
  state: AppState,
  groupId: string,
  defectId: string,
  jiraKey: string,
  now?: string,
): AppState {
  const key = jiraKey.trim();
  if (key === '') return state;
  return updateGroupDefect(
    state,
    groupId,
    defectId,
    (d) => (hasJiraKey(d) ? d : { ...d, jiraKey: key }),
    now,
  );
}

/**
 * Mencatat hasil lampiran (Req 6.5, 10.2). Berhasil: `screenshotUri` menjadi null dan `attachmentNote`
 * dihapus. Gagal: `attachmentNote` diisi catatan (bawaan ATTACHMENT_FAILED_NOTE), tiket tetap berhasil.
 */
export function markDefectAttachment(
  state: AppState,
  groupId: string,
  defectId: string,
  ok: boolean,
  note?: string,
  now?: string,
): AppState {
  return updateGroupDefect(
    state,
    groupId,
    defectId,
    (d) => {
      if (ok) {
        if (d.screenshotUri === null && !('attachmentNote' in d)) return d;
        const { attachmentNote: _drop, ...rest } = d;
        return { ...rest, screenshotUri: null };
      }
      const text = note !== undefined && note.trim() !== '' ? note : ATTACHMENT_FAILED_NOTE;
      return d.attachmentNote === text ? d : { ...d, attachmentNote: text };
    },
    now,
  );
}

/**
 * Menghapus catatan lokal defect ber-key Jira itu dari semua kelompok (setelah tiket dihapus di Jira).
 * Pencocokan key tidak membedakan huruf besar kecil. Kelompok yang menjadi kosong dibuang. Tidak ada
 * yang cocok: state yang sama. Kelompok yang tidak terpengaruh tetap objek yang sama.
 */
export function removeDefectByKey(state: AppState, jiraKey: string): AppState {
  const key = typeof jiraKey === 'string' ? jiraKey.trim().toLowerCase() : '';
  const groups = defectGroupsOf(state);
  if (key === '' || groups.length === 0) return state;
  let changed = false;
  const next: DefectGroup[] = [];
  for (const g of groups) {
    const defects = g.defects.filter((d) => d.jiraKey === null || d.jiraKey.trim().toLowerCase() !== key);
    if (defects.length === g.defects.length) {
      next.push(g);
      continue;
    }
    changed = true;
    if (defects.length > 0) next.push({ ...g, defects });
  }
  return changed ? { ...state, defectGroups: next } : state;
}

/**
 * Menyalin status Jira ke defect ber-key di semua kelompok (Req 9.2, 9.3): `jiraStatus` dari status,
 * `closedDate` dari `resolutiondate` (10 karakter pertama). Tanpa resolusi, closedDate tersimpan
 * dipertahankan. Defect yang tidak muncul di hasil tidak berubah. Tidak ada perubahan: state sama.
 * `updatedAt` kelompok tidak diubah karena ini sinkronisasi, bukan suntingan user.
 */
export function applyJiraStatusesToGroups(state: AppState, issues: readonly IssueRow[]): AppState {
  const groups = defectGroupsOf(state);
  if (issues.length === 0 || groups.length === 0) return state;
  const byKey = new Map(issues.map((i) => [i.key, i]));
  let changed = false;
  const nextGroups = groups.map((g) => {
    let groupChanged = false;
    const defects = g.defects.map((d) => {
      const issue = d.jiraKey === null ? undefined : byKey.get(d.jiraKey);
      if (!issue) return d;
      const status = issue.status === '' ? d.jiraStatus : issue.status;
      const closedDate = issue.resolutionDate !== null ? issue.resolutionDate.slice(0, 10) : d.closedDate;
      if (status === d.jiraStatus && closedDate === d.closedDate) return d;
      groupChanged = true;
      return { ...d, jiraStatus: status, closedDate };
    });
    if (!groupChanged) return g;
    changed = true;
    return { ...g, defects };
  });
  return changed ? { ...state, defectGroups: nextGroups } : state;
}
