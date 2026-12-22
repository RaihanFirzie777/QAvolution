// Phase 11 Part 2 task 23.1 (Requirement 15.2, 15.4, 15.5, 15.8): permintaan hapus project bersama
// (properti halaman SC `qav.delete`) dan eksekusi penghapusan berurutan (Test, Test Set, halaman SC).
// Tidak pernah throw. Hasil `{ ok: true, ... }` atau `{ ok: false, reason, message }` seperti scCollab;
// eksekusi memakai `{ ok: false, stage, message, report }`. Pesan hanya dari konstanta dan pesan klien (tanpa PAT).
import type { ClientResult } from './confluence';
import { prepareFolderLink, PUBLISH_MESSAGES } from './confluencePublish';
import type { PublishDeps } from './confluencePublish';
import type { JiraClient } from './jiraClient';
import {
  deleteScPageProperty,
  readScPageProperty,
  SC_PROP_DELETE,
  updateScPageProperty,
} from './scCollab';
import type { ScCollabFail, ScCollabInput, ScMeta } from './scCollab';
import { createDeleteRequest, decide, normalizeDeleteRequest, requestStatus } from '../utils/deleteApproval';
import type { DeletePerson, DeleteRequest } from '../utils/deleteApproval';

type NowLike = Date | number;

// ---------- Permintaan hapus (qav.delete) ----------

export type RequestProjectDeleteInput = {
  requester: DeletePerson;
  /** Semua anggota (Pembuat dan collaborator). Pengaju ditambahkan bila belum ada. */
  members: readonly DeletePerson[];
  projectTitle: string;
  now: NowLike;
  /** Id permintaan baru (dipakai bila belum ada permintaan aktif). */
  id: string;
};

export type RequestProjectDeleteResult =
  /** existing true: sudah ada permintaan aktif; dikembalikan apa adanya, tidak ditimpa. */
  { ok: true; request: DeleteRequest; existing: boolean } | ScCollabFail;

/**
 * Menulis permintaan baru ke `qav.delete`. Permintaan yang masih aktif (pending, atau semua setuju dan belum
 * dijalankan, keduanya belum kedaluwarsa) tidak ditimpa. Permintaan yang ditolak atau kedaluwarsa, atau properti
 * yang rusak, digantikan.
 */
export async function requestProjectDelete(
  input: ScCollabInput,
  req: RequestProjectDeleteInput,
  deps: PublishDeps,
): Promise<RequestProjectDeleteResult> {
  const r = await updateScPageProperty<{ request: DeleteRequest; existing: boolean }>(
    input,
    deps,
    SC_PROP_DELETE,
    (current) => {
      const existing = current ? normalizeDeleteRequest(current.value) : null;
      if (existing) {
        const status = requestStatus(existing, req.now);
        if (status === 'pending' || status === 'approved') {
          return { write: false, result: { request: existing, existing: true } };
        }
      }
      const request = createDeleteRequest(req.members, req.requester, req.projectTitle, req.now, req.id);
      return { write: true, value: request, result: { request, existing: false } };
    },
  );
  return r.ok ? { ok: true, ...r.result } : r;
}

export type ReadDeleteRequestResult = { ok: true; request: DeleteRequest | null } | ScCollabFail;

/** Membaca `qav.delete`. request null bila properti belum ada atau bentuknya tidak valid. */
export async function readDeleteRequest(input: ScCollabInput, deps: PublishDeps): Promise<ReadDeleteRequestResult> {
  const r = await readScPageProperty(input, deps, SC_PROP_DELETE);
  if (!r.ok) return r;
  return { ok: true, request: normalizeDeleteRequest(r.value) };
}

export type SubmitDecisionResult =
  /** request: keadaan terbaru (null bila tidak ada permintaan). changed false bila keputusan tidak mengubah apa pun. */
  { ok: true; request: DeleteRequest | null; changed: boolean } | ScCollabFail;

/** Mencatat keputusan Setujui atau Tolak (baca, `decide`, tulis; ulang saat konflik versi). */
export async function submitDecision(
  input: ScCollabInput,
  decision: { pn: string; decision: 'approved' | 'rejected'; now: NowLike },
  deps: PublishDeps,
): Promise<SubmitDecisionResult> {
  const r = await updateScPageProperty<{ request: DeleteRequest | null; changed: boolean }>(
    input,
    deps,
    SC_PROP_DELETE,
    (current) => {
      const before = current ? normalizeDeleteRequest(current.value) : null;
      if (!before) return { write: false, result: { request: null, changed: false } };
      const after = decide(before, decision.pn, decision.decision, decision.now);
      if (after === before) return { write: false, result: { request: before, changed: false } };
      return { write: true, value: after, result: { request: after, changed: true } };
    },
  );
  return r.ok ? { ok: true, ...r.result } : r;
}

