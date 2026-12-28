# Implementation Plan: Phase 12, Preview SC Page dan Project Export as PDF

## Overview

Menambah Preview SC Page di Detail Project (Versi_Lokal, dengan Versi_Confluence untuk project ber-SC_Page) dan Export PDF dari item ketiga FAB Workspace (PDF bawaan Confluence dengan cadangan PDF_Lokal lewat `expo-print`, lalu Simpan lewat Storage Access Framework dan Buka lewat intent VIEW). Model murni `ScDocument` dikerjakan dan diuji lebih dulu, lalu layar, lalu service PDF. Semua kode di `QAvolution/src`; kode TypeScript sesuai `design.md`. Satu paket baru saja: `expo-print` (task 44.1); build berikutnya wajib `build-apk.ps1 -Clean`. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Tanpa `Alert.alert` baru (pakai ConfirmDialog/useConfirmDialog, snackbar, Notice). Kunci i18n id dan en identik; berkas locale baru didaftarkan di `i18n/locales/index.ts`. Tes hanya `.test.ts` di subfolder `__tests__`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest suite terkait lulus; jest penuh hanya di task 47.4. Penomoran task dilanjutkan dari Phase 11 Part 4 (terakhir 38.1).

## Tasks

- [x] 39. Model ScDocument dari data lokal
  - _Requirements: 31.1, 31.2, 31.3, 31.4, 31.5, 31.6, 31.7, 31.8, 31.9, 37.8_
  - [x] 39.1 Buat `utils/scDocument.ts` (murni, tanpa React dan modul native): tipe `ScResult`, `ScCaptureItem`, `ScCapture`, `ScDocTc`, `ScSummary`, `ScDocumentMeta`, `ScDocument`; `scSummary(tcs)` (null dihitung Not yet); `scDocumentFromProject({ project, testCases, run, productName, testerPn, deviceLabels?, now })` yang memakai `existingNamesOf` dan `attachmentPlan` dari `utils/confluenceBody.ts` untuk nama berkas, `deviceRowLabels(run, deviceLabels)` untuk daftar Capture_Device setiap TC (device tanpa evidence tetap ada dengan `items: []`), `jiraKeyFromValue` untuk key Jira (kosong menjadi null), `localUri` dari `evidence.uri`, dan `MISSING_TEST_CASE` dengan `missing: true` untuk hasil yang test case-nya tidak ada; `scTitleFromPageTitle(title)` yang membuang awalan `SC - ` dan memangkas. Fungsi tidak mengubah masukan. Bila `MISSING_TEST_CASE` belum diekspor dari `confluenceBody.ts`, ekspor konstanta itu tanpa mengubah nilainya.
    - _Requirements: 31.1, 31.2, 31.3, 31.4, 31.5, 31.6, 31.7, 31.8, 31.9, 37.8_
  - [x] 39.2 Tulis `utils/__tests__/scDocument.test.ts`: tes properti fast-check (minimal 100 iterasi, tag `Feature: phase12-sc-preview-pdf, Property N`) untuk Property 1 (jumlah TC sama dengan jumlah results, `no` berurutan, total ringkasan sama dengan jumlah TC), Property 2 (device per TC sama dengan `deviceRowLabels`, nama berkas dan kind sama dengan `attachmentPlan` dengan `existingNamesOf`), dan Property 3 (meta, key Jira, TC hilang); contoh project tanpa evidence, PN kosong, dan video.
    - **Property 1: Ukuran dan ringkasan ScDocument**
    - **Property 2: Device dan nama berkas mengikuti fungsi rujukan**
    - **Property 3: Pemetaan meta, key Jira, dan TC hilang**
    - **Validates: Requirements 31.1, 31.2, 31.3, 31.4, 31.5, 31.6, 31.7, 31.8**
    - _Depends on: 39.1_
  - [ ]* 39.3 Tambahkan tes properti Property 4 di `utils/__tests__/scDocument.test.ts`: salinan dalam masukan `scDocumentFromProject` sebelum pemanggilan sama dengan masukan sesudahnya.
    - **Property 4: Pembangun ScDocument tidak mengubah masukan**
    - **Validates: Requirements 31.9**
    - _Depends on: 39.2_
  - [ ]* 39.4 Tambahkan tes properti Property 16 di `utils/__tests__/scDocument.test.ts`: `scTitleFromPageTitle(pageTitle(t)) === t.trim()` dan judul tanpa awalan dikembalikan setelah dipangkas.
    - **Property 16: Judul SC_Page round-trip**
    - **Validates: Requirements 37.8**
    - _Depends on: 39.2_

