# Implementation Plan: Phase 10 Part 3, Defect Tracker

## Overview

Mengisi tab Defect Tracker: buat tiket Jira (manual, CSV, link spreadsheet), grafik, dan tabel tiket berhalaman. Logika murni dikerjakan dan diuji lebih dulu, lalu klien Jira, store, dan UI. Semua kode di `QAvolution/src`. Tanpa paket baru. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest lulus.

## Tasks

- [x] 1. Logika murni defect
  - _Requirements: 3.1, 3.2, 4.2, 4.3, 4.4, 4.5, 4.7, 5.2, 7.3, 8.4, 8.5, 8.6, 9.2_
  - [x] 1.1 Buat `utils/defectDraft.ts`: tipe `Severity` dan `DefectDraft`, `nextDefectId`, `computeDuration`, `computeAging`, `buildSummary`, `validateDraft`, dengan tes murni dan properti fast-check.
    - _Requirements: 3.1, 3.2, 3.3_
  - [x] 1.2 Buat `utils/defectImport.ts`: `findHeaderRow`, `parseDefectDate` (M/D/YYYY dan YYYY-MM-DD), `mapDefectRows`, `markDuplicates`, memakai `parseCsv` yang ada. Tes termasuk sheet dengan baris catatan di atas header dan round-trip dari `writeCsv`.
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.7, 5.2_
  - [x] 1.3 Buat `utils/pagination.ts` (`PAGE_SIZES`, `pageCount`, `pageRange`, `visiblePages`) dan `utils/defectCharts.ts` (`countByStatus`, `countByPriority`, `countPerDay`), dengan tes properti: jumlah bagian sama dengan masukan, rentang tidak melewati total, halaman aktif selalu terlihat.
    - _Requirements: 7.1, 7.3, 8.4, 8.5, 8.6_
  - [x] 1.4 Buat `utils/defectIssueRow.ts`: tipe `IssueRow` dan `toIssueRow(raw)` yang tahan field null, dengan tes.
    - _Requirements: 8.1, 8.7, 9.2_
  - [x] 1.5 Buat `utils/jiraIssueLink.ts` (`parseJiraIssueKey`, `jiraProjectCode`) dan `utils/defectScope.ts` (`projectFilterOptions`, `buildScopeJql`), dengan tes properti: `parent in` hanya memuat SIT yang cocok kode, URL dengan tanda tanya, huruf kecil, dan spasi diterima, input tidak valid ditolak, tanpa SIT mengembalikan null.
    - _Requirements: 12.1, 13.1, 13.2, 13.3_

- [x] 2. Konfigurasi dan klien Jira
  - _Requirements: 2.1, 2.2, 2.3, 3.3, 3.4, 3.6, 3.7, 6.1, 6.2, 6.3, 8.3_
  - [x] 2.1 Buat `constants/defectJira.ts` (`listJql` opsional, `issueTypeName` "Defect Task", `priorityMap`, `extraFields`; tanpa `projectKey`) dengan placeholder kosong dan komentar cara mengisi, tanpa data rahasia.
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 2.2 Tambah `searchIssues` di `services/jiraClient.ts` (JQL ter-encode, paging `startAt` dan `maxResults`, field minimal, menambah `ORDER BY created DESC` bila belum ada), dengan tes `fetch` palsu.
    - _Depends on: 1.4_
    - _Requirements: 8.3, 9.3_
  - [x] 2.3 Tambah `createDefectIssue` (dengan `parent: { key }` dari SIT_Task, project dari `jiraProjectCode`), `addAttachment` (FormData, header `X-Atlassian-Token: no-check`), dan `createDefectIssues` berurutan dengan `onCreated` dan berhenti pada kegagalan pertama. Terjemahkan galat assignee, parent atau tipe bukan sub-task, dan field wajib. Tes: body, header, galat, PAT tidak bocor, baris ber-key tidak dikirim ulang.
    - _Depends on: 1.5, 2.1_
    - _Requirements: 3.3, 3.4, 3.6, 3.7, 6.1, 6.2, 6.3_

- [x] 3. Store dan i18n
  - _Requirements: 9.1, 9.2, 10.1, 10.2, 10.4_
  - [x] 3.1 Tambah `defects: DefectDraft[]` ke state store dengan normalisasi `[]` untuk state lama (STATE_VERSION tetap 2), `Project.sitTaskKey?` dan `sitTaskTitle?`, dan aksi `addDefect`, `updateDefect`, `applyJiraStatuses` (status dan Closed Date dari Jira), `setProjectSit`. Kosongkan `screenshotUri` setelah lampiran sukses. Tes store termasuk state lama.
    - _Depends on: 1.1_
    - _Requirements: 9.1, 9.2, 10.1, 10.2, 12.3, 12.4_
  - [x] 3.2 Tambah `i18n/locales/defect.ts` (id dan en) untuk semua teks halaman, form, impor, grafik, dan tabel, lalu daftarkan di provider i18n. Tes kunci id dan en identik.
    - _Requirements: 10.4_

- [x] 4. Komponen grafik dan tabel
  - _Requirements: 7.1, 7.2, 7.4, 7.5, 7.6, 8.1, 8.2, 8.4, 8.5, 8.7, 8.8, 8.9_
  - [x] 4.1 Buat `components/defect/DefectCharts.tsx` dengan `react-native-svg`: donat Status, batang Priority, garis per hari (14 hari), legenda dan angka, keadaan kosong, kerangka pemuatan, catatan "100 tiket terbaru". Muat lebar HP kecil tanpa gulir horizontal.
    - _Depends on: 1.3_
    - _Requirements: 7.1, 7.2, 7.4, 7.5, 7.6_
  - [x] 4.2 Buat `components/defect/DefectIssueTable.tsx`: kolom Jira Key, Judul (tautan ke `https://jira.bri.co.id/browse/<KEY>` lewat `Linking`), Created, Update, Assignee, Reporter, Priority, Status; segmen Page_Size 10/20/50/100; navigasi halaman (sebelumnya, nomor, berikutnya, "Menampilkan a–b dari N"); kembali ke halaman 1 saat Page_Size berubah; gulir horizontal terbatas pada tabel; galat dengan "Coba lagi"; keadaan kosong.
    - _Depends on: 1.3, 1.4_
    - _Requirements: 8.1, 8.2, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 13.5_
  - [x] 4.3 Buat `components/defect/ProjectFilter.tsx`: dropdown "Semua project" dan kode project Jira dari `projectFilterOptions`, kembali ke "Semua project" bila pilihan tidak lagi ada.
    - _Depends on: 1.5_
    - _Requirements: 13.1, 13.6_

- [x] 5. SIT, form, dan impor
  - _Requirements: 12.1, 12.2, 12.3, 12.5, 3.1, 3.3, 3.4, 3.5, 3.6, 4.1, 4.5, 4.6, 4.7, 4.8, 5.1, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4, 6.5, 11.1, 11.2, 11.3_
  - [x] 5.0 Buat `components/defect/SitTaskField.tsx` dan pasang di `screens/ProjectDetailScreen.tsx`: input link atau key, validasi lewat `getIssue`, simpan lewat `setProjectSit`, tampilkan key sebagai tautan dengan judul dan tombol "Ganti", pesan galat tanpa menyimpan, dengan tes.
    - _Depends on: 1.5, 3.1, 3.2_
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.6_
  - [x] 5.1 Buat `components/defect/DefectFormModal.tsx`: pemilih project (project tanpa SIT nonaktif dengan keterangan "Isi Link Jira Task SIT di Detail project"), Defect ID otomatis, Detected Date, Descriptions, PN, Severity, Screen Capture opsional (pemilih gambar yang ada), tombol "Buat tiket" nonaktif sampai valid, tautan key setelah sukses, data form tetap bila gagal, `useBackClosable`, konfirmasi keluar bila ada data.
    - _Depends on: 2.3, 3.1, 3.2, 5.0_
    - _Requirements: 12.5, 3.1, 3.3, 3.4, 3.5, 3.6, 11.1, 11.2, 11.3_
  - [x] 5.2 Buat `components/defect/DefectImportModal.tsx`: pilih project (tanpa SIT nonaktif), pilih CSV (`pickCsvText`) atau tempel link (`fetchSpreadsheetCsv`), pratinjau baris, isi PN per baris, hapus baris, tandai duplikat "sudah ada", progres "n dari total", ringkasan (dibuat, dilewati, gagal), kunci saat berjalan, coba lagi tanpa kirim ulang baris ber-key, lampiran dari URL Screen Capture dengan catatan bila gagal.
    - _Depends on: 1.2, 2.3, 3.1, 3.2, 5.0_
    - _Requirements: 4.9, 5.4, 12.5, 4.1, 4.5, 4.6, 4.7, 4.8, 5.1, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4, 6.5, 11.1, 11.2, 11.3_

- [x] 6. Rangkai halaman Defect Tracker
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.2, 3.5, 6.5, 7.1, 8.3, 8.10, 9.2, 9.3_
  - [x] 6.1 Ganti isi `screens/HistoryScreen.tsx`: AppBar dan back tetap, aksi (Buat manual, Impor CSV, Impor link), `ProjectFilter`, `DefectCharts`, `DefectIssueTable` (JQL dari `buildScopeJql` dan `listJql` opsional), `refreshKey` bersama, satu pencarian 100 tiket untuk grafik dan pembaruan status (`applyJiraStatuses`), pesan "Belum ada Link Jira Task SIT" tanpa memanggil Jira, pesan PAT belum tersimpan dengan aksi dinonaktifkan, token permintaan agar respons usang diabaikan, tombol segarkan.
    - _Depends on: 4.1, 4.2, 4.3, 5.1, 5.2_
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 1.1, 1.2, 1.4, 2.2, 3.5, 6.5, 7.1, 8.3, 8.10, 9.2, 9.3_
  - [x] 6.2 Hapus `components/DefectPlaceholder` dan kunci i18n serta tes yang hanya melayaninya bila tidak dipakai lagi, perbarui tes yang menyebut `HistoryScreen`.
    - _Depends on: 6.1_
    - _Requirements: 1.3_

- [x] 7. Verifikasi akhir
  - _Requirements: 10.1, 10.3_
  - [x] 7.1 Jalankan `tsc --noEmit` dan seluruh jest, pastikan `preservation.test.ts` lulus dan STATE_VERSION tetap 2. Laporkan berkas yang diubah.
    - _Depends on: 6.2_
    - _Requirements: 10.1, 10.3_

## Revisi: alur Defect_Group seperti Create Project

Task 8 sampai 13 menggantikan task 5.0, 5.1, 5.2, dan sebagian 6.1 (temuan user: judul defect, link Task SIT, sumber CSV atau spreadsheet atau manual, review satu per satu dengan PN per defect, tanpa field SIT di Detail project). Nomor requirement di task 1 sampai 7 merujuk ke versi requirements sebelum revisi. Perubahan dibuat bertahap agar `tsc` tetap bersih: kode baru ditambah lebih dulu, kode lama dihapus di task 12.2.