/** Menghapus `qav.delete` (pengaju, setelah selesai, ditolak, atau kedaluwarsa). Sudah tidak ada dianggap berhasil. */
export async function cancelDeleteRequest(
  input: ScCollabInput,
  deps: PublishDeps,
): Promise<{ ok: true } | ScCollabFail> {
  return deleteScPageProperty(input, deps, SC_PROP_DELETE);
}

// ---------- Eksekusi penghapusan ----------

/** Bagian project yang dibutuhkan eksekusi. `Project` memenuhinya. */
export type DeletionProject = {
  confluenceFolderUrl: string | null;
  scPage?: { pageId: string } | null;
  /** tcId -> key Test. */
  jiraTestKeys?: Record<string, string>;
  jiraTestSetKey?: string;
};

export type ExecuteDeletionInput = {
  project: DeletionProject;
  /** `qav.meta` bila terbaca (menambah key Test dan Test Set yang tidak ada di HP pengaju). */
  meta?: ScMeta | null;
  /** Id semua TC project. Opsional; TC tanpa key dari daftar ini ikut dihitung di skippedTcWithoutKey. */
  tcIds?: readonly string[];
  /** true: tidak ada panggilan jaringan; hanya mengembalikan rencana (`plan`). */
  dryRun?: boolean;
};

export type DeletionProgress = {
  stage: 'tests' | 'testSet' | 'page';
  /** Jumlah item tahap ini yang sudah diproses (berhasil atau gagal). */
  done: number;
  total: number;
  key?: string;
};

export type DeletionDeps = {
  /** Klien Jira (createJiraClient(load, fetch)); hanya deleteIssue dipakai. */
  jira: Pick<JiraClient, 'deleteIssue'>;
  /** Klien dan autentikasi Confluence (makePublishDeps). Base dan auth dari `confluenceFolderUrl` project. */
  publish: PublishDeps;
  onProgress?: (p: DeletionProgress) => void;
};

export type DeletionPlan = {
  /** Key Test unik yang valid, berurutan: project.jiraTestKeys lalu meta.testKeys. */
  testKeys: string[];
  testSetKey: string | null;
  pageId: string | null;
  skippedTcWithoutKey: number;
};

export type DeletionReport = {
  tests: { key: string; status: 'deleted' | 'notFound' | 'failed' }[];
  /** 'none': tidak ada key Test Set. 'skipped': tidak dijalankan karena tahap sebelumnya gagal (atau dryRun). */
  testSet: 'deleted' | 'notFound' | 'skipped' | 'failed' | 'none';
  /** 'skipped': tidak dijalankan karena tahap sebelumnya gagal, tidak ada halaman SC, atau dryRun. */
  page: 'deleted' | 'notFound' | 'skipped' | 'failed';
  skippedTcWithoutKey: number;
  /** Test yang belum dicoba karena penghapusan berhenti lebih awal. */
  testsNotAttempted: number;
};

export type DeletionResult =
  | { ok: true; report: DeletionReport; plan: DeletionPlan; dryRun: boolean }
  | { ok: false; stage: 'tests' | 'testSet' | 'page'; message: string; report: DeletionReport; plan: DeletionPlan };

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

function cleanKey(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return ISSUE_KEY.test(t) ? t : null;
}

/** Fungsi murni: apa yang akan dihapus, dari data HP pengaju dan `qav.meta`. */
export function planProjectDeletion(input: ExecuteDeletionInput): DeletionPlan {
  const projectKeys = input.project.jiraTestKeys ?? {};
  const metaKeys = input.meta?.testKeys ?? {};
  const testKeys: string[] = [];
  const seen = new Set<string>();
  const add = (v: unknown): boolean => {
    const key = cleanKey(v);
    if (key === null) return false;
    if (!seen.has(key)) {
      seen.add(key);
      testKeys.push(key);
    }
    return true;
  };
  const ids = new Set<string>([...(input.tcIds ?? []), ...Object.keys(projectKeys), ...Object.keys(metaKeys)]);
  const hasKey = new Set<string>();
  for (const id of Object.keys(projectKeys)) if (add(projectKeys[id])) hasKey.add(id);
  for (const id of Object.keys(metaKeys)) if (add(metaKeys[id])) hasKey.add(id);
  let skippedTcWithoutKey = 0;
  for (const id of ids) if (!hasKey.has(id)) skippedTcWithoutKey++;
  const pageId = typeof input.project.scPage?.pageId === 'string' ? input.project.scPage.pageId.trim() : '';
  return {
    testKeys,
    testSetKey: cleanKey(input.project.jiraTestSetKey) ?? cleanKey(input.meta?.testSetKey),
    pageId: pageId === '' ? null : pageId,
    skippedTcWithoutKey,
  };
}

