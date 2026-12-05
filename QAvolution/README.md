# QAvolution (aplikasi Expo)

Aplikasi mobile QAvolution (Expo SDK 58, React Native 0.88, React 19, TypeScript).

## Struktur folder

```
QAvolution/
├── src/
│   ├── assets/       # gambar, ikon, font
│   ├── components/   # UI kecil yang dipakai ulang (Button, Input, Card)
│   ├── constants/    # konfigurasi dan tema (konstanta aplikasi)
│   ├── navigation/   # perpindahan antar halaman
│   ├── screens/      # halaman aplikasi (LoginScreen, HomeScreen, ProfileScreen)
│   ├── services/     # pemanggilan ke backend / API eksternal
│   ├── store/        # state management workspace
│   ├── types/        # interface/model data JSON
│   ├── utils/        # helper (format, validasi form, penyimpanan token)
│   └── __tests__/    # tes lintas modul (preservation, bugCondition)
└── App.tsx
```

| Folder | Fungsi |
| --- | --- |
| `src/assets/` | Gambar, ikon, font. Saat ini masih kosong (hanya README). |
| `src/components/` | UI kecil yang dipakai ulang (Button, Input, Card). |
| `src/screens/` | Halaman aplikasi (LoginScreen, HomeScreen, ProfileScreen). |
| `src/navigation/` | Perpindahan antar halaman. |
| `src/services/` | Pemanggilan ke backend / API eksternal. |
| `src/types/` | Interface/model data JSON. |
| `src/utils/` | Helper (format, validasi form, penyimpanan token). |
| `src/constants/` | Konfigurasi BRIAM, katalog produk, libur kantor, panjang sprint, dan tema warna. |
| `src/store/` | State management workspace (Provider, selector, mutasi, data awal). |

Setiap folder kode menyimpan tesnya sendiri di subfolder `__tests__`
(pola Jest: `**/src/**/__tests__/**/*.test.ts`).

## Lokasi file

| File | Isi |
| --- | --- |
| `App.tsx` | Hanya `SafeAreaProvider`, `StatusBar`, dan `<RootNavigator />`. |
| `src/navigation/RootNavigator.tsx` | Memuat sesi tersimpan (spinner), memilih Login atau menu utama, dan menangani logout. |
| `src/navigation/MainTabNavigator.tsx` | Menu utama: `StoreProvider`, header, banner gagal simpan, state tab, dan isi tab. |
| `src/navigation/MainTabBar.tsx` | Bar tab bawah; juga mengekspor tipe `MainTab`. |
| `src/screens/LoginScreen.tsx` | Login BRIAM (Personal Number, password, OTP). |
| `src/screens/DashboardScreen.tsx` | Tab Dashboard. |
| `src/screens/WorkspaceScreen.tsx` | Tab Workspace. |
| `src/screens/HistoryScreen.tsx` | Tab History. |
| `src/screens/ProfileScreen.tsx` | Tab Profil. |
| `src/screens/workspace/RequirementAnalyzer.tsx` | Modul Requirement Analyzer di Workspace. |
| `src/screens/workspace/TestCaseStudio.tsx` | Modul Test Case Studio di Workspace. |
| `src/screens/workspace/EvidenceReporting.tsx` | Modul Evidence & Reporting di Workspace. |
| `src/components/AppCard.tsx` | Kartu aplikasi produk. |
| `src/services/briam.ts` | Autentikasi dan logout BRIAM. |
| `src/services/profile.ts` | Mengambil nama tampilan dari BRIAM. |
| `src/services/openApp.ts` | Membuka aplikasi produk (BRImo, dll.) atau toko aplikasinya. |
| `src/services/workspaceStorage.ts` | Adapter AsyncStorage berversi untuk data workspace. |
| `src/types/workspace.ts` | Model data workspace (requirement, test case, evidence, aktivitas). |
| `src/types/session.ts` | Tipe `Session` (personalNumber, tokenId, loginAt). |
| `src/types/product.ts` | Tipe `ProductApp`. |
| `src/types/index.ts` | Barrel ekspor semua tipe. |
| `src/utils/tokenStorage.ts` | Penyimpanan token sesi di SecureStore (password tidak disimpan). |
| `src/utils/sprint.ts` | Perhitungan jendela sprint (hari kerja). |
| `src/utils/ids.ts` | Pembuat id berurutan. |
| `src/constants/config.ts` | URL BRIAM, `USE_MOCK_BRIAM`, `MOCK_CREDENTIALS`, `PRODUCT_APPS`, `OFFICE_HOLIDAYS`, `SPRINT_WORKING_DAYS`. |
| `src/constants/theme.ts` | Warna tema. |
| `src/store/StoreProvider.tsx` | Context store workspace. |
| `src/store/selectors.ts` | Selector (membaca state). |
| `src/store/mutations.ts` | Mutasi (mengubah state). |
| `src/store/seed.ts` | Data awal workspace. |

Untuk kompatibilitas, `utils/tokenStorage.ts` mengekspor ulang `Session`, dan
`constants/config.ts` mengekspor ulang `ProductApp`.

## Kenapa ada `constants/` dan `store/`

Dua folder ini tidak ada di contoh struktur awal, tetapi sengaja dibuat:

- `constants/` berisi nilai tetap yang dibaca banyak bagian aplikasi (konfigurasi
  BRIAM, katalog produk, libur kantor, panjang sprint, dan tema). Nilai ini bukan
  helper (`utils/`) dan bukan pemanggilan API (`services/`), jadi dipisah agar mudah
  dicari dan diubah.
- `store/` berisi state management workspace saja: Provider, selector, mutasi, dan
  data awal. Penyimpanan ke perangkat ada di `services/workspaceStorage.ts`, tipe
  datanya di `types/workspace.ts`, dan helper sprint/id di `utils/`.

## Navigasi

Navigasi masih memakai state sederhana (`useState`), tanpa library React Navigation.
`RootNavigator` memilih Login atau menu utama berdasarkan sesi, dan `MainTabNavigator`
menyimpan tab yang aktif. Jika nanti React Navigation dipasang, cukup isi folder
`navigation/` yang diganti; screen, service, dan store tidak perlu diubah.

## Perintah

```
npm run typecheck   # tsc --noEmit
npm test            # jest
npm start           # expo start
```
