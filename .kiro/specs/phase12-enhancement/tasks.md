# Implementation Plan: Phase 12 Enhancement

## Overview

Perbaikan Export PDF (state per tab dan isi PDF lokal), izin screenshot, tabel Workspace berurut akses terakhir dengan Pager, Jira Task per project (model, form, Detail Project), cakupan dan filter Defect Tracker dari Jira Task, grafik "Dibuat oleh", FAB generik dengan item Manual dan Generate, pilihan Jira Task di modal tiket, tarik untuk refresh, dan coachmark. Fungsi murni dikerjakan dan diuji lebih dulu, lalu disambungkan ke layar. Semua kode di `QAvolution/src` kecuali disebut lain; kode TypeScript sesuai `design.md`. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Tanpa `Alert.alert` baru (pakai dialog berbasis komponen, snackbar, Notice, atau galat field). Kunci i18n id dan en identik, dan kunci yang tidak terpakai dihapus setelah dicari di seluruh `src` (termasuk tes). Tes hanya `.test.ts` di subfolder `__tests__`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest suite terkait lulus; jest penuh hanya di task 58.2. Penomoran task dilanjutkan dari Phase 12 (terakhir 47.4).

## Tasks

- [x] 48. Perbaikan Export PDF dan isi PDF lokal
  - _Requirements: 41.1, 41.2, 41.3, 41.4, 41.5, 42.1, 42.2, 42.3, 42.4, 42.5, 42.6, 43.1, 43.2, 43.3, 43.4, 43.5, 43.6_
  - [x] 48.1 Perluas `utils/scExportState.ts` dengan `ExportTab`, `ExportTabs`, `INITIAL_EXPORT_TABS`, `reduceExportTabs`, `applyExportOutcomeTab`, `anyBusy`, `resetTabOnSourceChange`, dan `exportButtonEnabled` (fungsi lama tidak berubah). Di `services/scPdfExport.ts`, tambahkan parameter `tab` opsional pada `scExportDir(port, tab?)` dan `clearExportCache(port, tab?)` (dengan tab hanya `sc-export/<tab>/`, tanpa tab seluruh `sc-export/`, tetap hanya di dalam `cacheDirectory`), tambahkan `tab: ExportTab` di `ScExportDeps`, dan pindahkan PDF hasil serta folder `img/` Mode_Link ke folder tab. Di `store/StoreProvider.tsx`, isi `tab: 'project'` di `exportScPdfFromProject` dan `tab: 'link'` di `exportScPdfFromLink`. Di `screens/ScExportScreen.tsx`, ganti `exportState` dengan `tabs: ExportTabs` dan `active = tabs[mode]` untuk semua cabang tampilan, simpan langkah bersama tab asalnya, terapkan event dan hasil hanya ke tab yang menjalankan export, panggil `clearExportCache(expoPdfPort, tab)` sebelum export dan `clearExportCache(expoPdfPort)` saat unmount, reset Tab_Project lewat `resetTabOnSourceChange` hanya bila project yang dipilih berbeda, reset Tab_Link saat link diketik atau ditempel, dan pakai `exportButtonEnabled` untuk tombol Export. Pertahankan deklarasi `function handleExport`, `function handlePaste`, dan `function linkErrorKey`.
    - _Requirements: 41.1, 41.2, 41.3, 41.4, 41.5, 42.1, 42.2, 42.3, 42.4, 42.5_
  - [x] 48.2 Tambahkan di `utils/__tests__/scExportState.test.ts` tes properti Property 1 (tombol Export mengikuti model) dan Property 2 (reset sumber hanya menyentuh tab itu) serta contoh `INITIAL_EXPORT_TABS`. Tambahkan contoh di `services/__tests__/scPdfExport.test.ts`: `scExportDir(port, 'project')` dan `'link'`, `clearExportCache(port, tab)` hanya menghapus folder tab, tanpa tab menghapus seluruh `sc-export/`, dan PDF dipindah ke folder tab. Perbarui tes sumber `screens/__tests__/scExport.test.ts` (`tabs[mode]`, `exportButtonEnabled`, `resetTabOnSourceChange` di pemilihan project dan perubahan link, `clearExportCache(expoPdfPort, ...)` sebelum export dan saat unmount, deklarasi `function` tetap).
    - **Property 1: Tombol Export mengikuti model**
    - **Property 2: Reset sumber hanya menyentuh tab itu**
    - **Validates: Requirements 41.1, 41.2, 41.3, 41.4, 41.5, 42.1, 42.2, 42.4, 42.5**
    - _Depends on: 48.1_
  - [ ]* 48.3 Tambahkan tes properti Property 3 di `utils/__tests__/scExportState.test.ts`: urutan acak `(tab, event)` dan `ExportOutcome` lewat `reduceExportTabs` dan `applyExportOutcomeTab` sama dengan `reduceExport` dan `applyExportOutcome` per tab.
    - **Property 3: Isolasi State_Tab**
    - **Validates: Requirements 42.3, 42.6**
    - _Depends on: 48.2_
  - [x] 48.4 Di `utils/scPdfHtml.ts`, hapus `coverTitle` dari `ScPdfLabels` dan paragraf `<p>` di `coverHtml` sehingga Sampul dimulai dari `<h1>`, dan ubah gambar sukses menjadi `<div class="evidence"><img src="..." alt="<nama ter-escape>"/></div>` tanpa `<div class="text">` (gambar gagal dan video tidak berubah). Hapus `coverTitle` dari `scPdfLabelsOf` di `store/StoreProvider.tsx` dan kunci `scx.pdf.coverTitle` dari id dan en di `i18n/locales/scExport.ts` setelah memastikan tidak ada pemakai lain.
    - _Requirements: 43.1, 43.2, 43.3, 43.4, 43.5_
    - _Depends on: 48.1_
  - [x] 48.5 Perbarui `utils/__tests__/scPdfHtml.test.ts`: `LABELS` tanpa `coverTitle`, Property 12 Phase 12 diganti Property 5 (nama gambar sukses ter-escape di `alt`, tanpa `<p>` sebelum `<h1>` pertama), dan Property 14 Phase 12 diganti Property 4 (gambar sukses tanpa caption teks, gambar gagal dengan label gagal, video sebagai nama). Hapus `coverTitle` dari `LABELS` di `services/__tests__/scPdfExport.test.ts`. Tambahkan asersi bahwa `scx.pdf.coverTitle` tidak ada di id dan en.
    - **Property 4: Perlakuan evidence di HTML PDF**
    - **Property 5: Isi HTML PDF ter-escape**
    - **Validates: Requirements 43.1, 43.2, 43.3, 43.4, 43.5, 43.6**
    - _Depends on: 48.2, 48.4_

