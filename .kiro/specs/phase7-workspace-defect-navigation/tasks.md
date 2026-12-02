# Implementation Plan: Phase 7 Workspace, Defect Navigation, dan Hapus

## Overview

Rencana ini menerapkan `requirements.md` dan `design.md` yang sudah disetujui pada kode `QAvolution/src`. Urutan kerja: fungsi murni dan tipe lebih dulu, lalu tes, store, komponen, navigasi, dan keyboard. Verifikasi di perangkat dikerjakan manual di akhir.

Path file di task ini relatif terhadap `c:\Project_Hackathon_Kiro\QAvolution`. Tidak ada perubahan pada `requirements.md` atau `design.md`.

Catatan: task tes tidak diberi tanda `*` karena format task untuk orchestrator adalah `- [ ] N.M Judul`. Semua task tes di bawah wajib dikerjakan.

## Tasks

- [x] 1. Fungsi murni dan tipe
  - Menulis fungsi murni hapus, aturan back, pembatasan hapus, label dropdown, dan guard penghapusan file evidence.
  - _Requirements: 8.1, 8.2, 9.1, 9.7, 13.3, 13.4, 13.5, 14.1, 14.8, 15.1, 15.3, 16.1, 4.2, 4.3_
  - _Design: Logika Hapus (fungsi murni), Aturan Back_Handler, Keputusan Desain D3, D5, D6, D10_

  - [x] 1.1 Create store/deletion.ts helper runsOfProject, evidenceUrisOfRuns, dan projectsNewestFirst di QAvolution/src/store/deletion.ts
    - Tambahkan tipe `Out` yang memakai `Validated` dari `store/scenario.ts`. Tidak mengimpor React atau expo.
    - `evidenceUrisOfRuns` hanya mengambil uri yang lolos `isEvidencePath`, tanpa duplikat, urutan kemunculan dipertahankan.
    - `projectsNewestFirst` memakai `createdAt` terbaru dulu, dengan id menurun sebagai pengikat.
    - _Requirements: 13.4, 13.5, 16.1, 1.4_
    - _Design: Logika Hapus (fungsi murni), Data Models_

  - [x] 1.2 Implement deleteScenarioProject di QAvolution/src/store/deletion.ts
    - Menghapus project, seluruh `scenarioTestCases` milik project, dan seluruh `projectRuns` milik project. Mengembalikan `evidenceUris` dari run yang dihapus.
    - Project tidak ditemukan: state tidak berubah, `result.ok` false, pesan dari `SCENARIO_MESSAGES`.
    - Tidak menambah Activity dan tidak memanggil jaringan.
    - _Depends on: 1.1_
    - _Requirements: 13.3, 13.4, 13.5, 13.6, 16.1, 16.3_
    - _Design: Logika Hapus (fungsi murni), Keputusan Desain D5_

  - [x] 1.3 Implement canDeleteTestCase, DELETE_LOCK_STEPS, dan isDeleteLocked di QAvolution/src/store/deletion.ts
    - `canDeleteTestCase` mengembalikan true hanya bila status project milik test case adalah `Draft`.
    - `DELETE_LOCK_STEPS` berisi `['run', 'confirm']`. `isDeleteLocked` mengembalikan true bila flow terbuka pada project tersebut dan step termasuk daftar itu.
    - _Depends on: 1.2_
    - _Requirements: 14.1, 14.8, 15.1, 15.3_
    - _Design: Logika Hapus (fungsi murni), Keputusan Desain D10, Keputusan yang Perlu Dikonfirmasi nomor 1_

  - [x] 1.4 Create label dropdown helper di QAvolution/src/components/tcDropdownModel.ts
    - Fungsi `formatTcNumber(index)` menghasilkan dua digit (01 sampai 10). `formatTcLabel(index, name)` menghasilkan "TC NN - <nama>", atau "TC NN - -" bila nama tidak ada.
    - Fungsi `detailFields(testCase)` mengisi "-" untuk setiap field kosong, dan memisahkan Data test dan Test step.
    - _Requirements: 4.2, 4.3, 5.1, 5.2_
    - _Design: Components and Interfaces (TcDetail, TcDropdown)_

  - [x] 1.5 Create resolveBackAction di QAvolution/src/navigation/backAction.ts
    - Tipe `BackAction` dan `BackInput`. Urutan: flow terbuka menghasilkan `none`, overlay terbuka menghasilkan `closeTopOverlay`, tab bukan dashboard menghasilkan `goDashboard`, selain itu `openLogout`.
    - Tidak ada nilai yang berarti keluar aplikasi.
    - _Requirements: 8.1, 8.2, 9.1, 9.7, 10.1, 10.3_
    - _Design: Aturan Back_Handler (Fungsi murni)_

  - [x] 1.6 Guard createEvidenceStorage remove dengan isEvidencePath di QAvolution/src/services/evidenceStorage.ts
    - `remove(uri)` hanya memanggil `fs.delete` bila `isEvidencePath(uri, documentDirectory)` true. Uri lain dilewati tanpa error.
    - _Requirements: 13.5, 16.1_
    - _Design: Keputusan Desain D6, Error Handling_

