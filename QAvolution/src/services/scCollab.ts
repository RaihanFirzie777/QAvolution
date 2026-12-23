// Phase 11 Part 2 (task 19.2): properti halaman SC Confluence untuk kolaborasi.
//   qav.share  hash berbumbu kode bagikan dan info pembuat (Requirement 12)
//   qav.collab daftar collaborator (Requirement 13)
//   qav.meta   key Test Set dan Test oleh pembuat, agar pengaju hapus yang bukan pembuat dapat menghapus (15.8)
// Tidak pernah throw. Kode asli tidak pernah ditulis ke properti, pesan, atau log; hanya salt dan hash.
// Semua penulisan memakai updateScPageProperty: baca versi terbaru, ubah, tulis, dan ulang bila konflik versi (409).
import type { ConfluenceAuth } from '../types/confluence';
import {
  generateSalt,
  generateShareCode,
  hashShareCode,
  isValidShareCode,
  verifyShareCode as verifyCodeAgainstHash,
} from '../utils/shareCode';
import type { ConfluenceError, PageVersion } from './confluence';
import { MAX_PAGE_WRITE_ATTEMPTS, prepareFolderLink, PUBLISH_MESSAGES } from './confluencePublish';
import type { PreparedLink, PublishDeps } from './confluencePublish';
import { resolveCreator } from '../utils/creatorIdentity';
import type { ResolvedCreator } from '../utils/creatorIdentity';
import type { ReadScFailReason } from './confluenceSync';

export const SC_PROP_SHARE = 'qav.share';
export const SC_PROP_COLLAB = 'qav.collab';
export const SC_PROP_META = 'qav.meta';
/** Permintaan hapus project (task 23.1, Requirement 15.2). Dikelola services/scDelete.ts. */
export const SC_PROP_DELETE = 'qav.delete';

/** Properti `qav.share`. Tanpa kode asli. */
export type ShareMeta = {
  salt: string;
  hash: string;
  creatorPn: string;
  creatorName: string;
  createdAt: string;
};
export type CollabRole = 'creator' | 'collaborator';
export type CollabMember = { pn: string; name: string; role: CollabRole; joinedAt: string };
/** Properti `qav.collab`. */
export type CollabMeta = { members: CollabMember[] };
/**
 * Properti `qav.meta`. testKeys: tcNo/tcId -> key Test Jira. epicKey (opsional, Phase 11 Part 4 task 36.2):
 * key Epic dari SQA Generate; tidak ada pada data lama dan hanya muncul bila terisi.
 */
export type ScMeta = { testSetKey: string | null; testKeys: Record<string, string>; epicKey?: string };

export const SC_COLLAB_MESSAGES = {
  conflict: 'Properti halaman Confluence sedang diubah pihak lain. Coba lagi sebentar lagi.',
  invalidPn: 'PN tidak valid',
  invalidCode: 'Kode harus 6 digit angka',
} as const;

/** Input dasar semua fungsi: halaman SC dan link folder project (menentukan host dan PAT). */
export type ScCollabInput = { pageId: string; folderUrl: string | null };
export type ScCollabFail = { ok: false; reason: ReadScFailReason; message: string };

const UNEXPECTED: ScCollabFail = { ok: false, reason: 'error', message: PUBLISH_MESSAGES.unexpected };

// ---------- Pemetaan galat (sama dengan readScPage) ----------

function reasonOfClientError(error: ConfluenceError): ReadScFailReason {
  switch (error.kind) {
    case 'host_not_allowed':
      return 'config';
    case 'sso_rejected':
      return 'pat';
    case 'network':
    case 'timeout':
      return 'network';
    case 'bad_response':
      return 'error';
    case 'http':
      if (error.status === 401) return 'pat';
      if (error.status === 403) return 'forbidden';
      if (error.status === 404) return 'notFound';
      return 'error';
  }
}

function failOfPrep(prep: Extract<PreparedLink, { ok: false }>): ScCollabFail {
  let reason: ReadScFailReason = 'config';
  if (prep.failure) reason = prep.failure.kind === 'pat' ? 'pat' : reasonOfClientError(prep.failure.error);
  return { ok: false, reason, message: prep.message };
}

