// src/utils/scExportState.ts
// Phase 12 (Requirement 34.6): logika murni Layar_Export (screens/ScExportScreen.tsx). Tanpa React dan modul native.
// Phase 12 (Requirement 38.1, 38.2): mesin keadaan export (reduceExport), Alasan_Cadangan, dan isBusy.
// Phase 12 Enhancement task 48.1 (Requirement 41, 42): State_Tab per tab (ExportTabs, reduceExportTabs,
// applyExportOutcomeTab, anyBusy, resetTabOnSourceChange, exportButtonEnabled). Fungsi lama tidak berubah.

import type { Project } from '../types/scenario';

// ---------------------------------------------------------------------------
// Alasan_Cadangan
// ---------------------------------------------------------------------------

/** Alasan PDF_Lokal dipakai sebagai pengganti PDF_Confluence. */
export type FallbackKind = 'no_sc_page' | 'no_pat' | 'network' | 'http' | 'not_pdf' | 'timeout' | 'host_not_allowed';

/** Semua FallbackKind, urutan tetap (tabel "Teks Alasan_Cadangan" di design.md). */
export const FALLBACK_KINDS: readonly FallbackKind[] = [
  'no_sc_page',
  'no_pat',
  'network',
  'http',
  'not_pdf',
  'timeout',
  'host_not_allowed',
];

/** Alasan cadangan; `status` hanya bermakna untuk `http`. */
export type FallbackReason = { kind: FallbackKind; status?: number };

/** Sumber PDF hasil export. */
export type ExportSource = 'confluence' | 'local';

export type ExportState =
  | { phase: 'idle' }
  | { phase: 'resolving' }
  | { phase: 'confluence' }
  | { phase: 'building'; reason: FallbackReason }
  | { phase: 'done'; source: ExportSource; fileUri: string; fileName: string; reason?: FallbackReason }
  | { phase: 'error'; messageKey: string; retryable: boolean };

export type ExportEvent =
  | { type: 'start'; mode: 'project' | 'link'; hasScPage: boolean }
  | { type: 'resolved' }
  | { type: 'fallback'; reason: FallbackReason }
  | { type: 'confluenceOk'; fileUri: string; fileName: string }
  | { type: 'built'; fileUri: string; fileName: string }
  | { type: 'failed'; messageKey: string; retryable: boolean }
  | { type: 'reset' };

/**
 * Hasil unduhan PDF Confluence atau alasan sebelum request. Bentuknya cocok secara struktural dengan
 * `ConfluencePdfResult` (services/scPdfExport.ts) ditambah `no_sc_page`/`no_pat`, sehingga modul ini tetap murni
 * tanpa mengimpor service.
 */
export type FallbackSource =
  | { ok: true; uri: string }
  | { ok: false; kind: FallbackKind; status?: number };

function copyReason(reason: FallbackReason): FallbackReason {
  return typeof reason.status === 'number' && Number.isFinite(reason.status)
    ? { kind: reason.kind, status: reason.status }
    : { kind: reason.kind };
}

/**
 * Transisi Layar_Export (diagram "Mesin keadaan Layar_Export" di design.md):
 * - `start` hanya dari `idle`, `done`, atau `error`: link -> `resolving`; project ber-SC_Page -> `confluence`;
 *   project tanpa SC_Page -> `building` dengan reason `no_sc_page`.
 * - `resolved`: `resolving` -> `confluence`.
 * - `fallback`: `confluence` -> `building` dengan reason.
 * - `confluenceOk`: `confluence` -> `done` (source `confluence`, tanpa reason).
 * - `built`: `building` -> `done` (source `local`, reason dari `building`).
 * - `failed`: `resolving`, `confluence`, atau `building` -> `error` (fase sibuk tidak pernah macet).
 * - `reset`: `done` atau `error` -> `idle`.
 * Event lain untuk fase saat ini tidak sah dan mengembalikan objek `state` yang sama.
 */
export function reduceExport(state: ExportState, event: ExportEvent): ExportState {
  switch (event.type) {
    case 'start':
      if (state.phase !== 'idle' && state.phase !== 'done' && state.phase !== 'error') return state;
      if (event.mode === 'link') return { phase: 'resolving' };
      return event.hasScPage ? { phase: 'confluence' } : { phase: 'building', reason: { kind: 'no_sc_page' } };
    case 'resolved':
      return state.phase === 'resolving' ? { phase: 'confluence' } : state;
    case 'fallback':
      return state.phase === 'confluence' ? { phase: 'building', reason: copyReason(event.reason) } : state;
    case 'confluenceOk':
      return state.phase === 'confluence'
        ? { phase: 'done', source: 'confluence', fileUri: event.fileUri, fileName: event.fileName }
        : state;
    case 'built':
      return state.phase === 'building'
        ? { phase: 'done', source: 'local', fileUri: event.fileUri, fileName: event.fileName, reason: state.reason }
        : state;
    case 'failed':
      return isBusy(state) ? { phase: 'error', messageKey: event.messageKey, retryable: event.retryable } : state;
    case 'reset':
      return state.phase === 'done' || state.phase === 'error' ? { phase: 'idle' } : state;
    default:
      return state;
  }
}

/** Ubah hasil unduhan atau alasan pra-request menjadi FallbackReason; `ok: true` menjadi null. */
export function fallbackReason(r: FallbackSource): FallbackReason | null {
  if (r.ok) return null;
  return copyReason({ kind: r.kind, status: r.status });
}

/** Kunci i18n Alasan_Cadangan: `scx.reason.<kind>`. */
export function reasonMessageKey(reason: FallbackReason): string {
  return `scx.reason.${reason.kind}`;
}

/** true tepat pada fase `resolving`, `confluence`, dan `building`. */
export function isBusy(state: ExportState): boolean {
  return state.phase === 'resolving' || state.phase === 'confluence' || state.phase === 'building';
}

