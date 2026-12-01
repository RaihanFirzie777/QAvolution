# Implementation Plan: Phase 6 Test Overlay

## Overview

Rencana ini membangun overlay dan perekaman layar Android untuk QAvolution. Urutannya: logika TypeScript murni (grup 1), modul native Kotlin dan plugin Expo (grup 2), integrasi JavaScript dan UI (grup 3), preservasi Expo Go dan iOS (grup 4), lalu verifikasi manual di perangkat (grup 5).

Catatan keamanan: persetujuan tim keamanan (O-1) dibutuhkan sebelum overlay dan perekaman dipakai di BRImo nyata. Persetujuan itu bukan syarat untuk membangun atau menguji kode dengan aplikasi dummy. Hasil sampingan yang sudah ada di kode dan dirujuk di sini: `applyProgressAction`, `progressLabel`, `activeTestCase` di `progress.ts`; `OVERLAY_LIMITS` di `src/constants/overlay.ts`; `src/services/overlay/messages.ts`; `isEvidencePath` dan `registerExisting` di `evidenceStorage`; `decideOverlayMode` di `availability.ts`; `addOverlayManifestEntries` di `plugins/with-qa-overlay.js`.

## Tasks

- [x] 1. Logika TypeScript murni untuk overlay
  - [x] 1.1 Implement progress reducer in `src/services/overlay/progress.ts`
    - Tipe `ProgressState` dan `ProgressAction`; fungsi `applyProgressAction`, `progressLabel`, `activeTestCase`.
    - DONE idempoten dan menaikkan index maksimal ke N-1; BACK menurunkan index minimal ke 0 tanpa mengubah `done`.
    - _Requirements: 3.1, 4.1, 4.2, 4.3_

  - [x] 1.2 Implement constants and messages
    - `OVERLAY_LIMITS` di `src/constants/overlay.ts` (`recordMaxMs` 300000, `lowStorageBytes`, `screenshotTimeoutMs`, `outboxPollMs`, `storageCheckMs`).
    - Teks pesan Indonesia di `src/services/overlay/messages.ts` untuk R1.2, R2.1, R7.2, R8.3, R10.1, R11.1, R11.2, R11.3, R12.2 dan teks usulan O-5.
    - _Requirements: 1.2, 2.1, 7.2, 8.1, 8.3, 10.1, 11.1, 11.2, 11.3, 12.2_

  - [x] 1.3 Implement outbox parser and applier in `src/services/overlay/outbox.ts`
    - `parseOutboxEvent(raw)` mengembalikan `null` untuk bentuk tidak valid dan tidak pernah melempar.
    - `applyOutboxEvents(draft, events, applied)` menerapkan tiap `id` sekali, mengubah evidence menjadi `EvidenceItem` (`source: 'overlay'`, `partial`), dan tidak mengubah `RunTestCaseResult.result`.
    - Event `capture` dengan status `failed` tidak membatalkan `done`.
    - _Requirements: 4.3, 4.4, 5.4, 6.2, 9.1, 11.3_

  - [x] 1.4 Extend `EvidenceItem` and add path checks
    - Tambah field opsional `source` dan `partial` di `src/types/scenario.ts`; data Phase 4 tetap valid.
    - Tambah `isEvidencePath(uri, documentDirectory)` dan `registerExisting(...)` di `src/services/evidenceStorage.ts`; `registerExisting` tidak menyalin file dan menolak path luar tanpa memanggil file system.
    - _Requirements: 5.4, 6.2, 9.3_

  - [x] 1.5 Implement progress storage in `src/services/overlay/progressStorage.ts`
    - `serializeProgress`, `parseProgress` (mengembalikan `null` untuk input tidak valid), dan `createProgressStorage(port)` dengan kunci `qavolution.overlayRun.v1`.
    - _Requirements: 4.3_

  - [x] 1.6 Implement overlay mode decision in `src/services/overlay/availability.ts`
    - `decideOverlayMode({ platform, executionEnvironment, nativeAvailable })` mengembalikan `native` atau `skip` dengan pesan Indonesia tidak kosong.
    - Tambah `expo-constants` lewat `npx expo install expo-constants` bila belum ada.
    - _Requirements: 2.2, 12.2_

  - [x] 1.7 Checkpoint - Ensure all tests pass, ask the user if questions arise.
    - Jalankan Jest untuk seluruh modul `src/services/overlay/` dan `evidenceStorage`; pastikan suite Phase 4 tetap hijau.

  - [x] 1.8 Write property test for progress bounds
    - **Property 1: Progress stays within bounds**
    - Berkas `src/services/overlay/__tests__/progress.bounds.property.test.ts` dengan `fast-check`, minimal 100 iterasi; tag `// Feature: phase6-test-overlay, Property 1`.
    - **Validates: Requirements 3.1, 4.1, 4.2**
    - _Requirements: 3.1, 4.1, 4.2_

  - [x] 1.9 Write property test for monotonic done
    - **Property 2: Marking done is monotonic and BACK keeps progress**
    - Berkas `progress.monotonic.property.test.ts`; periksa `done` tidak menyusut, DONE dua kali sama dengan sekali, BACK tidak mengubah `done`.
    - **Validates: Requirements 4.1, 4.2, 4.3**
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 1.10 Write property test for overlay not deciding results
    - **Property 3: Overlay events never decide results or undo progress**
    - Berkas `outbox.results.property.test.ts`; event `progress` dan `capture` tidak mengubah `result`, `capture` `failed` tidak mengubah `done`.
    - **Validates: Requirements 4.4, 11.3**
    - _Requirements: 4.4, 11.3_

  - [x] 1.11 Write property test for outbox replay
    - **Property 4: Replaying outbox events has no extra effect**
    - Berkas `outbox.replay.property.test.ts`; duplikasi dan pengacakan id yang sudah diterapkan menghasilkan draft yang sama.
    - **Validates: Requirements 4.3, 6.2**
    - _Requirements: 4.3, 6.2_

  - [x] 1.12 Write property test for evidence mapping
    - **Property 5: Captured evidence is typed and linked**
    - Berkas `outbox.evidence.property.test.ts`; periksa `type`, `testCaseId`, `device`, `source: 'overlay'`, dan `partial`.
    - **Validates: Requirements 6.2, 5.4**
    - _Requirements: 5.4, 6.2_

  - [x] 1.13 Write property test for evidence paths
    - **Property 6: Evidence paths stay inside the evidence folder**
    - Berkas `evidenceStorage.paths.property.test.ts`; `isEvidencePath` true hanya untuk `documentDirectory` + `evidence/` tanpa segmen `..`; `registerExisting` error tanpa menyentuh file system.
    - **Validates: Requirements 5.4, 6.2**
    - _Requirements: 5.4, 6.2_

  - [x] 1.14 Write property test for progress round trip
    - **Property 7: Progress snapshot round trip**
    - Berkas `progressStorage.property.test.ts`; `parse(serialize(x))` sama dengan `x`, string tidak valid menghasilkan `null` tanpa melempar.
    - **Validates: Requirements 4.3**
    - _Requirements: 4.3_

  - [x] 1.15 Write property test for overlay availability
    - **Property 8: Overlay runs only in a native Android build**
    - Berkas `availability.property.test.ts`; `native` jika dan hanya jika android, bukan `storeClient`, dan modul tersedia; selain itu `skip` dengan pesan tidak kosong.
    - **Validates: Requirements 12.2, 2.2**
    - _Requirements: 2.2, 12.2_

  - [x] 1.16 Write property test for progress label
    - **Property 9: Progress label matches the state**
    - Berkas `progress.label.property.test.ts`; `progressLabel(state)` sama dengan `${done.length}/${total}` dan semua id `done` ada di `testCaseIds`.
    - **Validates: Requirements 3.1, 3.3**
    - _Requirements: 3.1, 3.3_

  - [x] 1.17 Write unit tests for constants, messages and path examples
    - Uji `OVERLAY_LIMITS.recordMaxMs === 300000`, teks pesan persis sesuai requirements, dan contoh path valid/tidak valid untuk `isEvidencePath` dan `registerExisting`.
    - Task ini wajib, bukan opsional.
    - _Requirements: 1.2, 2.1, 7.2, 8.1, 8.3, 10.1, 11.1, 11.2, 11.3, 12.2, 5.4_

