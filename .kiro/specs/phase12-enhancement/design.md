# Design Document: Phase 12 Enhancement

## Overview

Phase 12 Enhancement memperbaiki dan menambah beberapa bagian aplikasi QAvolution (Expo SDK 58, React Native 0.88, TypeScript). Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

1. **Export PDF** (Requirement 41 sampai 43). `ScExportScreen` menyimpan dua State_Tab (`project` dan `link`). Tombol Export nonaktif saat tab aktif `done` atau ada tab sibuk, dan aktif lagi saat sumber tab berubah. Berkas sementara dipisah per tab di `cache/sc-export/<tab>/`. `buildScPdfHtml` tidak lagi mencetak paragraf `coverTitle` dan caption nama berkas di bawah gambar yang berhasil.
2. **Screenshot** (Requirement 44). `app.json` memakai `["./plugins/withSecureWindow", { "enabled": false }]`. Plugin dan `addSecureFlag` tetap ada.
3. **Tabel Workspace** (Requirement 45 sampai 47). `workspaceSummary` memakai `compareProjectsByActivity`. Util murni baru `utils/workspacePaging.ts` dan komponen `components/TablePager.tsx` memberi paging 5/10/20/50/100.
4. **Jira Task per project** (Requirement 48 sampai 50). Field opsional `jiraTaskKey` dan `jiraTaskTitle` di Project, sanitizer saat `deserialize`, mutasi `setProjectJiraTask`, dan pemeriksa bersama `utils/jiraTaskCheck.ts` yang dipakai + New Project, Generate Project, Detail Project, dan Modal_Tiket.
5. **Defect Tracker** (Requirement 51 sampai 56). Cakupan dari Jira_Task project (`utils/defectScope.ts`), filter Project dan key Jira Task, grafik "Dibuat oleh" dan total, FAB generik `components/ActionFab.tsx` dengan item Manual dan Generate, Pilihan_Jira_Task di Modal_Tiket, dan `RefreshControl` menggantikan tombol Refresh.
6. **Coachmark** (Requirement 57). Tur_History baru dengan penanda versi tur menu, Tur_FAB_Defect (`history.fab`), dan langkah `np.jiraTask` dengan penanda `newProject` v2.

Tanpa backend dan paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah.

### Keputusan desain utama

| Keputusan | Alternatif yang ditimbang | Alasan |
| --- | --- | --- |
| Dua State_Tab dalam satu objek `ExportTabs` dengan reducer per tab | Dua `useState` terpisah | Satu fungsi murni `reduceExportTabs` mudah diuji dengan fast-check (tab lain tidak berubah). Tombol Export memakai satu fungsi `exportButtonEnabled`. |
| Folder sementara per tab `cache/sc-export/<tab>/` | Satu folder `cache/sc-export/` seperti Phase 12 | Export baru di satu tab sebelumnya memanggil `clearExportCache` untuk seluruh folder, sehingga PDF hasil tab lain terhapus padahal hasilnya masih tampil. Pembersihan per tab menjaga Simpan dan Buka tab lain tetap jalan. Unmount tetap menghapus seluruh `sc-export/`. |
| Nama berkas gambar sukses hanya di atribut `alt` | Hapus juga dari `alt` | `alt` tidak tercetak, tetapi tetap membantu pembaca layar dan pencarian teks di PDF viewer tertentu. |
| FLAG_SECURE dimatikan lewat opsi plugin | Menghapus plugin dari `app.json` | Opsi `enabled: false` sudah didukung plugin. Mengaktifkan kembali cukup menghapus opsi tanpa menulis ulang plugin. |
| `WORKSPACE_PAGE_SIZES` terpisah di `utils/workspacePaging.ts` | Mengubah `PAGE_SIZES` di `utils/pagination.ts` | `PAGE_SIZES` dipakai tabel tiket Defect dengan bawaan 10. Fungsi tampilan (`visiblePages`, `pageRange`, `hasPrevPage`, `hasNextPage`, `pageCount`) dipakai ulang. |
| `TablePager` komponen baru | Mengekstrak pager dari `DefectIssueTable` | Pager tabel tiket punya tes sumber sendiri. Mengekstraknya di luar cakupan. `TablePager` memakai `SelectField` yang sama. |
| Pemeriksa Jira_Task tunggal `checkJiraTask` | Tiap layar memanggil `getIssue` sendiri | Logika `checkTask` modal dipindah apa adanya (parse, PAT, `getIssue`, `decideSitLookup`) sehingga empat pemanggil memberi kunci galat yang sama. |
| Jira_Task wajib dan ketat (galat PAT atau jaringan menolak simpan) | Peringatan seperti Epic | Keputusan user. Jira_Task menentukan cakupan Defect Tracker, jadi key dan judul harus benar sejak awal. Risiko dicatat di Error Handling. |
| Cakupan dari `jiraTaskKey` project | Tetap dari `defectGroups` | Keputusan user. Tiket dari siapa pun di bawah Jira Task tampil, tidak hanya tiket yang dibuat di HP ini. `defectGroups` tetap disimpan untuk riwayat dan status. |
| Key cakupan diurutkan naik dan unik | Urut akses project | Urutan akses berubah setiap project dibuka. JQL yang berubah membuat tabel reset ke halaman 1 tanpa perubahan cakupan. |
| Add Filter aktif selama PAT tersimpan | Aturan lama (nonaktif bila 0 tiket) | Filter kini juga mengganti cakupan. Saat Cakupan_Bawaan kosong, filter adalah satu-satunya jalan melihat tiket project lain. |
| `ActionFab` generik, `WorkspaceFab` pembungkus tipis | Menyalin WorkspaceFab untuk Defect | Satu implementasi menu inline, back sistem, z-index, dan pemicu tur mini. String JSX di WorkspaceScreen tetap. |
| Penanda versi tur menu (`MENU_TOUR_VERSIONS`) | `SCREEN_TOUR_VERSIONS.history` | `history` adalah `CoachMenu`, bukan `ScreenTourId`, jadi tidak masuk tipe `SCREEN_TOUR_VERSIONS`. Peta versi tur menu memberi efek yang sama: pengguna lama melihat Tur_History baru sekali lagi. |
| Indikator tarik selesai berdasarkan `loadedKey` grafik | Selesai saat `chart.loading` salah | Setelah `refresh()`, `chart.loading` masih salah sampai efek berjalan. Membandingkan kunci refresh yang selesai dimuat mencegah indikator berhenti sebelum pemuatan dimulai. |

### Riset dan temuan

Seluruh temuan berasal dari kode di repo. Tidak ada riset web karena tidak ada pustaka baru.

- `utils/scExportState.ts`: `reduceExport` menerima `start` dari `idle`, `done`, atau `error`, dan `reset` mengembalikan `done` atau `error` ke `idle`. `applyExportOutcome` dan `isBusy` sudah ada. `ScExportScreen` memanggil `clearExportCache(expoPdfPort)` sebelum setiap export dan saat unmount, dan `services/scPdfExport.ts` memindah PDF ke `<cache>/sc-export/<fileName>` serta gambar Mode_Link ke `<cache>/sc-export/img/`.
- `utils/scPdfHtml.ts`: `coverHtml` menulis `<p>${textOrDash(labels.coverTitle)}</p>` sebelum `<h1>`. Gambar sukses ditulis `<div class="evidence"><img src="..." alt="name"/><div class="text">name</div></div>`, gambar gagal `<span class="text failed">name (imageFailed)</span>`, video `<span class="text">name</span>`.
- `plugins/withSecureWindow.js`: `withSecureWindow(config, props)` mengembalikan `config` tanpa `withMainActivity` bila `props.enabled === false`. `src/__tests__/securityHardening.test.ts` mengharapkan string `'./plugins/withSecureWindow'` di `expo.plugins`.
- `store/scenario.ts`: `compareProjectsByActivity` (dipakai `recentProjects` di `store/projectActivity.ts`), `createProject` (validasi key epic opsional dengan `JIRA_EPIC_KEY_PATTERN`), dan mutasi project berpola `(state, projectId, ...) => AppState` yang mengembalikan state sama bila project tidak ada.
- `store/workspaceSummary.ts`: `workspaceSummary` memakai `projectsNewestFirst`, dan `filterWorkspaceRows` mempertahankan urutan.
- `utils/pagination.ts`: `visiblePages`, `pageRange`, `pageCount`, `hasPrevPage`, `hasNextPage` dapat dipakai untuk ukuran apa pun. `clampPage` lokal tidak diekspor.
- `utils/jiraIssueLink.ts`: `parseJiraIssueKey` menerima key, `/browse/KEY`, dan `?selectedIssue=KEY`. `utils/defectWizard.ts`: `decideSitLookup` memetakan hasil `getIssue` ke `{ ok, key, title }` atau kunci galat, dan menolak tipe sub-task.
- `components/defect/DefectTicketModal.tsx`: `checkTask(explicit)` memakai `parseJiraIssueKey`, `loadPatFn`, `makeClient().getIssue`, dan `decideSitLookup`, dengan kunci `defect.sit.invalid`, `defect.pat.missing`, dan `defect.error.generic` untuk galat lempar.
- `screens/scenario/ScenarioImportScreen.tsx`: form Generate Project dengan judul, produk, folder, dan Epic di dalam `<CoachTarget id="imp.form">`, lalu `createProjectFromImport` (`store/scenarioImport.ts`) yang memanggil `createProject`. Alur dari SC Page (`ScenarioShareImportScreen`, SQA Generate, Restore) memakai `createProjectFromSharedPage` tanpa form Jira.
- `utils/coachmark.ts`: `coachKey(menu)` menghasilkan `qavolution.coach.<menu>.v1` dan dipakai `loadCoachSeen` serta `tourSaveKeys`. `SCREEN_TOUR_VERSIONS` hanya bertipe `ScreenTourId` (`projectDetail: 2`). `history` ada di `COACH_MENUS` dan tidak di `WHATS_NEW_MENUS`.
- `constants/coachSteps.ts`: `COACH_STEPS_BY_MENU.history` = `hist.create`, `hist.actions`, `hist.charts` (scroll), `hist.table` (scroll). `COACH_SCREEN_STEPS.newProject` = `np.folder`, `np.epic`, `np.actions` (3 langkah). `WORKSPACE_FAB_TOUR` 4 langkah dengan `before: 'openMenu'` dan `after: 'closeMenu'` di langkah terakhir.
- `screens/DefectTrackerScreen.tsx`: `Screen` lalu `Content {...coachScroll}`. `Content` (`components/ui/index.tsx`) adalah `ScrollView` yang meneruskan props, jadi `refreshControl` dapat diberikan langsung. Grafik dimuat efek bergantung `[querying, jql, client, refreshKey, tokens, t]`.
- `utils/defectGroupScope.ts` hanya dipakai `DefectTrackerScreen.tsx` dan tes (`defectGroupScope.test.ts`, `defectTracker.test.ts`, `defectFilters.test.ts`).
- `IssueRow.reporter` sudah diisi dari `fields.reporter.displayName` (`utils/defectIssueRow.ts`).

