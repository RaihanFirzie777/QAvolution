# Requirements Document

## Introduction

Phase 7 QAvolution memindahkan tampilan hasil scenario dari tab History ke tab Workspace, menampilkan setiap test case sebagai baris dropdown, menjadikan tab History sebagai area pemantauan defect yang masih "Segera Hadir", menghapus modul Workspace lama dari tampilan, menambah aksi hapus untuk scenario (project) dan test case, menyesuaikan layar form saat keyboard muncul, dan menambah perilaku tombol back sistem Android pada menu utama.

Batasan fase ini:

- Fase ini hanya memindahkan dan menata ulang tampilan, serta menambah aksi hapus data lokal. Logika run, publish Confluence Phase 4, dan evidence tidak berubah.
- Data tersimpan (AsyncStorage key `qavolution.phase3.state`, `STATE_VERSION` 2 beserta migrasinya) tidak boleh hilang atau berubah makna. Fase ini tidak menambah migrasi baru.
- Tidak ada library navigasi baru. Navigasi tetap berbasis state di `RootNavigator`, `MainTabNavigator`, dan `MainTabBar`.
- Perilaku back sistem hanya berlaku di Android (`BackHandler` `hardwareBackPress`). iOS tidak memiliki tombol back sistem, sehingga requirement back tidak berlaku di iOS.
- Penyesuaian keyboard menyentuh layar Phase 4 dan Phase 5, tetapi tidak mengubah logika validasi pada layar tersebut.
- Semua teks UI baru berbahasa Indonesia.
- Fase ini tidak membuat data defect, model defect, atau fitur defect yang berfungsi.

Catatan keputusan:

- Modul Legacy_Modules (Requirement Analyzer, Test Case Studio, Evidence & Reporting) dihapus dari tampilan tab Workspace, tidak memiliki drill-down, dan tidak lagi ditampilkan. Fungsinya digantikan oleh alur scenario Phase 4. Data Phase 3 tetap tersimpan di penyimpanan dan tidak dihapus (lihat Requirement 6.5).
- Scenario_Results_Section menampilkan daftar run terbaru lebih dulu, satu Run_Card per run, tidak dikelompokkan per project.
- Beberapa TC_Dropdown boleh terbuka bersamaan dalam satu Run_Card.
- Riwayat `Activity` Phase 3 tidak ditampilkan lagi dan tidak diakses dari tempat lain. Data tetap disimpan (lihat Requirement 7.6 dan 7.8).

Fase ini bertumpu pada Phase 3 (workspace), Phase 4 (scenario, `ProjectRun`, publish Confluence), Phase 5 (PAT lock), dan Phase 6 (overlay dan evidence per langkah). Komponen yang dipindahkan dari `HistoryScreen` ke Workspace adalah `RunCard`, `ConfluenceBadge`, `ResultChip`, `EvidenceThumb`, dan `EvidenceViewer`.

## Glossary

