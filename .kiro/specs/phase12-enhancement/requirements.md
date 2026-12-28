# Requirements Document

## Introduction

Phase 12 Enhancement melanjutkan Phase 12 (Preview SC Page dan Export PDF) dengan enam kelompok perubahan di aplikasi QAvolution:

1. **Export PDF.** Tombol Export nonaktif selama hasil tampil, state export dipisah per tab (Project dan Link), dan PDF_Lokal tidak lagi mencetak teks "Screen Capture" di sampul maupun nama berkas di bawah gambar yang berhasil tampil.
2. **Screenshot.** FLAG_SECURE dimatikan lewat opsi plugin di `app.json`, sehingga screenshot dan rekam layar diizinkan di semua build. Plugin tetap ada agar dapat diaktifkan kembali.
3. **Tabel Workspace.** Baris diurutkan berdasarkan akses terakhir seperti Dashboard, dengan Pager di bawah tabel (bawaan 5 baris, pilihan 5/10/20/50/100).
4. **Jira Task per project.** Setiap project punya satu Jira_Task. Field ini wajib di + New Project dan Generate Project, dan project lama dapat menambahkannya di Detail Project.
5. **Defect Tracker.** Cakupan bawaan berasal dari Jira_Task project In Progress di produk aktif, bukan dari data `defectGroups` lokal. Ada filter Project dan key Jira Task, grafik "Dibuat oleh" dengan total tiket, FAB dengan item Manual dan Generate, pilihan Jira Task dari project di modal tiket, dan tarik untuk refresh.
6. **Coachmark.** Tur history, tur mini FAB Defect, dan langkah `np.jiraTask` di tur New Project.

Penomoran requirement dilanjutkan dari Phase 12 (terakhir Requirement 40). Tanpa backend dan tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Build berikutnya wajib `build-apk.ps1 -Clean` karena konfigurasi plugin native berubah.

## Glossary

- **Layar_Export**: sub-layar Workspace `screens/ScExportScreen.tsx` yang dibuka dari item FAB "Export PDF".
- **Tab_Project**: mode Layar_Export dengan sumber project lokal (`mode === 'project'`).
- **Tab_Link**: mode Layar_Export dengan sumber link SC_Page (`mode === 'link'`).
- **State_Tab**: nilai `ExportState` (`utils/scExportState.ts`) milik satu tab. Fase: `idle`, `resolving`, `confluence`, `building`, `done`, `error`.
- **Fase_Sibuk**: fase `resolving`, `confluence`, atau `building` (`isBusy` benar).
- **Cache_Export**: folder `cache/sc-export/` untuk PDF hasil dan gambar sementara Export PDF.
- **PDF_Lokal**: PDF yang dibuat di HP dari ScDocument lewat `buildScPdfHtml` dan `expo-print`.
- **Sampul**: bagian awal PDF_Lokal berisi judul project, produk, status, PN tester, tanggal export, dan ringkasan hasil.
- **ScPdfLabels**: tipe label teks PDF_Lokal di `utils/scPdfHtml.ts`, diisi `scPdfLabelsOf` di `store/StoreProvider.tsx`.
- **FLAG_SECURE**: flag jendela Android yang memblokir screenshot dan rekam layar, ditambahkan plugin `plugins/withSecureWindow.js` ke MainActivity.
- **Tabel_Workspace**: tabel project di tab Workspace (`screens/WorkspaceScreen.tsx`) dari `workspaceSummary` lalu `filterWorkspaceRows`.
- **Pager**: baris paging di bawah tabel berisi tombol `<`, nomor halaman, tombol `>`, dan pemilih jumlah baris.
- **Ukuran_Halaman**: jumlah baris per halaman Tabel_Workspace, salah satu dari 5, 10, 20, 50, 100.
- **Urutan_Akses**: urutan `compareProjectsByActivity` di `store/scenario.ts`: `lastActivityAt` terbaru lebih dulu (cadangan `createdAt`), seri diurutkan id menurun.
- **Jira_Task**: issue Jira non-sub-task (mis. Task SIT atau UAT) yang menjadi parent tiket defect (sub-task `Defect Task`). Disimpan per project sebagai `jiraTaskKey` dan `jiraTaskTitle`.
- **Key_Jira_Task**: key issue hasil `parseJiraIssueKey` (pola `^[A-Z][A-Z0-9_]*-\d+$` setelah huruf besar), dari key saja, link `/browse/KEY`, atau `?selectedIssue=KEY`.
- **Pemeriksa_Jira_Task**: fungsi `checkJiraTask` di `utils/jiraTaskCheck.ts` yang memeriksa format, PAT Jira, dan `getIssue` lalu `decideSitLookup`.
- **Produk_Aktif**: produk `state.activeProductId`.
- **Project_In_Progress**: project berstatus `Approved` (ditampilkan "In Progress" lewat `statusGroup`).
- **Defect_Tracker**: layar `screens/DefectTrackerScreen.tsx` (tab `history`).
- **Cakupan_Bawaan**: daftar Key_Jira_Task unik dari Project_In_Progress di Produk_Aktif yang punya `jiraTaskKey` valid.
- **Cakupan_Aktif**: daftar Key_Jira_Task yang dipakai JQL grafik dan tabel Defect_Tracker setelah filter Project dan key Jira Task diterapkan.
- **Sheet_Filter**: bottom sheet `components/defect/DefectFilterSheet.tsx`.
- **ActionFab**: komponen generik `components/ActionFab.tsx` berisi tombol melayang dan menu inline.
- **FAB_Defect**: ActionFab di Defect_Tracker dengan item Manual dan Generate.
- **Modal_Tiket**: `components/defect/DefectTicketModal.tsx` dengan halaman `DefectDraftPage` (entry manual) dan `DefectGenerateStep` (entry generate).
- **Pilihan_Jira_Task**: pemilih Jira_Task dari project di atas field Jira Task Link di Modal_Tiket.
- **Tur_History**: tur lengkap menu `history` di `COACH_STEPS_BY_MENU.history`.
- **Tur_FAB_Defect**: tur mini Menu FAB_Defect dengan lingkup `history.fab`.
- **Berkas_Terkunci**: `src/constants/theme.ts`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, `src/screens/LoginScreen.tsx`.