## Architecture

```mermaid
flowchart TD
  subgraph Export
    EX[ScExportScreen]
    ES[utils/scExportState.ts<br/>ExportTabs, reduceExportTabs,<br/>exportButtonEnabled]
    PE[services/scPdfExport.ts<br/>scExportDir(port, tab), clearExportCache(port, tab?)]
    HT[utils/scPdfHtml.ts]
  end
  subgraph Workspace
    WS[WorkspaceScreen]
    SUM[store/workspaceSummary.ts]
    WP[utils/workspacePaging.ts]
    TP[components/TablePager.tsx]
    WF[components/WorkspaceFab.tsx]
  end
  subgraph JiraTask[Jira Task project]
    NP[NewProjectScreen]
    IMP[ScenarioImportScreen]
    PD[ProjectDetailScreen<br/>ProjectJiraTaskRow, JiraTaskDialog]
    JC[utils/jiraTaskCheck.ts]
    SC[store/scenario.ts<br/>createProject, setProjectJiraTask]
    WSt[services/workspaceStorage.ts<br/>sanitizeProjectJiraTask]
  end
  subgraph Defect
    DT[DefectTrackerScreen]
    DS[utils/defectScope.ts]
    DF[utils/defectFilters.ts]
    FS[DefectFilterSheet]
    CH[DefectCharts<br/>countByReporter]
    DFab[components/defect/DefectFab.tsx]
    TM[DefectTicketModal<br/>DefectDraftPage, DefectGenerateStep]
    PULL[utils/defectPull.ts]
  end
  AF[components/ActionFab.tsx<br/>utils/actionFab.ts]
  CM[utils/coachmark.ts<br/>MENU_TOUR_VERSIONS, SCREEN_TOUR_VERSIONS]
  EX --> ES
  EX --> PE --> HT
  WS --> SUM
  WS --> WP
  WS --> TP
  WS --> WF --> AF
  NP --> JC
  IMP --> JC
  PD --> JC
  TM --> JC
  NP --> SC
  PD --> SC
  DT --> DS
  DT --> DF
  DT --> FS
  DT --> CH
  DT --> DFab --> AF
  DT --> TM
  DT --> PULL
  DS --> SC
  AF --> CM
```

### Alur cakupan Defect_Tracker

```mermaid
flowchart LR
  A[state.projects + activeProductId] --> B{filter taskKey valid?}
  B -- ya --> K1["keys = [taskKey]"]
  B -- tidak --> C{filter projectId?}
  C -- ya --> K2["keys = [jiraTaskKey project]<br/>atau [] bila tidak ada"]
  C -- tidak --> K3[keys = Cakupan_Bawaan<br/>Approved + key valid, unik, urut naik]
  K1 --> J[buildDefectScopeJql(keys, combineExtraJql(DEFECT_LIST_JQL, filterJql))]
  K2 --> J
  K3 --> J
  J --> Q{keys kosong?}
  Q -- ya --> E[jql null: tanpa request, keadaan kosong]
  Q -- tidak --> R[grafik 100 tiket + tabel berhalaman]
```

### Mesin keadaan tarik untuk refresh

```mermaid
stateDiagram-v2
  [*] --> diam
  diam --> menarik: onRefresh saat querying / pullKey = refreshKey + 1, refresh()
  diam --> diam: onRefresh saat !querying (diabaikan)
  menarik --> diam: chart.loadedKey >= pullKey (berhasil atau gagal)
  menarik --> diam: querying menjadi salah
```

## Components and Interfaces

### Export PDF (Requirement 41 sampai 43)

#### utils/scExportState.ts (diperluas)

```ts
export type ExportTab = 'project' | 'link';
export type ExportTabs = Record<ExportTab, ExportState>;
export const INITIAL_EXPORT_TABS: ExportTabs; // { project: { phase: 'idle' }, link: { phase: 'idle' } }

/** Menerapkan event ke satu tab. Tab lain tidak disentuh; objek sama bila state tab tidak berubah. */
export function reduceExportTabs(tabs: ExportTabs, tab: ExportTab, event: ExportEvent): ExportTabs;
/** applyExportOutcome untuk satu tab. */
export function applyExportOutcomeTab(tabs: ExportTabs, tab: ExportTab, outcome: ExportOutcome): ExportTabs;
/** True bila salah satu tab di Fase_Sibuk. */
export function anyBusy(tabs: ExportTabs): boolean;
/** Sumber tab berubah (project lain dipilih atau link diubah): event reset ke tab itu saja. */
export function resetTabOnSourceChange(tabs: ExportTabs, tab: ExportTab): ExportTabs;
/** Tombol Export: !anyBusy, tab aktif bukan done, dan sumber tab aktif terisi. */
export function exportButtonEnabled(input: { tabs: ExportTabs; mode: ExportTab; sourceReady: boolean }): boolean;
```

`reduceExport`, `applyExportOutcome`, dan `isBusy` tidak berubah. Fase `error` tetap mengizinkan Export (dan tombol Coba lagi) bila sumber terisi.

#### services/scPdfExport.ts (diubah)

```ts
export function scExportDir(port: Pick<PdfPort, 'cacheRoot'>, tab?: ExportTab): string | null;
// tanpa tab: `<cache>/sc-export/`; dengan tab: `<cache>/sc-export/<tab>/`
export async function clearExportCache(port: PdfPort, tab?: ExportTab): Promise<void>;
// tanpa tab menghapus seluruh sc-export/; dengan tab hanya sc-export/<tab>/. Tetap hanya di dalam cacheDirectory.
export type ScExportDeps = { /* field lama */; tab: ExportTab };
```

`exportFromProject` memindah PDF ke `scExportDir(pdf, deps.tab)` dan `exportFromLink` memakai `scExportDir(pdf, deps.tab)` + `img/` untuk gambar. Aksi store `exportScPdfFromProject` mengisi `tab: 'project'`, `exportScPdfFromLink` mengisi `tab: 'link'`.

#### screens/ScExportScreen.tsx (diubah)

- `const [tabs, setTabs] = useState<ExportTabs>(INITIAL_EXPORT_TABS)` menggantikan `exportState`. `const active = tabs[mode]` dipakai semua cabang tampilan (`active.phase === 'error'`, `active.phase === 'done'`).
- `step` disimpan bersama tab asalnya (`{ tab, step }`), dan teks langkah hanya tampil di tab itu.
- `handleExportProject` dan `handleExportLink` memanggil `reduceExportTabs(s, 'project' | 'link', { type: 'start', ... })`, lalu `clearExportCache(expoPdfPort, tab)`, lalu `applyExportOutcomeTab`. Unmount tetap `clearExportCache(expoPdfPort)` tanpa tab.
- Memilih project: `if (p.id !== selectedId) { setSelectedId(p.id); setTabs((s) => resetTabOnSourceChange(s, 'project')); }`. `changeLink` dan `handlePaste` memanggil `resetTabOnSourceChange(s, 'link')`.
- `const exportEnabled = exportButtonEnabled({ tabs, mode, sourceReady: mode === 'project' ? selected !== null : link.trim() !== '' })` dan tombol `disabled={!exportEnabled}` dengan `loading={isBusy(active)}`.
- Deklarasi `function handleExport`, `function handlePaste`, dan `function linkErrorKey` tetap (tes sumber `scExport.test.ts`).

