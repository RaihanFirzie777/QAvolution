// Phase 11 task 5.1: menautkan project yang baru dibuat ke halaman SC yang sudah ada (Requirement 1.1 sampai 1.4).
//
// Dipanggil setelah project tersimpan (manual, impor, atau Simpan ke Draft). Hanya membaca dari Confluence:
// mencari halaman `SC - <judul>` di folder project, lalu (bila ada TC lokal) membaca isinya untuk key Jira Test
// dan Base_Hasil. Tidak pernah membuat atau mengubah halaman (1.4). Tidak pernah throw dan tidak pernah
// menghasilkan galat yang memblokir: semua kegagalan menjadi hasil `skipped` (1.3), project tidak berubah.
// Tanpa PAT, tidak ada panggilan jaringan.
import { findExistingScPage, readScPage } from '../services/confluenceSync';
import type { PublishDeps } from '../services/confluencePublish';
import type { ScPageRef, ScenarioTestCase } from '../types/scenario';
import type { AppState } from '../types/workspace';
import type { ParsedScTc } from '../utils/confluenceTcParse';
import { matchTestCases } from '../utils/sharedSync';
import { scenarioTestCasesForProject, type LinkExistingScInput } from './scenario';

export type LinkExistingScSkipReason =
  /** Project tidak ada (mis. sudah dihapus). */
  | 'noProject'
  /** Project sudah punya halaman SC atau sudah tertaut. */
  | 'alreadyLinked'
  /** Project tanpa link folder Confluence. */
  | 'noFolder'
  /** PAT Confluence belum tersimpan. Tidak ada panggilan jaringan. */
  | 'noPat'
  /** Link folder tidak valid atau PAT ditolak. */
  | 'config'
  /** Pencarian gagal (jaringan atau Confluence tidak menjawab). */
  | 'searchFailed'
  /** Halaman dengan judul itu tidak ada di folder. */
  | 'notFound'
  /** Halaman ketemu tetapi isinya gagal dibaca. Pencarian diulang saat Approve (Requirement 1.3). */
  | 'readFailed'
  /** Store tidak menerapkan tautan (mis. data masih dimuat). */
  | 'notApplied'
  /** Galat tak terduga. */
  | 'error';

export type LinkExistingScOutcome =
  /** `matched`: jumlah TC lokal yang cocok dengan halaman dan ikut diisi key Jira dan Base_Hasil. */
  | { status: 'linked'; pageId: string; pageUrl: string; matched: number }
  | { status: 'skipped'; reason: LinkExistingScSkipReason };

export type LinkExistingScDeps = {
  /** Membaca state terbaru (dipanggil ulang setelah tiap permintaan jaringan). */
  getState: () => AppState;
  /** Aksi store linkProjectToExistingSc. */
  link: (projectId: string, input: LinkExistingScInput) => void;
  publishDeps: PublishDeps;
  /** Dapat diganti di tes. Bawaan: findExistingScPage dan readScPage. */
  find?: typeof findExistingScPage;
  read?: typeof readScPage;
};

const skipped = (reason: LinkExistingScSkipReason): LinkExistingScOutcome => ({ status: 'skipped', reason });

/**
 * Menyusun masukan penautan dari TC lokal dan isi halaman: key Jira Test untuk tiap pasangan yang cocok.
 * Base_Hasil tidak diisi dari halaman (lihat sharedSyncEngine: base awal = hasil lokal). Pasangan nomor sama tetapi nama berbeda dilewati kecuali `includeNameDiffers` (dipakai saat
 * user memilih "Ikuti Confluence": TC itu dianggap TC yang sama dengan halaman). Fungsi murni.
 */
