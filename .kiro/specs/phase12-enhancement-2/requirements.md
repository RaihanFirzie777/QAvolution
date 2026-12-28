# Requirements Document

## Introduction

Phase 12 Enhancement 2 menambah empat perbaikan pada Defect Tracker dan Workspace QAvolution (Expo SDK 58, React Native 0.88, TypeScript):

1. **State UI sesi.** Filter dan pencarian Defect Tracker, serta filter, pencarian, halaman, dan ukuran halaman Workspace bertahan saat user pindah tab selama satu sesi login. State hanya disimpan di memori dan hilang saat logout atau aplikasi dimatikan (keputusan user 1=b).
2. **Saran key Jira Task.** Field key Jira Task di sheet filter Defect menampilkan maksimal 3 saran saat input berpola `KODE-` diikuti minimal 3 angka (mis. `BRIMO25-123`). Saran diambil dari Jira Task project di Workspace lebih dulu (tanpa jaringan), lalu dilengkapi Jira issue picker bila saran lokal kurang dari 3 (keputusan user 2).
3. **Defect Rate.** Grafik "Dibuat oleh" diganti kartu Defect Rate: jumlah tiket defect yang belum selesai (`statusCategory != Done`) dibagi jumlah scenario (TC) project di cakupan, dikali 100%. Kartu menampilkan "–" bila key filter tidak cocok dengan project mana pun di Workspace produk aktif atau project di cakupan belum punya TC (keputusan user 3=b).
4. **Tata letak tabel tiket.** Pencarian tiket pindah ke kiri tombol Filter di baris aksi (di atas grafik). Teks "Menampilkan x–y dari n data" pindah tepat di bawah judul tabel. Footer tabel memakai TablePager (tombol `<` dan `>`, nomor halaman, pemilih ukuran). Kunci teks pager menjadi kunci umum.

Penomoran requirement dilanjutkan dari Phase 12 Enhancement Filter (terakhir Requirement 65). Tanpa backend dan tanpa paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

## Glossary

