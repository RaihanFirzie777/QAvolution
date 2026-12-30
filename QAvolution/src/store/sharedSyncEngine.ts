// src/store/sharedSyncEngine.ts
// Phase 11 task 7.1: mesin sinkronisasi project bersama (Requirement 3.1 sampai 3.4, 4.2, 4.3, 5.5).
//
// Satu putaran: baca halaman SC (hanya membaca), gabung tiga arah lewat planSync, lalu terapkan hasil dan isi
// ke store lewat aksi yang disuntikkan. Tanpa React dan tanpa jaringan langsung (jaringan lewat readScPage),
// sehingga dapat diuji dengan klien Confluence palsu. Tidak pernah throw.
//
// Phase 13 (Requirement 117): berlaku untuk dua peran (syncRole): 'linked' (project tertaut) dan 'creator'
// (Pembuat yang sudah membagikan project). Pembuat hanya menyinkronkan hasil: isi TC tidak disentuh, hasil lokal
// dibaca lewat savedResultsOf (draft atau run terbaru), dan TC tanpa base yang hasilnya berbeda dari halaman menjadi
// bentrok (tidak ditimpa). TC dengan base memakai penggabungan tiga arah yang sama dengan project tertaut.
//
// Aturan Base_Hasil awal (project tertaut): TC yang belum punya entri di scSync.baseResults dianggap berbase hasil lokal saat ini.
// Akibatnya hasil halaman yang berbeda langsung diterapkan pada sinkronisasi pertama, dan hasil yang sama
// dicatat sebagai base. Hasil lokal tidak pernah ditulis ke halaman di sini (hanya saat user mengirim).
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import type { PublishDeps, TcSendOutcome } from '../services/confluencePublish';
import { readScPage } from '../services/confluenceSync';
import type { ReadScFailReason } from '../services/confluenceSync';
import type { RunResult, RunTestCaseResult, ScenarioTestCase } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { matchTestCases, planSync } from '../utils/sharedSync';
import { syncRole } from '../utils/sharedSyncView';
import { savedResultsOf } from './projectProgress';
import { refreshProjectCollaborators } from './collabSync';
import type { CollabRefreshDeps, CollabRefreshOutcome, CollabSelf, CollabSink } from './collabSync';
import { scenarioTestCasesForProject } from './scenario';
import type { RemoteContentItem, RemoteResultItem, SyncMarkersInput } from './scenario';

export type SyncFailReason = ReadScFailReason | 'skipped';

/**
 * ok true: halaman terbaca dan digabung.
 * - applied: jumlah hasil TC dari halaman yang diterapkan ke hasil lokal.
 * - contentApplied: jumlah TC yang isinya berubah mengikuti halaman (hanya project Approved).
 * - conflicts: tcId yang bentrok dan menunggu pilihan user.
 * - conflictRemote: hasil halaman (null = NOT RUN) saat ini untuk tiap tcId di `conflicts`, dibutuhkan UI untuk
 *   memanggil resolveSyncConflict(..., 'remote' | 'local', nilaiHalaman).
 * - mismatched: tcId dengan nomor sama tetapi nama Scenario berbeda (tidak disinkronkan).
 * - missing: tcId lokal yang tidak ada di halaman (tidak disinkronkan, tidak dikirim).
 * - remoteOnly: jumlah TC di halaman yang tidak ada di aplikasi (informasi saja).
 * - contentDiffs: tcId project Draft yang isinya berbeda dari halaman (hanya penanda, tidak diubah).
 * - changed: true bila putaran ini mengubah data lokal, atau masih ada bentrok atau perbedaan isi yang menunggu.
 * ok false: reason `skipped` untuk project yang tidak disinkronkan (tidak tertaut atau Completed). Lainnya
 * mengikuti readScPage: pat (PAT hilang/ditolak), forbidden, notFound, network, config, error.
 */
export type SyncOutcome =
  | {
      ok: true;
      applied: number;
      contentApplied: number;
      conflicts: string[];
      conflictRemote: Record<string, RunResult | null>;
      mismatched: string[];
      missing: string[];
      remoteOnly: number;
      contentDiffs: string[];
      changed: boolean;
      /**
       * Phase 11 Part 2 task 21.1: hasil penyegaran cache collaborator pada putaran ini (opsional; tidak ada bila
       * `setCollaborators` tidak diberikan). Kegagalannya tidak membuat putaran gagal dan tidak mengubah `changed`.
       */
      collab?: CollabRefreshOutcome;
    }
  | { ok: false; reason: SyncFailReason; message: string };

