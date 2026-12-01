// Penyimpanan evidence di perangkat. Modul murni: tidak mengimpor expo apa pun.
// Port file system diinjeksikan; adapter Expo ada di expoAdapters.ts.

export interface EvidenceFs {
  documentDirectory: string | null; // mis. file:///.../files/
  makeDirectory(uri: string): Promise<void>; // idempoten, dengan intermediates
  copy(from: string, to: string): Promise<void>;
  delete(uri: string): Promise<void>; // idempoten
  exists(uri: string): Promise<boolean>;
}

export type CopyResult = { ok: true; uri: string } | { ok: false; message: string };

export const EVIDENCE_MESSAGES = {
  storageUnavailable: 'Penyimpanan perangkat tidak tersedia.',
  saveFailed: 'Gagal menyimpan evidence. Coba lagi.',
} as const;

const EVIDENCE_DIR = 'evidence/';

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

    async remove(uri) {
      try {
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
  };
}
