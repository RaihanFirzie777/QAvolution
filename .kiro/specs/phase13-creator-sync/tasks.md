# Implementation Plan: Phase 13 Creator Sync

## Overview

Mulai dari peran sinkronisasi `syncRole` (114), lalu mesin sinkronisasi untuk Pembuat (115), penghapusan tombol Cek sinkronisasi (116), tarik-turun di Detail Project (117), dan terakhir README serta verifikasi akhir (118). Penomoran melanjutkan Phase 13 Cleanup (task terakhir 113, Requirement terakhir 115). Semua path relatif terhadap `QAvolution/src` kecuali disebut lain. Semua sub-task wajib dan dijalankan berurutan.

## Tasks

- [x] 114. Peran sinkronisasi
  - [x] 114.1 Tes dulu: buat atau perluas `utils/__tests__/sharedSyncView.test.ts` dengan tes contoh `syncRole` untuk semua kombinasi (linked, creator lewat `shareCode`, creator lewat `collaborators`, Completed, tanpa `scPage.pageId`, tanpa `scShared`/`shareCode`/`collaborators`) dan tes properti fast-check (`numRuns` ≥ 100, generator project acak, tag `// Feature: phase13-creator-sync, Property 1: syncRole eksklusif`): `null` untuk Completed atau tanpa `scPage.pageId`; `'linked'` hanya bila `scShared === true`; `'creator'` hanya bila `scShared` bukan `true` dan `shareCode` atau `collaborators` terdefinisi.
    - **Property 1: syncRole eksklusif**
    - **Validates: Requirements 116.1, 116.2, 116.3**
  - [x] 114.2 Implementasikan `syncRole(project): 'linked' | 'creator' | null` (fungsi murni) di `utils/sharedSyncView.ts`; ubah `showSyncBar` menjadi `syncRole(project) !== null`; ubah `eligible` di `hooks/useSharedSync.ts` agar memakai `syncRole`; ubah `shouldRefreshCollaboratorsOnOpen` di `utils/collaborators.ts` (Pembuat true hanya bila Completed dengan `shareCode`/`collaborators`; linked hanya bila Completed). Ganti asersi usang dengan asersi setara di `utils/__tests__/collaborators.test.ts` (kasus Pembuat untuk `shouldRefreshCollaboratorsOnOpen`), `utils/__tests__/sharedSyncView.test.ts` (kasus `showSyncBar`), dan `components/__tests__/collaboratorList.test.ts` (hook tetap tanpa timer). Jalankan tes yang disentuh dan `npx tsc --noEmit`.
    - _Requirements: 116.1, 116.2, 116.3, 116.4, 116.5, 116.6, 116.7_

- [x] 115. Mesin sinkronisasi untuk Pembuat
  - [x] 115.1 Tes dulu di `store/__tests__/` mengikuti pola tes `sharedSyncEngine*.test.ts` yang ada dengan klien Confluence palsu: hasil dari halaman sesudah ada basis diterapkan ke Pembuat; sinkronisasi pertama dengan hasil berbeda menjadi konflik dan hasil lokal tidak berubah; hasil sama dicatat sebagai basis; isi TC Pembuat tidak berubah dan `contentDiffs` kosong; hasil yang hanya ada di run terbaca benar lewat `savedResultsOf`; `applyRemoteResults` dengan `draftResults` belum terdefinisi membangun daftar lengkap dan idempoten; perilaku linked tidak berubah; Kolaborator disegarkan tiap putaran sukses. Tes properti fast-check (`numRuns` ≥ 100, tag `// Feature: phase13-creator-sync, Property 2: sinkronisasi pertama Pembuat tidak menimpa`) atas hasil lokal dan hasil halaman acak dengan basis kosong.
    - **Property 2: sinkronisasi pertama Pembuat tidak menimpa**
    - **Validates: Requirements 117.4, 117.5, 117.12**
  - [x] 115.2 Implementasikan di `store/sharedSyncEngine.ts` peran-sadar lewat `syncRole`: Pembuat membaca hasil lokal lewat `savedResultsOf`, TC tanpa basis dengan hasil berbeda menjadi konflik, `applyRemoteContent` dilewati dan `contentDiffs` kosong, pemeriksaan Completed sebelum dan sesudah pembacaan memakai `syncRole`, Kolaborator disegarkan tiap putaran sukses; linked tidak berubah. Di `store/scenario.ts` ubah `applyRemoteResults` agar membangun daftar lengkap dari `savedResultsOf` bila `draftResults` belum terdefinisi (verifikasi kode dulu), tetap idempoten. Jalankan tes 115.1 hingga lulus.
    - _Requirements: 117.1, 117.2, 117.3, 117.4, 117.5, 117.6, 117.7, 117.9, 117.10, 117.11_
  - [x] 115.3 Verifikasi `resolveSyncConflict` dengan pilihan `'local'` dan `'remote'` untuk Pembuat, termasuk `sendLocalTcIds`; tambah tes dan perbaiki kode hanya bila tes menunjukkan kekurangan.
    - _Requirements: 117.8_

