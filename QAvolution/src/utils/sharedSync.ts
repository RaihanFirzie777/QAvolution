// Phase 11 Requirement 2.2, 2.3, 3.1, 3.5, 4.2, 4.3, 4.4: logika sinkronisasi project bersama.
// Semua fungsi murni: tanpa React, tanpa jaringan, tidak mengubah masukan, tidak pernah throw.
// Hasil lokal null berarti NOT RUN.

import type { ParsedScTc } from './confluenceTcParse';
import type { ProjectStatus, RunResult, ScenarioTestCase } from '../types/scenario';

// ---------------------------------------------------------------------------------------------
// Tipe
// ---------------------------------------------------------------------------------------------

export type ResultAction = 'none' | 'apply' | 'keep' | 'conflict';

export type MergeDecision = {
  action: ResultAction;
  /** none: hasil lokal (sama dengan halaman). apply: hasil halaman. keep dan conflict: hasil lokal. */
  value: RunResult | null;
};

export type FieldKey = 'functionName' | 'name' | 'testData' | 'steps' | 'expectedResult';

export type ContentFields = Pick<ScenarioTestCase, FieldKey>;
export type ContentPatch = Partial<ContentFields>;

export type ContentDiff = {
  /** Field yang berbeda. Kosong bila sama atau dilewati. */
  changed: FieldKey[];
  /** Hanya field yang berbeda, bernilai dari halaman (sudah dinormalisasi). */
  patch: ContentPatch;
  /** true bila TC di halaman tidak lengkap sehingga tidak dibandingkan (Requirement 4.5). */
  skipped: boolean;
};

export type MatchedBy = 'number' | 'name';

export type MatchedPair = {
  local: ScenarioTestCase;
  remote: ParsedScTc;
  /** true bila nomor sama tetapi nama Scenario berbeda. Pasangan ini tidak diterapkan otomatis. */
  nameDiffers: boolean;
  matchedBy: MatchedBy;
};

export type Mismatch =
  | { type: 'nameDiffers'; tcId: string; localName: string; remoteName: string; remotePosition: number }
  | { type: 'localOnly'; tcId: string }
  | { type: 'remoteOnly'; position: number; testCaseNo: number | null; name: string };

export type MatchResult = {
  pairs: MatchedPair[];
  /** TC lokal yang tidak ada di halaman ("Tidak ada di halaman", tidak dikirim). */
  localOnly: ScenarioTestCase[];
  /** TC halaman yang tidak ada di aplikasi (informasi saja, tidak ditambahkan). */
  remoteOnly: ParsedScTc[];
  mismatches: Mismatch[];
};

export type ResultPlanItem = { tcId: string; action: ResultAction; value: RunResult | null };
export type ContentPatchItem = { tcId: string; patch: ContentPatch };
export type ContentDiffItem = { tcId: string; changed: FieldKey[] };

export type SyncPlanInput = {
  localTcs: ScenarioTestCase[];
  /** tcId -> hasil lokal. Kunci tidak ada dianggap NOT RUN (null). */
  localResults: Record<string, RunResult | null>;
  /** tcId -> Base_Hasil (hasil terakhir yang diketahui sama dengan halaman). Kunci tidak ada dianggap null. */
  baseResults: Record<string, RunResult | null>;
  remote: ParsedScTc[];
  status: ProjectStatus;
};

export type SyncPlan = {
  /** Satu entri per pasangan yang diterapkan, termasuk action 'none' (Base_Hasil boleh disamakan). */
  resultActions: ResultPlanItem[];
  /** Hanya untuk project Approved, hanya berisi TC yang berbeda dan lengkap. */
  contentPatches: ContentPatchItem[];
  /** Hanya untuk project Draft: penanda perbedaan isi, tidak mengubah apa pun. */
  contentDiffs: ContentDiffItem[];
  /** tcId yang bentrok hasilnya. */
  conflicts: string[];
  /** tcId yang dilewati karena TC di halaman tidak lengkap (Requirement 4.5). */
  skippedTcIds: string[];
  mismatches: Mismatch[];
};

// ---------------------------------------------------------------------------------------------
// Pembantu
// ---------------------------------------------------------------------------------------------

const FIELD_KEYS: readonly FieldKey[] = ['functionName', 'name', 'testData', 'steps', 'expectedResult'];

