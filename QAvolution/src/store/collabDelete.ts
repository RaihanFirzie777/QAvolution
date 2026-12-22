// src/store/collabDelete.ts
// Phase 11 Part 2 task 23.2 (Requirement 15.1, 15.2, 15.4, 15.5, 15.7): alur "Hapus semua" untuk project bersama.
//
// startSharedDelete memutuskan jalur: tanpa collaborator lain (konfirmasi lalu hapus) atau dengan collaborator lain
// (membuat permintaan `qav.delete`). runSharedDeletion menjalankan penghapusan berurutan (Test, Test Set, SC Page).
// Tanpa React dan tanpa jaringan langsung; semua jaringan lewat dependensi sehingga dapat diuji. Tidak pernah throw.
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import type { PublishDeps } from '../services/confluencePublish';
import type { JiraClient } from '../services/jiraClient';
import { readCollaborators, readScMeta } from '../services/scCollab';
import type { ScMeta } from '../services/scCollab';
import { executeProjectDeletion, requestProjectDelete } from '../services/scDelete';
import type { DeletionPlan, DeletionProgress, DeletionReport, DeletionResult } from '../services/scDelete';
import type { Project } from '../types/scenario';
import type { DeletePerson, DeleteRequest } from '../utils/deleteApproval';
import { COLLAB_MESSAGES, collabInputOf } from './collabSync';

export type DeleteSelf = { pn: string; name: string };

/**
 * Semua anggota project: Pembuat (`qav.share`) lalu collaborator (`qav.collab`), tanpa duplikat PN. Nama kosong
 * memakai PN. Pengaju tidak ditambahkan di sini (createDeleteRequest menambahkannya bila belum ada).
 */
export function membersOfCollab(collab: {
  members: readonly { pn: string; name: string }[];
  creator: { pn: string; name: string } | null;
}): DeletePerson[] {
  const out: DeletePerson[] = [];
  const seen = new Set<string>();
  const add = (pn: string, name: string) => {
    const key = pn.trim();
    if (key === '' || seen.has(key)) return;
    seen.add(key);
    out.push({ pn: key, name: name.trim() !== '' ? name : key });
  };
  if (collab.creator) add(collab.creator.pn, collab.creator.name);
  for (const m of collab.members) add(m.pn, m.name);
  return out;
}

/** Anggota selain `selfPn`. */
export function othersOf(members: readonly DeletePerson[], selfPn: string): DeletePerson[] {
  const me = selfPn.trim();
  return members.filter((m) => m.pn !== me);
}

export type StartDeleteInput = {
  project: Project;
  /** Id semua TC project (menghitung TC tanpa key Test). */
  tcIds: readonly string[];
  self: DeleteSelf;
  /** Id permintaan baru (dipakai bila belum ada permintaan aktif). */
  newId: () => string;
};

export type StartDeleteDeps = {
  publish: PublishDeps;
  /** Klien Jira; tidak dipakai pada dry run, hanya untuk memenuhi tipe executeProjectDeletion. */
  jira: Pick<JiraClient, 'deleteIssue'>;
  /** Dapat diganti di tes. */
  readCollab?: typeof readCollaborators;
  readMeta?: typeof readScMeta;
  request?: typeof requestProjectDelete;
  execute?: typeof executeProjectDeletion;
};

export type StartDeleteOutcome =
  /** Tidak ada collaborator lain: tampilkan ringkasan `plan` dan minta konfirmasi, lalu jalankan runSharedDeletion. */
  | { kind: 'solo'; plan: DeletionPlan; meta: ScMeta | null }
  /** Ada collaborator lain: permintaan ditulis (existing true bila sudah ada permintaan aktif, tidak ditimpa). */
  | { kind: 'requested'; request: DeleteRequest; existing: boolean }
  | { kind: 'failed'; stage: 'collaborators' | 'meta' | 'request'; message: string };

/**
 * Langkah awal "Hapus semua". Membaca collaborator lebih dulu; bila gagal, berhenti dengan galat (tidak lanjut).
 * Tanpa collaborator lain: membaca `qav.meta` dan menghitung rencana lewat dry run. Dengan collaborator lain:
 * `requestProjectDelete` (pengaju otomatis setuju).
 */
