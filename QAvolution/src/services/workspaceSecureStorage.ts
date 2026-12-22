// src/services/workspaceSecureStorage.ts
// Penyimpanan state workspace yang lebih aman (temuan keamanan data lokal):
//
// 1. Terpisah per Personal Number. State disimpan di `qavolution.phase3.state.<PN>`, sehingga pengguna lain yang login
//    di perangkat yang sama tidak melihat project, evidence, dan kode bagikan pengguna sebelumnya.
//    Data lama (kunci global `qavolution.phase3.state`) diambil alih oleh PN pertama yang login sesudah pembaruan,
//    lalu kunci lama dihapus.
// 2. Kode bagikan 6 digit (`Project.shareCode`) tidak ikut tertulis di JSON AsyncStorage. Kode itu satu-satunya salinan
//    (halaman SC hanya menyimpan hash), jadi dipindah ke SecureStore (Android Keystore) per project, lalu digabung
//    kembali ke state saat dimuat. Bila SecureStore gagal menulis, kode tetap ikut di JSON supaya tidak hilang.
//
// Modul murni: SecureStore dan AsyncStorage diberikan dari luar. Semua operasi lain (kunci selain STORAGE_KEY) diteruskan
// apa adanya ke penyimpanan dasar.
import { isValidShareCode } from '../utils/shareCode';
import { STORAGE_KEY, type StorageLike } from './workspaceStorage';

/** Penyimpanan dasar: StorageLike dengan removeItem opsional (AsyncStorage memilikinya). */
export type BaseStorage = StorageLike & { removeItem?: (key: string) => Promise<void> };

/** Bagian SecureStore yang dipakai. */
export interface SecureKv {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/** Karakter yang diterima SecureStore pada kunci: A-Z a-z 0-9 . - _ . Selain itu diganti garis bawah. */
export function safeKeyPart(value: string): string {
  const v = String(value).replace(/[^A-Za-z0-9._-]/g, '_');
  return v === '' ? '_' : v;
}

/** Kunci state per PN. */
export function scopedStateKey(personalNumber: string): string {
  return `${STORAGE_KEY}.${safeKeyPart(personalNumber)}`;
}

/** Kunci SecureStore untuk kode bagikan satu project milik satu PN. */
export function shareCodeKey(personalNumber: string, projectId: string): string {
  return `qavolution.sharecode.${safeKeyPart(personalNumber)}.${safeKeyPart(projectId)}`;
}

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** JSON state dan daftar project-nya, atau null bila bukan JSON state yang dikenal (diteruskan apa adanya). */
function parseState(raw: string): { root: Rec; projects: Rec[] } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRec(parsed) || !Array.isArray(parsed.projects)) return null;
  const projects = parsed.projects.filter(isRec);
  return { root: parsed, projects };
}

export function createWorkspaceStorage(base: BaseStorage, secure: SecureKv, personalNumber: string): StorageLike {
  const scoped = scopedStateKey(personalNumber);
  /** projectId -> kode yang sudah tersimpan di SecureStore (menghindari tulis ulang tiap simpan). */
  const stored = new Map<string, string>();

  /** Menulis state: kode bagikan dipindah ke SecureStore, sisanya ke penyimpanan dasar. */
  async function writeState(value: string): Promise<void> {
    const state = parseState(value);
    if (!state) {
      await base.setItem(scoped, value);
      return;
    }
    const liveIds = new Set<string>();
    for (const project of state.projects) {
      const id = project.id;
      const code = project.shareCode;
      if (typeof id !== 'string' || typeof code !== 'string' || !isValidShareCode(code)) continue;
      liveIds.add(id);
      if (stored.get(id) !== code) {
        try {
          await secure.setItemAsync(shareCodeKey(personalNumber, id), code);
          stored.set(id, code);
        } catch {
          // Kode satu-satunya salinan: jangan dibuang dari JSON bila SecureStore gagal.
          continue;
        }
      }
      delete project.shareCode;
    }
    // Kode yang tidak lagi ada di state (project dihapus atau kode dibuang) dihapus dari SecureStore.
    for (const id of [...stored.keys()]) {
      if (liveIds.has(id)) continue;
      try {
        await secure.deleteItemAsync(shareCodeKey(personalNumber, id));
        stored.delete(id);
      } catch {
        // dicoba lagi pada simpan berikutnya
      }
    }
    await base.setItem(scoped, JSON.stringify(state.root));
  }

  /** Menggabungkan kode bagikan dari SecureStore ke project yang kodenya tidak ada di JSON. */
  async function mergeCodes(raw: string): Promise<string> {
    const state = parseState(raw);
    if (!state) return raw;
    let changed = false;
    for (const project of state.projects) {
      const id = project.id;
      if (typeof id !== 'string') continue;
      if (typeof project.shareCode === 'string') continue; // data lama: akan dipindah pada simpan berikutnya
      let code: string | null = null;
      try {
        code = await secure.getItemAsync(shareCodeKey(personalNumber, id));
      } catch {
        code = null;
      }
      if (code !== null && isValidShareCode(code)) {
        project.shareCode = code;
        stored.set(id, code);
        changed = true;
      }
    }
    return changed ? JSON.stringify(state.root) : raw;
  }

  return {
    async getItem(key) {
      if (key !== STORAGE_KEY) return base.getItem(key);
      const own = await base.getItem(scoped);
      if (own !== null) return mergeCodes(own);

      // Belum ada state untuk PN ini: ambil alih data lama (kunci global) sekali, lalu hapus kunci lama.
      const legacy = await base.getItem(STORAGE_KEY);
      if (legacy === null) return null;
      const merged = await mergeCodes(legacy);
      try {
        await writeState(merged);
        if (base.removeItem) await base.removeItem(STORAGE_KEY);
      } catch {
        // Gagal memindahkan: data lama tetap ada dan dicoba lagi pada pembukaan berikutnya.
      }
      return merged;
    },

    async setItem(key, value) {
      if (key !== STORAGE_KEY) return base.setItem(key, value);
      await writeState(value);
    },
  };
}
