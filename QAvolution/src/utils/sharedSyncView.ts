// src/utils/sharedSyncView.ts
// Phase 11 task 8.1: keputusan tampilan untuk sinkronisasi project bersama (Requirement 2.3, 3.2, 4.2, 5.3).
// Fungsi murni tanpa React dan tanpa jaringan: dipakai SharedSyncBar, SyncConflictSheet, penanda per TC,
// pengecualian TC dari pengiriman, dan snackbar pembaruan otomatis.

import type { RunTestCaseResult } from '../types/scenario';

export type SyncViewTone = 'neutral' | 'brand' | 'ok' | 'warn' | 'danger';
export type SyncViewStatus = 'idle' | 'checking' | 'synced' | 'changed' | 'error';
/** Alasan gagal dari SyncOutcome (ok false). */
export type SyncViewReason = 'config' | 'pat' | 'forbidden' | 'notFound' | 'network' | 'error' | 'skipped';
export type SyncViewResult = 'Pass' | 'Fail' | 'Blocked';

/** Bagian project yang dibaca fungsi di sini. */
export type SyncViewProject = {
  status: string;
  scShared?: boolean;
  scSync?: {
    conflictTcIds?: readonly string[];
    mismatchedTcIds?: readonly string[];
    missingTcIds?: readonly string[];
  };
};

/** Bentuk minimum project untuk menentukan peran sinkronisasi. */
export type SyncRoleProject = {
  status: string;
  scShared?: boolean;
  scPage?: { pageId?: string } | null;
  shareCode?: string;
  collaborators?: readonly unknown[];
};

export type SyncRole = 'linked' | 'creator';

/**
 * Phase 13 (Requirement 116): peran project dalam sinkronisasi hasil dari halaman SC.
 * null: tidak ada project, Completed, atau tanpa pageId. 'linked': scShared true. 'creator': bukan tertaut dan
 * pernah dibagikan (ada shareCode atau collaborators). Selain itu null.
 */
export function syncRole(project: SyncRoleProject | null | undefined): SyncRole | null {
  if (!project || project.status === 'Completed') return null;
  const pageId = project.scPage?.pageId;
  if (typeof pageId !== 'string' || pageId.trim() === '') return null;
  if (project.scShared === true) return 'linked';
  if (project.shareCode !== undefined || project.collaborators !== undefined) return 'creator';
  return null;
}

/** SharedSyncBar untuk project tertaut maupun Pembuat yang sudah membagikan, selama belum Completed. */
export function showSyncBar(project: SyncRoleProject | null | undefined): boolean {
  return syncRole(project) !== null;
}