- [x] 49. Izinkan screenshot
  - _Requirements: 44.1, 44.2, 44.3, 44.4_
  - [x] 49.1 Di `QAvolution/app.json`, ganti entri `"./plugins/withSecureWindow"` dengan `["./plugins/withSecureWindow", { "enabled": false }]` di posisi yang sama; `plugins/withSecureWindow.js` tidak diubah. Perbarui `src/__tests__/securityHardening.test.ts`: cari entri plugin array bernama `./plugins/withSecureWindow` dengan opsi `{ enabled: false }`, `./plugins/withReleaseSigning` tetap terdaftar, contoh `secureWindow(config, { enabled: false })` mengembalikan objek `config` yang sama, dan tes `addSecureFlag` tetap. Perbarui README root (`C:\Project_Hackathon_Kiro\README.md`, catatan Phase 12 dan bagian Expo Go) dan `QAvolution/README.md` (tabel plugin dan catatan FLAG_SECURE): hapus klaim bahwa FLAG_SECURE aktif, nyatakan screenshot dan rekam layar diizinkan di semua build, catat risikonya, jelaskan cara mengaktifkan kembali (hapus opsi `enabled: false`), dan wajibkan `build-apk.ps1 -Clean` untuk build berikutnya. Tanpa data dummy dan tanpa kredensial.
    - _Requirements: 44.1, 44.2, 44.3, 44.4_

- [x] 50. Tabel Workspace berdasarkan akses terakhir dengan pagination
  - _Requirements: 45.1, 45.2, 45.3, 46.1, 46.2, 46.3, 46.4, 47.1, 47.2, 47.3, 47.4, 47.5, 47.6, 47.7, 47.8, 47.9_
  - [x] 50.1 Di `store/workspaceSummary.ts`, urutkan baris `workspaceSummary` dengan salinan project produk itu yang diurutkan `compareProjectsByActivity` dari `store/scenario.ts` (menggantikan `projectsNewestFirst`, state tidak diubah). Buat `utils/workspacePaging.ts` (murni): `WORKSPACE_PAGE_SIZES` (5, 10, 20, 50, 100), `WorkspacePageSize`, `DEFAULT_WORKSPACE_PAGE_SIZE` (5), `parseWorkspacePageSize`, `clampPage(page, total, size)`, dan `pageSlice(rows, page, size)` yang memakai `pageCount` dari `utils/pagination.ts`. `PAGE_SIZES` dan `DEFAULT_PAGE_SIZE` di `utils/pagination.ts` tidak diubah.
    - _Requirements: 45.1, 45.2, 46.1, 46.2, 46.3, 46.4, 47.2, 47.4_
  - [x] 50.2 Tulis `store/__tests__/workspaceSummary.order.test.ts` (Property 6) dan `utils/__tests__/workspacePaging.test.ts` (Property 8; contoh daftar ukuran, bawaan 5, dan `PAGE_SIZES` Defect tetap `[10, 20, 50, 100]` dengan bawaan 10). Sesuaikan `store/__tests__/workspaceSummary.test.ts` bila ada asersi urutan terbaru dibuat.
    - **Property 6: Urutan Tabel_Workspace**
    - **Property 8: Irisan halaman**
    - **Validates: Requirements 45.1, 45.2, 45.3, 46.1, 46.2, 46.4, 47.2, 47.9**
    - _Depends on: 50.1_
  - [x] 50.3 Buat `components/TablePager.tsx` (props `page`, `total`, `pageSize`, `sizes`, `onPage`, `onPageSize`; tombol `<` dan `>` dengan `hasPrevPage` dan `hasNextPage`, nomor dari `visiblePages(page, pageCount(total, pageSize))` dengan elipsis, `SelectField` jumlah baris, `useTheme` dan `makeStyles`, tanpa state). Di `screens/WorkspaceScreen.tsx`, tambahkan state `page` dan `pageSize` (bawaan `DEFAULT_WORKSPACE_PAGE_SIZE`), kembalikan ke halaman 1 saat filter atau ukuran berubah, render `pageSlice(shown, clampPage(page, shown.length, pageSize), pageSize)`, tampilkan `TablePager` tepat di bawah tabel bila `shown.length > 0`, ubah teks jumlah menjadi `t('ws.showing', { from, to, n })` dari `pageRange`, dan naikkan ruang bawah konten agar Pager tidak tertutup FAB. Tambahkan kunci `ws.pager.*` dan ubah `ws.showing` (id "Menampilkan {from}–{to} dari {n} project", en "Showing {from}–{to} of {n} projects") di `i18n/locales/workspace.ts`.
    - _Requirements: 46.1, 46.2, 47.1, 47.3, 47.4, 47.5, 47.6, 47.7, 47.8_
    - _Depends on: 50.1_
  - [x] 50.4 Perbarui `screens/__tests__/workspaceTable.test.ts` (tes sumber: `pageSlice`, `clampPage`, `setPage(1)` saat filter dan ukuran berubah, `TablePager` sesudah tabel, teks `ws.showing` baru, ruang bawah) dan tulis `components/__tests__/tablePager.test.ts` (tes sumber: `visiblePages`, `hasPrevPage`, `hasNextPage`, `SelectField`, `useTheme`, tanpa `Alert.alert`; parity kunci `ws.pager.*` dan `ws.showing` id dan en).
    - _Requirements: 47.1, 47.3, 47.5, 47.6, 47.7, 47.8_
    - _Depends on: 50.3_
  - [ ]* 50.5 Tambahkan tes properti Property 7 di `utils/__tests__/workspacePaging.test.ts`: `parseWorkspacePageSize` untuk nilai acak dan batas, idempotensi, serta identitas `clampPage`.
    - **Property 7: Normalisasi ukuran dan halaman Workspace**
    - **Validates: Requirements 46.3, 47.4**
    - _Depends on: 50.2_

