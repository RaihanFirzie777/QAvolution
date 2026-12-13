// Pemilih media (kamera/galeri) untuk evidence. Tidak mengimpor expo apa pun:
// port diberikan dari luar (adapter Expo ada di expoAdapters.ts).

export type PickSource = 'camera' | 'gallery';

export type PickResult =
  | { status: 'picked'; type: 'image' | 'video'; uri: string }
  | { status: 'rejected' }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string };

export type PickerAsset = {
  uri: string;
  type?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
};

export interface PickerPort {
  requestPermission(source: PickSource): Promise<boolean>;
  launch(source: PickSource): Promise<{ canceled: boolean; assets?: PickerAsset[] }>;
}

export const PICKER_MESSAGES = {
  denied: 'Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence.',
  failed: 'Gagal membuka kamera/galeri.',
} as const;

const BLOCKED_EXTENSIONS = /\.(gif|mp4|mov|m4v|webm|3gp|avi|mkv)$/i;

function stripQuery(value: string): string {
  return value.split(/[?#]/)[0] ?? '';
}

/**
 * Evidence hanya boleh gambar statis. Aset ditolak bila type-nya terisi selain image, mimeType diawali
 * video/ atau sama dengan image/gif, atau ekstensi uri/nama berkas termasuk video atau gif.
 * Type kosong (null/undefined) dianggap image selama mime dan ekstensinya lolos.
 */
export function isAllowedEvidenceAsset(asset: PickerAsset): boolean {
  if (asset.type && asset.type !== 'image') return false;
  const mime = (asset.mimeType ?? '').trim().toLowerCase();
  if (mime.startsWith('video/') || mime === 'image/gif') return false;
  if (BLOCKED_EXTENSIONS.test(stripQuery(asset.uri))) return false;
  if (asset.fileName && BLOCKED_EXTENSIONS.test(stripQuery(asset.fileName))) return false;
  return true;
}

export type PickedMedia = { type: 'image' | 'video'; uri: string };

export type PickAllResult =
  | { status: 'picked'; items: PickedMedia[]; rejected?: true }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string };

/**
 * Semua aset gambar yang dipilih dalam satu aksi, sesuai urutan dari picker. Aset yang ditolak
 * dibuang dan ditandai lewat `rejected: true` (items bisa kosong bila semuanya ditolak).
 */
export async function pickMediaAll(port: PickerPort, source: PickSource): Promise<PickAllResult> {
  try {
    const granted = await port.requestPermission(source);
    if (!granted) {
      return { status: 'denied', message: PICKER_MESSAGES.denied };
    }
    const picked = await port.launch(source);
    const assets = picked.assets ?? [];
    if (picked.canceled || assets.length === 0) {
      return { status: 'cancelled' };
    }
    const allowed = assets.filter(isAllowedEvidenceAsset);
    const items: PickedMedia[] = allowed.map((asset) => ({ type: 'image', uri: asset.uri }));
    return allowed.length < assets.length ? { status: 'picked', items, rejected: true } : { status: 'picked', items };
  } catch {
    return { status: 'error', message: PICKER_MESSAGES.failed };
  }
}

/** Satu aset pertama dari pilihan. Dipakai untuk kamera, yang selalu satu per aksi. */
export async function pickMedia(port: PickerPort, source: PickSource): Promise<PickResult> {
  const result = await pickMediaAll(port, source);
  if (result.status !== 'picked') return result;
  const first = result.items[0];
  if (!first) return result.rejected ? { status: 'rejected' } : { status: 'cancelled' };
  return { status: 'picked', type: first.type, uri: first.uri };
}
