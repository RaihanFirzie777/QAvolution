// Adapter Expo untuk port EvidenceFs, PickerPort, dan CsvPickerPort. Tipis, tanpa logika, tidak diuji unit.
// Satu-satunya modul yang mengimpor expo-file-system/legacy, expo-image-picker, dan expo-document-picker.
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';

import type { UploadLike } from './confluence';
import type { CsvPickerPort } from './csvFilePicker';
import type { EvidenceFs } from './evidenceStorage';
import type { PickerPort } from './mediaPicker';

export const expoEvidenceFs: EvidenceFs = {
  documentDirectory: FileSystem.documentDirectory,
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