- **QAvolution_App**: Aplikasi React Native (Expo) QAvolution.
- **Main_Menu**: Layar utama setelah login yang dikelola `MainTabNavigator`, berisi tab Dashboard, Workspace, History, dan Profil.
- **Dashboard_Tab**: Tab Dashboard pada Main_Menu.
- **Workspace_Tab**: Tab Workspace pada Main_Menu.
- **History_Tab**: Tab History pada Main_Menu.
- **Profile_Tab**: Tab Profil pada Main_Menu.
- **Scenario_Project**: Project scenario Phase 4 yang berisi daftar test case dan dapat memiliki `ProjectRun`.
- **Status_Draft**: Status `Draft` pada Scenario_Project (`ProjectStatus`), yaitu project yang belum disetujui. Status lain (`Approved`, `Completed`) disebut "status bukan Draft".
- **Scenario_Results_Section**: Bagian pada Workspace_Tab yang menampilkan hasil scenario (`ProjectRun`) dengan judul "Hasil Scenario".
- **Run_Card**: Kartu satu `ProjectRun` pada Scenario_Results_Section.
- **TC_Dropdown**: Baris test case yang dapat dibuka dan ditutup di dalam Run_Card, berformat "TC NN - <Nama Test Case>" dengan ikon panah bawah.
- **TC_Detail**: Isi TC_Dropdown saat terbuka: Function, Scenario, Data test, Test step, Expected result, hasil, dan evidence.
- **Evidence_Viewer**: Komponen `EvidenceViewer` yang menampilkan screenshot atau video dalam layar penuh.
- **Scenario_Flow**: Alur scenario layar penuh (`ScenarioFlow`) yang menutupi Main_Menu.
- **Back_Handler**: Logika penanganan tombol back sistem Android pada Main_Menu.
- **Logout_Dialog**: Dialog konfirmasi dengan pilihan Logout atau Batal.
- **Logout_Flow**: Alur logout yang sudah ada pada `RootNavigator`, termasuk mengakhiri sesi BRIAM (`logoutBriam`) dan menghapus sesi lokal.
- **Hapus_Dialog**: Dialog konfirmasi berbahasa Indonesia sebelum data project atau test case dihapus, dengan tombol "Hapus" dan "Batal".
- **Defect_Placeholder**: Tampilan "Segera Hadir" pada History_Tab.
- **Phase_1_Files**: Empat file yang di-hash oleh `src/__tests__/preservation.test.ts`: `screens/LoginScreen.tsx`, `services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`.
- **Legacy_Modules**: Tiga modul Workspace Phase 3 yang tidak lagi ditampilkan: Requirement Analyzer, Test Case Studio, dan Evidence & Reporting. Datanya tetap tersimpan.
- **Form_Screen**: Layar yang berisi satu atau lebih `TextInput`, termasuk NewProjectScreen, ScenarioEditorScreen, NewTestCase, form Workspace, dan input PAT serta folder link pada RunConfirmationScreen.

## Requirements

### Requirement 1: Hasil scenario berada di Workspace

**User Story:** Sebagai tester, saya ingin melihat hasil scenario di tab Workspace, agar hasil pengujian berada di tempat saya bekerja.

#### Acceptance Criteria

1. THE Workspace_Tab SHALL menampilkan Scenario_Results_Section dengan judul "Hasil Scenario".
2. WHEN tidak ada `ProjectRun`, THE Scenario_Results_Section SHALL menampilkan teks "Belum ada hasil scenario".
3. THE Scenario_Results_Section SHALL menampilkan satu Run_Card untuk setiap `ProjectRun` yang tersimpan.
4. THE Scenario_Results_Section SHALL menampilkan Run_Card dari yang terbaru ke yang terlama menurut `finishedAt`.
5. THE Scenario_Results_Section SHALL menampilkan seluruh `ProjectRun` dari semua produk, tidak dibatasi oleh produk aktif.
6. THE History_Tab SHALL NOT menampilkan Run_Card atau bagian "Hasil Scenario".

### Requirement 2: Header Run_Card

**User Story:** Sebagai tester, saya ingin ringkasan setiap run terlihat di kartu, agar saya dapat mengenali run tanpa membuka detail.

#### Acceptance Criteria

1. THE Run_Card SHALL menampilkan judul project, nama produk, dan waktu selesai dalam format tanggal dan jam Indonesia.
2. THE Run_Card SHALL menampilkan jumlah Pass, Fail, Blocked, dan Total dari `ProjectRun`.
3. THE Run_Card SHALL menampilkan `ConfluenceBadge` sesuai status Confluence `ProjectRun`.
4. IF `ProjectRun` memiliki `confluence.lastError`, THEN THE Run_Card SHALL menampilkan teks kesalahan tersebut.
5. THE Run_Card SHALL menampilkan semua informasi pada acceptance criteria 1 sampai 4 tanpa perlu membuka TC_Dropdown.

### Requirement 3: Aksi Confluence tetap berfungsi

**User Story:** Sebagai tester, saya ingin tombol kirim dan buka Confluence tetap ada pada kartu hasil, agar publikasi tidak terganggu pemindahan.

#### Acceptance Criteria

