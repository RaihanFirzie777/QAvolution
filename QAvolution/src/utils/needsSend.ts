// src/utils/needsSend.ts
// Phase 11 task 15.1 (Requirement 9.2, 9.3, 9.4, 9.5): keputusan murni apakah satu TC perlu dikirim ke halaman
// SC, dan pembantu untuk melaporkan pengiriman yang hanya mengubah status. Tanpa React dan tanpa jaringan.

import type { RunResult } from '../types/scenario';

export type NeedsSendInput = {
  /** Status TC di aplikasi. null = NOT RUN. */
  result: RunResult | null;
  /** Evidence TC di aplikasi (hanya id yang dibaca). */
  evidence: ReadonlyArray<{ id: string }>;
  /** Id evidence yang sudah terkirim (project.sentEvidenceIds). */
  sentIds: ReadonlySet<string>;
  /**
   * Status terakhir yang tersinkron atau terkirim ke halaman (lihat lastSentResultOf). null atau undefined
   * berarti belum pernah ada status di halaman (NOT RUN).
   */
  lastSentResult: RunResult | null | undefined;
  /** true untuk project Completed: tidak ada yang perlu dikirim. */
  completed?: boolean;
};

/**
 * Tombol kirim satu TC aktif bila ada evidence yang belum terkirim, ATAU status TC (bukan NOT RUN) berbeda dari
 * status terakhir yang tersinkron atau terkirim. NOT RUN tidak pernah memicu kirim karena tidak menimpa hasil
 * di halaman (Requirement 9.5). Project Completed tidak mengirim apa pun.
 */
export function needsSend(input: NeedsSendInput): boolean {
  if (input.completed === true) return false;
  if (input.evidence.some((e) => !input.sentIds.has(e.id))) return true;
  const result = input.result ?? null;
  return result !== null && result !== (input.lastSentResult ?? null);
}

/** Bagian project yang dibaca lastSentResultOf. */
export type LastSentProject = {
  scShared?: boolean;
  scSync?: { baseResults?: Readonly<Record<string, RunResult | null>> };
  sentResults?: Readonly<Record<string, RunResult | null>>;
};

/**
 * Status terakhir yang tersinkron atau terkirim untuk satu TC. Project tertaut (`scShared`): Base_Hasil
 * (scSync.baseResults). Project lain: sentResults. TC yang tidak tercatat dianggap null (belum ada status).
 */
export function lastSentResultOf(project: LastSentProject | null | undefined, tcId: string): RunResult | null {
  if (!project) return null;
  const source = project.scShared === true ? project.scSync?.baseResults : project.sentResults;
  if (!source || !Object.prototype.hasOwnProperty.call(source, tcId)) return null;
  return source[tcId] ?? null;
}

/** Masukan sendAllTargets. */
export type SendAllTargetsInput = {
  /** Daftar TC menurut urutan tampil; nomor TC adalah posisi + 1. */
  testCases: ReadonlyArray<{ id: string }>;
  /** Status TC di aplikasi (null atau undefined = NOT RUN). */
  resultOf: (tcId: string) => RunResult | null | undefined;
  /** Evidence TC di aplikasi (hanya id yang dibaca). */
  evidenceOf: (tcId: string) => ReadonlyArray<{ id: string }>;
  /** Id evidence yang sudah terkirim (project.sentEvidenceIds). */
  sentIds: ReadonlySet<string>;
  /** Project yang dikirim; dipakai untuk lastSentResultOf dan status Completed. */
  project: (LastSentProject & { status?: string }) | null | undefined;
  /** TC yang tidak boleh dikirim (missingTcIds dan mismatchedTcIds project tertaut). */
  excludedIds?: ReadonlySet<string>;
};

/**
 * Nomor TC (mulai 1, menurut urutan `testCases`, tanpa duplikat) yang dikirim oleh "Update and Send All":
 * hanya TC yang `needsSend` dan tidak dikecualikan (Requirement 9.4, 9.6). Daftar kosong berarti tidak ada
 * perubahan untuk dikirim. Project Completed selalu menghasilkan daftar kosong.
 */
export function sendAllTargets(input: SendAllTargetsInput): number[] {
  const completed = input.project?.status === 'Completed';
  const nos: number[] = [];
  const seen = new Set<string>();
  input.testCases.forEach((tc, i) => {
    if (seen.has(tc.id)) return;
    seen.add(tc.id);
    if (input.excludedIds?.has(tc.id)) return;
    const send = needsSend({
      result: input.resultOf(tc.id) ?? null,
      evidence: input.evidenceOf(tc.id),
      sentIds: input.sentIds,
      lastSentResult: lastSentResultOf(input.project, tc.id),
      completed,
    });
    if (send) nos.push(i + 1);
  });
  return nos;
}

/** Ringkas hasil kirim yang dibaca dari layanan (TcSendItem). */
type SendItemLike = { testCaseNo: number; status: string };

/**
 * TC tanpa evidence baru tetapi punya status dilaporkan layanan sebagai `no_evidence`, padahal kolom Result-nya
 * ditulis (Requirement 9.3). Fungsi ini mengembalikan nomor TC itu, dan salinan daftar dengan status 'sent'
 * supaya tidak dianggap galat di UI dan ringkasan "Update and Send All". `resultOf` membaca status TC menurut nomor.
 * Masukan tidak diubah.
 */
export function splitStatusOnlyItems<T extends SendItemLike>(
  items: readonly T[],
  resultOf: (testCaseNo: number) => RunResult | null | undefined,
): { items: T[]; statusOnlyNos: Set<number> } {
  const statusOnlyNos = new Set<number>();
  const mapped = items.map((item) => {
    if (item.status !== 'no_evidence' || (resultOf(item.testCaseNo) ?? null) === null) return item;
    statusOnlyNos.add(item.testCaseNo);
    return { ...item, status: 'sent' } as T;
  });
  return { items: mapped, statusOnlyNos };
}