#### utils/scPdfHtml.ts (diubah)

- `ScPdfLabels` tanpa `coverTitle`. `coverHtml` mulai dari `<h1>`.
- Gambar sukses: `<div class="evidence"><img src="${uri}" alt="${escapeHtml(name)}"/></div>`. Gambar gagal dan video tidak berubah.
- `scPdfLabelsOf` di `store/StoreProvider.tsx` tanpa `coverTitle`. Kunci `scx.pdf.coverTitle` dihapus dari id dan en di `i18n/locales/scExport.ts`. Konstanta `LABELS` di `utils/__tests__/scPdfHtml.test.ts` dan `services/__tests__/scPdfExport.test.ts` ikut disesuaikan.

### Screenshot (Requirement 44)

- `QAvolution/app.json`: entri `"./plugins/withSecureWindow"` diganti `["./plugins/withSecureWindow", { "enabled": false }]` di posisi yang sama.
- `plugins/withSecureWindow.js`: tidak diubah.
- `src/__tests__/securityHardening.test.ts`: asersi `arrayContaining` diganti pencarian entri plugin: entri array dengan nama `./plugins/withSecureWindow` dan opsi `{ enabled: false }`, serta `./plugins/withReleaseSigning` tetap string. Tes baru: `secureWindow(config, { enabled: false })` mengembalikan objek `config` yang sama. Tes `addSecureFlag` tetap.

### Tabel Workspace (Requirement 45 sampai 47)

#### store/workspaceSummary.ts (diubah)

`workspaceSummary` memakai `state.projects.filter(p => p.productId === productId).sort(compareProjectsByActivity)` (salinan, tidak mengubah state) menggantikan `projectsNewestFirst`. Bentuk `WorkspaceRow` tidak berubah.

#### utils/workspacePaging.ts (baru, murni)

```ts
export const WORKSPACE_PAGE_SIZES = [5, 10, 20, 50, 100] as const;
export type WorkspacePageSize = (typeof WORKSPACE_PAGE_SIZES)[number];
export const DEFAULT_WORKSPACE_PAGE_SIZE: WorkspacePageSize = 5;
export function parseWorkspacePageSize(value: string | number): WorkspacePageSize; // di luar daftar -> 5
export function clampPage(page: number, total: number, size: number): number;    // 1..max(1, pageCount(total, size))
export function pageSlice<T>(rows: readonly T[], page: number, size: number): T[]; // halaman di-clamp dulu; array baru
```

#### components/TablePager.tsx (baru)

```ts
export type TablePagerProps = {
  page: number;
  total: number;
  pageSize: number;
  sizes: readonly number[];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
};
```

Baris `<`, nomor dari `visiblePages(page, pageCount(total, pageSize))` dengan elipsis, `>`, dan `SelectField` jumlah baris. Tombol `<` memakai `hasPrevPage`, `>` memakai `hasNextPage`. Teks dan label aksesibilitas memakai kunci baru `ws.pager.*` (prev, next, page, rowsPerPage, perPage). Warna dari `useTheme`, gaya `makeStyles`. Komponen tidak menyimpan state.

#### screens/WorkspaceScreen.tsx (diubah)

- State `page` (bawaan 1) dan `pageSize` (bawaan `DEFAULT_WORKSPACE_PAGE_SIZE`).
- `update(patch)` filter dan `onPageSize` memanggil `setPage(1)`.
- `const current = clampPage(page, shown.length, pageSize)`, `const visible = pageSlice(shown, current, pageSize)`, dan `const range = pageRange(current, pageSize, shown.length)`. Tabel me-render `visible`, nomor baris tetap dihitung dari indeks global bila tabel menampilkan nomor.
- Teks jumlah: `t('ws.showing', { from: range.from, to: range.to, n: shown.length })`. Kunci `ws.showing` id "Menampilkan {from}–{to} dari {n} project", en "Showing {from}–{to} of {n} projects".
- `<TablePager ... />` tepat di bawah tabel, hanya bila `shown.length > 0`. `contentPad.paddingBottom` dinaikkan agar Pager tidak tertutup FAB (FAB 56 + offset 16 + jarak).

### Jira Task di project (Requirement 48 sampai 50)

#### types/scenario.ts (diubah)

```ts
// Project
jiraTaskKey?: string;    // Key_Jira_Task huruf besar
jiraTaskTitle?: string;  // judul issue saat diperiksa, dipangkas
// ProjectInput
jiraTaskKey?: string;
jiraTaskTitle?: string;
```

#### services/workspaceStorage.ts (diubah)

```ts
export function sanitizeProjectJiraTask(state: AppState): AppState;
```

Per project: `jiraTaskKey` bukan string atau `parseJiraIssueKey(key) !== key` membuang `jiraTaskKey` dan `jiraTaskTitle`; `jiraTaskTitle` bukan string membuang judul saja; judul tanpa key dibuang. Objek sama bila tidak ada yang dibuang. Rantai `deserialize` menjadi `normalizeDefectGroups(dropLegacyDefects(sanitizeSprintRanges(sanitizeProjectActivity(sanitizeProjectSharing(sanitizeProjectJiraTask(s))))))`. `isProject` tidak diubah, sehingga field baru tidak pernah menolak state.

#### store/scenario.ts (diubah)

```ts
export type ProjectJiraTask = { key: string; title: string };
export function setProjectJiraTask(state: AppState, projectId: string, task: ProjectJiraTask | null): AppState;
```

- `task` valid: `key = parseJiraIssueKey(task.key)`, `title = task.title.trim()`. Key null mengembalikan state sama. Nilai sama dengan yang tersimpan mengembalikan state sama.
- `null`: hapus kedua field; project tanpa field mengembalikan state sama.
- Field lain project dan project lain tidak berubah.
- `createProject`: `jiraTaskKey` opsional; key tidak kosong yang gagal `parseJiraIssueKey` menghasilkan `errors.jiraTaskKey = SCENARIO_MESSAGES.jiraTaskInvalid`. Key valid disimpan bersama `jiraTaskTitle` yang dipangkas.
- `store/scenarioImport.ts`: `ImportProjectInput` mendapat `jiraTaskKey?` dan `jiraTaskTitle?` yang diteruskan ke `createProject`.
- `store/StoreProvider.tsx`: aksi `setProjectJiraTask(projectId, task)` memakai pola commit mutasi yang ada.

#### utils/jiraTaskCheck.ts (baru)

```ts
export type JiraTaskCheckErrorKey = SitLookupErrorKey | 'defect.pat.missing';
export type JiraTaskCheck = { ok: true; key: string; title: string } | { ok: false; errorKey: JiraTaskCheckErrorKey };
export type JiraTaskCheckDeps = {
  loadPat: JiraLoadPat;
  client: () => Pick<JiraClient, 'getIssue'>;
};
export async function checkJiraTask(input: string, deps: JiraTaskCheckDeps): Promise<JiraTaskCheck>;
export function jiraTaskCheckDeps(pn: string, fetchFn?: JiraFetchFn): JiraTaskCheckDeps; // jiraCredentials.load(pn) + createJiraClient
```

Urutan sama dengan `checkTask` modal: `parseJiraIssueKey` null menjadi `defect.sit.invalid` tanpa request; PAT kosong menjadi `defect.pat.missing` tanpa request; `getIssue` lalu `decideSitLookup`; galat lempar menjadi `defect.error.generic`. `DefectTicketModal.checkTask` tetap mengurus token, `checkingRef`, dan state, tetapi memanggil `checkJiraTask(input, { loadPat: loadPatFn, client: makeClient })`.

#### components/JiraTaskField.tsx (baru)

Field bersama + New Project dan Generate Project: `Field` dengan label `sc.new.jiraTask`, `Input` dengan placeholder `sc.new.jiraTaskPh`, `autoCapitalize="none"`, `autoCorrect={false}`, prop `error`, `editable`, `onChangeText`. Komponen tanpa state.

#### screens/scenario/NewProjectScreen.tsx (diubah)

- State `jiraTaskInput` dan galat field `jiraTaskKey`.
- `<CoachTarget id="np.jiraTask"><JiraTaskField .../></CoachTarget>` tepat setelah `<CoachTarget id="np.epic">`.
- Simpan: setelah validasi folder dan Epic, `parseJiraIssueKey(jiraTaskInput)` null menjadi galat `defect.sit.invalid` (kosong memakai `sc.new.jiraTaskRequired`). Lalu `checkJiraTask(jiraTaskInput, jiraTaskCheckDeps(pn))`; galat ditampilkan di field dan simpan berhenti. Berhasil: `createProject({ ..., jiraTaskKey: r.key, jiraTaskTitle: r.title })`. Tombol simpan sudah dinonaktifkan selama proses lewat `runOnce` dan state sibuk yang ada.

#### screens/scenario/ScenarioImportScreen.tsx (diubah)

Field yang sama setelah field Epic di dalam `<CoachTarget id="imp.form">`. Pemeriksaan dijalankan di `handleSave` sebelum `createProjectFromImport` (sesudah pemeriksaan Epic), dengan galat di field. `createProjectFromImport` menerima `jiraTaskKey` dan `jiraTaskTitle`. Tombol sumber impor tetap memakai `formValid` lama (format Jira Task kosong tidak memblokir pilih berkas, tetapi memblokir simpan), supaya alur impor tidak berubah urutan.

