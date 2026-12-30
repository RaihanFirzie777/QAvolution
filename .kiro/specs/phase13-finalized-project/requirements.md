# Requirements Document

## Introduction

Phase 13 Finalized Project merombak tampilan Detail Project (Workspace > project > detail) dan membersihkan halaman Continue Testing QAvolution (Expo SDK 58, React Native 0.88, TypeScript).

1. **Detail Project** disusun ulang menjadi empat blok utama berurutan: Kartu_Ringkasan_Run (progress bar bertumpuk, Pass/Fail/Blocked/Not yet/Total, "x% executed", "View in Confluence ↗"), Tombol_Split "Continue testing ▾" yang membuka Sheet_Aksi_Proyek (Mark as done, Preview SC Page, Share Project & Code), Section_Jira (Jira Task dan Jira Test Set), dan Collaborators desain baru (chip kode, salin, buat kode baru, avatar inisial).
2. **Continue Testing** (`screens/scenario/ScenarioRunScreen.tsx`) tidak lagi memuat card Confluence SC Page, Share, Collaborators, dan Jira Test Set. Yang tersisa: header (counter, Open App, Done, progress bar), Field_Folder selama project belum punya SC Page, sync bar, daftar TC, dan Kirim Semua.

Keputusan user: field folder tetap di Continue Testing hanya selama belum ada SC Page dan Jira Test Set pindah ke Detail (1=a); isi Detail lain tetap di bawah Collaborators (2=a); aksi yang tidak berlaku tampil nonaktif dengan alasan, project Completed memakai "Lihat aksi" (3=a); chip kode dan ikon hanya untuk Pembuat (1=a); konfirmasi Mark as done memakai ConfirmDialog aplikasi (2=a); tur coachmark ditulis ulang dan penanda dinaikkan versinya (3=a). Asumsi yang dipakai karena belum dijawab: hanya run terbaru yang ditampilkan (R1=a), progress bar bertumpuk (R2=a), Collaborators terbuka saat Detail dibuka (R3=a).

Penomoran requirement dilanjutkan dari Phase 12 Enhancement 2 (terakhir Requirement 72). Tanpa backend dan tanpa paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

## Glossary

- **Detail_Project**: layar `screens/ProjectDetailScreen.tsx`.
- **Continue_Testing**: layar `screens/scenario/ScenarioRunScreen.tsx`.
- **Progres_Project**: hasil `projectProgress(state, projectId)` (`total`, `pass`, `fail`, `blocked`, `notRecorded`).
- **Run_Terbaru**: `runs[0]` (run project terbaru, `newestFirst`) atau `previewRun` bila project belum punya run dan punya test case.
- **Kartu_Ringkasan_Run**: komponen `components/project/RunSummaryCard.tsx`.
- **Daftar_TC_Run**: komponen `components/project/RunTcList.tsx` (baris `TcDropdown` read-only).
- **Persen_Eksekusi**: `executedPercent(progress)` di `utils/projectSummary.ts`.
- **Aksi_Footer**: `runFooterAction(...)` di `utils/projectSummary.ts`.
- **Tombol_Split**: komponen `components/project/ContinueSplitButton.tsx`.
- **Sheet_Aksi_Proyek**: komponen `components/project/ProjectActionsSheet.tsx` di atas `FilterSheetFrame`.
- **Status_Aksi**: hasil `projectActionStates(...)` di `utils/projectActions.ts`.
- **Hook_Share**: hook `useShareProject` di `hooks/useShareProject.ts`.
- **Peran_Share**: hasil `shareRoleOf` (`creator`, `linked`, `none`).
- **Section_Jira**: komponen `components/project/ProjectJiraSection.tsx` berisi baris Jira Task (`components/ProjectJiraTaskRow.tsx`) dan Baris_Test_Set.
- **Baris_Test_Set**: baris Jira Test Set di Section_Jira, berisi chip key atau status dan tombol buat.
- **Daftar_Kolaborator**: komponen `components/CollaboratorList.tsx`.
- **Alat_Kode**: prop opsional `shareTools` Daftar_Kolaborator (`code`, `onCopy`, `onRotate`, `busy`).
- **Field_Folder**: field link folder Confluence di Continue_Testing (`sc.confluence.linkLabel`, Input folder, Notice galat folder).
- **Berkas_Coach**: `constants/coachSteps.ts`, `utils/coachmark.ts`, `i18n/locales/coachmark.ts`, dan berkas di `components/coach/`.
- **Berkas_Terkunci**: `src/constants/theme.ts`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, `src/screens/LoginScreen.tsx`.
- **Tes_Sumber**: tes Jest yang membaca isi berkas sumber lewat `fs.readFileSync` dan memeriksa string atau pola.