- [x] 116. Hapus tombol Cek sinkronisasi
  - [x] 116.1 Hapus tombol di `components/SharedSyncBar.tsx` (tanpa `checkNow`), hapus `checkDisabled` dari `syncBarView` di `utils/sharedSyncView.ts`, hapus kunci `sc.sync.check` dari id dan en, dan pastikan tidak ada kunci yatim. Ganti asersi di `screens/scenario/__tests__/sharedSyncUi.test.ts` (sekitar baris 70-75 dan 116-120) dan `utils/__tests__/sharedSyncView.test.ts` (termasuk tes propertinya) dengan asersi setara: tidak ada tombol atau `checkNow` di Bilah_Sinkronisasi, `textKey`, `tone`, `detailKey` tetap diuji. Pastikan Detail Project dan Layar_Pengujian menampilkan bilah lewat `showSyncBar(project)` sehingga Pembuat ikut mendapat bilah; `checkNow` tetap ada di hook.
    - _Requirements: 118.1, 118.2, 118.3, 118.4, 118.5, 118.6_

- [x] 117. Swipe down di Detail Project
  - [x] 117.1 Tes dulu: buat `utils/__tests__/detailRefresh.test.ts` dengan tes contoh `pullRefreshResult` (daftar kosong, hanya `null`, hanya `'skipped'`, satu kegagalan, dua kegagalan memakai pesan pertama) dan tes properti fast-check (`numRuns` ≥ 100, tag `// Feature: phase13-creator-sync, Property 3: pullRefreshResult`): `ok === false` jika dan hanya jika ada outcome gagal bukan `'skipped'`, dan `message` sama dengan pesan kegagalan pertama.
    - **Property 3: pullRefreshResult**
    - **Validates: Requirements 119.7**
  - [x] 117.2 Implementasikan `refreshNow(): Promise<SyncOutcome | null>` di `hooks/useSharedSync.ts` (await `checkNow()`, kembalikan outcome terakhir dari ref, `null` bila tidak eligible) dan `refreshNow(): Promise<CollabRefreshOutcome | null>` di `hooks/useCollaboratorRefresh.ts` (tanpa timer), `utils/detailRefresh.ts` dengan `pullRefreshResult`, dua kunci `ws.detail.refreshDone` ("Diperbarui"/"Updated") dan `ws.detail.refreshFailed` ("Gagal memperbarui: {message}"/"Could not refresh: {message}") di `i18n/locales/projectDetail.ts` (id dan en identik), serta `RefreshControl` pada `<Content>` di `screens/ProjectDetailScreen.tsx` (`colors={[c.brand]}`, `tintColor={c.brand}`, `progressBackgroundColor` dari tema, ref guard, `Promise.all` atas `sync.refreshNow()`, `collab.refreshNow()`, `inbox.refresh()`, snackbar sukses/gagal dengan `tm()` hanya bila `mountedRef.current`). Semua hook dipanggil sebelum `if (previewOpen)` dan `if (!project)`. Tanpa hex/rgba dan tanpa `Alert.alert`.
    - _Requirements: 119.1, 119.2, 119.3, 119.4, 119.5, 119.6, 119.8, 119.9, 119.10, 119.11, 119.12, 119.13_
  - [x] 117.3 Tes sumber Detail Project (`screens/__tests__/`): `refreshControl` pada `Content`, warna dari tema, `Promise.all` dengan tiga refresh, ref guard, snackbar lewat dua kunci, guard `mountedRef`, tidak ada hex/rgba dan `Alert.alert`, hook sebelum return kondisional, tidak ada `RefreshControl` di Layar_Pengujian; tes kunci i18n id/en identik tanpa yatim.
    - _Requirements: 119.1, 119.2, 119.3, 119.4, 119.8, 119.9, 119.10, 119.11, 119.12_
  - [x] 117.4 Checkpoint: jalankan `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`; pastikan lulus.
    - _Requirements: 120.6_

