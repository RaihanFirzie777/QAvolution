# Implementation Plan: Phase 8 Scenario_Generator

## Overview

Rencana ini menerapkan `requirements.md` dan `design.md` pada kode `QAvolution/src`. Urutan kerja: parser CSV murni dan tesnya, pemetaan dan dedup, store action, fetch link dan picker, checkpoint, layar run, tombol Selesai & Upload, body Screen Capture per device, perubahan label, checkpoint akhir, lalu verifikasi manual.

Path file di task ini relatif terhadap `c:\Project_Hackathon_Kiro`. Task tes tidak diberi tanda `*`. Task dengan "(manual)" dikerjakan manusia di perangkat.

Batasan: paket baru hanya `expo-document-picker`. Empat Phase_1_Files tidak diubah. `STATE_VERSION` tetap 2.

## Tasks

- [x] 1. Parser CSV murni di QAvolution/src/utils/csvParser.ts dan QAvolution/src/utils/csvWriter.ts
  - Parser RFC 4180 dengan BOM, akhir baris CRLF, field berkutip multi-baris, dan pretty printer timbal balik.
  - _Requirements: 4.1, 4.8, 6.1, 6.2, 6.3_
  - _Design: 1. Parser CSV, Property 1, Property 2_

  - [x] 1.1 Tulis QAvolution/src/utils/csvParser.ts: fungsi parseCsv(text) untuk RFC 4180
    - Hapus BOM U+FEFF di awal. Terima `\r\n`, `\n`, dan `\r`. Field berkutip boleh memuat koma, baris baru, dan `""`.
    - Karakter setelah kutip penutup, dan kutip yang tidak tertutup, menghasilkan `{ ok: false, message: 'File tidak dapat dibaca. Pastikan berkas adalah CSV.' }`.
    - Baris dengan tepat satu field kosong dibuang. Field tidak di-trim.
    - _Requirements: 4.1, 4.8, 6.1_
    - _Design: 1. Parser CSV_

  - [x] 1.2 Tulis QAvolution/src/utils/csvWriter.ts: fungsi writeCsv(rows) sebagai pretty printer
    - Field dibungkus kutip bila berisi `,`, `"`, `\r`, atau `\n`. Kutip di dalam field digandakan. Baris dipisah `\n`. Tidak ada BOM.
    - _Requirements: 6.2_
    - _Design: 1. Parser CSV_

  - [x] 1.3 Tes properti round-trip di QAvolution/src/utils/__tests__/csvParser.roundtrip.test.ts
    - Property 1: parseCsv(writeCsv(t)) sama dengan t untuk tabel valid. Generator memuat koma, kutip, `\r`, `\n`, dan spasi.
    - Property 2: teks dengan BOM dan CRLF menghasilkan baris yang sama dengan t.
    - _Depends on: 1.1, 1.2_
    - _Requirements: 4.1, 6.1, 6.2, 6.3_
    - _Design: Property 1, Property 2_

  - [x] 1.4 Tes unit parser di QAvolution/src/utils/__tests__/csvParser.test.ts
    - Contoh: kutip dengan `""`, baris baru di dalam kutip, CRLF, BOM, kutip tidak tertutup, karakter setelah kutip penutup, dan baris kosong yang dibuang.
    - _Depends on: 1.1_
    - _Requirements: 4.8, 6.1_
    - _Design: Testing Strategy_

- [x] 2. Pemetaan header, baris, dan dedup di QAvolution/src/utils/scenarioImport.ts
  - Pemeriksaan format, header wajib, pemetaan kolom ke draft, dedup, dan pipeline `importCsvText`.
  - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 9.1, 9.2_
  - _Design: 2. Format, header, dan pemetaan, Property 3, Property 4, Property 5_

  - [x] 2.1 Tambah tipe ScenarioType, sourceId, dan scenarioType di QAvolution/src/types/scenario.ts
    - `export type ScenarioType = 'Normal' | 'Variasi' | 'Abnormal'`. Field opsional `sourceId?: string` dan `scenarioType?: ScenarioType` pada `ScenarioTestCase`.
    - _Requirements: 17.3_
    - _Design: Data Models_

  - [x] 2.2 Tulis QAvolution/src/utils/scenarioImport.ts: detectFormat dan checkTemplateHeader
    - `detectFormat` memakai ekstensi `.csv` lebih dulu. XLSX dikenali dari ekstensi `.xlsx` atau MIME spreadsheet Excel. Selain itu `not_csv`.
    - `checkTemplateHeader` mencocokkan nama header setelah trim dan huruf kecil. Mengembalikan daftar kolom wajib yang hilang.
    - _Depends on: 1.1_
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_
    - _Design: 2. Format, header, dan pemetaan_

  - [x] 2.3 Tulis QAvolution/src/utils/scenarioImport.ts: mapScenarioRows untuk pemetaan kolom
    - Pemetaan Function ke `functionName`, Test Scenario Desc ke `name`, Test Data ke `testData`, Expected Result ke `expectedResult`, dan Test Scenario ID ke `sourceId`.
    - Test Steps dipecah per baris, awalan `N.` dihapus, baris kosong dibuang. Expected Result mempertahankan pemisah baris.
    - Jenis Scenario `Normal`, `Variasi`, atau `Abnormal` menjadi `scenarioType`. Nilai lain menghilangkan field. Semua string di-trim di ujung.
    - Baris tanpa Function atau Test Scenario Desc masuk `skipped`.
    - _Depends on: 2.1, 2.2_
    - _Requirements: 7.1, 7.3, 8.1, 8.2, 8.3, 8.4, 8.5, 8.8_
    - _Design: 2. Format, header, dan pemetaan_

  - [x] 2.4 Tambah dedup dan pipeline importCsvText di QAvolution/src/utils/scenarioImport.ts
    - Baris yang lolos skip dengan ID sama dengan baris impor sebelumnya, atau sama dengan `existingSourceIds`, masuk `rejected`. Baris dengan ID kosong tidak dedup.
    - `importCsvText(text, existingSourceIds)` menggabungkan parseCsv, checkTemplateHeader, dan mapScenarioRows. Mengembalikan `unreadable`, `header`, atau `empty` dengan pesan Indonesia.
    - _Depends on: 2.3_
    - _Requirements: 7.2, 7.3, 7.5, 2.5, 4.5, 8.6_
    - _Design: 2. Format, header, dan pemetaan_

  - [x] 2.5 Tes properti mapper di QAvolution/src/utils/__tests__/scenarioImport.properties.test.ts
    - Property 3: permutasi kolom menghasilkan draft dan summary yang sama.
    - Property 4: sourceId unik, tidak ada di existingSourceIds, kemunculan pertama diimpor, dan imported + skipped + rejected sama dengan jumlah baris.
    - Property 5: draft hanya memiliki kunci yang diizinkan, dan nilai penanda kolom terlarang tidak muncul.
    - _Depends on: 2.4_
    - _Requirements: 4.3, 7.1, 7.2, 7.5, 9.1, 9.2_
    - _Design: Property 3, Property 4, Property 5_

  - [x] 2.6 Tes unit mapper di QAvolution/src/utils/__tests__/scenarioImport.test.ts
    - Contoh: XLSX lewat ekstensi dan MIME, MIME Excel pada berkas `.csv` tetap diterima, header hilang (daftar kolom), Jenis tidak dikenal, Test Steps "1. Buka\n2. Login\n\n" menjadi dua langkah, Test Scenario ID kosong, Expected Result multi-baris dengan "- ".
    - _Depends on: 2.4_
    - _Requirements: 4.2, 4.5, 7.3, 7.4, 8.2, 8.3_
    - _Design: Testing Strategy_