1. WHILE status Confluence `ProjectRun` adalah `not_sent` dan sesi login tersedia, THE Run_Card SHALL menampilkan tombol "Kirim ke Confluence" yang memanggil `publishRun`.
2. WHILE status Confluence `ProjectRun` bukan `sent` dan bukan `not_sent` dan sesi login tersedia, THE Run_Card SHALL menampilkan tombol "Kirim ulang" yang memanggil `retryPublish`, termasuk retry unggah lampiran sesuai perilaku Phase 4.
3. WHILE status Confluence `ProjectRun` adalah `sent`, THE Run_Card SHALL menampilkan tombol "Buka di Confluence" yang membuka `pageUrl`.
4. IF `pageUrl` kosong atau tautan gagal dibuka, THEN THE Run_Card SHALL menampilkan pesan "Tidak dapat membuka tautan Confluence".
5. IF sesi login tidak tersedia dan status Confluence bukan `sent`, THEN THE Run_Card SHALL menampilkan pesan "Sesi login tidak tersedia" sebagai pengganti tombol kirim.
6. WHILE pengiriman berlangsung, THE Run_Card SHALL menonaktifkan tombol aksi dan menampilkan indikator proses.
7. WHEN pengiriman selesai, THE Run_Card SHALL menampilkan pesan hasil dari `publishRun` atau `retryPublish`.
8. IF `publishRun` atau `retryPublish` melempar kesalahan, THEN THE Run_Card SHALL menampilkan `CONFLUENCE_MESSAGES.network`.
9. THE Workspace_Tab SHALL menerima sesi login BRIAM dari `MainTabNavigator` agar Run_Card dapat menjalankan acceptance criteria 1, 2, dan 5.

### Requirement 4: Dropdown test case

**User Story:** Sebagai tester, saya ingin setiap test case tampil sebagai baris dropdown, agar saya dapat melihat detail test case yang saya perlukan saja.

#### Acceptance Criteria

1. THE Run_Card SHALL menampilkan satu TC_Dropdown untuk setiap hasil test case pada `ProjectRun`, sesuai urutan hasil.
2. THE TC_Dropdown SHALL menampilkan label "TC NN - <Nama Test Case>", dengan NN adalah nomor urut berbasis 1 yang ditulis dua digit ("TC 01", "TC 02", ... "TC 10").
3. IF test case sudah tidak ditemukan di store, termasuk test case yang dihapus sesuai Requirement 14, THEN THE TC_Dropdown SHALL menampilkan label "TC NN - -".
4. THE TC_Dropdown SHALL menampilkan ikon panah bawah saat tertutup dan ikon panah atas saat terbuka.
5. WHEN tester mengetuk TC_Dropdown tertutup, THE TC_Dropdown SHALL terbuka dan menampilkan TC_Detail.
6. WHEN tester mengetuk TC_Dropdown terbuka, THE TC_Dropdown SHALL tertutup dan menyembunyikan TC_Detail.
7. THE TC_Dropdown SHALL tertutup secara bawaan saat Workspace_Tab dibuka.
8. THE TC_Dropdown SHALL menyediakan `accessibilityRole` "button" dan `accessibilityState` `expanded` yang sesuai keadaan.
9. THE TC_Dropdown SHALL menampilkan chip hasil (Pass, Fail, atau Blocked) pada barisnya yang tertutup agar hasil terlihat tanpa membuka dropdown.
10. THE Run_Card SHALL mengizinkan beberapa TC_Dropdown terbuka bersamaan.

### Requirement 5: Detail test case

**User Story:** Sebagai tester, saya ingin detail test case lengkap di dalam dropdown, agar saya dapat meninjau langkah, hasil yang diharapkan, dan evidence.

#### Acceptance Criteria