#### screens/ProjectDetailScreen.tsx dan komponen baru

- `components/ProjectJiraTaskRow.tsx` (baru): props `taskKey: string | null`, `taskTitle: string | null`, `onEdit`, `onOpen`. Menampilkan label `hist.project.jiraTask.label`, key (mono) dan judul, atau `hist.project.jiraTask.empty`; tombol `hist.project.jiraTask.add` atau `hist.project.jiraTask.edit`; tombol `hist.project.jiraTask.open` bila ada key.
- `components/JiraTaskDialog.tsx` (baru): dialog layar penuh dengan pola `ModalFrame` dan `useBackClosable(visible && !checking, onClose)`. Input berisi key saat ini, tombol Simpan dan Batal, galat di bawah input. Simpan memanggil `checkJiraTask`, lalu `onSaved({ key, title })`.
- `ProjectDetailScreen`: baris tepat setelah baris Tag produk dan status, untuk semua project (termasuk `scShared`). `onSaved` memanggil `setProjectJiraTask`, menutup dialog, dan `snackbar.show(t('hist.project.jiraTask.saved'))`. `onOpen` memanggil `Linking.openURL(jiraBrowseUrl(key))`; gagal menampilkan snackbar `hist.project.jiraTask.openFailed`. Tidak ada `Alert.alert` baru.

### Defect Tracker (Requirement 51 sampai 56)

#### utils/defectScope.ts (baru, murni)

```ts
export type ProjectTaskOption = {
  projectId: string;
  projectTitle: string;
  status: ProjectStatus;
  taskKey: string;
  taskTitle: string;
};
export type ScopeSource = 'default' | 'project' | 'key';
export type ScopeResolution = { keys: string[]; source: ScopeSource };

/** Key valid project atau null (parseJiraIssueKey(key) === key). */
export function projectTaskKey(p: Pick<Project, 'jiraTaskKey'>): string | null;
/** Project Produk_Aktif dengan key valid, Urutan_Akses. productId null -> []. */
export function projectTaskOptions(projects: readonly Project[], productId: string | null): ProjectTaskOption[];
/** Cakupan_Bawaan: key unik Project_In_Progress Produk_Aktif, urut naik. */
export function defaultScopeKeys(projects: readonly Project[], productId: string | null): string[];
/** Prioritas: taskKey valid > projectId > bawaan. Project tidak ditemukan atau tanpa key -> keys []. */
export function scopeKeysFor(
  projects: readonly Project[],
  productId: string | null,
  f: Pick<DefectFilters, 'projectId' | 'taskKey'>,
): ScopeResolution;
/** `parent = K` atau `parent in (K1, K2)` + extra (cond dalam kurung, ORDER BY ke akhir). keys kosong -> null. */
export function buildDefectScopeJql(keys: readonly string[], extraJql: string): string | null;
```

`buildDefectScopeJql` memakai aturan gabung yang sama dengan `buildGroupScopeJql` lama, sehingga format JQL tidak berubah untuk key yang sama.

#### utils/defectFilters.ts dan utils/defectFilterPanel.ts (diubah)

- `DefectFilters` mendapat `projectId: string | null` dan `taskKey: string | null`. `defaultFilters` mengisi keduanya null. `isDefaultFilters` memeriksa keduanya.
- `validateFilters` mengembalikan `reason: 'taskKey'` bila `taskKey` tidak kosong dan gagal `parseJiraIssueKey`. Nilai yang diterapkan disimpan sebagai key hasil parse.
- `buildFilterJql` tidak memuat Project atau key (cakupan diurus `defectScope.ts`).
- `filterSummary(f, labels, opts?: { projectTitle?: string | null })`: bagian `labels.project <judul>` dan `labels.task <key>` ditambahkan. `FilterSummaryLabels` mendapat `project` dan `task`.
- `activeFilterCount` menghitung Project dan key masing-masing satu.

#### utils/defectTracker.ts (diubah)

- `defectGroupPageStatus(patSaved, hasScope)` tetap dengan arti parameter kedua "Cakupan_Aktif tidak kosong". Pemanggil: `defectGroupPageStatus(patSaved, scope.keys.length > 0)`.
- `filterEnabled(input: { patSaved: boolean | null }): boolean` mengembalikan `patSaved === true` (Requirement 52.9). Tipe `FilterEnabledInput` lama dihapus bersama asersinya.

#### utils/defectGroupScope.ts (dihapus)

Setelah `DefectTrackerScreen` memakai `defectScope.ts`, tidak ada pemakai produksi. Berkas dan `utils/__tests__/defectGroupScope.test.ts` dihapus. Impor di `defectTracker.test.ts` dan `defectFilters.test.ts` dipindah ke `buildDefectScopeJql`. Pemeriksaan pemakai dilakukan dengan pencarian `defectGroupScope` di seluruh `src` sebelum menghapus.

#### utils/defectCharts.ts (diubah)

```ts
export function countByReporter(issues: readonly IssueRow[]): CountItem[]; // countBy(issues, i => i.reporter)
```

`countBy` yang ada sudah mengganti label kosong dengan `UNKNOWN_LABEL` dan mengurutkan terbanyak dahulu.

#### components/defect/DefectFilterSheet.tsx (diubah)

- Props baru `projectOptions: readonly ProjectTaskOption[]`.
- Bagian baru di awal sheet: `SelectField` Project (`defect.filter.project`, pilihan `defect.filter.project.all` lalu `<judul> · <key>`), lalu `Input` key Jira Task (`defect.filter.taskKey`, placeholder `defect.filter.taskKey.ph` berisi contoh `BRIMO25-12345`, galat `defect.filter.taskKey.invalid`). Urutan berikutnya tetap From/To, Priority, Status, Demand, Assignee.
- Apply memakai `validateFilters`; `taskKey` invalid menampilkan galat di field dan sheet tetap terbuka. Reset memanggil `onApply(defaultFilters())`.
- Catatan di sheet `defect.filter.taskKey.hint`: key lebih diutamakan daripada Project.

#### components/defect/DefectCharts.tsx (diubah)

- `byReporter = useMemo(() => countByReporter(issues), [issues])`, dirender sebagai grafik batang dengan judul `defect.chart.reporter` ("Dibuat oleh"), sesudah grafik Priority.
- Baris total di bawah judul kartu: `t('defect.chart.scopeTotal', { n: total })`. Catatan `defect.chart.limit` tetap.

#### components/ActionFab.tsx dan utils/actionFab.ts (baru)

```ts
// utils/actionFab.ts (murni)
export type ActionFabItem<K extends string> = { key: K; targetId: string; labelKey: string; subtitleKey: string; a11yKey: string };
export const ACTION_FAB_Z = { backdrop: 40, menu: 50, fab: 60 } as const;
export function toggleFabMenu(open: boolean): boolean;
/** Item boleh dijalankan: tidak sedang tur dan tidak nonaktif. */
export function canPickFabItem(input: { coachBusy: boolean; disabled: boolean }): boolean;

// components/ActionFab.tsx
export type ActionFabEntry<K extends string> = ActionFabItem<K> & { icon: IconName; disabled?: boolean };
export type ActionFabProps<K extends string> = {
  items: readonly ActionFabEntry<K>[];
  fabTargetId: string;
  fabA11yKey: string;
  closeA11yKey: string;
  tourScope: string;
  tour: readonly CoachStep[];
  onPick: (key: K) => void;
};
```

Isi `WorkspaceFab.tsx` saat ini dipindah ke `ActionFab.tsx` dengan nilai tetap diganti props: `registerCoachActions(tourScope, { openMenu, closeMenu })`, `loadCoachSeen(tourScope)`, `startTour(tourScope, tour, 'screen')`, `<CoachTarget id={fabTargetId}>`, `items.map` dengan `<CoachTarget key={item.key} id={item.targetId}>`, dan `pickItem` yang memeriksa `canPickFabItem` lalu `setMenuOpen(false); onPick(key);`. Item nonaktif memakai `accessibilityState={{ disabled: true }}` dan warna `c.ink3`. `useBackClosable(menuOpen, () => setMenuOpen(false))`, penutup transparan, `FAB_TOUR_DELAY_MS`, dan z-index dari `ACTION_FAB_Z` tetap.

#### components/WorkspaceFab.tsx dan utils/workspaceFab.ts (diubah)

- `WorkspaceFab` menyusun `ENTRIES` dari `WORKSPACE_FAB_ITEMS` dan `ICON_OF` (tetap memuat `export: 'document-text-outline'`), lalu `<ActionFab items={ENTRIES} fabTargetId={WORKSPACE_FAB_TARGET} fabA11yKey="ws.fab.a11y" closeA11yKey="ws.fab.close" tourScope={WORKSPACE_FAB_SCOPE} tour={WORKSPACE_FAB_TOUR} onPick={pickItem} />` dengan `const pickItem = (key: WorkspaceFabKey) => runWorkspaceFabItem(key, { onTrasher, onSqa, onExport });`.
- `utils/workspaceFab.ts`: `WorkspaceFabItem = ActionFabItem<WorkspaceFabKey>`, `WORKSPACE_FAB_Z = ACTION_FAB_Z`, dan `toggleFabMenu` diekspor ulang dari `utils/actionFab.ts` agar impor lama tetap berlaku.
- `WorkspaceScreen.tsx` tidak berubah di bagian FAB.

