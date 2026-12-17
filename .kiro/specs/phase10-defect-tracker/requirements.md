# Requirements Document

## Introduction

Tab "Defect Tracker" (id tab `history`) berisi pembuatan tiket defect Jira, grafik defect, dan tabel tiket Jira berhalaman. Fokus hanya pada halaman Defect Tracker. Halaman lain dan proses bisnisnya tidak diubah.

Revisi Part 3 (temuan user): pembuatan defect mengikuti pola Create Project. User mengisi judul defect, link Task SIT, dan sumber (Manual, file CSV, atau link spreadsheet). Aplikasi membuat daftar defect. User meninjau defect satu per satu dan mengisi PN assignee per defect, lalu tiket Jira dibuat di bawah Task SIT itu. Kelompok defect berdiri sendiri: tidak terikat project di Workspace, dan Detail project tidak memiliki field SIT.

Contoh yang dipakai: tabel sheet "Defect Tracker" (Defect ID, Detected Date, Closed Date, Aging, Duration, Status, Severity, Descriptions, Assigned to, Screen Capture (Error)), tiket Jira tipe Defect Task (BRIMO25-xxxx) di bawah Task SIT, dan gadget "Test Incident Report" (Key, Summary, T, Created, Updated, Assignee, Reporter, P, Status).

## Glossary

- **Defect_Tracker_Screen**: layar tab Defect Tracker.
- **Defect_Group**: kelompok defect yang dibuat di Defect Tracker. Memuat judul defect, SIT_Task, sumber (Manual, CSV, Link spreadsheet), status (Draft, Sebagian terkirim, Terkirim), dan daftar Defect_Draft.
- **Defect_Draft**: satu defect di dalam Defect_Group sebelum dan sesudah menjadi tiket Jira (Defect ID, Detected Date, Closed Date, Descriptions, Assigned to (PN), Severity, Screen Capture, key dan status Jira).
- **SIT_Task**: Task SIT di Jira yang menjadi parent semua tiket defect satu Defect_Group. Diisi user saat membuat Defect_Group.
- **Kode_Project_Jira**: bagian key SIT_Task sebelum tanda `-` (mis. BRIMO25). Menjadi project Jira tempat tiket dibuat.
- **Defect_Wizard**: layar penuh pembuatan Defect_Group dengan tiga langkah: Info, Review, Kirim.
- **Defect_Jira_Config**: konstanta Jira untuk defect (`src/constants/defectJira.ts`): filter JQL tambahan opsional, tipe issue, pemetaan Severity ke Priority, dan field wajib tambahan. Diisi user.
- **Issue_Row**: satu tiket Jira di tabel (Key, Summary, Created, Updated, Assignee, Reporter, Priority, Status).
- **Page_Size**: jumlah baris per halaman tabel: 10, 20, 50, atau 100.

## Requirements

### Requirement 1: Kerangka halaman Defect Tracker

**User Story:** Sebagai tester, saya ingin halaman Defect Tracker yang berisi aksi buat defect, draft, grafik, dan daftar tiket.

#### Acceptance Criteria

1.1. THE Defect_Tracker_Screen SHALL menampilkan, dari atas ke bawah: tombol "Buat defect", daftar Defect_Group berstatus Draft atau Sebagian terkirim, filter, grafik defect, lalu tabel tiket Jira.
1.2. THE Defect_Tracker_Screen SHALL tetap memakai AppBar judul "Defect Tracker" dan tombol back sesuai Requirement 115 spec phase9-workspace-defect-tracker.
1.3. THE komponen `DefectPlaceholder` SHALL dihapus bila tidak lagi dipakai, termasuk kunci i18n dan tes yang hanya melayaninya.
1.4. IF PAT Jira belum tersimpan, THEN THE Defect_Tracker_Screen SHALL tetap tampil, menonaktifkan aksi yang butuh Jira, dan menampilkan pesan agar user menyimpan PAT Jira di Profil.
1.5. THE Defect_Tracker_Screen SHALL tidak mensyaratkan project di Workspace: user SHALL dapat membuat Defect_Group walau belum ada project apa pun.

### Requirement 2: Konfigurasi Jira untuk defect

**User Story:** Sebagai tester, saya ingin nilai Jira untuk defect berada di satu tempat agar mudah saya isi.

#### Acceptance Criteria

2.1. THE Defect_Jira_Config SHALL memuat: `listJql` (filter JQL tambahan opsional, digabung dengan `AND` ke JQL cakupan filter), `issueTypeName` (bawaan "Defect Task"), `priorityMap` (Severity ke nama Priority Jira), dan `extraFields` (peta ID field ke nilai). Project key SHALL tidak dikonfigurasi: diambil dari key SIT_Task.
2.2. THE nilai bawaan `listJql`, `priorityMap`, dan `extraFields` SHALL berupa placeholder yang jelas (kosong). IF belum ada Defect_Group tersimpan, THEN THE bagian grafik dan tabel SHALL menampilkan pesan "Belum ada defect. Buat defect untuk mulai." tanpa memanggil Jira.
2.3. THE Defect_Jira_Config SHALL tidak berisi PAT atau data rahasia.

### Requirement 3: Langkah Info pada Defect_Wizard

**User Story:** Sebagai tester, saya ingin memulai pembuatan defect dengan mengisi judul, Task SIT, dan sumber data, seperti Create Project.

#### Acceptance Criteria

3.1. WHEN user menekan "Buat defect", THE QAvolution_App SHALL membuka Defect_Wizard pada langkah Info dengan field: Judul defect (wajib, maksimal 120 karakter), Link Jira Task SIT (wajib), dan pilihan sumber Manual, File CSV, atau Link spreadsheet.
3.2. THE field Link Jira Task SIT SHALL menerima `https://jira.bri.co.id/browse/KEY`, tautan dengan `?selectedIssue=KEY`, atau key saja (huruf besar atau kecil, spasi di tepi diabaikan).
3.3. WHEN user menekan "Lanjut", THE QAvolution_App SHALL memvalidasi key SIT lewat `getIssue` dan menampilkan key beserta judul Task SIT. IF key tidak valid, issue tidak ditemukan, issue bertipe sub-task, atau PAT tidak valid, THEN THE langkah Info SHALL menampilkan pesan galat dan tidak berlanjut.
3.4. WHERE sumber File CSV dipilih, THE langkah Info SHALL membuka pemilih berkas CSV yang sudah ada, dan XLSX SHALL ditolak dengan pesan yang sudah ada.
3.5. WHERE sumber Link spreadsheet dipilih, THE langkah Info SHALL menerima link Google Sheets (dengan `gid` tab bila ada) dan mengambil CSV-nya lewat layanan spreadsheet yang sudah ada, dengan pesan galat akses yang sudah ada.
3.6. WHERE sumber Manual dipilih, THE Defect_Wizard SHALL membuat Defect_Group dengan satu Defect_Draft kosong lalu masuk ke langkah Review.
3.7. WHEN data CSV atau spreadsheet berhasil dibaca, THE QAvolution_App SHALL membuat Defect_Group berstatus Draft berisi daftar Defect_Draft (Requirement 4), menyimpannya, lalu masuk ke langkah Review.
3.8. THE tombol "Lanjut" SHALL nonaktif sampai Judul defect dan Link Jira Task SIT terisi dan, untuk sumber CSV atau Link spreadsheet, berkas atau link sudah diberikan.

### Requirement 4: Pembacaan daftar defect dari CSV dan spreadsheet

**User Story:** Sebagai tester, saya ingin daftar defect dibuat otomatis dari sheet Defect Tracker saya.

#### Acceptance Criteria

4.1. THE pembaca SHALL mencari baris header pertama yang memuat "Defect ID" dan "Descriptions", sehingga baris catatan di atas header (seperti catatan severity di baris 14) diabaikan.
4.2. THE pembacaan SHALL memetakan kolom dari header (tanpa peka huruf besar dan spasi berlebih) ke: Defect ID, Detected Date, Closed Date, Severity, Descriptions, Assigned to, Screen Capture (Error). Kolom Aging, Duration, dan Status di file SHALL diabaikan.
4.3. THE tanggal SHALL diterima dalam format `M/D/YYYY` (seperti di sheet contoh, 10/20/2026) dan `YYYY-MM-DD`. Format `D/M/YYYY` tidak didukung. Defect_Draft dengan Detected Date tidak valid SHALL ditandai galat di langkah Review dan SHALL diperbaiki sebelum dikirim.
4.4. IF kolom Descriptions tidak ditemukan, THEN THE QAvolution_App SHALL menolak sumber dengan pesan yang menyebut kolom yang kurang.
4.5. THE baris tanpa Descriptions SHALL dilewati, dan jumlahnya SHALL disebut saat masuk ke langkah Review.
4.6. THE Defect ID dari file SHALL dipakai bila ada. Defect ID kosong SHALL diisi otomatis `DF-NN` berurutan setelah Defect ID terbesar di Defect_Group itu. Defect ID ganda di dalam satu Defect_Group SHALL ditandai dan hanya kemunculan pertama yang dipertahankan.
4.7. THE kolom Assigned to SHALL dipakai sebagai PN awal bila berisi PN, dan nilai yang bukan PN (mis. nama "Rauf") SHALL ditampilkan sebagai catatan sementara PN tetap kosong dan wajib diisi user.
4.8. THE kolom Screen Capture SHALL berisi URL gambar dan SHALL dilampirkan sesuai Requirement 6.5.

### Requirement 5: Langkah Review, satu per satu

**User Story:** Sebagai tester, saya ingin meninjau setiap defect dan menentukan PN assignee-nya sebelum tiket dibuat.

#### Acceptance Criteria

5.1. THE langkah Review SHALL menampilkan satu Defect_Draft per layar dengan penanda "Defect n dari N", tombol Sebelumnya dan Berikutnya, dan daftar ringkas yang bisa diketuk untuk loncat ke defect tertentu.
5.2. THE layar defect SHALL memuat field yang dapat diubah: Defect ID, Detected Date, Closed Date (opsional), Descriptions (wajib), Severity (1-Critical, 2-High, 3-Medium, 4-Low), Assigned to berupa PN (wajib), dan Screen Capture (Error) opsional dari galeri atau URL dari sheet. Status SHALL tidak diisi user karena mengikuti Jira.
5.3. THE Aging dan Duration SHALL dihitung aplikasi: Duration = jumlah hari dari Detected Date sampai Closed Date (kosong bila belum closed), Aging = jumlah hari dari Detected Date sampai hari ini bila belum closed, 0 bila sudah closed.
5.4. THE user SHALL dapat menambah Defect_Draft baru (Defect ID otomatis) dan menghapus Defect_Draft yang belum punya key Jira, dengan konfirmasi sebelum menghapus.
5.5. THE daftar ringkas SHALL menandai tiap Defect_Draft: siap, perlu dilengkapi (PN kosong, Descriptions kosong, atau tanggal tidak valid), atau sudah dibuat (punya key Jira).
5.6. THE setiap perubahan di langkah Review SHALL disimpan otomatis ke Defect_Group agar user dapat keluar dan melanjutkan nanti.
5.7. THE tombol "Lanjut ke kirim" SHALL nonaktif sampai semua Defect_Draft yang belum punya key berstatus siap, dan SHALL menyebut jumlah defect yang perlu dilengkapi.
5.8. THE Defect_Draft yang sudah punya key Jira SHALL tampil hanya-baca dengan key sebagai tautan.

### Requirement 6: Langkah Kirim dan pembuatan tiket

**User Story:** Sebagai tester, saya ingin semua defect dibuat menjadi tiket Jira di bawah Task SIT dengan aman dan terlihat progresnya.

#### Acceptance Criteria

6.1. THE langkah Kirim SHALL menampilkan ringkasan: judul defect, Task SIT (key dan judul), jumlah defect yang akan dibuat, dan jumlah per PN.
6.2. WHEN "Buat semua tiket" ditekan, THE QAvolution_App SHALL membuat tiket berurutan satu per satu dan menampilkan progres "n dari total". Setiap tiket dibuat di project Jira Kode_Project_Jira, bertipe `issueTypeName`, dengan `parent` = key SIT_Task, Summary dari Descriptions (baris pertama, maksimal 255 karakter), Description lengkap, assignee = PN (`assignee.name`), Priority dari `priorityMap`, dan `extraFields`.
6.3. WHEN satu tiket gagal, THE proses SHALL berhenti, key tiket yang sudah dibuat SHALL tetap tersimpan, dan pesan SHALL menyebut Defect ID yang gagal, penyebabnya (PAT tidak valid, field wajib kurang, PN tidak ditemukan di Jira, parent atau tipe bukan sub-task, jaringan), dan jumlah yang berhasil.
6.4. WHEN user mencoba lagi, THE Defect_Draft yang sudah punya key SHALL tidak dikirim ulang.
6.5. WHEN Defect_Draft memiliki Screen Capture (berkas lokal atau URL yang dapat diunduh), THE QAvolution_App SHALL melampirkannya ke tiket yang baru dibuat. IF lampiran gagal, THEN THE tiket SHALL tetap dianggap berhasil dan defect itu SHALL diberi catatan lampiran gagal.
6.6. WHILE proses berjalan, THE tombol dan penutupan Defect_Wizard SHALL dikunci, dan back sistem SHALL tidak membatalkan permintaan yang sedang berjalan.
6.7. WHEN semua Defect_Draft sudah punya key, THE Defect_Group SHALL berstatus Terkirim, Defect_Wizard SHALL menampilkan ringkasan (dibuat, gagal lampiran) dengan tautan tiap key, dan tabel serta grafik SHALL disegarkan saat kembali ke Defect_Tracker_Screen.
6.8. IF `priorityMap` atau `issueTypeName` belum diisi, THEN THE tombol "Buat semua tiket" SHALL nonaktif dengan pesan konfigurasi dan SHALL NOT mengirim permintaan.

### Requirement 7: Grafik defect

**User Story:** Sebagai tester, saya ingin melihat grafik defect sekilas.

#### Acceptance Criteria

7.1. THE QAvolution_App SHALL menampilkan tiga grafik dari tiket sesuai cakupan filter (Requirement 13) (paling banyak 100 tiket terbaru): donat jumlah defect per Status Jira, batang jumlah defect per Priority, dan garis jumlah defect dibuat per hari (14 hari terakhir).
7.2. THE grafik SHALL digambar dengan `react-native-svg` yang sudah terpasang, tanpa paket baru, dan setiap grafik SHALL memiliki legenda dan angka.
7.3. THE perhitungan agregasi SHALL berupa fungsi murni yang menerima Issue_Row dan mengembalikan data grafik, dan jumlah seluruh bagian SHALL sama dengan jumlah tiket masukan.
7.4. IF tidak ada tiket, THEN THE grafik SHALL menampilkan keadaan kosong "Belum ada defect". WHILE data dimuat, THE grafik SHALL menampilkan kerangka pemuatan.
7.5. IF jumlah tiket yang cocok lebih dari 100, THEN THE QAvolution_App SHALL menyebut bahwa grafik memakai 100 tiket terbaru.
7.6. THE grafik SHALL dapat dibaca di lebar layar HP kecil tanpa terpotong dan tanpa gulir horizontal.