- [x] 2. Tes properti dan unit
  - Menulis property test untuk fungsi murni dan unit test untuk aturan back, lock, label, dan guard.
  - _Requirements: 8.1, 8.2, 9.1, 12.3, 12.4, 13.3, 13.4, 13.5, 14.1, 14.3, 14.4, 14.5, 14.8, 15.1, 15.3, 16.1, 16.2, 16.3, 1.4, 4.2, 4.3, 5.2_
  - _Design: Correctness Properties, Testing Strategy_

  - [x] 2.1 Write property test for deleteScenarioProject dan deleteScenarioTestCase di QAvolution/src/store/__tests__/deletion.p1.test.ts
    - **Feature: phase7-workspace-defect-navigation, Property 1: Hapus hanya mengubah entitas target**
    - Generator AppState valid acak. `numRuns: 100`. Entitas lain harus sama dengan input.
    - **Validates: Requirements 13.3, 14.3, 14.4, 14.5, 16.1, 16.3, 6.5, 7.6**
    - _Depends on: 1.2_
    - _Requirements: 13.3, 14.3, 14.4, 14.5, 16.1, 16.3, 6.5, 7.6_
    - _Design: Correctness Properties (Property 1), Testing Strategy_

  - [x] 2.2 Write property test for Draft-only test case deletion di QAvolution/src/store/__tests__/deletion.p2.test.ts
    - **Feature: phase7-workspace-defect-navigation, Property 2: Hapus test case hanya untuk project Draft**
    - `numRuns: 100`. Status Approved dan Completed menghasilkan `result.ok` false dan state sama dengan input.
    - **Validates: Requirements 14.1, 14.8**
    - _Depends on: 1.3_
    - _Requirements: 14.1, 14.8_
    - _Design: Correctness Properties (Property 2), Testing Strategy_

  - [x] 2.3 Write property test for run cascade dan evidence URI di QAvolution/src/store/__tests__/deletion.p3.test.ts
    - **Feature: phase7-workspace-defect-navigation, Property 3: Run ikut terhapus bersama project dan file evidence sesuai**
    - `numRuns: 100`. Generator uri di dalam dan di luar `documentDirectory/evidence/`.
    - **Validates: Requirements 13.4, 13.5, 13.6**
    - _Depends on: 1.2_
    - _Requirements: 13.4, 13.5, 13.6_
    - _Design: Correctness Properties (Property 3), Testing Strategy_

  - [x] 2.4 Write property test for STATE_VERSION dan round trip di QAvolution/src/store/__tests__/deletion.p4.test.ts
    - **Feature: phase7-workspace-defect-navigation, Property 4: STATE_VERSION tetap 2 dan hasil hapus lolos round trip**
    - Urutan operasi hapus acak. Memeriksa `version === 2`, `validateState`, dan `deserialize(serialize(r))` sama dengan `r`.
    - **Validates: Requirements 12.3, 16.2**
    - _Depends on: 1.2_
    - _Requirements: 12.3, 16.2_
    - _Design: Correctness Properties (Property 4), Testing Strategy_

  - [x] 2.5 Write property test for projectRunsNewestFirst di QAvolution/src/store/__tests__/deletion.p5.test.ts
    - **Feature: phase7-workspace-defect-navigation, Property 5: Urutan run terbaru dulu**
    - `numRuns: 100`. Hasilnya permutasi input, urut `finishedAt` menurun, dan idempoten.
    - **Validates: Requirements 1.4, 12.4**
    - _Depends on: 1.1_
    - _Requirements: 1.4, 12.4_
    - _Design: Correctness Properties (Property 5), Testing Strategy_

  - [x] 2.6 Write unit tests for resolveBackAction di QAvolution/src/navigation/__tests__/backAction.test.ts
    - Enumerasi semua kombinasi `flowOpen` (2) x `openOverlays` (0, 1, 2) x `tab` (4). Hasil sesuai tabel Ringkasan perilaku.
    - _Depends on: 1.5_
    - _Requirements: 8.1, 8.2, 9.1, 9.7, 10.1, 10.3_
    - _Design: Aturan Back_Handler (Ringkasan perilaku), Testing Strategy_

  - [x] 2.7 Write unit tests for canDeleteTestCase dan isDeleteLocked di QAvolution/src/store/__tests__/deletion.lock.test.ts
    - Tabel step (`new`, `editor`, `review`, `run`, `confirm`) dikombinasikan dengan project cocok atau tidak.
    - _Depends on: 1.3_
    - _Requirements: 15.1, 15.3, 14.1_
    - _Design: Logika Hapus (fungsi murni), Testing Strategy_

  - [x] 2.8 Write unit tests for evidenceUrisOfRuns dan deleteScenarioProject contoh tetap di QAvolution/src/store/__tests__/deletion.examples.test.ts
    - Kasus: run tanpa evidence, uri di luar folder, uri ganda, project tidak ditemukan.
    - _Depends on: 1.2_
    - _Requirements: 13.4, 13.5, 16.1_
    - _Design: Testing Strategy (Unit tests)_

  - [x] 2.9 Write unit tests for guarded remove di QAvolution/src/services/__tests__/evidenceStorage.guard.test.ts
    - Dengan fake `EvidenceFs`, uri di luar folder evidence tidak memicu `delete`. Uri di dalam folder memicu tepat satu `delete`.
    - _Depends on: 1.6_
    - _Requirements: 13.5_
    - _Design: Keputusan Desain D6, Testing Strategy_

  - [x] 2.10 Write unit tests for formatTcLabel dan detailFields di QAvolution/src/components/__tests__/tcDropdownModel.test.ts
    - Label "TC 01 - ..." sampai "TC 10 - ...", "TC NN - -" bila test case tidak ada, dan "-" untuk field kosong.
    - _Depends on: 1.4_
    - _Requirements: 4.2, 4.3, 5.2_
    - _Design: Components and Interfaces (TcDetail)_

  - [x] 2.11 Write unit tests for migrasi fixture di QAvolution/src/store/__tests__/migrationFixture.test.ts
    - Fixture state version 2 yang berisi `projectRuns` tetap lolos `deserialize` dan run-nya tetap ada.
    - _Requirements: 12.3, 12.4_
    - _Design: Testing Strategy (Unit tests), Data Models_