- [x] 40. Preview lokal di Detail Project
  - _Requirements: 32.1, 32.2, 32.3, 32.4, 32.5, 32.6, 32.7, 32.8, 32.9, 32.10, 33.2_
  - [x] 40.1 Tambahkan `previewModesOf(project)` di `utils/scDocument.ts` (`['local', 'confluence']` bila `scPage.pageId` tidak kosong, selain itu `['local']`). Buat `i18n/locales/scPreview.ts` (prefix `scp.`, id dan en identik: judul layar, tombol Preview SC Page, label Sampul dan ringkasan, label kolom Tabel_TC, Capture_Device, label video, label gagal dimuat, pilihan Lokal dan Versi Confluence, pesan memuat, galat, tanpa PAT, Coba lagi, Kembali ke Lokal) dan daftarkan di `i18n/locales/index.ts`. Tambahkan selector `localScDocument(projectId)` di `store/StoreProvider.tsx`: `scenarioTestCasesForProject`, `savedResultsOf`, `previewRunFor`, nama produk dari katalog produk, PN dari run dengan cadangan `session.personalNumber`; null bila project tidak ada atau tanpa TC.
    - _Requirements: 32.10, 33.2_
    - _Depends on: 39.1_
  - [x] 40.2 Buat `components/ScDocumentView.tsx` (Sampul dengan ringkasan, satu kartu Tabel_TC per TC dengan tujuh kolom SC_Page, baris Capture_Device yang tertutup secara bawaan dan dibuka atau ditutup dengan ketukan, thumbnail gambar yang memanggil `onOpenImage`, video sebagai nama berkas; warna dari `useTheme`) dan `screens/ScPreviewScreen.tsx` (props `projectId`, `onClose`; Versi_Lokal dari `localScDocument`; `EvidenceViewer` untuk gambar dengan `useBackClosable(viewerOpen, ...)` sehingga back menutup viewer lebih dulu; tombol kembali). Ubah `screens/ProjectDetailScreen.tsx`: state `previewOpen` dengan `useBackClosable` sebelum return bersyarat, tombol "Preview SC Page" di dalam `<CoachTarget id="pd.preview">` tepat sebelum `<CoachTarget id="pd.share">` yang tampil hanya bila project punya minimal satu TC, dan return awal `ScPreviewScreen` saat `previewOpen`. Pilihan Versi_Confluence belum ditampilkan di task ini. Tanpa `Alert.alert`.
    - _Requirements: 32.1, 32.2, 32.3, 32.4, 32.5, 32.6, 32.7, 32.8, 32.9_
    - _Depends on: 40.1_
  - [x] 40.3 Tulis `screens/__tests__/scPreview.test.ts` (tes sumber dan murni): `pd.preview` muncul sebelum `pd.share`, kondisi jumlah TC lebih dari 0, `useBackClosable` untuk `previewOpen` dan viewer (urutan pendaftaran viewer), `ScDocumentView` memakai `useTheme`, tanpa `Alert.alert` di berkas baru, contoh `previewModesOf`, parity kunci `scp.*` id dan en.
    - _Requirements: 32.1, 32.2, 32.3, 32.8, 32.9, 32.10, 33.2_
    - _Depends on: 40.2_