function failOfClient(r: { error: ConfluenceError; message: string }): ScCollabFail {
  return { ok: false, reason: reasonOfClientError(r.error), message: r.message };
}

type Ctx = { base: string; auth: ConfluenceAuth; pageId: string; deps: PublishDeps };

/** Persiapan link (parse, PAT, link Share) sekali, lalu jalankan `fn`. Tidak pernah throw. */
async function withCtx<R>(
  input: ScCollabInput,
  deps: PublishDeps,
  fn: (ctx: Ctx) => Promise<R | ScCollabFail>,
): Promise<R | ScCollabFail> {
  try {
    const pageId = typeof input.pageId === 'string' ? input.pageId.trim() : '';
    if (pageId === '') return { ok: false, reason: 'notFound', message: PUBLISH_MESSAGES.folderNotFound };
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) return failOfPrep(prep);
    return await fn({ base: prep.base, auth: prep.auth, pageId, deps });
  } catch {
    return UNEXPECTED;
  }
}

// ---------- Baca dan tulis properti ----------

export type PropertySnapshot = { value: unknown; version: number } | null;
export type PropertyMutation<R> = { write: true; value: unknown; result: R } | { write: false; result: R };

async function getProp(ctx: Ctx, key: string): Promise<{ ok: true; snap: PropertySnapshot } | ScCollabFail> {
  const r = await ctx.deps.client.getContentProperty(ctx.base, ctx.auth, ctx.pageId, key);
  return r.ok ? { ok: true, snap: r.value } : failOfClient(r);
}

/**
 * Baca properti, terapkan `mutate`, tulis dengan versi yang dibaca. Konflik versi (HTTP 409) membaca ulang properti
 * terbaru dan menerapkan `mutate` lagi, sampai MAX_PAGE_WRITE_ATTEMPTS (3) percobaan; setelah itu galat jelas.
 * `mutate` harus murni terhadap `current` dan tidak punya efek samping, karena dapat dipanggil beberapa kali.
 * `write: false` berarti tidak ada yang perlu ditulis (tidak ada panggilan tulis).
 */
async function updateProperty<R>(
  ctx: Ctx,
  key: string,
  mutate: (current: PropertySnapshot) => PropertyMutation<R>,
): Promise<{ ok: true; result: R } | ScCollabFail> {
  for (let attempt = 1; attempt <= MAX_PAGE_WRITE_ATTEMPTS; attempt++) {
    const got = await getProp(ctx, key);
    if (!got.ok) return got;
    const plan = mutate(got.snap);
    if (!plan.write) return { ok: true, result: plan.result };
    const put = await ctx.deps.client.putContentProperty(
      ctx.base,
      ctx.auth,
      ctx.pageId,
      key,
      plan.value,
      got.snap ? got.snap.version : null,
    );
    if (put.ok) return { ok: true, result: plan.result };
    if (put.error.kind === 'http' && put.error.status === 409) continue; // versi basi: baca ulang
    return failOfClient(put);
  }
  return { ok: false, reason: 'error', message: SC_COLLAB_MESSAGES.conflict };
}

/** Versi publik `updateProperty` untuk properti lain (mis. `qav.delete` di task 23). */
export async function updateScPageProperty<R>(
  input: ScCollabInput,
  deps: PublishDeps,
  key: string,
  mutate: (current: PropertySnapshot) => PropertyMutation<R>,
): Promise<{ ok: true; result: R } | ScCollabFail> {
  return withCtx(input, deps, (ctx) => updateProperty(ctx, key, mutate));
}

/** Membaca satu properti halaman SC (null bila belum ada). */
export async function readScPageProperty(
  input: ScCollabInput,
  deps: PublishDeps,
  key: string,
): Promise<{ ok: true; value: unknown; version: number } | { ok: true; value: null; version: null } | ScCollabFail> {
  return withCtx(input, deps, async (ctx) => {
    const got = await getProp(ctx, key);
    if (!got.ok) return got;
    return got.snap ? { ok: true as const, value: got.snap.value, version: got.snap.version } : { ok: true as const, value: null, version: null };
  });
}