1. WHEN TC_Dropdown terbuka, THE TC_Detail SHALL menampilkan Function, Scenario, Data test, Test step, dan Expected result dari test case, dengan Data test dan Test step sebagai dua field terpisah.
2. IF suatu field test case kosong atau test case tidak ditemukan, THEN THE TC_Detail SHALL menampilkan "-" untuk field tersebut.
3. WHEN TC_Dropdown terbuka, THE TC_Detail SHALL menampilkan hasil test case (Pass, Fail, atau Blocked) melalui `ResultChip` dalam mode baca saja.
4. WHEN TC_Dropdown terbuka, THE TC_Detail SHALL menampilkan evidence screenshot dalam kelompok "Screenshot" dan evidence video dalam kelompok "Video", memakai `groupEvidence` dan `EvidenceThumb` sesuai perilaku Phase 6.
5. IF test case tidak memiliki evidence, THEN THE TC_Detail SHALL menampilkan teks "Tidak ada evidence".
6. WHEN tester mengetuk thumbnail evidence, THE Evidence_Viewer SHALL membuka evidence tersebut, dan WHEN tester menutup Evidence_Viewer, THE Workspace_Tab SHALL tetap pada keadaan sebelumnya termasuk dropdown yang terbuka.
7. THE TC_Detail SHALL menampilkan evidence yang tidak ditemukan di penyimpanan perangkat sesuai perilaku `EvidenceThumb` Phase 4.

### Requirement 6: Penyesuaian tampilan Workspace

**User Story:** Sebagai tester, saya ingin Workspace hanya memuat hasil scenario, agar layar tidak membingungkan dengan modul lama.

#### Acceptance Criteria

1. WHEN produk aktif dipilih, THE Workspace_Tab SHALL menampilkan header "Workspace Aktif: <nama produk>" di atas Scenario_Results_Section.
2. WHEN produk aktif belum dipilih, THE Workspace_Tab SHALL menampilkan Scenario_Results_Section tanpa header produk.
3. THE Workspace_Tab SHALL NOT menampilkan Legacy_Modules, daftar modul, atau drill-down ke modul tersebut.
4. THE Workspace_Tab SHALL menampilkan Scenario_Results_Section sebagai konten utama dalam layar yang dapat digulir.
5. THE QAvolution_App SHALL mempertahankan data Legacy_Modules pada AsyncStorage key `qavolution.phase3.state` tanpa menghapus, mengubah, atau menampilkannya. Data tersebut tetap tersimpan sebagai catatan migrasi.

### Requirement 7: History sebagai area defect "Segera Hadir"

**User Story:** Sebagai tester, saya ingin tab History disiapkan untuk memantau defect, agar saya tahu fitur defect akan datang.

#### Acceptance Criteria

1. THE History_Tab SHALL menampilkan judul "Defect" dan Defect_Placeholder berisi teks "Segera Hadir".
2. THE Defect_Placeholder SHALL menampilkan teks penjelas "Pemantauan defect yang ditemukan akan tersedia di sini."
3. THE History_Tab SHALL NOT menampilkan daftar aktivitas, filter Aktif atau Arsip, atau tombol Arsipkan dan Pulihkan.
4. THE QAvolution_App SHALL NOT membuat model data, penyimpanan, atau aksi defect yang berfungsi pada fase ini.
5. THE Defect_Placeholder SHALL NOT menampilkan kontrol yang dapat diketuk selain tab bar.
6. THE QAvolution_App SHALL mempertahankan data `Activity` yang tersimpan tanpa menghapus atau mengubahnya.
7. THE QAvolution_App SHALL mempertahankan label tab History pada `MainTabBar`.
8. THE QAvolution_App SHALL NOT menyediakan akses ke riwayat `Activity` dari tab atau layar lain.

### Requirement 8: Back sistem di Main_Menu

**User Story:** Sebagai tester, saya ingin tombol back sistem membawa saya ke Dashboard, agar navigasi dari tab mana pun konsisten.

#### Acceptance Criteria

1. WHILE Main_Menu tampil dan Scenario_Flow tidak terbuka dan tab aktif adalah Workspace_Tab, History_Tab, atau Profile_Tab dan tidak ada modal, dialog, atau Evidence_Viewer terbuka, WHEN tombol back sistem Android ditekan, THE Back_Handler SHALL berpindah langsung ke Dashboard_Tab dan SHALL menandai penekanan tersebut sebagai sudah ditangani.
2. WHILE Evidence_Viewer, dialog, atau modal terbuka di Workspace_Tab, History_Tab, atau Profile_Tab, WHEN tombol back sistem Android ditekan, THE Back_Handler SHALL menutup elemen tersebut dan SHALL tetap berada di tab saat ini.
3. WHEN Back_Handler berpindah ke Dashboard_Tab, THE Main_Menu SHALL menampilkan Dashboard_Tab dan menyorot tab Dashboard pada `MainTabBar`.
4. THE kontrol kembali di dalam UI aplikasi selain tombol back sistem SHALL tetap berperilaku seperti sebelum Phase 7.

