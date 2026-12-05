// Pemilih media (kamera/galeri) untuk evidence. Tidak mengimpor expo apa pun:
// port diberikan dari luar (adapter Expo ada di expoAdapters.ts).

export type PickSource = 'camera' | 'gallery';

export type PickResult =
  | { status: 'picked'; type: 'image' | 'video'; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string };

export interface PickerPort {
  requestPermission(source: PickSource): Promise<boolean>;
  launch(
    source: PickSource,
  ): Promise<{ canceled: boolean; assets?: { uri: string; type?: string | null }[] }>;
}

export const PICKER_MESSAGES = {
  denied: 'Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence.',
  failed: 'Gagal membuka kamera/galeri.',
} as const;

export type PickedMedia = { type: 'image' | 'video'; uri: string };

export type PickAllResult =
  | { status: 'picked'; items: PickedMedia[] }
  | { status: 'cancelled' }
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string };

/** Semua aset yang dipilih dalam satu aksi, sesuai urutan dari picker. */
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
    return {
      status: 'picked',
      items: assets.map((asset) => ({
        type: asset.type === 'video' ? 'video' : 'image',
        uri: asset.uri,
      })),
    };
  } catch {
    return { status: 'error', message: PICKER_MESSAGES.failed };
  }
}

/** Satu aset pertama dari pilihan. Dipakai untuk kamera, yang selalu satu per aksi. */
export async function pickMedia(port: PickerPort, source: PickSource): Promise<PickResult> {
  const result = await pickMediaAll(port, source);
  if (result.status !== 'picked') return result;
  const first = result.items[0];
  if (!first) return { status: 'cancelled' };
  return { status: 'picked', type: first.type, uri: first.uri };
}
