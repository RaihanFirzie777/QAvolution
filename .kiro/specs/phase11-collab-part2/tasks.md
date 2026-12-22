# Implementation Plan: Phase 11 Part 2, Kolaborasi lanjutan

## Overview

Menambah kode pengaman link bagikan, daftar collaborator, Doc Trasher, penghapusan project dengan persetujuan, Pusat Bantuan, dan coachmark fitur baru. Logika murni dikerjakan dan diuji lebih dulu, lalu layanan, store, dan UI. Semua kode di `QAvolution/src`. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest lulus.

## Tasks

- [x] 19. Kode pengaman link: logika murni dan layanan properti halaman
  - _Requirements: 12.1, 12.3, 12.7, 13.1, 13.4_
  - [x] 19.1 Buat `utils/shareCode.ts` (fungsi murni): `generateShareCode()` (6 digit; `crypto.getRandomValues` bila ada, selain itu cadangan), `generateSalt()`, `sha256Hex(text)` (SHA-256 murni tanpa paket baru), `hashShareCode(code, salt)`, `verifyShareCode(code, salt, hash)`, `buildShareLink(scUrl, code, pn)` (`<link>#QAV<kode>.<PN>`), dan `parseShareLink(text)` (toleran huruf besar kecil, spasi, dan karakter lebar nol; mengembalikan link tanpa fragmen, kode, dan PN pembuat). Tes: vektor uji SHA-256 (string kosong, "abc", pesan panjang), properti fast-check (kode selalu 6 digit, round-trip build dan parse, verify benar hanya untuk kode yang sama, fragmen tidak mengubah hasil `parseConfluenceFolderUrl` setelah dibuang), dan tidak ada kode asli pada keluaran hash.
    - _Requirements: 12.1, 12.3, 12.7_
  - [x] 19.2 Tambah di `services/confluence.ts` (`ConfluenceClient`): `getContentProperty`, `putContentProperty` (buat bila belum ada, perbarui dengan nomor versi berikutnya), `deleteContentProperty`, `deletePage` (DELETE `/rest/api/content/{id}`), dan `getPageVersions` (riwayat versi: nomor, pengubah, waktu; cadangan `expand=version,history.lastUpdated`). Buat `services/scCollab.ts` dengan properti `qav.share` ({salt, hash, creatorPn, creatorName, createdAt}), `qav.collab` ({members: [{pn, name, role, joinedAt}]}), `qav.meta` ({testSetKey, testKeys}) dan fungsi `ensureShareMeta`, `verifyShareCode`, `registerCollaborator`, `readCollaborators`, `rotateShareCode`, `writeMeta`, semuanya dengan percobaan ulang konflik versi maksimum 3 kali (baca ulang, gabungkan, tulis lagi). Tes dengan klien Confluence palsu: properti belum ada, konflik versi, kode salah, rotasi kode, collaborator ganda tidak diduplikasi.
    - _Depends on: 19.1_
    - _Requirements: 12.1, 12.4, 12.6, 13.1, 13.4, 15.8_

- [x] 20. Bagikan dengan kode, import dengan kode, dan nama tombol
  - _Requirements: 12.1, 12.2, 12.4, 12.5, 12.6, 18.1_
  - [x] 20.1 Ubah "Bagikan project" dan salin link: hanya untuk pembuat (project dengan `scPage` dan bukan `scShared`); pertama kali membuat kode (`Project.shareCode` opsional di HP, sanitasi di `workspaceStorage`, `STATE_VERSION` tetap 2), menulis hash dan info pembuat serta key Test dan Test Set ke properti halaman, dan menyusun link `<link SC>#QAV<kode>.<PN>` dengan tombol "Buat kode baru". Project tertaut menampilkan petunjuk "Hanya pembuat project yang dapat membagikan". Ubah layar import: baca kode dan PN dari link, minta kode bila tidak ada, verifikasi terhadap hash halaman, tolak dengan pesan "Kode tidak sesuai" atau "Link ini belum dibagikan lewat QAvolution", dan tampilkan pembuat pada pratinjau. Ganti judul tombol Dashboard dan layar menjadi "Collab - Import From SC Page" (id dan en) beserta teks terkait. Teks id dan en identik. Tes murni dan tes sumber.
    - _Depends on: 19.2_
    - _Requirements: 12.1, 12.2, 12.4, 12.5, 12.6, 18.1_

