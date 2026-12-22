// Phase 11 Part 2 task 23.1 (Requirement 15.2, 15.4, 15.8): logika murni persetujuan hapus project bersama.
// Tanpa React, tanpa jaringan, dan tidak pernah mengubah masukan: setiap fungsi yang "mengubah" mengembalikan
// salinan baru, atau objek masukan yang sama bila tidak ada yang berubah.
//
// Status permintaan (urutan pemeriksaan):
//   rejected  ada satu anggota yang menolak (final, menang atas kedaluwarsa)
//   expired   now > expiresAt (termasuk bila semua sudah setuju tetapi belum dijalankan sebelum batas waktu)
//   approved  semua anggota setuju dan belum kedaluwarsa
//   pending   selain itu
export type DeleteDecision = 'approved' | 'rejected' | 'pending';
export type DeleteRequestStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export type DeleteApproval = { name: string; decision: DeleteDecision; decidedAt?: string };

export type DeleteRequest = {
  id: string;
  projectTitle: string;
  requesterPn: string;
  requesterName: string;
  /** ISO 8601. */
  createdAt: string;
  /** ISO 8601, createdAt + DELETE_REQUEST_TTL_MS. */
  expiresAt: string;
  /** Per PN anggota (pengaju termasuk). */
  approvals: Record<string, DeleteApproval>;
};

/** Masa berlaku permintaan: 7 hari. */
export const DELETE_REQUEST_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type DeletePerson = { pn: string; name: string };
type NowLike = Date | number;

function ms(now: NowLike): number {
  return now instanceof Date ? now.getTime() : now;
}

function iso(now: NowLike): string {
  return new Date(ms(now)).toISOString();
}

function has(o: object, k: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, k);
}

/** PN tidak kosong dan bukan nama yang berbahaya sebagai kunci objek. */
function safePn(pn: string): boolean {
  return pn !== '' && pn !== '__proto__';
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Membuat permintaan baru. Pengaju otomatis `approved` (ditambahkan sebagai anggota bila belum ada di `members`);
 * anggota lain `pending`. PN dirapikan (trim) dan duplikat digabung; PN kosong dibuang.
 */
export function createDeleteRequest(
  members: readonly DeletePerson[],
  requester: DeletePerson,
  projectTitle: string,
  now: NowLike,
  id: string,
): DeleteRequest {
  const at = iso(now);
  const requesterPn = requester.pn.trim();
  const approvals: Record<string, DeleteApproval> = {};
  for (const m of members) {
    const pn = m.pn.trim();
    if (!safePn(pn) || pn === requesterPn || has(approvals, pn)) continue;
    approvals[pn] = { name: m.name, decision: 'pending' };
  }
  const known = members.find((m) => m.pn.trim() === requesterPn);
  const requesterName = requester.name !== '' ? requester.name : (known?.name ?? '');
  approvals[requesterPn] = { name: requesterName, decision: 'approved', decidedAt: at };
  return {
    id,
    projectTitle,
    requesterPn,
    requesterName,
    createdAt: at,
    expiresAt: new Date(ms(now) + DELETE_REQUEST_TTL_MS).toISOString(),
    approvals,
  };
}

/** Status permintaan pada waktu `now` (lihat aturan di kepala berkas). */
export function requestStatus(request: DeleteRequest, now: NowLike): DeleteRequestStatus {
  const entries = Object.values(request.approvals);
  if (entries.some((a) => a.decision === 'rejected')) return 'rejected';
  if (ms(now) > Date.parse(request.expiresAt)) return 'expired';
  if (entries.length > 0 && entries.every((a) => a.decision === 'approved')) return 'approved';
  return 'pending';
}

/**
 * Mencatat keputusan `pn`. Permintaan tidak berubah (objek yang sama dikembalikan) bila: pn bukan anggota, status
 * bukan pending (sudah approved, rejected, atau expired), keputusan anggota itu sudah rejected, atau keputusan
 * sama dengan yang tercatat. Anggota yang sebelumnya setuju masih dapat menolak selama permintaan pending.
 */
export function decide(
  request: DeleteRequest,
  pn: string,
  decision: 'approved' | 'rejected',
  now: NowLike,
): DeleteRequest {
  const key = typeof pn === 'string' ? pn.trim() : '';
  const current = has(request.approvals, key) ? request.approvals[key] : undefined;
  if (!current) return request;
  if (requestStatus(request, now) !== 'pending') return request;
  if (current.decision === 'rejected' || current.decision === decision) return request;
  return {
    ...request,
    approvals: { ...request.approvals, [key]: { name: current.name, decision, decidedAt: iso(now) } },
  };
}

/** true bila `pn` anggota, belum memutuskan, dan permintaan masih pending (notifikasi Setujui/Tolak). */
export function pendingFor(request: DeleteRequest, pn: string, now: NowLike): boolean {
  const key = typeof pn === 'string' ? pn.trim() : '';
  if (!has(request.approvals, key)) return false;
  return request.approvals[key].decision === 'pending' && requestStatus(request, now) === 'pending';
}

export function approvalProgress(request: DeleteRequest): { approved: number; total: number } {
  const entries = Object.values(request.approvals);
  return { approved: entries.filter((a) => a.decision === 'approved').length, total: entries.length };
}

/** Hanya pengaju, dan hanya saat status approved. */
export function canExecute(request: DeleteRequest, pn: string, now: NowLike): boolean {
  const key = typeof pn === 'string' ? pn.trim() : '';
  return key !== '' && key === request.requesterPn && requestStatus(request, now) === 'approved';
}

function validIso(v: unknown): v is string {
  return typeof v === 'string' && v !== '' && !Number.isNaN(Date.parse(v));
}

/**
 * Membersihkan nilai properti `qav.delete` dari Confluence. null bila bukan bentuk permintaan yang valid
 * (id, pengaju, waktu ISO, dan sedikitnya satu persetujuan). Keputusan yang tidak dikenal dianggap pending.
 */
export function normalizeDeleteRequest(v: unknown): DeleteRequest | null {
  if (!isRecord(v)) return null;
  if (typeof v.id !== 'string' || v.id === '') return null;
  if (typeof v.requesterPn !== 'string' || v.requesterPn.trim() === '') return null;
  if (!validIso(v.createdAt) || !validIso(v.expiresAt)) return null;
  if (!isRecord(v.approvals)) return null;
  const approvals: Record<string, DeleteApproval> = {};
  for (const raw of Object.keys(v.approvals)) {
    const entry = v.approvals[raw];
    const pn = raw.trim();
    if (!safePn(pn) || !isRecord(entry) || has(approvals, pn)) continue;
    const decision: DeleteDecision =
      entry.decision === 'approved' || entry.decision === 'rejected' ? entry.decision : 'pending';
    const item: DeleteApproval = { name: typeof entry.name === 'string' ? entry.name : '', decision };
    if (validIso(entry.decidedAt)) item.decidedAt = entry.decidedAt;
    approvals[pn] = item;
  }
  if (Object.keys(approvals).length === 0) return null;
  return {
    id: v.id,
    projectTitle: typeof v.projectTitle === 'string' ? v.projectTitle : '',
    requesterPn: v.requesterPn.trim(),
    requesterName: typeof v.requesterName === 'string' ? v.requesterName : '',
    createdAt: v.createdAt,
    expiresAt: v.expiresAt,
    approvals,
  };
}
