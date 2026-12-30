# QAvolution (aplikasi Expo)

Aplikasi mobile QAvolution (Expo SDK 58, React Native 0.88, React 19, TypeScript).

## Struktur folder

```
QAvolution/
├── assets/           # ikon aplikasi, splash, dan logo produk (BRImo, Qita, BRILink)
├── plugins/          # config plugin Expo untuk Android (ikon PNG, FLAG_SECURE (nonaktif), tanda tangan rilis, ABI)
├── src/
│   ├── components/   # UI yang dipakai ulang (ui/, coach/, defect/, brand/, dan komponen lain)
│   ├── constants/    # konfigurasi, katalog produk, langkah coachmark, libur kantor
│   ├── hooks/        # React hooks bersama
│   ├── i18n/         # I18nProvider dan teks id/en per modul (locales/)
│   ├── navigation/   # RootNavigator, MainTabNavigator, OverlayStack, aturan tombol back
│   ├── screens/      # halaman aplikasi (lihat tabel di bawah)
│   ├── services/     # pemanggilan BRIAM, Jira, Confluence, dan penyimpanan perangkat
│   ├── store/        # state management workspace
│   ├── theme/        # ThemeProvider dan palet warna
│   ├── types/        # model data
│   ├── utils/        # fungsi murni (format, validasi, keputusan tampilan)
│   └── __tests__/    # tes lintas modul (preservation, keamanan, konfigurasi)
└── App.tsx
```

Setiap folder kode menyimpan tesnya sendiri di subfolder `__tests__`
(pola Jest: `**/src/**/__tests__/**/*.test.ts`).

## Halaman

