# Requirements Document

## Introduction

Phase 9 merapikan navigasi dan beberapa layar QAvolution berdasarkan tujuh permintaan user:

1. Menu "History" diganti namanya menjadi "Defect Tracker". Fiturnya masih "segera hadir", sehingga hanya label menu yang berubah.
2. Halaman utama Workspace hanya berisi Total Project dan tipe produk yang dipilih, lalu daftar project dengan nama dan jumlah TC.
3. Menekan sebuah project membuka halaman detail project. Halaman itu menampilkan informasi seperti kartu run: tag produk, tanggal, judul, angka Pass/Fail/Blocked/Total, status Confluence, tombol Open in Confluence, dan daftar dropdown TC dengan chip hasil.
4. Setiap halaman non-root punya tombol back di pojok kiri atas.
5. OTP pada layar login dimasking.
6. Setelah Log Out, layar login menampilkan snackbar berhasil logout.
7. Di Dashboard (Sprint summary), user menentukan sendiri tanggal mulai dan tanggal akhir sprint.

Fase ini tidak menambah paket, tidak menaikkan `STATE_VERSION`, dan tidak memakai migrasi. Satu-satunya perubahan data adalah field opsional untuk tanggal sprint per produk. Setelah user menjawab semua asumsi dan pertanyaan terbuka, ada tiga tambahan: judul AppBar layar Defect Tracker ikut berubah, tombol back di langkah OTP login, dan Sprint summary dihitung dari project dan run scenario. Jawaban user ada di bagian "Keputusan Pengguna" di akhir dokumen. Satu asumsi baru (A9, aturan hitung Sprint summary dari data scenario) masih menunggu konfirmasi.

## Glossary

- **QAvolution_App**: Aplikasi mobile QAvolution yang dibangun dengan Expo dan React Native (TypeScript).
- **Tab_Defect_Tracker**: Tab keempat navigasi bawah (kunci `history`) yang sebelumnya berlabel "History". Layarnya (`HistoryScreen`) memuat `DefectPlaceholder` "Segera Hadir".
- **Label_Tab**: Teks tab pada `MainTabBar`, diambil dari kunci i18n `tab.<key>`.
- **Produk_Aktif**: Produk yang dipilih user di Dashboard dan disimpan di `state.activeProductId`.
- **Layar_Workspace**: Layar tab Workspace (`WorkspaceScreen`).
- **Ringkasan_Workspace**: Bagian atas Layar_Workspace yang berisi Total_Project dan tipe Produk_Aktif.
- **Total_Project**: Jumlah Scenario_Project milik Produk_Aktif.
- **Baris_Project**: Satu baris pada daftar project di Layar_Workspace, berisi nama project dan Jumlah_TC.
- **Jumlah_TC**: Jumlah ScenarioTestCase pada satu Scenario_Project, dari `scenarioTestCasesForProject(state, projectId).length`.
- **Scenario_Project**: Project scenario Phase 4 yang berisi ScenarioTestCase dan dapat memiliki ProjectRun.
- **Detail_Project**: Layar baru (`ProjectDetailScreen`) yang dibuka dari Baris_Project.
- **Run_Card**: Komponen `RunCard` yang menampilkan satu ProjectRun (tag produk, waktu, judul, Stats, ConfluenceBadge, tombol Open in Confluence atau Send/Resend, lalu TcDropdown per TC).
- **TC_Dropdown**: Baris test case yang dapat dibuka dan ditutup (`TcDropdown`, `ProjectTestCaseDropdown`).
- **Dialog_Hapus**: `HapusDialog` yang sudah ada untuk menghapus Scenario_Project.
- **Project_Terkunci**: Scenario_Project yang `isDeleteLocked` bernilai benar, sehingga tidak dapat dihapus.
- **AppBar**: Komponen `AppBar` di `components/ui/index.tsx`. Prop `onBack` menampilkan ikon chevron-back di kiri.
- **Tombol_Back**: Ikon chevron-back AppBar di pojok kiri atas.
- **Layar_Root**: Dashboard, yaitu layar yang tidak memiliki Tombol_Back.
- **Layar_Tab_Non_Root**: Layar tab Workspace, Defect Tracker, dan Profile.
- **Layar_Scenario**: `ScenarioRunScreen` (termasuk variasi notFound), `GuidedRunScreen`, `ScenarioReviewScreen` untuk project non-Draft (termasuk notFound), `RunConfirmationScreen` semua fase, dan `MissingProject` di `ScenarioFlow.tsx`.
- **Langkah_OTP**: Langkah kedua `LoginScreen` (`step === 'otp'`).
- **Kotak_OTP**: Komponen `OtpInput` berisi enam kotak digit.
- **Karakter_Mask**: Karakter "•" (U+2022) yang menggantikan digit OTP di kotak.
- **SnackbarProvider**: Provider `components/SnackbarProvider.tsx` dengan hook `useSnackbar`. Di luar provider, `useSnackbar` tidak melakukan apa-apa.
- **Snackbar_Logout**: Snackbar dengan pesan "Berhasil logout" (id) atau "Logged out successfully" (en) yang tampil di Layar_Login.
- **Layar_Login**: `LoginScreen` yang dirender `RootNavigator` ketika tidak ada sesi.
- **Sprint_Summary**: Bagian Dashboard (`ActiveProductSections`) yang menampilkan jumlah Project, Test Case, Pass, dan Fail dalam satu Sprint_Window. Angkanya dihitung dari data scenario oleh `sprintScenarioSummary` (Requirement 7.15 sampai 7.21).
- **Sprint_Window**: Rentang waktu hitung Sprint_Summary, dengan `start` dan `end`.
- **Window_Otomatis**: Sprint_Window dari `computeSprintWindow(new Date())`, yaitu 14 hari kerja mundur dari hari kerja terakhir, melewati akhir pekan dan `OFFICE_HOLIDAYS`.
- **Rentang_Kustom**: Pasangan tanggal mulai dan tanggal akhir yang diisi user untuk satu produk.
- **Format_Tanggal_Sprint**: Teks tanggal `DD/MM/YYYY` dengan hari dan bulan dua digit dan tahun empat digit.
- **Hari_Kerja_Rentang**: Jumlah hari Senin sampai Jumat pada Rentang_Kustom, termasuk hari mulai dan hari akhir, tanpa memperhitungkan `OFFICE_HOLIDAYS`.
- **App_State**: Data aplikasi pada AsyncStorage key `qavolution.phase3.state` dengan `STATE_VERSION` 2.
- **Phase_1_Files**: Empat file yang di-hash oleh `src/__tests__/preservation.test.ts`: `screens/LoginScreen.tsx`, `services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`. Hanya `screens/LoginScreen.tsx` yang boleh diubah di Phase 9 (K2).

