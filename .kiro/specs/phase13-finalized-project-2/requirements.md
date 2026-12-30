# Requirements Document

## Introduction

Phase 13 Finalized Project Part 2 meringkas Detail Project dan menambah pencarian, filter, serta mode read-only di Continue Testing QAvolution (Expo SDK 58, React Native 0.88, TypeScript).

1. **Detail Project**: breadcrumb dihapus; menu ⋮ di header membuka Sheet_Aksi_Proyek (Mark as done, Preview SC Page, Share Project & Code, Hapus project); kartu ringkasan tetap; tombol "Continue testing" tunggal selebar penuh (tidak tampil untuk Completed); tiga chip (Jira, Set, Collaborators) yang masing-masing membuka bottom sheet; Recent Activity (3 TC terakhir diubah) untuk In Progress; kartu Test Cases (4 TC teratas dan "View all test results") untuk Completed.
2. **Continue Testing**: ikon pencarian di header, chip filter status dengan jumlah, titik warna status pada baris TC, pembukaan langsung ke satu TC (`focusTcId`), dan mode read-only untuk project Completed.
3. **Bottom sheet**: latar gelap muncul dengan fade, hanya sheet yang naik dari bawah.

Keputusan user: Recent Activity membuka Continue Testing yang bisa diedit dengan TC itu terbuka (1=a); Hapus pindah ke Sheet_Aksi_Proyek dan aksi nonaktif menampilkan alasan singkat (2=a); read-only hanya untuk melihat, mencari, dan memfilter (3=a).

Penomoran requirement dilanjutkan dari Phase 13 Part 1 (terakhir Requirement 81). Tanpa backend dan tanpa paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Semua jalur relatif terhadap `QAvolution/src`.

## Glossary

- **Detail_Project**: `screens/ProjectDetailScreen.tsx`.
- **Continue_Testing**: `screens/scenario/ScenarioRunScreen.tsx`.
- **Sheet_Aksi_Proyek**: `components/project/ProjectActionsSheet.tsx`.
- **Kerangka_Sheet**: `components/FilterSheetFrame.tsx`.
- **Baris_Aksi_Sheet**: `components/project/SheetActionRow.tsx`.
- **Chip_Project**: `components/project/ProjectChips.tsx`.
- **Aktivitas_Terbaru**: `components/project/RecentActivityList.tsx`.
- **Kartu_Test_Case**: `components/project/TestCasesCard.tsx`.
- **Waktu_Aktivitas**: `activityTimeOf(entry)` di `utils/recentActivity.ts`.
- **Filter_Status**: `TcStatusFilter` di `utils/tcFilter.ts` (`all`, `notYet`, `pass`, `fail`, `blocked`).
- **Mode_Baca**: Continue_Testing untuk project `Completed`.
- **Berkas_Terkunci**: `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`.
- **Tes_Sumber**: tes Jest yang membaca isi berkas sumber dan memeriksa string atau pola.

## Requirements

### Requirement 82: Header dan tata letak Detail Project

**User Story:** Sebagai tester, saya ingin Detail Project ringkas, supaya informasi penting terlihat tanpa menggulir.

#### Acceptance Criteria

82.1. THE Detail_Project SHALL tidak menampilkan Breadcrumb.
82.2. THE AppBar Detail_Project SHALL menampilkan IconButton `ellipsis-vertical` (label `pd.more`) di slot kanan, dibungkus `CoachTarget pd.more`, yang membuka Sheet_Aksi_Proyek.
82.3. THE Tag status SHALL bertone `ok` dengan label `pd.status.completed` untuk Completed, `warn` untuk Approved, dan `neutral` untuk Draft.
82.4. THE teks persen eksekusi kartu ringkasan SHALL berwarna `c.ok` saat persen 100.
82.5. THE Detail_Project SHALL menampilkan Button primary selebar penuh `sc.draft.continueTesting` (run) atau `sc.draft.continue` (editor) di `CoachTarget pd.continue`, dan tidak menampilkannya untuk Completed atau tanpa `onContinue`.
82.6. THE urutan blok SHALL: Tag, SharedSyncBar, kartu ringkasan, tombol Continue, Chip_Project, kartu permintaan hapus, lalu Aktivitas_Terbaru (Approved) atau Kartu_Test_Case (Completed). Draft tidak menampilkan keduanya.
82.7. THE Detail_Project SHALL tidak lagi merender ContinueSplitButton, ProjectJiraSection, RunTcList, CollaboratorList inline, dan tombol Hapus di bawah halaman.