/** Jam lokal "HH:mm" dari ISO 8601. Tanggal tidak valid atau kosong menghasilkan string kosong. */
export function formatSyncTime(iso: string | null | undefined): string {
  if (typeof iso !== 'string' || iso === '') return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type SyncBarView = {
  /** Kunci i18n teks status. */
  textKey: string;
  textParams?: { time: string };
  tone: SyncViewTone;
  /** Kunci i18n keterangan galat singkat; hanya saat status error. */
  detailKey?: string;
};

/** Kunci i18n keterangan galat singkat menurut alasan (Requirement 5.5). Alasan tak dikenal: generik. */
export function syncErrorDetailKey(reason: SyncViewReason | null | undefined): string {
  switch (reason) {
    case 'pat':
      return 'sc.sync.err.pat';
    case 'forbidden':
      return 'sc.sync.err.forbidden';
    case 'notFound':
      return 'sc.sync.err.notFound';
    case 'network':
      return 'sc.sync.err.network';
    default:
      return 'sc.sync.err.generic';
  }
}

/** Kunci i18n info "Halaman SC sudah dihapus" (Requirement 15.6). */
export const PAGE_DELETED_KEY = 'sc.sync.pageDeleted';

/** Halaman SC tidak ada lagi (alasan notFound): sinkronisasi berhenti dan bar menampilkan info netral. */
export function isPageGone(reason: SyncViewReason | null | undefined): boolean {
  return reason === 'notFound';
}

/**
 * Status bar: "Tersinkron <jam>", "Memeriksa...", "Ada perubahan", atau "Gagal" (+ keterangan).
 * Status idle dengan waktu tersimpan tampil sebagai tersinkron; idle tanpa waktu sebagai belum diperiksa.
 */
export function syncBarView(input: {
  status: SyncViewStatus;
  lastSyncedAt: string | null | undefined;
  /** Alasan gagal dari hasil terakhir (hanya dipakai saat status error). */
  reason?: SyncViewReason | null;
}): SyncBarView {
  const time = formatSyncTime(input.lastSyncedAt);
  switch (input.status) {
    case 'checking':
      return { textKey: 'sc.sync.checking', tone: 'neutral' };
    case 'changed':
      return { textKey: 'sc.sync.changed', tone: 'brand' };
    case 'error':
      // Halaman SC sudah dihapus (Requirement 15.6): info netral, bukan galat merah; pembacaan berkala sudah berhenti
      // (useSharedSync).
      if (isPageGone(input.reason)) return { textKey: PAGE_DELETED_KEY, tone: 'neutral' };
      return {
        textKey: 'sc.sync.failed',
        tone: 'danger',
        detailKey: syncErrorDetailKey(input.reason),
      };
    case 'synced':
    case 'idle':
    default:
      return time === ''
        ? { textKey: 'sc.sync.idle', tone: 'neutral' }
        : { textKey: 'sc.sync.synced', textParams: { time }, tone: 'ok' };
  }
}

/** Penanda per TC. Urutan menentukan urutan tampil. */
export type TcSyncMarker = 'conflict' | 'missing' | 'mismatched';

export const TC_MARKER_LABEL_KEY: Record<TcSyncMarker, string> = {
  conflict: 'sc.sync.tag.conflict',
  missing: 'sc.sync.tag.missing',
  mismatched: 'sc.sync.tag.mismatched',
};

export const TC_MARKER_TONE: Record<TcSyncMarker, SyncViewTone> = {
  conflict: 'danger',
  missing: 'warn',
  mismatched: 'warn',
};

/** Penanda satu TC: "Bentrok", "Tidak ada di halaman", "Berbeda dari halaman" (Requirement 2.3, 3.2). */
export function tcSyncMarkers(
  tcId: string,
  lists: {
    conflicts?: readonly string[];
    missing?: readonly string[];
    mismatched?: readonly string[];
  },
): TcSyncMarker[] {
  const out: TcSyncMarker[] = [];
  if (lists.conflicts?.includes(tcId)) out.push('conflict');
  if (lists.missing?.includes(tcId)) out.push('missing');
  if (lists.mismatched?.includes(tcId)) out.push('mismatched');
  return out;
}

/** tcId yang tidak boleh dikirim ke Confluence: tidak ada di halaman atau berbeda dari halaman (Requirement 2.3). */
export function excludedFromSend(project: Pick<SyncViewProject, 'scSync'> | null | undefined): Set<string> {
  return new Set([...(project?.scSync?.missingTcIds ?? []), ...(project?.scSync?.mismatchedTcIds ?? [])]);
}

/**
 * Memisahkan nomor TC (mulai 1, posisi + 1 di `testCases`) menjadi yang boleh dikirim dan yang dikecualikan.
 * Urutan masukan dipertahankan. Nomor di luar daftar TC dibiarkan di `sendable` (ditangani layanan).
 */
export function splitSendableNos(
  testCases: ReadonlyArray<{ id: string }>,
  nos: readonly number[],
  excluded: ReadonlySet<string>,
): { sendable: number[]; excluded: number[] } {
  const sendable: number[] = [];
  const skipped: number[] = [];
  for (const no of nos) {
    const id = testCases[no - 1]?.id;
    if (id !== undefined && excluded.has(id)) skipped.push(no);
    else sendable.push(no);
  }
  return { sendable, excluded: skipped };
}

/** Jumlah TC yang diperbarui otomatis dari halaman untuk snackbar; 0 bila tidak ada. */
export type AutoUpdateOutcome =
  | { ok: true; applied: number; contentApplied: number }
  | { ok: false }
  | null
  | undefined;

export function autoUpdatedCount(outcome: AutoUpdateOutcome): number {
  if (!outcome || !outcome.ok) return 0;
  const applied = Number.isFinite(outcome.applied) ? Math.max(0, outcome.applied) : 0;
  const content = Number.isFinite(outcome.contentApplied) ? Math.max(0, outcome.contentApplied) : 0;
  // Satu TC dapat berubah hasil dan isinya sekaligus. Angka terbesar tidak pernah melebihi jumlah TC sebenarnya.
  return Math.max(applied, content);
}

/**
 * Snackbar "{n} TC diperbarui dari Confluence" hanya sekali per hasil pembacaan: `announced` adalah hasil
 * terakhir yang sudah diumumkan (perbandingan identitas objek). Hasil tanpa pembaruan tidak diumumkan.
 */
export function shouldAnnounceUpdate(outcome: AutoUpdateOutcome, announced: unknown): boolean {
  return outcome != null && outcome !== announced && autoUpdatedCount(outcome) > 0;
}

/**
 * Layar testing memegang salinan hasil (draft) milik ScenarioFlow, sedangkan sinkronisasi menulis ke
 * project.draftResults di store. Fungsi ini menyalin hasil dari store ke draft untuk TC yang statusnya berbeda
 * (evidence draft tidak berubah). Perubahan lokal sudah tersimpan ke store pada saat yang sama, jadi perbedaan
 * hanya muncul setelah hasil halaman diterapkan. Masukan tidak diubah. `stored` undefined: tidak ada perubahan.
 */
export function adoptStoredStatuses(
  draft: Readonly<Record<string, RunTestCaseResult>>,
  stored: readonly RunTestCaseResult[] | undefined,
  tcIds: readonly string[],
): { next: Record<string, RunTestCaseResult>; adopted: string[] } {
  const next: Record<string, RunTestCaseResult> = { ...draft };
  const adopted: string[] = [];
  if (stored === undefined) return { next, adopted };
  const byId = new Map(stored.map((r) => [r.scenarioTestCaseId, r.result ?? null]));
  for (const id of tcIds) {
    const value = byId.get(id) ?? null;
    const current = draft[id];
    if ((current?.result ?? null) === value) continue;
    next[id] = current ? { ...current, result: value } : { scenarioTestCaseId: id, result: value, evidence: [] };
    adopted.push(id);
  }
  return { next, adopted };
}

export type ConflictRow = {
  tcId: string;
  /** Posisi satu-basis di daftar TC (untuk label "TC 01 - nama"). */
  number: number;
  name: string;
  local: SyncViewResult | null;
  /** Hasil halaman. undefined = belum terbaca (pembacaan pertama belum berhasil). */
  remote: SyncViewResult | null | undefined;
  /** Aksi hanya aktif bila hasil halaman sudah diketahui. */
  canResolve: boolean;
};

/** Baris sheet bentrok: hanya tcId bentrok yang masih ada di daftar TC, berurutan menurut daftar TC. */
export function conflictRows(
  testCases: ReadonlyArray<{ id: string; name: string }>,
  conflicts: readonly string[],
  localOf: (tcId: string) => SyncViewResult | null,
  remoteOf: Readonly<Record<string, SyncViewResult | null>>,
): ConflictRow[] {
  const rows: ConflictRow[] = [];
  testCases.forEach((tc, index) => {
    if (!conflicts.includes(tc.id)) return;
    const known = Object.prototype.hasOwnProperty.call(remoteOf, tc.id);
    rows.push({
      tcId: tc.id,
      number: index + 1,
      name: tc.name,
      local: localOf(tc.id),
      remote: known ? remoteOf[tc.id] : undefined,
      canResolve: known,
    });
  });
  return rows;
}