| File | Isi |
| --- | --- |
| `src/screens/LoginScreen.tsx` | Login BRIlian ID (Personal Number, password, OTP). |
| `src/screens/OnboardingScreen.tsx` | Onboarding 5 slide setelah login pertama. |
| `src/screens/SelectProductScreen.tsx` | Pilih produk (BRImo, Qita, BRILink). |
| `src/screens/DashboardScreen.tsx` | Tab Dashboard (Phase 13 Dashboard Redesign): kartu Pilih Produk (subtitle "Produk aktif • Ketuk untuk ganti", tombol "Buka App ↗" tanpa ikon), Project Scenario dengan menu "+ New Project" dan `RecentProjectsTable`, Ringkasan Sprint, lalu Riwayat Terakhir. Header kartu sprint: nama produk, rentang tanggal, dan hari kerja di kiri, tombol kecil "Atur tanggal" di kanan (disembunyikan selama form atur tanggal terbuka). Kartu statistik kedua diawali `SprintProgress` ("Progres Eksekusi Sprint", "done / total (pct)", bar bertumpuk Pass `c.ok`, Fail `c.danger`, Blocked `c.warn` dengan `accessibilityRole="progressbar"`) dari `sprintExecution` dan `formatPercent1`. Entri riwayat: Tag jenis (`tone="brand"`) dan `formatHistoryTime` sebaris, lalu deskripsi dari `historyDescriptionParts` (bold `font.semibold`, mono `font.mono`). `HISTORY_MAX_HEIGHT` 376 (kira-kira lima entri, sisanya di-scroll). |
| `src/screens/WorkspaceScreen.tsx` | Tab Workspace: tabel project urut akses terakhir (sama dengan Dashboard), pagination 5/10/20/50/100 baris (bawaan 5) lewat `TablePager`, dan FAB (Doc Trasher, SQA Generate, Export PDF). Pencarian nama tetap di halaman. Di bawahnya, teks "Menampilkan x–y dari n project" sebaris dengan Tombol Filter yang membuka `WorkspaceFilterSheet` (Status dan Tanggal dibuat). Baris ini tampil bila produk aktif punya project. Filter (pencarian nama, Status, Tanggal dibuat), halaman, dan ukuran halaman dibaca dari `useSessionUiState()`, jadi tetap saat pindah menu dan hilang saat logout atau aplikasi dimatikan. |
| `src/screens/ProjectDetailScreen.tsx` | Detail project di tab Workspace (Phase 13 Part 2). Tanpa breadcrumb; ⋮ di header membuka `ProjectActionsSheet`. Tarik-turun (`RefreshControl` pada `<Content>`, Phase 13 Creator Sync) menjalankan `sync.refreshNow()`, `collab.refreshNow()`, dan `inbox.refresh()` bersamaan, lalu snackbar "Diperbarui" atau "Gagal memperbarui: ..." (`ws.detail.refreshDone` dan `ws.detail.refreshFailed` di `i18n/locales/workspace.ts`). Urutan: tag produk dan status, sync bar (project tertaut dan Pembuat), `RunSummaryCard`, tombol "Continue testing" (tidak untuk Completed), `ProjectChips` (Jira, Set, Collaborators, masing-masing membuka sheet), kartu permintaan hapus, lalu `RecentActivityList` (In Progress) atau `TestCasesCard` (Completed). Hanya run terbaru (atau run pratinjau) yang ditampilkan. Konfirmasi Mark as done memakai dialog aplikasi. |
| `src/screens/scenario/ScenarioRunScreen.tsx` | Continue Testing (Phase 13 Part 2): 🔍 di AppBar membuka kolom cari, baris progres (bar, x/y, Open App, Done), chip filter status dengan jumlah, field link folder Confluence hanya selama project belum punya SC Page, sync bar (tanpa tombol "Cek sinkronisasi"; tampil untuk project tertaut dan Pembuat), daftar TC terfilter, dan Kirim Semua (semua TC). Prop `focusTcId` membuka dan menggulir ke TC dari Detail. Project Completed dibuka sebagai Mode_Baca. Perubahan status dan evidence menstempel `updatedAt` dan `updatedBy`. |
| `src/screens/ScPreviewScreen.tsx` | Preview SC Page (Versi Lokal dan Versi Confluence), dibuka dari Detail Project. |
| `src/screens/ScExportScreen.tsx` | Export PDF (Mode Project atau link SC Page) dengan tombol Simpan (Android) dan Buka, dibuka dari FAB Workspace. State dan cache terpisah per tab. |
| `src/screens/scenario/` | Alur scenario: + New Project (`NewProjectScreen.tsx`) dan Generate Project (`ScenarioImportScreen.tsx`), keduanya wajib Jira Task, lalu editor Draft dan run. Layar Review dihapus di Phase 13 Draft Redesign. |
| `src/screens/scenario/ScenarioEditorScreen.tsx` | Halaman Draft (Phase 13 Draft Redesign): header dengan tag status, "<mode> • N Test Case", dan ⋮ (`DraftOptionsSheet`); kartu TC (`ScenarioTcDropdown`) dengan Ubah dan Hapus di dalam kartu; tombol "+ Add test case" bergaris putus-putus; tombol "Approve & Continue" di footer yang membuka `ApproveDraftDialog`, lalu `BlockingOverlay` selama `useApproveDraft` berjalan. |
| `src/screens/DefectTrackerScreen.tsx` | Tab Defect Tracker (id tab `history`): grafik dan tabel tiket Jira di bawah Jira Task project dalam cakupan (bawaan: In Progress, atau Done yang dibuat di jendela sprint Dashboard dari `sprintWindowFor`). Baris paling atas, di atas grafik (`hist.actions`), berisi kolom pencarian tiket (`DefectSearchField`) di kiri dan Tombol Filter di kanan. Tombol Filter membuka `DefectFilterSheet` (termasuk filter Project dan key Jira Task dengan saran dari `pickIssues`). Keduanya nonaktif sampai PAT Jira tersimpan, dan baris ini ikut tergulir. Filter dan pencarian dibaca dari `useSessionUiState()`, jadi tetap saat pindah menu dan hilang saat logout atau aplikasi dimatikan. Kartu `DefectCharts` berisi donat Status, batang Priority, kartu Defect Rate, dan tiket per hari. Setiap muat mengirim tiga pencarian Jira: pencarian grafik (100 tiket terbaru dan `total`), lalu `DONE_DEFECT_JQL` dan `IN_PROGRESS_DEFECT_JQL` dengan `maxResults: 1`. FAB Manual dan Generate, dan tarik untuk refresh. |
| `src/screens/DocTrasherScreen.tsx` | Hapus massal test set Jira, dibuka dari FAB Workspace. |
| `src/screens/SqaGenerateScreen.tsx` | Buat Epic SQA di Jira, dibuka dari FAB Workspace. |
| `src/screens/ProfileScreen.tsx` | Tab Profil: PAT Jira dan Confluence, preferensi, logout. |
| `src/screens/HelpCenterScreen.tsx` | Pusat Bantuan, dibuka dari Profil. |

## Lokasi file penting

