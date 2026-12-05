# Design Document: Phase 8 Scenario_Generator

## Overview

Phase 8 menambahkan pengisian test case ke Scenario_Project Status_Draft yang sudah ada, dari file CSV atau link Google Sheets. Setelah disetujui, tester mengisi Status_TC dan evidence per test case di Run_Screen, lalu menekan "Selesai & Upload". Aplikasi langsung menyimpan run dan membuat halaman SC di Confluence memakai alur publish Phase 4.

Desain ini memakai kode yang sudah ada di `QAvolution/src`. Empat file Phase 1 tidak disentuh. Satu-satunya paket baru adalah `expo-document-picker`. Tidak ada migrasi, dan `STATE_VERSION` tetap 2.

Perubahan utama:

- Pure logic baru untuk parser CSV, pemetaan header, dedup, parser link Google Sheets, dan pemeriksaan upload.
- Store action baru untuk menambah test case hasil impor ke project Draft.
- Layar impor baru, dipicu dari Dashboard lewat Tombol_Generate.
- Layar run baru (`ScenarioRunScreen`) yang menggantikan `GuidedRunScreen` pada step `run`. Layar ini memakai dropdown TC.
- Alur "Selesai & Upload" yang memanggil `confirmRun` lalu `publishRun` tanpa layar konfirmasi.
- Body Confluence hanya memuat baris Screen Capture untuk device yang dipakai run.
- `DEVICE_LABELS` menjadi `Android`, `iOS`, `Huawei`, dan tidak lagi mengikuti platform.

## Revisi Desain: Perubahan Lanjutan dari Review User

Bagian ini mencatat perubahan yang disetujui user setelah desain awal. Requirement terkait ada di `requirements.md` Requirement 19 dan Requirement 2.

| No | Revisi | Dampak |
|---|---|---|
| R1 | Tombol_Generate tidak lagi memilih project Draft yang sudah ada. Alur baru: form project (judul wajib, produk wajib BRImo atau Qita, link folder Confluence opsional, mode `manual`), lalu pilih sumber, cek Hasil_Impor, lalu project dan test case disimpan bersamaan. Bila impor gagal, project tidak dibuat. Notice "Belum ada project Draft" dihapus. Menggantikan D1 dan D2 (keduanya ditandai direvisi). | Aksi store `importScenarioRows` (task 3.1) dan `importScenarioCsv` (task 3.4) diganti `createImportedProject`. Property 6 diubah (lihat Correctness Properties). Error Handling baris "Tidak ada project Draft" dihapus. |
| R2 | Label tombol Dashboard `dash.newScenario` diganti "Create Project Manual" (en) dan "Buat Project Manual" (id). Perilaku tetap membuka Form_Scenario_Baru dan membuat project manual seperti sebelumnya. | Hanya kamus teks `src/i18n/locales/dashboard.ts`. Tidak ada perubahan store. |
| R3 | Instalasi baru memulai App_State kosong, tanpa data seed. `createSeedData` tetap ada dan dipakai tes. | Keputusan ini mengubah cara state awal dibuat saat tidak ada data tersimpan. `STATE_VERSION` tetap 2. |
| R4 | Saat aplikasi dibuka, record seed yang tersimpan dihapus. Yang dihapus hanya record yang ID dan kontennya sama dengan `src/store/seed.ts`. Record buatan user tetap. Record seed yang sudah diubah user tidak cocok dan tidak dihapus. Pembersihan bersifat idempoten dan tidak mengubah `STATE_VERSION`. | Pengecualian dari Requirement 17.7 hanya untuk record seed. Lihat R4 pada Error Handling dan Testing Strategy. |

## Baseline Kode yang Dibaca

| Area | File dan temuan | Dampak pada desain |
|---|---|---|
| Store scenario | `src/store/scenario.ts`: `createProject`, `addScenarioTestCase` (order = jumlah + 1), `updateScenarioTestCase` (membangun ulang objek, sehingga `sourceId` dan `scenarioType` akan hilang), `deleteScenarioTestCase`, `validateReadyForApproval`, `buildProjectRun`, `confirmProjectRun` (memvalidasi folder link dan mengubah status ke Completed), `freshIds` dan `allIds` (private) | Aksi impor memakai `freshIds` dan `allIds` yang diekspor. `updateScenarioTestCase` harus mempertahankan dua field baru. |
| Store provider | `src/store/StoreProvider.tsx`: `confirmRun(projectId, results, finishedAt, tester, folderUrl)` mengembalikan `Validated<ProjectRun>`. `publishRun(runId, session)` memanggil orchestrator dengan `deviceLabels: deviceLabelsForPlatform(Platform.OS)` | `deviceLabels` pada deps publish diganti ke `DEVICE_LABELS`. Pemilihan per platform dihapus dari jalur publish. |
| Seed dan versi | `src/store/seed.ts`: `STATE_VERSION = 2`. `src/services/workspaceStorage.ts`: `validateState` dan `isScenarioTestCase` | Field opsional baru harus lolos validator tanpa migrasi. |
| Konstanta device | `src/constants/config.ts`: `DEVICE_LABELS = ['Huawei', 'Fold', 'iOS']`, `ANDROID_DEVICE_LABELS`, `IOS_DEVICE_LABELS`, `deviceLabelsForPlatform` | Nilai diganti ke `['Android', 'iOS', 'Huawei']`. Konstanta platform dibiarkan karena `GuidedRunScreen.tsx` masih mengimpornya. |
| Body Confluence | `src/utils/confluenceBody.ts`: `buildConfluenceStorageBody({ run, testCases, deviceLabels })` membuat satu baris per label. `resultCell(null)` menampilkan "NOT RUN". `planFor` dan `attachmentPlan` menamai berkas | Pemanggil meneruskan Device_Terpakai. Builder tidak diubah bentuknya. |
| Publish | `src/services/confluencePublish.ts`: `publishRun` dan `retryPublish`, `PublishDeps.deviceLabels`, `fullPublish` | Daftar label dihitung dari run lewat `deviceRowLabels(run)`. |
| Folder link | `src/utils/confluenceFolderUrl.ts`: `parseConfluenceFolderUrl`, `FOLDER_URL_MESSAGES`, `isAllowedHost` | Dipakai ulang untuk validasi di layar run. |
| Editor dan review | `src/screens/scenario/ScenarioEditorScreen.tsx`, `ScenarioReviewScreen.tsx` (`approveProject`, tombol "Setuju & Lanjutkan" dari `sc.review.approve`) | Tidak berubah. Setelah impor, flow membuka review. |
| Flow | `src/screens/scenario/ScenarioFlow.tsx`: `ScenarioStep = 'new' \| 'editor' \| 'review' \| 'run' \| 'confirm'`. Step `run` memakai `GuidedRunScreen`, step `confirm` memakai `RunConfirmationScreen` | Step `import` ditambahkan. Step `run` memakai `ScenarioRunScreen`. Step `confirm` tidak lagi dapat dicapai. |
| Run lama | `src/screens/scenario/GuidedRunScreen.tsx`: kartu per TC dengan chip Pass, Fail, Blocked, device chips, kamera dan galeri, serta overlay | Logika pemilihan media dan `deviceInfo` dipakai ulang. Layar ini tidak lagi dirender. Filenya tidak dihapus. |
| Dropdown | `src/components/TcDropdown.tsx` (kartu run Phase 7), `ProjectTestCaseDropdown.tsx` (detail project), `tcDropdownModel.ts` (`formatTcLabel`, `detailFields`, `formatTcNumber`) | `tcDropdownModel.ts` dipakai ulang. Komponen dropdown baru untuk layar run mengikuti pola kedua komponen itu. |
| Device chips | `src/components/DeviceChips.tsx` (default `DEVICE_LABELS`, prop `labels`) | Dipakai langsung dengan default baru. |
| Evidence | `src/services/evidenceFiles.ts` (`importMedia`, `removeEvidenceFile`, `evidenceExists`), `src/services/mediaPicker.ts` (`pickMedia`, `PickerPort`), `src/services/expoAdapters.ts` (satu-satunya modul yang mengimpor `expo-file-system/legacy` dan `expo-image-picker`), `src/services/deviceInfo.ts` (`readDeviceInfo`) | Dipakai ulang. Adapter dokumen picker ditambahkan ke `expoAdapters.ts`. |
| Dashboard dan navigasi | `src/screens/DashboardScreen.tsx`: tombol `dash.newScenario` memanggil `onStartScenario`. `src/navigation/MainTabNavigator.tsx` menyimpan `flow` dan merender `ScenarioFlow` | Tombol_Generate ditambahkan di sebelah tombol tersebut. Prop `onStartImport` diteruskan dari navigator. |
| Paket | `QAvolution/package.json`: sudah ada `expo-image-picker`, `expo-file-system`, `expo-secure-store`, `fast-check`, `jest-expo`. `expo-document-picker` belum ada | Pasang dengan `npx expo install expo-document-picker`. |
| Tes | Jest `testMatch`: `**/src/**/__tests__/**/*.test.ts` (hanya `.ts`). `src/__tests__/preservation.test.ts` mengunci hash empat Phase_1_Files | Tes baru berekstensi `.ts`. Phase_1_Files tidak disentuh. |