- [x] 8. Logika murni Defect_Group
  - _Requirements: 4.6, 4.7, 5.3, 5.4, 5.5, 5.7, 6.4, 6.7, 11.2, 11.3, 12.1, 12.3, 12.4, 13.1, 13.2, 13.3, 13.6_
  - [x] 8.1 Buat `utils/defectGroup.ts` (`DefectGroup`, `groupStatus`, `newGroup`, `addBlankDefect`, `updateDefectInGroup`, `removeDefectFromGroup`, `defectReadiness`, `isValidPn`, `canProceedToSend`, `pendingDefects`, `pnBreakdown`, `draftGroups`, `canDeleteGroup`) dan tambah field opsional `assigneeNote`, `screenshotUrl`, `attachmentNote` di `DefectDraft` tanpa menghapus field lama. Tes contoh dan tes properti fast-check untuk Property 1, Property 4, dan Property 5.
    - _Requirements: 5.3, 5.4, 5.5, 5.7, 6.4, 6.7, 12.1, 12.3, 12.4_
  - [x] 8.2 Buat `utils/defectWizard.ts` (`canContinueInfo`, `wizardBack`, `decideSitLookup` yang memindahkan logika `sitTaskDecision.decideSitSave`, `importToDefects`). Tes contoh dan tes properti untuk Property 2, Property 3, dan Property 7.
    - _Depends on: 8.1_
    - _Requirements: 3.3, 3.8, 4.6, 4.7, 11.2, 11.3_
  - [x] 8.3 Buat `utils/defectGroupScope.ts` (`groupFilterOptions`, `buildGroupScopeJql`, `resolveGroupFilter`) dan tambah varian `defectPageStatus` di `utils/defectTracker.ts` yang memakai "ada kelompok bertiket". Tes properti untuk Property 6.
    - _Depends on: 8.1_
    - _Requirements: 2.2, 13.1, 13.2, 13.3, 13.6_

- [x] 9. Store Defect_Group
  - _Requirements: 6.3, 6.5, 9.2, 10.1, 10.2_
  - [x] 9.1 Tambah `defectGroups?: DefectGroup[]` di `AppState` (opsional, pola `sprintRanges`), `defectGroupsOf`, normalisasi saat baca (entri rusak dibuang), dan aksi `saveDefectGroup`, `deleteDefectGroup`, `markDefectCreated`, `markDefectAttachment`, serta `applyJiraStatuses` lintas kelompok di `StoreProvider`. Jangan hapus aksi lama di task ini. Tes store: state lama tanpa `defectGroups`, round trip simpan dan baca, hapus ditolak bila ada key, STATE_VERSION tetap 2.
    - _Depends on: 8.1_
    - _Requirements: 6.3, 6.5, 9.2, 10.1, 10.2, 12.3_

- [x] 11. Komponen Defect_Wizard dan daftar draft
  - _Requirements: 1.1, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.3, 4.5, 5.1, 5.2, 5.4, 5.5, 5.6, 5.7, 5.8, 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.8, 11.1, 11.2, 11.3, 11.4, 12.1, 12.2, 12.3, 12.5, 13.1, 13.6_
  - [x] 11.1 Buat `components/defect/DefectInfoStep.tsx`: Judul defect, Link Jira Task SIT (validasi `getIssue` lewat `decideSitLookup`, tampil key dan judul), pilihan sumber Manual, File CSV (`pickCsvText` + `expoCsvPickerPort`), Link spreadsheet (`fetchSpreadsheetCsv`), pembacaan lewat `parseCsv` + `mapDefectRows` + `importToDefects`, jumlah baris dilewati, "Lanjut" yang membuat Defect_Group lewat callback. Tes sumber ringan.
    - _Depends on: 8.2, 9.1_
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.4, 4.5_
  - [x] 11.2 Buat `components/defect/DefectReviewStep.tsx`: "Defect n dari N", Sebelumnya dan Berikutnya, chip daftar ringkas dengan tanda siap, perlu dilengkapi, atau sudah dibuat, form satu defect (Defect ID, Detected Date dan Closed Date dengan `CalendarPicker`, Descriptions, Severity, PN dengan catatan `assigneeNote`, Screen Capture galeri atau URL), Aging dan Duration terhitung, Tambah defect, Hapus defect dengan konfirmasi, ubah judul dan SIT bila belum ada tiket, defect ber-key hanya-baca dengan tautan, simpan otomatis lewat `saveDefectGroup`, "Lanjut ke kirim" dengan jumlah yang perlu dilengkapi. Tes sumber ringan.
    - _Depends on: 8.1, 8.2, 9.1_
    - _Requirements: 4.3, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 12.5_
  - [x] 11.3 Buat `components/defect/DefectSendStep.tsx`: ringkasan (judul, SIT, jumlah, jumlah per PN), "Buat semua tiket" berurutan per defect lewat `createDefectIssues` dengan `parentKey = sitTaskKey`, unduh lampiran URL lewat `expoScreenshotDownloadPort`, progres "n dari total", berhenti di galat pertama dengan Defect ID dan penyebab, `markDefectCreated` di `onCreated`, `markDefectAttachment`, "Coba lagi" tanpa kirim ulang, ringkasan akhir dengan tautan key, nonaktif dengan pesan bila konfigurasi kosong. Tes sumber ringan.
    - _Depends on: 8.1, 9.1_
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8_
  - [x] 11.4 Buat `components/defect/DefectWizard.tsx`: layar penuh terdaftar di tumpukan overlay (`BackGuard` + `useBackClosable`), header langkah, `wizardBack`, `setOperationBusy('defect')` saat sibuk, konfirmasi keluar dari Info yang terisi, buka draft pada langkah Review lewat `groupId`, `onClose(changed)`. Tes sumber ringan.
    - _Depends on: 11.1, 11.2, 11.3_
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 12.2_
  - [x] 11.5 Buat `components/defect/DefectDraftList.tsx` (kartu draft dan partial dari `draftGroups`, ketuk untuk lanjut, hapus dengan konfirmasi hanya bila `canDeleteGroup`) dan `components/defect/DefectGroupFilter.tsx` (opsi "Semua" dan `groupFilterOptions`). Tes sumber ringan.
    - _Depends on: 8.1, 8.3, 9.1_
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 13.1, 13.6_

- [x] 12. Rangkai halaman dan hapus alur lama
  - _Requirements: 1.1, 1.4, 1.5, 2.2, 6.7, 8.10, 9.2, 10.5, 13.2, 13.3, 13.4, 13.5, 14.1, 14.2, 14.3_
  - [x] 12.1 Ubah `screens/HistoryScreen.tsx`: tombol "Buat defect" membuka `DefectWizard`, `DefectDraftList`, `DefectGroupFilter`, JQL dari `buildGroupScopeJql`, `applyJiraStatuses` lintas kelompok, pesan Requirement 2.2 tanpa memanggil Jira, `refreshKey` naik saat wizard ditutup dengan perubahan, PAT belum ada tetap menonaktifkan aksi. Perbarui `historyScreen.test.ts`.
    - _Depends on: 11.4, 11.5, 8.3_
    - _Requirements: 1.1, 1.4, 1.5, 2.2, 6.7, 8.10, 9.2, 13.2, 13.3, 13.4, 13.5_
  - [x] 12.2 Hapus alur lama: `DefectFormModal`, `DefectImportModal`, `ProjectFilter`, `SitTaskField` dan pemasangannya di `ProjectDetailScreen`, `utils/sitTaskDecision.ts`, `utils/defectScope.ts`, bagian `defectForm.ts` dan `defectImportFlow.ts` yang tidak lagi dipakai, `Project.sitTaskKey/sitTaskTitle`, `setProjectSit`, `defects` beserta `addDefect` dan `updateDefect`, `projectId` dan `sitTaskKey` di `DefectDraft`, kunci i18n yang tidak terpakai, dan tes yang hanya melayaninya. Kunci `defects` lama dibuang saat baca tanpa galat. Pastikan `git diff` `ProjectDetailScreen.tsx` dan `types/scenario.ts` kosong terhadap HEAD.
    - _Depends on: 12.1_
    - _Requirements: 10.5, 14.1, 14.2, 14.3_

- [x] 13. Verifikasi akhir revisi
  - _Requirements: 10.1, 10.3, 14.3_
  - [x] 13.1 Jalankan `tsc --noEmit` dan seluruh jest, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci dan `package.json` tidak berubah, dan tidak ada berkas sementara di repo. Laporkan berkas yang diubah.
    - _Depends on: 12.2_
    - _Requirements: 10.1, 10.3, 14.3_

- [ ] 14. Build APK rilis bertanda tangan
  - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8_
  - [~] 14.1 Buat config plugin `QAvolution/plugins/withReleaseSigning.js` (memakai `@expo/config-plugins` yang sudah ikut Expo, tanpa paket baru) yang menambah `signingConfigs.release` di `android/app/build.gradle` dari properti `QAV_UPLOAD_*`, mengarahkan `buildTypes.release` ke sana, membuat build gagal bila properti kurang, dan tidak mengubah `debug`. Daftarkan di `plugins` pada `app.json`, tambah `android.versionCode: 1`. Tes jest murni atas fungsi pengubah teks gradle (idempoten, tidak dobel saat dijalankan dua kali, debug tidak berubah, tanpa nilai rahasia di keluaran).
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.8_
  - [~] 14.2 Perbarui `scripts/build-apk.ps1`: cek empat properti `QAV_UPLOAD_*` di `~/.gradle/gradle.properties` dan keberadaan file keystore sebelum prebuild (gagal awal dengan pesan jelas tanpa mencetak password), jalankan `assembleRelease`, salin ke `dist\QAvolution.apk`, lalu jalankan `apksigner verify --print-certs` (dari Android SDK build-tools) dan laporkan subjek sertifikat serta gagal bila berisi "Android Debug". Tambah `dist/`, `*.keystore`, `*.jks`, dan `google-services.json` ke `.gitignore` bila belum ada.
    - _Depends on: 14.1_
    - _Requirements: 15.3, 15.5, 15.6_
  - [~] 14.3 Buat `docs/release-apk.md` berisi langkah: membuat keystore (`keytool`), mengisi `gradle.properties`, menaikkan `versionCode`, menjalankan `scripts\build-apk.ps1 -Clean`, mengunggah manual ke Firebase App Distribution (Console, grup tester, catatan rilis), pemasangan lewat App Tester, dan peringatan kehilangan keystore serta kebijakan keamanan.
    - _Depends on: 14.2_
    - _Requirements: 15.7_
  - [~] 14.4 Verifikasi: `tsc --noEmit` dan jest penuh lulus, `git diff` kosong untuk berkas terkunci, tidak ada rahasia atau keystore di repo. Build APK sebenarnya dijalankan user setelah membuat keystore (butuh kunci milik user, tidak dibuat oleh agen).
    - _Depends on: 14.3_
    - _Requirements: 15.1, 15.6, 15.8_

- [x] 15. Back menu utama selalu ke Dashboard
  - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_
  - [x] 15.1 Ubah `navigation/backAction.ts`: hapus aksi `goPreviousTab` dan field `tabHistory`; urutan keputusan: `none` bila alur terbuka, `closeTopOverlay`, `closeProjectDetail`, `goDashboard` untuk tab bukan Dashboard, `openLogout` di Dashboard. Perbarui `backAction.test.ts` (contoh dan properti).
    - _Requirements: 16.1, 16.2, 16.3_
  - [x] 15.2 Ubah `navigation/MainTabNavigator.tsx`: hapus state dan ref riwayat tab, `goTab`, `goPreviousTab`; tab bar `onChange`, `onOpenDashboard`, dan perpindahan tab dari alur memakai `setTab` langsung; AppBar back dan BackHandler memakai `resolveBackAction` (goDashboard); `ScenarioFlow.onClose` tetap ke tab asal alur. Hapus `navigation/tabHistory.ts` dan `__tests__/tabHistory.test.ts`. Perbarui `scenarioBack.test.ts` dan tes sumber navigasi yang menyebut riwayat tab. Perilaku back Detail project, Continue testing, dan alur scenario tidak berubah.
    - _Depends on: 15.1_
    - _Requirements: 16.1, 16.3, 16.4, 16.5_