- [x] 3. Store action importScenarioRows di QAvolution/src/store/scenarioImport.ts
  - Menambah draft ke Scenario_Project Draft yang sudah ada, dengan order lanjut dan ID baru.
  - _Requirements: 2.1, 2.2, 2.6, 2.7, 8.6, 8.7, 17.1, 17.2, 17.3_
  - _Design: 5. Store action, Property 6, Property 10_

  - [x] 3.1 Tulis QAvolution/src/store/scenarioImport.ts: fungsi importScenarioRows(state, projectId, drafts, seed)
    - Project tidak ditemukan atau bukan Draft menghasilkan error. Draft kosong menghasilkan error `Tidak ada test case yang dapat diimpor`.
    - `order` mulai dari max + 1, atau 1 bila kosong. ID dibuat dengan `freshIds`. Field opsional hanya ditulis bila ada.
    - Baris dengan `sourceId` yang sudah ada di project dibuang dan dihitung `rejected`.
    - _Depends on: 2.1, 2.4_
    - _Requirements: 2.1, 2.2, 2.6, 2.7, 8.6, 8.7_
    - _Design: 5. Store action_

  - [x] 3.2 Ekspor allIds dan freshIds dari QAvolution/src/store/scenario.ts, dan jaga sourceId di updateScenarioTestCase
    - `updateScenarioTestCase` menyalin `sourceId` dan `scenarioType` dari data lama ke data baru.
    - _Depends on: 2.1_
    - _Requirements: 17.3, 8.7_
    - _Design: 5. Store action_

  - [x] 3.3 Terima field opsional di QAvolution/src/services/workspaceStorage.ts pada isScenarioTestCase
    - `sourceId`, bila ada, harus string. `scenarioType`, bila ada, harus salah satu dari tiga nilai. Data tanpa kedua field tetap valid. `STATE_VERSION` tidak berubah.
    - _Depends on: 2.1_
    - _Requirements: 17.1, 17.2, 17.3, 17.4_
    - _Design: Data Models_

  - [x] 3.4 Tambah aksi importScenarioCsv di QAvolution/src/store/StoreProvider.tsx
    - Memanggil `importScenarioRows` dengan `takeSeed()`, menambah `counterRef` sebesar jumlah draft, lalu `commit`.
    - _Depends on: 3.1, 3.2_
    - _Requirements: 2.1, 2.6, 2.7_
    - _Design: 5. Store action_

  - [x] 3.5 Tes store di QAvolution/src/store/__tests__/scenarioImport.test.ts
    - Property 6: n test case lama tidak berubah, order baru n+1..n+m mengikuti urutan draft, ID unik, mode dan frdText tidak berubah.
    - Contoh: project non-Draft ditolak, project tidak ditemukan, sourceId yang sudah ada dibuang.
    - Property 10: serialize lalu deserialize dari App_State dengan sourceId dan scenarioType menghasilkan state yang sama.
    - _Depends on: 3.1, 3.3_
    - _Requirements: 2.6, 2.7, 8.6, 17.3, 17.4, 17.8_
    - _Design: Property 6, Property 10_

- [x] 4. Fetch link Google Sheets dan pemilih berkas CSV
  - Parser link, pengambilan CSV, adapter picker, dan layar impor dengan Tombol_Generate.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 3.1, 3.2, 3.3, 3.4, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 16.5, 18.2, 18.6_
  - _Design: 3. Impor dari link Google Sheets, 4. Pemilih berkas CSV, 6. Layar impor_

  - [x] 4.1 Tulis QAvolution/src/utils/spreadsheetLink.ts: parseSpreadsheetLink dan buildExportUrl
    - Urutan pemeriksaan: skema https, host persis `docs.google.com`, tanpa `@`, ID dari `/spreadsheets/d/<id>`, gid dari query lalu fragment (digit).
    - Pesan: "Link spreadsheet harus berasal dari docs.google.com" dan "Link spreadsheet tidak dikenali".
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6_
    - _Design: 3. Impor dari link Google Sheets_

  - [x] 4.2 Tes properti link di QAvolution/src/utils/__tests__/spreadsheetLink.test.ts
    - Property 9: URL dengan ID dan gid yang dibangkitkan diparsing kembali menghasilkan nilai yang sama. Host selain docs.google.com (termasuk akhiran palsu) ditolak tanpa memanggil fetchImpl.
    - Contoh: gid di query dan fragment, gid tidak valid, tanpa ID, ada `@`.
    - _Depends on: 4.1_
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6_
    - _Design: Property 9_

  - [x] 4.3 Tulis QAvolution/src/services/spreadsheetFetch.ts: fetchSpreadsheetCsv dan tes palsu fetch di QAvolution/src/services/__tests__/spreadsheetFetch.test.ts
    - Memakai `fetch` bawaan dengan `credentials: 'omit'`, header hanya `Accept`. Tidak ada cookie BRIAM, Authorization, atau PAT.
    - Pesan akses untuk status non-2xx, `text/html`, atau `accounts.google.com`. Pesan jaringan untuk exception.
    - Tes memverifikasi header dan pesan tersebut.
    - _Depends on: 4.1_
    - _Requirements: 5.1, 5.7, 5.8, 5.9, 18.6_
    - _Design: 3. Impor dari link Google Sheets_

  - [x] 4.4 Pasang expo-document-picker dan tulis QAvolution/src/services/csvFilePicker.ts serta adapter di QAvolution/src/services/expoAdapters.ts
    - Jalankan `npx expo install expo-document-picker` di `QAvolution`, lalu periksa `QAvolution/package.json` hanya bertambah satu paket.
    - `pickCsvText(port)` memanggil `detectFormat`. Adapter `expoCsvPickerPort` memakai `getDocumentAsync` dengan `copyToCacheDirectory: true` dan `readAsStringAsync` dari `expo-file-system/legacy`.
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 18.2_
    - _Design: 4. Pemilih berkas CSV_

  - [x] 4.5 (manual) Uji pemilih berkas CSV di Expo Go dan APK pada perangkat
    - Pilih CSV (berhasil), pilih XLSX (pesan ditolak), dan batalkan pemilihan (kembali tanpa perubahan).
    - _Depends on: 4.4_
    - _Requirements: 3.1, 3.2, 3.3, 4.2_
    - _Design: 4. Pemilih berkas CSV_

  - [x] 4.6 Tulis QAvolution/src/screens/scenario/ScenarioImportScreen.tsx, dan sambungkan Tombol_Generate di QAvolution/src/screens/DashboardScreen.tsx, QAvolution/src/navigation/MainTabNavigator.tsx, dan QAvolution/src/screens/scenario/ScenarioFlow.tsx
    - Dashboard: tombol "Generate" memeriksa project Draft. Bila tidak ada, Notice "Belum ada project Draft. Buat project manual terlebih dahulu.".
    - Layar impor: pilih project Draft, dua sumber, Hasil_Impor, dan tombol "Lanjut ke review" (membuka `step: 'review'`).
    - ScenarioFlow: `ScenarioStep` menambah `'import'`, dirender sebelum pemeriksaan projectId.
    - _Depends on: 3.4, 4.3, 4.4, 2.4_
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 2.5, 5.11, 7.4, 10.1_
    - _Design: 6. Layar impor dan Tombol_Generate, D1, D2_

