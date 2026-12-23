# QAvolution (aplikasi Expo)

Aplikasi mobile QAvolution (Expo SDK 58, React Native 0.88, React 19, TypeScript).

## Struktur folder

```
QAvolution/
├── assets/           # ikon aplikasi, splash, dan logo produk (BRImo, Qita, BRILink)
├── plugins/          # config plugin Expo untuk Android (ikon PNG, FLAG_SECURE, tanda tangan rilis, ABI)
├── src/
│   ├── components/   # UI yang dipakai ulang (ui/, coach/, defect/, brand/, dan komponen lain)
│   ├── constants/    # konfigurasi, katalog produk, langkah coachmark, libur kantor
│   ├── hooks/        # React hooks bersama
│   ├── i18n/         # I18nProvider dan teks id/en per modul (locales/)
│   ├── navigation/   # RootNavigator, MainTabNavigator, OverlayStack, aturan tombol back
│   ├── screens/      # halaman aplikasi (lihat tabel di bawah)
│   ├── services/     # pemanggilan BRIAM, Jira, Confluence, dan penyimpanan perangkat
│   ├── store/        # state management workspace
│   ├── theme/        # ThemeProvider dan palet warna
│   ├── types/        # model data
│   ├── utils/        # fungsi murni (format, validasi, keputusan tampilan)
│   └── __tests__/    # tes lintas modul (preservation, keamanan, konfigurasi)
└── App.tsx
```

Setiap folder kode menyimpan tesnya sendiri di subfolder `__tests__`
(pola Jest: `**/src/**/__tests__/**/*.test.ts`).

## Halaman

| File | Isi |
| --- | --- |
| `src/screens/LoginScreen.tsx` | Login BRIAM (Personal Number, password, OTP). |
| `src/screens/OnboardingScreen.tsx` | Onboarding 5 slide setelah login pertama. |
| `src/screens/SelectProductScreen.tsx` | Pilih produk (BRImo, Qita, BRILink). |
| `src/screens/DashboardScreen.tsx` | Tab Dashboard: sprint, project terbaru, menu "+ New Project". |
| `src/screens/WorkspaceScreen.tsx` | Tab Workspace: daftar project dan FAB (Doc Trasher, SQA Generate). |
| `src/screens/ProjectDetailScreen.tsx` | Detail project di tab Workspace. |
| `src/screens/scenario/` | Alur scenario: editor, review, dan run. |
| `src/screens/DefectTrackerScreen.tsx` | Tab Defect Tracker (id tab `history`): grafik dan tabel tiket Jira. |
| `src/screens/DocTrasherScreen.tsx` | Hapus massal test set Jira, dibuka dari FAB Workspace. |
| `src/screens/SqaGenerateScreen.tsx` | Buat Epic SQA di Jira, dibuka dari FAB Workspace. |
| `src/screens/ProfileScreen.tsx` | Tab Profil: PAT Jira dan Confluence, preferensi, logout. |
| `src/screens/HelpCenterScreen.tsx` | Pusat Bantuan, dibuka dari Profil. |

## Lokasi file penting

| File | Isi |
| --- | --- |
| `App.tsx` | Font, splash animasi, `ThemeProvider`, `I18nProvider`, `ToastProvider`, `SnackbarProvider`, dan `<RootNavigator />`. |
| `src/navigation/RootNavigator.tsx` | Memuat sesi tersimpan, memilih Login atau menu utama, dan menangani logout. |
| `src/navigation/MainTabNavigator.tsx` | Menu utama: `StoreProvider` per PN, coachmark, state tab, dan isi tab. |
| `src/navigation/MainTabBar.tsx` | Bar tab bawah; juga mengekspor tipe `MainTab`. |
| `src/services/briam.ts` | Autentikasi dan logout BRIAM. |
| `src/services/jiraClient.ts` | Klien Jira (tiket defect, test set, Epic). |
| `src/services/workspaceStorage.ts`, `src/services/workspaceSecureStorage.ts` | Penyimpanan workspace berversi per Personal Number; kode bagikan di SecureStore. |
| `src/services/openApp.ts` | Membuka aplikasi produk atau toko aplikasinya. |
| `src/utils/tokenStorage.ts` | Penyimpanan token sesi di SecureStore (password tidak disimpan). |
| `src/constants/config.ts` | URL BRIAM, `USE_MOCK_BRIAM`, `MOCK_CREDENTIALS`, `PRODUCT_APPS`, `OFFICE_HOLIDAYS`, `SPRINT_WORKING_DAYS`. |
| `src/constants/coachSteps.ts` | Langkah tur coachmark per layar. |
| `src/constants/theme.ts` | Warna tema Phase 1 (dijaga tes preservation). Tema aplikasi ada di `src/theme/`. |
| `src/store/StoreProvider.tsx` | Context store workspace. |

Untuk kompatibilitas, `utils/tokenStorage.ts` mengekspor ulang `Session`, dan
`constants/config.ts` mengekspor ulang `ProductApp`.

## Navigasi

Navigasi memakai state sederhana (`useState`), tanpa library React Navigation.
`RootNavigator` memilih Login atau menu utama berdasarkan sesi, dan `MainTabNavigator`
menyimpan tab yang aktif. Tombol back Android mengikuti `navigation/backAction.ts`:
tutup overlay teratas (`OverlayStack`), lalu detail project, lalu kembali ke Dashboard.

## Build Android

Folder `android/` dibuat oleh `expo prebuild` dan tidak di-commit. Semua penyesuaian native
ada di `plugins/`:

| Plugin | Fungsi |
| --- | --- |
| `withPngLauncherIcons` | Ikon launcher PNG. |
| `withSecureWindow` | FLAG_SECURE pada MainActivity. |
| `withReleaseSigning` | Tanda tangan rilis dari variabel lingkungan (lihat `docs/release-signing.md`). |
| `withBuildArchs` | Hanya membangun ABI `armeabi-v7a` dan `arm64-v8a` agar APK lebih kecil. |

## Perintah

```
npm run typecheck   # tsc --noEmit
npm test            # jest
npm start           # expo start
```
