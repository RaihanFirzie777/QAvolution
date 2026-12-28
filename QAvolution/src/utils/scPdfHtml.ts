// src/utils/scPdfHtml.ts
// Phase 12: HTML untuk PDF_Lokal (expo-print) dari ScDocument. Murni: tanpa React, tanpa modul native, tanpa i18n.
// Label kolom dan label lain diberikan pemanggil lewat ScPdfLabels (Requirement 36).
import { formatPageDate, pageTitle, tcNumber } from './confluenceBody';
import type { ScCaptureItem, ScDocTc, ScDocument, ScResult } from './scDocument';

/** Ukuran halaman A4 dalam point untuk printToFileAsync (Requirement 36.2). */
export const PDF_PAGE_SIZE = { width: 595, height: 842 } as const;

/** Nilai pengganti untuk teks kosong. */
const EMPTY_VALUE = '-';

/** Batas panjang nama berkas PDF sebelum ".pdf". */
const PDF_NAME_MAX = 120;

/** Nama cadangan bila nama berkas kosong. */
const PDF_NAME_FALLBACK = 'SC';

/** Hanya data URI gambar base64 yang disematkan sebagai <img>. */
const IMAGE_DATA_URI = /^data:image\/(jpeg|png|gif|webp|bmp|heic|heif);base64,[A-Za-z0-9+/=]+$/;

/** Escape lima karakter HTML (Requirement 36.3). `&` diganti lebih dulu supaya entitas lain tidak ter-escape dua kali. */
export function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Nama berkas PDF dari pageTitle(judul) (Requirement 36.8): karakter di luar [A-Za-z0-9 ._-] menjadi "_",
 * dipangkas, dipotong 120 karakter, lalu ditambah ".pdf". Judul kosong atau hanya spasi, serta hasil kosong,
 * menjadi "SC.pdf".
 */
export function pdfFileName(title: string): string {
  if (typeof title !== 'string' || title.trim() === '') return PDF_NAME_FALLBACK + '.pdf';
  const base = pageTitle(title)
    .replace(/[^A-Za-z0-9 ._-]/g, '_')
    .trim()
    .slice(0, PDF_NAME_MAX);
  return (base === '' ? PDF_NAME_FALLBACK : base) + '.pdf';
}

/** Teks kolom dan label lain dari i18n (`scx.pdf.*`), diberikan pemanggil. */
export type ScPdfLabels = {
  product: string;
  status: string;
  tester: string;
  exportedAt: string;
  summary: string;
  pass: string;
  fail: string;
  blocked: string;
  notYet: string;
  total: string;
  /** Tujuh kolom SC_Page. */
  no: string;
  functionName: string;
  scenario: string;
  testData: string;
  steps: string;
  expectedResult: string;
  result: string;
  /** Awalan baris Capture_Device; baris ditulis "<screenCapture> (<device>)". */
  screenCapture: string;
  /** Tanda untuk gambar yang gagal dimuat. */
  imageFailed: string;
};

/** Data URI gambar untuk satu item evidence; null berarti gambar gagal dimuat. */
export type ImageDataUriOf = (item: ScCaptureItem) => string | null;

const STYLE = [
  '@page { size: A4; margin: 16mm }',
  'body { font-family: sans-serif; font-size: 10pt; color: #111; margin: 0 }',
  '.cover { page-break-after: always }',
  '.cover h1 { font-size: 20pt; margin: 0 0 12pt 0 }',
  'table { width: 100%; border-collapse: collapse; margin: 0 0 12pt 0 }',
  'td, th { border: 1px solid #999; padding: 4pt; vertical-align: top; text-align: left }',
  '.tc { page-break-inside: avoid }',
  '.tc td.label { width: 28%; font-weight: bold; background: #f2f2f2 }',
  '.text { white-space: pre-wrap; word-break: break-word }',
  '.evidence { display: inline-block; margin: 0 6pt 6pt 0; vertical-align: top }',
  '.failed { color: #b00020 }',
  'img { max-width: 100%; max-height: 180mm }',
].join('\n');

/** Teks ter-escape; kosong (atau hanya spasi) menjadi "-". */
function textOrDash(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.trim() === '') return EMPTY_VALUE;
  return escapeHtml(value);
}

function textCell(value: string | null | undefined): string {
  return `<span class="text">${textOrDash(value)}</span>`;
}

function row(label: string, valueHtml: string, cls?: string): string {
  const attr = cls ? ` class="${cls}"` : '';
  return `<tr${attr}><td class="label">${escapeHtml(label)}</td><td>${valueHtml}</td></tr>`;
}

function resultText(result: ScResult, labels: ScPdfLabels): string {
  switch (result) {
    case 'Pass':
      return labels.pass;
    case 'Fail':
      return labels.fail;
    case 'Blocked':
      return labels.blocked;
    default:
      return labels.notYet;
  }
}

