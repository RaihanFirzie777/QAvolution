// Palet warna QAvolution (brand: Check-Q Nusantara, lihat assets brand/tokens.json).
// Satu warna aksen per mode. Hijau/kuning/merah hanya untuk status (Pass/Blocked/Fail, sukses, error).

export const BRAND = {
  nusantaraBlue: '#0857C3',
  mentariBlue: '#71C5EB',
  samudraNavy: '#061B3A',
  cakrawalaBlue: '#307FE2',
  cakrawalaTeal: '#0E7C9E',
  white: '#FFFFFF',
} as const;

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  ink2: string;
  ink3: string;
  placeholder: string;
  line: string;
  lineStrong: string;
  /** Warna aksen utama: tombol primer, link, elemen terpilih. */
  brand: string;
  brandPress: string;
  brandTint: string;
  brandTintLine: string;
  /** Teks/ikon di atas `brand`. */
  onBrand: string;
  ok: string;
  okBg: string;
  okLine: string;
  warn: string;
  warnBg: string;
  warnLine: string;
  danger: string;
  dangerBg: string;
  dangerLine: string;
  neutralTile: string;
  overlay: string;
  toastBg: string;
  toastText: string;
  skeleton: string;
};

export const light: Palette = {
  bg: '#F4F6F9',
  surface: '#FFFFFF',
  surface2: '#F8FAFC',
  ink: BRAND.samudraNavy,
  ink2: '#44546C',
  ink3: '#66758A',
  placeholder: '#98A3B3',
  line: '#E2E7EE',
  lineStrong: '#CDD5E0',
  brand: BRAND.nusantaraBlue, // putih di atasnya 6.64:1
  brandPress: '#06469C',
  brandTint: '#E9F1FC',
  brandTintLine: '#C3D8F5',
  onBrand: '#FFFFFF',
  ok: '#067647',
  okBg: '#ECFDF3',
  okLine: '#ABEFC6',
  warn: '#B54708',
  warnBg: '#FFFAEB',
  warnLine: '#FEDF89',
  danger: '#B42318',
  dangerBg: '#FEF3F2',
  dangerLine: '#FECDCA',
  neutralTile: '#EEF2F6',
  overlay: 'rgba(6,27,58,0.45)',
  toastBg: BRAND.samudraNavy,
  toastText: '#FFFFFF',
  skeleton: '#E6EBF1',
};

export const dark: Palette = {
  bg: BRAND.samudraNavy,
  surface: '#0B2548',
  surface2: '#0F2D55',
  ink: '#EAF1FA',
  ink2: '#B4C3D6',
  ink3: '#8A9BB2',
  placeholder: '#6B7D96',
  line: '#1C3A63',
  lineStrong: '#2A4B78',
  brand: BRAND.mentariBlue, // navy di atasnya 7.33:1
  brandPress: '#5AB3DD',
  brandTint: 'rgba(113,197,235,0.14)',
  brandTintLine: 'rgba(113,197,235,0.38)',
  onBrand: BRAND.samudraNavy,
  ok: '#47CD89',
  okBg: 'rgba(71,205,137,0.12)',
  okLine: 'rgba(71,205,137,0.38)',
  warn: '#F5B94A',
  warnBg: 'rgba(245,185,74,0.12)',
  warnLine: 'rgba(245,185,74,0.38)',
  danger: '#F97066',
  dangerBg: 'rgba(249,112,102,0.12)',
  dangerLine: 'rgba(249,112,102,0.38)',
  neutralTile: '#12325D',
  overlay: 'rgba(0,0,0,0.55)',
  toastBg: '#EAF1FA',
  toastText: BRAND.samudraNavy,
  skeleton: '#12325D',
};

// Di Android, fontWeight tidak memilih file font kustom, jadi tiap bobot punya family sendiri.
export const font = {
  regular: 'IBMPlexSans_400Regular',
  medium: 'IBMPlexSans_500Medium',
  semibold: 'IBMPlexSans_600SemiBold',
  bold: 'IBMPlexSans_700Bold',
  mono: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium',
} as const;

export const radius = { sm: 6, md: 8, lg: 10, xl: 14 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
