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

Fase ini tidak menambah paket, tidak menaikkan `STATE_VERSION`, dan tidak memakai migrasi. Satu-satunya perubahan data adalah field opsional untuk tanggal sprint per produk. Beberapa keputusan di fase ini adalah asumsi yang menunggu konfirmasi user. Daftarnya ada di bagian "Asumsi dan Pertanyaan Terbuka" di akhir dokumen, dan design memakainya sebagai nilai bawaan.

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
- **Sprint_Summary**: Bagian Dashboard (`ActiveProductSections`) yang menampilkan jumlah Requirement, Test Case, Pass, dan Fail dalam satu Sprint_Window.
- **Sprint_Window**: Rentang waktu hitung Sprint_Summary, dengan `start` dan `end`.
- **Window_Otomatis**: Sprint_Window dari `computeSprintWindow(new Date())`, yaitu 14 hari kerja mundur dari hari kerja terakhir, melewati akhir pekan dan `OFFICE_HOLIDAYS`.
- **Rentang_Kustom**: Pasangan tanggal mulai dan tanggal akhir yang diisi user untuk satu produk.
- **Format_Tanggal_Sprint**: Teks tanggal `DD/MM/YYYY` dengan hari dan bulan dua digit dan tahun empat digit.
- **Hari_Kerja_Rentang**: Jumlah hari Senin sampai Jumat pada Rentang_Kustom, termasuk hari mulai dan hari akhir, tanpa memperhitungkan `OFFICE_HOLIDAYS`.
- **App_State**: Data aplikasi pada AsyncStorage key `qavolution.phase3.state` dengan `STATE_VERSION` 2.
- **Phase_1_Files**: Empat file yang di-hash oleh `src/__tests__/preservation.test.ts`: `screens/LoginScreen.tsx`, `services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`.

## Requirements

### Requirement 1: Label menu Defect Tracker

**User Story:** Sebagai tester, saya ingin menu History bernama "Defect Tracker", agar nama menu sesuai fitur pelacakan defect yang akan datang.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menampilkan Label_Tab untuk Tab_Defect_Tracker sebagai "Defect Tracker" untuk bahasa Indonesia dan bahasa Inggris.
2. THE QAvolution_App SHALL mengubah Label_Tab itu hanya lewat kunci i18n `tab.history`, dan SHALL NOT mengubah kunci tab `history` yang dipakai kode.
3. THE QAvolution_App SHALL NOT mengubah isi Tab_Defect_Tracker, yaitu `DefectPlaceholder` dan judul AppBar `hist.defect.title` ("Defect"). Judul AppBar mengikuti asumsi A1.
4. THE QAvolution_App SHALL NOT menampilkan teks "History" sebagai label menu di mana pun setelah perubahan ini.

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
8. WHEN Tombol_Back ditekan pada Langkah_OTP, THE Layar_Login SHALL kembali ke langkah kredensial. Kriteria ini hanya berlaku bila user menyetujui perubahan `LoginScreen.tsx` (pertanyaan terbuka Q4, asumsi A8). Selama belum disetujui, Langkah_OTP tidak diubah dan tombol "Ganti akun" tetap menjadi satu-satunya jalan kembali.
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

15. THE Sprint_Summary SHALL menghitung Project, Test Case, Pass, dan Fail dari data scenario (`scenarioTestCases`, `projectRuns`), bukan dari data legacy `requirements`, `testCases`, dan `evidence`.
16. THE Sprint_Summary SHALL memasukkan project yang `createdAt`-nya berada di dalam Sprint_Window dan memiliki `productId` Produk_Aktif.
17. THE Sprint_Summary SHALL menghitung Test Case dari project yang terhitung dalam Sprint_Window.
18. THE Sprint_Summary SHALL menghitung Pass dan Fail dari hasil run yang `finishedAt`-nya berada di dalam Sprint_Window dan memiliki `productId` Produk_Aktif.
19. THE Sprint_Summary SHALL NOT menghitung hasil `null` atau `Blocked` ke Pass maupun Fail.
20. THE Dashboard SHALL menampilkan angka Sprint_Summary dari `sprintScenarioSummary`, dan fungsi `sprintSummary` lama SHALL tetap ada tanpa ditampilkan.
21. THE Sprint_Summary SHALL memperlakukan tanggal yang tidak terbaca sebagai di luar Sprint_Window.
22. THE Sprint_Summary SHALL menggantikan dua kolom teks tanggal dengan kalender pemilih tanggal (`CalendarPicker`) untuk tanggal mulai dan tanggal akhir.
23. WHEN tester memilih tanggal mulai, THE Sprint_Summary SHALL menerima tanggal kalender sebagai tanggal mulai, dan tanggal akhir yang sebelumnya lebih awal SHALL disesuaikan.
24. THE CalendarPicker SHALL membatasi tanggal akhir agar tidak sebelum tanggal mulai.
25. THE CalendarPicker SHALL menyediakan navigasi bulan sebelumnya dan berikutnya, nama hari, dan grid tanggal.
26. THE CalendarPicker SHALL menandai tanggal terpilih dan tanggal hari ini.
27. THE CalendarPicker SHALL menyediakan tombol Batal dan Pilih, dan setiap sel tanggal memiliki `accessibilityLabel`.
28. THE CalendarPicker SHALL memakai fungsi kalender murni (`utils/calendarGrid.ts`) tanpa paket native atau paket baru.
29. THE QAvolution_App SHALL menyediakan teks kalender lewat i18n id dan en dengan jumlah kunci sama.

### Requirement 8: Batasan lintas fase

**User Story:** Sebagai pemilik kode, saya ingin perubahan Phase 9 tidak merusak data, tes, dan berkas yang dikunci, agar rilis aman.

#### Acceptance Criteria

1. THE QAvolution_App SHALL mempertahankan `STATE_VERSION` bernilai 2 dan SHALL NOT menambah migrasi.
2. THE QAvolution_App SHALL NOT mengubah Phase_1_Files, kecuali user menyetujui Q4 dan hash `LoginScreen.tsx` di `preservation.test.ts` diperbarui dengan sadar.
3. THE QAvolution_App SHALL NOT menambah paket baru.
4. THE QAvolution_App SHALL menaruh logika baru berupa fungsi murni di berkas `.ts`, agar dapat diuji oleh Jest (hanya tes `.test.ts` yang dijalankan).
5. THE QAvolution_App SHALL menyediakan semua teks UI baru lewat i18n bahasa Indonesia (`id`) dan bahasa Inggris (`en`) dengan jumlah kunci yang sama.
6. WHEN pemeriksaan tipe `node node_modules/typescript/bin/tsc --noEmit` dijalankan di `QAvolution`, THE QAvolution_App SHALL hanya menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
7. WHEN Jest dijalankan di `QAvolution`, THE QAvolution_App SHALL meloloskan semua tes, termasuk tes lama tanpa dilemahkan.


### Requirement 9: Simpan ke Draft

**User Story:** Sebagai tester, saya ingin menyimpan project ke Draft tanpa membukanya di editor, agar saya dapat melanjutkannya nanti.

#### Acceptance Criteria

9.1. THE QAvolution_App SHALL menampilkan tombol sekunder "Simpan ke Draft" di NewProjectScreen.
9.2. THE QAvolution_App SHALL menampilkan tombol "Simpan ke Draft" di ScenarioImportScreen pada kartu hasil impor.
9.3. WHEN tester menekan "Simpan ke Draft" dan data valid, THE QAvolution_App SHALL menyimpan project dengan status Draft.
9.4. WHEN project tersimpan ke Draft, THE QAvolution_App SHALL menutup flow dan kembali ke Dashboard, dan menampilkan snackbar "Project disimpan ke Draft".
9.5. IF data form tidak valid, THEN THE QAvolution_App SHALL menampilkan kesalahan seperti tombol "Simpan" dan SHALL NOT menyimpan project.
9.6. WHILE penyimpanan berjalan, THE QAvolution_App SHALL mencegah penekanan ganda sehingga hanya satu project tersimpan.
9.7. THE QAvolution_App SHALL menyimpan project manual tanpa test case sebagai Draft dengan Jumlah_TC 0.
9.8. IF hasil impor kosong, THEN THE QAvolution_App SHALL NOT menampilkan tombol "Simpan ke Draft" maupun "Lanjut ke review".
9.9. THE QAvolution_App SHALL mempertahankan perilaku tombol utama yang sudah ada.
9.10. WHEN tester menekan "Lanjutkan" pada project Draft di Detail_Project, THE QAvolution_App SHALL membuka editor project itu.
9.11. THE Detail_Project SHALL NOT menampilkan tombol "Lanjutkan" untuk project Approved atau Completed.
9.12. THE project Draft yang tersimpan SHALL muncul di daftar resume Dashboard dan di bagian Draft Workspace.
9.13. THE createProject SHALL selalu menghasilkan project berstatus Draft.

### Requirement 10: Status project di Workspace

**User Story:** Sebagai tester, saya ingin project di Workspace dikelompokkan menurut status, agar saya mudah melihat mana yang selesai, sedang dikerjakan, dan masih Draft.

#### Acceptance Criteria

10.1. THE Layar_Workspace SHALL menampilkan tiga bagian berurutan: Selesai, Dalam proses, dan Draft.
10.2. THE bagian Selesai SHALL berisi project berstatus Completed.
10.3. THE bagian Dalam proses SHALL berisi project berstatus Approved.
10.4. THE bagian Draft SHALL berisi project berstatus Draft.
10.5. WHEN sebuah bagian tidak memiliki project, THE Layar_Workspace SHALL menampilkan jumlah 0 dan keterangan singkat.
10.6. THE jumlah tiga bagian SHALL sama dengan Total_Project.
10.7. THE Layar_Workspace SHALL menampilkan chip status pada setiap baris project.
10.8. THE urutan project di dalam setiap bagian SHALL dari terbaru ke terlama.
10.9. WHEN Produk_Aktif tidak punya project atau belum dipilih, THE Layar_Workspace SHALL NOT menampilkan bagian status.
10.10. WHEN tester menekan baris project, THE Layar_Workspace SHALL membuka Detail_Project.

