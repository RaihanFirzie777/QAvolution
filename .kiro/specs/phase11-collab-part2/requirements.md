# Requirements Document

## Introduction

Phase 11 Part 2 melanjutkan fitur kerja bersama project scenario lewat halaman SC Confluence (Requirement 1 sampai 11 sudah diimplementasikan dan lulus tes). Part 2 menambah kode pengaman pada link bagikan, daftar collaborator, Doc Trasher (hapus Test massal dalam Test Set), penghapusan project In Progress dengan persetujuan collaborator, Pusat Bantuan, coachmark fitur baru, dan perubahan nama tombol import. Penomoran requirement dilanjutkan dari 12.

Tanpa backend atau server baru. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`.

## Glossary

- **SC_Page**: halaman Confluence "SC - <judul project>" yang menjadi sumber data bersama.
- **Project_Tertaut**: project dengan `scShared` true, yaitu project yang ditautkan ke SC_Page milik pembuat lain.
- **Pembuat**: user yang membuat SC_Page (project dengan `scPage` dan bukan `scShared`).
- **Properti_Halaman**: content property Confluence pada SC_Page (`qav.share`, `qav.collab`, `qav.meta`, `qav.delete`).
- **Link_Bagikan**: link SC_Page diikuti kode dan PN pembuat: `<link SC>#QAV<kode>.<PN>`.

## Requirements

### Requirement 12: Kode pengaman pada link bagikan

**User Story:** Sebagai pembuat project, saya ingin hanya orang yang saya beri link beserta kode yang bisa mengimpor project saya ke aplikasi.

#### Acceptance Criteria

12.1. WHEN Pembuat menekan "Bagikan project" atau salin link, THE QAvolution_App SHALL membuat kode acak 6 digit (sekali, disimpan di HP Pembuat), menyimpan hash berbumbu (salt) kode itu dan info Pembuat (PN dan nama) sebagai Properti_Halaman `qav.share`, dan menambahkan kode serta PN Pembuat pada link yang dibagikan dengan bentuk `<link SC>#QAV<kode>.<PN>`.
12.2. THE kode SHALL hanya dipakai untuk import ke aplikasi QAvolution. Akses ke SC_Page lewat link Confluence tanpa kode SHALL tidak berubah dan tidak diperiksa.
12.3. THE hash kode SHALL dihitung di aplikasi (SHA-256 murni tanpa paket baru), dan kode asli SHALL tidak pernah ditulis ke Confluence, Jira, atau log.
12.4. WHEN user mengimpor dari link, THE QAvolution_App SHALL mengambil kode dari bagian `#QAV...` link. IF kode tidak ada, THEN THE layar import SHALL meminta kode 6 digit. IF kode tidak cocok dengan hash di halaman, THEN THE import SHALL ditolak dengan pesan "Kode tidak sesuai". IF halaman belum punya properti `qav.share`, THEN THE import SHALL ditolak dengan pesan "Link ini belum dibagikan lewat QAvolution".
12.5. THE Project_Tertaut SHALL tidak dapat membagikan link; tombol bagikan SHALL diganti petunjuk "Hanya pembuat project yang dapat membagikan".
12.6. THE Pembuat SHALL dapat membuat kode baru ("Buat kode baru"); kode lama SHALL langsung tidak berlaku untuk import berikutnya, dan collaborator yang sudah bergabung SHALL tidak terpengaruh.
12.7. THE pembuatan kode, hash, penyusunan, dan penguraian link SHALL berupa fungsi murni yang diuji (vektor uji SHA-256, round-trip link).

### Requirement 13: Daftar collaborator dan siapa yang mengubah SC Page

**User Story:** Sebagai anggota project, saya ingin melihat siapa saja yang berkolaborasi dan siapa yang mengubah SC Page.

#### Acceptance Criteria

13.1. WHEN user berhasil mengimpor project, THE QAvolution_App SHALL mencatat dirinya (PN, nama, waktu bergabung) di Properti_Halaman `qav.collab`; Pembuat SHALL tercatat saat pertama kali membagikan link. Penulisan memakai percobaan ulang konflik versi (maksimum 3 kali).
13.2. THE Detail project untuk project yang punya SC_Page SHALL menampilkan dropdown "Collaborator" berisi Pembuat dan semua collaborator (nama, PN, peran Pembuat atau Collaborator, waktu bergabung).
13.3. THE dropdown SHALL juga menampilkan, per orang, kapan terakhir orang itu mengubah SC_Page dan jumlah perubahannya, diambil dari riwayat versi halaman Confluence (pengubah dicocokkan dengan nama atau username Confluence). IF riwayat tidak dapat dibaca, THEN THE dropdown SHALL tetap tampil tanpa informasi pengubah dan SHALL menampilkan pengubah terakhir halaman bila tersedia.
13.4. THE daftar collaborator SHALL diperbarui oleh pembacaan berkala yang sudah ada dan disimpan di project sebagai cache opsional (`STATE_VERSION` tetap 2).

