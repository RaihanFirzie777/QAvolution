# Requirements Document

## Introduction

Phase 8 menambahkan Scenario_Generator pada project scenario Phase 4. Tester membuat satu Scenario_Project Draft baru beserta test case-nya dari dua sumber: file CSV hasil ekspor sheet, atau link Google Sheets yang diekspor sebagai CSV. (Revisi review user, lihat Requirement 19. Sebelumnya tester memilih project Draft yang sudah ada.) Generator tidak memakai AI atau LLM, tidak membaca FRD atau TRD, dan tidak memakai capture sebagai sumber. Generator hanya memetakan kolom template sheet ke field ScenarioTestCase.

Alur layar fase ini:

1. Tester memilih "Generate" di Dashboard, mengisi form project (judul, produk, link folder Confluence opsional), lalu memilih sumber impor.
2. Generator memeriksa hasil impor. Bila berhasil, project Draft dan test case hasil impor disimpan bersamaan. Bila gagal, project tidak dibuat.
3. Tester meninjau project dan menekan "Setuju & Lanjutkan" (Phase 4 Requirement 4).
4. Tester mengisi status dan evidence per test case di layar run, serta mengisi Folder_Link bila belum ada.
5. Tester menekan "Selesai & Upload". Aplikasi langsung menyimpan run dan membuat halaman SC di Confluence tanpa layar konfirmasi.

Fase ini bertumpu pada Phase 4 untuk model project, review, akses Confluence, folder link, dan format halaman SC. Phase 7 dipakai untuk tampilan TC_Dropdown dan Run_Card. Requirement Phase 4 yang diubah ditulis eksplisit dengan nomor requirement Phase 4 yang bersangkutan.

## Glossary

- **QAvolution_App**: Aplikasi mobile QAvolution yang dibangun dengan Expo dan React Native.
- **Scenario_Project**: Project scenario Phase 4 yang berisi daftar ScenarioTestCase dan dapat memiliki ProjectRun.
- **ScenarioTestCase**: Satu test case dalam Scenario_Project, dengan field `functionName`, `name`, `testData`, `steps`, `expectedResult`, `jiraKey`, `order`, serta field opsional baru `sourceId` dan `scenarioType`.
- **Status_Draft**: Status `Draft` pada Scenario_Project. Project yang belum disetujui.
- **Status_Approved**: Status `Approved` pada Scenario_Project, yaitu project yang sudah disetujui dengan "Setuju & Lanjutkan".
- **Form_Scenario_Baru**: Form Phase 4 untuk membuat Scenario_Project secara manual, berisi judul, produk, dan "Link folder Confluence" (opsional). Form ini dibuka dari tombol "Create Project Manual" (en) atau "Buat Project Manual" (id) di Dashboard (Requirement 19.1).
- **Tombol_Generate**: Tombol "Generate" pada bagian Scenario di Dashboard. Tombol ini membuka layar impor yang berisi form project (judul, produk, link folder Confluence opsional), lalu dua sumber impor. Tombol tidak memeriksa project Draft yang sudah ada.
- **Scenario_Generator**: Fitur pembuatan Scenario_Project Status_Draft baru beserta ScenarioTestCase-nya dari Impor_File_CSV atau Impor_Link_Spreadsheet. Fitur ini tidak memakai AI, LLM, FRD, TRD, atau capture.
- **Project_Tujuan**: Scenario_Project Status_Draft yang dibuat Scenario_Generator dari form Tombol_Generate. Project ini hanya dibuat bila impor berhasil.
- **Impor_File_CSV**: Sumber impor berupa berkas CSV yang dipilih dari perangkat.
- **Impor_Link_Spreadsheet**: Sumber impor berupa link Google Sheets yang diambil sebagai ekspor CSV.
- **Tab_Sheet**: Satu tab dalam spreadsheet. Setiap impor memproses satu Tab_Sheet.
- **Parameter_gid**: Parameter `gid` pada link Google Sheets yang menunjuk satu Tab_Sheet.
- **Template_Header**: Header kolom template sheet: Test Scenario ID, Function, Test Scenario Desc, Expected Result, Actual Result, Test Steps, Test Data, Jenis Scenario, Status Android, Status iOS, Tester, Notes, dan Defect ID.
- **Header_Wajib**: Subset Template_Header yang harus ada agar berkas dapat diimpor: Test Scenario ID, Function, Test Scenario Desc, Expected Result, Test Steps, dan Test Data.
- **Baris_Data**: Baris pada tabel sumber di bawah baris header.
- **Baris_Dilewati**: Baris_Data yang tidak diimpor karena Function atau Test Scenario Desc kosong.
- **Baris_Ditolak**: Baris_Data yang tidak diimpor karena Test Scenario ID-nya sudah ada pada baris sebelumnya dalam sumber yang sama, atau sudah ada sebagai `sourceId` ScenarioTestCase pada Project_Tujuan. Kemunculan pertama dalam sumber tetap diimpor.
- **Hasil_Impor**: Ringkasan impor berisi jumlah Baris_Data yang diimpor, Baris_Dilewati, dan Baris_Ditolak.
- **Jenis_Scenario**: Klasifikasi test case dari kolom Jenis Scenario dengan nilai tetap `Normal`, `Variasi`, atau `Abnormal`.
- **sourceId**: Field opsional pada ScenarioTestCase yang berisi Test Scenario ID dari sumber sebagai referensi. Nilai ini bukan ID test case aplikasi dan bukan `jiraKey`.
- **Parser_CSV**: Komponen yang membaca teks CSV, termasuk field berkutip dan field multi-baris, menjadi tabel baris dan kolom.
- **Pretty_Printer_CSV**: Komponen yang menulis tabel baris dan kolom menjadi teks CSV.
- **Run_Screen**: Layar run Phase 4 tempat tester mengisi status dan evidence setiap test case. Layar ini hanya tersedia untuk Scenario_Project berstatus Status_Approved.
- **TC_Dropdown**: Baris test case yang dapat dibuka dan ditutup, berformat "TC NN - <Nama Test Case>" dengan ikon panah bawah, sesuai Phase 7 Requirement 4.
- **Status_TC**: Hasil test case yang diisi tester di Run_Screen: `Pass`, `Fail`, atau `Blocked`.
- **Not_Run**: Keadaan test case yang belum memiliki Status_TC. Run_Screen menampilkan teks "Not run" untuk keadaan ini.
- **Evidence_Device**: Label device pada satu evidence, dipilih dari Daftar_Device.
- **Daftar_Device**: Daftar label device `DEVICE_LABELS` yang berisi `Android`, `iOS`, dan `Huawei`. Label `Fold` tidak termasuk Daftar_Device.
- **Device_Terpakai**: Label dari Daftar_Device yang dipakai oleh minimal satu evidence pada satu ProjectRun.
- **Tombol_Selesai_Upload**: Tombol "Selesai & Upload" di bagian paling bawah Run_Screen.
- **Setuju_Lanjutkan**: Tombol "Setuju & Lanjutkan" pada layar review Scenario_Project (Phase 4 Requirement 4).
- **Folder_Link**: Link folder Confluence pada Scenario_Project (`confluenceFolderUrl`), yaitu parent page tempat Halaman_SC dibuat (Phase 4 Requirement 13).
- **Halaman_SC**: Halaman Confluence berjudul "SC - <judul project>" hasil publish satu ProjectRun.
- **Run_Card**: Kartu satu ProjectRun pada Scenario_Results_Section Workspace (Phase 7 Requirement 2).
- **Layar_Konfirmasi_Phase4**: Layar "Konfirmasi Hasil" Phase 4 Requirement 7 dengan tombol "Hasil sesuai & kirim ke Confluence".
- **Phase_1_Files**: Empat file yang di-hash oleh `src/__tests__/preservation.test.ts`: `screens/LoginScreen.tsx`, `services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`.
- **App_State**: Data aplikasi pada AsyncStorage key `qavolution.phase3.state` dengan `STATE_VERSION` 2.

