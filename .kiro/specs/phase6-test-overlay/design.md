# Design Document: Phase 6 Test Overlay

## Overview

Phase 6 menambahkan kontrol melayang (overlay) dan perekaman layar untuk QAvolution di Android. Tester menandai progres test case dari overlay saat BRImo berjalan di ponsel yang sama. Overlay mencatat progres dan mengambil screenshot serta video sebagai evidence. Semua evidence masuk ke run dan tampil di Riwayat. Tidak ada yang dikirim ke Confluence otomatis.

Dokumen ini mengikuti `requirements.md` dan tidak mengubahnya. Nomor kriteria (mis. 4.3) merujuk ke requirements.md.

### Keputusan yang sudah disetujui

- Hanya Android. iOS melewati fitur overlay dan perekaman.
- Overlay dan perekaman hanya berjalan di APK atau development build. Expo Go melewati fitur ini (R12.2).
- Rekaman dan screenshot disimpan sebagai evidence di Riwayat. Tidak dilampirkan ke Confluence otomatis (R10.2).
- Data uji yang dipakai dummy.
- Open question 2 sampai 4 memakai usulan berikut:
  - Q2 (penyamaran area sensitif): hanya peringatan, tanpa blur. Blur tidak masuk versi pertama.
  - Q3 (durasi): batas 5 menit per rekaman. Nilai ada di `src/constants/overlay.ts`.
  - Q4 (tujuan simpan): rekaman hanya di perangkat, tidak dilampirkan ke Confluence.
- Open question 1 (persetujuan keamanan) berstatus **BLOCKER sebelum dipakai di BRImo nyata**. Ini bukan blocker untuk membangun kode. Kode boleh dibangun dan diuji dengan aplikasi dummy. Task yang memakai BRImo nyata diberi catatan keamanan di tasks.md.
- Open question 5 (model perangkat) dan 6 (hapus rekaman setelah run dikonfirmasi) tetap terbuka. Keduanya tidak memblokir kode.

## Glossary

- **Overlay**: kontrol kecil yang digambar di atas aplikasi lain oleh layanan native Android.
- **Capture session**: satu izin MediaProjection yang dipakai ulang untuk screenshot dan rekaman selama run.
- **Outbox**: berkas JSON Lines di penyimpanan privat aplikasi. Layanan native menulis kejadian (progres, evidence, status perekaman). JavaScript membacanya lalu mengakuinya.
- **Progress state**: posisi test case aktif (`index`) dan daftar test case yang sudah selesai (`done`).
- **Run device**: label dari `DEVICE_LABELS` yang dipilih tester untuk run ini. Label ini dipakai sebagai `device` evidence yang diambil dari overlay.

## Architecture

```mermaid
flowchart LR
  subgraph JS["React Native (QAvolution)"]
    GRS[GuidedRunScreen]
    SF[ScenarioFlow draft RunDraft]
    HOOK[useRunOverlay]
    BR[overlay/bridge.ts]
    PRG[overlay/progress.ts]
    OBX[overlay/outbox.ts]
    PST[overlay/progressStorage.ts]
    ES[evidenceStorage]
  end
  subgraph MOD["modules/qa-overlay (Expo local module, Kotlin)"]
    MM[QaOverlayModule]
    SVC[OverlayService FGS]
    VIEW[OverlayView WindowManager]
    CAP[CaptureSession MediaProjection]
    CON[CaptureConsentActivity]
    KPR[OverlayProgress]
    OUT[Outbox]
  end
  PLG[plugins/with-qa-overlay.js] -. saat expo prebuild .-> MOD
  GRS --> HOOK --> BR --> MM
  HOOK --> PRG
  HOOK --> OBX --> SF
  HOOK --> PST
  SF --> ES
  MM --> SVC --> VIEW
  SVC --> KPR
  SVC --> CAP --> CON
  CAP --> OUT
  SVC --> OUT
  OUT -. drain / ack .-> OBX
```

Alur utama:

1. `GuidedRunScreen` dipasang untuk run. Hook `useRunOverlay` memanggil `startOverlay` lewat bridge.
2. `OverlayService` mulai sebagai foreground service dan menampilkan overlay.
3. Tester menekan tombol di overlay. Layanan memperbarui `OverlayProgress`, mengambil screenshot atau merekam, lalu menulis kejadian ke outbox.
4. Hook membaca outbox secara berkala, menerapkan kejadian ke draft `ScenarioFlow`, lalu mengakui kejadian tersebut.
5. Saat run selesai atau dibatalkan, perekaman (jika ada) dihentikan dulu, lalu `stopOverlay` dipanggil.

## Components and Interfaces

### Modul JavaScript

