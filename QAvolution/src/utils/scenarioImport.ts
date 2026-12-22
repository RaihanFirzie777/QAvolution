// Phase 8: deteksi format berkas dan pengenalan header template Scenario.
// Murni: tanpa React, tanpa modul native, dan tanpa request jaringan.

import { PRODUCT_APPS } from '../constants/config';
import type { ScenarioType } from '../types/scenario';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from './confluenceFolderUrl';
import { detectDelimiter, parseCsv, type CsvParseResult } from './csvParser';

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
  titleRequired: 'Judul project wajib diisi',
  productRequired: 'Produk wajib dipilih',
} as const;

/** Isian form Tombol_Generate sebelum sumber impor dipilih. */
export type ImportFormInput = {
  title: string;
  productId: string | null;
  confluenceFolderUrl: string;
};

/** Hasil form yang sudah dinormalisasi (judul dan folder di-trim). */
export type ImportFormValue = {
  title: string;
  productId: string;
  confluenceFolderUrl: string;
};

export type ImportFormErrors = Partial<Record<'title' | 'productId' | 'confluenceFolderUrl', string>>;

/**
 * Memeriksa form project sebelum sumber impor dipakai (Requirement 19.3, 43.3, Revisi R1).
 * - Judul kosong setelah trim: "Judul project wajib diisi".
 * - Produk kosong, atau tidak ada di PRODUCT_APPS: "Produk wajib dipilih".
 * - Folder wajib diisi (Requirement 43.3). Kosong setelah trim: "Link folder Confluence wajib diisi".
 *   Bila diisi, wajib lolos parseConfluenceFolderUrl.
 * Fungsi ini murni dan tidak mengubah input.
 */
export function validateImportForm(
  input: ImportFormInput,
): { ok: true; value: ImportFormValue } | { ok: false; errors: ImportFormErrors } {
  const errors: ImportFormErrors = {};
  const title = input.title.trim();
  const productId = input.productId ?? '';
  const folder = input.confluenceFolderUrl.trim();

  if (title.length === 0) errors.title = IMPORT_MESSAGES.titleRequired;
  if (!PRODUCT_APPS.some((p) => p.id === productId)) errors.productId = IMPORT_MESSAGES.productRequired;
  if (folder.length === 0) {
    errors.confluenceFolderUrl = FOLDER_URL_MESSAGES.blank;
  } else {
    const parsed = parseConfluenceFolderUrl(folder);
    if (!parsed.ok) errors.confluenceFolderUrl = parsed.message;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { title, productId, confluenceFolderUrl: folder } };
}

/**
 * Produk awal layar Generate Project (Requirement 109.1, 109.2).
 * Memakai produk aktif bila dikenal di `apps`; selain itu null (pengguna wajib memilih).
 * Murni dan tidak mengubah produk aktif.
 */
export function initialImportProductId(
  activeProductId: string | null | undefined,
  apps: ReadonlyArray<{ id: string }>,
): string | null {
  if (!activeProductId) return null;
  return apps.some((a) => a.id === activeProductId) ? activeProductId : null;
}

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

/** BOM U+FEFF di awal berkas atau sel. */
const BOM = /\uFEFF/g;
/**
 * Karakter Zs (separator spasi Unicode) yang diganti spasi biasa. Daftarnya sama dengan `\p{Zs}`,
 * ditulis eksplisit agar tidak bergantung pada dukungan property escape di Hermes.
 * Mencakup U+00A0 (spasi tidak putus) dan U+3000 (spasi ideografik).
 */
