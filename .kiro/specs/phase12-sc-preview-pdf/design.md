# Design Document: Phase 12, Preview SC Page dan Project Export as PDF

## Overview

Phase 12 menambah dua fitur di aplikasi QAvolution (Expo SDK 58, React Native 0.88, TypeScript):

1. **Preview SC Page** di Detail Project. Tombol baru `pd.preview` membuka Layar_Preview yang menampilkan ScDocument: Sampul, satu Tabel_TC per test case, dan Capture_Device per test case. Bawaannya Versi_Lokal dari data project di HP. Project dengan `project.scPage.pageId` mendapat pilihan Versi_Confluence yang membaca body storage SC_Page dan mengunduh gambar evidence saat baris device dibuka.
2. **Export PDF** dari item ketiga Menu_FAB Workspace (`ws.fabExport`). Layar_Export punya Mode_Project dan Mode_Link. Aplikasi mencoba Endpoint_PDF_Confluence lebih dulu. Bila gagal (tanpa SC_Page, tanpa PAT, offline, 401/403, respons bukan PDF, timeout, host ditolak), aplikasi membuat PDF_Lokal dengan `expo-print`. Layar hasil menampilkan sumber dan Alasan_Cadangan, lalu tombol Simpan (Storage Access Framework, Android saja) dan Buka (intent VIEW).

Satu model data murni (`ScDocument`) dipakai Preview dan PDF_Lokal, sehingga isi keduanya sama. Model dibangun dari dua sumber: data lokal (`scDocumentFromProject`) atau hasil urai SC_Page (`scDocumentFromPage`). Nama berkas evidence selalu berasal dari `attachmentPlan`, satu sumber nama yang juga dipakai saat mengirim ke Confluence.

### Keputusan desain utama

