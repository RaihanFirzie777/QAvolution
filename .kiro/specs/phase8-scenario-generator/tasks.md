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

- [ ] 2. Pemetaan header, baris, dan dedup di QAvolution/src/utils/scenarioImport.ts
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

  - [~] 2.6 Tes unit mapper di QAvolution/src/utils/__tests__/scenarioImport.test.ts
    - Contoh: XLSX lewat ekstensi dan MIME, MIME Excel pada berkas `.csv` tetap diterima, header hilang (daftar kolom), Jenis tidak dikenal, Test Steps "1. Buka\n2. Login\n\n" menjadi dua langkah, Test Scenario ID kosong, Expected Result multi-baris dengan "- ".
    - _Depends on: 2.4_
    - _Requirements: 4.2, 4.5, 7.3, 7.4, 8.2, 8.3_
    - _Design: Testing Strategy_

- [ ] 3. Store action importScenarioRows di QAvolution/src/store/scenarioImport.ts
  - Menambah draft ke Scenario_Project Draft yang sudah ada, dengan order lanjut dan ID baru.
  - _Requirements: 2.1, 2.2, 2.6, 2.7, 8.6, 8.7, 17.1, 17.2, 17.3_
  - _Design: 5. Store action, Property 6, Property 10_

  - [~] 3.1 Tulis QAvolution/src/store/scenarioImport.ts: fungsi importScenarioRows(state, projectId, drafts, seed)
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

  - [~] 3.4 Tambah aksi importScenarioCsv di QAvolution/src/store/StoreProvider.tsx
    - Memanggil `importScenarioRows` dengan `takeSeed()`, menambah `counterRef` sebesar jumlah draft, lalu `commit`.
    - _Depends on: 3.1, 3.2_
    - _Requirements: 2.1, 2.6, 2.7_
    - _Design: 5. Store action_

  - [~] 3.5 Tes store di QAvolution/src/store/__tests__/scenarioImport.test.ts
    - Property 6: n test case lama tidak berubah, order baru n+1..n+m mengikuti urutan draft, ID unik, mode dan frdText tidak berubah.
    - Contoh: project non-Draft ditolak, project tidak ditemukan, sourceId yang sudah ada dibuang.
    - Property 10: serialize lalu deserialize dari App_State dengan sourceId dan scenarioType menghasilkan state yang sama.
    - _Depends on: 3.1, 3.3_
    - _Requirements: 2.6, 2.7, 8.6, 17.3, 17.4, 17.8_
    - _Design: Property 6, Property 10_

- [ ] 4. Fetch link Google Sheets dan pemilih berkas CSV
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

  - [~] 4.5 (manual) Uji pemilih berkas CSV di Expo Go dan APK pada perangkat
    - Pilih CSV (berhasil), pilih XLSX (pesan ditolak), dan batalkan pemilihan (kembali tanpa perubahan).
    - _Depends on: 4.4_
    - _Requirements: 3.1, 3.2, 3.3, 4.2_
    - _Design: 4. Pemilih berkas CSV_

  - [~] 4.6 Tulis QAvolution/src/screens/scenario/ScenarioImportScreen.tsx, dan sambungkan Tombol_Generate di QAvolution/src/screens/DashboardScreen.tsx, QAvolution/src/navigation/MainTabNavigator.tsx, dan QAvolution/src/screens/scenario/ScenarioFlow.tsx
    - Dashboard: tombol "Generate" memeriksa project Draft. Bila tidak ada, Notice "Belum ada project Draft. Buat project manual terlebih dahulu.".
    - Layar impor: pilih project Draft, dua sumber, Hasil_Impor, dan tombol "Lanjut ke review" (membuka `step: 'review'`).
    - ScenarioFlow: `ScenarioStep` menambah `'import'`, dirender sebelum pemeriksaan projectId.
    - _Depends on: 3.4, 4.3, 4.4, 2.4_
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 2.5, 5.11, 7.4, 10.1_
    - _Design: 6. Layar impor dan Tombol_Generate, D1, D2_