## Keputusan Desain

| No | Keputusan | Alasan dan alternatif |
|---|---|---|
| D1 | (Direvisi R1) Tombol_Generate berada di Dashboard, di sebelah tombol "Create Project Manual". Tombol langsung membuka layar impor (`step: 'import'`). Tombol tidak memeriksa project Draft, dan Notice "Belum ada project Draft" dihapus. | Dashboard adalah titik masuk scenario. Pemeriksaan Draft tidak lagi dibutuhkan karena Generate membuat project sendiri (R1). |
| D2 | (Direvisi R1) Layar impor (`ScenarioImportScreen`) menampilkan form project (judul wajib, produk wajib BRImo atau Qita, link folder Confluence opsional). Setelah form valid, dua pilihan sumber tampil. Project dan test case disimpan bersamaan setelah Hasil_Impor dicek. | Tester tidak lagi memilih project Draft yang sudah ada. Project baru selalu dibuat oleh Generate. |
| D3 | Run memakai `ScenarioRunScreen` baru pada step `run`. `GuidedRunScreen` tidak lagi dirender, tetapi filenya tidak dihapus. Overlay Phase 6 tidak dipasang pada step ini (`OVERLAY_ENABLED` sudah `false`). | Dropdown TC dan alur tanpa konfirmasi tidak cocok dengan kartu per TC di `GuidedRunScreen`. Menghapus file di fase ini melanggar prinsip perubahan kecil. |
| D4 | Step `confirm` dan `RunConfirmationScreen` tetap ada di kode, tetapi tidak ada rute ke sana setelah fase ini. | Requirement 13.10 mengizinkan layar ini tetap ada untuk alur Phase 4 lain. Setelah fase ini, `GuidedRunScreen` tidak lagi dirender, sehingga tidak ada alur Phase 4 lain yang melewati layar konfirmasi. Ini perlu dikonfirmasi user. |
| D5 | Baris_Ditolak mencakup Test Scenario ID yang sudah ada sebagai `sourceId` di project tujuan. Pengecekan dilakukan di mapper dan diulang di store action. | Requirement 7.2 terbaru. Impor ulang sheet yang sama tidak membuat duplikat. |
| D6 | Dedup dalam sumber hanya menghitung baris yang lolos pemeriksaan skip. Baris yang di-skip tidak mengklaim ID. | Baris tanpa Function atau Test Scenario Desc tidak diimpor, sehingga ID-nya tidak boleh mengunci kemunculan berikutnya. |
| D7 | Baris dengan Test Scenario ID kosong diimpor tanpa `sourceId`, dan tidak ikut dedup. | Requirement 7.3. |
| D8 | Nama header dicocokkan setelah trim, tanpa membedakan huruf besar dan kecil. | Requirement 4.3 meminta pencocokan menurut nama. Toleransi spasi dan kapitalisasi membantu sheet yang diedit manual. |
| D9 | Baris dengan Test Steps atau Expected Result kosong tetap diimpor. Pemeriksaan kelengkapan dilakukan oleh `validateReadyForApproval` saat review. | Requirement 10.2 sudah menangani ini. Impor tidak boleh menolak baris yang belum lengkap, karena tester yang memutuskan. |
| D10 | Link Google Sheets tanpa gid mengambil ekspor tanpa parameter gid. Google mengembalikan tab pertama. | Requirement 5.6. |
| D11 | Status_TC dipilih dengan chip. Menekan chip yang sama lagi membatalkan pilihan (`null`). | Requirement 12.1 meminta tester dapat menghapus pilihan. Pola ini sama dengan `GuidedRunScreen.onPressResult`. |
| D12 | Pemisahan Screen Capture memakai `deviceRowLabels(run)`. Label dari Daftar_Device muncul lebih dulu sesuai urutan. Label di luar Daftar_Device (data lama seperti `Fold`) ditambahkan di akhir, sesuai urutan kemunculan. | Requirement 14.5 hanya menyebut Daftar_Device. Membuang label lama akan menghilangkan evidence dari halaman. Ini penyimpangan kecil dari teks requirement yang perlu dikonfirmasi user. |
| D13 | `ScenarioRunScreen` tidak menyediakan anotasi evidence (`EvidenceAnnotator`) dan tidak menyediakan "Ganti" evidence. Requirement tidak memintanya. | Fitur ini ada di `GuidedRunScreen`. Menghapusnya adalah penyimpangan dari perilaku Phase 4. Perlu dikonfirmasi user bila ingin dipertahankan. |

## Architecture

```mermaid
flowchart TD
  D[Dashboard: Tombol Generate] -->|langsung| I[ScenarioImportScreen: form project]
  I -->|Impor file CSV| P[expo-document-picker]
  I -->|Impor link| F[fetch CSV, docs.google.com]
  P --> T[parseCsv]
  F --> T
  T --> H[checkTemplateHeader]
  H --> M[mapScenarioRows + dedup]
  M --> S[store createImportedProject: project + test case]
  S --> R[Review: Setuju & Lanjutkan]
  R --> RUN[ScenarioRunScreen: TC dropdown, status, evidence, folder link]
  RUN -->|Selesai & Upload| U[prepareUpload]
  U --> C[confirmRun, simpan run]
  C --> PB[publishRun, halaman SC]
```