### Requirement 83: Chip dan bottom sheet Detail

**User Story:** Sebagai tester, saya ingin Jira Task, Jira Test Set, dan Collaborators tampil sebagai chip ringkas yang membuka sheet berisi aksinya.

#### Acceptance Criteria

83.1. THE Chip_Project SHALL menampilkan chip "Jira" + key (atau "–"), chip "Set" + key Test Set (atau "–") hanya bila `showJiraTestSetRow(project)`, dan chip Collaborators (ikon `people`, jumlah, dan kode share untuk Pembuat) hanya bila `showCollaborators(project)`, dengan tinggi minimal 44.
83.2. THE sheet Jira Task SHALL menampilkan chip key di header, judul task, lalu Baris_Aksi_Sheet "Open in Jira" (tone primary), "Edit Jira Task", dan "Copy Jira Key"; tanpa key, teks `pd.jira.taskEmpty` dan baris "Tambah Jira Task".
83.3. THE sheet Jira Test Set SHALL menampilkan chip key di header, deskripsi `pd.testSet.desc`, lalu "Open Test Set in Jira" (primary) dan "Copy Test Set Key" untuk kind `link`; selain itu teks status dan baris `sc.run.jiraCreate` bila `showCreateButton` (loading, nonaktif tanpa session).
83.4. THE sheet Collaborators SHALL menampilkan kartu kode share (label `pd.collab.code`, kode, tombol Copy dan New, nonaktif saat busy) hanya untuk Pembuat, label `pd.collab.members`, lalu baris anggota (avatar inisial, nama, peran, "PN x • Edited SC waktu (nx)"), baris Others, dan footer editor terakhir.
83.5. WHEN baris Edit atau Tambah ditekan, THE sheet SHALL ditutup lalu JiraTaskDialog dibuka.
83.6. WHEN key disalin, THE Detail_Project SHALL menampilkan snackbar `pd.jira.keyCopied` atau `sc.run.copyFailed`.

### Requirement 84: Sheet Aksi Proyek

**User Story:** Sebagai tester, saya ingin semua aksi project di satu menu, termasuk Hapus.

#### Acceptance Criteria

84.1. THE Sheet_Aksi_Proyek SHALL menampilkan empat Baris_Aksi_Sheet satu baris: Mark as done (`checkmark`), Preview SC Page (`document-text-outline`), Share Project & Code (`arrow-redo-outline`), dan Hapus project (`trash-outline`, tone danger).
84.2. THE baris nonaktif SHALL tampil dengan opacity 0.5, `accessibilityState={{ disabled: true }}`, dan alasan `state.subKey` di bawah judul; baris aktif tanpa subjudul.
84.3. THE `projectActionStates` SHALL menambah `delete` yang aktif tepat bila project tidak terkunci, dengan alasan `pd.actions.delete.locked`.
84.4. WHEN Hapus ditekan, THE Detail_Project SHALL menutup sheet lalu membuka ChoiceDialog (Approved dengan SC Page) atau HapusDialog.

### Requirement 85: Aktivitas Terbaru dan Kartu Test Case

**User Story:** Sebagai tester, saya ingin langsung melihat TC yang terakhir diubah, atau ringkasan TC untuk project selesai.

#### Acceptance Criteria

