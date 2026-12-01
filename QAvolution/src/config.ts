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
export type ProductApp = {
  id: string;
  name: string;
  androidPackage: string; // '' jika belum dikonfirmasi
  iosScheme: string | null;
  playStoreUrl: string | null;
  appStoreUrl: string | null;
};

export const PRODUCT_APPS: ProductApp[] = [
  {
    id: 'brimo',
    name: 'BRImo',
    androidPackage: 'id.co.bri.brimo',
    iosScheme: 'brimo://', // TODO: konfirmasi
    playStoreUrl: 'https://play.google.com/store/apps/details?id=id.co.bri.brimo',
    appStoreUrl: null, // TODO: konfirmasi
  },
  {
    id: 'qita',
    name: 'Qita by BRI',
    androidPackage: '', // TODO: konfirmasi
    iosScheme: null, // TODO: konfirmasi
    playStoreUrl: null, // TODO: konfirmasi
    appStoreUrl: null, // TODO: konfirmasi
  },
];

// Daftar libur kantor (waktu lokal perangkat), format YYYY-MM-DD.
// Placeholder: daftar ini dikelola pengguna. Tambahkan tanggal libur kantor di sini.
// Entri yang tidak valid diabaikan oleh kalkulator sprint.
export const OFFICE_HOLIDAYS: string[] = [
  // '2025-01-01',
];

// Panjang sprint dalam hari kerja (Senin-Jumat, di luar OFFICE_HOLIDAYS)
export const SPRINT_WORKING_DAYS = 14;