- **Sesi**: rentang waktu sejak `MainTabNavigator` dipasang setelah login sampai dibongkar karena logout atau aplikasi dimatikan.
- **State_UI_Sesi**: tipe `SessionUiState` di `utils/sessionUiState.ts` berisi `productId`, `defectFilters`, `defectSearch`, `workspaceFilter`, `workspacePage`, dan `workspacePageSize`.
- **State_Awal_Sesi**: konstanta `INITIAL_SESSION_UI` (`productId` null, `defectFilters` sama dengan `defaultFilters()`, `defectSearch` `''`, `workspaceFilter` sama dengan `EMPTY_WORKSPACE_FILTER`, `workspacePage` 1, `workspacePageSize` `DEFAULT_WORKSPACE_PAGE_SIZE`).
- **Penyedia_State_Sesi**: komponen `SessionUiProvider` di `navigation/SessionUiState.tsx` yang memegang State_UI_Sesi di memori.
- **Hook_State_Sesi**: hook `useSessionUiState()` di `navigation/SessionUiState.tsx`.
- **Sanitasi_Produk**: fungsi murni `sanitizeForProduct(state, projects, productId)` di `utils/sessionUiState.ts`.
- **Produk_Aktif**: `state.activeProductId` di store.
- **Defect_Tracker**: layar `screens/DefectTrackerScreen.tsx` (tab `history`).
- **Workspace**: layar `screens/WorkspaceScreen.tsx`.
- **DefectFilters**: tipe filter Defect_Tracker di `utils/defectFilters.ts`.
- **Filter_Workspace**: tipe `WorkspaceFilter` (`query`, `status`, `dateFrom`, `dateTo`) di `store/workspaceSummary.ts`.
- **Jira_Task_Valid**: key `jiraTaskKey` project yang lolos `projectTaskKey` di `utils/defectScope.ts`.
- **Sheet_Filter_Defect**: `components/defect/DefectFilterSheet.tsx`.
- **Field_Key_Task**: input key Jira Task di Sheet_Filter_Defect.
- **Pola_Saran**: input yang setelah di-trim cocok dengan `^[A-Za-z][A-Za-z0-9_]*-\d{3,}$`.
- **Saran_Key**: item `{ key, title }` yang ditampilkan di bawah Field_Key_Task.
- **Saran_Lokal**: Saran_Key dari `ProjectTaskOption` Produk_Aktif yang `taskKey`-nya berawalan input huruf besar.
- **Saran_Remote**: Saran_Key dari `pickIssues` (Jira issue picker).
- **Batas_Saran**: 3, jumlah maksimal Saran_Key yang ditampilkan.
- **Jeda_Saran**: 400 ms, jeda sebelum `pickIssues` dipanggil.
- **Daftar_Saran**: komponen `components/defect/TaskKeySuggestions.tsx`.
- **Klien_Jira**: objek dari `createJiraClient` di `services/jiraClient.ts`.
- **Cakupan_Aktif**: `ScopeResolution` (`keys`, `source`) hasil `scopeKeysFor` di Defect_Tracker.
- **Project_Cakupan**: project yang TC-nya dihitung Defect Rate. Sumber `default`: project Produk_Aktif berstatus `Approved` dengan Jira_Task_Valid. Sumber `project`: project terpilih di Produk_Aktif. Sumber `key`: project Produk_Aktif dengan Jira_Task_Valid sama dengan key filter.
- **Jumlah_Scenario**: total TC (`scenarioTestCasesForProject(state, id).length`) seluruh Project_Cakupan.
- **Jumlah_Defect_Terbuka**: `total` hasil `searchIssues` dengan JQL Cakupan_Aktif dan filter ditambah `statusCategory != Done`.
- **Defect_Rate**: Jumlah_Defect_Terbuka dibagi Jumlah_Scenario dikali 100.
- **Kartu_Defect_Rate**: bagian Defect_Rate di `components/defect/DefectCharts.tsx`.
- **Tanda_Kosong**: teks `–` (en dash) yang ditampilkan saat Defect_Rate tidak dapat dihitung.
- **Baris_Aksi_Defect**: isi `<CoachTarget id="hist.actions">` di Defect_Tracker.
- **Field_Cari_Tiket**: komponen `components/defect/DefectSearchField.tsx`.
- **Tabel_Tiket**: `components/defect/DefectIssueTable.tsx`.
- **Teks_Rentang**: teks `t('defect.table.footer.showing', { from, to, total })` ("Menampilkan {from}–{to} dari {total} data").
- **Pager**: komponen `components/TablePager.tsx`.
- **Berkas_Coach**: `constants/coachSteps.ts`, `utils/coachmark.ts`, `i18n/locales/coachmark.ts`, dan berkas di `components/coach/`.
- **Berkas_Terkunci**: `src/constants/theme.ts`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, `src/screens/LoginScreen.tsx`.
- **Tes_Sumber**: tes Jest yang membaca isi berkas sumber lewat `fs.readFileSync` dan memeriksa string atau pola.

## Requirements

### Requirement 66: State UI selama sesi

**User Story:** Sebagai tester, saya ingin filter, pencarian, dan halaman tabel tetap seperti terakhir saya atur saat kembali ke tab Defect Tracker atau Workspace, supaya saya tidak perlu mengatur ulang setiap pindah tab.

#### Acceptance Criteria