## Requirements

### Requirement 73: Kartu ringkasan run di Detail Project

**User Story:** Sebagai tester, saya ingin ringkasan hasil pengujian tampil paling atas di Detail Project, supaya saya langsung tahu progres dan bisa membuka laporan Confluence.

#### Acceptance Criteria

73.1. THE Detail_Project SHALL menampilkan Kartu_Ringkasan_Run tepat setelah Breadcrumb, Tag produk dan status, dan `SharedSyncBar` (bila tampil), sebelum Tombol_Split.
73.2. THE Kartu_Ringkasan_Run SHALL memakai angka Progres_Project dan menampilkan progress bar bertumpuk dengan segmen Pass (`c.ok`), Fail (`c.danger`), dan Blocked (`c.warn`) di atas track `c.line`.
73.3. THE Kartu_Ringkasan_Run SHALL menampilkan lima kolom berurutan: Pass (`result.Pass`, `c.ok`), Fail (`result.Fail`, `c.danger`), Blocked (`result.Blocked`, `c.warn`), Not yet (`dash.statNotYet`, `c.ink3`), dan Total (`hist.total`, `c.ink`), masing-masing angka besar di atas label.
73.4. THE Kartu_Ringkasan_Run SHALL menampilkan pembatas lalu footer: kiri `t('pd.summary.executed', { n })` dengan `n` Persen_Eksekusi, kanan Aksi_Footer.
73.5. THE Persen_Eksekusi SHALL bernilai `Math.round((pass + fail + blocked) / total * 100)` dijepit 0 sampai 100, dan 0 bila `total` tidak lebih dari 0 atau masukan bukan bilangan hingga.
73.6. THE `runSegments(progress)` SHALL mengembalikan lebar persen `pass`, `fail`, dan `blocked` yang masing-masing tidak negatif dan jumlahnya tidak lebih dari 100.
73.7. THE Aksi_Footer SHALL memakai urutan prioritas: run pratinjau menghasilkan `openScPage` bila ada SC Page, selain itu `null`; status Confluence `sent` menghasilkan `openRun`; ada SC Page menghasilkan `openScPage`; tanpa session menghasilkan `noSession`; status `not_sent` menghasilkan `send`; selain itu `resend`.
73.8. WHEN Aksi_Footer `openScPage`, THE Kartu_Ringkasan_Run SHALL menampilkan tombol teks `t('pd.summary.viewConfluence')` yang membuka URL SC Page; `openRun` membuka `run.confluence.pageUrl` dengan label `hist.open`; `send` dan `resend` memanggil `publishRun` dan `retryPublish` dengan label `hist.send` dan `hist.resend`; `noSession` menampilkan teks `hist.noSession`.
73.9. IF membuka link gagal atau URL kosong, THEN THE Kartu_Ringkasan_Run SHALL menampilkan teks `hist.openLinkFailed`; hasil kirim ditampilkan lewat `tm(outcome.message)`.
73.10. THE Detail_Project SHALL menampilkan Daftar_TC_Run untuk Run_Terbaru di posisi RunCard lama (setelah kartu permintaan hapus), dengan paling banyak satu TC terbuka (`toggleOpenId`), status dan evidence dari `savedResultOf` dan `savedEvidenceOf`, `jiraTestKeyOf={(id) => jiraTestLabel(project, id)}`, dan `syncMarkersOf`.
73.11. WHEN project tidak punya run dan tidak punya test case, THE Detail_Project SHALL menampilkan `t('ws.tc.none')` sebagai pengganti Kartu_Ringkasan_Run dan Daftar_TC_Run.
73.12. THE `components/RunCard.tsx` SHALL dihapus, dan tidak ada berkas di `src` yang mengimpornya.
73.13. THE `utils/projectSummary.ts` SHALL murni: tanpa React, tanpa import native, dan tanpa request jaringan.

