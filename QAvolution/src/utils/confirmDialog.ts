// Model murni dialog konfirmasi generik (Phase 10 task 56.1, Requirement 54.1, 54.2, 54.4, asumsi A47).
// Dipakai useConfirmDialog; tanpa React supaya perilaku buka/konfirmasi/batal dapat diuji langsung.

export type ConfirmTone = 'default' | 'danger';

/** Teks dan nada dialog, tanpa callback. */
export type ConfirmCopy = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: ConfirmTone;
};

export type ConfirmSpec = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: ConfirmTone;
  onConfirm: () => void;
  onCancel?: () => void;
};

/** Menyusun teks dialog; nada default 'default'. */
export function confirmSpec(
  title: string,
  message: string,
  opts: { confirmLabel: string; cancelLabel: string; tone?: ConfirmTone },
): ConfirmCopy {
  return {
    title,
    message,
    confirmLabel: opts.confirmLabel,
    cancelLabel: opts.cancelLabel,
    tone: opts.tone ?? 'default',
  };
}

export type ConfirmController = {
  /** Menyimpan spec dan memberi tahu pendengar. Spec baru menggantikan yang sedang terbuka tanpa memanggil onCancel lama. */
  open: (spec: ConfirmSpec) => void;
  /** Menutup dulu, lalu memanggil onConfirm. Tanpa dialog terbuka: tidak melakukan apa-apa. */
  confirm: () => void;
  /** Menutup dulu, lalu memanggil onCancel (bila ada). Tanpa dialog terbuka: tidak melakukan apa-apa. */
  cancel: () => void;
  isOpen: () => boolean;
  /** Dipanggil saat komponen dipasang (juga setelah dispose, mis. StrictMode). */
  attach: () => void;
  /** Dipanggil saat komponen dilepas: tidak ada lagi notifikasi state dan callback tertunda dibuang. */
  dispose: () => void;
};

/**
 * Pengendali dialog tunggal. `onChange` menerima spec saat dibuka dan null saat ditutup.
 * Penutupan dilakukan sebelum callback dipanggil, sehingga ketukan ganda tidak memanggil callback dua kali.
 */
export function createConfirmController(onChange: (spec: ConfirmSpec | null) => void): ConfirmController {
  let current: ConfirmSpec | null = null;
  let live = true;

  const take = (): ConfirmSpec | null => {
    const spec = current;
    if (spec === null) return null;
    current = null;
    if (live) onChange(null);
    return spec;
  };

  return {
    open(spec) {
      if (!live) return;
      current = spec;
      onChange(spec);
    },
    confirm() {
      take()?.onConfirm();
    },
    cancel() {
      take()?.onCancel?.();
    },
    isOpen: () => current !== null,
    attach() {
      live = true;
    },
    dispose() {
      live = false;
      current = null;
    },
  };
}