- [x] 41. Versi Confluence di Preview
  - _Requirements: 33.1, 33.3, 33.4, 33.5, 33.6, 33.7, 33.8, 33.9, 33.10, 33.11, 33.12, 33.13_
  - [x] 41.1 Perluas `utils/confluenceTcParse.ts` dengan tipe `ParsedScCaptureItem`, `ParsedScCapture`, `ParsedScEvidence` dan `parseScEvidence(storageBody)`: baris `Screen Capture (<device>)` per tabel TC, `<ac:image>` dengan `ri:attachment` menjadi `image`, `<ac:link>` dengan `ri:attachment` menjadi `video`, berurutan, entitas dibuka, `position` dihitung sama dengan `parseScPage`, tanpa throw. Tambahkan `isEvidenceFilename(name)` di `utils/confluenceBody.ts` yang memakai `EVIDENCE_NAME_PATTERN` yang sudah ada (perilaku builder tidak berubah). Tambahkan `scDocumentFromPage(parsed, evidence, meta)` di `utils/scDocument.ts` (`source: 'confluence'`, pasangan lewat `position`, TC tanpa evidence mendapat `captures: []`).
    - _Requirements: 33.3, 33.12_
    - _Depends on: 40.1_
  - [x] 41.2 Tulis `utils/__tests__/confluenceTcParse.evidence.test.ts`: tes properti round-trip `buildConfluenceStorageBody` lalu `parseScPage` dan `parseScEvidence` lalu `scDocumentFromPage` sama dengan `scDocumentFromProject` (teks dengan `&`, `<`, `>`, `"`, `'`, unicode; device katalog dan di luar katalog; PN dan key Jira acak); contoh sel `-`, video, nama berentitas, dan masukan bukan string.
    - **Property 5: Round-trip body storage SC_Page**
    - **Validates: Requirements 33.3, 33.12**
    - _Depends on: 41.1_
  - [x] 41.3 Buat `services/confluenceAttachments.ts`: `CacheDownloadPort`, `AttachmentFetchResult`, `attachmentDownloadUrl(base, pageId, filename)` (`/download/attachments/{pageId}/{encodeURIComponent(filename)}?api=v2`), dan `createConfluenceAttachmentFetcher({ base, pageId, auth, allowedHostSuffixes, dir, port, removeDir })` yang menolak nama gagal `isEvidenceFilename` (`bad_name`) dan host gagal `isAllowedHost` (`host_not_allowed`) tanpa memanggil port, memakai `authHeaders(auth)`, memetakan status bukan 200 ke `http`, galat lempar ke `network`, menyimpan hasil per nama di memori, dan `cleanup()` yang memanggil `removeDir(dir)`. Tambahkan di `services/expoAdapters.ts`: `expoCacheDownloadPort` (`downloadAsync` dengan headers, hapus berkas bila status bukan 200, pola `expoAttachmentDownloadPort`), `removeInCache(uri)` yang hanya menghapus bila `isCachePath(uri, cacheDirectory)`, dan `scPreviewDir(pageId)` (`<cacheDirectory>sc-preview/<pageId>/`, pageId hanya angka).
    - _Requirements: 33.5, 33.6, 33.7, 33.8, 33.9, 33.13, 40.2, 40.3_
    - _Depends on: 41.1_
  - [x] 41.4 Tulis `services/__tests__/confluenceAttachments.test.ts` dengan port tiruan: tes properti URL, header Bearer, target di dalam folder, dan status (Property 6), penolakan nama tidak valid tanpa request (Property 7), dan host tidak diizinkan tanpa request dan tanpa header Authorization (Property 8 untuk fetcher); contoh cache hasil per nama, galat jaringan, dan `cleanup`.
    - **Property 6: URL dan target unduhan lampiran**
    - **Property 7: Nama berkas tidak valid ditolak tanpa request**
    - **Property 8: PAT hanya dikirim ke host yang diizinkan**
    - **Validates: Requirements 33.5, 33.6, 33.7, 33.8, 33.9, 40.3**
    - _Depends on: 41.3_
  - [x] 41.5 Di `services/confluenceSync.ts`, ekstrak separuh awal `readScPageByLink` menjadi `resolveScPageLink(url, deps)` (perilaku `readScPageByLink` tidak berubah dan tesnya tetap lulus) dan tambahkan `readScPageWithEvidence({ link, pageId? }, deps)` (getPageBody, getPage, `parseScPage`, `parseScEvidence`; `auth` hanya di memori). Tambahkan aksi `loadScPagePreview(projectId)` di `store/StoreProvider.tsx` (deps dari `makePublishDeps`, link dari `project.scPage.pageUrl`, galat `pat`, `notSc`, `read`; fetcher dengan `expoCacheDownloadPort`, `scPreviewDir`, `removeInCache`). Di `ScPreviewScreen`, tampilkan pilihan Lokal dan Versi Confluence dari `previewModesOf`, indikator memuat, Notice tanpa PAT yang mengarah ke Profile, Notice galat dengan Coba lagi dan Kembali ke Lokal, dan `cleanup()` saat unmount. Di `ScDocumentView`, prop `loadImage` mengunduh gambar saat baris Capture_Device dibuka dan menampilkan thumbnail atau nama dengan label gagal. Tambahkan kunci yang kurang ke `i18n/locales/scPreview.ts`. Tes: contoh `readScPageWithEvidence` dan `resolveScPageLink` dengan klien palsu (sukses, 404, tanpa PAT tanpa request, body tanpa TC) di `services/__tests__/confluenceSync.preview.test.ts`, dan perbarui tes sumber `screens/__tests__/scPreview.test.ts` (pilihan versi, cleanup saat unmount, Notice).
    - _Requirements: 33.1, 33.3, 33.4, 33.5, 33.10, 33.11, 33.13_
    - _Depends on: 40.3, 41.2, 41.4_

- [x] 42. Coachmark `pd.preview`
  - _Requirements: 39.1, 39.2, 39.4, 39.5_
  - [x] 42.1 Di `constants/coachSteps.ts`, ubah `COACH_SCREEN_STEPS.projectDetail` menjadi `pd.preview`, `pd.share`, `pd.collab`, `pd.delete` dengan langkah baru `screen.projectDetail.preview` (kunci `coach.screen.projectDetail.preview.title` dan `.body`; kunci langkah lama tidak dinomori ulang). Di `utils/coachmark.ts`, tambahkan `SCREEN_TOUR_VERSIONS` (`projectDetail: 2`), ubah `screenCoachKey(id)` agar memakai versi itu (bawaan 1), dan ubah `tourSaveKeys(scope, 'screen')` agar lingkup berawalan `screen.` memakai `screenCoachKey`, sehingga pengguna lama melihat tur `projectDetail` 4 langkah sekali lagi. Tambahkan teks langkah id dan en identik di `i18n/locales/coachmark.ts`. Kondisi `ready` tur `projectDetail` tidak berubah. Perbarui `constants/__tests__/coachSteps.test.ts` (daftar langkah `projectDetail`, aturan 3 sampai 4 langkah), `components/coach/__tests__/coachTargets.test.ts` (sasaran `pd.preview` terpasang di `ProjectDetailScreen`), dan `utils/__tests__/coachWhatsNew.test.ts` (penanda `qavolution.coach.screen.projectDetail.v2`, layar lain tetap `.v1`, kunci tetap unik, `loadScreenSeen('projectDetail')` membaca kunci `.v2`).
    - _Requirements: 39.1, 39.2, 39.4, 39.5_
    - _Depends on: 40.2_