#### utils/defectFab.ts dan components/defect/DefectFab.tsx (baru)

```ts
export type DefectFabKey = 'manual' | 'generate';
export const DEFECT_FAB_TARGET = 'hist.fab';
export const DEFECT_FAB_ITEMS: readonly ActionFabItem<DefectFabKey>[]; // manual: hist.fabManual, generate: hist.fabGenerate
export function runDefectFabItem(key: DefectFabKey, canAct: boolean, open: (entry: DefectFabKey) => void): boolean;
// canAct salah: tidak memanggil open, mengembalikan false
```

`DefectFab` (props `canAct`, `onOpen(entry)`) membungkus `ActionFab` dengan ikon `create-outline` (Manual) dan `document-text-outline` (Generate), `disabled: !canAct` per item, `fabA11yKey="defect.fab.a11y"`, `closeA11yKey="defect.fab.close"`, `tourScope={DEFECT_FAB_SCOPE}`, dan `tour={DEFECT_FAB_TOUR}`. Kunci teks: `defect.fab.a11y`, `defect.fab.close`, `defect.fab.manual`, `defect.fab.manual.subtitle`, `defect.fab.manual.a11y`, `defect.fab.generate`, `defect.fab.generate.subtitle`, `defect.fab.generate.a11y`.

#### Pilihan_Jira_Task di Modal_Tiket

- `components/defect/JiraTaskPicker.tsx` (baru): props `options: readonly ProjectTaskOption[]`, `disabled`, `onPick(key)`. `SelectField` dengan label `defect.ticket.taskPick.label`, placeholder `defect.ticket.taskPick.ph`, opsi `<judul project> · <key>`. Tidak dirender bila `options` kosong.
- `DefectTicketModal` mendapat prop `taskOptions: readonly ProjectTaskOption[]` dari `DefectTrackerScreen` (`projectTaskOptions(state.projects, state.activeProductId)`).
- `DefectDraftPage`: picker tepat di atas field `defect.ticket.taskLink.label`, `disabled` saat task terverifikasi atau sibuk. `onPick` memanggil `changeTaskInput(key)` lalu `checkTask(true)` di modal (lewat prop `onPickTask`), memakai input yang baru diset lewat `taskInputRef`.
- `DefectGenerateStep`: picker di atas field Jira Task Link, `onPick` mengisi `taskInput` dan menghapus `taskError`. Pemeriksaan `getIssue` tetap di Import.

#### Tarik untuk refresh: utils/defectPull.ts (baru, murni)

```ts
export function shouldStartPull(querying: boolean, pullKey: number | null): boolean; // querying && pullKey === null
export function isPullDone(pullKey: number | null, loadedKey: number): boolean;     // pullKey === null || loadedKey >= pullKey
```

`DefectTrackerScreen`:
- `ChartState` mendapat `loadedKey: number`. Efek grafik menyimpan `refreshKey` saat efek dimulai dan mengisi `loadedKey` dengan nilai itu saat respons (berhasil atau gagal) diterima dengan token terbaru.
- `const [pullKey, setPullKey] = useState<number | null>(null)`. `onPull`: bila `!shouldStartPull(querying, pullKey)` kembali; `setPullKey(refreshKey + 1); refresh();`.
- Efek: `if (pullKey !== null && (isPullDone(pullKey, chart.loadedKey) || !querying)) setPullKey(null)`.
- `<Content {...coachScroll} refreshControl={<RefreshControl refreshing={pullKey !== null} onRefresh={onPull} enabled={querying} tintColor={c.brand} colors={[c.brand]} />}>`. Bila `useCoachScroller` sudah mengembalikan props ScrollView lain, keduanya digabung tanpa menimpa.
- Tombol Refresh dihapus. `<CoachTarget id="hist.actions">` hanya memuat Add Filter dengan `style={{ width: '100%' }}` dan tanpa `flexDirection: 'row'`.
- `refresh()` tetap dipakai `closeTicket(created)`, `TicketActionHost onChanged`, dan `onPull`.

#### DefectTrackerScreen (ringkasan perubahan)

```ts
const scope = useMemo(() => scopeKeysFor(state.projects, state.activeProductId, applied), [state.projects, state.activeProductId, applied]);
const jql = useMemo(() => buildDefectScopeJql(scope.keys, combineExtraJql(DEFECT_LIST_JQL, filterJql)), [scope.keys, filterJql]);
const status = defectGroupPageStatus(patSaved, scope.keys.length > 0);
const taskOptions = useMemo(() => projectTaskOptions(state.projects, state.activeProductId), [state.projects, state.activeProductId]);
const addFilterEnabled = filterEnabled({ patSaved });
```

- `groups` tidak lagi dipakai untuk cakupan. `applyJiraStatusesToGroups` tetap dipanggil dari hasil grafik.
- Keadaan kosong: `scope.source === 'default'` memakai `defect.page.noTask` ("Belum ada project In Progress dengan Jira Task. Tambahkan Jira Task di Detail Project."), selain itu `defect.page.noScope` ("Project yang dipilih belum punya Jira Task. Ubah filter."). `defect.page.empty` dihapus bila tidak dipakai lagi.
- `<DefectFab canAct={canAct} onOpen={setTicketModal} />` sesudah `</Content>` di dalam `Screen`, dan `Content` mendapat `contentContainerStyle` dengan ruang bawah untuk FAB.
- `<DefectFilterSheet ... projectOptions={taskOptions} />` dan `<DefectTicketModal ... taskOptions={taskOptions} />`.

### Coachmark (Requirement 57)

- `utils/coachmark.ts`:
  ```ts
  export const MENU_TOUR_VERSIONS: Partial<Record<CoachMenu, number>> = { history: 2 };
  export function coachKey(menu: string): string;
  // versi menu > 1: `qavolution.coach.<menu>.full.v<versi>`; selain itu `qavolution.coach.<menu>.v1` (tidak berubah)
  ```
  Bentuk `.full.v<n>` dipilih agar tidak bertabrakan dengan penanda "Fitur baru" `coachKeyV2(menu)` (`.v2`). `loadCoachSeen` dan `tourSaveKeys` otomatis memakai kunci baru. Penanda lama `qavolution.coach.history.v1` dibiarkan.
- `SCREEN_TOUR_VERSIONS` menjadi `{ projectDetail: 2, newProject: 2 }`.
- `constants/coachSteps.ts`:
  - `COACH_STEPS_BY_MENU.history`: `history.1` `hist.fab`, `history.2` `hist.actions`, `history.3` `hist.charts` (scroll), `history.4` `hist.table` (scroll). Id dan kunci tetap; teks `coach.history.1.*` dan `coach.history.2.*` diperbarui.
  - `DEFECT_FAB_SCOPE = 'history.fab'` dan `DEFECT_FAB_TOUR`: `history.fab.1` `hist.fab`, `history.fab.2` `hist.fabManual`, `history.fab.3` `hist.fabGenerate`; semua `before: 'openMenu'`, langkah 3 `after: 'closeMenu'`.
  - `COACH_SCREEN_STEPS.newProject`: `np.folder`, `np.epic`, `screen.newProject.4` (`np.jiraTask`), `np.actions`. Id langkah lama tidak dinomori ulang.
- `i18n/locales/coachmark.ts`: `coach.history.fab.1..3.title/body`, `coach.screen.newProject.4.title/body`, dan teks baru `coach.history.1.*`, `coach.history.2.*`, id dan en identik.
- Berkas coach (`constants/coachSteps.ts`, `utils/coachmark.ts`, `i18n/locales/coachmark.ts`, berkas di `components/coach/`) hanya diubah dengan `str_replace`.

### i18n

| Berkas | Kunci baru | Kunci dihapus |
| --- | --- | --- |
| `i18n/locales/scExport.ts` | - | `scx.pdf.coverTitle` |
| `i18n/locales/workspace.ts` | `ws.pager.prev`, `ws.pager.next`, `ws.pager.page`, `ws.pager.rowsPerPage`, `ws.pager.perPage`; `ws.showing` diubah | - |
| `i18n/locales/scenario.ts` | `sc.new.jiraTask`, `sc.new.jiraTaskPh`, `sc.new.jiraTaskRequired`, `sc.new.jiraTaskChecking` | - |
| `i18n/locales/history.ts` (kunci Detail Project `hist.project.*`) | `hist.project.jiraTask.label`, `.empty`, `.add`, `.edit`, `.open`, `.openFailed`, `.saved`, `.dialog.title`, `.dialog.save`, `.dialog.cancel` | - |
| `i18n/locales/defect.ts` dan `defectTrackerPage.ts` | `defect.fab.*`, `defect.filter.project`, `defect.filter.project.all`, `defect.filter.taskKey`, `.ph`, `.invalid`, `.hint`, `defect.filter.summary.project`, `defect.filter.summary.task`, `defect.chart.reporter`, `defect.chart.scopeTotal`, `defect.ticket.taskPick.label`, `defect.ticket.taskPick.ph`, `defect.page.noTask`, `defect.page.noScope` | `defect.actions.refresh`, `defect.page.create`, `defect.page.generate`, `defect.page.empty` (masing-masing bila tidak dipakai di tempat lain) |
| `i18n/locales/coachmark.ts` | lihat Coachmark | - |

