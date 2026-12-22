// src/store/scenarioShare.ts
// Phase 11 Part 2 task 20.1 (Requirement 12.1, 12.5, 12.6): menyiapkan link bagikan berkode untuk Pembuat.
// Tanpa React dan tanpa modul native; state dan jaringan masuk lewat dependensi sehingga alur ini dapat diuji
// dengan klien Confluence palsu. Tidak pernah melempar. Kode asli hanya disimpan di project (HP Pembuat) dan
// dikembalikan ke pemanggil; tidak ditulis ke Confluence (hanya hash berbumbu oleh scCollab), tidak ke log.

import type { PublishDeps } from '../services/confluencePublish';
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import type { ReadScFailReason } from '../services/confluenceSync';
import { ensureShareMeta, rotateShareCode, writeMeta } from '../services/scCollab';
import type { ScCollabFail } from '../services/scCollab';
import type { Project } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { buildShareLink, isValidShareCode } from '../utils/shareCode';
import { canShareProject } from '../utils/shareProject';
import { recordSelfAsCollaborator } from './collabSync';
import type { CollabSink } from './collabSync';

export const SHARE_MESSAGES = {
  loading: 'Data masih dimuat',
  noProject: 'Project tidak ditemukan',
  notCreator: 'Hanya pembuat project yang dapat membagikan',
  noPage: 'Project belum punya halaman SC',
  busy: 'Link bagikan sedang disiapkan',
  noPn: 'Personal Number tidak tersedia',
} as const;

/** Alasan gagal. Selain alasan baca halaman (ReadScFailReason), ada penolakan lokal sebelum jaringan dipakai. */
export type ShareFailReason = ReadScFailReason | 'loading' | 'noProject' | 'notCreator' | 'noPage' | 'busy';

/**
 * ok:true: `link` = `<link SC>#QAV<kode>.<PN>`, `code` kode 6 digit yang berlaku. `created` true bila kode baru dibuat
 * pada panggilan ini (pertama kali, kode lokal hilang sehingga dibuat ulang, atau rotasi), false bila kode lama dipakai ulang.
 */
export type ShareOutcome =
  | { ok: true; link: string; code: string; created: boolean }
  | { ok: false; reason: ShareFailReason; message: string };

export type ShareDeps = {
  getState: () => AppState;
  /** Menyimpan kode di project (store: setProjectShareCode). */
  setShareCode: (projectId: string, code: string | null) => void;
  publishDeps: PublishDeps;
  /**
   * Nama tampilan Pembuat bila pemanggil tidak memberikannya. Hanya dipanggil bila project belum punya kode di HP
   * (info Pembuat di halaman ditulis sekali, saat properti dibuat). Tidak boleh melempar.
   */
  fetchDisplayName?: () => Promise<string | null>;
  /** Menyimpan cache collaborator project (store: setProjectCollaborators). Tanpa ini pencatatan tidak di-cache. */
  setCollaborators?: CollabSink;
};

export type ShareMode = 'ensure' | 'rotate';

function fail(reason: ShareFailReason, message: string): ShareOutcome {
  return { ok: false, reason, message };
}

function failOf(f: ScCollabFail): ShareOutcome {
  return { ok: false, reason: f.reason, message: f.message };
}

/** Key Test Set dan Test project untuk `qav.meta`, hanya yang ada (tidak kosong). */
export function metaInputOf(project: Pick<Project, 'jiraTestSetKey' | 'jiraTestKeys'>): {
  testSetKey?: string;
  testKeys?: Record<string, string>;
} {
  const out: { testSetKey?: string; testKeys?: Record<string, string> } = {};
  const setKey = typeof project.jiraTestSetKey === 'string' ? project.jiraTestSetKey.trim() : '';
  if (setKey !== '') out.testSetKey = setKey;
  const keys: Record<string, string> = {};
  for (const [tcId, key] of Object.entries(project.jiraTestKeys ?? {})) {
    if (typeof key === 'string' && key.trim() !== '') keys[tcId] = key.trim();
  }
  if (Object.keys(keys).length > 0) out.testKeys = keys;
  return out;
}

