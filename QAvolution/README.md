# QAvolution (aplikasi Expo)

Aplikasi mobile QAvolution (Expo SDK 58, React Native 0.88, React 19, TypeScript).

## Struktur folder

```
QAvolution/
├── assets/           # ikon aplikasi, splash, dan logo produk (BRImo, Qita, BRILink)
├── plugins/          # config plugin Expo untuk Android (ikon PNG, FLAG_SECURE (nonaktif), tanda tangan rilis, ABI)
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
| `src/screens/WorkspaceScreen.tsx` | Tab Workspace: tabel project urut akses terakhir (sama dengan Dashboard), pagination 5/10/20/50/100 baris (bawaan 5) lewat `TablePager`, dan FAB (Doc Trasher, SQA Generate, Export PDF). Pencarian nama tetap di halaman. Di bawahnya, teks "Menampilkan x–y dari n project" sebaris dengan Tombol Filter yang membuka `WorkspaceFilterSheet` (Status dan Tanggal dibuat). Baris ini tampil bila produk aktif punya project. Filter (pencarian nama, Status, Tanggal dibuat), halaman, dan ukuran halaman dibaca dari `useSessionUiState()`, jadi tetap saat pindah menu dan hilang saat logout atau aplikasi dimatikan. |
| `src/screens/ProjectDetailScreen.tsx` | Detail project di tab Workspace. Baris Jira Task untuk semua project: tambah atau ubah lewat `JiraTaskDialog`, dan buka di Jira. |
| `src/screens/ScPreviewScreen.tsx` | Preview SC Page (Versi Lokal dan Versi Confluence), dibuka dari Detail Project. |
| `src/screens/ScExportScreen.tsx` | Export PDF (Mode Project atau link SC Page) dengan tombol Simpan (Android) dan Buka, dibuka dari FAB Workspace. State dan cache terpisah per tab. |
| `src/screens/scenario/` | Alur scenario: + New Project (`NewProjectScreen.tsx`) dan Generate Project (`ScenarioImportScreen.tsx`), keduanya wajib Jira Task, lalu editor, review, dan run. |
| `src/screens/DefectTrackerScreen.tsx` | Tab Defect Tracker (id tab `history`): grafik dan tabel tiket Jira di bawah Jira Task project In Progress. Baris paling atas, di atas grafik (`hist.actions`), berisi kolom pencarian tiket (`DefectSearchField`) di kiri dan Tombol Filter di kanan. Tombol Filter membuka `DefectFilterSheet` (termasuk filter Project dan key Jira Task dengan saran dari `pickIssues`). Keduanya nonaktif sampai PAT Jira tersimpan, dan baris ini ikut tergulir. Filter dan pencarian dibaca dari `useSessionUiState()`, jadi tetap saat pindah menu dan hilang saat logout atau aplikasi dimatikan. Grafik Status, Priority, kartu Defect Rate (pencarian kedua dengan `statusCategory != Done`), dan tiket per hari. FAB Manual dan Generate, dan tarik untuk refresh. |
| `src/screens/DocTrasherScreen.tsx` | Hapus massal test set Jira, dibuka dari FAB Workspace. |
| `src/screens/SqaGenerateScreen.tsx` | Buat Epic SQA di Jira, dibuka dari FAB Workspace. |
| `src/screens/ProfileScreen.tsx` | Tab Profil: PAT Jira dan Confluence, preferensi, logout. |
| `src/screens/HelpCenterScreen.tsx` | Pusat Bantuan, dibuka dari Profil. |

## Lokasi file penting

| File | Isi |
| --- | --- |
| `App.tsx` | Font, splash animasi, `ThemeProvider`, `I18nProvider`, `ToastProvider`, `SnackbarProvider`, dan `<RootNavigator />`. |
| `src/navigation/RootNavigator.tsx` | Memuat sesi tersimpan, memilih Login atau menu utama, dan menangani logout. |
| `src/navigation/MainTabNavigator.tsx` | Menu utama: `StoreProvider` per PN, coachmark, `SessionUiProvider` (di dalam `CoachmarkProvider`, membungkus `MainTabContent`), state tab, dan isi tab. |
| `src/navigation/SessionUiState.tsx` | `SessionUiProvider` dan `useSessionUiState()`: State UI sesi di state React (memori saja, tanpa AsyncStorage atau SecureStore). Menerapkan `sanitizeForProduct` saat daftar project atau produk aktif berubah, setelah store selesai dimuat. Hook melempar `Error` bila dipakai di luar provider. |
| `src/utils/sessionUiState.ts` | State UI sesi (murni): `SessionUiState`, `INITIAL_SESSION_UI`, `patchSessionUi` (objek sama bila nilai identik), dan `sanitizeForProduct` (filter Project Defect di luar produk aktif atau tanpa Jira Task valid menjadi kosong; ganti produk membuat halaman Workspace 1). |
| `src/navigation/MainTabBar.tsx` | Bar tab bawah; juga mengekspor tipe `MainTab`. |
| `src/services/briam.ts` | Autentikasi dan logout BRIAM. |
| `src/services/jiraClient.ts` | Klien Jira (tiket defect, test set, Epic). `pickIssues({ query, currentJql? })` memanggil issue picker Jira (`GET /rest/api/2/issue/picker`, bawaan `currentJQL` `issuetype = Task`, tanpa sub-task) lewat jalur baca `getJson` ke host `JIRA_BASE_URL`. Query kosong menghasilkan `[]` tanpa request, tanpa PAT tidak ada request, tag HTML di judul dibuang, dan key ganda dibuang. |
| `src/services/workspaceStorage.ts`, `src/services/workspaceSecureStorage.ts` | Penyimpanan workspace berversi per Personal Number; kode bagikan di SecureStore. |
| `src/services/openApp.ts` | Membuka aplikasi produk atau toko aplikasinya. |
| `src/utils/tokenStorage.ts` | Penyimpanan token sesi di SecureStore (password tidak disimpan). |
| `src/constants/config.ts` | URL BRIAM, `USE_MOCK_BRIAM`, `MOCK_CREDENTIALS`, `PRODUCT_APPS`, `OFFICE_HOLIDAYS`, `SPRINT_WORKING_DAYS`. |
| `src/constants/coachSteps.ts` | Langkah tur coachmark per layar. |
| `src/constants/theme.ts` | Warna tema Phase 1 (dijaga tes preservation). Tema aplikasi ada di `src/theme/`. |
| `src/store/StoreProvider.tsx` | Context store workspace. |
| `src/utils/scDocument.ts` | Model dokumen SC (murni) dari project lokal atau dari isi SC Page Confluence. |
| `src/utils/scPdfHtml.ts` | HTML A4 untuk PDF lokal (murni), nama berkas PDF, dan escape teks. |
| `src/services/scPdfExport.ts` | Alur Export PDF: PDF Confluence dulu, lalu cadangan PDF lokal dengan alasannya. |
| `src/services/pdfAdapters.ts` | Port berkas dan cetak PDF. Satu-satunya pengimpor `expo-print`. |
| `src/services/confluenceAttachments.ts` | Unduh gambar evidence dari lampiran Confluence ke cache, hanya ke host yang diizinkan. |
| `src/components/ActionFab.tsx`, `src/utils/actionFab.ts` | FAB generik dengan menu item dan tur mini. Dipakai `WorkspaceFab` dan `components/defect/DefectFab.tsx` (Manual dan Generate). |
| `src/components/TablePager.tsx` | Pager tabel Workspace dan tabel tiket Defect: tombol `<` dan `>`, nomor halaman, dan pilihan jumlah baris. Teks memakai kunci umum `pager.*` di `i18n/locales/common.ts`. |
| `src/components/defect/DefectSearchField.tsx` | Kolom pencarian tiket di kiri Tombol Filter (`flex: 1`): ikon cari, tombol hapus, kirim 600 ms setelah berhenti mengetik (`SEARCH_DEBOUNCE_MS`) atau lewat tombol cari keyboard. Props `value`, `onSearch`, `disabled`. |
| `src/components/defect/DefectIssueTable.tsx` | Tabel tiket Defect: teks "Menampilkan x–y dari n data" di bawah judul, isi tabel, lalu `TablePager` (10/20/50/100 baris). Tanpa kolom pencarian; prop `searching` hanya memilih teks hasil kosong. Dipakai Defect Tracker dan halaman hasil modal tiket. |
| `src/components/defect/DefectCharts.tsx`, `src/utils/defectCharts.ts` | Grafik Defect: Status, Priority, kartu Defect Rate (prop `rate`), lalu tiket per hari. `defectCharts.ts` (murni) menghitung `countByStatus`, `countByPriority`, dan `countPerDay`. |
| `src/utils/defectRate.ts` | Defect Rate (murni): `OPEN_DEFECT_JQL` (`statusCategory != Done`), project dalam cakupan (`scopeProjects`, `scopeScenarioCount`), `defectRate`, `formatRate` (satu desimal, koma untuk id dan titik untuk en), `defectRateView`, dan `RATE_EMPTY` ("–"). |
| `src/components/defect/TaskKeySuggestions.tsx`, `src/utils/taskKeySuggest.ts` | Daftar saran key Jira Task di bawah field key di `DefectFilterSheet` (maksimal 3 baris, tinggi sentuh 44). `taskKeySuggest.ts` (murni): `SUGGEST_PATTERN`, `shouldSuggest`, `localSuggestions`, `mergeSuggestions`, `needsRemote`, `SUGGEST_LIMIT` 3, dan `SUGGEST_DELAY_MS` 400. |
| `src/utils/workspacePaging.ts` | Ukuran halaman Workspace (5, 10, 20, 50, 100; bawaan 5), batas halaman, dan irisan baris. |
| `src/components/FilterButton.tsx` | Tombol Filter bersama tanpa state: pil dengan ikon `funnel-outline`, teks "Filter", dan lencana jumlah filter aktif. Props `count`, `onPress`, `disabled`. Warna dari tema (terang dan gelap). |
| `src/components/FilterSheetFrame.tsx` | Kerangka bottom sheet filter bersama: Modal, backdrop, handle, header dengan tombol tutup, back sistem, area aman, dan tinggi maksimal 85% layar (`SHEET_MAX_RATIO`). Isi hanya dipasang saat terlihat, jadi draft dibuang setiap sheet ditutup. Dipakai `DefectFilterSheet` dan `WorkspaceFilterSheet`. |
| `src/components/WorkspaceFilterSheet.tsx` | Sheet filter Workspace: chip Status, tanggal dibuat Dari dan Sampai (`CalendarPicker`), galat rentang terbalik, Terapkan, dan Reset. |
| `src/utils/filterCount.ts` | Hitungan filter Workspace (`workspaceFilterCount`) dan tampilan lencana (`filterButtonView`), murni. |
| `src/utils/workspaceFilterDraft.ts` | Draft sheet Workspace (murni): draft kosong, urutan dan warna chip status, `draftOf`, `applyWorkspacePatch` (pencarian tetap), dan `canApplyDraft`. |
| `src/utils/defectScope.ts` | Cakupan Defect Tracker (murni): key Jira Task per project, urutan prioritas key filter, Project, lalu bawaan, dan JQL `parent`. |
| `src/utils/jiraTaskCheck.ts` | Pemeriksa Jira Task: format key, PAT Jira, lalu cek issue di Jira. Dipakai form project, Detail Project, dan modal tiket. |

Cache Phase 12 dibersihkan saat layar ditutup: `cache/sc-preview/<pageId>/` saat Preview SC Page
ditutup. Export PDF memakai folder per tab (`cache/sc-export/project/` dan `cache/sc-export/link/`).
Sebelum export, hanya folder tab itu yang dihapus. Saat layar Export PDF ditutup, seluruh
`cache/sc-export/` dihapus. Pembersih menolak jalur di luar folder cache aplikasi. Paket `expo-print`
bersifat native, jadi build APK berikutnya wajib memakai `build-apk.ps1 -Clean`.

Jira Task (Phase 12 Enhancement) disimpan di project (`jiraTaskKey`, `jiraTaskTitle`) tanpa menaikkan
`STATE_VERSION`. Field rusak dibuang saat state dimuat. + New Project dan Generate Project memeriksa
key ke Jira sebelum menyimpan, jadi butuh PAT Jira dan jaringan. Project lama ditambah Jira Task
lewat Detail Project. Cakupan bawaan Defect Tracker adalah Jira Task semua project In Progress di
produk aktif. Tiket project tanpa Jira Task tidak tampil sampai Jira Task ditambahkan, atau sampai
key diisi di filter. Grafik memakai 100 tiket terbaru, sedangkan total cakupan dari `total` respons
Jira, jadi jumlah di grafik Status, Priority, dan tiket per hari bisa lebih kecil dari total.

Lencana Tombol Filter (Phase 12 Enhancement Filter) menghitung satu per field aktif. Rentang tanggal
dihitung 1, walau Dari dan Sampai sama-sama diisi. Lencana tersembunyi saat hitungan 0. Pencarian
nama di Workspace tidak dihitung. Workspace memakai `workspaceFilterCount` (0 sampai 2: Status dan
Tanggal dibuat). Defect Tracker memakai `activeFilterCount` di `utils/defectFilterPanel.ts` (0 sampai
7: Project, key Jira Task, tanggal Created, Priority, Status, Demand, Assignee). Perubahan di sheet
baru berlaku setelah Terapkan. Menutup sheet lewat tombol tutup, backdrop, atau back membuang
perubahan. Rentang tanggal terbalik menampilkan galat dan Terapkan nonaktif. Di Defect Tracker,
tombol Filter nonaktif sampai PAT Jira tersimpan.

State UI sesi (Phase 12 Enhancement 2) dipegang `SessionUiProvider` di `MainTabNavigator`. Layar tab
dibongkar setiap pindah tab, jadi filter dan pencarian Defect Tracker, serta filter, pencarian,
halaman, dan ukuran halaman Workspace kini dibaca dari provider, bukan `useState` lokal. State hanya
di memori: logout atau mematikan aplikasi membongkar provider, dan sesi berikutnya mulai dari
`INITIAL_SESSION_UI`. Halaman dan ukuran halaman tabel tiket Defect tidak ikut disimpan.

Saran key Jira Task muncul bila input field key (setelah di-trim) cocok dengan `SUGGEST_PATTERN`:
kode project, `-`, lalu minimal 3 angka, misalnya pola `BRIMO25-XXX`. Saran lokal dari Jira Task
project Workspace di produk aktif tampil langsung. Bila kurang dari 3, sheet menunggu 400 ms lalu
memanggil `pickIssues` (issue picker Jira, `issuetype = Task`). Saran lokal didahulukan, key ganda
dibuang, maksimal 3. Respons untuk teks lama diabaikan lewat token permintaan, dan jeda yang menunggu
dibatalkan saat sheet ditutup. Bila picker gagal atau PAT Jira belum tersimpan, hanya saran lokal yang
tampil, tanpa pesan galat. Validasi key tetap saat Terapkan.

Defect Rate = tiket defect yang belum selesai (`statusCategory != Done`, dari `total` pencarian kedua
dengan JQL cakupan dan filter yang sama) ÷ jumlah scenario (TC) project dalam cakupan × 100%. Project
dalam cakupan: project In Progress dengan Jira Task di produk aktif (bawaan), project terpilih di
filter Project, atau project di produk aktif yang Jira Task-nya sama dengan key filter. Kartu
menampilkan "–" dengan keterangan bila key filter tidak cocok dengan project mana pun di Workspace
produk aktif, project dalam cakupan belum punya TC, atau request gagal. Nilainya rasio kasar
(pembilang dari Jira, penyebut dari TC lokal), bisa lebih dari 100%, dan 0% bila filter Status hanya
berisi status Done. Pencarian tiket tidak memengaruhi Defect Rate maupun grafik. Kartu ini
menggantikan grafik "Dibuat oleh" (`countByReporter` dan kunci `defect.chart.reporter` sudah dihapus).

Tabel tiket Defect: pencarian pindah dari dalam tabel ke `DefectSearchField` di kiri Tombol Filter
(baris `hist.actions`, di atas grafik). Teks "Menampilkan x–y dari n data" berada tepat di bawah judul
"Jira Defect Tickets", dan footer memakai `TablePager` seperti Workspace. Kunci teks pager menjadi kunci
umum `pager.*` (`ws.pager.*` dan kunci tombol footer lama dihapus).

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
| `withSecureWindow` | FLAG_SECURE pada MainActivity. Saat ini dimatikan di `app.json` dengan opsi `{ "enabled": false }`. |
| `withReleaseSigning` | Tanda tangan rilis dari variabel lingkungan (lihat `docs/release-signing.md`). |
| `withBuildArchs` | Hanya membangun ABI `armeabi-v7a` dan `arm64-v8a` agar APK lebih kecil. |

FLAG_SECURE tidak aktif. `app.json` mendaftarkan `["./plugins/withSecureWindow", { "enabled": false }]`,
jadi screenshot dan rekam layar diizinkan di semua build, dan isi layar juga tampil di thumbnail
Recent Apps. Risikonya: evidence, daftar project, dan kolom PAT bisa ikut tertangkap di screenshot
atau rekaman, lalu tersebar lewat galeri atau aplikasi lain. PDF hasil Export yang disimpan atau
dibuka di aplikasi lain juga tidak terlindungi. Untuk mengaktifkan kembali, ganti entri itu menjadi
`"./plugins/withSecureWindow"` (hapus opsi `enabled: false`). Setiap perubahan entri ini mengubah
`MainActivity`, jadi build APK berikutnya wajib memakai `build-apk.ps1 -Clean`.

Phase 12 Enhancement Filter dan Phase 12 Enhancement 2 tidak mengubah native (tanpa paket baru,
`app.json`, atau plugin), jadi build berikutnya untuk perubahan ini tidak memerlukan `-Clean`. Bila APK belum dibangun ulang sejak
Phase 12 Enhancement, `-Clean` tetap wajib karena FLAG_SECURE dan `expo-print`.

Endpoint PDF Confluence
(`/spaces/flyingpdf/pdfpageexport.action`) belum diuji dengan PAT; bila gagal, aplikasi otomatis
membuat PDF lokal dan menampilkan alasannya.

## Perintah

```
npm run typecheck   # tsc --noEmit
npm test            # jest
npm start           # expo start
```