## Requirements

### Requirement 1: Sumber impor Scenario_Generator

**User Story:** Sebagai tester, saya ingin memasukkan test case dari file CSV atau link Google Sheets, agar saya tidak perlu mengetik ulang test case dari sheet yang sudah ada.

#### Acceptance Criteria

1. WHEN tester mengisi form Project_Tujuan dengan judul dan produk yang valid, THE Scenario_Generator SHALL menampilkan dua pilihan: "Impor file CSV" untuk Impor_File_CSV dan "Impor dari link spreadsheet" untuk Impor_Link_Spreadsheet.
2. THE QAvolution_App SHALL NOT menyediakan FRD, TRD, atau halaman Confluence sebagai sumber pembuatan test case.
3. THE QAvolution_App SHALL NOT memakai AI atau LLM untuk membuat test case, dan SHALL NOT menampilkan opsi "Generate via AI".
4. THE Scenario_Generator SHALL memproses satu Tab_Sheet pada setiap impor, dan SHALL NOT mengelompokkan Tab_Sheet menjadi beberapa Scenario_Project.

### Requirement 2: Pemilihan Project_Tujuan dan penambahan test case

**User Story:** Sebagai tester, saya ingin hasil impor masuk ke project Draft yang sudah saya buat, agar test case hasil impor berada di project yang saya pilih sebelum run.

#### Acceptance Criteria

1. WHEN tester memilih Tombol_Generate, THE Scenario_Generator SHALL menampilkan form Project_Tujuan berisi judul project (wajib), produk (wajib, pilihan BRImo atau Qita), dan link folder Confluence (opsional). (Revisi review user, menggantikan pemilihan project Draft yang sudah ada.)
2. THE Scenario_Generator SHALL membuat satu Scenario_Project Status_Draft baru dari form tersebut, dengan mode `manual`, dan SHALL NOT memilih atau mengubah Scenario_Project yang sudah ada.
3. THE Tombol_Generate SHALL NOT memeriksa keberadaan Scenario_Project Status_Draft, dan SHALL NOT menampilkan "Belum ada project Draft. Buat project manual terlebih dahulu." (Revisi review user.)
4. THE Form_Scenario_Baru SHALL tetap menjadi jalur pembuatan Scenario_Project secara manual sesuai Phase 4, dan SHALL NOT menampilkan field FRD, field TRD, atau pilihan "Generate via AI".
5. IF impor tidak menghasilkan Baris_Data yang diimpor, THEN THE Scenario_Generator SHALL menampilkan "Tidak ada test case yang dapat diimpor" dan SHALL NOT mengubah App_State.
6. WHEN impor berhasil, THE Scenario_Generator SHALL menyimpan ScenarioTestCase hasil impor ke Project_Tujuan baru, dengan urutan `order` 1..n mengikuti Baris_Data yang diimpor. (Revisi review user: project selalu baru, sehingga tidak ada ScenarioTestCase lama yang perlu dipertahankan.)
7. WHEN impor berhasil, THE Scenario_Generator SHALL mengisi field `mode` Project_Tujuan dengan `manual`, dan SHALL NOT mengisi `frdText` atau `trdText`. (Revisi review user.)
8. WHEN tester menekan Tombol_Generate dan mengisi form, THE Scenario_Generator SHALL menjalankan urutan: isi form, pilih sumber impor, cek Hasil_Impor, lalu menyimpan Project_Tujuan dan ScenarioTestCase hasil impor bersamaan dalam satu perubahan App_State.
9. IF impor gagal pada tahap apa pun (Requirement 4, 5, atau 7), THEN THE Scenario_Generator SHALL NOT membuat Scenario_Project, dan SHALL NOT mengubah App_State.