- [x] 51. Model Jira Task di project
  - _Requirements: 48.1, 48.2, 48.3, 48.4, 48.5, 48.6, 48.7, 48.8, 48.9, 48.10, 48.11, 48.12_
  - [x] 51.1 Tambahkan `jiraTaskKey?` dan `jiraTaskTitle?` di `Project` dan `ProjectInput` (`types/scenario.ts`). Di `services/workspaceStorage.ts`, buat `sanitizeProjectJiraTask(state)` (key bukan string atau `parseJiraIssueKey(key) !== key` membuang key dan judul, judul bukan string atau tanpa key dibuang, objek sama bila tidak ada perubahan) dan pasang di awal rantai `deserialize`; jangan menambah penolakan di `isProject`; `STATE_VERSION` tetap 2. Di `store/scenario.ts`, tambahkan `ProjectJiraTask` dan `setProjectJiraTask(state, projectId, task | null)` (key lewat `parseJiraIssueKey`, judul dipangkas, field lain tidak berubah, state sama bila project tidak ada, key tidak valid, atau nilai sama), dan perluas `createProject` (key tidak kosong yang tidak valid menjadi `errors.jiraTaskKey` dengan pesan baru di `SCENARIO_MESSAGES`, key valid disimpan bersama judul). Teruskan `jiraTaskKey` dan `jiraTaskTitle` di `ImportProjectInput` dan `createProjectFromImport` (`store/scenarioImport.ts`). Tambahkan aksi `setProjectJiraTask` di `store/StoreProvider.tsx` dengan pola commit mutasi yang ada.
    - _Requirements: 48.1, 48.2, 48.3, 48.4, 48.6, 48.7, 48.8, 48.9_
    - _Depends on: 48.4_
  - [x] 51.2 Tulis `services/__tests__/workspaceStorage.jiraTask.test.ts` (Property 9 dan Property 10; contoh state dengan field rusak tetap dimuat) dan `store/__tests__/projectJiraTask.test.ts` (Property 11; contoh `createProject` dengan key valid, huruf kecil, dan tidak valid, serta `createProjectFromImport` meneruskan Jira_Task).
    - **Property 9: Sanitizer Jira_Task tidak menolak state**
    - **Property 10: Round-trip Jira_Task**
    - **Property 11: Mutasi setProjectJiraTask**
    - **Validates: Requirements 48.2, 48.3, 48.5, 48.6, 48.7, 48.8, 48.9**
    - _Depends on: 51.1_
  - [x] 51.3 Buat `utils/jiraTaskCheck.ts`: `JiraTaskCheckErrorKey`, `JiraTaskCheck`, `JiraTaskCheckDeps` (`loadPat`, `client`), `checkJiraTask(input, deps)` dengan urutan parse (`defect.sit.invalid` tanpa request), PAT (`defect.pat.missing` tanpa request), `getIssue` lalu `decideSitLookup`, dan galat lempar menjadi `defect.error.generic`, serta `jiraTaskCheckDeps(pn, fetchFn?)` (`jiraCredentials.load(pn)` dan `createJiraClient`). Ubah `checkTask` di `components/defect/DefectTicketModal.tsx` agar memanggil `checkJiraTask(input, { loadPat: loadPatFn, client: makeClient })` dengan token, `checkingRef`, dan state yang tetap, sehingga perilaku modal tidak berubah.
    - _Requirements: 48.10, 48.11, 48.12_
  - [x] 51.4 Tulis `utils/__tests__/jiraTaskCheck.test.ts` dengan klien palsu: tes properti Property 12, contoh setiap kunci galat, dan tes sumber bahwa `DefectTicketModal.tsx` memanggil `checkJiraTask` dan tidak lagi memanggil `decideSitLookup` langsung di `checkTask`. Pastikan tes modal yang ada tetap lulus.
    - **Property 12: Pemeriksa Jira_Task**
    - **Validates: Requirements 48.10, 48.11, 48.12**
    - _Depends on: 51.3_

