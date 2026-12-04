// Getar halus sebagai umpan balik. Tidak pernah melempar error (mis. di web / perangkat tanpa motor getar).
import * as Haptics from 'expo-haptics';

function safe(p: () => Promise<void>) {
  try {
    p().catch(() => {});
  } catch {
    /* abaikan */
  }
}

export const haptic = {
  /** Ketukan pilihan: chip, tab, toggle. */
  select: () => safe(() => Haptics.selectionAsync()),
  /** Tombol utama ditekan. */
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Simpan/kirim berhasil. */
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Validasi gagal / error. */
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  warning: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
