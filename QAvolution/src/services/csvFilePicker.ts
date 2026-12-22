// Pemilih berkas CSV untuk Impor_File_CSV. Modul murni: tidak mengimpor expo apa pun.
// Port diberikan dari luar (adapter Expo ada di expoAdapters.ts).

export interface CsvPickedAsset {
  uri: string;
  name: string | null;
  mimeType: string | null;
}

export interface CsvPickerPort {
  pick(): Promise<{ canceled: true } | ({ canceled: false } & CsvPickedAsset)>;
  readText(uri: string): Promise<string>;
  /** Opsional. Menghapus salinan sementara hasil pilihan setelah dibaca atau ditolak. Tidak boleh melempar ke pemanggil. */
  remove?(uri: string): Promise<void>;
}

/** Menghapus salinan sementara tanpa pernah melempar atau mengubah hasil. */
async function discardPicked(port: CsvPickerPort, uri: string): Promise<void> {
  if (!port.remove) return;
  try {
    await port.remove(uri);
  } catch {
    // dibiarkan; sistem membersihkan cache sendiri
  }
}

export type PickFileOutcome =
  | { kind: 'cancelled' }
  | { kind: 'unsupported'; message: string } // XLSX atau format lain
  | { kind: 'unreadable'; message: string } // gagal membuka atau membaca berkas
  | { kind: 'picked'; text: string };

export const CSV_PICK_MESSAGES = {
  xlsxUnsupported: 'Format XLSX belum didukung. Ekspor sheet sebagai CSV.',
  csvNotReadable: 'File tidak dapat dibaca. Pastikan berkas adalah CSV.',
  pickerFailed: 'Gagal membuka pemilih berkas.',
} as const;

export type FileFormat = 'csv' | 'xlsx' | 'not_csv';

const CSV_MIME_TYPES = ['text/csv', 'text/comma-separated-values', 'application/csv'];
const XLSX_MIME_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];

// Ekstensi .csv diutamakan, karena Excel di Android kadang memberi MIME spreadsheet pada berkas CSV.
// Tanpa ekstensi .csv: MIME spreadsheet Excel berarti XLSX, MIME CSV berarti CSV, selain itu bukan CSV.
export function classifyFile(name: string | null, mimeType: string | null): FileFormat {
  const lowerName = (name ?? '').trim().toLowerCase();
  const mime = (mimeType ?? '').split(';')[0].trim().toLowerCase();
  if (lowerName.endsWith('.csv')) return 'csv';
  if (lowerName.endsWith('.xlsx') || XLSX_MIME_TYPES.includes(mime)) return 'xlsx';
  if (CSV_MIME_TYPES.includes(mime)) return 'csv';
  return 'not_csv';
}

export async function pickCsvText(port: CsvPickerPort): Promise<PickFileOutcome> {
  let picked: Awaited<ReturnType<CsvPickerPort['pick']>>;
  try {
    picked = await port.pick();
  } catch {
    return { kind: 'unreadable', message: CSV_PICK_MESSAGES.pickerFailed };
  }
  if (picked.canceled) {
    return { kind: 'cancelled' };
  }

  const format = classifyFile(picked.name, picked.mimeType);
  if (format === 'xlsx') {
    await discardPicked(port, picked.uri);
    return { kind: 'unsupported', message: CSV_PICK_MESSAGES.xlsxUnsupported };
  }
  if (format === 'not_csv') {
    await discardPicked(port, picked.uri);
    return { kind: 'unsupported', message: CSV_PICK_MESSAGES.csvNotReadable };
  }

  try {
    const text = await port.readText(picked.uri);
    return { kind: 'picked', text };
  } catch {
    return { kind: 'unreadable', message: CSV_PICK_MESSAGES.csvNotReadable };
  } finally {
    await discardPicked(port, picked.uri);
  }
}