### Requirement 3: Pemilihan berkas CSV

**User Story:** Sebagai tester, saya ingin memilih berkas CSV dari perangkat, agar saya dapat mengimpor hasil ekspor sheet tanpa mengunggahnya ke tempat lain.

#### Acceptance Criteria

1. WHEN tester memilih Impor_File_CSV, THE Impor_File_CSV SHALL membuka pemilih berkas memakai paket `expo-document-picker`.
2. THE Impor_File_CSV SHALL berfungsi di Expo Go dan di APK yang dibangun dari SDK yang dipakai QAvolution_App.
3. IF tester membatalkan pemilihan berkas, THEN THE Impor_File_CSV SHALL kembali ke layar impor tanpa mengubah App_State.
4. THE Impor_File_CSV SHALL memproses seluruh isi berkas sebagai satu Tab_Sheet, dan SHALL NOT menampilkan pemilih tab.

### Requirement 4: Format berkas dan pengenalan header

**User Story:** Sebagai tester, saya ingin pesan yang jelas bila berkas tidak sesuai, agar saya tahu cara memperbaikinya.

#### Acceptance Criteria

1. THE Impor_File_CSV SHALL menerima berkas CSV saja.
2. IF berkas berformat XLSX (ekstensi `.xlsx` atau tipe MIME spreadsheet Excel), THEN THE Impor_File_CSV SHALL menampilkan "Format XLSX belum didukung. Ekspor sheet sebagai CSV." dan SHALL NOT mengubah App_State.
3. WHEN berkas CSV dibaca, THE Parser_CSV SHALL membaca baris pertama sebagai header dan mengenali kolom menurut nama header, tanpa bergantung pada urutan kolom.
4. WHEN header memuat seluruh Header_Wajib, THE Scenario_Generator SHALL melanjutkan impor.
5. IF header tidak memuat seluruh Header_Wajib, THEN THE Scenario_Generator SHALL menampilkan "Header file tidak sesuai template Scenario" beserta nama kolom yang hilang, dan SHALL NOT mengubah App_State.
6. WHERE header memuat Status Android, Status iOS, Actual Result, Tester, Notes, atau Defect ID, THE Scenario_Generator SHALL mengabaikan kolom tersebut tanpa menolak berkas.
7. WHILE header tidak memuat kolom Jenis Scenario, THE Scenario_Generator SHALL memperlakukan Jenis Scenario setiap Baris_Data sebagai kosong.
8. IF berkas tidak dapat dibaca atau struktur CSV-nya rusak, THEN THE Scenario_Generator SHALL menampilkan "File tidak dapat dibaca. Pastikan berkas adalah CSV." dan SHALL NOT mengubah App_State.

### Requirement 5: Impor dari link Google Sheets

**User Story:** Sebagai tester, saya ingin menempelkan link spreadsheet yang sudah dibagikan, agar saya tidak perlu mengunduh berkas terlebih dahulu.

#### Acceptance Criteria

1. WHEN tester memasukkan link pada Impor_Link_Spreadsheet, THE Impor_Link_Spreadsheet SHALL mengambil ekspor CSV dari link tersebut tanpa login.
2. THE Impor_Link_Spreadsheet SHALL menerima link dengan host `docs.google.com` saja.
3. IF host link bukan `docs.google.com`, THEN THE Impor_Link_Spreadsheet SHALL menampilkan "Link spreadsheet harus berasal dari docs.google.com" dan SHALL NOT melakukan permintaan jaringan.
4. IF link tidak memuat ID spreadsheet, THEN THE Impor_Link_Spreadsheet SHALL menampilkan "Link spreadsheet tidak dikenali" dan SHALL NOT melakukan permintaan jaringan.
5. WHERE link memuat Parameter_gid, THE Impor_Link_Spreadsheet SHALL mengambil Tab_Sheet dengan gid tersebut, yaitu tab yang sedang dibuka tester.
6. WHERE link tidak memuat Parameter_gid, THE Impor_Link_Spreadsheet SHALL mengambil Tab_Sheet default, yaitu tab pertama.
7. IF ekspor gagal karena spreadsheet tidak dapat diakses publik atau meminta login, THEN THE Impor_Link_Spreadsheet SHALL menampilkan "Spreadsheet tidak dapat diakses. Pastikan link dibagikan dengan akses 'Siapa saja yang memiliki link'." dan SHALL NOT mengubah App_State.
8. IF permintaan ke host Google gagal karena jaringan, THEN THE Impor_Link_Spreadsheet SHALL menampilkan "Spreadsheet tidak dapat diambil. Periksa koneksi internet." dan SHALL NOT mengubah App_State.
9. THE Impor_Link_Spreadsheet SHALL NOT mengirim token sesi BRIAM, Personal Access Token, atau kredensial Confluence ke host Google.
10. THE Impor_Link_Spreadsheet SHALL memproses ekspor CSV dengan aturan Requirement 4 dan Requirement 7.
11. THE Impor_Link_Spreadsheet SHALL NOT menampilkan daftar tab atau pemilih tab.

### Requirement 6: Parser dan pretty printer CSV

**User Story:** Sebagai developer, saya ingin pembaca dan penulis CSV bekerja timbal balik, agar sel berkutip dan sel multi-baris dari sheet tidak rusak.

#### Acceptance Criteria

1. THE Parser_CSV SHALL membaca field berkutip, tanda kutip ganda yang di-escape (`""` menjadi `"`), dan field yang memuat baris baru, baik dari berkas maupun dari ekspor link.
2. THE Pretty_Printer_CSV SHALL menulis tabel baris dan kolom yang valid menjadi teks CSV yang dapat dibaca Parser_CSV.
3. FOR ALL tabel baris dan kolom yang valid, THE Parser_CSV SHALL menghasilkan tabel yang sama setelah Pretty_Printer_CSV menulisnya lalu Parser_CSV membacanya kembali (round-trip property).