## Components and Interfaces

### 1. Parser CSV (`src/utils/csvParser.ts`, `src/utils/csvWriter.ts`)

Keduanya murni, tanpa React dan tanpa modul native.

```ts
export type CsvParseResult =
  | { ok: true; rows: string[][] }
  | { ok: false; message: string }; // CSV_NOT_READABLE

export function parseCsv(text: string): CsvParseResult;
export function writeCsv(rows: string[][]): string;
```

Aturan `parseCsv` (RFC 4180 dengan perluasan):

- Menghapus BOM U+FEFF di awal teks.
- Menerima akhir baris `\r\n`, `\n`, dan `\r`.
- Field berkutip boleh memuat koma, baris baru, dan `""` yang berarti `"`.
- Karakter setelah penutup kutip yang bukan koma atau akhir baris menghasilkan error.
- Kutip yang tidak tertutup sampai akhir teks menghasilkan error.
- Baris yang hanya berisi satu field kosong dibuang. Ini mencakup baris kosong dan baris akhir.
- Field di luar kutip tidak di-trim. Trim dilakukan oleh mapper.

Aturan `writeCsv`:

- Field dibungkus kutip bila berisi `,`, `"`, `\r`, atau `\n`. Kutip di dalam field digandakan.
- Baris dipisah `\n`. Tidak ada BOM.

Tabel valid untuk round-trip: minimal satu baris, tidak ada baris kosong, tidak ada baris dengan tepat satu field kosong, dan sel pertama baris pertama tidak diawali U+FEFF.

Pesan error: `CSV_NOT_READABLE = 'File tidak dapat dibaca. Pastikan berkas adalah CSV.'`

### 2. Format, header, dan pemetaan (`src/utils/scenarioImport.ts`)

```ts
export const TEMPLATE_FIELDS = {
  id: 'Test Scenario ID',
  functionName: 'Function',
  desc: 'Test Scenario Desc',
  expected: 'Expected Result',
  steps: 'Test Steps',
  testData: 'Test Data',
  jenis: 'Jenis Scenario',
} as const;

export const REQUIRED_HEADERS: readonly string[]; // enam Header_Wajib

export type FormatCheck =
  | { kind: 'csv' }
  | { kind: 'xlsx' }
  | { kind: 'not_csv' };

/** Ekstensi .csv diutamakan, karena Android kadang melabeli CSV dengan MIME Excel. */
export function detectFormat(file: { name: string | null; mimeType: string | null }): FormatCheck;

export type HeaderIndex = Record<'id' | 'functionName' | 'desc' | 'expected' | 'steps' | 'testData' | 'jenis', number | null>;
export function checkTemplateHeader(header: string[]): { ok: true; index: HeaderIndex } | { ok: false; missing: string[] };

export type ImportedCaseDraft = {
  functionName: string;
  name: string;
  testData: string;
  steps: string[];
  expectedResult: string;
  sourceId?: string;
  scenarioType?: ScenarioType;
};

export type ImportSummary = { imported: number; skipped: number; rejected: number };

export function mapScenarioRows(
  dataRows: string[][],
  index: HeaderIndex,
  existingSourceIds: ReadonlySet<string>,
): { drafts: ImportedCaseDraft[]; summary: ImportSummary };

export type ImportOutcome =
  | { ok: true; drafts: ImportedCaseDraft[]; summary: ImportSummary }
  | { ok: false; reason: 'unreadable' | 'header'; message: string; missing?: string[] }
  | { ok: false; reason: 'empty'; message: string; summary: ImportSummary };

/** Pipeline murni: parseCsv, checkTemplateHeader, mapScenarioRows. */
export function importCsvText(text: string, existingSourceIds: ReadonlySet<string>): ImportOutcome;
```

Aturan `mapScenarioRows`, per baris data:

1. Sel yang tidak ada dianggap kosong. Kolom ekstra diabaikan.
2. `functionName` dan `desc` di-trim. Bila salah satunya kosong, baris masuk `skipped`.
3. ID di-trim. Bila ID tidak kosong dan sudah ada di `seen` (baris yang diimpor sebelumnya) atau di `existingSourceIds`, baris masuk `rejected`. Bila tidak, ID dicatat di `seen`.
4. `testData` dan `expectedResult` di-trim di ujung. Baris di dalamnya tetap.
5. `steps` dipecah per baris, awalan `/^\s*\d+\.\s*/` dihapus, baris kosong dibuang.
6. `scenarioType` di-trim. Bila nilainya `Normal`, `Variasi`, atau `Abnormal`, field ditulis. Selain itu field dihilangkan (bukan `undefined`).
7. `sourceId` ditulis hanya bila ID tidak kosong.

Kode pesan di `IMPORT_MESSAGES`:

- `headerMismatch = 'Header file tidak sesuai template Scenario'`. Nama kolom hilang ditampilkan setelahnya.
- `emptyImport = 'Tidak ada test case yang dapat diimpor'`.
- `xlsxUnsupported = 'Format XLSX belum didukung. Ekspor sheet sebagai CSV.'`.

### 3. Impor link Google Sheets (`src/utils/spreadsheetLink.ts`, `src/services/spreadsheetFetch.ts`)

```ts
export type SpreadsheetLink = { spreadsheetId: string; gid: string | null };
export type SpreadsheetLinkResult = { ok: true; link: SpreadsheetLink } | { ok: false; message: string };

export function parseSpreadsheetLink(raw: string): SpreadsheetLinkResult;
export function buildExportUrl(link: SpreadsheetLink): string;
// https://docs.google.com/spreadsheets/d/<id>/export?format=csv[&gid=<gid>]
```

Aturan `parseSpreadsheetLink`, berurutan:

1. Input di-trim. Skema harus `https://`. Bila tidak, pesan "Link spreadsheet tidak dikenali".
2. Host diambil dari authority, tanpa port, huruf kecil. Host harus persis `docs.google.com`. Bila tidak, pesan "Link spreadsheet harus berasal dari docs.google.com". Contoh `docs.google.com.example.com` ditolak.
3. Authority yang berisi `@` ditolak dengan pesan "Link spreadsheet tidak dikenali".
4. ID diambil dari path `/spreadsheets/d/<id>`, dengan karakter `[A-Za-z0-9_-]+`. Tidak ada ID berarti pesan "Link spreadsheet tidak dikenali".
5. `gid` dicari di query (`?gid=`) lalu di fragment (`#gid=`). Harus berupa digit. Nilai tidak valid berarti pesan "Link spreadsheet tidak dikenali".

Semua error di tahap ini terjadi sebelum permintaan jaringan (Requirement 5.3 dan 5.4).