Disetujui user: back menutup modal, dialog, atau Evidence_Viewer lebih dulu, lalu back berikutnya berpindah ke Dashboard_Tab.

### Requirement 9: Dialog logout pada Dashboard

**User Story:** Sebagai tester, saya ingin diminta konfirmasi sebelum keluar saat menekan back di Dashboard, agar saya tidak logout atau menutup aplikasi tanpa sengaja.

#### Acceptance Criteria

1. WHILE Main_Menu tampil dan Scenario_Flow tidak terbuka dan Dashboard_Tab aktif dan tidak ada modal atau dialog terbuka, WHEN tombol back sistem Android ditekan, THE Back_Handler SHALL menampilkan Logout_Dialog dan SHALL menandai penekanan tersebut sebagai sudah ditangani.
2. THE Logout_Dialog SHALL menampilkan judul "Keluar dari QAvolution?", pesan "Anda akan keluar dari akun BRIAM.", tombol "Logout", dan tombol "Batal".
3. WHEN tester mengetuk "Batal", THE Logout_Dialog SHALL tertutup dan Main_Menu SHALL tetap menampilkan Dashboard_Tab dengan sesi login tidak berubah.
4. WHEN tester menekan tombol back sistem saat Logout_Dialog terbuka, THE Logout_Dialog SHALL tertutup dengan efek yang sama seperti "Batal".
5. WHEN tester mengetuk "Logout", THE Main_Menu SHALL menjalankan Logout_Flow yang sudah ada, termasuk `logoutBriam` dan penghapusan sesi lokal.
6. WHEN Logout_Flow selesai, THE QAvolution_App SHALL menampilkan layar login.
7. THE Back_Handler SHALL NOT menutup aplikasi pada penekanan back di Main_Menu, termasuk saat Logout_Dialog tertutup.
8. WHILE Logout_Flow berjalan, THE Logout_Dialog SHALL mencegah pengiriman permintaan logout kedua.

### Requirement 10: Back saat Scenario_Flow terbuka

**User Story:** Sebagai tester, saya ingin back di dalam alur scenario tetap seperti sekarang, agar saya tidak kehilangan run yang sedang berjalan.

#### Acceptance Criteria

1. WHILE Scenario_Flow terbuka, THE Back_Handler SHALL NOT menangani tombol back sistem, sehingga perilaku `BackHandler` pada `ScenarioFlow` (satu langkah mundur atau menutup alur, tanpa menutup aplikasi) tetap berlaku.
2. WHEN Scenario_Flow ditutup, THE Main_Menu SHALL menampilkan Dashboard_Tab, sesuai perilaku Phase 4.
3. WHEN tombol back sistem ditekan sesaat setelah Scenario_Flow tertutup, THE Back_Handler SHALL memperlakukan Dashboard_Tab sebagai tab aktif sesuai Requirement 9.
4. THE Back_Handler SHALL mendaftarkan satu listener `hardwareBackPress` dan SHALL melepasnya saat Main_Menu dilepas atau Scenario_Flow dibuka, sehingga tidak ada dua penanganan untuk satu penekanan.

### Requirement 11: Platform non-Android

**User Story:** Sebagai pengelola, saya ingin perilaku back hanya aktif di Android, agar iOS tidak terpengaruh.

#### Acceptance Criteria

1. WHERE platform adalah Android, THE Back_Handler SHALL aktif sesuai Requirement 8 dan Requirement 9.
2. WHERE platform adalah iOS, THE Main_Menu SHALL berjalan tanpa Back_Handler dan tanpa Logout_Dialog.
3. THE Logout_Flow SHALL tetap dapat dijalankan dari Profile_Tab pada semua platform.

### Requirement 12: Preservasi dan persistensi data

**User Story:** Sebagai pengelola, saya ingin fitur lama dan data tersimpan tetap utuh, agar Phase 7 tidak menimbulkan regresi.