- [x] 5. Checkpoint: parser, pemetaan, store, dan fetch lulus
  - Jalankan `npm run typecheck` dan `npx jest --watchAll=false` di `QAvolution`. Semua tes dari task 1 sampai 4 lulus. Task 4.5 (manual) tidak termasuk.
  - _Depends on: 1.3, 1.4, 2.5, 2.6, 3.5, 4.2, 4.3_
  - _Requirements: 4.1, 5.1, 6.3, 7.2_
  - _Design: Testing Strategy_

- [x] 6. Layar run dengan dropdown TC, status, evidence device, dan folder link
  - Dropdown TC, Status_TC, evidence per device, dan folder link pada Run_Screen.
  - _Requirements: 10.3, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 13.3_
  - _Design: 7. Layar run, 8. Selesai & Upload (prepareUpload dan buildRunResults), D3, D11, D13_

  - [x] 6.1 Tulis QAvolution/src/store/scenarioUpload.ts: prepareUpload dan buildRunResults
    - `prepareUpload(folderInput)`: kosong atau spasi menghasilkan "Masukkan link folder Confluence terlebih dahulu.". Input lain diperiksa `parseConfluenceFolderUrl`.
    - `buildRunResults(testCases, draft)`: satu entri per test case urut order, null bila belum ada hasil.
    - _Requirements: 13.2, 13.5, 13.6, 13.9_
    - _Design: 8. Selesai & Upload_

  - [x] 6.2 Tes upload di QAvolution/src/store/__tests__/scenarioUpload.test.ts
    - Property 8: folder kosong atau spasi tidak memanggil confirmRun dan publishRun. Folder valid dengan hasil null dan tanpa evidence tetap lolos.
    - Contoh: buildRunResults dengan urutan order, pesan folder tidak valid dari parser.
    - _Depends on: 6.1_
    - _Requirements: 13.2, 13.4, 13.5, 13.9_
    - _Design: Property 8_

  - [x] 6.3 Tulis QAvolution/src/components/RunTestCaseDropdown.tsx: dropdown TC dengan status dan tombol Tambah evidence
    - Label "TC NN - <nama>" dengan `formatTcLabel`. Ikon chevron bawah atau atas, `accessibilityRole="button"`, `accessibilityState={{ expanded }}`.
    - Isi terbuka: Function, Scenario, Data test (`-` bila kosong), Test step bernomor, Expected result. Chip Pass, Fail, Blocked, dengan teks "Not run" bila null. Chip yang sama ditekan lagi menghapus pilihan.
    - Tombol "Tambah evidence" dan daftar evidence diisi induk melalui children.
    - _Requirements: 11.1, 11.2, 11.3, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3_
    - _Design: 7. Layar run, D11_

  - [x] 6.4 Tulis QAvolution/src/screens/scenario/ScenarioRunScreen.tsx: daftar dropdown, status, dan evidence per device
    - Beberapa dropdown boleh terbuka bersamaan, disimpan sebagai `Set`.
    - "Tambah evidence" membuka panel device (`DeviceChips` dengan `labels={DEVICE_LABELS}`, awal null). Kamera atau galeri tanpa device menampilkan "Pilih perangkat terlebih dahulu" dan picker tidak dibuka.
    - Memakai `pickMedia`, `expoPickerPort`, `importMedia`, `readDeviceInfo`, `removeEvidenceFile`, dan `retagEvidenceDevice` dengan `DEVICE_LABELS`.
    - _Depends on: 5, 6.1, 6.3_
    - _Requirements: 11.1, 11.4, 11.5, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12_
    - _Design: 7. Layar run, D3, D13_

  - [x] 6.5 Tambah field Link folder Confluence di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx
    - Nilai awal `folderUrlPrefill(state, project)`. Field dapat diedit sampai upload ditekan.
    - _Depends on: 6.4_
    - _Requirements: 13.3_
    - _Design: 7. Layar run_

  - [x] 6.6 Ubah QAvolution/src/screens/scenario/ScenarioFlow.tsx: step run memakai ScenarioRunScreen
    - Step `run` merender `ScenarioRunScreen`. Overlay Phase 6 tidak dipasang pada step ini. `fetchDisplayName` dipanggil saat masuk `run`, bukan `confirm`.
    - Tombol back diabaikan saat upload berjalan (`onBusyChange`).
    - _Depends on: 6.4, 4.6_
    - _Requirements: 16.1, 18.4_
    - _Design: 7. Layar run, D3, D4_

- [x] 7. Tombol Selesai & Upload
  - Tombol di bawah layar run: validasi folder, simpan run, lalu publish tanpa layar konfirmasi.
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 14.1, 14.2, 14.3, 15.1, 15.2, 15.3, 15.4, 15.5_
  - _Design: 8. Selesai & Upload, D4_

  - [x] 7.1 Tambah Tombol_Selesai_Upload di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx
    - Tombol "Selesai & Upload" di bagian paling bawah. Urutan: `prepareUpload`, `buildRunResults`, `confirmRun` dengan `new Date()` dan tester, lalu `publishRun`. Tombol nonaktif saat berjalan, dengan `submittingRef` pencegah ketukan ganda.
    - Pesan error dari `prepareUpload` atau `confirmRun` tampil sebagai Notice. Tidak ada dialog atau layar konfirmasi.
    - _Depends on: 6.5, 6.2_
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.8, 13.9, 15.1, 15.2_
    - _Design: 8. Selesai & Upload_

  - [x] 7.2 Tampilkan hasil publish dan tombol tutup di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx, dan hapus rute ke konfirmasi di QAvolution/src/screens/scenario/ScenarioFlow.tsx
    - Hasil `sent`, `partial`, `failed`, atau `not_sent` tampil dengan `ConfluenceBadge` dan pesan. "Tutup" memanggil `onClose`.
    - Step `confirm` dan `RunConfirmationScreen.tsx` tidak lagi dirender, tetapi filenya tidak dihapus (D4).
    - _Depends on: 7.1, 6.6_
    - _Requirements: 14.1, 15.3, 15.4, 15.5_
    - _Design: 8. Selesai & Upload, D4_

