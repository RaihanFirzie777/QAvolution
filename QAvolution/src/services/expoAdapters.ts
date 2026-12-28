// Adapter Expo untuk port EvidenceFs, PickerPort, CsvPickerPort, dan operasi berkas PDF. Tipis, tidak diuji unit.
// Satu-satunya modul yang mengimpor expo-file-system/legacy, expo-image-picker, dan expo-document-picker.
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';

import type { ScreenshotDownloadPort } from '../utils/defectImportFlow';
import type { UploadLike } from './confluence';
import type { CacheDownloadPort } from './confluenceAttachments';
import type { CsvPickerPort } from './csvFilePicker';
import { isCachePath, type EvidenceFs } from './evidenceStorage';
import type { AttachmentCleanup, AttachmentDownloadPort } from './attachmentDownload';
import type { AttachmentUploader } from './jiraClient';
import type { PickerPort } from './mediaPicker';

export const expoEvidenceFs: EvidenceFs = {
  documentDirectory: FileSystem.documentDirectory,
  cacheDirectory: FileSystem.cacheDirectory,
  async makeDirectory(uri) {
    await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
  },
  async copy(from, to) {
    await FileSystem.copyAsync({ from, to });
  },
  async delete(uri) {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  },
  async exists(uri) {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists;
  },
  async size(uri) {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && typeof info.size === 'number' ? info.size : null;
  },
};

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.7,
};

// Hanya gambar yang diminta; validasi akhir (gif, video) ada di isAllowedEvidenceAsset.
// Galeri boleh memilih banyak berkas sekaligus. selectionLimit 0 berarti tanpa batas (expo-image-picker 58).
// Kamera tetap memakai PICKER_OPTIONS dan menghasilkan satu aset per aksi.
const GALLERY_OPTIONS: ImagePicker.ImagePickerOptions = {
  ...PICKER_OPTIONS,
  allowsMultipleSelection: true,
  selectionLimit: 0,
};

export const expoPickerPort: PickerPort = {
  async requestPermission(source) {
    const response =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    return response.granted;
  },
  async launch(source) {
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(GALLERY_OPTIONS);
    // Hasil dibatalkan membawa assets: null; port mengharapkan undefined.
    return { canceled: result.canceled, assets: result.assets ?? undefined };
  },
};

// Tipe MIME CSV, plus tipe XLSX agar berkas XLSX bisa dipilih lalu ditolak dengan pesan yang benar.
const CSV_PICKER_TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

export const expoCsvPickerPort: CsvPickerPort = {
  async pick() {
    const result = await DocumentPicker.getDocumentAsync({
      type: CSV_PICKER_TYPES,
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) {
      return { canceled: true };
    }
    return {
      canceled: false,
      uri: asset.uri,
      name: asset.name ?? null,
      mimeType: asset.mimeType ?? null,
    };
  },
  async readText(uri) {
    return FileSystem.readAsStringAsync(uri, { encoding: 'utf8' });
  },
  // Salinan CSV di cache dihapus setelah dibaca. Hanya berkas di dalam cacheDirectory yang boleh dihapus.
  async remove(uri) {
    if (!isCachePath(uri, FileSystem.cacheDirectory)) return;
    await FileSystem.deleteAsync(uri, { idempotent: true });
  },
};

// Unggah lampiran lewat FileSystem.uploadAsync (membaca berkas seperti getInfoAsync, tidak lewat FormData RN).
// uploadAsync memakai nama berkas lokal sebagai filename multipart, jadi berkas disalin dulu ke
// cacheDirectory dengan nama yang diminta lalu dihapus setelah unggah.
export const expoAttachmentUpload: UploadLike = async (req) => {
  const safeName = req.filename.replace(/[^A-Za-z0-9._-]/g, '_') || 'attachment';
  const cacheDir = FileSystem.cacheDirectory;
  let sourceUri = req.fileUri;
  let tempUri: string | null = null;
  if (cacheDir) {
    const dir = `${cacheDir}confluence-upload-${Date.now()}-${Math.floor(Math.random() * 1e6)}/`;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    tempUri = dir;
    await FileSystem.copyAsync({ from: req.fileUri, to: dir + safeName });
    sourceUri = dir + safeName;
  }
  try {
    const res = await FileSystem.uploadAsync(req.url, sourceUri, {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: req.fieldName,
      mimeType: req.mimeType,
      headers: req.headers,
    });
    return { status: res.status, headers: (res.headers ?? {}) as Record<string, string>, body: res.body ?? '' };
  } finally {
    if (tempUri) await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => undefined);
  }
};