- [x] 43. Item FAB Export PDF dan kerangka Layar_Export
  - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.5, 34.6, 34.7, 34.8, 34.9, 39.3, 39.4_
  - [x] 43.1 Di `utils/workspaceFab.ts`, tambahkan `'export'` ke `WorkspaceFabKey`, item ketiga `ws.fabExport` (`ws.fab.export`, `ws.fab.export.subtitle`, `ws.fab.export.a11y`), `onExport` di `WorkspaceFabHandlers`, `runWorkspaceFabItem` dengan `switch`, dan `isFabVisible({ trasherOpen, sqaOpen, exportOpen })`. Di `components/WorkspaceFab.tsx`, tambahkan prop `onExport` dan ikon `document-text-outline` di `ICON_OF`. Di `screens/WorkspaceScreen.tsx`, tambahkan state `exportOpen` dengan `useBackClosable` sebelum return bersyarat, return awal `<ScExportScreen onClose={closeExport} />`, dan `<WorkspaceFab onTrasher={openTrasher} onSqa={openSqa} onExport={openExport} />`. Tambahkan kunci `ws.fab.export*` di `i18n/locales/workspace.ts`. Buat `utils/scExportState.ts` dengan `exportableProjects(projects, tcCountOf)`. Buat `i18n/locales/scExport.ts` (prefix `scx.`, id dan en identik) dan daftarkan di `i18n/locales/index.ts`. Buat kerangka `screens/ScExportScreen.tsx`: segmen Mode_Project (bawaan) dan Mode_Link, daftar project dari `exportableProjects` dengan tanda "SC Page", kolom link dengan tombol Tempel dan validasi `parseConfluenceFolderUrl` dengan `CONFLUENCE_ALLOWED_HOST_SUFFIXES` (pesan link tidak valid tanpa request), dan tombol Export yang belum tersambung ke service. Tanpa `Alert.alert`.
    - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.5, 34.6, 34.7, 34.8, 34.9_
    - _Depends on: 39.1_
  - [x] 43.2 Di `constants/coachSteps.ts`, ubah `WORKSPACE_FAB_TOUR` menjadi 4 langkah: `ws.fab`, `ws.fabTrasher`, `ws.fabSqa` (tanpa `after`), dan `workspace.fab.4` `ws.fabExport` dengan `before: 'openMenu'` dan `after: 'closeMenu'`. Tambahkan `coach.workspace.fab.4.title` dan `.body` id dan en identik di `i18n/locales/coachmark.ts`. Perbarui `constants/__tests__/coachSteps.test.ts` (tur FAB 4 langkah, `closeMenu` hanya di langkah terakhir), `components/coach/__tests__/coachTargets.test.ts` (daftar target FAB tiga item dan string JSX `WorkspaceFab` baru), dan pastikan `components/coach/__tests__/coachmark.test.ts` ("tanpa paket baru" untuk berkas coach) tetap lulus.
    - _Requirements: 39.3, 39.4_
    - _Depends on: 42.1, 43.1_
  - [x] 43.3 Perbarui `utils/__tests__/workspaceFab.test.ts` (tiga item berurutan, `runWorkspaceFabItem` memanggil handler yang benar untuk tiga kunci, `isFabVisible` untuk delapan kombinasi) dan tulis `screens/__tests__/scExport.test.ts` (tes sumber: `exportOpen` dengan `useBackClosable` sebelum return bersyarat, FAB disembunyikan, Mode_Project bawaan, tombol Tempel, validasi link sebelum request, tanpa `Alert.alert`, parity kunci `scx.*` dan `ws.fab.export*`).
    - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.5, 34.7, 34.8, 34.9_
    - _Depends on: 43.1_
  - [ ]* 43.4 Tulis tes properti Property 17 di `utils/__tests__/scExportState.test.ts`: `exportableProjects` memuat tepat project dengan minimal satu TC, urutan masukan, dan `hasScPage` sesuai `scPage.pageId`.
    - **Property 17: Daftar project yang dapat diekspor**
    - **Validates: Requirements 34.6**
    - _Depends on: 43.1_

