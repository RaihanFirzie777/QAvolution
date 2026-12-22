// Phase 9 Requirement 14.5, 14.6, dan 15 (task 32.2): memperbarui satu section TC di storage body
// halaman SC yang sudah ada. Fungsi murni, tanpa jaringan. Section dikenali dari tabel yang memuat
// baris "No. Test Case", dengan urutan yang sama seperti pembuat body (confluenceBody.ts).
import type { RunResult } from '../types/scenario';
import {
  EVIDENCE_SEPARATOR,
  EXPAND_CLOSE,
  escapeXml,
  evidenceInline,
  expandBody,
  resultCell,
  row,
  textToStorage,
  unescapeXml,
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

const PARAGRAPH_END = '</p>';

/**
 * Menambahkan capture ke paragraf yang sudah ada di dalam expand, sehingga capture baru ikut berderet
 * dengan capture sebelumnya. Bila belum ada paragraf, dibuat paragraf baru.
 */
function appendToExpand(cell: string, items: string[]): string {
  const close = cell.lastIndexOf(EXPAND_CLOSE);
  const body = close === -1 ? cell : cell.slice(0, close);
  const tail = close === -1 ? '' : cell.slice(close);
  const joined = items.join(EVIDENCE_SEPARATOR);
  const merged = body.endsWith(PARAGRAPH_END)
    ? body.slice(0, body.length - PARAGRAPH_END.length) + EVIDENCE_SEPARATOR + joined + PARAGRAPH_END
    : body + `<p>${joined}</p>`;
  return merged + tail;
}

/**
 * Menambahkan capture ke baris "Screen Capture (device)". Bila baris itu belum ada,
 * baris baru ditambahkan di akhir tabel. Placeholder "-" dihapus saat ada evidence.
 */
function addToScreenCapture(table: string, device: string, items: string[]): string {
  const rowLabel = `Screen Capture (${textToStorage(device)})`;
  const start = `<tr><td><strong>${rowLabel}</strong></td><td>`;
  const at = table.indexOf(start);
  if (at === -1) {
    const cut = table.lastIndexOf('</tbody></table>');
    if (cut === -1) return table;
    return table.slice(0, cut) + row(rowLabel, expandBody(items)) + table.slice(cut);
  }
  const valueStart = at + start.length;
  const valueEnd = table.indexOf('</td></tr>', valueStart);
  if (valueEnd === -1) return table;
  const cell = table.slice(valueStart, valueEnd).replace(PLACEHOLDER, '');
  return table.slice(0, valueStart) + appendToExpand(cell, items) + table.slice(valueEnd);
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
    next = addToScreenCapture(next, device, fresh.map(evidenceInline));
  }
  return next;
}

export type AttachmentRemoval = {
  /** Posisi section TC di halaman, mulai dari 1 (sama dengan TcPageUpdate.position). */
  position: number;
  /** Nama berkas lampiran (belum di-escape) yang referensinya dibuang dari baris Screen Capture. */
  filenames: readonly string[];
};

const ROW = /<tr\b[^>]*>[\s\S]*?<\/tr>/g;
const ROW_CELLS =
  /^(<tr\b[^>]*>\s*<t[dh]\b[^>]*>)([\s\S]*?)(<\/t[dh]>\s*<t[dh]\b[^>]*>)([\s\S]*?)(<\/t[dh]>\s*<\/tr>)$/;
const SCREEN_CAPTURE_LABEL = /^screen capture\b/i;
// Gambar, tautan lampiran (video), dan makro multimedia. Makro lain (mis. expand) sengaja tidak
// dicocokkan agar pembungkus expand tidak ikut terhapus.
const CAPTURE_ELEMENT = new RegExp(
  [
    '<ac:image\\b[^>]*?(?:\\/>|>[\\s\\S]*?<\\/ac:image>)',
    '<ac:link\\b[^>]*?(?:\\/>|>[\\s\\S]*?<\\/ac:link>)',
    '<ac:structured-macro\\b[^>]*\\bac:name=["\']multimedia["\'][^>]*>[\\s\\S]*?<\\/ac:structured-macro>',
  ].join('|'),
  'g',
);
const FILENAME_ATTR = /ri:filename\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const EMPTY_PARAGRAPH = /<p\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/g;
const EMPTY_RICH_TEXT_BODY = /<ac:rich-text-body>\s*<\/ac:rich-text-body>/;