- [x] 8. Body Screen Capture per device di QAvolution/src/utils/confluenceBody.ts dan QAvolution/src/services/confluencePublish.ts
  - Baris Screen Capture hanya untuk Device_Terpakai dalam run.
  - _Requirements: 14.4, 14.5, 14.6, 14.7, 14.8, 14.10_
  - _Design: 9. Body Screen Capture per device, Property 7, D12_

  - [x] 8.1 Tulis deviceRowLabels di QAvolution/src/utils/confluenceBody.ts
    - Mengembalikan label yang dipakai evidence run: label dari daftar katalog lebih dulu sesuai urutan katalog, lalu label di luar katalog sesuai urutan kemunculan.
    - _Requirements: 14.5, 14.6_
    - _Design: 9. Body Screen Capture per device, D12_

  - [x] 8.2 Pakai deviceRowLabels di QAvolution/src/services/confluencePublish.ts dan kirim DEVICE_LABELS di QAvolution/src/store/StoreProvider.tsx
    - `fullPublish` memanggil `buildConfluenceStorageBody` dengan `deviceRowLabels(run, deps.deviceLabels ?? DEVICE_LABELS)`. `PublishDeps.deviceLabels` menjadi opsional.
    - `runPublish` di StoreProvider memakai `DEVICE_LABELS` menggantikan `deviceLabelsForPlatform(Platform.OS)`. Impor yang tidak terpakai dihapus.
    - _Depends on: 8.1_
    - _Requirements: 14.5, 14.8_
    - _Design: 9. Body Screen Capture per device_

  - [x] 8.3 Perbarui ekspektasi tes lama di QAvolution/src/utils/__tests__/confluenceBody.examples.test.ts, QAvolution/src/utils/__tests__/confluenceBody.p24.test.ts, QAvolution/src/services/__tests__/confluencePublish.test.ts, QAvolution/src/services/__tests__/confluencePublish.p25.test.ts, QAvolution/src/services/__tests__/confluencePublish.retry.test.ts, dan QAvolution/src/services/__tests__/confluenceSecrets.p26.test.ts
    - Ekspektasi jumlah baris Screen Capture mengikuti Device_Terpakai. Label `Fold` pada data uji diganti dengan label Daftar_Device. Tes yang memakai label eksplisit tetap dipertahankan maksudnya.
    - _Depends on: 8.2_
    - _Requirements: 14.5, 14.6, 14.8_
    - _Design: Dampak pada Tes dan Kode yang Ada_

  - [x] 8.4 Tes properti baris Screen Capture di QAvolution/src/utils/__tests__/confluenceBody.deviceRows.test.ts
    - Property 7: deviceRowLabels memuat tepat satu label per device yang dipakai, urut Daftar_Device lebih dulu. Jumlah baris "Screen Capture (" sama dengan jumlah label. Tanpa evidence, setiap tabel tepat tujuh baris.
    - _Depends on: 8.1_
    - _Requirements: 14.5, 14.6_
    - _Design: Property 7_

- [x] 9. Perubahan label device di QAvolution/src/constants/config.ts
  - Daftar_Device menjadi Android, iOS, dan Huawei, tidak lagi mengikuti platform.
  - _Requirements: 12.4, 12.12, 14.5_
  - _Design: 10. Label device, D12_

  - [x] 9.1 Ubah DEVICE_LABELS di QAvolution/src/constants/config.ts menjadi ['Android', 'iOS', 'Huawei']
    - Label `Fold` dihapus. ANDROID_DEVICE_LABELS, IOS_DEVICE_LABELS, dan deviceLabelsForPlatform dibiarkan karena GuidedRunScreen.tsx masih mengimpornya.
    - _Requirements: 12.4, 12.12_
    - _Design: 10. Label device_

  - [x] 9.2 Tes label di QAvolution/src/constants/__tests__/deviceLabels.test.ts
    - Contoh: DEVICE_LABELS sama dengan ['Android', 'iOS', 'Huawei']. Nilai default DeviceChips memakai daftar itu. retagEvidenceDevice menolak label di luar daftar.
    - _Depends on: 9.1_
    - _Requirements: 12.4, 12.7_
    - _Design: 10. Label device_

  - [x] 9.3 Perbarui komentar lama di QAvolution/src/utils/confluenceBody.ts (resultCell) dan QAvolution/src/types/scenario.ts (komentar device)
    - Hapus referensi "Open Question 3" dan sebutkan Daftar_Device baru.
    - _Depends on: 9.1, 8.1_
    - _Requirements: 14.10_
    - _Design: Dampak pada Tes dan Kode yang Ada_

- [x] 10. Checkpoint akhir: seluruh tes dan typecheck lulus
  - Jalankan `npm run typecheck` dan `npx jest --watchAll=false` di `QAvolution`. Pastikan `src/__tests__/preservation.test.ts` lulus, dan empat Phase_1_Files tidak berubah.
  - _Depends on: 7.2, 8.3, 8.4, 9.2, 9.3_
  - _Requirements: 18.1, 18.2, 18.3_
  - _Design: Testing Strategy_

- [ ] 11. Verifikasi manual di perangkat
  - Semua task di bawah dikerjakan manusia di perangkat, Expo Go dan APK.
  - _Requirements: 3.1, 3.2, 5.1, 13.7, 14.1, 14.2, 14.5, 15.4_
  - _Design: Testing Strategy (verifikasi manual)_

  - [ ] 11.1 (manual) Impor CSV dari perangkat sampai review dan Setuju & Lanjutkan
    - Pilih project Draft, pilih CSV, cek Hasil_Impor, lanjut ke review, lalu Setuju & Lanjutkan.
    - _Depends on: 10, 13.1_
    - _Requirements: 2.1, 2.6, 3.1, 7.4, 10.3_
    - _Design: 6. Layar impor_

  - [ ] 11.2 (manual) Impor dari link Google Sheets publik dan privat
    - Link publik dengan gid, link tanpa gid, dan link privat (pesan akses harus tampil). Sel multi-baris dan tanda kutip tampil benar.
    - _Depends on: 10, 13.1_
    - _Requirements: 5.1, 5.5, 5.6, 5.7, 6.1_
    - _Design: 3. Impor dari link Google Sheets_

  - [ ] 11.3 (manual) Selesai & Upload membuat halaman SC dengan Screen Capture per device yang dipakai
    - Folder valid: halaman "SC - <judul>" dibuat di bawah folder, baris Screen Capture hanya untuk device yang dipakai, lampiran tampil. Status Not run tampil "NOT RUN" di halaman.
    - _Depends on: 10, 13.1_
    - _Requirements: 14.1, 14.2, 14.4, 14.5, 14.6, 14.10_
    - _Design: 8. Selesai & Upload, 9. Body Screen Capture per device_

  - [ ] 11.4 (manual) Folder kosong memblokir upload, dan izin kamera atau galeri
    - Folder kosong menampilkan "Masukkan link folder Confluence terlebih dahulu." dan tidak ada halaman dibuat. Evidence tanpa device menampilkan "Pilih perangkat terlebih dahulu". Izin ditolak menampilkan pesan yang benar.
    - _Depends on: 10, 13.1_
    - _Requirements: 12.4, 12.10, 13.5_
    - _Design: 7. Layar run, 8. Selesai & Upload_