- [x] 21. Collaborator dan pengubah SC Page
  - _Requirements: 13.1, 13.2, 13.3, 13.4_
  - [x] 21.1 Catat collaborator saat import berhasil dan saat pembuat pertama membagikan (`registerCollaborator`), simpan cache `Project.collaborators` (opsional, sanitasi, `STATE_VERSION` tetap 2) dan perbarui lewat pembacaan berkala yang ada (`syncSharedProject`), termasuk riwayat versi halaman untuk menghitung terakhir mengubah dan jumlah perubahan per orang. Tambahkan dropdown "Collaborator" di `ProjectDetailScreen.tsx` (dan di halaman testing bila muat) berisi nama, PN, peran, waktu bergabung, dan terakhir mengubah SC Page. Fungsi murni pencocokan pengubah versi ke collaborator dengan tes. Teks id dan en identik.
    - _Depends on: 20.1_
    - _Requirements: 13.1, 13.2, 13.3, 13.4_

- [x] 22. Doc Trasher: hapus Test massal dalam Test Set
  - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_
  - [x] 22.1 Tambah di `services/jiraClient.ts`: `searchTestSetsByEpic(epicKey)` (JQL `"Epic Link" = KEY AND issuetype = "Test Set"`), `listTestsInTestSet(testSetKey, startAt, maxResults)` (JQL `issue in testSetTests("KEY")`, paging) dan pakai `deleteIssue` yang ada. Buat `utils/testSetCleanup.ts`: perencanaan (opsi Test saja atau Test + Test Set), penjalan penghapusan bertahap dengan konkurensi kecil (maks. 3), progres, pembatalan, hasil per Test (deleted, notFound, failed), penghentian saat galat PAT atau izin, dan aturan Test Set hanya dihapus bila semua Test terhapus. Tes dengan klien Jira palsu dan properti fast-check (Test Set tidak pernah dihapus sebelum semua Test-nya terhapus).
    - _Requirements: 14.2, 14.3, 14.4, 14.5_
  - [x] 22.2 Tambah submenu "Doc Trasher" di Profile dan layar `DocTrasherScreen`: field "Link Jira Xray Epic" (validasi `jiraEpicLink`), cek PAT Jira, tombol cari, daftar Test Set dengan jumlah Test dan pilihan, opsi "Hapus Test saja" atau "Hapus Test + Test Set", ringkasan, konfirmasi mengetik "HAPUS", progres dengan tombol Hentikan, ringkasan hasil dan tombol ulang untuk yang gagal. Teks id dan en identik, gaya dialog aplikasi (`ConfirmDialog`). Tes sumber dan murni.
    - _Depends on: 22.1, 24.1_
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6_

- [x] 23. Hapus project In Progress dengan persetujuan
  - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8_
  - [x] 23.1 Buat `utils/deleteApproval.ts` (fungsi murni): `createDeleteRequest(members, requester, now)`, `decide(request, pn, decision, now)`, `requestStatus(request, now)` (pending, approved, rejected, expired), `pendingFor(request, pn)`. Buat `services/scDelete.ts`: `requestProjectDelete`, `readDeleteRequest`, `submitDecision` (properti `qav.delete` dengan percobaan ulang konflik versi) dan `executeProjectDeletion(project, deps)` yang menghapus berurutan semua Test (key dari `jiraTestKeys` dan `qav.meta`), Test Set, SC Page (`deletePage`), melewati yang sudah tidak ada, berhenti pada kegagalan pertama dan melaporkan apa yang sudah terhapus. Tes: aturan persetujuan (properti fast-check), kedaluwarsa, penolakan, urutan penghapusan, Test Set dan halaman tidak disentuh bila Test gagal, ulang aman.
    - _Depends on: 19.2, 21.1_
    - _Requirements: 15.2, 15.4, 15.5, 15.8_
  - [x] 23.2 Ubah penghapusan project di `ProjectDetailScreen.tsx` untuk status In Progress: dialog pilihan "Hapus di workspace saya saja", "Hapus semua (Test, Test Set, SC Page)", dan Batal; "Hapus semua" tanpa collaborator lain berjalan setelah konfirmasi, dengan collaborator membuat permintaan dan menampilkan status "Menunggu persetujuan (n dari m)". Buat hook dan komponen `useCollabInbox` serta `DeleteRequestBanner` yang membaca permintaan hapus untuk semua project tertaut milik user saat aplikasi aktif (awal buka, ganti tab ke Dashboard atau Workspace, dan tiap 30 detik), menampilkan notifikasi Setujui atau Tolak, pesan ditolak atau kedaluwarsa untuk pengaju, dialog "Semua setuju, hapus sekarang?" untuk pengaju dengan progres, dan "Project dihapus oleh <nama>" untuk collaborator lain dengan pilihan menghapus salinan lokal. Pasang di `MainTabNavigator.tsx`. Teks id dan en identik. Tes sumber dan murni.
    - _Depends on: 23.1_
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.6, 15.7_