- [ ] 16. Logika dan klien Jira untuk Buat Tiket Temuan
  - _Requirements: 17.2, 17.3, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10, 17.12, 17.13, 17.14_
  - [x] 16.1 Tambah `searchUsers({ query })` di `services/jiraClient.ts` (`GET /rest/api/2/user/search?username=<q>&maxResults=10`, hasil `{ name, displayName }[]`, tanpa throw, PAT tidak bocor) dan buat `assigneePn` opsional di `createDefectIssue` (tanpa `assignee` bila kosong). Perbarui fake klien di tes yang ada. Tes `fetch` palsu: URL ter-encode, pemetaan hasil, kosong, galat 401, tanpa assignee.
    - _Requirements: 17.7, 17.8_
  - [x] 16.2 Perluas `constants/defectJira.ts`: `DEFECT_PRIORITY_OPTIONS` (Highest, Critical, Medium, Low; nama Jira kosong sampai diisi), `DEFECT_PRIORITY_DEFAULT = 'Medium'`, `DEFECT_SQUADS` (Ace, Dawn, Crepes, Loki, Evos), `DEFECT_SQUAD_DEFAULT = 'Dawn'`, `DEFECT_SQUAD_FIELD_ID` (kosong), komentar cara mengisi. Perbarui tes konstanta.
    - _Requirements: 17.5, 17.6, 17.14_
  - [x] 16.3 Buat `utils/defectTicket.ts` (`TicketForm`, `emptyTicketForm`, `validateTicketForm`, `canSubmitTicket`, `isTicketConfigComplete`, `buildTicketRequest`, `resetAfterCreate`, `ticketFailureMessage`, `isImageAsset`, `canAddAttachment`, `searchGate(query)` untuk jeda dan minimal 3 karakter) dan `utils/defectTicketGroup.ts` (`attachTicketToGroup`). Tes contoh dan tes properti fast-check: tombol aktif tepat bila semua wajib terisi dan konfigurasi lengkap, `resetAfterCreate` mempertahankan Task SIT dan mengembalikan bawaan Medium dan Dawn, `buildTicketRequest` memuat parent dan field Squad dan tidak memuat assignee bila kosong, `attachTicketToGroup` menjaga Defect ID unik dan tidak menghapus defect lain, satu Task SIT hanya punya satu kelompok.
    - _Depends on: 16.2_
    - _Requirements: 17.2, 17.4, 17.5, 17.6, 17.8, 17.9, 17.10, 17.12, 17.13, 17.14_

- [ ] 17. Form Buat Tiket Temuan dan rangkaian halaman
  - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.7, 17.9, 17.10, 17.11, 17.12, 17.13, 17.15, 17.16, 17.17, 17.18_
  - [x] 17.1 Buat `components/defect/AssigneePicker.tsx` (input PN, jeda 400 ms, minimal 3 karakter, hasil nama lengkap dan PN, terpilih tampil nama lengkap, "PN tidak ditemukan di Jira", galat dengan "Coba lagi", abaikan respons usang) dan `i18n/locales/defectTicket.ts` (id dan en, prefix `defect.ticket.`, termasuk "Buat Tiket Temuan" dan "Create Defect Ticket" di `defect.page.create`). Tes sumber ringan dan kunci i18n.
    - _Depends on: 16.1, 16.3_
    - _Requirements: 17.1, 17.7_
  - [x] 17.2 Buat `components/defect/DefectTicketModal.tsx` (modal layar penuh, field sesuai Requirement 17.2, Task SIT divalidasi `getIssue` dan `decideSitLookup`, chip Priority dan Squad dengan bawaan, `AssigneePicker`, lampiran gambar maks 5 lewat pemilih yang ada, Description, pembuatan lewat `createDefectIssue` lalu `addAttachment` per gambar, hasil key sebagai tautan dengan "Buat tiket lagi" dan "Selesai", simpan lewat `saveDefectGroup` memakai `attachTicketToGroup`, kunci saat berjalan dengan `setOperationBusy('defect')`, `BackGuard` + `useBackClosable`, konfirmasi keluar). Tes sumber ringan.
    - _Depends on: 17.1_
    - _Requirements: 17.2, 17.3, 17.4, 17.9, 17.10, 17.11, 17.12, 17.13, 17.15, 17.16_
  - [x] 17.3 Ubah `screens/HistoryScreen.tsx`: tombol "Buat Tiket Temuan" membuka `DefectTicketModal` menggantikan `DefectWizard`; lepas `DefectDraftList` dan `DefectWizard` dari layar (berkas tidak dihapus); PAT belum ada menonaktifkan tombol; `refreshKey` naik setelah tiket dibuat; filter, grafik, dan tabel tetap memakai `buildGroupScopeJql`. Perbarui `historyScreen.test.ts`.
    - _Depends on: 17.2_
    - _Requirements: 17.1, 17.12, 17.17, 17.18_

- [x] 18. Verifikasi revisi
  - _Requirements: 16.1, 17.1, 17.17_
  - [x] 18.1 Jalankan `tsc --noEmit` dan seluruh jest, pastikan `preservation.test.ts` lulus dan STATE_VERSION tetap 2, berkas terkunci dan `package.json` tidak berubah, tidak ada berkas sementara di repo. Laporkan berkas yang diubah dan nilai yang harus diisi user (`DEFECT_PRIORITY_OPTIONS`, `DEFECT_SQUAD_FIELD_ID`, `extraFields`).
    - _Depends on: 15.2, 17.3_
    - _Requirements: 10.3, 16.1, 17.1, 17.17_

- [x] 19. Perbaikan temuan form Buat Tiket Temuan
  - _Requirements: 17.10, 17.14, 17.14a, 17.14b, 17.19_
  - [x] 19.1 Tambah `listPriorities()` di `services/jiraClient.ts` (`GET /rest/api/2/priority`, hasil `{ id, name }[]`, tanpa throw, PAT tidak bocor) dan buat `utils/defectJiraDiscovery.ts` (murni): `findSquadFieldId(fields, configured)`, `resolvePriorityName(label, priorities, configuredName)`, `resolveTicketConfig(fields, priorities, base)` yang menghasilkan `{ ok: true, config } | { ok: false, reason: 'squadNotFound' }`, sesuai Requirement 17.14. Perbarui `isTicketConfigComplete` di `utils/defectTicket.ts` agar memeriksa hasil penemuan, bukan hanya konstanta kosong. Tes contoh dan properti fast-check (nilai eksplisit diutamakan, pencocokan tanpa peka huruf besar, tanpa kecocokan kembali ke label, field squad tidak ditemukan menghasilkan galat) serta tes `fetch` palsu untuk `listPriorities`. Perbarui fake klien di tes yang ada.
    - _Requirements: 17.14, 17.14b_
  - [x] 19.2 Ubah `components/defect/DefectTicketModal.tsx`: saat modal dibuka dan PAT ada, panggil `listFields()` dan `listPriorities()` sekali (token permintaan, ulang lewat "Coba lagi"), simpan hasil `resolveTicketConfig` di state, tampilkan keadaan memuat, pesan galat berbahasa pengguna (tanpa menyebut `constants/defectJira.ts`), dan pakai config hasil penemuan untuk `canSubmitTicket` dan `buildTicketRequest`. Ganti pesan konfigurasi lama di `i18n/locales/defectTicket.ts` (id dan en). Tambahkan `statusBarTranslucent` dan `navigationBarTranslucent` pada `Modal` (juga pada `DefectWizard.tsx` agar konsisten) dan pastikan header tidak menyisakan ruang di atas. Perbarui tes sumber `defectTicketModal.test.ts`.
    - _Depends on: 19.1_
    - _Requirements: 17.14, 17.14a, 17.14b, 17.19_
  - [x] 19.3 Verifikasi: `tsc --noEmit` dan jest penuh lulus, berkas terkunci dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 19.2_
    - _Requirements: 10.3, 17.14_

- [ ] 20. Klien Jira dan logika untuk lampiran, field baru, dan aksi tiket
  - _Requirements: 19.4, 19.5, 19.7, 20.1, 20.2, 20.3, 20.4, 21.1, 21.2, 21.3, 21.4_
  - [x] 20.1 Di `services/jiraClient.ts` tambah `getIssueDetail(key)` (`GET /rest/api/2/issue/{key}` dengan field summary, description, status, priority, assignee, reporter, created, updated, attachment, serta ID field Squad, Demand, Working Months yang diberikan pemanggil; hasil ternormalisasi), `updateIssue({ key, fields })` (`PUT`, 204), dan `deleteIssue(key)` (`DELETE`, 204; 403 dan 404 diterjemahkan ke pesan pengguna). Ubah `addAttachment` agar menerima pengunggah opsional (`AttachmentUploader` yang disuntikkan, dengan `FormData` sebagai cadangan) dan gagal dengan pesan yang memuat kode status HTTP serta ringkasan galat (tanpa PAT). Tes `fetch` palsu untuk semuanya, perbarui fake klien di tes yang ada.
    - _Requirements: 19.4, 19.5, 19.7, 20.1, 20.2, 20.3_
  - [x] 20.2 Tambah `uploadAttachmentNative` di `services/expoAdapters.ts` (`expo-file-system/legacy` `uploadAsync`, multipart, field `file`, header `Authorization`, `X-Atlassian-Token: no-check`, `Accept`) sebagai `AttachmentUploader`, dan rangkai di `createJiraClient` pemanggil produksi (modal tiket). Tes murni atas pemetaan status ke pesan, tanpa memuat modul native.
    - _Depends on: 20.1_
    - _Requirements: 20.1, 20.2, 20.3_
  - [x] 20.3 Perluas `constants/defectJira.ts` (`DEFECT_DEMAND_OPTIONS`, `DEFECT_DEMAND_DEFAULT = 'None'`, `DEFECT_WORKING_MONTHS` 12 opsi, `DEFECT_DEMAND_FIELD_ID`, `DEFECT_WORKING_MONTHS_FIELD_ID`, keduanya kosong) dan `utils/defectJiraDiscovery.ts` (`findNamedFieldId(fields, name, configured, fallback?)`; `resolveTicketConfig` kini juga mengisi `demandFieldId` dan `workingMonthsFieldId` dan tidak gagal bila keduanya tidak ditemukan). Tambah ke `TicketForm` dan `utils/defectTicket.ts`: `demand`, `workingMonths` (bawaan None dan bulan berjalan), `buildTicketRequest` mengirim `{ value }` hanya bila field ditemukan dan nilai bukan "None" (Demand), `resetAfterCreate` mengembalikan bawaan, `currentWorkingMonth(date)`, `buildUpdateFields(original, edited, config)` yang hanya memuat field berubah. Tes contoh dan properti fast-check.
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 19.5_