/**
 * Alur bagikan untuk Pembuat.
 *  1. Hanya project dengan halaman SC dan bukan scShared; selain itu ditolak tanpa jaringan.
 *  2. mode 'ensure': ensureShareMeta dengan project.shareCode sebagai existingCode. Properti belum ada: kode baru
 *     dibuat sekali. Kode cocok: dipakai ulang tanpa penulisan. Properti ada tetapi kode lokal tidak ada atau tidak
 *     cocok (needsRotate): rotateShareCode lalu kode baru disimpan. mode 'rotate': rotateShareCode langsung.
 *  3. Kode disimpan di project, key Test Set dan Test ditulis ke `qav.meta` (hanya bila ada), lalu link disusun
 *     dengan buildShareLink(scPage.pageUrl, kode, PN).
 */
export async function shareProjectLink(
  mode: ShareMode,
  projectId: string,
  creatorPn: string,
  displayName: string | null | undefined,
  deps: ShareDeps,
): Promise<ShareOutcome> {
  try {
    const project = deps.getState().projects.find((p) => p.id === projectId);
    if (!project) return fail('noProject', SHARE_MESSAGES.noProject);
    if (project.scShared === true) return fail('notCreator', SHARE_MESSAGES.notCreator);
    if (!canShareProject(project) || !project.scPage) return fail('noPage', SHARE_MESSAGES.noPage);
    const pn = typeof creatorPn === 'string' ? creatorPn.trim() : '';
    if (pn === '') return fail('error', SHARE_MESSAGES.noPn);

    const pageUrl = project.scPage.pageUrl.trim();
    const folder = typeof project.confluenceFolderUrl === 'string' ? project.confluenceFolderUrl.trim() : '';
    const input = { pageId: project.scPage.pageId, folderUrl: folder !== '' ? folder : pageUrl };

    const localCode = typeof project.shareCode === 'string' ? project.shareCode : '';
    let name = typeof displayName === 'string' ? displayName.trim() : '';
    if (displayName === undefined && localCode === '' && deps.fetchDisplayName) {
      try {
        name = ((await deps.fetchDisplayName()) ?? '').trim();
      } catch {
        name = '';
      }
    }
    const creator = { pn, name: name !== '' ? name : pn };

    let code: string;
    let created: boolean;
    if (mode === 'ensure') {
      const ensured = await ensureShareMeta(
        { ...input, creator, existingCode: isValidShareCode(localCode) ? localCode : null },
        deps.publishDeps,
      );
      if (!ensured.ok) return failOf(ensured);
      if (!ensured.needsRotate) {
        code = ensured.code;
        created = ensured.created;
      } else {
        const rotated = await rotateShareCode({ ...input, creator }, deps.publishDeps);
        if (!rotated.ok) return failOf(rotated);
        code = rotated.code;
        created = true;
      }
    } else {
      const rotated = await rotateShareCode({ ...input, creator }, deps.publishDeps);
      if (!rotated.ok) return failOf(rotated);
      code = rotated.code;
      created = true;
    }

    // Kode disimpan sebelum langkah berikutnya: hash sudah ada di halaman, jadi kode ini harus tidak hilang
    // walau penulisan `qav.meta` gagal dan pengguna mengulang.
    if (code !== localCode) deps.setShareCode(projectId, code);

    const latest = deps.getState().projects.find((p) => p.id === projectId) ?? project;

    // Task 21.1 (Requirement 13.1): Pembuat tercatat di `qav.collab` saat pertama kali membagikan. Dilewati bila PN
    // sudah ada di cache project. Kegagalan (jaringan, konflik versi) tidak menggagalkan bagikan: dicoba lagi oleh
    // penyegaran collaborator berikutnya. "Buat kode baru" tidak menyentuh daftar collaborator.
    if (mode === 'ensure' && !(latest.collaborators ?? []).some((c) => c.pn === pn)) {
      await recordSelfAsCollaborator(projectId, creator, {
        getState: deps.getState,
        publishDeps: deps.publishDeps,
        setCollaborators: deps.setCollaborators,
      });
    }

    const meta = metaInputOf(latest);
    if (meta.testSetKey !== undefined || meta.testKeys !== undefined) {
      const wrote = await writeMeta({ ...input, ...meta }, deps.publishDeps);
      if (!wrote.ok) return failOf(wrote);
    }

    return { ok: true, link: buildShareLink(pageUrl, code, pn), code, created };
  } catch {
    return fail('error', PUBLISH_MESSAGES.unexpected);
  }
}