## Requirements

### Requirement 41: Tombol Export nonaktif saat hasil tampil

**User Story:** Sebagai tester, saya ingin tombol Export nonaktif selama hasil export masih tampil, supaya saya tidak membuat PDF yang sama dua kali tanpa sengaja.

#### Acceptance Criteria

41.1. WHILE State_Tab tab aktif berfase `done`, THE Layar_Export SHALL menonaktifkan tombol Export.
41.2. WHILE State_Tab salah satu tab berada di Fase_Sibuk, THE Layar_Export SHALL menonaktifkan tombol Export.
41.3. WHILE State_Tab tab aktif berfase `idle` atau `error`, tidak ada tab di Fase_Sibuk, dan sumber tab aktif terisi (project terpilih di Tab_Project atau link tidak kosong di Tab_Link), THE Layar_Export SHALL mengaktifkan tombol Export.
41.4. WHEN user memilih project yang berbeda dari project terpilih di Tab_Project, THE Layar_Export SHALL mengembalikan State_Tab Tab_Project dari `done` atau `error` ke `idle`.
41.5. WHEN teks link di Tab_Link diubah (diketik atau ditempel), THE Layar_Export SHALL mengembalikan State_Tab Tab_Link dari `done` atau `error` ke `idle`.

### Requirement 42: State export per tab

**User Story:** Sebagai tester, saya ingin hasil export Tab_Project dan Tab_Link terpisah, supaya hasil satu sumber tidak muncul saat saya membuka sumber lain.

#### Acceptance Criteria

42.1. THE Layar_Export SHALL menyimpan satu State_Tab untuk Tab_Project dan satu State_Tab untuk Tab_Link.
42.2. WHEN user berpindah tab, THE Layar_Export SHALL menampilkan langkah, hasil, atau galat dari State_Tab tab tujuan saja.
42.3. WHEN export dijalankan dari satu tab, THE Layar_Export SHALL menerapkan setiap event export hanya ke State_Tab tab itu, dan State_Tab tab lain SHALL tetap sama.
42.4. WHEN export baru dimulai di satu tab, THE Layar_Export SHALL menghapus berkas sementara tab itu saja dan mempertahankan berkas hasil tab lain.
42.5. WHEN Layar_Export ditutup, THE Layar_Export SHALL menghapus seluruh Cache_Export.
42.6. FOR ALL urutan event export dan perpindahan tab acak, State_Tab sebuah tab SHALL hanya berubah oleh event yang ditujukan ke tab itu.

### Requirement 43: Isi PDF lokal tanpa teks berlebih

**User Story:** Sebagai tester, saya ingin PDF lokal hanya memuat judul dan evidence yang perlu, supaya dokumen lebih ringkas.

#### Acceptance Criteria