/**
 * Hasil export dari service. Bentuknya cocok secara struktural dengan `ExportOutcome` (services/scPdfExport.ts),
 * sehingga modul ini tetap murni tanpa mengimpor service.
 */
export type ExportOutcomeLike =
  | { ok: true; source: ExportSource; uri: string; fileName: string; reason?: FallbackReason }
  | { ok: false; messageKey: string; retryable: boolean };

/**
 * Terapkan hasil service ke state lewat reduceExport (Requirement 38.2):
 * - gagal menjadi `failed`;
 * - sumber Confluence menjadi `confluenceOk`;
 * - PDF_Lokal dari fase `confluence` (project ber-SC_Page atau link) lebih dulu `fallback` dengan reason dari service
 *   (cadangan `no_sc_page`), lalu `built`. Dari fase `building`, reason fase itu yang dipakai.
 * Hasil yang tidak cocok dengan fase saat ini tidak mengubah state (aturan reduceExport).
 */
export function applyExportOutcome(state: ExportState, outcome: ExportOutcomeLike): ExportState {
  if (!outcome.ok) {
    return reduceExport(state, { type: 'failed', messageKey: outcome.messageKey, retryable: outcome.retryable });
  }
  if (outcome.source === 'confluence') {
    return reduceExport(state, { type: 'confluenceOk', fileUri: outcome.uri, fileName: outcome.fileName });
  }
  const reason: FallbackReason = outcome.reason ?? { kind: 'no_sc_page' };
  const building = state.phase === 'confluence' ? reduceExport(state, { type: 'fallback', reason }) : state;
  return reduceExport(building, { type: 'built', fileUri: outcome.uri, fileName: outcome.fileName });
}

// ---------------------------------------------------------------------------
// State_Tab per tab (Phase 12 Enhancement, Requirement 41 dan 42)
// ---------------------------------------------------------------------------

/** Tab Layar_Export: Tab_Project (`project`) dan Tab_Link (`link`). */
export type ExportTab = 'project' | 'link';

/** Satu State_Tab per tab. */
export type ExportTabs = Record<ExportTab, ExportState>;

/** Kedua tab mulai dari `idle`. */
export const INITIAL_EXPORT_TABS: ExportTabs = Object.freeze({
  project: Object.freeze({ phase: 'idle' as const }),
  link: Object.freeze({ phase: 'idle' as const }),
});

/**
 * Terapkan event ke State_Tab `tab` lewat reduceExport. Tab lain tidak disentuh (referensi sama). Bila state tab
 * itu tidak berubah, objek `tabs` yang sama dikembalikan.
 */
export function reduceExportTabs(tabs: ExportTabs, tab: ExportTab, event: ExportEvent): ExportTabs {
  const current = tabs[tab];
  const next = reduceExport(current, event);
  return next === current ? tabs : { ...tabs, [tab]: next };
}

/** applyExportOutcome untuk State_Tab `tab` saja; aturan objek sama seperti reduceExportTabs. */
export function applyExportOutcomeTab(tabs: ExportTabs, tab: ExportTab, outcome: ExportOutcomeLike): ExportTabs {
  const current = tabs[tab];
  const next = applyExportOutcome(current, outcome);
  return next === current ? tabs : { ...tabs, [tab]: next };
}

/** true bila salah satu tab berada di Fase_Sibuk. */
export function anyBusy(tabs: ExportTabs): boolean {
  return isBusy(tabs.project) || isBusy(tabs.link);
}

/**
 * Sumber tab berubah (project lain dipilih di Tab_Project, link diubah di Tab_Link): event `reset` hanya ke tab itu,
 * sehingga `done` atau `error` kembali ke `idle` dan fase lain tetap (Requirement 41.4, 41.5).
 */
export function resetTabOnSourceChange(tabs: ExportTabs, tab: ExportTab): ExportTabs {
  return reduceExportTabs(tabs, tab, { type: 'reset' });
}

/**
 * Tombol Export aktif tepat bila tidak ada tab sibuk, State_Tab tab aktif bukan `done`, dan sumber tab aktif terisi
 * (Requirement 41.1 sampai 41.3). Fase `error` tetap mengizinkan Export.
 */
export function exportButtonEnabled(input: { tabs: ExportTabs; mode: ExportTab; sourceReady: boolean }): boolean {
  const { tabs, mode, sourceReady } = input;
  return !anyBusy(tabs) && tabs[mode].phase !== 'done' && sourceReady === true;
}

// ---------------------------------------------------------------------------
// Daftar project Mode_Project
// ---------------------------------------------------------------------------

/** Satu baris daftar Mode_Project: project dengan minimal satu test case. */
export type ExportableProject = {
  id: string;
  title: string;
  tcCount: number;
  /** true bila project punya SC_Page (scPage.pageId tidak kosong). */
  hasScPage: boolean;
};

/**
 * Project yang dapat diekspor: hanya yang punya minimal satu test case (tcCountOf > 0), berurutan seperti masukan.
 * `hasScPage` benar bila `scPage.pageId` berisi teks tidak kosong. Masukan tidak diubah.
 */
export function exportableProjects(
  projects: readonly Pick<Project, 'id' | 'title' | 'scPage'>[],
  tcCountOf: (projectId: string) => number,
): ExportableProject[] {
  const out: ExportableProject[] = [];
  for (const p of projects) {
    const n = tcCountOf(p.id);
    if (!(typeof n === 'number' && n > 0)) continue;
    const pageId = p.scPage?.pageId;
    out.push({
      id: p.id,
      title: p.title,
      tcCount: n,
      hasScPage: typeof pageId === 'string' && pageId.trim() !== '',
    });
  }
  return out;
}