66.1. THE Penyedia_State_Sesi SHALL memegang State_UI_Sesi di state React dan memulainya dari State_Awal_Sesi.
66.2. THE `MainTabNavigator` SHALL memasang Penyedia_State_Sesi di dalam `StoreProvider` dan `CoachmarkProvider` sehingga membungkus `MainTabContent`.
66.3. THE Hook_State_Sesi SHALL mengembalikan `defectFilters`, `defectSearch`, `workspaceFilter`, `workspacePage`, dan `workspacePageSize` beserta setter `setDefectFilters`, `setDefectSearch`, `setWorkspaceFilter`, `setWorkspacePage`, dan `setWorkspacePageSize`.
66.4. IF Hook_State_Sesi dipanggil di luar Penyedia_State_Sesi, THEN THE Hook_State_Sesi SHALL melempar `Error` dengan pesan yang menyebut `SessionUiProvider`.
66.5. THE `setWorkspaceFilter` SHALL menerima nilai Filter_Workspace atau fungsi pembaru `(f) => Filter_Workspace`.
66.6. WHEN setter dipanggil dengan nilai yang identik (`Object.is`) dengan nilai saat ini, THE Penyedia_State_Sesi SHALL mempertahankan objek State_UI_Sesi yang sama.
66.7. THE Defect_Tracker SHALL membaca filter yang diterapkan (`applied`) dari `defectFilters` dan teks pencarian (`searchTerm`) dari `defectSearch` lewat Hook_State_Sesi, menggantikan `useState` lokal.
66.8. THE Workspace SHALL membaca `filter` dari `workspaceFilter`, `page` dari `workspacePage`, dan `pageSize` dari `workspacePageSize` lewat Hook_State_Sesi, menggantikan `useState` lokal.
66.9. WHEN user pindah dari tab Defect_Tracker atau Workspace ke tab lain lalu kembali dalam Sesi yang sama, THE layar SHALL menampilkan filter, pencarian, halaman, dan ukuran halaman terakhir.
66.10. WHEN Sesi berakhir karena logout atau aplikasi dimatikan, THE State_UI_Sesi SHALL hilang, dan Sesi berikutnya SHALL mulai dari State_Awal_Sesi.
66.11. THE State_UI_Sesi SHALL hanya disimpan di memori, tanpa `AsyncStorage`, `SecureStore`, maupun store persisten.
66.12. WHILE store tidak sedang memuat, WHEN `state.projects` atau Produk_Aktif berubah, THE Penyedia_State_Sesi SHALL menerapkan Sanitasi_Produk ke State_UI_Sesi.
66.13. THE Sanitasi_Produk SHALL mengosongkan `defectFilters.projectId` (menjadi null) bila project itu tidak ada di Produk_Aktif atau tidak punya Jira_Task_Valid.
66.14. WHEN `productId` masukan berbeda dari `state.productId`, THE Sanitasi_Produk SHALL mengubah `workspacePage` menjadi 1 dan `productId` menjadi `productId` masukan.
66.15. THE Sanitasi_Produk SHALL mempertahankan `defectSearch`, `workspaceFilter`, `workspacePageSize`, dan field `defectFilters` selain `projectId`.
66.16. FOR ALL State_UI_Sesi, daftar project, dan `productId`, Sanitasi_Produk SHALL idempoten (`sanitizeForProduct(sanitizeForProduct(s, p, id), p, id)` sama dengan `sanitizeForProduct(s, p, id)`).
66.17. WHEN Sanitasi_Produk tidak mengubah field apa pun, THE Sanitasi_Produk SHALL mengembalikan objek State_UI_Sesi yang sama (referensi sama).
66.18. THE `utils/sessionUiState.ts` SHALL murni: tanpa React, tanpa import native, dan tanpa request jaringan.

### Requirement 67: Saran key Jira Task di sheet filter

**User Story:** Sebagai tester, saya ingin saran key Jira Task saat mengetik di filter Defect Tracker, supaya saya tidak salah ketik key dan cepat menemukan Task yang sudah saya kenal.

#### Acceptance Criteria