| File | Isi |
| --- | --- |
| `App.tsx` | Font, splash animasi, `ThemeProvider`, `I18nProvider`, `ToastProvider`, `SnackbarProvider`, dan `<RootNavigator />`. |
| `src/navigation/RootNavigator.tsx` | Memuat sesi tersimpan, memilih Login atau menu utama, dan menangani logout. |
| `src/navigation/MainTabNavigator.tsx` | Menu utama: `StoreProvider` per PN, coachmark, `SessionUiProvider` (di dalam `CoachmarkProvider`, membungkus `MainTabContent`), state tab, dan isi tab. |
| `src/navigation/SessionUiState.tsx` | `SessionUiProvider` dan `useSessionUiState()`: State UI sesi di state React (memori saja, tanpa AsyncStorage atau SecureStore). Menerapkan `sanitizeForProduct` saat daftar project atau produk aktif berubah, setelah store selesai dimuat. Hook melempar `Error` bila dipakai di luar provider. |
| `src/utils/sessionUiState.ts` | State UI sesi (murni): `SessionUiState`, `INITIAL_SESSION_UI`, `patchSessionUi` (objek sama bila nilai identik), dan `sanitizeForProduct` (filter Project Defect di luar produk aktif atau tanpa Jira Task valid menjadi kosong; ganti produk membuat halaman Workspace 1). |
| `src/navigation/MainTabBar.tsx` | Bar tab bawah; juga mengekspor tipe `MainTab`. |
| `src/services/briam.ts` | Autentikasi dan logout BRIAM. |
| `src/services/jiraClient.ts` | Klien Jira (tiket defect, test set, Epic). `pickIssues({ query, currentJql? })` memanggil issue picker Jira (`GET /rest/api/2/issue/picker`, bawaan `currentJQL` `issuetype = Task`, tanpa sub-task) lewat jalur baca `getJson` ke host `JIRA_BASE_URL`. Query kosong menghasilkan `[]` tanpa request, tanpa PAT tidak ada request, tag HTML di judul dibuang, dan key ganda dibuang. |
| `src/services/workspaceStorage.ts`, `src/services/workspaceSecureStorage.ts` | Penyimpanan workspace berversi per Personal Number; kode bagikan di SecureStore. |
| `src/services/openApp.ts` | Membuka aplikasi produk atau toko aplikasinya. |
| `src/utils/tokenStorage.ts` | Penyimpanan token sesi di SecureStore (password tidak disimpan). |
| `src/constants/config.ts` | URL BRIAM, `USE_MOCK_BRIAM`, `MOCK_CREDENTIALS`, `PRODUCT_APPS`, `OFFICE_HOLIDAYS`, `SPRINT_WORKING_DAYS`. |
| `src/constants/coachSteps.ts` | Langkah tur coachmark per layar. |
| `src/constants/theme.ts` | Warna tema Phase 1 (dijaga tes preservation). Tema aplikasi ada di `src/theme/`. |
| `src/store/StoreProvider.tsx` | Context store workspace. |
| `src/store/sprintRange.ts` | Rentang sprint kustom per produk (`setSprintRange`, `clearSprintRange`, `sprintRangeFor`, `sanitizeSprintRanges`) dan `sprintWindowFor(state, productId, now)`: rentang kustom yang valid bila tersimpan, selain itu jendela otomatis. Satu helper ini dipakai Dashboard dan cakupan bawaan Defect Tracker. |
| `src/utils/scDocument.ts` | Model dokumen SC (murni) dari project lokal atau dari isi SC Page Confluence. |
| `src/utils/scPdfHtml.ts` | HTML A4 untuk PDF lokal (murni), nama berkas PDF, dan escape teks. |
| `src/services/scPdfExport.ts` | Alur Export PDF: PDF Confluence dulu, lalu cadangan PDF lokal dengan alasannya. |
| `src/services/pdfAdapters.ts` | Port berkas dan cetak PDF. Satu-satunya pengimpor `expo-print`. |
| `src/services/confluenceAttachments.ts` | Unduh gambar evidence dari lampiran Confluence ke cache, hanya ke host yang diizinkan. |
| `src/components/ActionFab.tsx`, `src/utils/actionFab.ts` | FAB generik dengan menu item dan tur mini. Dipakai `WorkspaceFab` dan `components/defect/DefectFab.tsx` (Manual dan Generate). |
| `src/components/TablePager.tsx` | Pager tabel Workspace dan tabel tiket Defect: tombol `<` dan `>`, nomor halaman, dan pilihan jumlah baris. Teks memakai kunci umum `pager.*` di `i18n/locales/common.ts`. |
| `src/components/defect/DefectSearchField.tsx` | Kolom pencarian tiket di kiri Tombol Filter (`flex: 1`): ikon cari, tombol hapus, kirim 600 ms setelah berhenti mengetik (`SEARCH_DEBOUNCE_MS`) atau lewat tombol cari keyboard. Props `value`, `onSearch`, `disabled`. |
| `src/components/defect/DefectIssueTable.tsx` | Tabel tiket Defect: teks "Menampilkan x–y dari n data" di bawah judul, isi tabel, lalu `TablePager` (10/20/50/100 baris). Tanpa kolom pencarian; prop `searching` hanya memilih teks hasil kosong. Dipakai Defect Tracker dan halaman hasil modal tiket. |
| `src/components/defect/DefectCharts.tsx`, `src/utils/defectCharts.ts` | Kartu "Defect charts" dengan subtitle cakupan: `CategoryDonut` (Open, In Progress, Done, total di tengah; "Status gagal dimuat" bila pencarian kategori gagal), `PriorityBars` (label jumlah di atas batang), `RateCard` ("N total defects / M scenarios"), `RateSummary` ("X unresolved (a Open, b In Progress) • c Done"), lalu `PerDayLine` (tiket per hari). 0 tiket: Status dan Priority menampilkan "Belum ada defect". `defectCharts.ts` (murni) menghitung `countByPriority` dan `countPerDay` dari 100 tiket terbaru; `countByStatus` sudah dihapus. |
| `src/utils/defectRate.ts` | Defect Rate (murni): `DONE_DEFECT_JQL` (`statusCategory = Done`) dan `IN_PROGRESS_DEFECT_JQL` (`statusCategory = "In Progress"`) menggantikan `OPEN_DEFECT_JQL` yang dihapus. `statusCategoryCounts` (Open = total − Done − In Progress; null bila tidak konsisten), `categoryView` (gabungan tiga hasil pencarian), project dalam cakupan (`scopeProjects`, `scopeScenarioCount`, keduanya menerima jendela sprint), `defectRate(total, scenarios)` (semua defect ÷ scenario × 100), `formatRate` (satu desimal, koma untuk id dan titik untuk en), `defectRateView`, dan `RATE_EMPTY` ("–"). |
| `src/components/defect/TaskKeySuggestions.tsx`, `src/utils/taskKeySuggest.ts` | Daftar saran key Jira Task di bawah field key di `DefectFilterSheet` (maksimal 3 baris, tinggi sentuh 44). `taskKeySuggest.ts` (murni): `SUGGEST_PATTERN`, `shouldSuggest`, `localSuggestions`, `mergeSuggestions`, `needsRemote`, `SUGGEST_LIMIT` 3, dan `SUGGEST_DELAY_MS` 400. |
| `src/components/project/RunSummaryCard.tsx`, `src/utils/projectSummary.ts` | Kartu ringkasan run Detail Project: progress bar bertumpuk (Pass hijau, Fail merah, Blocked oranye), angka Pass, Fail, Blocked, Not yet, dan Total, lalu "x% executed" dan satu aksi ("View in Confluence ↗" bila ada SC Page; tanpa SC Page: buka, kirim, atau kirim ulang run). `projectSummary.ts` (murni): `executedPercent`, `runSegments`, `runFooterAction`, `keyFromUrl`. |
| `src/components/project/ProjectActionsSheet.tsx`, `src/components/project/SheetActionRow.tsx`, `src/utils/projectActions.ts` | Sheet Aksi Proyek dari ⋮ (di atas `FilterSheetFrame`): Mark as done, Preview SC Page, Share Project & Code, dan Hapus (merah). Aksi yang tidak berlaku tampil nonaktif dengan alasan singkat. `SheetActionRow` (baris aksi sheet, juga `SheetKeyChip`) dipakai semua sheet Detail. `projectActions.ts` (murni): `projectActionStates` (`enabled`, `reasonKey`). |
| `src/components/project/ProjectChips.tsx` | Baris chip Detail Project: "Jira KEY" (selalu), "Set KEY" (bukan project tertaut), dan Collaborators (ikon, jumlah, kode share untuk Pembuat; hanya dengan SC Page). "–" bila kosong. |
| `src/components/project/JiraTaskSheet.tsx`, `src/components/project/JiraTestSetSheet.tsx` | Sheet chip Jira (Open in Jira, Edit Jira Task, Copy Jira Key; tanpa key: Tambah) dan chip Set (buka, salin key, atau "Buat Test Set dan Test"). |
| `src/components/project/CollaboratorsSheet.tsx`, `src/components/CollaboratorList.tsx` | Sheet Collaborators: kartu kode share dengan Copy dan New (hanya Pembuat), lalu daftar anggota (`CollaboratorList`: avatar inisial, peran, "PN x • Edited SC waktu (nx)"). |
| `src/components/project/RecentActivityList.tsx`, `src/utils/recentActivity.ts` | "Recent Activity (Last 3 Updated)" untuk In Progress; baris membuka Continue Testing dengan TC itu. `recentActivity.ts` (murni): `activityTimeOf`, `recentActivity`, `relativeTimeParts`, `stampEntry`, `sanitizeResultActivity`. |
| `src/components/project/TestCasesCard.tsx` | Kartu "Test Cases (x/y)" untuk Completed: 4 TC teratas (`TEST_CASES_PREVIEW`) dan "View all test results →", keduanya membuka Continue Testing read-only. |
| `src/components/SharedSyncBar.tsx` | Kartu status sinkronisasi plus banner TC bentrok yang membuka `SyncConflictSheet` (Phase 13 Creator Sync). Tanpa tombol "Cek sinkronisasi" (kunci `sc.sync.check` dihapus). Tampil untuk peran `linked` dan `creator` di Detail Project dan Continue Testing. |
| `src/store/sharedSyncEngine.ts` | `syncSharedProject`: membaca halaman SC dan menggabungkan hasil tiga arah (`planSync`). Peran `linked`: hasil dan patch isi TC. Peran `creator` (Pembuat): hanya hasil, isi TC tidak diubah, dan TC tanpa basis yang hasil lokalnya berbeda dari halaman menjadi bentrok pada sinkronisasi pertama. Hasil lokal dibaca lewat `savedResultsOf`. Setelah Pembuat mengirim hasil ke halaman, `recordSentToPage` memperbarui basis `scSync.baseResults`. |
| `src/hooks/useSharedSync.ts`, `src/hooks/useCollaboratorRefresh.ts` | `useSharedSync` membaca halaman tiap 30 detik (mundur 60/120/300 detik) bila `syncRole(project) !== null`; project Completed tidak dibaca berkala. `refreshNow()` di kedua hook dipakai tarik-turun Detail Project: `useSharedSync` mengembalikan `SyncOutcome` terakhir dan `useCollaboratorRefresh` mengembalikan `CollabRefreshOutcome` (keduanya `null` bila tidak layak). `useCollaboratorRefresh` tetap membaca satu kali saat layar dibuka, tanpa timer. |
| `src/utils/sharedSyncView.ts`, `src/utils/detailRefresh.ts` | `syncRole(project)` (murni) mengembalikan `'linked'` (`scShared === true`), `'creator'` (`shareCode` atau `collaborators` terdefinisi), atau `null` (tanpa `scPage.pageId` atau Completed); `showSyncBar` dan `syncBarView` (`textKey`, `tone`, `detailKey`, tanpa `checkDisabled`) memakainya. `detailRefresh.ts` berisi `pullRefreshResult(outcomes)`: mengabaikan `null` dan kegagalan `skipped`, dan memakai pesan kegagalan pertama. |
| `src/utils/tcFilter.ts` | Pencarian dan filter status TC Continue Testing (murni): `matchesTcQuery`, `tcStatusCounts`, `matchesStatusFilter`, `filterTestCaseIds`, `TC_STATUS_FILTERS`. |
| `src/components/useSheetAnimation.ts` | Animasi bottom sheet (`SHEET_OPEN_MS` 240, `SHEET_CLOSE_MS` 180, native driver, durasi 0 saat Reduce Motion). Konten dilepas setelah animasi tutup. |
| `src/hooks/useShareProject.ts` | Logika Bagikan project (Phase 13, menggantikan `ShareProjectButton` yang dihapus): bagikan link berkode lewat share sheet, salin link berkode, dan buat kode baru dengan konfirmasi. Dipakai sheet Aksi Proyek, chip, dan sheet Collaborators. |
| `src/i18n/locales/projectDetail.ts` | Teks Detail Project (prefiks `pd.`): ringkasan, ⋮ dan sheet Aksi Proyek, chip, sheet Jira, Set, dan Collaborators, Recent Activity, dan kartu Test Cases. |
| `src/utils/workspacePaging.ts` | Ukuran halaman Workspace (5, 10, 20, 50, 100; bawaan 5), batas halaman, dan irisan baris. |
| `src/components/FilterButton.tsx` | Tombol Filter bersama tanpa state: pil dengan ikon `funnel-outline`, teks "Filter", dan lencana jumlah filter aktif. Props `count`, `onPress`, `disabled`. Warna dari tema (terang dan gelap). |
| `src/components/FilterSheetFrame.tsx` | Kerangka bottom sheet bersama: Modal tanpa animasi bawaan, backdrop yang memudar, sheet yang naik (`useSheetAnimation`), handle, header dengan tombol tutup (`hideClose` opsional) dan `headerRight` opsional, back sistem, area aman, dan tinggi maksimal 85% layar (`SHEET_MAX_RATIO`). Isi hanya dipasang selama terlihat dan animasi tutup, jadi draft dibuang setiap sheet ditutup. Dipakai `DefectFilterSheet`, `WorkspaceFilterSheet`, dan sheet Detail Project. `SyncConflictSheet` memakai animasi yang sama. |
| `src/components/WorkspaceFilterSheet.tsx` | Sheet filter Workspace: chip Status, tanggal dibuat Dari dan Sampai (`CalendarPicker`), galat rentang terbalik, Terapkan, dan Reset. |
| `src/utils/filterCount.ts` | Hitungan filter Workspace (`workspaceFilterCount`) dan tampilan lencana (`filterButtonView`), murni. |
| `src/utils/workspaceFilterDraft.ts` | Draft sheet Workspace (murni): draft kosong, urutan dan warna chip status, `draftOf`, `applyWorkspacePatch` (pencarian tetap), dan `canApplyDraft`. |
| `src/utils/defectScope.ts` | Cakupan Defect Tracker (murni): key Jira Task per project, `defaultScopeProjects` dan `defaultScopeKeys(…, window)` (project In Progress, atau Done dengan `createdAt` di jendela sprint; Draft tidak ikut), `scopeKeysFor(…, window)` (urutan prioritas key filter, Project, lalu bawaan), `chartScopeLabel` (subtitle kartu grafik), dan JQL `parent`. |
| `src/utils/jiraTaskCheck.ts` | Pemeriksa Jira Task: format key, PAT Jira, lalu cek issue di Jira. Dipakai form project, Detail Project, dan modal tiket. |
| `src/components/RecentProjectsTable.tsx` | Daftar project terbaru di Project Scenario Dashboard (maksimal `RECENT_PROJECTS_LIMIT` 3 baris, padding vertikal `RECENT_ROW_PADDING` 16, tinggi mengikuti isi). Tanpa baris judul kolom: tiap baris berisi judul (`numberOfLines={2}`), "Terakhir diakses: {date} • {time}" (`dash.recent.lastLine`; `dash.recent.lastLineDate` bila jam kosong) di bawahnya, dan Tag status (`STATUS_TONE`) di kanan sejajar baris pertama judul. Ketukan baris memanggil `onOpen`; tanpa project, `emptyText` ditampilkan. |
| `src/utils/dashboardView.ts` | Helper tampilan Dashboard (murni, tanpa React dan impor native): `sprintExecution` (executed = Pass + Fail + Blocked dijepit ke total, `percent`, dan `segments` dari `runSegments`; total tidak valid menghasilkan semua 0), `formatPercent1` (satu desimal, koma untuk id dan titik untuk en, nilai tidak hingga menjadi 0), `formatHistoryTime` ("30 Des • 06.53" atau "30 Dec • 06:53", tahun hanya bila berbeda dari `now`, ISO rusak dikembalikan apa adanya), dan `historyDescriptionParts` (`Scenario "<judul>": …` menjadi judul tebal, `<n> tiket · <KEY>` menjadi teks, " • ", dan KEY monospace, selain itu satu bagian teks biasa). |