### Requirement 11: Judul menu Scenario

**User Story:** Sebagai tester, saya ingin judul bagian Dashboard lebih jelas, agar sesuai isinya.

#### Acceptance Criteria

11.1. THE QAvolution_App SHALL menampilkan judul bagian scenario sebagai "Project Scenario" untuk bahasa Indonesia.
11.2. THE QAvolution_App SHALL menampilkan judul bagian scenario sebagai "Scenario Projects" untuk bahasa Inggris.
11.3. THE tombol "Buat Project Manual" dan "Generate" SHALL tidak berubah.
11.4. THE kamus id dan en SHALL memiliki jumlah kunci yang sama.
11.5. THE QAvolution_App SHALL NOT menampilkan teks "Scenario Testing" pada kunci judul itu.

### Requirement 12: Sesi habis karena tidak aktif

**User Story:** Sebagai pengguna, saya ingin sesi berakhir otomatis setelah 10 menit tidak aktif, agar akun saya aman. Penundaan berlaku selama proses berjalan atau langkah run aktif.

#### Acceptance Criteria

12.1. WHEN tidak ada sentuhan selama 10 menit (600.000 ms), THE QAvolution_App SHALL mengakhiri sesi.
12.2. WHEN tester menyentuh layar, THE QAvolution_App SHALL memperbarui waktu aktivitas terakhir tanpa mengganggu sentuhan.
12.3. WHEN sesi berakhir, THE QAvolution_App SHALL menampilkan Layar_Login dengan snackbar "Sesi habis, silakan login kembali".
12.4. THE batas waktu SHALL tepat 10 menit: 599.999 ms belum habis, 600.000 ms sudah habis.
12.5. IF jam perangkat mundur, THEN THE QAvolution_App SHALL menganggap waktu aktivitas terakhir sama dengan waktu sekarang.
12.6. WHEN aplikasi kembali ke latar depan, THE QAvolution_App SHALL memeriksa ulang sesi memakai waktu sekarang.
12.7. WHILE operasi penting berjalan (unggah, impor, atau langkah run), THE QAvolution_App SHALL menunda kedaluwarsa sesi.
12.8. THE penundaan SHALL berlaku untuk unggah dan impor.
12.9. THE penundaan SHALL berlaku selama langkah run aktif, sejak langkah run dimulai sampai ditinggalkan.
12.10. THE snackbar sesi habis SHALL berbeda dari snackbar "Berhasil logout".
12.11. WHEN sesi berakhir, THE QAvolution_App SHALL mencoba logout BRIAM dan membersihkan sesi, dan menampilkan snackbar walaupun pembersihan sesi gagal.
12.12. WHEN logout manual dilakukan, THE penjaga sesi SHALL dilepas sehingga tidak ada kedaluwarsa ganda.
12.13. THE QAvolution_App SHALL memanggil proses kedaluwarsa hanya sekali per sesi.
12.14. WHEN penundaan berakhir, THE jendela 10 menit SHALL dimulai ulang dari waktu penundaan berakhir.
12.15. THE QAvolution_App SHALL NOT mengubah Layar_Login atau logika BRIAM untuk fitur ini.
12.16. THE logika batas waktu SHALL berupa fungsi murni yang dapat diuji.
12.17. THE sentuhan, scroll, dan ketikan SHALL NOT terganggu oleh penjaga sesi.
12.18. THE penanda operasi SHALL mendukung nama `upload`, `import`, dan `run` secara bersamaan.

### Requirement 13: Logout otomatis saat aplikasi di-kill

**User Story:** Sebagai pengguna, saya ingin sesi dibersihkan saat aplikasi ditutup paksa, agar aplikasi tidak terbuka dalam keadaan login.

#### Acceptance Criteria

13.1. WHEN aplikasi dibuka ulang (Cold_Start), THE QAvolution_App SHALL membersihkan sesi tersimpan dan tidak memulihkannya.
13.2. WHEN Cold_Start, THE QAvolution_App SHALL menampilkan Layar_Login.
13.3. THE jalur Cold_Start SHALL NOT menampilkan snackbar.
13.4. THE PAT Confluence tersimpan SHALL tetap ada setelah login ulang.
13.5. THE data project dan state Workspace SHALL tetap ada setelah login ulang.
13.6. WHEN aplikasi hanya dipindah ke latar belakang kurang dari 10 menit, THE QAvolution_App SHALL tidak logout.
13.7. IF pembersihan sesi gagal, THEN THE QAvolution_App SHALL tetap menampilkan Layar_Login.
13.8. THE perubahan SHALL tidak menambah keputusan bercabang kecuali dipisah sebagai fungsi murni dengan tes.

### Requirement 14: Logo produk di Dashboard

**User Story:** Sebagai tester, saya ingin melihat logo BRImo dan Qita di pilihan produk, agar mudah mengenali produk.

#### Acceptance Criteria

14.1. THE Product_Picker di Dashboard SHALL menampilkan logo BRImo pada kartu produk BRImo.
14.2. THE Product_Picker SHALL menampilkan logo Qita pada kartu produk Qita.
14.3. THE logo SHALL berukuran sama dan tidak terpotong atau melar.
14.4. THE fungsi `getProductLogo` SHALL mengembalikan aset untuk `brimo` dan `qita`, dan `null` untuk id lain atau string kosong.
14.5. WHEN kartu terpilih, THE sorotan SHALL tidak menutupi logo.
14.6. WHEN kartu tidak terpilih, THE kartu SHALL tampil normal.
14.7. THE Workspace dan layar lain SHALL tidak menampilkan logo.
14.8. THE QAvolution_App SHALL NOT menambah paket baru dan SHALL NOT mengubah berkas gambar.
14.9. WHEN produk tidak punya logo, THE kartu SHALL memakai Tile inisial.
14.10. THE setiap id di `PRODUCT_APPS` SHALL terdaftar di `getProductLogo` atau sengaja tanpa logo.
14.11. THE `STATE_VERSION` SHALL tetap 2.

### Requirement 15: Validasi nama SC dan judul Confluence

**User Story:** Sebagai tester, saya ingin tidak ada halaman SC ganda dan judul SC yang konsisten, agar saya tidak salah mengirim evidence.

#### Acceptance Criteria

15.1. THE judul SC SHALL berformat `SC - <judul project>` tanpa tanggal dan jam.
15.2. IF judul SC sudah ada di folder tujuan, THEN THE QAvolution_App SHALL menolak pembuatan SC dengan pesan duplikat dan SHALL NOT membuat halaman baru.
15.3. THE simpan ke Draft SHALL tidak memeriksa duplikat judul.
15.4. WHEN project disetujui (Draft ke Approved), THE QAvolution_App SHALL memeriksa duplikat judul dan menolak bila sudah ada.
15.5. IF pencarian judul gagal, THEN THE QAvolution_App SHALL menampilkan kesalahan yang dapat diulang dan SHALL NOT membuat halaman.
15.6. THE scenario hasil generate SHALL tetap dibuat di aplikasi walau SC sudah ada.
15.7. WHEN tester menekan "Kirim" pada TC, THE QAvolution_App SHALL mencari TC itu di halaman SC tujuan dan mengirim evidence bila ditemukan.
15.8. IF TC tidak ditemukan di halaman SC, THEN THE QAvolution_App SHALL menampilkan pesan yang menyebut TC itu.
15.9. WHEN tester menekan "Kirim semua", THE QAvolution_App SHALL mengirim per TC dan melaporkan TC yang gagal.
15.10. THE perbandingan judul SHALL tidak peka huruf besar dan spasi ganda.
15.11. THE pencocokan TC SHALL memakai nomor TC lebih dulu, lalu judul yang sudah dinormalisasi.
15.12. THE link Confluence tujuan SHALL dapat diganti di layar run.
15.13. WHILE pengiriman berjalan, THE QAvolution_App SHALL menandai operasi sebagai sibuk agar sesi ditunda.

### Requirement 16: Judul detail project dan judul TC

**User Story:** Sebagai tester, saya ingin nama project dan judul TC tampil lengkap, agar saya tidak perlu menebak isi yang terpotong.

#### Acceptance Criteria

16.1. THE Detail_Project SHALL menampilkan nama project di baris pertama dan subtitle di baris kedua.
16.2. THE subtitle SHALL berformat `<Mode> - <Status> - <N> Test Case`.
16.3. THE status di subtitle SHALL memakai teks terjemahan dari kunci i18n.
16.4. THE subtitle SHALL memuat tepat dua pemisah ` - `.
16.5. THE judul TC di TcDropdown dan ProjectTestCaseDropdown SHALL membungkus ke baris bawah tanpa dipotong.
16.6. THE chip dan ikon SHALL tetap tampil di sebelah judul TC.
16.7. THE fungsi pembentuk subtitle SHALL berupa fungsi murni yang dapat diuji.
16.8. THE kunci i18n mode dan status SHALL tersedia untuk id dan en.

### Requirement 17: Tautan toko Qita dan deteksi aplikasi

**User Story:** Sebagai tester, saya ingin tombol buka produk membuka aplikasi yang terpasang atau mengarahkan ke Play Store, agar saya tidak tersesat.

#### Acceptance Criteria

17.1. THE Qita SHALL memakai paket `id.co.bri.brimons` dan tautan Play Store-nya.
17.2. THE BRImo dev SHALL memakai paket produksi `id.co.bri.brimo`.
17.3. WHEN tester membuka produk, THE QAvolution_App SHALL mencoba setiap paket kandidat yang terpasang.
17.4. IF tidak ada paket terpasang, THEN THE QAvolution_App SHALL membuka Play Store (`market://` lalu tautan web).
17.5. THE paket SHALL terdaftar di `queries` pada `app.json` dan `AndroidManifest.xml`.
17.6. THE urutan kandidat SHALL dihitung oleh fungsi murni.
17.7. THE daftar `queries` SHALL memuat setiap paket kandidat.
17.8. THE perubahan SHALL tidak menambah paket baru dan tidak mengubah `STATE_VERSION`.

