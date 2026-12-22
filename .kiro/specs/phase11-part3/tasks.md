# Implementation Plan: Phase 11 Part 3, import ulang pembuat dan pilih produk

## Overview

Dua perubahan: pembuat dapat mengimpor ulang project dari SC Page tanpa kode, dan Dashboard memakai halaman Select Product. Logika murni dikerjakan dan diuji lebih dulu. Semua kode di `QAvolution/src`. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest lulus.

## Tasks

- [ ] 27. Import ulang SC Page oleh pembuat
  - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_
  - [ ] 27.1 Tambah `getPageCreator(baseUrl, auth, pageId)` di `services/confluence.ts` (`ConfluenceClient`; GET `/rest/api/content/{id}?expand=history` dan baca `history.createdBy` dengan displayName, username, userKey serta `history.createdDate`; toleran terhadap respons tanpa field itu) dan stub di semua fake klien pada tes. Buat `utils/creatorIdentity.ts` (fungsi murni): `normalizeIdentity`, `matchesUser({ pn, name }, candidate)` (PN atau nama tampilan, tanpa beda huruf, spasi, aksen), dan `resolveCreator({ shareCreator, historyCreator })` (prioritas `qav.share` lalu riwayat) dengan tes properti fast-check. Perluas `services/scCollab.ts` dengan `readPageCreator(input, deps)` yang menggabungkan `qav.share` dan `getPageCreator`. Tes dengan klien palsu: properti ada, properti tidak ada tetapi riwayat ada, keduanya tidak ada, galat jaringan atau izin.
    - _Requirements: 19.2, 19.3, 19.7_
  - [ ] 27.2 Ubah alur import (`utils/sharedImport.ts`, `screens/scenario/ScenarioShareImportScreen.tsx`, `store/scenarioSharedImport.ts`, `StoreProvider.tsx`): setelah halaman terbaca, tentukan pembuat dengan `readPageCreator`. Bila cocok dengan user login (`matchesUser`), lewati kode, tampilkan "SC Page dibuat oleh <nama> (<PN>)" pada pratinjau, dan buat project sebagai milik pembuat (`scShared` tidak diset, `scPage`, TC, hasil, `jiraTestKeys` dari halaman, `jiraTestSetKey` dari `qav.meta`, status Approved) tanpa membuat SC Page atau Test Jira baru dan tanpa menulis ke Jira; catat pembuat sebagai collaborator berperan Pembuat tanpa duplikasi. Bila tidak cocok atau tidak diketahui, aturan kode lama berlaku dan pembuat tetap ditampilkan bila diketahui. Project dengan `scPage.pageId` sama yang sudah ada dibuka tanpa duplikat. Pastikan "Bagikan project" pada project hasil impor ulang membuat kode baru otomatis (`ensureShareMeta` menghasilkan `needsRotate` lalu `rotateShareCode`). Teks id dan en identik. Tes murni dan sumber, termasuk kasus pembuat cocok tanpa kode, tidak cocok tanpa kode ditolak, tidak diketahui, dan tanpa duplikasi.
    - _Depends on: 27.1_
    - _Requirements: 19.1, 19.3, 19.4, 19.5, 19.6, 19.7_

- [ ] 28. Pilih produk lewat halaman Select Product
  - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7_
  - [ ] 28.1 Tambahkan produk BRILink Mobile: entri `brilink` di `PRODUCT_APPS` (`constants/config.ts`: nama "BRILink Mobile", `androidPackage` `id.co.bri.brilinkmobile`, `playStoreUrl` `https://play.google.com/store/apps/details?id=id.co.bri.brilinkmobile`, `iosScheme` dan `appStoreUrl` null), logo di `constants/productLogos.ts` (`require('../../assets/logo-brilink.png')`, berkas sudah ada), dan daftarkan `id.co.bri.brilinkmobile` pada `manifestQueries.package` di `app.json` (pertahankan entri lain). Periksa semua tempat yang bergantung pada daftar produk (chip produk di form project dan impor, sprint, workspace, validasi `productId` di store dan `workspaceStorage`, nama produk di RunCard dan Detail project) dan tes yang menegaskan jumlah atau isi `PRODUCT_APPS` lalu perbarui. Tes: produk baru ada, logo tersedia, paket terdaftar di `app.json`.
    - _Requirements: 20.5, 20.7_
  - [ ] 28.2 Buat layar `SelectProductScreen` (props `onSelect(id)`, `onBack`) yang menampilkan kartu logo dan nama untuk tiap produk (logo besar, ketukan memilih, pilihan aktif ditandai) dan memanggil `onSelect` tanpa tombol konfirmasi; ubah bagian "Choose product" di `DashboardScreen.tsx`: tanpa produk aktif satu baris "Klik untuk Select Product" dengan panah (tanpa Open), dengan produk aktif logo, nama, keterangan "Produk aktif", dan tombol Open di kanan (`openProductApp` dan pesan galat yang ada) serta ketukan baris membuka layar pilih untuk mengganti. Hubungkan navigasi lewat pola layar overlay yang ada (state lokal di Dashboard atau `MainTabNavigator`, `useBackClosable`), simpan pilihan lewat `setActiveProduct`, otomatis kembali ke Dashboard, dan pertahankan perilaku `pendingStart` ("Create Project Manual" tanpa produk: setelah memilih lanjut membuka form). Pertahankan `CoachTarget` `dash.product` pada baris produk (sesuaikan teks langkah coachmark Dashboard di `locales/coachmark.ts` id dan en dan tes coachSteps/coachTargets) dan jangan merusak target lain. Teks id dan en identik di locale dashboard. Tes murni dan sumber: dua keadaan baris, auto kembali setelah memilih, Open hanya dengan produk aktif, back tanpa mengubah pilihan, pendingStart.
    - _Depends on: 28.1_
    - _Requirements: 20.1, 20.2, 20.3, 20.4, 20.6, 20.7_

- [ ] 29. Verifikasi akhir Part 3
  - _Requirements: 19.4, 20.5_
  - [ ] 29.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, `STATE_VERSION` tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah (tanpa paket baru), tidak ada berkas sementara di repo.
    - _Depends on: 27.2, 28.2_
    - _Requirements: 19.4, 20.5_

## Notes

- Tidak ada backend. Halaman SC Confluence dan properti halamannya tetap satu-satunya sumber data bersama.
- Build APK dikerjakan user. Perilaku di perangkat belum diuji sampai build.

## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["27.1", "28.1"] },
    { "id": 1, "tasks": ["27.2", "28.2"] },
    { "id": 2, "tasks": ["29.1"] }
  ]
}
```