Cache Phase 12 dibersihkan saat layar ditutup: `cache/sc-preview/<pageId>/` saat Preview SC Page
ditutup. Export PDF memakai folder per tab (`cache/sc-export/project/` dan `cache/sc-export/link/`).
Sebelum export, hanya folder tab itu yang dihapus. Saat layar Export PDF ditutup, seluruh
`cache/sc-export/` dihapus. Pembersih menolak jalur di luar folder cache aplikasi. Paket `expo-print`
bersifat native, jadi build APK berikutnya wajib memakai `build-apk.ps1 -Clean`.

Jira Task (Phase 12 Enhancement) disimpan di project (`jiraTaskKey`, `jiraTaskTitle`) tanpa menaikkan
`STATE_VERSION`. Field rusak dibuang saat state dimuat. + New Project dan Generate Project memeriksa
key ke Jira sebelum menyimpan, jadi butuh PAT Jira dan jaringan. Project lama ditambah Jira Task
lewat Detail Project. Tiket project tanpa Jira Task tidak tampil sampai Jira Task ditambahkan, atau
sampai key diisi di filter.

Cakupan bawaan Defect Tracker (Phase 13 Defect Rate) adalah Jira Task project di produk aktif yang
punya Jira Task valid dan berstatus In Progress (berapa pun tanggalnya), atau berstatus Done dengan
`createdAt` di jendela sprint Dashboard. Jendela sprint berasal dari `sprintWindowFor` di
`store/sprintRange.ts` (rentang kustom bila diatur, selain itu jendela otomatis), helper yang sama
dengan Dashboard. Draft tidak ikut, dan tiket tidak dibatasi tanggal. Filter Project atau key Jira
Task menggantikan cakupan bawaan. Cakupan ini berlaku untuk grafik, Defect Rate, tabel tiket, dan JQL.
Hitungan Open, In Progress, dan Done berasal dari kategori status Jira, jadi tetap akurat walau tiket
lebih dari 100. Batang Priority dan grafik tiket per hari tetap memakai 100 tiket terbaru, jadi
jumlahnya bisa lebih kecil dari total.