/** Menghapus satu properti halaman SC. Properti yang sudah tidak ada dianggap berhasil (404). */
export async function deleteScPageProperty(
  input: ScCollabInput,
  deps: PublishDeps,
  key: string,
): Promise<{ ok: true } | ScCollabFail> {
  return withCtx(input, deps, async (ctx) => {
    const r = await ctx.deps.client.deleteContentProperty(ctx.base, ctx.auth, ctx.pageId, key);
    return r.ok ? { ok: true as const } : failOfClient(r);
  });
}

// ---------- Normalisasi nilai properti (toleran terhadap bentuk yang rusak) ----------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

/** null bila bukan bentuk `qav.share` yang valid (dianggap belum dibagikan). */
export function normalizeShareMeta(v: unknown): ShareMeta | null {
  if (!isRecord(v)) return null;
  const salt = str(v.salt);
  const hash = str(v.hash);
  const creatorPn = str(v.creatorPn);
  if (!salt || !hash || !creatorPn) return null;
  return { salt, hash, creatorPn, creatorName: str(v.creatorName) ?? '', createdAt: str(v.createdAt) ?? '' };
}

export function normalizeCollabMeta(v: unknown): CollabMeta {
  const members: CollabMember[] = [];
  if (isRecord(v) && Array.isArray(v.members)) {
    for (const m of v.members as unknown[]) {
      if (!isRecord(m)) continue;
      const pn = str(m.pn)?.trim();
      if (!pn) continue;
      members.push({
        pn,
        name: str(m.name) ?? '',
        role: m.role === 'creator' ? 'creator' : 'collaborator',
        joinedAt: str(m.joinedAt) ?? '',
      });
    }
  }
  return { members };
}

export function normalizeScMeta(v: unknown): ScMeta {
  const testKeys: Record<string, string> = {};
  let testSetKey: string | null = null;
  let epicKey: string | null = null;
  if (isRecord(v)) {
    if (typeof v.testSetKey === 'string' && v.testSetKey.trim() !== '') testSetKey = v.testSetKey;
    if (typeof v.epicKey === 'string' && v.epicKey.trim() !== '') epicKey = v.epicKey;
    if (isRecord(v.testKeys)) {
      for (const k of Object.keys(v.testKeys)) {
        const val = v.testKeys[k];
        if (typeof val === 'string' && val.trim() !== '') testKeys[k] = val;
      }
    }
  }
  return epicKey === null ? { testSetKey, testKeys } : { testSetKey, testKeys, epicKey };
}

// ---------- qav.share ----------

export type ReadShareMetaResult = { ok: true; share: ShareMeta | null } | ScCollabFail;

/** Membaca `qav.share`; share null bila properti belum ada atau bentuknya tidak valid. */
export async function readShareMeta(input: ScCollabInput, deps: PublishDeps): Promise<ReadShareMetaResult> {
  return withCtx(input, deps, async (ctx) => {
    const got = await getProp(ctx, SC_PROP_SHARE);
    if (!got.ok) return got;
    return { ok: true as const, share: got.snap ? normalizeShareMeta(got.snap.value) : null };
  });
}

export type ScCreator = { pn: string; name: string };

function newShare(creator: ScCreator, nowIso: string): { code: string; share: ShareMeta } {
  const code = generateShareCode();
  const salt = generateSalt();
  return {
    code,
    share: {
      salt,
      hash: hashShareCode(code, salt),
      creatorPn: creator.pn,
      creatorName: creator.name,
      createdAt: nowIso,
    },
  };
}

export type EnsureShareMetaInput = ScCollabInput & {
  creator: ScCreator;
  /** Kode yang tersimpan di HP pembuat (bila ada). */
  existingCode?: string | null;
};
/**
 * needsRotate false: `code` dipakai untuk link bagikan; `created` true bila properti baru dibuat sekarang
 * (simpan `code` di HP). needsRotate true: properti sudah ada tetapi kode lokal tidak ada atau tidak cocok,
 * kode asli tidak bisa dipulihkan dari hash; pembuat memakai rotateShareCode.
 */
export type EnsureShareMetaResult =
  | { ok: true; needsRotate: false; code: string; created: boolean }
  | { ok: true; needsRotate: true }
  | ScCollabFail;