export type SharedSyncDeps = {
  /** Membaca state terbaru (dipanggil ulang setelah permintaan jaringan dan setiap perubahan). */
  getState: () => AppState;
  publishDeps: PublishDeps;
  /** Aksi store applyRemoteResults, applyRemoteContent, setSyncMarkers (tiap satu commit, sinkron). */
  applyRemoteResults: (projectId: string, items: RemoteResultItem[], at: string) => void;
  applyRemoteContent: (projectId: string, patches: RemoteContentItem[]) => void;
  setSyncMarkers: (projectId: string, markers: SyncMarkersInput) => void;
  /** Dapat diganti di tes. Bawaan: readScPage. */
  read?: typeof readScPage;
  /**
   * Phase 11 Part 2 task 21.1 (Requirement 13.4): menyimpan cache collaborator (aksi store setProjectCollaborators).
   * Bila ada, tiap putaran yang berhasil membaca halaman juga menyegarkan daftar collaborator dan pengubah SC Page
   * (sekali per putaran, toleran gagal). Bila tidak ada, bagian ini dilewati.
   */
  setCollaborators?: CollabSink;
  /** User saat ini, untuk mencatat diri yang belum tercatat sebagai collaborator. */
  self?: CollabSelf;
  /** Dapat diganti di tes. Bawaan: readCollabSnapshot dan registerCollaborator. */
  readCollab?: CollabRefreshDeps['read'];
  registerCollab?: CollabRefreshDeps['register'];
};

export const SYNC_MESSAGES = {
  notLinked: 'Project tidak tertaut ke halaman SC',
  completed: 'Project sudah selesai dan tidak disinkronkan',
  notScPage: 'Halaman tidak berisi test case SC',
} as const;

/**
 * Hasil TC yang benar-benar ditulis ke halaman oleh sendTcEvidence (Requirement 3.3): hanya bila pengiriman
 * berhasil tanpa pageError, TC ketemu di halaman (bukan not_found), dan hasilnya bukan NOT RUN (hasil null tidak
 * ditulis ke halaman). `testCases` harus daftar TC yang sama dengan yang dikirim (nomor TC = posisi + 1).
 */
export function writtenResultsOf(
  results: readonly RunTestCaseResult[],
  testCases: readonly ScenarioTestCase[],
  out: TcSendOutcome,
): RemoteResultItem[] {
  if (!out.ok || out.pageError !== undefined) return [];
  const byTc = new Map<string, RunResult | null>(results.map((r) => [r.scenarioTestCaseId, r.result ?? null]));
  const written: RemoteResultItem[] = [];
  for (const item of out.items) {
    if (item.status === 'not_found') continue;
    const tcId = testCases[item.testCaseNo - 1]?.id;
    const value = tcId === undefined ? null : (byTc.get(tcId) ?? null);
    if (tcId !== undefined && value !== null) written.push({ tcId, value });
  }
  return written;
}

const skipped = (message: string): SyncOutcome => ({ ok: false, reason: 'skipped', message });

const roleIgnoringStatus = (p: Parameters<typeof syncRole>[0]) => (p ? syncRole({ ...p, status: 'Approved' }) : null);

const hasOwn = (rec: object, key: string): boolean => Object.prototype.hasOwnProperty.call(rec, key);

/** Sama sebagai himpunan (urutan dan duplikat diabaikan). undefined dianggap kosong. */
function sameSet(a: readonly string[] | undefined, b: readonly string[]): boolean {
  const sa = new Set(a ?? []);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}

/**
 * Menyinkronkan satu project tertaut dengan halaman SC-nya. Hanya untuk project `scShared` dengan `scPage.pageId`
 * dan status bukan Completed; selain itu hasilnya `skipped` tanpa permintaan jaringan.
 * Galat jaringan tidak menandai PAT kedaluwarsa (hanya 401 dan 403 dari verifikasi PAT, lewat resolveAuth).
 */