- [x] 2. Modul native Android dan config plugin
  - [x] 2.1 Implement config plugin in `plugins/with-qa-overlay.js`
    - `addOverlayManifestEntries(manifest)` menambah permission, service `OverlayService`, dan activity `CaptureConsentActivity`; idempoten.
    - _Requirements: 1.1, 5.2, 7.1_

  - [x] 2.2 Register plugin and minimum SDK in `app.json`
    - Tambah `"./plugins/with-qa-overlay"` ke `plugins` tanpa mengubah entri lain; pastikan `minSdkVersion` minimal 26 lewat `expo-build-properties` yang ada.
    - _Requirements: 1.1, 12.1_

  - [x] 2.3 Create local Expo module skeleton in `modules/qa-overlay/`
    - `expo-module.config.json` (`platforms: ["android"]`), `index.ts` dengan `requireOptionalNativeModule('QaOverlay')` (null di Expo Go), build Gradle, dan folder `android/src/main` serta `android/src/test`.
    - _Requirements: 12.2_

  - [x] 2.4 Implement OverlayProgress, Outbox, and the shared fixture
    - `OverlayProgress.kt` meniru `progress.ts`; `Outbox.kt` menulis `outbox.jsonl`, `ack.json`, `state.json`; fixture bersama `modules/qa-overlay/testdata/progress-cases.json`.
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 2.5 Implement OverlayView and OverlayService
    - `OverlayView.kt`: pil `x/N`, panel (nama TC, "Selesai TC", "Kembali", "Screenshot", "Rekam"/"Stop"), drag dengan fungsi clamp.
    - `OverlayService.kt`: foreground service `specialUse`, notifikasi, dan penghentian layanan saat run selesai.
    - _Requirements: 1.1, 1.3, 1.4, 3.1, 3.2, 3.3, 4.1, 4.2, 5.1_

  - [x] 2.6 Implement CaptureConsentActivity and CaptureSession (Catatan keamanan)
    - Activity transparan untuk dialog MediaProjection; `CaptureSession.kt` (VirtualDisplay, ImageReader, MediaRecorder tanpa audio, batas 5 menit, `StorageGuard`, marker `recording.json`, penanganan file parsial).
    - Screenshot hanya atas tindakan tester, timeout 3 detik; kegagalan menghasilkan event `capture` sesuai `OutboxReason`.
    - Catatan keamanan: butuh persetujuan tim keamanan (O-1) sebelum dipakai merekam BRImo nyata, bukan sebelum membangun kode. Uji dengan aplikasi dummy.
    - _Requirements: 5.2, 5.3, 5.4, 6.1, 6.2, 6.3, 7.1, 7.2, 8.1, 8.2, 8.3, 10.1, 11.1, 11.2, 11.3_

  - [x] 2.7 Wire QaOverlayModule (Catatan keamanan)
    - `QaOverlayModule.kt` mengekspos semua fungsi `OverlayNativePort` (izin overlay, start/stop, `setRunDevice`, rekam, screenshot, `drainOutbox`, `ackOutbox`); kegagalan menjadi hasil, bukan crash.
    - Catatan keamanan: butuh persetujuan tim keamanan (O-1) sebelum dipakai di BRImo nyata, bukan sebelum membangun kode.
    - _Requirements: 1.1, 1.2, 2.1, 5.1, 6.1, 11.1, 11.2_

  - [x] 2.8 Write Kotlin unit tests for progress and clamp
    - **Property 10: Drag clamp keeps the overlay on screen (Kotlin)**
    - Tes `OverlayProgress` terhadap fixture bersama dan tes acak untuk clamp. Jika Gradle JVM test tidak bisa dijalankan, laporkan dan pindahkan Property 10 ke manual (O-8).
    - **Validates: Requirements 1.3**
    - _Requirements: 1.3, 4.1, 4.2_

  - [x] 2.9 Build check: prebuild and compile the Android debug build
    - Jalankan `npx expo prebuild --platform android` lalu compile debug lewat Gradle; periksa manifest hasil prebuild memuat entri overlay.
    - _Requirements: 1.1, 5.2, 7.1_

  - [x] 2.10 Write Jest test for the config plugin manifest entries
    - Uji `addOverlayManifestEntries` dengan manifest contoh dan panggil dua kali untuk memeriksa idempotensi.
    - _Requirements: 1.1, 5.2, 7.1_