Setiap kunci yang dihapus diperiksa dulu dengan pencarian di seluruh `src` (termasuk tes, mis. `assigneePicker.test.ts` dan `defectTrackerScreen.test.ts`).

## Data Models

### Project (tambahan)

```ts
type Project = {
  // ... field lama
  jiraTaskKey?: string;   // contoh bentuk: <KODE>-<angka>, huruf besar, lolos parseJiraIssueKey(key) === key
  jiraTaskTitle?: string; // judul issue saat diperiksa
};
```

Invarian setelah `deserialize`: `jiraTaskTitle !== undefined` mengimplikasikan `jiraTaskKey !== undefined`, dan `jiraTaskKey` selalu valid.

### DefectFilters (tambahan)

```ts
type DefectFilters = {
  dateFrom: string | null; dateTo: string | null; priority: string | null; status: string | null;
  demand: string | null; assignee: string | null;
  projectId: string | null; // id project Produk_Aktif yang punya Jira_Task
  taskKey: string | null;   // Key_Jira_Task hasil parse
};
```

### ExportTabs

```ts
type ExportTabs = { project: ExportState; link: ExportState };
```

Invarian: event untuk tab `x` hanya mengubah `tabs[x]`. Paling banyak satu tab di Fase_Sibuk karena tombol Export nonaktif selama `anyBusy`.

### Berkas cache Export

| Folder | Isi | Dibersihkan |
| --- | --- | --- |
| `cache/sc-export/project/` | PDF hasil Tab_Project | sebelum export Tab_Project baru; unmount |
| `cache/sc-export/link/` | PDF hasil Tab_Link dan `img/` gambar unduhan | sebelum export Tab_Link baru; `img/` setelah PDF dibuat; unmount |

### Paging Workspace

| Nilai | Sumber |
| --- | --- |
| `pageSize` | `DEFAULT_WORKSPACE_PAGE_SIZE` (5), pilihan `WORKSPACE_PAGE_SIZES` |
| `page` | 1 saat filter atau ukuran berubah; ditampilkan sebagai `clampPage(page, shown.length, pageSize)` |
| baris tampil | `pageSlice(shown, current, pageSize)` |
| teks | `pageRange(current, pageSize, shown.length)` dan `shown.length` |

### Penanda coachmark

| Tur | Kunci lama | Kunci baru |
| --- | --- | --- |
| Tur_History (lengkap) | `qavolution.coach.history.v1` | `qavolution.coach.history.full.v2` |
| Tur_FAB_Defect | - | `qavolution.coach.history.fab.v1` |
| Tur layar newProject | `qavolution.coach.screen.newProject.v1` | `qavolution.coach.screen.newProject.v2` |


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Properti di bawah berasal dari prework kriteria penerimaan. Kriteria yang tumpang tindih digabung: aturan tombol Export (41.1 sampai 41.3), reset sumber (41.4, 41.5), isolasi tab (42.3, 42.6), perlakuan evidence (43.2 sampai 43.4), urutan Workspace (45.1 sampai 45.3), normalisasi paging (46.3, 47.4), irisan halaman (47.2, 47.9), sanitizer (48.2, 48.3), mutasi Jira_Task (48.6 sampai 48.8), pemeriksa (48.10, 48.11), cakupan bawaan dan opsi project (51.1, 51.10, 52.1), prioritas cakupan (51.2, 52.4 sampai 52.6, 52.11), JQL (51.3, 51.4, 51.11), filter (52.3, 52.8), reporter (53.1, 53.2), dan tarik refresh (56.4, 56.9). Kriteria UI, wiring, konfigurasi, dan dokumentasi diuji dengan contoh, tes sumber, atau smoke (lihat Testing Strategy).

### Property 1: Tombol Export mengikuti model

*For any* `ExportTabs` acak (setiap tab salah satu fase `ExportState`), `mode` acak, dan `sourceReady` acak, `exportButtonEnabled({ tabs, mode, sourceReady })` sama dengan `!anyBusy(tabs) && tabs[mode].phase !== 'done' && sourceReady`, dan `anyBusy(tabs)` sama dengan `isBusy(tabs.project) || isBusy(tabs.link)`.

**Validates: Requirements 41.1, 41.2, 41.3**

### Property 2: Reset sumber hanya menyentuh tab itu

*For any* `ExportTabs` acak dan tab `x`, `resetTabOnSourceChange(tabs, x)` mengubah `tabs[x]` menjadi `{ phase: 'idle' }` tepat bila `tabs[x]` berfase `done` atau `error`, membiarkan `tabs[x]` sama untuk fase lain, dan tab lain selalu sama (referensi yang sama).

**Validates: Requirements 41.4, 41.5**

### Property 3: Isolasi State_Tab

*For any* urutan acak pasangan `(tab, event)` dan hasil `ExportOutcome` yang diterapkan lewat `reduceExportTabs` dan `applyExportOutcomeTab` mulai dari `INITIAL_EXPORT_TABS`, state setiap tab sama dengan hasil `reduceExport` dan `applyExportOutcome` yang hanya menerima event untuk tab itu dengan urutan yang sama.

**Validates: Requirements 42.3, 42.6**

### Property 4: Perlakuan evidence di HTML PDF

*For any* ScDocument acak dan `imageDataUriOf` acak (data URI valid, data URI rusak, atau null per item), jumlah `<img` di HTML sama dengan jumlah item gambar yang mendapat data URI valid; setiap item gambar sukses muncul sebagai `alt="<escapeHtml(nama)>"` dan HTML tidak memuat `<div class="text">` untuk item itu; setiap item gambar lain muncul sebagai nama berkas ter-escape dengan label gagal dimuat; dan setiap item video muncul sebagai nama berkas ter-escape tanpa `<img`.

**Validates: Requirements 43.2, 43.3, 43.4**

### Property 5: Isi HTML PDF ter-escape

*For any* ScDocument acak dengan teks berbahaya (mis. `<script>`, `"><img`), HTML dari `buildScPdfHtml` memuat `escapeHtml(t)` untuk setiap judul, nilai Sampul, kolom Tabel_TC, label device, dan nama berkas evidence (sebagai teks untuk video dan gambar gagal, sebagai atribut `alt` untuk gambar sukses), tidak memuat tag `<script`, dan bagian sebelum `<h1>` pertama tidak memuat elemen `<p>`.

**Validates: Requirements 43.1, 43.6**

### Property 6: Urutan Tabel_Workspace

*For any* state dengan project acak (produk, status, `createdAt`, `lastActivityAt` acak termasuk kosong atau rusak) dan productId acak, id baris `workspaceSummary(state, productId).rows` sama dengan id project produk itu yang disalin lalu diurutkan `compareProjectsByActivity`; dan untuk filter acak, id hasil `filterWorkspaceRows(rows, filter)` adalah subbarisan dari id `rows` dengan urutan yang sama.

**Validates: Requirements 45.1, 45.2, 45.3**

### Property 7: Normalisasi ukuran dan halaman Workspace

*For any* nilai acak (angka, teks angka, teks lain), `parseWorkspacePageSize(v)` termasuk `WORKSPACE_PAGE_SIZES`, sama dengan `Number(v)` bila nilai itu ada di daftar, dan 5 bila tidak. *For any* halaman, total, dan ukuran positif acak, `clampPage(page, total, size)` adalah bilangan bulat di antara 1 dan `max(1, pageCount(total, size))`, `clampPage` dua kali sama dengan sekali, dan halaman yang sudah di dalam rentang tidak berubah.

**Validates: Requirements 46.3, 47.4**

### Property 8: Irisan halaman

*For any* daftar baris acak dan ukuran dari `WORKSPACE_PAGE_SIZES`, `pageSlice(rows, p, size)` sama dengan `rows.slice((c - 1) * size, c * size)` dengan `c = clampPage(p, rows.length, size)`, setiap irisan berisi paling banyak `size` baris, dan gabungan berurutan irisan halaman 1 sampai `pageCount(rows.length, size)` sama dengan `rows`.

**Validates: Requirements 47.2, 47.9**

### Property 9: Sanitizer Jira_Task tidak menolak state

*For any* state valid yang project-nya diberi nilai `jiraTaskKey` dan `jiraTaskTitle` acak (key valid, key huruf kecil, teks acak, angka, objek, null, tidak ada), `deserialize(JSON.stringify(state))` tidak null, memuat jumlah project yang sama, setiap `jiraTaskKey` yang tersisa memenuhi `parseJiraIssueKey(key) === key`, setiap `jiraTaskTitle` yang tersisa adalah string dengan `jiraTaskKey` ada, dan key valid beserta judul string pada masukan dipertahankan.

**Validates: Requirements 48.2, 48.3**

