// src/store/collabInbox.ts
// Phase 11 Part 2 task 23.2 (Requirement 15.3, 15.4, 15.6): kotak masuk persetujuan hapus project bersama.
//
// checkDeleteRequests membaca `qav.delete` tiap project bersama dan menghasilkan daftar InboxItem untuk user ini:
//   approvalNeeded  user belum memutuskan permintaan yang masih pending (Setujui atau Tolak)
//   readyToExecute  user pengaju dan semua anggota setuju (siap menghapus)
//   rejected        user pengaju dan ada yang menolak (tampil sekali)
//   expired         user pengaju dan permintaan kedaluwarsa (tampil sekali)
//   deletedByOther  halaman SC pasti sudah tidak ada (HTTP 404 pada getPage); salinan lokal masih ada (tampil sekali)
//
// Tanpa React dan tanpa jaringan langsung: jaringan lewat dependensi (readDeleteRequest dan probe halaman), sehingga
// dapat diuji dengan klien Confluence palsu. Tidak pernah throw. Galat jaringan, PAT, dan izin tidak menghasilkan item
// apa pun; hanya dihitung di `errors` agar penjadwal menaikkan jeda.
import { prepareFolderLink } from '../services/confluencePublish';
import type { PublishDeps } from '../services/confluencePublish';
import type { ScCollabInput } from '../services/scCollab';
import { readDeleteRequest } from '../services/scDelete';
import type { Project } from '../types/scenario';
import { canExecute, pendingFor, requestStatus } from '../utils/deleteApproval';
import type { DeleteRequest } from '../utils/deleteApproval';
import { collabInputOf } from './collabSync';

export type InboxItem =
  | { kind: 'approvalNeeded'; projectId: string; request: DeleteRequest }
  | { kind: 'readyToExecute'; projectId: string; request: DeleteRequest }
  | { kind: 'rejected'; projectId: string; request: DeleteRequest }
  | { kind: 'expired'; projectId: string; request: DeleteRequest }
  | { kind: 'deletedByOther'; projectId: string; byName: string };

export type InboxKind = InboxItem['kind'];

// ---------- Fungsi murni: prioritas, urutan, penanda dilihat ----------

/** Angka kecil tampil lebih dulu: keputusan user, lalu eksekusi, lalu penghapusan oleh orang lain, lalu info. */
export function inboxPriority(kind: InboxKind): number {
  switch (kind) {
    case 'approvalNeeded':
      return 0;
    case 'readyToExecute':
      return 1;
    case 'deletedByOther':
      return 2;
    case 'rejected':
      return 3;
    case 'expired':
      return 4;
  }
}

function createdAtOf(item: InboxItem): number {
  if (item.kind === 'deletedByOther') return Number.NEGATIVE_INFINITY;
  const v = Date.parse(item.request.createdAt);
  return Number.isNaN(v) ? Number.NEGATIVE_INFINITY : v;
}

/**
 * Urutan tampil: prioritas, lalu permintaan terbaru lebih dulu, lalu projectId. Tidak mengubah masukan.
 */
export function sortInbox(items: readonly InboxItem[]): InboxItem[] {
  return [...items].sort((a, b) => {
    const p = inboxPriority(a.kind) - inboxPriority(b.kind);
    if (p !== 0) return p;
    const t = createdAtOf(b) - createdAtOf(a);
    if (t !== 0 && !Number.isNaN(t)) return t;
    return a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0;
  });
}

/** Status yang membedakan satu penampilan dari yang lain: pending, approved, rejected, expired, atau deleted. */
function statusOfItem(item: InboxItem): string {
  switch (item.kind) {
    case 'approvalNeeded':
      return 'pending';
    case 'readyToExecute':
      return 'approved';
    case 'rejected':
      return 'rejected';
    case 'expired':
      return 'expired';
    case 'deletedByOther':
      return 'deleted';
  }
}

/** Kunci penanda "sudah dilihat": (projectId, requestId, status). Penghapusan halaman tidak punya id permintaan. */
export function inboxItemKey(item: InboxItem): string {
  const requestId = item.kind === 'deletedByOther' ? 'page' : item.request.id;
  return `${item.projectId}|${requestId}|${statusOfItem(item)}`;
}

/** Penanda dilihat di memori (tanpa persist). Hilang saat aplikasi ditutup. */
export type SeenTracker = {
  has: (key: string) => boolean;
  mark: (key: string) => void;
  clear: () => void;
};

export function createSeenTracker(): SeenTracker {
  const seen = new Set<string>();
  return {
    has: (key) => seen.has(key),
    mark: (key) => {
      seen.add(key);
    },
    clear: () => seen.clear(),
  };
}

/** Kind yang hanya tampil sekali: setelah ditandai dilihat tidak muncul lagi. Lainnya tetap sampai statusnya berubah. */
export function isOneShot(kind: InboxKind): boolean {
  return kind === 'rejected' || kind === 'expired' || kind === 'deletedByOther';
}

/** Membuang item sekali-tampil yang sudah ditandai dilihat. Tidak mengubah masukan. */
export function filterUnseen(items: readonly InboxItem[], seen: SeenTracker): InboxItem[] {
  return items.filter((item) => !(isOneShot(item.kind) && seen.has(inboxItemKey(item))));
}

/** Nama penolak pertama (urut PN) dari permintaan; PN bila nama kosong. null bila tidak ada yang menolak. */
export function rejecterOf(request: DeleteRequest): string | null {
  for (const pn of Object.keys(request.approvals).sort()) {
    const a = request.approvals[pn];
    if (a.decision === 'rejected') return a.name.trim() !== '' ? a.name : pn;
  }
  return null;
}