## Requirements

### Requirement 1: Label menu Defect Tracker

**User Story:** Sebagai tester, saya ingin menu History bernama "Defect Tracker", agar nama menu sesuai fitur pelacakan defect yang akan datang.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menampilkan Label_Tab untuk Tab_Defect_Tracker sebagai "Defect Tracker" untuk bahasa Indonesia dan bahasa Inggris.
2. THE QAvolution_App SHALL mengubah Label_Tab itu hanya lewat kunci i18n `tab.history`, dan SHALL NOT mengubah kunci tab `history` yang dipakai kode.
3. THE QAvolution_App SHALL NOT mengubah isi Tab_Defect_Tracker, yaitu `DefectPlaceholder`.
4. THE QAvolution_App SHALL NOT menampilkan teks "History" sebagai label menu di mana pun setelah perubahan ini.
5. THE QAvolution_App SHALL menampilkan judul AppBar layar Defect Tracker (`hist.defect.title`) sebagai "Defect Tracker" untuk bahasa Indonesia dan bahasa Inggris (keputusan K5).

### Requirement 2: Halaman utama Workspace

**User Story:** Sebagai tester, saya ingin halaman Workspace ringkas, berisi total project dan produk yang dipilih lalu daftar project dengan jumlah TC, agar saya cepat menemukan project yang saya cari.

#### Acceptance Criteria