- [ ] 21. Form tiket: field baru, penyebab lampiran gagal, dan coba lagi
  - _Requirements: 20.2, 20.4, 20.5, 21.1, 21.4_
  - [x] 21.1 Ekstrak field form dari `DefectTicketModal.tsx` menjadi `components/defect/DefectTicketFields.tsx` (dipakai bersama form edit), tambahkan `components/defect/SelectField.tsx` (dropdown generik dengan lebar penuh, tertutup oleh ketukan di luar dan back sistem), tambahkan dropdown Demand Metodologi Pengembangan dan Working Months setelah Squad BRImo dengan catatan "Field tidak ditemukan di Jira" bila tidak ditemukan, pakai pengunggah native untuk lampiran, tampilkan penyebab lampiran gagal (kode status dan pesan) di hasil, dan tambahkan tombol "Coba unggah lagi" yang hanya mengirim ulang lampiran yang gagal ke tiket yang sama. Perbarui i18n (id dan en) dan tes sumber.
    - _Depends on: 20.2, 20.3_
    - _Requirements: 20.2, 20.4, 20.5, 21.1, 21.4_

- [ ] 22. Tabel tiket, layar Lihat, form Update, Hapus, dan filter
  - _Requirements: 18.1, 18.2, 18.3, 18.4, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.8, 19.9, 21.5_
  - [x] 22.1 Ubah `components/defect/DefectIssueTable.tsx`: ganti segmen "Rows per page" dengan dropdown (10, 20, 50, 100, memakai `SelectField`), tambah kolom aksi ⋮ tetap di tepi kanan dengan tinggi baris sama (cadangan: kolom terakhir), menu "Lihat", "Update", "Hapus" lewat prop `onAction(key, action)`, tutup oleh ketukan di luar dan back sistem, nonaktif bila `actionsDisabled`. Logika murni tinggi baris dan menu di `utils/defectTableActions.ts` dengan tes. Perbarui i18n dan tes.
    - _Depends on: 21.1_
    - _Requirements: 19.1, 19.2, 19.3, 19.9_
  - [x] 22.2 Buat `components/defect/DefectTicketDetailModal.tsx` (layar Lihat hanya-baca, Requirement 19.4, memuat dari `getIssueDetail`, "Coba lagi", "Buka di Jira", modal edge-to-edge dengan `ModalFrame`, `BackGuard`) dan `utils/defectTicketDetail.ts` (normalisasi, pemformatan tanggal). Tes murni dan tes sumber.
    - _Depends on: 21.1_
    - _Requirements: 19.4, 21.5_
  - [x] 22.3 Buat `components/defect/DefectTicketEditModal.tsx` memakai `DefectTicketFields` (Summary, Priority, Squad, Demand, Working Months, Assignee, Description; tanpa Task SIT dan lampiran), prefill dari `getIssueDetail`, `buildUpdateFields`, "Simpan" hanya bila ada perubahan, `updateIssue`, galat dengan penyebab, kunci saat berjalan, konfirmasi keluar bila ada perubahan. Tes sumber dan murni.
    - _Depends on: 22.2_
    - _Requirements: 19.5, 19.6, 19.8, 21.5_
  - [x] 22.4 Ubah `screens/HistoryScreen.tsx`: sambungkan menu aksi tabel ke modal Lihat dan Update, dialog Hapus (`Alert` dengan key dan judul, `deleteIssue`, hapus catatan lokal lewat aksi store `removeDefectByKey` yang ditambahkan di `store/defectGroups.ts` dan `StoreProvider`, muat ulang, pesan galat), ganti label bagian "Defect Group" menjadi "Filter" di `DefectGroupFilter.tsx` dan i18n, perbaiki tata letak dropdown filter dan tombol Segarkan (Requirement 18.2), hapus semua teks "Defect Group". Perbarui `historyScreen.test.ts` dan tes terkait.
    - _Depends on: 22.1, 22.3_
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 19.6, 19.7, 19.8, 19.9_

- [x] 23. Verifikasi revisi tabel dan form
  - _Requirements: 10.3, 19.1, 21.1_
  - [x] 23.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 22.4_
    - _Requirements: 10.3_

- [ ] 24. Istilah dan tampilan teks tiket
  - _Requirements: 22.1, 22.2, 22.3, 25.1, 25.2, 25.4_
  - [x] 24.1 Ganti "Jira SIT Task link" menjadi "Jira Task Link" (id: "Link Jira Task") dan hapus istilah "SIT" dari semua teks antarmuka Defect Tracker (form, placeholder, tombol Cek, status valid, pesan galat Jira Task, filter, tabel, layar Lihat dan Update) di `i18n/locales/*` (id dan en) dan pesan di `utils/defectWizard.ts`/`defectTicket.ts` yang tampil ke pengguna. Istilah internal di kode boleh tetap. Perbarui tes kunci i18n dan tambah tes yang memeriksa tidak ada nilai teks locale id/en yang memuat kata "SIT" untuk kunci berawalan `defect.`.
    - _Requirements: 22.1, 22.2, 22.3_
  - [x] 24.2 Jadikan Jira Key dan Judul tiket teks biasa di `DefectIssueTable.tsx` (tanpa Linking, garis bawah, atau warna tautan), jadikan key di `DefectTicketDetailModal.tsx` teks biasa, dan ubah tombol di layar Lihat menjadi "View Jira Ticket" / "Lihat Tiket di Jira" (satu-satunya tautan). Perbarui i18n dan tes sumber.
    - _Depends on: 24.1_
    - _Requirements: 25.1, 25.2, 25.4_

- [ ] 25. Halaman hasil: daftar tiket, aksi bersama, notifikasi hijau
  - _Requirements: 23.1, 23.2, 23.3, 23.4, 24.1, 24.2, 24.3, 24.4, 24.5, 24.6, 24.7, 24.8, 25.3_
  - [x] 25.1 Ekstrak logika aksi tiket dari `HistoryScreen.tsx` menjadi `components/defect/TicketActionHost.tsx` (merender `DefectTicketDetailModal`, `DefectTicketEditModal`, alur Hapus dengan `Alert`, `deleteIssue`, `removeDefectByKey`, `setOperationBusy`, dan menyediakan `onAction(issue, action)` serta `busy`), dengan prop `notify(message)` untuk notifikasi sukses dan `onChanged()` untuk muat ulang. `HistoryScreen` memakainya dengan `notify = snackbar.show`. Perilaku halaman Defect Tracker tidak berubah. Perbarui tes sumber.
    - _Depends on: 24.2_
    - _Requirements: 24.4, 24.5, 23.4_
  - [x] 25.2 Buat `components/defect/ModalToast.tsx` (notifikasi push hijau di dalam jendela modal: bar di atas konten dengan ikon centang, warna sukses dari tema, hilang otomatis sekitar 4 detik, tombol tutup, `accessibilityLiveRegion`, memakai safe area `ModalFrame`) dan hook kecil `useModalToast()` yang mengembalikan `{ toast, show }`. Tes murni untuk waktu dan teks, tes sumber.
    - _Requirements: 23.1, 23.2, 23.4_
  - [x] 25.3 Ubah `DefectTicketModal.tsx`: hapus kotak hijau dan tautan key; pada keberhasilan, tampilkan `ModalToast` hijau berisi key; ubah halaman hasil sesuai Requirement 24.2: AppBar berjudul judul Jira Task, teks "Jira Task Link: <tautan>", tombol "View Jira Task", tabel `DefectIssueTable` (muat lewat `searchIssues` dengan JQL `key in (...) ORDER BY created DESC` dari kunci tiket sesi, `showProject` false, aksi memakai `TicketActionHost` dengan `notify` dari `ModalToast`), lalu tombol "Create another ticket" dan "Done". Simpan daftar kunci tiket sesi per Jira Task; "Create another ticket" membuka form dengan Jira Task Link terisi dan terverifikasi; mengganti Jira Task mengosongkan daftar sesi; "Done" dan back sistem menutup dan membuang daftar. Peringatan lampiran gagal dan "Coba unggah lagi" tetap, ditampilkan di atas daftar untuk tiket terakhir. Logika murni (kunci sesi, JQL `key in`, reset) di `utils/defectTicketSession.ts` dengan tes murni dan properti. Perbarui i18n dan tes sumber.
    - _Depends on: 24.1, 25.1, 25.2_
    - _Requirements: 23.1, 23.2, 23.3, 24.1, 24.2, 24.3, 24.4, 24.6, 24.7, 24.8, 25.3_

- [ ] 26. Filter tanggal, priority, dan status dengan tombol Terapkan
  - _Requirements: 26.1, 26.2, 26.3, 26.4, 26.5, 26.6, 26.7, 26.8_
  - [x] 26.1 Tambah `listStatuses()` di `services/jiraClient.ts` (`GET /rest/api/2/status`, hasil `{ id, name }[]`, tanpa throw) beserta tes dan fake klien, dan buat `utils/defectFilters.ts` (murni): `DefectFilters { taskId, dateFrom, dateTo, priority, status }`, `defaultFilters()`, `isDefaultFilters`, `validateFilters` (Dari tidak setelah Sampai), `buildFilterJql(filters)` (klausa `created >=`, `created <=`, `priority =`, `status =` dengan escape tanda kutip dan backslash, digabung `AND`), `combineExtraJql(listJql, filterJql)`, `filterSummary(filters, labels)`. Tes contoh dan properti fast-check (escape tidak pernah menghasilkan kutip tak berpasangan, filter default menghasilkan JQL kosong, kombinasi tidak mengubah urutan klausa).
    - _Requirements: 26.4, 26.5, 26.6, 26.7_
  - [x] 26.2 Buat `components/defect/DefectFilterPanel.tsx`: pilihan Jira Task (memakai opsi `groupFilterOptions` yang ada), dua pemilih tanggal Dari dan Sampai (`CalendarPicker` yang ada, dapat dikosongkan), `SelectField` Priority dan Status (opsi "Semua" + hasil Jira), tombol "Terapkan" (nonaktif bila `validateFilters` gagal, pesan Requirement 26.5) dan "Reset", nilai draft terpisah dari nilai terapkan, tombol Segarkan tetap di baris judul. Hapus `DefectGroupFilter.tsx` bila tidak lagi dipakai. i18n (id dan en) dan tes sumber.
    - _Depends on: 24.1, 26.1_
    - _Requirements: 26.1, 26.2, 26.3, 26.5_
  - [x] 26.3 Ubah `HistoryScreen.tsx`: pakai `DefectFilterPanel`, simpan `appliedFilters` terpisah dari draft, JQL = `buildGroupScopeJql(groups, applied.taskId, combineExtraJql(DEFECT_LIST_JQL, buildFilterJql(applied)))` untuk tabel dan grafik, muat daftar Priority dan Status dari Jira sekali per pembukaan (cadangan label bawaan), tabel kembali ke halaman 1 saat Terapkan, ringkasan filter di atas grafik, pesan "Tidak ada tiket yang cocok dengan filter" saat kosong dan filter aktif, dan muat ulang dengan filter yang sedang diterapkan setelah Update atau Hapus. Perbarui `historyScreen.test.ts`.
    - _Depends on: 25.1, 26.2_
    - _Requirements: 26.2, 26.4, 26.6, 26.7, 26.8_

- [ ] 27. Verifikasi revisi halaman hasil dan filter
  - _Requirements: 10.3, 24.2, 26.2_
  - [x] 27.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 25.3, 26.3_
    - _Requirements: 10.3_

