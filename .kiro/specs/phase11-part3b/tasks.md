# Implementation Plan: Phase 11 Part 3b, menu New Project

## Overview

Mengubah bagian Scenario Projects di Dashboard menjadi satu tombol "+ New Project" dengan menu, memisahkan import menjadi mode Collab dan Restore, dan menyesuaikan coachmark. Logika murni dikerjakan dan diuji lebih dulu. Semua kode di `QAvolution/src`. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest terkait lulus.

## Tasks

- [ ] 30. Dua mode import
  - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5_
  - [ ] 30.1 Ubah `utils/sharedImport.ts`: `previewSharedLink(raw, deps, manualCode, mode)` dengan `mode: 'collab' | 'restore'`. Mode collab: kode selalu wajib dan pembuat yang cocok ditolak dengan pesan "Anda pembuat halaman ini. Gunakan menu Restore From SC Page (Creator)."; bukan pembuat melanjutkan verifikasi kode seperti sekarang. Mode restore: hanya pembuat (`isCreatorOf` true) diterima tanpa kode dan tanpa `verifyShareCode`; bukan pembuat, tidak diketahui, atau galat membaca pembuat ditolak dengan "Hanya pembuat SC Page yang dapat memakai menu ini."; kode dalam link diabaikan. Teks id dan en. Tes murni dan klien palsu untuk semua kombinasi (pembuat, bukan pembuat, tidak diketahui, galat, dengan atau tanpa kode, link berkode di mode restore).
    - _Requirements: 23.1, 23.2, 23.3_
  - [ ] 30.2 Ubah `screens/scenario/ScenarioShareImportScreen.tsx` agar menerima prop `mode`: judul "Collab - Join Project" dan "Restore From SC Page (Creator)", teks pengantar sesuai mode, mode restore menyembunyikan kolom kode, project hasil restore dibuat dengan `asCreator: true` dan hasil collab sebagai Project_Tertaut. Ubah `screens/scenario/ScenarioFlow.tsx` (dan `store/deletion.ts` DeleteLockStep bila perlu) menjadi dua step (`shareImport` untuk collab dan `restoreImport`) dan teruskan mode. Locale scenario.ts id dan en identik. Tes sumber dan murni (judul, kolom kode per mode, asCreator, step flow).
    - _Depends on: 30.1_
    - _Requirements: 23.1, 23.2, 23.4, 23.5_

- [ ] 31. Tombol "+ New Project" dan menu
  - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.6_
  - [ ] 31.1 Ubah `screens/DashboardScreen.tsx` bagian Scenario projects: baris dengan `SectionLabel` di kiri dan tombol "+ New Project" dengan panah di kanan (`CoachTarget` `dash.newProject`), dropdown inline (View absolut di dalam Dashboard, bukan Modal) berisi empat item dengan `CoachTarget` `dash.menuManual`, `dash.menuGenerate`, `dash.menuCollab`, `dash.menuRestore`, backdrop transparan untuk menutup, back sistem menutup lewat `useBackClosable`, zIndex di bawah overlay coachmark. Hapus tiga tombol lama dan `CoachTarget` lamanya (`dash.createManual`, `dash.generate`, `dash.collabImport`). Sambungkan: Manual ke `handleStartScenario` (perilaku `pendingStart` dan layar Select Product dipertahankan), Generate ke `onStartImport`, Collab ke `onStartShareImport('collab')`, Restore ke `onStartShareImport('restore')`; sesuaikan prop dan pemanggil di `navigation/MainTabNavigator.tsx` dan alur scenario. Locale dashboard id dan en identik; sesuaikan teks `help.*` yang menyebut nama tombol lama. Tes sumber dan murni (buka dan tutup menu, backdrop, back sistem, empat handler, pendingStart, kunci i18n).
    - _Depends on: 30.2_
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.6_

- [ ] 32. Coachmark menu baru
  - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5_
  - [ ] 32.1 Perluas infrastruktur coachmark: langkah dapat memiliki aksi `before` dan `after` (mis. buka dan tutup Menu_New_Project lewat konteks yang didaftarkan Dashboard); tur membuka menu otomatis, menutupnya setelah langkah item terakhir dan saat tur selesai, dilewati, atau ditutup. Definisikan langkah di `constants/coachSteps.ts`: tur lengkap Dashboard (maksimum 6: `dash.product`, `dash.newProject`, `dash.menuManual`, `dash.menuGenerate`, `dash.menuCollab`, `dash.menuRestore`) dan tur "Fitur baru" Dashboard 3 langkah (`dash.newProject`, `dash.menuCollab`, `dash.menuRestore`) dengan penanda `qavolution.coach.dashboard.v3` (pengguna lama melihatnya sekali; pengguna baru melihat tur lengkap dan v1, v2, v3 tersimpan; perluas `planTour` dan tesnya). Tambahkan tur mini layar `restoreImport` (3 langkah) dan sesuaikan `shareImport`. Ubah aturan jumlah langkah: 3 sampai 4 untuk tur lain, maksimum 6 untuk tur Dashboard. Locale `coachmark.ts` id dan en identik, teks langkah, dan perbarui tes (planTour, coachSteps, coachTargets, kunci i18n). Tur tidak mulai saat dialog, overlay, atau banner terbuka.
    - _Depends on: 31.1_
    - _Requirements: 24.1, 24.2, 24.3, 24.4, 24.5_

- [ ] 33. Verifikasi akhir Part 3b
  - _Requirements: 22.1, 23.4_
  - [ ] 33.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, `STATE_VERSION` tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah (tanpa paket baru), tidak ada berkas sementara di repo.
    - _Depends on: 32.1_
    - _Requirements: 22.1, 23.4_

## Notes

- Tidak ada backend. Halaman SC Confluence dan properti halamannya tetap satu-satunya sumber data bersama.
- Build APK dikerjakan user. Perilaku di perangkat belum diuji sampai build.

## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["30.1"] },
    { "id": 1, "tasks": ["30.2"] },
    { "id": 2, "tasks": ["31.1"] },
    { "id": 3, "tasks": ["32.1"] },
    { "id": 4, "tasks": ["33.1"] }
  ]
}
```