/** Newline seragam, spasi tepi tiap baris dan tepi teks dipangkas. Bukan string menjadi "". */
function normText(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .trim();
}

function normSteps(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map(normText).filter((s) => s !== '');
}

/** Untuk mencocokkan nama Scenario: abaikan beda huruf besar/kecil dan spasi berulang. */
function normName(v: unknown): string {
  return normText(v).replace(/\s+/g, ' ').toLowerCase();
}

function sameSteps(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((s, i) => s === b[i]);
}

function asResult(v: unknown): RunResult | null {
  return v === 'Pass' || v === 'Fail' || v === 'Blocked' ? v : null;
}

function lookup(rec: Record<string, RunResult | null> | undefined, id: string): RunResult | null {
  if (rec === null || typeof rec !== 'object' || !Object.prototype.hasOwnProperty.call(rec, id)) return null;
  return asResult(rec[id]);
}

function emptyPlan(): SyncPlan {
  return { resultActions: [], contentPatches: [], contentDiffs: [], conflicts: [], skippedTcIds: [], mismatches: [] };
}

// ---------------------------------------------------------------------------------------------
// 1. Penggabungan tiga arah hasil (Requirement 3.1)
// ---------------------------------------------------------------------------------------------

/**
 * Penggabungan_Tiga_Arah untuk satu TC. local = hasil di aplikasi, base = hasil terakhir yang sudah
 * diketahui sama dengan halaman, remote = hasil di halaman. null berarti NOT RUN.
 */
export function mergeResult(
  local: RunResult | null,
  base: RunResult | null,
  remote: RunResult | null,
): MergeDecision {
  if (local === remote) return { action: 'none', value: local };
  if (local === base) return { action: 'apply', value: remote }; // remote != local == base
  if (remote === base) return { action: 'keep', value: local }; // local != base == remote
  return { action: 'conflict', value: local };
}

// ---------------------------------------------------------------------------------------------
// 2. Perbedaan isi TC (Requirement 4.2, 4.3, 4.5)
// ---------------------------------------------------------------------------------------------

/**
 * Membandingkan isi TC lokal dengan TC halaman setelah normalisasi. Bila TC halaman tidak lengkap
 * (complete false, atau Function, Scenario, Steps, Expected Result kosong), tidak ada yang dibandingkan
 * dan nilai kosong dari halaman tidak pernah masuk patch.
 */
export function diffContent(
  local: Pick<ScenarioTestCase, FieldKey>,
  remote: ParsedScTc,
): ContentDiff {
  const skip: ContentDiff = { changed: [], patch: {}, skipped: true };
  try {
    if (!remote || remote.complete !== true) return skip;
    const r = {
      functionName: normText(remote.functionName),
      name: normText(remote.name),
      testData: normText(remote.testData),
      steps: normSteps(remote.steps),
      expectedResult: normText(remote.expectedResult),
    };
    if (r.functionName === '' || r.name === '' || r.expectedResult === '' || r.steps.length === 0) return skip;

    const l = {
      functionName: normText(local?.functionName),
      name: normText(local?.name),
      testData: normText(local?.testData),
      steps: normSteps(local?.steps),
      expectedResult: normText(local?.expectedResult),
    };

    const changed: FieldKey[] = [];
    const patch: ContentPatch = {};
    for (const key of FIELD_KEYS) {
      if (key === 'steps') {
        if (!sameSteps(l.steps, r.steps)) {
          changed.push('steps');
          patch.steps = [...r.steps];
        }
      } else if (l[key] !== r[key]) {
        changed.push(key);
        patch[key] = r[key];
      }
    }
    return { changed, patch, skipped: false };
  } catch {
    return skip;
  }
}

// ---------------------------------------------------------------------------------------------
// 3. Pencocokan TC lokal dengan halaman (Requirement 2.2, 2.3, 4.4)
// ---------------------------------------------------------------------------------------------

/**
 * Mencocokkan nomor dulu (nomor lokal = order, nomor halaman = testCaseNo ?? position), lalu nama
 * Scenario ternormalisasi untuk TC lokal yang nomornya tidak ada di halaman. Tiap TC lokal dan tiap
 * TC halaman dipakai paling banyak sekali. `pairs` berurutan sesuai masukan lokal.
 */