1. THE Layar_Workspace SHALL menampilkan Ringkasan_Workspace yang berisi Total_Project dan tipe Produk_Aktif.
2. THE Layar_Workspace SHALL menampilkan di bawah Ringkasan_Workspace satu Baris_Project untuk setiap Scenario_Project milik Produk_Aktif, berisi nama project dan Jumlah_TC.
3. THE Layar_Workspace SHALL mengurutkan Baris_Project dari project terbaru ke terlama, sama dengan `projectsNewestFirst`.
4. THE Total_Project SHALL sama dengan jumlah Baris_Project yang ditampilkan.
5. WHEN Produk_Aktif ada dan tidak punya Scenario_Project, THE Layar_Workspace SHALL menampilkan Total_Project 0 dan EmptyState tanpa daftar.
6. WHEN `state.activeProductId` kosong, THE Layar_Workspace SHALL menampilkan Total_Project 0 dan ajakan memilih produk di Dashboard, tanpa daftar project.
7. THE Layar_Workspace SHALL NOT menampilkan bagian "Scenario results" (daftar Run_Card semua produk), tombol Hapus, atau dropdown TC pada halaman utama ini.
8. WHEN tester menekan sebuah Baris_Project, THE QAvolution_App SHALL membuka Detail_Project untuk project itu (Requirement 3).
9. THE QAvolution_App SHALL menyediakan teks baru Layar_Workspace lewat i18n bahasa Indonesia dan bahasa Inggris.

### Requirement 3: Detail project

**User Story:** Sebagai tester, saya ingin membuka satu project dan melihat hasil run-nya seperti kartu run, agar saya melihat status, angka hasil, dan daftar TC project itu di satu halaman.

#### Acceptance Criteria

1. WHEN tester menekan Baris_Project, THE QAvolution_App SHALL membuka Detail_Project di dalam tab Workspace, tanpa berpindah tab.
2. THE Detail_Project SHALL menampilkan header berisi judul project, tag produk, dan status project.
3. THE Detail_Project SHALL menampilkan setiap ProjectRun milik project itu sebagai Run_Card, dari run terbaru ke terlama. Run_Card menampilkan tag produk, tanggal, judul, angka Pass/Fail/Blocked/Total, status Confluence, tombol Open in Confluence atau Send/Resend, dan TC_Dropdown per test case dengan chip hasil.
4. WHEN project belum memiliki ProjectRun, THE Detail_Project SHALL menampilkan daftar test case project sebagai TC_Dropdown (`ProjectTestCaseDropdown`).
5. THE Detail_Project SHALL menyediakan Dialog_Hapus dan tombol Hapus project, dengan aturan penghapusan yang sama seperti sebelumnya.
6. WHILE project adalah Project_Terkunci, THE Detail_Project SHALL NOT mengaktifkan penghapusan project.
7. WHEN penghapusan berhasil, THE QAvolution_App SHALL menampilkan snackbar `sc.snack.projectDeleted` dan kembali ke daftar project di Layar_Workspace.
8. WHEN tester menekan Evidence pada Run_Card, THE Detail_Project SHALL membuka `EvidenceViewer` seperti yang dilakukan Layar_Workspace sebelumnya.
9. WHEN tester menekan tombol hardware back Android saat Detail_Project terbuka, THE QAvolution_App SHALL menutup Detail_Project dan kembali ke daftar project, dan SHALL NOT berpindah tab atau membuka dialog logout.
10. WHEN project yang dibuka sudah tidak ada (misalnya sudah dihapus), THE QAvolution_App SHALL kembali ke daftar project dan SHALL NOT menutup aplikasi atau menampilkan layar kosong.
11. THE QAvolution_App SHALL NOT mengubah isi dan perilaku Run_Card selain tempat pemakaiannya.

### Requirement 4: Tombol back di pojok kiri atas