Lencana Tombol Filter (Phase 12 Enhancement Filter) menghitung satu per field aktif. Rentang tanggal
dihitung 1, walau Dari dan Sampai sama-sama diisi. Lencana tersembunyi saat hitungan 0. Pencarian
nama di Workspace tidak dihitung. Workspace memakai `workspaceFilterCount` (0 sampai 2: Status dan
Tanggal dibuat). Defect Tracker memakai `activeFilterCount` di `utils/defectFilterPanel.ts` (0 sampai
7: Project, key Jira Task, tanggal Created, Priority, Status, Demand, Assignee). Perubahan di sheet
baru berlaku setelah Terapkan. Menutup sheet lewat tombol tutup, backdrop, atau back membuang
perubahan. Rentang tanggal terbalik menampilkan galat dan Terapkan nonaktif. Di Defect Tracker,
tombol Filter nonaktif sampai PAT Jira tersimpan.

State UI sesi (Phase 12 Enhancement 2) dipegang `SessionUiProvider` di `MainTabNavigator`. Layar tab
dibongkar setiap pindah tab, jadi filter dan pencarian Defect Tracker, serta filter, pencarian,
halaman, dan ukuran halaman Workspace kini dibaca dari provider, bukan `useState` lokal. State hanya
di memori: logout atau mematikan aplikasi membongkar provider, dan sesi berikutnya mulai dari
`INITIAL_SESSION_UI`. Halaman dan ukuran halaman tabel tiket Defect tidak ikut disimpan.