- [x] 44. PDF lokal dengan expo-print, Simpan, dan Buka
  - _Requirements: 35.9, 36.1, 36.2, 36.3, 36.4, 36.5, 36.6, 36.7, 36.8, 36.9, 36.10, 38.1, 38.2, 38.3, 38.4, 38.5, 38.6, 38.7, 38.8, 38.9, 40.1, 40.5_
  - [x] 44.1 Pasang paket dengan `npx expo install expo-print` di folder `QAvolution` (satu-satunya perubahan `package.json` dan `package-lock.json` di Phase 12). Buat `services/pdfAdapters.ts`, satu-satunya pengimpor `expo-print` lewat `require` lambat (`loadPrint()`), dengan `PdfPort` dan `expoPdfPort` (`printToFile` dengan ukuran halaman, modul tidak ada melempar galat `pdf_unavailable`; `readBase64`, `move`, `ensureDir`, `remove`, `download` dengan timeout, `saveViaSaf`, `openPdf`, `cacheRoot`). Operasi berkas memanggil fungsi baru `expoPdfFs` di `services/expoAdapters.ts` (`readBase64` dengan `position` dan `length`, `move`, `ensureDir`, `removeInCache`, `downloadWithTimeout` lewat `createDownloadResumable` dan `cancelAsync`, `safCreateAndWrite` lewat `StorageAccessFramework`, `contentUriOf` lewat `getContentUriAsync`), sehingga `expo-file-system/legacy` tetap hanya diimpor `expoAdapters.ts`. Tambahkan `openPdfIntent(contentUri)` di `services/openApp.ts` (memuat `expo-intent-launcher` lambat, `startActivityAsync('android.intent.action.VIEW', { data, type: 'application/pdf', flags: 1 })`, galat atau modul tidak ada mengembalikan false).
    - _Requirements: 36.10, 38.3, 38.5, 38.6, 38.7, 40.5_
  - [x] 44.2 Buat `utils/scPdfHtml.ts` (murni): `PDF_PAGE_SIZE` (595 x 842), `escapeHtml` (`&`, `<`, `>`, `"`, `'`), `pdfFileName(title)` (dari `pageTitle`, karakter di luar `[A-Za-z0-9 ._-]` menjadi `_`, dipangkas, maksimum 120 karakter sebelum `.pdf`, kosong menjadi `SC.pdf`), tipe `ScPdfLabels` dan `ImageDataUriOf`, dan `buildScPdfHtml(doc, imageDataUriOf, labels)`: `<!DOCTYPE html>`, `@page { size: A4; margin: 16mm }`, Sampul dengan `page-break-after: always`, satu `<table class="tc">` per TC dengan `page-break-inside: avoid`, baris Capture_Device sesudah Result, `<img>` hanya untuk data URI yang cocok pola gambar base64, nama berkas dengan label gagal dimuat untuk gambar lain, nama berkas untuk video, nilai kosong `-`, dan semua teks lewat `escapeHtml`.
    - _Requirements: 36.1, 36.2, 36.3, 36.4, 36.5, 36.6, 36.7, 36.8, 36.9_
    - _Depends on: 39.1_
  - [x] 44.3 Tulis `utils/__tests__/scPdfHtml.test.ts`: tes properti escape round-trip (Property 11), isi ter-escape tanpa `<script` (Property 12), perlakuan evidence (Property 14), dan nama berkas PDF aman (Property 15); contoh A4, `page-break-inside: avoid`, dan nilai kosong `-`.
    - **Property 11: Escape HTML round-trip**
    - **Property 12: Isi HTML PDF ter-escape**
    - **Property 14: Perlakuan evidence di HTML PDF**
    - **Property 15: Nama berkas PDF aman**
    - **Validates: Requirements 31.7, 36.3, 36.4, 36.5, 36.6, 36.8, 36.9**
    - _Depends on: 44.2_
  - [ ]* 44.4 Tambahkan tes properti Property 13 di `utils/__tests__/scPdfHtml.test.ts`: Sampul sebelum TC pertama, TC ke-i sebelum TC ke-(i+1), baris Capture_Device sesudah Result.
    - **Property 13: Urutan bagian HTML PDF**
    - **Validates: Requirements 36.1**
    - _Depends on: 44.3_
  - [x] 44.5 Perluas `utils/scExportState.ts` dengan `FallbackKind`, `FallbackReason`, `ExportSource`, `ExportState`, `ExportEvent`, `reduceExport` (event tidak sah tidak mengubah state; `start` hanya dari `idle`, `done`, atau `error`), `fallbackReason`, `reasonMessageKey` (`scx.reason.<kind>`), dan `isBusy`.
    - _Requirements: 38.1, 38.2_
    - _Depends on: 43.1_
  - [x] 44.6 Tambahkan di `utils/__tests__/scExportState.test.ts`: tes properti invarian mesin keadaan untuk urutan event acak (Property 18) dan contoh `reasonMessageKey` untuk setiap kind.
    - **Property 18: Invarian mesin keadaan export**
    - **Validates: Requirements 38.1, 38.2**
    - _Depends on: 44.5_
  - [x] 44.7 Buat `services/scPdfExport.ts` bagian lokal: `SC_EXPORT_DIR`, `ExportStep`, `ExportOutcome`, `ScExportDeps`, `buildLocalPdf(doc, port, fileName, labels, imageSource)` (gambar dibaca satu per satu sebagai base64 menjadi data URI, gagal menjadi null, `printToFile` dengan `PDF_PAGE_SIZE`, pindah ke `cache/sc-export/<fileName>`; `pdf_unavailable` menjadi `scx.error.pdfUnavailable`, galat cetak lain menjadi `scx.error.build`), `clearExportCache(port)` (hapus `cache/sc-export/` lewat `remove` yang hanya di dalam cache), dan `exportFromProject` yang di task ini selalu membuat PDF_Lokal dengan reason `no_sc_page` (percobaan Confluence ditambahkan di task 45.1).
    - _Requirements: 35.9, 36.1, 36.2, 36.4, 36.5, 40.1_
    - _Depends on: 44.1, 44.2, 44.5_
  - [x] 44.8 Tulis `services/__tests__/scPdfExport.test.ts` (port tiruan: HTML yang dicetak memuat Sampul dan TC, ukuran A4, gambar gagal dibaca tetap menghasilkan PDF, `pdf_unavailable`, galat cetak, `clearExportCache` hanya di dalam cache, project tanpa SC_Page tanpa request) dan `services/__tests__/pdfAdapters.test.ts` (modul `expo-print`, SAF, dan intent tiruan: `printToFile` meneruskan `width` dan `height`, modul tidak ada, SAF granted, batal, dan gagal tulis, `openPdfIntent` dengan `type: 'application/pdf'` dan `flags: 1`, tanpa aplikasi PDF mengembalikan false; tes sumber: `expo-print` hanya diimpor `services/pdfAdapters.ts` dan `expo-file-system/legacy` hanya diimpor `services/expoAdapters.ts` di seluruh `src`).
    - _Requirements: 35.9, 36.2, 36.5, 36.10, 38.3, 38.5, 38.6, 38.7, 40.1_
    - _Depends on: 44.7_
  - [x] 44.9 Tambahkan aksi `exportScPdfFromProject(projectId, onStep)` di `store/StoreProvider.tsx` (doc dari `localScDocument`, deps `ScExportDeps` dengan `expoPdfPort`, label PDF dari i18n). Sambungkan Mode_Project di `ScExportScreen`: `reduceExport` untuk state, teks langkah dari `onStep`, tombol Export nonaktif selama `isBusy`, layar hasil dengan nama berkas, sumber (`scx.source.confluence` atau `scx.source.local`), dan alasan dari `reasonMessageKey`, tombol "Simpan" hanya bila `Platform.OS === 'android'` (`saveViaSaf`: `saved` menjadi snackbar sukses dan haptic sukses lewat utilitas haptic yang ada, `cancelled` tanpa pesan, `failed` menjadi snackbar galat), tombol "Buka" (`openPdf`, false menjadi snackbar galat), dan `clearExportCache` saat unmount dan sebelum export baru. Tambahkan kunci `scx.*` yang kurang (langkah, sumber, alasan, label PDF, Simpan, Buka, galat) id dan en identik. Perbarui `screens/__tests__/scExport.test.ts` (tes sumber: Simpan hanya Android, snackbar, haptic, `clearExportCache` di unmount, tanpa `Alert.alert`, parity kunci).
    - _Requirements: 38.1, 38.2, 38.3, 38.4, 38.5, 38.6, 38.7, 38.8, 38.9, 40.1_
    - _Depends on: 44.7_