- [x] 3. Checkpoint - Ensure all tests pass, ask the user if questions arise. (fungsi murni dan tes)
  - Ensure all tests pass, ask the user if questions arise.
  - Jalankan `npm test` di `QAvolution`. Semua tes dari task 1 dan 2 harus lulus.
  - _Requirements: 12.2, 13.3, 14.1, 15.1, 16.1_
  - _Design: Testing Strategy_

- [x] 4. Store: aksi hapus, persist, dan penghapusan file evidence
  - Menambah aksi hapus project ke store dan menghapus file evidence hanya setelah simpan berhasil.
  - _Requirements: 13.3, 13.4, 13.5, 13.7, 14.3, 16.2_
  - _Design: Aksi store, Keputusan Desain D5, Error Handling_

  - [x] 4.1 Add deleteScenarioProject action di QAvolution/src/store/StoreProvider.tsx
    - Tambah ke `StoreContextValue` dan `useMemo` value. Aksi memanggil `deleteScenarioProject` dari `store/deletion.ts`, lalu `commit` bila `result.ok`.
    - Belum menghapus file evidence (dilakukan di 4.2).
    - _Depends on: 1.2, 3_
    - _Requirements: 13.3, 13.4, 16.1_
    - _Design: Aksi store_

  - [x] 4.2 Make persist return Promise boolean dan remove evidence setelah simpan di QAvolution/src/store/StoreProvider.tsx
    - `persist` mengembalikan `Promise<boolean>`. Perilaku `saveError` tidak berubah.
    - `StoreProvider` menerima prop opsional `removeEvidence`, default `evidenceStorage.remove`. Setiap uri di `evidenceUris` dihapus hanya bila simpan mengembalikan true.
    - _Depends on: 4.1, 1.6_
    - _Requirements: 13.5, 13.6, 16.2_
    - _Design: Aksi store, Error Handling (Simpan gagal setelah hapus)_

  - [x] 4.3 Write unit tests for StoreProvider delete actions di QAvolution/src/store/__tests__/storeProvider.delete.test.ts
    - Dengan fake `persist` dan `removeEvidence`: simpan gagal tidak memanggil `removeEvidence`. Simpan sukses memanggil tepat untuk setiap uri.
    - Jika `StoreProvider` tidak dapat diuji tanpa render, ekspor helper murni dari `StoreProvider.tsx` untuk urutan simpan lalu hapus file, lalu uji helper itu.
    - Verifikasi `deleteScenarioTestCase` yang sudah ada menolak status bukan Draft dan merapikan `order` menjadi 1..N.
    - _Depends on: 4.2_
    - _Requirements: 13.5, 14.3, 14.5, 16.2_
    - _Design: Aksi store, Testing Strategy_

