// Requirement 29: logika murni lampiran tiket di Detail Ticket. Tanpa React, tanpa jaringan.

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic'];
const MAX_CACHE_NAME = 80;

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot < 0 || dot === filename.length - 1) return '';
  return filename.slice(dot + 1).toLowerCase();
}

/** Lampiran bergambar bila mimeType image/* atau ekstensi gambar umum. */
export function isImageAttachment(a: { mimeType?: string | null; filename?: string | null }): boolean {
  const mime = typeof a.mimeType === 'string' ? a.mimeType.trim().toLowerCase() : '';
  if (mime.startsWith('image/')) return true;
  const name = typeof a.filename === 'string' ? a.filename.trim() : '';
  return IMAGE_EXTENSIONS.includes(extensionOf(name));
}

function hashOf(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Nama berkas cache yang aman: hanya [A-Za-z0-9._-], tanpa '..', panjang dibatasi, ekstensi dipertahankan,
 * dan unik per id (id tersanitasi + hash id asli).
 */
export function safeCacheFileName(id: string, filename: string): string {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  const rawId = String(id ?? '');
  const prefix = `${clean(rawId).replace(/\./g, '_').slice(0, 16)}-${hashOf(rawId)}-`;
  const name = String(filename ?? '');
  const ext = clean(extensionOf(name)).replace(/[._-]/g, '').slice(0, 8);
  const dot = name.lastIndexOf('.');
  const stemRaw = ext !== '' && dot > 0 ? name.slice(0, dot) : name;
  let stem = clean(stemRaw).replace(/^\.+/, '');
  const suffix = ext !== '' ? `.${ext}` : '';
  stem = stem.slice(0, Math.max(1, MAX_CACHE_NAME - prefix.length - suffix.length));
  if (stem === '' || /^[._-]*$/.test(stem)) stem = 'file';
  return `${prefix}${stem}${suffix}`.replace(/\.{2,}/g, '.');
}

/** Kunci i18n penyebab galat: status HTTP (number) atau error/lemparan lain. */
export function attachmentErrorKey(input: number | unknown): string {
  if (typeof input === 'number') {
    if (input === 401 || input === 403) return 'defect.detail.attach.error.pat';
    if (input === 404) return 'defect.detail.attach.error.notFound';
    if (input === 0) return 'defect.detail.attach.error.network';
    return 'defect.detail.attach.error.generic';
  }
  return 'defect.detail.attach.error.network';
}

/** Ukuran berkas ramah baca (B, KB, MB). Tidak valid: string kosong. Tidak pernah melempar. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