**User Story:** Sebagai tester, saya ingin setiap halaman punya tombol back di pojok kiri atas, agar saya selalu bisa kembali tanpa tombol hardware.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menampilkan Tombol_Back pada AppBar setiap layar non-root berikut: Detail_Project, semua Layar_Scenario, dan `PatGateModal`.
2. THE Layar_Tab_Non_Root SHALL menampilkan Tombol_Back, dan WHEN Tombol_Back ditekan, THE QAvolution_App SHALL berpindah ke tab Dashboard.
3. THE Dashboard SHALL NOT menampilkan Tombol_Back, dan WHEN tombol hardware back Android ditekan di Dashboard, THE QAvolution_App SHALL tetap membuka dialog logout.
4. WHEN Tombol_Back ditekan pada Detail_Project, THE QAvolution_App SHALL kembali ke daftar project di Layar_Workspace.
5. WHEN Tombol_Back ditekan pada Layar_Scenario, THE QAvolution_App SHALL menjalankan aksi yang sama dengan `onClose` atau aksi kembali yang sudah dimiliki layar itu, dan SHALL NOT menghapus data run yang sedang diisi di luar perilaku `onClose` yang ada.
6. WHEN Tombol_Back ditekan pada `PatGateModal`, THE QAvolution_App SHALL menutup modal dengan aksi yang sama seperti tombol "Batal".
7. THE QAvolution_App SHALL NOT mengubah layar yang sudah memiliki Tombol_Back: `NewProjectScreen`, `ScenarioImportScreen`, `ScenarioEditorScreen`, dan `ScenarioReviewScreen` untuk project Draft.
8. WHEN Tombol_Back ditekan pada Langkah_OTP, THE Layar_Login SHALL kembali ke langkah kredensial dengan hasil yang sama seperti tombol "Ganti akun". Perubahan `LoginScreen.tsx` SHALL sekecil mungkin dan memakai penangan "Ganti akun" yang sudah ada (keputusan K2).
9. THE QAvolution_App SHALL NOT menyembunyikan atau menggeser konten AppBar yang sudah ada saat Tombol_Back ditambahkan.

### Requirement 5: Masking OTP

**User Story:** Sebagai pengguna, saya ingin digit OTP tidak terlihat di layar, agar orang di sekitar tidak dapat membacanya.

#### Acceptance Criteria

1. THE Kotak_OTP SHALL menampilkan Karakter_Mask pada setiap kotak yang sudah berisi digit, dan SHALL NOT menampilkan digit aslinya.
2. THE Kotak_OTP SHALL mengaktifkan `secureTextEntry` pada TextInput-nya, dan keyboard numerik SHALL tetap dipakai.
3. THE Kotak_OTP SHALL tetap mengirim nilai digit asli ke `onChangeText`, sehingga verifikasi OTP tidak berubah.
4. THE Kotak_OTP SHALL tetap menampilkan penanda kotak aktif dan kotak kosong seperti sebelumnya.
5. THE QAvolution_App SHALL NOT mengubah `PatGateModal` untuk masking, karena OTP PAT di sana sudah memakai `secureTextEntry`.

### Requirement 6: Snackbar berhasil logout

**User Story:** Sebagai pengguna, saya ingin melihat pesan berhasil logout di layar login, agar saya yakin sesi sudah berakhir.

#### Acceptance Criteria

1. THE QAvolution_App SHALL memasang SnackbarProvider di atas `RootNavigator` (di `App.tsx`), sehingga SnackbarProvider tetap ada saat Layar_Login tampil.
2. THE MainTabNavigator SHALL NOT memasang SnackbarProvider sendiri, dan semua pemakai `useSnackbar` yang ada SHALL tetap menampilkan snackbar.
3. WHEN logout berhasil, yaitu `clearSession` selesai tanpa kesalahan dan sesi menjadi `null`, THE QAvolution_App SHALL menampilkan Snackbar_Logout di atas Layar_Login.
4. IF `clearSession` gagal, THEN THE QAvolution_App SHALL NOT menampilkan Snackbar_Logout.
5. THE Snackbar_Logout SHALL berlaku untuk logout dari tombol Log out di Profile dan dari `LogoutDialog`, karena keduanya memanggil fungsi `logout` yang sama di `RootNavigator`.
6. THE Snackbar_Logout SHALL menampilkan teks "Berhasil logout" untuk bahasa Indonesia dan "Logged out successfully" untuk bahasa Inggris, lewat kunci i18n baru.
7. THE QAvolution_App SHALL NOT menampilkan Snackbar_Logout saat aplikasi dibuka tanpa sesi.

### Requirement 7: Tanggal sprint kustom di Dashboard

**User Story:** Sebagai tester, saya ingin menentukan sendiri tanggal mulai dan tanggal akhir sprint, agar Sprint summary sesuai sprint yang sedang berjalan.

#### Acceptance Criteria