### Property 10: Round-trip Jira_Task

*For any* state valid dengan Jira_Task valid acak pada sebagian project, serialisasi lalu `deserialize` menghasilkan `jiraTaskKey` dan `jiraTaskTitle` yang sama untuk setiap project, dan project tanpa Jira_Task tetap tanpa kedua field.

**Validates: Requirements 48.5**

### Property 11: Mutasi setProjectJiraTask

*For any* state, projectId (ada atau tidak), dan masukan task acak (key valid dalam bentuk key, huruf kecil, link `/browse/`, atau `?selectedIssue=`; key tidak valid; judul berspasi tepi; atau null): untuk project yang ada dan key valid, project hasil memuat `jiraTaskKey === parseJiraIssueKey(task.key)` dan `jiraTaskTitle === task.title.trim()` dan field lain serta project lain sama; memanggil dengan masukan yang sama dua kali menghasilkan state yang sama dengan sekali (idempoten, panggilan kedua mengembalikan objek state yang sama); `null` menghapus kedua field; dan project tidak ada atau key tidak valid mengembalikan objek state yang sama.

**Validates: Requirements 48.6, 48.7, 48.8**

### Property 12: Pemeriksa Jira_Task

*For any* input acak, PAT acak (termasuk kosong), dan hasil `getIssue` acak dari klien palsu (sukses dengan tipe issue acak, galat `http` dengan status acak, galat `network`, atau melempar), `checkJiraTask` mengembalikan `defect.sit.invalid` tanpa memanggil klien bila `parseJiraIssueKey(input)` null; `defect.pat.missing` tanpa memanggil klien bila PAT kosong; `defect.error.generic` bila klien melempar; dan selain itu hasil yang sama dengan `decideSitLookup(result, key)`, dengan klien dipanggil tepat sekali dengan key hasil parse.

**Validates: Requirements 48.10, 48.11**

### Property 13: Cakupan bawaan dan opsi project

*For any* kumpulan project acak (produk, status, dan `jiraTaskKey` acak termasuk tidak valid dan ganda) dan productId acak, `defaultScopeKeys` sama dengan himpunan key valid dari project produk itu berstatus `Approved`, tanpa duplikat, terurut naik; dan `projectTaskOptions` memuat tepat project produk itu yang punya key valid (status apa pun), dengan urutan `compareProjectsByActivity`.

**Validates: Requirements 51.1, 51.10, 52.1**

### Property 14: Prioritas cakupan

*For any* kumpulan project, productId, dan filter acak (`taskKey` valid, tidak valid, atau null; `projectId` dari project yang ada, project tanpa key, project produk lain, id tak dikenal, atau null), `scopeKeysFor` mengembalikan `{ keys: [taskKey], source: 'key' }` bila `taskKey` valid; bila tidak dan `projectId` terisi, `source: 'project'` dengan `keys` berisi key project itu bila project ada di produk itu dan punya key valid, selain itu `[]`; dan bila keduanya kosong, `{ keys: defaultScopeKeys(...), source: 'default' }`.

**Validates: Requirements 51.2, 52.4, 52.5, 52.6, 52.11**

### Property 15: JQL cakupan

*For any* daftar Key_Jira_Task tak kosong acak dan JQL tambahan acak (dengan atau tanpa `ORDER BY`, kosong atau tidak), `buildDefectScopeJql(keys, extra)` diawali `parent = K` bila satu key unik atau `parent in (...)` bila lebih, memuat setiap key unik tepat sekali di klausa parent, memuat syarat tambahan di dalam `AND (...)`, memuat `ORDER BY` paling banyak sekali dan hanya di bagian akhir, dan tidak memuat klausa `reporter` atau `creator`; daftar kosong menghasilkan null.

**Validates: Requirements 51.3, 51.4, 51.11**

### Property 16: Validasi dan hitungan filter

*For any* `DefectFilters` acak, `validateFilters` mengembalikan `reason: 'taskKey'` tepat bila `taskKey` tidak kosong dan `parseJiraIssueKey(taskKey)` null (dan field lain valid); `activeFilterCount` sama dengan jumlah field yang bukan nilai bawaan dengan Project dan key Jira Task dihitung satu per field; dan `isDefaultFilters` benar tepat bila hitungan itu 0.

**Validates: Requirements 52.3, 52.8**

### Property 17: Hitungan per reporter

*For any* daftar `IssueRow` acak (reporter acak termasuk kosong dan spasi), `countByReporter` menghasilkan label unik, jumlah semua `count` sama dengan panjang masukan, reporter kosong dihitung sebagai `-`, setiap `count` sama dengan jumlah tiket berlabel itu, dan urutan `count` tidak naik.

**Validates: Requirements 53.1, 53.2**

### Property 18: Indikator tarik berhenti setelah pemuatannya selesai

*For any* urutan event acak (tarik dengan `querying` acak, refresh lain, dan penyelesaian pemuatan grafik dengan kunci refresh saat itu) yang disimulasikan dengan `shouldStartPull` dan `isPullDone`, tarikan saat `querying` salah tidak pernah memulai indikator, tarikan saat indikator aktif tidak memulai tarikan baru, dan indikator yang dimulai dengan `pullKey` tetap aktif sampai ada penyelesaian dengan `loadedKey >= pullKey`, lalu berhenti.

**Validates: Requirements 56.3, 56.4, 56.5, 56.9**

## Error Handling

| Situasi | Lapisan | Perilaku |
| --- | --- | --- |
| Export dimulai saat tab lain sibuk | `exportButtonEnabled` | Tombol Export nonaktif; `handleExport` juga kembali lebih awal bila `anyBusy`. |
| Export baru di satu tab | `clearExportCache(port, tab)` | Hanya `sc-export/<tab>/` dihapus; hasil tab lain tetap dapat disimpan dan dibuka. |
| Layar_Export ditutup saat export berjalan | `ScExportScreen` | Seperti Phase 12: hasil dibuang dan `clearExportCache(port)` menghapus seluruh `sc-export/`. |
| `jiraTaskKey` atau `jiraTaskTitle` rusak di storage | `sanitizeProjectJiraTask` | Nilai rusak dibuang, state tetap dimuat. |
| Key Jira Task kosong atau format salah (form) | NewProject, Import, dialog Detail | Galat di field (`sc.new.jiraTaskRequired` atau `defect.sit.invalid`), tanpa request. |
| PAT Jira belum tersimpan | `checkJiraTask` | `defect.pat.missing`; project tidak dibuat, dialog tetap terbuka. |
| PAT ditolak (401/403) | `decideSitLookup` | `defect.error.pat`. |
| Issue tidak ditemukan (400/404) | `decideSitLookup` | `defect.sit.notFound`. |
| Issue bertipe sub-task atau Defect Task | `decideSitLookup` | `defect.error.parent`. |
| Jaringan gagal | `decideSitLookup` | `defect.error.network`; project tidak dibuat. |
| Galat lempar tak terduga | `checkJiraTask` | `defect.error.generic`. |
| Cakupan_Aktif kosong (bawaan) | `DefectTrackerScreen` | Tanpa request; EmptyState `defect.page.noTask`; FAB tetap aktif bila PAT ada. |
| Cakupan_Aktif kosong (filter Project tanpa key) | `DefectTrackerScreen` | Tanpa request; EmptyState `defect.page.noScope`. |
| Key filter tidak valid | `validateFilters` | Galat `defect.filter.taskKey.invalid` di sheet; filter tidak diterapkan. |
| Key filter valid tetapi tidak ada di Jira | Jira `searchIssues` | Hasil 0 tiket atau galat Jira seperti pencarian lain; pesan galat grafik yang ada. |
| Tarik saat `querying` salah | `shouldStartPull` | Diabaikan; indikator tidak tampil. |
| Pemuatan grafik gagal setelah tarik | efek grafik | `loadedKey` tetap diisi; indikator berhenti; Notice `defect.chart.loadFailed`. |
| Item FAB_Defect saat `!canAct` | `canPickFabItem`, `runDefectFabItem` | Item nonaktif, modal tidak dibuka. |
| Gagal membuka Jira di Detail Project | `Linking.openURL` | Snackbar `hist.project.jiraTask.openFailed`. |

Semua pesan memakai snackbar, Notice, galat field, atau dialog berbasis komponen. Tidak ada `Alert.alert` baru.

### Risiko