### Requirement 18: Tes koneksi Confluence

**User Story:** Sebagai tester, saya ingin tes koneksi PAT selalu memakai alamat Confluence yang sama, agar hasilnya tidak bergantung pada link folder.

#### Acceptance Criteria

18.1. THE tes koneksi SHALL memakai `https://confluence.bri.co.id/` dari konstanta `CONFLUENCE_CONNECTION_TEST_URL`.
18.2. THE tes koneksi SHALL tidak bergantung pada link folder project.
18.3. WHEN tes berhasil, THE QAvolution_App SHALL menampilkan "Terhubung sebagai <nama>".
18.4. IF respons 401, THEN THE QAvolution_App SHALL menampilkan pesan token tidak valid.
18.5. IF jaringan gagal, THEN THE QAvolution_App SHALL menampilkan pesan jaringan atau VPN.
18.6. IF host tidak dapat dicapai, THEN THE QAvolution_App SHALL menampilkan pesan host.
18.7. THE QAvolution_App SHALL memakai fungsi tes dengan fetch yang dapat disuntikkan sehingga dapat diuji.
18.8. THE allowlist host yang sudah ada SHALL tidak berubah.
18.9. THE `STATE_VERSION` SHALL tetap 2 dan tidak ada paket baru.

### Requirement 19: Kirim OTP otomatis

**User Story:** Sebagai pengguna, saya ingin OTP terkirim otomatis setelah enam digit terisi, agar login lebih cepat.

#### Acceptance Criteria

19.1. WHEN enam digit OTP terisi, THE QAvolution_App SHALL mengirim OTP secara otomatis.
19.2. WHILE digit kurang dari enam, THE QAvolution_App SHALL NOT mengirim OTP.
19.3. THE nilai OTP yang sama SHALL tidak dikirim dua kali.
19.4. THE tombol Verifikasi SHALL tetap ada.
19.5. THE keputusan kirim otomatis SHALL berupa fungsi murni yang dapat diuji.
19.6. THE `LoginScreen.tsx` dan `handleOtp` SHALL tidak berubah.
19.7. THE checkpoint tes dan typecheck SHALL lulus sebelum verifikasi manual.

### Requirement 20: Progres testing dan section Confluence per TC

**User Story:** Sebagai tester, saya ingin progres testing tersimpan dan tampil, serta halaman SC memuat section per TC, agar pekerjaan saya tidak hilang dan halaman SC mudah disalin.

#### Acceptance Criteria

20.1. WHEN tester keluar di tengah testing, THE QAvolution_App SHALL menyimpan progres: jumlah Pass, Fail, Blocked, dan evidence.
20.2. THE progres SHALL dihitung ulang dari data tersimpan setelah aplikasi dibuka ulang.
20.3. WHEN evidence TC berhasil dikirim, THE QAvolution_App SHALL mencatat status TC di project.
20.4. IF halaman SC belum memiliki section untuk TC itu, THEN THE QAvolution_App SHALL menampilkan pesan yang jelas.
20.5. THE progres SHALL tampil di Workspace dan Detail_Project, contoh "Dalam proses: 1/27 Pass". Project tidak otomatis menjadi Completed.
20.6. THE status Completed SHALL hanya diubah user lewat tombol "Tandai selesai".
20.7. THE halaman SC SHALL memuat setiap TC dalam section layout single column, dengan `--copy end--` di luar tabel.

### Requirement 21: Koneksi Jira dengan PAT

**User Story:** Sebagai tester, saya ingin menyambungkan aplikasi ke Jira memakai PAT, agar aplikasi bisa mengakses Jira saya.

#### Acceptance Criteria

21.1. THE QAvolution_App SHALL menyimpan PAT Jira terpisah dari PAT Confluence, lewat penyimpanan aman yang sudah dipakai PAT Confluence.
21.2. THE QAvolution_App SHALL memakai base URL `https://jira.bri.co.id` untuk koneksi Jira.
21.3. WHEN tester menekan "Tes koneksi Jira", THE QAvolution_App SHALL memanggil `GET /rest/api/2/myself` dengan header `Authorization: Bearer <PAT>` dan menampilkan hasil sukses atau gagal.
21.4. IF respons berstatus 401 atau 403, THEN THE QAvolution_App SHALL menampilkan pesan PAT tidak valid atau tidak memiliki akses, dan SHALL NOT mengubah PAT yang tersimpan.
21.5. IF permintaan gagal karena jaringan, THEN THE QAvolution_App SHALL menampilkan pesan gagal jaringan tanpa menutup aplikasi.
21.6. THE QAvolution_App SHALL NOT menambah paket baru dan SHALL menyediakan teks UI lewat i18n id dan en.

### Requirement 22: Kirim ulang tidak membuat halaman ganda

**User Story:** Sebagai tester, saya ingin tombol Send atau Resend tidak membuat halaman Confluence baru, agar SC tidak terduplikasi.

#### Acceptance Criteria

22.1. WHEN tester menekan Send atau Resend pada Run_Card yang sudah memiliki halaman SC, THE QAvolution_App SHALL memperbarui halaman itu dan SHALL NOT membuat halaman baru.
22.2. WHEN halaman SC belum ada, THE QAvolution_App SHALL membuat halaman itu satu kali.
22.3. WHILE pengiriman berjalan, THE QAvolution_App SHALL menonaktifkan tombol Send dan Resend.

### Requirement 23: Pesan hijau evidence terkirim

**User Story:** Sebagai tester, saya ingin pesan keberhasilan kirim evidence tampil hijau, agar mudah dibedakan dari pesan gagal.

#### Acceptance Criteria

23.1. WHEN evidence berhasil dikirim ke SC Page, THE QAvolution_App SHALL menampilkan pesan "Evidence sent to the SC Page" (en) atau "Evidence terkirim ke SC Page" (id) dengan warna hijau.
23.2. IF pengiriman evidence gagal, THEN THE QAvolution_App SHALL NOT menampilkan pesan itu dengan warna hijau.

### Requirement 24: Pilihan setelah halaman SC dibuat

**User Story:** Sebagai tester, saya ingin memilih tetap di layar update status TC atau langsung membuka produk setelah halaman SC dibuat, agar alur kerja saya tidak terpotong.

#### Acceptance Criteria

24.1. WHEN halaman SC berhasil dibuat, THE QAvolution_App SHALL menampilkan dua pilihan: "Tetap di update status TC" dan "Buka produk".
24.2. WHEN tester memilih "Tetap di update status TC", THE QAvolution_App SHALL tetap di layar update status TC.
24.3. WHEN tester memilih "Buka produk", THE QAvolution_App SHALL membuka aplikasi produk memakai fungsi buka aplikasi yang sudah ada.
24.4. THE QAvolution_App SHALL menampilkan pilihan itu satu kali untuk setiap pembuatan halaman SC.

### Requirement 25: Sprint Summary status TC dan project

**User Story:** Sebagai tester, saya ingin Sprint Summary menampilkan status TC dan jumlah project per status, agar saya melihat kemajuan sprint walau project masih berjalan.

#### Acceptance Criteria

25.1. THE Sprint_Summary SHALL menampilkan jumlah TC dengan hasil Pass, Fail, dan Not yet untuk Sprint_Window, termasuk TC dari project yang masih Dalam proses.
25.2. THE Sprint_Summary SHALL menampilkan jumlah project berstatus Done (Completed), In progress (Approved), dan Draft untuk Sprint_Window.
25.3. THE Sprint_Summary SHALL menghitung Not yet dari TC yang belum memiliki hasil run (NOT RUN), dan SHALL NOT memasukkan hasil Blocked ke Pass, Fail, atau Not yet.
25.4. THE Sprint_Summary SHALL menghitung angka itu dari data scenario sesuai aturan Requirement 7.15 sampai 7.21.

### Requirement 26: Recent History mencatat aktivitas user

**User Story:** Sebagai tester, saya ingin Recent History mencatat aktivitas saya, agar saya bisa menelusuri apa yang sudah saya lakukan.

#### Acceptance Criteria

26.1. WHEN tester membuat, menyimpan ke Draft, menyetujui, mengirim evidence, menandai selesai, atau menghapus project, THE QAvolution_App SHALL mencatat satu entri ke Recent History.
26.2. THE QAvolution_App SHALL menampilkan entri terbaru di bagian atas Recent History.
26.3. THE QAvolution_App SHALL menyimpan untuk setiap entri waktu, jenis aksi, dan nama project.

### Requirement 27: Heading TC sekali di halaman SC

**User Story:** Sebagai tester, saya ingin judul "TEST SCENARIO DETAIL & SCREEN CAPTURE" hanya muncul sekali, agar halaman SC tidak berulang.

#### Acceptance Criteria

27.1. THE halaman SC SHALL menampilkan heading "TEST SCENARIO DETAIL & SCREEN CAPTURE" satu kali, tepat di atas TC 01.
27.2. THE halaman SC SHALL membungkus setiap blok TC dengan penanda `--copy begin--` dan `--copy end--`.
27.3. THE halaman SC SHALL NOT menampilkan heading itu lagi di atas TC berikutnya. Aturan ini menggantikan bagian heading per TC pada task 37.1.

### Requirement 28: Ringkasan Sprint dipisah menjadi Project dan Test Case

**User Story:** Sebagai tester, saya ingin ringkasan Sprint dipisah antara project dan test case, agar saya membaca jumlah project dan kemajuan test case secara terpisah.

#### Acceptance Criteria

28.1. THE Sprint_Summary SHALL menampilkan kartu Project yang berisi Total Project, Done, In progress, dan Draft.
28.2. THE Sprint_Summary SHALL menampilkan kartu Test Case yang berisi Total Test Case dari semua project dalam Sprint_Window, Pass, Fail, dan Not yet.
28.3. THE Not yet SHALL berarti test case yang belum memiliki status hasil atau belum dikerjakan.
28.4. THE Total Test Case SHALL sama dengan jumlah Pass, Fail, dan Not yet ditambah test case yang Blocked.