- [x] 45. PDF Confluence dengan cadangan lokal untuk Mode_Project
  - _Requirements: 35.1, 35.2, 35.3, 35.4, 35.5, 35.6, 35.7, 35.8, 35.9, 35.10, 40.3_
  - [x] 45.1 Di `services/scPdfExport.ts`, tambahkan `CONFLUENCE_PDF_TIMEOUT_MS` (60000), `ConfluencePdfResult`, `confluencePdfUrl(base, pageId)`, `isPdfMagic(firstBytesBase64)` (dekode lalu cek awalan byte `%PDF-`; jangan memakai awalan base64 `JVBERg`), dan `downloadConfluencePdf` (host gagal `isAllowedHost` menjadi `host_not_allowed` tanpa request; header `authHeaders(auth)`, `X-Atlassian-Token: no-check`, `Accept: application/pdf`; timeout menghapus berkas sebagian dan menjadi `timeout`; galat lempar menjadi `network`; status bukan 200 menghapus berkas dan menjadi `http` dengan status; isi bukan PDF menghapus berkas dan menjadi `not_pdf`). Lengkapi `exportFromProject`: tanpa `scPage` menjadi `no_sc_page`; `prepareFolderLink(scPage.pageUrl, publish)` dengan pemetaan PAT kosong ke `no_pat`, PAT ditolak ke `http` 401 atau 403, host ditolak ke `host_not_allowed`, jaringan ke `network`; PDF valid dipindah ke `cache/sc-export/<pdfFileName>` dengan `source: 'confluence'`; selain itu PDF_Lokal dengan reason. Di `store/StoreProvider.tsx`, teruskan `project.scPage` ke `exportFromProject`. Pesan dan log tidak memuat PAT.
    - _Requirements: 35.1, 35.2, 35.3, 35.4, 35.5, 35.6, 35.7, 35.8, 35.9, 35.10, 40.3_
    - _Depends on: 44.8, 44.9_
  - [x] 45.2 Tambahkan di `services/__tests__/scPdfExport.test.ts`: tes properti klasifikasi hasil unduhan dan `isPdfMagic` (Property 9) dan host tidak diizinkan tanpa request dan tanpa header Authorization untuk `downloadConfluencePdf` (Property 8); contoh 200 PDF (sumber Confluence, tanpa reason), 200 HTML (`not_pdf`), 403 (`http` 403), timeout (`timeout`, berkas dihapus), jaringan (`network`), host ditolak, tanpa PAT (`no_pat`, port tidak dipanggil), tanpa SC_Page (`no_sc_page`), dan urutan panggilan (Confluence dulu, cetak lokal hanya setelah gagal).
    - **Property 8: PAT hanya dikirim ke host yang diizinkan**
    - **Property 9: Klasifikasi hasil unduhan PDF Confluence**
    - **Validates: Requirements 35.1, 35.2, 35.3, 35.4, 35.5, 35.6, 35.7, 35.8, 35.9, 40.3**
    - _Depends on: 45.1_
  - [ ]* 45.3 Tambahkan tes properti Property 10 di `services/__tests__/scPdfExport.test.ts`: untuk PAT acak dan setiap skenario port tiruan, `JSON.stringify` dari `ExportOutcome` dan argumen `onStep` tidak memuat PAT.
    - **Property 10: Hasil export tidak memuat PAT**
    - **Validates: Requirements 35.10**
    - _Depends on: 45.2_