43.1. THE Sampul PDF_Lokal SHALL dimulai dengan judul project tanpa paragraf "Screen Capture" di atasnya.
43.2. WHEN gambar evidence berhasil disematkan sebagai data URI, THE PDF_Lokal SHALL menampilkan gambar tanpa teks nama berkas di bawahnya, dan nama berkas ter-escape SHALL hanya muncul di atribut `alt` gambar itu.
43.3. IF gambar evidence gagal dimuat, THEN THE PDF_Lokal SHALL menampilkan nama berkas gambar itu dengan tanda gagal dimuat.
43.4. THE PDF_Lokal SHALL menampilkan evidence video sebagai nama berkas.
43.5. THE ScPdfLabels, `scPdfLabelsOf`, dan kamus i18n SHALL tidak lagi memuat label `coverTitle` dan kunci `scx.pdf.coverTitle`.
43.6. FOR ALL ScDocument, setiap judul, nilai Sampul, kolom Tabel_TC, label device, dan nama berkas evidence video atau gambar gagal SHALL muncul ter-escape sebagai teks di HTML PDF, dan setiap nama berkas gambar yang berhasil SHALL muncul ter-escape di atribut `alt`.

### Requirement 44: Screenshot diizinkan

**User Story:** Sebagai tester, saya ingin bisa mengambil screenshot di aplikasi, supaya saya bisa melampirkan tampilan aplikasi ke laporan.

#### Acceptance Criteria

44.1. THE `app.json` SHALL mendaftarkan plugin sebagai `["./plugins/withSecureWindow", { "enabled": false }]`.
44.2. WHERE plugin withSecureWindow menerima opsi `enabled: false`, THE plugin SHALL mengembalikan konfigurasi tanpa mengubah MainActivity.
44.3. THE berkas `plugins/withSecureWindow.js` SHALL tetap ada dengan `addSecureFlag` yang tidak berubah, sehingga FLAG_SECURE dapat diaktifkan kembali dengan menghapus opsi `enabled: false`.
44.4. THE README root dan `QAvolution/README.md` SHALL menyatakan bahwa screenshot dan rekam layar diizinkan di semua build, mencatat risikonya, menjelaskan cara mengaktifkan kembali FLAG_SECURE, dan mewajibkan `build-apk.ps1 -Clean` untuk build berikutnya.

### Requirement 45: Urutan Tabel_Workspace berdasarkan akses terakhir

**User Story:** Sebagai tester, saya ingin project yang terakhir saya buka tampil paling atas di Workspace, sama seperti Dashboard.

#### Acceptance Criteria

45.1. THE `workspaceSummary` SHALL mengurutkan baris project Produk_Aktif menurut Urutan_Akses.
45.2. THE `filterWorkspaceRows` SHALL mempertahankan urutan baris dari `workspaceSummary`.
45.3. FOR ALL state, urutan id baris `workspaceSummary` SHALL sama dengan urutan id project produk itu yang diurutkan dengan `compareProjectsByActivity`.

### Requirement 46: Ukuran halaman Tabel_Workspace

**User Story:** Sebagai tester, saya ingin memilih jumlah baris per halaman, supaya daftar project panjang tetap mudah dibaca.

#### Acceptance Criteria

46.1. THE Tabel_Workspace SHALL memakai Ukuran_Halaman 5 sebagai bawaan setiap layar Workspace dipasang.
46.2. THE Pager SHALL menyediakan pilihan Ukuran_Halaman 5, 10, 20, 50, dan 100 dengan urutan itu.
46.3. IF nilai ukuran yang dipilih di luar daftar Ukuran_Halaman, THEN THE parser ukuran Workspace SHALL mengembalikan 5.
46.4. THE pilihan ukuran tabel tiket Defect (`PAGE_SIZES` dan `DEFAULT_PAGE_SIZE` di `utils/pagination.ts`) SHALL tetap sama.

### Requirement 47: Pager Tabel_Workspace

**User Story:** Sebagai tester, saya ingin berpindah halaman tabel Workspace, supaya saya bisa melihat semua project tanpa menggulir daftar yang sangat panjang.

#### Acceptance Criteria

47.1. WHILE hasil filter Tabel_Workspace memuat minimal satu project, THE Workspace SHALL menampilkan Pager di bawah tabel dengan tombol `<`, nomor halaman dari `visiblePages`, tombol `>`, dan pemilih Ukuran_Halaman.
47.2. THE Tabel_Workspace SHALL menampilkan baris hasil filter dengan indeks dari `(halaman - 1) * ukuran` sampai sebelum `halaman * ukuran`.
47.3. WHEN teks pencarian, status, tanggal, atau Ukuran_Halaman berubah, THE Workspace SHALL kembali ke halaman 1.
47.4. IF jumlah hasil berkurang sehingga halaman aktif melebihi jumlah halaman, THEN THE Workspace SHALL menampilkan halaman terakhir yang ada.
47.5. THE tombol `<` SHALL nonaktif di halaman 1, dan tombol `>` SHALL nonaktif di halaman terakhir.
47.6. WHEN nomor halaman diketuk, THE Workspace SHALL menampilkan halaman itu.
47.7. THE teks jumlah SHALL berbunyi "Menampilkan {from}–{to} dari {n} project" (id) dan "Showing {from}–{to} of {n} projects" (en), dengan `n` jumlah hasil filter dan `from`, `to` dari `pageRange`.
47.8. THE konten Workspace SHALL punya ruang bawah sehingga Pager tidak tertutup FAB Workspace.
47.9. FOR ALL daftar baris, Ukuran_Halaman, dan halaman, gabungan `pageSlice` semua halaman berurutan SHALL sama dengan daftar asli, dan setiap irisan SHALL berisi paling banyak `ukuran` baris.