- [x] 3. Integrasi JavaScript dan UI
  - [x] 3.1 Implement the bridge in `src/services/overlay/bridge.ts`
    - Satu-satunya modul yang mengimpor `modules/qa-overlay` (lazy); menerima `OverlayNativePort` lewat parameter; semua panggilan dibungkus try/catch menjadi `{ ok: false, message }`.
    - _Requirements: 1.1, 2.2, 11.2_

  - [x] 3.2 Implement hook `src/hooks/useRunOverlay.ts`
    - Start/stop overlay, poll `drainOutbox` tiap `outboxPollMs` dan saat `AppState` aktif, terapkan event lewat `outbox.ts`, ack setelah diterapkan, simpan progres lewat `progressStorage`, terjemahkan event `capture` ke pesan.
    - Peringatan data sensitif satu kali per run.
    - _Requirements: 1.4, 2.1, 4.3, 5.4, 6.2, 10.1, 11.1, 11.2, 11.3_

  - [x] 3.3 Integrate overlay start and run device into GuidedRunScreen
    - Panggil `decideOverlayMode`, penjelasan izin R1.2, `startOverlay`, pilihan "Perangkat run" dengan `DeviceChips` dan `setRunDevice`, pesan R2.1 bila izin ditolak. Jalur `openProductApp` tidak berubah.
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 6.2, 12.1_

  - [x] 3.4 Integrate overlay events and stop order into ScenarioFlow
    - Terapkan event ke `RunDraft`; urutan berhenti: `stopRecording`, tunggu `capture` stopped, `stopOverlay`, lalu `onFinish`. Hentikan overlay juga saat `leaveRun`.
    - _Requirements: 1.4, 4.3, 5.4, 9.1_

  - [x] 3.5 Show overlay evidence in RunConfirmationScreen and EvidenceThumb
    - Tampilkan jumlah evidence overlay, badge "Parsial" untuk `partial`, dan izinkan hapus atau ganti sebelum konfirmasi (O-3).
    - _Requirements: 7.2, 9.1, 9.3, 10.3_

  - [x] 3.6 Update Riwayat RunCard and add example test
    - Tampilkan satu screenshot per test case terurut `capturedAt` dan video sebagai item tersendiri; evidence Phase 4 tetap tampil. Tambah example test bahwa `confirmProjectRun` menyimpan evidence overlay.
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 3.7 Checkpoint - Ensure all tests pass, ask the user if questions arise.
    - Jalankan seluruh Jest dan typecheck.

  - [x] 3.8 Write unit tests for the bridge with a fake port
    - Uji bahwa error native menjadi `{ ok: false }`, `drainOutbox` gagal tidak mengirim ack, dan tidak ada panggilan modul native nyata.
    - _Requirements: 2.2, 11.2_