- [ ] 28. Penemuan field Demand dan Assignee wajib
  - _Requirements: 27.1, 27.2, 27.3, 27.4, 27.5, 28.1, 28.2, 28.3, 28.4_
  - [x] 28.1 Perluas `listFields` di `services/jiraClient.ts` agar menyertakan `clauseNames` (tanpa merusak pemakai yang ada), dan perluas `utils/defectJiraDiscovery.ts`: `findNamedFieldId` memakai normalisasi (huruf kecil, hanya huruf dan angka), daftar nama kandidat (Demand Metodologi Pengembangan, Development Methodology Demand, Demand Methodology, Metodologi Pengembangan), kecocokan lewat `name` dan `clauseNames`, pemilihan tunggal berdasarkan kata "demand" bersama "metodologi" atau "methodology" (tanpa menebak bila lebih dari satu), dan `nearFieldNames(fields)` (maks tiga nama terdekat). `resolveTicketConfig` mengembalikan `demandNearNames`. Tes contoh dan properti fast-check (normalisasi, kandidat Inggris dan Indonesia, ambigu tidak menebak, configured tetap diutamakan, tidak pernah melempar).
    - _Requirements: 27.1, 27.2, 27.3, 27.4, 27.5_
  - [x] 28.2 Jadikan Assignee wajib: label "Assignee (PN)" tanpa "opsional" di `DefectTicketFields`/`AssigneePicker` dan i18n (id dan en), `canSubmitTicket` dan `canSaveEdit` mensyaratkan assignee terpilih, keterangan "Assignee wajib diisi" saat kosong, `buildTicketRequest` selalu memuat assignee, `buildUpdateFields` tidak pernah menghapus assignee, dan tampilkan catatan field Demand tidak ditemukan beserta nama terdekat (`demandNearNames`). Perbarui tes murni, properti, dan tes sumber.
    - _Depends on: 28.1_
    - _Requirements: 27.3, 28.1, 28.2, 28.3, 28.4_

- [ ] 29. Lampiran terlihat di Detail Ticket
  - _Requirements: 29.1, 29.2, 29.3, 29.4, 29.5_
  - [x] 29.1 Perluas `getIssueDetail` agar lampiran memuat id, nama berkas, `mimeType`, `content`, dan ukuran; tambah port unduhan berautentikasi (`expo-file-system` `downloadAsync` ke cache dengan header Authorization, cabang adapter di `expoAdapters.ts`, tanpa menyimpan PAT di state tampilan); buat `components/defect/AttachmentGallery.tsx` (thumbnail per gambar dengan keadaan memuat dan galat "Coba lagi", baris nama untuk non-gambar) dan `components/defect/AttachmentViewer.tsx` (modal layar penuh, satu gambar, tombol tutup dan back); pasang di `DefectTicketDetailModal.tsx` menggantikan daftar nama saja; bersihkan cache saat modal ditutup. Logika murni (pembeda gambar, nama berkas aman, pemetaan galat) di `utils/defectAttachments.ts` dengan tes. Perbarui i18n dan tes sumber.
    - _Depends on: 28.1_
    - _Requirements: 29.1, 29.2, 29.3, 29.4, 29.5_

- [ ] 30. Halaman hasil: Jira Task Link bergaya SC Page dan konfirmasi keluar
  - _Requirements: 30.1, 30.2, 30.3, 30.4, 31.1, 31.2, 31.3, 31.4, 31.5_
  - [x] 30.1 Ekstrak `CopyLinkButton` dari `ScenarioRunScreen.tsx` menjadi komponen bersama (`components/CopyLinkButton.tsx`) tanpa mengubah tampilan layar itu, ganti teks "Jira Task Link: ..." di `DefectTicketModal.tsx` dengan field "Jira Task Link" bergaya "Target Confluence link" (label, input hanya-baca, ikon salin 44×44 di kanan, `copyText`, notifikasi hijau "Link disalin" lewat `ModalToast`, `canShowCopyIcon`), pertahankan tombol "View Jira Task", dan tambahkan dialog konfirmasi "Sudah selesai membuat tiket?" ("Ya, selesai" / "Lanjut buat tiket") pada back AppBar, back sistem, dan `onRequestClose` di halaman hasil (bukan untuk tombol "Done"), tidak aktif saat Update, Hapus, atau unggah ulang berjalan. Logika murni keputusan back di `utils/defectTicketFlow.ts` dengan tes. Perbarui i18n dan tes sumber.
    - _Depends on: 28.2_
    - _Requirements: 30.1, 30.2, 30.3, 30.4, 31.1, 31.2, 31.3, 31.4, 31.5_

- [ ] 31. Filter ringkas dan susunan tombol Defect Tracker
  - _Requirements: 32.1, 32.2, 32.3, 32.4, 32.5, 33.1, 33.2, 33.3, 33.4_
  - [x] 31.1 Ubah `DefectFilterPanel.tsx` menjadi sheet modal `DefectFilterSheet` (dibuka tombol "Add Filter", dari bawah, tutup lewat tombol tutup, ketukan di luar, dan back sistem; isi Dari, Sampai, Priority, Status, Jira Task; "Apply" dan "Reset" menutup sheet), ubah `HistoryScreen.tsx` agar di bawah tombol "+ Create Defect Ticket" ada satu baris dengan "Refresh" kiri dan "Add Filter" kanan selebar sama, penanda jumlah filter aktif pada tombol ("Add Filter · N"), ringkasan filter aktif tetap di atas grafik, dan hapus panel filter yang selalu terbuka. Logika murni (`activeFilterCount`, label tombol) di `utils/defectFilterPanel.ts` dengan tes. Perbarui i18n dan tes sumber.
    - _Requirements: 32.1, 32.2, 32.3, 32.4, 32.5, 33.1, 33.2, 33.3, 33.4_

- [ ] 32. Verifikasi revisi temuan lanjutan
  - _Requirements: 10.3, 27.1, 32.1_
  - [x] 32.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 29.1, 30.1, 31.1_
    - _Requirements: 10.3_

- [ ] 33. Pilihan Priority dan Demand yang sama di form dan filter
  - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.5_
  - [x] 33.1 Logika murni: buat `priorityChoices(jiraPriorities, fallbackLabels)` dan `defaultPriorityName(choices)` (bawaan "Medium", atau satu-satunya yang diawali "Medium", atau opsi pertama) di `utils/defectTicket.ts` atau berkas baru `utils/defectChoices.ts`; ubah `TicketForm.priority`/`TicketEditable.priority` dari label menjadi nama Priority Jira (string) dengan `buildTicketRequest` dan `buildUpdateFields` memakai nama itu apa adanya (hapus pemetaan label ke `jiraName` dan syarat `jiraName` pada `isTicketConfigComplete`); tambah `demand` pada `DefectFilters` (`defaultFilters`, `isDefaultFilters`, `validateFilters`, `activeFilterCount`, `filterSummary`) dan `buildFilterJql(f, { demandFieldId })` yang menghasilkan `cf[<angka>] = "<nilai>"` atau `cf[<angka>] is EMPTY` untuk "None" dan melewati klausa bila ID field tidak ada. Perbaiki semua pemanggil agar `tsc` bersih (perubahan UI minimal, penyempurnaan UI di 33.2). Tes contoh dan properti fast-check (default Medium, urutan klausa tetap, escape, None menjadi `is EMPTY`, jumlah filter aktif).
    - _Requirements: 34.1, 34.2, 34.3, 34.4_
  - [x] 33.2 UI: ganti kontrol Priority di `DefectTicketFields.tsx` (dan form Update) dengan pilihan dari satu sumber bersama (`SelectField` atau chip bila ≤ 5), muat daftar Priority Jira sekali per pembukaan form (dengan cadangan label), tambahkan dropdown "Development Methodology Demand" pada `DefectFilterSheet.tsx` (opsi "Semua" + `DEFECT_DEMAND_OPTIONS`, dinonaktifkan dengan catatan bila field Demand tidak ditemukan), di `HistoryScreen.tsx` temukan `demandFieldId` lewat `listFields` dan `findDemandFieldId`, teruskan ke `buildFilterJql`, dan ganti nama label Priority di Layar Lihat dengan nama Jira. Perbarui i18n (id dan en) dan tes sumber.
    - _Depends on: 33.1_
    - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.5_

- [ ] 34. Penampil lampiran hanya gambar
  - _Requirements: 35.1, 35.2, 35.3_
  - [x] 34.1 Ubah `AttachmentViewer.tsx`: hapus nama berkas, pindahkan tombol tutup menjadi "X" di sudut kanan atas (≥ 44×44, margin safe area), pertahankan back sistem, perbarui i18n dan tes sumber. `AttachmentGallery` tetap menampilkan nama berkas pada thumbnail.
    - _Requirements: 35.1, 35.2, 35.3_

- [ ] 35. Halaman draft untuk "Create Defect Ticket"
  - _Requirements: 36.1, 36.2, 36.3, 36.4, 36.5, 36.6, 36.7, 36.8, 37.1, 37.2, 37.3, 37.4, 37.5, 37.6, 37.7_
  - [x] 35.1 Logika murni draft: `utils/ticketDraft.ts` (`TicketDraftItem { id, summary, description, priority, squad, demand, workingMonths, assigneePn, assigneeName, attachments, attachmentUrl?, sourceId?, note? }`, `newDraftItem(defaults)`, `draftIssues(item)` alasan kurang (summary, description, assignee), `isDraftComplete`, `addDraft`, `updateDraft`, `removeDraft`, `draftToForm(item, task)` untuk dipakai `buildTicketRequest`, `incompleteCount`, `canCreateAll(drafts, taskVerified, configReady, busy)`, `afterBatch(drafts, createdIds)` yang mengeluarkan draft berhasil dan mempertahankan sisanya berurutan, dan `draftPage(drafts, page, size)` untuk paging dengan `utils/pagination.ts`). Tes contoh dan properti fast-check (urutan terjaga, hanya draft berhasil yang keluar, `canCreateAll` tepat sesuai syarat, tidak mengubah masukan).
    - _Depends on: 33.1_
    - _Requirements: 36.4, 36.5, 36.6, 37.1, 37.3_
  - [x] 35.2 Komponen: ekstrak menu ⋮ dari `DefectIssueTable.tsx` menjadi komponen bersama `TicketRowMenu.tsx` (perilaku tabel Jira tidak berubah), buat `DraftTicketTable.tsx` (kolom Defect Title, Priority, Squad, Demand, Working Months, Assignee, Attachment, Status "Draft"/"Lengkapi data"; dropdown baris per halaman dan nomor halaman; tinggi baris tetap; menu ⋮ Lihat, Update, Hapus), `DraftTicketFormModal.tsx` (modal layar penuh memakai `DefectTicketFields` tanpa Jira Task Link, lampiran gambar maks 5 dengan `pickMediaAll`, tombol "Add to Draft" atau "Save Changes", konfirmasi keluar bila ada isian, `BackGuard`) dan `DraftTicketViewModal.tsx` (hanya-baca, memuat pratinjau lampiran lokal). Hapus dialog Hapus draft dengan `Alert`. i18n (id dan en) dan tes sumber.
    - _Depends on: 33.2, 35.1_
    - _Requirements: 36.3, 36.4, 36.5_
  - [x] 35.3 Tulis ulang `DefectTicketModal.tsx` menjadi halaman draft: prop `entry` ('manual' | 'generate', generate dipakai 36.1), field "Jira Task Link" + tombol "Check" (validasi, terkunci bersama ikon salin setelah ada draft atau tiket, Requirement 36.8), tombol "Add Defect Ticket", `DraftTicketTable`, tombol "Create Ticket Jira" (pembuatan berurutan dengan progres, lampiran per tiket, berhenti di galat pertama, draft berhasil dikeluarkan), tombol "Cancel" dengan dialog konfirmasi (back, swipe, dan Cancel; tidak aktif saat sibuk), penemuan konfigurasi Jira, `setOperationBusy`, halaman hasil (notifikasi hijau "n tiket berhasil dibuat", judul Jira Task, field Jira Task Link dengan ikon salin, "View Jira Task", tabel tiket sesi dengan `TicketActionHost`, "Add More Tickets" dan "Done", konfirmasi keluar halaman hasil seperti Requirement 31, "Coba unggah lagi"). Pakai ulang `defectTicketSession`, `sendAttachments`, `buildTicketRequest`, `resolveTicketConfig`. Hapus logika form tunggal yang digantikan. Perbarui `HistoryScreen` hanya bila prop berubah. i18n dan tes (utils murni dan tes sumber).
    - _Depends on: 35.2_
    - _Requirements: 36.1, 36.2, 36.6, 36.7, 36.8, 37.1, 37.2, 37.3, 37.4, 37.5, 37.6, 37.7_