export async function ensureShareMeta(input: EnsureShareMetaInput, deps: PublishDeps): Promise<EnsureShareMetaResult> {
  return withCtx(input, deps, async (ctx) => {
    const local = typeof input.existingCode === 'string' ? input.existingCode : '';
    const nowIso = deps.now().toISOString();
    const r = await updateProperty<EnsureShareMetaResult>(ctx, SC_PROP_SHARE, (current) => {
      const existing = current ? normalizeShareMeta(current.value) : null;
      if (existing) {
        if (isValidShareCode(local) && verifyCodeAgainstHash(local, existing.salt, existing.hash)) {
          return { write: false, result: { ok: true, needsRotate: false, code: local, created: false } };
        }
        return { write: false, result: { ok: true, needsRotate: true } };
      }
      const made = newShare(input.creator, nowIso);
      return { write: true, value: made.share, result: { ok: true, needsRotate: false, code: made.code, created: true } };
    });
    return r.ok ? r.result : r;
  });
}

export type VerifyShareCodeResult =
  | { ok: true; status: 'valid'; creatorPn: string; creatorName: string }
  | { ok: true; status: 'invalid' | 'notShared' }
  | ScCollabFail;

/** valid | invalid (kode tidak cocok hash, termasuk format salah) | notShared (properti `qav.share` belum ada). */
export async function verifyShareCode(
  input: ScCollabInput & { code: string },
  deps: PublishDeps,
): Promise<VerifyShareCodeResult> {
  const read = await readShareMeta(input, deps);
  if (!read.ok) return read;
  if (!read.share) return { ok: true, status: 'notShared' };
  const code = typeof input.code === 'string' ? input.code.trim() : '';
  if (!verifyCodeAgainstHash(code, read.share.salt, read.share.hash)) return { ok: true, status: 'invalid' };
  return { ok: true, status: 'valid', creatorPn: read.share.creatorPn, creatorName: read.share.creatorName };
}

export type RotateShareCodeResult = { ok: true; code: string } | ScCollabFail;

/**
 * Kode baru + salt baru menggantikan hash lama (kode lama langsung tidak berlaku). Info pembuat yang sudah
 * ada dipertahankan; `creator` dipakai hanya bila properti belum ada. `qav.collab` tidak disentuh.
 */
export async function rotateShareCode(
  input: ScCollabInput & { creator: ScCreator },
  deps: PublishDeps,
): Promise<RotateShareCodeResult> {
  return withCtx(input, deps, async (ctx) => {
    const nowIso = deps.now().toISOString();
    const r = await updateProperty<string>(ctx, SC_PROP_SHARE, (current) => {
      const existing = current ? normalizeShareMeta(current.value) : null;
      const made = newShare(existing ? { pn: existing.creatorPn, name: existing.creatorName } : input.creator, nowIso);
      const share: ShareMeta = existing && existing.createdAt !== '' ? { ...made.share, createdAt: existing.createdAt } : made.share;
      return { write: true, value: share, result: made.code };
    });
    return r.ok ? { ok: true as const, code: r.result } : r;
  });
}

// ---------- qav.collab ----------

/**
 * Fungsi murni: tambahkan `member` ke `members` tanpa duplikat PN. PN yang sama memperbarui nama (bila tidak
 * kosong) dan peran, dan mempertahankan `joinedAt` yang sudah ada. Peran 'creator' bila PN = creatorPn.
 * Idempoten. PN dibandingkan setelah trim.
 */
export function mergeCollaborator(
  members: readonly CollabMember[],
  member: { pn: string; name: string; joinedAt: string },
  creatorPn: string | null,
): CollabMember[] {
  const pn = member.pn.trim();
  const role: CollabRole = creatorPn !== null && creatorPn.trim() === pn ? 'creator' : 'collaborator';
  const out: CollabMember[] = [];
  let found = false;
  // Nama yang sama dengan PN berarti nama belum diketahui (pemanggil memakai PN sebagai cadangan): tidak boleh
  // menimpa nama asli yang sudah tercatat.
  const incomingName = member.name.trim() !== '' && member.name.trim() !== pn ? member.name : '';
  for (const m of members) {
    if (m.pn === pn) {
      if (found) continue; // buang duplikat lama
      found = true;
      out.push({ pn, name: incomingName !== '' ? incomingName : m.name !== '' ? m.name : member.name, role: role === 'creator' ? 'creator' : m.role, joinedAt: m.joinedAt || member.joinedAt });
    } else {
      out.push(m);
    }
  }
  if (!found) out.push({ pn, name: member.name, role, joinedAt: member.joinedAt });
  return out;
}