- [x] 4. Preservasi Expo Go dan iOS
  - [x] 4.1 Show the skip message for Expo Go and iOS
    - Tampilkan satu baris pesan `skip` di `GuidedRunScreen` tanpa mengubah jalur run.
    - _Requirements: 2.2, 12.1, 12.2_

  - [x] 4.2 Write preservation tests for the Expo Go run path
    - Pastikan `src/__tests__/preservation.test.ts` (hash empat file Phase 1) dan suite Phase 4 dan Phase 5 tetap hijau; tambah tes bahwa mode `skip` tidak memanggil bridge.
    - _Requirements: 12.1, 12.2, 12.3_

  - [x] 4.3 Metro export sanity check
    - Jalankan export Metro untuk memastikan impor `modules/qa-overlay` aman di Expo Go.
    - _Requirements: 12.2_

- [ ] 5. Verifikasi manual di perangkat
  - [~] 5.1 (manual) Build and install the APK or development build
    - Dijalankan oleh user, bukan agent. Build dan pasang APK atau development build di perangkat Android.
    - _Requirements: 1.1_

  - [~] 5.2 (manual) Overlay appears over BRImo and can be dragged
    - Dijalankan oleh user, bukan agent. Perlu persetujuan keamanan (O-1) bila memakai BRImo nyata.
    - _Requirements: 1.1, 1.3_

  - [~] 5.3 (manual) Overlay permission denied and recording consent denied
    - Dijalankan oleh user, bukan agent. Periksa pesan R2.1 dan R11.1 dan run tetap berjalan.
    - _Requirements: 1.2, 2.1, 11.1_

  - [~] 5.4 (manual) Progress with Selesai TC and Kembali, and survival after switching apps
    - Dijalankan oleh user, bukan agent.
    - _Requirements: 1.4, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3_

  - [~] 5.5 (manual) Screenshot per test case, evidence in Riwayat, and video gap
    - Dijalankan oleh user, bukan agent. Ukur jeda video saat screenshot.
    - _Requirements: 6.1, 6.2, 9.1, 9.2_

  - [~] 5.6 (manual) Recording start and stop with system indicator and notification
    - Dijalankan oleh user, bukan agent. Periksa dialog consent, indikator sistem, notifikasi, dan peringatan data sensitif.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 7.1, 10.1, 11.2_

  - [~] 5.7 (manual) Auto stop at 5 minutes and partial recording after the app is killed
    - Dijalankan oleh user, bukan agent. Periksa apakah file parsial dapat diputar.
    - _Requirements: 7.2, 8.1, 8.2_

  - [~] 5.8 (manual) Low storage warning
    - Dijalankan oleh user, bukan agent.
    - _Requirements: 8.3_

  - [~] 5.9 (manual) Xiaomi or HyperOS behavior for overlay and consent
    - Dijalankan oleh user, bukan agent.
    - _Requirements: 1.1, 5.2_

  - [~] 5.10 (manual) FLAG_SECURE behavior in BRImo
    - Dijalankan oleh user, bukan agent. Catat frame hitam sebagai batasan.
    - _Requirements: 5.3, 6.1_

  - [~] 5.11 (manual) Expo Go and iOS skip messages
    - Dijalankan oleh user, bukan agent.
    - _Requirements: 2.2, 12.2_

  - [~] 5.12 (manual) No automatic upload to Confluence
    - Dijalankan oleh user, bukan agent.
    - _Requirements: 10.2, 10.3_