- [x] 52. Jira Task di + New Project, Generate Project, dan Detail Project
  - _Requirements: 49.1, 49.2, 49.3, 49.4, 49.5, 49.6, 49.7, 49.8, 50.1, 50.2, 50.3, 50.4, 50.5, 50.6, 50.7, 50.8, 50.9_
  - [x] 52.1 Buat `components/JiraTaskField.tsx` (tanpa state; label `sc.new.jiraTask`, placeholder `sc.new.jiraTaskPh`, `autoCapitalize="none"`, `autoCorrect={false}`, prop `error`, `editable`, `onChangeText`). Di `screens/scenario/NewProjectScreen.tsx`, tambahkan `<CoachTarget id="np.jiraTask">` berisi field itu tepat setelah `<CoachTarget id="np.epic">`, state input dan galat field `jiraTaskKey` (petakan galat `createProject` `jiraTaskKey` ke field ini), validasi kosong (`sc.new.jiraTaskRequired`) dan format (`defect.sit.invalid`) tanpa request, lalu `checkJiraTask(input, jiraTaskCheckDeps(pn))` sesudah pemeriksaan Epic dan sebelum `createProject`; galat menghentikan simpan dan tampil di field; berhasil meneruskan `jiraTaskKey` dan `jiraTaskTitle`. Tombol simpan tetap nonaktif selama proses lewat mekanisme sibuk yang ada. Tambahkan kunci `sc.new.jiraTask`, `sc.new.jiraTaskPh` ("Jira SIT, UAT dll"), `sc.new.jiraTaskRequired`, dan `sc.new.jiraTaskChecking` id dan en identik di berkas locale yang memuat `sc.new.epic`.
    - _Requirements: 49.1, 49.2, 49.3, 49.4, 49.5, 49.6_
    - _Depends on: 51.2, 51.4_
  - [x] 52.2 Di `screens/scenario/ScenarioImportScreen.tsx`, tambahkan `JiraTaskField` sesudah field Epic di dalam `<CoachTarget id="imp.form">`, dengan aturan yang sama dengan 52.1 dijalankan di `handleSave` sesudah pemeriksaan Epic dan sebelum `createProjectFromImport`, lalu teruskan `jiraTaskKey` dan `jiraTaskTitle`. Alur `createProjectFromSharedPage` (`ScenarioShareImportScreen`, SQA Generate, Restore) tidak diubah.
    - _Requirements: 49.7, 49.8_
    - _Depends on: 52.1_
  - [x] 52.3 Buat `components/ProjectJiraTaskRow.tsx` (key dan judul atau `hist.project.jiraTask.empty`, tombol `hist.project.jiraTask.add` atau `hist.project.jiraTask.edit`, tombol `hist.project.jiraTask.open` bila ada key) dan `components/JiraTaskDialog.tsx` (dialog layar penuh pola `ModalFrame`, `useBackClosable(visible && !checking, onClose)`, input berisi key saat ini, Simpan memanggil `checkJiraTask` lalu `onSaved({ key, title })`, galat di bawah input, tanpa `Alert.alert`). Di `screens/ProjectDetailScreen.tsx`, render baris itu tepat sesudah baris Tag produk dan status untuk semua project termasuk `scShared`; `onSaved` memanggil `setProjectJiraTask`, menutup dialog, dan menampilkan snackbar `hist.project.jiraTask.saved`; tombol buka memanggil `Linking.openURL(jiraBrowseUrl(key))` dengan snackbar `hist.project.jiraTask.openFailed` bila gagal. Daftarkan `useBackClosable` dialog sebelum return bersyarat. Tambahkan kunci `hist.project.jiraTask.*` id dan en identik di `i18n/locales/history.ts`.
    - _Requirements: 50.1, 50.2, 50.3, 50.4, 50.5, 50.6, 50.7, 50.8, 50.9_
    - _Depends on: 51.2, 51.4_
  - [x] 52.4 Tulis `screens/__tests__/projectJiraTask.test.ts` (tes sumber): `np.jiraTask` sesudah `np.epic`, `checkJiraTask` dipanggil sebelum `createProject` dan `createProjectFromImport`, galat menghentikan simpan, Generate Project memuat `JiraTaskField`, alur `createProjectFromSharedPage` tanpa pemeriksaan Jira Task, baris Jira Task di Detail Project tanpa syarat `scShared`, dialog memakai `useBackClosable` dan tanpa `Alert.alert` di berkas baru, `jiraBrowseUrl` untuk tombol buka, dan parity kunci `sc.new.jiraTask*` dan `hist.project.jiraTask.*`. Pastikan tes NewProject dan Import yang ada tetap lulus.
    - _Requirements: 49.1, 49.2, 49.3, 49.4, 49.5, 49.6, 49.7, 49.8, 50.1, 50.2, 50.3, 50.4, 50.5, 50.6, 50.7, 50.8, 50.9_
    - _Depends on: 52.2, 52.3_

- [x] 53. Logika murni cakupan, filter, dan grafik Defect Tracker
  - _Requirements: 51.1, 51.2, 51.3, 51.4, 51.6, 51.10, 51.11, 52.1, 52.3, 52.4, 52.5, 52.6, 52.8, 52.11, 53.1, 53.2_
  - [x] 53.1 Buat `utils/defectScope.ts` (murni): `ProjectTaskOption`, `ScopeSource`, `ScopeResolution`, `projectTaskKey`, `projectTaskOptions(projects, productId)` (key valid, status apa pun, urutan `compareProjectsByActivity`), `defaultScopeKeys(projects, productId)` (Project_In_Progress, unik, urut naik), `scopeKeysFor(projects, productId, { projectId, taskKey })` (key valid lebih dulu, lalu project, lalu bawaan), dan `buildDefectScopeJql(keys, extraJql)` dengan format dan aturan gabung yang sama dengan `buildGroupScopeJql` (keys kosong menjadi null). Tipe filter dibaca lewat `Pick<DefectFilters, 'projectId' | 'taskKey'>` atau tipe lokal yang setara bila task 53.3 belum selesai.
    - _Requirements: 51.1, 51.2, 51.3, 51.4, 51.6, 52.1, 52.4, 52.5, 52.6_
    - _Depends on: 51.1_
  - [x] 53.2 Tulis `utils/__tests__/defectScope.test.ts`: tes properti Property 13, 14, dan 15; contoh keys kosong menjadi null, satu key menjadi `parent = K`, dan JQL tanpa klausa `reporter` atau `creator`.
    - **Property 13: Cakupan bawaan dan opsi project**
    - **Property 14: Prioritas cakupan**
    - **Property 15: JQL cakupan**
    - **Validates: Requirements 51.1, 51.2, 51.3, 51.4, 51.6, 51.10, 51.11, 52.1, 52.4, 52.5, 52.6, 52.11**
    - _Depends on: 53.1_
  - [x] 53.3 Perluas `utils/defectFilters.ts`: `projectId` dan `taskKey` di `DefectFilters` (bawaan null), `isDefaultFilters` memeriksa keduanya, `validateFilters` dengan `reason: 'taskKey'`, `buildFilterJql` tanpa Project dan key, dan `filterSummary(f, labels, opts?)` dengan label `project` dan `task`. Perluas `activeFilterCount` di `utils/defectFilterPanel.ts`. Tambahkan `countByReporter` di `utils/defectCharts.ts`. Sesuaikan arbitrary dan contoh filter di `utils/__tests__/defectFilters.test.ts`, `utils/__tests__/defectFilterScope.test.ts`, dan `utils/__tests__/defectFilterPanel.test.ts` agar memuat field baru. Pemanggil `filterSummary` di `DefectTrackerScreen.tsx` mengisi label baru dengan kunci yang ditambahkan di task 54.1, atau sementara memakai string kosong agar `tsc` bersih.
    - _Requirements: 52.3, 52.8, 53.1_
    - _Depends on: 53.1_
  - [x] 53.4 Tambahkan tes properti Property 16 di `utils/__tests__/defectFilterPanel.test.ts` (atau `defectFilters.test.ts` bila lebih sesuai) dan Property 17 di `utils/__tests__/defectCharts.test.ts`.
    - **Property 16: Validasi dan hitungan filter**
    - **Property 17: Hitungan per reporter**
    - **Validates: Requirements 52.3, 52.8, 53.1, 53.2**
    - _Depends on: 53.3_