// Unduh gambar Screen Capture (URL dari impor defect) ke cacheDirectory. Nama lampiran di Jira ditentukan
// pemanggil, jadi nama berkas lokal cukup unik. Status dan Content-Type diperiksa di utils/defectImportFlow.
export const expoScreenshotDownloadPort: ScreenshotDownloadPort = {
  async download(url) {
    const cacheDir = FileSystem.cacheDirectory;
    if (!cacheDir) throw new Error('cacheDirectory unavailable');
    const target = `${cacheDir}defect-shot-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const res = await FileSystem.downloadAsync(url, target);
    const headers = (res.headers ?? {}) as Record<string, string>;
    const headerType = Object.keys(headers).find((k) => k.toLowerCase() === 'content-type');
    return {
      status: res.status,
      uri: res.uri,
      contentType: res.mimeType ?? (headerType ? headers[headerType] : null),
    };
  },
  async remove(uri) {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  },
};

// Unggah lampiran Jira (multipart) lewat uploadAsync. Header dari jiraClient dipakai apa adanya, tanpa
// header tipe konten manual: boundary diisi native. Galat dilempar ke pemanggil (jiraClient menangkapnya).
export const expoAttachmentUploader: AttachmentUploader = async (req) => {
  const result = await FileSystem.uploadAsync(req.url, req.fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: 'file',
    mimeType: req.mimeType,
    headers: req.headers,
  });
  return { status: result.status, body: result.body };
};

// Unduh lampiran tiket Jira (Requirement 29.2) ke cacheDirectory/jira-attachments/ dengan header dari pemuat.
// Nama berkas lokal sudah dibersihkan pemanggil (safeCacheFileName). Berkas dihapus bila status bukan 200.
const JIRA_ATTACHMENT_DIR = 'jira-attachments/';

export const expoAttachmentDownloadPort: AttachmentDownloadPort = async (req) => {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) throw new Error('cacheDirectory unavailable');
  const dir = `${cacheDir}${JIRA_ATTACHMENT_DIR}`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const target = `${dir}${Date.now()}-${Math.floor(Math.random() * 1e6)}-${req.fileName}`;
  const res = await FileSystem.downloadAsync(req.url, target, { headers: req.headers });
  if (res.status !== 200) {
    await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => undefined);
    return { status: res.status, uri: null };
  }
  return { status: res.status, uri: res.uri };
};

/** Menghapus seluruh folder cache lampiran Jira (idempotent). Daftar uri tidak diperlukan. */
export const expoAttachmentCleanup: AttachmentCleanup = async () => {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) return;
  await FileSystem.deleteAsync(`${cacheDir}${JIRA_ATTACHMENT_DIR}`, { idempotent: true });
};

// Operasi berkas untuk PDF (Phase 12). Dipakai services/pdfAdapters.ts, sehingga expo-file-system/legacy
// tetap hanya diimpor modul ini. Hapus dan target unduhan dibatasi ke dalam cacheDirectory.
export type PdfDownloadRequest = { url: string; target: string; headers: Record<string, string>; timeoutMs: number };
export type PdfDownloadResult = { status: number; uri: string | null } | { timedOut: true };
export type SafSaveResult = 'saved' | 'cancelled' | 'failed';

/** Hasil `p`, atau 'timeout' bila `p` belum selesai setelah `ms` milidetik. Galat `p` diteruskan. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> {
  return new Promise<T | 'timeout'>((resolve, reject) => {
    const timer = setTimeout(() => resolve('timeout'), ms);
    p.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Hapus idempotent; jalur di luar cacheDirectory (atau folder cache itu sendiri) diabaikan. */
export async function removeInCache(uri: string): Promise<void> {
  if (!isCachePath(uri, FileSystem.cacheDirectory)) return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

/**
 * Port unduh lampiran Confluence (services/confluenceAttachments.ts) ke target di dalam cacheDirectory, dengan
 * header dari fetcher. Folder induk target dibuat dulu. Status bukan 200: berkas dihapus, uri null.
 * Galat jaringan dilempar ke pemanggil (fetcher memetakannya ke 'network').
 */
export const expoCacheDownloadPort: CacheDownloadPort = async (req) => {
  if (!isCachePath(req.target, FileSystem.cacheDirectory)) throw new Error('target outside cache');
  const parent = req.target.slice(0, req.target.lastIndexOf('/') + 1);
  await FileSystem.makeDirectoryAsync(parent, { intermediates: true });
  const res = await FileSystem.downloadAsync(req.url, req.target, { headers: req.headers });
  if (res.status !== 200) {
    await removeInCache(res.uri).catch(() => undefined);
    return { status: res.status, uri: null };
  }
  return { status: res.status, uri: res.uri };
};

/** Folder Cache_Preview `<cacheDirectory>sc-preview/<pageId>/`; null bila pageId bukan angka atau tanpa cache. */
export function scPreviewDir(pageId: string): string | null {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir || typeof pageId !== 'string' || !/^\d+$/.test(pageId)) return null;
  const root = cacheDir.endsWith('/') ? cacheDir : `${cacheDir}/`;
  return `${root}sc-preview/${pageId}/`;
}

export const expoPdfFs = {
  cacheDirectory(): string | null {
    return FileSystem.cacheDirectory;
  },
  /** Isi berkas sebagai base64. `position` dan `length` membaca sebagian (mis. 8 byte pertama). */
  async readBase64(uri: string, opts?: { position: number; length: number }): Promise<string> {
    return FileSystem.readAsStringAsync(
      uri,
      opts ? { encoding: 'base64', position: opts.position, length: opts.length } : { encoding: 'base64' },
    );
  },
  async move(from: string, to: string): Promise<void> {
    await FileSystem.moveAsync({ from, to });
  },
  async ensureDir(uri: string): Promise<void> {
    await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
  },
  /** Hapus idempotent; jalur di luar cacheDirectory (atau folder cache itu sendiri) diabaikan. */
  removeInCache,
  /**
   * Unduh dengan batas waktu lewat createDownloadResumable. Lewat batas: cancelAsync, berkas sebagian dihapus,
   * hasil { timedOut: true }. Status bukan 200: berkas dihapus, uri null. Galat jaringan dilempar ke pemanggil.
   */
  async downloadWithTimeout(req: PdfDownloadRequest): Promise<PdfDownloadResult> {
    if (!isCachePath(req.target, FileSystem.cacheDirectory)) throw new Error('target outside cache');
    const task = FileSystem.createDownloadResumable(req.url, req.target, { headers: req.headers });
    const res = await withTimeout(task.downloadAsync(), req.timeoutMs);
    if (res === 'timeout') {
      await task.cancelAsync().catch(() => undefined);
      await removeInCache(req.target).catch(() => undefined);
      return { timedOut: true };
    }
    if (!res) throw new Error('download cancelled');
    if (res.status !== 200) {
      await removeInCache(res.uri).catch(() => undefined);
      return { status: res.status, uri: null };
    }
    return { status: res.status, uri: res.uri };
  },
  /**
   * Simpan lewat Storage Access Framework (Android). User memilih folder; ditolak menjadi 'cancelled'.
   * `fileName` tanpa ekstensi (ekstensi dari mimeType). Isi base64 baru dibaca setelah izin diberikan.
   */
  async safCreateAndWrite(fileName: string, mimeType: string, readData: () => Promise<string>): Promise<SafSaveResult> {
    try {
      const saf = FileSystem.StorageAccessFramework;
      const perm = await saf.requestDirectoryPermissionsAsync();
      if (!perm.granted) return 'cancelled';
      const data = await readData();
      const fileUri = await saf.createFileAsync(perm.directoryUri, fileName, mimeType);
      await saf.writeAsStringAsync(fileUri, data, { encoding: 'base64' });
      return 'saved';
    } catch {
      return 'failed';
    }
  },
  /** content:// uri agar aplikasi lain dapat membaca berkas lokal (intent VIEW). */
  async contentUriOf(uri: string): Promise<string> {
    return FileSystem.getContentUriAsync(uri);
  },
};

export type ExpoPdfFs = typeof expoPdfFs;
