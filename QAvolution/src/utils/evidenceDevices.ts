// Model evidence per device (Phase 9 task 52.1, Requirement 32, 33, 34).
// Fungsi murni: tanpa React dan tanpa modul native. Input tidak pernah diubah.
import { DEVICE_LABELS } from '../constants/config';
import type { EvidenceItem } from '../types/scenario';

// Tiga device tetap, diambil dari DEVICE_LABELS (Android, iOS, Huawei). Urutan ini menentukan
// urutan baris pada hasil evidenceRowsOf.
export const EVIDENCE_DEVICES: readonly string[] = DEVICE_LABELS;

// Satu baris evidence untuk satu device. Item tersusun dari kiri ke kanan sesuai urutan penambahan.
export type EvidenceRow = {
  device: string;
  items: EvidenceItem[];
};

/**
 * Menambahkan item ke baris device itu di ujung kanan. Bila baris device belum ada, baris dibuat
 * di ujung daftar baris. Hasilnya tidak pernah memuat dua baris untuk device yang sama: bila
 * input (secara tidak wajar) sudah berisi beberapa baris untuk device itu, item-nya digabung
 * ke baris pertama device tersebut. Tidak mengubah rows maupun item.
 */
export function appendEvidence(rows: readonly EvidenceRow[], device: string, item: EvidenceItem): EvidenceRow[] {
  const result: EvidenceRow[] = [];
  const slotOf = new Map<string, number>();
  for (const row of rows) {
    const slot = slotOf.get(row.device);
    if (slot === undefined) {
      slotOf.set(row.device, result.length);
      result.push({ device: row.device, items: [...row.items] });
    } else {
      result[slot].items.push(...row.items);
    }
  }
  const target = slotOf.get(device);
  if (target === undefined) {
    result.push({ device, items: [item] });
  } else {
    result[target].items.push(item);
  }
  return result;
}

/**
 * Mengelompokkan item per device. Baris untuk device tetap (EVIDENCE_DEVICES) muncul lebih dulu
 * sesuai urutan konstanta, hanya bila device itu punya item. Device di luar konstanta muncul
 * sesudahnya, urut menurut kemunculan pertama. Urutan item di dalam baris mengikuti urutan
 * di list. Tidak mengubah list.
 */
export function evidenceRowsOf(list: readonly EvidenceItem[]): EvidenceRow[] {
  const groups = new Map<string, EvidenceItem[]>();
  for (const item of list) {
    const group = groups.get(item.device);
    if (group) {
      group.push(item);
    } else {
      groups.set(item.device, [item]);
    }
  }
  const rows: EvidenceRow[] = [];
  for (const device of EVIDENCE_DEVICES) {
    const items = groups.get(device);
    if (items) rows.push({ device, items: [...items] });
  }
  groups.forEach((items, device) => {
    if (!EVIDENCE_DEVICES.includes(device)) rows.push({ device, items: [...items] });
  });
  return rows;
}