- [x] 12. Perubahan lanjutan dari review user
  - Tombol dashboard diganti, Generate membuat project Draft beserta test case, dan instalasi baru memakai state kosong dengan pembersihan data dummy.
  - _Requirements: 1.1, 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 2.8, 2.9, 10.1, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_
  - _Design: Revisi R1 sampai R4, D1, D2, 5. Store action, 6. Layar impor, Property 6_

  - [x] 12.1 Ganti label tombol Dashboard menjadi "Create Project Manual"
    - Ubah `dash.newScenario` di `QAvolution/src/i18n/locales/dashboard.ts`: en "Create Project Manual", id "Buat Project Manual". Perilaku tombol tetap membuka Form_Scenario_Baru.
    - Tes di `QAvolution/src/i18n/__tests__/dashboard.labels.test.ts`: kamus en dan id memuat label baru, dan label lama ("Create new scenario", "Buat Scenario Baru") tidak lagi muncul pada kunci tersebut.
    - _Requirements: 19.1_
    - _Design: Revisi R2_

  - [x] 12.2 Tombol Generate membuat project Draft beserta test case
    - `QAvolution/src/screens/DashboardScreen.tsx`: tombol Generate langsung memanggil `onStartImport`. Hapus pemeriksaan project Draft dan Notice `dash.noDraft`, serta kunci `dash.noDraft` di `dashboard.ts`.
    - `QAvolution/src/utils/scenarioImport.ts`: tambah fungsi murni `validateImportForm(input)`. Judul kosong setelah trim menghasilkan "Judul project wajib diisi". Produk kosong menghasilkan "Produk wajib dipilih". Produk harus BRImo atau Qita.
    - `QAvolution/src/store/scenarioImport.ts`: ganti `importScenarioRows` (task 3.1) dengan `createImportedProject(state, input, drafts, seed)` sesuai design. Mode `manual`, tanpa `frdText` dan `trdText`, order 1..n, satu perubahan state.
    - `QAvolution/src/store/StoreProvider.tsx`: ganti `importScenarioCsv` (task 3.4) dengan `createProjectFromImport(input, drafts)` yang memanggil `commit` sekali.
    - `QAvolution/src/screens/scenario/ScenarioImportScreen.tsx`: form judul, produk, dan link folder Confluence di atas dua sumber impor. Mode tidak ditampilkan. Hasil_Impor ditampilkan dulu. Tombol "Lanjut ke review" menyimpan project dan test case bersamaan, lalu membuka review (`onImported`).
    - Impor gagal (berkas tidak terbaca, header, XLSX, error link, atau tidak ada baris yang diimpor) tidak memanggil aksi store.
    - `QAvolution/src/store/__tests__/scenarioImport.test.ts` diperbarui: P6 versi R1, `drafts` kosong tidak membuat project, mode `manual` tanpa FRD dan TRD. Tes `validateImportForm` di `QAvolution/src/utils/__tests__/scenarioImport.form.test.ts`: judul kosong, produk kosong, produk di luar BRImo atau Qita.
    - _Depends on: 12.1_
    - _Requirements: 1.1, 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 2.8, 2.9, 10.1, 19.2, 19.3_
    - _Design: Revisi R1, D1, D2, 5. Store action, 6. Layar impor dan Tombol_Generate, Property 6_

  - [x] 12.3 State awal kosong dan pembersihan data dummy
    - `QAvolution/src/store/seed.ts`: instalasi baru memakai state kosong. `createSeedData` tetap diekspor untuk tes dan tidak dipanggil pada instalasi baru.
    - `QAvolution/src/store/seedCleanup.ts`: fungsi murni `removeSeedRecords(state)` yang menghapus record yang ID dan kontennya sama dengan data di `seed.ts`. Record yang sudah diubah user tidak dihapus.
    - `QAvolution/src/store/StoreProvider.tsx`: saat App_State dimuat, jalankan `removeSeedRecords`. Simpan hasilnya bila ada perubahan. `STATE_VERSION` tetap 2 dan tidak ada migrasi.
    - `QAvolution/src/store/__tests__/seedCleanup.test.ts`: state awal kosong, `createSeedData` tetap mengembalikan seed, pembersihan hanya menghapus record seed yang cocok, record user dan record seed yang diubah tetap, dan hasil sama bila dijalankan dua kali.
    - _Requirements: 19.4, 19.5, 19.6, 19.7_
    - _Design: Revisi R3, R4, Testing Strategy_

- [ ] 13. Instalasi APK ke perangkat (manual)
  - Pasang APK QAvolution ke perangkat lewat adb. Task ini hanya instalasi, pengujian fitur ada di task 11.

  - [ ] 13.1 (manual) Pasang APK EAS terbaru ke perangkat GMFQAY695D4DOJFU lewat task VS Code
    - Langkah:
      1. Pastikan USB debugging aktif di perangkat GMFQAY695D4DOJFU dan sudah login EAS.
      2. Pastikan build EAS terbaru memuat perubahan task 12 (Generate membuat project, label tombol "Create Project Manual" dan "Generate", state awal kosong). Bila belum, minta build EAS di task terpisah. Jangan build ulang di task ini.
      3. Di VS Code, pilih Terminal > Run Task, lalu jalankan "QAvolution: Install APK EAS terbaru ke HP". Task ini menjalankan `scripts/eas-install-latest.ps1`, yaitu `adb devices` lalu `eas-cli build:run --platform android --latest` untuk mengunduh dan memasang build EAS terbaru. Tidak ada build baru.
      4. Bila muncul `INSTALL_FAILED_USER_RESTRICTED`, aktifkan "Install via USB" di Opsi Pengembang dan "Install apps via USB" di pengaturan keamanan HyperOS/MIUI, lalu ulangi langkah 3.
    - Verifikasi: aplikasi QAvolution terpasang dan terbuka, serta tombol "Create Project Manual" dan "Generate" tampil di dashboard.
    - Catatan: task ini hanya pemasangan APK. Pengujian fitur tetap di 11.1 sampai 11.4.
    - _Depends on: 12_
    - _Requirements: 3.2_
    - _Design: Testing Strategy (verifikasi manual)_