### Requirement 8: Tabel tiket Jira

**User Story:** Sebagai tester, saya ingin melihat daftar tiket Jira seperti gadget "Test Incident Report".

#### Acceptance Criteria

8.1. THE section tabel SHALL berupa kotak di bawah grafik, berjudul "Jira Defect Tickets", dengan kolom Jira Key, Judul Defect, Created Date, Update Date, Assignee, Reporter, Priority, dan Status.
8.2. THE Jira Key dan Judul Defect SHALL berupa tautan ke `https://jira.bri.co.id/browse/<KEY>`, yang dibuka di browser eksternal.
8.3. THE data SHALL diambil dari Jira dengan JQL cakupan filter (Requirement 13) ditambah `listJql` bila terisi, diurutkan Created terbaru dahulu, memakai paging di sisi Jira (`startAt`, `maxResults`) dan hanya field yang diperlukan.
8.4. THE tabel SHALL menampilkan 10 baris per halaman bawaan, dan THE user SHALL dapat memilih Page_Size 10, 20, 50, atau 100.
8.5. THE tabel SHALL menampilkan navigasi halaman: tombol sebelumnya dan berikutnya, nomor halaman yang dapat diketuk (1, 2, 3, ...), dan teks "Menampilkan a–b dari N". Halaman aktif SHALL ditandai.
8.6. WHEN Page_Size diubah, THE tabel SHALL kembali ke halaman 1.
8.7. THE Created dan Update Date SHALL tampil dalam format `DD MMM YYYY HH:mm` zona waktu perangkat, Priority dengan nama dan ikon warna, dan Status dengan lencana warna (Done hijau, In Progress biru, lainnya abu-abu).
8.8. THE tabel SHALL dapat digeser horizontal karena kolomnya banyak, dengan kolom Jira Key dan Judul tetap terbaca, dan SHALL tidak membuat seluruh halaman bergeser horizontal.
8.9. IF permintaan gagal, THEN THE section SHALL menampilkan pesan galat dan tombol "Coba lagi". IF hasil kosong, THEN THE section SHALL menampilkan "Belum ada tiket defect".
8.10. THE tombol segarkan SHALL memuat ulang tabel dan grafik, dan tiket yang baru dibuat SHALL muncul setelah penyegaran otomatis (Requirement 6.7).

### Requirement 9: Pembaruan status dari Jira

**User Story:** Sebagai tester, saya ingin Status, Closed Date, Aging, dan Duration defect mengikuti Jira.

#### Acceptance Criteria

9.1. THE Status Defect_Draft SHALL diambil dari status tiket Jira dan SHALL tidak diubah manual.
9.2. WHEN data grafik dimuat, THE Defect_Draft yang punya key dan muncul di hasil SHALL diperbarui: Status = status Jira, Closed Date = tanggal `resolutiondate` bila ada, lalu Aging dan Duration dihitung ulang sesuai Requirement 5.3.
9.3. THE pembaruan SHALL tidak membuat request tambahan di luar pencarian grafik, dan tiket yang tidak ada di hasil SHALL tetap memakai data tersimpan terakhir.

### Requirement 10: Penyimpanan dan kompatibilitas

**User Story:** Sebagai pengguna lama, saya ingin data lama tetap aman.

#### Acceptance Criteria

10.1. THE Defect_Group SHALL disimpan di store lokal per akun sebagai bagian baru state yang opsional, dan STATE_VERSION SHALL tetap 2: state lama tanpa bagian ini SHALL dibaca sebagai daftar kosong tanpa migrasi destruktif.
10.2. THE penyimpanan SHALL tidak memuat PAT dan SHALL menyimpan jalur lokal gambar Screen Capture hanya sampai lampiran berhasil.
10.3. THE perubahan SHALL tidak mengubah `src/constants/theme.ts`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, dan `src/screens/LoginScreen.tsx`.
10.4. THE seluruh teks baru SHALL tersedia dalam Bahasa Indonesia dan Inggris lewat sistem i18n yang ada.
10.5. THE data `defects` dari build sebelum revisi ini SHALL tidak menyebabkan galat saat dibaca dan SHALL diabaikan.

### Requirement 11: Tombol back dan dialog

**User Story:** Sebagai tester, saya ingin back berperilaku konsisten di halaman ini.

#### Acceptance Criteria

11.1. THE Defect_Wizard SHALL berupa layar penuh yang terdaftar pada tumpukan overlay, sehingga back sistem Android menutupnya lebih dulu sebelum pindah tab.
11.2. WHEN back ditekan di langkah Kirim, THE Defect_Wizard SHALL kembali ke langkah Review. WHEN back ditekan di langkah Review atau Info, THE Defect_Wizard SHALL ditutup, dan Defect_Group yang sudah dibuat tetap tersimpan sebagai Draft.
11.3. WHILE pembuatan tiket sedang berjalan, THE back SHALL tidak menutup atau memindah langkah (Requirement 6.6).
11.4. THE dialog konfirmasi SHALL muncul bila user menutup langkah Info yang sudah terisi tetapi belum menjadi Defect_Group. Defect_Group yang sudah dibuat tersimpan sebagai Draft dan SHALL dapat ditutup tanpa konfirmasi.

### Requirement 12: Draft Defect_Group

**User Story:** Sebagai tester, saya ingin melanjutkan kelompok defect yang belum selesai dikirim.

#### Acceptance Criteria

12.1. THE Defect_Tracker_Screen SHALL menampilkan daftar Defect_Group berstatus Draft atau Sebagian terkirim dengan judul, key SIT_Task, jumlah defect, jumlah sudah dibuat, dan tanggal dibuat, terurut dari yang terbaru.
12.2. WHEN user mengetuk satu Defect_Group, THE Defect_Wizard SHALL terbuka pada langkah Review Defect_Group itu.
12.3. THE user SHALL dapat menghapus Defect_Group berstatus Draft (belum ada tiket dibuat) dengan konfirmasi. Defect_Group yang sudah punya tiket SHALL tidak dapat dihapus dari aplikasi.
12.4. THE Defect_Group berstatus Terkirim SHALL tidak tampil di daftar draft, dan tetap dipakai sebagai opsi filter (Requirement 13).
12.5. THE judul dan SIT_Task Defect_Group SHALL dapat diubah dari langkah Review selama belum ada tiket yang dibuat.

### Requirement 13: Filter di Defect Tracker

**User Story:** Sebagai tester, saya ingin melihat defect satu kelompok atau semua kelompok.

#### Acceptance Criteria

13.1. THE Defect_Tracker_Screen SHALL menampilkan dropdown filter dengan opsi "Semua" (bawaan) dan satu opsi per Defect_Group yang punya minimal satu tiket, berlabel judul defect dan key SIT_Task, terurut dari yang terbaru.
13.2. WHEN satu Defect_Group dipilih, THE grafik dan tabel SHALL memakai JQL `parent = <key SIT_Task Defect_Group itu> ORDER BY created DESC`. WHEN "Semua" dipilih, THE JQL SHALL memakai `parent in (<key SIT_Task semua Defect_Group yang punya tiket, tanpa duplikat>)`.
13.3. IF belum ada Defect_Group yang punya tiket, THEN THE grafik dan tabel SHALL menampilkan pesan Requirement 2.2 dan SHALL NOT memanggil Jira.
13.4. WHEN filter berubah, THE tabel SHALL kembali ke halaman 1 dan grafik serta tabel SHALL dimuat ulang.
13.5. WHILE filter "Semua" aktif, THE tabel SHALL menampilkan kolom kecil "Project" berisi Kode_Project_Jira tiap tiket.
13.6. THE pilihan filter SHALL kembali ke "Semua" saat halaman dibuka ulang atau bila Defect_Group yang dipilih tidak lagi ada.

### Requirement 14: Halaman lain tidak berubah

**User Story:** Sebagai tester, saya ingin fitur Defect Tracker tidak mengubah alur di halaman lain.

#### Acceptance Criteria

14.1. THE Detail project SHALL tidak memiliki field "Link Jira Task SIT". Komponen `SitTaskField` dan pemasangannya di `ProjectDetailScreen` SHALL dihapus.
14.2. THE tipe `Project` SHALL tidak memiliki `sitTaskKey` dan `sitTaskTitle`, dan aksi store `setProjectSit` SHALL dihapus.
14.3. THE Dashboard, Workspace, alur scenario, dan Profil SHALL berperilaku sama seperti sebelum fase ini.

### Requirement 15: Build APK rilis bertanda tangan untuk Firebase App Distribution

**User Story:** Sebagai pengelola, saya ingin membangun APK rilis yang ditandatangani kunci sendiri agar dapat diunggah manual ke Firebase App Distribution dan dipasang tester.

#### Acceptance Criteria

15.1. THE build rilis SHALL ditandatangani dengan keystore rilis milik tim, bukan kunci debug bawaan Expo. Lokasi keystore, alias, dan password SHALL dibaca dari `~/.gradle/gradle.properties` (`QAV_UPLOAD_STORE_FILE`, `QAV_UPLOAD_KEY_ALIAS`, `QAV_UPLOAD_STORE_PASSWORD`, `QAV_UPLOAD_KEY_PASSWORD`) dan SHALL NOT berada di repo.
15.2. THE konfigurasi penandatanganan SHALL dipasang oleh config plugin Expo (`plugins/withReleaseSigning.js`, terdaftar di `app.json`) sehingga tetap ada setelah `expo prebuild --clean`. THE plugin SHALL menambah `signingConfigs.release` dan mengarahkan `buildTypes.release` ke sana, tanpa mengubah `buildTypes.debug`.
15.3. IF salah satu properti penandatanganan tidak ada, THEN THE build rilis SHALL gagal dengan pesan yang menyebut properti yang kurang, dan SHALL NOT diam-diam memakai kunci debug.
15.4. THE `app.json` SHALL memiliki `android.versionCode` bilangan bulat mulai 1, dan SHALL dinaikkan setiap rilis yang diunggah.
15.5. THE skrip `scripts/build-apk.ps1` SHALL memeriksa keempat properti sebelum prebuild, gagal lebih awal dengan pesan jelas, dan menghasilkan `dist\QAvolution.apk` dari `assembleRelease`. Setelah build, skrip SHALL memverifikasi tanda tangan APK dengan `apksigner verify --print-certs` dan melaporkan bahwa sertifikat bukan "Android Debug".
15.6. THE keystore, password, `google-services.json`, dan `dist/` SHALL tidak masuk ke git (`.gitignore`).
15.7. THE dokumen `docs/release-apk.md` SHALL menjelaskan: membuat keystore sekali dengan `keytool`, mengisi `gradle.properties`, menjalankan skrip, menaikkan `versionCode`, mengunggah manual ke Firebase App Distribution dan mengundang tester, serta peringatan bahwa kehilangan keystore memaksa tester uninstall.
15.8. THE `google-services.json` SHALL tidak diperlukan oleh build ini dan SHALL tidak dipasang di aplikasi.

### Requirement 16: Back dari menu utama selalu ke Dashboard

**User Story:** Sebagai tester, saya ingin back di menu utama selalu membawa saya ke Dashboard, sedangkan back di dalam sub menu kembali ke halaman sebelumnya.

#### Acceptance Criteria

16.1. WHEN tester menekan tombol back AppBar atau tombol back sistem Android pada tab Workspace, Defect Tracker, atau Profil, THE QAvolution_App SHALL menampilkan tab Dashboard, apa pun tab yang dikunjungi sebelumnya. Ketentuan ini menggantikan Requirement 115.1, 115.2, 115.4, dan 115.5 spec phase9-workspace-defect-tracker (riwayat tab).
16.2. THE tab Dashboard SHALL tetap tanpa tombol back AppBar, dan back sistem Android di Dashboard SHALL membuka dialog logout seperti sebelumnya.
16.3. WHEN tester berada di sub menu (Detail project, alur scenario, form atau dialog yang terbuka), THE back SHALL kembali ke halaman sebelumnya di dalam menu itu dengan urutan: tutup overlay teratas, tutup Detail project ke daftar Workspace, lalu baru ke Dashboard bila sudah di halaman utama tab. Requirement 115.6, 115.7, dan 116 phase9 tetap berlaku.
16.4. THE alur scenario yang ditutup SHALL kembali ke tab asal alur (tab Workspace bila dibuka dari Workspace, selain itu tab yang aktif saat alur dibuka), bukan ke riwayat tab.
16.5. THE modul riwayat tab (`navigation/tabHistory.ts`) SHALL dihapus bila tidak lagi dipakai, termasuk aksi `goPreviousTab` dan tes yang hanya melayaninya.

### Requirement 17: Buat Tiket Temuan (satu tiket per form)

**User Story:** Sebagai tester, saya ingin membuat satu tiket defect di Jira sebagai sub-task dari Task SIT lewat satu form, dan mengulanginya untuk banyak defect di Task SIT yang sama.

Revisi ini menggantikan alur Defect_Wizard (Requirement 3 sampai 6, 11, dan 12) untuk saat ini. Impor CSV dan link spreadsheet ditunda ke fase berikutnya dan SHALL tidak tampil di halaman. Kode pendukungnya boleh tetap ada tetapi tidak dipasang di layar.

#### Acceptance Criteria

