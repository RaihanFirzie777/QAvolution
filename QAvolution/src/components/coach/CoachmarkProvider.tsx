// Konteks coachmark (Phase 10, Requirement 42): registri sasaran, pengukuran, penggulir, dan status tur.
// Provider merender CoachmarkOverlay selama tur aktif. Tur selesai atau dilewati menyimpan penanda
// "sudah lihat" lewat saveTourSeen (per menu: v1 dan v2, atau hanya v2 untuk "Fitur baru"; per layar untuk tur mini).
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Dimensions, type View } from 'react-native';
import {
  coachScrollOffset,
  nextStep,
  isLastStep,
  resolveSteps,
  saveTourSeen,
  type CoachStep,
  type CoachViewport,
  type Rect,
  type TourKind,
} from '../../utils/coachmark';
import { createActionTracker, pollUntil, type ActionTracker, type CoachAction, type CoachActions } from '../../utils/coachActions';
import CoachmarkOverlay from './CoachmarkOverlay';

/** Tipe instance View (di RN 0.8x `View` adalah nilai komponen, bukan tipe instance). */
export type CoachNode = React.ComponentRef<typeof View>;

export type ActiveTour = { menu: string; steps: CoachStep[]; index: number; kind: TourKind };

export type CoachmarkApi = {
  /** Daftarkan elemen sasaran. Mengembalikan fungsi untuk melepas. */
  registerTarget: (id: string, ref: React.RefObject<CoachNode | null>) => () => void;
  hasTarget: (id: string) => boolean;
  /** Ukuran sasaran di jendela lewat measureInWindow. null bila tidak terdaftar, gagal, atau berukuran 0. */
  measureTarget: (id: string) => Promise<Rect | null>;
  active: ActiveTour | null;
  /**
   * Mulai tur. Tidak melakukan apa-apa bila tidak ada langkah yang sasarannya terdaftar atau tur lain aktif.
   * `kind` menentukan penanda yang disimpan saat selesai atau dilewati (full: v1 dan v2, whatsNew: v2, screen: per layar).
   * Untuk tur layar, `menu` adalah screenScope(id).
   */
  startTour: (menu: string, steps: CoachStep[], kind?: TourKind) => void;
  /**
   * Layar mendaftarkan penggulirnya: scrollTo(y) menggulir ke offset konten y, getOffset (opsional)
   * mengembalikan offset gulir saat ini. Mengembalikan fungsi untuk melepas.
   */
  registerScroller: (
    menu: string,
    scrollTo: (y: number) => void,
    getOffset?: () => number,
    measureViewport?: () => Promise<CoachViewport | null>,
  ) => () => void;
  /**
   * Gulir sasaran ke area terlihat. Sasaran tinggi digulir sampai bagian atasnya tepat di bawah AppBar.
   * Dilewati bila layar tidak punya penggulir.
   */
  scrollIntoView: (menu: string, targetId: string) => Promise<void>;
  /**
   * Batas area aman sorotan di jendela: atas = bawah AppBar (atas area gulir), bawah = atas tab bar.
   * Batas yang tidak terukur bernilai null.
   */
  measureBounds: (menu: string) => Promise<{ top: number | null; bottom: number | null }>;
  /**
   * Layar mendaftarkan aksi untuk langkah before/after (mis. Dashboard: openMenu, closeMenu). Mengembalikan fungsi
   * untuk melepas (panggil saat layar unmount).
   */
  registerCoachActions: (menu: string, actions: CoachActions) => () => void;
};

const NOOP_API: CoachmarkApi = {
  registerTarget: () => () => undefined,
  hasTarget: () => false,
  measureTarget: async () => null,
  active: null,
  startTour: () => undefined,
  registerScroller: () => () => undefined,
  scrollIntoView: async () => undefined,
  measureBounds: async () => ({ top: null, bottom: null }),
  registerCoachActions: () => () => undefined,
};

const CoachmarkContext = createContext<CoachmarkApi>(NOOP_API);

export function useCoachmark(): CoachmarkApi {
  return useContext(CoachmarkContext);
}

/** Batas cadangan area terlihat (dp) bila area gulir atau tab bar tidak terukur. */
const SCROLL_BOTTOM_RESERVE = 120;
const SCROLL_TOP_FALLBACK = 100;
/** Id sasaran item tab bar, dipakai untuk mengukur atas tab bar. */
const TAB_BAR_PROBE = 'tab.dashboard';

type Scroller = {
  scrollTo: (y: number) => void;
  getOffset?: () => number;
  measureViewport?: () => Promise<CoachViewport | null>;
};