67.1. THE `shouldSuggest(input)` di `utils/taskKeySuggest.ts` SHALL bernilai benar tepat bila input adalah Pola_Saran.
67.2. THE `localSuggestions(options, input)` SHALL mengembalikan Saran_Lokal dengan urutan `options`, satu item per `taskKey`, dengan `title` dari `taskTitle` atau `projectTitle` bila `taskTitle` kosong.
67.3. THE `mergeSuggestions(local, remote, limit)` SHALL mengembalikan Saran_Lokal lebih dulu lalu Saran_Remote, satu item per key (dibandingkan huruf besar), paling banyak `limit` item, dengan `limit` bawaan Batas_Saran.
67.4. THE Klien_Jira SHALL menyediakan `pickIssues({ query, currentJql? })` yang mengembalikan `ClientResult<{ key: string; title: string }[]>`.
67.5. WHEN `pickIssues` dipanggil dengan `query` tidak kosong setelah di-trim, THE Klien_Jira SHALL mengirim GET ke `/rest/api/2/issue/picker` di host `JIRA_BASE_URL` dengan parameter `query` ter-encode, `currentJQL` ter-encode (bawaan `issuetype = Task`), `showSubTasks=false`, dan `showSubTaskParent=false`.
67.6. WHEN `pickIssues` dipanggil dengan `query` kosong setelah di-trim, THE Klien_Jira SHALL mengembalikan hasil `[]` tanpa request.
67.7. IF PAT Jira belum tersimpan, THEN THE `pickIssues` SHALL mengembalikan galat `JIRA_CLIENT_MESSAGES.patMissing` tanpa memanggil `fetchFn`.
67.8. THE `pickIssues` SHALL membaca `sections[].issues[]`, mengambil `key` yang cocok dengan pola key issue Jira, judul dari `summaryText` atau `summary` dengan tag HTML dibuang, dan membuang key ganda.
67.9. IF respons picker bukan objek dengan larik `sections`, THEN THE `pickIssues` SHALL mengembalikan galat `JIRA_CLIENT_MESSAGES.badResponse`.
67.10. IF request picker gagal karena HTTP atau jaringan, THEN THE `pickIssues` SHALL mengembalikan galat dengan pemetaan yang sama dengan request baca Klien_Jira lain, dan PAT SHALL tidak muncul di pesan maupun log.
67.11. THE Daftar_Saran SHALL menampilkan paling banyak Batas_Saran baris berisi key dan judul, dan WHEN satu baris diketuk, THE Daftar_Saran SHALL memanggil `onPick(key)`.
67.12. THE baris Daftar_Saran SHALL punya tinggi area sentuh minimal 44, `accessibilityRole="button"`, dan label aksesibilitas berisi key dan judul.
67.13. WHEN teks Field_Key_Task berubah menjadi Pola_Saran, THE Sheet_Filter_Defect SHALL menampilkan Saran_Lokal di bawah Field_Key_Task pada render yang sama, tanpa jeda.
67.14. WHEN teks Field_Key_Task berubah menjadi Pola_Saran dan Saran_Lokal kurang dari Batas_Saran, THE Sheet_Filter_Defect SHALL memanggil `pickIssues` sesudah Jeda_Saran tanpa perubahan teks berikutnya.
67.15. WHEN teks Field_Key_Task berubah sebelum Jeda_Saran berakhir, THE Sheet_Filter_Defect SHALL membatalkan pemanggilan `pickIssues` yang menunggu.
67.16. WHEN respons `pickIssues` tiba untuk teks yang sudah bukan teks terbaru, THE Sheet_Filter_Defect SHALL mengabaikan respons itu (token permintaan).
67.17. IF `pickIssues` gagal, melempar, atau PAT belum tersimpan, THEN THE Sheet_Filter_Defect SHALL menampilkan Saran_Lokal saja tanpa pesan galat.
67.18. WHILE teks Field_Key_Task bukan Pola_Saran, THE Sheet_Filter_Defect SHALL menyembunyikan Daftar_Saran.
67.19. WHEN Saran_Key diketuk, THE Sheet_Filter_Defect SHALL mengisi Field_Key_Task dengan key itu, menghapus galat key, dan menyembunyikan Daftar_Saran sampai teks diubah lagi.
67.20. THE Sheet_Filter_Defect SHALL tetap memvalidasi key Jira Task hanya saat Apply, seperti sebelumnya.
67.21. THE Sheet_Filter_Defect SHALL menerima prop `pickIssues` yang diteruskan Defect_Tracker dari Klien_Jira yang sudah ada.
67.22. WHEN Sheet_Filter_Defect ditutup, THE Sheet_Filter_Defect SHALL membatalkan jeda yang menunggu dan mengabaikan respons `pickIssues` yang masih berjalan.
67.23. FOR ALL daftar Saran_Lokal dan Saran_Remote, hasil `mergeSuggestions` SHALL berisi paling banyak `limit` item dengan key unik, setiap item SHALL berasal dari salah satu masukan, dan Saran_Lokal unik SHALL muncul sebelum Saran_Remote.
67.24. THE `utils/taskKeySuggest.ts` SHALL murni: tanpa React, tanpa import native, dan tanpa request jaringan.

