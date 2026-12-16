// Konteks coachmark (Phase 10, Requirement 42): registri sasaran, pengukuran, penggulir, dan status tur.
// Provider merender CoachmarkOverlay selama tur aktif. Tur selesai atau dilewati menyimpan penanda
// "sudah lihat" per menu lewat saveCoachSeen.
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Dimensions, type View } from 'react-native';

import {
  nextStep,
  isLastStep,
  resolveSteps,
  saveCoachSeen,
  type CoachStep,
  type Rect,
} from '../../utils/coachmark';
import CoachmarkOverlay from './CoachmarkOverlay';

/** Tipe instance View (di RN 0.8x `View` adalah nilai komponen, bukan tipe instance). */
export type CoachNode = React.ComponentRef<typeof View>;

export type ActiveTour = { menu: string; steps: CoachStep[]; index: number };

export type CoachmarkApi = {
  /** Daftarkan elemen sasaran. Mengembalikan fungsi untuk melepas. */
  registerTarget: (id: string, ref: React.RefObject<CoachNode | null>) => () => void;
  hasTarget: (id: string) => boolean;
  /** Ukuran sasaran di jendela lewat measureInWindow. null bila tidak terdaftar, gagal, atau berukuran 0. */
  measureTarget: (id: string) => Promise<Rect | null>;
  active: ActiveTour | null;
  /** Mulai tur. Tidak melakukan apa-apa bila tidak ada langkah yang sasarannya terdaftar atau tur lain aktif. */
  startTour: (menu: string, steps: CoachStep[]) => void;
  /**
   * Layar mendaftarkan penggulirnya: scrollTo(y) menggulir ke offset konten y, getOffset (opsional)
   * mengembalikan offset gulir saat ini. Mengembalikan fungsi untuk melepas.
   */
  registerScroller: (menu: string, scrollTo: (y: number) => void, getOffset?: () => number) => () => void;
  /** Gulir sasaran ke area terlihat bila berada di luar. Dilewati bila layar tidak punya penggulir. */
  scrollIntoView: (menu: string, targetId: string) => Promise<void>;
};

const NOOP_API: CoachmarkApi = {
  registerTarget: () => () => undefined,
  hasTarget: () => false,
  measureTarget: async () => null,
  active: null,
  startTour: () => undefined,
  registerScroller: () => () => undefined,
  scrollIntoView: async () => undefined,
};

const CoachmarkContext = createContext<CoachmarkApi>(NOOP_API);

export function useCoachmark(): CoachmarkApi {
  return useContext(CoachmarkContext);
}

/** Batas area terlihat untuk menentukan perlu menggulir (dp). */
const SCROLL_BOTTOM_RESERVE = 120;
const SCROLL_TOP_RESERVE = 60;

type Scroller = { scrollTo: (y: number) => void; getOffset?: () => number };

export default function CoachmarkProvider({ children }: { children: React.ReactNode }) {
  const targetsRef = useRef(new Map<string, React.RefObject<CoachNode | null>>());
  const scrollersRef = useRef(new Map<string, Scroller>());
  const [active, setActive] = useState<ActiveTour | null>(null);
  const activeRef = useRef<ActiveTour | null>(null);
  activeRef.current = active;

  const registerTarget = useCallback((id: string, ref: React.RefObject<CoachNode | null>) => {
    targetsRef.current.set(id, ref);
    return () => {
      // Lepas hanya bila masih ref yang sama (sasaran dengan id sama bisa terpasang ulang lebih dulu).
      if (targetsRef.current.get(id) === ref) targetsRef.current.delete(id);
    };
  }, []);

  const hasTarget = useCallback((id: string) => targetsRef.current.get(id)?.current != null, []);

  const measureTarget = useCallback(
    (id: string) =>
      new Promise<Rect | null>((resolve) => {
        const node = targetsRef.current.get(id)?.current;
        if (!node) {
          resolve(null);
          return;
        }
        try {
          node.measureInWindow((x, y, width, height) => {
            const ok = [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0;
            resolve(ok ? { x, y, width, height } : null);
          });
        } catch {
          resolve(null);
        }
      }),
    [],
  );

  const registerScroller = useCallback(
    (menu: string, scrollTo: (y: number) => void, getOffset?: () => number) => {
      const entry: Scroller = { scrollTo, getOffset };
      scrollersRef.current.set(menu, entry);
      return () => {
        if (scrollersRef.current.get(menu) === entry) scrollersRef.current.delete(menu);
      };
    },
    [],
  );

  const scrollIntoView = useCallback(
    async (menu: string, targetId: string) => {
      const scroller = scrollersRef.current.get(menu);
      if (!scroller) return;
      const rect = await measureTarget(targetId);
      if (!rect) return;
      const winHeight = Dimensions.get('window').height;
      const outside = rect.y > winHeight - SCROLL_BOTTOM_RESERVE || rect.y < SCROLL_TOP_RESERVE;
      if (!outside) return;
      const offset = scroller.getOffset?.() ?? 0;
      // Sasaran berada sekitar sepertiga dari atas layar setelah menggulir.
      scroller.scrollTo(Math.max(0, offset + rect.y - winHeight / 3));
    },
    [measureTarget],
  );

  const startTour = useCallback(
    (menu: string, steps: CoachStep[]) => {
      if (activeRef.current) return;
      const resolved = resolveSteps(steps, hasTarget);
      if (resolved.length === 0) return;
      setActive({ menu, steps: resolved, index: 0 });
    },
    [hasTarget],
  );

  const finish = useCallback(() => {
    const cur = activeRef.current;
    if (!cur) return;
    activeRef.current = null;
    setActive(null);
    void saveCoachSeen(cur.menu);
  }, []);

  const next = useCallback(() => {
    const cur = activeRef.current;
    if (!cur) return;
    if (isLastStep(cur.index, cur.steps.length)) {
      finish();
      return;
    }
    setActive({ ...cur, index: nextStep(cur.index, cur.steps.length) });
  }, [finish]);

  const api = useMemo<CoachmarkApi>(
    () => ({ registerTarget, hasTarget, measureTarget, active, startTour, registerScroller, scrollIntoView }),
    [registerTarget, hasTarget, measureTarget, active, startTour, registerScroller, scrollIntoView],
  );

  return (
    <CoachmarkContext.Provider value={api}>
      {children}
      {active ? (
        <CoachmarkOverlay
          menu={active.menu}
          steps={active.steps}
          index={active.index}
          measureTarget={measureTarget}
          scrollIntoView={scrollIntoView}
          onNext={next}
          onSkip={finish}
        />
      ) : null}
    </CoachmarkContext.Provider>
  );
}