- [x] 54. Sambungkan cakupan, filter, dan grafik ke layar Defect Tracker
  - _Requirements: 51.2, 51.5, 51.6, 51.7, 51.8, 51.9, 52.1, 52.2, 52.3, 52.7, 52.9, 52.10, 53.3, 53.4, 53.5_
  - [x] 54.1 Di `screens/DefectTrackerScreen.tsx`, ganti cakupan `buildGroupScopeJql` dengan `scopeKeysFor` dan `buildDefectScopeJql`, ubah status menjadi `defectGroupPageStatus(patSaved, scope.keys.length > 0)`, hitung `taskOptions` dengan `projectTaskOptions(state.projects, state.activeProductId)`, tampilkan keadaan kosong `defect.page.noTask` (sumber bawaan) atau `defect.page.noScope` (sumber project), dan tetap panggil `applyJiraStatusesToGroups`. Di `utils/defectTracker.ts`, ganti `filterEnabled` menjadi `filterEnabled({ patSaved })` (benar tepat bila `patSaved === true`) dan perbarui `utils/__tests__/defectTracker.test.ts` untuk fungsi itu. Di `components/defect/DefectFilterSheet.tsx`, tambahkan prop `projectOptions`, `SelectField` Project (`defect.filter.project`, `defect.filter.project.all`, opsi `<judul> · <key>`) dan input key Jira Task (`defect.filter.taskKey`, `.ph` dengan contoh `BRIMO25-12345`, `.invalid`, `.hint`) di awal sheet, Apply lewat `validateFilters` dengan galat di field, dan Reset tetap `onApply(defaultFilters())`. Teruskan judul project terpilih ke `filterSummary`. Tambahkan kunci `defect.filter.project*`, `defect.filter.taskKey*`, `defect.filter.summary.project`, `defect.filter.summary.task`, `defect.page.noTask`, dan `defect.page.noScope` id dan en identik; hapus `defect.page.empty` bila tidak dipakai lagi.
    - _Requirements: 51.2, 51.5, 51.6, 51.7, 51.8, 51.9, 52.1, 52.2, 52.3, 52.7, 52.9_
    - _Depends on: 53.2, 53.4_
  - [x] 54.2 Di `components/defect/DefectCharts.tsx`, tambahkan grafik batang "Dibuat oleh" dari `countByReporter` (judul `defect.chart.reporter`) sesudah grafik Priority dan baris total `defect.chart.scopeTotal` dengan `total` respons Jira; catatan `defect.chart.limit` tetap. Tambahkan kedua kunci id dan en identik.
    - _Requirements: 53.3, 53.4, 53.5_
    - _Depends on: 54.1_
  - [x] 54.3 Cari pemakai `defectGroupScope` di seluruh `src`. Bila tidak ada pemakai produksi lagi, hapus `utils/defectGroupScope.ts` dan `utils/__tests__/defectGroupScope.test.ts`, lalu pindahkan impor di `utils/__tests__/defectTracker.test.ts` dan `utils/__tests__/defectFilters.test.ts` ke `buildDefectScopeJql` (asersi format JQL disesuaikan dengan masukan daftar key). Perbarui komentar kepala `DefectTrackerScreen.tsx` yang menyebut `defectGroupScope`.
    - _Requirements: 51.5_
    - _Depends on: 54.1_
  - [x] 54.4 Perbarui `screens/__tests__/defectTrackerScreen.test.ts` (string `scopeKeysFor`, `buildDefectScopeJql`, `defectGroupPageStatus(patSaved, scope.keys.length > 0)`, keadaan kosong baru, `applyJiraStatusesToGroups` tetap, `filterEnabled({ patSaved })`, `projectOptions={taskOptions}`), `components/defect/__tests__/defectFilterSheet.test.ts` (asersi "tanpa dropdown Jira Task" Requirement 45.1 diganti urutan Project, key Jira Task, lalu From/To, Priority, Status, Demand, Assignee; galat key; Reset), dan `utils/__tests__/defectFilterScope.test.ts` (asersi Requirement 45.2 diganti; `emptyTextKey` memperhitungkan field baru). Tambahkan tes sumber `DefectCharts` (`countByReporter`, `defect.chart.reporter`, `defect.chart.scopeTotal`) dan parity semua kunci baru.
    - _Requirements: 51.5, 51.7, 51.8, 52.1, 52.2, 52.3, 52.7, 52.9, 52.10, 53.3, 53.4_
    - _Depends on: 54.2, 54.3_