- [x] 5. Komponen: RunCard, TcDropdown, daftar project, dialog, dan placeholder Defect
  - Membuat komponen baru dan menulis ulang WorkspaceScreen, HistoryScreen, dan ScenarioEditorScreen.
  - _Requirements: 1.1, 1.2, 1.3, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3, 7.5, 13.1, 13.2, 14.1, 14.2, 14.6, 15.1, 15.2_
  - _Design: Components and Interfaces_

  - [x] 5.1 Create TcDropdown di QAvolution/src/components/TcDropdown.tsx
    - Baris tertutup: label dari `formatTcLabel`, `ResultChip readOnly`, ikon chevron bawah. Terbuka: chevron atas dan TcDetail.
    - `accessibilityRole="button"` dan `accessibilityState={{ expanded }}`. Evidence memakai `groupEvidence` dari `services/overlay/historyEvidence.ts` dan `EvidenceThumb`. Kosong menampilkan "Tidak ada evidence".
    - Evidence yang tidak ditemukan memakai perilaku `EvidenceThumb` yang ada.
    - _Depends on: 1.4_
    - _Requirements: 4.2, 4.4, 4.5, 4.6, 4.8, 4.9, 5.1, 5.2, 5.3, 5.4, 5.5, 5.7_
    - _Design: Components and Interfaces (TcDropdown, TcDetail)_

  - [x] 5.2 Create RunCard di QAvolution/src/components/RunCard.tsx dengan memindahkan logika RunCard dari QAvolution/src/screens/HistoryScreen.tsx
    - Header judul project, nama produk, waktu selesai, hitungan Pass, Fail, Blocked, Total, `ConfluenceBadge`, dan `lastError`.
    - Tombol Confluence (Kirim, Kirim ulang, Buka) dengan perilaku Phase 4 tetap sama. Tombol "Lihat detail" dihapus.
    - Daftar `TcDropdown` sesuai urutan `run.results`, dengan `EvidenceViewer` di-trigger lewat `onOpenEvidence`.
    - _Depends on: 5.1_
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.10, 12.7_
    - _Design: Components and Interfaces (RunCard)_

  - [x] 5.3 Create ScenarioResultsSection di QAvolution/src/components/ScenarioResultsSection.tsx
    - Judul "Hasil Scenario". Teks "Belum ada hasil scenario" bila kosong. Daftar `RunCard` dari `projectRunsNewestFirst`, semua produk.
    - _Depends on: 5.2_
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
    - _Design: Components and Interfaces (ScenarioResultsSection)_

  - [x] 5.4 Create HapusDialog di QAvolution/src/components/HapusDialog.tsx
    - Props `visible`, `title`, `message`, `busy`, `onConfirm`, `onCancel`. Teks "Tindakan ini tidak dapat dibatalkan.", tombol "Hapus" dan "Batal". Memakai `Modal` RN dengan `onRequestClose`.
    - _Requirements: 13.2, 14.2, 13.7_
    - _Design: Components and Interfaces (HapusDialog)_

  - [x] 5.5 Create LogoutDialog di QAvolution/src/components/LogoutDialog.tsx
    - Judul "Keluar dari QAvolution?", pesan "Anda akan keluar dari akun BRIAM.", tombol "Logout" dan "Batal". Prop `busy` menonaktifkan tombol Logout.
    - _Requirements: 9.2, 9.8_
    - _Design: Components and Interfaces (LogoutDialog)_

  - [x] 5.6 Create ScenarioProjectList di QAvolution/src/components/ScenarioProjectList.tsx
    - Semua project dari `projectsNewestFirst`, badge produk dan status, tombol "Hapus" per baris. Bila `isLocked(projectId)`, tampilkan "Scenario sedang berjalan. Hapus tidak dapat dilakukan." dan tombol nonaktif.
    - _Depends on: 1.1_
    - _Requirements: 13.1, 15.1, 15.2_
    - _Design: Components and Interfaces (ScenarioProjectList), Keputusan Desain D1_

  - [x] 5.7 Create DefectPlaceholder di QAvolution/src/components/DefectPlaceholder.tsx
    - Teks "Segera Hadir" dan "Pemantauan defect yang ditemukan akan tersedia di sini." Tanpa `Pressable` atau kontrol lain.
    - _Requirements: 7.1, 7.2, 7.5_
    - _Design: Components and Interfaces (DefectPlaceholder)_

  - [x] 5.8 Rewrite HistoryScreen di QAvolution/src/screens/HistoryScreen.tsx menjadi DefectPlaceholder
    - Judul "Defect" dan `DefectPlaceholder`. Hapus `RunCard`, daftar Activity, filter Aktif dan Arsip, serta tombol Arsipkan dan Pulihkan. Data `Activity` di store tidak diubah.
    - _Depends on: 5.2, 5.7_
    - _Requirements: 1.6, 7.1, 7.2, 7.3, 7.5, 7.6, 7.8_
    - _Design: Components and Interfaces (HistoryScreen)_

  - [x] 5.9 Rewrite WorkspaceScreen di QAvolution/src/screens/WorkspaceScreen.tsx
    - Hapus `MODULES`, `selection`, dan gerbang "Pilih produk". Konten: header "Workspace Aktif: <nama>" bila produk aktif valid, `ScenarioResultsSection`, lalu `ScenarioProjectList`.
    - Menyimpan `pendingDelete` dan memanggil `HapusDialog`. Konfirmasi memanggil aksi store `deleteScenarioProject`.
    - Menyimpan `viewing` dan `openDropdowns` (beberapa boleh terbuka). Semua dropdown tertutup saat tab dibuka.
    - Prop `session`, `isLocked(projectId)`, dan `onOpenDashboard` diterima dari `MainTabNavigator`.
    - _Depends on: 5.3, 5.6, 5.4, 4.1_
    - _Requirements: 1.5, 4.7, 4.10, 6.1, 6.2, 6.4, 13.1, 13.2, 13.6, 15.1_
    - _Design: Components and Interfaces (WorkspaceScreen)_

  - [x] 5.10 Update ScenarioEditorScreen di QAvolution/src/screens/scenario/ScenarioEditorScreen.tsx
    - Tambah prop `deleteLocked: boolean`. Tombol Hapus test case hanya dirender bila `isDraft`. Konfirmasi inline diganti `HapusDialog`.
    - Bila `deleteLocked`, tombol Hapus nonaktif dan pesan "Scenario sedang berjalan. Hapus tidak dapat dilakukan." tampil.
    - Memanggil `canDeleteTestCase` sebelum menampilkan dialog.
    - _Depends on: 5.4, 1.3_
    - _Requirements: 14.1, 14.2, 14.3, 14.8, 15.1, 15.2_
    - _Design: Components and Interfaces (ScenarioEditorScreen), Keputusan Desain D2_

  - [x] 5.11 Pass deleteLocked dari ScenarioFlow di QAvolution/src/screens/scenario/ScenarioFlow.tsx
    - Tambah `deleteLocked={isDeleteLocked(flow, projectId)}` ke `ScenarioEditorScreen`. `BackHandler` di file ini tidak diubah.
    - _Depends on: 5.10, 1.3_
    - _Requirements: 15.1, 15.3, 10.1_
    - _Design: Components and Interfaces (ScenarioFlow)_