Saran key Jira Task muncul bila input field key (setelah di-trim) cocok dengan `SUGGEST_PATTERN`:
kode project, `-`, lalu minimal 3 angka, misalnya pola `BRIMO25-XXX`. Saran lokal dari Jira Task
project Workspace di produk aktif tampil langsung. Bila kurang dari 3, sheet menunggu 400 ms lalu
memanggil `pickIssues` (issue picker Jira, `issuetype = Task`). Saran lokal didahulukan, key ganda
dibuang, maksimal 3. Respons untuk teks lama diabaikan lewat token permintaan, dan jeda yang menunggu
dibatalkan saat sheet ditutup. Bila picker gagal atau PAT Jira belum tersimpan, hanya saran lokal yang
tampil, tanpa pesan galat. Validasi key tetap saat Terapkan.

Defect Rate (Phase 13 Defect Rate) = semua tiket defect (semua status, dari `total` pencarian grafik
dengan JQL cakupan dan filter) ÷ jumlah scenario (TC) project dalam cakupan × 100, satu desimal
(`5,0%` id, `5.0%` en). Contoh: project A 3 defect dan 51 scenario, project B 2 defect dan 49
scenario, hasilnya 5 ÷ 100 = 5,0%. Hitungan Done dan In Progress berasal dari dua pencarian
`maxResults: 1` (`DONE_DEFECT_JQL`, `IN_PROGRESS_DEFECT_JQL`), dan Open = total − Done − In Progress.
Jadi setiap muat mengirim tiga permintaan Jira (sebelumnya dua). Project dalam cakupan: project
cakupan bawaan, project terpilih di filter Project, atau project di produk aktif yang Jira Task-nya
sama dengan key filter. Bila cakupan berisi 0 tiket, nilainya 0,0%. Kartu menampilkan "–" dengan
keterangan bila key filter tidak cocok dengan project mana pun di Workspace produk aktif, project
dalam cakupan belum punya TC, atau request gagal; bila pencarian kategori gagal, ringkasan juga "–".
Nilainya rasio kasar (pembilang dari Jira, penyebut dari TC lokal) dan bisa lebih dari 100%.
Pencarian tiket tidak memengaruhi Defect Rate maupun grafik. Kartu ini menggantikan grafik
"Dibuat oleh" (`countByReporter` dan kunci `defect.chart.reporter` sudah dihapus).

