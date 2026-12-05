// Penyimpanan evidence di perangkat. Modul murni: tidak mengimpor expo apa pun.
// Port file system diinjeksikan; adapter Expo ada di expoAdapters.ts.

export interface EvidenceFs {
  documentDirectory: string | null; // mis. file:///.../files/
  makeDirectory(uri: string): Promise<void>; // idempoten, dengan intermediates
  copy(from: string, to: string): Promise<void>;
  delete(uri: string): Promise<void>; // idempoten
  exists(uri: string): Promise<boolean>;
  /** Ukuran berkas dalam byte, atau null bila tidak ada/tidak terbaca. Opsional. */
  size?(uri: string): Promise<number | null>;
}

export type CopyResult = { ok: true; uri: string } | { ok: false; message: string };

export const EVIDENCE_MESSAGES = {
  storageUnavailable: 'Penyimpanan perangkat tidak tersedia.',
  saveFailed: 'Gagal menyimpan evidence. Coba lagi.',
  invalidPath: 'Lokasi evidence tidak valid.',
  notFound: 'Evidence tidak ditemukan.',
} as const;

const EVIDENCE_DIR = 'evidence/';

// True hanya bila uri berada di `<documentDirectory>/evidence/` dan tidak memuat segmen "..".
// Fungsi murni: tidak menyentuh file system.
export function isEvidencePath(uri: string, documentDirectory: string | null): boolean {
  if (documentDirectory === null) return false;
  const root = documentDirectory.endsWith('/') ? documentDirectory : `${documentDirectory}/`;
  if (!uri.startsWith(`${root}${EVIDENCE_DIR}`)) return false;
  return !uri.split(/[\\/]/).includes('..');
}

// Ekstensi dari uri sumber bila pendek dan alfanumerik (1-5 karakter), jika tidak jpg/mp4.
function extensionFor(sourceUri: string, type: 'image' | 'video'): string {
  const path = sourceUri.split(/[?#]/)[0];
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  const dot = lastSegment.lastIndexOf('.');
  if (dot >= 0) {
    const ext = lastSegment.slice(dot + 1);
    if (/^[A-Za-z0-9]{1,5}$/.test(ext)) return ext.toLowerCase();
  }
  return type === 'video' ? 'mp4' : 'jpg';
}

export function createEvidenceStorage(
  fs: EvidenceFs,
  idFor: () => string,
): {
  importMedia(sourceUri: string, type: 'image' | 'video'): Promise<CopyResult>;
  remove(uri: string): Promise<void>;
  exists(uri: string): Promise<boolean>;
  size(uri: string): Promise<number | null>;
  registerExisting(uri: string): Promise<CopyResult>;
} {
  return {
    async importMedia(sourceUri, type) {
      const base = fs.documentDirectory;
      if (base === null) {
        return { ok: false, message: EVIDENCE_MESSAGES.storageUnavailable };
      }
      try {
        const root = base.endsWith('/') ? base : `${base}/`;
        const dir = `${root}${EVIDENCE_DIR}`;
        await fs.makeDirectory(dir);
        const target = `${dir}${idFor()}.${extensionFor(sourceUri, type)}`;
        await fs.copy(sourceUri, target);
        return { ok: true, uri: target };
      } catch {
        return { ok: false, message: EVIDENCE_MESSAGES.saveFailed };
      }
    },

    // Hanya menghapus uri di folder evidence (D6). Uri lain dilewati tanpa error.
    async remove(uri) {
      try {
        if (!isEvidencePath(uri, fs.documentDirectory)) return;
        await fs.delete(uri);
      } catch {
        // tidak pernah melempar
      }
    },

    async exists(uri) {
      try {
        return await fs.exists(uri);
      } catch {
        return false;
      }
    },

    // null bila port tidak mendukung ukuran atau pembacaan gagal. Tidak pernah melempar.
    async size(uri) {
      if (!fs.size) return null;
      try {
        const n = await fs.size(uri);
        return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
      } catch {
        return null;
      }
    },

    // Mendaftarkan file yang sudah ditulis native di folder evidence. Tidak menyalin file.
    async registerExisting(uri) {
      if (!isEvidencePath(uri, fs.documentDirectory)) {
        return { ok: false, message: EVIDENCE_MESSAGES.invalidPath };
      }
      try {
        return (await fs.exists(uri))
          ? { ok: true, uri }
          : { ok: false, message: EVIDENCE_MESSAGES.notFound };
      } catch {
        return { ok: false, message: EVIDENCE_MESSAGES.notFound };
      }
    },
  };
}
