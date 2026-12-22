// src/store/projectActivity.ts
// Phase 11 Part 3 findings: stempel interaksi terakhir project (`lastActivityAt`) dan daftar project terbaru
// untuk Dashboard.
//
// Fungsi murni tanpa React. Bila tidak ada perubahan (project tidak ada, waktu rusak, stempel masih baru),
// state yang sama dikembalikan, sehingga store tidak menyimpan ulang tanpa perlu.

import type { Project } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { activityStampOf, compareProjectsByActivity } from './scenario';

/** Jumlah baris tabel project terbaru di Dashboard. */
export const RECENT_PROJECTS_LIMIT = 3;

/** Stempel baru yang jaraknya kurang dari ini dari stempel sebelumnya diabaikan, agar tidak menulis storage berulang. */
export const TOUCH_MIN_INTERVAL_MS = 3000;

/** Millis dari `Date` atau string ISO; null bila tidak valid. */
function millisOf(value: Date | string): number | null {
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Mencatat interaksi user (buka atau ubah) pada project. Berlaku untuk semua status, termasuk Completed.
 * State yang sama dikembalikan bila project tidak ada, `now` tidak valid, atau stempel yang ada kurang dari
 * TOUCH_MIN_INTERVAL_MS lebih lama (atau lebih baru) dari `now`.
 */
export function touchProject(state: AppState, projectId: string, now: Date | string): AppState {
  const at = millisOf(now);
  if (at === null) return state;
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return state;
  const current = Date.parse(activityStampOf(project));
  if (Number.isFinite(current) && Math.abs(at - current) < TOUCH_MIN_INTERVAL_MS) return state;
  const stamp = new Date(at).toISOString();
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, lastActivityAt: stamp } : p)),
  };
}

/**
 * Project terbaru produk itu (semua status), berdasarkan interaksi terakhir. Seri diurutkan id menurun.
 * Dipotong `limit` (bawaan 3).
 */
export function recentProjects(state: AppState, productId: string, limit: number = RECENT_PROJECTS_LIMIT): Project[] {
  const count = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 0;
  return state.projects
    .filter((p) => p.productId === productId)
    .sort(compareProjectsByActivity)
    .slice(0, count);
}
