import type { ProductApp } from '../types/product';
// Konfigurasi BRIAM (ForgeRock OpenAM)
export const BRIAM_BASE_URL = 'https://am.bri.co.id/openam';

// Realm root. Ubah jika BRIAM memakai realm lain, mis. '/employee'
export const BRIAM_REALM_PATH = '/json/realms/root/authenticate';

// Jika BRIAM memakai authentication chain/service tertentu, isi di sini (opsional)
export const BRIAM_AUTH_SERVICE: string | null = null;

// MODE DEMO: true = login memakai data dummy, tanpa koneksi ke BRIAM.
// false = login ke BRIAM asli (dipilih pengguna).
export const USE_MOCK_BRIAM = false;

// Data dummy untuk mode demo
export const MOCK_CREDENTIALS = {
  personalNumber: '12345678',
  password: 'qavolution123',
  otp: '123456',
};

// Katalog aplikasi produk (menu Produk)
export type { ProductApp } from '../types/product';

export const PRODUCT_APPS: ProductApp[] = [
  {
    id: 'brimo',
    name: 'BRImo',
    // Varian dev BRImo memakai paket yang sama dengan produksi.
    androidPackage: 'id.co.bri.brimo',
    iosScheme: 'brimo://', // TODO: konfirmasi
    playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brimo',
    appStoreUrl: null, // TODO: konfirmasi
  },
  {
    id: 'qita',
    name: 'Qita by BRI',
    androidPackage: 'id.co.bri.brimons',
    iosScheme: null, // TODO: konfirmasi
    playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brimons',
    appStoreUrl: null, // TODO: konfirmasi
  },
  {
    id: 'brilink',
    name: 'BRILink Mobile',
    androidPackage: 'id.co.bri.brilinkmobile',
    iosScheme: null,
    playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brilinkmobile',
    appStoreUrl: null,
  },
];

// Phase 11 Part 4 (Requirement 27.1, A18): kode produk untuk saran Project_Key_SQA
// (`SQA` + kode + dua digit tahun, contoh SQABRIMO26). Kunci objek = id di PRODUCT_APPS.
// BRIMO berasal dari project Jira SQABRIMO26. QITA dan BRILINK masih tebakan; user tetap dapat
// mengubah key di layar SQA Generate. Produk tanpa entri di sini tidak mendapat saran key.
export const SQA_PROJECT_CODE_BY_PRODUCT: Readonly<Record<string, string>> = {
  brimo: 'BRIMO',
  qita: 'QITA',
  brilink: 'BRILINK',
};

// Daftar libur kantor (waktu lokal perangkat), format YYYY-MM-DD.
// Placeholder: daftar ini dikelola pengguna. Tambahkan tanggal libur kantor di sini.
// Entri yang tidak valid diabaikan oleh kalkulator sprint.
export const OFFICE_HOLIDAYS: string[] = [
  // '2025-01-01',
];

// Panjang sprint dalam hari kerja (Senin-Jumat, di luar OFFICE_HOLIDAYS)
export const SPRINT_WORKING_DAYS = 14;

// Phase 4: label perangkat untuk evidence dan baris "Screen Capture (<label>)" di halaman Confluence.
export const DEVICE_LABELS: readonly string[] = ['Android', 'iOS', 'Huawei'];
// Pilihan device mengikuti platform: Android hanya 'Android', iOS hanya 'iOS'.
export const ANDROID_DEVICE_LABELS: readonly string[] = ['Android'];
export const IOS_DEVICE_LABELS: readonly string[] = ['iOS'];
export function deviceLabelsForPlatform(os: string): readonly string[] {
  return os === 'ios' ? IOS_DEVICE_LABELS : ANDROID_DEVICE_LABELS;
}

// Phase 4: sufiks host yang boleh menerima sesi BRIAM / token Confluence.
// Entri dengan titik di depan cocok untuk subdomain, dan host persis tanpa titik (bri.co.id).
export const CONFLUENCE_ALLOWED_HOST_SUFFIXES: readonly string[] = ['.bri.co.id'];

// Phase 9 (Requirement 18, D29): URL tetap untuk tes koneksi PAT. Tes koneksi tidak memakai host
// dari link folder project. Host ini tetap harus lolos CONFLUENCE_ALLOWED_HOST_SUFFIXES.
export const CONFLUENCE_CONNECTION_TEST_URL = 'https://confluence.bri.co.id/';

// Fitur AI (Generate via AI, dokumen sumber FRD/TRD) dinonaktifkan karena belum ada akses LLM dari luar.
// Gating hanya di UI; data tersimpan dan tipe ProjectMode tidak berubah.
export const AI_GENERATION_ENABLED = false;
