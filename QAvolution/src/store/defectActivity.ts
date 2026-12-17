// src/store/defectActivity.ts
// Phase 10 task 45.1 (Requirement 44): aktivitas Defect Tracker di Recent History.
//
// Fungsi murni tanpa React dan tanpa impor native. recordDefectActivity mengembalikan state baru
// dan tidak mengubah state masukan. Tanpa produk aktif, state masukan dikembalikan apa adanya
// (Requirement 44.5). Entri disimpan per produk (asumsi A39).

import type { Activity, ActivityType, AppState } from '../types/workspace';
import type { IdSeed } from '../utils/ids';
import { allIds, freshIds } from './scenario';

/** Tiga jenis entri Recent History untuk aksi tiket Jira (Requirement 44.1 sampai 44.3). */
export const DEFECT_ACTIVITY_TYPES = [
  'Create defect ticket',
  'Update defect ticket',
  'Delete defect ticket',
] as const satisfies readonly ActivityType[];

export type DefectActivityType = (typeof DEFECT_ACTIVITY_TYPES)[number];

const SEPARATOR = ' · ';

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Deskripsi satu tiket: `<KEY> · <judul>`. Judul kosong menyisakan KEY saja. */
export function ticketActivityDescription(key: string, summary: string): string {
  const k = squash(key);
  const s = squash(summary);
  return s === '' ? k : `${k}${SEPARATOR}${s}`;
}

/** Deskripsi pembuatan massal: `<n> tiket · <KEY Jira Task>`. KEY kosong menyisakan `<n> tiket`. */
export function bulkCreateActivityDescription(count: number, taskKey: string): string {
  const k = squash(taskKey);
  return k === '' ? `${count} tiket` : `${count} tiket${SEPARATOR}${k}`;
}

/**
 * Deskripsi entri Create untuk satu aksi pembuatan (Requirement 44.1). Satu tiket memakai
 * `<KEY> · <judul>`, lebih dari satu memakai `<n> tiket · <KEY Jira Task>`.
 * Mengembalikan null bila tidak ada tiket yang berhasil dibuat (tidak dicatat, Requirement 44.4).
 */
export function createActivityDescription(
  created: readonly { key: string; summary: string }[],
  taskKey: string,
): string | null {
  if (created.length === 0) return null;
  if (created.length === 1) return ticketActivityDescription(created[0].key, created[0].summary);
  return bulkCreateActivityDescription(created.length, taskKey);
}

/**
 * Menambah satu Activity ke produk `productId`. Mengembalikan state masukan bila `productId`
 * kosong atau null (tidak ada produk aktif). Id baru dijamin tidak bentrok dengan id yang ada.
 */
export function recordDefectActivity(
  state: AppState,
  productId: string | null,
  type: DefectActivityType,
  description: string,
  at: Date,
  seed: IdSeed,
): AppState {
  if (productId === null || productId === '') return state;
  const [activityId] = freshIds(['ACT'], seed, allIds(state));
  const activity: Activity = {
    id: activityId,
    productId,
    type,
    description,
    createdAt: at.toISOString(),
    archived: false,
  };
  return { ...state, activities: [...state.activities, activity] };
}