- [x] 6. Navigasi: Back_Handler, dialog logout, dan overlay
  - Menambah listener back Android di MainTabNavigator dan mendaftarkan modal yang terbuka ke tumpukan overlay.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 10.2, 10.3, 10.4, 11.1, 11.2, 11.3, 6.3, 3.9_
  - _Design: Aturan Back_Handler, Components and Interfaces (MainTabNavigator, RootNavigator)_

  - [x] 6.1 Create OverlayStack di QAvolution/src/navigation/OverlayStack.tsx
    - `OverlayStackProvider`, `useOverlayStackRef` (`count`, `closeTop`), dan `useBackClosable(open, onClose)` yang memakai ref untuk `onClose` terbaru.
    - _Depends on: 1.5_
    - _Requirements: 8.2, 9.4_
    - _Design: Aturan Back_Handler (Tumpukan overlay)_

  - [x] 6.2 Add Back_Handler listener di QAvolution/src/navigation/MainTabNavigator.tsx
    - Bungkus konten dengan `OverlayStackProvider`. Tambah satu `useEffect` untuk `hardwareBackPress` hanya bila `Platform.OS === 'android' && flow === null`. Cleanup memanggil `sub.remove()`.
    - Aksi dari `resolveBackAction`: `closeTopOverlay`, `goDashboard` (`setTab('dashboard')`), atau `openLogout` (`setLogoutOpen(true)`). Selalu `return true`.
    - _Depends on: 6.1, 1.5_
    - _Requirements: 8.1, 8.2, 8.3, 10.2, 10.3, 10.4, 11.1, 11.2_
    - _Design: Aturan Back_Handler (Listener)_

  - [x] 6.3 Add LogoutDialog state dan guard logoutBusy di QAvolution/src/navigation/MainTabNavigator.tsx
    - State `logoutOpen` dan `logoutBusy`. Konfirmasi "Logout" memanggil `onLogout()` satu kali. Dialog didaftarkan dengan `useBackClosable(logoutOpen, () => setLogoutOpen(false))`.
    - "Batal" menutup dialog tanpa mengubah sesi.
    - _Depends on: 6.2, 5.5_
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 11.3_
    - _Design: Components and Interfaces (MainTabNavigator), Aturan Back_Handler_

  - [x] 6.4 Wire session dan isLocked ke WorkspaceScreen di QAvolution/src/navigation/MainTabNavigator.tsx
    - Teruskan `session` ke `WorkspaceScreen` dan `isLocked={(id) => isDeleteLocked(flow, id)}`. `HistoryScreen` tidak menerima session.
    - _Depends on: 6.3, 5.9_
    - _Requirements: 3.9, 15.1_
    - _Design: Components and Interfaces (MainTabNavigator)_

  - [x] 6.5 Register modal yang terbuka di QAvolution/src/screens/WorkspaceScreen.tsx dan QAvolution/src/screens/ProfileScreen.tsx
    - Panggil `useBackClosable` untuk `EvidenceViewer`, `HapusDialog`, dan setiap `Modal` yang dirender di tab Profil, termasuk `PatGateModal` bila tampil di sana.
    - _Depends on: 6.1, 5.9_
    - _Requirements: 8.2, 5.6_
    - _Design: Aturan Back_Handler (Tumpukan overlay)_

  - [x] 6.6 Verify WorkspaceScreen tidak mengimpor Legacy_Modules di QAvolution/src/screens/WorkspaceScreen.tsx
    - Pastikan tidak ada import dari `screens/workspace/` pada file ini. Jangan menghapus file `RequirementAnalyzer.tsx`, `TestCaseStudio.tsx`, atau `EvidenceReporting.tsx`.
    - _Depends on: 6.5_
    - _Requirements: 6.3, 6.5_
    - _Design: Components and Interfaces (Modul Legacy), Keputusan Desain D11_