- [x] 14. Perbaikan hasil uji pengguna
  - Header dan link Sheets diterima walau ada perbedaan kecil, kartu "File siap" tampil setelah file dibaca, snackbar untuk perubahan test case, dan indikator loading dengan pencegah ketukan ganda.
  - _Requirements: 2.5, 3.1, 3.3, 4.3, 4.5, 5.1, 5.2, 5.5, 5.6, 13.1, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6, 20.7, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7_
  - _Design: Revisi Desain Hasil Uji Pengguna (R5 sampai R8, D14 sampai D17)_

  - [x] 14.1 Perbaiki pencocokan header dan link Sheets di QAvolution/src/utils/scenarioImport.ts dan QAvolution/src/utils/spreadsheetLink.ts
    - Tambah `normalizeHeaderName`: hapus BOM U+FEFF, ubah U+00A0 dan spasi Unicode menjadi spasi, trim, gabungkan spasi berulang, huruf kecil, dan buang tanda kutip, titik, dan titik dua di awal dan akhir. `checkTemplateHeader` memakai fungsi ini. Daftar kolom hilang memakai nama template asli.
    - `parseSpreadsheetLink` mengambil gid dari fragment `#gid=` lalu dari query `gid`, harus digit. `buildExportUrl` hanya menulis satu `gid`.
    - Tes di QAvolution/src/utils/__tests__/scenarioImport.header.test.ts: header dengan spasi di awal dan akhir, spasi ganda di tengah, BOM di sel pertama, U+00A0, huruf kecil seperti "test scenario id", "Function:" dengan titik dua, dan header yang kurang satu kolom tetap ditolak dengan nama kolom yang hilang.
    - Tes tambahan di QAvolution/src/utils/__tests__/spreadsheetLink.test.ts: `edit?gid=123#gid=123` menghasilkan satu gid `123` dan URL ekspor memuat satu `gid=`. Gid non-digit ditolak tanpa permintaan jaringan.
    - Bila perlu, user menempelkan baris header asli dari sheet sebagai contoh uji tambahan.
    - _Requirements: 4.3, 4.5, 5.2, 5.5, 5.6, 21.1, 21.2, 21.3, 21.4, 21.5, 21.6, 21.7_
    - _Design: R5, R6, D14, 2. Format, header, dan pemetaan, 3. Impor link Google Sheets_

  - [x] 14.2 Tampilkan kartu "File siap" di QAvolution/src/screens/scenario/ScenarioImportScreen.tsx
    - Buat QAvolution/src/utils/fileReadyModel.ts dengan fungsi murni `fileReadySummary(source, summary)` yang menghasilkan nama sumber dan jumlah baris data. Buat QAvolution/src/components/FileReadyCard.tsx yang memakai model itu.
    - `ScenarioImportScreen` menyimpan `ready` hanya setelah baca dan impor berhasil. Kartu tampil di atas tombol "Lanjut ke review". Pembatalan, pembacaan gagal, atau impor ditolak tidak mengisi `ready`.
    - Tes di QAvolution/src/utils/__tests__/fileReady.test.ts: nama berkas, label "Google Sheets" untuk link, dan jumlah baris data.
    - _Depends on: 14.1_
    - _Requirements: 20.1, 20.2, 2.5, 3.3_
    - _Design: R7, 6. Layar impor dan Tombol_Generate_

  - [x] 14.3 Tambah komponen snackbar global dan panggil dari aksi test case
    - Buat QAvolution/src/components/SnackbarProvider.tsx dengan hook `useSnackbar()` dan fungsi `show(message)`. Hanya satu pesan aktif, pesan baru menggantikan yang lama, pesan hilang otomatis dan dapat ditutup. Pasang provider di QAvolution/src/navigation/MainTabNavigator.tsx di dalam `StoreProvider`.
    - Teks pesan dibuat di QAvolution/src/utils/snackbarMessages.ts: "Test case ditambahkan", "Test case diperbarui", "Test case dihapus", "Project disimpan", "Evidence ditambahkan", dan "Evidence dihapus".
    - Panggil `show` dari aksi tambah, edit, dan hapus test case di QAvolution/src/screens/scenario/ScenarioEditorScreen.tsx. Panggil juga untuk aksi project dan evidence di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx dan layar lain yang memuat aksi tersebut.
    - Tes di QAvolution/src/utils/__tests__/snackbarMessages.test.ts memeriksa setiap teks pesan.
    - _Requirements: 20.3, 20.4, 20.5_
    - _Design: R8, D15, D17_

  - [x] 14.4 Tambah indikator loading dan cegah ketukan ganda pada fetch Sheets, pilih dan baca CSV, impor, simpan project, dan upload Confluence
    - Buat QAvolution/src/utils/singleFlight.ts dengan fungsi murni `runOnce(ref, fn)`. Bila `ref.current` sudah bernilai true, fungsi tidak dipanggil. Ref dilepas setelah `fn` selesai, baik sukses maupun gagal.
    - Pada QAvolution/src/screens/scenario/ScenarioImportScreen.tsx, tombol sumber impor dan "Lanjut ke review" memakai `busy` untuk `ActivityIndicator`, `disabled`, dan `runOnce`. Pada QAvolution/src/screens/scenario/ScenarioRunScreen.tsx, Tombol_Selesai_Upload memakai pola yang sama. `submittingRef` pada task 7.1 memakai `runOnce` ini.
    - Tes di QAvolution/src/utils/__tests__/singleFlight.test.ts: ketukan kedua saat `fn` pertama belum selesai tidak memanggil `fn` lagi, dan ref dilepas setelah sukses maupun error.
    - _Requirements: 20.6, 20.7, 3.1, 5.1, 13.1_
    - _Design: R8, D16_

- [x] 15. Perbaikan upload lampiran Confluence
  - Unggah lampiran evidence (Android/iOS) gagal setelah halaman SC dibuat. Status run "Partly sent", pesan "1 lampiran gagal diunggah: Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN", dan Kirim ulang juga gagal.
  - _Requirements: 14.9, 14.11, 14.12, 15.5_
  - _Design: 8. Selesai & Upload, 9. Body Screen Capture per device, 11. Diagnosis dan klasifikasi kegagalan unggah lampiran_

  - [x] 15.1 Diagnosis, perbaiki, dan tes unggah lampiran Confluence di QAvolution/src/services/confluencePublish.ts dan layanan upload lampiran
    - (a) Diagnosis: telusuri `uploadItems`, `deps.client.uploadAttachment`, dan `retryPublish`. Periksa dugaan penyebab: bentuk FormData/multipart di React Native, URI lokal yang tidak terbaca setelah dipindah ke penyimpanan app, timeout untuk file besar (foto dan video), header Content-Type atau X-Atlassian-Token, dan endpoint attachments untuk halaman yang baru dibuat. Catat penyebab yang terbukti dalam laporan task.
    - (b) Perbaiki penyebab yang terbukti. Jangan mengubah Phase_1_Files, `STATE_VERSION`, atau skema App_State.
    - (c) Klasifikasikan kegagalan unggah menjadi `network`, `timeout`, `permission` (401/403), `file_missing`, dan `server_response`, sesuai `describeAttachmentFailure` di design bagian 11. Pesan "Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN" hanya untuk `network`. Pesan lampiran menyebut nama file dan kode kegagalan.
    - (d) Tes dengan fake fetch di QAvolution/src/services/__tests__/confluenceAttachmentUpload.test.ts: satu tes per kelas kegagalan (network, timeout, permission, file_missing, server_response) dan satu tes unggah sukses (semua lampiran tercatat, status `sent`). Tes juga memastikan Kirim ulang (`retryPublish`) hanya mengunggah lampiran yang gagal dan tidak membuat halaman baru.
    - Jalankan `npm run typecheck` dan `npx jest --watchAll=false` di `QAvolution`.
    - _Depends on: 7.2, 8.2_
    - _Requirements: 14.3, 14.9, 14.11, 14.12, 15.5_
    - _Design: 8. Selesai & Upload, 9. Body Screen Capture per device, 11. Diagnosis dan klasifikasi kegagalan unggah lampiran_

## Notes

- Task 12 mengubah perilaku Tombol_Generate dan aksi impor. Task 3.1, 3.4, 3.5, dan bagian Generate pada 4.6 tetap tertulis seperti semula. Saat task 12 dikerjakan, aksi tersebut diganti sesuai task 12, tidak dibuat sebagai jalur kedua.
- Task tanpa tanda "(manual)" dikerjakan agent. Task "(manual)" dikerjakan manusia di perangkat.
- Task yang menyentuh file yang sama berada di gelombang berbeda. Dependensi eksplisit ditulis di baris `_Depends on:_`.
- Label device (task 9) memakai nama konstanta `DEVICE_LABELS`, sehingga layar run dan tes bisa memakai nama itu sebelum nilainya diubah. Hasil final diuji pada checkpoint akhir.
- Fase ini tidak menambah `STATE_VERSION`, migrasi, atau paket selain `expo-document-picker`.

- [x] 16. Diagnosis lampiran Confluence yang gagal
  - Unggah foto .jpg (~600 KB, Android) gagal di Selesai & Upload dan Resend. Halaman dibuat dengan status "Partly sent", lampiran tampil "Unknown Attachment", logcat kosong, dan kartu hasil tidak menyebut penyebab.
  - _Requirements: 14.11, 14.12_
  - _Design: 11. Diagnosis dan klasifikasi kegagalan unggah lampiran_

  - [x] 16.1 Log terstruktur, cek ukuran file, dan detail kegagalan di kartu hasil
    - (a) Setiap kegagalan unggah lampiran dicatat dengan `console.warn` berawalan `[confluence-attach]`, berisi nama berkas, ukuran file dalam byte, tipe konten, kelas kegagalan, dan kode status HTTP bila ada.
    - (b) Sebelum unggah, cek ukuran file. Jika 0 byte, item itu tidak diunggah dan dicatat sebagai `file_missing` dengan pesan "File evidence kosong: <nama>".
    - (c) Kartu hasil di ScenarioRunScreen menampilkan nama berkas dan kelas kegagalan untuk setiap lampiran yang gagal. Teks lewat i18n id dan en.
    - (d) Tes dengan fake fetch dan fake ukuran file: file 0 byte, file normal, dan kegagalan server.
    - _Depends on: 15.1_
    - _Requirements: 14.11, 14.12_
    - _Design: 11. Diagnosis dan klasifikasi kegagalan unggah lampiran_

