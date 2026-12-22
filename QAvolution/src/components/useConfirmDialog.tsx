import React, { useCallback, useEffect, useRef, useState } from 'react';

import ConfirmDialog from './ConfirmDialog';
import { createConfirmController, type ConfirmController, type ConfirmSpec } from '../utils/confirmDialog';

// Hook dialog konfirmasi pengganti Alert.alert (Phase 10 task 56.1, Requirement 54.1, 54.2, 54.4, asumsi A47).
// Pemanggil merender `dialog` di dalam pohon layarnya (mis. di dalam modal layar penuh yang sama;
// Modal bersarang tampil di atas) dan memanggil `confirm(spec)` untuk membukanya.

type DialogView = { spec: ConfirmSpec | null; visible: boolean };

export type UseConfirmDialog = {
  confirm: (spec: ConfirmSpec) => void;
  dialog: React.ReactElement;
};

export function useConfirmDialog(): UseConfirmDialog {
  // Spec terakhir tetap disimpan saat ditutup agar teks tidak kosong selama animasi fade.
  const [view, setView] = useState<DialogView>({ spec: null, visible: false });
  const controllerRef = useRef<ConfirmController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createConfirmController((spec) =>
      setView((prev) => (spec ? { spec, visible: true } : { spec: prev.spec, visible: false })),
    );
  }
  const controller = controllerRef.current;

  useEffect(() => {
    controller.attach();
    return () => controller.dispose();
  }, [controller]);

  const confirm = useCallback((spec: ConfirmSpec) => controller.open(spec), [controller]);
  const onConfirm = useCallback(() => controller.confirm(), [controller]);
  const onCancel = useCallback(() => controller.cancel(), [controller]);

  const { spec, visible } = view;
  const dialog = (
    <ConfirmDialog
      visible={visible}
      title={spec?.title ?? ''}
      message={spec?.message ?? ''}
      confirmLabel={spec?.confirmLabel ?? ''}
      cancelLabel={spec?.cancelLabel ?? ''}
      tone={spec?.tone}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );

  return { confirm, dialog };
}
