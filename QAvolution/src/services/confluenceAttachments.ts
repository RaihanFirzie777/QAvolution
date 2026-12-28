// Phase 12: unduh lampiran gambar evidence dari halaman SC Confluence ke folder cache (Versi_Confluence dan
// cadangan PDF_Lokal). Tanpa modul native: unduhan lewat CacheDownloadPort dan hapus folder lewat removeDir,
// keduanya disuntik pemanggil (produksi: expoCacheDownloadPort dan removeInCache di expoAdapters.ts).
// Tanpa throw. Kredensial hanya dipakai sebagai header request dan tidak pernah dicatat.
import type { ConfluenceAuth } from '../types/confluence';
import { isEvidenceFilename } from '../utils/confluenceBody';
import { isAllowedHost } from '../utils/confluenceFolderUrl';
import { authHeaders, hostOf } from './confluence';

/** Unduh `url` ke berkas `target` dengan `headers`. uri null bila status bukan 200 (berkas sudah dihapus port). */
export type CacheDownloadPort = (req: {
  url: string;
  target: string;
  headers: Record<string, string>;
}) => Promise<{ status: number; uri: string | null }>;

export type AttachmentFetchResult =
  | { ok: true; uri: string }
  | { ok: false; kind: 'bad_name' | 'host_not_allowed' | 'http' | 'network'; status?: number };

/** `<base>/download/attachments/<pageId>/<filename>?api=v2`; garis miring di akhir `base` dibuang. */
export function attachmentDownloadUrl(base: string, pageId: string, filename: string): string {
  const cleanBase = base.trim().replace(/\/+$/, '');
  return `${cleanBase}/download/attachments/${encodeURIComponent(pageId)}/${encodeURIComponent(filename)}?api=v2`;
}

export type ConfluenceAttachmentFetcher = {
  fetch(filename: string): Promise<AttachmentFetchResult>;
  cleanup(): Promise<void>;
};

export function createConfluenceAttachmentFetcher(deps: {
  base: string;
  pageId: string;
  auth: ConfluenceAuth;
  allowedHostSuffixes: readonly string[];
  /** Folder cache tujuan, mis. `<cache>/sc-preview/<pageId>/` atau `<cache>/sc-export/img/`. */
  dir: string;
  port: CacheDownloadPort;
  removeDir: (dir: string) => Promise<void>;
}): ConfluenceAttachmentFetcher {
  const { base, pageId, auth, allowedHostSuffixes, dir, port, removeDir } = deps;
  const folder = dir.endsWith('/') ? dir : `${dir}/`;
  // Hasil (atau unduhan yang sedang berjalan) per nama berkas, agar baris yang dibuka ulang tidak mengunduh ulang.
  const results = new Map<string, Promise<AttachmentFetchResult>>();

  async function download(filename: string): Promise<AttachmentFetchResult> {
    if (!isEvidenceFilename(filename)) return { ok: false, kind: 'bad_name' };
    const host = hostOf(base);
    if (host === null || !isAllowedHost(host, allowedHostSuffixes)) return { ok: false, kind: 'host_not_allowed' };
    try {
      const res = await port({
        url: attachmentDownloadUrl(base, pageId, filename),
        target: `${folder}${filename}`,
        headers: authHeaders(auth),
      });
      if (res.status !== 200 || typeof res.uri !== 'string' || res.uri === '') {
        return { ok: false, kind: 'http', status: res.status };
      }
      return { ok: true, uri: res.uri };
    } catch {
      return { ok: false, kind: 'network' };
    }
  }

  return {
    fetch(filename) {
      const cached = results.get(filename);
      if (cached) return cached;
      const pending = download(filename);
      results.set(filename, pending);
      return pending;
    },
    async cleanup() {
      results.clear();
      try {
        await removeDir(dir);
      } catch {
        // Pembersihan cache bersifat best effort.
      }
    },
  };
}