/** Project ikut diperiksa: punya halaman SC, belum Completed, dan bersama (tertaut atau sudah punya collaborator). */
export function inboxEligible(project: Project): boolean {
  if (project.status === 'Completed') return false;
  if ((project.scPage?.pageId ?? '').trim() === '') return false;
  return project.scShared === true || (project.collaborators?.length ?? 0) > 0;
}

// ---------- Memori sesi ----------

export type InboxMemory = {
  seen: SeenTracker;
  /** projectId -> nama pengaju terakhir yang terlihat (untuk "dihapus oleh <nama>"). */
  requesters: Map<string, string>;
  /** projectId -> waktu (ms) dan hasil probe halaman terakhir. */
  probed: Map<string, { at: number; result: PageProbe }>;
};

export function createInboxMemory(): InboxMemory {
  return { seen: createSeenTracker(), requesters: new Map(), probed: new Map() };
}

// ---------- Probe halaman ----------

export type PageProbe = 'exists' | 'notFound' | 'unknown';

/**
 * Apakah halaman SC masih ada. 'notFound' hanya bila Confluence menjawab HTTP 404 untuk halaman itu. Galat jaringan,
 * PAT, izin (401, 403), konfigurasi, atau apa pun selain itu menghasilkan 'unknown'. Tidak pernah throw.
 */
export async function probeScPage(input: ScCollabInput, deps: PublishDeps): Promise<PageProbe> {
  try {
    const pageId = input.pageId.trim();
    if (pageId === '') return 'unknown';
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) return 'unknown';
    const r = await deps.client.getPage(prep.base, prep.auth, pageId);
    if (r.ok) return 'exists';
    return r.error.kind === 'http' && r.error.status === 404 ? 'notFound' : 'unknown';
  } catch {
    return 'unknown';
  }
}

// ---------- Pemeriksaan ----------

/** Jeda minimum antar probe halaman per project (probe hanya dijalankan bila project tidak punya permintaan aktif). */
export const PAGE_PROBE_INTERVAL_MS = 2 * 60 * 1000;

export type InboxDeps = {
  publish: PublishDeps;
  /** Memori sesi; bawaan memori baru (tanpa penanda lintas pemeriksaan). */
  memory?: InboxMemory;
  /** Dapat diganti di tes. Bawaan: readDeleteRequest. */
  read?: typeof readDeleteRequest;
  /** Dapat diganti di tes. Bawaan: probeScPage. */
  probe?: typeof probeScPage;
  /** Jeda minimum antar probe per project. Bawaan PAGE_PROBE_INTERVAL_MS. */
  probeIntervalMs?: number;
};

export type InboxCheckResult = {
  items: InboxItem[];
  /**
   * Permintaan terbaca per projectId (null = tidak ada permintaan). Hanya untuk project yang terbaca berhasil;
   * project yang gagal dibaca tidak punya entri.
   */
  requests: Record<string, DeleteRequest | null>;
  /** Jumlah project yang diperiksa dan yang gagal dibaca (galat jaringan, PAT, izin, dan sebagainya). */
  checked: number;
  errors: number;
};

/**
 * Memeriksa satu per satu (satu permintaan sekaligus) semua project yang memenuhi `inboxEligible`. Hanya membaca dari
 * Confluence. `session` hanya dipakai untuk PN. Tidak pernah throw.
 */
export async function checkDeleteRequests(
  projects: readonly Project[],
  session: { personalNumber: string },
  deps: InboxDeps,
): Promise<InboxCheckResult> {
  const memory = deps.memory ?? createInboxMemory();
  const read = deps.read ?? readDeleteRequest;
  const probe = deps.probe ?? probeScPage;
  const probeInterval = deps.probeIntervalMs ?? PAGE_PROBE_INTERVAL_MS;
  const pn = session.personalNumber.trim();
  const items: InboxItem[] = [];
  const requests: Record<string, DeleteRequest | null> = {};
  let checked = 0;
  let errors = 0;

  for (const project of projects) {
    if (!inboxEligible(project)) continue;
    const input = collabInputOf(project);
    if (!input) continue;
    checked++;
    try {
      const res = await read(input, deps.publish);
      const nowMs = deps.publish.now().getTime();
      if (!res.ok) {
        errors++;
        continue;
      }
      requests[project.id] = res.request;

      if (res.request) {
        const request = res.request;
        memory.requesters.set(project.id, request.requesterName);
        const status = requestStatus(request, nowMs);
        if (pendingFor(request, pn, nowMs)) {
          items.push({ kind: 'approvalNeeded', projectId: project.id, request });
        } else if (canExecute(request, pn, nowMs)) {
          items.push({ kind: 'readyToExecute', projectId: project.id, request });
        } else if (request.requesterPn === pn && status === 'rejected') {
          items.push({ kind: 'rejected', projectId: project.id, request });
        } else if (request.requesterPn === pn && status === 'expired') {
          items.push({ kind: 'expired', projectId: project.id, request });
        }
        continue;
      }

      // Tanpa permintaan: properti halaman yang hilang karena halaman dihapus juga terbaca sebagai "tidak ada",
      // jadi pastikan halaman masih ada (hanya HTTP 404 pasti yang dihitung).
      let probed = memory.probed.get(project.id);
      if (probed === undefined || nowMs - probed.at >= probeInterval) {
        probed = { at: nowMs, result: await probe(input, deps.publish) };
        memory.probed.set(project.id, probed);
      }
      if (probed.result === 'notFound') {
        items.push({ kind: 'deletedByOther', projectId: project.id, byName: memory.requesters.get(project.id) ?? '' });
      }
    } catch {
      errors++;
    }
  }

  return { items: sortInbox(filterUnseen(items, memory.seen)), requests, checked, errors };
}