### Requirement 74: Tombol split Continue testing

**User Story:** Sebagai tester, saya ingin satu tombol besar untuk melanjutkan pengujian dengan panah untuk aksi lain, supaya layar tidak penuh tombol.

#### Acceptance Criteria

74.1. THE Detail_Project SHALL menampilkan Tombol_Split tepat setelah Kartu_Ringkasan_Run (atau setelah `ws.tc.none` bila kartu tidak tampil).
74.2. THE `continueButtonMode(step, hasContinue)` SHALL mengembalikan `run` untuk langkah `run`, `editor` untuk langkah `editor`, dan `actions` bila langkah null atau `hasContinue` salah.
74.3. WHEN mode `run` atau `editor`, THE bagian utama Tombol_Split SHALL berlabel `sc.draft.continueTesting` atau `sc.draft.continue` dan memanggil `onContinue(projectId, step)`.
74.4. WHEN mode `actions`, THE bagian utama Tombol_Split SHALL berlabel `pd.continue.view` dan membuka Sheet_Aksi_Proyek.
74.5. THE bagian panah Tombol_Split (ikon `caret-down`, label aksesibilitas `pd.continue.more`) SHALL selalu membuka Sheet_Aksi_Proyek dan dipisah garis vertikal dari bagian utama.
74.6. THE Tombol_Split SHALL memakai latar `c.brand`, panah `c.brandPress`, teks dan ikon `c.onBrand`, tinggi minimal 48, dan `radius.lg`, dengan `accessibilityRole="button"` di kedua bagian.

### Requirement 75: Sheet Aksi Proyek dan konfirmasi Mark as done

**User Story:** Sebagai tester, saya ingin aksi project dikumpulkan di satu sheet dengan penjelasan singkat, supaya saya tahu apa yang dilakukan tiap aksi dan kenapa aksi tertentu tidak tersedia.

#### Acceptance Criteria

75.1. THE Sheet_Aksi_Proyek SHALL memakai `FilterSheetFrame` dengan judul `pd.actions.title` dan label tutup `pd.actions.close`; back sistem dan backdrop menutup sheet.
75.2. THE Sheet_Aksi_Proyek SHALL menampilkan tiga baris berurutan: Mark as done (ikon `checkmark`, judul `ws.complete.button`), Preview SC Page (ikon `document-text-outline`, judul `scp.open`), dan Share Project & Code (ikon `arrow-redo-outline`, judul `pd.actions.share.title`).
75.3. THE setiap baris SHALL berupa kartu bergaris tepi `c.line` dengan ikon di kotak `c.brandTint`, judul `rowTitle`, subjudul `sub`, tinggi minimal 64, dan `accessibilityRole="button"`.
75.4. THE Status_Aksi `done` SHALL aktif tepat bila status project `Approved`, dengan subjudul `pd.actions.done.sub`; saat nonaktif subjudulnya `pd.actions.done.disabled`.
75.5. THE Status_Aksi `preview` SHALL aktif tepat bila project punya test case, dengan subjudul `pd.actions.preview.sub`; saat nonaktif subjudulnya `pd.actions.preview.disabled`.
75.6. THE Status_Aksi `share` SHALL aktif tepat bila Peran_Share `creator` dan session ada, dengan subjudul `pd.actions.share.sub` (`{code}` kode saat ini) atau `pd.actions.share.subNoCode` bila belum ada kode; saat nonaktif subjudulnya `sc.share.creatorOnly` untuk `linked`, `sc.share.disabledHint` untuk `none`, dan `hist.noSession` untuk `creator` tanpa session.
75.7. THE baris nonaktif SHALL tampil dengan opacity 0.5, `accessibilityState={{ disabled: true }}`, dan tidak menjalankan aksi.
75.8. WHEN baris aktif ditekan, THE Sheet_Aksi_Proyek SHALL ditutup lebih dulu lalu aksi dijalankan: Mark as done menjalankan `completeProject`, Preview menjalankan `setPreviewOpen(true)`, Share menjalankan `share()` dari Hook_Share.
75.9. WHEN Mark as done dijalankan dan tidak semua TC Pass atau Fail, THE Detail_Project SHALL meminta konfirmasi lewat `useConfirmDialog` (judul `ws.complete.title`, pesan `ws.complete.partial`, tombol `ws.complete.button` dan `common.cancel`) sebelum `markProjectCompleted`.
75.10. WHEN tombol Done di Continue_Testing ditekan dan tidak semua TC Pass atau Fail, THE Continue_Testing SHALL meminta konfirmasi lewat `useConfirmDialog` dengan teks yang sama.
75.11. THE Detail_Project SHALL tidak memakai `Alert.alert` dan tidak mengimpor `Alert`; THE konfirmasi Done di Continue_Testing SHALL tidak memakai `Alert.alert`. Pop-up keluar Continue_Testing (`sc.leave.*`, `cancelable: false`, Phase 9 Requirement 105) tidak termasuk perubahan ini dan tetap memakai `Alert.alert` karena harus tidak dapat ditutup.
75.12. THE Detail_Project SHALL tidak lagi menampilkan tombol Continue, tombol Mark as done, tombol Preview SC Page, dan tombol Share terpisah di luar Tombol_Split dan Sheet_Aksi_Proyek.
75.13. THE `utils/projectActions.ts` SHALL murni: tanpa React, tanpa import native, dan tanpa request jaringan.