### Requirement 48: Model Jira_Task di project

**User Story:** Sebagai tester, saya ingin setiap project menyimpan Jira Task-nya, supaya tiket defect project itu dapat dicari dan dibuat tanpa mengetik ulang key.

#### Acceptance Criteria

48.1. THE tipe Project SHALL punya field opsional `jiraTaskKey` (Key_Jira_Task) dan `jiraTaskTitle` (judul issue).
48.2. WHEN state dimuat, THE `deserialize` SHALL membuang `jiraTaskKey` yang bukan Key_Jira_Task valid beserta `jiraTaskTitle`, membuang `jiraTaskTitle` yang bukan string, dan membuang `jiraTaskTitle` tanpa `jiraTaskKey`, tanpa menolak state.
48.3. THE `isProject` SHALL menerima project dengan nilai `jiraTaskKey` atau `jiraTaskTitle` apa pun, dan pembersihan nilai rusak SHALL hanya dilakukan `sanitizeProjectJiraTask`.
48.4. THE `STATE_VERSION` SHALL tetap 2.
48.5. FOR ALL state dengan Jira_Task valid, serialisasi lalu `deserialize` SHALL mempertahankan `jiraTaskKey` dan `jiraTaskTitle` setiap project (round-trip).
48.6. WHEN `setProjectJiraTask(projectId, { key, title })` dipanggil dengan Key_Jira_Task valid, THE store SHALL menyimpan key huruf besar dan judul yang dipangkas pada project itu tanpa mengubah field lain.
48.7. WHEN `setProjectJiraTask(projectId, null)` dipanggil, THE store SHALL menghapus `jiraTaskKey` dan `jiraTaskTitle` project itu.
48.8. IF project tidak ada, key tidak valid, atau nilai sama dengan yang tersimpan, THEN THE `setProjectJiraTask` SHALL mengembalikan state yang sama.
48.9. THE ProjectInput SHALL menerima `jiraTaskKey` dan `jiraTaskTitle` opsional, dan `createProject` SHALL menyimpan keduanya bila key valid serta menolak key tidak valid dengan galat field `jiraTaskKey`.
48.10. THE Pemeriksa_Jira_Task SHALL mengembalikan key dan judul Jira_Task, atau satu kunci galat dari `defect.sit.invalid`, `defect.pat.missing`, `defect.sit.notFound`, `defect.error.pat`, `defect.error.network`, `defect.error.parent`, dan `defect.error.generic`.
48.11. IF format input tidak valid atau PAT Jira belum tersimpan, THEN THE Pemeriksa_Jira_Task SHALL mengembalikan galat tanpa request ke Jira.
48.12. THE Modal_Tiket SHALL memakai Pemeriksa_Jira_Task untuk pemeriksaan Jira Task (tombol Check dan blur) dengan hasil dan kunci galat yang sama seperti sebelumnya.

### Requirement 49: Jira_Task wajib di + New Project dan Generate Project

**User Story:** Sebagai tester, saya ingin mengisi Jira Task saat membuat project, supaya tiket defect project itu langsung muncul di Defect Tracker.

#### Acceptance Criteria

49.1. THE form + New Project SHALL menampilkan field Jira Task tepat setelah field Epic, di dalam CoachTarget `np.jiraTask`, dengan placeholder dari kunci `sc.new.jiraTaskPh` ("Jira SIT, UAT dll").
49.2. IF field Jira Task kosong atau bukan key atau link Jira yang valid saat Simpan, THEN THE form SHALL menampilkan galat di bawah field tanpa membuat project dan tanpa request ke Jira.
49.3. WHEN format Jira Task valid saat Simpan, THE form SHALL memeriksa Jira_Task dengan Pemeriksa_Jira_Task sebelum project dibuat.
49.4. IF Pemeriksa_Jira_Task mengembalikan galat (termasuk PAT belum tersimpan atau jaringan gagal), THEN THE form SHALL menampilkan pesan galat di bawah field Jira Task dan tidak membuat project.
49.5. WHEN Pemeriksa_Jira_Task berhasil, THE form SHALL membuat project dengan `jiraTaskKey` dan `jiraTaskTitle` hasil pemeriksaan.
49.6. WHILE pemeriksaan Jira_Task berjalan, THE form SHALL menonaktifkan tombol simpan.
49.7. THE form Generate Project (`ScenarioImportScreen`) SHALL menampilkan field Jira Task yang sama dengan aturan 49.2 sampai 49.6, dan `createProjectFromImport` SHALL meneruskan `jiraTaskKey` dan `jiraTaskTitle` ke `createProject`.
49.8. THE alur pembuatan project dari SC Page (`ScenarioShareImportScreen`, SQA Generate, dan Restore lewat `createProjectFromSharedPage`) SHALL membuat project tanpa Jira_Task seperti sebelumnya.

