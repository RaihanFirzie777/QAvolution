// Aksi before/after langkah coachmark (Phase 11 Part 3b task 32.1, Requirement 24): logika murni.
// Layar mendaftarkan aksi (mis. Dashboard: buka dan tutup Menu_New_Project). Tur membuka menu sebelum langkah item
// pertama, menunggu sasaran terukur, lalu menutupnya setelah langkah item terakhir atau saat tur berakhir dengan cara apa pun.
import type { CoachStep } from './coachmark';

export type CoachAction = 'openMenu' | 'closeMenu';
export type CoachActions = Partial<Record<CoachAction, () => void>>;

/** Pasangan pembatal: aksi `before` yang harus dibalik bila tur berakhir sebelum langkah `after` tercapai. */
const UNDO: Record<CoachAction, CoachAction | null> = { openMenu: 'closeMenu', closeMenu: null };

export type ActionDeps = {
  run: (action: CoachAction) => void;
  /** true bila sasaran sudah terukur (sudah ada dan berukuran > 0), sesudah menunggu secukupnya. */
  waitTarget: (id: string) => Promise<boolean>;
};

export type ActionTracker = {
  /** Dipanggil sebelum langkah diukur. Menjalankan `before` (sekali) lalu menunggu sasaran. */
  enter: (step: CoachStep) => Promise<void>;
  /** Dipanggil saat meninggalkan langkah (lanjut atau selesai). Menjalankan `after`. */
  leave: (step: CoachStep) => void;
  /** Dipanggil saat tur berakhir (selesai, dilewati, ditutup). Membalik aksi yang masih terbuka. */
  teardown: () => void;
};

export function createActionTracker(deps: ActionDeps): ActionTracker {
  const applied = new Set<CoachAction>();
  return {
    async enter(step) {
      if (step.before) {
        if (!applied.has(step.before)) {
          applied.add(step.before);
          deps.run(step.before);
        }
        if (step.targetId) await deps.waitTarget(step.targetId);
      }
    },
    leave(step) {
      const after = step.after;
      if (!after) return;
      deps.run(after);
      for (const b of Array.from(applied)) if (UNDO[b] === after) applied.delete(b);
    },
    teardown() {
      for (const b of Array.from(applied)) {
        const undo = UNDO[b];
        if (undo) deps.run(undo);
      }
      applied.clear();
    },
  };
}

/** Tunggu sampai `check` benar (maks `tries` kali, jeda `intervalMs`). Mengembalikan hasil akhir. */
export async function pollUntil(
  check: () => Promise<boolean>,
  tries = 30,
  intervalMs = 50,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<boolean> {
  for (let i = 0; i < tries; i += 1) {
    if (await check()) return true;
    await sleep(intervalMs);
  }
  return false;
}
