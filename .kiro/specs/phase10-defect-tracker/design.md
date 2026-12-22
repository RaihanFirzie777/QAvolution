# Design Document: Phase 10 Part 3, Defect Tracker

## Overview

Halaman Defect Tracker (`src/screens/HistoryScreen.tsx`) berisi tombol "Buat defect", daftar draft Defect_Group, filter, grafik, dan tabel tiket Jira. Revisi ini mengganti dua modal lama (`DefectFormModal`, `DefectImportModal`) dan field SIT di Detail project dengan satu Defect_Wizard tiga langkah (Info, Review, Kirim), mengikuti pola Create Project. Kelompok defect tidak terikat project Workspace.

Logika murni dipisah dari UI agar bisa diuji. Tidak ada paket baru: grafik memakai `react-native-svg`, impor memakai `csvParser`, `csvFilePicker`, `spreadsheetFetch`, dan Jira memakai `jiraClient`.

### Keputusan utama

- **Defect_Group sebagai unit.** Satu kelompok = judul + SIT_Task + daftar defect. Filter, draft, dan pengiriman bekerja per kelompok (keputusan user 1=a, 3=a).
- **Draft disimpan otomatis.** Kelompok dibuat saat langkah Info selesai, dan setiap perubahan Review tersimpan. Back dari Review tidak kehilangan data.
- **Pakai ulang yang sudah ada.** `defectImport`, `defectImportFlow` (bagian yang masih cocok), `defectDraft`, `jiraIssueLink`, `jiraClient.createDefectIssues/addAttachment/searchIssues`, `DefectCharts`, `DefectIssueTable`, `ProjectFilter` (diganti label), dan `expoScreenshotDownloadPort`.
- **Hapus yang tidak dipakai.** `SitTaskField`, `sitTaskDecision` (logika dipindah ke langkah Info), `DefectFormModal`, `DefectImportModal`, `defectForm` (bagian yang tidak terpakai), `Project.sitTaskKey/sitTaskTitle`, `setProjectSit`, `defects` di state, `defectScope.projectFilterOptions` versi project.

## Architecture

```mermaid
flowchart TD
  H[HistoryScreen] --> B[Buat defect]
  H --> DL[DefectDraftList]
  H --> F[DefectGroupFilter]
  H --> C[DefectCharts]
  H --> T[DefectIssueTable]
  B --> W[DefectWizard]
  DL --> W
  W --> I[Langkah Info]
  W --> R[Langkah Review]
  W --> K[Langkah Kirim]
  I -->|getIssue| J[(Jira)]
  I -->|pickCsvText / fetchSpreadsheetCsv| P[defectImport]
  K -->|createDefectIssues + addAttachment| J
  C -->|searchIssues 100| J
  T -->|searchIssues paging| J
  W --> S[(store.defectGroups)]
```

## Components and Interfaces

### Modul murni (utils)

- `utils/defectGroup.ts` (baru)
  - `type DefectGroupStatus = 'draft' | 'partial' | 'sent'`
  - `type DefectGroup = { id; title; sitTaskKey; sitTaskTitle; source: 'manual' | 'csv' | 'link'; createdAt; updatedAt; defects: DefectDraft[] }`
  - `groupStatus(group)`: `sent` bila semua defect punya key dan ada minimal satu defect, `partial` bila sebagian, selain itu `draft`.
  - `newGroup({ title, sitTaskKey, sitTaskTitle, source, defects, now, id })`.
  - `addBlankDefect(group, today)`: Defect ID `nextDefectId` di dalam kelompok.
  - `updateDefectInGroup(group, defectId, patch)`, `removeDefectFromGroup(group, defectId)` (ditolak bila defect punya key).
  - `defectReadiness(draft, today)`: `'ready' | 'incomplete' | 'created'` dengan alasan (`pn`, `description`, `date`).
  - `isValidPn(text)`: hanya angka, 5 sampai 12 digit (A3).
  - `canProceedToSend(group)`, `pendingDefects(group)` (belum punya key), `pnBreakdown(group)` (jumlah per PN untuk ringkasan).
  - `draftGroups(groups)` (draft dan partial, terbaru dahulu), `canDeleteGroup(group)` (tidak ada key).