- [x] 7. Keyboard pada Form_Screen
  - Menerapkan pola `KeyboardAvoidingView` dan `keyboardShouldPersistTaps="handled"` pada layar form, tanpa mengubah logika validasi.
  - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6_
  - _Design: Penanganan Keyboard, Keputusan Desain D8, D9_

  - [x] 7.1 Apply KeyboardAvoidingView dan keyboardShouldPersistTaps di QAvolution/src/screens/scenario/RunConfirmationScreen.tsx
    - Bungkus `ScrollView` dengan `KeyboardAvoidingView` (`padding` di iOS, `height` di Android). Tambah `keyboardShouldPersistTaps="handled"`. Validasi dan tombol kirim tidak diubah.
    - _Requirements: 17.1, 17.2, 17.3, 17.5_
    - _Design: Penanganan Keyboard, Components and Interfaces (RunConfirmationScreen)_

  - [x] 7.2 Apply KeyboardAvoidingView dan keyboardShouldPersistTaps di QAvolution/src/screens/ProfileScreen.tsx
    - Bungkus `ScrollView` dan tambah `keyboardShouldPersistTaps="handled"`. Input PAT dan link folder di `ConfluenceSettingsCard` ikut tercakup.
    - _Depends on: 6.5_
    - _Requirements: 17.1, 17.2, 17.4_
    - _Design: Components and Interfaces (ProfileScreen), Penanganan Keyboard_

  - [x] 7.3 Change Android behavior di QAvolution/src/components/PatGateModal.tsx menjadi 'height'
    - Ubah `behavior` Android dari `undefined` menjadi `'height'`. Logika PAT tidak diubah.
    - _Requirements: 17.1, 17.4, 17.5_
    - _Design: Components and Interfaces (PatGateModal)_

  - [x] 7.4 Verify keyboard props di QAvolution/src/screens/scenario/NewProjectScreen.tsx dan QAvolution/src/screens/scenario/ScenarioEditorScreen.tsx
    - Pastikan `KeyboardAvoidingView` dan `keyboardShouldPersistTaps="handled"` sudah ada. Tambah `keyboardVerticalOffset` hanya bila belum ada. Jangan mengubah validasi.
    - Verifikasi bahwa layar Legacy (`screens/workspace/TestCaseStudio.tsx` yang memuat form test case) tidak dirender, sehingga tidak perlu perubahan.
    - _Depends on: 5.10_
    - _Requirements: 17.4, 17.5_
    - _Design: Penanganan Keyboard, Keputusan yang Perlu Dikonfirmasi nomor 5_