export type RegisterCollaboratorInput = ScCollabInput & {
  member: { pn: string; name: string; joinedAt?: string };
  /** true bila pembuat sudah terbukti (riwayat halaman cocok) walau `qav.share` belum ada: peran 'creator'. */
  asCreator?: boolean;
};
export type RegisterCollaboratorResult = { ok: true; members: CollabMember[]; changed: boolean } | ScCollabFail;

/** Mencatat diri di `qav.collab` (tanpa duplikat PN; nama diperbarui bila PN sama). Tanpa penulisan bila tidak ada perubahan. */
export async function registerCollaborator(
  input: RegisterCollaboratorInput,
  deps: PublishDeps,
): Promise<RegisterCollaboratorResult> {
  const pn = typeof input.member?.pn === 'string' ? input.member.pn.trim() : '';
  if (pn === '') return { ok: false, reason: 'error', message: SC_COLLAB_MESSAGES.invalidPn };
  return withCtx(input, deps, async (ctx) => {
    const share = await getProp(ctx, SC_PROP_SHARE);
    if (!share.ok) return share;
    const creatorPn =
      (share.snap ? normalizeShareMeta(share.snap.value) : null)?.creatorPn ?? (input.asCreator === true ? pn : null);
    const joinedAt = input.member.joinedAt ?? deps.now().toISOString();
    const member = { pn, name: typeof input.member.name === 'string' ? input.member.name : '', joinedAt };
    const r = await updateProperty<{ members: CollabMember[]; changed: boolean }>(ctx, SC_PROP_COLLAB, (current) => {
      const before = normalizeCollabMeta(current?.value).members;
      const after = mergeCollaborator(before, member, creatorPn);
      const changed = JSON.stringify(before) !== JSON.stringify(after);
      const value: CollabMeta = { members: after };
      return changed
        ? { write: true, value, result: { members: after, changed } }
        : { write: false, result: { members: after, changed } };
    });
    return r.ok ? { ok: true as const, ...r.result } : r;
  });
}

export type ReadCollaboratorsResult =
  | { ok: true; members: CollabMember[]; creator: ScCreator | null }
  | ScCollabFail;

/** Daftar collaborator (`qav.collab`) dan info pembuat dari `qav.share` (null bila belum dibagikan). */
export async function readCollaborators(input: ScCollabInput, deps: PublishDeps): Promise<ReadCollaboratorsResult> {
  return withCtx(input, deps, async (ctx) => {
    const collab = await getProp(ctx, SC_PROP_COLLAB);
    if (!collab.ok) return collab;
    const share = await getProp(ctx, SC_PROP_SHARE);
    if (!share.ok) return share;
    const s = share.snap ? normalizeShareMeta(share.snap.value) : null;
    return {
      ok: true as const,
      members: normalizeCollabMeta(collab.snap?.value).members,
      creator: s ? { pn: s.creatorPn, name: s.creatorName } : null,
    };
  });
}

export type ReadCollabSnapshotResult =
  | {
      ok: true;
      members: CollabMember[];
      creator: ScCreator | null;
      /** Riwayat versi halaman, terbaru dahulu. null bila tidak terbaca (galat tidak membuat pembacaan gagal). */
      versions: PageVersion[] | null;
    }
  | ScCollabFail;

/**
 * Satu pembacaan untuk pembaruan berkala (Requirement 13.3, 13.4): daftar collaborator (`qav.collab`), info pembuat
 * (`qav.share`), dan riwayat versi halaman, dengan satu persiapan link. Hanya membaca. Kegagalan membaca riwayat versi
 * tidak menggagalkan hasil (versions null); kegagalan membaca properti tetap gagal.
 */