| Berkas | Isi | Impor native |
|---|---|---|
| `src/services/overlay/progress.ts` | Reducer `DONE`/`BACK`, label `x/N`, nama TC aktif | Tidak |
| `src/services/overlay/outbox.ts` | Parse kejadian, dedupe id, terapkan ke draft | Tidak |
| `src/services/overlay/progressStorage.ts` | Serialisasi dan parse progress state lewat port | Tidak |
| `src/services/overlay/availability.ts` | Keputusan `native` atau `skip` | Tidak |
| `src/services/overlay/messages.ts` | Teks pesan Indonesia untuk JS dan native | Tidak |
| `src/services/overlay/bridge.ts` | Pembungkus `modules/qa-overlay` lewat port yang bisa diganti | Ya, lazy |
| `src/hooks/useRunOverlay.ts` | Start/stop, poll outbox, akui, simpan progres | Tidak |
| `src/constants/overlay.ts` | Batas dan nilai konfigurasi | Tidak |

- **Bridge (`bridge.ts`)**: satu-satunya modul JavaScript yang mengimpor `modules/qa-overlay`. Ia menerima port `OverlayNativePort` lewat parameter, sehingga test memakai port palsu.
- **Port native (`OverlayNativePort`)**: `canDrawOverlays(): Promise<boolean>`, `requestOverlayPermission(): Promise<void>`, `startOverlay(input: StartOverlayInput): Promise<void>`, `stopOverlay(): Promise<void>`, `setRunDevice(label: string): Promise<void>`, `startRecording(testCaseId: string): Promise<void>`, `stopRecording(): Promise<void>`, `takeScreenshot(testCaseId: string): Promise<void>`, `drainOutbox(afterId: string | null): Promise<OutboxEvent[]>`, `ackOutbox(lastId: string): Promise<void>`.
- **Reducer progres (`progress.ts`)**: fungsi murni `applyProgressAction(state, action)`, `progressLabel(state)`, `activeTestCase(state)`.
- **Terapan outbox (`outbox.ts`)**: fungsi murni `parseOutboxEvent(raw)` dan `applyOutboxEvents(draft, events, applied)`.
- **Penyimpanan progres (`progressStorage.ts`)**: `serializeProgress`, `parseProgress`, dan `createProgressStorage(port)` dengan port `getItem`, `setItem`, `removeItem`.
- **Keputusan mode (`availability.ts`)**: `decideOverlayMode(input)`.
- **Hook (`useRunOverlay`)**: menggabungkan port, outbox, dan penyimpanan untuk satu run. Hook ini tidak diuji otomatis.

Kontrak masukan native:

```ts
type StartOverlayInput = {
  projectTitle: string;
  testCases: { id: string; name: string }[]; // urut menurut order
  initialProgress: ProgressState | null;
  runDevice: string | null;
  messages: OverlayMessages; // dari messages.ts
  recordMaxMs: number; // OVERLAY_LIMITS.recordMaxMs
  lowStorageBytes: number; // OVERLAY_LIMITS.lowStorageBytes
};
```

### Konfigurasi

`src/constants/overlay.ts`:

```ts
export const OVERLAY_LIMITS = {
  recordMaxMs: 5 * 60 * 1000, // R8.1, usulan Q3
  lowStorageBytes: 500 * 1024 * 1024, // O-6
  screenshotTimeoutMs: 3000,
  outboxPollMs: 1000,
  storageCheckMs: 10000,
} as const;
```

Nilai ini sengaja tidak ditambahkan ke `src/constants/config.ts`. Phase 4 membatasi file itu hanya untuk ekspor baru tertentu (Req 12.5 Phase 4). Nilai di file baru tetap berada di konfigurasi, sesuai R8.1.

### Modul native (Kotlin)

| Berkas | Tanggung jawab |
|---|---|
| `QaOverlayModule.kt` | Fungsi Expo Module yang dipanggil JavaScript |
| `OverlayService.kt` | Foreground service, pemilik overlay, progres, dan capture session |
| `OverlayView.kt` | Tampilan WindowManager, drag, clamp posisi |
| `CaptureSession.kt` | MediaProjection, VirtualDisplay, ImageReader, MediaRecorder |
| `CaptureConsentActivity.kt` | Activity transparan untuk dialog izin MediaProjection |
| `OverlayProgress.kt` | Reducer progres (meniru `progress.ts`) |
| `Outbox.kt` | Tulis, baca, dan ack outbox; penyimpanan `state.json` |
| `StorageGuard.kt` | Cek ruang kosong dengan `StatFs` |

## Data Models