### Requirement 29: Recent History mencatat setiap aksi sekali dengan jelas

**User Story:** Sebagai tester, saya ingin Recent History menjelaskan aksi yang saya lakukan tanpa informasi ganda, agar mudah ditelusuri.

#### Acceptance Criteria

29.1. WHEN tester membuat scenario, THE Recent History SHALL mencatat satu entri "Create scenario" beserta nama project.
29.2. WHEN tester memperbarui status test case, THE Recent History SHALL mencatat satu entri "Update status" beserta nama project dan ringkasan Pass, Fail, dan Blocked.
29.3. WHEN tester menghapus project, THE Recent History SHALL mencatat satu entri "Delete project" beserta nama project.
29.4. THE Recent History SHALL NOT mencatat dua entri untuk satu aksi yang sama.

### Requirement 30: PAT Jira tersimpan tampil dalam bentuk masked

**User Story:** Sebagai tester, saya ingin melihat PAT Jira yang sudah disimpan dalam bentuk masked, seperti PAT Confluence, agar saya tahu token mana yang aktif.

#### Acceptance Criteria

30.1. WHEN PAT Jira tersimpan, THE QAvolution_App SHALL menampilkan PAT itu dalam bentuk masked dengan empat karakter terakhir, seperti tampilan PAT Confluence.
30.2. WHEN PAT Jira tersimpan, THE QAvolution_App SHALL menampilkan tombol "Replace PAT" dan "Delete PAT" sebagai pengganti field input.
30.3. WHEN tester menekan "Delete PAT", THE QAvolution_App SHALL menghapus PAT Jira dari penyimpanan dan kembali ke field input.
30.4. THE QAvolution_App SHALL NOT menampilkan PAT Jira dalam bentuk teks penuh.

### Requirement 31: Tes koneksi Confluence tanpa folder link

**User Story:** Sebagai tester, saya ingin tes koneksi Confluence cukup dengan satu tombol, seperti Jira, agar tidak perlu mengisi link folder.

#### Acceptance Criteria

31.1. THE ConfluenceSettingsCard SHALL NOT menampilkan field "Confluence folder link".
31.2. THE ConfluenceSettingsCard SHALL menyediakan tombol "Test connection" yang menguji ke `CONFLUENCE_CONNECTION_TEST_URL`.
31.3. THE QAvolution_App SHALL mempertahankan pesan hasil tes koneksi yang sudah ada.

### Requirement 32: Device evidence dipilih saat menambah evidence

**User Story:** Sebagai tester, saya ingin device dipilih saat menambah evidence, agar tidak ada pilihan device terpisah yang bisa salah klik.

#### Acceptance Criteria

32.1. WHEN tester menambah evidence, THE QAvolution_App SHALL meminta device (Android, iOS, atau Huawei) sebagai bagian dari aksi tambah.
32.2. THE QAvolution_App SHALL NOT menampilkan pilihan device terpisah di bawah evidence untuk menentukan tujuan.
32.3. THE daftar device SHALL berisi tepat tiga pilihan tetap: Android, iOS, dan Huawei.

### Requirement 33: Beberapa capture pada device yang sama dalam satu baris

**User Story:** Sebagai tester, saya ingin menambah beberapa capture untuk device yang sama secara berurutan, agar evidence satu device tampil dalam satu baris.

#### Acceptance Criteria

33.1. THE QAvolution_App SHALL menampilkan semua capture satu device dalam satu baris, disusun berurutan dari kiri ke kanan.
33.2. WHEN tester menambah capture pada device yang sudah punya baris, THE QAvolution_App SHALL menambahkannya di ujung kanan baris itu.
33.3. THE QAvolution_App SHALL NOT membuat blok device baru untuk setiap capture.
33.4. THE QAvolution_App SHALL tidak membatasi jumlah capture per device (asumsi A17, menunggu konfirmasi user).

### Requirement 34: Satu baris device per test case

**User Story:** Sebagai tester, saya ingin setiap test case hanya punya satu baris untuk setiap device, agar halaman SC rapi dan tidak membingungkan.

#### Acceptance Criteria

34.1. THE QAvolution_App SHALL memastikan setiap test case memiliki paling banyak satu baris evidence untuk setiap device.
34.2. THE daftar device pada halaman SC yang dibuat SHALL berisi tiga device tetap: Android, iOS, dan Huawei.

### Requirement 35: Detail project tanpa label "Not sent"

**User Story:** Sebagai tester, saya ingin Detail project tidak menampilkan label "Confluence · Not sent" untuk project yang sedang dikerjakan, agar tampilannya lebih bersih.

#### Acceptance Criteria

35.1. WHILE project berstatus Approved (Dalam proses), THE Detail_Project SHALL NOT menampilkan label "Confluence · Not sent".
35.2. THE Detail_Project SHALL tetap menampilkan tombol kirim ke Confluence bila pengiriman diperlukan.

### Requirement 36: Evidence di dropdown TC pada Detail project

**User Story:** Sebagai tester, saya ingin melihat evidence yang sudah ada di dropdown TC pada Detail project, agar tidak perlu membuka halaman Continue testing.

#### Acceptance Criteria

36.1. WHEN tester membuka dropdown TC pada Detail_Project, THE QAvolution_App SHALL menampilkan evidence yang sudah tersimpan untuk TC itu, sama seperti di halaman Continue testing.
36.2. THE evidence pada Detail_Project SHALL bersifat hanya tampil dan tidak memiliki tombol edit atau hapus.
36.3. IF TC belum memiliki evidence, THEN THE dropdown SHALL menampilkan "No Evidence".

### Requirement 37: Evidence yang sudah dikirim tidak dapat dihapus

**User Story:** Sebagai tester, saya ingin evidence yang sudah dikirim ke Confluence tidak bisa dihapus, agar catatan di Confluence tetap sesuai.

#### Acceptance Criteria

37.1. THE QAvolution_App SHALL NOT menampilkan tombol Remove pada evidence yang sudah dikirim.
37.2. WHEN tester menambah evidence baru pada device yang sama, THE QAvolution_App SHALL tetap memungkinkan penambahan itu.
37.3. THE tombol Remove SHALL hanya muncul pada evidence yang belum dikirim.

### Requirement 38: Tombol Send hanya aktif bila ada yang akan dikirim

**User Story:** Sebagai tester, saya ingin tombol Send nonaktif setelah evidence terkirim, agar tidak mengirim ulang tanpa perubahan.

#### Acceptance Criteria

38.1. WHEN tidak ada evidence baru yang belum dikirim, THE tombol Send SHALL nonaktif.
38.2. WHEN ada evidence baru yang belum dikirim, THE tombol Send SHALL aktif.

### Requirement 39: Status TC tampil di halaman Continue testing

**User Story:** Sebagai tester, saya ingin melihat status Pass, Fail, atau Blocked tiap TC tanpa membuka dropdown.

#### Acceptance Criteria

39.1. THE halaman Continue testing SHALL menampilkan status tiap TC (Pass, Fail, Blocked, atau No result yet) pada baris TC tanpa perlu membuka dropdown.
39.2. THE status SHALL diperbarui setelah tester mengubah hasil TC.

### Requirement 40: Tombol "Update and Send All"

**User Story:** Sebagai tester, saya ingin tombol "Update and Send All" memperbarui status TC walau tidak ada evidence yang dikirim.

#### Acceptance Criteria

40.1. THE QAvolution_App SHALL mengganti label tombol "Send All" menjadi "Update and Send All" (id: "Update dan Kirim Semua").
40.2. WHEN tester menekan "Update and Send All", THE QAvolution_App SHALL memperbarui status TC di halaman Confluence walau tidak ada evidence baru.

### Requirement 41: Judul project tampil penuh di halaman Continue testing

**User Story:** Sebagai tester, saya ingin judul project di halaman Continue testing terlihat lengkap.

#### Acceptance Criteria

41.1. THE header halaman Continue testing SHALL menampilkan judul project secara penuh tanpa dipotong, dengan teks membungkus ke baris berikutnya.
41.2. THE subtitle project SHALL tetap tampil di bawah judul.

### Requirement 42: Logo QAvolution di halaman OTP bersih

**User Story:** Sebagai pengguna, saya ingin logo QAvolution di halaman OTP tampil utuh, tanpa garis yang merusak bentuk ikon.

#### Acceptance Criteria

42.1. THE halaman OTP SHALL menampilkan logo QAvolution tanpa garis tambahan di atas ikon.
42.2. THE perubahan SHALL hanya pada aset atau tampilan logo, tanpa mengubah alur login.

### Requirement 43: Perbaikan Dashboard

**User Story:** Sebagai tester, saya ingin angka dan riwayat di Dashboard mudah dibaca, dan form Confluence wajib diisi, agar data tidak kosong saat disimpan.

#### Acceptance Criteria

43.1. THE label "Total Test Case" di Sprint summary SHALL tampil penuh tanpa tanda elipsis, dengan teks membungkus bila perlu.
43.2. THE Recent History SHALL menampilkan maksimal lima entri terbaru, dan entri lain dapat dilihat dengan scroll di dalam kartu.
43.3. THE field "Confluence folder link" pada form Create Project Manual dan Generate SHALL wajib diisi, tanpa label opsional, dan form tidak dapat disimpan bila kosong.

### Requirement 44: Continue testing: notifikasi dan SC Page

**User Story:** Sebagai tester, saya ingin tahu hasil update dan upload, serta bisa membuka SC Page yang baru dibuat sebelum melanjutkan testing.

#### Acceptance Criteria

44.1. WHEN "Update and Send All" selesai, THE QAvolution_App SHALL menampilkan notifikasi keberhasilan bila update status dan upload evidence berhasil, atau notifikasi kegagalan yang menyebut bagian yang gagal.
44.2. WHEN halaman SC Page berhasil dibuat, THE QAvolution_App SHALL menampilkan notifikasi "SC Page berhasil dibuat".
44.3. WHEN halaman SC Page berhasil dibuat, THE field "Target Confluence link" SHALL diganti menjadi tautan SC Page tersebut.
44.4. THE tombol back pada halaman Continue testing SHALL kembali ke Detail_Project project tersebut (keputusan user, Q5).

