// Phase 10 (task 35.2, Requirement 36.5): dialog konfirmasi Hapus draft. Dipanggil oleh halaman draft (35.3);
// DraftTicketTable tidak memanggil Alert sendiri. Draft hanya hilang dari aplikasi, tanpa menyentuh Jira.
import { Alert } from 'react-native';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export type DraftDeleteSpec = { title: string; message: string; cancel: string; confirm: string };

/** Teks dialog (murni). */
export function draftDeleteSpec(draftTitle: string, t: Translate): DraftDeleteSpec {
  const shown = draftTitle.trim() === '' ? '-' : draftTitle.trim();
  return {
    title: t('defect.draft.delete.title'),
    message: t('defect.draft.delete.body', { title: shown }),
    cancel: t('defect.draft.delete.cancel'),
    confirm: t('defect.draft.delete.confirm'),
  };
}

/** Menampilkan dialog; `onConfirm` hanya dipanggil bila user menekan Hapus. */
export function confirmDeleteDraft(
  draftTitle: string,
  t: Translate,
  onConfirm: () => void,
  alert: typeof Alert.alert = Alert.alert.bind(Alert),
): void {
  const spec = draftDeleteSpec(draftTitle, t);
  alert(
    spec.title,
    spec.message,
    [
      { text: spec.cancel, style: 'cancel' },
      { text: spec.confirm, style: 'destructive', onPress: onConfirm },
    ],
    { cancelable: true },
  );
}

/** Nama yang dipakai 35.3. */
export const draftDeleteAlert = confirmDeleteDraft;