- [x] 17. Perbaikan unggah lampiran gagal di sisi perangkat
  - Log 16.1: `file=TC01_Android_1.jpeg sizeBytes=159213 contentType=image/jpeg kind=network`, tanpa status HTTP. Tidak ada request POST attachment di Expo Network, jadi request gagal sebelum terkirim. Exception asli dibuang di `catch` pada `QAvolution/src/services/confluence.ts` (fungsi `send`).
  - _Requirements: 14.9, 14.11, 14.12_
  - _Design: 11. Diagnosis dan klasifikasi kegagalan unggah lampiran_

  - [x] 17.1 Catat error asli dan unggah lampiran lewat FileSystem.uploadAsync
    - (a) Di `catch` pada `send` (confluence.ts), catat `name` dan `message` exception dengan `console.warn` berawalan `[confluence-attach]`. Jangan catat token, header auth, atau URI lengkap.
    - (b) Ganti unggah lampiran dari `fetch` + FormData ke `FileSystem.uploadAsync` (multipart, fieldName `file`, mimeType dari contentType, header auth dan `X-Atlassian-Token: no-check`) lewat port yang bisa dipalsukan di tes. Pertahankan timeout, deteksi redirect atau HTML, dan klasifikasi kegagalan dari task 15.1 dan 16.1.
    - (c) Tes dengan port unggah palsu: sukses, kegagalan jaringan (pesan asli tercatat), 401/403, 413/415, respons HTML, dan timeout. Tes lama tidak dilemahkan.
    - _Depends on: 16.1_
    - _Requirements: 14.9, 14.11, 14.12_
    - _Design: 11. Diagnosis dan klasifikasi kegagalan unggah lampiran_

- [x] 18. Isi expand Confluence hanya berisi evidence
  - Di halaman SC, bagian expand "Screen Capture (<device>)" saat ini memuat baris keterangan "Perangkat: ..." di atas gambar. User ingin hanya evidence (gambar atau lampiran video) tanpa keterangan perangkat.
  - _Requirements: 14.5, 14.6_
  - _Design: 9. Body Screen Capture per device_

  - [x] 18.1 Hapus keterangan perangkat dari isi expand di QAvolution/src/utils/confluenceBody.ts
    - (a) Hentikan pemasangan caption (`captionFor` dan `item.caption`) pada `buildAttachmentPlan` dan `evidenceParagraph`. Isi expand hanya berisi gambar (`ac:image`) atau tautan lampiran (`ac:link`). Hapus kode caption yang tidak terpakai dan tipe `caption` bila tidak ada pemakai lain.
    - (b) Jangan mengubah `CONFLUENCE_IMAGE_HEIGHT` (225) atau atribut `ac:height`. Data `deviceInfo` pada evidence tetap disimpan di state, hanya tidak ditulis ke halaman.
    - (c) Perbarui tes yang mengharapkan caption (cari `caption`, `Perangkat:` di QAvolution/src/utils/__tests__ dan QAvolution/src/services/__tests__) agar mengharapkan tidak ada caption, tanpa melemahkan asersi lain. Tambahkan tes bahwa isi expand tidak memuat `<em>` dan tidak memuat "Perangkat".
    - _Depends on: 17.1_
    - _Requirements: 14.5, 14.6_
    - _Design: 9. Body Screen Capture per device_

- [x] 19. Lebar gambar evidence di Confluence 225 px
  - Gambar evidence di halaman SC kini diatur lewat tinggi (`ac:height="225"`). Screenshot HP berbentuk potret sehingga lebarnya hanya sekitar 101 px. User ingin lebar tampil 225 px; tinggi mengikuti rasio. Tampilan di aplikasi tidak berubah.
  - _Requirements: 14.5, 14.6_
  - _Design: 9. Body Screen Capture per device_

  - [x] 19.1 Ganti pengaturan ukuran gambar dari tinggi ke lebar 225 px di QAvolution/src/utils/confluenceBody.ts
    - (a) Ganti konstanta `CONFLUENCE_IMAGE_HEIGHT` menjadi `CONFLUENCE_IMAGE_WIDTH = 225` dan pakai atribut `ac:width="225"` pada `ac:image` di `evidenceParagraph`. Jangan menulis `ac:height`. Berkas asli tidak diubah.
    - (b) Perbarui semua pemakai konstanta lama dan tes yang mengharapkan `ac:height="225"` (cari `ac:height` dan `CONFLUENCE_IMAGE_HEIGHT` di QAvolution/src) agar mengharapkan `ac:width="225"`, tanpa melemahkan asersi lain. Tambahkan tes bahwa `ac:image` memuat `ac:width="225"` dan tidak memuat `ac:height`.
    - _Depends on: 18.1_
    - _Requirements: 14.5, 14.6_
    - _Design: 9. Body Screen Capture per device_

- [x] 20. Impor CSV dan link Sheets yang masih gagal
  - Setelah perbaikan 14.1, user masih tidak bisa generate dari file CSV maupun link Google Sheets. Sebelumnya semua enam kolom wajib dilaporkan hilang. Penyebab yang mungkin: pemisah kolom bukan koma (Excel regional Indonesia memakai titik koma, atau tab), atau baris header tidak berada di baris pertama (ada judul atau baris kosong di atas). `importCsvText` hanya memeriksa `rows[0]`.
  - _Requirements: 4.2, 4.3, 5.5, 21.1, 21.2, 21.3_
  - _Design: 2. Format, header, dan pemetaan, 3. Impor dari link Google Sheets_

  - [x] 20.1 Deteksi pemisah kolom, cari baris header, dan tampilkan hasil bacaan di pesan error
    - (a) Deteksi pemisah (koma, titik koma, tab) dari baris-baris awal teks, dengan memperhatikan tanda kutip, lalu parse memakai pemisah itu. Pemisah koma tetap default bila seri.
    - (b) Cari baris header pada beberapa baris pertama (misalnya 10 baris): baris pertama yang memuat semua Header_Wajib setelah normalisasi. Baris di atasnya dibuang, baris di bawahnya menjadi data. Bila tidak ada, lapor header tidak cocok.
    - (c) Pesan error header menyertakan apa yang terbaca: pemisah yang terdeteksi, jumlah kolom pada baris pertama, dan hingga 8 nama kolom pertama (dipotong 40 karakter, tanpa isi data baris). Tampilkan di layar impor di bawah pesan "Missing required columns" dengan i18n id dan en.
    - (d) Tes: CSV berpemisah titik koma, CSV berpemisah tab, header di baris ke-3 setelah judul dan baris kosong, kutipan dengan pemisah di dalam sel, header BOM, header yang memang salah (pesan memuat hasil bacaan). Tes lama tidak dilemahkan.
    - _Depends on: 14.1_
    - _Requirements: 4.2, 4.3, 5.5, 21.1, 21.2, 21.3_
    - _Design: 2. Format, header, dan pemetaan_