85.1. THE `RunTestCaseResult` SHALL punya field opsional `updatedAt` (ISO) dan `updatedBy` (`{ pn, name }`).
85.2. THE `saveProjectDraft` SHALL mempertahankan field tambahan setiap entri.
85.3. WHEN state dimuat, THE `deserialize` SHALL membuang `updatedAt` yang bukan tanggal valid dan `updatedBy` yang bentuknya salah per entri, tanpa menolak state.
85.4. THE Waktu_Aktivitas SHALL bernilai `updatedAt` bila valid, selain itu `capturedAt` evidence terbaru, selain itu null.
85.5. THE `recentActivity(testCases, results, limit = 3)` SHALL mengembalikan paling banyak `limit` entri ber-waktu, urut waktu menurun dan nomor TC menaik bila waktu sama.
85.6. THE `relativeTimeParts(iso, now)` SHALL menghasilkan `now` (< 1 menit atau masa depan), `min`, `hour`, `day` (< 7 hari), `date`, atau null untuk ISO tidak valid.
85.7. THE Aktivitas_Terbaru SHALL menampilkan label `pd.activity.title`, lalu paling banyak 3 baris (label TC, "waktu • nama", chip status, chevron, tinggi minimal 56), atau `pd.activity.empty`; menekan baris memanggil `onContinue(projectId, 'run', tcId)`.
85.8. THE Kartu_Test_Case SHALL menampilkan header lipat `pd.tests.title` (`{done}/{total}`, terbuka bawaan), 4 TC teratas dengan chip status, dan tombol `pd.tests.viewAll`; menekan TC membuka run dengan `tcId`, tombol membuka run tanpa `tcId`.
85.9. WHEN status diubah atau evidence ditambah atau dihapus di Continue_Testing (bukan Mode_Baca), THE layar SHALL menstempel `updatedAt` dan `updatedBy` lewat `stampEntry`.

### Requirement 86: Continue Testing: fokus TC dan Mode_Baca

#### Acceptance Criteria

86.1. THE flow `run` SHALL menerima `focusTcId` dan Continue_Testing SHALL membuka TC itu saat pertama dirender serta menggulir ke sana.
86.2. WHILE project `Completed`, THE Continue_Testing SHALL menyembunyikan Open App, Done, field folder, Kirim Semua, pilihan status, tambah dan hapus evidence, serta Kirim per TC, dan menampilkan Tag `sc.run.readOnly`.
86.3. WHILE Mode_Baca, back SHALL langsung keluar tanpa pop-up perubahan belum terkirim.
86.4. THE evidence SHALL tetap bisa dibuka di Mode_Baca.

### Requirement 87: Continue Testing: pencarian dan filter

#### Acceptance Criteria

87.1. THE AppBar Continue_Testing SHALL menampilkan IconButton `search` yang membuka Input pencarian (`sc.run.search.ph`) dengan IconButton `close` yang menutup dan mengosongkan pencarian.
87.2. THE header SHALL menampilkan baris progress (bar, x/y, Open App, Done) dan chip Filter_Status dengan jumlah dari status layar.
87.3. THE `matchesTcQuery` SHALL cocok untuk nomor TC (`TC 04`, `TC04`, `04`, `4`) dan substring pada label, Function, Data test, Test step, dan Expected result tanpa membedakan huruf besar.
87.4. THE daftar SHALL memakai `filterTestCaseIds` dengan nomor TC asli; TC pertama yang tampil menjadi sasaran `run.tc`; daftar kosong menampilkan `sc.run.filter.empty` dan tombol Reset.
87.5. THE baris TC SHALL menampilkan titik status 8x8 (`c.ok`, `c.danger`, `c.warn`, `c.ink3`).
87.6. THE Kirim Semua SHALL tetap memakai semua TC.

### Requirement 88: Animasi bottom sheet

#### Acceptance Criteria

88.1. THE Kerangka_Sheet SHALL memakai Modal `animationType="none"`, backdrop dengan Animated opacity, dan sheet dengan Animated `translateY`, `useNativeDriver: true`.
88.2. WHEN `visible` menjadi false, THE Kerangka_Sheet SHALL menjalankan animasi tutup sebelum melepas konten.
88.3. WHILE Reduce Motion aktif, THE durasi animasi SHALL 0.
88.4. THE Kerangka_Sheet SHALL menerima `headerRight` dan `hideClose` opsional.
88.5. THE SyncConflictSheet SHALL memakai pola animasi yang sama.

### Requirement 89: Coachmark dan dokumentasi

#### Acceptance Criteria

89.1. THE tur `projectDetail` SHALL berisi `pd.summary`, `pd.continue`, `pd.more`, `pd.chips` (scroll), `pd.activity` (scroll).
89.2. THE tur `run` SHALL berisi `run.search`, `run.progress`, `run.tc` (scroll), `run.sendAll` (scroll).
89.3. THE `SCREEN_TOUR_VERSIONS` SHALL bernilai `{ projectDetail: 4, newProject: 2, run: 3 }`.
89.4. THE README SHALL menjelaskan perubahan tanpa data dummy dan kredensial.
89.5. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, tanpa hex di komponen baru, kunci i18n id dan en identik, dan tsc serta jest penuh lulus.