export async function readCollabSnapshot(input: ScCollabInput, deps: PublishDeps): Promise<ReadCollabSnapshotResult> {
  return withCtx(input, deps, async (ctx) => {
    const collab = await getProp(ctx, SC_PROP_COLLAB);
    if (!collab.ok) return collab;
    const share = await getProp(ctx, SC_PROP_SHARE);
    if (!share.ok) return share;
    let versions: PageVersion[] | null = null;
    try {
      const got = await ctx.deps.client.getPageVersions(ctx.base, ctx.auth, ctx.pageId);
      if (got.ok && Array.isArray(got.value)) versions = got.value;
    } catch {
      versions = null;
    }
    const s = share.snap ? normalizeShareMeta(share.snap.value) : null;
    return {
      ok: true as const,
      members: normalizeCollabMeta(collab.snap?.value).members,
      creator: s ? { pn: s.creatorPn, name: s.creatorName } : null,
      versions,
    };
  });
}

// ---------- Pembuat halaman (Requirement 19.2) ----------

export type ReadPageCreatorResult = { ok: true; creator: ResolvedCreator } | ScCollabFail;

/**
 * Pembuat SC Page: `qav.share` (creatorPn) lebih dahulu, lalu riwayat pembuatan halaman (`getPageCreator`), dengan
 * satu persiapan link. Hanya membaca. Galat pada salah satu sumber tidak menggagalkan hasil bila sumber lain terbaca;
 * gagal (dengan galat `qav.share`) hanya bila keduanya galat. Tidak pernah throw.
 */
export async function readPageCreator(input: ScCollabInput, deps: PublishDeps): Promise<ReadPageCreatorResult> {
  return withCtx(input, deps, async (ctx) => {
    const [share, history] = await Promise.all([
      getProp(ctx, SC_PROP_SHARE).catch((): ScCollabFail => UNEXPECTED),
      ctx.deps.client.getPageCreator(ctx.base, ctx.auth, ctx.pageId).catch(() => null),
    ]);
    // undefined: riwayat tidak terbaca; null: terbaca tetapi tanpa pembuat.
    const historyCreator = history && history.ok ? history.value : undefined;
    if (!share.ok && historyCreator === undefined) return share;
    const s = share.ok && share.snap ? normalizeShareMeta(share.snap.value) : null;
    const creator = resolveCreator({
      shareCreator: s ? { pn: s.creatorPn, name: s.creatorName } : null,
      historyCreator: historyCreator ?? null,
    });
    return { ok: true as const, creator };
  });
}

// ---------- qav.meta ----------

export type ReadScMetaResult = { ok: true; meta: ScMeta } | ScCollabFail;

/** Membaca `qav.meta` (bentuk kosong bila belum ada). */
export async function readScMeta(input: ScCollabInput, deps: PublishDeps): Promise<ReadScMetaResult> {
  return withCtx(input, deps, async (ctx) => {
    const got = await getProp(ctx, SC_PROP_META);
    if (!got.ok) return got;
    return { ok: true as const, meta: normalizeScMeta(got.snap?.value) };
  });
}

export type WriteMetaInput = ScCollabInput & {
  /** undefined: tidak diubah. */
  testSetKey?: string | null;
  /** Digabung ke testKeys yang ada (key yang sama ditimpa). */
  testKeys?: Record<string, string>;
  /** undefined: tidak diubah. null atau kosong: dibuang. */
  epicKey?: string | null;
};
export type WriteMetaResult = { ok: true; meta: ScMeta; changed: boolean } | ScCollabFail;

/** Menggabungkan nilai ke `qav.meta`. Tanpa penulisan bila hasil gabungan sama dengan yang ada. */
export async function writeMeta(input: WriteMetaInput, deps: PublishDeps): Promise<WriteMetaResult> {
  return withCtx(input, deps, async (ctx) => {
    const r = await updateProperty<{ meta: ScMeta; changed: boolean }>(ctx, SC_PROP_META, (current) => {
      const before = normalizeScMeta(current?.value);
      const incoming = normalizeScMeta({ testKeys: input.testKeys, epicKey: input.epicKey });
      const epicKey = input.epicKey === undefined ? before.epicKey : incoming.epicKey;
      const meta: ScMeta = {
        testSetKey: input.testSetKey === undefined ? before.testSetKey : input.testSetKey,
        testKeys: { ...before.testKeys, ...incoming.testKeys },
        ...(epicKey !== undefined && { epicKey }),
      };
      const changed = JSON.stringify(before) !== JSON.stringify(meta);
      return changed ? { write: true, value: meta, result: { meta, changed } } : { write: false, result: { meta, changed } };
    });
    return r.ok ? { ok: true as const, ...r.result } : r;
  });
}
