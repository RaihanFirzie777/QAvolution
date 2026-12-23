// src/hooks/useScreenTour.ts
// Phase 11 Part 2 task 25.1 (Requirement 17.2 sampai 17.4): tur mini saat layar baru dibuka pertama kali.
//
// Dipakai layar Pusat Bantuan, Doc Trasher, Collab - Import From SC Page, dan Detail project. Tur mulai 500 ms setelah
// layar siap (`ready`), hanya bila penanda layar (`qavolution.coach.screen.<id>.v1`) belum ada, tidak ada tur lain,
// tidak ada overlay atau dialog terbuka (OverlayStack), dan tidak ada notifikasi persetujuan hapus yang tampil.
// Satu kali per kemunculan layar. Selesai atau dilewati (termasuk back sistem, lewat CoachmarkOverlay) menyimpan
// penanda layar; gagal membaca penanda dianggap sudah dilihat. Sasaran yang tidak terpasang dilewati resolveSteps.
import { createContext, useContext, useEffect, useRef } from 'react';

import { useCoachmark } from '../components/coach/CoachmarkProvider';
import { useOverlayStackRef } from '../navigation/OverlayStack';
import { loadScreenSeen, screenScope, shouldStartTour, type CoachStep, type ScreenTourId } from '../utils/coachmark';

/** Jeda setelah layar siap sebelum tur mulai (ms), agar tata letak dan sasaran sudah terpasang. */
export const SCREEN_TOUR_DELAY_MS = 500;

/** Keadaan yang menahan tur dari luar layar (diisi MainTabNavigator). */
export type CoachGate = {
  /** Banner persetujuan hapus project sedang tampil (Requirement 17.4). */
  bannerShown: boolean;
};

export const CoachGateContext = createContext<CoachGate>({ bannerShown: false });

/**
 * `hostOverlays`: jumlah entri OverlayStack yang didaftarkan layar pemanggilnya sendiri. Pusat Bantuan dibuka lewat
 * state di ProfileScreen dan Doc Trasher lewat state di WorkspaceScreen (FAB); keduanya terdaftar di OverlayStack
 * (back menutup sub-layar), jadi entri itu (1) tidak boleh dianggap dialog yang menghalangi tur. Dialog lain di
 * atasnya tetap menahan tur.
 */
export function useScreenTour(id: ScreenTourId, steps: CoachStep[], ready: boolean, hostOverlays = 0): void {
  const { startTour, active } = useCoachmark();
  const stack = useOverlayStackRef();
  const { bannerShown } = useContext(CoachGateContext);
  const activeRef = useRef(active !== null);
  activeRef.current = active !== null;
  const startedRef = useRef(false);

  useEffect(() => {
    if (!ready || startedRef.current) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void loadScreenSeen(id).then((seen) => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (cancelled || startedRef.current) return;
        const blocked = bannerShown || stack.count() > hostOverlays || activeRef.current;
        if (!shouldStartTour({ seen, ready, blocked })) return;
        startedRef.current = true;
        startTour(screenScope(id), steps, 'screen');
      }, SCREEN_TOUR_DELAY_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [id, steps, ready, hostOverlays, bannerShown, startTour, stack]);
}