```ts
// src/services/overlay/progress.ts
export type ProgressState = {
  projectId: string;
  revision: number; // naik setiap perubahan native; 0 untuk state awal JS
  index: number; // 0..total-1
  total: number; // N >= 1
  testCaseIds: string[]; // urut menurut order
  done: string[]; // subset dari testCaseIds, tanpa duplikat, urut menurut testCaseIds
  runDevice: string | null; // null atau label dari DEVICE_LABELS
  sensitiveWarningShown: boolean;
  updatedAt: string; // ISO 8601
};

export type ProgressAction = { type: 'DONE' } | { type: 'BACK' };

// src/services/overlay/outbox.ts
export type OutboxEvent =
  | { id: string; type: 'progress'; revision: number; index: number; done: string[]; sensitiveWarningShown: boolean }
  | {
      id: string;
      type: 'evidence';
      evidenceId: string; // OVL-<epochMs>-<seq>, unik
      kind: 'image' | 'video';
      testCaseId: string;
      device: string;
      capturedAt: string;
      path: string; // file:// di dalam documentDirectory/evidence/
      partial: boolean;
    }
  | {
      id: string;
      type: 'capture';
      status: 'started' | 'stopped' | 'failed';
      reason: OutboxReason;
    };

export type OutboxReason =
  | 'user'
  | 'limit'
  | 'system'
  | 'partial'
  | 'consent-denied'
  | 'projection-failed'
  | 'screenshot-failed'
  | 'low-storage'
  | 'device-missing'
  | 'notification-missing';
```

Field baru di `EvidenceItem` (opsional, data Phase 4 tetap valid):

```ts
export type EvidenceItem = {
  // ...field Phase 4 tidak berubah...
  source?: 'manual' | 'overlay'; // kosong dianggap manual
  partial?: boolean; // true hanya untuk video parsial
};
```

Penyimpanan native (`filesDir/qa-overlay/`):

- `outbox.jsonl`: satu `OutboxEvent` per baris.
- `ack.json`: `{ "lastId": "..." }`.
- `recording.json`: `{ "evidenceId", "path", "testCaseId", "startedAt" }`. Ada hanya saat perekaman berjalan.
- `state.json`: `ProgressState` terakhir dari native, dipakai saat layanan dimulai ulang.

## Native Android Design

### OverlayView dan drag (R1.1, R1.3, R3, R4, R5.1)

- Pil kecil: teks `x/N` dan status "Merekam" bila perekaman berjalan (R3.1, R5.3).
- Ketuk pil untuk memperluas. Panel memuat nama test case aktif (R3.2) dan tombol "Selesai TC", "Kembali", "Screenshot", serta "Rekam" atau "Stop" (R4.1, R4.2, R5.1, R6.1).
- Seret pil untuk memindahkannya. Posisi dibatasi (clamp) agar seluruh tampilan tetap di dalam layar (R1.3). Fungsi clamp ada di `OverlayView.kt` dan diuji (Property 10).
- Teks overlay memakai pesan dari JavaScript (`messages.ts`), sehingga pesan R2, R5, R7, R8, R10, dan R11 sama dengan pesan di aplikasi.

### Izin overlay

- Cek dengan `Settings.canDrawOverlays`.
- Minta dengan `ACTION_MANAGE_OVERLAY_PERMISSION`, yang membuka halaman pengaturan. Saat tester kembali ke QAvolution (`AppState` menjadi `active`), izin dicek ulang.
- Penjelasan R1.2 ditampilkan lebih dulu lewat `Alert` (teks dari requirements.md).
- Jika izin tetap belum diberikan, run lanjut tanpa overlay dan pesan R2.1 ditampilkan di `GuidedRunScreen`.

### Siklus hidup layanan

- `OverlayService` mulai sebagai foreground service dengan tipe `specialUse`. Notifikasi berbunyi "QAvolution menampilkan kontrol pengujian".
- Saat run selesai atau dibatalkan, perekaman (jika ada) difinalisasi lebih dulu, lalu overlay disembunyikan dan layanan berhenti (R1.4).

### OverlayProgress (R3, R4.1, R4.2, R4.3)

Kelas Kotlin murni yang meniru `progress.ts`:

- `DONE`: tambahkan id test case aktif ke `done` (idempoten). Lalu `index = min(index + 1, N - 1)`.
- `BACK`: `index = max(index - 1, 0)`. `done` tidak berubah.
- `revision` naik satu setiap perubahan dan dikirim di outbox.

Kedua implementasi memakai berkas fixture yang sama, `modules/qa-overlay/testdata/progress-cases.json`, agar hasilnya identik (lihat Testing Strategy).

### CaptureSession: MediaProjection, screenshot, dan rekaman (R5, R6, R7, R8, R11)

Urutan izin (wajib untuk Android 14 ke atas):

1. Tester menekan "Rekam" atau "Screenshot" dan belum ada capture session aktif.
2. `CaptureConsentActivity` (transparan) memanggil `MediaProjectionManager.createScreenCaptureIntent()`. Dialog sistem tampil (R5.2).
3. Jika hasil OK: layanan memanggil `startForeground` dengan tipe `specialUse | mediaProjection`. Setelah itu `getMediaProjection(resultCode, data)` dipanggil. `MediaProjection.Callback` dipasang untuk menangkap `onStop` dari sistem.
4. Satu `VirtualDisplay` dibuat untuk seluruh sesi. Surface awalnya milik `ImageReader`.
5. Jika izin ditolak: kejadian `capture` dengan `reason: consent-denied`. Overlay menampilkan "Izin perekaman layar ditolak." (R11.1). Run tetap berjalan.
6. Jika `getMediaProjection` atau `createVirtualDisplay` gagal: `reason: projection-failed`. Overlay menampilkan "Perekaman layar gagal dimulai." (R11.2). Tidak ada crash.