1. THE Sprint_Summary SHALL menyediakan tombol "Atur tanggal" yang membuka dua kolom teks Format_Tanggal_Sprint: tanggal mulai dan tanggal akhir.
2. THE QAvolution_App SHALL NOT menambah paket date picker dan SHALL NOT meminta build native untuk fitur ini.
3. WHEN tester menyimpan, THE QAvolution_App SHALL memvalidasi bahwa tanggal mulai dan tanggal akhir sama-sama terisi, masing-masing adalah tanggal kalender yang valid, dan tanggal akhir tidak sebelum tanggal mulai.
4. IF validasi gagal, THEN THE QAvolution_App SHALL menampilkan pesan kesalahan di bawah kolom yang bermasalah, tidak menyimpan, dan SHALL NOT mengubah Rentang_Kustom yang tersimpan.
5. WHEN validasi berhasil, THE QAvolution_App SHALL menyimpan Rentang_Kustom untuk Produk_Aktif saja, dan SHALL NOT mengubah Rentang_Kustom produk lain.
6. WHILE Rentang_Kustom ada untuk Produk_Aktif, THE Sprint_Summary SHALL menghitung Sprint_Window dari awal hari tanggal mulai sampai akhir hari tanggal akhir.
7. WHILE Rentang_Kustom tidak ada untuk Produk_Aktif, THE Sprint_Summary SHALL memakai Window_Otomatis seperti sebelumnya.
8. THE Sprint_Summary SHALL menampilkan tanggal mulai dan akhir Sprint_Window serta Hari_Kerja_Rentang yang dihitung dari tanggal itu, menggantikan teks tetap "14 working days" ketika Rentang_Kustom aktif. Untuk Window_Otomatis, teks tetap memakai `SPRINT_WORKING_DAYS`.
9. THE QAvolution_App SHALL menyediakan tombol "Atur ulang ke otomatis" yang menghapus Rentang_Kustom Produk_Aktif.
10. WHEN simpan atau atur ulang berhasil, THE QAvolution_App SHALL menampilkan snackbar sukses.
11. THE QAvolution_App SHALL menyimpan Rentang_Kustom sebagai field opsional di App_State tanpa menaikkan `STATE_VERSION` dan tanpa migrasi.
12. WHEN App_State lama tanpa field Rentang_Kustom dimuat, THE QAvolution_App SHALL memuatnya tanpa kesalahan dan memakai Window_Otomatis.
13. IF field Rentang_Kustom yang tersimpan tidak valid (bukan tanggal valid atau akhir sebelum mulai), THEN THE QAvolution_App SHALL mengabaikan Rentang_Kustom itu dan memakai Window_Otomatis, dan SHALL NOT menolak seluruh App_State.
14. THE QAvolution_App SHALL menyediakan semua teks baru fitur ini lewat i18n bahasa Indonesia dan bahasa Inggris.
15. THE Sprint_Summary SHALL menghitung angkanya dari Scenario_Project, ScenarioTestCase, dan ProjectRun milik Produk_Aktif lewat fungsi murni `sprintScenarioSummary(state, productId, window)` di berkas `.ts`, dan SHALL NOT memakai koleksi legacy `requirements`, `testCases`, dan `evidence` (asumsi A9).
16. THE Sprint_Summary SHALL mengganti label tile "Requirement" menjadi "Project" (id) dan "Projects" (en) lewat kunci i18n baru `dash.statProject`, dan tile itu SHALL menampilkan jumlah Scenario_Project Produk_Aktif yang `createdAt`-nya berada dalam Sprint_Window.
17. THE tile "Test Case" SHALL menampilkan jumlah ScenarioTestCase milik Scenario_Project Produk_Aktif yang `createdAt` project-nya berada dalam Sprint_Window, karena `ScenarioTestCase` tidak punya waktu pembuatan sendiri.
18. THE tile "Pass" dan "Fail" SHALL menampilkan jumlah `ProjectRun.results[].result` bernilai `Pass` dan `Fail` pada ProjectRun Produk_Aktif yang `finishedAt`-nya berada dalam Sprint_Window. Hasil `null` dan `Blocked` SHALL NOT dihitung.
19. THE `sprintScenarioSummary` SHALL NOT menghitung data produk lain dan SHALL NOT menghitung record dengan tanggal yang tidak dapat dibaca.
20. THE Sprint_Window untuk perhitungan itu SHALL tetap ditentukan oleh Rentang_Kustom atau Window_Otomatis (kriteria 6 dan 7).
21. THE QAvolution_App SHALL NOT menghapus fungsi `sprintSummary` lama dan tesnya selama masih dipakai tes lain (`scenario.p18.test.ts`, `selectors.p4.test.ts`). Dashboard SHALL berhenti memanggilnya.