### Requirement 50: Jira_Task di Detail Project

**User Story:** Sebagai tester, saya ingin melihat, menambah, dan mengubah Jira Task di Detail Project, supaya project lama dan project tertaut juga masuk cakupan Defect Tracker.

#### Acceptance Criteria

50.1. THE Detail Project SHALL menampilkan baris Jira Task berisi key dan judul Jira_Task, atau teks "Belum ada Jira Task" bila project belum punya Jira_Task.
50.2. WHERE project belum punya Jira_Task, THE baris Jira Task SHALL menampilkan tombol "Tambah".
50.3. WHERE project sudah punya Jira_Task, THE baris Jira Task SHALL menampilkan tombol "Ubah" dan tombol buka di Jira.
50.4. WHEN tombol Tambah atau Ubah diketuk, THE Detail Project SHALL membuka dialog input Jira Task berisi key saat ini, tanpa `Alert.alert`.
50.5. WHEN Simpan di dialog diketuk, THE dialog SHALL memeriksa input dengan Pemeriksa_Jira_Task, lalu bila berhasil menyimpan lewat `setProjectJiraTask`, menutup dialog, dan menampilkan snackbar sukses.
50.6. IF pemeriksaan gagal, THEN THE dialog SHALL tetap terbuka dan menampilkan pesan galat di bawah input.
50.7. WHEN tombol back sistem ditekan saat dialog terbuka dan pemeriksaan tidak berjalan, THE dialog SHALL tertutup tanpa menyimpan.
50.8. WHEN tombol buka di Jira diketuk, THE Detail Project SHALL membuka `jiraBrowseUrl(key)`; IF tautan gagal dibuka, THEN THE Detail Project SHALL menampilkan snackbar galat.
50.9. THE baris Jira Task SHALL tampil untuk semua project, termasuk project tertaut (`scShared`).

### Requirement 51: Cakupan bawaan Defect_Tracker dari Jira_Task

**User Story:** Sebagai tester, saya ingin Defect Tracker menampilkan semua tiket defect dari Jira Task project yang sedang berjalan, siapa pun pembuatnya.

#### Acceptance Criteria

51.1. THE Cakupan_Bawaan SHALL berisi Key_Jira_Task unik dari setiap Project_In_Progress di Produk_Aktif yang punya `jiraTaskKey` valid.
51.2. WHILE filter Project dan filter key Jira Task kosong, THE Defect_Tracker SHALL memakai Cakupan_Bawaan sebagai Cakupan_Aktif.
51.3. THE JQL grafik dan tabel SHALL berupa klausa `parent = KEY` untuk satu key atau `parent in (K1, K2, ...)` untuk beberapa key (format yang sama dengan `buildGroupScopeJql` lama), digabung `DEFECT_LIST_JQL` dan filter lain dengan `AND`, dengan `ORDER BY` di akhir.
51.4. THE Defect_Tracker SHALL menampilkan tiket dalam Cakupan_Aktif dari reporter mana pun.
51.5. THE data `defectGroups` lokal SHALL tidak menentukan Cakupan_Aktif, sedangkan `attachTicketToGroup` dan `applyJiraStatusesToGroups` SHALL tetap berjalan seperti sebelumnya.
51.6. IF Cakupan_Aktif kosong, THEN THE Defect_Tracker SHALL tidak memanggil Jira untuk grafik dan tabel.
51.7. IF Cakupan_Aktif kosong dan filter Project serta key kosong, THEN THE Defect_Tracker SHALL menampilkan keadaan kosong yang mengarahkan user menambah Jira Task di Detail Project.
51.8. IF Cakupan_Aktif kosong karena filter Project, THEN THE Defect_Tracker SHALL menampilkan keadaan kosong yang mengarahkan user mengubah filter.
51.9. WHILE PAT Jira tersimpan, THE Defect_Tracker SHALL mengaktifkan item FAB_Defect walau Cakupan_Aktif kosong.
51.10. FOR ALL kumpulan project dan Produk_Aktif, Cakupan_Bawaan SHALL memuat tepat key valid dari Project_In_Progress produk itu tanpa duplikat.
51.11. FOR ALL daftar Key_Jira_Task tak kosong dan JQL tambahan, JQL cakupan SHALL memuat setiap key tepat sekali di klausa parent, dan bila JQL tambahan memuat `ORDER BY`, `ORDER BY` SHALL muncul tepat sekali di akhir.