Sesi bertahan selama run. Consent tidak diminta ulang untuk setiap perekaman selama sesi masih hidup. Jika sistem menghentikan proyeksi (`onStop`), sesi dianggap mati dan pemanggilan berikutnya meminta consent lagi.

**Screenshot (R6)**

- `ImageReader` dengan format `RGBA_8888` dan `maxImages = 2`.
- Ketuk "Selesai TC" atau "Screenshot" menyetel flag `pendingShot`. Frame berikutnya diambil dengan `acquireLatestImage`, diubah menjadi Bitmap, lalu disimpan sebagai JPEG 80 persen di `filesDir/evidence/<evidenceId>.jpg`.
- Kejadian `evidence` dengan `kind: image`, `testCaseId` dari TC yang aktif saat tombol ditekan, dan `device` = run device.
- Batas tunggu 3 detik (`screenshotTimeoutMs`). Jika habis, `capture` dengan `reason: screenshot-failed`, dan overlay menampilkan "Screenshot gagal diambil." Progres tetap maju (R11.3).
- Layanan tidak mengambil gambar tanpa tindakan tester (R6.3). Tidak ada timer yang memicu screenshot.

**Rekaman (R5, R7, R8)**

- `MediaRecorder` dengan `VideoSource.SURFACE`, codec H.264, container MP4, bitrate 3 Mbps, 30 fps. Sisi pendek dibatasi 720 piksel.
- Tanpa `AudioSource`. Rekaman tidak merekam mikrofon. Ini mengurangi risiko data sensitif (R10.1) dan tidak memerlukan izin audio dari layanan ini. Catatan: plugin `expo-image-picker` yang sudah ada menambahkan `RECORD_AUDIO` ke manifest lewat `microphonePermission`. Itu di luar cakupan Phase 6 dan tidak diubah.
- `setMaxDuration(recordMaxMs)` dengan nilai 300000 ms. Saat `MAX_DURATION_REACHED`, perekaman difinalisasi dan kejadian `capture` dengan `reason: limit` dikirim (R8.2).
- Surface `VirtualDisplay` berpindah ke surface perekam saat rekaman mulai. Jika screenshot diminta selama rekaman, surface dikembalikan ke `ImageReader` untuk satu frame lalu kembali ke perekam. Jeda video singkat diterima. Besarnya jeda diukur di perangkat (task 5.5).
- Rekaman memakai notifikasi yang terlihat (R7.1). Layanan tidak menyembunyikan indikator perekaman sistem (R5.3).
- Pada Android 13 ke atas, izin `POST_NOTIFICATIONS` diminta saat run dimulai. Jika ditolak, perekaman tidak dimulai dan kejadian `capture` dengan `reason: notification-missing` dikirim. Teks pesan ini usulan baru, lihat O-5.

**Penyimpanan dan ruang (R8.3)**

- `StorageGuard` membaca ruang kosong `filesDir` dengan `StatFs`. Dicek saat rekaman dimulai dan tiap 10 detik selama rekaman.
- Jika ruang kosong di bawah `lowStorageBytes` (usulan 500 MB, lihat O-6), kejadian `capture` dengan `reason: low-storage` dikirim sekali per sesi. Overlay menampilkan "Ruang penyimpanan hampir penuh." Rekaman tidak dihentikan, karena R8.3 hanya meminta peringatan.

**Siklus hidup perekaman (R7.2)**

- Marker `recording.json` ditulis saat rekaman mulai dan dihapus setelah finalisasi.
- Jika layanan dihentikan sistem saat rekaman, `onDestroy` mencoba `stop()` dalam try/catch. Jika berhasil, file dianggap selesai.
- Saat layanan dimulai ulang dan marker masih ada, file parsial dicatat dengan `partial: true` dan kejadian `capture` `reason: partial` dikirim. Overlay menampilkan "Perekaman terhenti. Video tersimpan sebagian." File parsial tidak dihapus.
- Risiko: MP4 yang dihentikan paksa mungkin tidak bisa diputar karena indeks (moov) belum ditulis. Penanganan di atas tetap menyimpan file dan menandainya parsial. Apakah file tersebut bisa diputar diuji manual (task 5.7).

### Outbox (R4.3, R5.4, R6.2, R11)

- Berkas `filesDir/qa-overlay/outbox.jsonl`. Layanan menambahkan satu baris JSON per kejadian dengan `id` unik (`<epochMs>-<seq>`).
- Tipe kejadian `progress`, `evidence`, dan `capture` mengikuti `OutboxEvent` di Data Models.
- JavaScript membaca outbox lewat `drainOutbox(afterId)` lalu memanggil `ackOutbox(lastId)`. Layanan menghapus baris yang sudah diakui.
- Setiap `id` diterapkan sekali (lihat Property 4).