### Requirement 76: Section Jira

**User Story:** Sebagai tester, saya ingin key Jira Task dan Jira Test Set tampil ringkas di Detail Project, supaya saya bisa mengedit, menyalin, dan membukanya tanpa ke halaman testing.

#### Acceptance Criteria

76.1. THE Detail_Project SHALL menampilkan Section_Jira tepat setelah Tombol_Split, untuk semua project termasuk project tertaut.
76.2. THE baris Jira Task SHALL menampilkan label `pd.jira.task`, chip key (latar `c.brandTint`, teks mono `c.brand`, selectable) atau `–` bila belum ada key, lalu tombol ikon persegi bergaris tepi: `pencil` (label `pd.jira.edit.a11y`) atau `add` (label `hist.project.jiraTask.add`) yang memanggil `onEdit`, dan `open-outline` (label `pd.jira.open.a11y`) yang memanggil `onOpen(key)` hanya bila ada key.
76.3. WHEN project punya judul Jira Task, THE baris Jira Task SHALL menampilkan judul itu satu baris di bawah chip.
76.4. THE `JiraTaskDialog`, `saveJiraTask`, dan `openJiraTask` di Detail_Project SHALL tetap bekerja seperti sebelumnya.
76.5. WHILE `showJiraTestSetRow(project)` benar, THE Section_Jira SHALL menampilkan Baris_Test_Set dari `jiraTestSetRowState(project, testCases)`; selain itu Baris_Test_Set tidak dirender.
76.6. WHEN kind `link`, THE Baris_Test_Set SHALL menampilkan label `pd.jira.testSet`, chip key (`project.jiraTestSetKey` atau segmen terakhir URL), tombol ikon salin (label `pd.jira.copy.a11y`, menyalin URL, snackbar `sc.run.linkCopied` atau `sc.run.copyFailed`), dan tombol ikon buka (snackbar `hist.openLinkFailed` bila gagal).
76.7. WHEN kind bukan `link`, THE Baris_Test_Set SHALL menampilkan teks `sc.run.jiraNotCreated` atau `sc.run.jiraNoEpic`, dan tombol `sc.run.jiraCreate` bila `showCreateButton`.
76.8. WHEN tombol `sc.run.jiraCreate` ditekan, THE Detail_Project SHALL memanggil `syncJiraTestsForProjectNow(projectId, session)` satu kali sekaligus (ref anti ganda, tombol loading) dan menampilkan snackbar dengan aturan yang sama seperti `createJiraTests` lama di Continue_Testing (`sc.jira.syncFailed`, `sc.jira.scPageWarning`, `sc.jira.scPageUpdated`, `sc.jira.syncDone`, `sc.jira.syncSkipped`).
76.9. IF session tidak ada, THEN THE tombol `sc.run.jiraCreate` SHALL nonaktif.