function plainLabel(html: string): string {
  return unescapeXml(html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')).replace(/\s+/g, ' ').trim();
}

function refersTo(element: string, names: ReadonlySet<string>): boolean {
  for (const m of element.matchAll(FILENAME_ATTR)) {
    if (names.has(unescapeXml(m[1] ?? m[2] ?? ''))) return true;
  }
  return false;
}

/** Ada isi yang terlihat: teks, gambar, tautan lampiran, atau makro selain pembungkus expand. */
function hasVisibleContent(cell: string): boolean {
  if (/<ac:image\b|<ac:link\b|<ri:attachment\b/.test(cell)) return true;
  if (/<ac:structured-macro\b(?![^>]*\bac:name=["']expand["'])/.test(cell)) return true;
  // Judul expand ("Click here to expand...") berada di <ac:parameter> dan bukan isi.
  const text = cell.replace(/<ac:parameter\b[\s\S]*?<\/ac:parameter>/g, '').replace(/<[^>]+>/g, '');
  return text.replace(/&nbsp;/g, ' ').trim() !== '';
}

/** Membuang referensi lampiran dari satu sel Screen Capture. Sel yang tidak berubah dikembalikan apa adanya. */
function removeFromCell(cell: string, names: ReadonlySet<string>): string {
  let removed = false;
  let next = cell.replace(CAPTURE_ELEMENT, (element) => {
    if (!refersTo(element, names)) return element;
    removed = true;
    return '\u0000';
  });
  if (!removed) return cell;
  // Pemisah di belakang referensi ikut dibuang, lalu sisa spasi di tepi paragraf dirapikan.
  next = next
    .replace(/\u0000[ \t]*/g, '')
    .replace(/(<p\b[^>]*>)[ \t]+/g, '$1')
    .replace(/[ \t]+<\/p>/g, '</p>')
    .replace(EMPTY_PARAGRAPH, '');
  if (hasVisibleContent(next)) return next;
  return EMPTY_RICH_TEXT_BODY.test(next)
    ? next.replace(EMPTY_RICH_TEXT_BODY, `<ac:rich-text-body>${PLACEHOLDER}</ac:rich-text-body>`)
    : next + PLACEHOLDER;
}

function removeFromTable(table: string, names: ReadonlySet<string>): string {
  return table.replace(ROW, (rowHtml) => {
    const m = ROW_CELLS.exec(rowHtml);
    if (!m || !SCREEN_CAPTURE_LABEL.test(plainLabel(m[2]))) return rowHtml;
    const value = removeFromCell(m[4], names);
    return value === m[4] ? rowHtml : m[1] + m[2] + m[3] + value + m[5];
  });
}

/**
 * Membuang referensi lampiran (gambar, tautan video, makro multimedia dengan `ri:filename` yang cocok
 * persis) dari baris "Screen Capture (...)" pada section TC di `position`. Baris yang menjadi kosong
 * diberi placeholder "-". Bagian lain body tidak berubah. Tanpa perubahan, string yang sama dikembalikan.
 */
export function removeAttachmentRefs(body: string, removals: readonly AttachmentRemoval[]): string {
  const byPosition = new Map<number, Set<string>>();
  for (const r of removals) {
    if (r.filenames.length === 0) continue;
    const set = byPosition.get(r.position) ?? new Set<string>();
    for (const f of r.filenames) set.add(f);
    byPosition.set(r.position, set);
  }
  if (byPosition.size === 0) return body;
  let position = 0;
  return body.replace(TABLE, (table) => {
    if (!NO_TC_LABEL.test(table)) return table;
    position += 1;
    const names = byPosition.get(position);
    return names ? removeFromTable(table, names) : table;
  });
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