### Requirement 7: Validasi baris dan Hasil_Impor

**User Story:** Sebagai tester, saya ingin baris yang tidak valid dilaporkan dan tidak diam-diam masuk, agar saya dapat memperbaiki sheet sumber.

#### Acceptance Criteria

1. IF Baris_Data memiliki Function kosong atau Test Scenario Desc kosong setelah pemangkasan spasi, THEN THE Scenario_Generator SHALL memasukkan Baris_Data ke Baris_Dilewati dan SHALL NOT mengimpornya.
2. IF Baris_Data memiliki Test Scenario ID yang sama, setelah pemangkasan spasi, dengan Test Scenario ID baris sebelumnya dalam sumber yang sama, atau sama dengan `sourceId` ScenarioTestCase yang sudah ada di Project_Tujuan, THEN THE Scenario_Generator SHALL memasukkan Baris_Data ke Baris_Ditolak dan SHALL NOT mengimpornya. Kemunculan pertama dari ID tersebut dalam sumber tetap diimpor.
3. WHILE Test Scenario ID Baris_Data kosong setelah pemangkasan spasi, THE Scenario_Generator SHALL mengimpor Baris_Data tanpa `sourceId` dan SHALL NOT memeriksa dedup untuk baris tersebut.
4. WHERE Jenis Scenario pada Baris_Data bernilai selain `Normal`, `Variasi`, atau `Abnormal` setelah pemangkasan spasi, THE Scenario_Generator SHALL mengimpor Baris_Data tanpa `scenarioType`.
5. WHEN impor selesai, THE Scenario_Generator SHALL menampilkan Hasil_Impor berisi jumlah Baris_Data yang diimpor, jumlah Baris_Dilewati, dan jumlah Baris_Ditolak.
6. THE Scenario_Generator SHALL memproses Baris_Data valid meskipun terdapat Baris_Dilewati atau Baris_Ditolak lain dalam sumber yang sama.

### Requirement 8: Pemetaan kolom ke ScenarioTestCase

**User Story:** Sebagai tester, saya ingin setiap kolom sheet masuk ke field test case yang sesuai, agar test case hasil impor lengkap dan mudah dibaca.

#### Acceptance Criteria

1. WHEN Baris_Data diimpor, THE Scenario_Generator SHALL memetakan Function ke `functionName`, Test Scenario Desc ke `name`, Test Data ke `testData`, Expected Result ke `expectedResult`, dan Test Scenario ID ke `sourceId`.
2. WHEN Test Steps berisi beberapa baris, THE Scenario_Generator SHALL memecah isinya per baris, menghapus awalan nomor "N." pada setiap baris, membuang baris kosong, dan menyimpan hasilnya ke `steps`.
3. WHEN Expected Result berisi beberapa baris, THE Scenario_Generator SHALL mempertahankan pemisah baris dan awalan "- " pada `expectedResult`.
4. WHEN Jenis Scenario bernilai `Normal`, `Variasi`, atau `Abnormal`, THE Scenario_Generator SHALL menyimpan nilai tersebut ke `scenarioType`.
5. THE Scenario_Generator SHALL NOT mengisi `jiraKey` dari Test Scenario ID atau kolom sumber lain.
6. THE Scenario_Generator SHALL memberi `order` berurutan mengikuti urutan Baris_Data yang diimpor. Nilai `order` dimulai dari 1 bila Project_Tujuan belum memiliki ScenarioTestCase, dan dimulai dari nilai `order` tertinggi Project_Tujuan ditambah 1 bila sudah memiliki ScenarioTestCase.
7. THE Scenario_Generator SHALL memperlakukan `sourceId` sebagai referensi dari sumber, dan SHALL membuat `id` ScenarioTestCase sendiri.
8. THE Scenario_Generator SHALL memangkas spasi di awal dan akhir `functionName`, `name`, `testData`, dan `expectedResult` sebelum menyimpan.

### Requirement 9: Data hasil dari sumber tidak diimpor

**User Story:** Sebagai tester, saya ingin status dari sheet tidak masuk ke hasil run, agar hasil yang tercatat hanya berasal dari run di aplikasi.

#### Acceptance Criteria

1. THE Scenario_Generator SHALL NOT mengimpor nilai Actual Result, Status Android, Status iOS, Tester, Notes, atau Defect ID sebagai Status_TC, evidence, atau catatan ScenarioTestCase.
2. THE Scenario_Generator SHALL NOT menyimpan nilai Actual Result, Status Android, Status iOS, Tester, Notes, atau Defect ID dari sumber ke App_State.
3. WHEN tester ingin mencatat hasil, THE QAvolution_App SHALL mencatat Status_TC dan evidence melalui Run_Screen (Requirement 11 dan Requirement 12).

### Requirement 10: Review dan Setuju & Lanjutkan

**User Story:** Sebagai tester, saya ingin meninjau seluruh test case hasil impor sebelum run, agar run hanya dimulai dari scenario yang sudah saya cek.

#### Acceptance Criteria

1. WHEN Scenario_Generator selesai menambahkan ScenarioTestCase ke Project_Tujuan, THE QAvolution_App SHALL membuka layar review Phase 4 Requirement 4 untuk Project_Tujuan yang memuat seluruh ScenarioTestCase.
2. WHILE Scenario_Project memiliki judul kosong atau tidak memiliki ScenarioTestCase, THE QAvolution_App SHALL menonaktifkan Setuju_Lanjutkan dan menampilkan item yang belum terpenuhi, sesuai Phase 4 Requirement 4.2.
3. WHEN tester mengetuk Setuju_Lanjutkan pada Scenario_Project dengan judul tidak kosong dan minimal satu ScenarioTestCase, THE QAvolution_App SHALL mengubah status menjadi Status_Approved, menyimpannya, dan membuka Run_Screen.
4. THE QAvolution_App SHALL memberi label "Setuju & Lanjutkan" pada Setuju_Lanjutkan. Label ini menggantikan label Phase 4 Requirement 4.2 dan 4.3.
5. THE QAvolution_App SHALL memanggil `openProductApp` untuk produk Scenario_Project saat status menjadi Status_Approved, sesuai Phase 4 Requirement 5.
6. WHILE Scenario_Project berstatus Status_Draft, THE QAvolution_App SHALL memungkinkan tester kembali dari layar review ke layar edit test case, sesuai Phase 4 Requirement 4.4.