#### Acceptance Criteria

1. THE QAvolution_App SHALL mempertahankan fungsi login Phase 1, open-app Phase 2, workspace Phase 3, scenario dan publish Confluence Phase 4, PAT lock Phase 5, dan overlay Phase 6.
2. THE QAvolution_App SHALL menjaga Phase_1_Files tetap identik byte demi byte sehingga `src/__tests__/preservation.test.ts` tetap lulus.
3. THE QAvolution_App SHALL menyimpan state pada AsyncStorage key `qavolution.phase3.state` dengan `STATE_VERSION` 2 dan migrasi yang ada, tanpa migrasi baru dan tanpa mengubah bentuk data tersimpan pada fase ini.
4. WHEN QAvolution_App dibuka setelah pembaruan Phase 7, THE Scenario_Results_Section SHALL menampilkan semua `ProjectRun` yang sudah tersimpan sebelum pembaruan.
5. THE QAvolution_App SHALL memakai teks UI bahasa Indonesia untuk semua teks baru.
6. THE QAvolution_App SHALL NOT menambah library navigasi baru.
7. THE Run_Card SHALL mempertahankan perilaku Phase 4 dan Phase 6 untuk evidence yang sudah ada (perluasan tampilan, bukan perubahan data).

### Requirement 13: Hapus scenario (Scenario_Project)

**User Story:** Sebagai tester, saya ingin menghapus scenario yang tidak diperlukan, agar penyimpanan lokal hanya memuat data yang masih saya pakai.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menyediakan tombol "Hapus" pada setiap Scenario_Project, baik yang dibuat sebelum maupun sesudah Phase 7, pada daftar project di Workspace_Tab atau pada ScenarioEditorScreen. Lokasi final ditentukan pada design.
2. WHEN tester mengetuk "Hapus" pada Scenario_Project, THE QAvolution_App SHALL menampilkan Hapus_Dialog yang memuat judul berbahasa Indonesia, teks peringatan "Tindakan ini tidak dapat dibatalkan.", tombol "Hapus", dan tombol "Batal".
3. WHEN tester mengetuk "Hapus" pada Hapus_Dialog, THE QAvolution_App SHALL menghapus Scenario_Project beserta seluruh test case di dalamnya dari penyimpanan.
4. WHEN Scenario_Project dihapus, THE QAvolution_App SHALL menghapus seluruh `ProjectRun` milik Scenario_Project tersebut dari penyimpanan.
5. WHEN `ProjectRun` dihapus sesuai acceptance criteria 4, THE QAvolution_App SHALL menghapus file evidence lokal yang terkait `ProjectRun` tersebut dari perangkat.

Disetujui user: hapus scenario menghapus file evidence lokal.
6. WHEN Scenario_Project dihapus, THE Scenario_Results_Section SHALL tidak lagi menampilkan Run_Card milik Scenario_Project tersebut.
7. WHEN tester mengetuk "Batal" pada Hapus_Dialog, THE QAvolution_App SHALL tidak mengubah data apa pun.
8. THE QAvolution_App SHALL NOT menghapus halaman Confluence yang sudah terkirim saat menjalankan hapus. Hapus di aplikasi hanya menghapus data lokal.

### Requirement 14: Hapus test case

**User Story:** Sebagai tester, saya ingin menghapus test case yang tidak diperlukan, agar daftar test case dalam project tetap relevan.

#### Acceptance Criteria