- [x] 8. Checkpoint - Ensure all tests pass, ask the user if questions arise. (akhir fase)
  - Ensure all tests pass, ask the user if questions arise.
  - Jalankan `npm test` di `QAvolution`. Pastikan `src/__tests__/preservation.test.ts` lulus dan empat Phase_1_Files tidak berubah.
  - _Requirements: 12.1, 12.2, 12.3, 12.6_
  - _Design: Testing Strategy (Preservasi)_

- [ ] 9. Verifikasi manual di perangkat (manual)
  - Langkah ini dikerjakan manusia di perangkat Android dan iOS. Agent tidak menjalankannya.
  - _Requirements: 8, 9, 10, 11, 12, 13, 14, 15, 17_
  - _Design: Testing Strategy (Manual test di perangkat)_

  - [~] 9.1 (manual) Uji back dari tab Workspace, History, dan Profil
    - Langkah: login, buka Workspace, tekan back Android, harus pindah ke Dashboard dan tab Dashboard tersorot. Ulangi untuk History dan Profil.
    - Langkah tambahan: buka Evidence_Viewer di Workspace, tekan back. Viewer tertutup dan tetap di Workspace.
    - _Requirements: 8.1, 8.2, 8.3_
    - _Design: Aturan Back_Handler_

  - [~] 9.2 (manual) Uji back di Dashboard dan dialog logout
    - Langkah: di Dashboard tekan back, dialog "Keluar dari QAvolution?" muncul. Tekan "Batal", sesi tetap. Tekan back lagi, dialog tertutup tanpa logout.
    - Langkah: tekan back lalu "Logout", harus kembali ke layar login dan sesi BRIAM berakhir.
    - Pastikan back tidak menutup aplikasi pada kondisi apa pun di Dashboard.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_
    - _Design: Aturan Back_Handler, Components and Interfaces (LogoutDialog)_

  - [~] 9.3 (manual) Uji perilaku back dan logout di iOS
    - Langkah: di iOS tidak ada dialog dari tombol back. Logout tetap bisa dijalankan dari tab Profil.
    - _Requirements: 11.2, 11.3_
    - _Design: Aturan Back_Handler, Keputusan Desain D3_

  - [~] 9.4 (manual) Uji back saat Scenario_Flow terbuka
    - Langkah: buka scenario, tekan back. Perilaku harus sama dengan Phase 4 (satu langkah mundur atau menutup alur). Setelah alur ditutup, back dari Dashboard membuka dialog logout.
    - _Requirements: 10.1, 10.2, 10.3, 10.4_
    - _Design: Aturan Back_Handler (Ringkasan perilaku)_

  - [~] 9.5 (manual) Uji hapus Scenario_Project dan test case Draft
    - Langkah hapus project: ketuk "Hapus" di daftar Workspace. Dialog berjudul dan memuat peringatan "Tindakan ini tidak dapat dibatalkan.". Ketuk "Batal", data tidak berubah. Ulangi dan ketuk "Hapus", project beserta Run_Card-nya hilang dan file evidence di perangkat ikut hilang.
    - Langkah hapus test case: buka project Draft, ketuk "Hapus" pada test case, konfirmasi. Test case hilang dan nomor urut rapi. Pada project Approved atau Completed, tombol Hapus test case tidak tampil.
    - Pastikan halaman Confluence yang sudah terkirim tidak berubah.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 14.1, 14.2, 14.3, 14.8_
    - _Design: Logika Hapus (fungsi murni), Aksi store_

  - [~] 9.6 (manual) Uji lock hapus saat scenario berjalan
    - Langkah: buka ScenarioFlow pada project, cek tombol Hapus pada test case nonaktif dan pesan "Scenario sedang berjalan. Hapus tidak dapat dilakukan." tampil.
    - Setelah ScenarioFlow ditutup, tombol Hapus aktif kembali.
    - _Requirements: 15.1, 15.2, 15.3_
    - _Design: Logika Hapus (fungsi murni), Keputusan yang Perlu Dikonfirmasi nomor 1_

  - [~] 9.7 (manual) Uji keyboard di NewProjectScreen, ScenarioEditorScreen, RunConfirmationScreen, dan Profil
    - Langkah: di Android dan iOS, fokus setiap `TextInput` di empat layar tersebut. Field yang difokus harus terlihat di atas keyboard, konten bisa digulir, dan tombol aksi utama bisa ditekan.
    - Jika field tertutup keyboard di Android, catat layar dan versinya. Jangan mengubah `app.json` tanpa persetujuan user.
    - Validasi input tetap sama seperti sebelum Phase 7.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_
    - _Design: Penanganan Keyboard, Keputusan Desain D8_

  - [~] 9.8 (manual) Uji Hasil Scenario di Workspace dan placeholder Defect di History
    - Langkah: Workspace menampilkan judul "Hasil Scenario" dan Run_Card dari yang terbaru. Setiap TC_Dropdown tertutup saat tab dibuka, dapat dibuka bersamaan, dan menampilkan detail, chip hasil, serta evidence.
    - Langkah: tab History hanya menampilkan "Defect" dan "Segera Hadir" tanpa kontrol lain.
    - _Requirements: 1.1, 1.3, 1.4, 4.5, 4.7, 4.10, 5.1, 5.4, 7.1, 7.5_
    - _Design: Components and Interfaces_

  - [~] 9.9 (manual) Uji preservasi fitur lama
    - Langkah: login, Dashboard, pembuatan dan run scenario, publish Confluence, PAT lock, dan overlay Phase 6 harus berfungsi seperti sebelumnya.
    - Langkah: buka aplikasi dengan data sebelum pembaruan, semua ProjectRun lama tampil di Hasil Scenario.
    - _Requirements: 12.1, 12.4, 12.7_
    - _Design: Testing Strategy (Preservasi)_

