// Penanda Penundaan_Sesi (D23, K9). Murni, modul-level, tanpa React.
// Himpunan nama: 'upload' dan 'import' (operasi berjalan), 'run' (langkah run aktif).

const busyNames = new Set<string>();
const listeners = new Set<(busy: boolean) => void>();

export function isOperationBusy(): boolean {
  return busyNames.size > 0;
}

function notify(prev: boolean): void {
  const next = isOperationBusy();
  if (next === prev) return;
  // Salin agar pelanggan yang berhenti berlangganan saat dipanggil tidak mengganggu iterasi.
  Array.from(listeners).forEach((l) => {
    try {
      l(next);
    } catch {
      // Kesalahan pelanggan tidak boleh merusak pemanggil.
    }
  });
}

/** Idempoten. Nama berbeda tidak saling menimpa; hitungan tidak pernah negatif. */
export function setOperationBusy(name: string, busy: boolean): void {
  const prev = isOperationBusy();
  if (busy) busyNames.add(name);
  else busyNames.delete(name);
  notify(prev);
}

/** Listener dipanggil hanya saat nilai gabungan berubah. Mengembalikan fungsi berhenti berlangganan. */
export function subscribeOperationBusy(listener: (busy: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Untuk tes. Mengosongkan penanda dan pelanggan tanpa memberi tahu. */
export function resetOperationBusy(): void {
  busyNames.clear();
  listeners.clear();
}