### Requirement 77: Collaborators desain baru

**User Story:** Sebagai Pembuat project, saya ingin kode share dan tombol salin serta buat kode baru ada di header Collaborators, supaya saya bisa membagikan project dari satu tempat.

#### Acceptance Criteria

77.1. THE Daftar_Kolaborator SHALL tetap mengembalikan null bila project tidak punya SC Page (`collaboratorSummary(project).visible` salah) dan tidak memuat `CoachTarget`.
77.2. THE header Daftar_Kolaborator SHALL menampilkan ikon `people` (`c.brand`), `t('collab.header', { n })` tebal, lalu Alat_Kode (bila ada), lalu chevron yang berputar sesuai `expanded`.
77.3. THE header SHALL dapat ditekan untuk melipat dan membuka daftar dengan `accessibilityRole="button"`, `accessibilityState={{ expanded }}`, dan label `collab.toggleA11y`; menekan Alat_Kode tidak melipat daftar.
77.4. THE Daftar_Kolaborator SHALL terbuka saat pertama dirender (`useState(true)`).
77.5. WHEN Alat_Kode ada, THE header SHALL menampilkan pil bergaris tepi berisi kode (mono, `c.brand`) bila kode ada, tombol ikon `copy-outline` (label `collab.code.copy`) yang memanggil `onCopy`, dan tombol ikon `refresh-outline` (label `collab.code.rotate`) yang memanggil `onRotate`; kedua tombol nonaktif saat `busy`.
77.6. THE Detail_Project SHALL mengisi Alat_Kode dari Hook_Share hanya bila Peran_Share `creator` (`copyLink` menyalin link berkode, `askRotate` membuka konfirmasi bernada bahaya sebelum `rotateShareLink`).
77.7. THE baris anggota SHALL menampilkan avatar lingkaran berisi `collabInitials(name)` (latar `c.brandTint`, teks `c.brand`), nama, Tag peran `collab.role.*` (Pembuat bernada brand), dan baris kedua `collab.pn` diikuti ` • ` lalu `collab.editedLine` (`{time}`, `{n}`) bila sudah pernah mengedit, atau `collab.noEdits` bila belum; `collab.joined`, `collab.lastEdit`, dan `collab.edits.*` dihapus.
77.8. THE `collabInitials(name)` SHALL mengembalikan huruf pertama kata pertama dan kata terakhir dalam huruf besar (satu huruf bila satu kata) dan `?` bila nama kosong atau hanya spasi.
77.9. THE baris Others dan footer editor terakhir SHALL tetap tampil seperti sebelumnya.

### Requirement 78: Hook share project

**User Story:** Sebagai pengembang, saya ingin logika share, salin link berkode, dan buat kode baru dipakai ulang di sheet dan header Collaborators tanpa duplikasi.

#### Acceptance Criteria

78.1. THE Hook_Share SHALL menerima `{ projectId, title, scPageUrl, session, displayName? }` dan mengembalikan `role`, `canShare`, `enabled`, `currentCode`, `busy`, `share`, `copyLink`, `askRotate`, dan `dialog`.
78.2. THE Hook_Share SHALL mempertahankan perilaku `ShareProjectButton` lama: satu aksi sekaligus (`busyRef`), `prepareShareLink` lalu `buildShareMessage` lalu `Share.share`, `copyText(out.link)`, konfirmasi `tone: 'danger'` sebelum `rotateShareLink`, kegagalan lewat `shareFailureKey` dan snackbar, dan tidak ada aksi tanpa session.
78.3. WHEN pemanggil layar dirender, THE pemanggil SHALL merender `dialog` dari Hook_Share.
78.4. WHEN `ShareProjectButton` tidak lagi dipakai di `src`, THE `components/ShareProjectButton.tsx` SHALL dihapus.

### Requirement 79: Continue Testing tanpa card link