Alasan memakai outbox dan bukan event langsung: saat tester berada di BRImo, proses JavaScript dapat ditunda oleh Android. Tombol overlay harus tetap berfungsi, dan kejadiannya harus tersimpan sampai QAvolution aktif lagi.

### Modul dan pendaftaran

- Modul lokal Expo di `QAvolution/modules/qa-overlay/`. Expo autolinking memuatnya otomatis dari folder `modules/`.
- `expo-module.config.json` dengan `platforms: ["android"]`.
- `index.ts` memakai `requireOptionalNativeModule('QaOverlay')`. Di Expo Go nilainya `null`, dan modul JavaScript tetap bisa diimpor tanpa error.

## Expo Config Plugin dan Jembatan Build

### Plugin `plugins/with-qa-overlay.js`

Plugin dijalankan saat `expo prebuild`. Plugin tidak menyalin berkas Kotlin, karena kode native dimuat dari modul lokal.

- Menambah `uses-permission`: `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS`.
- Menambah `<service android:name="id.co.bri.qavolution.overlay.OverlayService" android:foregroundServiceType="specialUse|mediaProjection" android:exported="false">` dengan property `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`.
- Menambah `<activity android:name="id.co.bri.qavolution.overlay.CaptureConsentActivity" android:theme="@android:style/Theme.Translucent.NoTitleBar" android:exported="false">`.
- Idempoten: entri yang sudah ada dicek lewat `android:name` dan tidak diduplikasi.
- Fungsi murni `addOverlayManifestEntries(manifest)` diekspor agar bisa diuji tanpa `expo prebuild`.

### `app.json`

- Menambahkan `"./plugins/with-qa-overlay"` ke `plugins`. Plugin dan field yang ada tidak diubah.
- Memastikan `minSdkVersion >= 26` lewat konfigurasi `expo-build-properties` yang sudah ada. `TYPE_APPLICATION_OVERLAY` membutuhkan API 26. Nilai saat ini dicek di `android/build.gradle` setelah prebuild.
- `app.json` tidak diganti menjadi `app.config.ts`. Perubahan itu tidak diperlukan.

### Folder `android/`

`QAvolution/.gitignore` memuat `android/`. Folder itu dibuat ulang oleh `expo prebuild`, jadi plugin adalah sumber kebenaran. `android/app/src/main/AndroidManifest.xml` tidak diedit manual. Setelah plugin atau app.json berubah, jalankan prebuild lalu build APK.

## Integrasi JavaScript

### Keputusan availability (R12.2, R2.2)

`decideOverlayMode({ platform, executionEnvironment, nativeAvailable })` menghasilkan salah satu dari:

- `native`: platform `android`, bukan `storeClient`, dan modul tersedia.
- `skip` dengan pesan "Fitur overlay dan perekaman hanya tersedia di APK." untuk Expo Go (`executionEnvironment === 'storeClient'`). Ini pesan R12.2.
- `skip` dengan pesan "Fitur overlay hanya tersedia di Android." untuk iOS. Teks usulan, lihat O-5.
- `skip` dengan pesan "Fitur overlay belum tersedia di build ini." untuk Android non-Expo Go yang modulnya tidak ada. Teks usulan, lihat O-5.

`executionEnvironment` dibaca dari `expo-constants`. Paket ini belum menjadi dependensi langsung dan ditambahkan dengan `npx expo install expo-constants` agar versinya mengikuti SDK 58.

Jalur Phase 4 tidak berubah saat hasilnya `skip`. Run tetap berjalan tanpa overlay, dan hanya satu baris pesan tambahan muncul (R2.2, R12.2).

### Integrasi GuidedRunScreen (R1, R2, R4, R5)

- Saat mount: `decideOverlayMode`. Jika `native`, cek izin overlay. Jika perlu, tampilkan penjelasan R1.2. Setelah itu panggil `startOverlay`.
- Pilihan "Perangkat run" memakai `DeviceChips` dengan `DEVICE_LABELS`. Pilihan dikirim ke native lewat `setRunDevice`. Evidence dari overlay memakai label ini. Jika belum dipilih, overlay menolak perekaman dan screenshot dengan `device-missing`.
- Saat tester menekan "Selesai" di layar run, hook menghentikan perekaman dulu (`stopRecording`, lalu menunggu kejadian `capture` `stopped`). Kemudian `stopOverlay`, baru `onFinish` dipanggil.
- Saat unmount karena tester keluar (`leaveRun`), hook juga memanggil `stopOverlay`.
- Tombol "Buka aplikasi lagi" dan logika `openProductApp` tidak berubah (R12.1).

### Hook useRunOverlay