### Requirement 45: Detail project: lihat SC Page dan hapus dengan konfirmasi

**User Story:** Sebagai tester, saya ingin membuka SC Page dari Detail project dan menghapus project dengan konfirmasi yang jelas.

#### Acceptance Criteria

45.1. WHEN halaman SC Page sudah dibuat, THE Detail_Project SHALL menampilkan tombol "Lihat page SC di Confluence" yang membuka tautan SC Page itu, menggantikan tombol "Send to Confluence".
45.2. THE tombol Delete SHALL berukuran lebih besar dari sebelumnya.
45.3. WHEN tester menekan Delete, THE QAvolution_App SHALL menampilkan pop-up konfirmasi dengan tombol "Cancel" dan "Delete".
45.4. WHEN tester menekan "Cancel", THE QAvolution_App SHALL menutup pop-up tanpa menghapus project.
45.5. WHEN tester menekan "Delete" di pop-up, THE QAvolution_App SHALL menghapus project sesuai Requirement 3.7.

### Requirement 46: Respons test koneksi seragam

**User Story:** Sebagai tester, saya ingin hasil tes koneksi Confluence dan Jira tampil dengan cara yang sama.

#### Acceptance Criteria

46.1. THE hasil tes koneksi Jira SHALL tampil sebagai teks di bawah tombol, sama seperti hasil tes koneksi Confluence, bukan sebagai snackbar.
46.2. THE pesan sukses dan gagal Jira SHALL memakai gaya teks yang sama dengan Confluence.

### Requirement 47: Header hasil generate

**User Story:** Sebagai tester, saya ingin header project hasil generate file menyebut "Generate File", agar bisa dibedakan dari project manual.

#### Acceptance Criteria

47.1. WHEN project dibuat dari file spreadsheet atau CSV, THE subtitle project SHALL menampilkan "Generate File" sebagai mode, bukan "Manual Mode".
47.2. WHEN project dibuat secara manual, THE subtitle project SHALL tetap menampilkan "Manual Mode".

### Requirement 48: Judul heading pada SC Page manual

**User Story:** Sebagai tester, saya ingin SC Page dari project manual memuat judul "TEST SCENARIO DETAIL & SCREEN CAPTURE" di atas TC 1, sama seperti SC Page lainnya.

#### Acceptance Criteria

48.1. THE SC Page yang dibuat dari project manual SHALL memuat heading "TEST SCENARIO DETAIL & SCREEN CAPTURE" tepat satu kali di atas TC 01.
48.2. THE heading tersebut SHALL berlaku sama dengan Requirement 27.

### Requirement 49: Tautan SC Page tidak bisa diedit dan tombol buka SC Page

**User Story:** Sebagai tester, saya ingin tautan SC Page yang sudah dibuat tidak bisa diedit, dan punya tombol untuk membukanya.

#### Acceptance Criteria

49.1. WHILE SC Page sudah dibuat untuk project itu, THE field tautan tujuan SHALL tidak dapat diedit.
49.2. THE halaman Continue testing SHALL menampilkan tombol "Buka SC Page" yang membuka SC Page itu di Confluence.

### Requirement 42: Logo QAvolution di halaman OTP bersih

**User Story:** Sebagai pengguna, saya ingin logo QAvolution di halaman OTP tampil utuh, tanpa garis yang merusak bentuk ikon.

#### Acceptance Criteria

42.1. THE halaman OTP SHALL menampilkan logo QAvolution tanpa garis tambahan di atas ikon.
42.2. THE perubahan SHALL hanya pada aset atau tampilan logo, tanpa mengubah alur login.

### Requirement 43: Perbaikan Dashboard

**User Story:** Sebagai tester, saya ingin angka dan riwayat di Dashboard mudah dibaca, dan form Confluence wajib diisi, agar data tidak kosong saat disimpan.

#### Acceptance Criteria

43.1. THE label "Total Test Case" di Sprint summary SHALL tampil penuh tanpa tanda elipsis, dengan teks membungkus bila perlu.
43.2. THE Recent History SHALL menampilkan maksimal lima entri terbaru, dan entri lain dapat dilihat dengan scroll di dalam kartu.
43.3. THE field "Confluence folder link" pada form Create Project Manual dan Generate SHALL wajib diisi, tanpa label opsional, dan form tidak dapat disimpan bila kosong.

### Requirement 44: Continue testing: notifikasi dan SC Page

**User Story:** Sebagai tester, saya ingin tahu hasil update dan upload, serta bisa membuka SC Page yang baru dibuat sebelum melanjutkan testing.

#### Acceptance Criteria

44.1. WHEN "Update and Send All" selesai, THE QAvolution_App SHALL menampilkan notifikasi keberhasilan bila update status dan upload evidence berhasil, atau notifikasi kegagalan yang menyebut bagian yang gagal.
44.2. WHEN halaman SC Page berhasil dibuat, THE QAvolution_App SHALL menampilkan notifikasi "SC Page berhasil dibuat".
44.3. WHEN halaman SC Page berhasil dibuat, THE field "Target Confluence link" SHALL diganti menjadi tautan SC Page tersebut.
44.4. THE tombol back pada halaman Continue testing SHALL kembali ke Detail_Project project tersebut (keputusan user, Q5).

### Requirement 45: Detail project: lihat SC Page dan hapus dengan konfirmasi

**User Story:** Sebagai tester, saya ingin membuka SC Page dari Detail project dan menghapus project dengan konfirmasi yang jelas.

#### Acceptance Criteria

45.1. WHEN halaman SC Page sudah dibuat, THE Detail_Project SHALL menampilkan tombol "Lihat page SC di Confluence" yang membuka tautan SC Page itu, menggantikan tombol "Send to Confluence".
45.2. THE tombol Delete SHALL berukuran lebih besar dari sebelumnya.
45.3. WHEN tester menekan Delete, THE QAvolution_App SHALL menampilkan pop-up konfirmasi dengan tombol "Cancel" dan "Delete".
45.4. WHEN tester menekan "Cancel", THE QAvolution_App SHALL menutup pop-up tanpa menghapus project.
45.5. WHEN tester menekan "Delete" di pop-up, THE QAvolution_App SHALL menghapus project sesuai Requirement 3.7.

### Requirement 46: Respons test koneksi seragam

**User Story:** Sebagai tester, saya ingin hasil tes koneksi Confluence dan Jira tampil dengan cara yang sama.

#### Acceptance Criteria

46.1. THE hasil tes koneksi Jira SHALL tampil sebagai teks di bawah tombol, sama seperti hasil tes koneksi Confluence, bukan sebagai snackbar.
46.2. THE pesan sukses dan gagal Jira SHALL memakai gaya teks yang sama dengan Confluence.

### Requirement 47: Header hasil generate

**User Story:** Sebagai tester, saya ingin header project hasil generate file menyebut "Generate File", agar bisa dibedakan dari project manual.

#### Acceptance Criteria

47.1. WHEN project dibuat dari file spreadsheet atau CSV, THE subtitle project SHALL menampilkan "Generate File" sebagai mode, bukan "Manual Mode".
47.2. WHEN project dibuat secara manual, THE subtitle project SHALL tetap menampilkan "Manual Mode".

### Requirement 48: Judul heading pada SC Page manual

**User Story:** Sebagai tester, saya ingin SC Page dari project manual memuat judul "TEST SCENARIO DETAIL & SCREEN CAPTURE" di atas TC 1, sama seperti SC Page lainnya.

#### Acceptance Criteria

48.1. THE SC Page yang dibuat dari project manual SHALL memuat heading "TEST SCENARIO DETAIL & SCREEN CAPTURE" tepat satu kali di atas TC 01.
48.2. THE heading tersebut SHALL berlaku sama dengan Requirement 27.

### Requirement 49: Tautan SC Page tidak bisa diedit dan tombol buka SC Page

**User Story:** Sebagai tester, saya ingin tautan SC Page yang sudah dibuat tidak bisa diedit, dan punya tombol untuk membukanya.

#### Acceptance Criteria

49.1. WHILE SC Page sudah dibuat untuk project itu, THE field tautan tujuan SHALL tidak dapat diedit.
49.2. THE halaman Continue testing SHALL menampilkan tombol "Buka SC Page" yang membuka SC Page itu di Confluence.

### Requirement 50: OTP tanpa tombol back

**User Story:** Sebagai pengguna, saya ingin halaman OTP tanpa tombol back, sesuai permintaan.

#### Acceptance Criteria

50.1. THE halaman OTP SHALL NOT menampilkan tombol back. Tombol "Ganti akun" tetap tersedia.

### Requirement 51: Evidence tersusun menyamping

**User Story:** Sebagai tester, saya ingin screen capture satu device di halaman Confluence tampil berderet ke kanan, agar halaman tidak panjang ke bawah.

#### Acceptance Criteria

51.1. THE screen capture satu device pada halaman Confluence (kolom Screen Capture per TC) SHALL tampil berderet horizontal dari kiri ke kanan, bukan bertumpuk ke bawah.
51.2. THE susunan horizontal SHALL tetap berlaku untuk banyak capture pada satu device.

### Requirement 52: Pilih banyak evidence sekaligus

**User Story:** Sebagai tester, saya ingin memilih beberapa evidence sekaligus untuk satu device sebelum mengirim.

#### Acceptance Criteria

52.1. THE tombol Galeri SHALL mengizinkan pemilihan lebih dari satu file dalam satu aksi.
52.2. THE evidence yang dipilih SHALL ditampung di baris device yang dipilih, dan belum dikirim sampai tester menekan Send.
52.3. THE tester SHALL dapat menambah evidence lagi untuk device yang sama sebelum Send.

### Requirement 53: Kirim ulang evidence yang sudah ada tanpa error

**User Story:** Sebagai tester, saya ingin mengirim ulang evidence pada device yang sama tanpa error bila file sudah terunggah.

#### Acceptance Criteria