export async function startSharedDelete(input: StartDeleteInput, deps: StartDeleteDeps): Promise<StartDeleteOutcome> {
  try {
    const scInput = collabInputOf(input.project);
    if (!scInput) return { kind: 'failed', stage: 'collaborators', message: COLLAB_MESSAGES.notLinked };

    const collab = await (deps.readCollab ?? readCollaborators)(scInput, deps.publish);
    if (!collab.ok) return { kind: 'failed', stage: 'collaborators', message: collab.message };

    const members = membersOfCollab(collab);
    if (othersOf(members, input.self.pn).length > 0) {
      const res = await (deps.request ?? requestProjectDelete)(
        scInput,
        {
          requester: input.self,
          members,
          projectTitle: input.project.title.trim(),
          now: deps.publish.now(),
          id: input.newId(),
        },
        deps.publish,
      );
      if (!res.ok) return { kind: 'failed', stage: 'request', message: res.message };
      return { kind: 'requested', request: res.request, existing: res.existing };
    }

    const meta = await (deps.readMeta ?? readScMeta)(scInput, deps.publish);
    if (!meta.ok) return { kind: 'failed', stage: 'meta', message: meta.message };
    const dry = await (deps.execute ?? executeProjectDeletion)(
      { project: input.project, meta: meta.meta, tcIds: input.tcIds, dryRun: true },
      { jira: deps.jira, publish: deps.publish },
    );
    return { kind: 'solo', plan: dry.plan, meta: meta.meta };
  } catch {
    return { kind: 'failed', stage: 'collaborators', message: PUBLISH_MESSAGES.unexpected };
  }
}

// ---------- Eksekusi ----------

export type RunDeletionInput = {
  project: Project;
  tcIds: readonly string[];
  /** `qav.meta` yang sudah terbaca. undefined: dibaca dulu (pengaju yang bukan Pembuat butuh key Test dari sini). */
  meta?: ScMeta | null;
};

export type RunDeletionDeps = {
  publish: PublishDeps;
  jira: Pick<JiraClient, 'deleteIssue'>;
  onProgress?: (p: DeletionProgress) => void;
  readMeta?: typeof readScMeta;
  execute?: typeof executeProjectDeletion;
};

export type RunDeletionResult = DeletionResult | { ok: false; stage: 'meta'; message: string };

/**
 * Menghapus Test, Test Set, lalu SC Page (berhenti pada kegagalan pertama; mengulang aman). Bila `qav.meta` belum
 * dibaca dan gagal dibaca, penghapusan tidak dimulai: tanpa key Test dari meta, Test pengaju lain akan tertinggal.
 */
export async function runSharedDeletion(input: RunDeletionInput, deps: RunDeletionDeps): Promise<RunDeletionResult> {
  try {
    let meta = input.meta;
    if (meta === undefined) {
      const scInput = collabInputOf(input.project);
      if (!scInput) return { ok: false, stage: 'meta', message: COLLAB_MESSAGES.notLinked };
      const res = await (deps.readMeta ?? readScMeta)(scInput, deps.publish);
      if (!res.ok) return { ok: false, stage: 'meta', message: res.message };
      meta = res.meta;
    }
    return await (deps.execute ?? executeProjectDeletion)(
      { project: input.project, meta, tcIds: input.tcIds },
      { jira: deps.jira, publish: deps.publish, onProgress: deps.onProgress },
    );
  } catch {
    return { ok: false, stage: 'meta', message: PUBLISH_MESSAGES.unexpected };
  }
}

// ---------- Teks tampilan (kunci i18n, tanpa React) ----------

export type TextSpec = { key: string; params?: Record<string, string | number> };

/** Jumlah yang akan dihapus untuk ringkasan konfirmasi. */
export function planCounts(plan: DeletionPlan): { tests: number; testSets: number } {
  return { tests: plan.testKeys.length, testSets: plan.testSetKey === null ? 0 : 1 };
}

/** Teks progres. null (belum ada kemajuan) menjadi "Memulai...". */
export function progressText(p: DeletionProgress | null): TextSpec {
  if (!p) return { key: 'cdel.run.start' };
  switch (p.stage) {
    case 'tests':
      return { key: 'cdel.run.tests', params: { done: p.done, total: p.total } };
    case 'testSet':
      return { key: 'cdel.run.testSet' };
    case 'page':
      return { key: 'cdel.run.page' };
  }
}

/** Ringkasan apa yang sudah dan belum terhapus (Requirement 15.5). */
export function reportLines(report: DeletionReport): TextSpec[] {
  const count = (s: 'deleted' | 'notFound' | 'failed') => report.tests.filter((t) => t.status === s).length;
  const lines: TextSpec[] = [
    {
      key: 'cdel.report.tests',
      params: {
        deleted: count('deleted'),
        gone: count('notFound'),
        failed: count('failed'),
        left: report.testsNotAttempted,
      },
    },
    { key: `cdel.report.testSet.${report.testSet}` },
    { key: `cdel.report.page.${report.page}` },
  ];
  if (report.skippedTcWithoutKey > 0) {
    lines.push({ key: 'cdel.report.skippedTc', params: { n: report.skippedTcWithoutKey } });
  }
  return lines;
}
