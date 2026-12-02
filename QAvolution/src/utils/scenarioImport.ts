// Phase 8: deteksi format berkas dan pengenalan header template Scenario.
// Murni: tanpa React, tanpa modul native, dan tanpa request jaringan.

import type { ScenarioType } from '../types/scenario';
import { parseCsv, type CsvParseResult } from './csvParser';

/** Nama kolom template. Dipakai sebagai kunci pemetaan dan sebagai teks pesan. */
export const TEMPLATE_FIELDS = {
  id: 'Test Scenario ID',
  functionName: 'Function',
  desc: 'Test Scenario Desc',
  expected: 'Expected Result',
  steps: 'Test Steps',
  testData: 'Test Data',
  jenis: 'Jenis Scenario',
} as const;

/** Enam Header_Wajib. Jenis Scenario tidak termasuk karena opsional. */
export const REQUIRED_HEADERS: readonly string[] = [
  TEMPLATE_FIELDS.id,
  TEMPLATE_FIELDS.functionName,
  TEMPLATE_FIELDS.desc,
  TEMPLATE_FIELDS.expected,
  TEMPLATE_FIELDS.steps,
  TEMPLATE_FIELDS.testData,
];

/** Pesan Indonesia untuk pemeriksaan format dan header. */
export const IMPORT_MESSAGES = {
  headerMismatch: 'Header file tidak sesuai template Scenario',
  emptyImport: 'Tidak ada test case yang dapat diimpor',
  xlsxUnsupported: 'Format XLSX belum didukung. Ekspor sheet sebagai CSV.',
} as const;

export type FormatCheck = { kind: 'csv' } | { kind: 'xlsx' } | { kind: 'not_csv' };

const CSV_EXTENSION = '.csv';
const XLSX_EXTENSION = '.xlsx';
const EXCEL_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);
const CSV_MIME_TYPES: ReadonlySet<string> = new Set([
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
]);

/**
 * Menentukan format berkas dari nama lalu MIME.
 * Ekstensi `.csv` diutamakan, karena Android kadang melabeli CSV dengan MIME Excel.
 * XLSX dikenali dari ekstensi `.xlsx` atau MIME spreadsheet Excel. Selain itu `not_csv`.
 */
export function detectFormat(file: { name: string | null; mimeType: string | null }): FormatCheck {
  const name = (file.name ?? '').trim().toLowerCase();
  const mime = (file.mimeType ?? '').split(';')[0].trim().toLowerCase();

  if (name.endsWith(CSV_EXTENSION)) return { kind: 'csv' };
  if (name.endsWith(XLSX_EXTENSION) || EXCEL_MIME_TYPES.has(mime)) return { kind: 'xlsx' };
  if (CSV_MIME_TYPES.has(mime)) return { kind: 'csv' };
  return { kind: 'not_csv' };
}

/** Posisi kolom (indeks 0-based) untuk setiap field. `null` bila kolom tidak ada. */
export type HeaderIndex = Record<
  'id' | 'functionName' | 'desc' | 'expected' | 'steps' | 'testData' | 'jenis',
  number | null
>;

const normalizeHeader = (value: string): string => value.trim().toLowerCase();

/**
 * Mencocokkan nama header setelah trim dan huruf kecil, tanpa bergantung urutan kolom.
 * Bila ada kolom dengan nama sama, kemunculan pertama yang dipakai.
 * Mengembalikan daftar Header_Wajib yang hilang dengan nama persis dari template.
 */
export function checkTemplateHeader(
  header: string[],
): { ok: true; index: HeaderIndex } | { ok: false; missing: string[] } {
  const normalized = header.map(normalizeHeader);
  const find = (name: string): number | null => {
    const at = normalized.indexOf(normalizeHeader(name));
    return at === -1 ? null : at;
  };

  const missing = REQUIRED_HEADERS.filter((name) => find(name) === null);
  if (missing.length > 0) return { ok: false, missing: [...missing] };

  const index: HeaderIndex = {
    id: find(TEMPLATE_FIELDS.id),
    functionName: find(TEMPLATE_FIELDS.functionName),
    desc: find(TEMPLATE_FIELDS.desc),
    expected: find(TEMPLATE_FIELDS.expected),
    steps: find(TEMPLATE_FIELDS.steps),
    testData: find(TEMPLATE_FIELDS.testData),
    jenis: find(TEMPLATE_FIELDS.jenis),
  };
  return { ok: true, index };
}

/** Draft test case siap untuk diimpor ke store. */
export type ImportedCaseDraft = {
  functionName: string;
  name: string;
  testData: string;
  steps: string[];
  expectedResult: string;
  sourceId?: string;
  scenarioType?: ScenarioType;
};

/** Ringkasan hasil impor. */
export type ImportSummary = {
  imported: number;
  skipped: number;
  rejected: number;
};