- `utils/defectWizard.ts` (baru)
  - `type WizardStep = 'info' | 'review' | 'send'`
  - `canContinueInfo({ title, sitInput, source, sourceReady })`.
  - `wizardBack(step, busy)`: `send -> review`, `review -> close`, `info -> close`, dan `stay` saat busy (Req 11.2, 11.3). Judul dan SIT diubah dari langkah Review (Req 12.5), jadi Review tidak kembali ke Info.
  - `decideSitLookup(result)`: pindahan logika `sitTaskDecision.decideSitSave` (galat jaringan, PAT, tidak ditemukan, sub-task).
  - `importToDefects(imported, today)`: `ImportedDefect[]` menjadi `DefectDraft[]`, mengisi Defect ID kosong, menandai ganda (pertama dipertahankan), PN awal hanya bila `isValidPn`, nilai lain menjadi `assigneeNote` (Req 4.6, 4.7).
- `utils/defectGroupScope.ts` (menggantikan `defectScope.ts`)
  - `groupFilterOptions(groups)`: kelompok dengan minimal satu key, terbaru dahulu, label `judul · KEY`.
  - `buildGroupScopeJql(groups, filter, extraJql)`: `parent = KEY` atau `parent in (...)`, ditambah `listJql` dengan `AND`, `ORDER BY` dipindah ke akhir, `null` bila tidak ada kelompok bertiket.
  - `resolveGroupFilter(filter, options)`: kembali ke `'all'` bila pilihan tidak ada.
- Tetap dipakai: `defectDraft.ts` (tambah field `assigneeNote?`, `attachmentNote?`, `screenshotUrl?`; hapus `projectId` dan `sitTaskKey` dari draft karena ada di kelompok), `defectImport.ts`, `defectCharts.ts`, `pagination.ts`, `defectIssueRow.ts`, `jiraIssueLink.ts`, `defectTracker.ts` (`defectPageStatus` memakai "ada kelompok bertiket" sebagai ganti "ada SIT").

### Store

- `AppState.defectGroups?: DefectGroup[]` (opsional, pola `sprintRanges`), dibaca lewat `defectGroupsOf(state)`.
- Aksi di `StoreProvider`: `saveDefectGroup(group)` (upsert dan `updatedAt`), `deleteDefectGroup(id)` (hanya bila `canDeleteGroup`), `markDefectCreated(groupId, defectId, jiraKey)`, `markDefectAttachment(groupId, defectId, ok)` (kosongkan `screenshotUri` bila ok, isi `attachmentNote` bila gagal), `applyJiraStatuses(rows)` (lintas kelompok).
- Normalisasi: `defectGroups` yang bukan array menjadi tidak ada, entri rusak dibuang. Kunci lama `defects` dibuang saat dibaca tanpa galat (Req 10.5). `STATE_VERSION` tetap 2.
- Dihapus: `defects`, `addDefect`, `updateDefect`, `setProjectSit`, `Project.sitTaskKey/sitTaskTitle`.

### Jira

Tidak ada endpoint baru. `createDefectIssues` dipanggil dengan `parentKey = group.sitTaskKey`, satu defect per panggilan agar progres dan pengunduhan lampiran URL per defect bisa dikendalikan (pola `DefectImportModal` yang sekarang). `getIssue` dipakai di langkah Info.

### UI

- `components/defect/DefectWizard.tsx`: layar penuh (overlay) dengan header langkah (Info, Review, Kirim). Props: `visible`, `personalNumber`, `groupId?` (lanjut draft), `onClose(changed)`. `BackGuard` + `useBackClosable` dan `setOperationBusy('defect')` mengikuti pola modal lama.
- `components/defect/DefectInfoStep.tsx`: Judul, Link SIT, tiga pilihan sumber (pola kartu sumber di Create Project), tombol pilih CSV atau field link, "Lanjut".
- `components/defect/DefectReviewStep.tsx`: penanda "Defect n dari N", pager Sebelumnya/Berikutnya, chip daftar ringkas dengan tanda status, form satu defect (Defect ID, tanggal via `CalendarPicker`, Descriptions, Severity chip, PN, Screen Capture galeri atau URL), Tambah defect, Hapus defect, ubah judul/SIT bila belum ada tiket, "Lanjut ke kirim".
- `components/defect/DefectSendStep.tsx`: ringkasan, jumlah per PN, "Buat semua tiket", progres, pesan galat dengan Defect ID, "Coba lagi", ringkasan akhir dengan tautan key.
- `components/defect/DefectDraftList.tsx`: kartu kelompok draft (judul, SIT, n defect, m dibuat, tanggal), ketuk untuk lanjut, hapus dengan konfirmasi.
- `components/defect/ProjectFilter.tsx` diganti nama menjadi `DefectGroupFilter.tsx` dengan opsi "Semua" dan kelompok.
- `HistoryScreen`: menyambungkan semua di atas, `refreshKey` naik saat wizard ditutup dengan perubahan.
- `ProjectDetailScreen`: pemasangan `SitTaskField` dihapus, kembali seperti sebelum fase ini.