### Requirement 11: Layar run dengan TC_Dropdown

**User Story:** Sebagai tester, saya ingin setiap test case tampil sebagai dropdown di layar run, agar saya dapat membuka hanya test case yang sedang saya kerjakan.

#### Acceptance Criteria

1. WHILE Scenario_Project berstatus Status_Approved, THE Run_Screen SHALL menampilkan setiap ScenarioTestCase sebagai TC_Dropdown dengan label "TC NN - <Nama Test Case>", dengan NN nomor urut berbasis 1 yang ditulis dua digit.
2. THE TC_Dropdown SHALL menampilkan ikon panah bawah saat tertutup dan ikon panah atas saat terbuka, sesuai Phase 7 Requirement 4.4.
3. WHEN tester mengetuk TC_Dropdown tertutup, THE TC_Dropdown SHALL terbuka dan menampilkan isinya, serta WHEN tester mengetuk TC_Dropdown terbuka, THE TC_Dropdown SHALL tertutup.
4. THE Run_Screen SHALL mengizinkan beberapa TC_Dropdown terbuka bersamaan.
5. WHEN TC_Dropdown terbuka, THE TC_Dropdown SHALL menampilkan Data test, Test step, Expected result, Status_TC, dan evidence test case tersebut.
6. IF Data test kosong, THEN THE TC_Dropdown SHALL menampilkan "-" untuk field tersebut.
7. THE TC_Dropdown SHALL menyediakan `accessibilityRole` "button" dan `accessibilityState` `expanded` yang sesuai keadaan, sesuai Phase 7 Requirement 4.8.

### Requirement 12: Status_TC dan evidence per device

**User Story:** Sebagai tester, saya ingin mencatat status dan beberapa evidence untuk setiap test case dengan device masing-masing, agar bukti pengujian di setiap device tercatat dengan jelas.

#### Acceptance Criteria

1. THE TC_Dropdown SHALL memungkinkan tester memilih Status_TC `Pass`, `Fail`, atau `Blocked` untuk test case tersebut, serta mengubah atau menghapus pilihan itu kapan saja sebelum Tombol_Selesai_Upload ditekan.
2. WHILE Status_TC belum dipilih, THE TC_Dropdown SHALL menampilkan "Not run" sebagai hasil test case tersebut.
3. THE TC_Dropdown SHALL menyediakan aksi "Tambah evidence" untuk menambah evidence ke test case tersebut.
4. WHEN tester memilih "Tambah evidence", THE Run_Screen SHALL meminta Evidence_Device dari Daftar_Device, yaitu `Android`, `iOS`, atau `Huawei`. IF Evidence_Device belum dipilih, THEN THE Run_Screen SHALL menampilkan "Pilih perangkat terlebih dahulu" dan SHALL NOT membuka kamera atau galeri. Aturan ini MENGGANTIKAN aturan "ikut platform" dari permintaan sebelumnya: daftar Evidence_Device tidak bergantung pada platform test case, sehingga Android, iOS, dan Huawei selalu tersedia untuk setiap test case dan setiap platform.
5. WHEN Evidence_Device sudah dipilih, THE Run_Screen SHALL membuka kamera (foto atau video) atau galeri memakai `expo-image-picker`, sesuai Phase 4 Requirement 6.3.
6. THE Run_Screen SHALL menyimpan nol atau lebih evidence untuk setiap test case, dan setiap evidence SHALL memiliki Evidence_Device sendiri.
7. WHILE Tombol_Selesai_Upload belum ditekan, THE Run_Screen SHALL mengizinkan tester mengubah Evidence_Device setiap evidence ke label lain di Daftar_Device tanpa mengganti file.
8. WHILE Tombol_Selesai_Upload belum ditekan, THE Run_Screen SHALL mengizinkan tester menghapus evidence, dan SHALL menghapus file salinannya dari direktori aplikasi.
9. WHEN media dipilih, THE Run_Screen SHALL menyalin media ke direktori dokumen aplikasi lewat `expo-file-system` dan menyimpan URI salinan, sesuai Phase 4 Requirement 6.5.
10. WHEN tester pertama kali memakai kamera atau galeri, THE Run_Screen SHALL meminta izin yang sesuai, dan IF izin ditolak, THEN THE Run_Screen SHALL menampilkan "Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence." sesuai Phase 4 Requirement 6.7 dan 6.8.
11. THE Run_Screen SHALL menyimpan setiap evidence dengan `id`, `testCaseId`, `type`, `uri`, `device` (Evidence_Device), `capturedAt`, dan `deviceInfo` yang direkam otomatis sesuai perilaku yang sudah ada.
12. THE Run_Screen SHALL menampilkan Daftar_Device yang sama untuk setiap test case, dan SHALL NOT memakai `deviceLabelsForPlatform` untuk memilih Evidence_Device.

### Requirement 13: Tombol Selesai & Upload

**User Story:** Sebagai tester, saya ingin menekan satu tombol untuk menyimpan run dan mengunggahnya ke Confluence, agar proses upload tidak memerlukan langkah konfirmasi tambahan.

#### Acceptance Criteria

