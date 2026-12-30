// Coachmark menu utama (Phase 10, Requirement 42). Logika murni, kecuali baca dan simpan flag
// "sudah lihat" per menu lewat AsyncStorage (non-rahasia, pola sama dengan utils/onboarding.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CoachAction } from './coachActions';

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
  /** Aksi layar sebelum langkah diukur (mis. buka Menu_New_Project). Langkah dengan before tetap dipakai walau sasarannya belum terpasang. */
  before?: CoachAction;
  /** Aksi layar setelah langkah ditinggalkan (mis. tutup Menu_New_Project). */
  after?: CoachAction;
};

export type Rect = { x: number; y: number; width: number; height: number };
export type CoachWindow = { width: number; height: number; top: number; bottom: number };
export type CoachCardSize = { width: number; height: number };
export type CardPlacement = { top: number; left: number; placement: 'above' | 'below' | 'center'; arrowX?: number };

export const COACH_CARD_MARGIN = 16;

/**
 * Versi penanda tur lengkap menu yang langkahnya berubah (Phase 12 Part 2, Requirement 57.2). Menu yang tidak
 * tercantum memakai versi 1. Menaikkan versi membuat pengguna lama melihat tur lengkap menu itu sekali lagi; penanda
 * versi lama dibiarkan.
 */
export const MENU_TOUR_VERSIONS: Partial<Record<CoachMenu, number>> = {
  history: 2,
};

/**
 * Penanda tur lengkap menu (dan tur mini lingkup lain, mis. `history.fab`): `qavolution.coach.<menu>.v1`. Menu dengan
 * versi lebih dari 1 memakai `qavolution.coach.<menu>.full.v<versi>` agar tidak bertabrakan dengan penanda
 * "Fitur baru" `coachKeyV2(menu)` (`.v2`).
 */
export function coachKey(menu: string): string {
  const version = MENU_TOUR_VERSIONS[menu as CoachMenu] ?? 1;
  return version > 1 ? `qavolution.coach.${menu}.full.v${version}` : `qavolution.coach.${menu}.v1`;
}

// ---------- Phase 11 Part 2 task 25.1 (Requirement 17): tur "Fitur baru" dan tur layar ----------

/** Menu yang punya tur "Fitur baru" (penanda v2). */
export const WHATS_NEW_MENUS = ['dashboard', 'profil'] as const;

export function hasWhatsNew(menu: string): boolean {
  return (WHATS_NEW_MENUS as readonly string[]).includes(menu);
}

/** Penanda "Fitur baru" per menu: `qavolution.coach.<menu>.v2` (Requirement 17.1). */
export function coachKeyV2(menu: string): string {
  return `qavolution.coach.${menu}.v2`;
}

/** Penanda Fitur baru Dashboard (Menu_New_Project): qavolution.coach.dashboard.v3 (Requirement 24). */
export function coachKeyV3(menu: string): string {
  return `qavolution.coach.${menu}.v3`;
}

/** Layar baru yang punya tur mini sendiri (Requirement 17.2). */
export const SCREEN_TOUR_IDS = [
  'help',
  'trasher',
  'shareImport',
  'restoreImport',
  'projectDetail',
  // Alur scenario (Phase 11 Part 3 findings): form project Manual, Generate, editor, dan testing (run). Phase 13 Draft
  // Redesign (Requirement 96.1): tur review dihapus bersama layarnya.
  'newProject',
  'projectImport',
  'editor',
  'run',
  // Phase 11 Part 4 (Requirement 29.4): layar SQA Generate dari FAB Workspace.
  'sqaGenerate',
  // Phase 11 Part 4 (Requirement 30.3): tur lanjutan Pusat Bantuan (bagian sesudah lima bagian pertama).
  'helpMore',
] as const;
export type ScreenTourId = (typeof SCREEN_TOUR_IDS)[number];

/** Lingkup tur layar: dipakai sebagai "menu" pada CoachmarkProvider (penggulir dan batas area) dan penanda. */
export function screenScope(id: string): string {
  return `screen.${id}`;
}

/**
 * Versi penanda tur layar yang langkahnya berubah (Phase 12, Requirement 39.2). Layar yang tidak tercantum memakai
 * versi 1. Menaikkan versi membuat pengguna lama melihat tur layar itu sekali lagi; penanda versi lama dibiarkan.
 */
export const SCREEN_TOUR_VERSIONS: Partial<Record<ScreenTourId, number>> = {
  // Phase 13 (Requirement 80.5): tata letak baru Detail Project (ringkasan, tombol split, Jira, Collaborators, Hapus).
  // Phase 13 Part 2 (Requirement 89.3): ⋮ di header, chip, dan Recent Activity.
  projectDetail: 4,
  // Phase 12 Part 2 (Requirement 57.7): langkah Jira Task (np.jiraTask) ditambahkan di form New Project.
  newProject: 2,
  // Phase 13 (Requirement 80.5): langkah card link (run.link) dihapus dari tur Continue Testing.
  // Phase 13 Part 2 (Requirement 89.3): langkah pencarian dan filter (run.search).
  run: 3,
  // Phase 13 Draft Redesign (Requirement 96.1): ⋮ di header dan tombol Approve & Continue di bawah.
  editor: 2,
};