### Requirement 68: Defect Rate

**User Story:** Sebagai QA lead, saya ingin melihat perbandingan defect yang masih terbuka dengan jumlah scenario di cakupan, supaya saya tahu kualitas rilis sekilas tanpa menghitung sendiri.

#### Acceptance Criteria

68.1. THE `scopeScenarioCount({ projects, productId, scope, projectId, tcCountOf })` di `utils/defectRate.ts` SHALL menentukan Project_Cakupan dari `scope.source` sesuai Glossary, dengan `projectId` filter sebagai project terpilih untuk sumber `project`.
68.2. IF `scope.source` adalah `key` atau `project` dan Project_Cakupan kosong, THEN THE `scopeScenarioCount` SHALL mengembalikan `{ kind: 'unlinked' }`.
68.3. IF Project_Cakupan tidak kosong dan Jumlah_Scenario 0, THEN THE `scopeScenarioCount` SHALL mengembalikan `{ kind: 'noScenario' }`.
68.4. IF `scope.source` adalah `default` dan Project_Cakupan kosong, THEN THE `scopeScenarioCount` SHALL mengembalikan `{ kind: 'noScenario' }`.
68.5. WHEN Jumlah_Scenario lebih dari 0, THE `scopeScenarioCount` SHALL mengembalikan `{ kind: 'ok', count, projects }` dengan `count` sama dengan Jumlah_Scenario dan `projects` berisi id Project_Cakupan.
68.6. THE `defectRate(open, scenarios)` SHALL mengembalikan null bila `scenarios` bukan bilangan bulat lebih dari 0 atau `open` bukan bilangan bulat tidak negatif, dan selain itu `open / scenarios * 100`.
68.7. THE `formatRate(value, locale)` SHALL memformat nilai dengan satu angka desimal diikuti `%`, memakai koma desimal untuk `id` dan titik desimal untuk `en` (mis. `"12,5%"` dan `"12.5%"`).
68.8. THE `defectRateView(scenario, open)` SHALL memetakan hasil `scopeScenarioCount` dan status Jumlah_Defect_Terbuka (`loading`, `ok`, `error`) ke tampilan `loading`, `ok`, `unlinked`, `noScenario`, atau `error`.
68.9. WHEN grafik Defect_Tracker dimuat, THE Defect_Tracker SHALL memanggil `searchIssues({ jql: combineExtraJql(jql, 'statusCategory != Done'), startAt: 0, maxResults: 1 })` di efek grafik dengan token permintaan yang sama dengan pencarian grafik.
68.10. WHEN respons Jumlah_Defect_Terbuka tiba dengan token terbaru, THE Defect_Tracker SHALL menyimpan `total` respons sebagai Jumlah_Defect_Terbuka, atau status `error` bila gagal atau melempar.
68.11. WHEN respons Jumlah_Defect_Terbuka tiba dengan token lama, THE Defect_Tracker SHALL mengabaikan respons itu.
68.12. THE Defect_Tracker SHALL menghitung Jumlah_Scenario dengan `tcCountOf = (id) => scenarioTestCasesForProject(state, id).length`.
68.13. THE `DefectCharts` SHALL menerima prop `rate` dan menampilkan Kartu_Defect_Rate di posisi bekas grafik "Dibuat oleh" (sesudah Priority, sebelum tiket per hari).
68.14. WHILE tampilan Defect_Rate `ok`, THE Kartu_Defect_Rate SHALL menampilkan `formatRate(value, lang)` dalam teks besar dan keterangan `t('defect.rate.caption', { open, n })` ("{open} defect terbuka dari {n} scenario").
68.15. WHILE tampilan Defect_Rate `unlinked`, `noScenario`, atau `error`, THE Kartu_Defect_Rate SHALL menampilkan Tanda_Kosong dengan keterangan `defect.rate.unlinked`, `defect.rate.noScenario`, atau `defect.rate.failed`.
68.16. WHILE tampilan Defect_Rate `loading`, THE Kartu_Defect_Rate SHALL menampilkan Skeleton.
68.17. THE `countByReporter`, tes Property 17 Phase 12 Enhancement, Tes_Sumber grafik "Dibuat oleh", dan kunci `defect.chart.reporter` SHALL dihapus.
68.18. THE kamus i18n SHALL memuat kunci `defect.rate.title`, `defect.rate.caption`, `defect.rate.unlinked`, `defect.rate.noScenario`, dan `defect.rate.failed` di id dan en.
68.19. FOR ALL Project, Produk_Aktif, Cakupan_Aktif, dan `tcCountOf`, hasil `scopeScenarioCount` SHALL sama dengan model referensi sederhana yang menyaring project sesuai Glossary Project_Cakupan.
68.20. FOR ALL bilangan bulat `open` tidak negatif dan `scenarios` positif, `formatRate(defectRate(open, scenarios), 'id')` dan `formatRate(defectRate(open, scenarios), 'en')` SHALL hanya berbeda pada pemisah desimal, dan angkanya SHALL berbeda paling banyak 0,05 dari `open / scenarios * 100`.
68.21. THE `utils/defectRate.ts` SHALL murni: tanpa React, tanpa import native, dan tanpa request jaringan.