```ts
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
export async function fetchSpreadsheetCsv(
  link: SpreadsheetLink,
  fetchImpl?: FetchLike,
): Promise<{ ok: true; text: string } | { ok: false; message: string }>;
```

Perilaku `fetchSpreadsheetCsv`:

- Memanggil `fetchImpl(buildExportUrl(link), { method: 'GET', headers: { Accept: 'text/csv' }, credentials: 'omit', redirect: 'follow' })`. Header lain tidak dikirim: tidak ada cookie BRIAM, tidak ada `Authorization`, dan tidak ada PAT (Requirement 5.9).
- Exception jaringan atau kegagalan membaca tubuh respons: "Spreadsheet tidak dapat diambil. Periksa koneksi internet."
- Status bukan 2xx, `Content-Type` berisi `text/html`, atau `response.url` berisi `accounts.google.com`: "Spreadsheet tidak dapat diakses. Pastikan link dibagikan dengan akses 'Siapa saja yang memiliki link'."
- Tidak memeriksa host `response.url`, karena redirect ekspor Google bisa mengarah ke host lain yang sah.

### 4. Pemilih berkas CSV (`src/services/csvFilePicker.ts`)

```ts
export interface CsvPickerPort {
  pick(): Promise<{ canceled: true } | { canceled: false; uri: string; name: string | null; mimeType: string | null }>;
  readText(uri: string): Promise<string>;
}

export type PickFileOutcome =
  | { kind: 'cancelled' }
  | { kind: 'unsupported'; message: string }   // XLSX atau format lain
  | { kind: 'unreadable'; message: string }    // readText gagal
  | { kind: 'picked'; text: string };
export async function pickCsvText(port: CsvPickerPort): Promise<PickFileOutcome>;
```

- `pickCsvText` memanggil `detectFormat` setelah `pick()`. Bila XLSX, kembalikan `unsupported` dengan `xlsxUnsupported`. Bila `not_csv`, kembalikan `unsupported` dengan `CSV_NOT_READABLE`.
- Adapter Expo di `expoAdapters.ts` (`expoCsvPickerPort`):
  - `pick()`: `DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'application/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], copyToCacheDirectory: true, multiple: false })`. Tipe tambahan dibutuhkan agar berkas XLSX bisa dipilih lalu ditolak dengan pesan yang benar (Requirement 4.2).
  - `readText(uri)`: `FileSystem.readAsStringAsync(uri, { encoding: 'utf8' })`.
- Pembatalan (`canceled: true`) mengembalikan `cancelled`, dan layar tidak berubah (Requirement 3.3).

### 5. Store action (`src/store/scenarioImport.ts`, `src/store/scenario.ts`, `src/store/StoreProvider.tsx`)

```ts
export function createImportedProject(
  state: AppState,
  input: { title: string; productId: string; confluenceFolderUrl?: string },
  drafts: ImportedCaseDraft[],
  seed: IdSeed,
): { state: AppState; result: Validated<{ projectId: string; imported: number }> };
```

Revisi R1: fungsi ini menggantikan `importScenarioRows` yang ditulis sebelumnya. Project dan test case dibuat dalam satu perubahan state.

- Validasi form memakai aturan `createProject` yang sudah ada: judul kosong memakai `Judul project wajib diisi`, dan produk di luar BRImo atau Qita ditolak. Bila ada error, state tidak berubah.
- `drafts` kosong: `emptyImport`. Tidak ada project yang dibuat.
- `mode` diisi `manual`. `frdText` dan `trdText` tidak ditulis (R1).
- `order` berurutan 1..n mengikuti urutan draft (Requirement 8.6).
- ID project dan test case dibuat dengan `freshIds` dan `seed`, dengan `allIds(state)` sebagai daftar ID yang sudah dipakai. Tidak ada `Activity` baru.
- Field opsional ditulis hanya bila ada nilainya.
- Pemeriksaan `sourceId` duplikat tidak diperlukan lagi karena project selalu baru. Dedup dalam sumber tetap dijalankan di mapper (D5 dan D6).

`scenario.ts` diubah sedikit:

- `allIds` dan `freshIds` diekspor.
- `updateScenarioTestCase` menyalin `sourceId` dan `scenarioType` dari data lama, sehingga edit manual tidak menghapus referensi sumber.

`StoreProvider.tsx` menambah `createProjectFromImport(input, drafts): Validated<{ projectId; imported }>` (menggantikan `importScenarioCsv`, R1). Aksi ini memakai `takeSeed()`, menambah `counterRef` sebesar jumlah draft ditambah satu untuk project, lalu `commit` sekali.

### 6. Layar impor dan Tombol_Generate (`src/screens/scenario/ScenarioImportScreen.tsx`)

Perubahan di tempat lain:

- `DashboardScreen.tsx`: prop baru `onStartImport?: () => void`. Tombol "Generate" (`dash.generate`) di bawah judul Scenario. Tombol langsung memanggil `onStartImport` tanpa memeriksa project Draft (R1). Notice "Belum ada project Draft" tidak lagi ada.
- `MainTabNavigator.tsx`: meneruskan `onStartImport={() => setFlow({ step: 'import', projectId: null })}`.
- `ScenarioFlow.tsx`: `ScenarioStep` menjadi `'new' | 'import' | 'editor' | 'review' | 'run' | 'confirm'`. Render `import` diletakkan sebelum pemeriksaan `projectId`. `onImported(projectId)` memanggil `onChange({ step: 'review', projectId })` (Requirement 10.1).

Isi layar:

- Form project di bagian atas (R1): `TextInput` judul (wajib), pilihan produk BRImo atau Qita (wajib), dan `TextInput` link folder Confluence (opsional). Mode tidak tampil dan selalu `manual`.
- Setelah form valid, dua tombol: "Impor file CSV" dan "Impor dari link spreadsheet". Mode link menampilkan `TextInput` dan tombol "Ambil".
- `existingSourceIds` berisi himpunan kosong, karena project selalu baru. Dedup dalam sumber tetap dijalankan di mapper.
- Alur file: `pickCsvText(expoCsvPickerPort)`, lalu `importCsvText`.
- Alur link: `parseSpreadsheetLink`, lalu `fetchSpreadsheetCsv`, lalu `importCsvText`.
- Hasil impor sukses ditampilkan dulu sebagai kartu Hasil_Impor (diimpor, dilewati, ditolak) dengan tombol "Lanjut ke review". Store belum dipanggil pada tahap ini.
- Tombol "Lanjut ke review" memanggil `store.createProjectFromImport(input, drafts)`. Project dan test case disimpan bersamaan (R1). Setelah itu `onImported(projectId)` membuka review.
- Bila judul atau produk belum valid, tombol impor tidak aktif dan pesan dari `validateImportForm` tampil. Bila impor gagal, form tetap terisi dan project tidak dibuat.
- `validateImportForm(input)` berada di `src/utils/scenarioImport.ts` sebagai fungsi murni, agar bisa diuji dengan tes `.ts`. Aturannya sama dengan validasi `createImportedProject`.
- Error dari parser, header, atau jaringan tampil sebagai Notice. Store tidak berubah.
- Header yang hilang ditampilkan sebagai daftar nama kolom.
- Tidak ada pemilih tab (Requirement 5.11, 3.4).