**User Story:** Sebagai tester, saya ingin halaman Continue Testing hanya berisi progres dan test case, karena link dan aksi project sudah ada di Detail Project.

#### Acceptance Criteria

79.1. THE Continue_Testing SHALL tidak lagi menampilkan field SC Page beserta tombol salin, tombol Open SC Page, tombol Share, Daftar_Kolaborator, baris Jira Test Set, dan tombol Buat Test Set.
79.2. WHILE project belum punya SC Page, THE Continue_Testing SHALL menampilkan Field_Folder (dapat diedit kecuali saat kirim berjalan) dan Notice galat folder di atas daftar TC.
79.3. THE `linkUrl` (SC Page atau folder) SHALL tetap dipakai `prepareUpload(linkUrl)` saat mengirim.
79.4. THE header Continue_Testing (counter, Open App, Done, progress bar), `SharedSyncBar`, daftar TC, Notice, dan tombol Kirim Semua SHALL tetap ada tanpa perubahan perilaku.
79.5. THE handler dan state yang hanya dipakai card lama (`openScPage`, `copyLink`, `openTestSet`, `createJiraTests`, `jiraRow`, `showJiraRow`, `jiraSyncing`, `jiraFieldValue`) SHALL dihapus beserta impor yang tidak terpakai.

### Requirement 80: Coachmark

**User Story:** Sebagai user, saya ingin tur Detail Project dan Continue Testing menunjuk elemen yang benar setelah tampilan berubah.

#### Acceptance Criteria

80.1. THE `COACH_SCREEN_STEPS.projectDetail` SHALL berisi lima langkah dengan target `pd.summary`, `pd.continue`, `pd.jira`, `pd.collab` (scroll), dan `pd.delete` (scroll).
80.2. THE Detail_Project SHALL membungkus Kartu_Ringkasan_Run dengan `CoachTarget id="pd.summary"`, Tombol_Split dengan `pd.continue`, Section_Jira dengan `pd.jira`, Daftar_Kolaborator dengan `pd.collab` (hanya bila `showCollaborators(project)`), dan tombol Hapus dengan `pd.delete`.
80.3. THE tur Detail_Project SHALL tetap dimulai lewat `useScreenTour('projectDetail', COACH_SCREEN_STEPS.projectDetail, showCollaborators(project))` sebelum return awal.
80.4. THE `COACH_SCREEN_STEPS.run` SHALL berisi tiga langkah dengan target `run.progress`, `run.tc` (scroll), dan `run.sendAll` (scroll); target `run.link` dihapus.
80.5. THE `SCREEN_TOUR_VERSIONS` SHALL bernilai `{ projectDetail: 3, newProject: 2, run: 2 }`.
80.6. THE teks `coach.screen.projectDetail.*` dan `coach.screen.run.*` id dan en SHALL sesuai langkah baru (langkah `pd.continue` menjelaskan isi Sheet_Aksi_Proyek), dan kunci coach yang tidak dipakai lagi dihapus.
80.7. THE Berkas_Coach SHALL hanya diubah dengan `str_replace`.

### Requirement 81: Batasan dan dokumentasi

**User Story:** Sebagai pemilik proyek, saya ingin perubahan ini aman dibangun ulang dan terdokumentasi.

#### Acceptance Criteria

81.1. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, dan `STATE_VERSION` tetap 2.
81.2. THE Berkas_Terkunci SHALL tidak diubah.
81.3. THE komponen baru dan yang diubah SHALL memakai warna dari `useTheme`/`makeStyles` saja, tanpa hex.
81.4. THE kunci i18n baru SHALL ada di id dan en dengan placeholder sama, dan kunci yang tidak dipakai lagi di `src` SHALL dihapus.
81.5. THE locale baru `i18n/locales/projectDetail.ts` (prefiks `pd.`) SHALL didaftarkan di kamus i18n.
81.6. THE README root dan `QAvolution/README.md` SHALL menjelaskan tata letak baru Detail_Project dan Continue_Testing, berkas baru dan berkas yang dihapus, tanpa data dummy dan tanpa kredensial.
81.7. THE `tsc --noEmit` SHALL bersih dan jest penuh SHALL lulus.