function isNotFound(r: Extract<ClientResult<null>, { ok: false }>): boolean {
  return r.error.kind === 'http' && r.error.status === 404;
}

type Step = { ok: true; notFound: boolean } | { ok: false; message: string };

/** Satu penghapusan Jira. 404 berarti sudah tidak ada (berhasil). Exception menjadi kegagalan. */
async function deleteJira(deps: DeletionDeps, key: string): Promise<Step> {
  try {
    const r = await deps.jira.deleteIssue(key);
    if (r.ok) return { ok: true, notFound: false };
    if (isNotFound(r)) return { ok: true, notFound: true };
    return { ok: false, message: `${key}: ${r.message}` };
  } catch {
    return { ok: false, message: `${key}: ${PUBLISH_MESSAGES.unexpected}` };
  }
}

function progress(deps: DeletionDeps, p: DeletionProgress): void {
  try {
    deps.onProgress?.(p);
  } catch {
    // Pelapor kemajuan tidak boleh menggagalkan penghapusan.
  }
}

/**
 * Menghapus semua Test, lalu Test Set, lalu halaman SC, dalam urutan itu. Berhenti pada kegagalan pertama dan
 * tidak menyentuh tahap berikutnya. Item yang sudah tidak ada (404) dianggap berhasil, jadi mengulang setelah
 * kegagalan sebagian aman. Test Set hanya dihapus bila semua Test beres; halaman hanya bila Test Set beres atau
 * tidak punya key. Test tanpa key dilewati (skippedTcWithoutKey). Tidak pernah throw.
 */
export async function executeProjectDeletion(input: ExecuteDeletionInput, deps: DeletionDeps): Promise<DeletionResult> {
  const plan = planProjectDeletion(input);
  const report: DeletionReport = {
    tests: [],
    testSet: plan.testSetKey === null ? 'none' : 'skipped',
    page: 'skipped',
    skippedTcWithoutKey: plan.skippedTcWithoutKey,
    testsNotAttempted: plan.testKeys.length,
  };
  if (input.dryRun) return { ok: true, report, plan, dryRun: true };
  const stop = (stage: 'tests' | 'testSet' | 'page', message: string): DeletionResult => ({
    ok: false,
    stage,
    message,
    report,
    plan,
  });

  let current: 'tests' | 'testSet' | 'page' = 'tests';
  try {
    // (a) dan (b): semua Test, berurutan.
    for (let i = 0; i < plan.testKeys.length; i++) {
      const key = plan.testKeys[i];
      const step = await deleteJira(deps, key);
      report.testsNotAttempted = plan.testKeys.length - i - 1;
      report.tests.push({ key, status: step.ok ? (step.notFound ? 'notFound' : 'deleted') : 'failed' });
      progress(deps, { stage: 'tests', done: i + 1, total: plan.testKeys.length, key });
      if (!step.ok) return stop('tests', step.message);
    }

    // (c) Test Set, hanya bila semua Test beres.
    if (plan.testSetKey !== null) {
      current = 'testSet';
      const step = await deleteJira(deps, plan.testSetKey);
      report.testSet = step.ok ? (step.notFound ? 'notFound' : 'deleted') : 'failed';
      progress(deps, { stage: 'testSet', done: 1, total: 1, key: plan.testSetKey });
      if (!step.ok) return stop('testSet', step.message);
    }

    // (d) halaman SC, hanya bila Test Set beres atau tidak punya key.
    if (plan.pageId === null) return { ok: true, report, plan, dryRun: false };
    current = 'page';
    const prep = await prepareFolderLink(input.project.confluenceFolderUrl, deps.publish);
    if (!prep.ok) {
      report.page = 'failed';
      return stop('page', prep.message);
    }
    const del = await deps.publish.client.deletePage(prep.base, prep.auth, plan.pageId);
    progress(deps, { stage: 'page', done: 1, total: 1 });
    if (!del.ok) {
      report.page = 'failed';
      return stop('page', del.message);
    }
    report.page = 'deleted'; // 404 dipetakan klien menjadi sukses.
    return { ok: true, report, plan, dryRun: false };
  } catch {
    // Pengaman terakhir: exception tak terduga dari klien yang disuntikkan.
    if (current === 'page') report.page = 'failed';
    return stop(current, PUBLISH_MESSAGES.unexpected);
  }
}
