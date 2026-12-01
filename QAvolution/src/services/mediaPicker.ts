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

export async function pickMedia(port: PickerPort, source: PickSource): Promise<PickResult> {
  try {
    const granted = await port.requestPermission(source);
    if (!granted) {
      return { status: 'denied', message: PICKER_MESSAGES.denied };
    }
    const picked = await port.launch(source);
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset) {
      return { status: 'cancelled' };
    }
    return {
      status: 'picked',
      type: asset.type === 'video' ? 'video' : 'image',
      uri: asset.uri,
    };
  } catch {
    return { status: 'error', message: PICKER_MESSAGES.failed };
  }
}