export function matchTestCases(local: ScenarioTestCase[], remote: ParsedScTc[]): MatchResult {
  const locals = Array.isArray(local) ? local : [];
  const remotes = Array.isArray(remote) ? remote : [];

  const remoteUsed = new Array<boolean>(remotes.length).fill(false);
  const localPair = new Array<MatchedPair | null>(locals.length).fill(null);

  // Nomor halaman -> indeks pertama (urutan halaman). Duplikat nomor di halaman tidak dipakai dua kali.
  const byNo = new Map<number, number>();
  remotes.forEach((r, i) => {
    const no = r.testCaseNo ?? r.position;
    if (!byNo.has(no)) byNo.set(no, i);
  });

  // Tahap 1: nomor.
  locals.forEach((l, li) => {
    const ri = byNo.get(l.order);
    if (ri === undefined || remoteUsed[ri]) return;
    remoteUsed[ri] = true;
    const r = remotes[ri];
    localPair[li] = { local: l, remote: r, nameDiffers: normName(l.name) !== normName(r.name), matchedBy: 'number' };
  });

  // Tahap 2: nama Scenario, untuk TC lokal yang belum berpasangan dan halaman yang belum terpakai.
  locals.forEach((l, li) => {
    if (localPair[li] !== null) return;
    const name = normName(l.name);
    if (name === '') return;
    const ri = remotes.findIndex((r, i) => !remoteUsed[i] && normName(r.name) === name);
    if (ri < 0) return;
    remoteUsed[ri] = true;
    localPair[li] = { local: l, remote: remotes[ri], nameDiffers: false, matchedBy: 'name' };
  });

  const pairs: MatchedPair[] = [];
  const localOnly: ScenarioTestCase[] = [];
  const mismatches: Mismatch[] = [];
  locals.forEach((l, li) => {
    const p = localPair[li];
    if (p === null) {
      localOnly.push(l);
      mismatches.push({ type: 'localOnly', tcId: l.id });
      return;
    }
    pairs.push(p);
    if (p.nameDiffers) {
      mismatches.push({
        type: 'nameDiffers',
        tcId: l.id,
        localName: l.name,
        remoteName: p.remote.name,
        remotePosition: p.remote.position,
      });
    }
  });

  const remoteOnly = remotes.filter((_, i) => !remoteUsed[i]);
  for (const r of remoteOnly) {
    mismatches.push({ type: 'remoteOnly', position: r.position, testCaseNo: r.testCaseNo, name: r.name });
  }

  return { pairs, localOnly, remoteOnly, mismatches };
}

// ---------------------------------------------------------------------------------------------
// 4. Rencana sinkronisasi (Requirement 2.2, 3.4, 4.2, 4.3)
// ---------------------------------------------------------------------------------------------

/**
 * Menyusun rencana dari pencocokan, penggabungan hasil, dan perbedaan isi.
 * - Completed: rencana kosong (tidak disinkronkan).
 * - Approved: contentPatches diisi (diterapkan otomatis), contentDiffs kosong.
 * - Draft: hanya contentDiffs (informasi), contentPatches kosong.
 * Pasangan nameDiffers tidak diterapkan (hasil maupun isi), hanya muncul di mismatches.
 */
export function planSync(input: SyncPlanInput): SyncPlan {
  try {
    if (!input || input.status === 'Completed') return emptyPlan();
    const { pairs, mismatches } = matchTestCases(input.localTcs, input.remote);
    const plan = emptyPlan();
    plan.mismatches = mismatches;

    for (const pair of pairs) {
      if (pair.nameDiffers) continue;
      const tcId = pair.local.id;

      const decision = mergeResult(
        lookup(input.localResults, tcId),
        lookup(input.baseResults, tcId),
        asResult(pair.remote.result),
      );
      plan.resultActions.push({ tcId, action: decision.action, value: decision.value });
      if (decision.action === 'conflict') plan.conflicts.push(tcId);

      const diff = diffContent(pair.local, pair.remote);
      if (diff.skipped) {
        plan.skippedTcIds.push(tcId);
      } else if (diff.changed.length > 0) {
        if (input.status === 'Approved') plan.contentPatches.push({ tcId, patch: diff.patch });
        else plan.contentDiffs.push({ tcId, changed: diff.changed });
      }
    }
    return plan;
  } catch {
    return emptyPlan();
  }
}
