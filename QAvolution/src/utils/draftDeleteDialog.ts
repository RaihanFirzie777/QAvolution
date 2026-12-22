// Phase 10 (task 35.2, Requirement 36.5; task 57.1, Requirement 54.3): spec dialog konfirmasi Hapus draft.
// Dipakai halaman draft (35.3) lewat useConfirmDialog; DraftTicketTable tidak membuat dialog sendiri.
// Draft hanya hilang dari aplikasi, tanpa menyentuh Jira.
import { confirmSpec, type ConfirmSpec } from './confirmDialog';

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

/** Spec untuk `confirm()` dari useConfirmDialog; `onConfirm` hanya dipanggil bila user menekan Hapus (nada danger). */
export function draftDeleteConfirmSpec(draftTitle: string, t: Translate, onConfirm: () => void): ConfirmSpec {
  const text = draftDeleteSpec(draftTitle, t);
  return {
    ...confirmSpec(text.title, text.message, { confirmLabel: text.confirm, cancelLabel: text.cancel, tone: 'danger' }),
    onConfirm,
  };
}