const UNICODE_SPACES = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
/** Spasi berulang, termasuk tab dan baris baru di dalam sel header. */
const RUN_OF_SPACES = / +/g;
/** Tanda kutip, titik, dan titik dua di awal atau akhir yang tidak mengubah makna nama. */
const EDGE_NOISE = /^[\s"'`\u2018\u2019\u201C\u201D.:]+|[\s"'`\u2018\u2019\u201C\u201D.:]+$/g;

/**
 * Normalisasi nama header untuk pencocokan (Requirement 21.1 sampai 21.3, D8, R5):
 * hapus BOM, ubah spasi Unicode dan whitespace lain menjadi spasi, gabungkan spasi berulang,
 * buang tanda kutip, titik, dan titik dua di awal dan akhir, lalu huruf kecil.
 */
export function normalizeHeaderName(value: string): string {
  return value
    .replace(BOM, '')
    .replace(UNICODE_SPACES, ' ')
    .replace(/\s/g, ' ')
    .replace(RUN_OF_SPACES, ' ')
    .replace(EDGE_NOISE, '')
    .toLowerCase();
}

/**
 * Mencocokkan nama header setelah normalizeHeaderName, tanpa bergantung urutan kolom.
 * Bila ada kolom dengan nama sama, kemunculan pertama yang dipakai.
 * Mengembalikan daftar Header_Wajib yang hilang dengan nama persis dari template.
 */
export function checkTemplateHeader(
  header: string[],
): { ok: true; index: HeaderIndex } | { ok: false; missing: string[] } {
  const normalized = header.map(normalizeHeaderName);
  const find = (name: string): number | null => {
    const at = normalized.indexOf(normalizeHeaderName(name));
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
  | { ok: false; reason: 'unreadable'; message: string; missing?: string[] }
  | { ok: false; reason: 'header'; message: string; missing: string[]; found: HeaderFound }
  | { ok: false; reason: 'empty'; message: string; summary: ImportSummary };

/** Apa yang terbaca dari baris header yang diperiksa. Hanya nama kolom, tanpa isi baris data. */
export type HeaderFound = {
  delimiter: ',' | ';' | 'tab';
  columnCount: number;
  columns: string[];
};

/** Jumlah baris awal yang diperiksa untuk mencari baris header (judul dan ringkasan boleh di atasnya). */
export const HEADER_SEARCH_MAX_ROWS = 50;
/** Tanpa kecocokan, hasil bacaan memakai baris pertama dengan sedikitnya sejumlah sel berisi teks ini. */
const HEADER_FALLBACK_MIN_TEXT_CELLS = 3;

function countTextCells(row: string[]): number {
  return row.filter((c) => c.replace(BOM, '').trim() !== '').length;
}
const HEADER_FOUND_MAX_COLUMNS = 8;
const HEADER_FOUND_MAX_CHARS = 40;

function truncateColumn(value: string): string {
  const clean = value.replace(BOM, '').replace(/\s+/g, ' ').trim();
  return clean.length > HEADER_FOUND_MAX_CHARS ? clean.slice(0, HEADER_FOUND_MAX_CHARS) : clean;
}

/**
 * Mencari baris header pada HEADER_SEARCH_MAX_ROWS baris pertama: baris pertama yang memuat semua Header_Wajib.
 * Bila tidak ada, mengembalikan baris dengan kecocokan terbanyak (seri: yang paling awal).
 * Tanpa kecocokan sama sekali, mengembalikan baris pertama dengan sedikitnya tiga sel berisi teks.
 */
function locateHeaderRow(
  rows: string[][],
):
  | { ok: true; index: HeaderIndex; rowIndex: number }
  | { ok: false; missing: string[]; row: string[] } {
  let best: { missing: string[]; row: string[] } | null = null;
  let fallback: string[] | null = null;
  const limit = Math.min(rows.length, HEADER_SEARCH_MAX_ROWS);
  for (let r = 0; r < limit; r += 1) {
    const result = checkTemplateHeader(rows[r]);
    if (result.ok) return { ok: true, index: result.index, rowIndex: r };
    // Hanya baris dengan sedikitnya satu kecocokan yang bersaing (seri: yang paling awal).
    if (
      result.missing.length < REQUIRED_HEADERS.length &&
      (best === null || result.missing.length < best.missing.length)
    ) {
      best = { missing: result.missing, row: rows[r] };
    }
    if (fallback === null && countTextCells(rows[r]) >= HEADER_FALLBACK_MIN_TEXT_CELLS) {
      fallback = rows[r];
    }
  }
  if (best !== null) return { ok: false, ...best };
  return {
    ok: false,
    missing: [...REQUIRED_HEADERS],
    row: fallback ?? rows[0] ?? [],
  };
}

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
  const delimiter = detectDelimiter(text);
  const parseResult: CsvParseResult = parseCsv(text, delimiter);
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
  const located = locateHeaderRow(rows);
  if (!located.ok) {
    const missing = located.missing.join(', ');
    const found: HeaderFound = {
      delimiter: delimiter === '\t' ? 'tab' : delimiter,
      columnCount: located.row.length,
      columns: located.row.slice(0, HEADER_FOUND_MAX_COLUMNS).map(truncateColumn),
    };
    return {
      ok: false,
      reason: 'header',
      message: `${IMPORT_MESSAGES.headerMismatch}: ${missing}`,
      missing: located.missing,
      found,
    };
  }
  const headerResult = located;

  // Pemetaan baris data (baris di atas header dibuang)
  const dataRows = rows.slice(located.rowIndex + 1);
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