17.1. THE tombol pembuatan di Defect_Tracker_Screen SHALL berjudul "Buat Tiket Temuan" (Bahasa Indonesia) dan "Create Defect Ticket" (Inggris), menggantikan "Buat defect". Tombol ini SHALL membuka form pembuatan satu tiket.
17.2. THE form SHALL memuat field berikut dari atas ke bawah: Link Jira Task SIT (wajib), Judul Defect sebagai Summary (wajib, maksimal 255 karakter), Priority, Squad BRImo, Assignee, Attachment (gambar, opsional), dan Description (wajib).
17.3. THE field Link Jira Task SIT SHALL menerima link `https://jira.bri.co.id/browse/KEY`, tautan dengan `?selectedIssue=KEY`, atau key saja. WHEN field kehilangan fokus atau user menekan "Cek", THE QAvolution_App SHALL memvalidasi key lewat `getIssue` dan menampilkan key dan judul Task SIT. IF issue tidak ditemukan, bertipe sub-task, atau PAT tidak valid, THEN THE form SHALL menampilkan pesan galat dan tombol "Buat Tiket" SHALL tetap nonaktif.
17.4. WHEN pembuatan tiket berhasil, THE field Link Jira Task SIT SHALL tetap terisi saat user memilih "Buat tiket lagi", sehingga banyak defect dalam satu Task SIT dapat dibuat berturut-turut. Field lain SHALL dikosongkan, dan Priority serta Squad SHALL kembali ke bawaan.
17.5. THE field Priority SHALL berupa pilihan satu dari: Highest, Critical, Medium, Low, dengan bawaan "Medium". Setiap pilihan SHALL dipetakan ke nama Priority di Jira lewat Defect_Jira_Config (`priorityOptions`).
17.6. THE field Squad BRImo SHALL berupa pilihan satu dari: Ace, Dawn, Crepes, Loki, Evos, dengan bawaan "Dawn". Nilainya SHALL dikirim ke field Jira Squad yang ID-nya berasal dari Defect_Jira_Config (`squadFieldId`) dalam bentuk `{ "value": "<nama squad>" }`.
17.7. THE field Assignee SHALL menerima PN. WHILE user mengetik (setelah jeda 400 ms dan minimal 3 karakter), THE QAvolution_App SHALL mencari pengguna Jira dengan PN itu (`GET /rest/api/2/user/search`) dan menampilkan hasil sebagai nama lengkap beserta PN-nya. WHEN user memilih hasil, THE form SHALL menampilkan nama lengkap sebagai nilai terpilih dengan PN kecil di bawahnya dan SHALL mengirim PN itu sebagai `assignee.name`. IF tidak ada hasil, THEN THE form SHALL menampilkan "PN tidak ditemukan di Jira". IF pencarian gagal, THEN THE form SHALL menampilkan pesan galat dan tombol "Coba lagi".
17.8. THE field Assignee SHALL opsional. IF kosong, THEN THE tiket SHALL dibuat tanpa assignee.
17.9. THE field Attachment SHALL menerima satu atau lebih gambar dari galeri atau kamera lewat pemilih gambar yang sudah ada, dengan pratinjau kecil dan tombol hapus per gambar, maksimal 5 gambar. Berkas selain gambar SHALL ditolak.
17.10. THE tombol "Buat Tiket" SHALL nonaktif sampai Task SIT valid, Summary dan Description terisi, dan konfigurasi Jira lengkap (Requirement 17.14). WHEN ditekan, THE QAvolution_App SHALL membuat satu issue bertipe `issueTypeName` ("Defect Task") dengan `parent` = key Task SIT, project Jira dari key itu, Summary, Description, Priority hasil pemetaan, field Squad, dan assignee bila ada.
17.11. WHEN issue berhasil dibuat, THE QAvolution_App SHALL melampirkan semua gambar satu per satu ke issue itu. IF satu lampiran gagal, THEN THE tiket SHALL tetap dianggap berhasil dan pesan SHALL menyebut jumlah lampiran yang gagal.
17.12. WHEN tiket berhasil dibuat, THE form SHALL menampilkan key tiket sebagai tautan ke `https://jira.bri.co.id/browse/<KEY>`, dengan pilihan "Buat tiket lagi" dan "Selesai". THE QAvolution_App SHALL menyimpan key itu di Defect_Group milik Task SIT tersebut (membuat Defect_Group baru bertitel judul Task SIT bila belum ada), agar filter, grafik, dan tabel dapat mencakup tiket ini.
17.13. IF pembuatan gagal, THEN THE form SHALL menampilkan pesan galat yang menyebut penyebab (PAT tidak valid, field wajib kurang, PN tidak ditemukan, parent atau tipe bukan sub-task, jaringan) dan SHALL mempertahankan isi form agar dapat dicoba lagi. THE QAvolution_App SHALL NOT menyimpan key palsu.
17.14. THE nama Priority Jira dan ID field Squad BRImo SHALL ditemukan otomatis dari Jira, sehingga user tidak perlu mengubah kode. WHEN form dibuka dan PAT tersimpan, THE QAvolution_App SHALL memuat daftar field (`GET /rest/api/2/field`) dan daftar Priority (`GET /rest/api/2/priority`) sekali per sesi form, lalu menentukan: (a) ID field Squad = field pertama yang namanya (tanpa peka huruf besar, spasi dirapikan) sama dengan "Squad BRImo", atau bila tidak ada yang sama persis, field yang namanya memuat "squad"; (b) nama Priority Jira untuk tiap label form = Priority yang namanya sama dengan label, atau bila tidak ada, satu-satunya Priority yang namanya diawali label, atau bila tidak ada, label itu sendiri. Nilai eksplisit di Defect_Jira_Config (`squadFieldId`, `jiraName` pada `priorityOptions`) SHALL diutamakan bila terisi, dan bawaannya kosong.
17.14a. WHILE penemuan sedang berjalan, THE form SHALL menampilkan keadaan memuat dan tombol "Buat Tiket" SHALL nonaktif. IF field Squad BRImo tidak ditemukan atau permintaan gagal, THEN THE form SHALL menampilkan pesan yang menyebut penyebab (field tidak ditemukan di Jira, PAT tidak valid, atau jaringan) dengan tombol "Coba lagi", dan SHALL NOT menyuruh user mengubah berkas kode.
17.14b. THE tombol "Buat Tiket" SHALL aktif tepat bila Task SIT terverifikasi, Summary dan Description terisi, penemuan field Squad berhasil, dan tidak sedang sibuk. Menurut Requirement 17.10, WHEN Priority yang dikirim ditolak Jira, THE pesan galat SHALL menyebut bahwa Priority tidak valid.
17.19. THE modal Buat Tiket Temuan SHALL menutupi seluruh layar termasuk area status bar tanpa menyisakan ruang kosong di atas header: Modal SHALL memakai `statusBarTranslucent` dan `navigationBarTranslucent` dan header SHALL menghitung safe area sendiri, sama seperti layar lain.
17.15. WHILE pembuatan sedang berjalan, THE form SHALL mengunci semua field dan tombol tutup, dan back sistem SHALL tidak menutup form.
17.16. THE form SHALL berupa modal layar penuh yang terdaftar pada tumpukan overlay sehingga back sistem Android menutupnya lebih dulu. WHEN form berisi data yang belum dibuat menjadi tiket, THE penutupan SHALL meminta konfirmasi.
17.17. THE seluruh teks form SHALL tersedia dalam Bahasa Indonesia dan Inggris, dan THE Defect_Tracker_Screen SHALL tetap menampilkan filter, grafik, dan tabel tiket (Requirement 7, 8, 9, 13) dengan cakupan Task SIT dari Defect_Group tiket yang dibuat.
17.18. THE PAT Jira belum tersimpan SHALL menonaktifkan tombol "Buat Tiket Temuan" dan menampilkan pesan agar user menyimpan PAT di Profil (Requirement 1.4).

### Requirement 18: Filter menggantikan Defect Group

**User Story:** Sebagai tester, saya ingin satu filter sederhana di atas grafik dan tabel, tanpa istilah "Defect Group".

#### Acceptance Criteria

18.1. THE Defect_Tracker_Screen SHALL tidak menampilkan istilah "Defect Group" di antarmuka. Label bagian tersebut SHALL berbunyi "Filter" (Indonesia dan Inggris), dengan opsi "Semua" dan satu opsi per Task SIT yang punya tiket, berlabel judul Task SIT dan key-nya.
18.2. THE dropdown filter SHALL memakai lebar penuh dan menampilkan daftar opsinya tanpa menimpa tombol Segarkan, yang SHALL berada pada baris tersendiri atau di samping judul bagian.
18.3. THE perilaku cakupan SHALL tetap sama dengan Requirement 13: pilihan "Semua" memuat semua Task SIT yang punya tiket, satu opsi memuat satu Task SIT.
18.4. THE kunci i18n dan teks yang menyebut "Defect Group" SHALL diganti atau dihapus, dan tes yang memeriksa teks lama SHALL diperbarui.

### Requirement 19: Tabel tiket dengan dropdown baris per halaman dan menu aksi

**User Story:** Sebagai tester, saya ingin memilih jumlah baris lewat dropdown dan melihat, memperbarui, atau menghapus tiket dari tabel.

#### Acceptance Criteria

19.1. THE pemilih jumlah baris per halaman di tabel "Jira Defect Tickets" SHALL berupa dropdown dengan opsi 10, 20, 50, dan 100 (bawaan 10), menggantikan tombol segmen. Mengubah pilihan SHALL kembali ke halaman 1 (Requirement 8.6). Navigasi halaman dan teks "Menampilkan a–b dari N" tetap ada.
19.2. THE setiap baris tabel SHALL memiliki tombol titik tiga (⋮) di ujung kanan baris. THE kolom tombol ini SHALL tetap terlihat di tepi kanan tabel tanpa harus menggeser tabel secara horizontal, dan tinggi barisnya SHALL tetap sama dengan baris data. IF kolom tetap itu tidak dapat dibuat sejajar, THEN THE kolom aksi SHALL menjadi kolom terakhir tabel.
19.3. WHEN tombol ⋮ ditekan, THE QAvolution_App SHALL menampilkan menu dengan tiga pilihan: "Lihat", "Update", dan "Hapus", dengan menu tertutup oleh ketukan di luar menu atau back sistem.
19.4. WHEN "Lihat" dipilih, THE QAvolution_App SHALL membuka layar detail tiket (modal layar penuh, hanya-baca) yang memuat key (tautan ke Jira), judul, status, Priority, Squad BRImo, Demand Metodologi Pengembangan, Working Months, Assignee (nama lengkap), Reporter, Created, Updated, Description, dan daftar nama lampiran, diambil dari Jira. WHILE data dimuat, THE layar SHALL menampilkan keadaan memuat, dan IF gagal, THEN THE layar SHALL menampilkan pesan galat dengan "Coba lagi". THE layar SHALL memiliki tombol "Buka di Jira".
19.5. WHEN "Update" dipilih, THE QAvolution_App SHALL membuka form edit dengan field Judul (Summary), Priority, Squad BRImo, Demand Metodologi Pengembangan, Working Months, Assignee, dan Description yang sudah terisi dari Jira. THE tombol "Simpan" SHALL aktif hanya bila ada perubahan dan field wajib terisi, dan WHEN ditekan THE QAvolution_App SHALL memperbarui tiket lewat `PUT /rest/api/2/issue/{key}` dengan hanya field yang berubah. Lampiran dan Task SIT SHALL tidak diubah lewat form edit.
19.6. WHEN pembaruan berhasil, THE form SHALL menutup, tabel dan grafik SHALL dimuat ulang, dan pesan "Tiket diperbarui" SHALL tampil. IF gagal, THEN THE form SHALL tetap terbuka dengan pesan galat yang menyebut penyebab (PAT tidak valid, tidak punya izin edit, field ditolak Jira, jaringan).
19.7. WHEN "Hapus" dipilih, THE QAvolution_App SHALL menampilkan dialog konfirmasi yang menyebut key dan judul tiket serta menyatakan bahwa penghapusan di Jira tidak dapat dibatalkan. WHEN dikonfirmasi, THE QAvolution_App SHALL menghapus tiket lewat `DELETE /rest/api/2/issue/{key}`, memuat ulang tabel dan grafik, dan menghapus catatan lokal tiket itu dari penyimpanan. IF Jira menolak (mis. 403), THEN THE QAvolution_App SHALL menampilkan pesan "Anda tidak punya izin menghapus tiket ini" atau penyebab lain, dan tabel SHALL tidak berubah.
19.8. WHILE pembaruan atau penghapusan sedang berjalan, THE tombol terkait SHALL nonaktif dan back sistem SHALL tidak menutup layar yang sedang bekerja.
19.9. THE semua aksi tiket SHALL nonaktif bila PAT Jira belum tersimpan.

### Requirement 20: Lampiran gambar berhasil diunggah

**User Story:** Sebagai tester, saya ingin gambar yang saya lampirkan benar-benar terunggah ke tiket, dan bila gagal saya tahu sebabnya.

#### Acceptance Criteria