- **Screenshot terbuka.** Mematikan FLAG_SECURE membatalkan sebagian perbaikan temuan pentest: isi layar (PAT yang sedang diketik, data project, evidence) dapat tertangkap screenshot, rekam layar, dan pratinjau Recent Apps. Mitigasi: plugin tetap ada dan diaktifkan kembali dengan menghapus opsi `enabled: false` lalu build `-Clean`. Risiko dicatat di README.
- **Pembuatan project bergantung Jira.** Jira_Task wajib dan diperiksa ketat, jadi tanpa PAT Jira, saat Jira tidak terjangkau, atau tanpa VPN, project tidak dapat dibuat dari + New Project dan Generate Project. Alur dari SC Page tetap jalan dan Jira_Task dapat ditambahkan kemudian di Detail Project.
- **Tiket project lama tidak tampil.** Project tanpa Jira_Task tidak masuk Cakupan_Bawaan sampai Jira_Task ditambahkan, walau tiketnya dulu dibuat dari HP ini dan tercatat di `defectGroups`. User dapat memakai filter key Jira Task sementara.
- **Grafik dan total berbeda dasar.** Grafik (termasuk "Dibuat oleh") memakai 100 tiket terbaru, sedangkan total memakai `total` respons Jira. Catatan batas tetap tampil bila total lebih dari 100.
- **JQL panjang.** Banyak Project_In_Progress menghasilkan `parent in (...)` panjang. Jumlah project per produk di aplikasi ini kecil, jadi batas panjang URL Jira tidak diharapkan tercapai. Tidak ada pemotongan otomatis.
- **Tes sumber yang mengunci teks.** `defectTrackerScreen.test.ts`, `workspaceFab.test.ts`, `coachTargets.test.ts`, `defectFilterSheet.test.ts`, `assigneePicker.test.ts`, dan `securityHardening.test.ts` mengunci string yang berubah. Asersi diganti di task yang sama dengan perubahan kode, bukan dihapus.

## Testing Strategy

### Pendekatan

- **Tes properti** (fast-check, sudah terpasang) untuk fungsi murni: `scExportState` (tab), `scPdfHtml`, `workspaceSummary`, `workspacePaging`, `sanitizeProjectJiraTask` dan `deserialize`, `setProjectJiraTask`, `jiraTaskCheck` dengan klien palsu, `defectScope`, `defectFilters`, `defectCharts`, dan `defectPull`. Setiap properti diimplementasikan dengan satu tes properti, minimal 100 iterasi (`fc.assert(..., { numRuns: 100 })` atau lebih).
- **Tes contoh** untuk konstanta dan kasus khusus: `INITIAL_EXPORT_TABS`, `clearExportCache` per tab, plugin `enabled: false`, `WORKSPACE_PAGE_SIZES` dan bawaan 5, `PAGE_SIZES` Defect tetap, `createProject` dengan key valid dan tidak valid, `createProjectFromImport` meneruskan Jira_Task, `filterEnabled`, `runDefectFabItem`, `canPickFabItem`, langkah tur dan kunci penanda.
- **Tes sumber** (pola proyek, karena jest hanya menjalankan `**/src/**/__tests__/**/*.test.ts`) untuk layar dan komponen: posisi `np.jiraTask` setelah `np.epic`, pemeriksaan sebelum `createProject`, baris Jira Task di Detail Project tanpa `Alert.alert`, `TablePager` di bawah tabel, `RefreshControl` di `Content`, `hist.actions` hanya Add Filter, `DefectFab` dan `ActionFab`, string JSX `WorkspaceFab` tetap, picker di atas field Jira Task Link.
- **Tes parity i18n** untuk semua kunci baru dan pemeriksaan bahwa kunci yang dihapus tidak ada di id maupun en.
- **Smoke** di task verifikasi akhir: `tsc --noEmit`, jest penuh, `STATE_VERSION` 2, Berkas_Terkunci utuh, `package.json` tanpa dependensi baru, tanpa berkas sementara, tanpa identifier rusak.

### Tag tes properti

Setiap tes properti diberi komentar dengan format:

```ts
// Feature: phase12-enhancement, Property 14: Prioritas cakupan
```

### Berkas tes

| Berkas | Isi |
| --- | --- |
| `utils/__tests__/scExportState.test.ts` (diperluas) | Property 1, 2, 3; contoh `INITIAL_EXPORT_TABS` |
| `utils/__tests__/scPdfHtml.test.ts` (diubah) | Property 4 (menggantikan Property 14 Phase 12), Property 5 (menggantikan Property 12 Phase 12); `LABELS` tanpa `coverTitle` |
| `services/__tests__/scPdfExport.test.ts` (diubah) | `LABELS` tanpa `coverTitle`; contoh `scExportDir(port, tab)`, `clearExportCache(port, tab)` hanya menghapus folder tab, PDF dipindah ke folder tab |
| `screens/__tests__/scExport.test.ts` (diubah) | Tes sumber `tabs[mode]`, `exportButtonEnabled`, `resetTabOnSourceChange` di pilih project dan ubah link, `clearExportCache(expoPdfPort, ...)`, deklarasi `function` tetap |
| `src/__tests__/securityHardening.test.ts` (diubah) | Entri plugin array dengan `{ enabled: false }`, plugin mengembalikan config yang sama, tes `addSecureFlag` tetap |
| `store/__tests__/workspaceSummary.order.test.ts` (baru) | Property 6 |
| `utils/__tests__/workspacePaging.test.ts` (baru) | Property 7, 8; contoh daftar ukuran dan bawaan 5, `PAGE_SIZES` Defect tetap |
| `screens/__tests__/workspaceTable.test.ts` (diubah) | Tes sumber `pageSlice`, `clampPage`, `TablePager`, reset halaman, teks `ws.showing` baru, ruang bawah |
| `components/__tests__/tablePager.test.ts` (baru) | Tes sumber `visiblePages`, `hasPrevPage`, `hasNextPage`, `SelectField`, `useTheme`, parity `ws.pager.*` |
| `services/__tests__/workspaceStorage.jiraTask.test.ts` (baru) | Property 9, 10; contoh state dengan field rusak tetap dimuat |
| `store/__tests__/projectJiraTask.test.ts` (baru) | Property 11; contoh `createProject` dan `createProjectFromImport` |
| `utils/__tests__/jiraTaskCheck.test.ts` (baru) | Property 12; contoh setiap kunci galat |
| `screens/__tests__/projectJiraTask.test.ts` (baru) | Tes sumber NewProject, Import, Detail Project, dialog, `DefectTicketModal` memakai `checkJiraTask`, parity kunci |
| `utils/__tests__/defectScope.test.ts` (baru) | Property 13, 14, 15; contoh keys kosong menghasilkan null |
| `utils/__tests__/defectFilters.test.ts`, `defectFilterScope.test.ts`, `defectFilterPanel.test.ts` (diubah) | Property 16; arbitrary filter dengan `projectId` dan `taskKey`; impor `buildDefectScopeJql` |
| `utils/__tests__/defectCharts.test.ts` (diperluas) | Property 17 |
| `utils/__tests__/defectTracker.test.ts` (diubah) | `filterEnabled({ patSaved })`; `defectGroupPageStatus` dengan `hasScope` |
| `utils/__tests__/defectPull.test.ts` (baru) | Property 18; contoh `shouldStartPull` dan `isPullDone` |
| `utils/__tests__/defectGroupScope.test.ts` | Dihapus bersama `utils/defectGroupScope.ts` |
| `components/defect/__tests__/defectFilterSheet.test.ts` (diubah) | Urutan Project, key Jira Task, lalu From/To, Priority, Status, Demand, Assignee; asersi 45.1 lama diganti |
| `screens/__tests__/defectTrackerScreen.test.ts` (diubah) | Urutan `hist.actions` lalu `{data}`, `DefectFab`, `RefreshControl`, string JQL baru, `scopeKeysFor`, keadaan kosong baru, tanpa tombol Refresh |
| `utils/__tests__/actionFab.test.ts` (baru) | Contoh `canPickFabItem`, `toggleFabMenu`; tes sumber `ActionFab` (menu inline, penutup, back, z-index, tur mini dari props) |
| `utils/__tests__/workspaceFab.test.ts` (diubah) | Asersi komponen dipindah ke `ActionFab.tsx`; `WorkspaceFab` memanggil `runWorkspaceFabItem(key, { onTrasher, onSqa, onExport })`; ikon tetap; string JSX WorkspaceScreen tetap |
| `utils/__tests__/defectFab.test.ts` (baru) | Item Manual dan Generate berurutan, target, `runDefectFabItem` dengan `canAct` benar dan salah, parity `defect.fab.*` |
| `components/defect/__tests__/jiraTaskPicker.test.ts` (baru) | Tes sumber picker di atas field Jira Task Link di `DefectDraftPage` dan `DefectGenerateStep`, disembunyikan tanpa opsi, nonaktif saat terverifikasi |
| `components/defect/__tests__/assigneePicker.test.ts` (diubah) | Asersi `defect.page.create` diganti kunci `defect.fab.manual` bila kunci lama dihapus |
| `constants/__tests__/coachSteps.test.ts`, `components/coach/__tests__/coachTargets.test.ts`, `utils/__tests__/coachActions.test.ts`, `utils/__tests__/coachWhatsNew.test.ts` (diubah) | Tur_History baru, Tur_FAB_Defect 3 langkah, `newProject` 4 langkah, target terpasang, `coachKey('history')` baru dan menu lain tetap `.v1`, `screenCoachKey('newProject')` `.v2`, kunci unik |

### Yang tidak diuji otomatis

- Tampilan visual Pager, FAB_Defect, grafik "Dibuat oleh", indikator tarik, dan PDF_Lokal. Diuji user di perangkat setelah build `build-apk.ps1 -Clean`.
- Screenshot di perangkat setelah FLAG_SECURE dimatikan.
- Perilaku Jira sungguhan untuk JQL `parent in (...)` dengan banyak key.
- README (ditinjau manual).