- [x] 24. Pusat Bantuan di Profile
  - _Requirements: 16.1, 16.2, 16.3, 16.4_
  - [x] 24.1 Buat `constants/help.ts` (`HELP_TEMPLATE_URL`) dan layar `HelpCenterScreen` dengan bagian berformat satu terbuka sekaligus (`toggleOpenId`): Memulai, Membuat project, Template spreadsheet (tombol "Buka template" lewat `Linking`, "Salin link" lewat `expo-clipboard`, daftar kolom wajib dari `TEMPLATE_FIELDS`, petunjuk akses "Siapa saja yang memiliki link"), Kolaborasi, Defect Tracker, Evidence dan pengiriman, Doc Trasher, Hapus project dan persetujuan, Tanya jawab. Tambahkan submenu "Pusat Bantuan" di `ProfileScreen.tsx` dan hubungkan navigasinya mengikuti pola layar overlay yang ada. Teks id dan en identik. Tes sumber dan murni.
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

- [x] 25. Coachmark fitur baru
  - _Requirements: 17.1, 17.2, 17.3, 17.4_
  - [x] 25.1 Perluas infrastruktur coachmark: tur "Fitur baru" per menu dengan penanda `qavolution.coach.<menu>.v2` (pengguna yang sudah `v1` hanya melihat langkah baru sekali; pengguna baru melihat tur lengkap dan `v2` ikut disimpan), dan tur mini per layar baru (Pusat Bantuan, Doc Trasher, Collab - Import From SC Page, Detail project untuk pembuat atau Project_Tertaut) dengan penanda per layar. Definisikan langkah (3 sampai 4 per tur) di `constants/coachSteps.ts`, locale `coachmark.ts` (id dan en identik), dan pasang `CoachTarget` pada tombol "Collab - Import From SC Page" di Dashboard, baris "Pusat Bantuan" dan "Doc Trasher" di Profile, serta dropdown Collaborator, tombol Bagikan project, dan Hapus project di Detail project, tanpa merusak tur yang ada atau tata letak. Tur tidak tampil saat dialog, overlay, atau notifikasi persetujuan terbuka. Tes murni dan sumber.
    - _Depends on: 20.1, 21.1, 22.2, 23.2, 24.1_
    - _Requirements: 17.1, 17.2, 17.3, 17.4_

- [x] 26. Verifikasi akhir Part 2
  - _Requirements: 12.3, 15.5_
  - [x] 26.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, `STATE_VERSION` tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah (tanpa paket baru), tidak ada berkas sementara di repo.
    - _Depends on: 25.1_
    - _Requirements: 12.3, 15.5_

## Notes

- Tidak ada backend. Halaman SC Confluence dan properti halamannya adalah satu-satunya sumber data bersama.
- Build APK dikerjakan user. Perilaku di perangkat belum diuji sampai build.

## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["19.1", "22.1", "24.1"] },
    { "id": 1, "tasks": ["19.2", "22.2"] },
    { "id": 2, "tasks": ["20.1"] },
    { "id": 3, "tasks": ["21.1"] },
    { "id": 4, "tasks": ["23.1"] },
    { "id": 5, "tasks": ["23.2"] },
    { "id": 6, "tasks": ["25.1"] },
    { "id": 7, "tasks": ["26.1"] }
  ]
}
```