Tabel tiket Defect: pencarian pindah dari dalam tabel ke `DefectSearchField` di kiri Tombol Filter
(baris `hist.actions`, di atas grafik). Teks "Menampilkan x–y dari n data" berada tepat di bawah judul
"Jira Defect Tickets", dan footer memakai `TablePager` seperti Workspace. Kunci teks pager menjadi kunci
umum `pager.*` (`ws.pager.*` dan kunci tombol footer lama dihapus).

Detail Project (Phase 13) dirombak menjadi empat blok utama: kartu ringkasan run, tombol split
"Continue testing ▾", Section Jira, dan Collaborators. Bagian utama tombol split melanjutkan ke run
(In Progress) atau editor (Draft); untuk Completed bagian utama menjadi "Lihat aksi". Panah selalu
membuka sheet Aksi Proyek. Mark as done hanya aktif untuk project In Progress, Preview SC Page hanya
bila ada test case, dan Share Project & Code hanya untuk Pembuat yang punya SC Page dan sesi; aksi
lain tampil nonaktif dengan alasan. Sheet ditutup dulu, baru aksi berjalan. Detail hanya menampilkan
run terbaru, karena semua run memakai progres dan hasil tersimpan project yang sama. Jira Test Set
(salin, buka, buat) pindah dari Continue Testing ke Section Jira. Continue Testing hanya menyisakan
header, field folder Confluence selama SC Page belum dibuat (tujuan kirim `prepareUpload(linkUrl)`),
sync bar, daftar TC, dan Kirim Semua. Penanda tur `projectDetail` naik ke v3 dan `run` ke v2, jadi
tur kedua layar tampil sekali lagi. `RunCard`, `ShareProjectButton`, dan `ConfluenceBadge` dihapus.

Phase 13 Part 2 merapikan Detail Project lagi. Breadcrumb dihapus (`projectBreadcrumbSteps` ikut dihapus;
`projectStatusKey` tetap untuk label tag status). Tombol split diganti tombol "Continue testing" tunggal,
dan ⋮ di header membuka sheet Aksi Proyek yang kini juga memuat Hapus. Section Jira dan dropdown
Collaborators diganti tiga chip yang membuka `JiraTaskSheet`, `JiraTestSetSheet`, dan `CollaboratorsSheet`.
Daftar TC diganti `RecentActivityList` (In Progress) atau `TestCasesCard` (Completed); keduanya membuka
Continue Testing lewat `onContinue(projectId, 'run', tcId?)` dan `focusTcId` di `ScenarioFlow`. Continue
Testing mendapat pencarian, chip filter status, titik status, dan Mode_Baca untuk Completed. Hasil TC
menyimpan `updatedAt` dan `updatedBy` opsional (dibersihkan saat state dimuat; `STATE_VERSION` tetap 2).
Semua bottom sheet memakai `useSheetAnimation`. Komponen yang dihapus: `ContinueSplitButton`,
`ProjectJiraSection`, `SquareIconButton`, `RunTcList`, `ProjectJiraTaskRow`, `TcDropdown`, dan
`EvidenceDeviceRows`. Penanda tur `projectDetail` naik ke v4 dan `run` ke v3.