/** Penanda per layar: `qavolution.coach.screen.<id>.v<versi>` (Requirement 17.2, 39.2), versi bawaan 1. */
export function screenCoachKey(id: string): string {
  const version = SCREEN_TOUR_VERSIONS[id as ScreenTourId] ?? 1;
  return `qavolution.coach.${screenScope(id)}.v${version}`;
}

const SCREEN_SCOPE_PREFIX = 'screen.';

/** full = tur lengkap, whatsNew = hanya langkah fitur baru, screen = tur mini satu layar. */
export type TourKind = 'full' | 'whatsNew' | 'screen';
export type TourPlan = 'full' | 'whatsNew' | 'none';

/**
 * Keputusan tur menu dari penanda yang sudah dibaca (null = belum terbaca, tidak memulai apa pun).
 * Belum v1: tur lengkap (sudah memuat langkah baru). Sudah v1 tetapi belum melihat `Fitur baru` menu itu
 * (Dashboard: v3, menu lain: v2): hanya langkah baru. Selain itu tidak ada tur (Requirement 17.1, 24).
 */
export function planTour(p: {
  menu: string;
  seenV1: boolean | null;
  seenV2: boolean | null;
  seenV3?: boolean | null;
}): TourPlan {
  if (p.seenV1 === null) return 'none';
  if (!p.seenV1) return 'full';
  if (!hasWhatsNew(p.menu)) return 'none';
  const seenNew = p.menu === 'dashboard' ? (p.seenV3 ?? true) : p.seenV2;
  return seenNew === false ? 'whatsNew' : 'none';
}

/** Kunci penanda yang disimpan saat tur selesai atau dilewati. Tur lengkap menyimpan v1, v2 (dan v3 untuk Dashboard). */
export function tourSaveKeys(menu: string, kind: TourKind): string[] {
  if (kind === 'screen') {
    // Lingkup tur layar (`screen.<id>`) memakai penanda berversi; tur mini lain (dashboard.menu, workspace.fab) tetap v1.
    if (menu.startsWith(SCREEN_SCOPE_PREFIX)) return [screenCoachKey(menu.slice(SCREEN_SCOPE_PREFIX.length))];
    return [coachKey(menu)];
  }
  if (!hasWhatsNew(menu)) return [coachKey(menu)];
  const extra = menu === 'dashboard' ? [coachKeyV2(menu), coachKeyV3(menu)] : [coachKeyV2(menu)];
  return kind === 'whatsNew' ? extra : [coachKey(menu), ...extra];
}

async function readFlag(key: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key)) === 'true';
  } catch {
    return true;
  }
}

/** Gagal membaca dianggap sudah lihat, supaya tur tidak mengganggu (Requirement 42.6). */
export async function loadCoachSeen(menu: string): Promise<boolean> {
  return readFlag(coachKey(menu));
}

/** Penanda "Fitur baru" menu. Gagal membaca dianggap sudah lihat. */
export async function loadCoachSeenV2(menu: string): Promise<boolean> {
  return readFlag(coachKeyV2(menu));
}

/** Penanda Fitur baru Dashboard (v3). Gagal membaca dianggap sudah lihat. */
export async function loadCoachSeenV3(menu: string): Promise<boolean> {
  return readFlag(coachKeyV3(menu));
}

/** Penanda tur layar. Gagal membaca dianggap sudah lihat. */
export async function loadScreenSeen(id: string): Promise<boolean> {
  return readFlag(screenCoachKey(id));
}

export async function saveCoachSeen(menu: string): Promise<void> {
  try {
    await AsyncStorage.setItem(coachKey(menu), 'true');
  } catch {
    // Gagal menyimpan flag tidak boleh mengganggu aplikasi.
  }
}

