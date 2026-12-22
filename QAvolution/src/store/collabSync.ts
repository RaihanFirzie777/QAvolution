// src/store/collabSync.ts
// Phase 11 Part 2 task 21.1 (Requirement 13.1, 13.3, 13.4): mencatat diri sebagai collaborator dan menyegarkan cache
// daftar collaborator project (`Project.collaborators`) dari halaman SC.
//
// Dipakai oleh alur import (aksi store registerSelfCollaborator), alur bagikan Pembuat (scenarioShare), putaran
// sinkronisasi project tertaut (sharedSyncEngine), dan Detail project milik Pembuat (aksi store refreshCollaborators).
// Tanpa React dan tanpa jaringan langsung (jaringan lewat scCollab); semua fungsi tidak pernah melempar dan kegagalan
// tidak boleh menggagalkan alur pemanggil.
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import type { PublishDeps } from '../services/confluencePublish';
import type { ReadScFailReason } from '../services/confluenceSync';
import { readCollabSnapshot, registerCollaborator } from '../services/scCollab';
import type { ScCollabInput } from '../services/scCollab';
import type { Project, ProjectCollaborator } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { attributeVersions, mergeCachedEdits, withCreator } from '../utils/collaborators';
import { setProjectCollaborators } from './scenario';
import type { CollaboratorCacheExtra } from './scenario';

export const COLLAB_MESSAGES = {
  notLinked: 'Project tidak punya halaman SC',
} as const;

/** Menyimpan cache ke store (aksi store setProjectCollaborators). */
export type CollabSink = (
  projectId: string,
  list: ProjectCollaborator[],
  at: string,
  extra?: CollaboratorCacheExtra,
) => void;

/** User yang sedang memakai aplikasi. `resolveName` (opsional) mengambil nama tampilan hanya bila dibutuhkan. */
export type CollabSelf = { pn: string; resolveName?: () => Promise<string | null> };

/** Halaman SC dan link folder (menentukan host dan PAT) untuk properti halaman project. null bila tanpa halaman SC. */
export function collabInputOf(project: Pick<Project, 'scPage' | 'confluenceFolderUrl'>): ScCollabInput | null {
  const pageId = project.scPage?.pageId?.trim() ?? '';
  if (pageId === '') return null;
  const folder = typeof project.confluenceFolderUrl === 'string' ? project.confluenceFolderUrl.trim() : '';
  const pageUrl = project.scPage?.pageUrl?.trim() ?? '';
  return { pageId, folderUrl: folder !== '' ? folder : pageUrl !== '' ? pageUrl : null };
}

type Failure = { ok: false; reason: ReadScFailReason | 'skipped'; message: string };

function skipped(): Failure {
  return { ok: false, reason: 'skipped', message: COLLAB_MESSAGES.notLinked };
}

function unexpected(): Failure {
  return { ok: false, reason: 'error', message: PUBLISH_MESSAGES.unexpected };
}

// ---------- Mencatat diri ----------

export type RecordSelfDeps = {
  getState: () => AppState;
  publishDeps: PublishDeps;
  /** Bila ada, daftar hasil pencatatan disimpan sebagai cache project. */
  setCollaborators?: CollabSink;
  /** Dapat diganti di tes. Bawaan: registerCollaborator. */
  register?: typeof registerCollaborator;
};

export type RecordSelfOutcome = { ok: true; changed: boolean; count: number } | Failure;

/**
 * Mencatat `member` di `qav.collab` halaman SC project (tanpa duplikat PN; peran 'creator' bila PN = pembuat di
 * `qav.share`), lalu menyimpan daftar hasilnya sebagai cache project dengan mempertahankan data pengubah yang ada.
 * Nama kosong memakai PN. Tidak pernah melempar; kegagalan dikembalikan sebagai hasil.
 */
export async function recordSelfAsCollaborator(
  projectId: string,
  member: { pn: string; name?: string | null; asCreator?: boolean },
  deps: RecordSelfDeps,
): Promise<RecordSelfOutcome> {
  try {
    const project = deps.getState().projects.find((p) => p.id === projectId);
    const input = project ? collabInputOf(project) : null;
    const pn = typeof member.pn === 'string' ? member.pn.trim() : '';
    if (!project || !input || pn === '') return skipped();
    const name = typeof member.name === 'string' && member.name.trim() !== '' ? member.name.trim() : pn;

    const register = deps.register ?? registerCollaborator;
    const res = await register({ ...input, member: { pn, name }, ...(member.asCreator === true && { asCreator: true }) },
      deps.publishDeps,
    );
    if (!res.ok) return { ok: false, reason: res.reason, message: res.message };

    const latest = deps.getState().projects.find((p) => p.id === projectId);
    if (latest && deps.setCollaborators) {
      deps.setCollaborators(
        projectId,
        mergeCachedEdits(res.members, latest.collaborators),
        deps.publishDeps.now().toISOString(),
      );
    }
    return { ok: true, changed: res.changed, count: res.members.length };
  } catch {
    return unexpected();
  }
}