Phase 13 Draft Redesign merombak halaman Draft dan menghapus layar Review. Approve pindah ke tombol
"Approve & Continue" di footer editor: `ApproveDraftDialog` (pop-up tengah) lalu `BlockingOverlay` (spinner,
back diabaikan) selama `hooks/useApproveDraft.ts` menjalankan `approveProjectWithSc`, dialog selisih, dan
pemetaan galat yang dulu ada di layar Review. ⋮ membuka `components/scenario/DraftOptionsSheet.tsx`;
"Edit Nama & Info Draft" membuka `components/scenario/DraftInfoDialog.tsx` yang menyimpan lewat perintah store
baru `updateDraftInfo` (nama, folder Confluence, Epic, Jira Task; hanya Draft). `AppBar` mendapat prop `badge`,
dan `formatDraftSubtitle` menggantikan `formatProjectHeaderLines`. Subtitle `AppBar` memakai varian teks
`subtitle` (IBM Plex Sans Medium 13) menggantikan `meta` yang monospace, jadi metadata seperti
"Generate File • 6 Test Case" tampil dengan font sans; varian `meta` tetap dipakai counter dan tabel.
Generate Project membuka editor. Yang dihapus:
`ScenarioReviewScreen`, `Breadcrumb`, `reviewBreadcrumbSteps`, step `review`, tur `review`, dan kunci
`sc.review.*` kecuali `sc.review.diff.*`. Penanda tur `editor` naik ke v2.

Untuk kompatibilitas, `utils/tokenStorage.ts` mengekspor ulang `Session`, dan
`constants/config.ts` mengekspor ulang `ProductApp`.

## Navigasi

Navigasi memakai state sederhana (`useState`), tanpa library React Navigation.
`RootNavigator` memilih Login atau menu utama berdasarkan sesi, dan `MainTabNavigator`
menyimpan tab yang aktif. Tombol back Android mengikuti `navigation/backAction.ts`:
tutup overlay teratas (`OverlayStack`), lalu detail project, lalu kembali ke Dashboard.

## Build Android

Folder `android/` dibuat oleh `expo prebuild` dan tidak di-commit. Semua penyesuaian native
ada di `plugins/`:

| Plugin | Fungsi |
| --- | --- |
| `withPngLauncherIcons` | Ikon launcher PNG. |
| `withSecureWindow` | FLAG_SECURE pada MainActivity. Saat ini dimatikan di `app.json` dengan opsi `{ "enabled": false }`. |
| `withReleaseSigning` | Tanda tangan rilis dari variabel lingkungan (lihat `docs/release-signing.md`). |
| `withBuildArchs` | Hanya membangun ABI `armeabi-v7a` dan `arm64-v8a` agar APK lebih kecil. |

FLAG_SECURE tidak aktif. `app.json` mendaftarkan `["./plugins/withSecureWindow", { "enabled": false }]`,
jadi screenshot dan rekam layar diizinkan di semua build, dan isi layar juga tampil di thumbnail
Recent Apps. Risikonya: evidence, daftar project, dan kolom PAT bisa ikut tertangkap di screenshot
atau rekaman, lalu tersebar lewat galeri atau aplikasi lain. PDF hasil Export yang disimpan atau
dibuka di aplikasi lain juga tidak terlindungi. Untuk mengaktifkan kembali, ganti entri itu menjadi
`"./plugins/withSecureWindow"` (hapus opsi `enabled: false`). Setiap perubahan entri ini mengubah
`MainActivity`, jadi build APK berikutnya wajib memakai `build-apk.ps1 -Clean`.

Phase 12 Enhancement Filter, Phase 12 Enhancement 2, Phase 13, Phase 13 Part 2, Phase 13 Draft Redesign, Phase 13 Defect Rate,
Phase 13 Dashboard Redesign, Phase 13 BRIlian ID, Phase 13 Cleanup, dan Phase 13 Creator Sync tidak mengubah native (tanpa paket baru,
`app.json`, atau plugin), jadi build berikutnya untuk perubahan ini tidak memerlukan `-Clean`. Bila APK belum dibangun ulang sejak
Phase 12 Enhancement, `-Clean` tetap wajib karena FLAG_SECURE dan `expo-print`.

Aturan impor ikon dan font (Phase 13 Cleanup): Ionicons diimpor per keluarga lewat
`import Ionicons from '@expo/vector-icons/Ionicons'`, dan font IBM Plex diimpor per bobot lewat subpath
seperti `@expo-google-fonts/ibm-plex-sans/400Regular` (enam bobot di `App.tsx`). Impor barrel
(`@expo/vector-icons`, `@expo-google-fonts/ibm-plex-sans`, `@expo-google-fonts/ibm-plex-mono` tanpa subpath)
dilarang karena membuat semua font ikon dan semua bobot ikut dibundel ke APK. Aturan ini dijaga
`src/__tests__/bundleImports.test.ts`.

Endpoint PDF Confluence
(`/spaces/flyingpdf/pdfpageexport.action`) belum diuji dengan PAT; bila gagal, aplikasi otomatis
membuat PDF lokal dan menampilkan alasannya.

## Perintah

```
npm run typecheck   # tsc --noEmit
npm test            # jest
npm start           # expo start
```