/** Simpan penanda sesuai jenis tur. Galat penyimpanan ditelan per kunci. */
export async function saveTourSeen(menu: string, kind: TourKind): Promise<void> {
  for (const key of tourSaveKeys(menu, kind)) {
    try {
      await AsyncStorage.setItem(key, 'true');
    } catch {
      // Gagal menyimpan flag tidak boleh mengganggu aplikasi.
    }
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
 * Posisi kartu: di bawah sasaran bila muat, selain itu di atas bila muat, selain itu di tepi area pada
 * sisi dengan ruang terluas. Tanpa sasaran: di tengah.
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
  // Tidak ada sisi yang cukup lega (sasaran hampir memenuhi area): tempel kartu di tepi area pada sisi
  // dengan ruang terluas, supaya hanya sebagian kecil sorotan yang tertutup (bukan di tengah sorotan).
  const spaceBelow = win.bottom - (target.y + target.height);
  const spaceAbove = target.y - win.top;
  if (spaceBelow >= spaceAbove) {
    return { top: Math.max(win.top, win.bottom - card.height), left, placement: 'below', arrowX };
  }
  return { top: win.top, left, placement: 'above', arrowX };
}

/** Batas vertikal area terlihat, dalam koordinat jendela. */
export type CoachViewport = { top: number; bottom: number };

/**
 * Jepit rect ke area: hasil selalu di dalam area (irisan rect dan area, bisa berukuran 0 bila tidak
 * beririsan). Rect yang sudah di dalam area dikembalikan tanpa perubahan.
 */
export function clampRectToArea(rect: Rect, area: Rect): Rect {
  const aw = Math.max(0, area.width);
  const ah = Math.max(0, area.height);
  const rw = Math.max(0, rect.width);
  const rh = Math.max(0, rect.height);
  const inside =
    rect.x >= area.x && rect.y >= area.y && rect.x + rw <= area.x + aw && rect.y + rh <= area.y + ah;
  if (inside) return { x: rect.x, y: rect.y, width: rw, height: rh };
  const x0 = clamp(rect.x, area.x, area.x + aw);
  const y0 = clamp(rect.y, area.y, area.y + ah);
  const x1 = clamp(rect.x + rw, area.x, area.x + aw);
  const y1 = clamp(rect.y + rh, area.y, area.y + ah);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * Area aman sorotan: lebar penuh, dari bawah AppBar sampai atas tab bar. Batas yang tidak terukur
 * (null, bukan angka, atau area terbalik) diganti nilai cadangan.
 */
export function safeAreaRect(
  width: number,
  measured: { top: number | null; bottom: number | null },
  fallback: CoachViewport,
): Rect {
  const top = measured.top !== null && Number.isFinite(measured.top) ? measured.top : fallback.top;
  const bottom = measured.bottom !== null && Number.isFinite(measured.bottom) ? measured.bottom : fallback.bottom;
  const v = bottom > top ? { top, bottom } : fallback;
  return { x: 0, y: v.top, width, height: Math.max(0, v.bottom - v.top) };
}

/**
 * Offset gulir baru agar sasaran terlihat. Sasaran tinggi (>= 40% area terlihat) selalu digulir sampai
 * bagian atasnya tepat di bawah AppBar (jarak gap). Sasaran pendek hanya digulir bila tidak terlihat
 * penuh, ke sekitar sepertiga area. null = tidak perlu menggulir.
 */
export function coachScrollOffset(rect: Rect, viewport: CoachViewport, offset: number, gap = 8): number | null {
  const vpH = viewport.bottom - viewport.top;
  if (!(vpH > 0)) return null;
  const tall = rect.height >= vpH * 0.4;
  let desiredY: number;
  if (tall) {
    desiredY = viewport.top + gap;
  } else {
    const visible = rect.y >= viewport.top && rect.y + rect.height <= viewport.bottom;
    if (visible) return null;
    desiredY = viewport.top + vpH / 3;
  }
  const delta = rect.y - desiredY;
  if (Math.abs(delta) < 1) return null;
  return Math.max(0, offset + delta);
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

/**
 * Tur `scope` berakhir (selesai, dilewati, atau ditutup back) pada perubahan lingkup tur aktif dari `scope` ke lingkup
 * lain atau tanpa tur (null).
 */
export function tourEnded(prevMenu: string | null, nextMenu: string | null, scope: string): boolean {
  return prevMenu === scope && nextMenu !== scope;
}

/**
 * Tur lanjutan (mis. `helpMore` sesudah `help`, Requirement 30.3) siap dimulai bila tur pertama sudah dilihat sebelum
 * layar dibuka (`firstSeenAtOpen` true; null = belum terbaca) atau berakhir pada pembukaan yang sama, dan tidak ada tur
 * yang sedang berjalan. Penanda tur lanjutan sendiri dan penghalang lain (dialog, overlay, banner) tetap diperiksa
 * useScreenTour.
 */
export function followUpTourReady(p: { firstSeenAtOpen: boolean | null; firstEnded: boolean; tourActive: boolean }): boolean {
  if (p.tourActive) return false;
  return p.firstSeenAtOpen === true || p.firstEnded;
}

/** Buang langkah yang sasarannya tidak terdaftar. targetId null tetap (kartu tengah). */
export function resolveSteps(
  steps: CoachStep[],
  hasTarget: (id: string) => boolean,
  hasAction: (a: CoachAction) => boolean = () => false,
): CoachStep[] {
  // Langkah dengan before yang aksinya terdaftar tetap dipakai: sasarannya baru terpasang setelah aksi (mis. item menu).
  return steps.filter((s) => s.targetId === null || hasTarget(s.targetId) || (!!s.before && hasAction(s.before)));
}