### Requirement 14: Doc Trasher, hapus Test massal dalam Test Set

**User Story:** Sebagai tester, saya ingin menghapus banyak Test dalam Test Set sekaligus, karena sekarang Test harus dihapus satu per satu.

#### Acceptance Criteria

14.1. THE Profile SHALL memiliki submenu "Doc Trasher". User memasukkan "Link Jira Xray Epic" (divalidasi seperti form project) dan PAT Jira SHALL tersedia.
14.2. WHEN link valid, THE QAvolution_App SHALL mencari Test Set di bawah epic itu (JQL `"Epic Link" = <KEY> AND issuetype = "Test Set"`) dan menampilkan daftar (key, judul, jumlah Test). User memilih satu atau lebih Test Set.
14.3. THE user SHALL memilih opsi "Hapus Test saja" atau "Hapus Test + Test Set". Penghapusan SHALL selalu menghapus semua Test dalam Test Set (JQL `issue in testSetTests("<KEY>")`) lebih dulu, dan Test Set hanya dihapus setelah semua Test-nya terhapus bila opsi kedua dipilih.
14.4. BEFORE menghapus, THE QAvolution_App SHALL menampilkan ringkasan (jumlah Test dan Test Set) dan meminta user mengetik "HAPUS". Penghapusan SHALL berjalan bertahap (konkurensi kecil), menampilkan progres, dapat dihentikan, dan melaporkan jumlah berhasil, gagal, dan sudah tidak ada. Kegagalan satu Test SHALL tidak menghentikan sisanya, kecuali kegagalan PAT atau izin yang menghentikan seluruh proses.
14.5. THE Test Set SHALL tidak dihapus bila masih ada Test yang gagal terhapus. IF terjadi kegagalan, THEN THE user SHALL dapat mengulang untuk sisanya.
14.6. THE izin hapus SHALL mengikuti izin Jira user; aplikasi SHALL tidak menyembunyikan aksi berdasarkan izin dan menampilkan pesan jika ditolak. Teks id dan en kunci identik.

### Requirement 15: Hapus project In Progress dengan persetujuan collaborator

**User Story:** Sebagai anggota project, saya ingin menghapus project bersama hanya bila semua collaborator setuju.

#### Acceptance Criteria

15.1. WHEN user menghapus project berstatus In Progress (Approved), THE QAvolution_App SHALL menampilkan pilihan: "Hapus di workspace saya saja" (menghapus project lokal tanpa menyentuh Jira dan Confluence), "Hapus semua (Test, Test Set, SC Page)", atau Batal.
15.2. WHEN "Hapus semua" dipilih dan project punya collaborator lain, THE QAvolution_App SHALL membuat permintaan hapus (`qav.delete`: id, pengaju, waktu, kedaluwarsa 7 hari, daftar persetujuan per collaborator) di Properti_Halaman. Collaborator mana pun (termasuk Pembuat) dapat mengajukan.
15.3. WHEN user lain yang berkolaborasi membuka aplikasi atau berada di Dashboard, Workspace, atau halaman project tertaut, THE QAvolution_App SHALL menampilkan notifikasi di dalam aplikasi ("<nama> mengajukan hapus project <judul>") dengan aksi Setujui atau Tolak. Pengecekan SHALL berjalan saat aplikasi aktif (awal buka, ganti tab, dan tiap 30 detik); tidak ada notifikasi saat aplikasi tertutup.
15.4. IF semua collaborator (termasuk Pembuat) menyetujui, THEN THE HP pengaju SHALL menampilkan "Semua setuju, hapus sekarang?" dan, setelah dikonfirmasi, menghapus dalam urutan: semua Test, Test Set, SC_Page, lalu project lokal. IF satu collaborator menolak, THEN THE permintaan SHALL dibatalkan dan pengaju diberi tahu. IF permintaan kedaluwarsa, THEN THE permintaan SHALL dibatalkan dengan pesan.
15.5. THE penghapusan SHALL berhenti pada kegagalan pertama dan melaporkan apa yang sudah terhapus dan apa yang belum; mengulang SHALL aman (item yang sudah tidak ada dianggap berhasil). Test yang tidak punya key tercatat SHALL dilewati dengan keterangan.
15.6. WHEN SC_Page sudah terhapus, THE HP collaborator lain SHALL menampilkan "Project dihapus oleh <nama>" dan menawarkan menghapus salinan lokalnya; sinkronisasi SHALL berhenti tanpa galat.
15.7. IF project tidak punya collaborator lain, THEN THE "Hapus semua" SHALL berjalan setelah dialog konfirmasi tanpa persetujuan.
15.8. THE key Test dan Test Set SHALL dicatat di Properti_Halaman (`qav.meta`) oleh Pembuat agar pengaju yang bukan Pembuat dapat menghapusnya. Logika persetujuan (pembuatan permintaan, keputusan, status pending, approved, rejected, expired) SHALL berupa fungsi murni yang diuji.