### Requirement 69: Tata letak tabel tiket Defect Tracker

**User Story:** Sebagai tester, saya ingin pencarian tiket di samping tombol Filter dan info jumlah data di bawah judul tabel, supaya kontrol tabel berkumpul di satu tempat dan footer tabel sama dengan Workspace.

#### Acceptance Criteria

69.1. THE Field_Cari_Tiket SHALL berisi input pencarian, ikon `search-outline`, tombol hapus `close-circle` berlabel `defect.table.search.clear` saat input tidak kosong, `returnKeyType="search"`, `maxLength={SEARCH_MAX_LENGTH}`, dan pengiriman setelah jeda `SEARCH_DEBOUNCE_MS` (600 ms) atau saat tombol cari keyboard ditekan, dipindah dari Tabel_Tiket dengan perilaku yang sama.
69.2. THE Field_Cari_Tiket SHALL menerima props `value`, `onSearch`, dan `disabled?`, memulai teks input dari `value`, dan memanggil `onSearch(term)` hanya bila teks ternormalisasi berbeda dari `value`.
69.3. THE Baris_Aksi_Defect SHALL berupa satu `View` baris berisi Field_Cari_Tiket (lebar `flex: 1`) di kiri lalu tombol Filter di kanan.
69.4. THE Field_Cari_Tiket di Defect_Tracker SHALL memakai `value={searchTerm}`, `onSearch={setSearchTerm}`, dan `disabled={!addFilterEnabled}`.
69.5. THE Baris_Aksi_Defect SHALL tetap berada di dalam `Content` sesudah Notice PAT dan sebelum grafik, sehingga section Jira Defect Tickets tetap di bawah Defect Charts.
69.6. THE Tabel_Tiket SHALL tidak lagi menerima prop `searchable` dan `onSearch`, dan SHALL menerima prop `searching?: boolean` untuk memilih teks kosong `defect.table.search.empty`.
69.7. THE Defect_Tracker SHALL mengirim `searching={normalizeSearchTerm(searchTerm) !== ''}` ke Tabel_Tiket.
69.8. WHILE data Tabel_Tiket siap dan total lebih dari 0, THE Tabel_Tiket SHALL menampilkan Teks_Rentang tepat di bawah judul, sebelum isi tabel.
69.9. WHILE data Tabel_Tiket siap dan total lebih dari 0, THE Tabel_Tiket SHALL menampilkan Pager di bawah isi tabel dengan `page`, `total`, `pageSize`, `sizes={PAGE_SIZES}`, `onPage`, dan `onPageSize`.
69.10. WHEN ukuran halaman dipilih di Pager Tabel_Tiket, THE Tabel_Tiket SHALL memakai `parsePageSize` dan kembali ke halaman 1.
69.11. THE Tabel_Tiket SHALL menghapus footer lama (tombol Sebelumnya dan Berikutnya berlabel, nomor halaman, SelectField ukuran, dan gaya `bar`, `sizeBox`, `pager`, `pageBtn`, `navBtn`, `searchBox`, `searchIcon`, `searchClear`, `barText`).
69.12. THE halaman hasil modal tiket (`DefectResultPage`) SHALL memakai Tabel_Tiket dengan tata letak yang sama, tanpa Field_Cari_Tiket.
69.13. THE page, ukuran halaman, pemuatan, token permintaan, dan clamp halaman Tabel_Tiket SHALL tetap seperti sebelumnya.

