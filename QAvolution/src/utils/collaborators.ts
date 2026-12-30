// src/utils/collaborators.ts
// Phase 11 Part 2 task 21.1 (Requirement 13.2, 13.3, 13.4): fungsi murni daftar collaborator.
//   - attributeVersions: mencocokkan pengubah tiap versi halaman SC ke collaborator (terakhir mengubah, jumlah).
//   - sanitizeCollaborators dan sanitasi cache lain: dipakai workspaceStorage (isi rusak dibuang, state tidak ditolak).
//   - collaboratorRows dan collaboratorSummary: bentuk tampilan untuk components/CollaboratorList.
// Tanpa React dan tanpa jaringan. Tidak pernah melempar dan tidak mengubah masukan.
import type { Project, ProjectCollaborator, ScLastEditor, ScOtherEdits } from '../types/scenario';
import { formatPageDate } from './confluenceBody';

/** Bentuk minimum anggota (CollabMember dari properti `qav.collab` maupun ProjectCollaborator). */
export type MemberLike = {
  pn: string;
  name: string;
  role: 'creator' | 'collaborator';
  joinedAt: string;
  lastEditAt?: string;
  editCount?: number;
};

/** Bentuk minimum satu versi halaman (PageVersion dari ConfluenceClient.getPageVersions). */
export type VersionLike = {
  number: number;
  by: { displayName: string | null; username: string | null };
  when: string;
};

// ---------- Pencocokan identitas ----------

