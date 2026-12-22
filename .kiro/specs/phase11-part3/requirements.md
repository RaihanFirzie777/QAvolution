# Requirements Document

## Introduction

Phase 11 Part 3 menambah dua hal. Pertama, pembuat SC Page yang project-nya terhapus dari workspace dapat mengimpor ulang project dari SC Page lewat "Collab - Import From SC Page" tanpa kode, dengan validasi siapa pembuat halaman, dan project dibuat lagi tanpa membuat SC Page baru. Kedua, bagian "Choose product" di Dashboard berubah menjadi satu baris "Select Product" yang membuka halaman pilih produk (logo BRImo, Qita by BRI, BRILink Mobile), lalu tombol Open muncul di samping produk terpilih. Penomoran requirement dilanjutkan dari 19.

Tanpa backend atau server baru. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`.

## Glossary

- **SC_Page**: halaman Confluence "SC - <judul project>" yang menjadi sumber data bersama.
- **Pembuat**: user yang membuat SC_Page.
- **Properti_Halaman**: content property Confluence pada SC_Page (`qav.share`, `qav.collab`, `qav.meta`, `qav.delete`).
- **Produk_Aktif**: produk yang dipilih di Dashboard (`activeProductId`).

## Requirements

### Requirement 19: Import ulang SC Page oleh pembuat

**User Story:** Sebagai pembuat SC Page yang project-nya terhapus dari workspace, saya ingin mengimpor project dari SC Page yang masih ada tanpa membuat SC Page baru.

#### Acceptance Criteria

19.1. WHEN user mengimpor dari link dan SC_Page memiliki Pembuat yang cocok dengan user yang login, THE QAvolution_App SHALL menampilkan pembuat halaman pada pratinjau ("SC Page dibuat oleh <nama> (<PN>)") dan SHALL tidak meminta kode.
19.2. THE Pembuat SHALL ditentukan dengan prioritas: (a) `creatorPn` pada Properti_Halaman `qav.share` bila ada; (b) selain itu, pembuat halaman dari Confluence (riwayat pembuatan halaman, `expand=history`: username atau nama tampilan). Pencocokan dengan user login memakai PN (username) atau nama tampilan, tanpa membedakan huruf besar kecil, spasi, dan aksen.
19.3. IF Pembuat tidak cocok atau tidak dapat ditentukan, THEN THE aturan kode SHALL berlaku seperti Requirement 12.4 (kode wajib dan ditolak bila salah atau halaman belum dibagikan lewat QAvolution). Pembuat halaman tetap ditampilkan pada pratinjau bila diketahui.
19.4. WHEN pembuat mengimpor, THE QAvolution_App SHALL membuat project berstatus Approved sebagai project milik pembuat (bukan Project_Tertaut: `scShared` tidak diset), berisi TC, hasil, dan key Jira Test dari halaman, `scPage`, dan `jiraTestSetKey` dari `qav.meta` bila ada. THE QAvolution_App SHALL tidak membuat SC_Page baru, tidak membuat Test atau Test Set di Jira, dan tidak menulis ke Jira.
19.5. THE pembuat SHALL tercatat sebagai collaborator berperan Pembuat tanpa duplikasi, dan tombol "Bagikan project" SHALL tersedia. Karena kode lokal sudah hilang, THE pembagian berikutnya SHALL membuat kode baru secara otomatis (hash lama di halaman diganti), dan collaborator yang sudah bergabung SHALL tidak terpengaruh.
19.6. IF project dengan `scPage.pageId` yang sama sudah ada di workspace, THEN THE QAvolution_App SHALL membukanya dan tidak membuat duplikat.
19.7. THE penentuan identitas pembuat (normalisasi nama dan PN, pencocokan) SHALL berupa fungsi murni yang diuji, dan teks id dan en SHALL memakai kunci yang identik.

### Requirement 20: Pilih produk lewat halaman Select Product

**User Story:** Sebagai tester, saya ingin memilih produk di halaman tersendiri berisi logo produk, dan tombol Open hanya muncul setelah produk dipilih.

#### Acceptance Criteria

20.1. WHILE belum ada Produk_Aktif, THE bagian "Choose product" di Dashboard SHALL hanya menampilkan satu baris "Klik untuk Select Product" dengan penanda panah, tanpa tombol Open dan tanpa daftar produk.
20.2. WHEN baris itu diketuk, THE QAvolution_App SHALL membuka halaman Select Product yang menampilkan logo dan nama BRImo, Qita by BRI, dan BRILink Mobile.
20.3. WHEN satu produk dipilih, THE QAvolution_App SHALL menyimpannya sebagai Produk_Aktif dan otomatis kembali ke Dashboard tanpa tombol konfirmasi. Back sistem atau tombol kembali SHALL kembali tanpa mengubah pilihan.
20.4. WHILE ada Produk_Aktif, THE baris SHALL menampilkan logo dan nama produk terpilih dengan keterangan "Produk aktif" dan tombol "Open" di sisi kanan. Mengetuk baris SHALL membuka halaman Select Product untuk mengganti produk. Tombol Open SHALL memakai `openProductApp` dengan pesan galat seperti sebelumnya.
20.5. THE produk BRILink Mobile SHALL ditambahkan ke `PRODUCT_APPS` (id `brilink`, nama "BRILink Mobile", `androidPackage` `id.co.bri.brilinkmobile`, `playStoreUrl` `https://play.google.com/store/apps/details?id=id.co.bri.brilinkmobile`, `iosScheme` dan `appStoreUrl` null) dengan logo `assets/logo-brilink.png`, dan paketnya SHALL didaftarkan pada daftar `manifestQueries` di `app.json` agar dapat dideteksi. Produk SHALL ikut muncul di semua tempat yang memakai daftar produk.
20.6. WHEN user menekan "Create Project Manual" tanpa Produk_Aktif, THE QAvolution_App SHALL tetap menampilkan pesan pilih produk, dan setelah produk dipilih di halaman Select Product SHALL melanjutkan membuka form project (perilaku `pendingStart` dipertahankan).
20.7. THE teks id dan en SHALL memakai kunci yang identik, tampilan SHALL mengikuti tema, dan langkah coachmark Dashboard yang menyorot pemilihan produk (`dash.product`) SHALL menyorot baris produk yang baru tanpa merusak tur lain.

## Asumsi dan Pertanyaan Terbuka

- **A13.** Pembuat yang namanya di Confluence berbeda dari nama tampilan aplikasi dan tidak punya kode harus meminta pembagian ulang; tidak ada jalan masuk lewat pengakuan sendiri.
- **A14.** Project yang diimpor ulang oleh pembuat tidak otomatis disinkronkan berkala (sinkronisasi berkala hanya untuk Project_Tertaut), sama seperti project yang dibuat langsung.
- **A15.** Pengguna yang sudah punya Produk_Aktif langsung melihat baris produk terpilih dengan tombol Open setelah pembaruan.