### Requirement 16: Pusat Bantuan di Profile

**User Story:** Sebagai pengguna, saya ingin panduan pemakaian QAvolution di dalam aplikasi, termasuk template spreadsheet yang benar.

#### Acceptance Criteria

16.1. THE Profile SHALL memiliki submenu "Pusat Bantuan" yang membuka layar berisi bagian yang dapat dibuka satu per satu (satu terbuka sekaligus): Memulai (login, PAT Jira dan Confluence), Membuat project (manual dan Generate Project), Template spreadsheet, Kolaborasi (bagikan, kode, import, collaborator), Defect Tracker, Evidence dan pengiriman, Doc Trasher, Hapus project dan persetujuan, serta Tanya jawab singkat.
16.2. THE bagian Template spreadsheet SHALL menampilkan link template `https://docs.google.com/spreadsheets/d/1Bp0mZ_Ks7AI0q1G3REiD-iE-0ZQFUK-8tvuw5RIhoO8/edit?gid=520997969#gid=520997969` dengan tombol "Buka template" dan "Salin link", serta daftar kolom wajib (Test Scenario ID, Function, deskripsi, Expected, Steps, Test Data) dan petunjuk bahwa sheet harus dibagikan "Siapa saja yang memiliki link".
16.3. THE link template SHALL disimpan sebagai konstanta (`constants/help.ts`) agar mudah diganti.
16.4. THE teks SHALL dua bahasa (id dan en, kunci identik), mengikuti tema, dan memiliki label aksesibilitas. Tanpa paket baru.

### Requirement 17: Coachmark fitur baru

**User Story:** Sebagai pengguna, saya ingin dipandu ke fitur dan submenu baru.

#### Acceptance Criteria

17.1. THE QAvolution_App SHALL menampilkan coachmark "Fitur baru" untuk menu utama yang punya fitur baru: Dashboard (tombol "Collab - Import From SC Page") dan Profile ("Pusat Bantuan" dan "Doc Trasher"). Pengguna yang sudah menyelesaikan tur lama (penanda `v1`) hanya melihat langkah fitur baru sekali (penanda `qavolution.coach.<menu>.v2`); pengguna baru melihat tur lengkap yang sudah memuat fitur baru dan penanda `v2` ikut disimpan.
17.2. THE submenu dan layar baru SHALL memiliki tur mini sendiri saat pertama kali dibuka (penanda per layar): Pusat Bantuan, Doc Trasher, Collab - Import From SC Page, dan Detail project untuk project tertaut atau Pembuat (dropdown Collaborator, tombol Bagikan project, dan Hapus project).
17.3. THE setiap tur SHALL berisi 3 sampai 4 langkah dengan sorotan tepat pada elemennya, mengikuti infrastruktur coachmark yang ada (sorotan dibatasi ke area aman, tab bar tetap terlihat, back sistem menutup tur, penanda per perangkat, tahan galat penyimpanan).
17.4. THE teks langkah SHALL dua bahasa (id dan en, kunci identik). Tur SHALL tidak tampil bersamaan dengan dialog, overlay, atau notifikasi persetujuan yang sedang terbuka.

### Requirement 18: Nama tombol import

**User Story:** Sebagai pengguna, saya ingin nama tombol import yang jelas.

#### Acceptance Criteria

18.1. THE tombol di Dashboard yang sebelumnya "Import dari Link" ("Import from Link") SHALL berjudul "Collab - Import From SC Page" pada bahasa Indonesia dan Inggris, dan judul layar import SHALL memakai istilah yang sama. Teks bantuan, coachmark, dan Pusat Bantuan yang menyebutnya SHALL ikut disesuaikan.

## Asumsi dan Pertanyaan Terbuka

- **A8.** Kode 6 digit mencegah import lewat aplikasi bagi pihak yang hanya punya link Confluence. Siapa pun yang punya akses baca ke halaman di Confluence tetap bisa membukanya langsung; pembatasan sesungguhnya diatur lewat izin Confluence.
- **A9.** Hash kode (SHA-256 berbumbu) tersimpan di properti halaman. Kode 6 digit hanya 1 juta kemungkinan, sehingga pihak yang bisa membaca properti dan paham teknis dapat menebaknya di luar aplikasi.
- **A10.** Notifikasi persetujuan hanya di dalam aplikasi, tanpa push dan tanpa paket baru. Penerima baru melihatnya saat membuka aplikasi.
- **A11.** Pengajuan hapus dapat dibuat oleh collaborator mana pun, dan penghapusan dijalankan oleh HP pengaju setelah semua setuju. Izin hapus Jira dan Confluence mengikuti izin user itu; bila ditolak, proses berhenti dan melaporkan.
- **A12.** Penelusuran pengubah SC_Page memakai riwayat versi halaman Confluence (endpoint versi; bila tidak tersedia, hanya pengubah terakhir halaman). Pencocokan ke collaborator memakai nama tampilan atau username Confluence.