- [ ] 36. "Generate Defect Ticket" dari CSV atau spreadsheet
  - _Requirements: 38.1, 38.2, 38.3, 38.4, 38.5, 38.6, 38.7_
  - [x] 36.1 Buat `utils/ticketDraftImport.ts` (murni: `importedToDrafts(imported, defaults)` dengan pemetaan Severity ke Priority, Summary dari baris pertama, PN valid, URL lampiran, `sourceId`) dengan tes properti, dan `components/defect/DefectGenerateStep.tsx` (field Jira Task Link, pilihan sumber File CSV atau Link Spreadsheet Google, pemilih berkas `pickCsvText` atau field link `fetchSpreadsheetCsv`, tombol "Import" nonaktif sampai lengkap, validasi Jira Task lewat `getIssue`, pembacaan `parseCsv` dan `mapDefectRows` dengan `keepInvalidDates`, galat tetap di halaman, indikator memuat, hasil `onImported(task, drafts, skipped)`), lalu sambungkan ke `DefectTicketModal` (entry 'generate': halaman Generate lalu halaman draft berjudul Jira Task dengan draft terisi dan info jumlah baris dilewati). i18n dan tes sumber.
    - _Depends on: 35.3_
    - _Requirements: 38.2, 38.3, 38.4, 38.5, 38.6, 38.7_
  - [x] 36.2 Ubah `HistoryScreen.tsx`: tambahkan tombol "Generate Defect Ticket" (sekunder, selebar penuh) tepat di bawah tombol "Create Defect Ticket" dan di atas baris Refresh dan Add Filter, nonaktif bila PAT belum ada, buka `DefectTicketModal` dengan `entry="generate"`, `refreshKey` naik saat modal ditutup dengan tiket dibuat. Perbarui i18n dan `historyScreen.test.ts`.
    - _Depends on: 36.1_
    - _Requirements: 38.1_

- [ ] 37. Verifikasi alur draft dan generate
  - _Requirements: 10.3, 36.1, 38.1_
  - [x] 37.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 34.1, 36.2_
    - _Requirements: 10.3_

- [ ] 38. Tambah lampiran saat Update tiket
  - _Requirements: 39.1, 39.2, 39.3, 39.4, 39.5, 39.6, 39.7, 39.8_
  - [x] 38.1 Ubah form Update (`DefectTicketEditModal.tsx`, `utils/defectTicketEdit.ts`): bagian "Attachment" selalu tampil dengan galeri lampiran yang sudah ada (hanya-baca, `AttachmentGallery`) dan tombol Gallery dan Camera untuk gambar baru (maks 5, hanya gambar, pratinjau dan hapus), `canSaveEdit` aktif bila ada perubahan field atau gambar baru, alur simpan: `updateIssue` hanya bila field berubah lalu unggah gambar baru satu per satu (`sendAttachments`), galat `updateIssue` menghentikan unggahan, sebagian lampiran gagal menjaga form terbuka dengan penyebab (kode HTTP) dan "Coba unggah lagi" yang hanya mengirim ulang yang gagal serta tidak mengirim ulang field, penutupan sukses `onClose(true)`, konfirmasi buang bila ada gambar baru belum terunggah, terkunci saat berjalan. Logika murni (rencana simpan, hasil, sisa gagal) di `utils/defectTicketEdit.ts` dengan tes contoh dan properti. Perbarui i18n (id dan en) dan tes sumber.
    - _Requirements: 39.1, 39.2, 39.3, 39.4, 39.5, 39.6, 39.7, 39.8_

- [ ] 39. Halaman onboarding sebelum login
  - _Requirements: 40.1, 40.2, 40.3, 40.4, 40.5, 40.6, 40.7, 40.8_
  - [x] 39.1 Buat `utils/onboarding.ts` (murni: `ONBOARDING_SLIDES` berisi id, ikon, kunci judul dan deskripsi; `nextSlide`, `prevSlide`, `isLastSlide`, `showSkip`, `primaryLabelKey`; penyimpanan penanda `qavolution.onboarding.seen.v1` lewat AsyncStorage dengan `loadOnboardingSeen` dan `saveOnboardingSeen` yang tahan galat; `shouldShowOnboarding({ seen, hasLastPn, biometricEnabled, hasSession })`), `screens/OnboardingScreen.tsx` (4 slide dapat digeser horizontal dengan `ScrollView` paging, ilustrasi ikon di lingkaran warna merek, judul dan deskripsi, titik indikator, "Lewati" kiri bawah dan "Berikutnya" kanan bawah, slide terakhir tombol utama "Lanjut ke login" dan "Lewati" tersembunyi, back sistem ke slide sebelumnya, tema, safe area, aksesibilitas), `i18n/locales/onboarding.ts` (id dan en, didaftarkan di `locales/index.ts`), dan gerbang di `navigation/RootNavigator.tsx` yang menampilkan onboarding sebelum `LoginScreen` bila `shouldShowOnboarding` benar (membaca penanda, `loadLastPn`, `loadBiometricEnabled`, simpan penanda untuk pengguna lama, fade ke login). `LoginScreen.tsx` tidak diubah. Tes murni dan properti fast-check, tes sumber untuk layar dan gerbang.
    - _Requirements: 40.1, 40.2, 40.3, 40.4, 40.5, 40.6, 40.7, 40.8_

- [ ] 40. Verifikasi lampiran Update dan onboarding
  - _Requirements: 10.3, 39.3, 40.1_
  - [x] 40.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 38.1, 39.1_
    - _Requirements: 10.3_

- [x] 41. Onboarding sampai login pertama berhasil dan teks slide
  - _Requirements: 41.1, 41.2, 41.3, 41.4, 41.5_
  - [x] 41.1 Ubah teks slide 3 di `i18n/locales/onboarding.ts` (id dan en) sesuai Requirement 41.5, ubah `RootNavigator.tsx` agar penanda onboarding disimpan saat login berhasil (sesi terbentuk, termasuk biometrik) dan TIDAK saat "Lewati" atau "Lanjut ke login", pertahankan pengecualian pengguna lama (PN tersimpan atau biometrik aktif), dan perbarui `utils/onboarding.ts` bila perlu serta tes (`onboarding.test.ts`, `rootNavigatorOnboarding.test.ts`, `onboardingScreen.test.ts`). `LoginScreen.tsx` tidak diubah.
    - _Requirements: 41.1, 41.2, 41.3, 41.4, 41.5_

- [x] 42. Coachmark menu utama
  - _Requirements: 42.1, 42.2, 42.3, 42.4, 42.5, 42.6, 42.7, 42.8_
  - [x] 42.1 Infrastruktur coachmark: `utils/coachmark.ts` (murni: id menu, kunci penyimpanan `qavolution.coach.<menu>.v1`, `loadCoachSeen`/`saveCoachSeen` tahan galat dengan gagal baca dianggap sudah dilihat, `nextStep`, `isLastStep`, `stepLabel`, `placeCard(target, window, cardSize)` untuk posisi kartu di atas atau bawah tanpa keluar layar, `shouldStartTour({ seen, ready, blocked })`), `components/coach/CoachmarkProvider.tsx` (konteks yang menyimpan registri target `registerTarget(id, ref)` dan `startTour(menu, steps)`), `components/coach/CoachTarget.tsx` (pembungkus yang mendaftarkan ref elemen), `components/coach/CoachmarkOverlay.tsx` (Modal transparan `statusBarTranslucent` dengan latar redup dan sorotan di sekitar sasaran lewat empat panel atau `react-native-svg` mask, kartu judul, deskripsi, penanda langkah, "Berikutnya"/"Selesai", "Lewati", back sistem menutup tur, aksesibilitas, tema), pengukuran `measureInWindow` dengan cadangan kartu tengah bila gagal, dukungan menggulir `ScrollView` lewat `scrollIntoView`, dan pemasangan `CoachmarkProvider` serta pemicu tur per tab di `MainTabNavigator.tsx` (mulai bila tab aktif, tur belum dilihat, layar siap, dan tidak ada flow atau overlay terbuka). Tes murni dan properti fast-check serta tes sumber. Tanpa paket baru.
    - _Requirements: 42.2, 42.4, 42.5, 42.6, 42.7, 42.8_
  - [x] 42.2 Isi tur: bungkus elemen sasaran dengan `CoachTarget` di `DashboardScreen`, `WorkspaceScreen`, `HistoryScreen`, `ProfileScreen`, dan item tab bar, definisikan 3 sampai 4 langkah per menu (Requirement 42.3) di `constants/coachSteps.ts`, tambahkan `i18n/locales/coachmark.ts` (id dan en, prefix `coach.`, judul dan deskripsi per langkah, "Berikutnya", "Selesai", "Lewati", "{n} dari {total}"), daftarkan di `locales/index.ts`, dan pastikan tidak mengubah perilaku layar-layar itu. Tes sumber (langkah, kunci i18n id/en identik, sasaran terdaftar) dan tes murni untuk definisi langkah (tiap menu 3 sampai 4 langkah, id sasaran unik).
    - _Depends on: 42.1_
    - _Requirements: 42.1, 42.3, 42.7_

- [x] 43. Verifikasi onboarding dan coachmark
  - _Requirements: 10.3, 41.2, 42.1_
  - [x] 43.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 41.1, 42.2_
    - _Requirements: 10.3_

- [x] 44. Perbaikan coachmark: sorotan, tab bar, dan teks
  - _Requirements: 43.1, 43.2, 43.3, 43.4, 43.5_
  - [x] 44.1 Perbaiki posisi sorotan (koreksi offset jendela Modal vs jendela utama atau render overlay di ruang koordinat yang sama, dengan fungsi murni teruji), pastikan sorotan tidak memotong sasaran dan kartu dalam batas aman, perbaiki `MainTabBar.tsx` agar tab bar tidak hilang (pembungkus `CoachTarget` tidak mengubah layout), pecah langkah Dashboard menjadi `dash.createManual` dan `dash.generate` dengan teks manual vs generate (coachSteps.ts, locale id/en, DashboardScreen.tsx), tetap 3 sampai 4 langkah, dan perbarui tes (coachmark, coachSteps, coachTargets). Jangan edit tasks.md.
    - _Requirements: 43.1, 43.2, 43.3, 43.4, 43.5_
  - [x] 44.2 Jalankan `tsc --noEmit` dan jest penuh, pastikan berkas terkunci dan `package.json` tidak berubah, STATE_VERSION tetap 2, tidak ada berkas sementara di repo.
    - _Depends on: 44.1_
    - _Requirements: 43.5_