/**
 * Memetakan baris CSV ke draft test case dengan dedup.
 *
 * Per baris data:
 * 1. Sel yang tidak ada dianggap kosong. Kolom ekstra diabaikan.
 * 2. functionName dan desc di-trim. Bila salah satunya kosong, baris masuk skipped.
 * 3. ID di-trim. Bila ID tidak kosong dan sudah ada di baris impor sebelumnya (seen)
 *    atau di existingSourceIds, baris masuk rejected. Bila tidak, ID dicatat.
 * 4. testData dan expectedResult di-trim di ujung. Baris di dalamnya tetap.
 * 5. steps dipecah per baris, awalan dengan nomor dihapus, baris kosong dibuang.
 * 6. scenarioType di-trim. Bila `Normal`, `Variasi`, atau `Abnormal`, field ditulis.
 *    Selain itu field dihilangkan.
 * 7. sourceId ditulis hanya bila ID tidak kosong dan lolos dedup.
 */
export function mapScenarioRows(
  dataRows: string[][],
  index: HeaderIndex,
  existingSourceIds: ReadonlySet<string>,
): { drafts: ImportedCaseDraft[]; summary: ImportSummary } {
  const drafts: ImportedCaseDraft[] = [];
  let imported = 0;
  let skipped = 0;
  let rejected = 0;
  const seen = new Set<string>();

  for (const row of dataRows) {
    // 1. Ambil sel, asumsikan kosong bila tidak ada.
    const getCell = (colIndex: number | null): string => (colIndex !== null && colIndex < row.length ? row[colIndex] : '');

    // 2. Ambil dan trim functionName dan desc.
    const functionName = getCell(index.functionName).trim();
    const desc = getCell(index.desc).trim();

    if (!functionName || !desc) {
      skipped += 1;
      continue;
    }

    // 3. Ambil dan trim ID. Periksa dedup.
    const id = getCell(index.id).trim();
    if (id) {
      if (seen.has(id) || existingSourceIds.has(id)) {
        rejected += 1;
        continue;
      }
      seen.add(id);
    }

    // 4. Ambil testData dan expectedResult, trim ujung.
    const testData = getCell(index.testData).trim();
    const expectedResult = getCell(index.expected).trim();

    // 5. Pecah steps per baris, hapus awalan nomor, buang kosong.
    const stepsText = getCell(index.steps);
    const steps = stepsText
      .split(/\r\n|\n|\r/)
      .map((line) => line.replace(/^\s*\d+\.\s*/, ''))
      .filter((line) => line.length > 0);

    // 6. Periksa scenarioType, trim.
    let scenarioType: ScenarioType | undefined;
    if (index.jenis !== null) {
      const jenisText = getCell(index.jenis).trim();
      if (jenisText === 'Normal' || jenisText === 'Variasi' || jenisText === 'Abnormal') {
        scenarioType = jenisText;
      }
    }

    // 7. Buat draft.
    const draft: ImportedCaseDraft = {
      functionName,
      name: desc,
      testData,
      steps,
      expectedResult,
    };

    if (id) draft.sourceId = id;
    if (scenarioType) draft.scenarioType = scenarioType;

    drafts.push(draft);
    imported += 1;
  }

  return {
    drafts,
    summary: { imported, skipped, rejected },
  };
}

/** Hasil akhir pipeline impor. */
export type ImportOutcome =
  | { ok: true; drafts: ImportedCaseDraft[]; summary: ImportSummary }
  | { ok: false; reason: 'unreadable' | 'header'; message: string; missing?: string[] }
  | { ok: false; reason: 'empty'; message: string; summary: ImportSummary };

/**
 * Pipeline murni: parseCsv -> checkTemplateHeader -> mapScenarioRows.
 *
 * Mengembalikan unreadable, header, atau empty dengan pesan Indonesia.
 */
export function importCsvText(
  text: string,
  existingSourceIds: ReadonlySet<string>,
): ImportOutcome {
  // Baca CSV
  const parseResult: CsvParseResult = parseCsv(text);
  if (!parseResult.ok) {
    return {
      ok: false,
      reason: 'unreadable',
      message: parseResult.message,
    };
  }

  const { rows } = parseResult;
  if (rows.length === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: IMPORT_MESSAGES.emptyImport,
      summary: { imported: 0, skipped: 0, rejected: 0 },
    };
  }

  // Periksa header
  const headerResult = checkTemplateHeader(rows[0]);
  if (!headerResult.ok) {
    const missing = headerResult.missing.join(', ');
    return {
      ok: false,
      reason: 'header',
      message: `${IMPORT_MESSAGES.headerMismatch}: ${missing}`,
      missing: headerResult.missing,
    };
  }

  // Pemetaan baris data
  const dataRows = rows.slice(1);
  const { drafts, summary } = mapScenarioRows(dataRows, headerResult.index, existingSourceIds);

  // Periksa apakah ada yang diimpor
  if (summary.imported === 0) {
    return {
      ok: false,
      reason: 'empty',
      message: IMPORT_MESSAGES.emptyImport,
      summary,
    };
  }

  return {
    ok: true,
    drafts,
    summary,
  };
}