### 7. Layar run (`src/components/RunTestCaseDropdown.tsx`, `src/screens/scenario/ScenarioRunScreen.tsx`)

`RunTestCaseDropdown` memakai `formatTcLabel(index + 1, name)` dan `detailFields` dari `tcDropdownModel.ts`.

```ts
type Props = {
  index: number;
  testCase: ScenarioTestCase;
  result: RunResult | null;
  evidence: EvidenceItem[];
  expanded: boolean;
  onToggle: () => void;
  onSetResult: (value: RunResult | null) => void;
  // Bagian evidence dirender oleh induk melalui children agar komponen tetap ringan.
  children?: React.ReactNode;
};
```

- Header: label "TC NN - <nama>", ikon `chevron-down` atau `chevron-up`, `accessibilityRole="button"`, `accessibilityState={{ expanded }}`.
- Isi terbuka: Function, Scenario, Data test (`-` bila kosong), Test step (bernomor), Expected result.
- Status: tiga chip Pass, Fail, Blocked. Bila `result` null, teks "Not run" tampil.
- Setiap dropdown bisa terbuka bersamaan. `ScenarioRunScreen` menyimpan `Set` id yang terbuka.

`ScenarioRunScreen` props:

```ts
type Props = {
  projectId: string;
  results: RunDraft;                       // RunDraft = Record<tcId, RunTestCaseResult>, dimiliki ScenarioFlow
  onResultsChange: (next: RunDraft) => void;
  session: Session;
  testerDisplayName: string | null;
  onBusyChange: (busy: boolean) => void;   // ScenarioFlow mengabaikan tombol back saat upload
  onClose: () => void;
};
```

Evidence per test case:

- "Tambah evidence" membuka panel. Panel memuat `DeviceChips` dengan `labels={DEVICE_LABELS}` dan `selected` awal `null`, serta tombol "Kamera" dan "Galeri".
- Menekan Kamera atau Galeri tanpa device: `sc.run.needDevice` ("Pilih perangkat terlebih dahulu"). Picker tidak dibuka (Requirement 12.4).
- Dengan device: `pickMedia(expoPickerPort, source)`, lalu `importMedia(uri, type)`, lalu `EvidenceItem` dengan `device`, `deviceInfo: readDeviceInfo(productApp?.name)`, dan `capturedAt`.
- Hapus evidence: `removeEvidenceFile(uri)` setelah item dihapus dari draft (Requirement 12.8).
- Ubah device: `DeviceChips` per evidence, tanpa mengganti file (Requirement 12.7). Memakai `retagEvidenceDevice(list, tcId, evidenceId, device, DEVICE_LABELS)`.
- Perilaku izin dan pesan Requirement 12.10 mengikuti `pickMedia` yang sudah ada.

Folder link:

- Field "Link folder Confluence" di atas daftar dropdown.
- Nilai awal `folderUrlPrefill(state, project)`, yaitu `confluenceFolderUrl` project atau nilai terakhir per produk.
- Field bisa diedit sampai upload ditekan (Requirement 13.3).

### 8. Selesai & Upload (`src/store/scenarioUpload.ts`, `src/screens/scenario/ScenarioRunScreen.tsx`)

Logika murni di `scenarioUpload.ts`:

```ts
export const UPLOAD_MESSAGES = { folderRequired: 'Masukkan link folder Confluence terlebih dahulu.' } as const;

export function prepareUpload(folderInput: string):
  | { ok: true; folderUrl: string }
  | { ok: false; message: string };

/** Satu entri per test case, urut order. Test case tanpa draft menjadi null (Not run). */
export function buildRunResults(
  testCases: ScenarioTestCase[],
  draft: Record<string, RunTestCaseResult>,
): RunTestCaseResult[];
```

- `prepareUpload`: input kosong atau spasi menghasilkan `folderRequired`. Input lain diperiksa `parseConfluenceFolderUrl`. Bila gagal, pesan parser dipakai. Bila lolos, `folderUrl` hasil trim dikembalikan.
- Tidak ada pemeriksaan status atau evidence (Requirement 13.2 dan 13.9).

Alur tombol di `ScenarioRunScreen`:

1. `busy` dinyalakan. Tombol "Selesai & Upload" dinonaktifkan dan `submittingRef` mencegah ketukan ganda.
2. `prepareUpload(folderInput)`. Gagal berarti Notice dengan pesan, lalu berhenti. Tidak ada `confirmRun` atau `publishRun`.
3. `buildRunResults(testCases, results)`.
4. `confirmRun(projectId, runResults, new Date(), { personalNumber, displayName }, folderUrl)`. Gagal berarti pesan error pertama dari `errors`. `confirmProjectRun` juga menyimpan `folderUrl` ke `confluenceFolderUrl` project dan mengubah status ke Completed dalam satu perubahan state (Requirement 13.7 dan 15.1).
5. `publishRun(saved.value.id, session)`. Hasil ditampilkan dengan `ConfluenceBadge` dan `message`. Hasil `not_sent`, `partial`, atau `failed` tetap tersimpan sebagai Run_Card dengan aksi kirim ulang (Requirement 15.3 dan 15.5).
6. Tombol "Tutup" memanggil `onClose`.

Tidak ada layar konfirmasi dan tidak ada dialog (Requirement 13.8).

### 9. Body Screen Capture per device (`src/utils/confluenceBody.ts`, `src/services/confluencePublish.ts`)

```ts
/** Device_Terpakai: label yang dipakai evidence run. Daftar_Device lebih dulu, lalu label lain menurut kemunculan. */
export function deviceRowLabels(run: ProjectRun, catalog: readonly string[] = DEVICE_LABELS): string[];
```

- `confluencePublish.ts`: `buildConfluenceStorageBody({ run, testCases, deviceLabels: deviceRowLabels(run, deps.deviceLabels ?? DEVICE_LABELS) })`. `PublishDeps.deviceLabels` menjadi opsional.
- `StoreProvider.tsx`: `deviceLabels: DEVICE_LABELS` menggantikan `deviceLabelsForPlatform(Platform.OS)`. Impor `Platform` dan `deviceLabelsForPlatform` dihapus bila tidak dipakai lagi di file itu.
- Builder tidak berubah bentuknya. Dengan `deviceLabels` berisi Device_Terpakai, jumlah baris tabel menjadi 7 bila tidak ada evidence, atau 7 + jumlah device yang dipakai (Requirement 14.5 dan 14.6).
- Retry (`retryPublish` dengan `pageId` yang sudah ada) hanya mengunggah lampiran dan tidak membuat ulang body (Phase 4).
- `resultCell(null)` tetap "NOT RUN" sesuai Requirement 14.10.

### 10. Label device (`src/constants/config.ts`)

```ts
export const DEVICE_LABELS: readonly string[] = ['Android', 'iOS', 'Huawei'];
// ANDROID_DEVICE_LABELS, IOS_DEVICE_LABELS, dan deviceLabelsForPlatform dibiarkan:
// GuidedRunScreen.tsx (tidak lagi dirender) masih mengimpornya.
```