- [x] 21. Perluas pencarian baris header impor
  - Sheet user (tab UAT) memuat judul "TEST CASE SCENARIO" di baris 1, dua tabel ringkasan status di baris 4 sampai 12, lalu baris nama kolom (Test Scenario ID, Test Scenario Desc, Expected Result, Test Steps, Test Data, Jenis Scenario) di baris 14. Pencarian header 20.1 hanya memeriksa 10 baris pertama sehingga header tidak ditemukan dan layar impor menampilkan baris judul sebagai hasil bacaan.
  - _Requirements: 4.2, 4.3, 5.5, 21.1, 21.2, 21.3_
  - _Design: 2. Format, header, dan pemetaan_

  - [x] 21.1 Perluas jendela pencarian header menjadi 50 baris dan perbaiki hasil bacaan di pesan error
    - (a) Di `importCsvText` (QAvolution/src/utils/scenarioImport.ts) cari baris header pada 50 baris pertama, bukan 10. Baris di atas header dibuang, baris di bawahnya menjadi data.
    - (b) Bila tidak ada baris yang memuat semua Header_Wajib, pilih baris dengan jumlah Header_Wajib yang cocok terbanyak. Bila tidak ada kecocokan sama sekali, tampilkan baris pertama yang memiliki sedikitnya tiga sel berisi teks, bukan baris pertama (judul). Hasil bacaan (`found`) tetap tanpa isi data baris.
    - (c) Tes: header di baris 14 setelah judul dan dua tabel ringkasan (dengan baris kosong dan sel gabungan kosong), header di baris 50 terbaca, header di baris 51 tidak terbaca, hasil bacaan memilih baris dengan kecocokan terbanyak, dan tanpa kecocokan menampilkan baris pertama dengan sedikitnya tiga sel berisi teks. Tes lama tidak dilemahkan.
    - _Depends on: 20.1_
    - _Requirements: 4.2, 4.3, 5.5, 21.1, 21.2, 21.3_
    - _Design: 2. Format, header, dan pemetaan_

- [x] 22. Peningkatan tampilan daftar TC, form edit, dan snackbar
  - Permintaan user: (1) hasil generate scenario menampilkan daftar TC sebagai dropdown yang tertutup dengan judul "TC 01 - [Judul Scenario]" dan ikon panah ke bawah; (2) saat Edit Test Case ditekan, form edit tampil tepat di bawah TC yang bersangkutan di dalam dropdown, bukan di kartu terpisah di paling bawah layar; (3) snackbar tampil di paling atas layar, bukan di bawah.
  - _Requirements: 2.1, 10.1, 20.2_
  - _Design: 7. Layar run, R6_

  - [x] 22.1 Tampilkan daftar TC di editor dan review sebagai dropdown tertutup
    - (a) Di `QAvolution/src/screens/scenario/ScenarioEditorScreen.tsx` dan `QAvolution/src/screens/scenario/ScenarioReviewScreen.tsx`, tampilkan setiap test case sebagai dropdown yang tertutup secara bawaan. Header hanya memuat "TC 01 - <judul scenario>" (nomor dua digit sesuai `order`, judul dari `name`) dan ikon panah bawah yang berputar saat terbuka. Detail (function, test data, steps, expected result, jenis, tombol Edit dan Hapus) hanya tampil saat dropdown terbuka. Beberapa dropdown boleh terbuka bersamaan.
    - (b) Gunakan atau perluas komponen dropdown yang sudah ada (`ProjectTestCaseDropdown.tsx`, `TcDropdown.tsx`, atau `RunTestCaseDropdown.tsx`) bila cocok, tanpa merusak pemakainya yang lain. Teks lewat i18n id dan en bila ada teks baru.
    - (c) Tes untuk fungsi murni yang membentuk judul header (nomor dua digit, judul dipotong bila terlalu panjang) di QAvolution/src/utils/__tests__/ dan pastikan tes lama tetap lulus.
    - _Depends on: 21.1_
    - _Requirements: 2.1, 10.1_
    - _Design: 7. Layar run_

  - [x] 22.2 Pindahkan form edit ke dalam dropdown TC yang diedit
    - (a) Saat Edit ditekan pada sebuah TC, dropdown TC itu terbuka dan form edit (field yang sama dengan form sekarang, tombol Batal dan Simpan Perubahan) tampil di bawah detail TC itu di dalam dropdown yang sama. Form tambah TC baru tetap berada di bawah daftar. Hanya satu form edit terbuka dalam satu waktu.
    - (b) Setelah Simpan atau Batal, form edit menutup dan dropdown tetap terbuka pada TC itu. Snackbar dan validasi tetap seperti sekarang. Layar menggulir ke TC yang diedit bila perlu.
    - (c) Jangan mengubah logika store (`updateScenarioTestCase`) atau validasi. Tes untuk logika murni bila ada yang berubah, dan pastikan tes lama tetap lulus.
    - _Depends on: 22.1_
    - _Requirements: 2.1, 10.1_
    - _Design: 7. Layar run_

  - [x] 22.3 Pindahkan snackbar ke paling atas layar
    - (a) Di `QAvolution/src/components/SnackbarProvider.tsx`, posisikan snackbar di atas layar (di bawah area status bar dan tidak menutup header penting bila memungkinkan), dengan margin atas `insets.top` ditambah jarak kecil. Animasi masuk dari atas. Tetap hilang otomatis dan bisa ditutup.
    - (b) Jangan mengubah pesan atau API `useSnackbar`. Pastikan snackbar tidak menghalangi sentuhan di area kosong (`pointerEvents="box-none"`).
    - (c) Tes ringan bila ada fungsi murni yang bisa dipisah (misalnya perhitungan offset), dan pastikan tes i18n snackbar tetap lulus.
    - _Requirements: 20.2_
    - _Design: R6_
## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "2.1", "4.1", "4.4", "6.1", "6.3", "8.1", "9.1"] },
    { "id": 1, "tasks": ["1.3", "1.4", "2.2", "3.2", "3.3", "4.2", "4.3", "4.5", "6.2", "8.2", "8.4", "9.2", "9.3"] },
    { "id": 2, "tasks": ["2.3", "8.3"] },
    { "id": 3, "tasks": ["2.4"] },
    { "id": 4, "tasks": ["2.5", "2.6", "3.1"] },
    { "id": 5, "tasks": ["3.4", "3.5"] },
    { "id": 6, "tasks": ["4.6", "5"] },
    { "id": 7, "tasks": ["6.4"] },
    { "id": 8, "tasks": ["6.5", "6.6"] },
    { "id": 9, "tasks": ["7.1"] },
    { "id": 10, "tasks": ["7.2"] },
    { "id": 11, "tasks": ["10"] },
    { "id": 12, "tasks": ["12.1", "12.3"] },
    { "id": 13, "tasks": ["12.2"] },
    { "id": 14, "tasks": ["13.1"] },
    { "id": 15, "tasks": ["15.1"] },
    { "id": 16, "tasks": ["14.1", "14.3", "14.4"] },
    { "id": 17, "tasks": ["14.2"] },
    { "id": 18, "tasks": ["11.1", "11.2", "11.3", "11.4"] },
    { "id": 19, "tasks": ["16.1"] },
    { "id": 20, "tasks": ["17.1"] },
    { "id": 21, "tasks": ["18.1"] },
    { "id": 22, "tasks": ["19.1"] },
    { "id": 23, "tasks": ["20.1"] },
    { "id": 24, "tasks": ["21.1"] },
    { "id": 25, "tasks": ["22.1", "22.3"] },
    { "id": 26, "tasks": ["22.2"] }
  ]
}
```