- [x] 118. README dan verifikasi akhir
  - [x] 118.1 README root (`c:\Project_Hackathon_Kiro\README.md`): tambah baris "13 (Creator Sync)" sesudah "13 (Cleanup)". `QAvolution/README.md`: periksa baris yang ada lalu perbarui baris `ProjectDetailScreen` (tarik-turun), `SharedSyncBar` (tanpa tombol), `sharedSyncEngine` (peran Pembuat), `useSharedSync` dan `useCollaboratorRefresh` (`refreshNow`).
    - _Requirements: 120.1, 120.2_
  - [x] 118.2 Verifikasi akhir di `QAvolution`: `npx tsc --noEmit`; `npx jest --watchAll=false`; `git diff --stat` kosong untuk `src/services/briam.ts`, `src/constants/theme.ts`, `src/utils/tokenStorage.ts`, `package*.json`, dan `src/screens/LoginScreen.tsx` (tidak berubah dari keadaan sebelum spec ini); `app.json` hanya berbeda di `versionCode` yang sudah ada; `STATE_VERSION` tetap 2; tidak ada kunci i18n yatim dan id/en identik; tidak ada hex/rgba atau `Alert.alert` baru; berkas coach tidak berubah; grep salah ketik `wieth|eashboare|voie|targetIe` di berkas yang diubah kosong; hapus berkas TEMP yang dibuat run ini.
    - _Requirements: 120.3, 120.4, 120.5, 120.6, 120.7_

## Task Dependency Graph

```mermaid
flowchart TD
  T114[114 Peran sinkronisasi] --> T115[115 Mesin untuk Pembuat]
  T115 --> T116[116 Hapus tombol Cek sinkronisasi]
  T116 --> T117[117 Swipe down Detail Project + checkpoint]
  T117 --> T118[118 README dan verifikasi akhir]
```

```json
{
  "waves": [
    { "id": 0, "tasks": ["114.1"] },
    { "id": 1, "tasks": ["114.2"] },
    { "id": 2, "tasks": ["115.1"] },
    { "id": 3, "tasks": ["115.2"] },
    { "id": 4, "tasks": ["115.3"] },
    { "id": 5, "tasks": ["116.1"] },
    { "id": 6, "tasks": ["117.1"] },
    { "id": 7, "tasks": ["117.2"] },
    { "id": 8, "tasks": ["117.3"] },
    { "id": 9, "tasks": ["117.4"] },
    { "id": 10, "tasks": ["118.1"] },
    { "id": 11, "tasks": ["118.2"] }
  ]
}
```

## Notes

- Semua sub-task wajib (tanpa `*`) dan dijalankan berurutan, satu sub-task per wave.
- Tes properti memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-creator-sync, Property N: ...`.
- Tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2 tanpa field persisten baru, tanpa hex/rgba baru, tanpa `Alert.alert` baru. Kunci i18n id dan en tetap identik.
- Asersi usang diganti asersi setara, tidak dihapus tanpa pengganti.
- Berkas coach, target coachmark, dan versi tur tidak diubah. Berkas terkunci (`constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, `package*.json`) dan `app.json` tidak disentuh.
- Tarik-turun hanya di Detail Project, tidak di layar pengujian (asumsi).