- `DeviceChips` default ke `DEVICE_LABELS` dan otomatis berubah.
- `retagEvidenceDevice` default ke `DEVICE_LABELS`.
- Layar run tidak memakai `deviceLabelsForPlatform` (Requirement 12.12).

### 11. Diagnosis dan klasifikasi kegagalan unggah lampiran (`src/services/confluencePublish.ts`, layanan upload lampiran)

Gejala: halaman SC berhasil dibuat, lalu unggah evidence gagal. Status run menjadi `partial`, dan pesan yang tampil hanya "Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN". Kirim ulang juga gagal untuk lampiran yang sama. Pesan ini menyembunyikan penyebab asli.

Langkah diagnosis (dikerjakan di task 15.1 sebelum perbaikan):

- Jalur kode: `uploadItems` memanggil `deps.client.uploadAttachment`, lalu `retryPublish` mengulang lampiran yang ada di `failedAttachments`.
- Dugaan yang diperiksa: bentuk FormData/multipart di React Native, URI lokal yang tidak terbaca setelah dipindah ke penyimpanan app, timeout untuk berkas besar, header `Content-Type` atau `X-Atlassian-Token`, dan endpoint attachments untuk halaman yang baru dibuat.
- Hasil diagnosis dicatat di laporan task 15.1. Penyebab yang terbukti yang diperbaiki.

Klasifikasi kegagalan. Bentuk berikut adalah usulan awal. Tipe error yang sudah ada di layanan boleh dipakai bila lebih sederhana.

```ts
export type AttachmentFailureKind = 'network' | 'timeout' | 'permission' | 'file_missing' | 'server_response';

/** Mengubah error unggah satu lampiran menjadi kode dan pesan yang tetap. */
export function describeAttachmentFailure(
  fileName: string,
  error: { kind: AttachmentFailureKind; status?: number; serverMessage?: string },
): { code: string; message: string };
```

| Jenis | Kode | Pesan (contoh) |
|---|---|---|
| `network` | `ATTACH_NETWORK` | "Lampiran {nama}: tidak dapat terhubung ke Confluence. Periksa koneksi/VPN." |
| `timeout` | `ATTACH_TIMEOUT` | "Lampiran {nama}: unggah melebihi batas waktu. Coba lagi dengan koneksi stabil." |
| `permission` | `ATTACH_PERMISSION` | "Lampiran {nama}: Confluence menolak akses (401/403). Periksa sesi BRIAM, token cadangan, dan izin halaman." |
| `file_missing` | `ATTACH_FILE_MISSING` | "Lampiran {nama}: berkas evidence tidak ditemukan. Tambahkan ulang evidence di layar run." |
| `server_response` | `ATTACH_SERVER` | "Lampiran {nama}: Confluence merespons {status}. {serverMessage}" |

- Pesan umum "Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN" hanya dipakai untuk `network` (Requirement 14.11).
- Hasil klasifikasi masuk ke `lastError` run melalui jalur `failedAttachments` yang sudah ada. Tidak ada field baru di App_State, dan `STATE_VERSION` tetap 2.
- `retryPublish` memakai `pageId` yang tersimpan dan mengunggah hanya lampiran di `failedAttachments` (Requirement 14.12).

## Data Models

Perubahan pada `src/types/scenario.ts`:

```ts
export type ScenarioType = 'Normal' | 'Variasi' | 'Abnormal';

export type ScenarioTestCase = {
  // ... field yang sudah ada ...
  sourceId?: string;            // Test Scenario ID dari sumber; tidak ada bila kosong
  scenarioType?: ScenarioType;  // tidak ada bila nilai sumber tidak dikenal
};
```

Perubahan pada `src/services/workspaceStorage.ts`, fungsi `isScenarioTestCase`:

- Bila `sourceId` ada, harus string.
- Bila `scenarioType` ada, harus salah satu dari tiga nilai.
- Data tanpa kedua field tetap valid (Requirement 17.4).

Tidak ada migrasi. `STATE_VERSION` tetap 2 (Requirement 17.1 dan 17.2). Field `evidence.device` dan `deviceInfo` yang sudah ada dipakai ulang (Requirement 17.5).

`ProjectRun` tidak berubah. `total`, `pass`, `fail`, dan `blocked` dihitung oleh `buildProjectRun`. Selisihnya adalah Not run dan tidak disimpan (Requirement 15.2).

## Correctness Properties

Properti berikut diuji dengan fast-check v4 (`fc.array(fc.constantFrom(...))` dan `fc.string()` untuk generator; `fc.stringOf` tidak dipakai).

### Property 1: Round-trip CSV

**Validates: Requirements 6.2, 6.3**

Untuk setiap tabel valid `t`, `parseCsv(writeCsv(t))` menghasilkan `{ ok: true, rows: t }`. Memvalidasi Requirement 6.2 dan 6.3. Generator menyertakan koma, kutip, `\r`, `\n`, dan spasi.

### Property 2: Abaikan BOM dan gaya akhir baris

**Validates: Requirements 4.1, 6.1**

Untuk setiap tabel valid `t`, teks `"\uFEFF" + writeCsv(t).replace(/\n/g, "\r\n")` menghasilkan `rows` sama dengan `t`. Memvalidasi Requirement 4.1 dan 6.1.

### Property 3: Header tidak bergantung urutan kolom

**Validates: Requirements 4.3**

Untuk setiap tabel impor valid dengan header `H` dan data `D`, dan setiap permutasi kolom `π`, `importCsvText(permute(π, text))` menghasilkan `drafts` dan `summary` yang sama dengan `importCsvText(text)`. Memvalidasi Requirement 4.3.

### Property 4: Invarian dedup

**Validates: Requirements 7.1, 7.2, 7.5**

Untuk setiap sumber dan himpunan `E` ID yang sudah ada:
(a) setiap `sourceId` pada draft unik dan tidak ada di `E`;
(b) untuk setiap ID non-kosong yang muncul di beberapa baris yang lolos skip, hanya kemunculan pertama yang diimpor;
(c) `imported + skipped + rejected` sama dengan jumlah baris data.
Memvalidasi Requirement 7.1, 7.2, dan 7.5.

### Property 5: Kolom sumber terlarang tidak masuk

**Validates: Requirements 9.1, 9.2**

Untuk setiap baris dengan nilai acak pada Actual Result, Status Android, Status iOS, Tester, Notes, dan Defect ID (memakai nilai penanda unik), setiap draft hanya memiliki kunci `functionName`, `name`, `testData`, `steps`, `expectedResult`, `sourceId`, atau `scenarioType`, dan tidak ada nilai penanda di mana pun. Memvalidasi Requirement 9.1 dan 9.2.

### Property 6: Project baru memuat tepat hasil impor

**Validates: Requirements 2.6, 2.7, 8.6** (direvisi R1)

