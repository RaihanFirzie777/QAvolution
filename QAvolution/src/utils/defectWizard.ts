// Phase 10 Part 3 (revisi): aturan murni Defect_Wizard (Info, Review, Kirim).
// Requirement 3.3, 3.8, 4.6, 4.7, 11.2, 11.3. Tanpa React, tanpa jaringan, tidak mengubah masukan.

import { DEFECT_ISSUE_TYPE_NAME } from '../constants/defectJira';
import { nextDefectId, type DefectDraft } from './defectDraft';
import type { DefectGroupSource } from './defectGroup';
import { isValidPn } from './defectGroup';
import type { ImportedDefect } from './defectImport';
import { parseJiraIssueKey } from './jiraIssueLink';

export type WizardStep = 'info' | 'review' | 'send';
export type WizardBackResult = 'stay' | 'close' | 'review';

export const DEFECT_TITLE_MAX = 120;

export type InfoInput = {
  title: string;
  sitInput: string;
  source: DefectGroupSource;
  /** Berkas CSV sudah dipilih atau link spreadsheet sudah diisi. Diabaikan untuk Manual. */
  sourceReady: boolean;
};

/** "Lanjut" aktif bila judul terisi (maks 120), link SIT terurai, dan sumber CSV/link sudah siap (Req 3.8). */
export function canContinueInfo(input: InfoInput): boolean {
  const title = input.title.trim();
  if (title === '' || title.length > DEFECT_TITLE_MAX) return false;
  if (parseJiraIssueKey(input.sitInput) === null) return false;
  if (input.source !== 'manual' && !input.sourceReady) return false;
  return true;
}

/** Urutan langkah di header wizard. */
export const WIZARD_STEPS: readonly WizardStep[] = ['info', 'review', 'send'];

export type WizardStepState = 'done' | 'active' | 'todo';

/** Tanda satu langkah di header relatif terhadap langkah aktif: sebelum = done, sama = active, sesudah = todo. */
export function wizardStepState(step: WizardStep, current: WizardStep): WizardStepState {
  const a = WIZARD_STEPS.indexOf(step);
  const b = WIZARD_STEPS.indexOf(current);
  return a < b ? 'done' : a === b ? 'active' : 'todo';
}

/** Back: sibuk tetap di tempat; Kirim ke Review; Review dan Info menutup wizard (Req 11.2, 11.3). */
export function wizardBack(step: WizardStep, busy: boolean): WizardBackResult {
  if (busy) return 'stay';
  return step === 'send' ? 'review' : 'close';
}

export type SitIssueLookup =
  | { ok: true; value: { key: string; summary: string; issueTypeName?: string } }
  | { ok: false; error: { kind: string; status?: number } };

export type SitLookupErrorKey =
  | 'defect.sit.invalid'
  | 'defect.sit.notFound'
  | 'defect.error.pat'
  | 'defect.error.network'
  | 'defect.error.parent'
  | 'defect.error.generic';

export type SitLookupDecision = { ok: true; key: string; title: string } | { ok: false; errorKey: SitLookupErrorKey };

/** Tipe issue sub-task (mis. "Sub-task" atau tipe tiket defect) tidak boleh jadi Task SIT. */
export function isSubTaskType(name: string | undefined, defectTypeName: string): boolean {
  const n = (name ?? '').trim().toLowerCase();
  if (n === '') return false; // info tipe tidak tersedia: lewati
  return /sub[-\s]?task/.test(n) || n === defectTypeName.trim().toLowerCase();
}

/** Memetakan hasil getIssue Task SIT ke keputusan lanjut atau kunci pesan galat (Req 3.3). */
export function decideSitLookup(
  result: SitIssueLookup,
  requestedKey: string,
  defectTypeName: string = DEFECT_ISSUE_TYPE_NAME,
): SitLookupDecision {
  if (!result.ok) {
    const { kind, status } = result.error;
    if (kind === 'network') return { ok: false, errorKey: 'defect.error.network' };
    if (kind === 'http' && (status === 401 || status === 403)) return { ok: false, errorKey: 'defect.error.pat' };
    if (kind === 'http' && (status === 404 || status === 400)) return { ok: false, errorKey: 'defect.sit.notFound' };
    return { ok: false, errorKey: 'defect.error.generic' };
  }
  if (isSubTaskType(result.value.issueTypeName, defectTypeName)) return { ok: false, errorKey: 'defect.error.parent' };
  return { ok: true, key: result.value.key || requestedKey, title: result.value.summary };
}

export type ImportToDefectsResult = {
  defects: DefectDraft[];
  /** Jumlah baris yang dibuang karena Defect ID-nya sudah muncul sebelumnya */
  duplicates: number;
  /** Defect ID yang dibuang (sesuai teks di berkas, di-trim), urutan kemunculan */
  duplicateIds: string[];
};

/**
 * Mengubah hasil impor menjadi Defect_Draft (Req 4.6, 4.7).
 * - Defect ID dari berkas dipertahankan (di-trim). Kemunculan kedua dst (tanpa peka huruf besar) dibuang dan dihitung.
 * - Defect ID kosong diisi DF-NN berurutan setelah Defect ID terbesar di daftar.
 * - assigneePn diisi hanya bila isValidPn; selain itu '' dan assigneeNote = nilai trim (bila tidak kosong).
 * `now` (ISO) menjadi createdAt, bawaan tengah malam UTC `today`.
 */
export function importToDefects(
  imported: ReadonlyArray<ImportedDefect>,
  today: string,
  now?: string,
): ImportToDefectsResult {
  const seen = new Set<string>();
  const kept: Array<{ item: ImportedDefect; id: string }> = [];
  const duplicateIds: string[] = [];
  for (const item of imported) {
    const id = item.defectId.trim();
    if (id !== '') {
      const norm = id.toUpperCase();
      if (seen.has(norm)) {
        duplicateIds.push(id);
        continue;
      }
      seen.add(norm);
    }
    kept.push({ item, id });
  }

  const ids: string[] = kept.map((k) => k.id).filter((id) => id !== '');
  const createdAt = now ?? `${today}T00:00:00.000Z`;
  const defects = kept.map(({ item, id }) => {
    let defectId = id;
    if (defectId === '') {
      defectId = nextDefectId(ids);
      ids.push(defectId);
    }
    const assignee = item.assigneePn.trim();
    const pnOk = isValidPn(assignee);
    const draft: DefectDraft = {
      defectId,
      detectedDate: item.detectedDate,
      closedDate: item.closedDate,
      description: item.description,
      assigneePn: pnOk ? assignee : '',
      severity: item.severity,
      screenshotUri: null,
      jiraKey: null,
      jiraStatus: null,
      createdAt,
    };
    if (!pnOk && assignee !== '') draft.assigneeNote = assignee;
    const url = (item.screenshotUrl ?? '').trim();
    if (url !== '') draft.screenshotUrl = url;
    return draft;
  });
  return { defects, duplicates: duplicateIds.length, duplicateIds };
}