1. WHERE Scenario_Project berstatus Draft, THE QAvolution_App SHALL menyediakan tombol "Hapus" pada setiap test case dalam Scenario_Project tersebut, baik yang dibuat sebelum maupun sesudah Phase 7, pada ScenarioEditorScreen.
2. WHEN tester mengetuk "Hapus" pada test case, THE QAvolution_App SHALL menampilkan Hapus_Dialog sesuai Requirement 13.2.
3. WHEN tester mengetuk "Hapus" pada Hapus_Dialog test case, THE QAvolution_App SHALL menghapus test case tersebut dari Scenario_Project dan dari penyimpanan.
4. WHEN test case dihapus, THE QAvolution_App SHALL mempertahankan seluruh `ProjectRun` yang sudah ada tanpa menghapusnya.
5. WHEN test case dihapus, THE QAvolution_App SHALL mempertahankan test case lain dalam Scenario_Project yang sama tanpa mengubahnya.
6. WHEN `ProjectRun` memuat hasil dari test case yang sudah dihapus, THE Run_Card SHALL menampilkan TC_Dropdown dengan label "TC NN - -" dan detail "-" sesuai Requirement 4.3 dan 5.2.
7. THE QAvolution_App SHALL NOT menghapus halaman Confluence yang sudah terkirim saat menjalankan hapus. Hapus di aplikasi hanya menghapus data lokal.
8. IF Scenario_Project berstatus selain Draft, THEN THE QAvolution_App SHALL NOT menampilkan tombol Hapus pada test case-nya. Scenario_Project tersebut hanya dapat dihapus seluruhnya melalui Requirement 13.

### Requirement 15: Pembatasan hapus saat scenario berjalan

**User Story:** Sebagai tester, saya ingin aksi hapus dibatasi saat scenario sedang berjalan, agar run yang sedang dijalankan tidak rusak.

#### Acceptance Criteria

1. IF ScenarioFlow terbuka pada Scenario_Project, THEN THE QAvolution_App SHALL menonaktifkan tombol "Hapus" untuk Scenario_Project tersebut dan untuk test case di dalamnya.
2. IF ScenarioFlow terbuka pada Scenario_Project, THEN THE QAvolution_App SHALL menampilkan pesan "Scenario sedang berjalan. Hapus tidak dapat dilakukan." pada area tombol hapus yang nonaktif.
3. WHEN ScenarioFlow pada Scenario_Project ditutup, THE QAvolution_App SHALL mengaktifkan kembali tombol "Hapus" untuk Scenario_Project tersebut dan test case di dalamnya.

Disetujui user: hapus diblokir saat ScenarioFlow terbuka.

### Requirement 16: Batasan data saat hapus

**User Story:** Sebagai pengelola, saya ingin aksi hapus hanya menyentuh data yang dipilih, agar data project dan run lain tetap utuh.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menjalankan aksi hapus pada Requirement 13 dan Requirement 14 tanpa mengubah data Scenario_Project, test case, atau `ProjectRun` lain.
2. THE QAvolution_App SHALL menyimpan hasil aksi hapus pada AsyncStorage key `qavolution.phase3.state` dengan `STATE_VERSION` 2 tanpa migrasi baru.
3. THE QAvolution_App SHALL mempertahankan data Legacy_Modules dan data `Activity` saat menjalankan aksi hapus.

### Requirement 17: Penyesuaian keyboard pada Form_Screen

**User Story:** Sebagai tester, saya ingin field yang sedang saya isi tetap terlihat saat keyboard muncul, agar saya dapat mengisi form tanpa tertutup keyboard.

#### Acceptance Criteria

1. WHERE platform adalah Android atau iOS, WHEN keyboard muncul pada Form_Screen, THE QAvolution_App SHALL menggeser konten sehingga `TextInput` yang sedang difokus tidak tertutup keyboard.
2. WHILE keyboard tampil pada Form_Screen, THE Form_Screen SHALL dapat digulir sehingga seluruh field dapat dijangkau.
3. WHILE keyboard tampil pada Form_Screen, THE Form_Screen SHALL menjaga tombol aksi utamanya tetap dapat dijangkau.
4. THE QAvolution_App SHALL menerapkan requirement ini pada NewProjectScreen, ScenarioEditorScreen, NewTestCase, form Workspace, input PAT dan folder link pada RunConfirmationScreen, dan setiap layar lain yang memiliki `TextInput`.
5. THE QAvolution_App SHALL NOT mengubah logika validasi input pada Form_Screen saat menerapkan penyesuaian keyboard.
6. THE QAvolution_App SHALL memakai API React Native bawaan untuk penyesuaian keyboard dan SHALL NOT menambah library baru kecuali library tersebut sudah tercantum di `package.json`.

## Open Questions

Tidak ada (semua keputusan sudah disetujui).