### Requirement 70: Kunci teks pager umum

**User Story:** Sebagai pengembang, saya ingin Pager memakai kunci teks umum, supaya Pager dapat dipakai Workspace dan Defect Tracker tanpa kunci khusus layar.

#### Acceptance Criteria

70.1. THE Pager SHALL memakai kunci `pager.prev`, `pager.next`, `pager.page`, `pager.rowsPerPage`, dan `pager.perPage`.
70.2. THE kamus i18n SHALL memuat kunci `pager.prev` ("Halaman sebelumnya" / "Previous page"), `pager.next` ("Halaman berikutnya" / "Next page"), `pager.page` ("Halaman {n}" / "Page {n}"), `pager.rowsPerPage` ("Baris per halaman" / "Rows per page"), dan `pager.perPage` ("{n} / halaman" / "{n} / page") di `i18n/locales/common.ts` id dan en.
70.3. THE kamus i18n SHALL menghapus kunci `ws.pager.*` dari id dan en.
70.4. IF kunci `defect.table.footer.prev`, `defect.table.footer.next`, `defect.table.footer.perPage`, `defect.table.prev`, `defect.table.next`, `defect.table.page`, atau `defect.table.rowsPerPage` tidak lagi dipakai di `src` (termasuk tes), THEN THE kamus i18n SHALL menghapus kunci itu dari id dan en.
70.5. THE kunci `defect.table.footer.showing` SHALL tetap dipakai untuk Teks_Rentang.

### Requirement 71: Coachmark Defect Tracker

**User Story:** Sebagai pengguna baru, saya ingin tur menjelaskan pencarian dan tombol Filter di baris aksi yang baru, supaya saya tahu letak keduanya.

#### Acceptance Criteria

71.1. THE target coachmark `hist.actions` SHALL membungkus Baris_Aksi_Defect berisi Field_Cari_Tiket dan tombol Filter.
71.2. THE teks `coach.history.2.body` id dan en SHALL menyebut pencarian tiket, tombol Filter di sebelahnya, jumlah filter aktif, dan tarik layar ke bawah untuk memuat ulang.
71.3. IF teks `coach.history.3.body` menyebut "Dibuat oleh" atau "Created by", THEN THE teks itu SHALL diganti dengan teks yang menyebut Defect Rate.
71.4. THE id langkah, `targetId`, urutan langkah, dan versi penanda tur `history` SHALL tetap sama.
71.5. THE Berkas_Coach SHALL hanya diubah dengan penggantian string (`str_replace`).

### Requirement 72: Batasan, dokumentasi, dan verifikasi

**User Story:** Sebagai pemilik aplikasi, saya ingin batasan proyek tetap terjaga dan dokumentasi menjelaskan perubahan fase ini.

#### Acceptance Criteria