- [x] 45. Aktivitas Defect Tracker di Recent History
  - _Requirements: 44.1, 44.2, 44.3, 44.4, 44.5, 44.6_
  - [x] 45.1 Tambah jenis aktivitas "Create defect ticket", "Update defect ticket", dan "Delete defect ticket" di `types/workspace.ts`, daftar `ACTIVITY_TYPES` di `services/workspaceStorage.ts`, label id/en di `i18n/messages.ts`, fungsi murni `recordDefectActivity(state, productId, type, description, at, seed)` di `store/scenario.ts` (atau berkas store terpisah), dan aksi `recordDefectActivity` di `StoreProvider.tsx` (produk aktif, lewati bila tidak ada produk aktif, satu commit). Tambah helper murni deskripsi (`<KEY> · <judul>` atau `<n> tiket · <KEY Jira Task>`). `STATE_VERSION` tetap 2. Tes murni dan properti fast-check (entri bertambah satu, state masukan tidak berubah, state lama tetap dimuat).
    - _Requirements: 44.1, 44.2, 44.3, 44.5, 44.6_
  - [x] 45.2 Panggil pencatatan setelah aksi berhasil: `DefectTicketModal.tsx` (satu entri per aksi Create bila minimal satu tiket berhasil dibuat), `TicketActionHost.tsx` (Update berhasil dan Hapus berhasil). Gagal tidak mencatat. Tes sumber atau murni untuk pemanggilan dan nonpencatatan saat gagal.
    - _Depends on: 45.1_
    - _Requirements: 44.1, 44.2, 44.3, 44.4_

- [x] 46. Filter Defect Tracker: hapus Jira Task, tambah Assignee
  - _Requirements: 45.1, 45.2, 45.3, 45.4, 45.5, 45.6_
  - [x] 46.1 Hapus `taskId` dari `DefectFilters` (`utils/defectFilters.ts`) dan tambah `assignee: string | null` (validasi PN angka 5 sampai 12 digit, klausa JQL `assignee = "<PN>"` dengan urutan tetap setelah demand, ikut `isDefaultFilters`, ringkasan, dan penghitung filter aktif di `utils/defectFilterPanel.ts`). Hapus dropdown Jira Task dari `DefectFilterSheet.tsx` dan tambah input Assignee (PN) dengan pesan galat dan Apply nonaktif bila tidak valid. Ubah `HistoryScreen.tsx` agar cakupan selalu `ALL_GROUPS` (hapus `groupFilterOptions`/`effectiveApplied` untuk taskId, `showProject` tetap true), sesuaikan `utils/defectFilterScope.ts`, locale `defectFilterPanel.ts` (id/en identik) dan tes yang ada (filter, filterPanel, filterScope, filterSheet, HistoryScreen). Jangan mengubah tabel `DefectIssueTable.tsx`.
    - _Requirements: 45.1, 45.2, 45.3, 45.4, 45.5, 45.6_

- [x] 47. Tabel tiket: bar paginasi dan pencarian
  - _Requirements: 46.1, 46.2, 46.3, 46.4, 46.5, 47.1, 47.2, 47.3, 47.4, 47.5, 47.6_
  - [x] 47.1 Ganti pemilih "Baris per halaman" di atas `DefectIssueTable.tsx` dengan bar paginasi di bawah tabel seperti capture: teks "Menampilkan {from}–{to} dari {total} data", pemilih "{n} / halaman" (10, 20, 50, 100; bawaan 10), tombol "Sebelumnya", nomor halaman dengan elipsis (`visiblePages`), tombol "Berikutnya", dibungkus rapi (`flexWrap`) pada layar sempit, tampil walau satu halaman, nonaktif di batas. Perbarui locale tabel (id/en identik, kunci baru bila perlu), helper murni bila ada, dan tes yang ada (tabel, pagination). Jangan menambah pencarian di sini.
    - _Requirements: 46.1, 46.2, 46.3, 46.4, 46.5_
  - [x] 47.2 Tambah pencarian di atas tabel: `utils/defectSearch.ts` (fungsi murni `buildSearchClause(term, assigneeUsernames)`: pola nomor tiket, `summary ~`, PN angka, `assignee in (...)`, escape dan batas 100 karakter, gabung `OR`, kosong menghasilkan ''), field cari (ikon, tombol hapus, kirim lewat keyboard atau jeda 600 ms) di `DefectIssueTable.tsx` lewat prop `searchable`, aktifkan hanya di `HistoryScreen.tsx` yang menggabungkan klausa ke JQL tabel (bukan grafik) dan memanggil `client.searchUsers` untuk nama (gagal diabaikan), pesan "Tidak ada tiket yang cocok." dan locale id/en. Tes murni dan properti fast-check (escape tidak merusak JQL, kosong tidak menambah klausa, kunci huruf besar) serta tes sumber.
    - _Depends on: 46.1, 47.1_
    - _Requirements: 47.1, 47.2, 47.3, 47.4, 47.5, 47.6_

- [x] 48. Coachmark Profile: PAT Confluence dan Jira terpisah dan rapi
  - _Requirements: 48.1, 48.2, 48.3, 48.4_
  - [x] 48.1 Pecah target `prof.pat` menjadi `prof.patConfluence` dan `prof.patJira` (pasang `CoachTarget` terpisah di `ProfileScreen.tsx`), ubah `constants/coachSteps.ts` menjadi empat langkah Profile, perbarui locale `coachmark.ts` (id/en identik, jelaskan fungsi PAT dan bahwa PAT diuji dulu). Tambah fungsi murni pembatas `clampRectToArea(rect, area)` di `utils/coachmark.ts` dan pakai di `CoachmarkOverlay.tsx` agar sorotan tidak melewati AppBar atau tab bar saat sasaran lebih tinggi dari area terlihat, atur `scrollIntoView` di `CoachmarkProvider.tsx` agar bagian atas sasaran tinggi terlihat di bawah AppBar, dan kartu penjelasan tidak menutupi sorotan utama. Perbarui tes (coachSteps, coachTargets, coachmark). Tab bar tetap terlihat.
    - _Requirements: 48.1, 48.2, 48.3, 48.4_

- [x] 49. Workspace: tabel project tunggal dengan pencarian dan filter
  - _Requirements: 49.1, 49.2, 49.3, 49.4, 49.5, 49.6, 49.7_
  - [x] 49.1 Fungsi murni `filterWorkspaceRows(rows, { query, status, dateFrom, dateTo })` di `store/workspaceSummary.ts` (baris membawa status dan createdAt, urutan terbaru, validasi From <= To) dengan tes properti fast-check. Ganti tiga grup di `WorkspaceScreen.tsx` dengan satu tabel (Nama Project, Status Done/In Progress/Draft berlabel, jumlah TC, Tanggal Dibuat dd/mm/yyyy, ketuk baris membuka detail), field cari nama, filter status (Semua/Done/In Progress/Draft), filter tanggal From/To (`CalendarPicker`), teks "Menampilkan {n} dari {total} project", keadaan kosong dengan "Reset filter", locale id/en identik, dan pertahankan target coach `ws.summary`, `ws.projects`. Perbarui tes yang ada.
    - _Requirements: 49.1, 49.2, 49.3, 49.4, 49.5, 49.6, 49.7_

- [x] 50. Tes koneksi sebelum PAT disimpan
  - _Requirements: 50.1, 50.2, 50.3, 50.4, 50.5, 50.6, 50.7_
  - [x] 50.1 Di `JiraSettingsCard.tsx`, jalankan `testJiraConnection` dengan PAT yang diketik sebelum `jiraCredentials.save`; gagal tidak menulis apa pun, input dipertahankan, snackbar alasan; berhasil menyimpan dan menampilkan "PAT saved and locked". Pastikan Replace mempertahankan PAT lama sampai PAT baru lulus, input nonaktif dan tombol loading selama proses. Di `ConfluenceSettingsCard.tsx` pertahankan `validateAndStorePat` (tes dulu baru simpan) dan tambah keterangan "PAT diuji dulu sebelum disimpan" di kedua kartu (locale `profile.ts` id/en identik). Ekstrak keputusan simpan Jira ke fungsi murni/ber-dependensi yang dapat diuji (`validateAndStoreJiraPat(deps, pn, token)` di `services/`), dengan tes: gagal tidak memanggil save, berhasil memanggil save sekali, PAT kosong ditolak. Tes sumber untuk Confluence (tes sebelum simpan). `LoginScreen.tsx` dan berkas terkunci tidak diubah.
    - _Requirements: 50.1, 50.2, 50.3, 50.4, 50.5, 50.6, 50.7_

- [x] 51. Verifikasi perbaikan Part 3 (Requirement 44 sampai 50)
  - _Requirements: 44.6, 50.7_
  - [x] 51.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 45.2, 47.2, 48.1, 49.1, 50.1_
    - _Requirements: 44.6, 50.7_

- [x] 52. Form project dan test case manual: label, tombol, field Jira link
  - _Requirements: 51.1, 51.2, 51.3, 51.4, 51.5_
  - [x] 52.1 Ubah label epic menjadi "Jira Xray Epic" (id dan en, kunci `sc.new.epic` di `i18n/locales/scenario.ts`, plus pesan wajib diisi di `i18n/messages.ts`/`utils/jiraEpicLink.ts` dan teks `sc.run.jiraNoEpic`/`sc.jira.syncSkipped` yang menyebut label lama; teks Profile `prof.disc.*` tidak diubah). Buat label tombol "Simpan ke Draft"/"Save to Draft" di `NewProjectScreen.tsx` penuh tanpa terpotong (tombol lebar penuh atau baris sendiri, bukan dua kolom sempit). Hapus label, field, placeholder, dan pesan galat "Jira link (optional)" dari form test case di `ScenarioEditorScreen.tsx` (kunci `sc.editor.jira`, `sc.editor.jiraPh`), tetapi pertahankan nilai `jiraKey` TC yang sudah ada saat Ubah (state tetap diisi dari `tc.jiraKey` dan diteruskan saat simpan) dan tampilan Tag key Jira Test di detail TC. Perbarui tes yang ada (editor, newProject, i18n, copy) dan tambah tes sumber: field Jira link tidak ada di form, jiraKey lama dipertahankan saat Ubah, label tombol tidak dalam dua kolom `flex: 1` sempit.
    - _Requirements: 51.1, 51.2, 51.3, 51.4, 51.5_
  - [x] 52.2 Tindak lanjut 52.1: (a) di `store/scenario.ts` `normalizeTestCase`, terima juga key Jira bentuk lama (`isLegacyJiraKey` dari `utils/jiraLink`, seperti `workspaceStorage`) agar TC lama dengan `jiraKey` berupa kunci polos tetap dapat disimpan saat Ubah; (b) ganti teks 'Link epic Jira bukan issue bertipe Epic' di `store/scenarioJira.ts` (dan terjemahan di `i18n/messages.ts` bila ada) menjadi memakai "Jira Xray Epic", serta sesuaikan komentar yang menyebut label lama. Perbarui dan tambah tes (TC dengan key bentuk lama tersimpan saat Ubah, tautan baru yang tidak valid tetap ditolak).
    - _Depends on: 52.1_
    - _Requirements: 51.1, 51.4, 51.5_