Untuk setiap himpunan draft `m >= 1` yang lolos mapper dan form valid: `createImportedProject` menghasilkan satu project Draft baru dengan `m` test case, order `1..m` mengikuti urutan draft, seluruh id berbeda, dan `mode` `manual` tanpa `frdText` atau `trdText`. Untuk `m = 0`, state tidak berubah dan tidak ada project yang dibuat (Requirement 2.5).

### Property 7: Baris Screen Capture sama dengan Device_Terpakai

**Validates: Requirements 14.5, 14.6**

Untuk setiap run acak dengan evidence berlabel dari Daftar_Device atau label tambahan: `deviceRowLabels(run)` memuat tepat satu label per device yang dipakai, dengan urutan Daftar_Device lebih dulu. Jumlah baris "Screen Capture (" di setiap tabel sama dengan jumlah label itu. Bila tidak ada evidence, setiap tabel memiliki tepat tujuh baris. Memvalidasi Requirement 14.5 dan 14.6.

### Property 8: Upload tanpa folder link diblokir

**Validates: Requirements 13.2, 13.4, 13.5, 13.9**

Untuk setiap string folder yang kosong atau hanya spasi, `prepareUpload` gagal dengan `folderRequired`, dan dengan spy, `confirmRun` dan `publishRun` tidak dipanggil. Untuk setiap hasil run (termasuk null dan tanpa evidence) dengan folder valid, `prepareUpload` berhasil. Memvalidasi Requirement 13.2, 13.4, 13.5, dan 13.9.

### Property 9: Parsing link dan penolakan host

**Validates: Requirements 5.2, 5.3, 5.5, 5.6**

Untuk setiap ID `[A-Za-z0-9_-]{5,}` dan gid digit atau null, membangun `https://docs.google.com/spreadsheets/d/<id>/edit#gid=<gid>` lalu parsing menghasilkan ID dan gid yang sama. Untuk setiap host selain `docs.google.com` (termasuk akhiran palsu seperti `docs.google.com.example.com`), parsing gagal dengan pesan host dan `fetchImpl` tidak dipanggil. Memvalidasi Requirement 5.2, 5.3, 5.5, dan 5.6.

### Property 10: Round-trip App_State untuk field impor

**Validates: Requirements 17.3, 17.4, 17.8**

Untuk setiap App_State valid yang memuat `ScenarioTestCase` dengan `sourceId` dan `scenarioType`, `deserialize(serialize(state))` sama dengan `state`. Memvalidasi Requirement 17.3, 17.4, dan 17.8.

Contoh (tidak diuji dengan properti):

- Header yang hilang menampilkan daftar nama kolom (Requirement 4.5).
- XLSX menampilkan pesan yang benar dan store tidak berubah (Requirement 4.2).
- `Jenis Scenario` bernilai "Lainnya" menghasilkan draft tanpa `scenarioType` (Requirement 7.4).
- Test Steps "1. Buka\n2. Login\n\n" menghasilkan dua langkah (Requirement 8.2).

## Error Handling

| Kondisi | Pesan (Indonesia) | Perubahan state |
|---|---|---|
| Judul project kosong (sudah ditangani review) | Judul project wajib diisi | Tidak ada |
| Produk belum dipilih (R1) | Produk wajib dipilih | Tidak ada |
| Impor gagal pada tahap apa pun (R1) | Pesan sesuai baris error di atas | Project tidak dibuat |
| Format XLSX | Format XLSX belum didukung. Ekspor sheet sebagai CSV. | Tidak ada |
| CSV rusak atau tidak bisa dibaca | File tidak dapat dibaca. Pastikan berkas adalah CSV. | Tidak ada |
| Header tidak lengkap | Header file tidak sesuai template Scenario, disertai kolom yang hilang | Tidak ada |
| Tidak ada baris yang bisa diimpor | Tidak ada test case yang dapat diimpor | Tidak ada |
| Host bukan docs.google.com | Link spreadsheet harus berasal dari docs.google.com | Tidak ada jaringan |
| Link tanpa ID | Link spreadsheet tidak dikenali | Tidak ada jaringan |
| Spreadsheet tidak publik atau meminta login | Spreadsheet tidak dapat diakses. Pastikan link dibagikan dengan akses 'Siapa saja yang memiliki link'. | Tidak ada |
| Gagal jaringan | Spreadsheet tidak dapat diambil. Periksa koneksi internet. | Tidak ada |
| Evidence tanpa device | Pilih perangkat terlebih dahulu | Picker tidak dibuka |
| Izin kamera atau galeri ditolak | Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence. | Tidak ada |
| Folder link kosong saat upload | Masukkan link folder Confluence terlebih dahulu. | Run tidak disimpan, Confluence tidak dipanggil |
| Folder link tidak valid saat upload | Pesan `parseConfluenceFolderUrl` | Run tidak disimpan, Confluence tidak dipanggil |
| Sesi BRIAM ditolak tanpa token cadangan | SSO BRIAM tidak diterima Confluence. Atur token cadangan di menu Profil. | Run tersimpan dengan `not_sent` (Phase 4) |
| Simpan state gagal | Data gagal disimpan. | Sesuai `persist` yang sudah ada |

Upload tidak menunggu status atau evidence. Test case tanpa Status_TC tampil "Not run" di layar run dan "NOT RUN" di halaman SC.

## Testing Strategy

Tes memakai Jest dengan `jest-expo`. File tes berekstensi `.ts` di folder `__tests__`.

Unit dan property test:

- `src/utils/__tests__/csvParser.roundtrip.test.ts`: P1 dan P2.
- `src/utils/__tests__/csvParser.test.ts`: kutip, baris baru di dalam kutip, CRLF, BOM, `""`, kutip tidak tertutup, karakter setelah kutip penutup, baris kosong dibuang.
- `src/utils/__tests__/scenarioImport.properties.test.ts`: P3, P4, dan P5.
- `src/utils/__tests__/scenarioImport.test.ts`: contoh untuk XLSX (ekstensi dan MIME), header hilang, Jenis tidak dikenal, pemecahan langkah bernomor, ID kosong, Expected Result multi-baris dengan awalan "- ", pipeline `importCsvText` (kasus kosong dan berhasil).
- `src/utils/__tests__/spreadsheetLink.test.ts`: P9 dan contoh (gid di query dan fragment, gid tidak valid, tanpa ID, ada `@`).
- `src/services/__tests__/spreadsheetFetch.test.ts`: memakai `fetchImpl` palsu. Memverifikasi tidak ada header `Cookie`, `Authorization`, atau token, `credentials` `omit`. Memverifikasi pesan untuk status 401 dan 403, respons HTML, dan exception jaringan.
- `src/services/__tests__/csvFilePicker.test.ts`: port palsu untuk cancel, XLSX, format lain, dan berkas CSV dengan MIME Excel.
- `src/store/__tests__/scenarioImport.test.ts`: P6 (versi R1), contoh judul kosong, produk tidak valid, `drafts` kosong (tidak ada project dibuat), dan mode `manual` tanpa FRD dan TRD.
- `src/store/__tests__/seedCleanup.test.ts` (R3 dan R4): state awal kosong pada instalasi baru. `createSeedData` tetap mengembalikan seed untuk tes. Pembersihan menghapus hanya record seed yang ID dan kontennya cocok, mempertahankan record user dan record seed yang sudah diubah, dan menghasilkan hasil sama bila dijalankan dua kali.
- `src/store/__tests__/scenarioUpload.test.ts`: P8, `buildRunResults` dengan null dan urutan order, dan urutan panggilan `confirmRun` lalu `publishRun`.
- `src/utils/__tests__/confluenceBody.deviceRows.test.ts`: P7.
- `src/constants/__tests__/deviceLabels.test.ts`: `DEVICE_LABELS` sama dengan `['Android', 'iOS', 'Huawei']`, dan `DeviceChips` memakai daftar itu.
- `src/services/__tests__/workspaceStorage` (yang sudah ada): tambahkan contoh P10 untuk `sourceId` dan `scenarioType`.