## Data Models

```ts
type DefectDraft = {
  defectId: string;            // DF-NN, unik per kelompok
  detectedDate: string;        // YYYY-MM-DD, '' bila belum valid
  closedDate: string | null;
  description: string;
  severity: Severity;
  assigneePn: string;          // '' sampai diisi
  assigneeNote?: string;       // nilai Assigned to dari sheet yang bukan PN
  screenshotUri: string | null;   // berkas lokal dari galeri
  screenshotUrl?: string;         // URL dari sheet
  attachmentNote?: string;        // catatan lampiran gagal
  jiraKey: string | null;
  jiraStatus: string | null;
  createdAt: string;
};

type DefectGroup = {
  id: string;
  title: string;
  sitTaskKey: string;
  sitTaskTitle: string;
  source: 'manual' | 'csv' | 'link';
  createdAt: string;
  updatedAt: string;
  defects: DefectDraft[];
};
```

## Error Handling

- Langkah Info: galat SIT dari `decideSitLookup`, galat sumber dari `pickCsvText`, `fetchSpreadsheetCsv`, dan `DEFECT_IMPORT_MESSAGES` (kolom kurang). Kelompok belum dibuat bila ada galat.
- Langkah Review: galat per defect tampil di field dan di chip daftar. Tidak ada request Jira.
- Langkah Kirim: galat `createDefectIssues` dipetakan ke pesan PAT, PN tidak ditemukan, parent atau sub-task, field wajib, jaringan, disertai Defect ID. Key yang sudah dibuat tersimpan lewat `markDefectCreated` di `onCreated`. Lampiran gagal hanya mengisi `attachmentNote`.
- Konfigurasi kosong (`priorityMap`, `issueTypeName`): tombol kirim nonaktif dengan pesan.

## Testing Strategy

- Tes murni dan properti fast-check (minimal 100 iterasi) untuk `defectGroup`, `defectWizard`, dan `defectGroupScope`. Tes contoh untuk alur back dan pemetaan galat SIT.
- Tes store: state lama tanpa `defectGroups` dibaca kosong, `defects` lama diabaikan, round trip simpan dan baca kelompok.
- Tes sumber ringan untuk komponen (kunci i18n ada di id dan en, `SitTaskField` tidak lagi dipakai di `ProjectDetailScreen`, wizard memakai `useBackClosable`).
- Tes klien Jira yang sudah ada tetap lulus.

## Revisi: Buat Tiket Temuan (satu tiket per form) dan back ke Dashboard

### Back menu utama (Requirement 16)
`navigation/backAction.ts`: aksi `goPreviousTab` dihapus. `resolveBackAction` mengembalikan `closeTopOverlay` bila ada overlay, `closeProjectDetail` bila Detail project terbuka, `goDashboard` untuk tab Workspace, Defect Tracker, dan Profil, serta `openLogout` di Dashboard. `MainTabNavigator` berhenti memakai `tabHistory` (state, ref, `goTab`, `goPreviousTab`), dan `ScenarioFlow.onClose` tetap ke tab asal alur. `navigation/tabHistory.ts` dan tesnya dihapus.