72.1. THE aplikasi SHALL mempertahankan `STATE_VERSION` 2 dan Berkas_Terkunci tanpa perubahan.
72.2. THE `package.json` dan `package-lock.json` SHALL tidak menambah dependensi baru.
72.3. THE berkas yang dibuat atau diubah di fase ini SHALL tidak memuat pemanggilan `Alert.alert`.
72.4. THE kamus i18n SHALL memuat kunci id dan en yang identik di setiap modul, dan kunci yang tidak lagi dipakai SHALL dihapus setelah dicari di seluruh `src` termasuk tes.
72.5. THE Klien_Jira SHALL hanya mengirim PAT ke host `JIRA_BASE_URL`, dan PAT SHALL tidak muncul di pesan, hasil, maupun log.
72.6. THE README root dan `QAvolution/README.md` SHALL menjelaskan State_UI_Sesi, saran key Jira Task, Defect_Rate, dan tata letak tabel tiket baru, tanpa data dummy dan tanpa kredensial.
72.7. THE repo SHALL tidak memuat berkas sementara dan identifier rusak (`wieth`, `eashboare`, `voie`, `targetIe`).
72.8. WHEN setiap task selesai, THE proyek SHALL lulus `tsc --noEmit` tanpa galat dan jest suite yang terkait task itu SHALL lulus.

## Asumsi dan Pertanyaan Terbuka

- **A45.** Keputusan user 1=b: State_UI_Sesi hanya di memori. Halaman dan ukuran halaman Tabel_Tiket Defect tidak termasuk State_UI_Sesi (keputusan hanya menyebut filter dan pencarian Defect), jadi Tabel_Tiket kembali ke halaman 1 setiap tab Defect_Tracker dibuka.
- **A46.** Sanitasi_Produk hanya mengosongkan `projectId`. Key Jira Task yang diketik user (`taskKey`) dipertahankan saat produk berubah karena key tidak terikat ke produk. Bila key tidak cocok dengan project di produk baru, Kartu_Defect_Rate menampilkan Tanda_Kosong dengan alasan `unlinked`.
- **A47.** Saran_Key hanya tampil untuk Pola_Saran (keputusan user 2). Input berupa link `/browse/` atau key dengan kurang dari 3 angka tidak memunculkan saran. Pemanggilan `pickIssues` dilewati bila Saran_Lokal sudah 3.
- **A48.** Jira issue picker (`/rest/api/2/issue/picker`) belum diuji di Jira BRI. Bila endpoint ditolak atau formatnya berbeda, sheet tetap memakai Saran_Lokal tanpa pesan galat. Klien_Jira tidak punya mekanisme timeout sendiri; `pickIssues` mengikuti jalur baca yang sama (`getJson`) sehingga kegagalan jaringan dipetakan ke galat `network`.
- **A49.** Defect_Rate adalah rasio kasar: pembilang tiket defect di bawah Jira Task cakupan, penyebut TC lokal di HP. Nilai bisa lebih dari 100% dan tidak dibatasi. Bila filter Status berisi status kategori Done, Jumlah_Defect_Terbuka bernilai 0 sehingga Defect_Rate 0%.
- **A50.** Pencarian tiket (Field_Cari_Tiket) tidak memengaruhi Jumlah_Defect_Terbuka maupun grafik, sama seperti sebelumnya (pencarian hanya untuk tabel).
- **A51.** Kartu_Defect_Rate berada di dalam badan grafik, jadi tidak tampil saat grafik kosong (0 tiket) atau masih memuat. Saat 0 tiket, kartu kosong grafik (`defect.chart.empty`) tetap tampil.
- **A52.** Defect_Tracker memanggil pencarian Jumlah_Defect_Terbuka di setiap pemuatan grafik, juga saat Project_Cakupan `unlinked` atau `noScenario`, sehingga ada satu request tambahan per refresh.
- **A53.** Kunci `defect.table.footer.showing` dipertahankan untuk Teks_Rentang walau letaknya kini di bawah judul, agar tidak ada kunci baru dengan teks yang sama. Kunci `defect.table.prev`, `defect.table.next`, `defect.table.page`, dan `defect.table.rowsPerPage` masih dipakai `DraftTicketTable` dan `TicketRowMenu` saat spec ditulis, jadi kemungkinan besar dipertahankan (diputuskan lewat grep di task).
- **A54.** Teks `coach.history.3.body` saat spec ditulis ("Lihat sebaran status, priority, dan tren pembuatan tiket.") tidak menyebut "Dibuat oleh", jadi kriteria 71.3 kemungkinan tidak mengubah apa pun. Versi penanda tur tidak dinaikkan.