- [x] 53. Satu test case terbuka dalam satu waktu
  - _Requirements: 52.1, 52.2, 52.3, 52.4, 52.5_
  - [x] 53.1 Tambah fungsi murni `toggleOpenId(current: string | null, id: string): string | null` (membuka id, menutup bila sama, tutup yang lain) di `utils/` (mis. `utils/accordion.ts`) dengan tes properti fast-check (paling banyak satu terbuka, idempoten dua kali ketuk = kembali, tidak mengubah masukan). Pakai di `ScenarioEditorScreen.tsx` (termasuk `openEdit` menjadikan TC yang diubah satu-satunya yang terbuka), `ScenarioReviewScreen.tsx`, `ScenarioRunScreen.tsx` (ganti `openIds` Set; pastikan hasil, catatan, dan evidence tetap di state induk saat TC ditutup), dan `RunCard.tsx` (detail project di Workspace). Ganti state `openIds` menjadi `openId` di semua layar; komponen dropdown (`ScenarioTcDropdown`, `RunTestCaseDropdown`, `TcDropdown`) tetap menerima `expanded` dan `onToggle`. Perbarui tes yang ada dan tambah tes sumber untuk keempat layar.
    - _Depends on: 52.1_
    - _Requirements: 52.1, 52.2, 52.3, 52.4, 52.5_

- [x] 54. Detail tiket defect: field berlabel yang rapi
  - _Requirements: 53.1, 53.2, 53.3, 53.4, 53.5_
  - [x] 54.1 Buat komponen bersama `ReadOnlyField` (label di atas, kotak berbingkai dengan border dan sudut membulat, latar sesuai tema, teks `selectable`, nilai kosong "-", dukungan konten kustom seperti Tag, tinggi menyesuaikan untuk teks multi-baris, label aksesibilitas) di `components/defect/`, dan susun ulang `DefectTicketDetailModal.tsx`: key dan tombol "Lihat Tiket di Jira", Judul penuh, Status dan Priority berdampingan, Squad, Demand, Working Months, Assignee dan Reporter berdampingan, Created dan Updated berdampingan, Description, Lampiran, dengan baris berdampingan membungkus ke satu kolom pada layar sempit (`flexWrap` dan `minWidth`). Tambah kunci locale `defect.detail.titleField` dan `defect.detail.status` (id dan en identik) di `i18n/locales/defectTicketDetail.ts`. Keadaan memuat, galat, noPat, penampil lampiran, dan pembersihan cache tidak berubah. Perbarui tes yang ada (detail modal) dan tambah tes sumber untuk komponen field dan susunan.
    - _Requirements: 53.1, 53.2, 53.3, 53.4, 53.5_

- [x] 55. Verifikasi perbaikan Part 3 (Requirement 51 sampai 53)
  - _Requirements: 51.5_
  - [x] 55.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 52.2, 53.1, 54.1_
    - _Requirements: 51.5_

- [x] 56. Komponen dialog konfirmasi bersama
  - _Requirements: 54.1, 54.2, 54.4_
  - [x] 56.1 Buat `components/ConfirmDialog.tsx` (Modal transparan fade `statusBarTranslucent`, latar `c.overlay`, kartu `c.surface` dengan border dan `radius.xl`, judul header, pesan, tombol Batal secondary kiri dan konfirmasi primary atau danger kanan, `busy`, `accessibilityViewIsModal`, back sistem = Batal, haptic warning untuk danger) mengikuti `SendAllConfirmDialog.tsx` dan `HapusDialog.tsx`, serta hook `components/useConfirmDialog.tsx` yang mengembalikan `{ confirm(spec), dialog }` dengan `spec = { title, message, confirmLabel, cancelLabel, tone, onConfirm, onCancel? }` (pemanggil merender `{dialog}` di dalam modal yang sama). Fungsi murni untuk menyusun spec dari `Alert.alert`-style (mis. `confirmSpec`) bila membantu. Tes sumber dan tes murni.
    - _Requirements: 54.1, 54.2, 54.4_

- [x] 57. Ganti Alert.alert di Defect Tracker dengan dialog aplikasi
  - _Requirements: 54.3, 54.5_
  - [x] 57.1 Ganti semua `Alert.alert` di `DefectTicketModal.tsx` (Cancel pembuatan tiket, selesai/keluar halaman hasil, keluar Generate Defect Ticket), `DraftTicketFormModal.tsx` (keluar form draft), dan `utils/draftDeleteDialog.ts` beserta pemakainya (hapus draft) dengan `useConfirmDialog`, tanpa mengubah teks i18n dan perilaku Batal/konfirmasi. Perbarui tes yang menegaskan `Alert`.
    - _Depends on: 56.1_
    - _Requirements: 54.3, 54.5_
  - [x] 57.2 Ganti `Alert.alert` di `TicketActionHost.tsx` (hapus tiket Jira) dan `DefectTicketEditModal.tsx` (keluar form Update) dengan `useConfirmDialog` (hapus memakai tone danger). Perbarui tes.
    - _Depends on: 56.1_
    - _Requirements: 54.3, 54.5_
  - [x] 57.3 Ganti `Alert.alert` di `DefectDraftList.tsx`, `DefectReviewStep.tsx`, dan `DefectWizard.tsx` dengan `useConfirmDialog`. Perbarui tes.
    - _Depends on: 56.1_
    - _Requirements: 54.3, 54.5_

- [x] 58. Tombol Add Filter nonaktif tanpa data
  - _Requirements: 55.1, 55.2, 55.3_
  - [x] 58.1 Tambah fungsi murni `filterEnabled({ querying, chartLoaded, chartError, total, filterActive, searchActive })` di `utils/defectTracker.ts` (nonaktif bila tidak ada data yang dapat dicari, atau total 0 tanpa filter dan tanpa pencarian aktif setelah pemuatan sukses; aktif bila filter atau pencarian aktif walau hasil kosong, atau saat galat) dan pakai di `HistoryScreen.tsx` untuk `disabled` tombol "Add Filter" (Create dan Generate tidak berubah). Tes murni, properti fast-check, dan tes sumber.
    - _Requirements: 55.1, 55.2, 55.3_

- [x] 59. Verifikasi perbaikan Part 3 (Requirement 54 dan 55)
  - _Requirements: 54.5, 55.3_
  - [x] 59.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, STATE_VERSION tetap 2, berkas terkunci (termasuk `LoginScreen.tsx`) dan `package.json` tidak berubah, tidak ada berkas sementara di repo.
    - _Depends on: 57.1, 57.2, 57.3, 58.1_
    - _Requirements: 54.5, 55.3_

## Notes

- Revisi terbaru (task 15 sampai 18) menggantikan alur Defect_Wizard di layar; impor CSV dan link spreadsheet ditunda. Task 14 (build APK) tidak terpengaruh.
- Build APK rilis (task 14): keystore dibuat dan dijaga user di luar repo. Agen hanya menyiapkan plugin, skrip, dan dokumen; agen tidak membuat keystore dan tidak mengisi password.
- Nilai Jira (`listJql`, `extraFields`, `priorityMap`) diisi user di `constants/defectJira.ts` setelah implementasi. Sampai terisi, tabel dan grafik menampilkan pesan konfigurasi dan pembuatan tiket tidak dikirim.
- Asumsi: PN dipakai sebagai nama pengguna Jira, dan grafik memakai paling banyak 100 tiket terbaru (lihat requirements, Asumsi).
- Build APK dikerjakan user. Perilaku di perangkat belum diuji sampai build.

## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5", "2.1", "3.2"] },
    { "id": 1, "tasks": ["2.2", "2.3", "3.1", "4.1", "4.2", "4.3"] },
    { "id": 2, "tasks": ["5.0"] },
    { "id": 3, "tasks": ["5.1", "5.2"] },
    { "id": 4, "tasks": ["6.1"] },
    { "id": 5, "tasks": ["6.2"] },
    { "id": 6, "tasks": ["7.1"] },
    { "id": 7, "tasks": ["8.1"] },
    { "id": 8, "tasks": ["8.2", "8.3", "9.1"] },
    { "id": 9, "tasks": ["11.1", "11.2", "11.3", "11.5"] },
    { "id": 10, "tasks": ["11.4"] },
    { "id": 11, "tasks": ["12.1"] },
    { "id": 12, "tasks": ["12.2"] },
    { "id": 13, "tasks": ["13.1"] },
    { "id": 14, "tasks": ["14.1"] },
    { "id": 15, "tasks": ["14.2"] },
    { "id": 16, "tasks": ["14.3"] },
    { "id": 17, "tasks": ["14.4"] },
    { "id": 18, "tasks": ["15.1", "16.1", "16.2"] },
    { "id": 19, "tasks": ["15.2", "16.3"] },
    { "id": 20, "tasks": ["17.1"] },
    { "id": 21, "tasks": ["17.2"] },
    { "id": 22, "tasks": ["17.3"] },
    { "id": 23, "tasks": ["18.1"] },
    { "id": 24, "tasks": ["19.1"] },
    { "id": 25, "tasks": ["19.2"] },
    { "id": 26, "tasks": ["19.3"] },
    { "id": 27, "tasks": ["20.1", "20.3"] },
    { "id": 28, "tasks": ["20.2"] },
    { "id": 29, "tasks": ["21.1"] },
    { "id": 30, "tasks": ["22.1", "22.2"] },
    { "id": 31, "tasks": ["22.3"] },
    { "id": 32, "tasks": ["22.4"] },
    { "id": 33, "tasks": ["23.1"] },
    { "id": 34, "tasks": ["24.1", "25.2", "26.1"] },
    { "id": 35, "tasks": ["24.2", "26.2"] },
    { "id": 36, "tasks": ["25.1"] },
    { "id": 37, "tasks": ["25.3", "26.3"] },
    { "id": 38, "tasks": ["27.1"] },
    { "id": 39, "tasks": ["28.1", "31.1"] },
    { "id": 40, "tasks": ["28.2", "29.1"] },
    { "id": 41, "tasks": ["30.1"] },
    { "id": 42, "tasks": ["32.1"] },
    { "id": 43, "tasks": ["33.1", "34.1"] },
    { "id": 44, "tasks": ["33.2", "35.1"] },
    { "id": 45, "tasks": ["35.2"] },
    { "id": 46, "tasks": ["35.3"] },
    { "id": 47, "tasks": ["36.1"] },
    { "id": 48, "tasks": ["36.2"] },
    { "id": 49, "tasks": ["37.1"] },
    { "id": 50, "tasks": ["38.1", "39.1"] },
    { "id": 51, "tasks": ["40.1"] },
    { "id": 52, "tasks": ["41.1", "42.1"] },
    { "id": 53, "tasks": ["42.2"] },
    { "id": 54, "tasks": ["43.1"] },
    { "id": 55, "tasks": ["44.1"] },
    { "id": 56, "tasks": ["44.2"] },
    { "id": 57, "tasks": ["45.1", "46.1", "47.1", "48.1"] },
    { "id": 58, "tasks": ["45.2", "47.2", "49.1", "50.1"] },
    { "id": 59, "tasks": ["51.1"] },
    { "id": 60, "tasks": ["52.1", "54.1"] },
    { "id": 61, "tasks": ["52.2", "53.1"] },
    { "id": 62, "tasks": ["55.1"] },
    { "id": 63, "tasks": ["56.1", "58.1"] },
    { "id": 64, "tasks": ["57.1", "57.2", "57.3"] },
    { "id": 65, "tasks": ["59.1"] }
  ]
}
```