22. THE Sprint_Summary SHALL memilih tanggal mulai dan tanggal akhir lewat pemilih kalender (`CalendarPicker`) yang dibuka dari dua tombol berbentuk field, "Tanggal mulai" dan "Tanggal akhir". Ketentuan ini menggantikan dua kolom teks `DD/MM/YYYY` pada kriteria 1 untuk antarmuka (keputusan K7). Format penyimpanan (ISO `YYYY-MM-DD`, kriteria 11) tidak berubah.
23. THE tombol field SHALL menampilkan tanggal terpilih memakai `formatSprintDate`, atau teks "Pilih tanggal" bila kosong.
24. THE CalendarPicker SHALL menampilkan header bulan dan tahun, tombol bulan sebelumnya dan berikutnya, nama hari, grid tanggal 6 baris x 7 kolom, tanggal terpilih yang disorot, penanda hari ini, tombol Batal dan Pilih, serta `accessibilityLabel` pada setiap sel. WHEN tombol hardware back Android ditekan saat CalendarPicker terbuka, THE QAvolution_App SHALL menutup CalendarPicker saja.
25. THE CalendarPicker SHALL tidak mengizinkan memilih tanggal di luar `minDate` dan `maxDate` bila diberikan, sehingga tanggal akhir tidak dapat dipilih sebelum tanggal mulai.
26. WHEN tester memilih tanggal mulai yang jatuh setelah tanggal akhir yang sudah terisi, THE QAvolution_App SHALL menyesuaikan tanggal akhir sesuai aturan yang ditulis di design (Pemilih tanggal kalender), dan SHALL NOT menyimpan rentang tersebut tanpa lewat validasi.
27. THE QAvolution_App SHALL tetap memvalidasi rentang lewat `validateSprintRange` dengan kode `required` untuk kolom kosong dan `end_before_start`. Tombol Simpan, "Atur ulang ke otomatis", Batal, dan snackbar sukses SHALL tetap berperilaku seperti kriteria 3 sampai 10.
28. THE QAvolution_App SHALL menyediakan teks pemilih kalender (nama hari, tombol, "Pilih tanggal", judul) lewat i18n bahasa Indonesia dan bahasa Inggris dengan jumlah kunci yang sama.
29. THE QAvolution_App SHALL membuat kalender sebagai kode JavaScript sendiri (fungsi murni di `utils/calendarGrid.ts` dan komponen `CalendarPicker`), dan SHALL NOT memakai paket native seperti `@react-native-community/datetimepicker`. Alasannya: tidak perlu build native, berjalan di Expo Go, dan tidak menambah paket (Requirement 8.3). `parseSprintDate` dan `formatSprintInput` tetap ada di `utils/sprint.ts` karena dipakai tes, hanya tidak dipakai lagi oleh UI.

### Requirement 8: Batasan lintas fase

**User Story:** Sebagai pemilik kode, saya ingin perubahan Phase 9 tidak merusak data, tes, dan berkas yang dikunci, agar rilis aman.

#### Acceptance Criteria

1. THE QAvolution_App SHALL mempertahankan `STATE_VERSION` bernilai 2 dan SHALL NOT menambah migrasi.
2. THE QAvolution_App SHALL NOT mengubah `services/briam.ts`, `utils/tokenStorage.ts`, dan `constants/theme.ts`. `screens/LoginScreen.tsx` hanya boleh diubah untuk tombol back Langkah_OTP, dan hanya nilai hash `LoginScreen.tsx` di `preservation.test.ts` yang diperbarui. Tiga hash lain SHALL tetap sama.
3. THE QAvolution_App SHALL NOT menambah paket baru.
4. THE QAvolution_App SHALL menaruh logika baru berupa fungsi murni di berkas `.ts`, agar dapat diuji oleh Jest (hanya tes `.test.ts` yang dijalankan).
5. THE QAvolution_App SHALL menyediakan semua teks UI baru lewat i18n bahasa Indonesia (`id`) dan bahasa Inggris (`en`) dengan jumlah kunci yang sama.
6. WHEN pemeriksaan tipe `node node_modules/typescript/bin/tsc --noEmit` dijalankan di `QAvolution`, THE QAvolution_App SHALL hanya menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
7. WHEN Jest dijalankan di `QAvolution`, THE QAvolution_App SHALL meloloskan semua tes, termasuk tes lama tanpa dilemahkan.

