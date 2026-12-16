// Requirement 29.2: port unduhan lampiran Jira berautentikasi ke cache perangkat.
// Header Authorization dibuat oleh pemuat tepat sebelum unduh dan hanya lewat port ini; PAT tidak disimpan
// di state tampilan. Adapter produksi ada di services/expoAdapters.ts.
import { attachmentErrorKey, safeCacheFileName } from '../utils/defectAttachments';
import { JIRA_BASE_URL } from './jira';
import type { JiraAttachment } from './jiraClient';

export type AttachmentDownloadRequest = {
  url: string;
  fileName: string;
  headers: Record<string, string>;
};

/** Mengunduh ke cache. uri null bila gagal (status bukan 200). */
export type AttachmentDownloadPort = (req: AttachmentDownloadRequest) => Promise<{ status: number; uri: string | null }>;

/** Menghapus berkas cache unduhan. Idempotent. */
export type AttachmentCleanup = (uris: readonly string[]) => Promise<void>;

export type AttachmentLoadResult = { ok: boolean; uri?: string; errorKey?: string };

/**
 * Pemuat lampiran. PAT diambil lewat loadPat tepat sebelum unduh dan hanya hidup di variabel lokal
 * fungsi ini (header Authorization). URL di luar JIRA_BASE_URL ditolak sebelum PAT dimuat.
 * Tidak pernah melempar.
 */
export function createAttachmentDownloader(
  loadPat: () => Promise<string | null>,
  port: AttachmentDownloadPort,
): (a: JiraAttachment) => Promise<AttachmentLoadResult> {
  return async (a) => {
    if (a.content === null || !a.content.startsWith(`${JIRA_BASE_URL}/`)) {
      return { ok: false, errorKey: 'defect.detail.attach.noPreview' };
    }
    try {
      const pat = await loadPat();
      if (pat === null || pat.trim() === '') return { ok: false, errorKey: attachmentErrorKey(401) };
      const res = await port({
        url: a.content,
        fileName: safeCacheFileName(a.id, a.filename),
        headers: { Authorization: `Bearer ${pat}` },
      });
      if (res.status === 200 && res.uri !== null) return { ok: true, uri: res.uri };
      return { ok: false, errorKey: attachmentErrorKey(res.status) };
    } catch (e) {
      return { ok: false, errorKey: attachmentErrorKey(e) };
    }
  };
}