53.1. WHEN file evidence dengan nama yang sudah ada di halaman SC, THE QAvolution_App SHALL menganggapnya terunggah dan SHALL NOT menampilkan error ATTACH_SERVER.
53.2. THE pengiriman yang gagal sebenarnya SHALL tetap ditandai error, dengan nama file yang gagal.

### Requirement 54: Nomor TC pada SC Page

**User Story:** Sebagai tester, saya ingin kolom No. Test Case hanya berisi nomor TC, agar rapi.

#### Acceptance Criteria

54.1. THE kolom "No. Test Case" pada SC Page SHALL berisi `TCxx - ` tanpa judul scenario di sampingnya.

### Requirement 55: Status TC di Detail project mengikuti progres

**User Story:** Sebagai tester, saya ingin status Pass, Fail, atau Blocked yang sudah saya update di Continue testing tampil juga di Detail project.

#### Acceptance Criteria

55.1. THE Detail_Project SHALL menampilkan status TC dari progres tersimpan (draft hasil) bila ada, sama dengan halaman Continue testing.
55.2. THE angka Pass, Fail, Blocked, dan Total di Detail_Project SHALL konsisten dengan progres yang ditampilkan di header.

### Requirement 56: Pesan PAT dan tes koneksi seragam

**User Story:** Sebagai tester, saya ingin pesan PAT Confluence dan Jira tampil sama.

#### Acceptance Criteria

56.1. THE pesan penyimpanan PAT SHALL sama untuk Confluence dan Jira: "PAT saved and locked".
56.2. THE pesan hasil tes koneksi SHALL sama untuk Confluence dan Jira: "Connected as <nama>" bila sukses.

### Requirement 57: Mode di draft mengikuti header

**User Story:** Sebagai tester, saya ingin field MODE di draft project yang digenerate sesuai header, yaitu Generate File.

#### Acceptance Criteria

57.1. THE field MODE pada layar draft project SHALL memakai mode yang sama dengan subtitle header (Generate File, Manual Mode, atau Mode AI).

### Requirement 58: Format nomor TC pada SC Page

**User Story:** Sebagai tester, saya ingin nomor TC di SC Page ditulis dengan pemisah yang sesuai permintaan.

#### Acceptance Criteria

58.1. THE kolom "No. Test Case" pada SC Page SHALL berisi `TCxx : ` (nomor TC, titik dua, lalu satu spasi), tanpa judul scenario. Aturan ini menggantikan format `TCxx - ` pada Requirement 54.1.

### Requirement 59: Expected result berbentuk bullet pada SC Page

**User Story:** Sebagai tester, saya ingin Expected Result di SC Page ditulis bullet seperti Input Data, agar mudah dibaca.

#### Acceptance Criteria

59.1. THE kolom Expected Result pada SC Page SHALL ditampilkan sebagai daftar bullet, dengan format yang sama dengan kolom Input Data.

### Requirement 60: Splash tanpa layar putih

**User Story:** Sebagai pengguna, saya ingin aplikasi langsung menampilkan splash saat dibuka, tanpa layar putih terlebih dahulu.

#### Acceptance Criteria

60.1. WHEN aplikasi dibuka, THE QAvolution_App SHALL menampilkan splash tanpa jeda layar putih sebelumnya.

### Requirement 61: PN tersimpan setelah login

**User Story:** Sebagai pengguna yang sudah pernah login, saya ingin PN terisi otomatis, sehingga saya hanya perlu memasukkan password dan OTP.

#### Acceptance Criteria

61.1. WHEN login berhasil, THE QAvolution_App SHALL menyimpan PN pengguna di penyimpanan lokal.
61.2. WHEN layar login dibuka dan PN tersimpan, THE field PN SHALL terisi otomatis.
61.3. THE password SHALL tetap diminta setiap login, dan OTP tetap diminta.
61.4. THE QAvolution_App SHALL NOT menyimpan password di penyimpanan ini.

### Requirement 62: Hasil PAT dan tes koneksi sebagai notifikasi

**User Story:** Sebagai tester, saya ingin hasil simpan PAT dan tes koneksi cukup tampil sebagai notifikasi, tanpa teks hijau di bawah tombol, agar tidak ada informasi ganda.

#### Acceptance Criteria

62.1. WHEN PAT disimpan, THE QAvolution_App SHALL menampilkan hasilnya hanya sebagai notifikasi (snackbar), tanpa teks status di bawah tombol.
62.2. WHEN tes koneksi dijalankan, THE QAvolution_App SHALL menampilkan hasilnya hanya sebagai notifikasi, tanpa teks status di bawah tombol.
62.3. THE status "PAT saved and locked" yang tampil sebagai baris di kartu tetap ada, sementara hasil tes dan simpan hanya notifikasi.

### Requirement 58: Format nomor TC pada SC Page

**User Story:** Sebagai tester, saya ingin nomor TC di SC Page ditulis dengan pemisah yang sesuai permintaan.

#### Acceptance Criteria

58.1. THE kolom "No. Test Case" pada SC Page SHALL berisi `TCxx : ` (nomor TC, titik dua, lalu satu spasi), tanpa judul scenario. Aturan ini menggantikan format `TCxx - ` pada Requirement 54.1.

### Requirement 59: Expected result berbentuk bullet pada SC Page

**User Story:** Sebagai tester, saya ingin Expected Result di SC Page ditulis bullet seperti Input Data, agar mudah dibaca.

#### Acceptance Criteria

59.1. THE kolom Expected Result pada SC Page SHALL ditampilkan sebagai daftar bullet, dengan format yang sama dengan kolom Input Data.

### Requirement 60: Splash tanpa layar putih

**User Story:** Sebagai pengguna, saya ingin aplikasi langsung menampilkan splash saat dibuka, tanpa layar putih terlebih dahulu.

#### Acceptance Criteria

60.1. WHEN aplikasi dibuka, THE QAvolution_App SHALL menampilkan splash tanpa jeda layar putih sebelumnya.

### Requirement 61: PN tersimpan setelah login

**User Story:** Sebagai pengguna yang sudah pernah login, saya ingin PN terisi otomatis, sehingga saya hanya perlu memasukkan password dan OTP.

#### Acceptance Criteria

61.1. WHEN login berhasil, THE QAvolution_App SHALL menyimpan PN pengguna di penyimpanan lokal.
61.2. WHEN layar login dibuka dan PN tersimpan, THE field PN SHALL terisi otomatis.
61.3. THE password SHALL tetap diminta setiap login, dan OTP tetap diminta.
61.4. THE QAvolution_App SHALL NOT menyimpan password di penyimpanan ini.

### Requirement 62: Hasil PAT dan tes koneksi sebagai notifikasi

**User Story:** Sebagai tester, saya ingin hasil simpan PAT dan tes koneksi cukup tampil sebagai notifikasi, tanpa teks hijau di bawah tombol, agar tidak ada informasi ganda.

#### Acceptance Criteria

62.1. WHEN PAT disimpan, THE QAvolution_App SHALL menampilkan hasilnya hanya sebagai notifikasi (snackbar), tanpa teks status di bawah tombol.
62.2. WHEN tes koneksi dijalankan, THE QAvolution_App SHALL menampilkan hasilnya hanya sebagai notifikasi (snackbar), tanpa teks status di bawah tombol.
62.3. THE status "PAT saved and locked" yang tampil sebagai baris di kartu tetap ada, sementara hasil tes dan simpan hanya notifikasi.

### Requirement 63: Splash tanpa grid

**User Story:** Sebagai pengguna, saya ingin tidak ada grid yang tampil saat aplikasi dibuka, sebelum splash.

#### Acceptance Criteria

63.1. WHEN aplikasi dibuka, THE QAvolution_App SHALL NOT menampilkan grid atau gambar lain sebelum splash logo QAvolution.

### Requirement 64: Label Generate Project

**User Story:** Sebagai tester, saya ingin tombol generate dan labelnya jelas dalam dua bahasa.

#### Acceptance Criteria

64.1. THE tombol "Generate" di Dashboard SHALL berjudul "Generate Project" (en) dan "Generate Project" (id).
64.2. THE kamus id SHALL memiliki terjemahan untuk label Generate di Dashboard, tidak kosong atau dalam bahasa Inggris saja.

### Requirement 65: Info navigasi halaman

**User Story:** Sebagai tester, saya ingin melihat jalur halaman di bagian atas, agar tahu posisi saya dan bisa kembali ke halaman sebelumnya.

#### Acceptance Criteria

65.1. THE halaman yang dibuka dari halaman lain SHALL menampilkan info navigasi, misalnya "Workspace > In Progress > Detail Project".
65.2. WHEN bagian info navigasi ditekan, THE QAvolution_App SHALL membuka halaman tersebut.

### Requirement 66: Ringkasan TC di Detail project

**User Story:** Sebagai tester, saya ingin ringkasan TC di Detail project berbentuk tabel seperti di Dashboard, agar cepat dibaca.

#### Acceptance Criteria

66.1. THE Detail_Project SHALL menampilkan tabel di atas tombol Continue testing dengan Total TC, Pass, Fail, Blocked, dan Not yet, menggantikan baris teks "In progress - N/27 Pass - N Fail - N Blocked".

### Requirement 67: Kembali setelah generate

**User Story:** Sebagai tester, saya ingin tombol back setelah generate kembali ke Dashboard, bukan tetap di halaman yang sama.

#### Acceptance Criteria

67.1. WHEN tester menekan back setelah generate scenario berhasil, THE QAvolution_App SHALL kembali ke Dashboard pada tap pertama.

### Requirement 68: Header dan Mode halaman Review

**User Story:** Sebagai tester, saya ingin halaman Review menampilkan nama project sebagai judul dan jumlah TC pada mode.

#### Acceptance Criteria

68.1. THE halaman Review SHALL menampilkan nama project sebagai judul utama, dan di bawahnya jalur "Halaman Review > Draft".
68.2. THE field Mode SHALL menampilkan "Generate File - XX Test Case" (atau mode lain dengan jumlah TC).

### Requirement 69: Nama project dapat diedit di Draft

