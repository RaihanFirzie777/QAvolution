# Requirements Document

## Introduction

Phase 11 Part 4 menambah Floating Action Button (FAB) di tab Workspace dengan dua aksi: Doc Trasher dan SQA Generate. Doc Trasher dipindah dari menu Profile ke FAB. SQA Generate membuat Jira Xray Epic, Test Set, dan Test untuk halaman SC yang belum punya Jira, menulis key-nya kembali ke halaman SC, lalu menawarkan pembuatan project di Workspace atau cukup Jira saja. Pusat Bantuan mendapat bagian SQA Generate dan coachmark untuk setiap bagian. Penomoran requirement dilanjutkan dari 25.

Tanpa backend atau server baru. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`.

## Glossary

- **SC_Page**: halaman Confluence "SC - <judul project>" yang memuat tabel test case.
- **FAB**: tombol melayang bulat di kanan bawah tab Workspace, tepat di atas tab bar.
- **Menu_FAB**: daftar aksi kecil yang terbuka dari FAB.
- **SQA_Generate**: fitur pembuatan Epic, Test Set, dan Test Jira dari SC_Page.
- **Project_Key_SQA**: kunci project Jira tempat Epic, Test Set, dan Test dibuat, contoh `SQABRIMO26`. Bentuknya `SQA` + kode produk + dua digit tahun.
- **Halaman_Ber_SQA**: SC_Page yang sudah punya key Jira Test pada minimal satu test case, atau key Test Set di properti `qav.meta`.

## Requirements

### Requirement 25: FAB Workspace dan pemindahan Doc Trasher

**User Story:** Sebagai tester, saya ingin aksi Doc Trasher dan SQA Generate tersedia di satu tombol melayang di Workspace.

#### Acceptance Criteria

25.1. THE tab Workspace SHALL menampilkan FAB di kanan bawah, di atas tab bar, tanpa menutupi tab bar. FAB SHALL tidak tampil saat sub-layar (Doc Trasher, SQA Generate, Detail project) terbuka.
25.2. WHEN FAB diketuk, THE Menu_FAB SHALL terbuka berisi dua item: "Doc Trasher" dan "SQA Generate". Ketuk FAB lagi, ketuk di luar menu, atau tombol back sistem SHALL menutupnya. Menu_FAB SHALL dirender di dalam layar Workspace (bukan Modal) dengan zIndex di bawah overlay coachmark.
25.3. THE item "Doc Trasher" SHALL membuka layar Doc Trasher yang ada sebagai sub-layar Workspace, dan back SHALL kembali ke Workspace. THE item "SQA Generate" SHALL membuka layar SQA Generate. Setiap pilihan SHALL menutup Menu_FAB.
25.4. THE menu Profile SHALL tidak lagi menampilkan Doc Trasher. Teks bantuan dan coachmark yang menyebut Doc Trasher di Profile SHALL disesuaikan agar menyebut FAB Workspace.
25.5. THE teks id dan en SHALL memakai kunci yang identik dan tampilan SHALL mengikuti tema.

### Requirement 26: Pembuatan Epic di Jira

**User Story:** Sebagai tester, saya ingin aplikasi membuat Jira Xray Epic untuk halaman SC yang belum punya Jira.

#### Acceptance Criteria

26.1. THE klien Jira SHALL menyediakan `createEpic({ projectKey, summary, workingMonths })` yang membuat issue bertipe Epic di project itu lewat `POST /rest/api/2/issue` dan mengembalikan key Epic.
26.2. SEBELUM membuat Epic, THE klien Jira SHALL membaca field wajib Epic project itu dari createmeta (`/rest/api/2/issue/createmeta/{projectKey}/issuetypes/{issueTypeId}`, dengan cadangan `/rest/api/2/issue/createmeta?projectKeys=...&issuetypeNames=Epic&expand=projects.issuetypes.fields`) dan mengisi summary, Epic Name (sama dengan summary), serta Working Months bila wajib.
26.3. IF ada field wajib Epic lain yang tidak bisa diisi aplikasi, THEN createEpic SHALL gagal tanpa request tulis dengan pesan yang menyebut nama field tersebut.
26.4. IF project key tidak valid, project tidak ditemukan, atau tipe Epic tidak tersedia, THEN createEpic SHALL gagal dengan pesan yang jelas. Project key tidak valid SHALL ditolak tanpa request. Pesan SHALL tidak pernah memuat PAT.

### Requirement 27: SQA Generate

**User Story:** Sebagai tester, saya ingin cukup menempel link halaman SC untuk membuat Epic, Test Set, dan Test di Jira.

#### Acceptance Criteria

27.1. THE layar SQA Generate SHALL menerima link SC_Page (dengan tombol Tempel) dan Project_Key_SQA. Project_Key_SQA SHALL terisi otomatis dari produk aktif dan tahun berjalan (BRImo 2026 menjadi `SQABRIMO26`) dan dapat diubah user. Produk project SHALL dapat dipilih, dengan bawaan produk aktif.
27.2. WHEN Generate ditekan, THE aplikasi SHALL membaca SC_Page beserta test case-nya. IF halaman tidak terbaca, tidak memuat test case, atau merupakan Halaman_Ber_SQA, THEN aplikasi SHALL menolak dengan pesan yang sesuai tanpa menulis apa pun ke Jira atau Confluence.
27.3. THE judul Epic SHALL berupa judul SC_Page tanpa awalan "SC - ". THE aplikasi SHALL membuat satu Test per test case halaman (nama, langkah, expected result, Working Months bulan berjalan) dengan format Test yang sudah dipakai alur Approve.
27.4. THE urutan langkah SHALL: createEpic, createTestSet (`TS - <judul>`), linkIssueToEpic, createTestIssue untuk setiap test case, tulis Jira macro per test case ke SC_Page, lalu tulis key Epic, Test Set, dan Test ke `qav.meta`.
27.5. THE layar SHALL menampilkan progres per langkah. IF satu langkah gagal, THEN layar SHALL menampilkan key yang sudah dibuat dan langkah yang gagal, dan tombol "Coba lagi" SHALL melanjutkan dari key yang sudah dibuat tanpa membuat Epic, Test Set, atau Test ganda.
27.6. THE fitur SHALL memerlukan PAT Jira dan akses edit Confluence. IF PAT Jira belum tersimpan, THEN layar SHALL menampilkan pesan yang mengarahkan ke Profile tanpa request.
27.7. THE penulisan ke SC_Page SHALL memakai mekanisme versi halaman dan percobaan ulang yang sudah ada dan SHALL tidak mengubah isi test case selain sel Jira.

### Requirement 28: Pilihan hasil SQA Generate

**User Story:** Sebagai tester, saya ingin memilih apakah hasil SQA Generate juga dibuatkan project di Workspace.

#### Acceptance Criteria

28.1. WHEN semua langkah berhasil, THE layar SHALL menampilkan ringkasan (key Epic, key Test Set, jumlah Test, dan tautan Jira) dengan dua tombol: "Buat project di Workspace" dan "Selesai (Jira saja)".
28.2. THE tombol "Buat project di Workspace" SHALL membuat project milik pengguna (status Approved, tanpa `scShared`) dari SC_Page dengan test case, hasil, `jiraEpicKey`, `jiraTestSetKey`, `jiraTestKeys`, `jiraTestSetLinked` true, dan `jiraScPagePatched` true, tanpa membuat SC_Page atau Test baru. Project dengan `scPage.pageId` yang sama yang sudah ada SHALL dibuka dan tidak digandakan.
28.3. THE tombol "Selesai (Jira saja)" SHALL menutup layar tanpa membuat project.
28.4. THE teks id dan en SHALL memakai kunci yang identik.

### Requirement 29: Coachmark Workspace, Profile, dan SQA Generate

**User Story:** Sebagai pengguna, saya ingin tur menjelaskan FAB dan layar SQA Generate.

#### Acceptance Criteria

29.1. THE tur lengkap Workspace SHALL memuat langkah FAB (`ws.fab`) dan tetap 3 sampai 4 langkah. Tur ini SHALL tidak membuka Menu_FAB.
29.2. THE tur mini Menu_FAB (penanda `qavolution.coach.workspace.fab.v1`) SHALL berjalan sekali saat FAB pertama kali diketuk dan menyorot item Doc Trasher dan SQA Generate. Selama tur berjalan, FAB dan item SHALL tidak merespons ketukan, dan menu SHALL tertutup saat tur selesai, dilewati, atau ditutup dengan back.
29.3. THE tur Profile SHALL tidak lagi memuat `prof.trasher`. THE tur "Fitur baru" Profile SHALL tetap 3 langkah.
29.4. THE tur mini layar SQA Generate (`sqaGenerate`, 3 langkah) SHALL menyorot kolom link SC_Page, kolom Project_Key_SQA, dan tombol Generate.
29.5. THE teks langkah SHALL dua bahasa dengan kunci identik. Tur SHALL tidak mulai saat dialog, overlay, atau banner persetujuan terbuka.

### Requirement 30: Pusat Bantuan

**User Story:** Sebagai pengguna, saya ingin setiap bagian Pusat Bantuan dijelaskan coachmark, termasuk SQA Generate.

#### Acceptance Criteria

30.1. THE Pusat Bantuan SHALL memuat bagian SQA Generate (fungsi, syarat halaman, dan dua pilihan hasil) dalam dua bahasa.
30.2. SETIAP bagian Pusat Bantuan SHALL punya sasaran coachmark.
30.3. THE Pusat Bantuan SHALL memakai dua tur mini berurutan: `help` (lima bagian pertama) dan `helpMore` (bagian sisanya), dengan penanda terpisah. `helpMore` SHALL mulai setelah `help` selesai atau dilewati, atau saat layar dibuka bila `help` sudah pernah dilihat. Kedua tur ini SHALL maksimum 5 langkah; tur lain tetap 3 sampai 4 langkah.

## Asumsi dan Pertanyaan Terbuka

- **A18.** Kode produk BRImo adalah `BRIMO` (dari project `SQABRIMO26` di Jira). Qita (`QITA`) dan BRILink Mobile (`BRILINK`) adalah tebakan; kolom Project_Key_SQA tetap dapat diubah.
- **A19.** SQA Generate dapat dipakai siapa saja yang punya PAT Jira dan akses edit halaman. Project yang dibuat diberi peran Pembuat bagi pengguna itu.
- **A20.** Field wajib Epic di Jira BRI belum terverifikasi. Perilaku nyata hanya teruji setelah uji coba di Jira.
- **A21.** Panjang maksimum project key Jira tidak diketahui. Validasi lokal hanya pola `^[A-Z][A-Z0-9_]{1,29}$`; keberadaan project dicek lewat createmeta.
