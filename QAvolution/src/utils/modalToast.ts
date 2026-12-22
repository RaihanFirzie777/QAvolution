// src/utils/modalToast.ts
// Logika murni notifikasi di dalam jendela Modal (Req 23). Satu pesan aktif: pesan baru menggantikan yang lama.

/** Lama pesan tampil sebelum hilang otomatis. */
export const TOAST_DEFAULT_MS = 4000;

export type ToastState = { message: string | null };
export type ToastEvent = { type: 'show'; message: string } | { type: 'dismiss' };

export const TOAST_INITIAL: ToastState = { message: null };

/** show menggantikan pesan (pesan kosong atau spasi saja diabaikan), dismiss mengosongkan. */
export function nextToastState(prev: ToastState, event: ToastEvent): ToastState {
  if (event.type === 'dismiss') return { message: null };
  if (typeof event.message !== 'string' || event.message.trim() === '') return prev;
  return { message: event.message };
}