### Requirement 52: Filter Project dan key Jira Task

**User Story:** Sebagai tester, saya ingin memfilter Defect Tracker per project atau per key Jira Task, supaya saya bisa melihat tiket project lain atau Jira Task yang belum tersimpan di project.

#### Acceptance Criteria

52.1. THE Sheet_Filter SHALL menampilkan pemilih Project berisi pilihan "Semua (bawaan)" dan setiap project Produk_Aktif yang punya Jira_Task, apa pun statusnya.
52.2. THE Sheet_Filter SHALL menampilkan input key Jira Task dengan contoh format `BRIMO25-12345`.
52.3. IF input key Jira Task tidak kosong dan bukan Key_Jira_Task valid saat Apply, THEN THE Sheet_Filter SHALL menampilkan galat dan tidak menerapkan filter.
52.4. WHEN key Jira Task valid diterapkan, THE Cakupan_Aktif SHALL hanya berisi key itu, walau Project juga dipilih.
52.5. WHEN Project dipilih tanpa key Jira Task, THE Cakupan_Aktif SHALL hanya berisi Jira_Task project itu.
52.6. IF project terpilih tidak lagi ada di Produk_Aktif atau tidak punya Jira_Task, THEN THE Cakupan_Aktif SHALL kosong.
52.7. WHEN Reset diketuk, THE Sheet_Filter SHALL mengosongkan Project dan key Jira Task bersama filter lain, sehingga Cakupan_Bawaan berlaku lagi.
52.8. THE `isDefaultFilters`, `activeFilterCount`, dan `filterSummary` SHALL memperhitungkan Project dan key Jira Task.
52.9. WHILE PAT Jira tersimpan, THE tombol Add Filter SHALL aktif, termasuk saat Cakupan_Aktif kosong atau hasil 0 tiket.
52.10. THE asersi tes yang menyatakan filter Jira Task dihapus (Phase 10 Requirement 45.1 dan 45.2) SHALL diganti dengan asersi filter Project dan key Jira Task.
52.11. FOR ALL filter dan kumpulan project, `scopeKeysFor` SHALL mengembalikan `[key]` bila key Jira Task valid, Jira_Task project terpilih bila hanya Project yang dipilih, dan Cakupan_Bawaan bila keduanya kosong.

### Requirement 53: Grafik "Dibuat oleh" dan total tiket

**User Story:** Sebagai tester, saya ingin melihat siapa yang membuat tiket dan berapa total tiket dalam cakupan, supaya saya tahu sebaran pelapor.

#### Acceptance Criteria

53.1. THE `countByReporter` SHALL menghitung tiket per reporter (`IssueRow.reporter`), terbanyak dahulu, dengan reporter kosong sebagai `-`.
53.2. FOR ALL daftar tiket, jumlah seluruh bagian `countByReporter` SHALL sama dengan jumlah masukan dan setiap label SHALL muncul sekali.
53.3. THE DefectCharts SHALL menampilkan grafik "Dibuat oleh" dari `countByReporter` atas tiket grafik.
53.4. THE DefectCharts SHALL menampilkan jumlah total tiket dalam Cakupan_Aktif dari nilai `total` respons Jira.
53.5. WHERE total lebih besar dari jumlah tiket grafik, THE DefectCharts SHALL tetap menampilkan catatan batas 100 tiket terbaru (`showChartLimitNote`).

### Requirement 54: FAB Defect Tracker

**User Story:** Sebagai tester, saya ingin membuat tiket Manual atau Generate dari satu tombol melayang, supaya layar Defect Tracker lebih lega.

#### Acceptance Criteria