export function linkInputFromPage(
  localTcs: ScenarioTestCase[],
  remoteTcs: ParsedScTc[],
  page: ScPageRef,
  at: string,
  opts: { includeNameDiffers?: boolean } = {},
): { input: LinkExistingScInput; matched: number } {
  const jiraTestKeys: Record<string, string> = {};
  let matched = 0;
  for (const pair of matchTestCases(localTcs, remoteTcs).pairs) {
    if (pair.nameDiffers && opts.includeNameDiffers !== true) continue; // nomor sama, nama beda: belum tentu TC yang sama
    matched += 1;
    const key = pair.remote.jiraKey?.trim() ?? '';
    if (key !== '') jiraTestKeys[pair.local.id] = key;
  }
  return {
    input: {
      page: { pageId: page.pageId, pageUrl: page.pageUrl },
      // Base_Hasil sengaja kosong: hasil halaman belum pernah disamakan dengan hasil lokal. Sinkronisasi pertama
      // (sharedSyncEngine) menganggap hasil lokal sebagai base TC yang belum tercatat, sehingga hasil halaman
      // yang berbeda langsung diterapkan alih-alih dianggap sudah tersinkron.
      baseResults: {},
      at,
      ...(Object.keys(jiraTestKeys).length > 0 && { jiraTestKeys }),
    },
    matched,
  };
}

function isOpenForLinking(state: AppState, projectId: string): 'ok' | 'noProject' | 'alreadyLinked' {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return 'noProject';
  return project.scPage !== undefined || project.scShared === true ? 'alreadyLinked' : 'ok';
}

async function hasPat(deps: PublishDeps): Promise<boolean> {
  try {
    const cred = await deps.loadToken();
    return !!cred && typeof cred.token === 'string' && cred.token.trim() !== '';
  } catch {
    return false;
  }
}

/**
 * Mencari halaman SC project di folder-nya dan, bila ketemu, menautkannya lewat `deps.link`.
 * Bila project sudah punya TC lokal, halaman dibaca dan TC dipetakan lewat matchTestCases:
 * key Jira Test diisi untuk pasangan yang nomor/namanya cocok. Pasangan dengan nama berbeda dilewati.
 * Base_Hasil selalu kosong (diisi oleh sinkronisasi pertama). Tanpa TC lokal, tautan disimpan tanpa
 * jiraTestKeys (dilengkapi saat Approve dan sinkronisasi).
 */
export async function linkExistingScForProject(
  projectId: string,
  deps: LinkExistingScDeps,
): Promise<LinkExistingScOutcome> {
  try {
    const find = deps.find ?? findExistingScPage;
    const read = deps.read ?? readScPage;

    const start = deps.getState();
    const open = isOpenForLinking(start, projectId);
    if (open !== 'ok') return skipped(open);
    const project = start.projects.find((p) => p.id === projectId);
    const folderUrl = project?.confluenceFolderUrl?.trim() ?? '';
    if (!project || folderUrl === '') return skipped('noFolder');
    if (!(await hasPat(deps.publishDeps))) return skipped('noPat');

    const found = await find({ folderUrl, projectTitle: project.title }, deps.publishDeps);
    if (!found.ok) return skipped(found.reason === 'config' ? 'config' : 'searchFailed');
    if (!found.found) return skipped('notFound');
    const { pageId, pageUrl } = found;

    // Project dapat berubah selama pencarian: periksa lagi sebelum menulis.
    const afterFind = isOpenForLinking(deps.getState(), projectId);
    if (afterFind !== 'ok') return skipped(afterFind);

    let input: LinkExistingScInput = {
      page: { pageId, pageUrl },
      baseResults: {},
      at: deps.publishDeps.now().toISOString(),
    };
    let matched = 0;

    if (scenarioTestCasesForProject(deps.getState(), projectId).length > 0) {
      const page = await read({ pageId, folderUrl }, deps.publishDeps);
      if (!page.ok) return skipped('readFailed');
      const latest = deps.getState();
      const again = isOpenForLinking(latest, projectId);
      if (again !== 'ok') return skipped(again);

      const built = linkInputFromPage(
        scenarioTestCasesForProject(latest, projectId),
        page.tcs,
        { pageId, pageUrl },
        input.at,
      );
      input = built.input;
      matched = built.matched;
    }

    deps.link(projectId, input);
    const linked = deps.getState().projects.find((p) => p.id === projectId);
    if (!linked || linked.scShared !== true || linked.scPage?.pageId !== pageId) return skipped('notApplied');
    return { status: 'linked', pageId, pageUrl, matched };
  } catch {
    return skipped('error');
  }
}