function stepsHtml(steps: readonly string[]): string {
  const filled = steps.filter((s) => typeof s === 'string' && s.trim() !== '');
  if (filled.length === 0) return EMPTY_VALUE;
  return `<ol>${filled.map((s) => `<li><span class="text">${escapeHtml(s)}</span></li>`).join('')}</ol>`;
}

function evidenceHtml(item: ScCaptureItem, imageDataUriOf: ImageDataUriOf, labels: ScPdfLabels): string {
  const name = escapeHtml(item.filename);
  if (item.kind === 'image') {
    const uri = imageDataUriOf(item);
    if (typeof uri === 'string' && IMAGE_DATA_URI.test(uri)) {
      // Gambar sukses tanpa caption nama berkas; nama hanya di atribut alt (Requirement 43.2).
      return `<div class="evidence"><img src="${uri}" alt="${name}"/></div>`;
    }
    return `<div class="evidence"><span class="text failed">${name} (${escapeHtml(labels.imageFailed)})</span></div>`;
  }
  return `<div class="evidence"><span class="text">${name}</span></div>`;
}

function tcTable(tc: ScDocTc, imageDataUriOf: ImageDataUriOf, labels: ScPdfLabels): string {
  const key = typeof tc.jiraKey === 'string' && tc.jiraKey.trim() !== '' ? ` : ${escapeHtml(tc.jiraKey)}` : '';
  const rows = [
    row(labels.no, `${escapeHtml(tcNumber(tc.no))}${key}`, 'no'),
    row(labels.functionName, textCell(tc.functionName)),
    row(labels.scenario, textCell(tc.name)),
    row(labels.testData, textCell(tc.testData)),
    row(labels.steps, stepsHtml(tc.steps)),
    row(labels.expectedResult, textCell(tc.expectedResult)),
    row(labels.result, escapeHtml(resultText(tc.result, labels)), 'result'),
    // Baris Capture_Device sesudah Result, satu per device (Requirement 36.1).
    ...tc.captures.map((c) =>
      row(
        `${labels.screenCapture} (${c.device})`,
        c.items.length === 0 ? EMPTY_VALUE : c.items.map((it) => evidenceHtml(it, imageDataUriOf, labels)).join(''),
        'capture',
      ),
    ),
  ];
  return `<table class="tc"><tbody>${rows.join('')}</tbody></table>`;
}

function coverHtml(doc: ScDocument, labels: ScPdfLabels): string {
  const { meta, summary } = doc;
  const exported = typeof meta.exportedAt === 'string' && meta.exportedAt !== '' ? formatPageDate(meta.exportedAt) : '';
  const info = [
    row(labels.product, textOrDash(meta.productName)),
    row(labels.status, textOrDash(meta.status)),
    row(labels.tester, textOrDash(meta.testerPn)),
    row(labels.exportedAt, textOrDash(exported)),
  ].join('');
  const counts = [
    row(labels.pass, String(summary.pass)),
    row(labels.fail, String(summary.fail)),
    row(labels.blocked, String(summary.blocked)),
    row(labels.notYet, String(summary.notYet)),
    row(labels.total, String(summary.total)),
  ].join('');
  return (
    // Sampul dimulai dari judul project, tanpa paragraf "Screen Capture" (Requirement 43.1).
    '<section class="cover">' +
    `<h1>${textOrDash(meta.title)}</h1>` +
    `<table class="meta"><tbody>${info}</tbody></table>` +
    `<h2>${textOrDash(labels.summary)}</h2>` +
    `<table class="summary"><tbody>${counts}</tbody></table>` +
    '</section>'
  );
}

/**
 * HTML PDF_Lokal: Sampul, lalu satu <table class="tc"> per TC berisi tujuh kolom SC_Page dan baris Capture_Device.
 * Gambar disematkan hanya bila imageDataUriOf mengembalikan data URI gambar base64 yang valid (Requirement 36.4);
 * gambar lain ditulis sebagai nama berkas dengan tanda gagal dimuat (36.5), video sebagai nama berkas (36.6).
 * Semua teks lewat escapeHtml (36.3, 36.9).
 */
export function buildScPdfHtml(doc: ScDocument, imageDataUriOf: ImageDataUriOf, labels: ScPdfLabels): string {
  const tables = doc.tcs.map((tc) => tcTable(tc, imageDataUriOf, labels)).join('');
  return (
    '<!DOCTYPE html>' +
    '<html><head><meta charset="utf-8"/>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"/>' +
    `<title>${textOrDash(doc.meta.title)}</title>` +
    `<style>\n${STYLE}\n</style>` +
    '</head><body>' +
    coverHtml(doc, labels) +
    tables +
    '</body></html>'
  );
}
