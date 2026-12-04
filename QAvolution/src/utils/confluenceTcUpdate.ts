// Phase 9 Requirement 14.5, 14.6, dan 15 (task 32.2): memperbarui satu section TC di storage body
// halaman SC yang sudah ada. Fungsi murni, tanpa jaringan. Section dikenali dari tabel yang memuat
// baris "No. Test Case", dengan urutan yang sama seperti pembuat body (confluenceBody.ts).
import type { RunResult } from '../types/scenario';
import {
  EXPAND_CLOSE,
  escapeXml,
  evidenceParagraph,
  expandBody,
  resultCell,
  row,
  textToStorage,
} from './confluenceBody';
import type { AttachmentPlanItem } from './confluenceBody';

export type TcPageUpdate = {
  /** Posisi section TC di halaman, mulai dari 1 (sama dengan nomor TC). */
  position: number;
  /** Hasil TC. null berarti kolom Result tidak diubah. */
  result: RunResult | null;
  /** Lampiran yang berhasil diunggah. Setiap berkas ditambahkan ke baris Screen Capture device-nya. */
  attachments: readonly AttachmentPlanItem[];
};

const TABLE = /<table\b[^>]*>[\s\S]*?<\/table>/g;
const NO_TC_LABEL = /No\.\s*Test Case/i;
const RESULT_CELL = /(<tr><td><strong>Result<\/strong><\/td><td>)[\s\S]*?(<\/td><\/tr>)/;
const PLACEHOLDER = '<p>-</p>';

/** Mengganti kolom Result pada tabel TC. Tanpa baris Result, tabel dikembalikan apa adanya. */
function setResult(table: string, result: RunResult): string {
  const cell = resultCell(result);
  return table.replace(RESULT_CELL, (_m, open: string, close: string) => open + cell + close);
}

/**
 * Menambahkan paragraf evidence ke baris "Screen Capture (device)". Bila baris itu belum ada,
 * baris baru ditambahkan di akhir tabel. Placeholder "-" dihapus saat ada evidence.
 */
function addToScreenCapture(table: string, device: string, paragraphs: string): string {
  const rowLabel = `Screen Capture (${textToStorage(device)})`;
  const start = `<tr><td><strong>${rowLabel}</strong></td><td>`;
  const at = table.indexOf(start);
  if (at === -1) {
    const cut = table.lastIndexOf('</tbody></table>');
    if (cut === -1) return table;
    return table.slice(0, cut) + row(rowLabel, expandBody([paragraphs])) + table.slice(cut);
  }
  const valueStart = at + start.length;
  const valueEnd = table.indexOf('</td></tr>', valueStart);
  if (valueEnd === -1) return table;
  const cell = table.slice(valueStart, valueEnd).replace(PLACEHOLDER, '');
  const close = cell.lastIndexOf(EXPAND_CLOSE);
  const merged = close === -1 ? cell + paragraphs : cell.slice(0, close) + paragraphs + cell.slice(close);
  return table.slice(0, valueStart) + merged + table.slice(valueEnd);
}

function updateTable(table: string, update: TcPageUpdate): string {
  let next = update.result === null ? table : setResult(table, update.result);
  const byDevice = new Map<string, AttachmentPlanItem[]>();
  for (const item of update.attachments) {
    const list = byDevice.get(item.device) ?? [];
    list.push(item);
    byDevice.set(item.device, list);
  }
  for (const [device, items] of byDevice) {
    // Berkas yang sudah ada di tabel tidak ditambahkan lagi (kirim ulang TC yang sama).
    const fresh = items.filter((item) => !next.includes(`ri:filename="${escapeXml(item.filename)}"`));
    if (fresh.length === 0) continue;
    next = addToScreenCapture(next, device, fresh.map(evidenceParagraph).join(''));
  }
  return next;
}

/**
 * Menerapkan pembaruan ke storage body halaman SC. Section yang tidak ada di `updates` tidak berubah.
 * Mengembalikan body baru; bila tidak ada perubahan, string yang sama dikembalikan.
 */
export function applyTcUpdates(body: string, updates: readonly TcPageUpdate[]): string {
  if (updates.length === 0) return body;
  const byPosition = new Map<number, TcPageUpdate>();
  for (const u of updates) byPosition.set(u.position, u);
  let position = 0;
  return body.replace(TABLE, (table) => {
    if (!NO_TC_LABEL.test(table)) return table;
    position += 1;
    const update = byPosition.get(position);
    return update ? updateTable(table, update) : table;
  });
}