### Form satu tiket (Requirement 17)
- `components/defect/DefectTicketModal.tsx`: modal layar penuh dengan `BackGuard` + `useBackClosable`, `setOperationBusy('defect')`, konfirmasi keluar. Menggantikan `DefectWizard` di `HistoryScreen`.
- `components/defect/AssigneePicker.tsx`: input PN dengan jeda 400 ms, hasil berupa nama lengkap dan PN, pilihan terpilih tampil sebagai nama lengkap.
- `utils/defectTicket.ts` (murni): `type TicketForm`, `emptyTicketForm(defaults)`, `validateTicketForm(form, sitOk, config)`, `canSubmitTicket`, `buildTicketRequest(form, sit, config)` (Summary, Description, Priority hasil `priorityOptions`, field Squad `{ value }`, assignee `name`, `parentKey`), `resetAfterCreate(form)` (mempertahankan Task SIT), `ticketFailureMessage(error)`, `isImageAsset(asset)`, `canAddAttachment(count)` (maks 5).
- `utils/defectTicketGroup.ts` (murni): `attachTicketToGroup(groups, sit, key, now, id)` mengembalikan kelompok baru atau kelompok lama dengan `DefectDraft` ber-key (Defect ID `DF-NN` berikutnya, Descriptions = Summary), memakai `defectGroup.ts`. Dipakai agar `groupFilterOptions` dan `buildGroupScopeJql` tetap bekerja tanpa perubahan.
- `jiraClient.searchUsers({ query })` -> `GET /rest/api/2/user/search?username=<q>&maxResults=10` mengembalikan `{ name, displayName }[]`, tanpa throw, PAT tidak bocor.
- `jiraClient.createDefectIssue` sudah mendukung `parentKey`, `priorityName`, `assigneePn`, dan `extraFields`. Field Squad dikirim lewat `extraFields` hasil `buildTicketRequest`; `assigneePn` opsional (tidak mengirim `assignee` bila kosong); `addAttachment` dipanggil per gambar.
- `constants/defectJira.ts`: tambah `DEFECT_PRIORITY_OPTIONS` (label ke nama Jira), `DEFECT_SQUAD_FIELD_ID`, `DEFECT_SQUADS = ['Ace','Dawn','Crepes','Loki','Evos']`, bawaan Medium dan Dawn. `priorityMap` lama (Severity) dihapus dari jalur form ini bila tidak lagi dipakai.
- `HistoryScreen`: tombol "Buat Tiket Temuan" membuka `DefectTicketModal`; `DefectWizard` dan `DefectDraftList` tidak dipasang. Filter (`DefectGroupFilter`), grafik, dan tabel tetap, sumbernya Defect_Group hasil `attachTicketToGroup`.
- i18n baru: `i18n/locales/defectTicket.ts` (prefix `defect.ticket.`), `defect.page.create` diubah menjadi "Buat Tiket Temuan" / "Create Defect Ticket".

## Correctness Properties

### Property 1: Status kelompok mengikuti key

*For any* Defect_Group, `groupStatus` adalah `sent` tepat ketika kelompok berisi minimal satu defect dan semua defect punya key, `partial` ketika sebagian (bukan nol, bukan semua) punya key, dan `draft` ketika tidak ada yang punya key.

**Validates: Requirements 6.7, 12.1, 12.4**

### Property 2: Defect ID unik di dalam kelompok

*For any* daftar `ImportedDefect` dan rangkaian operasi `addBlankDefect`, Defect ID di dalam kelompok hasil selalu unik, Defect ID dari file yang tidak ganda dipertahankan, dan Defect ID otomatis berbentuk `DF-NN` lebih besar dari Defect ID terbesar sebelumnya.

**Validates: Requirements 4.6, 5.4**

### Property 3: PN awal hanya dari nilai PN

*For any* nilai kolom Assigned to, `importToDefects` mengisi `assigneePn` tepat ketika `isValidPn(nilai)` benar, dan selain itu `assigneePn` kosong dan `assigneeNote` berisi nilai yang sudah di-trim (bila tidak kosong).

**Validates: Requirements 4.7**

### Property 4: Siap kirim setara dengan semua defect siap

*For any* Defect_Group, `canProceedToSend` benar tepat ketika ada minimal satu defect tanpa key dan setiap defect tanpa key memiliki `defectReadiness` `ready`.

**Validates: Requirements 5.5, 5.7**

### Property 5: Defect ber-key tidak dikirim ulang dan tidak bisa dihapus

*For any* Defect_Group, `pendingDefects` tidak memuat defect yang punya key, dan `removeDefectFromGroup` tidak mengubah kelompok ketika defect yang dituju punya key.

**Validates: Requirements 5.4, 6.4, 12.3**

### Property 6: JQL filter hanya memuat SIT yang tepat

*For any* kumpulan Defect_Group dan pilihan filter, `buildGroupScopeJql` mengembalikan `null` tepat ketika tidak ada kelompok bertiket. Bila tidak `null`, setiap key di klausa `parent` adalah SIT_Task dari kelompok bertiket, tanpa duplikat, dan untuk filter satu kelompok hanya memuat SIT_Task kelompok itu.

**Validates: Requirements 13.2, 13.3**

### Property 7: Back tidak bergerak saat sibuk

*For any* langkah wizard, `wizardBack(step, true)` mengembalikan `stay`, dan `wizardBack(step, false)` mengembalikan `review` untuk Kirim serta `close` untuk Review dan Info.

**Validates: Requirements 11.2, 11.3**