## Notes

- Semua task "Write ..." wajib dan tidak diberi tanda `*`.
- Task manual grup 5 dijalankan oleh user di perangkat, bukan oleh agent.
- Persetujuan keamanan (O-1) hanya menjadi syarat sebelum dipakai di BRImo nyata, bukan sebelum membangun kode.
- Property 10 (Kotlin) dicakup task 2.8.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.4", "1.6", "2.1", "2.3"] },
    { "id": 1, "tasks": ["1.3", "1.5", "2.2", "2.4", "2.10"] },
    { "id": 2, "tasks": ["1.7", "2.5", "2.8"] },
    { "id": 3, "tasks": ["1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "1.14", "1.15", "1.16", "1.17", "2.6", "3.5", "3.6"] },
    { "id": 4, "tasks": ["2.7"] },
    { "id": 5, "tasks": ["2.9", "3.1"] },
    { "id": 6, "tasks": ["3.2", "3.8"] },
    { "id": 7, "tasks": ["3.3", "3.4"] },
    { "id": 8, "tasks": ["3.7"] },
    { "id": 9, "tasks": ["4.1"] },
    { "id": 10, "tasks": ["4.2", "4.3"] },
    { "id": 11, "tasks": ["5.1"] },
    { "id": 12, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12"] }
  ]
}
```