1. THE Run_Screen SHALL menampilkan Tombol_Selesai_Upload dengan label "Selesai & Upload" di bagian paling bawah layar.
2. THE Tombol_Selesai_Upload SHALL tersedia kapan saja pada Run_Screen, dan SHALL NOT menunggu semua ScenarioTestCase memiliki Status_TC atau evidence.
3. THE Run_Screen SHALL menampilkan Folder_Link yang dapat diisi dan diubah tester di layar run sebelum Tombol_Selesai_Upload ditekan. Nilai awal Folder_Link berasal dari `confluenceFolderUrl` Scenario_Project.
4. WHEN tester mengetuk Tombol_Selesai_Upload, THE Run_Screen SHALL memeriksa Folder_Link sebelum menyimpan run atau memanggil Confluence.
5. IF Folder_Link kosong atau hanya berisi spasi, THEN THE Run_Screen SHALL menampilkan "Masukkan link folder Confluence terlebih dahulu." dan SHALL NOT menyimpan run atau memanggil Confluence.
6. IF Folder_Link tidak lolos `parseConfluenceFolderUrl` (Phase 4 Requirement 13), THEN THE Run_Screen SHALL menampilkan pesan parser dan SHALL NOT menyimpan run atau memanggil Confluence.
7. WHEN Folder_Link lolos `parseConfluenceFolderUrl`, THE Run_Screen SHALL menyimpan nilai tersebut ke `confluenceFolderUrl` Scenario_Project.
8. WHEN Folder_Link lolos `parseConfluenceFolderUrl`, THE Run_Screen SHALL langsung menyimpan run sesuai Requirement 15 lalu memublikasikannya sesuai Requirement 14, tanpa menampilkan layar konfirmasi atau dialog konfirmasi apa pun.
9. THE Run_Screen SHALL NOT menampilkan pemeriksaan untuk ScenarioTestCase tanpa Status_TC, dan SHALL NOT menampilkan pemeriksaan untuk ScenarioTestCase tanpa evidence. ScenarioTestCase tanpa Status_TC dicatat sebagai "NOT RUN" dan ScenarioTestCase tanpa evidence tetap diunggah.
10. THE Layar_Konfirmasi_Phase4 SHALL NOT dipakai pada alur Scenario_Generator dan Tombol_Selesai_Upload. Layar tersebut tetap ada untuk alur Phase 4 lain yang masih memakainya.

### Requirement 14: Publish Halaman SC ke Confluence

**User Story:** Sebagai tester, saya ingin halaman SC dibuat di Confluence dengan evidence yang saya pilih untuk setiap test case, agar dokumen hasil siap tanpa menyalin apa pun secara manual.

#### Acceptance Criteria

1. WHEN run tersimpan sesuai Requirement 13 dan Requirement 15, THE QAvolution_App SHALL memublikasikan run ke Confluence tanpa ketukan tambahan, memakai alur publish Phase 4 Requirement 9.
2. THE Halaman_SC SHALL berjudul "SC - <judul project>" dan dibuat di bawah parent page yang ditentukan oleh Folder_Link project, sesuai Phase 4 Requirement 9.1 dan 9.2.
3. THE QAvolution_App SHALL memakai sesi BRIAM sebagai akses utama dan Personal Access Token sebagai cadangan, sesuai Phase 4 Requirement 8.
4. THE body Halaman_SC SHALL berisi satu tabel untuk setiap ScenarioTestCase, sesuai urutan `order`, dengan baris "No. Test Case", "Function", "Scenario", "Input Data", "Steps", "Expected Result", dan "Result" sesuai Phase 4 Requirement 9.5 sampai 9.8.
5. THE body Halaman_SC SHALL menambahkan satu baris "Screen Capture (<device>)" untuk setiap Device_Terpakai dalam run tersebut, dengan urutan mengikuti Daftar_Device (`Android`, `iOS`, `Huawei`).
6. IF run tidak memiliki evidence sama sekali, THEN THE body Halaman_SC SHALL tidak memuat baris "Screen Capture" dan setiap tabel hanya memuat tujuh baris tetap.
7. THE baris "Screen Capture (<device>)" pada setiap tabel SHALL berisi evidence test case tersebut dengan device tersebut, sesuai Phase 4 Requirement 9.9, atau `<p>-</p>` bila tidak ada.
8. THE perubahan pada criteria 5 dan 6 menggantikan aturan Phase 4 Requirement 9.5 dan 9.22 yang mewajibkan `7 + DEVICE_LABELS.length` baris. Perubahan ini berlaku untuk setiap run yang dipublikasikan atau dikirim ulang setelah fase ini.
9. THE QAvolution_App SHALL menamai attachment, mengunggah attachment, menangani judul yang sudah ada, meng-escape teks, dan mencatat status Confluence sesuai Phase 4 Requirement 9.3, 9.10 sampai 9.19.
10. THE QAvolution_App SHALL menampilkan "NOT RUN" pada kolom "Result" untuk ScenarioTestCase yang berstatus Not_Run, sesuai nilai Phase 4 Requirement 9.8. Pada Run_Screen, keadaan yang sama ditampilkan sebagai "Not run".
11. WHEN unggah lampiran ke Confluence gagal, THE QAvolution_App SHALL menampilkan pesan yang menyebut nama berkas dan salah satu jenis kegagalan berikut: jaringan, timeout, izin, berkas tidak ditemukan, atau respons server. Setiap jenis memiliki kode kegagalan dan teks Indonesia yang tetap. Pesan "Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN" SHALL hanya dipakai untuk jenis jaringan.
12. WHEN tester memilih "Kirim ulang" untuk run yang sudah memiliki `confluence.pageId`, THE QAvolution_App SHALL memakai kembali `pageId` tersebut, SHALL mengunggah hanya lampiran yang gagal, dan SHALL NOT membuat halaman Confluence baru.

### Requirement 15: Penyimpanan run dan tampilan di Workspace