- [x] 46. Export dari link SC Page
  - _Requirements: 37.1, 37.2, 37.3, 37.4, 37.5, 37.6, 37.7, 37.8_
  - [x] 46.1 Di `services/scPdfExport.ts`, tambahkan `exportFromLink(url, deps, onStep)`: `readScPageWithEvidence({ link: url })` (langkah `resolving`; PAT kosong atau ditolak menjadi `scx.error.pat`; gagal lain menjadi `scx.error.read` dengan `retryable: true`), halaman tanpa TC menjadi `scx.error.notSc` tanpa PDF, lalu `downloadConfluencePdf` (langkah `confluence`), lalu cadangan: `scDocumentFromPage` dengan meta judul dari `scTitleFromPageTitle`, produk, status, dan PN null, gambar diunduh dengan `createConfluenceAttachmentFetcher` ke `cache/sc-export/img/` lalu dibaca base64 (gagal menjadi null), dan `buildLocalPdf`. Tambahkan aksi `exportScPdfFromLink(url, onStep)` di `store/StoreProvider.tsx`. Sambungkan Mode_Link di `ScExportScreen` (Notice tanpa PAT yang mengarah ke Profile, galat dengan Coba lagi) dan tambahkan kunci `scx.*` yang kurang, id dan en identik.
    - _Requirements: 37.1, 37.2, 37.3, 37.4, 37.5, 37.6, 37.7, 37.8_
    - _Depends on: 41.5, 45.2_
  - [x] 46.2 Tambahkan contoh di `services/__tests__/scPdfExport.test.ts` dengan klien Confluence dan port palsu: link short `/x/<token>`, `/display/KEY/Title`, `/spaces/KEY/pages/ID`, dan `viewpage.action?pageId=` menghasilkan pageId yang sama; Confluence dulu lalu cadangan; halaman tanpa TC menjadi galat bukan SC Page tanpa `printToFile` dan tanpa unduhan PDF; sebagian gambar gagal tetap menghasilkan PDF dengan nama gagal; tanpa PAT tanpa request; Sampul memakai judul tanpa `SC - ` dan `-` untuk produk, status, dan PN. Perbarui `screens/__tests__/scExport.test.ts` (Mode_Link tersambung, Notice PAT, Coba lagi).
    - _Requirements: 37.1, 37.2, 37.3, 37.4, 37.5, 37.6, 37.7, 37.8_
    - _Depends on: 46.1_