- [~] 5. Checkpoint: parser, pemetaan, store, dan fetch lulus
  - Jalankan `npm run typecheck` dan `npx jest --watchAll=false` di `QAvolution`. Semua tes dari task 1 sampai 4 lulus. Task 4.5 (manual) tidak termasuk.
  - _Depends on: 1.3, 1.4, 2.5, 2.6, 3.5, 4.2, 4.3_
  - _Requirements: 4.1, 5.1, 6.3, 7.2_
  - _Design: Testing Strategy_

- [ ] 6. Layar run dengan dropdown TC, status, evidence device, dan folder link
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

  - [~] 6.4 Tulis QAvolution/src/screens/scenario/ScenarioRunScreen.tsx: daftar dropdown, status, dan evidence per device
    - Beberapa dropdown boleh terbuka bersamaan, disimpan sebagai `Set`.
    - "Tambah evidence" membuka panel device (`DeviceChips` dengan `labels={DEVICE_LABELS}`, awal null). Kamera atau galeri tanpa device menampilkan "Pilih perangkat terlebih dahulu" dan picker tidak dibuka.
    - Memakai `pickMedia`, `expoPickerPort`, `importMedia`, `readDeviceInfo`, `removeEvidenceFile`, dan `retagEvidenceDevice` dengan `DEVICE_LABELS`.
    - _Depends on: 5, 6.1, 6.3_
    - _Requirements: 11.1, 11.4, 11.5, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12_
    - _Design: 7. Layar run, D3, D13_

  - [~] 6.5 Tambah field Link folder Confluence di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx
    - Nilai awal `folderUrlPrefill(state, project)`. Field dapat diedit sampai upload ditekan.
    - _Depends on: 6.4_
    - _Requirements: 13.3_
    - _Design: 7. Layar run_

  - [~] 6.6 Ubah QAvolution/src/screens/scenario/ScenarioFlow.tsx: step run memakai ScenarioRunScreen
    - Step `run` merender `ScenarioRunScreen`. Overlay Phase 6 tidak dipasang pada step ini. `fetchDisplayName` dipanggil saat masuk `run`, bukan `confirm`.
    - Tombol back diabaikan saat upload berjalan (`onBusyChange`).
    - _Depends on: 6.4, 4.6_
    - _Requirements: 16.1, 18.4_
    - _Design: 7. Layar run, D3, D4_

- [ ] 7. Tombol Selesai & Upload
  - Tombol di bawah layar run: validasi folder, simpan run, lalu publish tanpa layar konfirmasi.
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 14.1, 14.2, 14.3, 15.1, 15.2, 15.3, 15.4, 15.5_
  - _Design: 8. Selesai & Upload, D4_

  - [~] 7.1 Tambah Tombol_Selesai_Upload di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx
    - Tombol "Selesai & Upload" di bagian paling bawah. Urutan: `prepareUpload`, `buildRunResults`, `confirmRun` dengan `new Date()` dan tester, lalu `publishRun`. Tombol nonaktif saat berjalan, dengan `submittingRef` pencegah ketukan ganda.
    - Pesan error dari `prepareUpload` atau `confirmRun` tampil sebagai Notice. Tidak ada dialog atau layar konfirmasi.
    - _Depends on: 6.5, 6.2_
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.8, 13.9, 15.1, 15.2_
    - _Design: 8. Selesai & Upload_

  - [~] 7.2 Tampilkan hasil publish dan tombol tutup di QAvolution/src/screens/scenario/ScenarioRunScreen.tsx, dan hapus rute ke konfirmasi di QAvolution/src/screens/scenario/ScenarioFlow.tsx
    - Hasil `sent`, `partial`, `failed`, atau `not_sent` tampil dengan `ConfluenceBadge` dan pesan. "Tutup" memanggil `onClose`.
    - Step `confirm` dan `RunConfirmationScreen.tsx` tidak lagi dirender, tetapi filenya tidak dihapus (D4).
    - _Depends on: 7.1, 6.6_
    - _Requirements: 14.1, 15.3, 15.4, 15.5_
    - _Design: 8. Selesai & Upload, D4_