- Poll `drainOutbox` setiap `outboxPollMs` selama layar run terpasang, dan juga saat `AppState` menjadi `active`.
- Kejadian `progress`: revision yang lebih besar menang, dan progres lokal diganti dengan snapshot native. Snapshot disimpan lewat `progressStorage`.
- Kejadian `evidence`: `evidenceStorage` memverifikasi path (Property 6), lalu `outbox.ts` menambahkan `EvidenceItem` ke `RunDraft` dengan `source: 'overlay'`.
- Kejadian `capture`: diterjemahkan ke pesan Indonesia lewat `messages.ts` dan ditampilkan di `GuidedRunScreen`. Status `started` tidak menampilkan pesan. `stopped` menampilkan pesan hanya bila `reason` adalah `partial`.
- Ack dikirim setelah kejadian diterapkan ke state React. Kejadian yang sama tidak diterapkan dua kali (Property 4).

### ScenarioFlow dan draft (R4.3, R9.1)

- `RunDraft` tetap berada di memori `ScenarioFlow`, seperti Phase 4. Overlay hanya menambahkan `done` dan `evidence` ke draft itu.
- `progressStorage` menyimpan `index`, `done`, run device, dan `sensitiveWarningShown` di AsyncStorage dengan kunci `qavolution.overlayRun.v1`. Data ini dipulihkan saat run dengan `projectId` yang sama dibuka lagi.
- Keterbatasan: evidence dan hasil lulus/gagal tidak dipulihkan dari storage. Jika Android menghentikan proses aplikasi, screenshot yang sudah tersimpan tetap ada di `evidence/` tanpa entri draft. Lihat O-7.
- `buildProjectRun` dan `confirmProjectRun` (`store/scenario.ts`) tidak berubah. Keduanya sudah menyalin `evidence` dari `RunTestCaseResult`, sehingga evidence overlay ikut tersimpan saat run dikonfirmasi (R9.1).

### RunConfirmationScreen dan Riwayat (R9)

- `RunConfirmationScreen`: menampilkan jumlah evidence overlay. Tester dapat menghapus atau mengganti item sebelum konfirmasi, sama seperti Phase 4.
- `EvidenceThumb`: menampilkan badge "Parsial" bila `partial === true`.
- `HistoryScreen` (Riwayat, bagian "Hasil Scenario", `RunCard`): untuk setiap test case, screenshot ditampilkan terpisah dari video. Screenshot dikelompokkan per langkah, yaitu satu gambar per test case. Bila ada beberapa, urutannya mengikuti `capturedAt`. Video tampil sebagai item tersendiri (R9.2). Lihat O-2.
- Evidence Phase 4 tetap tampil seperti sebelumnya (R9.3).

### Tipe dan layanan yang diubah (perluasan saja)

- `src/types/scenario.ts`: `EvidenceItem` memperoleh dua field opsional, `source` dan `partial`. Data Phase 4 tanpa field ini tetap valid.
- `src/services/evidenceStorage.ts`: fungsi baru `isEvidencePath(uri, documentDirectory)` dan `registerExisting(...)`. Keduanya tidak menyalin file. Berkas yang ditulis native sudah berada di `documentDirectory/evidence/`, sehingga fungsi ini hanya memverifikasi path dan keberadaan file lewat `EvidenceFs.exists`.

Berkas yang tidak boleh diubah (Req 12.3): `src/screens/LoginScreen.tsx`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, dan `src/constants/theme.ts`. `src/__tests__/preservation.test.ts` memeriksanya dengan hash. `requirements.md` juga tidak diubah.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system. Properties bridge human-readable requirements and automated tests. Properties 1 to 9 cover pure TypeScript logic. Property 10 covers the Kotlin clamp function.*

### Property 1: Progress stays within bounds

*For any* test case list with N ≥ 1 and any sequence of DONE and BACK actions, the index SHALL stay in the range 0 to N-1, and the displayed x in "x/N" SHALL satisfy 0 ≤ x ≤ N, where x is the number of unique completed test case ids.

**Validates: Requirements 3.1, 4.1, 4.2**

### Property 2: Marking done is monotonic and BACK keeps progress

*For any* progress state and any action sequence, every id in `done` SHALL remain in `done` after a DONE action. Applying DONE twice SHALL produce the same `done` set as applying it once. A BACK action SHALL leave the `done` set unchanged.

**Validates: Requirements 4.1, 4.2, 4.3**

### Property 3: Overlay events never decide results or undo progress

*For any* run draft and any overlay event of type `progress` or `capture`, applying the event SHALL leave every `RunTestCaseResult.result` value unchanged. A `capture` event with status `failed` SHALL leave the `done` set unchanged.

**Validates: Requirements 4.4, 11.3**

### Property 4: Replaying outbox events has no extra effect

*For any* list of outbox events and any duplication or reordering of events that share an `id` already applied, applying the list SHALL produce the same run draft as applying each unique id exactly once.

**Validates: Requirements 4.3, 6.2**

### Property 5: Captured evidence is typed and linked

*For any* valid evidence event whose `kind` is `image` or `video`, whose `testCaseId` belongs to the run, and whose `device` is in `DEVICE_LABELS` or equals the run device, the created `EvidenceItem` SHALL have `type` equal to `kind`, `testCaseId` equal to the event value, `device` equal to the event value, `source` equal to `overlay`, and `partial` equal to the event value.

**Validates: Requirements 6.2, 5.4**