**User Story:** Sebagai tester, saya ingin mengubah nama project di Draft, agar bisa mengganti nama jika judul SC sudah dipakai.

#### Acceptance Criteria

69.1. THE field Nama Project di halaman Draft SHALL dapat diedit.
69.2. WHEN nama diubah, THE QAvolution_App SHALL menyimpan nama baru ke project.

### Requirement 70: Draft dari Dashboard sama dengan Workspace

**User Story:** Sebagai tester, saya ingin halaman Draft yang dibuka dari Dashboard sama dengan yang dibuka dari Workspace.

#### Acceptance Criteria

70.1. THE halaman Draft yang dibuka dari Dashboard SHALL memakai desain yang sama dengan halaman Draft dari menu Workspace.

### Requirement 71: Password untuk hapus dan ganti PAT Jira

**User Story:** Sebagai tester, saya ingin menghapus dan mengganti PAT Jira hanya dengan password, sama seperti Confluence, tanpa OTP.

#### Acceptance Criteria

71.1. WHEN tester menekan Delete PAT Jira, THE QAvolution_App SHALL meminta password sebagai konfirmasi.
71.2. WHEN tester menekan Replace PAT atau Delete PAT (Confluence atau Jira), THE QAvolution_App SHALL meminta password saja, tanpa OTP.
71.3. WHEN password benar, THE QAvolution_App SHALL langsung mengganti atau menghapus PAT tanpa konfirmasi kedua.
71.4. THE field password SHALL tetap terlihat saat keyboard muncul.

### Requirement 72: Info PAT dan status terkunci di Profile

**User Story:** Sebagai tester, saya ingin informasi cara membuat PAT tetap tampil, dan status PAT Confluence sama dengan Jira.

#### Acceptance Criteria

72.1. WHEN PAT tersimpan dan terkunci, THE bagian PAT SHALL tetap menampilkan informasi cara pembuatan PAT.
72.2. WHEN PAT Confluence tersimpan dan terkunci, THE pesan "Belum ada PAT Confluence" SHALL berubah menjadi "PAT tersimpan & terkunci", sama dengan PAT Jira.

### Requirement 73: Bahasa seluruh tombol berubah

**User Story:** Sebagai pengguna, saya ingin semua teks di layar ikut berubah saat bahasa diganti.

#### Acceptance Criteria

73.1. WHEN bahasa diganti, THE QAvolution_App SHALL menampilkan semua teks layar dalam bahasa yang dipilih, termasuk bagian PAT Jira.

### Requirement 74: PN di login tampil sebagai field terisi dengan tombol Ganti PN

**User Story:** Sebagai pengguna yang sudah pernah login, saya ingin PN terisi tetapi bisa diganti.

#### Acceptance Criteria

74.1. WHEN PN tersimpan terisi otomatis, THE field PN SHALL tampil abu-abu (tidak bisa diedit langsung).
74.2. THE field PN SHALL menampilkan tombol teks "Ganti PN" di ujung kanan.
74.3. WHEN tester menekan "Ganti PN", THE field PN SHALL dapat diedit dan nilai tersimpan dihapus.

### Requirement 75: OTP salah tidak menghapus password dan PN

**User Story:** Sebagai pengguna, saya ingin OTP yang salah tidak mengosongkan PN dan password, agar saya bisa langsung mengisi OTP yang benar.

#### Acceptance Criteria

75.1. WHEN OTP salah, THE QAvolution_App SHALL mempertahankan PN dan password yang sudah diisi pada percobaan berikutnya.
75.2. WHEN OTP benar pada percobaan berikutnya, THE QAvolution_App SHALL berhasil login tanpa pesan PN, password, atau OTP salah.

### Requirement 63: Splash tanpa grid

**User Story:** Sebagai pengguna, saya ingin tidak ada grid yang tampil saat aplikasi dibuka, sebelum splash.

#### Acceptance Criteria

63.1. WHEN aplikasi dibuka, THE QAvolution_App SHALL NOT menampilkan grid atau gambar lain sebelum splash logo QAvolution.

### Requirement 64: Label Generate Project

**User Story:** Sebagai tester, saya ingin tombol generate dan labelnya jelas dalam dua bahasa.

#### Acceptance Criteria

64.1. THE tombol "Generate" di Dashboard SHALL berjudul "Generate Project" (en) dan "Generate Project" (id).
64.2. THE kamus id SHALL memiliki terjemahan untuk label Generate di Dashboard, tidak kosong atau dalam bahasa Inggris saja.

### Requirement 65: Info navigasi halaman

**User Story:** Sebagai tester, saya ingin melihat jalur halaman di bagian atas, agar tahu posisi saya dan bisa kembali ke halaman sebelumnya.

#### Acceptance Criteria

65.1. THE halaman yang dibuka dari halaman lain SHALL menampilkan info navigasi, misalnya "Workspace > In Progress > Detail Project".
65.2. WHEN bagian info navigasi ditekan, THE QAvolution_App SHALL membuka halaman tersebut.

### Requirement 66: Ringkasan TC di Detail project

**User Story:** Sebagai tester, saya ingin ringkasan TC di Detail project berbentuk tabel seperti di Dashboard, agar cepat dibaca.

#### Acceptance Criteria

66.1. THE Detail_Project SHALL menampilkan tabel di atas tombol Continue testing dengan Total TC, Pass, Fail, Blocked, dan Not yet, menggantikan baris teks "In progress - N/27 Pass - N Fail - N Blocked".

### Requirement 67: Kembali setelah generate

**User Story:** Sebagai tester, saya ingin tombol back setelah generate kembali ke Dashboard, bukan tetap di halaman yang sama.

#### Acceptance Criteria

67.1. WHEN tester menekan back setelah generate scenario berhasil, THE QAvolution_App SHALL kembali ke Dashboard pada tap pertama.

### Requirement 68: Header dan Mode halaman Review

**User Story:** Sebagai tester, saya ingin halaman Review menampilkan nama project sebagai judul dan jumlah TC pada mode.

#### Acceptance Criteria

68.1. THE halaman Review SHALL menampilkan nama project sebagai judul utama, dan di bawahnya jalur "Halaman Review > Draft".
68.2. THE field Mode SHALL menampilkan "Generate File - XX Test Case" (atau mode lain dengan jumlah TC).

### Requirement 69: Nama project dapat diedit di Draft

**User Story:** Sebagai tester, saya ingin mengubah nama project di Draft, agar bisa mengganti nama jika judul SC sudah dipakai.

#### Acceptance Criteria

69.1. THE field Nama Project di halaman Draft SHALL dapat diedit.
69.2. WHEN nama diubah, THE QAvolution_App SHALL menyimpan nama baru ke project.

### Requirement 70: Draft dari Dashboard sama dengan Workspace

**User Story:** Sebagai tester, saya ingin halaman Draft yang dibuka dari Dashboard sama dengan yang dibuka dari Workspace.

#### Acceptance Criteria

70.1. THE halaman Draft yang dibuka dari Dashboard SHALL memakai desain yang sama dengan halaman Draft dari menu Workspace.

### Requirement 71: Password untuk hapus dan ganti PAT Jira

**User Story:** Sebagai tester, saya ingin menghapus dan mengganti PAT Jira hanya dengan password, sama seperti Confluence, tanpa OTP.

#### Acceptance Criteria

71.1. WHEN tester menekan Delete PAT Jira, THE QAvolution_App SHALL meminta password sebagai konfirmasi.
71.2. WHEN tester menekan Replace PAT atau Delete PAT (Confluence atau Jira), THE QAvolution_App SHALL meminta password saja, tanpa OTP.
71.3. WHEN password benar, THE QAvolution_App SHALL langsung mengganti atau menghapus PAT tanpa konfirmasi kedua.
71.4. THE field password SHALL tetap terlihat saat keyboard muncul.

### Requirement 72: Info PAT dan status terkunci di Profile

**User Story:** Sebagai tester, saya ingin informasi cara membuat PAT tetap tampil, dan status PAT Confluence sama dengan Jira.

#### Acceptance Criteria

72.1. WHEN PAT tersimpan dan terkunci, THE bagian PAT SHALL tetap menampilkan informasi cara pembuatan PAT.
72.2. WHEN PAT Confluence tersimpan dan terkunci, THE pesan "Belum ada PAT Confluence" SHALL berubah menjadi "PAT tersimpan & terkunci", sama dengan PAT Jira.

### Requirement 73: Bahasa seluruh tombol berubah

**User Story:** Sebagai pengguna, saya ingin semua teks di layar ikut berubah saat bahasa diganti.

#### Acceptance Criteria

73.1. WHEN bahasa diganti, THE QAvolution_App SHALL menampilkan semua teks layar dalam bahasa yang dipilih, termasuk bagian PAT Jira.

### Requirement 74: PN di login tampil sebagai field terisi dengan tombol Ganti PN

**User Story:** Sebagai pengguna yang sudah pernah login, saya ingin PN terisi tetapi bisa diganti.

#### Acceptance Criteria

74.1. WHEN PN tersimpan terisi otomatis, THE field PN SHALL tampil abu-abu (tidak bisa diedit langsung).
74.2. THE field PN SHALL menampilkan tombol teks "Ganti PN" di ujung kanan.
74.3. WHEN tester menekan "Ganti PN", THE field PN SHALL dapat diedit dan nilai tersimpan dihapus.

### Requirement 75: OTP salah tidak menghapus password dan PN

**User Story:** Sebagai pengguna, saya ingin OTP yang salah tidak mengosongkan PN dan password, agar saya bisa langsung mengisi OTP yang benar.

#### Acceptance Criteria

75.1. WHEN OTP salah, THE QAvolution_App SHALL mempertahankan PN dan password yang sudah diisi pada percobaan berikutnya.
75.2. WHEN OTP benar pada percobaan berikutnya, THE QAvolution_App SHALL berhasil login tanpa pesan PN, password, atau OTP salah.

### Requirement 76: Tidak ada grid sebelum splash

**User Story:** Sebagai pengguna, saya ingin aplikasi langsung menampilkan splash logo biru saat diklik, tanpa grid.

#### Acceptance Criteria

