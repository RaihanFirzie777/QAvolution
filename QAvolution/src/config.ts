// Konfigurasi BRIAM (ForgeRock OpenAM)
export const BRIAM_BASE_URL = 'https://am.bri.co.id/openam';

// Realm root. Ubah jika BRIAM memakai realm lain, mis. '/employee'
export const BRIAM_REALM_PATH = '/json/realms/root/authenticate';

// Jika BRIAM memakai authentication chain/service tertentu, isi di sini (opsional)
export const BRIAM_AUTH_SERVICE: string | null = null;

// MODE DEMO: true = login memakai data dummy, tanpa koneksi ke BRIAM.
// Ubah ke false untuk login ke BRIAM asli.
export const USE_MOCK_BRIAM = true;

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