54.1. THE Defect_Tracker SHALL mengganti tombol "Buat Tiket Temuan" dan "Generate Tiket Defect" dengan FAB_Defect di kanan bawah dengan CoachTarget `hist.fab`.
54.2. WHEN FAB_Defect diketuk, THE FAB_Defect SHALL menampilkan menu dengan dua item berurutan: "Manual" (CoachTarget `hist.fabManual`) dan "Generate" (CoachTarget `hist.fabGenerate`).
54.3. WHEN item Manual atau Generate dipilih, THE Defect_Tracker SHALL menutup menu dan membuka Modal_Tiket dengan entry `manual` atau `generate`.
54.4. IF aksi tidak diizinkan (`canAct` salah), THEN THE item Manual dan Generate SHALL tampil nonaktif dan tidak membuka Modal_Tiket.
54.5. THE ActionFab SHALL menerima props item, id CoachTarget FAB, lingkup tur, langkah tur mini, dan handler pilihan, serta memuat menu inline, penutup transparan, penutupan lewat back sistem, lapisan z-index, dan pemicu tur mini yang sebelumnya ada di WorkspaceFab.
54.6. THE WorkspaceFab SHALL menjadi pembungkus tipis ActionFab dengan item, ikon, tur mini, perilaku, dan string JSX `<WorkspaceFab onTrasher={openTrasher} onSqa={openSqa} onExport={openExport} />` di WorkspaceScreen yang tetap sama.
54.7. THE konten Defect_Tracker SHALL punya ruang bawah sehingga baris terakhir tabel tidak tertutup FAB_Defect.
54.8. THE teks FAB_Defect SHALL memakai kunci i18n `defect.fab.*` dengan kunci id dan en yang identik.

### Requirement 55: Pilihan Jira_Task di Modal_Tiket

**User Story:** Sebagai tester, saya ingin memilih Jira Task dari daftar project saat membuat tiket, supaya saya tidak perlu menyalin key.

#### Acceptance Criteria

55.1. WHERE minimal satu project Produk_Aktif punya Jira_Task, THE `DefectDraftPage` dan `DefectGenerateStep` SHALL menampilkan Pilihan_Jira_Task di atas field Jira Task Link.
55.2. THE Pilihan_Jira_Task SHALL menampilkan judul project dan Key_Jira_Task setiap opsi.
55.3. WHEN opsi dipilih di `DefectDraftPage`, THE Modal_Tiket SHALL mengisi field Jira Task Link dengan key opsi itu dan menjalankan pemeriksaan Jira Task seperti tombol Check.
55.4. WHEN opsi dipilih di `DefectGenerateStep`, THE langkah Generate SHALL mengisi field Jira Task Link dengan key opsi itu dan menghapus galat field, dan pemeriksaan `getIssue` SHALL tetap dijalankan saat Import.
55.5. THE field Jira Task Link SHALL tetap dapat diketik manual.
55.6. WHILE Jira Task sudah terverifikasi atau Modal_Tiket sibuk, THE Pilihan_Jira_Task SHALL nonaktif.
55.7. WHERE tidak ada project Produk_Aktif dengan Jira_Task, THE Modal_Tiket SHALL menyembunyikan Pilihan_Jira_Task.

### Requirement 56: Tarik untuk refresh di Defect_Tracker

**User Story:** Sebagai tester, saya ingin menarik layar ke bawah untuk memuat ulang tiket, supaya tidak perlu tombol Refresh terpisah.

#### Acceptance Criteria

56.1. THE Defect_Tracker SHALL menghapus tombol Refresh.
56.2. THE `Content` Defect_Tracker SHALL memakai `RefreshControl`.
56.3. WHEN user menarik konten ke bawah saat `querying` benar, THE Defect_Tracker SHALL memuat ulang grafik dan tabel dan menampilkan indikator tarik.
56.4. WHEN pemuatan grafik untuk tarikan itu selesai (berhasil atau gagal), THE Defect_Tracker SHALL menghentikan indikator tarik.
56.5. IF user menarik saat `querying` salah, THEN THE Defect_Tracker SHALL tidak memuat ulang dan tidak menampilkan indikator tarik.
56.6. THE baris CoachTarget `hist.actions` SHALL hanya memuat tombol Add Filter selebar penuh.
56.7. WHEN Modal_Tiket ditutup dengan tiket baru, THE Defect_Tracker SHALL memuat ulang grafik dan tabel seperti sebelumnya.
56.8. THE kamus i18n SHALL tidak lagi memuat kunci yang tidak dipakai, termasuk `defect.actions.refresh`, `defect.page.create`, dan `defect.page.generate` bila tidak dipakai di tempat lain.
56.9. FOR ALL urutan tarikan dan penyelesaian pemuatan, indikator tarik SHALL berhenti hanya setelah pemuatan grafik yang dimulai oleh tarikan itu atau sesudahnya selesai.

### Requirement 57: Coachmark history, FAB Defect, dan New Project

**User Story:** Sebagai pengguna, saya ingin tur menjelaskan FAB Defect, filter, dan field Jira Task yang baru.

#### Acceptance Criteria