- [x] 55. ActionFab generik, FAB Defect, dan pilihan Jira Task di modal
  - _Requirements: 54.1, 54.2, 54.3, 54.4, 54.5, 54.6, 54.7, 54.8, 55.1, 55.2, 55.3, 55.4, 55.5, 55.6, 55.7, 57.3, 57.4, 57.5, 57.8_
  - [x] 55.1 Buat `utils/actionFab.ts` (`ActionFabItem<K>`, `ACTION_FAB_Z`, `toggleFabMenu`, `canPickFabItem`) dan `components/ActionFab.tsx` dengan isi `components/WorkspaceFab.tsx` saat ini, nilai tetap diganti props (`items`, `fabTargetId`, `fabA11yKey`, `closeA11yKey`, `tourScope`, `tour`, `onPick`), `pickItem` yang memeriksa `canPickFabItem` lalu `setMenuOpen(false); onPick(key);`, item nonaktif dengan `accessibilityState={{ disabled: true }}` dan warna `c.ink3`, serta `useBackClosable(menuOpen, () => setMenuOpen(false))`, penutup transparan, z-index `ACTION_FAB_Z`, dan pemicu tur mini yang sama. Ubah `components/WorkspaceFab.tsx` menjadi pembungkus tipis (entri dari `WORKSPACE_FAB_ITEMS` dan `ICON_OF`, `pickItem` memanggil `runWorkspaceFabItem(key, { onTrasher, onSqa, onExport })`). Di `utils/workspaceFab.ts`, jadikan `WorkspaceFabItem = ActionFabItem<WorkspaceFabKey>`, `WORKSPACE_FAB_Z = ACTION_FAB_Z`, dan ekspor ulang `toggleFabMenu`. `screens/WorkspaceScreen.tsx` tidak diubah di bagian FAB.
    - _Requirements: 54.5, 54.6_
    - _Depends on: 54.4_
  - [x] 55.2 Tulis `utils/__tests__/actionFab.test.ts` (contoh `canPickFabItem` dan `toggleFabMenu`; tes sumber `ActionFab.tsx`: tanpa `<Modal`, `useBackClosable(menuOpen, () => setMenuOpen(false))`, penutup `onPress={closeMenu}`, `zIndex: ACTION_FAB_Z.*`, `registerCoachActions(tourScope`, `loadCoachSeen(tourScope)`, `startTour(tourScope, tour, 'screen')`, `<CoachTarget id={fabTargetId}>`, `items.map`, tanpa `Alert.alert`, warna dari tema). Pindahkan asersi komponen di `utils/__tests__/workspaceFab.test.ts` ke berkas `ActionFab.tsx`, ganti asersi `pickItem` WorkspaceFab dengan `runWorkspaceFabItem(key, { onTrasher, onSqa, onExport })` dan `<ActionFab`, pertahankan asersi ikon dan string JSX WorkspaceScreen. Sesuaikan `components/coach/__tests__/coachTargets.test.ts` bila memeriksa target FAB di `WorkspaceFab.tsx`.
    - _Requirements: 54.5, 54.6_
    - _Depends on: 55.1_
  - [x] 55.3 Buat `utils/defectFab.ts` (`DefectFabKey`, `DEFECT_FAB_TARGET` `hist.fab`, `DEFECT_FAB_ITEMS` Manual `hist.fabManual` dan Generate `hist.fabGenerate`, `runDefectFabItem(key, canAct, open)`) dan `components/defect/DefectFab.tsx` (props `canAct`, `onOpen`; `ActionFab` dengan ikon `create-outline` dan `document-text-outline`, `disabled: !canAct`, `DEFECT_FAB_SCOPE`, `DEFECT_FAB_TOUR`). Di `constants/coachSteps.ts` (hanya dengan `str_replace`), tambahkan `DEFECT_FAB_SCOPE = 'history.fab'` dan `DEFECT_FAB_TOUR` tiga langkah (`hist.fab`, `hist.fabManual`, `hist.fabGenerate`, semua `before: 'openMenu'`, langkah terakhir `after: 'closeMenu'`), dan ganti `targetId` langkah `history.1` dari `hist.create` menjadi `hist.fab` (teks diperbarui di task 57.1). Tambahkan `coach.history.fab.1..3.title/body` id dan en identik di `i18n/locales/coachmark.ts` (hanya dengan `str_replace`). Di `screens/DefectTrackerScreen.tsx`, hapus `<CoachTarget id="hist.create">` beserta kedua tombolnya, render `<DefectFab canAct={canAct} onOpen={setTicketModal} />` sesudah `</Content>` di dalam `Screen`, dan beri ruang bawah konten untuk FAB. Tambahkan kunci `defect.fab.*` id dan en identik, lalu hapus `defect.page.create` dan `defect.page.generate` bila tidak dipakai lagi di mana pun.
    - _Requirements: 54.1, 54.2, 54.3, 54.4, 54.7, 54.8, 57.3, 57.4, 57.5, 57.8_
    - _Depends on: 55.1_
  - [x] 55.4 Tulis `utils/__tests__/defectFab.test.ts` (dua item berurutan, target, `runDefectFabItem` dengan `canAct` benar memanggil `open` dan salah tidak, parity `defect.fab.*`). Perbarui `screens/__tests__/defectTrackerScreen.test.ts` (tanpa `hist.create` dan tombol `defect.page.create`/`defect.page.generate`, `<DefectFab canAct={canAct}`, satu `DefectTicketModal` dengan `entry={ticketModal ?? 'manual'}`, urutan `hist.actions` lalu `{data}`), `constants/__tests__/coachSteps.test.ts` (Tur_FAB_Defect tiga langkah, `closeMenu` hanya di langkah terakhir, langkah `history.1` menunjuk `hist.fab`), `components/coach/__tests__/coachTargets.test.ts` (target `hist.fab`, `hist.fabManual`, `hist.fabGenerate` terpasang lewat `DefectFab`), dan `components/defect/__tests__/assigneePicker.test.ts` (asersi `defect.page.create` diganti kunci `defect.fab.manual` bila kunci lama dihapus).
    - _Requirements: 54.1, 54.2, 54.3, 54.4, 54.8, 57.3, 57.8_
    - _Depends on: 55.2, 55.3_
  - [x] 55.5 Buat `components/defect/JiraTaskPicker.tsx` (props `options`, `disabled`, `onPick`; `SelectField` dengan label `defect.ticket.taskPick.label`, placeholder `defect.ticket.taskPick.ph`, opsi `<judul project> · <key>`; tidak dirender bila opsi kosong). Tambahkan prop `taskOptions` di `DefectTicketModal` yang diisi `DefectTrackerScreen` dengan `taskOptions`. Di `DefectDraftPage`, render picker tepat di atas field `defect.ticket.taskLink.label`, nonaktif saat Jira Task terverifikasi atau sibuk, dan `onPick` mengisi input lalu menjalankan `checkTask(true)` di modal lewat prop baru. Di `DefectGenerateStep`, render picker di atas field Jira Task Link dan `onPick` mengisi `taskInput` serta menghapus galat field (pemeriksaan tetap saat Import). Field tetap dapat diketik manual. Tambahkan kunci `defect.ticket.taskPick.*` id dan en identik.
    - _Requirements: 55.1, 55.2, 55.3, 55.4, 55.5, 55.6, 55.7_
    - _Depends on: 55.3_
  - [x] 55.6 Tulis `components/defect/__tests__/jiraTaskPicker.test.ts` (tes sumber): picker sebelum field Jira Task Link di `DefectDraftPage` dan `DefectGenerateStep`, disembunyikan bila opsi kosong, nonaktif saat terverifikasi atau sibuk, pilihan Draft memicu pemeriksaan, pilihan Generate hanya mengisi field, `taskOptions` diteruskan dari `DefectTrackerScreen`, dan parity `defect.ticket.taskPick.*`. Pastikan tes Modal_Tiket yang ada tetap lulus.
    - _Requirements: 55.1, 55.3, 55.4, 55.5, 55.6, 55.7_
    - _Depends on: 55.5_

