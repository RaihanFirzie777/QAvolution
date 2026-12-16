// Coachmark menu utama (Phase 10, Requirement 42). Logika murni, kecuali baca dan simpan flag
// "sudah lihat" per menu lewat AsyncStorage (non-rahasia, pola sama dengan utils/onboarding.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Id menu sama dengan MainTab di navigation/MainTabBar. */
export const COACH_MENUS = ['dashboard', 'workspace', 'history', 'profil'] as const;
export type CoachMenu = (typeof COACH_MENUS)[number];

export type CoachStep = {
  id: string;
  /** Id CoachTarget yang disorot. null = kartu di tengah tanpa sorotan. */
  targetId: string | null;
  titleKey: string;
  bodyKey: string;
  /** Gulir sasaran ke area terlihat sebelum diukur. */
  scroll?: boolean;
};

export type Rect = { x: number; y: number; width: number; height: number };
export type CoachWindow = { width: number; height: number; top: number; bottom: number };
export type CoachCardSize = { width: number; height: number };
export type CardPlacement = { top: number; left: number; placement: 'above' | 'below' | 'center'; arrowX?: number };

export const COACH_CARD_MARGIN = 16;

export function coachKey(menu: string): string {
  return `qavolution.coach.${menu}.v1`;
}

/** Gagal membaca dianggap sudah lihat, supaya tur tidak mengganggu (Requirement 42.6). */
export async function loadCoachSeen(menu: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(coachKey(menu))) === 'true';
  } catch {
    return true;
  }
}

export async function saveCoachSeen(menu: string): Promise<void> {
  try {
    await AsyncStorage.setItem(coachKey(menu), 'true');
  } catch {
    // Gagal menyimpan flag tidak boleh mengganggu aplikasi.
  }
}

/** Indeks langkah berikutnya, berhenti di langkah terakhir. */
export function nextStep(i: number, count: number): number {
  if (count < 1) return 0;
  const cur = Number.isFinite(i) ? Math.trunc(i) : 0;
  return Math.min(Math.max(cur + 1, 0), count - 1);
}

export function isLastStep(i: number, count: number): boolean {
  return count >= 1 && i >= count - 1;
}

export function stepLabelVars(i: number, count: number): { n: number; total: number } {
  return { n: i + 1, total: count };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

/**
 * Posisi kartu: di bawah sasaran bila muat, selain itu di atas bila muat, selain itu di tengah.
 * left dijepit agar kartu di dalam layar dengan margin 16 (selama kartu muat).
 */
export function placeCard(
  target: Rect | null,
  win: CoachWindow,
  card: CoachCardSize,
  gap = 12,
): CardPlacement {
  const maxLeft = Math.max(COACH_CARD_MARGIN, win.width - COACH_CARD_MARGIN - card.width);
  const centerLeft = clamp((win.width - card.width) / 2, COACH_CARD_MARGIN, maxLeft);
  const centerTop = Math.max(win.top, win.top + (win.bottom - win.top - card.height) / 2);
  const center: CardPlacement = { top: centerTop, left: centerLeft, placement: 'center' };
  if (!target) return center;

  const cx = target.x + target.width / 2;
  const left = clamp(cx - card.width / 2, COACH_CARD_MARGIN, maxLeft);
  const arrowX = clamp(cx - left, 16, Math.max(16, card.width - 16));

  // Sasaran yang sebagian di luar layar bisa membuat posisi keluar batas: jepit ke area aman.
  const belowTop = Math.max(win.top, target.y + target.height + gap);
  if (belowTop + card.height <= win.bottom) return { top: belowTop, left, placement: 'below', arrowX };
  const aboveTop = target.y - gap - card.height;
  if (aboveTop >= win.top && aboveTop + card.height <= win.bottom) {
    return { top: aboveTop, left, placement: 'above', arrowX };
  }
  return center;
}

/**
 * Ubah rect dari ruang koordinat jendela (measureInWindow) ke ruang koordinat lapisan overlay,
 * dengan mengurangi posisi lapisan di jendela. Menghilangkan pergeseran setinggi status bar
 * atau offset lain saat lapisan tidak berawal di (0,0) jendela. Origin tidak valid dianggap (0,0).
 */
export function toLocalRect(rect: Rect, origin: { x: number; y: number } | null): Rect {
  const ox = origin && Number.isFinite(origin.x) ? origin.x : 0;
  const oy = origin && Number.isFinite(origin.y) ? origin.y : 0;
  return { x: rect.x - ox, y: rect.y - oy, width: rect.width, height: rect.height };
}

/** Sasaran diperbesar dengan padding dan dijepit ke layar. */
export function highlightRect(target: Rect, win: CoachWindow, pad = 6): Rect {
  const x0 = clamp(target.x - pad, 0, win.width);
  const y0 = clamp(target.y - pad, 0, win.height);
  const x1 = clamp(target.x + target.width + pad, 0, win.width);
  const y1 = clamp(target.y + target.height + pad, 0, win.height);
  return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
}

/** Tur mulai tepat bila sudah dibaca dan belum dilihat, layar siap, dan tidak terhalang overlay lain. */
export function shouldStartTour(p: { seen: boolean | null; ready: boolean; blocked: boolean }): boolean {
  return p.seen === false && p.ready && !p.blocked;
}

/** Buang langkah yang sasarannya tidak terdaftar. targetId null tetap (kartu tengah). */
export function resolveSteps(steps: CoachStep[], hasTarget: (id: string) => boolean): CoachStep[] {
  return steps.filter((s) => s.targetId === null || hasTarget(s.targetId));
}