export default function CoachmarkProvider({ children }: { children: React.ReactNode }) {
  const targetsRef = useRef(new Map<string, React.RefObject<CoachNode | null>>());
  const scrollersRef = useRef(new Map<string, Scroller>());
  const actionsRef = useRef(new Map<string, CoachActions>());
  const trackerRef = useRef<ActionTracker | null>(null);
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
    (
      menu: string,
      scrollTo: (y: number) => void,
      getOffset?: () => number,
      measureViewport?: () => Promise<CoachViewport | null>,
    ) => {
      const entry: Scroller = { scrollTo, getOffset, measureViewport };
      scrollersRef.current.set(menu, entry);
      return () => {
        if (scrollersRef.current.get(menu) === entry) scrollersRef.current.delete(menu);
      };
    },
    [],
  );

  const registerCoachActions = useCallback((menu: string, actions: CoachActions) => {
    actionsRef.current.set(menu, actions);
    return () => {
      if (actionsRef.current.get(menu) === actions) actionsRef.current.delete(menu);
    };
  }, []);

  const measureBounds = useCallback(
    async (menu: string) => {
      const scroller = scrollersRef.current.get(menu);
      const viewport = scroller?.measureViewport ? await scroller.measureViewport() : null;
      const tab = await measureTarget(TAB_BAR_PROBE);
      let bottom = viewport ? viewport.bottom : null;
      if (tab) bottom = bottom === null ? tab.y : Math.min(bottom, tab.y);
      return { top: viewport ? viewport.top : null, bottom };
    },
    [measureTarget],
  );

  const scrollIntoView = useCallback(
    async (menu: string, targetId: string) => {
      const scroller = scrollersRef.current.get(menu);
      if (!scroller) return;
      const rect = await measureTarget(targetId);
      if (!rect) return;
      const bounds = await measureBounds(menu);
      const winHeight = Dimensions.get('window').height;
      const viewport: CoachViewport = {
        top: bounds.top ?? SCROLL_TOP_FALLBACK,
        bottom: bounds.bottom ?? winHeight - SCROLL_BOTTOM_RESERVE,
      };
      const next = coachScrollOffset(rect, viewport, scroller.getOffset?.() ?? 0);
      if (next !== null) scroller.scrollTo(next);
    },
    [measureTarget, measureBounds],
  );

  const startTour = useCallback(
    (menu: string, steps: CoachStep[], kind: TourKind = 'full') => {
      if (activeRef.current) return;
      const actions = actionsRef.current.get(menu);
      const resolved = resolveSteps(steps, hasTarget, (a) => !!actions?.[a]);
      if (resolved.length === 0) return;
      const run = (a: CoachAction) => actionsRef.current.get(menu)?.[a]?.();
      trackerRef.current = createActionTracker({
        run,
        waitTarget: (id) => pollUntil(async () => (await measureTarget(id)) !== null),
      });
      setActive({ menu, steps: resolved, index: 0, kind });
    },
    [hasTarget, measureTarget],
  );

  // Selesai, dilewati, atau ditutup (back sistem): balik aksi yang masih terbuka (mis. tutup Menu_New_Project).
  const finish = useCallback(() => {
    const cur = activeRef.current;
    if (!cur) return;
    activeRef.current = null;
    const tracker = trackerRef.current;
    trackerRef.current = null;
    const last = cur.steps[cur.index];
    if (tracker && last) tracker.leave(last);
    tracker?.teardown();
    setActive(null);
    void saveTourSeen(cur.menu, cur.kind);
  }, []);

  const next = useCallback(() => {
    const cur = activeRef.current;
    if (!cur) return;
    if (isLastStep(cur.index, cur.steps.length)) {
      finish();
      return;
    }
    const prev = cur.steps[cur.index];
    if (prev) trackerRef.current?.leave(prev);
    setActive({ ...cur, index: nextStep(cur.index, cur.steps.length) });
  }, [finish]);

  const prepare = useCallback(async (step: CoachStep) => {
    await trackerRef.current?.enter(step);
  }, []);

  const api = useMemo<CoachmarkApi>(
    () => ({
      registerTarget,
      hasTarget,
      measureTarget,
      active,
      startTour,
      registerScroller,
      scrollIntoView,
      measureBounds,
      registerCoachActions,
    }),
    [registerTarget, hasTarget, measureTarget, active, startTour, registerScroller, scrollIntoView, measureBounds, registerCoachActions],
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
          measureBounds={measureBounds}
          prepare={prepare}
          onNext={next}
          onSkip={finish}
        />
      ) : null}
    </CoachmarkContext.Provider>
  );
}