### Property 6: Evidence paths stay inside the evidence folder

*For any* file uri string, `isEvidencePath` SHALL return true only when the uri starts with `documentDirectory` followed by `evidence/` and contains no `..` segment. `registerExisting` SHALL return an error for any other uri without calling the file system.

**Validates: Requirements 5.4, 6.2**

### Property 7: Progress snapshot round trip

*For any* valid progress state, parsing its serialized string SHALL produce a value equal to the original state. Parsing a string that is not a valid progress state SHALL return `null` and SHALL NOT throw.

**Validates: Requirements 4.3**

### Property 8: Overlay runs only in a native Android build

*For any* combination of platform, execution environment and native module availability, `decideOverlayMode` SHALL return `native` if and only if the platform is `android`, the execution environment is not `storeClient`, and the native module is available. Every other combination SHALL return `skip` with a non-empty Indonesian message.

**Validates: Requirements 12.2, 2.2**

### Property 9: Progress label matches the state

*For any* progress state, the text "x/N" SHALL equal `${done.length}/${total}`, where every id in `done` belongs to `testCaseIds`.

**Validates: Requirements 3.1, 3.3**

### Property 10: Drag clamp keeps the overlay on screen (Kotlin)

*For any* view width and height, any screen width and height where the view fits, and any requested drag position, the clamped position SHALL satisfy `0 ≤ x ≤ screenWidth - width` and `0 ≤ y ≤ screenHeight - height`.

**Validates: Requirements 1.3**

## Requirement Coverage

| Req | Cara verifikasi |
|---|---|
| 1.1 | Manual (task 5.2). Kode: `useRunOverlay` memanggil `startOverlay` setelah `native` |
| 1.2 | Manual (task 5.3). Penjelasan ditampilkan di GuidedRunScreen |
| 1.3 | Property 10 (Kotlin) dan manual (task 5.2) |
| 1.4 | Manual (task 5.4). Kode: `stopOverlay` di unmount dan `onFinish` |
| 2.1 | Manual (task 5.3). Pesan dari `messages.ts` |
| 2.2 | Property 8 dan preservation test (task 4.2) |
| 3.1 | Property 1 dan 9 untuk label. Render native diverifikasi manual (task 5.4) |
| 3.2, 3.3 | Manual (task 5.4) |
| 4.1, 4.2 | Property 1 dan 2 |
| 4.3 | Property 2, Property 7, manual (task 5.4) |
| 4.4 | Property 3 |
| 5.1 | Manual (task 5.6) |
| 5.2 | Manual (task 5.6). Consent diminta bila sesi belum aktif |
| 5.3 | Manual (task 5.6). Layanan tidak menyembunyikan indikator sistem |
| 5.4 | Property 5 dan 6, example test untuk `registerExisting` |
| 6.1 | Manual (task 5.5) |
| 6.2 | Property 4 dan 5 |
| 6.3 | Review kode: tidak ada timer yang memanggil `takeScreenshot` |
| 7.1 | Manual (task 5.6). Notifikasi terlihat |
| 7.2 | Manual (task 5.7) |
| 8.1 | Example test (task 1.17): `OVERLAY_LIMITS.recordMaxMs === 300000` |
| 8.2 | Manual (task 5.7) |
| 8.3 | Manual (task 5.8) |
| 9.1 | Example test (task 3.6) dan Property 4 |
| 9.2 | Manual (task 5.5). Komponen `RunCard` |
| 9.3 | Test Phase 4 yang sudah ada tetap hijau |
| 10.1 | Example test (flag `sensitiveWarningShown`) dan manual (task 5.6) |
| 10.2 | Manual (task 5.12). Tidak ada jalur kode yang mengirim rekaman |
| 10.3 | Tertunda, lihat O-3 |
| 11.1, 11.2, 11.3 | Manual (task 5.3, 5.6) dan Property 3 |
| 12.1 | Test Phase 4 dan Phase 5 yang sudah ada |
| 12.2 | Property 8 dan manual (task 5.11) |
| 12.3 | `src/__tests__/preservation.test.ts` |

## Error Handling

- Semua panggilan native dibungkus `try/catch` di `bridge.ts`. Error menjadi hasil `{ ok: false, message }`, sehingga tidak ada error native yang dilempar ke React.
- Jika `drainOutbox` gagal, tidak ada kejadian yang diakui. Kejadian dibaca ulang pada poll berikutnya.
- Kejadian dengan bentuk tidak valid dibuang. `parseOutboxEvent` mengembalikan `null` dan tidak melempar.
- Path evidence yang gagal verifikasi tidak masuk draft. Tester melihat teks "Evidence tidak ditemukan" pada item yang file-nya hilang.

## Testing Strategy

### Automated (Jest, `QAvolution/src/**/__tests__/*.test.ts`)