## Keputusan Pengguna

Dicatat 2026-12-04. Semua asumsi dan pertanyaan terbuka versi sebelumnya sudah dijawab user.

- **K1.** A3 dan A4 dikonfirmasi. Tombol Hapus pindah ke Detail_Project. Tombol back di tab Workspace, Defect Tracker, dan Profile menuju Dashboard. Dashboard tanpa back. (Requirement 2, 3, 4)
- **K2.** Q4 dan A8: user mengizinkan perubahan `screens/LoginScreen.tsx` dan pembaruan hash-nya. Tombol back di Langkah_OTP (setara "Ganti akun") menjadi task normal 4.6. Perubahan `LoginScreen.tsx` harus sekecil mungkin. Hanya hash `LoginScreen.tsx` yang berubah, tiga hash Phase 1 lain tetap. (Requirement 4.8, 8.2)
- **K3.** A7 dikonfirmasi. Tanggal sprint cukup lewat kolom teks DD/MM/YYYY, tanpa date picker native. (Requirement 7) Antarmuka kolom teks digantikan oleh K7.
- **K4.** Q1: user mengizinkan Sprint summary dihitung dari project dan run scenario. Aturannya dicatat sebagai asumsi A9 di bawah. (Requirement 7.15 sampai 7.21)
- **K5.** Q2: judul AppBar layar Defect Tracker (`hist.defect.title`) juga menjadi "Defect Tracker" untuk id dan en. A1 diperluas sesuai ini. (Requirement 1.5)
- **K7.** User meminta tanggal sprint dipilih lewat kalender (pemilih tanggal). K7 menggantikan A7 dan K3 untuk antarmuka: kolom teks DD/MM/YYYY diganti pemilih kalender buatan sendiri (tanpa paket native, jalan di Expo Go). Penyimpanan ISO, validasi, dan `utils/sprint.ts` tidak berubah. (Requirement 7.22 sampai 7.29, design D18, task 11)
- **K6.** Asumsi A2 (Produk_Aktif sebagai "tipe produk yang dipilih"), A5 (masking OTP), dan A6 (SnackbarProvider di `App.tsx`) tidak mendapat keberatan dan tetap menjadi dasar desain: Requirement 2, 5, dan 6.
## Asumsi Baru (menunggu konfirmasi user)

- **A9.** Aturan hitung Sprint summary dari data scenario. Fungsi murni `sprintScenarioSummary(state, productId, window)` di berkas baru `store/sprintScenarioSummary.ts`, dengan tes. Aturan:
  - (a) Tile "Requirement" diganti "Project" (id) dan "Projects" (en), kunci i18n baru `dash.statProject`. Nilainya jumlah project milik Produk_Aktif yang `createdAt`-nya berada dalam Sprint_Window.
  - (b) Tile "Test Case": jumlah `scenarioTestCases` milik project Produk_Aktif yang dibuat dalam window. Tipe `ScenarioTestCase` tidak punya `createdAt`, jadi dipakai `createdAt` project induknya. Alasannya, TC dibuat bersama project dan tidak ada waktu lain yang tersedia.
  - (c) Tile "Pass" dan "Fail": jumlah `ProjectRun.results[].result` bernilai `Pass` dan `Fail` pada run Produk_Aktif yang `finishedAt`-nya berada dalam window. Hasil `null` dan `Blocked` tidak dihitung. Satu TC yang dijalankan di dua run dihitung dua kali, karena tile menghitung hasil run.
  - Angka lama dari koleksi legacy (`requirements`, `testCases`, `evidence`) tidak lagi dipakai di Sprint summary. Fungsi `sprintSummary` lama dan tesnya tidak dihapus karena masih dipakai `scenario.p18.test.ts` dan `selectors.p4.test.ts`.
  - Alasan: setelah data dummy dihapus, angka legacy selalu 0, sedangkan project dan run scenario adalah data yang benar-benar dibuat tester.
  - Yang perlu dikonfirmasi: apakah project berstatus Draft ikut dihitung di tile Project dan Test Case (default: ya, semua status), dan apakah memakai `createdAt` project untuk TC sudah memadai.