- [x] 47. Pembersihan cache, README, dan verifikasi akhir Phase 12
  - _Requirements: 33.13, 40.1, 40.2, 40.4, 40.5, 40.6_
  - [x] 47.1 Perluas `services/__tests__/cacheCleanup.test.ts` dengan contoh: `removeInCache` menolak jalur di luar cache, folder cache itu sendiri, dan jalur dengan `..`; `clearExportCache` menghapus `cache/sc-export/`; `fetcher.cleanup()` menghapus `cache/sc-preview/<pageId>/`. Pastikan `ScPreviewScreen` dan `ScExportScreen` memanggil pembersih saat unmount (tes sumber) dan perbaiki bila belum.
    - _Requirements: 33.13, 40.1, 40.2_
    - _Depends on: 46.2_
  - [ ]* 47.2 Tambahkan tes properti Property 19 di `services/__tests__/cacheCleanup.test.ts`: untuk jalur acak, pembungkus hapus memanggil penghapus berkas tepat bila `isCachePath` benar.
    - **Property 19: Pembersih hanya menghapus di dalam cache**
    - **Validates: Requirements 40.2**
    - _Depends on: 47.1_
  - [x] 47.3 Perbarui README root (`C:\Project_Hackathon_Kiro\README.md`) dan `QAvolution/README.md`: ringkasan Phase 12 (Preview SC Page, Export PDF dengan cadangan lokal), paket baru `expo-print`, kewajiban `build-apk.ps1 -Clean` untuk build berikutnya, catatan bahwa endpoint PDF Confluence belum diuji dan otomatis jatuh ke PDF lokal, dan catatan bahwa PDF yang disimpan atau dibuka di aplikasi lain di luar perlindungan `FLAG_SECURE`. Tanpa data dummy dan tanpa kredensial.
    - _Requirements: 40.6_
    - _Depends on: 46.2_
  - [x] 47.4 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, `STATE_VERSION` tetap 2, berkas terkunci (`constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`) tidak diubah, `package.json` hanya menambah `expo-print`, `expo-print` hanya diimpor `services/pdfAdapters.ts`, `expo-file-system/legacy` hanya diimpor `services/expoAdapters.ts`, tanpa `Alert.alert` di berkas baru, tidak ada berkas sementara di repo, dan tidak ada identifier rusak (mis. `wieth`, `eashboare`, `voie`, `targetIe`). Perbaiki kegagalan seminimal mungkin.
    - _Requirements: 40.4, 40.5_
    - _Depends on: 47.1, 47.3_

## Notes

- Tasks bertanda `*` adalah tes properti tambahan dan boleh dilewati untuk MVP. Tes lain wajib.
- Tidak ada task checkpoint terpisah: setiap task selesai dengan `tsc --noEmit` bersih dan jest suite terkait lulus, dan task 47.4 menjalankan jest penuh. Bila muncul pertanyaan di tengah task, tanyakan ke user.
- Tes properti memakai fast-check, minimal 100 iterasi, satu tes per properti, dengan tag `Feature: phase12-sc-preview-pdf, Property N: <judul>`.
- Endpoint_PDF_Confluence belum diuji terhadap Confluence sungguhan. Build APK (`build-apk.ps1 -Clean`) dan uji perangkat dikerjakan user.
- Tulis dan ubah berkas hanya lewat alat edit berkas, bukan PowerShell (pernah merusak teks). Setelah menulis, baca ulang bagian yang diubah.
- Terminal sering tanpa output: jalankan node lewat path lengkap `C:\Users\90187245\nodejs\node-v22.23.4-win-x64\node.exe`, arahkan keluaran ke `$env:TEMP`, baca dengan alat baca berkas, lalu hapus. Jest pakai `--forceExit`, satu proses sekali jalan. Jangan pakai kata `help` sebagai pola jest.
- Git root ada di `C:\Project_Hackathon_Kiro` (`git -C C:\Project_Hackathon_Kiro`).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["39.1", "44.1"] },
    { "id": 1, "tasks": ["39.2", "40.1", "44.2"] },
    { "id": 2, "tasks": ["39.3", "40.2", "41.1", "44.3"] },
    { "id": 3, "tasks": ["39.4", "40.3", "41.2", "41.3", "43.1", "44.4"] },
    { "id": 4, "tasks": ["41.4", "42.1", "43.3", "43.4", "44.5"] },
    { "id": 5, "tasks": ["41.5", "43.2", "44.6"] },
    { "id": 6, "tasks": ["44.7"] },
    { "id": 7, "tasks": ["44.8", "44.9"] },
    { "id": 8, "tasks": ["45.1"] },
    { "id": 9, "tasks": ["45.2"] },
    { "id": 10, "tasks": ["45.3", "46.1"] },
    { "id": 11, "tasks": ["46.2"] },
    { "id": 12, "tasks": ["47.1", "47.3"] },
    { "id": 13, "tasks": ["47.2"] },
    { "id": 14, "tasks": ["47.4"] }
  ]
}
```