20.1. THE pengunggahan lampiran SHALL memakai pengunggah berkas native (`expo-file-system` `uploadAsync` dengan tipe multipart, field `file`, header `Authorization` dan `X-Atlassian-Token: no-check`) sebagai jalur utama di perangkat, dan jalur `FormData` yang ada SHALL menjadi cadangan bila pengunggah native tidak tersedia (mis. pada tes).
20.2. THE penghitungan lampiran gagal SHALL disertai penyebab: kode status HTTP dan pesan ringkas (mis. "HTTP 403: tidak punya izin melampirkan", "HTTP 413: berkas terlalu besar", "tidak dapat terhubung"). THE penyebab SHALL ditampilkan di bawah peringatan lampiran gagal pada hasil pembuatan tiket, tanpa memuat PAT.
20.3. THE berkas SHALL dikirim dengan nama berkas dan MIME yang sesuai ekstensi, dan `uri` sumber SHALL tetap terbaca (file:// maupun content://).
20.4. IF satu lampiran gagal, THEN THE lampiran lain SHALL tetap dicoba, dan hasil pembuatan SHALL menyebut jumlah yang berhasil dan gagal.
20.5. WHEN tiket sudah dibuat tetapi lampiran gagal, THE hasil SHALL menyediakan tombol "Coba unggah lagi" yang hanya mengirim ulang lampiran yang gagal ke tiket yang sama tanpa membuat tiket baru.

### Requirement 21: Field Demand Metodologi Pengembangan dan Working Months

**User Story:** Sebagai tester, saya ingin memilih Demand Metodologi Pengembangan dan Working Months saat membuat atau memperbarui tiket.

#### Acceptance Criteria

21.1. THE form pembuatan dan form edit SHALL memuat field "Demand Metodologi Pengembangan" berupa dropdown dengan opsi: None, Agile, Waterfall, Main Waterfall + Agile, Surrounding Agile (bawaan None), dan field "Working Months" berupa dropdown dengan opsi 1-Jan, 2-Feb, 3-Mar, 4-Apr, 5-May, 6-Jun, 7-Jul, 8-Aug, 9-Sep, 10-Oct, 11-Nov, 12-Dec (bawaan bulan berjalan menurut tanggal perangkat). Kedua field ditempatkan setelah Squad BRImo.
21.2. THE ID field Jira untuk keduanya SHALL ditemukan otomatis lewat nama field pada daftar field Jira (Requirement 17.14): "Demand Metodologi Pengembangan" dan "Working Months", tanpa peka huruf besar dan dengan spasi dirapikan. Nilai eksplisit di Defect_Jira_Config (`DEFECT_DEMAND_FIELD_ID`, `DEFECT_WORKING_MONTHS_FIELD_ID`) SHALL diutamakan bila terisi, dan untuk Working Months, ID `customfield_11904` dari Phase 9 SHALL menjadi cadangan bila pencarian nama tidak menemukan apa pun.
21.3. THE nilai SHALL dikirim sebagai `{ "value": "<opsi>" }`. WHEN opsi Demand "None" dipilih, THE field SHALL tidak dikirim ke Jira (dianggap kosong).
21.4. IF field Working Months atau Demand Metodologi Pengembangan tidak ditemukan di Jira, THEN THE field itu SHALL tidak dikirim dan form SHALL tetap dapat dipakai, dengan catatan kecil "Field tidak ditemukan di Jira" di bawah dropdown yang bersangkutan. Hanya field Squad BRImo yang tetap wajib ditemukan (Requirement 17.14a).
21.5. THE layar Lihat dan form edit SHALL membaca nilai kedua field dari Jira dan menampilkannya.

### Requirement 22: Istilah "Jira Task Link"

**User Story:** Sebagai tester, saya ingin istilah yang umum, karena tiket defect tidak hanya dibuat di Task SIT tetapi juga di Task UAT, deploy, regresi, dan lainnya.

#### Acceptance Criteria

22.1. THE judul field tautan pada form pembuatan tiket SHALL berbunyi "Jira Task Link" (Inggris) dan "Link Jira Task" (Indonesia), menggantikan "Jira SIT Task link". Placeholder, tombol "Cek", status valid, dan pesan galat pada field itu SHALL memakai istilah "Jira Task", bukan "SIT".
22.2. THE istilah "SIT" SHALL tidak muncul di teks antarmuka Defect Tracker (form, hasil, filter, tabel, layar Lihat dan Update). Istilah internal di kode dan spec boleh tetap.
22.3. THE field SHALL menerima key atau tautan issue Jira bertipe apa pun selain sub-task (Task SIT, UAT, deploy, regresi, dan sejenisnya), sesuai Requirement 17.3.

### Requirement 23: Notifikasi push hijau saat tiket berhasil dibuat

**User Story:** Sebagai tester, saya ingin tahu tiket berhasil dibuat lewat notifikasi singkat, bukan kotak pesan di halaman.

#### Acceptance Criteria

23.1. WHEN tiket berhasil dibuat, THE QAvolution_App SHALL menampilkan notifikasi push berwarna hijau (nada sukses) yang memuat key tiket ("Tiket BRIMO25-XXXX berhasil dibuat" / "Ticket BRIMO25-XXXX was created") di atas layar, hilang otomatis dalam beberapa detik, dan dapat ditutup.
23.2. THE notifikasi SHALL tampil di dalam jendela modal pembuatan tiket (bukan di belakangnya), karena modal berjalan di jendela terpisah.
23.3. THE kotak pesan hijau "Ticket ... was created" dan tautan key di halaman hasil SHALL dihapus. Peringatan lampiran gagal (kuning) dan "Coba unggah lagi" SHALL tetap ada.
23.4. THE notifikasi hijau yang sama (dengan teks masing-masing) SHALL dipakai untuk "Tiket diperbarui" dan "Tiket dihapus" di dalam modal, dan snackbar layar yang sudah ada tetap dipakai di halaman Defect Tracker.

### Requirement 24: Halaman daftar tiket yang berhasil dibuat

**User Story:** Sebagai tester, saya ingin setelah membuat tiket, melihat daftar tiket yang sudah saya buat di Jira Task yang sama dan mengelolanya.

#### Acceptance Criteria

24.1. THE halaman hasil setelah tiket berhasil dibuat SHALL memakai judul AppBar berupa judul issue Jira Task yang diverifikasi di form (bukan "Create Defect Ticket"). IF judul tidak tersedia, THEN THE judul SHALL berupa key Jira Task.
24.2. THE halaman hasil SHALL menampilkan, dari atas ke bawah: (a) informasi "Jira Task Link: <tautan Jira>" sebagai teks informasi, (b) tombol "View Jira Task" tepat di bawahnya yang membuka Jira Task di browser, (c) daftar tiket defect yang berhasil dibuat di Jira Task ini, lalu (d) tombol "Create another ticket" dan "Done".
24.3. THE daftar SHALL berupa tabel dengan kolom, paging, dan perilaku yang sama dengan tabel "Jira Defect Tickets" di halaman Defect Tracker (komponen yang sama), berisi tiket yang dibuat selama sesi form ini untuk Jira Task yang sama (diambil dari Jira lewat `key in (...)`), dan memuat tiket baru tanpa menutup halaman. Kolom Project SHALL tidak ditampilkan.
24.4. THE setiap baris daftar SHALL memiliki tombol ⋮ dengan menu Lihat, Update, dan Hapus, dengan perilaku yang sama seperti di halaman Defect Tracker (Requirement 19.3 sampai 19.8). Setelah Update atau Hapus, daftar SHALL dimuat ulang. Tiket yang dihapus SHALL hilang dari daftar.
24.5. THE logika aksi (Lihat, Update, Hapus beserta modal dan dialognya) SHALL berupa satu komponen bersama yang dipakai di halaman Defect Tracker dan halaman hasil, tanpa duplikasi.
24.6. WHEN "Create another ticket" ditekan, THE form SHALL terbuka dengan field Jira Task Link sudah terisi dan terverifikasi (key dan judul Jira Task sama seperti yang dipakai sebelumnya), field lain dikosongkan, dan Priority, Squad, Demand, dan Working Months kembali ke bawaan. Daftar tiket yang sudah dibuat SHALL tetap tersimpan selama user tetap memakai Jira Task yang sama, dan tampil lagi di halaman hasil berikutnya. IF user mengganti Jira Task Link di form dengan Jira Task lain, THEN daftar sesi SHALL dimulai ulang.
24.7. WHEN "Done" ditekan, THE modal SHALL menutup dan daftar sesi dibuang. Saat tombol "Create Defect Ticket" ditekan lagi, form SHALL kosong sehingga user dapat mengisi Jira Task lain.
24.8. THE back sistem Android pada halaman hasil SHALL bertindak seperti "Done" dan tidak boleh menutup modal selagi aksi Update atau Hapus berjalan.

### Requirement 25: Key dan judul tiket hanya informasi

**User Story:** Sebagai tester, saya ingin tidak salah ketuk tautan, dan membuka Jira lewat tombol yang jelas.

#### Acceptance Criteria

25.1. THE Jira Key dan Judul tiket di tabel Defect Tracker dan di daftar halaman hasil SHALL berupa teks biasa (tanpa garis bawah, tanpa warna tautan, tanpa aksi ketuk).
25.2. THE membuka tiket di Jira SHALL hanya lewat layar Detail Ticket (menu ⋮ lalu Lihat), yang memiliki tombol "View Jira Ticket" (Inggris) dan "Lihat Tiket di Jira" (Indonesia). THE key tiket di layar Detail SHALL berupa teks biasa.
25.3. THE tombol "View Jira Task" di halaman hasil membuka Jira Task, dan SHALL menjadi satu-satunya tautan di halaman hasil selain menu aksi.
25.4. THE kunci i18n dan tes yang menyebut tautan pada key dan judul tabel SHALL diperbarui.

### Requirement 26: Filter Defect Tracker dengan tombol Terapkan

**User Story:** Sebagai tester, saya ingin memfilter tiket berdasarkan Jira Task, rentang tanggal, priority, dan status, lalu menerapkannya dengan satu tombol.

#### Acceptance Criteria

26.1. THE bagian Filter di Defect_Tracker_Screen SHALL memuat: pilihan Jira Task ("Semua" atau satu Jira Task yang punya tiket, Requirement 13), rentang tanggal Created (Dari dan Sampai, memakai pemilih tanggal yang ada, boleh dikosongkan), Priority (Semua atau satu Priority dari Jira), dan Status (Semua atau satu Status dari Jira).
26.2. THE perubahan pada kontrol filter SHALL tidak memuat ulang tabel dan grafik sebelum tombol "Terapkan" ditekan. WHEN "Terapkan" ditekan, THE tabel dan grafik SHALL dimuat ulang dengan filter yang diterapkan, dan tabel kembali ke halaman 1.
26.3. THE tombol "Reset" SHALL mengembalikan semua kontrol ke "Semua" dan tanggal kosong, lalu menerapkannya.
26.4. THE filter diterapkan lewat JQL: `created >= "YYYY-MM-DD"` dan `created <= "YYYY-MM-DD 23:59"` untuk rentang tanggal, `priority = "<nama>"`, dan `status = "<nama>"`, digabung dengan `AND` ke cakupan Jira Task (Requirement 13) dan `listJql` bila terisi. Nilai di dalam JQL SHALL di-escape sehingga tanda kutip dan backslash tidak merusak kueri.
26.5. IF tanggal Dari lebih besar dari tanggal Sampai, THEN THE tombol "Terapkan" SHALL nonaktif dengan pesan "Tanggal Dari tidak boleh setelah tanggal Sampai".
26.6. THE ringkasan filter yang sedang diterapkan SHALL tampil sebagai teks singkat di atas grafik (mis. "Filter: Semua · 01 Des – 15 Des · High · Open"), dan hasil kosong SHALL menampilkan "Tidak ada tiket yang cocok dengan filter".
26.7. THE daftar Priority dan Status SHALL diambil dari Jira (`GET /rest/api/2/priority` dan `GET /rest/api/2/status`) sekali per pembukaan halaman, dengan cadangan berupa label bawaan Priority bila gagal, dan filter tetap dapat dipakai tanpanya (opsi hanya "Semua").
26.8. THE aksi Update dan Hapus yang berhasil SHALL memuat ulang tabel dan grafik dengan filter yang sedang diterapkan.

### Requirement 27: Field Demand Metodologi Pengembangan ditemukan dengan andal

**User Story:** Sebagai tester, saya ingin field "Demand Metodologi Pengembangan" ditemukan dan terkirim ke Jira, bukan ditandai "Field not found" padahal field-nya ada.

#### Acceptance Criteria

27.1. THE penemuan field SHALL mencocokkan nama dengan normalisasi (huruf kecil, hanya huruf dan angka, spasi dan tanda baca diabaikan) terhadap daftar nama kandidat: "Demand Metodologi Pengembangan", "Development Methodology Demand", "Demand Methodology", dan "Metodologi Pengembangan", dan terhadap `clauseNames` field Jira selain `name`.
27.2. IF tidak ada kecocokan penuh, THEN THE penemuan SHALL memilih field yang namanya memuat kata "demand" bersama "metodologi" atau "methodology", dan bila tepat satu field memenuhi syarat itu field itu dipakai. IF lebih dari satu memenuhi, THEN THE penemuan SHALL tidak menebak dan menandai field tidak ditemukan.
27.3. WHEN field tetap tidak ditemukan, THE catatan di bawah dropdown SHALL menyebut sampai tiga nama field Jira terdekat (memuat "demand", "metodologi", atau "methodology") untuk membantu diagnosis, tanpa data rahasia.
27.4. THE nilai eksplisit `DEFECT_DEMAND_FIELD_ID` SHALL tetap diutamakan, dan mengisinya SHALL menyelesaikan masalah bila nama field di Jira tidak cocok sama sekali.
27.5. THE `listFields` SHALL mengembalikan `clauseNames` bila tersedia, dengan perubahan yang tidak merusak pemakai yang sudah ada.

### Requirement 28: Assignee wajib

**User Story:** Sebagai tester, saya ingin setiap tiket punya assignee agar tidak ada tiket tanpa penanggung jawab.

#### Acceptance Criteria

28.1. THE field Assignee pada form pembuatan dan form Update SHALL berlabel "Assignee (PN)" tanpa kata "opsional" dan SHALL wajib diisi dengan pengguna Jira yang dipilih dari hasil pencarian PN. Requirement 17.8 digantikan.
28.2. THE tombol "Buat Tiket" dan "Simpan" SHALL nonaktif sampai Assignee terpilih (nama lengkap dan PN dari hasil pencarian), dan form SHALL menampilkan keterangan "Assignee wajib diisi" bila kosong setelah field disentuh atau saat tombol nonaktif disebabkan olehnya.
28.3. THE tombol hapus pada Assignee terpilih SHALL tetap ada untuk memilih ulang, tetapi setelah dihapus form kembali tidak valid.
28.4. THE `buildTicketRequest` SHALL selalu menyertakan `assignee`, dan `buildUpdateFields` SHALL tidak pernah menghasilkan penghapusan assignee (`null`).

### Requirement 29: Lampiran terlihat di Detail Ticket

**User Story:** Sebagai tester, saya ingin melihat gambar lampiran tiket langsung di aplikasi.

#### Acceptance Criteria

29.1. THE layar Detail Ticket SHALL menampilkan setiap lampiran bergambar sebagai pratinjau kecil (thumbnail) beserta nama berkas, dan lampiran non-gambar sebagai baris nama berkas dengan ikon.
29.2. THE pratinjau SHALL diambil dari Jira dengan header `Authorization` (PAT) lewat pengunduhan ke cache perangkat (bukan URL publik), dengan keadaan memuat per gambar dan ikon galat dengan "Coba lagi" bila gagal. PAT SHALL tidak disimpan di state yang tampil atau di log.
29.3. WHEN pratinjau diketuk, THE QAvolution_App SHALL membuka penampil layar penuh (modal edge-to-edge) untuk gambar itu dengan tombol tutup dan back sistem, serta nama berkas.
29.4. THE `getIssueDetail` SHALL mengembalikan untuk setiap lampiran: id, nama berkas, `mimeType`, `content` (URL unduhan), dan ukuran bila tersedia.
29.5. THE cache pengunduhan SHALL dibersihkan saat layar Detail ditutup, dan penampil SHALL tidak memuat lebih dari satu gambar penuh sekaligus.

### Requirement 30: Jira Task Link dengan desain seperti Confluence SC Page

**User Story:** Sebagai tester, saya ingin tautan Jira Task tampil seperti field Confluence SC Page, dengan ikon salin.

#### Acceptance Criteria

30.1. THE halaman hasil SHALL menampilkan field "Jira Task Link" memakai desain yang sama dengan field "Target Confluence link" di layar Continue testing: label di atas, kotak input hanya-baca berisi tautan Jira Task, dan ikon salin berukuran sentuh 44×44 di sisi kanan kotak.
30.2. WHEN ikon salin diketuk, THE QAvolution_App SHALL menyalin tautan lengkap ke clipboard dan menampilkan notifikasi hijau "Link disalin" di dalam modal. IF menyalin gagal, THEN THE notifikasi SHALL berupa pesan galat.
30.3. THE tombol "View Jira Task" SHALL tetap ada di bawah field itu.
30.4. THE tombol ikon salin SHALL berupa komponen bersama yang juga dipakai layar Continue testing, tanpa mengubah tampilan atau perilaku layar itu.

### Requirement 31: Konfirmasi saat meninggalkan halaman hasil

**User Story:** Sebagai tester, saya ingin ditanya sebelum keluar dari halaman hasil agar tidak tertutup tanpa sengaja.

#### Acceptance Criteria

31.1. WHEN tombol back AppBar, tombol back sistem, atau gestur geser mundur (swipe back) ditekan di halaman hasil tanpa menekan "Done", THE QAvolution_App SHALL menampilkan dialog "Sudah selesai membuat tiket?" dengan penjelasan bahwa halaman ditutup dan user kembali ke Defect Tracker, dengan tombol "Ya, selesai" dan "Lanjut buat tiket".
31.2. WHEN "Ya, selesai" dipilih, THE modal SHALL menutup seperti "Done" (kembali ke Defect Tracker, daftar sesi dibuang, Requirement 24.7). WHEN "Lanjut buat tiket" dipilih atau dialog ditutup, THE halaman hasil SHALL tetap terbuka.
31.3. THE tombol "Done" SHALL menutup tanpa dialog.
31.4. WHILE Update, Hapus, atau pengunggahan ulang lampiran sedang berjalan, THE back SHALL tidak menutup halaman dan tidak menampilkan dialog.
31.5. THE gestur geser mundur SHALL dicegat sehingga tidak menutup modal tanpa dialog (modal `onRequestClose` dan penangan back yang sama).

### Requirement 32: Filter ringkas lewat tombol "Add Filter"

**User Story:** Sebagai tester, saya ingin filter tidak memenuhi halaman sehingga grafik dan tabel tetap terlihat.

#### Acceptance Criteria

32.1. THE panel filter yang selalu terbuka di Defect_Tracker_Screen SHALL dihapus. Penggantinya adalah satu tombol "Add Filter" (Indonesia: "Tambah Filter") yang membuka form filter di dalam sheet modal (menutupi sebagian layar dari bawah) berisi: tanggal Dari, tanggal Sampai (Created), Priority, Status, dan pilihan Jira Task, serta tombol "Apply" ("Terapkan") dan "Reset".
32.2. THE form filter SHALL tidak mengubah tabel dan grafik sampai "Apply" ditekan. WHEN "Apply" ditekan, THE sheet SHALL menutup, tabel kembali ke halaman 1, dan grafik serta tabel dimuat ulang dengan filter itu. WHEN "Reset" ditekan, THE semua kontrol SHALL kembali ke "Semua" dan tanggal kosong, filter diterapkan, dan sheet menutup sehingga semua defect tampil.
32.3. THE tombol "Add Filter" SHALL menampilkan penanda jumlah filter aktif (mis. "Add Filter · 2") saat ada filter diterapkan, dan ringkasan filter aktif tetap tampil sebagai teks kecil di atas grafik bila ada filter aktif.
32.4. THE sheet SHALL ditutup oleh tombol tutup, ketukan di luar sheet, dan back sistem tanpa menerapkan perubahan yang belum di-Apply.
32.5. THE aturan validasi, pembuatan JQL, dan opsi dari Jira SHALL tetap sama dengan Requirement 26.4, 26.5, dan 26.7. Requirement 26.1 sampai 26.3 digantikan oleh Requirement ini untuk tata letak.

### Requirement 33: Susunan tombol aksi di halaman Defect Tracker

**User Story:** Sebagai tester, saya ingin tombol utama dan tombol bantu tertata rapi.

#### Acceptance Criteria

33.1. THE halaman SHALL menampilkan tombol "+ Create Defect Ticket" selebar penuh di bagian atas.
33.2. THE satu baris di bawahnya SHALL berisi dua tombol dengan lebar sama: "Refresh" di sisi kiri dan "Add Filter" di sisi kanan.
33.3. THE tombol "Refresh" SHALL berada di baris itu dan tidak lagi di dalam kotak filter. Perilakunya (memuat ulang tabel dan grafik) tidak berubah.
33.4. THE tombol nonaktif bila PAT belum tersimpan (Requirement 1.4).

### Requirement 34: Pilihan Priority dan Development Methodology Demand sama di form dan filter

**User Story:** Sebagai tester, saya ingin pilihan di form tiket sama dengan pilihan di filter agar tidak membingungkan.

#### Acceptance Criteria

34.1. THE pilihan Priority di form tiket (buat dan edit) dan di filter Defect Tracker SHALL berasal dari satu sumber yang sama: daftar nama Priority dari Jira (`GET /rest/api/2/priority`), dengan cadangan label bawaan (Highest, Critical, Medium, Low) bila daftar Jira tidak tersedia. Nilai Priority yang dipilih di form SHALL berupa nama Priority Jira apa adanya, tanpa pemetaan label, dan bawaannya SHALL berupa Priority yang bernama "Medium" (atau, bila tidak ada, satu-satunya yang diawali "Medium"; selain itu opsi pertama).
34.2. THE pilihan Development Methodology Demand di form dan di filter SHALL berasal dari konstanta yang sama: None, Agile, Waterfall, Main Waterfall + Agile, Surrounding Agile (filter menambah opsi "Semua" di depan).
34.3. THE form filter Defect Tracker SHALL memuat dropdown "Development Methodology Demand" (opsi "Semua" dan opsi di Requirement 34.2) bersama field filter lain. THE JQL untuk Demand SHALL memakai ID field hasil penemuan (Requirement 27): `cf[<angka>] = "<nilai>"` untuk nilai selain None, dan `cf[<angka>] is EMPTY` untuk None. IF field Demand tidak ditemukan, THEN THE dropdown Demand di filter SHALL dinonaktifkan dengan catatan "Field tidak ditemukan di Jira".
34.4. THE jumlah filter aktif (Requirement 32.3) SHALL ikut menghitung Demand.
34.5. THE Priority di Layar Lihat dan Update SHALL ditampilkan dan diisi dengan nama Priority Jira yang sama.

### Requirement 35: Penampil lampiran hanya gambar

**User Story:** Sebagai tester, saya ingin melihat gambar lampiran tanpa gangguan teks.

#### Acceptance Criteria

35.1. THE penampil lampiran layar penuh SHALL menampilkan gambar saja, tanpa nama berkas di bawah atau di atas gambar.
35.2. THE penampil SHALL memiliki tombol "X" di sudut kanan atas (area sentuh minimal 44×44 dengan margin safe area) yang menutup penampil, di samping back sistem. Tombol tutup di posisi lain SHALL dihapus.
35.3. THE nama berkas SHALL tetap tampil di galeri thumbnail pada Layar Lihat (Requirement 29.1), tidak di penampil.

### Requirement 36: Alur "Create Defect Ticket" lewat halaman draft

**User Story:** Sebagai tester, saya ingin menampung beberapa tiket sebagai draft di satu Jira Task sebelum benar-benar membuatnya di Jira.

#### Acceptance Criteria

36.1. WHEN tombol "Create Defect Ticket" ditekan, THE QAvolution_App SHALL membuka halaman draft layar penuh. Halaman ini menggantikan form pembuatan satu tiket (Requirement 17) dan memuat dari atas ke bawah: (a) field "Jira Task Link" dengan tombol "Check" (validasi lewat `getIssue`, sama seperti Requirement 17.3), (b) setelah Jira Task terverifikasi, key dan judul Jira Task dan tombol "Add Defect Ticket", (c) tabel draft, (d) tombol "Create Ticket Jira", (e) tombol "Cancel".
36.2. WHILE Jira Task belum terverifikasi, THE tombol "Add Defect Ticket" SHALL tersembunyi atau nonaktif dan judul AppBar SHALL berbunyi "Create Defect Ticket". WHEN Jira Task terverifikasi, THE judul AppBar SHALL berubah menjadi judul issue Jira Task (atau key bila judul kosong).
36.3. WHEN "Add Defect Ticket" ditekan, THE QAvolution_App SHALL membuka form tiket (modal layar penuh) dengan field yang sama seperti form pembuatan sebelumnya (Summary, Priority, Squad BRImo, Development Methodology Demand, Working Months, Assignee (PN) wajib, Attachment gambar maks 5, Description) kecuali field "Jira Task Link" yang sudah diminta di halaman draft. Tombol form berbunyi "Add to Draft" ("Tambah ke Draft") dan menyimpan item ke draft tanpa memanggil Jira.
36.4. THE tabel draft SHALL memiliki gaya, kolom dasar, dan menu ⋮ seperti tabel "Jira Defect Tickets": kolom Defect Title, Priority, Squad, Development Methodology Demand, Working Months, Assignee (nama atau PN), Attachment (jumlah), dan Status dengan lencana "Draft" atau "Lengkapi data" (bila Summary, Description, atau Assignee belum terisi). Kolom Jira Key SHALL tidak ada. Tabel memiliki dropdown baris per halaman dan nomor halaman (Requirement 19.1) bila jumlah draft melebihi satu halaman.
36.5. THE menu ⋮ pada baris draft SHALL berisi "Lihat" (layar hanya-baca berisi seluruh field draft beserta pratinjau lampiran lokal), "Update" (form yang sama dengan Requirement 36.3, terisi dan tombol "Save Changes"), dan "Hapus" (dialog konfirmasi, menghapus draft saja tanpa menyentuh Jira).
36.6. THE draft SHALL disimpan di memori selama halaman draft terbuka dan SHALL dibuang saat "Cancel" dikonfirmasi atau halaman ditutup. Draft tidak disimpan ke penyimpanan permanen.
36.7. WHEN "Cancel" ditekan, THE QAvolution_App SHALL menampilkan dialog konfirmasi ("Batalkan pembuatan tiket?" dengan penjelasan bahwa draft akan dibuang; tombol "Ya, batalkan" dan "Lanjutkan mengisi") dan, bila dikonfirmasi, menutup halaman kembali ke halaman utama Defect Tracker. THE back AppBar, back sistem, dan swipe back SHALL berperilaku sama seperti "Cancel". THE dialog SHALL ditampilkan juga bila halaman masih kosong. WHILE pembuatan tiket di Jira berjalan, THE Cancel dan back SHALL tidak menutup halaman.
36.8. THE field "Jira Task Link" SHALL terkunci (hanya-baca dengan ikon salin seperti Requirement 30.1) setelah terverifikasi dan ada minimal satu draft atau tiket yang sudah dibuat; sebelum itu user dapat mengubahnya dan memeriksa ulang.

### Requirement 37: "Create Ticket Jira" membuat semua draft

**User Story:** Sebagai tester, saya ingin sekali tekan untuk membuat semua draft menjadi tiket Jira.

#### Acceptance Criteria

37.1. THE tombol "Create Ticket Jira" SHALL nonaktif sampai ada minimal satu draft, semua draft berstatus lengkap (Summary, Description, dan Assignee terisi), Jira Task terverifikasi, dan penemuan konfigurasi Jira (Requirement 17.14) berhasil.
37.2. WHEN ditekan, THE QAvolution_App SHALL membuat tiket berurutan satu per satu sebagai sub-task di bawah Jira Task (perilaku dan field sama seperti Requirement 17.10), melampirkan gambar tiap tiket, dan menampilkan progres "n dari total".
37.3. WHEN satu tiket gagal dibuat, THE proses SHALL berhenti, tiket yang sudah berhasil SHALL dikeluarkan dari draft, draft yang gagal dan yang belum diproses SHALL tetap di tabel, dan pesan SHALL menyebut judul draft yang gagal beserta penyebabnya (Requirement 17.13). User dapat memperbaiki draft lalu menekan "Create Ticket Jira" lagi, yang hanya memproses draft yang tersisa.
37.4. IF lampiran sebuah tiket gagal, THEN THE tiket SHALL tetap dianggap berhasil, penyebab kegagalan SHALL ditampilkan, dan "Coba unggah lagi" (Requirement 20.5) SHALL tersedia di halaman hasil.
37.5. WHEN semua draft berhasil dibuat, THE halaman SHALL berpindah ke halaman hasil: notifikasi hijau "n tiket berhasil dibuat", judul Jira Task, field "Jira Task Link" dengan ikon salin, tombol "View Jira Task", tabel "Jira Defect Tickets" (tiket sesi) dengan menu ⋮ Lihat, Update, dan Hapus (Requirement 24), tombol "Add More Tickets" (kembali ke halaman draft dengan Jira Task yang sama dan draft kosong) dan "Done".
37.6. THE Requirement 24.6 (tombol "Create another ticket" membuka form tunggal) diganti oleh "Add More Tickets" pada Requirement 37.5. Requirement 31 (konfirmasi saat keluar dari halaman hasil) tetap berlaku.
37.7. WHILE pembuatan berjalan, THE semua tombol, field, dan menu pada halaman draft SHALL terkunci dan `setOperationBusy('defect')` aktif.

### Requirement 38: "Generate Defect Ticket" dari CSV atau spreadsheet

**User Story:** Sebagai tester, saya ingin membuat draft tiket sekaligus dari file CSV atau sheet Google.

#### Acceptance Criteria

38.1. THE halaman Defect Tracker SHALL menampilkan tombol "Generate Defect Ticket" tepat di bawah tombol "Create Defect Ticket" (selebar penuh, gaya sekunder), di atas baris "Refresh" dan "Add Filter". THE tombol SHALL nonaktif bila PAT Jira belum tersimpan.
38.2. WHEN ditekan, THE QAvolution_App SHALL membuka halaman "Generate Defect Ticket" dengan field "Jira Task Link", pilihan sumber "File CSV" atau "Link Spreadsheet Google" (satu terpilih), pemilih berkas atau field link sesuai sumber, dan tombol "Import" di bawahnya. THE tombol "Import" SHALL nonaktif sampai Jira Task Link dan sumber terisi.
38.3. WHEN "Import" ditekan, THE QAvolution_App SHALL memvalidasi Jira Task Link (Requirement 17.3), membaca sumber (parser CSV dan layanan spreadsheet yang ada, Requirement 4.1 sampai 4.5), memetakan baris menjadi draft, dan, bila berhasil dan menghasilkan minimal satu draft, langsung membuka halaman draft (Requirement 36) berjudul judul Jira Task, berisi draft hasil impor, dengan Jira Task Link sudah terverifikasi.
38.4. THE pemetaan kolom menjadi field draft SHALL: Summary = baris pertama kolom Descriptions (maksimal 255 karakter), Description = isi lengkap Descriptions, Priority dari Severity (1-Critical → Critical, 2-High → Highest, 3-Medium → Medium, 4-Low → Low, tidak dikenal → Medium; dicocokkan ke nama Priority Jira sesuai Requirement 34.1), Squad = Dawn, Demand = None, Working Months = bulan berjalan, Assignee = PN dari kolom Assigned to bila berupa PN yang valid (angka 5 sampai 12 digit) dan selain itu kosong sehingga draft berstatus "Lengkapi data", Attachment = URL gambar dari kolom Screen Capture (diunduh dan dilampirkan saat tiket dibuat). Defect ID dari file disimpan sebagai informasi pada draft.
38.5. IF Jira Task tidak valid, sumber tidak terbaca, kolom wajib (Descriptions) tidak ditemukan, atau hasilnya nol draft, THEN THE halaman Generate SHALL tetap terbuka dan menampilkan pesan galat yang menyebut penyebab, dan SHALL NOT berpindah halaman. Baris tanpa Descriptions SHALL dilewati dan jumlahnya disebut di halaman draft.
38.6. THE halaman draft hasil impor SHALL berperilaku sama dengan Requirement 36 dan 37, termasuk Add Defect Ticket, Update, Hapus, Create Ticket Jira, dan Cancel dengan konfirmasi. Draft hasil impor yang belum lengkap (Assignee kosong) SHALL ditandai "Lengkapi data" sampai diisi lewat Update.
38.7. WHILE pembacaan atau impor berjalan, THE tombol dan back SHALL terkunci dan indikator memuat tampil.

### Requirement 39: Tambah lampiran saat Update tiket

**User Story:** Sebagai tester, saya ingin menambahkan gambar bukti ke tiket yang sudah dibuat, walau saat dibuat belum ada lampiran.

#### Acceptance Criteria

39.1. THE form Update tiket SHALL memiliki bagian "Attachment" yang selalu tampil, baik tiket sudah memiliki lampiran maupun belum. Requirement 19.5 (lampiran tidak diubah lewat form edit) digantikan.
39.2. THE bagian itu SHALL menampilkan lampiran yang sudah ada di Jira sebagai thumbnail (galeri yang sama dengan layar Lihat, hanya-baca) dan tombol "Gallery" dan "Camera" untuk menambah gambar baru (maksimal 5 gambar baru per penyimpanan, hanya gambar) dengan pratinjau dan tombol hapus untuk gambar baru yang belum terunggah.
39.3. THE tombol "Simpan" SHALL aktif bila ada perubahan field ATAU minimal satu gambar baru dipilih, dan semua field wajib (Summary, Description, Assignee) terisi.
39.4. WHEN "Simpan" ditekan, THE QAvolution_App SHALL memperbarui field tiket bila ada field yang berubah, lalu mengunggah gambar baru satu per satu ke tiket yang sama. IF tidak ada field yang berubah, THEN THE QAvolution_App SHALL hanya mengunggah lampiran tanpa memanggil `updateIssue`.
39.5. WHEN semua langkah berhasil, THE form SHALL menutup (`onClose(true)`) dengan notifikasi "Tiket diperbarui", dan tabel serta grafik dimuat ulang.
39.6. IF pembaruan field berhasil tetapi sebagian lampiran gagal, THEN THE form SHALL tetap terbuka, menampilkan jumlah dan penyebab kegagalan (kode HTTP dan pesan, Requirement 20.2), menganggap field sudah tersimpan (tombol Simpan tidak lagi mengirim ulang field yang sama), dan menyediakan tombol "Coba unggah lagi" yang hanya mengirim ulang gambar yang gagal. Gambar yang berhasil SHALL dikeluarkan dari daftar gambar baru.
39.7. IF `updateIssue` gagal, THEN THE lampiran SHALL tidak diunggah dan pesan galat SHALL ditampilkan seperti Requirement 19.6.
39.8. WHILE penyimpanan atau pengunggahan berjalan, THE form SHALL terkunci dan back sistem tidak menutupnya (Requirement 19.8). WHEN form ditutup dengan gambar baru yang belum terunggah, THE konfirmasi buang perubahan SHALL muncul.

### Requirement 40: Halaman onboarding sebelum login

**User Story:** Sebagai pengguna baru, saya ingin pengenalan singkat tentang QAvolution dan manfaatnya sebelum masuk ke halaman login.

#### Acceptance Criteria

40.1. WHEN aplikasi dibuka dan tidak ada sesi login aktif serta onboarding belum pernah selesai atau dilewati, THE QAvolution_App SHALL menampilkan halaman onboarding setelah splash dan sebelum halaman login. Setelah onboarding selesai atau dilewati, THE QAvolution_App SHALL menyimpan penanda (AsyncStorage, kunci `qavolution.onboarding.seen.v1`) sehingga onboarding tidak tampil lagi pada pembukaan berikutnya maupun setelah logout.
40.2. THE onboarding SHALL terdiri dari 4 slide dengan ilustrasi ikon, judul, dan deskripsi singkat (Indonesia dan Inggris): (1) manfaat umum QAvolution (satu tempat untuk testing dari scenario sampai laporan), (2) buat dan kelola scenario test (manual, CSV, spreadsheet) di Workspace, (3) jalankan testing dengan evidence dan kirim hasil ke Confluence dan Jira, (4) pantau dan buat tiket defect Jira di Defect Tracker lengkap dengan grafik.
40.3. THE halaman SHALL menampilkan indikator halaman (titik), dapat digeser horizontal antar slide, dan memiliki dua kontrol di bagian bawah: "Lewati" di kiri bawah dan "Berikutnya" di kanan bawah pada slide 1 sampai 3. THE slide terakhir SHALL menampilkan tombol utama "Lanjut ke login" selebar penuh, dan "Lewati" SHALL tersembunyi di slide terakhir.
40.4. WHEN "Lewati" atau "Lanjut ke login" ditekan, THE QAvolution_App SHALL menyimpan penanda onboarding dan menampilkan halaman login dengan transisi fade. WHEN "Berikutnya" ditekan, THE QAvolution_App SHALL pindah ke slide berikutnya.
40.5. THE tombol back sistem Android SHALL kembali ke slide sebelumnya selama bukan slide pertama, dan pada slide pertama SHALL berperilaku bawaan (keluar aplikasi).
40.6. THE pengguna yang sudah pernah memakai aplikasi (ada PN terakhir tersimpan atau login biometrik diaktifkan) SHALL tidak melihat onboarding, dan penanda SHALL disimpan otomatis untuk mereka.
40.7. THE halaman SHALL mengikuti tema terang dan gelap, safe area, bahasa pengguna, dan memiliki label aksesibilitas pada tombol dan indikator halaman. `screens/LoginScreen.tsx` SHALL tidak diubah, dan gerbang onboarding SHALL berada di `RootNavigator`. Tanpa paket baru.
40.8. IF membaca atau menyimpan penanda gagal, THEN THE QAvolution_App SHALL tetap berjalan: gagal membaca dianggap sudah pernah dilihat (langsung ke login), gagal menyimpan tidak menampilkan galat.

### Requirement 41: Onboarding tampil sampai login pertama berhasil, dan teks slide

**User Story:** Sebagai pengguna baru, saya ingin pengenalan tampil setiap kali saya membuka aplikasi sampai saya berhasil login, dan setelah itu langsung ke halaman login.

#### Acceptance Criteria

41.1. THE halaman onboarding SHALL tampil pada setiap pembukaan aplikasi (setelah splash dan sebelum halaman login) selama pengguna belum pernah berhasil login di perangkat ini. "Lewati" dan "Lanjut ke login" SHALL tetap membuka halaman login, tetapi SHALL NOT menyimpan penanda bahwa onboarding sudah dilihat.
41.2. WHEN login berhasil (sesi terbentuk, termasuk lewat biometrik), THE QAvolution_App SHALL menyimpan penanda `qavolution.onboarding.seen.v1`. Setelah itu onboarding SHALL tidak tampil lagi pada pembukaan berikutnya maupun setelah logout, dan aplikasi langsung membuka halaman login. Requirement 40.1 dan 40.4 diubah sesuai ini.
41.3. THE pengguna yang sudah memiliki PN terakhir tersimpan atau login biometrik aktif SHALL tetap dianggap sudah pernah login dan melewati onboarding (Requirement 40.6), dan penanda disimpan otomatis untuk mereka.
41.4. THE data aplikasi yang dihapus (clear data) SHALL membuat onboarding tampil lagi sampai login berhasil berikutnya.
41.5. THE teks slide "Automatic evidence and report" (slide 3) SHALL berbunyi: "Run your tests, attach screenshots as evidence, then send the results to Confluence and Jira without copy-paste." (Inggris) dan "Jalankan testing, lampirkan screenshot sebagai evidence, lalu kirim hasilnya ke Confluence dan Jira tanpa salin-tempel." (Indonesia). Kata "video" SHALL tidak muncul pada teks itu.

### Requirement 42: Coachmark pada menu utama

**User Story:** Sebagai pengguna baru, saya ingin dipandu singkat tentang fitur di setiap menu utama saat pertama kali membukanya.

#### Acceptance Criteria

42.1. THE QAvolution_App SHALL menampilkan coachmark (panduan bertahap berupa sorotan pada elemen layar dengan kartu penjelasan) saat pengguna pertama kali membuka masing-masing menu utama: Dashboard, Workspace, Defect Tracker, dan Profile. Setiap menu memiliki tur sendiri dan penanda "sudah dilihat" sendiri.
42.2. THE coachmark SHALL tampil setelah layar siap (data awal selesai dimuat dan tidak ada overlay, dialog, alur scenario, atau modal yang terbuka) dengan jeda singkat, dan tidak tampil bersamaan dengan splash, onboarding, atau halaman login. WHEN pengguna berpindah tab sebelum tur dimulai, THE tur SHALL milik tab yang aktif.
42.3. THE setiap tur SHALL berisi 3 sampai 4 langkah. Setiap langkah menyorot satu elemen (tombol, bagian, atau item tab bar) dengan latar redup di sekelilingnya dan kartu berisi judul, deskripsi singkat, penanda langkah ("1 dari 4"), tombol "Berikutnya" (langkah terakhir: "Selesai"), dan tombol "Lewati". Isi langkah per menu (disesuaikan dengan elemen nyata layar):
  - Dashboard: membuat scenario atau project baru, My Scenarios, Recent History, dan Sprint Summary.
  - Workspace: ringkasan project, daftar project, dan cara membuka Detail project.
  - Defect Tracker: "Create Defect Ticket" dan "Generate Defect Ticket", "Refresh" dan "Add Filter", grafik defect, dan tabel Jira Defect Tickets beserta menu ⋮.
  - Profile: pengaturan PAT Jira dan Confluence, bahasa dan tema, serta biometrik.
42.4. WHEN "Selesai" atau "Lewati" ditekan atau tombol back sistem ditekan saat coachmark tampil, THE QAvolution_App SHALL menutup tur dan menyimpan penanda untuk menu itu (AsyncStorage, kunci `qavolution.coach.<menu>.v1` dengan menu salah satu dari dashboard, workspace, history, profil) sehingga tur menu itu tidak tampil lagi pada perangkat ini. Back sistem SHALL tidak menutup aplikasi atau pindah tab selagi coachmark tampil.
42.5. THE coachmark SHALL menghitung posisi elemen sasaran saat tampil (termasuk menggulir layar agar elemen terlihat) dan menyesuaikan posisi kartu (di atas atau di bawah sasaran, tidak keluar layar). IF elemen sasaran tidak dapat diukur atau tidak terlihat, THEN THE langkah itu SHALL tetap ditampilkan sebagai kartu di tengah layar tanpa sorotan, atau dilewati bila elemennya tidak ada, dan tur SHALL tidak macet.
42.6. THE data aplikasi yang dihapus (clear data) SHALL membuat coachmark tampil lagi. IF membaca atau menyimpan penanda gagal, THEN THE aplikasi SHALL tetap berjalan: gagal membaca dianggap sudah dilihat (tidak menampilkan tur), gagal menyimpan tidak menampilkan galat.
42.7. THE coachmark SHALL mengikuti tema terang dan gelap, bahasa pengguna (Indonesia dan Inggris), safe area, dan memiliki label aksesibilitas pada tombol dan kartu. Tanpa paket baru, dan `screens/LoginScreen.tsx` serta berkas terkunci SHALL tidak diubah.
42.8. THE penanda coachmark SHALL berlaku per perangkat (bukan per akun).

### Requirement 43: Perbaikan sorotan, tab bar, dan teks coachmark

**User Story:** Sebagai pengguna baru, saya ingin sorotan coachmark tepat dan rapi, tab bar tetap terlihat, dan teks tombol "Create Project Manual" serta "Generate Project" menjelaskan fungsi yang benar.

#### Acceptance Criteria

43.1. THE sorotan coachmark SHALL berada tepat di atas elemen sasaran. Koordinat hasil `measureInWindow` SHALL dikoreksi (atau overlay dirender di ruang koordinat yang sama dengan target) sehingga tidak bergeser sebesar tinggi status bar, dengan fungsi koreksi murni yang diuji.
43.2. THE sorotan SHALL tidak memotong isi elemen sasaran dan kartu SHALL tetap berada dalam batas aman layar. IF sasaran lebih besar dari sebagian besar layar, THEN THE langkah SHALL menyorot elemen yang lebih kecil dan spesifik.
43.3. THE tab bar utama (ikon, label, dan indikator) SHALL tetap terlihat sebelum, selama, dan sesudah tur. Pembungkus sasaran pada item tab SHALL tidak mengubah tata letak tab bar.
43.4. THE tur Dashboard SHALL memakai dua sasaran terpisah: tombol "Create Project Manual" (`dash.createManual`) dengan pesan bahwa test case dibuat secara manual, bukan hasil generate dari file CSV atau spreadsheet, dan tombol "Generate Project" (`dash.generate`) dengan pesan bahwa project dibuat dari impor file CSV atau link Google Spreadsheet. Pesan SHALL tersedia dalam bahasa Indonesia dan Inggris.
43.5. THE tur Dashboard SHALL tetap berisi 3 sampai 4 langkah, `STATE_VERSION` tetap 2, dan berkas terkunci tidak diubah.

### Requirement 44: Aktivitas Defect Tracker di Recent History

**User Story:** Sebagai pengguna, saya ingin aktivitas saya di Defect Tracker tercatat di Recent History Dashboard, seperti aktivitas project.

#### Acceptance Criteria

44.1. WHEN satu aksi pembuatan tiket (Create Defect Ticket atau Generate Defect Ticket) berhasil membuat minimal satu tiket Jira, THE QAvolution_App SHALL menambah satu entri Recent History berjenis "Create defect ticket" (satu aksi user, satu entri). Deskripsi berisi `<KEY> · <judul>` bila satu tiket dibuat, atau `<n> tiket · <KEY Jira Task>` bila lebih dari satu.
44.2. WHEN Update tiket berhasil disimpan (field atau lampiran berubah), THE QAvolution_App SHALL menambah satu entri berjenis "Update defect ticket" dengan deskripsi `<KEY> · <judul>`.
44.3. WHEN tiket berhasil dihapus dari Jira, THE QAvolution_App SHALL menambah satu entri berjenis "Delete defect ticket" dengan deskripsi `<KEY> · <judul>`.
44.4. IF pembuatan, pembaruan, atau penghapusan gagal atau tidak ada tiket yang berhasil dibuat, THEN THE QAvolution_App SHALL tidak menambah entri.
44.5. THE entri SHALL tersimpan pada produk aktif dan tampil di daftar Recent History Dashboard (urut terbaru, maksimum 10) dengan label berbahasa pengguna (Indonesia dan Inggris). IF tidak ada produk aktif, THEN THE QAvolution_App SHALL melewati pencatatan tanpa galat.
44.6. THE jenis aktivitas baru SHALL diterima saat state dimuat (`workspaceStorage`), `STATE_VERSION` tetap 2, dan entri lama tidak berubah.

### Requirement 45: Filter Defect Tracker tanpa Jira Task, dengan Assignee

**User Story:** Sebagai pengguna, saya ingin filter Defect Tracker hanya berisi hal yang saya pakai, termasuk mencari berdasarkan PN assignee.

#### Acceptance Criteria

45.1. THE sheet "Add Filter" SHALL tidak lagi memuat dropdown pemilih Jira Task (dropdown paling atas). Isinya SHALL: Created date From dan To, Priority, Status, Development Methodology Demand, dan Assignee (PN), dengan tombol Apply dan Reset. Persyaratan 13.1, 26.1, dan 26.4 mengenai pilihan Jira Task SHALL tidak berlaku lagi.
45.2. THE cakupan tabel dan grafik SHALL selalu semua Defect_Group bertiket (`parent in (...)`), sehingga tiket dari semua Jira Task tampil. Ringkasan filter SHALL tidak menyebut Jira Task.
45.3. THE field Assignee SHALL berupa input teks PN. Kosong berarti semua assignee. Nilai terisi SHALL berupa PN valid (angka saja, 5 sampai 12 digit) dan menambah klausa JQL `assignee = "<PN>"` ke filter.
45.4. IF nilai Assignee tidak valid, THEN THE sheet SHALL menampilkan pesan galat dan menonaktifkan Apply.
45.5. THE Reset SHALL mengosongkan Assignee bersama filter lain. THE tombol "Add Filter" SHALL menghitung Assignee sebagai filter aktif.
45.6. THE pesan hasil kosong dan ringkasan filter SHALL disesuaikan dengan filter baru (id dan en).

### Requirement 46: Bar paginasi tabel tiket

**User Story:** Sebagai pengguna, saya ingin memilih jumlah baris dan halaman lewat satu bar di bawah tabel, seperti pada contoh capture.

#### Acceptance Criteria

46.1. THE tabel tiket SHALL menampilkan bar paginasi di bawah tabel berisi: teks "Menampilkan {from}–{to} dari {total} data" (en: "Showing {from}–{to} of {total} data"), pemilih ukuran halaman berlabel "{n} / halaman" (en: "{n} / page") dengan pilihan 10, 20, 50, dan 100, tombol "Sebelumnya" (en: "Previous"), nomor halaman dengan halaman aktif disorot, dan tombol "Berikutnya" (en: "Next").
46.2. THE pemilih "Baris per halaman" di atas tabel SHALL dihapus karena fungsinya pindah ke bar paginasi. Ukuran bawaan SHALL tetap 10.
46.3. WHEN ukuran halaman diubah, THE tabel SHALL kembali ke halaman 1. THE tombol Sebelumnya SHALL nonaktif di halaman pertama dan tombol Berikutnya SHALL nonaktif di halaman terakhir.
46.4. THE bar SHALL tetap tampil walau hanya ada satu halaman selama ada data, dan SHALL membungkus ke baris berikutnya pada layar sempit tanpa memotong isi.
46.5. THE bar SHALL berlaku di semua tempat yang memakai tabel tiket (Defect Tracker dan halaman hasil), mengikuti tema terang dan gelap, dan memiliki label aksesibilitas.

### Requirement 47: Pencarian di atas tabel tiket

**User Story:** Sebagai pengguna, saya ingin mencari tiket di tabel berdasarkan judul defect, nomor tiket, atau assignee.

#### Acceptance Criteria

47.1. THE tabel tiket di halaman Defect Tracker SHALL menampilkan satu field pencarian di atas tabel (di bawah judul tabel) dengan ikon cari, tombol hapus teks, dan petunjuk "Cari judul, nomor tiket (BRIMO25-XXXX), atau assignee" (en: "Search title, ticket number (BRIMO25-XXXX), or assignee").
47.2. WHEN pengguna menekan tombol cari di keyboard atau berhenti mengetik selama 600 ms, THE QAvolution_App SHALL menjalankan pencarian di Jira dengan menambahkan klausa pencarian (digabung `AND` dengan cakupan dan filter) dan kembali ke halaman 1. Pencarian SHALL memengaruhi tabel saja, bukan grafik.
47.3. THE klausa pencarian SHALL dibuat oleh fungsi murni: teks berpola nomor tiket (huruf dan angka, tanda hubung, angka, mis. BRIMO25-1234) menjadi `key = "<KEY huruf besar>"`; teks lain menjadi `summary ~ "<teks>"`; teks angka saja (PN) juga ditambah `assignee = "<PN>"`; dan nama assignee yang dikenali lewat pencarian pengguna Jira (`searchUsers`) ditambah `assignee in (...)`, semua digabung `OR` dalam satu kurung. Teks SHALL di-escape (kutip dan backslash) dan dipotong maksimum 100 karakter.
47.4. IF pencarian pengguna Jira gagal atau kosong, THEN THE pencarian SHALL tetap berjalan memakai klausa lain tanpa galat.
47.5. IF teks pencarian kosong atau hanya spasi, THEN THE tabel SHALL menampilkan data tanpa pencarian. IF hasil kosong, THEN THE tabel SHALL menampilkan "Tidak ada tiket yang cocok." (en: "No tickets match.").
47.6. THE field pencarian SHALL tidak tampil di halaman hasil pembuatan tiket, dan tanpa PAT Jira tidak ada panggilan Jira.

### Requirement 48: Coachmark PAT di halaman Profile

**User Story:** Sebagai pengguna baru, saya ingin sorotan PAT Confluence dan PAT Jira rapi dan tepat per kartu.

#### Acceptance Criteria

48.1. THE tur Profile SHALL memiliki empat langkah: pengaturan bahasa dan tema, biometrik, kartu "Confluence Personal Access Token" (`prof.patConfluence`), dan kartu "Jira Personal Access Token" (`prof.patJira`). Target gabungan `prof.pat` SHALL dihapus. Teks id dan en SHALL menjelaskan fungsi masing-masing PAT dan bahwa PAT diuji koneksinya sebelum disimpan.
48.2. WHEN sasaran lebih tinggi dari area terlihat, THE sorotan SHALL dibatasi pada area aman layar (di bawah AppBar dan di atas tab bar) dan SHALL tidak menutupi atau melewati tab bar. THE fungsi pembatas SHALL murni dan teruji.
48.3. WHEN langkah menyorot kartu PAT, THE layar SHALL digulir sehingga bagian atas kartu terlihat di bawah AppBar, dan kartu penjelasan SHALL ditempatkan di area yang tidak menutupi bagian utama sorotan (di atas atau di bawah sesuai ruang).
48.4. THE tur Profile SHALL tetap berisi 3 sampai 4 langkah (Persyaratan 42.3 dipertahankan) dan pembatasan sorotan SHALL berlaku untuk semua tur.

### Requirement 49: Project Workspace dalam satu tabel dengan pencarian

**User Story:** Sebagai pengguna, saya ingin melihat semua project dalam satu tabel dengan status, lalu mencari berdasarkan nama, status, dan tanggal buat.

#### Acceptance Criteria

49.1. THE Workspace SHALL menampilkan project produk aktif dalam satu tabel (menggantikan tiga grup terpisah). Kolom: Nama Project, Status (Done untuk Completed, In Progress untuk Approved, Draft untuk Draft, berupa label berwarna), jumlah Test Case, dan Tanggal Dibuat (dd/mm/yyyy). Baris diurutkan terbaru dahulu, dan mengetuk baris SHALL membuka detail project seperti sebelumnya.
49.2. THE Workspace SHALL menyediakan field pencarian nama project (tanpa membedakan huruf besar kecil, spasi tepi diabaikan).
49.3. THE Workspace SHALL menyediakan filter status dengan pilihan Semua, Done, In Progress, dan Draft.
49.4. THE Workspace SHALL menyediakan filter tanggal buat dengan From dan To (pemilih tanggal), inklusif pada tanggal lokal perangkat. IF From lebih besar dari To, THEN THE filter SHALL menampilkan pesan galat dan tidak diterapkan.
49.5. THE pencarian dan semua filter SHALL digabung dengan `AND`, menampilkan teks "Menampilkan {n} dari {total} project" (en: "Showing {n} of {total} projects"), dan hasil kosong SHALL menampilkan "Tidak ada project yang cocok" dengan tombol "Reset filter".
49.6. THE logika penyaringan SHALL berupa fungsi murni yang tidak mengubah state. THE ringkasan Total Project dan produk aktif SHALL tetap. Tanpa produk aktif, pesan "pilih produk dulu" SHALL tetap tampil.
49.7. THE tampilan SHALL mengikuti tema terang dan gelap, bahasa pengguna, dan gulir horizontal hanya di dalam tabel bila sempit. Tur Workspace (ws.summary, ws.projects, tab.dashboard) SHALL tetap berfungsi.

### Requirement 50: Tes koneksi sebelum PAT disimpan

**User Story:** Sebagai pengguna, saya ingin PAT Confluence dan PAT Jira diuji dulu, sehingga PAT yang salah tidak tersimpan.

#### Acceptance Criteria

50.1. WHEN "Save & Lock" ditekan pada kartu PAT Jira, THE QAvolution_App SHALL menguji koneksi (`testJiraConnection`) dengan PAT yang diketik. Hanya bila berhasil, PAT SHALL disimpan dan dikunci.
50.2. IF tes koneksi Jira gagal (unauthorized, network, atau unknown), THEN THE QAvolution_App SHALL tidak menyimpan atau mengubah apa pun, mempertahankan isi input, dan menampilkan snackbar alasan gagal.
50.3. WHEN "Save & Lock" ditekan pada kartu PAT Confluence, THE QAvolution_App SHALL tetap menguji koneksi dulu (`validateAndStorePat`) dan hanya menyimpan bila berhasil; gagal tidak menulis apa pun dan PAT lama tetap dipakai. Perilaku ini SHALL dipastikan oleh tes.
50.4. WHEN Replace PAT dilakukan pada Jira atau Confluence, THE PAT lama SHALL tetap dipakai sampai PAT baru lulus tes koneksi.
50.5. WHILE tes koneksi dan penyimpanan berjalan, THE tombol Save SHALL menampilkan loading dan input SHALL nonaktif sehingga tidak ada penyimpanan ganda.
50.6. THE kartu SHALL menampilkan keterangan bahwa PAT diuji dulu sebelum disimpan (id dan en). THE tombol "Test connection" SHALL tetap ada.
50.7. THE perubahan SHALL tidak mengubah `LoginScreen.tsx`, berkas terkunci, atau menambah paket baru.

### Requirement 51: Label dan tombol form project, serta form test case manual

**User Story:** Sebagai pengguna, saya ingin form project memakai istilah yang benar, tombol tidak terpotong, dan form test case tidak meminta tautan Jira yang sudah dibuat otomatis.

#### Acceptance Criteria

51.1. THE form pembuatan project (form manual dan layar impor) SHALL memberi label field epic "Jira Xray Epic" pada bahasa Indonesia dan Inggris (sebelumnya "Link epic Jira" dan "Jira epic link"). Pesan galat wajib diisi dan teks informasi Jira pada alur project yang menyebut label lama SHALL mengikuti istilah baru. Teks tes koneksi read-only di Profile tidak berubah.
51.2. THE tombol "Simpan ke Draft" (en: "Save to Draft") pada form pembuatan project SHALL menampilkan labelnya penuh tanpa terpotong pada lebar layar kecil dan skala font besar, dengan menempatkan tombol pada lebar penuh atau baris sendiri tanpa memotong teks.
51.3. THE form tambah dan ubah test case manual SHALL tidak lagi menampilkan label dan field "Jira link (optional)" ("Link Jira (opsional)") beserta placeholder dan pesan galatnya. Test case baru dari form SHALL dibuat tanpa tautan Jira dari form.
51.4. WHEN test case yang sudah punya tautan atau key Jira diubah lewat form, THE QAvolution_App SHALL mempertahankan nilai itu. THE detail test case SHALL tetap menampilkan key Jira Test yang ada.
51.5. THE perubahan SHALL tidak mengubah model data, `STATE_VERSION` tetap 2, dan validasi tautan Jira lama di store tetap diterima untuk data tersimpan.

### Requirement 52: Satu test case terbuka dalam satu waktu

**User Story:** Sebagai pengguna, saya ingin hanya test case yang sedang saya lihat yang terbuka, sehingga daftar tetap ringkas.

#### Acceptance Criteria

52.1. THE setiap daftar test case SHALL menampilkan paling banyak satu test case terbuka. WHEN pengguna membuka test case lain, THE test case yang sedang terbuka SHALL otomatis tertutup. WHEN pengguna mengetuk test case yang terbuka, THE test case itu SHALL tertutup.
52.2. THE aturan 52.1 SHALL berlaku di semua halaman yang menampilkan daftar test case: editor project (form buat project), review project, halaman jalankan testing (run), dan detail project di Workspace (riwayat run). Aturan sebelumnya yang mengizinkan beberapa dropdown terbuka bersamaan SHALL tidak berlaku lagi.
52.3. WHEN pengguna memilih Ubah pada test case di editor, THE test case itu SHALL menjadi satu-satunya yang terbuka.
52.4. WHEN test case ditutup karena test case lain dibuka, THE data yang sudah diisi di halaman (hasil Pass, Fail, Blocked, catatan, dan evidence) SHALL tetap tersimpan dan tampil kembali saat test case dibuka lagi.
52.5. THE keputusan buka-tutup SHALL berupa fungsi murni yang diuji dan dipakai bersama oleh semua halaman.

### Requirement 53: Tampilan detail tiket defect yang rapi

**User Story:** Sebagai pengguna, saya ingin detail tiket defect tersusun rapi, dengan setiap nilai berada dalam field berlabel.

#### Acceptance Criteria

53.1. THE layar detail tiket di Defect Tracker SHALL menampilkan setiap nilai dalam field berbingkai (hanya-baca) dengan label di atasnya, untuk: Judul, Status, Priority, Squad BRImo, Demand Metodologi Pengembangan, Working Months, Assignee, Reporter, Created, Updated, Description, dan Lampiran.
53.2. THE field SHALL memakai satu komponen bersama: label kecil di atas, kotak dengan border, sudut membulat, dan latar yang mengikuti tema terang dan gelap. Teks SHALL dapat dipilih (select), nilai kosong tampil "-", dan kotak Description SHALL menyesuaikan tinggi dengan isi multi-baris.
53.3. THE susunan SHALL berurutan: key tiket dan tombol "Lihat Tiket di Jira", lalu Judul (lebar penuh), Status dan Priority berdampingan, Squad BRImo, Demand, Working Months, Assignee dan Reporter berdampingan, Created dan Updated berdampingan, Description, dan Lampiran. Field berdampingan SHALL turun menjadi satu kolom pada layar sempit tanpa memotong isi.
53.4. THE Status dan Priority SHALL tetap tampil sebagai label berwarna di dalam kotak field, dan Assignee SHALL menampilkan nama serta PN bila berbeda.
53.5. THE keadaan memuat, galat, "Coba lagi", PAT belum tersimpan, penampil lampiran, dan pembersihan cache lampiran SHALL tidak berubah. Teks id dan en SHALL memakai kunci yang identik, termasuk label baru untuk Judul dan Status, dan setiap field SHALL memiliki label aksesibilitas.

### Requirement 54: Dialog konfirmasi bergaya aplikasi di Defect Tracker

**User Story:** Sebagai pengguna, saya ingin pop up konfirmasi di Defect Tracker memakai desain aplikasi, bukan dialog bawaan Android.

#### Acceptance Criteria

54.1. THE QAvolution_App SHALL menyediakan komponen dialog konfirmasi bersama dengan desain yang sama seperti dialog konfirmasi project (`SendAllConfirmDialog`, `HapusDialog`): kartu di tengah layar di atas latar redup (`c.overlay`), permukaan `c.surface` dengan border dan sudut `radius.xl`, judul, pesan, dan dua tombol berdampingan (Batal di kiri bergaya secondary, konfirmasi di kanan bergaya primary, atau danger untuk aksi merusak). Dialog SHALL mengikuti tema terang dan gelap serta bahasa pengguna.
54.2. THE dialog SHALL tidak tertutup lewat sentuhan di luar kartu, back sistem SHALL sama dengan Batal, tombol SHALL nonaktif saat `busy`, dan dialog SHALL memiliki label aksesibilitas (`accessibilityViewIsModal`, judul sebagai header).
54.3. THE semua konfirmasi di area Defect Tracker yang sebelumnya memakai `Alert.alert` SHALL memakai dialog ini: Cancel pembuatan tiket, selesai dan keluar dari halaman hasil, keluar dari form draft tiket, keluar dari Generate Defect Ticket, hapus tiket di Jira, hapus draft, keluar dari form Update tiket, serta konfirmasi pada alur wizard defect lama (hapus draft, hapus defect, buang perubahan). Teks judul, pesan, dan label tombol SHALL tetap sama dengan sebelumnya (kunci i18n yang ada).
54.4. THE dialog SHALL dapat dipakai di dalam modal layar penuh Defect Tracker (tampil di atas modal itu) lewat hook bersama yang mengembalikan fungsi `confirm(spec)` dan elemen dialog untuk dirender oleh pemanggil, tanpa paket baru.
54.5. THE perilaku tiap konfirmasi (apa yang terjadi saat Batal dan konfirmasi) SHALL tidak berubah. Konfirmasi di luar Defect Tracker (mis. detail project dan halaman testing) SHALL tidak berubah dalam spec ini.

### Requirement 55: Tombol Add Filter nonaktif bila tidak ada data

**User Story:** Sebagai pengguna, saya ingin tombol "Add Filter" nonaktif saat belum ada data tiket untuk difilter.

#### Acceptance Criteria

55.1. WHILE halaman Defect Tracker belum punya data yang dapat dicari (tanpa PAT Jira, PAT masih diperiksa, atau belum ada Defect_Group bertiket), THE tombol "Add Filter" SHALL nonaktif, sama seperti tombol "Refresh".
55.2. WHILE pencarian Jira berhasil memuat dan jumlah total tiket 0 tanpa filter dan tanpa pencarian aktif, THE tombol "Add Filter" SHALL tetap nonaktif. IF filter atau pencarian sedang aktif dan hasilnya kosong, THEN THE tombol SHALL tetap aktif agar pengguna dapat mengubah atau mereset filter.
55.3. THE tombol SHALL aktif kembali segera setelah ada data. Keputusannya SHALL berupa fungsi murni yang diuji, dan tombol "Create Defect Ticket" dan "Generate Defect Ticket" SHALL tidak berubah.

## Asumsi dan Pertanyaan Terbuka

- **A47.** Gaya dialog "konfirmasi saat membuat project" diambil dari dialog konfirmasi project yang sudah ada (`SendAllConfirmDialog` dan `HapusDialog`). Aksi merusak (hapus, buang) memakai tombol danger, aksi lain primary.
- **A48.** Dialog bawaan di halaman Workspace dan testing (mis. "Tandai selesai", keluar dari testing) belum diubah, karena permintaan hanya mencakup Defect Tracker. Bila ingin seragam, itu perubahan terpisah.
- **A49.** "Belum ada datanya sama sekali" dibaca sebagai: belum ada tiket Defect_Group bertiket atau Jira mengembalikan 0 tiket tanpa filter.

- **A44.** Dari dua pilihan "Jira Xray Epic" atau "Jira Epic Xray", dipakai "Jira Xray Epic". Mengubahnya menjadi "Jira Epic Xray" cukup mengganti dua teks locale.
- **A45.** Field Jira link pada test case hanya dihapus dari form. Data lama dan tampilan key Jira Test di detail test case tetap, karena Jira Test Set dan Test dibuat otomatis (Phase 9).
- **A46.** Aturan satu test case terbuka juga berlaku pada halaman jalankan testing, menggantikan perilaku lama yang mengizinkan beberapa dropdown terbuka.

- **A39.** Entri Recent History Defect Tracker disimpan pada produk aktif (Recent History bersifat per produk), dan dilewati bila tidak ada produk aktif. Satu aksi pembuatan satu entri, agar daftar 10 entri tidak penuh oleh pembuatan massal.
- **A40.** "Pilih row dan tab" pada capture dibaca sebagai pemilih ukuran halaman ("100 / halaman") dan tombol halaman (Sebelumnya, nomor, Berikutnya).
- **A41.** "Search by Judul, Nomor Ticket, Assignee" dibaca sebagai satu field pencarian. Pencarian berjalan di Jira lewat JQL (bukan menyaring halaman yang sudah dimuat), dan nama assignee dicocokkan lewat pencarian pengguna Jira.
- **A42.** Filter Assignee memakai PN sebagai nama pengguna Jira (sama dengan A15).
- **A43.** Filter tanggal Workspace memakai tanggal lokal perangkat dari `createdAt` project.

- **A36.** Penanda coachmark berlaku per perangkat, sehingga akun lain di perangkat yang sama tidak melihat tur lagi kecuali clear data.
- **A37.** Isi langkah coachmark adalah usulan berdasarkan elemen layar saat ini dan dapat disesuaikan teksnya di locale.
- **A38.** Pengguna lama yang memperbarui aplikasi akan melihat coachmark sekali per menu karena penandanya belum ada.
- **A33.** Onboarding hanya tampil sekali (pembukaan pertama setelah instal). Bila ingin tampil setiap pembukaan atau dapat dibuka lagi dari Profil, itu perubahan kecil pada penanda.
- **A34.** Isi slide adalah usulan ringkas dan dapat disesuaikan teksnya di locale.
- **A35.** Pengguna lama (sudah punya PN tersimpan atau biometrik aktif) dianggap sudah mengenal aplikasi dan melewati onboarding.
- **A28.** Permintaan "pilihan Priority dan Development Methodology Demand sama dengan filter" dibaca sebagai satu sumber pilihan untuk form dan filter. Karena filter belum punya Demand, filter diberi dropdown Demand (Requirement 34.3).
- **A29.** Draft hanya di memori dan dibuang saat Cancel dikonfirmasi. Keluar aplikasi atau menutup paksa membuang draft.
- **A30.** Pemetaan Severity ke Priority (Requirement 38.4) adalah usulan dan dapat diubah per draft lewat Update. Bila nama Priority Jira berbeda, pencocokan nama mengikuti Requirement 34.1.
- **A31.** Dialog Cancel selalu tampil walau halaman masih kosong, sesuai permintaan.
- **A32.** Halaman "Generate Defect Ticket" dan halaman draft berada di satu modal berurutan, sehingga Cancel dari halaman draft kembali langsung ke Defect Tracker.
- **A25.** Nama field Demand di Jira kemungkinan berbeda dari "Demand Metodologi Pengembangan" (label Inggris di aplikasi adalah "Development Methodology Demand"). Pencocokan diperluas, dan bila masih gagal, catatan menyebut nama terdekat serta `DEFECT_DEMAND_FIELD_ID` dapat diisi.
- **A26.** Pilihan Jira Task tetap ada di dalam form filter (selain tanggal, Priority, dan Status) agar kemampuan filter per Jira Task tidak hilang.
- **A27.** Pratinjau lampiran memakai pengunduhan berautentikasi ke cache; ukuran lampiran besar dapat memakan waktu unduh.
- **A22.** Daftar tiket di halaman hasil dibuat dari tiket yang dibuat dalam sesi form ini untuk Jira Task yang sama. Tiket lain di Jira Task itu tidak ikut tampil di halaman hasil (bisa dilihat di halaman Defect Tracker).
- **A23.** "Filter by All" dibaca sebagai opsi "Semua" pada pilihan Jira Task (dan pada Priority serta Status). Rentang tanggal memakai tanggal Created tiket.
- **A24.** Notifikasi hijau di dalam modal memakai komponen toast sendiri karena snackbar global tidak terlihat di atas Modal.
- **A18.** Opsi "None" pada Demand Metodologi Pengembangan dianggap sebagai nilai kosong bawaan Jira, sehingga tidak dikirim. Bila "None" ternyata opsi nyata di Jira, user menyebutnya dan perilaku disesuaikan.
- **A19.** Demand Metodologi Pengembangan dan Working Months dianggap field select tunggal atau cascading dengan nilai induk (`{ "value": ... }`), seperti Working Months pada Phase 9.
- **A20.** Penghapusan tiket mengikuti izin Jira user. Aplikasi tidak menyembunyikan "Hapus" berdasarkan izin, tetapi menampilkan pesan bila ditolak.
- **A21.** Penyebab gagalnya unggah lampiran pada build sebelumnya belum diketahui pasti (kandidat: `FormData` React Native dengan URI cache, pembatasan gateway, izin lampiran). Perbaikan memakai pengunggah native dan menampilkan status HTTP; bila masih gagal, pesan status itu dipakai untuk diagnosis lanjutan.
- **A13.** Nama Priority di Jira bisa berbeda dari label di form (di capture contoh, Priority berbunyi "Medium Effort - Medium Value"). Aplikasi mencocokkan label form ke daftar Priority Jira (Requirement 17.14). Bila pencocokan salah, user mengisi `jiraName` di `priorityOptions`.
- **A14.** ID field Squad BRImo dicari otomatis lewat nama field. Bentuk nilai `{ "value": "Dawn" }` mengasumsikan field select tunggal. Bila field berbentuk lain (mis. cascading), bentuk nilai disesuaikan setelah user menyebut hasil pengujian.
- **A15.** Pencarian assignee memakai `GET /rest/api/2/user/search?username=<PN>` (Jira Server atau Data Center). PN dianggap sama dengan nama pengguna Jira. Bila pencarian mengembalikan beberapa hasil, semuanya ditampilkan dan user memilih satu.
- **A16.** Aging, Duration, Closed Date, dan Severity tidak ada di form baru. Status tiket diambil dari Jira (Requirement 9).
- **A17.** Alur Defect_Wizard (CSV, link spreadsheet, review satu per satu, draft) tidak dipasang di layar sampai fase berikutnya. Komponen dan logika murninya tidak dihapus.
- **A10.** Build tetap lokal di Windows lewat Gradle (skrip yang sudah ada). `eas build --local` tidak dipakai karena tidak berjalan di Windows.
- **A11.** Keystore dibuat dan dijaga oleh user. Spec ini tidak membuat atau menyimpan keystore.
- **A12.** Kebijakan keamanan BRI untuk mengunggah APK internal ke server Google (Firebase) dicek oleh user sebelum distribusi.
- **A1.** Filter satu Defect_Group memakai `parent = SIT`, sehingga tiket lain di bawah Task SIT yang sama (termasuk yang dibuat di luar aplikasi) ikut tampil. Dua Defect_Group dengan SIT_Task sama menampilkan tiket yang sama.
- **A2.** Field wajib Jira selain Summary, Description, Assignee, Priority, Parent, dan Attachment dikirim lewat `extraFields` yang Anda isi dari ID field.
- **A3.** PN dipakai langsung sebagai nama pengguna Jira. Kolom Assigned to di sheet contoh berisi nama ("Rauf"), jadi PN tetap diisi user saat Review (Requirement 4.7). PN dianggap hanya berisi angka, 5 sampai 12 digit (mis. 90187245). Nilai lain di kolom Assigned to menjadi catatan.
- **A4.** Duration dan Aging didefinisikan di Requirement 5.3. Di sheet contoh keduanya 0 untuk defect yang closed di hari yang sama.
- **A5.** Grafik memakai paling banyak 100 tiket terbaru, bukan seluruh riwayat.
- **A6.** Lampiran lewat multipart `POST /rest/api/2/issue/{key}/attachments` dengan header `X-Atlassian-Token: no-check`.
- **A7.** Severity (1-Critical sampai 4-Low) dipetakan ke Priority Jira lewat `priorityMap`.
- **A8.** Tipe "Defect Task" adalah sub-task di Jira sehingga tiket dibuat dengan `parent`. Bila bukan, Jira menolak dan pesan menyebut parent atau tipe sub-task.
- **A9.** Defect ID unik per Defect_Group, bukan global, mengikuti sheet yang memulai DF-01 per sheet.