**User Story:** Sebagai tester, saya ingin run yang sudah diunggah tercatat dan terlihat di Workspace, agar saya dapat memantau status Confluence-nya.

#### Acceptance Criteria

1. WHEN tester mengetuk Tombol_Selesai_Upload dan Requirement 13 lolos, THE QAvolution_App SHALL menyimpan ProjectRun dengan `id`, `projectId`, `title`, `productId`, `finishedAt`, `confirmedAt`, `testerPersonalNumber`, `testerDisplayName`, hasil per test case, evidence, `pass`, `fail`, `blocked`, `total`, dan `confluence.status` `'not_sent'`, dan SHALL mengubah Scenario_Project menjadi `Completed` dalam perubahan persisted yang sama, sesuai Phase 4 Requirement 7.6.
2. THE ProjectRun SHALL menyimpan `total` sama dengan jumlah ScenarioTestCase, dan `pass + fail + blocked` lebih kecil atau sama dengan `total`. Selisihnya adalah jumlah test case dengan Not_Run, dan selisih ini tidak disimpan sebagai field baru.
3. IF publikasi gagal karena sesi BRIAM ditolak dan tidak ada token cadangan, THEN THE QAvolution_App SHALL mempertahankan run dengan `confluence.status` `'not_sent'` dan menampilkan "SSO BRIAM tidak diterima Confluence. Atur token cadangan di menu Profil.", sesuai Phase 4 Requirement 7.8.
4. WHEN run tersimpan, THE Workspace_Tab SHALL menampilkan run sebagai Run_Card di Scenario_Results_Section sesuai Phase 7 Requirement 1 dan 2, dengan badge status Confluence sesuai Phase 4 Requirement 10.7.
5. THE Run_Card SHALL menyediakan aksi "Kirim ulang" untuk status `'partial'` dan `'failed'`, dan "Kirim ke Confluence" untuk status `'not_sent'`, sesuai Phase 7 Requirement 3.

### Requirement 16: Batasan cakupan

**User Story:** Sebagai pengelola, saya ingin ruang lingkup fase ini tetap sempit, agar fitur impor tidak mengubah run atau evidence tanpa sepengetahuan tester.

#### Acceptance Criteria

1. THE QAvolution_App SHALL NOT menjalankan aplikasi lain secara otomatis dan SHALL NOT merekam layar aplikasi lain. Langkah uji tetap dikerjakan tester secara manual, sesuai Phase 4 Constraint 1.
2. THE Scenario_Generator SHALL NOT membuat ProjectRun atau evidence dari hasil impor.
3. THE Scenario_Generator SHALL NOT melampirkan berkas atau gambar ke ScenarioTestCase.
4. THE QAvolution_App SHALL NOT menyediakan sumber "Tambah dari capture" pada ScenarioTestCase, dan evidence hanya berasal dari Run_Screen.
5. THE QAvolution_App SHALL NOT memakai AI atau LLM pada fitur mana pun pada fase ini.

### Requirement 17: Penyimpanan dan kompatibilitas data

**User Story:** Sebagai pengguna dengan data yang sudah ada, saya ingin project dan run lama tetap utuh setelah pembaruan, agar tidak ada data yang hilang.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menyimpan App_State pada AsyncStorage key `qavolution.phase3.state` dengan `STATE_VERSION` 2.
2. THE QAvolution_App SHALL NOT menambah migrasi baru pada fase ini.
3. THE ScenarioTestCase SHALL menyimpan `sourceId` dan `scenarioType` sebagai field opsional.
4. WHILE ScenarioTestCase tidak memiliki `sourceId` atau `scenarioType`, THE QAvolution_App SHALL memperlakukan ScenarioTestCase tersebut sebagai valid.
5. THE QAvolution_App SHALL memakai field `evidence.device` dan `evidence.deviceInfo` yang sudah ada, tanpa field device baru.
6. THE QAvolution_App SHALL mempertahankan Scenario_Project lama, termasuk `mode` `'ai'` beserta `frdText` dan `trdText` yang sudah tersimpan, tanpa mengubahnya. Field FRD dan TRD tidak lagi diisi melalui Form_Scenario_Baru.
7. THE QAvolution_App SHALL mempertahankan data Workspace Phase 3, data Activity, dan ProjectRun yang sudah tersimpan.
8. FOR ALL ScenarioTestCase valid yang memiliki `sourceId` dan `scenarioType`, menyimpan lalu memuat App_State SHALL menghasilkan ScenarioTestCase yang sama (round-trip).

### Requirement 18: Preservasi file dan dependensi

**User Story:** Sebagai pengelola, saya ingin fase ini hanya menambah satu paket, agar dependensi dan file dasar tetap terkendali.

#### Acceptance Criteria

1. THE QAvolution_App SHALL menjaga Phase_1_Files identik byte demi byte, sehingga `src/__tests__/preservation.test.ts` tetap lulus.
2. THE QAvolution_App SHALL menambahkan `expo-document-picker` sebagai satu-satunya paket baru pada `QAvolution/package.json`, dipasang dengan `npx expo install expo-document-picker` agar sesuai SDK.
3. THE QAvolution_App SHALL memakai `expo-image-picker`, `expo-file-system`, dan `expo-secure-store` yang sudah tercantum di `package.json`, dan SHALL NOT menambah library lain untuk fitur ini.
4. THE QAvolution_App SHALL NOT menambah library navigasi baru dan SHALL mempertahankan navigasi berbasis state yang sudah ada.
5. THE QAvolution_App SHALL menampilkan seluruh teks baru dalam bahasa Indonesia dan menggunakan tema yang sudah ada.
6. THE Impor_Link_Spreadsheet SHALL memakai `fetch` bawaan runtime untuk mengambil ekspor CSV, dan SHALL NOT menambah library HTTP baru.
### Requirement 19: Perubahan lanjutan dari review user

