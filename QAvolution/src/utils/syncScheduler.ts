// src/utils/syncScheduler.ts
// Phase 11 task 7.1: penjadwal pembacaan berkala halaman SC (Requirement 5.1, 5.2, 5.6).
//
// Murni (tanpa React dan tanpa jaringan): hanya memakai setTimeout dan clearTimeout, sehingga dapat diuji dengan
// fake timers. Aturan:
// - Satu permintaan sekaligus. checkNow saat permintaan berjalan mengembalikan promise yang sama.
// - Satu timer terjadwal paling banyak. Jeda berikutnya dijadwalkan setelah permintaan selesai (tidak tumpang tindih).
// - Jeda 30 detik setelah sukses. Setelah gagal naik 60, 120, lalu 300 detik (maksimum) dan kembali 30 setelah sukses.
// - Berhenti saat stop() (layar ditutup, project Completed atau tidak tertaut) dan saat setActive(false) (aplikasi di
//   latar belakang). Hasil permintaan yang masih berjalan sesudahnya tidak menjadwalkan apa pun.

/** Jeda (ms) menurut jumlah kegagalan berturut-turut: 0 kegagalan = 30 detik; 3 kegagalan atau lebih = 300 detik. */
export const SYNC_INTERVALS_MS: readonly number[] = [30_000, 60_000, 120_000, 300_000];

/** Jeda berikutnya (ms) setelah `failures` kegagalan berturut-turut. */
export function syncDelayMs(failures: number, intervals: readonly number[] = SYNC_INTERVALS_MS): number {
  const n = Number.isFinite(failures) ? Math.max(0, Math.floor(failures)) : 0;
  return intervals[Math.min(n, intervals.length - 1)];
}

export type SyncScheduler = {
  /** Mulai membaca: satu pembacaan segera (bila aplikasi aktif), lalu berkala. Panggilan kedua tidak berpengaruh. */
  start(): void;
  /** Berhenti permanen: timer dibersihkan, hasil permintaan yang masih berjalan diabaikan. */
  stop(): void;
  /**
   * Status aplikasi aktif (true) atau di latar belakang (false). false membersihkan timer. true setelah false
   * membaca segera lalu melanjutkan jadwal (hanya bila sudah start dan belum stop).
   */
  setActive(active: boolean): void;
  /** Pembacaan manual. Saat permintaan berjalan, mengembalikan promise yang sama. Tidak pernah menolak. */
  checkNow(): Promise<void>;
  /** Jeda (ms) yang akan dipakai untuk jadwal berikutnya. */
  nextDelayMs(): number;
};

export type SyncSchedulerOptions = {
  /** Satu pembacaan. true bila berhasil (jeda kembali 30 detik), false bila gagal (jeda naik). Galat dianggap gagal. */
  run: () => Promise<boolean>;
  /** Jeda per jumlah kegagalan. Bawaan SYNC_INTERVALS_MS. */
  intervalsMs?: readonly number[];
};

export function createSyncScheduler(options: SyncSchedulerOptions): SyncScheduler {
  const intervals = options.intervalsMs && options.intervalsMs.length > 0 ? options.intervalsMs : SYNC_INTERVALS_MS;
  let started = false;
  let stopped = false;
  let active = true;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> | null = null;

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function schedule() {
    clearTimer();
    if (!started || stopped || !active) return;
    timer = setTimeout(() => {
      timer = null;
      void runNow();
    }, syncDelayMs(failures, intervals));
  }

  function runNow(): Promise<void> {
    if (inFlight !== null) return inFlight;
    clearTimer();
    let result: Promise<boolean>;
    try {
      result = Promise.resolve(options.run());
    } catch {
      result = Promise.resolve(false); // run yang melempar secara sinkron dianggap gagal
    }
    // Callback .then selalu berjalan setelah inFlight diisi di bawah.
    const flight: Promise<void> = result
      .then(
        (value) => value === true,
        () => false,
      )
      .then((ok) => {
        inFlight = null;
        failures = ok ? 0 : failures + 1;
        schedule();
      });
    inFlight = flight;
    return flight;
  }

  return {
    start() {
      if (started || stopped) return;
      started = true;
      if (active) void runNow();
    },
    stop() {
      stopped = true;
      started = false;
      clearTimer();
    },
    setActive(next) {
      if (next === active) return;
      active = next;
      if (!active) {
        clearTimer();
        return;
      }
      if (started && !stopped) void runNow();
    },
    checkNow() {
      if (stopped) return Promise.resolve();
      return runNow();
    },
    nextDelayMs() {
      return syncDelayMs(failures, intervals);
    },
  };
}
