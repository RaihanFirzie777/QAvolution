// src/store/scenarioUpload.ts
// Phase 8 (Requirement 13): logika murni untuk tombol "Selesai & Upload".
// Tanpa React, tanpa jaringan, tanpa menulis ke store.
import type { RunTestCaseResult, ScenarioTestCase } from '../types/scenario';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';

export const UPLOAD_MESSAGES = {
  folderRequired: 'Masukkan link folder Confluence terlebih dahulu.',
} as const;

export type PrepareUploadResult =
  | { ok: true; folderUrl: string }
  | { ok: false; message: string };

/**
 * Memeriksa Folder_Link sebelum run disimpan (Requirement 13.4 sampai 13.6).
 * Status dan evidence tidak diperiksa (Requirement 13.9).
 */
export function prepareUpload(folderInput: string): PrepareUploadResult {
  const folderUrl = typeof folderInput === 'string' ? folderInput.trim() : '';
  if (folderUrl === '') return { ok: false, message: UPLOAD_MESSAGES.folderRequired };

  const parsed = parseConfluenceFolderUrl(folderUrl);
  if (!parsed.ok) return { ok: false, message: parsed.message };

  return { ok: true, folderUrl };
}

/**
 * Satu entri per test case, urut `order`. Test case yang belum punya draft
 * menjadi `result: null` (Not run) dengan evidence kosong. Status dan evidence
 * hanya berasal dari draft; data impor tidak ikut masuk (Requirement 9.3).
 */
export function buildRunResults(
  testCases: readonly ScenarioTestCase[],
  draft: Readonly<Record<string, RunTestCaseResult>>,
): RunTestCaseResult[] {
  return [...testCases]
    .sort((a, b) => a.order - b.order)
    .map((testCase) => {
      const entry: RunTestCaseResult | undefined = draft[testCase.id];
      return {
        scenarioTestCaseId: testCase.id,
        result: entry?.result ?? null,
        evidence: entry ? [...entry.evidence] : [],
      };
    });
}