76.1. WHEN aplikasi dibuka dari build yang diinstal, THE QAvolution_App SHALL NOT menampilkan gambar grid di layar sebelum splash.
76.2. THE pencarian sumber grid SHALL mencakup semua referensi di android/ (tema, manifest, drawable, mipmap, values-*), bukan hanya file yang sudah diubah sebelumnya.

### Requirement 77: Notifikasi bila PAT Confluence belum disimpan

**User Story:** Sebagai tester, saya ingin diberi tahu jika PAT Confluence belum disimpan saat mau update atau kirim evidence.

#### Acceptance Criteria

77.1. WHEN tester menekan update atau kirim evidence dan PAT Confluence belum disimpan, THE QAvolution_App SHALL menampilkan snackbar error yang meminta menyimpan PAT dahulu.
77.2. THE aksi update dan kirim SHALL tidak dijalankan saat PAT belum ada.

### Requirement 78: Header AppBar Detail project

**User Story:** Sebagai tester, saya ingin AppBar Detail project hanya menampilkan judul, tanpa subjudul mode dan status.

#### Acceptance Criteria

78.1. THE AppBar Detail_Project SHALL menampilkan judul project saja, tanpa baris "Generate File - Approved - N Test Case".

### Requirement 79: Status PAT tersimpan dan terkunci

**User Story:** Sebagai tester, saya ingin kartu PAT tersimpan terlihat rapi, dengan status yang jelas.

#### Acceptance Criteria

79.1. WHEN PAT Confluence tersimpan dan terkunci, THE kartu SHALL TIDAK menampilkan info cara mengambil PAT.
79.2. WHEN tes koneksi berhasil atau PAT tersimpan, THE baris status kartu Confluence SHALL menampilkan "PAT tersimpan & terkunci", bukan "Terhubung sebagai <nama>".
79.3. THE hasil tes koneksi SHALL tetap sebagai snackbar (Requirement 62).

### Requirement 80: Label tombol PAT

**User Story:** Sebagai tester, saya ingin label tombol PAT Confluence dan Jira seragam.

#### Acceptance Criteria

80.1. THE tombol simpan PAT Confluence dan Jira SHALL berlabel "Save & Lock".
80.2. THE tombol tes koneksi Confluence dan Jira SHALL berlabel "Test connection".

### Requirement 81: PN tersimpan tampil utuh dan terkunci

**User Story:** Sebagai pengguna, saya ingin PN yang tersimpan tampil lengkap dan tidak bisa diedit, kecuali saya menekan "Ganti PN".

#### Acceptance Criteria

81.1. WHEN PN tersimpan terisi otomatis, THE field PN SHALL menampilkan seluruh digit PN secara utuh, tidak dipotong atau disamarkan.
81.2. WHILE PN tersimpan terkunci, THE field PN SHALL tidak dapat diedit.
81.3. WHEN tester menekan "Ganti PN", THE field PN SHALL dapat diedit dan nilai tersimpan dihapus (sesuai Requirement 74.3).

### Requirement 82: Splash dibuat oleh konfigurasi plugin, bukan edit manual android/

**User Story:** Sebagai pengguna, saya ingin splash biru dengan logo QAvolution muncul sejak frame pertama pada setiap build, tanpa grid atau layar putih.

#### Acceptance Criteria

82.1. THE plugin expo-splash-screen di app.json SHALL dikonfigurasi dengan props (gambar logo, backgroundColor #0857C3), karena tanpa props plugin tidak mengubah splash.
82.2. WHEN `expo prebuild` dijalankan (termasuk oleh scripts/build-apk.ps1), THE hasil di android/ SHALL berisi splashscreen_background #0857C3 dan splashscreen_logo.png berupa logo QAvolution, bukan grid bawaan template.
82.3. THE perbaikan SHALL tetap berlaku pada build berikutnya tanpa edit manual di android/.

## Asumsi dan Pertanyaan Terbuka

Semua asumsi di bawah menunggu konfirmasi user. Design memakainya sebagai nilai bawaan, dan perubahan jawaban hanya mengubah bagian yang disebut.

Jawaban user: Q1 ya dan Q4 ya. Q2 dan Q3 belum dijawab dan mengikuti asumsi bawaan (A1, A3, A4), karena user meminta spec mengikuti saran penulis.

- **A17.** Jumlah capture per device tidak dibatasi. Tester dapat menambah capture di baris device yang sama berapa pun jumlahnya (Requirement 33.4). Tafsir kalimat "tidak boleh 2 evidence dengan device sama dalam 1 TC" adalah satu baris per device, bukan satu capture per device.
- **A18.** Jawaban user: opsi B. Project hasil impor file menyimpan field opsional `source: 'import'` di Project. Project tanpa field itu (termasuk data lama) tampil sebagai "Manual Mode" tanpa migrasi dan tanpa menaikkan STATE_VERSION (Requirement 47).

### Asumsi (menunggu konfirmasi user)

- **A1.** Hanya Label_Tab yang berubah menjadi "Defect Tracker" (id dan en). Judul AppBar layar tetap "Defect" kecuali user meminta sama. (Requirement 1)
- **A2.** "Tipe produk yang dipilih" berarti Produk_Aktif (`state.activeProductId`, dipilih di Dashboard). Total_Project dan daftar project difilter ke Produk_Aktif. Bila belum ada Produk_Aktif, Layar_Workspace menampilkan ajakan memilih produk di Dashboard, Total_Project 0, tanpa daftar. (Requirement 2)
- **A3.** Bagian "Scenario results" dan tombol Hapus pada kartu project dihapus dari halaman utama Workspace. Run dan tombol Hapus pindah ke Detail_Project. Isi Detail_Project: header project (judul, tag produk, status), semua run sebagai Run_Card (terbaru dulu), daftar TC project (dropdown) bila belum ada run, dan tombol Hapus dengan Dialog_Hapus yang sudah ada. Project_Terkunci tetap tidak dapat dihapus. (Requirement 2 dan 3)
- **A4.** Tombol_Back ditambahkan pada semua layar non-root: Detail_Project, `ScenarioRunScreen` dan variasi notFound, `GuidedRunScreen`, Review non-Draft, `RunConfirmationScreen` semua fase, `MissingProject`, Langkah_OTP (kembali ke langkah kredensial), dan `PatGateModal` (menutup). Layar tab Workspace, Defect Tracker, dan Profile memakai back yang kembali ke Dashboard. Dashboard adalah Layar_Root tanpa back, dan hardware back tetap membuka dialog logout. Bagian Langkah_OTP dibatasi oleh A8. (Requirement 4)
- **A5.** Masking OTP: semua digit tampil sebagai Karakter_Mask di kotak, TextInput memakai `secureTextEntry`, keyboard numerik tetap. (Requirement 5)
- **A6.** SnackbarProvider diangkat ke atas `RootNavigator` (di `App.tsx`), dan `MainTabNavigator` tidak lagi memasangnya. Pesan "Berhasil logout" atau "Logged out successfully" muncul di atas Layar_Login setelah sesi dihapus, hanya bila `clearSession` selesai. Berlaku untuk tombol Profile dan `LogoutDialog`. (Requirement 6)
- **A7.** Tanggal sprint dimasukkan lewat kolom teks `DD/MM/YYYY` (tanpa paket baru, tanpa build native), dengan validasi (tanggal valid, akhir tidak sebelum mulai, keduanya wajib diisi bersama). Tanggal disimpan per produk sebagai field opsional di state tanpa menaikkan `STATE_VERSION`. Bila belum diisi, tampilan memakai Window_Otomatis. Sprint_Window kustom dihitung dari awal hari mulai sampai akhir hari akhir. Hari_Kerja_Rentang (Senin sampai Jumat, tanpa `OFFICE_HOLIDAYS`) menggantikan teks tetap "14 working days". Tombol atur ulang ke otomatis disediakan. Date picker native (`@react-native-community/datetimepicker`) dicatat sebagai opsi dan tidak dikerjakan. (Requirement 7)
- **A8.** `screens/LoginScreen.tsx` termasuk Phase_1_Files yang di-hash oleh `preservation.test.ts`, dan state `step` ada di dalam berkas itu. Karena itu tombol back di Langkah_OTP tidak dikerjakan di wave eksekusi. Task-nya (4.6) ditandai "(menunggu konfirmasi)" dan memerlukan persetujuan user untuk mengubah `LoginScreen.tsx` dan memperbarui hash-nya. Masking OTP (Requirement 5) tidak menyentuh `LoginScreen.tsx` karena perubahan ada di `OtpInput.tsx`. Asumsi ini ditambahkan oleh penulis spec, di luar daftar A1 sampai A7 dari permintaan.

### Pertanyaan Terbuka (menunggu jawaban user)

- **Q1.** Angka Requirement, Test Case, Pass, dan Fail di Sprint_Summary memakai data legacy (`state.requirements`, `state.testCases`, `state.evidence`), bukan project scenario. Setelah data dummy dihapus, nilainya kemungkinan selalu 0. Apakah angka itu perlu dihitung dari project dan run scenario (TC dari `scenarioTestCases` yang dibuat dalam window, Pass/Fail dari hasil run dalam window)? Tidak dikerjakan di Phase 9 kecuali user menjawab ya. Task opsional 10 menunggu jawaban ini dan tidak masuk wave eksekusi.
- **Q2.** Apakah judul AppBar layar "Defect" (`hist.defect.title`) juga perlu menjadi "Defect Tracker"?
- **Q3.** Apakah A3 (Hapus project pindah ke Detail_Project) dan A4 (back di layar tab non-root menuju Dashboard) sudah sesuai keinginan?
- **Q4.** Apakah user mengizinkan perubahan `screens/LoginScreen.tsx` (Phase_1_Files) untuk tombol back di Langkah_OTP, dengan pembaruan hash di `preservation.test.ts`? Bila tidak, Langkah_OTP tetap hanya memiliki tombol "Ganti akun".
- **Q5.** Jawaban user: Detail project. Tombol back pada Continue testing kembali ke Detail_Project (Requirement 44.4).