## Notes

- Task tanpa tanda `*` wajib dikerjakan oleh agent. Task dengan "(manual)" dikerjakan manusia di perangkat.
- Task yang menyentuh file yang sama berada di gelombang berbeda. Dependensi eksplisit ditulis di baris `_Depends on:_`.
- Checkpoint memastikan semua tes lulus sebelum tahap berikutnya.
- Fase ini tidak menambah `STATE_VERSION`, migrasi, library navigasi, atau model defect.
- Modul Legacy tidak dihapus dari disk. Hanya tidak dirender.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.4", "1.5", "1.6"] },
    { "id": 1, "tasks": ["1.2", "2.5", "2.6", "2.9", "2.10", "2.11"] },
    { "id": 2, "tasks": ["1.3", "2.1", "2.3", "2.4", "2.8"] },
    { "id": 3, "tasks": ["2.2", "2.7"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1", "5.1", "5.4", "5.5", "5.6", "5.7", "6.1"] },
    { "id": 6, "tasks": ["4.2", "5.2", "5.10", "6.2"] },
    { "id": 7, "tasks": ["4.3", "5.3", "5.8", "5.11", "6.3"] },
    { "id": 8, "tasks": ["5.9", "7.1", "7.3"] },
    { "id": 9, "tasks": ["6.4", "6.5", "7.4"] },
    { "id": 10, "tasks": ["6.6", "7.2"] },
    { "id": 11, "tasks": ["8"] },
    { "id": 12, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7", "9.8", "9.9"] }
  ]
}
```