// ---------- Menyegarkan cache ----------

export type CollabRefreshDeps = {
  getState: () => AppState;
  publishDeps: PublishDeps;
  setCollaborators: CollabSink;
  /**
   * User saat ini. Bila project sudah pernah dibagikan atau diimpor dan PN user belum ada di `qav.collab`
   * (pencatatan saat bagikan atau import sempat gagal), user dicatat sekarang.
   */
  self?: CollabSelf;
  /** Dapat diganti di tes. Bawaan: readCollabSnapshot dan registerCollaborator. */
  read?: typeof readCollabSnapshot;
  register?: typeof registerCollaborator;
};

/**
 * ok true: `count` collaborator ditulis ke cache bila `changed`. `historyReadable` false bila riwayat versi tidak
 * terbaca atau hanya memuat pengubah terakhir (cache per orang dipertahankan, pengubah terakhir halaman diperbarui bila ada).
 */
export type CollabRefreshOutcome = { ok: true; count: number; changed: boolean; historyReadable: boolean } | Failure;

/**
 * Satu pembacaan `qav.collab`, `qav.share`, dan riwayat versi halaman; menghitung terakhir mengubah dan jumlah perubahan
 * per orang (attributeVersions); lalu menyimpan ke project hanya bila hasilnya berbeda dari cache. Hanya membaca dari
 * Confluence, kecuali mencatat diri sendiri bila belum tercatat. Tidak pernah melempar.
 */
export async function refreshProjectCollaborators(
  projectId: string,
  deps: CollabRefreshDeps,
): Promise<CollabRefreshOutcome> {
  try {
    const first = deps.getState().projects.find((p) => p.id === projectId);
    const input = first ? collabInputOf(first) : null;
    if (!first || !input) return skipped();

    const snap = await (deps.read ?? readCollabSnapshot)(input, deps.publishDeps);
    if (!snap.ok) return { ok: false, reason: snap.reason, message: snap.message };

    let registered = snap.members;
    const selfPn = deps.self?.pn?.trim() ?? '';
    const joined = first.scShared === true || first.shareCode !== undefined;
    if (deps.self && selfPn !== '' && joined && !snap.members.some((m) => m.pn === selfPn)) {
      let name = '';
      try {
        name = ((await deps.self.resolveName?.()) ?? '').trim();
      } catch {
        name = '';
      }
      const reg = await (deps.register ?? registerCollaborator)(
        { ...input, member: { pn: selfPn, name: name !== '' ? name : selfPn } },
        deps.publishDeps,
      );
      if (reg.ok) registered = reg.members;
    }
    const members = withCreator(registered, snap.creator);

    // Project dapat berubah (atau terhapus) selama pembacaan: pakai state terbaru.
    const state = deps.getState();
    const latest = state.projects.find((p) => p.id === projectId);
    if (!latest) return skipped();

    const versions = snap.versions !== null && snap.versions.length > 0 ? snap.versions : null;
    let list: ProjectCollaborator[];
    let extra: CollaboratorCacheExtra;
    let historyReadable = false;
    if (versions !== null) {
      const attr = attributeVersions(members, versions);
      const editor = attr.lastEditor ? { name: attr.lastEditor.name, at: attr.lastEditor.at } : null;
      // Cadangan Confluence lama: satu entri berupa pengubah terakhir, bukan riwayat lengkap.
      const partial = versions.length === 1 && versions[0].number > 1;
      if (partial) {
        list = mergeCachedEdits(members, latest.collaborators);
        extra = { lastEditor: editor };
      } else {
        list = attr.members;
        extra = { lastEditor: editor, otherEdits: attr.others };
        historyReadable = true;
      }
    } else {
      list = mergeCachedEdits(members, latest.collaborators);
      extra = {};
    }

    const at = deps.publishDeps.now().toISOString();
    const changed = setProjectCollaborators(state, projectId, list, at, extra) !== state;
    if (changed) deps.setCollaborators(projectId, list, at, extra);
    return { ok: true, count: list.length, changed, historyReadable };
  } catch {
    return unexpected();
  }
}
