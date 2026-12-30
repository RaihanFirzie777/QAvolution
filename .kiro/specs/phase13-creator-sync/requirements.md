# Requirements Document

## Introduction

Proyek yang dibagikan lewat Confluence (SC page) punya dua sisi. Proyek tertaut (Kolaborator, `scShared === true`) sudah menarik hasil dari halaman SC lewat `syncSharedProject` secara berkala. Pembuat (pemilik proyek yang membagikan) belum mendapat sinkronisasi hasil yang sama: hasil yang dimasukkan Kolaborator di halaman tidak masuk ke aplikasi Pembuat kecuali lewat jalur lain. Fase ini memberi Pembuat sinkronisasi hasil (Pass/Fail/Blocked/NOT RUN) yang sama dengan proyek tertaut, tanpa pernah mengubah isi TC milik Pembuat dan tanpa menimpa hasil lokal Pembuat yang belum terkirim secara diam-diam. Fase ini juga menambah tarik-turun (pull-to-refresh) di Detail Project dan menghapus tombol "Cek sinkronisasi" di Detail Project dan layar pengujian, karena sinkronisasi berjalan otomatis dan lewat tarik-turun. Penomoran Requirement melanjutkan Phase 13 Cleanup (terakhir 115).

Proyek: `QAvolution` (Expo SDK 58, React Native 0.88, TypeScript), git root `c:\Project_Hackathon_Kiro`. Semua path berkas relatif terhadap `QAvolution/src` kecuali disebut lain.

## Glossary