/** Huruf kecil, tanpa aksen, tanpa karakter lebar nol, tanpa spasi. Nilai bukan string menjadi ''. */
export function normalizeIdentity(value: unknown): string {
  if (typeof value !== 'string') return '';
  let text = value;
  try {
    text = text.normalize('NFD');
  } catch {
    // mesin tanpa normalize: lanjut tanpa pelucutan aksen
  }
  return text
    .replace(/[\u0300-\u036f\u200b-\u200d\ufeff]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

/** Sama seperti normalizeIdentity, ditambah nol di depan dibuang bila seluruhnya angka (PN "0012" = "12"). */
function normalizeId(value: unknown): string {
  const key = normalizeIdentity(value);
  return /^\d+$/.test(key) ? key.replace(/^0+(?=\d)/, '') : key;
}

type By = { displayName?: unknown; username?: unknown } | null | undefined;

/**
 * Indeks anggota yang cocok dengan pengubah, atau -1. Urutan prioritas (yang paling spesifik dahulu):
 * username = PN, nama tampilan = nama, username = nama, nama tampilan = PN. Anggota pertama menang bila kembar.
 */
function matchMember(keys: ReadonlyArray<{ pn: string; name: string }>, by: By): number {
  const displayName = normalizeIdentity(by?.displayName);
  const username = normalizeIdentity(by?.username);
  const displayId = normalizeId(by?.displayName);
  const usernameId = normalizeId(by?.username);
  const tries: Array<(k: { pn: string; name: string }) => boolean> = [
    (k) => usernameId !== '' && k.pn !== '' && usernameId === k.pn,
    (k) => displayName !== '' && k.name !== '' && displayName === k.name,
    (k) => username !== '' && k.name !== '' && username === k.name,
    (k) => displayId !== '' && k.pn !== '' && displayId === k.pn,
  ];
  for (const test of tries) {
    const index = keys.findIndex(test);
    if (index >= 0) return index;
  }
  return -1;
}

export type VersionAttribution = {
  /** Anggota yang sama dan berurutan seperti masukan, dengan editCount (0 bila tidak ada) dan lastEditAt (bila ada). */
  members: ProjectCollaborator[];
  /** Pengubah yang tidak cocok dengan siapa pun ("Lainnya"); null bila tidak ada. */
  others: ScOtherEdits | null;
  /** Pengubah versi terbaru, untuk cadangan bila riwayat tidak lengkap. null bila tidak ada versi atau tanpa nama. */
  lastEditor: (ScLastEditor & { username: string | null; pn: string | null }) | null;
  /** Jumlah versi yang dihitung. Selalu sama dengan versions.length. */
  total: number;
};

/**
 * Menghitung per collaborator kapan terakhir mengubah halaman dan jumlah versi yang dibuatnya.
 * Pencocokan mengabaikan huruf besar kecil, spasi, dan aksen (lihat matchMember). Setiap versi dihitung tepat satu
 * kali: ke satu anggota atau ke "lainnya", sehingga jumlah semua editCount ditambah others.editCount sama dengan
 * versions.length. Versi pertama (pembuatan halaman) ikut dihitung. "Terakhir" ditentukan oleh nomor versi tertinggi.
 */
export function attributeVersions(
  members: readonly MemberLike[],
  versions: readonly VersionLike[],
): VersionAttribution {
  const keys = members.map((m) => ({ pn: normalizeId(m.pn), name: normalizeIdentity(m.name) }));
  const out: ProjectCollaborator[] = members.map((m) => ({
    pn: m.pn,
    name: m.name,
    role: m.role,
    joinedAt: m.joinedAt,
    editCount: 0,
  }));
  const newestFirst = [...versions].sort((a, b) => (Number(b?.number) || 0) - (Number(a?.number) || 0));

  let othersCount = 0;
  let othersLast: string | undefined;
  for (const v of newestFirst) {
    const when = typeof v?.when === 'string' && v.when !== '' ? v.when : undefined;
    const index = matchMember(keys, v?.by);
    if (index >= 0) {
      const target = out[index];
      target.editCount = (target.editCount ?? 0) + 1;
      if (target.lastEditAt === undefined && when !== undefined) target.lastEditAt = when;
    } else {
      othersCount += 1;
      if (othersLast === undefined && when !== undefined) othersLast = when;
    }
  }

  const newest = newestFirst[0];
  const newestName = (typeof newest?.by?.displayName === 'string' ? newest.by.displayName.trim() : '') ||
    (typeof newest?.by?.username === 'string' ? newest.by.username.trim() : '');
  let lastEditor: VersionAttribution['lastEditor'] = null;
  if (newest && newestName !== '') {
    const index = matchMember(keys, newest.by);
    lastEditor = {
      name: newestName,
      at: typeof newest.when === 'string' ? newest.when : '',
      username: typeof newest.by?.username === 'string' && newest.by.username.trim() !== '' ? newest.by.username.trim() : null,
      pn: index >= 0 ? members[index].pn : null,
    };
  }

  return {
    members: out,
    others: othersCount > 0 ? { editCount: othersCount, ...(othersLast !== undefined && { lastEditAt: othersLast }) } : null,
    lastEditor,
    total: newestFirst.length,
  };
}

// ---------- Cache ----------

type BasicMember = Pick<MemberLike, 'pn' | 'name' | 'role' | 'joinedAt'>;

/** Salinan anggota ke bentuk cache, mempertahankan lastEditAt dan editCount dari `previous` (menurut PN). */
export function mergeCachedEdits(
  members: readonly BasicMember[],
  previous: readonly ProjectCollaborator[] | undefined,
): ProjectCollaborator[] {
  const before = new Map((previous ?? []).map((m) => [m.pn, m]));
  return members.map((m) => {
    const old = before.get(m.pn);
    return {
      pn: m.pn,
      name: m.name,
      role: m.role,
      joinedAt: m.joinedAt,
      ...(old?.lastEditAt !== undefined && { lastEditAt: old.lastEditAt }),
      ...(old?.editCount !== undefined && { editCount: old.editCount }),
    };
  });
}

/**
 * Memastikan pembuat (dari `qav.share`) ada di daftar sebagai 'creator' di urutan pertama, dan peran 'creator'
 * hanya dimiliki PN pembuat. Tanpa info pembuat daftar tidak diubah. Mengembalikan array baru.
 */
export function withCreator(
  members: readonly BasicMember[],
  creator: { pn: string; name: string } | null,
): BasicMember[] {
  if (!creator || creator.pn.trim() === '') return [...members];
  const creatorPn = creator.pn.trim();
  const list: BasicMember[] = members.map((m) =>
    m.pn === creatorPn && m.role !== 'creator' ? { ...m, role: 'creator' as const } : m,
  );
  if (list.some((m) => m.pn === creatorPn)) return list;
  return [{ pn: creatorPn, name: creator.name, role: 'creator', joinedAt: '' }, ...list];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Cache `Project.collaborators` yang valid. Entri tanpa PN, nama, peran, atau waktu bergabung yang benar dibuang;
 * lastEditAt dan editCount yang rusak dibuang dari entrinya; PN ganda hanya yang pertama. undefined bila bukan array.
 * Selalu mengembalikan objek baru berurutan kunci tetap, sehingga perbandingan JSON antar-cache stabil.
 */
export function sanitizeCollaborators(raw: unknown): ProjectCollaborator[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: ProjectCollaborator[] = [];
  for (const item of raw as unknown[]) {
    if (!isRecord(item)) continue;
    const pn = typeof item.pn === 'string' ? item.pn.trim() : '';
    if (pn === '' || seen.has(pn)) continue;
    if (typeof item.name !== 'string' || typeof item.joinedAt !== 'string') continue;
    if (item.role !== 'creator' && item.role !== 'collaborator') continue;
    seen.add(pn);
    const entry: ProjectCollaborator = { pn, name: item.name, role: item.role, joinedAt: item.joinedAt };
    // Urutan kunci sama dengan hasil attributeVersions (editCount, lalu lastEditAt).
    if (typeof item.editCount === 'number' && Number.isInteger(item.editCount) && item.editCount >= 0) {
      entry.editCount = item.editCount;
    }
    if (typeof item.lastEditAt === 'string' && item.lastEditAt !== '') entry.lastEditAt = item.lastEditAt;
    out.push(entry);
  }
  return out;
}

export function sanitizeLastEditor(raw: unknown): ScLastEditor | undefined {
  if (!isRecord(raw) || typeof raw.name !== 'string' || raw.name.trim() === '' || typeof raw.at !== 'string') {
    return undefined;
  }
  return { name: raw.name, at: raw.at };
}

export function sanitizeOtherEdits(raw: unknown): ScOtherEdits | undefined {
  if (!isRecord(raw)) return undefined;
  const count = raw.editCount;
  if (typeof count !== 'number' || !Number.isInteger(count) || count <= 0) return undefined;
  return {
    editCount: count,
    ...(typeof raw.lastEditAt === 'string' && raw.lastEditAt !== '' && { lastEditAt: raw.lastEditAt }),
  };
}

// ---------- Tampilan ----------

/** Daftar collaborator hanya untuk project yang punya halaman SC (Requirement 13.2). */
export function showCollaborators(project: Pick<Project, 'scPage'> | null | undefined): boolean {
  return typeof project?.scPage?.pageId === 'string' && project.scPage.pageId.trim() !== '';
}

/**
 * Penyegaran satu kali saat Detail project dibuka (tanpa polling penuh). Project yang belum Completed (tertaut maupun
 * Pembuat yang sudah membagikan) sudah dijangkau sinkronisasi berkala, yang menyegarkan collaborator tiap putaran.
 * Karena sinkronisasi berhenti saat Completed, penyegaran saat dibuka hanya untuk project Completed: project tertaut,
 * atau Pembuat yang pernah dibagikan (ada kode atau cache).
 */
export function shouldRefreshCollaboratorsOnOpen(
  project: Pick<Project, 'scPage' | 'scShared' | 'status' | 'collaborators' | 'shareCode'> | null | undefined,
): boolean {
  if (!project || !showCollaborators(project)) return false;
  if (project.scShared === true) return project.status === 'Completed';
  return project.status === 'Completed' && (project.collaborators !== undefined || project.shareCode !== undefined);
}

/** "DD MMM YYYY HH:mm" lokal perangkat (sama dengan judul halaman SC). Kosong atau tidak valid: ''. */
export function formatCollabTime(iso: string | null | undefined): string {
  if (typeof iso !== 'string' || iso.trim() === '') return '';
  return Number.isNaN(new Date(iso).getTime()) ? '' : formatPageDate(iso);
}

/**
 * Phase 13 (Requirement 77.8): inisial avatar baris collaborator. Huruf pertama kata pertama dan kata terakhir dalam
 * huruf besar (satu huruf bila satu kata). Nama kosong atau hanya spasi: '?'.
 */
export function collabInitials(name: string | null | undefined): string {
  const words = typeof name === 'string' ? name.trim().split(/\s+/).filter((w) => w !== '') : [];
  if (words.length === 0) return '?';
  const first = Array.from(words[0])[0] ?? '';
  const last = words.length > 1 ? (Array.from(words[words.length - 1])[0] ?? '') : '';
  const out = `${first}${last}`.toLocaleUpperCase();
  return out === '' ? '?' : out;
}

export type CollabEditState = 'unknown' | 'none' | 'edited';

export type CollaboratorRow = {
  /** PN untuk anggota, 'others' untuk entri "Lainnya". */
  key: string;
  kind: 'member' | 'others';
  /** Nama, atau PN bila nama kosong. Kosong untuk "Lainnya" (teks "Lainnya" dari i18n). */
  name: string;
  pn: string;
  role: 'creator' | 'collaborator' | null;
  /** Waktu bergabung terformat; '' bila tidak diketahui. */
  joinedText: string;
  /** unknown: riwayat versi belum pernah terbaca. none: terbaca, tidak ada perubahan. edited: ada perubahan. */
  editState: CollabEditState;
  lastEditText: string;
  editCount: number;
};

type CollabProject = Pick<Project, 'scPage' | 'collaborators' | 'scLastEditor' | 'scOtherEdits'>;

/** Riwayat versi pernah terbaca bila ada anggota ber-editCount atau entri "Lainnya". */
export function historyKnown(project: CollabProject | null | undefined): boolean {
  if (!project) return false;
  return (project.collaborators ?? []).some((c) => c.editCount !== undefined) || project.scOtherEdits !== undefined;
}

/**
 * Baris dropdown: Pembuat lebih dulu, lalu collaborator menurut urutan cache, lalu "Lainnya" bila ada. Daftar kosong
 * bila project tidak punya halaman SC atau belum ada collaborator.
 */
export function collaboratorRows(project: CollabProject | null | undefined): CollaboratorRow[] {
  if (!project || !showCollaborators(project)) return [];
  const known = historyKnown(project);
  const members = [...(project.collaborators ?? [])];
  const ordered = [...members.filter((m) => m.role === 'creator'), ...members.filter((m) => m.role !== 'creator')];
  const rows: CollaboratorRow[] = ordered.map((m) => {
    const count = m.editCount ?? 0;
    return {
      key: m.pn,
      kind: 'member',
      name: m.name.trim() !== '' ? m.name.trim() : m.pn,
      pn: m.pn,
      role: m.role,
      joinedText: formatCollabTime(m.joinedAt),
      editState: !known || m.editCount === undefined ? 'unknown' : count > 0 ? 'edited' : 'none',
      lastEditText: count > 0 ? formatCollabTime(m.lastEditAt) : '',
      editCount: count,
    };
  });
  if (project.scOtherEdits) {
    rows.push({
      key: 'others',
      kind: 'others',
      name: '',
      pn: '',
      role: null,
      joinedText: '',
      editState: 'edited',
      lastEditText: formatCollabTime(project.scOtherEdits.lastEditAt),
      editCount: project.scOtherEdits.editCount,
    });
  }
  return rows;
}

export type CollaboratorSummary = {
  /** Tampilkan dropdown. */
  visible: boolean;
  /** Jumlah collaborator (Pembuat termasuk, "Lainnya" tidak). Untuk header. */
  count: number;
  historyKnown: boolean;
  /** Pengubah terakhir halaman, hanya bila riwayat per orang tidak diketahui dan datanya ada. */
  lastEditor: { name: string; atText: string } | null;
};

export function collaboratorSummary(project: CollabProject | null | undefined): CollaboratorSummary {
  const visible = showCollaborators(project);
  const known = historyKnown(project);
  const editor = project?.scLastEditor;
  return {
    visible,
    count: visible ? (project?.collaborators ?? []).length : 0,
    historyKnown: known,
    lastEditor: visible && !known && editor ? { name: editor.name, atText: formatCollabTime(editor.at) } : null,
  };
}