**User Story:** Sebagai tester, saya ingin tombol Dashboard dan alur impor yang jelas, serta instalasi baru yang kosong, agar aplikasi hanya memuat data yang saya buat sendiri.

#### Acceptance Criteria

1. THE QAvolution_App SHALL memberi label "Create Project Manual" (en) dan "Buat Project Manual" (id) pada tombol Dashboard yang sebelumnya berlabel "Create new scenario" (en) dan "Buat Scenario Baru" (id). Tombol ini membuat Scenario_Project manual seperti Form_Scenario_Baru sebelumnya.
2. WHEN tester memilih Tombol_Generate, THE Scenario_Generator SHALL membuat satu Scenario_Project Status_Draft baru dari form (judul wajib, produk wajib BRImo atau Qita, link folder Confluence opsional) bersama ScenarioTestCase hasil impor, sesuai Requirement 2.1 sampai 2.9.
3. IF judul project kosong setelah pemangkasan spasi, THEN THE Scenario_Generator SHALL menampilkan "Judul project wajib diisi" dan SHALL NOT memanggil sumber impor. IF produk belum dipilih, THEN THE Scenario_Generator SHALL menampilkan "Produk wajib dipilih" dan SHALL NOT memanggil sumber impor.
4. WHEN QAvolution_App dipasang pertama kali, THE QAvolution_App SHALL memulai App_State kosong, tanpa Scenario_Project, ScenarioTestCase, ProjectRun, atau Activity dari data seed. Fungsi `createSeedData` tetap tersedia untuk tes dan tidak dipanggil pada instalasi baru.
5. WHEN QAvolution_App dibuka dan App_State yang tersimpan memuat record dari data seed, THE QAvolution_App SHALL menghapus record seed tersebut, yaitu record yang ID dan kontennya sama dengan data di `store/seed.ts`, dan SHALL mempertahankan record lain yang dibuat user. Pengecualian ini berlaku untuk Requirement 17.7 hanya pada record seed.
6. WHILE record seed yang tersimpan sudah diubah user sehingga kontennya berbeda dengan `store/seed.ts`, THE QAvolution_App SHALL NOT menghapus record tersebut.
7. THE pembersihan pada criteria 5 SHALL NOT mengubah `STATE_VERSION` dan SHALL NOT menambah migrasi, dan SHALL dapat dijalankan berulang dengan hasil yang sama.
### Requirement 20: Umpan balik dan indikator proses

**User Story:** Sebagai tester, saya ingin melihat konfirmasi setiap perubahan dan indikator saat proses berjalan, agar saya tahu aksi saya berhasil dan tidak menekan tombol dua kali.

#### Acceptance Criteria

1. WHEN berkas CSV atau link Google Sheets berhasil dibaca, THE Scenario_Generator SHALL menampilkan kartu "File siap" yang memuat nama berkas (atau "Google Sheets" untuk link) dan jumlah baris data yang terbaca, sebelum tester menekan "Lanjut ke review".
2. IF pemilihan berkas dibatalkan, pembacaan gagal, atau impor ditolak, THEN THE Scenario_Generator SHALL NOT menampilkan kartu "File siap" untuk sumber tersebut.
3. WHEN tester menambah, mengubah, atau menghapus test case, THE QAvolution_App SHALL menampilkan snackbar yang menyatakan hasil aksi tersebut.
4. WHEN tester menambah, mengubah, atau menghapus project atau evidence pada layar yang memuat aksi tersebut, THE QAvolution_App SHALL menampilkan snackbar yang menyatakan hasil aksi tersebut.
5. THE snackbar SHALL hilang otomatis setelah beberapa detik dan dapat ditutup tester, dan SHALL NOT menghalangi isi layar yang sedang dipakai.
6. WHILE fetch Google Sheets, pemilihan atau pembacaan CSV, impor, penyimpanan project, atau upload Confluence berjalan, THE QAvolution_App SHALL menampilkan indikator loading pada aksi tersebut.
7. WHILE aksi pada criteria 6 berjalan, THE QAvolution_App SHALL menonaktifkan tombol pemicu aksi tersebut, sehingga ketukan kedua tidak memulai aksi yang sama.

### Requirement 21: Pencocokan header dan parsing link Sheets

**User Story:** Sebagai tester, saya ingin file dan link yang sudah memuat kolom template diterima, agar tidak ditolak karena perbedaan kecil pada header atau URL.

#### Acceptance Criteria

1. THE Scenario_Generator SHALL mencocokkan nama header setelah menghapus BOM U+FEFF, mengganti karakter spasi tidak putus U+00A0 dan spasi Unicode lain menjadi spasi biasa, serta memangkas spasi di awal dan akhir.
2. THE Scenario_Generator SHALL memperlakukan rangkaian spasi di tengah nama header sebagai satu spasi, dan SHALL NOT membedakan huruf besar dan kecil.
3. THE Scenario_Generator SHALL mengabaikan tanda kutip, titik, dan titik dua di awal atau akhir nama header saat mencocokkan.
4. IF header setelah normalisasi tetap tidak memuat seluruh Header_Wajib, THEN THE Scenario_Generator SHALL tetap menerapkan Requirement 4.5, dan daftar kolom yang hilang SHALL memakai nama kolom template yang asli.
5. WHEN link Google Sheets memuat parameter gid di query dan di fragment, THE Impor_Link_Spreadsheet SHALL memakai satu nilai gid, yaitu dari fragment bila ada, lalu dari query.
6. THE Impor_Link_Spreadsheet SHALL membangun URL ekspor dengan paling banyak satu parameter gid.
7. IF nilai gid bukan digit, THEN THE Impor_Link_Spreadsheet SHALL menampilkan "Link spreadsheet tidak dikenali" dan SHALL NOT melakukan permintaan jaringan.