- **Pembuat**: pemilik proyek yang sudah dibagikan: proyek dengan `scPage.pageId`, `scShared` tidak bernilai `true`, `shareCode` atau `collaborators` terdefinisi, dan status bukan Completed.
- **Proyek_Tertaut**: proyek dengan `scShared === true`, `scPage.pageId`, dan status bukan Completed.
- **Peran_Sinkronisasi**: hasil fungsi murni `syncRole(project)`: `'linked'` untuk Proyek_Tertaut, `'creator'` untuk Pembuat, `null` selain itu. Fungsi berada di `utils/sharedSyncView.ts` atau `utils/sharedSync.ts`.
- **Mesin_Sinkronisasi**: `syncSharedProject(projectId, deps)` di `store/sharedSyncEngine.ts`, yang membaca halaman SC dan menjalankan penggabungan tiga arah `planSync` (`utils/sharedSync.ts`) atas hasil lokal, hasil halaman, dan basis `scSync.baseResults`.
- **Hook_Sinkronisasi**: `hooks/useSharedSync.ts` (penjadwal `createSyncScheduler`, metode `checkNow`).
- **Hook_Kolaborator**: `hooks/useCollaboratorRefresh.ts`, pembaca daftar Kolaborator satu kali saat layar dibuka.
- **Bilah_Sinkronisasi**: `components/SharedSyncBar.tsx`, kartu status sinkronisasi plus banner konflik TC.
- **Lembar_Konflik**: `SyncConflictSheet` dan aksi `resolveSyncConflict`.
- **Layar_Detail**: `screens/ProjectDetailScreen.tsx`.
- **Layar_Pengujian**: `screens/scenario/ScenarioRunScreen.tsx`.
- **Hasil_Run**: hasil TC yang hanya tersimpan di run terbaru ketika `draftResults` belum terdefinisi; dibaca lewat `savedResultsOf` di `store/projectProgress.ts`.
- **Tarik_Segarkan**: gestur tarik-turun pada `RefreshControl` di Layar_Detail.
- **Hasil_Tarik**: keluaran fungsi murni `pullRefreshResult(outcomes)` di `utils/detailRefresh.ts`: `{ ok: true }` atau `{ ok: false, message }`.
- **Berkas_Terkunci**: `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, dan `package*.json`.

## Requirements

### Requirement 116: Peran sinkronisasi

**User Story:** Sebagai pengembang, saya ingin satu fungsi yang menentukan peran sinkronisasi sebuah proyek, agar bilah status, penjadwal, dan mesin memakai aturan yang sama.

#### Acceptance Criteria

1. THE fungsi `syncRole` SHALL mengembalikan `'linked'` untuk project dengan `scShared === true`, `scPage.pageId` terisi, dan status bukan Completed.
2. THE fungsi `syncRole` SHALL mengembalikan `'creator'` untuk project dengan `scPage.pageId` terisi, `scShared` tidak bernilai `true`, `shareCode` atau `collaborators` terdefinisi, dan status bukan Completed.
3. THE fungsi `syncRole` SHALL mengembalikan `null` untuk project berstatus Completed atau tanpa `scPage.pageId`, dan untuk project tanpa `scShared`, `shareCode`, dan `collaborators`.
4. THE fungsi `showSyncBar` di `utils/sharedSyncView.ts` SHALL bernilai true WHEN `syncRole(project)` tidak `null`.
5. THE Hook_Sinkronisasi SHALL menganggap project layak disinkronkan (eligible) WHEN `syncRole(project)` tidak `null`.
6. THE fungsi `shouldRefreshCollaboratorsOnOpen` SHALL bernilai true untuk Pembuat hanya WHEN status project Completed dan `shareCode` atau `collaborators` terdefinisi, dan untuk Proyek_Tertaut hanya WHEN status Completed.
7. THE Hook_Kolaborator SHALL tetap membaca satu kali saat layar dibuka tanpa timer.

### Requirement 117: Sinkronisasi hasil untuk Pembuat

**User Story:** Sebagai Pembuat, saya ingin hasil yang dimasukkan Kolaborator di halaman SC masuk ke aplikasi saya otomatis, agar saya melihat progres tanpa menyalin manual.

#### Acceptance Criteria

1. WHEN Mesin_Sinkronisasi dijalankan untuk project dengan Peran_Sinkronisasi `'creator'`, THE Mesin_Sinkronisasi SHALL menarik hanya hasil (Pass/Fail/Blocked/NOT RUN) dari halaman SC dan menerapkannya ke hasil lokal lewat penggabungan tiga arah.
2. WHEN Mesin_Sinkronisasi dijalankan untuk Pembuat, THE Mesin_Sinkronisasi SHALL membiarkan isi TC (judul, langkah, hasil yang diharapkan) tanpa perubahan, tidak memanggil `applyRemoteContent`, dan menghasilkan `contentDiffs` kosong.
3. WHEN Mesin_Sinkronisasi dijalankan untuk Pembuat, THE Mesin_Sinkronisasi SHALL membaca hasil lokal lewat `savedResultsOf`, sehingga hasil yang hanya ada di Hasil_Run ikut dibandingkan.
4. WHEN Pembuat menjalankan sinkronisasi pertama dan sebuah TC tidak punya entri di `scSync.baseResults` dengan hasil lokal berbeda dari hasil halaman, THE Mesin_Sinkronisasi SHALL menandai TC itu sebagai konflik dan membiarkan hasil lokal tanpa perubahan.
5. WHEN Pembuat menjalankan sinkronisasi pertama dan hasil lokal sebuah TC sama dengan hasil halaman, THE Mesin_Sinkronisasi SHALL mencatat hasil itu sebagai basis di `scSync.baseResults`.
6. WHEN sebuah TC Pembuat sudah punya entri basis, THE Mesin_Sinkronisasi SHALL memakai penggabungan tiga arah normal untuk TC itu.
7. WHEN `applyRemoteResults` dipanggil untuk project yang `draftResults`-nya belum terdefinisi, THE store SHALL membangun daftar hasil lengkap dari `savedResultsOf` lalu menerapkan hasil jarak jauh di atasnya, dan menerapkan hasil yang sama dua kali sama dengan sekali.
8. WHEN pengguna memilih `'local'` atau `'remote'` di Lembar_Konflik untuk Pembuat, THE `resolveSyncConflict` SHALL menerapkan pilihan itu, termasuk daftar `sendLocalTcIds`, dengan perilaku yang sama seperti untuk Proyek_Tertaut.
9. WHEN Mesin_Sinkronisasi dijalankan untuk Proyek_Tertaut, THE Mesin_Sinkronisasi SHALL berperilaku sama seperti sebelum fase ini, termasuk patch isi TC untuk proyek Approved.
10. WHEN putaran sinkronisasi Pembuat berhasil, THE Mesin_Sinkronisasi SHALL menyegarkan daftar Kolaborator lewat `deps.setCollaborators`.
11. IF status project menjadi Completed sebelum atau sesudah pembacaan halaman, THEN THE Mesin_Sinkronisasi SHALL membatalkan penerapan hasil.
12. FOR ALL hasil lokal dan hasil halaman acak dengan basis kosong, sinkronisasi pertama Pembuat SHALL menjaga hasil lokal yang berbeda dari halaman tetap tidak berubah dan mencantumkannya di `conflicts` (Property 2).

### Requirement 118: Penghapusan tombol Cek sinkronisasi

**User Story:** Sebagai pengguna, saya ingin layar yang lebih ringkas tanpa tombol manual, agar sinkronisasi cukup otomatis atau lewat tarik-turun.

#### Acceptance Criteria

1. THE Bilah_Sinkronisasi SHALL tidak menampilkan tombol cek sinkronisasi dan tidak memanggil `checkNow`, di Layar_Detail maupun Layar_Pengujian.
2. THE Bilah_Sinkronisasi SHALL tetap menampilkan baris status ("Tersinkron <jam>", "Memeriksa...", "Ada perubahan", "Gagal", info halaman dihapus) dan banner konflik TC yang membuka Lembar_Konflik.
3. THE fungsi `syncBarView` SHALL tidak mengembalikan `checkDisabled`, dan kunci i18n `sc.sync.check` SHALL dihapus dari id dan en.
4. THE Layar_Detail dan Layar_Pengujian SHALL menampilkan Bilah_Sinkronisasi WHEN `showSyncBar(project)` bernilai true, sehingga Pembuat ikut mendapat bilah itu.
5. THE tes yang menyebut tombol atau `checkDisabled` (`screens/scenario/__tests__/sharedSyncUi.test.ts`, `utils/__tests__/sharedSyncView.test.ts` termasuk tes propertinya) SHALL diganti asersi setara: tidak ada tombol atau `checkNow` di Bilah_Sinkronisasi, dan `textKey`, `tone`, `detailKey` tetap diuji.
6. THE Hook_Sinkronisasi SHALL mempertahankan `checkNow` untuk dipakai Tarik_Segarkan.

### Requirement 119: Tarik-turun di Detail Project

**User Story:** Sebagai pengguna, saya ingin menarik layar Detail Project ke bawah untuk menyegarkan data, agar saya bisa memperbarui hasil dan Kolaborator kapan saja.

#### Acceptance Criteria

1. THE Layar_Detail SHALL memasang `RefreshControl` pada `<Content>` dengan `colors={[c.brand]}`, `tintColor={c.brand}`, dan `progressBackgroundColor` dari tema, tanpa literal hex atau rgba.
2. THE Layar_Detail SHALL tidak menampilkan Tarik_Segarkan di Layar_Pengujian.
3. WHEN pengguna melakukan Tarik_Segarkan, THE Layar_Detail SHALL menjalankan `sync.refreshNow()`, `collab.refreshNow()`, dan `inbox.refresh()` bersamaan lewat `Promise.all`.
4. WHILE sebuah Tarik_Segarkan sedang berjalan, THE Layar_Detail SHALL mengabaikan Tarik_Segarkan berikutnya.
5. THE `refreshNow()` di Hook_Sinkronisasi SHALL menunggu `checkNow()` selesai dan mengembalikan `SyncOutcome` terakhir, atau `null` WHEN project tidak layak disinkronkan.
6. THE `refreshNow()` di Hook_Kolaborator SHALL membaca daftar Kolaborator dan mengembalikan `CollabRefreshOutcome`, atau `null` WHEN project tidak layak.
7. THE fungsi `pullRefreshResult(outcomes)` SHALL mengabaikan `null` dan hasil gagal dengan `reason === 'skipped'`, mengembalikan `{ ok: false, message }` dengan pesan dari kegagalan pertama WHEN ada kegagalan lain, dan mengembalikan `{ ok: true }` selain itu (Property 3).
8. WHEN Hasil_Tarik berupa `ok`, THE Layar_Detail SHALL menampilkan snackbar `ws.detail.refreshDone` ("Diperbarui"/"Updated").
9. WHEN Hasil_Tarik berupa gagal, THE Layar_Detail SHALL menampilkan snackbar `ws.detail.refreshFailed` ("Gagal memperbarui: {message}"/"Could not refresh: {message}") dengan pesan lewat `tm()`.
10. IF layar sudah ditutup ketika Tarik_Segarkan selesai, THEN THE Layar_Detail SHALL tidak menampilkan snackbar (dijaga `mountedRef`).
11. THE kunci `ws.detail.refreshDone` dan `ws.detail.refreshFailed` SHALL berada di `i18n/locales/workspace.ts` (di samping kunci `ws.detail.*` lain) dengan kunci identik di id dan en.
12. THE Layar_Detail SHALL memanggil semua hook sebelum `if (previewOpen)` dan `if (!project)`.
13. WHILE project berstatus Completed, THE aplikasi SHALL tidak membaca halaman secara berkala, dan hanya membaca satu kali saat layar dibuka serta saat Tarik_Segarkan.

### Requirement 120: Dokumentasi, batasan, dan verifikasi akhir

**User Story:** Sebagai maintainer, saya ingin README mencerminkan fase ini dan yakin tidak ada bagian lain yang rusak.

#### Acceptance Criteria

1. THE README root (`c:\Project_Hackathon_Kiro\README.md`) SHALL memuat baris "13 (Creator Sync)" sesudah baris "13 (Cleanup)".
2. THE `QAvolution/README.md` SHALL memperbarui baris untuk `ProjectDetailScreen`, `SharedSyncBar`, `sharedSyncEngine`, `useSharedSync`, dan `useCollaboratorRefresh` agar sesuai perilaku baru.
3. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2 tanpa field persisten baru (memakai ulang `scSync`), `app.json` tidak disentuh (hanya beda `versionCode` yang sudah ada), dan Berkas_Terkunci tidak berubah.
4. THE perubahan SHALL tanpa literal hex/rgba baru, tanpa `Alert.alert` baru, dengan kunci i18n id dan en identik dan tanpa kunci yatim; berkas coach, target coachmark, dan versi tur tidak diubah.
5. THE tes properti SHALL memakai fast-check dengan `numRuns` minimal 100 dan tag `// Feature: phase13-creator-sync, Property N: ...`.
6. THE perubahan SHALL lulus `npx tsc --noEmit` dan `npx jest --watchAll=false`; asersi usang diganti asersi setara dan tidak dihapus tanpa pengganti.
7. THE grep salah ketik `wieth|eashboare|voie|targetIe` di berkas yang diubah SHALL kosong.