- [x] 56. Tarik untuk refresh di Defect Tracker
  - _Requirements: 56.1, 56.2, 56.3, 56.4, 56.5, 56.6, 56.7, 56.8, 56.9_
  - [x] 56.1 Buat `utils/defectPull.ts` (`shouldStartPull`, `isPullDone`). Di `screens/DefectTrackerScreen.tsx`, tambahkan `loadedKey` di `ChartState` yang diisi `refreshKey` saat efek grafik dimulai ketika respons berhasil atau gagal dengan token terbaru, state `pullKey`, `onPull` yang memakai `shouldStartPull` lalu `setPullKey(refreshKey + 1); refresh();`, efek yang mengosongkan `pullKey` saat `isPullDone` atau `querying` salah, dan `refreshControl={<RefreshControl refreshing={pullKey !== null} onRefresh={onPull} enabled={querying} ... />}` pada `Content` tanpa menimpa props dari `useCoachScroller`. Hapus tombol Refresh dan jadikan `<CoachTarget id="hist.actions">` hanya berisi Add Filter selebar penuh. `refresh()` tetap dipakai penutupan modal dan `TicketActionHost`. Hapus kunci `defect.actions.refresh` bila tidak dipakai lagi.
    - _Requirements: 56.1, 56.2, 56.3, 56.4, 56.5, 56.6, 56.7, 56.8_
    - _Depends on: 55.5_
  - [x] 56.2 Tulis `utils/__tests__/defectPull.test.ts` (tes properti Property 18; contoh `shouldStartPull` dan `isPullDone`). Perbarui `screens/__tests__/defectTrackerScreen.test.ts` (tanpa `defect.actions.refresh`, `RefreshControl` dengan `onRefresh={onPull}`, `hist.actions` hanya Add Filter tanpa `flexDirection: 'row'`, `closeTicket` tetap memanggil `refresh()`), dan pastikan kunci yang dihapus tidak ada di id dan en.
    - **Property 18: Indikator tarik berhenti setelah pemuatannya selesai**
    - **Validates: Requirements 56.1, 56.2, 56.3, 56.4, 56.5, 56.6, 56.7, 56.8, 56.9**
    - _Depends on: 56.1_

- [x] 57. Coachmark history dan New Project
  - _Requirements: 57.1, 57.2, 57.6, 57.7, 57.8_
  - [x] 57.1 Ubah berkas coach hanya dengan `str_replace`. Di `utils/coachmark.ts`, tambahkan `MENU_TOUR_VERSIONS` (`history: 2`) dan ubah `coachKey(menu)` agar menu dengan versi lebih dari 1 memakai `qavolution.coach.<menu>.full.v<versi>` (menu lain tetap `.v1`), lalu tambahkan `newProject: 2` di `SCREEN_TOUR_VERSIONS`. Di `constants/coachSteps.ts`, pastikan `COACH_STEPS_BY_MENU.history` berurutan `hist.fab`, `hist.actions`, `hist.charts` (scroll), `hist.table` (scroll), dan sisipkan langkah `screen.newProject.4` (`np.jiraTask`, kunci `coach.screen.newProject.4.title` dan `.body`) di antara `np.epic` dan `np.actions` tanpa menomori ulang id lama. Di `i18n/locales/coachmark.ts`, perbarui teks `coach.history.1.*` (FAB Manual dan Generate) dan `coach.history.2.*` (hanya Filter, sebut tarik untuk refresh), dan tambahkan `coach.screen.newProject.4.*`, id dan en identik.
    - _Requirements: 57.1, 57.2, 57.6, 57.7, 57.8_
    - _Depends on: 55.4, 56.2_
  - [x] 57.2 Perbarui `constants/__tests__/coachSteps.test.ts` (Tur_History empat langkah, `newProject` empat langkah, aturan 3 sampai 4 langkah), `components/coach/__tests__/coachTargets.test.ts` (`np.jiraTask` terpasang di `NewProjectScreen`, semua target Tur_History terpasang), `utils/__tests__/coachWhatsNew.test.ts` (`coachKey('history')` menjadi `qavolution.coach.history.full.v2`, menu lain tetap `.v1`, `screenCoachKey('newProject')` menjadi `.v2`, `tourSaveKeys('history', 'full')` memakai kunci baru, semua kunci tetap unik), dan `utils/__tests__/coachActions.test.ts` (aksi `openMenu` dan `closeMenu` di lingkup `history.fab`). Pastikan `components/coach/__tests__/coachmark.test.ts` tetap lulus.
    - _Requirements: 57.1, 57.2, 57.6, 57.7, 57.8_
    - _Depends on: 57.1_