57.1. THE Tur_History SHALL memuat empat langkah berurutan: `hist.fab`, `hist.actions`, `hist.charts` (scroll), dan `hist.table` (scroll).
57.2. WHEN pengguna yang sudah melihat Tur_History versi sebelumnya membuka Defect_Tracker, THE Tur_History SHALL berjalan sekali lagi dengan penanda versi baru.
57.3. THE Tur_FAB_Defect SHALL memuat tiga langkah berurutan: `hist.fab`, `hist.fabManual`, dan `hist.fabGenerate`, dengan aksi `openMenu` sebelum setiap langkah dan `closeMenu` sesudah langkah terakhir.
57.4. WHEN FAB_Defect pertama kali diketuk dan penanda Tur_FAB_Defect belum ada, THE FAB_Defect SHALL memulai Tur_FAB_Defect.
57.5. WHILE dialog, overlay, banner persetujuan, atau tur lain aktif, THE Tur_FAB_Defect SHALL tidak dimulai.
57.6. THE tur layar `newProject` SHALL memuat empat langkah berurutan: `np.folder`, `np.epic`, `np.jiraTask`, dan `np.actions`.
57.7. WHEN pengguna yang sudah melihat tur `newProject` versi sebelumnya membuka form + New Project, THE tur `newProject` SHALL berjalan sekali lagi dengan penanda versi baru.
57.8. THE teks langkah baru dan langkah yang diubah SHALL dua bahasa dengan kunci id dan en yang identik.

### Requirement 58: Batasan, dokumentasi, dan verifikasi

**User Story:** Sebagai pemilik aplikasi, saya ingin batasan proyek tetap terjaga dan dokumentasi menjelaskan perubahan.

#### Acceptance Criteria

58.1. THE aplikasi SHALL mempertahankan `STATE_VERSION` 2 dan Berkas_Terkunci tanpa perubahan.
58.2. THE `package.json` SHALL tidak menambah dependensi baru.
58.3. THE berkas yang dibuat atau diubah di fase ini SHALL tidak menambah pemanggilan `Alert.alert`.
58.4. THE kamus i18n SHALL memuat kunci id dan en yang identik, dan kunci yang tidak lagi dipakai SHALL dihapus.
58.5. THE README root dan `QAvolution/README.md` SHALL menjelaskan Jira Task wajib per project, cakupan Defect Tracker yang baru, FAB Defect, tarik untuk refresh, pagination Workspace, dan izin screenshot, tanpa data dummy dan tanpa kredensial.
58.6. THE repo SHALL tidak memuat berkas sementara dan identifier rusak (mis. `wieth`, `eashboare`, `voie`, `targetIe`).

## Asumsi dan Pertanyaan Terbuka

- **A27.** Ukuran_Halaman Workspace bawaan 5 dengan pilihan 5/10/20/50/100, dan tidak disimpan antar pembukaan layar.
- **A28.** Urutan Tabel_Workspace memakai `compareProjectsByActivity` yang sama dengan Dashboard. Fungsi itu berada di `store/scenario.ts` dan dipakai ulang oleh `store/projectActivity.ts`.
- **A29.** Tombol Export aktif kembali saat user memilih project lain atau mengubah link. Memilih project yang sama tidak mereset hasil.
- **A30.** Nama berkas di bawah gambar dihapus hanya untuk gambar yang berhasil tampil. Video dan gambar gagal tetap ditulis namanya.
- **A31.** Jira_Task wajib di + New Project dan Generate Project. Tanpa PAT Jira atau jaringan, project tidak dapat dibuat dari dua form itu (berbeda dengan Epic, yang hanya memberi peringatan).
- **A32.** Tur_History adalah tur menu (`COACH_STEPS_BY_MENU`), bukan tur layar, sehingga `SCREEN_TOUR_VERSIONS` (bertipe `ScreenTourId`) tidak dapat dipakai. Versi penanda Tur_History dinaikkan lewat peta versi tur menu tersendiri (lihat design).
- **A33.** Aturan lama Add Filter (nonaktif bila 0 tiket tanpa filter, Phase 10 Requirement 55) diganti Requirement 52.9, karena user perlu filter untuk mengganti cakupan saat Cakupan_Bawaan kosong atau tanpa tiket.
- **A34.** Pilihan Jira_Task di `DefectGenerateStep` hanya mengisi field. Pemeriksaan Jira tetap terjadi saat Import, sama seperti input manual.
- **A35.** Grafik memakai 100 tiket terbaru (`CHART_ISSUE_LIMIT`), sedangkan total tiket berasal dari `total` respons Jira, sehingga jumlah grafik "Dibuat oleh" bisa lebih kecil dari total.
- **A36.** Tiket project lama tidak tampil di cakupan bawaan sampai Jira_Task ditambahkan di Detail Project, atau sampai user memakai filter key Jira Task.