- [ ] 8. Body Screen Capture per device di QAvolution/src/utils/confluenceBody.ts dan QAvolution/src/services/confluencePublish.ts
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

  - [~] 8.3 Perbarui ekspektasi tes lama di QAvolution/src/utils/__tests__/confluenceBody.examples.test.ts, QAvolution/src/utils/__tests__/confluenceBody.p24.test.ts, QAvolution/src/services/__tests__/confluencePublish.test.ts, QAvolution/src/services/__tests__/confluencePublish.p25.test.ts, QAvolution/src/services/__tests__/confluencePublish.retry.test.ts, dan QAvolution/src/services/__tests__/confluenceSecrets.p26.test.ts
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

- [~] 10. Checkpoint akhir: seluruh tes dan typecheck lulus
  - Jalankan `npm run typecheck` dan `npx jest --watchAll=false` di `QAvolution`. Pastikan `src/__tests__/preservation.test.ts` lulus, dan empat Phase_1_Files tidak berubah.
  - _Depends on: 7.2, 8.3, 8.4, 9.2, 9.3_
  - _Requirements: 18.1, 18.2, 18.3_
  - _Design: Testing Strategy_

- [ ] 11. Verifikasi manual di perangkat
  - Semua task di bawah dikerjakan manusia di perangkat, Expo Go dan APK.
  - _Requirements: 3.1, 3.2, 5.1, 13.7, 14.1, 14.2, 14.5, 15.4_
  - _Design: Testing Strategy (verifikasi manual)_

  - [~] 11.1 (manual) Impor CSV dari perangkat sampai review dan Setuju & Lanjutkan
    - Pilih project Draft, pilih CSV, cek Hasil_Impor, lanjut ke review, lalu Setuju & Lanjutkan.
    - _Depends on: 10_
    - _Requirements: 2.1, 2.6, 3.1, 7.4, 10.3_
    - _Design: 6. Layar impor_

  - [~] 11.2 (manual) Impor dari link Google Sheets publik dan privat
    - Link publik dengan gid, link tanpa gid, dan link privat (pesan akses harus tampil). Sel multi-baris dan tanda kutip tampil benar.
    - _Depends on: 10_
    - _Requirements: 5.1, 5.5, 5.6, 5.7, 6.1_
    - _Design: 3. Impor dari link Google Sheets_

  - [~] 11.3 (manual) Selesai & Upload membuat halaman SC dengan Screen Capture per device yang dipakai
    - Folder valid: halaman "SC - <judul>" dibuat di bawah folder, baris Screen Capture hanya untuk device yang dipakai, lampiran tampil. Status Not run tampil "NOT RUN" di halaman.
    - _Depends on: 10_
    - _Requirements: 14.1, 14.2, 14.4, 14.5, 14.6, 14.10_
    - _Design: 8. Selesai & Upload, 9. Body Screen Capture per device_

  - [~] 11.4 (manual) Folder kosong memblokir upload, dan izin kamera atau galeri
    - Folder kosong menampilkan "Masukkan link folder Confluence terlebih dahulu." dan tidak ada halaman dibuat. Evidence tanpa device menampilkan "Pilih perangkat terlebih dahulu". Izin ditolak menampilkan pesan yang benar.
    - _Depends on: 10_
    - _Requirements: 12.4, 12.10, 13.5_
    - _Design: 7. Layar run, 8. Selesai & Upload_

## Notes

- Task tanpa tanda "(manual)" dikerjakan agent. Task "(manual)" dikerjakan manusia di perangkat.
- Task yang menyentuh file yang sama berada di gelombang berbeda. Dependensi eksplisit ditulis di baris `_Depends on:_`.
- Label device (task 9) memakai nama konstanta `DEVICE_LABELS`, sehingga layar run dan tes bisa memakai nama itu sebelum nilainya diubah. Hasil final diuji pada checkpoint akhir.
- Fase ini tidak menambah `STATE_VERSION`, migrasi, atau paket selain `expo-document-picker`.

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
    { "id": 12, "tasks": ["11.1", "11.2", "11.3", "11.4"] }
  ]
}
```