- [x] 58. README dan verifikasi akhir
  - _Requirements: 58.1, 58.2, 58.3, 58.4, 58.5, 58.6_
  - [x] 58.1 Perbarui README root (`C:\Project_Hackathon_Kiro\README.md`) dan `QAvolution/README.md`: Jira Task wajib per project (+ New Project dan Generate Project, project lama lewat Detail Project), cakupan Defect Tracker dari Jira Task project In Progress dengan filter Project dan key, grafik "Dibuat oleh" dan total, FAB Defect Manual dan Generate, tarik untuk refresh, pagination dan urutan akses terakhir di Workspace, perbaikan Export PDF, dan izin screenshot (konsisten dengan task 49.1). Catat risiko: pembuatan project butuh PAT Jira dan jaringan, tiket project lama tidak tampil sampai Jira Task ditambahkan, grafik memakai 100 tiket terbaru. Tanpa data dummy dan tanpa kredensial.
    - _Requirements: 58.5_
    - _Depends on: 57.2_
  - [x] 58.2 Jalankan `tsc --noEmit` dan jest penuh. Pastikan `preservation.test.ts` lulus, `STATE_VERSION` tetap 2, Berkas_Terkunci tidak diubah (`git -C C:\Project_Hackathon_Kiro diff --stat` untuk keempat berkas kosong), `package.json` dan `package-lock.json` tanpa dependensi baru, tanpa `Alert.alert` baru di berkas yang dibuat atau diubah, kunci i18n id dan en identik, kunci yang dihapus tidak dipakai lagi, tidak ada berkas sementara di repo, dan tidak ada identifier rusak (`wieth`, `eashboare`, `voie`, `targetIe`). Perbaiki kegagalan seminimal mungkin.
    - _Requirements: 58.1, 58.2, 58.3, 58.4, 58.6_
    - _Depends on: 58.1_

## Notes

- Tasks bertanda `*` adalah tes properti tambahan dan boleh dilewati untuk MVP. Tes lain wajib.
- Tidak ada task checkpoint terpisah: setiap task selesai dengan `tsc --noEmit` bersih dan jest suite terkait lulus, dan task 58.2 menjalankan jest penuh. Bila muncul pertanyaan di tengah task, tanyakan ke user.
- Tes properti memakai fast-check, minimal 100 iterasi, satu tes per properti, dengan tag `Feature: phase12-enhancement, Property N: <judul>`.
- Asersi tes sumber yang mengunci teks lama diganti di task yang sama dengan perubahan kodenya, bukan dihapus tanpa pengganti.
- Penghapusan `utils/defectGroupScope.ts` (task 54.3) dilakukan sesudah layar memakai `utils/defectScope.ts`, karena sebelum itu layar masih memakainya.
- Langkah `history.1` dipindah ke `hist.fab` di task 55.3 bersamaan dengan hilangnya `hist.create`, agar tes target coach tetap lulus. Teks dan versi penanda diubah di task 57.1.
- Berkas coach (`constants/coachSteps.ts`, `utils/coachmark.ts`, `i18n/locales/coachmark.ts`, berkas di `components/coach/`) hanya diubah dengan `str_replace` (riwayat korupsi teks lewat PowerShell). Berkas lain juga ditulis lewat alat edit berkas, bukan PowerShell. Setelah menulis, baca ulang bagian yang diubah.
- Build APK berikutnya wajib `build-apk.ps1 -Clean` (konfigurasi plugin `withSecureWindow` berubah). Build dan uji perangkat dikerjakan user.
- Terminal sering tanpa output: jalankan node lewat path lengkap `C:\Users\90187245\nodejs\node-v22.23.4-win-x64\node.exe`, arahkan keluaran ke `$env:TEMP`, baca dengan alat baca berkas, lalu hapus. Jest pakai `--forceExit`, satu proses sekali jalan. Jangan pakai kata `help` sebagai pola jest.
- Git root ada di `C:\Project_Hackathon_Kiro` (`git -C C:\Project_Hackathon_Kiro`).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["48.1", "49.1", "50.1"] },
    { "id": 1, "tasks": ["48.2", "48.4", "50.2", "50.3"] },
    { "id": 2, "tasks": ["48.3", "48.5", "50.4", "50.5", "51.1"] },
    { "id": 3, "tasks": ["51.2", "51.3", "53.1"] },
    { "id": 4, "tasks": ["51.4", "53.2", "53.3"] },
    { "id": 5, "tasks": ["52.1", "52.3", "53.4"] },
    { "id": 6, "tasks": ["52.2", "54.1"] },
    { "id": 7, "tasks": ["52.4", "54.2", "54.3"] },
    { "id": 8, "tasks": ["54.4"] },
    { "id": 9, "tasks": ["55.1"] },
    { "id": 10, "tasks": ["55.2", "55.3"] },
    { "id": 11, "tasks": ["55.4", "55.5"] },
    { "id": 12, "tasks": ["55.6", "56.1"] },
    { "id": 13, "tasks": ["56.2"] },
    { "id": 14, "tasks": ["57.1"] },
    { "id": 15, "tasks": ["57.2"] },
    { "id": 16, "tasks": ["58.1"] },
    { "id": 17, "tasks": ["58.2"] }
  ]
}
```
