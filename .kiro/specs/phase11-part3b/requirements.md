# Requirements Document

## Introduction

Phase 11 Part 3b mengubah bagian "Scenario Projects" di Dashboard menjadi satu tombol "+ New Project ▾" yang membuka menu berisi Manual, Generate, Collab - Join Project, dan Restore From SC Page (Creator). Import yang sebelumnya satu layar dipisah menjadi dua layar dengan aturan berbeda: Collab untuk bergabung ke project orang lain (kode wajib) dan Restore khusus pembuat SC Page yang project-nya terhapus dari workspace. Coachmark Dashboard disesuaikan dan membuka menu secara otomatis. Penomoran requirement dilanjutkan dari 22.

Tanpa backend atau server baru. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`.

## Glossary

- **SC_Page**: halaman Confluence "SC - <judul project>" yang menjadi sumber data bersama.
- **Pembuat**: user yang membuat SC_Page.
- **Project_Tertaut**: project dengan `scShared` true (collaborator).
- **Menu_New_Project**: dropdown kecil di bawah tombol "+ New Project".

## Requirements

### Requirement 22: Tombol "+ New Project" dan menu

**User Story:** Sebagai tester, saya ingin satu tombol "+ New Project" yang membuka pilihan cara membuat project.

#### Acceptance Criteria

22.1. THE bagian "Scenario Projects" di Dashboard SHALL menampilkan judul bagian di kiri dan satu tombol "+ New Project" dengan panah ke bawah di kanan. Tombol lama "Create Project Manual", "Generate Project", dan "Collab - Import From SC Page" SHALL dihapus dari tampilan.
22.2. WHEN tombol diketuk, THE QAvolution_App SHALL menampilkan Menu_New_Project berisi empat item: "Manual", "Generate", "Collab - Join Project", dan "Restore From SC Page (Creator)".
22.3. THE Menu_New_Project SHALL berupa dropdown kecil di bawah tombol yang dirender di dalam layar Dashboard (bukan jendela Modal terpisah), dapat ditutup dengan ketuk di luar menu atau tombol back sistem, dan SHALL tidak tampil bersamaan dengan layar atau overlay lain.
22.4. THE item "Manual" SHALL menjalankan alur "Create Project Manual" yang ada, dan item "Generate" SHALL menjalankan alur "Generate Project" yang ada. IF belum ada produk aktif, THEN "Manual" SHALL menampilkan pesan pilih produk dan membuka layar Select Product, lalu form project terbuka setelah produk dipilih (perilaku `pendingStart`).
22.5. THE item "Collab - Join Project" SHALL membuka layar import mode Collab dan "Restore From SC Page (Creator)" SHALL membuka layar import mode Restore. Setiap pilihan SHALL menutup menu.
22.6. THE teks id dan en SHALL memakai kunci yang identik dan tampilan SHALL mengikuti tema. Teks Pusat Bantuan yang menyebut nama tombol lama SHALL disesuaikan.

### Requirement 23: Dua layar import dengan aturan berbeda

**User Story:** Sebagai pengguna, saya ingin bergabung ke project orang lain dan memulihkan project saya sendiri lewat layar yang terpisah.

#### Acceptance Criteria

23.1. THE layar mode Collab ("Collab - Join Project") SHALL selalu mewajibkan link SC_Page dan kode 6 digit (dari link berkode atau diketik) dan SHALL membuat Project_Tertaut seperti sebelumnya. IF user terbukti Pembuat halaman itu, THEN THE import SHALL ditolak dengan pesan "Anda pembuat halaman ini. Gunakan menu Restore From SC Page (Creator)."
23.2. THE layar mode Restore ("Restore From SC Page (Creator)") SHALL tidak menampilkan kolom kode dan SHALL tidak memeriksa kode. THE import SHALL berhasil hanya bila user terbukti Pembuat halaman (properti `qav.share` `creatorPn`, lalu riwayat pembuatan halaman; pencocokan PN atau nama tanpa membedakan huruf, spasi, dan aksen).
23.3. IF user bukan Pembuat, pembuat tidak dapat ditentukan, atau pembacaan pembuat gagal, THEN THE mode Restore SHALL menolak dengan pesan "Hanya pembuat SC Page yang dapat memakai menu ini." Kode dalam link SHALL diabaikan pada mode Restore, dan tidak ada jalan masuk lewat kode atau pengakuan sendiri.
23.4. WHEN mode Restore berhasil, THE QAvolution_App SHALL membuat project milik pembuat (`scShared` tidak diset) berstatus Approved dengan TC, hasil, dan key Jira Test dari halaman, `jiraTestSetKey` dari `qav.meta` bila ada, tanpa membuat SC_Page atau Test Jira baru dan tanpa menulis ke Jira. Pembuat SHALL tercatat sebagai collaborator berperan Pembuat tanpa duplikasi. Project dengan `scPage.pageId` yang sama yang sudah ada SHALL dibuka dan tidak digandakan.
23.5. THE judul layar SHALL "Collab - Join Project" dan "Restore From SC Page (Creator)" pada kedua bahasa, dengan teks pengantar yang sesuai mode. Pemilihan mode SHALL diteruskan oleh Dashboard lewat alur scenario (dua step terpisah).

### Requirement 24: Coachmark menu New Project

**User Story:** Sebagai pengguna, saya ingin tur Dashboard menunjukkan menu baru dan tiap itemnya.

#### Acceptance Criteria

24.1. THE coachmark SHALL mendukung langkah yang membuka dan menutup Menu_New_Project secara otomatis, sehingga item menu dapat disorot. Menu SHALL tertutup saat tur selesai, dilewati, atau ditutup dengan back sistem.
24.2. THE tur lengkap Dashboard SHALL berisi paling banyak 6 langkah: pilih produk (`dash.product`), tombol New Project (`dash.newProject`), item Manual (`dash.menuManual`), item Generate (`dash.menuGenerate`), item Collab (`dash.menuCollab`), dan item Restore (`dash.menuRestore`). Aturan 3 sampai 4 langkah SHALL tetap berlaku untuk tur lain, dan maksimum 6 langkah SHALL berlaku untuk tur Dashboard.
24.3. THE tur "Fitur baru" Dashboard SHALL berisi 3 langkah: `dash.newProject`, `dash.menuCollab`, dan `dash.menuRestore`, dengan penanda `qavolution.coach.dashboard.v3`. Pengguna yang sudah menyelesaikan versi sebelumnya SHALL melihatnya sekali; pengguna baru melihat tur lengkap dan penanda v1, v2, dan v3 ikut disimpan.
24.4. THE tur mini layar Restore (`restoreImport`, 3 langkah) SHALL ditambahkan dan tur layar Collab (`shareImport`) SHALL disesuaikan. Target lama `dash.createManual`, `dash.generate`, dan `dash.collabImport` SHALL diganti oleh target baru.
24.5. THE teks langkah SHALL dua bahasa (kunci id dan en identik). Tur SHALL tidak mulai saat dialog, overlay, atau banner persetujuan terbuka, dan tidak merusak tata letak atau tur lain.

## Asumsi dan Pertanyaan Terbuka

- **A16.** Menu berupa dropdown inline (bukan Modal) agar dapat diukur dan disorot coachmark; zIndex menu berada di bawah overlay coachmark.
- **A17.** Pengguna yang sebelumnya memakai satu layar import dengan deteksi pembuat otomatis kini harus memilih menu yang sesuai: Collab untuk bergabung, Restore untuk memulihkan project sendiri.