export async function syncSharedProject(projectId: string, deps: SharedSyncDeps): Promise<SyncOutcome> {
  try {
    const read = deps.read ?? readScPage;

    const start = deps.getState().projects.find((p) => p.id === projectId);
    const pageId = start?.scPage?.pageId?.trim() ?? '';
    // Peran dinilai tanpa status Completed agar pesan "tidak tertaut" tetap didahulukan atas "selesai".
    if (!start || pageId === '' || roleIgnoringStatus(start) === null) return skipped(SYNC_MESSAGES.notLinked);
    if (start.status === 'Completed') return skipped(SYNC_MESSAGES.completed);

    const page = await read({ pageId, folderUrl: start.confluenceFolderUrl }, deps.publishDeps);
    if (!page.ok) return { ok: false, reason: page.reason, message: page.message };
    if (page.tcs.length === 0) return { ok: false, reason: 'error', message: SYNC_MESSAGES.notScPage };

    // Project dapat berubah selama pembacaan: pakai state terbaru, dan periksa lagi syaratnya.
    const state = deps.getState();
    const project = state.projects.find((p) => p.id === projectId);
    if (!project || roleIgnoringStatus(project) === null || project.scPage?.pageId !== start.scPage?.pageId) {
      return skipped(SYNC_MESSAGES.notLinked);
    }
    if (project.status === 'Completed') return skipped(SYNC_MESSAGES.completed);
    const role = syncRole(project);
    if (role === null) return skipped(SYNC_MESSAGES.notLinked);
    const creator = role === 'creator';

    const localTcs = scenarioTestCasesForProject(state, projectId);
    const entries = new Map<string, RunResult | null>();
    // Pembuat tidak punya draft bila belum pernah menyimpan: hasil lokal diambil dari run terbaru.
    const localEntries = creator ? savedResultsOf(state, projectId) : (project.draftResults ?? []);
    for (const entry of localEntries) entries.set(entry.scenarioTestCaseId, entry.result ?? null);
    const localResults: Record<string, RunResult | null> = {};
    for (const tc of localTcs) localResults[tc.id] = entries.get(tc.id) ?? null;

    // Base awal: TC tanpa entri di baseResults dianggap berbase hasil lokal saat ini (kedua peran). Untuk Pembuat,
    // aksi 'apply' pada TC tanpa base diubah menjadi bentrok di bawah, jadi hasil lokalnya tidak tertimpa.
    const stored = project.scSync?.baseResults ?? {};
    const baseResults: Record<string, RunResult | null> = {};
    for (const tc of localTcs) baseResults[tc.id] = hasOwn(stored, tc.id) ? stored[tc.id] : localResults[tc.id];

    const plan = planSync({
      localTcs,
      localResults,
      baseResults,
      remote: page.tcs,
      status: project.status,
    });
    const remoteOf = new Map<string, RunResult | null>();
    for (const pair of matchTestCases(localTcs, page.tcs).pairs) remoteOf.set(pair.local.id, pair.remote.result);

    // --- Hasil ---
    const sendLocal = new Set(project.scSync?.sendLocalTcIds ?? []);
    const sentRemote = project.scSync?.sendLocalRemote ?? {};
    const toApply: RemoteResultItem[] = [];
    const toSyncBase: RemoteResultItem[] = [];
    const conflicts: string[] = [];
    const dropSendLocal = new Set<string>();
    for (const action of plan.resultActions) {
      // Pembuat, sinkronisasi pertama untuk TC ini (tanpa base): hasil halaman yang berbeda dari hasil lokal adalah
      // bentrok, bukan 'apply'. Base = lokal membuat planSync memberi 'apply'; dialihkan ke jalur bentrok.
      const creatorNoBase = creator && action.action === 'apply' && !hasOwn(stored, action.tcId);
      if (action.action === 'apply' && !creatorNoBase) {
        toApply.push({ tcId: action.tcId, value: action.value });
        dropSendLocal.add(action.tcId);
      } else if (action.action === 'none') {
        // Hasil sama: samakan base bila belum tercatat atau berbeda.
        if (!hasOwn(stored, action.tcId) || stored[action.tcId] !== action.value) {
          toSyncBase.push({ tcId: action.tcId, value: action.value });
        }
        dropSendLocal.add(action.tcId);
      } else if (action.action === 'conflict' || creatorNoBase) {
        const heldByUser =
          sendLocal.has(action.tcId) &&
          hasOwn(sentRemote, action.tcId) &&
          sentRemote[action.tcId] === (remoteOf.get(action.tcId) ?? null);
        if (!heldByUser) {
          conflicts.push(action.tcId);
          dropSendLocal.add(action.tcId);
        }
      }
      // 'keep': hasil lokal dipertahankan, tidak ada yang berubah.
    }
    const at = deps.publishDeps.now().toISOString();
    if (toApply.length + toSyncBase.length > 0) {
      deps.applyRemoteResults(projectId, [...toApply, ...toSyncBase], at);
    }

    // --- Isi (hanya project Approved; Draft hanya contentDiffs) ---
    let contentApplied = 0;
    // Pembuat: isi TC tidak pernah disinkronkan (Requirement 117).
    if (!creator && plan.contentPatches.length > 0) {
      const before = new Map(scenarioTestCasesForProject(deps.getState(), projectId).map((t) => [t.id, t]));
      deps.applyRemoteContent(projectId, plan.contentPatches);
      const after = new Map(scenarioTestCasesForProject(deps.getState(), projectId).map((t) => [t.id, t]));
      contentApplied = plan.contentPatches.filter((p) => before.get(p.tcId) !== after.get(p.tcId)).length;
    }

    // --- Penanda ---
    // mismatched dan missing dihitung ulang tiap putaran: TC yang kini cocok keluar sendiri dari daftar, TC yang
    // sudah ditandai saat Approve dan masih berselisih tetap ada. Pasangan berselisih nama tidak diterapkan oleh planSync.
    const mismatched = plan.mismatches.flatMap((m) => (m.type === 'nameDiffers' ? [m.tcId] : []));
    const missing = plan.mismatches.flatMap((m) => (m.type === 'localOnly' ? [m.tcId] : []));
    const remoteOnly = plan.mismatches.filter((m) => m.type === 'remoteOnly').length;
    const nextSendLocal = [...sendLocal].filter((id) => !dropSendLocal.has(id));

    // Baca ulang: applyRemoteResults sudah menyimpan lastSyncedAt bila ada hasil yang diterapkan.
    const current = deps.getState().projects.find((p) => p.id === projectId)?.scSync;
    const markers: SyncMarkersInput = {};
    if (!sameSet(current?.conflictTcIds, conflicts)) markers.conflictTcIds = conflicts;
    if (!sameSet(current?.mismatchedTcIds, mismatched)) markers.mismatchedTcIds = mismatched;
    if (!sameSet(current?.missingTcIds, missing)) markers.missingTcIds = missing;
    if (!sameSet(current?.sendLocalTcIds, nextSendLocal)) markers.sendLocalTcIds = nextSendLocal;
    // Waktu sinkronisasi disimpan bila ada yang berubah; putaran tanpa perubahan tidak menulis ke penyimpanan.
    if (Object.keys(markers).length > 0 || contentApplied > 0 || current?.lastSyncedAt === undefined) {
      deps.setSyncMarkers(projectId, { ...markers, lastSyncedAt: at });
    }

    // Collaborator dan pengubah SC Page (task 21.1): tidak pernah menggagalkan putaran.
    let collab: CollabRefreshOutcome | undefined;
    if (deps.setCollaborators) {
      collab = await refreshProjectCollaborators(projectId, {
        getState: deps.getState,
        publishDeps: deps.publishDeps,
        setCollaborators: deps.setCollaborators,
        self: deps.self,
        read: deps.readCollab,
        register: deps.registerCollab,
      });
    }

    const contentDiffs = creator ? [] : plan.contentDiffs.map((d) => d.tcId);
    return {
      ok: true,
      ...(collab !== undefined && { collab }),
      applied: toApply.length,
      contentApplied,
      conflicts,
      conflictRemote: Object.fromEntries(conflicts.map((id) => [id, remoteOf.get(id) ?? null])),
      mismatched,
      missing,
      remoteOnly,
      contentDiffs,
      changed: toApply.length > 0 || contentApplied > 0 || conflicts.length > 0 || contentDiffs.length > 0,
    };
  } catch {
    return { ok: false, reason: 'error', message: PUBLISH_MESSAGES.unexpected };
  }
}