Verifikasi manual di perangkat (ditandai "(manual)" pada tasks):

- Pemilih berkas di Expo Go dan APK: CSV dipilih, XLSX ditolak, pembatalan tidak mengubah state.
- Link Google Sheets publik dengan dan tanpa gid, dan link privat (pesan akses).
- Upload ke Confluence: halaman SC dibuat di folder, baris Screen Capture hanya untuk device yang dipakai, lampiran tampil.
- Folder kosong memblokir upload. Izin kamera dan galeri. Evidence wajib memilih device.

Preservation: `src/__tests__/preservation.test.ts` tetap lulus karena Phase_1_Files tidak disentuh.

## Dampak pada Tes dan Kode yang Ada

- `src/utils/__tests__/confluenceBody.examples.test.ts`, `confluenceBody.p24.test.ts`, `src/services/__tests__/confluencePublish*.test.ts`, dan `confluenceSecrets.p26.test.ts` memakai `['Huawei', 'Fold', 'iOS']` atau `DEVICE_LABELS` lama. Tes yang menghitung baris Screen Capture harus diperbarui ke Device_Terpakai. Tes yang memakai label eksplisit tetap valid untuk builder.
- `GuidedRunScreen.tsx` dan `RunConfirmationScreen.tsx` tetap ada dan tetap dikompilasi. Bila ada tes untuk file ini, tes itu tetap berlaku.
- Komentar `resultCell` di `confluenceBody.ts` masih menyebut "Open Question 3". Komentar itu diperbarui di tahap implementasi.

## Requirement Traceability (ringkas)

| Requirement | Design |
|---|---|
| 1, 2, 3 | D1, D2, bagian 4, 6 |
| 4, 6 | bagian 1, 2, P1, P2, P3 |
| 5 | bagian 3, P9 |
| 7, 8, 9 | bagian 2, 5, P4, P5 |
| 10 | Alur review yang sudah ada, bagian 6 |
| 11, 12 | bagian 7, D11, D13 |
| 13 | bagian 8, P8 |
| 14 | bagian 9, P7, D12 |
| 15 | bagian 8, `buildProjectRun` |
| 16 | Tidak ada perubahan pada pembuatan run dari impor |
| 17 | Data Models, P10, tanpa migrasi |
| 18 | Paket `expo-document-picker`, Phase_1_Files tidak disentuh |
| 19 | R1 sampai R4 (revisi review user) |

## Revisi Desain: Hasil Uji Pengguna (Task 14)

Bagian ini mencatat temuan user dari uji di perangkat pada layar Generate Test Cases. Requirement terkait ada di `requirements.md` Requirement 20 dan 21, serta Requirement 2, 3, 4, 5, dan 13 yang sudah ada.

| No | Temuan | Perubahan desain |
|---|---|---|
| R5 | Link dan CSV ditolak "Header file tidak sesuai template Scenario" padahal kolom wajib ada. Penyebab yang diduga: BOM di sel pertama, spasi tidak putus (U+00A0), kapitalisasi, dan tanda baca di sekitar nama. | `normalizeHeaderName` di `src/utils/scenarioImport.ts`: hapus U+FEFF, ubah U+00A0 dan spasi Unicode (`\p{Zs}`) menjadi spasi, trim, gabungkan spasi berulang, huruf kecil, lalu buang tanda kutip, titik, dan titik dua di awal dan akhir. `checkTemplateHeader` memakai fungsi ini. Header_Wajib tidak berubah. Daftar kolom hilang memakai nama asli dari template. |
| R6 | Link dengan gid dua kali (`edit?gid=X#gid=X`) gagal atau menghasilkan URL ekspor yang salah. | `parseSpreadsheetLink` mengambil gid dari fragment lalu query, harus digit (D14). `buildExportUrl` hanya menulis satu `gid`. |
| R7 | Setelah CSV atau link berhasil dibaca, tidak ada konfirmasi. | Komponen `FileReadyCard` (`src/components/FileReadyCard.tsx`) menerima nama sumber dan jumlah baris data. Model teksnya dibuat fungsi murni `fileReadySummary` di `src/utils/fileReadyModel.ts`. `ScenarioImportScreen` menyimpan `ready` hanya setelah baca dan impor berhasil. Kartu tampil di atas tombol "Lanjut ke review". |
| R8 | Tidak ada snackbar untuk perubahan test case, tidak ada indikator loading, dan ketukan ganda memulai aksi dua kali. | Lihat D15 sampai D17. |

| No | Keputusan | Alasan dan alternatif |
|---|---|---|
| D14 | gid diambil dari fragment `#gid=` lalu dari query `gid`. Nilai harus digit. Jika kedua tempat memuat gid dan nilainya berbeda, fragment dipakai. URL ekspor hanya memuat satu `gid`. | URL yang disalin dari browser sering memuat gid di query dan fragment sekaligus. Pengambilan satu nilai mencegah parameter ganda. |
| D15 | `SnackbarProvider` (`src/components/SnackbarProvider.tsx`) memberi hook `useSnackbar()` dengan fungsi `show(message)`. Hanya satu pesan aktif, pesan baru menggantikan yang lama, pesan hilang otomatis dan dapat ditutup. Provider dipasang di `MainTabNavigator.tsx` di dalam `StoreProvider`. | Satu komponen global cukup untuk semua layar tanpa meneruskan prop. Memakai `Animated` dari React Native, tanpa paket baru (Requirement 18.2). |
| D16 | Pola loading: state `busy` untuk tampilan (`ActivityIndicator` dan `disabled`) dan guard sinkron `busyRef` untuk mencegah ketukan kedua. Guard ini dibungkus `runOnce` di `src/utils/singleFlight.ts`, dan dipakai ulang oleh `submittingRef` pada Tombol_Selesai_Upload (task 7.1). | `setState` belum terbaca saat dua ketukan terjadi dalam satu frame. Ref menutup celah itu. |
| D17 | Pesan snackbar (Indonesia): "Test case ditambahkan", "Test case diperbarui", "Test case dihapus", "Project disimpan", "Evidence ditambahkan", "Evidence dihapus". Teks dibuat di `src/utils/snackbarMessages.ts`. | Teks di satu tempat memudahkan tes dan menjaga bahasa konsisten. |