- Unit test untuk `progress.ts`, `outbox.ts`, `progressStorage.ts`, `availability.ts`, `messages.ts`, fungsi baru `evidenceStorage`, dan `OVERLAY_LIMITS`.
- Property test untuk Property 1 sampai 9, masing-masing di berkas sendiri dengan `fast-check`, minimal 100 iterasi. Tag komentar: `// Feature: phase6-test-overlay, Property {n}: {teks}`.
- Test plugin: `addOverlayManifestEntries` diuji dengan manifest contoh. Idempotensi diperiksa dengan memanggil dua kali.
- Bridge diuji dengan port palsu. Tidak ada panggilan modul native nyata di dalam test.
- Preservation: `src/__tests__/preservation.test.ts` dan suite Phase 4 tetap hijau.

### Automated (Kotlin, `modules/qa-overlay/android/src/test`)

- `OverlayProgress` membaca `testdata/progress-cases.json` dan menghasilkan urutan state yang sama dengan `progress.ts`.
- Property 10 diuji dengan generator acak sederhana (JUnit).
- Jika Gradle JVM test tidak bisa dijalankan di mesin pengembang, task 2.8 melaporkannya dan Property 10 dipindah ke manual. Keputusan ini perlu disetujui (O-8).

### Manual (tester di perangkat Android, bukan agent)

- Overlay tampil di atas BRImo, bisa diseret, dan tetap di dalam layar.
- Izin overlay ditolak, lalu run tetap berjalan.
- Kembali dari BRImo ke QAvolution mempertahankan progres.
- Screenshot saat "Selesai TC" dan dari tombol "Screenshot", lalu dicek di Riwayat.
- Rekaman mulai, indikator sistem terlihat, berhenti manual, dan berhenti otomatis di 5 menit.
- Aplikasi dihentikan saat merekam, lalu dicek apakah file parsial bisa diputar.
- Peringatan ruang kosong muncul.
- Perangkat Xiaomi/HyperOS: overlay dan consent berjalan (O-9).
- Konten FLAG_SECURE di BRImo menghasilkan frame hitam. Tester mencatat ini sebagai batasan.
- Expo Go menampilkan pesan R12.2.
- Tidak ada rekaman atau screenshot yang terkirim ke Confluence saat publish.

Tes manual yang memakai BRImo nyata membutuhkan persetujuan keamanan (O-1).

## Open Questions

- **O-1 (BLOCKER untuk BRImo nyata)**: Apakah sudah ada persetujuan tertulis dari tim keamanan untuk merekam layar BRImo dan memakai overlay saat pengujian? Dibutuhkan sebelum task manual yang memakai BRImo dijalankan. Tidak memblokir pembangunan kode.
- **O-2**: Interpretasi R9.2. Dokumen ini membaca "satu screenshot per langkah test case" sebagai satu screenshot per test case saat "Selesai TC", dengan screenshot tambahan ditampilkan berurutan. Perlu konfirmasi.
- **O-3 (R10.3)**: Publish Phase 4 melampirkan semua evidence run, dan evidence overlay termasuk di dalamnya. R10.3 hanya meminta evidence yang "dilampirkan tester sendiri". Usulan: tester dapat menghapus item overlay di layar konfirmasi sebelum run dikonfirmasi, dan itu dianggap persetujuan tester. Perlu konfirmasi sebelum publish dipakai dengan evidence overlay. Task 3.5 dan 5.12 bergantung pada keputusan ini.
- **O-4 (video dan test case)**: Video dikaitkan ke test case yang aktif saat perekaman dimulai. Perekaman yang melewati beberapa test case tidak dipecah. Kejadian `evidence` tidak membawa stempel waktu per test case.
- **O-5 (teks usulan)**: Pesan baru yang belum ada di requirements: "Fitur overlay hanya tersedia di Android.", "Fitur overlay belum tersedia di build ini.", dan "Notifikasi diperlukan untuk merekam layar." Perlu persetujuan atau penggantian.
- **O-6 (ambang ruang)**: `lowStorageBytes` usulan 500 MB. R8.3 tidak menentukan angka.
- **O-7 (pemulihan setelah proses mati)**: Draft evidence hanya di memori (perilaku Phase 4). Jika proses dihentikan, screenshot yatim tetap di folder `evidence/`. Opsi perbaikan: menyimpan seluruh `RunDraft` ke AsyncStorage. Itu mengubah perilaku Phase 4 dan perlu persetujuan.
- **O-8 (tes Kotlin)**: Gradle JVM unit test memerlukan dependensi JUnit di modul lokal. Jika tidak bisa dijalankan, Property 10 menjadi manual.
- **O-9 (open question 5 dan 6 dari requirements)**: Model perangkat (termasuk perilaku Xiaomi/HyperOS) dan penghapusan rekaman setelah run dikonfirmasi tetap terbuka. Tidak memblokir kode.

## Non-goals

- iOS.
- Penyamaran area sensitif (blur).
- Rekaman audio.
- Pengiriman rekaman ke Confluence.
- Pengenalan lulus/gagal otomatis dari UI BRImo.
- Pemulihan evidence setelah proses aplikasi dihentikan (lihat O-7).
