// Katalog aplikasi produk (lihat PRODUCT_APPS di src/constants/config.ts).
export type ProductApp = {
  id: string;
  name: string;
  androidPackage: string; // '' jika belum dikonfirmasi
  iosScheme: string | null;
  playStoreUrl: string | null;
  appStoreUrl: string | null;
};