| Keputusan | Alternatif yang ditimbang | Alasan |
| --- | --- | --- |
| Satu model `ScDocument` untuk Preview dan PDF | Render Preview dari body storage, PDF dari data lokal | Satu pembangun murni mudah diuji dengan fast-check; Preview dan PDF tidak bisa berbeda isi. |
| Preview dirender dengan komponen React Native | WebView dari HTML PDF | `react-native-webview` tidak terpasang dan paket baru dibatasi satu (`expo-print`). |
| PDF_Lokal dari HTML lewat `expo-print` | Menyusun PDF manual | `printToFileAsync` sudah memakai WebView Android untuk mencetak; gambar disematkan sebagai data URI sesuai anjuran dokumentasi Expo ([Expo Print](https://docs.expo.dev/versions/latest/sdk/print/)). |
| Pemeriksaan PDF dengan 5 byte pertama `%PDF-` | Awalan base64 `JVBERg` | `JVBERg` hanya cocok untuk teks persis `%PDF` dengan padding. PDF nyata diawali `%PDF-1.x`, base64 `JVBERi0`. Byte pertama dibaca lewat `readAsStringAsync` base64 dengan `position: 0, length: 8`, lalu didekode. |
| Mode_Link memvalidasi SC_Page sebelum mencoba PDF Confluence | Langsung minta PDF | Halaman yang bukan SC_Page ditolak dengan pesan jelas di kedua jalur. Body yang sudah terbaca dipakai ulang untuk cadangan, jadi tidak ada baca ganda. |
| Penanda tur `projectDetail` naik ke `v2` | Tur "Fitur baru" satu langkah | Aturan jumlah langkah tur layar 3 sampai 4. Versi penanda per layar membuat pengguna lama melihat tur 4 langkah sekali lagi tanpa melanggar aturan itu. |
| Pembersihan cache per fitur saat layar ditutup dan saat export baru dimulai | Registri pembersih global | Kode saat ini tidak punya registri global. Pola yang ada adalah pembersih per fitur (`expoAttachmentCleanup`) dengan tes di `services/__tests__/cacheCleanup.test.ts`. Phase 12 mengikuti pola itu. |

### Riset dan temuan

- **expo-print** ([dokumentasi](https://docs.expo.dev/versions/latest/sdk/print/)): `printToFileAsync({ html, width, height, base64 })` menulis PDF ke cache aplikasi dan mengembalikan `uri`. Ukuran bawaan 612 x 792 (US Letter), jadi A4 diminta dengan `width: 595, height: 842`. Opsi `margins` hanya untuk iOS; di Android margin diatur lewat blok CSS `@page`. Dokumentasi menyarankan gambar inline base64 karena URL aset lokal tidak didukung di iOS. Content was rephrased for compliance with licensing restrictions.
- **expo-file-system/legacy** (sudah terpasang): `StorageAccessFramework.requestDirectoryPermissionsAsync`, `createFileAsync(dirUri, name, mime)`, `writeAsStringAsync(uri, data, { encoding: 'base64' })`, `getContentUriAsync`, `downloadAsync(url, target, { headers })`, `createDownloadResumable(...).cancelAsync()` untuk timeout, dan `readAsStringAsync(uri, { encoding: 'base64', position, length })`.
- **expo-intent-launcher** (sudah terpasang, dimuat lambat di `services/openApp.ts`): `startActivityAsync('android.intent.action.VIEW', { data: contentUri, type: 'application/pdf', flags: 1 })`. Flag 1 adalah `FLAG_GRANT_READ_URI_PERMISSION`.
- **Endpoint_PDF_Confluence**: di browser URL `pdfpageexport.action` membawa `atl_token` sesi. Dengan PAT, server dapat membalas 403, halaman login HTML (status 200), atau PDF. Karena belum diuji, semua hasil selain PDF yang valid diperlakukan sebagai cadangan.
- **Kode yang ada**: `buildConfluenceStorageBody` menulis baris "Screen Capture (<device>)" untuk setiap device di `deviceRowLabels(run)` pada setiap TC (TC tanpa evidence untuk device itu berisi `-`). Gambar memakai `<ac:image><ri:attachment ri:filename="..."/></ac:image>`, video memakai `<ac:link><ri:attachment .../></ac:link>`, nama di-escape dengan `escapeXml`. `readScPageByLink` sudah menangani link `viewpage`, `/spaces/KEY/pages/ID`, `/display/KEY/Title`, dan `/x/<token>` lewat `prepareFolderLink` (yang juga memanggil `resolveAuth` dan `testConnection`).

## Architecture

```mermaid
flowchart TD
  subgraph UI
    PD[ProjectDetailScreen<br/>CoachTarget pd.preview]
    PV[ScPreviewScreen]
    DV[ScDocumentView]
    EV[EvidenceViewer]
    WS[WorkspaceScreen]
    FAB[WorkspaceFab<br/>ws.fabExport]
    EX[ScExportScreen]
  end
  subgraph Store
    SP[StoreProvider<br/>makeScDeps, localScDocument,<br/>loadScPagePreview, exportScPdf*]
  end
  subgraph Murni["utils (murni)"]
    SD[scDocument.ts]
    TP[confluenceTcParse.ts<br/>parseScPage, parseScEvidence]
    CB[confluenceBody.ts<br/>attachmentPlan, deviceRowLabels,<br/>isEvidenceFilename]
    HT[scPdfHtml.ts]
    ST[scExportState.ts]
    FU[confluenceFolderUrl.ts<br/>isAllowedHost]
  end
  subgraph Services
    CS[confluenceSync.ts<br/>resolveScPageLink, readScPageWithEvidence]
    CA[confluenceAttachments.ts]
    PE[scPdfExport.ts]
    PA[pdfAdapters.ts<br/>satu-satunya pengimpor expo-print]
    XA[expoAdapters.ts<br/>satu-satunya pengimpor expo-file-system/legacy]
    OA[openApp.ts<br/>expo-intent-launcher lambat]
  end
  PD --> PV --> DV
  DV --> EV
  WS --> FAB --> EX
  PV --> SP
  EX --> SP
  SP --> SD
  SP --> CS
  SP --> PE
  SD --> CB
  CS --> TP
  PV --> CA
  PE --> CA
  PE --> HT
  PE --> PA
  EX --> ST
  CA --> FU
  PE --> FU
  PA --> XA
  PA --> OA
  CA --> XA
```

### Alur Export

```mermaid
sequenceDiagram
  participant U as User
  participant X as ScExportScreen
  participant S as scPdfExport
  participant C as Confluence
  participant P as pdfAdapters
  U->>X: Pilih project / tempel link, ketuk Export
  X->>S: exportFromProject / exportFromLink (onStep)
  alt Mode_Link
    S->>C: resolveScPageLink + getPageBody + getPage
    C-->>S: body storage
    S->>S: parseScPage, parseScEvidence (tanpa TC -> galat "bukan SC Page")
  end
  alt Ada SC_Page, PAT, host diizinkan
    S->>C: GET pdfpageexport.action?pageId (Bearer, X-Atlassian-Token, timeout 60 dtk)
    C-->>S: status + berkas
    S->>P: readBase64(uri, 8 byte) -> %PDF- ?
  end
  alt PDF valid
    S-->>X: done {source: confluence}
  else cadangan
    S->>P: hapus berkas Confluence (bila ada)
    S->>S: ScDocument (lokal atau dari halaman + unduh gambar)
    S->>S: buildScPdfHtml(doc, imageDataUriOf)
    S->>P: printToFile(html, A4) lalu pindah ke cache/sc-export/
    S-->>X: done {source: local, reason}
  end
  U->>X: Simpan (SAF) / Buka (intent VIEW)
```

### Mesin keadaan Layar_Export

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> resolving: start(link)
  idle --> confluence: start(project ber-SC_Page)
  idle --> building: start(project tanpa SC_Page) / reason no_sc_page
  resolving --> confluence: resolved
  resolving --> error: failed (link, PAT, bukan SC Page)
  confluence --> done: confluenceOk (source confluence)
  confluence --> building: fallback(reason)
  building --> done: built (source local, reason)
  building --> error: failed
  done --> idle: reset
  error --> idle: reset / retry
```

## Components and Interfaces

Semua jalur relatif terhadap `QAvolution/src`.

### utils/scDocument.ts (baru, murni)

```ts
export type ScResult = 'Pass' | 'Fail' | 'Blocked' | null;
export type ScCaptureItem = { filename: string; kind: 'image' | 'video'; localUri?: string };
export type ScCapture = { device: string; items: ScCaptureItem[] };
export type ScDocTc = {
  no: number;                 // 1-based, urutan hasil run
  jiraKey: string | null;     // dari jiraKeyFromValue(project.jiraTestKeys[tcId]) atau ParsedScTc.jiraKey
  functionName: string;
  name: string;               // Scenario
  testData: string;
  steps: string[];
  expectedResult: string;
  result: ScResult;
  missing: boolean;           // true: semua kolom teks berisi MISSING_TEST_CASE
  captures: ScCapture[];      // satu entri per device di deviceRowLabels(run), boleh items kosong
};
export type ScSummary = { pass: number; fail: number; blocked: number; notYet: number; total: number };
export type ScDocumentMeta = {
  title: string;              // judul project, atau judul halaman tanpa "SC - "
  productName: string | null;
  status: ProjectStatus | null;
  testerPn: string | null;
  exportedAt: string;         // ISO
};
export type ScDocument = { source: 'local' | 'confluence'; meta: ScDocumentMeta; summary: ScSummary; tcs: ScDocTc[] };

export function scSummary(tcs: readonly Pick<ScDocTc, 'result'>[]): ScSummary;
export function scDocumentFromProject(input: {
  project: Pick<Project, 'title' | 'status' | 'jiraTestKeys' | 'sentFilenames' | 'sentEvidenceIds'>;
  testCases: ScenarioTestCase[];
  run: Pick<ProjectRun, 'results'>;
  productName: string | null;
  testerPn: string | null;
  deviceLabels?: readonly string[];   // bawaan DEVICE_LABELS
  now: Date;
}): ScDocument;
export function scDocumentFromPage(parsed: ParsedScTc[], evidence: ParsedScEvidence[], meta: ScDocumentMeta): ScDocument;
export function scTitleFromPageTitle(pageTitle: string | null): string;  // buang awalan "SC - "
export function previewModesOf(project: Pick<Project, 'scPage'>): Array<'local' | 'confluence'>;
// ['local', 'confluence'] bila scPage.pageId tidak kosong, selain itu ['local']
```

- `scDocumentFromProject` memakai `existingNamesOf(project, run.results, testerPn)` lalu `attachmentPlan(run, testerPn, existing)` sehingga nama berkas sama persis dengan yang dikirim ke Confluence. `localUri` diisi `uri` evidence.
- Hasil tanpa test case yang cocok memakai `MISSING_TEST_CASE` untuk Function, Scenario, Input Data, Steps (satu item), dan Expected Result, dengan `missing: true`.
- `scDocumentFromPage` memasangkan `ParsedScEvidence.position` ke `ParsedScTc.position`. TC tanpa entri evidence mendapat `captures: []`.

### utils/confluenceTcParse.ts (diperluas)

```ts
export type ParsedScCaptureItem = { filename: string; kind: 'image' | 'video' };
export type ParsedScCapture = { device: string; items: ParsedScCaptureItem[] };
export type ParsedScEvidence = { position: number; captures: ParsedScCapture[] };
export function parseScEvidence(storageBody: string): ParsedScEvidence[];
```

Memakai regex `TABLE`, `ROW`, dan `CELL` yang sudah ada. Baris dengan label `Screen Capture (<device>)` menghasilkan satu `ParsedScCapture`; label device dibuka entitasnya. Di dalam sel, `<ac:image ...><ri:attachment ri:filename="X"/></ac:image>` menjadi `kind: 'image'` dan `<ac:link><ri:attachment ri:filename="X"/></ac:link>` menjadi `kind: 'video'`, berurutan sesuai dokumen. Nama berkas dibuka entitasnya. Tidak pernah throw; masukan bukan string menghasilkan `[]`. `position` dihitung dengan aturan tabel TC yang sama dengan `parseScPage`, sehingga kedua hasil dapat dipasangkan.

### utils/confluenceBody.ts (tambahan kecil)

```ts
export function isEvidenceFilename(name: string): boolean; // EVIDENCE_NAME_PATTERN.test(name)
```

Pola tetap satu sumber; pengunduh lampiran memakai fungsi ini.

### services/confluenceSync.ts (tambahan)

```ts
export type ResolvedScLink =
  | { ok: true; base: string; auth: ConfluenceAuth; pageId: string; pageUrl: string }
  | ReadScPageFail;
export async function resolveScPageLink(url: string, deps: PublishDeps): Promise<ResolvedScLink>;

export type ScPageWithEvidence =
  | { ok: true; base: string; auth: ConfluenceAuth; pageId: string; pageUrl: string; title: string | null;
      tcs: ParsedScTc[]; evidence: ParsedScEvidence[] }
  | ReadScPageFail;
export async function readScPageWithEvidence(
  input: { link: string; pageId?: string },
  deps: PublishDeps,
): Promise<ScPageWithEvidence>;
```

`resolveScPageLink` adalah separuh awal `readScPageByLink` (prepareFolderLink lalu cari pageId bila bentuk display) yang diekstrak. `readScPageByLink` memanggilnya dan perilakunya tidak berubah. `readScPageWithEvidence` membaca `getPageBody` dan `getPage`, lalu menjalankan `parseScPage` dan `parseScEvidence`. Bila `pageId` diberikan (Preview project), link hanya dipakai untuk host dan autentikasi. `auth` hanya hidup di memori dan tidak pernah disimpan atau dicatat.

### services/confluenceAttachments.ts (baru)

```ts
export type CacheDownloadPort = (req: { url: string; target: string; headers: Record<string, string> }) =>
  Promise<{ status: number; uri: string | null }>;
export type AttachmentFetchResult =
  | { ok: true; uri: string }
  | { ok: false; kind: 'bad_name' | 'host_not_allowed' | 'http' | 'network'; status?: number };
export function attachmentDownloadUrl(base: string, pageId: string, filename: string): string;
// `${base}/download/attachments/${encodeURIComponent(pageId)}/${encodeURIComponent(filename)}?api=v2`
export function createConfluenceAttachmentFetcher(deps: {
  base: string; pageId: string; auth: ConfluenceAuth;
  allowedHostSuffixes: readonly string[];
  dir: string;                       // cache/sc-preview/<pageId>/ atau cache/sc-export/img/
  port: CacheDownloadPort;
  removeDir: (dir: string) => Promise<void>;
}): { fetch(filename: string): Promise<AttachmentFetchResult>; cleanup(): Promise<void> };
```

- `fetch` menolak nama yang gagal `isEvidenceFilename` (`bad_name`) dan host yang gagal `isAllowedHost` (`host_not_allowed`) tanpa memanggil `port`.
- Header: `authHeaders(auth)` (PAT menjadi `Authorization: Bearer`).
- Hasil per nama di-cache di memori fetcher, jadi baris device yang dibuka ulang tidak mengunduh ulang.
- Port produksi `expoCacheDownloadPort` di `expoAdapters.ts`: `downloadAsync` dengan headers, dan hapus berkas bila status bukan 200 (pola `expoAttachmentDownloadPort`).
- `cleanup` memanggil `removeDir(dir)`; implementasi produksi menolak jalur di luar `cacheDirectory` dengan `isCachePath`.

### utils/scPdfHtml.ts (baru, murni)

```ts
export const PDF_PAGE_SIZE = { width: 595, height: 842 } as const; // A4 dalam point
export function escapeHtml(s: string): string;                     // & < > " '
export function pdfFileName(title: string): string;
// pageTitle(title) -> ganti [^A-Za-z0-9 ._-] dengan "_" -> pangkas -> potong 120 karakter -> + ".pdf"; judul kosong/hanya spasi atau hasil kosong -> "SC.pdf"
export type ImageDataUriOf = (item: ScCaptureItem) => string | null;   // null = gagal dimuat
export function buildScPdfHtml(doc: ScDocument, imageDataUriOf: ImageDataUriOf, labels: ScPdfLabels): string;
```

- Struktur: `<!DOCTYPE html>`, `<style>` dengan `@page { size: A4; margin: 16mm }`, `.tc { page-break-inside: avoid }`, `.cover { page-break-after: always }`, `img { max-width: 100%; max-height: 180mm }`.
- Sampul: judul, produk, status, PN tester, tanggal export (`formatPageDate`), tabel ringkasan. Nilai kosong ditulis `-`.
- Satu `<table class="tc">` per TC dengan tujuh baris kolom SC_Page, lalu satu baris per Capture_Device. Gambar: `<img src="data:...">` bila `imageDataUriOf` mengembalikan string, selain itu nama berkas dan label gagal dimuat. Video: nama berkas.
- Semua teks lewat `escapeHtml`. Data URI hanya diterima bila cocok `^data:image/(jpeg|png|gif|webp|bmp|heic|heif);base64,[A-Za-z0-9+/=]+$`.
- `labels` (teks kolom dan judul sampul) diberikan pemanggil dari i18n, sehingga fungsi tetap murni.

### utils/scExportState.ts (baru, murni)

```ts
export type FallbackKind = 'no_sc_page' | 'no_pat' | 'network' | 'http' | 'not_pdf' | 'timeout' | 'host_not_allowed';
export type FallbackReason = { kind: FallbackKind; status?: number };
export type ExportSource = 'confluence' | 'local';
export type ExportState =
  | { phase: 'idle' }
  | { phase: 'resolving' }
  | { phase: 'confluence' }
  | { phase: 'building'; reason: FallbackReason }
  | { phase: 'done'; source: ExportSource; fileUri: string; fileName: string; reason?: FallbackReason }
  | { phase: 'error'; messageKey: string; retryable: boolean };
export type ExportEvent =
  | { type: 'start'; mode: 'project' | 'link'; hasScPage: boolean }
  | { type: 'resolved' }
  | { type: 'fallback'; reason: FallbackReason }
  | { type: 'confluenceOk'; fileUri: string; fileName: string }
  | { type: 'built'; fileUri: string; fileName: string }
  | { type: 'failed'; messageKey: string; retryable: boolean }
  | { type: 'reset' };
export function reduceExport(state: ExportState, event: ExportEvent): ExportState;
export function fallbackReason(r: ConfluencePdfResult | { ok: false; kind: 'no_sc_page' | 'no_pat' }): FallbackReason | null;
export function reasonMessageKey(reason: FallbackReason): string; // 'scx.reason.<kind>'
export function isBusy(state: ExportState): boolean;              // resolving | confluence | building
export type ExportableProject = { id: string; title: string; tcCount: number; hasScPage: boolean };
export function exportableProjects(
  projects: readonly Pick<Project, 'id' | 'title' | 'scPage'>[],
  tcCountOf: (projectId: string) => number,
): ExportableProject[];                                             // hanya tcCount > 0, urutan masukan
```

Event yang tidak sah untuk fase saat ini mengembalikan state yang sama (mis. `built` saat `idle`). `start` hanya diterima dari `idle`, `done`, atau `error`.

### services/pdfAdapters.ts (baru, satu-satunya pengimpor `expo-print`)

```ts
export type PdfPort = {
  printToFile(html: string, size: { width: number; height: number }): Promise<string>;
  readBase64(uri: string, opts?: { position: number; length: number }): Promise<string>;
  move(from: string, to: string): Promise<void>;
  ensureDir(uri: string): Promise<void>;
  remove(uri: string): Promise<void>;                    // hanya di dalam cacheDirectory
  download(req: { url: string; target: string; headers: Record<string, string>; timeoutMs: number }):
    Promise<{ status: number; uri: string | null } | { timedOut: true }>;
  saveViaSaf(uri: string, fileName: string): Promise<'saved' | 'cancelled' | 'failed'>;
  openPdf(uri: string): Promise<boolean>;
  cacheRoot(): string | null;
};
export function loadPrint(): { printToFileAsync: (o: object) => Promise<{ uri: string }> } | null; // require lambat
export const expoPdfPort: PdfPort;
```

- `printToFile`: `loadPrint()`; modul tidak ada (Expo Go atau build lama tanpa `-Clean`) melempar galat `pdf_unavailable`.
- Operasi berkas memanggil fungsi baru di `expoAdapters.ts` (`expoPdfFs`: `readBase64`, `move`, `ensureDir`, `removeInCache`, `downloadWithTimeout` lewat `createDownloadResumable` dan `cancelAsync`, `safCreateAndWrite`, `contentUriOf`), sehingga `expo-file-system/legacy` tetap hanya diimpor `expoAdapters.ts`.
- `openPdf`: `contentUriOf(uri)` lalu `openPdfIntent(contentUri)` baru di `openApp.ts` (memuat `expo-intent-launcher` lambat dan memeriksa `startActivityAsync`). Tidak ada aplikasi PDF atau galat lain mengembalikan `false`.
- `saveViaSaf`: `requestDirectoryPermissionsAsync`; `granted: false` mengembalikan `cancelled`; lalu `createFileAsync(dir, nama tanpa .pdf, 'application/pdf')` dan `writeAsStringAsync(base64)`.

### services/scPdfExport.ts (baru)

```ts
export const CONFLUENCE_PDF_TIMEOUT_MS = 60_000;
export const SC_EXPORT_DIR = 'sc-export/';
export type ConfluencePdfResult =
  | { ok: true; uri: string }
  | { ok: false; kind: 'not_pdf' | 'http' | 'network' | 'timeout' | 'host_not_allowed'; status?: number };
export function confluencePdfUrl(base: string, pageId: string): string;
// `${base}/spaces/flyingpdf/pdfpageexport.action?pageId=${encodeURIComponent(pageId)}`
export function isPdfMagic(firstBytesBase64: string): boolean;     // dekode lalu cek awalan "%PDF-"
export async function downloadConfluencePdf(a: {
  base: string; pageId: string; auth: ConfluenceAuth; allowedHostSuffixes: readonly string[];
  port: PdfPort; target: string; timeoutMs?: number;
}): Promise<ConfluencePdfResult>;
export async function buildLocalPdf(doc: ScDocument, port: PdfPort, fileName: string, labels: ScPdfLabels,
  imageSource: (item: ScCaptureItem) => Promise<string | null>): Promise<{ ok: true; uri: string } | { ok: false }>;
export type ExportStep = 'resolving' | 'confluence' | 'building';
export type ExportOutcome =
  | { ok: true; source: ExportSource; uri: string; fileName: string; reason?: FallbackReason }
  | { ok: false; messageKey: string; retryable: boolean };
export type ScExportDeps = {
  publish: PublishDeps;
  pdf: PdfPort;
  attachmentPort: CacheDownloadPort;
  labels: ScPdfLabels;
  now: () => Date;
};
export async function exportFromProject(input: {
  doc: ScDocument; scPage?: { pageId: string; pageUrl: string }; linkUrl: string | null;
}, deps: ScExportDeps, onStep: (s: ExportStep) => void): Promise<ExportOutcome>;
export async function exportFromLink(url: string, deps: ScExportDeps, onStep: (s: ExportStep) => void): Promise<ExportOutcome>;
export async function clearExportCache(pdf: PdfPort): Promise<void>;
```

Urutan `downloadConfluencePdf`:
1. Host dari `base` gagal `isAllowedHost` mengembalikan `host_not_allowed` tanpa request.
2. `port.download` dengan header `authHeaders(auth)` + `X-Atlassian-Token: no-check` + `Accept: application/pdf`, timeout 60 detik. `timedOut` menghapus berkas sebagian dan mengembalikan `timeout`. Galat lempar mengembalikan `network`.
3. Status bukan 200: hapus berkas, kembalikan `http` dengan `status`.
4. Baca 8 byte pertama base64. `isPdfMagic` salah: hapus berkas, kembalikan `not_pdf`.

`exportFromProject`:
1. Tanpa `scPage`: reason `no_sc_page`, langsung PDF_Lokal.
2. `prepareFolderLink(scPage.pageUrl, publish)`: PAT kosong menjadi `no_pat`, PAT ditolak menjadi `http` 401, host ditolak menjadi `host_not_allowed`, jaringan menjadi `network`. Semua cadangan.
3. `downloadConfluencePdf`. Berhasil: pindahkan ke `cache/sc-export/<pdfFileName>` dan selesai dengan `source: 'confluence'`.
4. Cadangan: `buildLocalPdf(doc, ...)` dengan `imageSource` membaca `localUri` lewat `readBase64`.

`exportFromLink`:
1. `parseConfluenceFolderUrl` lokal sudah divalidasi di layar. `readScPageWithEvidence({ link: url })` (langkah `resolving`). PAT kosong atau ditolak menjadi galat `scx.error.pat` (tidak ada cadangan tanpa akses halaman). Gagal lain menjadi `scx.error.read` dengan `retryable: true`.
2. `tcs.length === 0` menjadi galat `scx.error.notSc` tanpa PDF.
3. `downloadConfluencePdf` (langkah `confluence`).
4. Cadangan: `scDocumentFromPage(tcs, evidence, meta)` dengan meta judul tanpa "SC - ", produk, status, dan PN `null` (ditulis `-`). Gambar diunduh dengan `createConfluenceAttachmentFetcher` ke `cache/sc-export/img/`, lalu dibaca base64. Gambar gagal menjadi `null` (nama berkas dan label gagal dimuat).

### Komponen dan layar

- **components/ScDocumentView.tsx** (baru): props `doc: ScDocument`, `onOpenImage(item: ScCaptureItem & { device: string })`, `loadImage?: (item) => Promise<string | null>` (Versi_Confluence). Sampul dan ringkasan, lalu satu kartu tabel per TC. Baris Capture_Device ditutup secara bawaan; ketukan membuka daftar item. Saat dibuka pada Versi_Confluence, `loadImage` dipanggil per gambar dan item menampilkan indikator muat, thumbnail, atau nama dengan label gagal. Video tampil sebagai nama berkas. Warna dan huruf dari `useTheme`. Tanpa `Alert.alert`.
- **screens/ScPreviewScreen.tsx** (baru): props `projectId`, `onClose`. Pilihan segmen "Lokal" dan "Versi Confluence" hanya bila `project.scPage?.pageId`. Versi_Lokal dari `localScDocument(projectId)`. Versi_Confluence dari `loadScPagePreview(projectId)`; selama memuat tampil indikator; galat tampil sebagai Notice dengan tombol "Coba lagi" dan "Kembali ke Lokal"; tanpa PAT tampil Notice yang mengarah ke Profile. Ketukan gambar membuka `EvidenceViewer` dengan item sementara `{ id, uri, type: 'image', device }`. `useBackClosable(viewerOpen, closeViewer)` didaftarkan sebelum `useBackClosable(true, onClose)` pemanggil, sehingga back menutup viewer lebih dulu. Saat unmount, `cleanup()` fetcher menghapus `cache/sc-preview/<pageId>/`.
- **screens/ProjectDetailScreen.tsx** (diubah): state `previewOpen` dengan `useBackClosable(previewOpen, ...)` sebelum return bersyarat; tombol "Preview SC Page" dalam `<CoachTarget id="pd.preview">` tepat sebelum `<CoachTarget id="pd.share">`, tampil bila jumlah test case project lebih dari 0. Saat `previewOpen`, layar mengembalikan `ScPreviewScreen` sebagai sub-layar penuh.
- **utils/workspaceFab.ts** (diubah): `WorkspaceFabKey = 'trasher' | 'sqa' | 'export'`; item ketiga `{ key: 'export', targetId: 'ws.fabExport', labelKey: 'ws.fab.export', subtitleKey: 'ws.fab.export.subtitle', a11yKey: 'ws.fab.export.a11y' }`; `WorkspaceFabHandlers` mendapat `onExport`; `runWorkspaceFabItem` memakai `switch` dengan cabang `export`; `isFabVisible({ trasherOpen, sqaOpen, exportOpen })`.
- **components/WorkspaceFab.tsx** (diubah): prop `onExport`, `ICON_OF.export = 'document-text-outline'`.
- **screens/WorkspaceScreen.tsx** (diubah): state `exportOpen` dengan `useBackClosable`, return awal `<ScExportScreen onClose={closeExport} />`, dan `<WorkspaceFab onTrasher={openTrasher} onSqa={openSqa} onExport={openExport} />`.
- **screens/ScExportScreen.tsx** (baru): segmen Mode_Project dan Mode_Link; daftar project dengan minimal satu TC (`workspaceSummary` atau `scenarioTestCasesForProject`), tanda "SC Page" untuk project dengan `scPage.pageId`; kolom link dengan tombol Tempel dan validasi `parseConfluenceFolderUrl`; tombol Export dinonaktifkan selama `isBusy`; teks langkah dari `onStep`; layar hasil dengan nama berkas, label sumber (`scx.source.confluence` atau `scx.source.local`), alasan (`reasonMessageKey`), tombol "Simpan" (hanya `Platform.OS === 'android'`) dan "Buka"; snackbar untuk sukses dan galat; haptic sukses lewat utilitas haptic yang sudah ada. Saat unmount dan sebelum export baru, `clearExportCache`. Tur layar tidak ditambahkan di Phase 12.

### Store (store/StoreProvider.tsx)

```ts
localScDocument(projectId: string): ScDocument | null;            // null bila project tidak ada atau tanpa TC
loadScPagePreview(projectId: string): Promise<
  | { ok: true; doc: ScDocument; fetcher: { fetch(filename: string): Promise<AttachmentFetchResult>; cleanup(): Promise<void> } }
  | { ok: false; reason: 'pat' | 'notSc' | 'read'; message: string }>;
exportScPdfFromProject(projectId: string, onStep: (s: ExportStep) => void): Promise<ExportOutcome>;
exportScPdfFromLink(url: string, onStep: (s: ExportStep) => void): Promise<ExportOutcome>;
```

- `localScDocument`: `scenarioTestCasesForProject`, `savedResultsOf`, `previewRunFor(project, tcs, results, tester, now)`, nama produk dari katalog produk, PN dari run (cadangan `session.personalNumber`).
- Deps dari `makePublishDeps(session, save)`; aksi ini hanya membaca, jadi `save` tidak dipanggil.

### Coachmark

- `constants/coachSteps.ts`: `projectDetail` menjadi `[pd.preview, pd.share, pd.collab, pd.delete]`. Langkah baru `{ id: 'screen.projectDetail.preview', targetId: 'pd.preview', titleKey: 'coach.screen.projectDetail.preview.title', bodyKey: 'coach.screen.projectDetail.preview.body' }`; kunci langkah lama tidak dinomori ulang.
- `WORKSPACE_FAB_TOUR`: langkah ke-3 (`ws.fabSqa`) kehilangan `after: 'closeMenu'`; langkah ke-4 `{ id: 'workspace.fab.4', targetId: 'ws.fabExport', ..., before: 'openMenu', after: 'closeMenu' }`.
- `utils/coachmark.ts`: `SCREEN_TOUR_VERSIONS: Partial<Record<ScreenTourId, number>> = { projectDetail: 2 }`. `screenCoachKey(id)` menjadi `qavolution.coach.screen.<id>.v<versi>` (bawaan 1). `tourSaveKeys(scope, 'screen')` untuk lingkup berawalan `screen.` memakai `screenCoachKey`. Penanda lama `...projectDetail.v1` dibiarkan.
- Kondisi `ready` tur `projectDetail` tidak berubah (hanya project dengan SC_Page), sehingga tur tetap 4 langkah yang semuanya terpasang.

### i18n

- `i18n/locales/scPreview.ts` (prefix `scp.`) dan `i18n/locales/scExport.ts` (prefix `scx.`), id dan en dengan kunci identik, didaftarkan di `i18n/locales/index.ts`.
- `i18n/locales/workspace.ts`: `ws.fab.export`, `ws.fab.export.subtitle`, `ws.fab.export.a11y`.
- `i18n/locales/coachmark.ts`: `coach.screen.projectDetail.preview.*`, `coach.workspace.fab.4.*`.
- Label kolom PDF (`scx.pdf.*`) dipakai `buildScPdfHtml` lewat `ScPdfLabels`.

## Data Models

### Bentuk ScDocument

```ts
const doc: ScDocument = {
  source: 'local',
  meta: { title: '<judul project>', productName: '<nama produk>', status: 'Approved', testerPn: '<PN>', exportedAt: '<ISO>' },
  summary: { pass: 0, fail: 0, blocked: 0, notYet: 0, total: 0 },
  tcs: [
    {
      no: 1, jiraKey: null, functionName: '', name: '', testData: '', steps: [], expectedResult: '',
      result: null, missing: false,
      captures: [{ device: 'Android', items: [{ filename: 'TC01_Android_1.jpg', kind: 'image', localUri: 'file:///...' }] }],
    },
  ],
};
```

Invarian:
- `summary.pass + summary.fail + summary.blocked + summary.notYet === summary.total === tcs.length`.
- Untuk `source: 'local'`: `tcs.length === run.results.length`; `tcs[i].captures.map(c => c.device)` sama dengan `deviceRowLabels(run, deviceLabels)` untuk setiap i; gabungan nama berkas semua TC berurutan sama dengan `attachmentPlan(run, testerPn, existing).map(p => p.filename)`.
- `tcs[i].no === i + 1`.

### Pemetaan sumber ke ScDocTc

| Kolom | Lokal | Confluence |
| --- | --- | --- |
| `no` | indeks hasil + 1 | `position` |
| `jiraKey` | `jiraKeyFromValue(project.jiraTestKeys[tcId])`, kosong menjadi null | `ParsedScTc.jiraKey` |
| teks kolom | `ScenarioTestCase` | `ParsedScTc` |
| `result` | `RunTestCaseResult.result` | `ParsedScTc.result` |
| `captures` | `deviceRowLabels` + `attachmentPlan` | `parseScEvidence` |
| `localUri` | `evidence.uri` | diisi setelah unduh |

### Berkas cache

| Folder | Isi | Dibersihkan |
| --- | --- | --- |
| `cache/sc-preview/<pageId>/` | gambar evidence Versi_Confluence | `fetcher.cleanup()` saat Layar_Preview unmount |
| `cache/sc-export/` | PDF hasil dan `img/` gambar unduhan Mode_Link | `clearExportCache` saat Layar_Export unmount dan sebelum export baru |
| `cache/Print/` (milik expo-print) | PDF mentah | dipindah ke `cache/sc-export/` setelah dicetak |

### Teks Alasan_Cadangan

| kind | Kunci i18n | Arti |
| --- | --- | --- |
| `no_sc_page` | `scx.reason.no_sc_page` | Project belum punya SC Page |
| `no_pat` | `scx.reason.no_pat` | PAT Confluence belum disimpan |
| `network` | `scx.reason.network` | Tidak terhubung ke Confluence |
| `http` | `scx.reason.http` (dengan `{status}`) | Confluence menolak permintaan PDF |
| `not_pdf` | `scx.reason.not_pdf` | Confluence tidak mengirim berkas PDF |
| `timeout` | `scx.reason.timeout` | Confluence terlalu lama membuat PDF |
| `host_not_allowed` | `scx.reason.host_not_allowed` | Host Confluence tidak diizinkan |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Properti di bawah berasal dari prework kriteria penerimaan. Kriteria yang tumpang tindih digabung: ukuran dan ringkasan (31.2, 31.3), device dan nama berkas (31.5, 31.6), perlakuan evidence di HTML (31.7, 36.4 sampai 36.6), host dan PAT (33.8, 35.7, 40.3), klasifikasi unduhan PDF (35.2 sampai 35.4), serta mesin keadaan (38.1, 38.2). Kriteria UI, wiring, dan konfigurasi diuji dengan contoh atau tes sumber (lihat Testing Strategy).

### Property 1: Ukuran dan ringkasan ScDocument

*For any* project, daftar test case, dan run dengan hasil acak (Pass, Fail, Blocked, atau null), `scDocumentFromProject` menghasilkan `tcs.length === run.results.length`, `tcs[i].no === i + 1`, setiap hitungan ringkasan sama dengan jumlah hasil yang sesuai (null dihitung Not yet), dan `pass + fail + blocked + notYet === total === tcs.length`.

**Validates: Requirements 31.2, 31.3**

### Property 2: Device dan nama berkas mengikuti fungsi rujukan

*For any* run dengan evidence acak (device dari katalog dan di luar katalog, gambar dan video), PN tester acak (termasuk kosong), dan `sentFilenames` atau `sentEvidenceIds` acak, setiap `tcs[i].captures.map(c => c.device)` sama dengan `deviceRowLabels(run, deviceLabels)`, dan gabungan berurutan `(filename, kind)` semua item sama dengan `attachmentPlan(run, testerPn, existingNamesOf(project, run.results, testerPn))`.

**Validates: Requirements 31.5, 31.6, 31.7**

### Property 3: Pemetaan meta, key Jira, dan TC hilang

*For any* masukan `scDocumentFromProject`, `doc.meta` memuat judul, produk, status, dan PN masukan serta `exportedAt === now.toISOString()`; untuk setiap hasil yang test case-nya ada, `jiraKey` sama dengan `jiraKeyFromValue(jiraTestKeys[tcId])` atau null bila kosong dan kolom teks sama dengan test case; untuk setiap hasil yang test case-nya tidak ada, `missing === true` dan setiap kolom teks berisi `MISSING_TEST_CASE`.

**Validates: Requirements 31.1, 31.4, 31.8**

### Property 4: Pembangun ScDocument tidak mengubah masukan

*For any* masukan `scDocumentFromProject` dan `scDocumentFromPage`, salinan dalam masukan sebelum pemanggilan sama persis dengan masukan sesudah pemanggilan.

**Validates: Requirements 31.9**

### Property 5: Round-trip body storage SC_Page

*For any* run dan daftar test case acak (teks berisi `&`, `<`, `>`, `"`, `'`, dan unicode, tanpa spasi tepi dan tanpa baris kosong), PN acak, dan key Jira acak, membangun body dengan `buildConfluenceStorageBody`, lalu mengurai dengan `parseScPage` dan `parseScEvidence`, lalu menyusun `scDocumentFromPage`, menghasilkan `tcs` yang sama dengan `scDocumentFromProject` untuk masukan yang sama pada kolom no, jiraKey, teks, result, device, dan `(filename, kind)` evidence (tanpa `localUri`).

**Validates: Requirements 33.3, 33.12**

### Property 6: URL dan target unduhan lampiran

*For any* base yang diizinkan, pageId angka, dan nama berkas yang lolos `isEvidenceFilename`, fetcher memanggil port tepat sekali dengan URL `${base}/download/attachments/${pageId}/${encodeURIComponent(name)}?api=v2` (segmen terakhir yang didekode sama dengan nama), header `Authorization: Bearer <PAT>`, dan target di dalam folder fetcher; status 200 menghasilkan `ok: true`, status lain menghasilkan `ok: false, kind: 'http'` dengan status yang sama.

**Validates: Requirements 33.5, 33.6, 33.9**

### Property 7: Nama berkas tidak valid ditolak tanpa request

*For any* string yang gagal `isEvidenceFilename` (termasuk yang memuat `/`, `\`, `..`, `%`, spasi, atau kosong), fetcher mengembalikan `ok: false, kind: 'bad_name'` dan port tidak dipanggil.

**Validates: Requirements 33.7**

### Property 8: PAT hanya dikirim ke host yang diizinkan

*For any* host acak, fetcher lampiran dan `downloadConfluencePdf` memanggil port hanya bila `isAllowedHost(host, CONFLUENCE_ALLOWED_HOST_SUFFIXES)` benar; untuk host lain hasilnya `host_not_allowed` dan tidak ada header `Authorization` yang pernah diterima port.

**Validates: Requirements 33.8, 35.7, 40.3**

### Property 9: Klasifikasi hasil unduhan PDF Confluence

*For any* status HTTP dan isi berkas acak dari port tiruan, `downloadConfluencePdf` mengembalikan `ok: true` tepat bila status 200 dan isi diawali byte `%PDF-`; status 200 dengan isi lain menghasilkan `not_pdf`; status selain 200 menghasilkan `http` dengan status itu; dan pada setiap hasil `ok: false` berkas target sudah dihapus. Untuk byte acak, `isPdfMagic(base64(bytes))` benar tepat bila bytes diawali `%PDF-`.

**Validates: Requirements 35.2, 35.3, 35.4**

### Property 10: Hasil export tidak memuat PAT

*For any* PAT acak (minimal 8 karakter) dan setiap skenario port tiruan (sukses, 401, 403, 500, HTML, timeout, jaringan, host ditolak, gagal cetak), `JSON.stringify` dari `ExportOutcome` dan semua argumen `onStep` tidak memuat PAT.

**Validates: Requirements 35.10**

### Property 11: Escape HTML round-trip

*For any* string s, `escapeHtml(s)` tidak memuat `<`, `>`, `"`, atau `'`, setiap `&` di dalamnya mengawali entitas `&amp;`, `&lt;`, `&gt;`, `&quot;`, atau `&#39;`, dan mendekode lima entitas itu dari `escapeHtml(s)` menghasilkan s.

**Validates: Requirements 36.3**

### Property 12: Isi HTML PDF ter-escape

*For any* ScDocument acak dengan teks berbahaya (mis. `<script>`, `"><img`), HTML dari `buildScPdfHtml` memuat `escapeHtml(t)` untuk setiap judul, nilai sampul, kolom Tabel_TC, label device, dan nama berkas evidence, dan tidak memuat tag `<script`.

**Validates: Requirements 36.9**

### Property 13: Urutan bagian HTML PDF

*For any* ScDocument acak, di HTML dari `buildScPdfHtml` penanda Sampul muncul sebelum tabel TC pertama, tabel TC ke-i muncul sebelum tabel TC ke-(i+1), dan dalam setiap tabel baris Capture_Device muncul sesudah baris Result.

**Validates: Requirements 36.1**

### Property 14: Perlakuan evidence di HTML PDF

*For any* ScDocument acak dan `imageDataUriOf` acak (mengembalikan data URI valid, data URI rusak, atau null per item), jumlah `<img` di HTML sama dengan jumlah item gambar yang mendapat data URI valid, setiap item gambar lain muncul sebagai nama berkas ter-escape dengan label gagal dimuat, dan setiap item video muncul sebagai nama berkas ter-escape tanpa `<img`.

**Validates: Requirements 31.7, 36.4, 36.5, 36.6**

### Property 15: Nama berkas PDF aman

*For any* judul acak, `pdfFileName(judul)` hanya memuat karakter `[A-Za-z0-9 ._-]`, berakhiran `.pdf`, panjangnya paling banyak 124 karakter, bagian sebelum `.pdf` tidak kosong, tidak diawali titik, dan untuk judul yang hanya memuat karakter aman dan tidak kosong setelah trim hasilnya sama dengan `pageTitle(judul).trim() + '.pdf'` (dengan batas panjang). Judul kosong atau hanya spasi menghasilkan `SC.pdf`.

**Validates: Requirements 36.8**

### Property 16: Judul SC_Page round-trip

*For any* judul project t, `scTitleFromPageTitle(pageTitle(t)) === t.trim()`, dan untuk judul halaman tanpa awalan `SC - ` hasilnya adalah judul itu sendiri setelah dipangkas.

**Validates: Requirements 37.8**

### Property 17: Daftar project yang dapat diekspor

*For any* kumpulan project dan test case acak, `exportableProjects` memuat tepat project yang punya minimal satu test case, berurutan seperti masukan, dan `hasScPage` setiap entri benar tepat bila `project.scPage?.pageId` tidak kosong.

**Validates: Requirements 34.6**

### Property 18: Invarian mesin keadaan export

*For any* urutan event acak yang diterapkan ke `reduceExport` mulai dari `idle`, setiap state hasil adalah salah satu fase yang didefinisikan; `isBusy` benar tepat pada fase `resolving`, `confluence`, dan `building`; setiap state `done` dengan `source: 'local'` punya `reason`, dan setiap state `done` dengan `source: 'confluence'` tidak punya `reason`; event yang tidak sah untuk fase saat ini tidak mengubah state.

**Validates: Requirements 38.1, 38.2**

### Property 19: Pembersih hanya menghapus di dalam cache

*For any* jalur acak (di dalam cache, folder cache itu sendiri, di luar cache, dengan segmen `..`, atau awalan mirip), pembungkus hapus Cache_Preview dan Cache_Export memanggil penghapus berkas tepat bila `isCachePath(jalur, cacheDirectory)` benar.

**Validates: Requirements 40.2**

## Error Handling

| Situasi | Lapisan | Perilaku |
| --- | --- | --- |
| Project tanpa SC_Page (Mode_Project) | `exportFromProject` | PDF_Lokal, reason `no_sc_page`, tanpa request. |
| PAT belum disimpan (Mode_Project) | `prepareFolderLink` -> `exportFromProject` | PDF_Lokal, reason `no_pat`, tanpa request. |
| PAT belum disimpan (Preview Confluence, Mode_Link) | `loadScPagePreview`, `exportFromLink` | Notice yang mengarah ke Profile, tanpa request. |
| PAT ditolak (401/403 saat `testConnection`) | `resolveAuth` | `onPatRejected` seperti alur lain. Mode_Project: PDF_Lokal, reason `http` 401 atau 403. Mode_Link dan Preview: galat `scx.error.pat` / `scp.error.pat`. |
| Host bukan Host_Diizinkan | `isAllowedHost` | Mode_Project: reason `host_not_allowed`. Mode_Link: validasi link di layar menolak sebelum request. Fetcher: `host_not_allowed`. |
| Endpoint_PDF_Confluence 401/403/404/5xx | `downloadConfluencePdf` | Hapus berkas, reason `http` dengan status, PDF_Lokal. |
| 200 tetapi HTML (halaman login atau galat) | `isPdfMagic` | Hapus berkas, reason `not_pdf`, PDF_Lokal. |
| Unduhan lebih dari 60 detik | `downloadWithTimeout` | `cancelAsync`, hapus berkas sebagian, reason `timeout`, PDF_Lokal. |
| Offline atau galat jaringan | port melempar | reason `network`, PDF_Lokal. |
| Link SC_Page tidak dapat diselesaikan, 404 | `readScPageWithEvidence` | Galat `scx.error.read`, `retryable: true`, tombol Coba lagi. |
| Halaman tanpa TC | `exportFromLink`, `loadScPagePreview` | Galat `scx.error.notSc` / `scp.error.notSc`, tanpa PDF. |
| Nama lampiran tidak cocok pola | fetcher | `bad_name`, tanpa request; tampil nama dengan label gagal. |
| Lampiran status bukan 200 | port + fetcher | Berkas dihapus, `http`; tampil nama dengan label gagal. PDF tetap dibuat. |
| Gambar lokal tidak terbaca (berkas evidence hilang) | `imageSource` -> null | Nama berkas dengan label gagal dimuat di PDF. |
| Modul `expo-print` tidak tersedia (Expo Go atau build tanpa `-Clean`) | `loadPrint` | Galat `scx.error.pdfUnavailable`, tidak retryable. |
| `printToFileAsync` gagal (memori, WebView) | `buildLocalPdf` | Galat `scx.error.build`, retryable. |
| User membatalkan pemilih folder | `saveViaSaf` -> `cancelled` | Tidak ada pesan; hasil tetap tampil. |
| Penulisan SAF gagal | `saveViaSaf` -> `failed` | Snackbar `scx.save.failed`; hasil tetap tampil. |
| Tidak ada aplikasi PDF atau intent gagal | `openPdf` -> false | Snackbar `scx.open.failed`; hasil tetap tampil. |
| Galat tak terduga | semua service | Ditangkap, dipetakan ke kunci galat umum; tidak pernah memuat PAT, header, atau isi berkas. |

Semua pesan memakai ConfirmDialog, snackbar, atau Notice. Tidak ada `Alert.alert` baru. Log (bila ada) hanya memuat kind dan status.

### Risiko

- **Endpoint PDF menolak PAT.** URL `pdfpageexport.action` di browser membawa `atl_token`, dan izin export space dapat dimatikan. Dampaknya hanya cadangan ke PDF_Lokal dengan alasan yang terlihat. Endpoint belum diuji user.
- **Ukuran PDF besar.** Setiap gambar disematkan sebagai base64 di HTML, dan PDF hasil dibaca utuh sebagai base64 saat Simpan. Project dengan banyak evidence beresolusi tinggi dapat memakan memori besar dan membuat `printToFileAsync` lambat atau gagal. Mitigasi: CSS membatasi ukuran tampil, gambar dibaca satu per satu, galat cetak ditangkap sebagai `scx.error.build`.
- **Berkas di luar perlindungan aplikasi.** PDF yang dibuka di aplikasi lain atau disimpan lewat Storage Access Framework tidak dilindungi `FLAG_SECURE` dan tidak ikut terhapus saat pembersihan cache.
- **Berkas dihapus saat aplikasi PDF masih membukanya.** `clearExportCache` saat Layar_Export ditutup dapat menghapus berkas yang masih dibaca aplikasi lain. Aplikasi PDF umumnya sudah memuat isi saat dibuka; user dapat menyimpan dulu dengan Simpan.
- **Paket native baru.** `expo-print` membutuhkan build ulang bersih (`build-apk.ps1 -Clean`). Build lama tanpa modul menampilkan galat `scx.error.pdfUnavailable`.

## Testing Strategy

### Pendekatan

- **Tes properti** (fast-check, sudah terpasang) untuk fungsi murni dan service dengan port tiruan: `scDocument`, `parseScEvidence`, `scPdfHtml`, `scExportState`, `confluenceAttachments`, `scPdfExport`, dan pembungkus pembersih cache. Setiap properti di atas diimplementasikan dengan satu tes properti, minimal 100 iterasi (`fc.assert(..., { numRuns: 100 })` atau lebih).
- **Tes contoh** untuk jalur orkestrasi spesifik (urutan cadangan, timeout, tanpa PAT, link bentuk short, display, pageId), adapter dengan modul tiruan (`expo-print`, SAF, intent), dan konstanta (tur, item FAB).
- **Tes sumber** (pola yang sudah dipakai proyek) untuk layar dan komponen, karena jest hanya menjalankan `**/src/**/__tests__/**/*.test.ts`: posisi `CoachTarget pd.preview` sebelum `pd.share`, `useBackClosable`, tombol Simpan hanya Android, tanpa `Alert.alert`, `expo-print` hanya diimpor `services/pdfAdapters.ts`, `expo-file-system/legacy` hanya diimpor `services/expoAdapters.ts`.
- **Tes parity i18n** untuk `scp.*`, `scx.*`, `ws.fab.export*`, dan kunci coach baru.

### Tag tes properti

Setiap tes properti diberi komentar dengan format:

```ts
// Feature: phase12-sc-preview-pdf, Property 5: Round-trip body storage SC_Page
```

### Berkas tes

| Berkas | Isi |
| --- | --- |
| `utils/__tests__/scDocument.test.ts` | Property 1 sampai 4, 16; contoh TC hilang dan project tanpa evidence |
| `utils/__tests__/confluenceTcParse.evidence.test.ts` | Property 5; contoh sel `-`, video, nama dengan entitas, masukan bukan string |
| `services/__tests__/confluenceSync.preview.test.ts` | Contoh `resolveScPageLink` dan `readScPageWithEvidence` dengan klien palsu (sukses, 404, tanpa PAT, body tanpa TC); tes `readScPageByLink` yang ada tetap lulus |
| `services/__tests__/confluenceAttachments.test.ts` | Property 6, 7, 8 (fetcher); contoh cleanup dan cache hasil per nama |
| `utils/__tests__/scPdfHtml.test.ts` | Property 11 sampai 15; contoh A4, `page-break-inside: avoid`, nilai kosong `-` |
| `utils/__tests__/scExportState.test.ts` | Property 17, 18; contoh `reasonMessageKey` untuk setiap kind |
| `services/__tests__/scPdfExport.test.ts` | Property 8 (PDF), 9, 10; contoh 200 PDF, 200 HTML, 403, timeout, jaringan, host ditolak, tanpa PAT, tanpa SC_Page, urutan cadangan, Mode_Link short/display/pageId, halaman tanpa TC |
| `services/__tests__/pdfAdapters.test.ts` | `printToFile` dengan modul tiruan dan ukuran A4, modul tidak ada, SAF granted/batal/gagal, intent VIEW (`type`, `flags: 1`), tidak ada aplikasi PDF; tes sumber satu-satunya pengimpor `expo-print` |
| `services/__tests__/cacheCleanup.test.ts` (diperluas) | Property 19; contoh `clearExportCache` dan `fetcher.cleanup` |
| `screens/__tests__/scPreview.test.ts` | Tes sumber Layar_Preview dan Detail Project |
| `screens/__tests__/scExport.test.ts` | Tes sumber Layar_Export dan Workspace |
| `utils/__tests__/workspaceFab.test.ts`, `components/coach/__tests__/coachTargets.test.ts`, `constants/__tests__/coachSteps.test.ts`, `utils/__tests__/coachWhatsNew.test.ts` (diperbarui) | Tiga item FAB, string JSX `WorkspaceFab` baru, tur FAB 4 langkah, tur `projectDetail` 4 langkah, penanda `projectDetail.v2` |

### Yang tidak diuji otomatis

- Tampilan visual PDF dan Preview, dan perilaku Endpoint_PDF_Confluence sungguhan. Keduanya diuji user di perangkat setelah build `build-apk.ps1 -Clean`.
- README (ditinjau manual).
