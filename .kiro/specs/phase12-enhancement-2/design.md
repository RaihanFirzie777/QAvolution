# Design Document: Phase 12 Enhancement 2

## Overview

Phase 12 Enhancement 2 menambah State_UI_Sesi untuk Defect Tracker dan Workspace, saran key Jira Task di sheet filter Defect, kartu Defect Rate yang menggantikan grafik "Dibuat oleh", serta tata letak baru tabel tiket (pencarian di samping tombol Filter, Teks_Rentang di bawah judul, footer memakai TablePager). Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

Ringkasan perubahan:

- `utils/sessionUiState.ts` (baru, murni): `SessionUiState`, `INITIAL_SESSION_UI`, `patchSessionUi`, `sanitizeForProduct`.
- `navigation/SessionUiState.tsx` (baru): `SessionUiProvider` dan `useSessionUiState`.
- `navigation/MainTabNavigator.tsx` (diubah): `SessionUiProvider` membungkus `MainTabContent` di dalam `CoachmarkProvider`.
- `screens/DefectTrackerScreen.tsx` (diubah): `applied` dan `searchTerm` dari Hook_State_Sesi; Baris_Aksi_Defect berisi Field_Cari_Tiket dan tombol Filter; pencarian Jumlah_Defect_Terbuka; prop `rate` ke `DefectCharts`; prop `pickIssues` ke sheet.
- `screens/WorkspaceScreen.tsx` (diubah): `filter`, `page`, `pageSize` dari Hook_State_Sesi.
- `utils/taskKeySuggest.ts` (baru, murni), `components/defect/TaskKeySuggestions.tsx` (baru), `components/defect/DefectFilterSheet.tsx` (diubah), `services/jiraClient.ts` (diubah, `pickIssues`).
- `utils/defectRate.ts` (baru, murni), `components/defect/DefectCharts.tsx` (diubah), `utils/defectCharts.ts` (diubah, `countByReporter` dihapus).
- `components/defect/DefectSearchField.tsx` (baru), `components/defect/DefectIssueTable.tsx` (diubah), `components/TablePager.tsx` (diubah, kunci `pager.*`).
- `i18n/locales/common.ts`, `workspace.ts`, `defect.ts`, `defectTableActions.ts`, `defectFilterPanel.ts` (diubah), dan `i18n/locales/coachmark.ts` (diubah lewat `str_replace`).

Tanpa backend dan paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Tidak ada `Alert.alert`.

### Keputusan desain utama

| Keputusan | Alternatif yang ditimbang | Alasan |
| --- | --- | --- |
| State_UI_Sesi di Context React yang dipasang di `MainTabNavigator` | AsyncStorage; state global modul; state di `MainTabContent` lalu diteruskan lewat props | Keputusan user 1=b: hanya memori dan hilang saat logout. `MainTabNavigator` dibongkar `RootNavigator` saat logout, jadi state ikut hilang tanpa kode pembersihan. Variabel modul akan bertahan antar login dan bocor antar Personal Number. Props menambah kabel ke banyak layar. |
| Provider dipasang di antara `CoachmarkProvider` dan `MainTabContent` | Di dalam `MainTabContent` di sekitar `renderTab()` | Provider membutuhkan `useStore` (di bawah `StoreProvider`). Membungkus `MainTabContent` dari luar membuat state tidak terpengaruh render ulang tab (`FadeIn key={`tab-${tab}`}`) dan tidak menambah nesting di JSX `MainTabContent`. |
| Satu objek `SessionUiState` dengan `patchSessionUi` | Lima `useState` terpisah di provider | Sanitasi_Produk membaca dan menulis beberapa field sekaligus secara atomik. `patchSessionUi` mengembalikan objek sama bila nilai identik, jadi setter dengan nilai sama tidak memicu render. |
| Sanitasi_Produk dijalankan di efek provider | Di efek tiap layar | Satu tempat, berlaku walau layar sedang tidak dipasang (mis. produk diganti dari Dashboard). Efek dilewati selama store memuat agar daftar project kosong sementara tidak mengosongkan filter. |
| `productId` disimpan di State_UI_Sesi | Membandingkan dengan nilai sebelumnya lewat `useRef` di provider | Sanitasi_Produk tetap murni dan idempoten sehingga dapat diuji properti tanpa React. |
| Halaman dan ukuran Tabel_Tiket Defect tidak masuk State_UI_Sesi | Ikut disimpan | Keputusan user hanya menyebut filter dan pencarian Defect. Tabel_Tiket tetap memegang `page` dan `pageSize` sendiri. |
| Saran_Lokal dihitung setiap render dari teks yang disarankan | Disimpan di state | Saran_Lokal murah (daftar project kecil) dan selalu sesuai `projectOptions` terbaru. |
| `pickIssues` lewat `getJson` | Jalur fetch baru dengan `AbortController` | Mengikuti jalur baca Klien_Jira yang ada: PAT dari `loadUsablePat`, host tetap `JIRA_BASE_URL`, pemetaan HTTP lewat `httpFailure`, dan jaringan gagal menjadi `network`. Klien_Jira tidak punya timeout sendiri; respons lambat diabaikan lewat token permintaan di sheet. |
| Prop `pickIssues` di sheet (fungsi), bukan seluruh Klien_Jira | Prop `client` | Sheet hanya butuh satu fungsi, lebih mudah dipalsukan, dan tidak memberi sheet akses ke fungsi tulis Jira. |
| Pencarian Jumlah_Defect_Terbuka di efek grafik dengan token yang sama | Efek terpisah | Respons usang grafik dan Defect_Rate dibatalkan bersamaan saat cakupan, filter, atau refresh berubah. |
| Pencarian Jumlah_Defect_Terbuka selalu dikirim saat grafik dimuat | Dilewati saat `unlinked` atau `noScenario` | Menambahkan Jumlah_Scenario ke dependensi efek grafik akan memuat ulang grafik setiap TC berubah. Biaya satu request per refresh diterima (Risiko). |
| `defect.table.footer.showing` dipertahankan untuk Teks_Rentang | Kunci baru `defect.table.showingData` | Teks sama, tidak perlu kunci ganda. Nama kunci tidak terlihat user. |
| Kunci pager umum `pager.*` di `common.ts` | Kunci `defect.table.pager.*` terpisah | Pager dipakai dua layar. `common.ts` sudah memuat prefiks lintas layar (`common.`, `filter.`). |
| Field_Cari_Tiket nonaktif selama tombol Filter nonaktif (`!addFilterEnabled`) | Selalu aktif | Tanpa PAT, Tabel_Tiket tidak tampil, jadi pencarian tidak berguna. Perilaku sama dengan tombol Filter di baris yang sama. |

### Riset dan temuan

Temuan dari kode di repo:

- `RootNavigator` merender `MainTabNavigator` hanya saat ada session, jadi logout membongkar seluruh pohon termasuk provider. `MainTabNavigator` membungkus `OverlayStackProvider > StoreProvider > CoachmarkProvider > MainTabContent`. Tab dirender di `<FadeIn key={`tab-${tab}`}>`, sehingga layar tab di-unmount setiap pindah tab dan `useState` lokal hilang.
- `useStore()` menyediakan `state`, `loading`, dan `saveError`. `state.activeProductId` bertipe `string | null`.
- `DefectTrackerScreen` memegang `applied` (`useState<DefectFilters>(defaultFilters)`) dan `searchTerm` (`useState('')`). Grafik memuat `client.searchIssues(chartSearchInput(jql))` dengan `tokens = createRequestToken()`, dan `loadedKey` dipakai indikator tarik untuk refresh.
- `WorkspaceScreen` memegang `filter`, `page`, `pageSize` di `useState`; `update` memanggil `setFilter((f) => applyWorkspacePatch(f, patch))` lalu `setPage(1)`; `reset` memanggil `setFilter(EMPTY_WORKSPACE_FILTER)` lalu `setPage(1)`; `TablePager` menerima `onPage={setPage}`.
- `utils/defectScope.ts` menyediakan `projectTaskKey`, `projectTaskOptions`, `scopeKeysFor` (`ScopeResolution { keys, source }`, sumber `default` = project `Approved` dengan Jira_Task_Valid). `scenarioTestCasesForProject(state, id)` di `store/scenario.ts` mengembalikan TC project.
- `services/jiraClient.ts`: semua request baca lewat `getJson(loadPat, fetchFn, path)` yang berhenti sebelum fetch bila PAT kosong (`patMissing`), memakai `JIRA_BASE_URL + path`, memetakan HTTP lewat `httpFailure`, dan memetakan lemparan fetch ke `network`. `ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/`. `searchUsers` adalah contoh fungsi baca dengan query kosong yang mengembalikan `[]` tanpa request. Tidak ada timeout di Klien_Jira.
- Klien palsu `JiraClient` lengkap ada di `store/__tests__/scenarioJira.test.ts`, jadi menambah method ke interface `JiraClient` wajib menambah method di klien palsu itu agar `tsc` bersih.
- `DefectIssueTable` memuat pencarian (`searchable`, `SEARCH_DEBOUNCE_MS = 600`, `submitSearch`, `clearSearch`) dan footer sendiri (`defect.table.footer.showing`, SelectField `defect.table.rowsPerPage`, tombol `defect.table.footer.prev/next`, nomor `defect.table.page`). `DefectResultPage` memakai Tabel_Tiket tanpa pencarian.
- Kunci `defect.table.prev`, `defect.table.next`, `defect.table.page`, `defect.table.showing`, dan `defect.table.rowsPerPage` juga dipakai `DraftTicketTable.tsx`; `defect.table.rowsPerPage` juga dipakai `TicketRowMenu.tsx`. Kunci `ws.pager.*` hanya dipakai `TablePager.tsx` dan `components/__tests__/tablePager.test.ts`.
- `DefectCharts` menampilkan Status, Priority, "Dibuat oleh" (`countByReporter`, `defect.chart.reporter`), lalu tiket per hari. `countByReporter` diuji di `utils/__tests__/defectCharts.test.ts` (Property 17 Phase 12 Enhancement), `components/defect/__tests__/defectComponents.test.ts`, dan `i18n/__tests__/defectKeys.test.ts`.
- `coach.history.3.body` saat ini "Lihat sebaran status, priority, dan tren pembuatan tiket." / "See the spread of status and priority, and the ticket creation trend." dan tidak menyebut "Dibuat oleh", jadi kriteria 71.3 tidak mengubahnya.
- `combineExtraJql(listJql, filterJql)` mempertahankan `ORDER BY` di akhir. `DEFECT_LIST_JQL` kosong.
- `useI18n()` menyediakan `lang` (`'id' | 'en'`). `Txt` punya varian `h2` untuk angka besar.

Endpoint Jira issue picker (`GET /rest/api/2/issue/picker`) adalah API Jira Server/Data Center yang dipakai kotak pencarian issue Jira. Parameter `query`, `currentJQL`, `showSubTasks`, dan `showSubTaskParent`; respons `{ sections: [{ issues: [{ key, summary, summaryText }] }] }`, dengan `summary` dapat memuat tag HTML penanda kecocokan dan `summaryText` berisi teks biasa. Endpoint ini belum diuji di Jira BRI (Risiko), sehingga sheet selalu punya cadangan Saran_Lokal.

## Architecture

```mermaid
graph TD
  subgraph Murni
    SUS[utils/sessionUiState.ts]
    TKS[utils/taskKeySuggest.ts]
    DR[utils/defectRate.ts]
    DS[utils/defectScope.ts]
    PG[utils/pagination.ts]
  end
  subgraph Navigasi
    MTN[navigation/MainTabNavigator.tsx]
    SUP[navigation/SessionUiState.tsx]
  end
  subgraph Komponen
    DSF[components/defect/DefectSearchField.tsx]
    DIT[components/defect/DefectIssueTable.tsx]
    TP[components/TablePager.tsx]
    DFS[components/defect/DefectFilterSheet.tsx]
    TKL[components/defect/TaskKeySuggestions.tsx]
    DC[components/defect/DefectCharts.tsx]
  end
  subgraph Layanan
    JC[services/jiraClient.ts pickIssues]
  end
  subgraph Layar
    DT[screens/DefectTrackerScreen.tsx]
    WS[screens/WorkspaceScreen.tsx]
  end
  MTN --> SUP
  SUP --> SUS
  SUS --> DS
  DT --> SUP
  WS --> SUP
  DT --> DSF
  DT --> DIT
  DIT --> TP
  WS --> TP
  TP --> PG
  DT --> DFS
  DFS --> TKL
  DFS --> TKS
  TKS --> DS
  DT --> JC
  DT --> DR
  DR --> DS
  DT --> DC
  DC --> DR
```

### Pohon provider

```mermaid
graph TD
  A[OverlayStackProvider] --> B[StoreProvider]
  B --> C[CoachmarkProvider]
  C --> D[SessionUiProvider]
  D --> E[MainTabContent]
  E --> F["FadeIn key=tab-*"]
  F --> G[DefectTrackerScreen / WorkspaceScreen]
```

### Alur saran key Jira Task

```mermaid
sequenceDiagram
  participant U as User
  participant S as DefectFilterSheet
  participant L as taskKeySuggest
  participant J as pickIssues
  U->>S: ketik teks key
  S->>S: update draft.taskKey, batalkan timer, token++
  alt shouldSuggest(teks) salah
    S->>S: sembunyikan Daftar_Saran
  else shouldSuggest benar
    S->>L: localSuggestions(projectOptions, teks)
    L-->>S: Saran_Lokal (tampil segera)
    opt needsRemote (lokal < 3) dan pickIssues ada
      S->>S: setTimeout 400 ms
      S->>J: pickIssues({ query })
      J-->>S: ClientResult
      alt token masih terbaru dan ok
        S->>L: mergeSuggestions(lokal, remote)
      else gagal atau usang
        S->>S: abaikan, Saran_Lokal saja
      end
    end
  end
  U->>S: ketuk Saran_Key
  S->>S: taskKey = key, galat dihapus, Daftar_Saran disembunyikan
```

### Alur Defect Rate

```mermaid
sequenceDiagram
  participant D as DefectTrackerScreen
  participant J as Klien_Jira
  participant R as defectRate
  participant C as DefectCharts
  D->>R: scopeScenarioCount({ projects, productId, scope, projectId, tcCountOf })
  D->>J: searchIssues(chartSearchInput(jql)) [token mine]
  D->>J: searchIssues({ jql: combineExtraJql(jql, OPEN_DEFECT_JQL), startAt 0, maxResults 1 }) [token mine]
  J-->>D: grafik (total, issues)
  J-->>D: total terbuka atau galat
  D->>R: defectRateView(scenario, openCount)
  D->>C: issues, total, loading, rate
```

### Tata letak Defect Tracker

```mermaid
graph TD
  N[Notice PAT bila noPat]
  subgraph A["CoachTarget hist.actions: View ACTIONS_ROW"]
    A1[DefectSearchField flex 1]
    A2[FilterButton]
  end
  B[ringkasan filter]
  subgraph C["CoachTarget hist.charts: DefectCharts"]
    C1[Status]
    C2[Priority]
    C3[Defect Rate]
    C4[Tiket per hari]
  end
  subgraph T["CoachTarget hist.table: DefectIssueTable"]
    T1[Judul Jira Defect Tickets]
    T2[Teks_Rentang]
    T3[Tabel]
    T4[TablePager]
  end
  N --> A --> B --> C --> T
```

## Components and Interfaces

### State UI sesi (Requirement 66)

#### utils/sessionUiState.ts (baru, murni)

```ts
import { EMPTY_WORKSPACE_FILTER, type WorkspaceFilter } from '../store/workspaceSummary';
import type { Project } from '../types/scenario';
import { defaultFilters, type DefectFilters } from './defectFilters';
import { projectTaskKey } from './defectScope';
import { DEFAULT_WORKSPACE_PAGE_SIZE, type WorkspacePageSize } from './workspacePaging';

export type SessionUiState = {
  /** Produk_Aktif saat Sanitasi_Produk terakhir; null sebelum sanitasi pertama. */
  productId: string | null;
  defectFilters: DefectFilters;
  defectSearch: string;
  workspaceFilter: WorkspaceFilter;
  workspacePage: number;
  workspacePageSize: WorkspacePageSize;
};

export const INITIAL_SESSION_UI: SessionUiState = {
  productId: null,
  defectFilters: defaultFilters(),
  defectSearch: '',
  workspaceFilter: EMPTY_WORKSPACE_FILTER,
  workspacePage: 1,
  workspacePageSize: DEFAULT_WORKSPACE_PAGE_SIZE,
};

/** Objek sama bila Object.is(state[key], value); selain itu salinan dengan satu field diganti. */
export function patchSessionUi<K extends keyof SessionUiState>(
  state: SessionUiState,
  key: K,
  value: SessionUiState[K],
): SessionUiState;

/**
 * - defectFilters.projectId diisi tetapi project tidak ada di productId atau tanpa Jira_Task_Valid: projectId null.
 * - productId berbeda dari state.productId: workspacePage 1 dan productId diganti.
 * - Field lain tidak disentuh. Tidak ada perubahan: objek masukan dikembalikan. Idempoten.
 */
export function sanitizeForProduct(
  state: SessionUiState,
  projects: readonly Project[],
  productId: string | null,
): SessionUiState;
```

- `INITIAL_SESSION_UI` aman dipakai ulang karena semua pembaruan membuat objek baru (tidak ada mutasi).
- Project dianggap ada bila `projects.some((p) => p.id === projectId && p.productId === productId && projectTaskKey(p) !== null)`. `productId` null berarti tidak ada project yang cocok.
- Bila `defectFilters` berubah, objek `defectFilters` baru dibuat dengan spread (`{ ...state.defectFilters, projectId: null }`).

#### navigation/SessionUiState.tsx (baru)

```ts
export type SessionUiValue = {
  defectFilters: DefectFilters;
  setDefectFilters: (next: DefectFilters) => void;
  defectSearch: string;
  setDefectSearch: (next: string) => void;
  workspaceFilter: WorkspaceFilter;
  setWorkspaceFilter: (next: WorkspaceFilter | ((f: WorkspaceFilter) => WorkspaceFilter)) => void;
  workspacePage: number;
  setWorkspacePage: (next: number) => void;
  workspacePageSize: WorkspacePageSize;
  setWorkspacePageSize: (next: WorkspacePageSize) => void;
};

export function SessionUiProvider({ children }: { children: React.ReactNode }): JSX.Element;
/** Melempar Error('useSessionUiState harus dipakai di dalam SessionUiProvider') di luar provider. */
export function useSessionUiState(): SessionUiValue;
```

Isi provider:

```tsx
const SessionUiContext = createContext<SessionUiValue | null>(null);

export function SessionUiProvider({ children }: { children: React.ReactNode }) {
  const { state, loading } = useStore();
  const [ui, setUi] = useState<SessionUiState>(INITIAL_SESSION_UI);
  // Sanitasi_Produk (Requirement 66.12): dilewati selama store memuat.
  useEffect(() => {
    if (loading) return;
    setUi((s) => sanitizeForProduct(s, state.projects, state.activeProductId));
  }, [loading, state.projects, state.activeProductId]);
  const setters = useMemo(
    () => ({
      setDefectFilters: (next: DefectFilters) => setUi((s) => patchSessionUi(s, 'defectFilters', next)),
      setDefectSearch: (next: string) => setUi((s) => patchSessionUi(s, 'defectSearch', next)),
      setWorkspaceFilter: (next: WorkspaceFilter | ((f: WorkspaceFilter) => WorkspaceFilter)) =>
        setUi((s) => patchSessionUi(s, 'workspaceFilter', typeof next === 'function' ? next(s.workspaceFilter) : next)),
      setWorkspacePage: (next: number) => setUi((s) => patchSessionUi(s, 'workspacePage', next)),
      setWorkspacePageSize: (next: WorkspacePageSize) => setUi((s) => patchSessionUi(s, 'workspacePageSize', next)),
    }),
    [],
  );
  const value = useMemo<SessionUiValue>(
    () => ({
      defectFilters: ui.defectFilters,
      defectSearch: ui.defectSearch,
      workspaceFilter: ui.workspaceFilter,
      workspacePage: ui.workspacePage,
      workspacePageSize: ui.workspacePageSize,
      ...setters,
    }),
    [ui, setters],
  );
  return <SessionUiContext.Provider value={value}>{children}</SessionUiContext.Provider>;
}
```

- Tanpa `AsyncStorage`, `SecureStore`, atau impor store persisten. Komentar kepala menjelaskan masa hidup state (hilang saat logout atau aplikasi dimatikan).

#### navigation/MainTabNavigator.tsx (diubah)

```tsx
<OverlayStackProvider>
  <StoreProvider storage={workspaceStorage}>
    <CoachmarkProvider>
      <SessionUiProvider>
        <MainTabContent session={session} onLogout={onLogout} />
      </SessionUiProvider>
    </CoachmarkProvider>
  </StoreProvider>
</OverlayStackProvider>
```

#### screens/DefectTrackerScreen.tsx (diubah, bagian state)

```ts
const {
  defectFilters: applied,
  setDefectFilters: setApplied,
  defectSearch: searchTerm,
  setDefectSearch: setSearchTerm,
} = useSessionUiState();
```

- Menggantikan `useState<DefectFilters>(defaultFilters)` dan `useState('')`. Impor `defaultFilters` dihapus bila tidak dipakai lagi.
- Komentar "Layar dipasang ulang tiap tab dibuka, jadi selalu mulai dari bawaan" diganti penjelasan State_UI_Sesi.

#### screens/WorkspaceScreen.tsx (diubah, bagian state)

```ts
const {
  workspaceFilter: filter,
  setWorkspaceFilter: setFilter,
  workspacePage: page,
  setWorkspacePage: setPage,
  workspacePageSize: pageSize,
  setWorkspacePageSize: setPageSize,
} = useSessionUiState();
```

- Menggantikan `useState<WorkspaceFilter>(EMPTY_WORKSPACE_FILTER)`, `useState<number>(1)`, dan `useState<WorkspacePageSize>(DEFAULT_WORKSPACE_PAGE_SIZE)`. `update`, `reset`, `onPageSize`, `clampPage`, dan `TablePager` tidak berubah. Dipanggil sebelum return bersyarat.
- Impor `DEFAULT_WORKSPACE_PAGE_SIZE` dan tipe `WorkspacePageSize` dihapus bila tidak dipakai lagi. `EMPTY_WORKSPACE_FILTER` tetap dipakai `reset`.
- Komentar kepala "State pencarian tidak dipersistenkan" diganti "Filter, pencarian, halaman, dan ukuran halaman disimpan di State_UI_Sesi (memori, selama sesi)".

### Saran key Jira Task (Requirement 67)

#### utils/taskKeySuggest.ts (baru, murni)

```ts
import type { ProjectTaskOption } from './defectScope';

export type TaskKeySuggestion = { key: string; title: string };
/** Batas_Saran. */
export const SUGGEST_LIMIT = 3;
/** Jeda_Saran sebelum pickIssues. */
export const SUGGEST_DELAY_MS = 400;
/** Pola_Saran. */
export const SUGGEST_PATTERN = /^[A-Za-z][A-Za-z0-9_]*-\d{3,}$/;

/** Benar tepat bila input string dan input.trim() cocok SUGGEST_PATTERN. */
export function shouldSuggest(input: unknown): boolean;

/**
 * Prefiks = input.trim().toUpperCase(); prefiks kosong: []. Option dengan taskKey.toUpperCase() berawalan prefiks,
 * urutan options, satu per taskKey, title = taskTitle.trim() atau projectTitle bila kosong.
 */
export function localSuggestions(options: readonly ProjectTaskOption[], input: string): TaskKeySuggestion[];

/** Lokal lalu remote, unik per key.toUpperCase(), paling banyak limit (limit <= 0: []). */
export function mergeSuggestions(
  local: readonly TaskKeySuggestion[],
  remote: readonly TaskKeySuggestion[],
  limit?: number,
): TaskKeySuggestion[];

/** shouldSuggest(input) && unik(local) < SUGGEST_LIMIT. */
export function needsRemote(input: string, local: readonly TaskKeySuggestion[]): boolean;
```

#### services/jiraClient.ts (diubah)

```ts
export type JiraPickInput = { query: string; currentJql?: string };
export type JiraPickedIssue = { key: string; title: string };
/** currentJQL bawaan issue picker: hanya Task. */
export const JIRA_PICKER_TASK_JQL = 'issuetype = Task';

/** Membuang tag HTML (<...>), merapikan spasi, dan trim. */
export function stripHtmlTags(text: string): string;
/**
 * sections[].issues[] menjadi { key, title }. Key harus cocok ISSUE_KEY_PATTERN, ganda dibuang (kemunculan pertama),
 * title = summaryText (string) atau stripHtmlTags(summary) atau ''. Bukan objek dengan larik sections: null.
 */
export function parsePickerIssues(body: unknown): JiraPickedIssue[] | null;

interface JiraClient {
  // ...
  /** Issue picker Jira (GET /rest/api/2/issue/picker). Query kosong: [] tanpa request. */
  pickIssues(input: JiraPickInput): Promise<ClientResult<JiraPickedIssue[]>>;
}
```

Implementasi di `createJiraClient`:

```ts
async pickIssues({ query, currentJql }) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (q === '') return { ok: true, value: [] };
  const jql = typeof currentJql === 'string' && currentJql.trim() !== '' ? currentJql.trim() : JIRA_PICKER_TASK_JQL;
  const r = await getJson(
    loadPat,
    fetchFn,
    `/rest/api/2/issue/picker?query=${encodeURIComponent(q)}&currentJQL=${encodeURIComponent(jql)}` +
      '&showSubTasks=false&showSubTaskParent=false',
  );
  if (!r.ok) return r;
  const issues = parsePickerIssues(r.value);
  return issues === null ? badResponse() : { ok: true, value: issues };
},
```

- `encodeURIComponent('issuetype = Task')` menghasilkan `issuetype%20%3D%20Task`.
- PAT, host, dan pemetaan galat mengikuti `getJson` (Requirement 67.7, 67.10, 72.5). Pesan galat adalah konstanta `JIRA_CLIENT_MESSAGES`, tanpa PAT.
- Klien palsu di `store/__tests__/scenarioJira.test.ts` ditambah `async pickIssues() { return { ok: true, value: [] }; }`.

#### components/defect/TaskKeySuggestions.tsx (baru)

```ts
export type TaskKeySuggestionsProps = {
  items: readonly TaskKeySuggestion[];
  onPick: (key: string) => void;
};
export default function TaskKeySuggestions(props: TaskKeySuggestionsProps): JSX.Element | null;
```

- Mengembalikan null bila `items` kosong. Menampilkan `items.slice(0, SUGGEST_LIMIT)`.
- Wadah `View` bergaris tepi `c.line`, latar `c.surface`, `borderRadius: radius.md`, dengan label `Txt variant="small"` `t('defect.filter.taskKey.suggest')` di atas baris.
- Tiap baris: `Pressable` `minHeight: 44`, `accessibilityRole="button"`, `accessibilityLabel={t('defect.filter.taskKey.suggest.a11y', { key: item.key, title: item.title })}`, `onPress={() => onPick(item.key)}`, ditekan berlatar `c.surface2`; isi `Txt variant="mono"` key dan `Txt variant="sub" numberOfLines={1}` judul (judul kosong: tidak dirender). Pemisah antar baris `borderTopWidth: 1`, `c.line`.
- Warna hanya dari `useTheme`, gaya lewat `makeStyles`, tanpa state.

#### components/defect/DefectFilterSheet.tsx (diubah)

Prop baru:

```ts
/** Issue picker Jira (Klien_Jira.pickIssues). Tidak diisi: hanya Saran_Lokal. */
pickIssues?: (input: JiraPickInput) => Promise<ClientResult<JiraPickedIssue[]>>;
```

State dan handler baru di `SheetContent`:

```ts
// Teks yang sedang disarankan (sudah di-trim); null = Daftar_Saran tersembunyi.
const [suggestFor, setSuggestFor] = useState<string | null>(null);
const [remote, setRemote] = useState<{ input: string; items: TaskKeySuggestion[] }>({ input: '', items: [] });
const suggestToken = useRef(0);
const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
const cancelSuggest = () => {
  if (suggestTimer.current !== null) {
    clearTimeout(suggestTimer.current);
    suggestTimer.current = null;
  }
  suggestToken.current += 1;
};
useEffect(() => cancelSuggest, []); // sheet ditutup: isi dilepas FilterSheetFrame

const scheduleSuggest = (text: string) => {
  cancelSuggest();
  const mine = suggestToken.current;
  if (!shouldSuggest(text)) {
    setSuggestFor(null);
    return;
  }
  const query = text.trim();
  setSuggestFor(query);
  if (pickIssues === undefined || !needsRemote(query, localSuggestions(projectOptions, query))) return;
  suggestTimer.current = setTimeout(() => {
    suggestTimer.current = null;
    Promise.resolve()
      .then(() => pickIssues({ query }))
      .then(
        (r) => {
          if (mine !== suggestToken.current) return; // respons usang
          setRemote({ input: query, items: r.ok ? r.value : [] });
        },
        () => {
          if (mine === suggestToken.current) setRemote({ input: query, items: [] });
        },
      );
  }, SUGGEST_DELAY_MS);
};

const suggestions =
  suggestFor === null
    ? []
    : mergeSuggestions(localSuggestions(projectOptions, suggestFor), remote.input === suggestFor ? remote.items : []);

const pickSuggestion = (key: string) => {
  cancelSuggest();
  setTaskKeyError(false);
  update({ taskKey: key });
  setSuggestFor(null);
};
```

- `onChangeText` Field_Key_Task menjadi `setTaskKeyError(false); update({ taskKey: taskKeyFromInput(text) }); scheduleSuggest(text);`.
- `<TaskKeySuggestions items={suggestions} onPick={pickSuggestion} />` dirender tepat di bawah `Input` key Jira Task, sebelum `ErrorText` galat key dan teks petunjuk.
- `applyAndClose`, `validateFilters`, dan galat `defect.filter.taskKey.invalid` tidak berubah (Requirement 67.20).
- Komentar kepala ditambah penjelasan saran key.

#### screens/DefectTrackerScreen.tsx (diubah, bagian sheet)

```ts
const pickIssues = useCallback((input: JiraPickInput) => client.pickIssues(input), [client]);
// ...
<DefectFilterSheet ... projectOptions={taskOptions} pickIssues={pickIssues} />
```

#### i18n/locales/defectFilterPanel.ts (diubah)

| Kunci | id | en |
| --- | --- | --- |
| `defect.filter.taskKey.suggest` | Saran Jira Task | Jira Task suggestions |
| `defect.filter.taskKey.suggest.a11y` | Pilih {key} {title} | Choose {key} {title} |

### Defect Rate (Requirement 68)

#### utils/defectRate.ts (baru, murni)

```ts
import type { Project } from '../types/scenario';
import { projectTaskKey, type ScopeResolution } from './defectScope';

/** Klausa JQL tiket yang belum selesai. */
export const OPEN_DEFECT_JQL = 'statusCategory != Done';
/** Tanda_Kosong. */
export const RATE_EMPTY = '–';

export type ScenarioScope =
  | { kind: 'ok'; count: number; projects: string[] }
  | { kind: 'unlinked' }
  | { kind: 'noScenario' };

export type OpenCount = { kind: 'loading' } | { kind: 'ok'; count: number } | { kind: 'error' };

export type DefectRateView =
  | { kind: 'loading' }
  | { kind: 'ok'; open: number; scenarios: number; value: number }
  | { kind: 'unlinked' }
  | { kind: 'noScenario' }
  | { kind: 'error' };

export const RATE_NOTE_KEY = {
  unlinked: 'defect.rate.unlinked',
  noScenario: 'defect.rate.noScenario',
  error: 'defect.rate.failed',
} as const;

export type ScopeScenarioInput = {
  projects: readonly Project[];
  productId: string | null;
  scope: ScopeResolution;
  /** Project terpilih di filter (DefectFilters.projectId). Hanya dibaca untuk scope.source 'project'. */
  projectId: string | null;
  /** Jumlah TC satu project (pemanggil: scenarioTestCasesForProject(state, id).length). */
  tcCountOf: (projectId: string) => number;
};

/** Project_Cakupan sesuai scope.source (lihat aturan di bawah). */
export function scopeProjects(input: Omit<ScopeScenarioInput, 'tcCountOf'>): Project[];
export function scopeScenarioCount(input: ScopeScenarioInput): ScenarioScope;
export function defectRate(open: number, scenarios: number): number | null;
export function formatRate(value: number, locale: 'id' | 'en'): string;
export function defectRateView(scenario: ScenarioScope, open: OpenCount): DefectRateView;
```

Aturan:

- `scopeProjects`: `productId` null mengembalikan `[]`. Kandidat = project dengan `productId` sama. Sumber `default`: kandidat `status === 'Approved'` dengan `projectTaskKey(p) !== null`. Sumber `key`: kandidat dengan `projectTaskKey(p) === scope.keys[0]` (key cakupan sudah huruf besar dari `parseJiraIssueKey`). Sumber `project`: kandidat dengan `p.id === projectId` dan `projectTaskKey(p) !== null` (paling banyak satu project; project tidak ditemukan atau tanpa key menghasilkan daftar kosong). Urutan mengikuti `projects`.
- `scopeScenarioCount`: `list = scopeProjects(input)`. `list` kosong: `unlinked` untuk `key` dan `project`, `noScenario` untuk `default`. `count = Σ max(0, trunc(tcCountOf(id)))` dengan nilai tidak hingga atau NaN dihitung 0. `count === 0`: `noScenario`. Selain itu `{ kind: 'ok', count, projects: list.map((p) => p.id) }`.
- `defectRate`: null bila `!Number.isInteger(scenarios) || scenarios <= 0 || !Number.isInteger(open) || open < 0`; selain itu `(open / scenarios) * 100`.
- `formatRate`: `Number.isFinite(value)` salah mengembalikan `RATE_EMPTY`; selain itu `value.toFixed(1)` dengan `.` diganti `,` untuk `id`, lalu `%`.
- `defectRateView`: `unlinked` dan `noScenario` diteruskan apa adanya; untuk `ok`, `open.kind` `loading` menjadi `loading`, `error` menjadi `error`, `ok` menjadi `{ kind: 'ok', open, scenarios: count, value }` dengan `value = defectRate(open.count, count)` (null menjadi `error`).

Contoh pemetaan sumber dengan Cakupan_Aktif:

| `scope.source` | Project_Cakupan | Kosong |
| --- | --- | --- |
| `default` | `Approved` + Jira_Task_Valid di Produk_Aktif | `noScenario` |
| `project` | project terpilih (punya Jira_Task_Valid) | `unlinked` |
| `key` | project Produk_Aktif dengan Jira_Task_Valid = key | `unlinked` |

#### screens/DefectTrackerScreen.tsx (diubah, bagian grafik)

```ts
const [openCount, setOpenCount] = useState<OpenCount>({ kind: 'loading' });
const scenarioScope = useMemo(
  () =>
    scopeScenarioCount({
      projects: state.projects,
      productId: state.activeProductId,
      scope,
      projectId: applied.projectId,
      tcCountOf: (id) => scenarioTestCasesForProject(state, id).length,
    }),
  [state, scope, applied.projectId],
);
const rate = defectRateView(scenarioScope, openCount);
```

Di efek grafik, sesudah `setChart((prev) => ({ ...prev, loading: true, error: null }));`:

```ts
setOpenCount({ kind: 'loading' });
client.searchIssues({ jql: combineExtraJql(jql, OPEN_DEFECT_JQL), startAt: 0, maxResults: 1 }).then(
  (r) => {
    if (!tokens.isCurrent(mine)) return; // respons usang
    setOpenCount(r.ok ? { kind: 'ok', count: r.value.total } : { kind: 'error' });
  },
  () => {
    if (tokens.isCurrent(mine)) setOpenCount({ kind: 'error' });
  },
);
```

- `loadedKey` dan indikator tarik untuk refresh tetap mengikuti respons grafik saja.
- `<DefectCharts issues={chart.issues} loading={chart.loading} total={chart.total} rate={rate} />`.

#### components/defect/DefectCharts.tsx (diubah)

- Prop baru `rate: DefectRateView`.
- `byReporter`, impor `countByReporter`, dan section `defect.chart.reporter` dihapus. Di posisinya (sesudah Priority, sebelum tiket per hari) ada section:

```tsx
<View style={s.section}>
  <Txt variant="label">{t('defect.rate.title')}</Txt>
  <RateCard rate={rate} />
</View>
```

- `RateCard`:

```tsx
function RateCard({ rate }: { rate: DefectRateView }) {
  const { t, lang } = useI18n();
  if (rate.kind === 'loading') return <Skeleton height={48} />;
  const big = rate.kind === 'ok' ? formatRate(rate.value, lang) : RATE_EMPTY;
  const note =
    rate.kind === 'ok'
      ? t('defect.rate.caption', { open: rate.open, n: rate.scenarios })
      : t(RATE_NOTE_KEY[rate.kind]);
  return (
    <View accessible accessibilityLabel={`${t('defect.rate.title')}: ${big}, ${note}`} style={{ gap: 2 }}>
      <Txt variant="h2" style={{ fontVariant: ['tabular-nums'] }}>{big}</Txt>
      <Txt variant="sub">{note}</Txt>
    </View>
  );
}
```

- Komentar kepala dan komentar `CountBars` yang menyebut "Dibuat oleh" diperbarui.

#### utils/defectCharts.ts (diubah)

`countByReporter` dihapus beserta komentarnya. `countBy`, `countByStatus`, `countByPriority`, dan `countPerDay` tetap.

#### i18n/locales/defect.ts (diubah)

| Kunci | id | en |
| --- | --- | --- |
| `defect.rate.title` | Defect Rate | Defect Rate |
| `defect.rate.caption` | {open} defect terbuka dari {n} scenario | {open} open defects out of {n} scenarios |
| `defect.rate.unlinked` | Key Jira Task tidak terhubung ke project di Workspace | The Jira Task key is not linked to a project in Workspace |
| `defect.rate.noScenario` | Project dalam cakupan belum punya scenario | Projects in scope have no scenarios yet |
| `defect.rate.failed` | Defect Rate gagal dimuat | Could not load the Defect Rate |

Kunci `defect.chart.reporter` dihapus dari id dan en.

### Tata letak tabel tiket (Requirement 69)

#### components/defect/DefectSearchField.tsx (baru)

```ts
export type DefectSearchFieldProps = {
  /** Teks pencarian yang berlaku (State_UI_Sesi). Teks input dimulai dari nilai ini. */
  value: string;
  /** Dipanggil dengan teks ternormalisasi bila berbeda dari value. */
  onSearch: (term: string) => void;
  disabled?: boolean;
};
/** Jeda berhenti mengetik sebelum pencarian dikirim (Requirement 47.2). */
export const SEARCH_DEBOUNCE_MS = 600;
export default function DefectSearchField(props: DefectSearchFieldProps): JSX.Element;
```

- Dipindah dari `DefectIssueTable` dengan perilaku sama: `const [input, setInput] = useState(value)`, `debounce` ref, `clearDebounce`, `submitSearch(text)` (`normalizeSearchTerm(text)`, panggil `onSearch` bila berbeda dari `value`), `onChangeSearch`, `clearSearch`, `useEffect(() => clearDebounce, [])`.
- Root `View style={s.box}` dengan `box: { flex: 1, justifyContent: 'center' }`. `Input` memakai `editable={!disabled}`, `placeholder` dan `accessibilityLabel` `t('defect.table.search.placeholder')`, `returnKeyType="search"`, `maxLength={SEARCH_MAX_LENGTH}`, `autoCapitalize="none"`, `autoCorrect={false}`, `style={{ paddingLeft: 40, paddingRight: 44 }}`. Ikon `search-outline` (posisi absolut kiri 12, `pointerEvents="none"`) dan tombol hapus `close-circle` 44 x 44 berlabel `t('defect.table.search.clear')` saat `input !== ''` dan tidak `disabled`.
- Gaya `searchIcon` dan `searchClear` dipindah dengan nilai sama.

#### screens/DefectTrackerScreen.tsx (diubah, Baris_Aksi_Defect)

```tsx
/** Baris aksi di atas grafik: pencarian tiket (flex 1) lalu Tombol Filter (Requirement 69.3). */
const ACTIONS_ROW = { flexDirection: 'row', alignItems: 'center', gap: 8 } as const;

<CoachTarget id="hist.actions">
  <View style={ACTIONS_ROW}>
    <DefectSearchField value={searchTerm} onSearch={setSearchTerm} disabled={!addFilterEnabled} />
    <FilterButton
      count={activeFilterCount(applied)}
      disabled={!addFilterEnabled}
      onPress={() => setFilterOpen(true)}
    />
  </View>
</CoachTarget>
```

- `DefectIssueTable` di Defect_Tracker kehilangan `searchable`, `searchTerm`, dan `onSearch`, dan menerima `searching={normalizeSearchTerm(searchTerm) !== ''}`.
- `tableLoad`, `buildSearchClause`, `searchUsers`, dan dependensi `[client, jql, searchTerm]` tidak berubah.

#### components/defect/DefectIssueTable.tsx (diubah)

- Props `searchable`, `searchTerm`, `onSearch` diganti `searching?: boolean`. Semua kode pencarian dan `SEARCH_DEBOUNCE_MS` pindah ke Field_Cari_Tiket.
- Urutan render:

```tsx
<Card>
  <View style={{ gap: 12 }}>
    <Txt variant="title">{title ?? t('defect.table.title')}</Txt>
    {showPager ? (
      <Txt variant="meta" accessibilityLiveRegion="polite">
        {t('defect.table.footer.showing', { from, to, total })}
      </Txt>
    ) : null}
    {body}
    {showPager ? (
      <TablePager page={page} total={total} pageSize={pageSize} sizes={PAGE_SIZES} onPage={setPage} onPageSize={onPageSize} />
    ) : null}
  </View>
</Card>
```

  dengan `const showPager = state.kind === 'ready' && shouldShowPager(total);` dan `onPageSize = useCallback((n: number) => { setPageSize(parsePageSize(n)); setPage(1); }, [])`.
- Teks kosong: `searching ? t('defect.table.search.empty') : (emptyText ?? t('defect.table.empty'))`.
- Dihapus: `Pressable`, `Ionicons`, `Input`, `SelectField`, `useTheme` (bila tidak dipakai), impor `ELLIPSIS`, `hasNextPage`, `hasPrevPage`, `visiblePages`, `normalizeSearchTerm`, `SEARCH_MAX_LENGTH`, serta gaya `bar`, `barText`, `sizeBox`, `pager`, `pageBtn`, `navBtn`, `searchBox`, `searchIcon`, `searchClear`. `pageCount` dan `pageRange` tetap untuk clamp dan Teks_Rentang.
- `DefectResultPage` tidak berubah dan otomatis memakai tata letak baru.

### Kunci pager umum (Requirement 70)

#### components/TablePager.tsx (diubah)

Kunci `ws.pager.prev`, `ws.pager.next`, `ws.pager.page`, `ws.pager.rowsPerPage`, `ws.pager.perPage` diganti `pager.prev`, `pager.next`, `pager.page`, `pager.rowsPerPage`, `pager.perPage`. Komentar kepala menyebut Pager dipakai Workspace dan Tabel_Tiket.

#### i18n (ringkasan)

| Berkas | Kunci baru | Kunci dihapus |
| --- | --- | --- |
| `i18n/locales/common.ts` | `pager.prev`, `pager.next`, `pager.page`, `pager.rowsPerPage`, `pager.perPage` | - |
| `i18n/locales/workspace.ts` | - | `ws.pager.*` |
| `i18n/locales/defectTableActions.ts` | - | `defect.table.footer.prev`, `defect.table.footer.next`, `defect.table.footer.perPage` (setelah grep); `defect.table.rowsPerPage` hanya bila tidak dipakai lagi |
| `i18n/locales/defect.ts` | `defect.rate.*` | `defect.chart.reporter`; `defect.table.prev`, `defect.table.next`, `defect.table.page` hanya bila tidak dipakai lagi |
| `i18n/locales/defectFilterPanel.ts` | `defect.filter.taskKey.suggest`, `defect.filter.taskKey.suggest.a11y` | - |
| `i18n/locales/coachmark.ts` | - (teks `coach.history.2.body` diubah) | - |

Komentar kepala `common.ts` ditambah prefiks `pager.`.

### Coachmark (Requirement 71)

Hanya `i18n/locales/coachmark.ts` yang diubah, lewat `str_replace`:

| Kunci | id | en |
| --- | --- | --- |
| `coach.history.2.body` | Cari tiket dengan judul, nomor tiket, atau assignee di kolom pencarian, lalu ketuk tombol Filter di sebelahnya untuk menyaring tiket berdasarkan project, Jira Task, tanggal, priority, status, demand, dan assignee. Angka di tombol menunjukkan jumlah filter aktif. Tarik layar ke bawah untuk memuat ulang data. | Search tickets by title, ticket number, or assignee in the search box, then tap the Filter button next to it to filter tickets by project, Jira Task, date, priority, status, demand, and assignee. The number on the button shows how many filters are active. Pull the screen down to reload the data. |

`coach.history.2.title` tetap "Filter". `coach.history.3.body` tidak diubah karena tidak menyebut "Dibuat oleh" (diperiksa ulang di task 68). `constants/coachSteps.ts` dan `utils/coachmark.ts` tidak diubah.

## Data Models

### SessionUiState

| Field | Tipe | Awal | Diubah oleh |
| --- | --- | --- | --- |
| `productId` | `string \| null` | null | Sanitasi_Produk |
| `defectFilters` | `DefectFilters` | `defaultFilters()` | `setDefectFilters` (Apply/Reset sheet), Sanitasi_Produk (`projectId`) |
| `defectSearch` | `string` | `''` | `setDefectSearch` (Field_Cari_Tiket) |
| `workspaceFilter` | `WorkspaceFilter` | `EMPTY_WORKSPACE_FILTER` | `setWorkspaceFilter` (`update`, `reset`) |
| `workspacePage` | `number` | 1 | `setWorkspacePage`, Sanitasi_Produk (1 saat produk berubah) |
| `workspacePageSize` | `WorkspacePageSize` | `DEFAULT_WORKSPACE_PAGE_SIZE` (5) | `setWorkspacePageSize` |

Invarian setelah Sanitasi_Produk dengan `(projects, productId)`: `state.productId === productId`, dan `defectFilters.projectId` null atau id project di `productId` dengan Jira_Task_Valid.

### TaskKeySuggestion dan respons picker

```ts
type TaskKeySuggestion = { key: string; title: string }; // sama bentuknya dengan JiraPickedIssue

// Respons GET /rest/api/2/issue/picker (bagian yang dibaca)
type PickerBody = {
  sections: Array<{
    issues?: Array<{ key?: unknown; summary?: unknown; summaryText?: unknown }>;
  }>;
};
```

### Defect Rate

| Tampilan | Angka besar | Keterangan |
| --- | --- | --- |
| `loading` | Skeleton | - |
| `ok` | `formatRate(value, lang)` | `defect.rate.caption` dengan `open` dan `n` |
| `unlinked` | `–` | `defect.rate.unlinked` |
| `noScenario` | `–` | `defect.rate.noScenario` |
| `error` | `–` | `defect.rate.failed` |

Contoh: 5 defect terbuka dari 40 scenario: `defectRate(5, 40) = 12.5`, `formatRate(12.5, 'id') = "12,5%"`, `formatRate(12.5, 'en') = "12.5%"`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Properti di bawah berasal dari prework kriteria penerimaan. Kriteria yang tumpang tindih digabung: aturan field Sanitasi_Produk (66.13 sampai 66.15), idempoten dan referensi (66.16, 66.17), penggabungan saran (67.3, 67.23), cakupan scenario (68.1 sampai 68.5, 68.19), serta nilai dan format Defect_Rate (68.6, 68.7, 68.20). Wiring layar, tata letak, kunci i18n, coachmark, dan dokumentasi diuji dengan Tes_Sumber, contoh, atau smoke (lihat Testing Strategy).

### Property 1: Aturan field Sanitasi_Produk

*For any* State_UI_Sesi acak (`productId` dan `defectFilters.projectId` dari himpunan id kecil atau null, field lain acak), daftar project acak (`productId` dari himpunan kecil, `jiraTaskKey` valid, tidak valid, atau null), dan `productId` acak atau null, `r = sanitizeForProduct(s, projects, productId)` memenuhi: `r.defectFilters.projectId` sama dengan `s.defectFilters.projectId` bila ada project dengan id itu, `productId` sama, dan `projectTaskKey` tidak null, dan selain itu null; `r.productId === productId`; `r.workspacePage` sama dengan 1 bila `s.productId !== productId` dan selain itu `s.workspacePage`; serta `defectSearch`, `workspaceFilter`, `workspacePageSize`, dan field `defectFilters` selain `projectId` sama dengan masukan.

**Validates: Requirements 66.13, 66.14, 66.15**

### Property 2: Sanitasi_Produk idempoten dan mempertahankan referensi

*For any* State_UI_Sesi, daftar project, dan `productId` acak, `r = sanitizeForProduct(s, projects, productId)` memenuhi `sanitizeForProduct(r, projects, productId) === r` (referensi sama), dan bila `r` sama secara struktur dengan `s` maka `r === s`.

**Validates: Requirements 66.16, 66.17**

### Property 3: Patch State_UI_Sesi

*For any* State_UI_Sesi acak, field acak, dan nilai acak untuk field itu, `patchSessionUi(s, key, s[key]) === s`, dan bila `!Object.is(value, s[key])` maka `r = patchSessionUi(s, key, value)` adalah objek baru dengan `r[key] === value` dan field lain sama dengan `s`.

**Validates: Requirements 66.6**

### Property 4: Deteksi Pola_Saran

*For any* masukan acak (string tersusun dari kode huruf dan angka, tanda `-`, 0 sampai 6 digit, spasi tepi acak, karakter acak lain, serta nilai bukan string), `shouldSuggest(x)` sama dengan `typeof x === 'string' && /^[A-Za-z][A-Za-z0-9_]*-\d{3,}$/.test(x.trim())`.

**Validates: Requirements 67.1**

### Property 5: Saran_Lokal berawalan input

*For any* daftar `ProjectTaskOption` acak (key dengan awalan bersama, huruf campur, key ganda, `taskTitle` kosong atau terisi) dan input acak, setiap item `localSuggestions(options, input)` memiliki `key.toUpperCase()` berawalan `input.trim().toUpperCase()` (prefiks tidak kosong), key hasil unik, urutan item sama dengan urutan kemunculan pertama di `options`, setiap option berawalan prefiks punya key yang muncul di hasil, dan `title` sama dengan `taskTitle.trim()` atau `projectTitle` bila `taskTitle` kosong.

**Validates: Requirements 67.2**

### Property 6: Penggabungan saran

*For any* daftar Saran_Lokal dan Saran_Remote acak (key tumpang tindih dan huruf campur) dan `limit` 0 sampai 5, `m = mergeSuggestions(local, remote, limit)` berisi paling banyak `limit` item, key `m` unik bila dibandingkan huruf besar, setiap item `m` adalah item `local` atau `remote`, dan `m` diawali item lokal unik (urutan `local`) sebanyak `min(limit, jumlah key lokal unik)` sebelum item remote mana pun. Tanpa argumen `limit`, panjang `m` paling banyak 3.

**Validates: Requirements 67.3, 67.23**

### Property 7: Parsing respons issue picker

*For any* body picker acak (`sections` berisi `issues` dengan `key` valid, tidak valid, atau bukan string; `summary` berisi teks dengan tag HTML acak; `summaryText` ada atau tidak; issue ganda antar section), hasil `pickIssues` lewat `fetchFn` palsu (status 200, PAT tersimpan) adalah `ok` dengan nilai sama dengan `parsePickerIssues(body)`, setiap `key` cocok `/^[A-Z][A-Z0-9_]*-\d+$/`, key unik dengan urutan kemunculan pertama, dan setiap `title` tidak memuat pola tag `<[^>]*>`.

**Validates: Requirements 67.8**

### Property 8: Cakupan scenario sesuai model

*For any* daftar project acak (produk, status, `jiraTaskKey` acak), `productId` acak atau null, Cakupan_Aktif acak (sumber `default`, `project`, atau `key` dengan key dari project atau acak), `projectId` acak, dan `tcCountOf` acak (0 sampai 20 per project), `scopeScenarioCount(input)` sama dengan model referensi: Project_Cakupan disaring dengan aturan Glossary; kosong menjadi `unlinked` untuk `key` dan `project` serta `noScenario` untuk `default`; jumlah TC 0 menjadi `noScenario`; selain itu `{ kind: 'ok', count, projects }` dengan `count` jumlah TC dan `projects` id Project_Cakupan urut `projects`.

**Validates: Requirements 68.1, 68.2, 68.3, 68.4, 68.5, 68.19**

### Property 9: Nilai dan format Defect_Rate

*For any* bilangan bulat `open` 0 sampai 10000 dan `scenarios` 1 sampai 10000, `v = defectRate(open, scenarios)` sama dengan `open / scenarios * 100`; `formatRate(v, 'en')` cocok `/^\d+\.\d%$/`, `formatRate(v, 'id')` cocok `/^\d+,\d%$/`, kedua string sama setelah `,` diganti `.`, dan angkanya berbeda paling banyak 0,05 dari `v`. *For any* `scenarios` bukan bilangan bulat positif atau `open` bukan bilangan bulat tidak negatif, `defectRate(open, scenarios) === null`.

**Validates: Requirements 68.6, 68.7, 68.20**

### Property 10: pickIssues tanpa request untuk query kosong atau tanpa PAT

*For any* query yang hanya berisi spasi, `pickIssues` mengembalikan `{ ok: true, value: [] }` tanpa memanggil `fetchFn`; dan *for any* query tidak kosong dengan `loadPat` yang mengembalikan null, string spasi, atau melempar, `pickIssues` mengembalikan galat `patMissing` tanpa memanggil `fetchFn`.

**Validates: Requirements 67.6, 67.7**

## Error Handling

| Situasi | Lapisan | Perilaku |
| --- | --- | --- |
| Hook_State_Sesi dipakai di luar provider | `useSessionUiState` | `throw new Error('useSessionUiState harus dipakai di dalam SessionUiProvider')` (kesalahan pengembang, terlihat saat pengembangan). |
| Store masih memuat | `SessionUiProvider` | Sanitasi_Produk dilewati sampai `loading` salah. |
| Project terpilih dihapus atau Jira Task dilepas | Sanitasi_Produk | `projectId` menjadi null, cakupan kembali ke bawaan, lencana Filter berkurang satu. |
| Produk_Aktif diganti | Sanitasi_Produk | `workspacePage` 1; filter dan pencarian tetap. |
| `pickIssues` tanpa PAT | Klien_Jira | Galat `patMissing` tanpa request. Sheet hanya menampilkan Saran_Lokal tanpa pesan. |
| Picker HTTP 401/403/404/lainnya, jaringan putus, atau respons tidak dikenal | Klien_Jira, sheet | Galat `unauthorized`, `forbidden`, `notFound`, `httpStatus`, `network`, atau `badResponse`. Sheet mengabaikan galat dan hanya menampilkan Saran_Lokal. |
| Respons picker tiba setelah teks berubah atau sheet ditutup | Sheet | Diabaikan lewat `suggestToken`. Timer dibersihkan saat teks berubah dan saat isi sheet dilepas. |
| Key hasil saran tetap tidak valid saat Apply | Sheet (tidak berubah) | Galat di Field_Key_Task, sheet tetap terbuka. |
| Pencarian Jumlah_Defect_Terbuka gagal atau melempar | Defect_Tracker | `openCount` `error`; Kartu_Defect_Rate menampilkan `–` dan `defect.rate.failed`. Grafik lain tidak terpengaruh. |
| Key filter tidak cocok project mana pun di Produk_Aktif | `scopeScenarioCount` | `unlinked`; kartu menampilkan `–` dan `defect.rate.unlinked`. |
| Project cakupan tanpa TC | `scopeScenarioCount` | `noScenario`; kartu menampilkan `–` dan `defect.rate.noScenario`. |
| Nilai rate tidak hingga | `formatRate` | `RATE_EMPTY`. |
| Pencarian tiket saat PAT belum tersimpan | Field_Cari_Tiket | Input nonaktif (`editable={false}`), tombol hapus tersembunyi. |

Semua pesan memakai `Notice`, teks keterangan, atau keadaan nonaktif. Tidak ada `Alert.alert`. PAT tidak masuk pesan, hasil, maupun log.

### Risiko

- **Issue picker belum diuji di Jira BRI.** Endpoint bisa ditolak (mis. 403 atau 404) atau formatnya berbeda. Cadangan Saran_Lokal selalu tersedia dan galat tidak ditampilkan, jadi fitur menurun tanpa mengganggu filter.
- **Defect_Rate adalah rasio kasar.** Pembilang berasal dari Jira, penyebut dari TC lokal di HP; nilai bisa lebih dari 100% dan bisa berbeda antar HP bila data project berbeda. Bila filter Status berisi status kategori Done, Jumlah_Defect_Terbuka 0 sehingga Defect_Rate 0%.
- **Satu request tambahan per pemuatan grafik.** Setiap buka tab, refresh, atau perubahan filter mengirim satu pencarian `maxResults: 1` tambahan.
- **Placeholder pencarian terpotong.** Field_Cari_Tiket kini berbagi baris dengan tombol Filter, jadi placeholder panjang dapat terpotong di layar sempit. Teks placeholder dikunci tes dan tidak diubah di fase ini.
- **Tes_Sumber yang mengunci string lama.** `defectTrackerScreen.test.ts`, `workspaceTable.test.ts`, `defectSearchField.test.ts`, `defectFilterSheet.test.ts`, `defectComponents.test.ts`, `tablePager.test.ts`, `defectTableActions.test.ts`, `defectKeys.test.ts`, `coachTargets.test.ts`, `coachSteps.test.ts`, dan `defectCharts.test.ts` diganti di task yang sama dengan perubahan kodenya, bukan dihapus tanpa pengganti.
- **Kerusakan berkas coach.** Berkas_Coach hanya diubah lewat `str_replace` lalu dibaca ulang.

## Testing Strategy

### Pendekatan

- **Tes properti** (fast-check, sudah terpasang) untuk fungsi murni: `sanitizeForProduct`, `patchSessionUi`, `shouldSuggest`, `localSuggestions`, `mergeSuggestions`, `parsePickerIssues` dan `pickIssues` dengan `fetchFn` palsu, `scopeScenarioCount`, `defectRate`, dan `formatRate`. Setiap properti diimplementasikan dengan satu tes properti, minimal 100 iterasi (`fc.assert(..., { numRuns: 100 })`). Property 1, 2, 4 sampai 9 wajib. Property 3 dan 10 tambahan dan opsional.
- **Tes contoh** untuk konstanta dan kasus khusus: `INITIAL_SESSION_UI`, `SUGGEST_LIMIT` 3, `SUGGEST_DELAY_MS` 400, `needsRemote`, URL picker (`query` ter-encode, `currentJQL=issuetype%20%3D%20Task`, `showSubTasks=false`, `showSubTaskParent=false`, diawali `JIRA_BASE_URL`), pemetaan galat picker (401, 403, 404, 500, jaringan, body tidak dikenal) dengan pesan tanpa PAT, `stripHtmlTags`, tabel lengkap `defectRateView`, `formatRate(12.5, 'id') === '12,5%'`, `formatRate(12.5, 'en') === '12.5%'`, `formatRate(NaN, 'id') === '–'`, dan `RATE_NOTE_KEY`.
- **Tes_Sumber** (pola proyek, karena layar dan komponen tidak dirender di Jest) untuk provider, `MainTabNavigator`, Defect_Tracker, Workspace, sheet, Daftar_Saran, Field_Cari_Tiket, Tabel_Tiket, Pager, dan DefectCharts: string JSX, urutan elemen, props, warna tema, ketiadaan kode lama, dan ketiadaan `Alert.alert`, `AsyncStorage`, serta `SecureStore` di berkas state sesi.
- **Tes parity i18n** untuk kunci baru (`pager.*`, `defect.rate.*`, `defect.filter.taskKey.suggest*`), pemeriksaan bahwa kunci yang dihapus tidak ada di id dan en, dan teks coach baru.
- **Smoke** di task verifikasi akhir: `tsc --noEmit`, jest penuh, `STATE_VERSION` 2, Berkas_Terkunci utuh, `package.json` tanpa dependensi baru, tanpa berkas sementara, tanpa identifier rusak.
- **Uji perangkat** oleh user: State_UI_Sesi bertahan saat pindah tab dan hilang setelah logout, saran key di Jira BRI, dan Kartu_Defect_Rate di mode terang dan gelap.

### Tag tes properti

Setiap tes properti diberi komentar dengan format:

```ts
// Feature: phase12-enhancement-2, Property 1: Aturan field Sanitasi_Produk
```

### Berkas tes

| Berkas | Isi |
| --- | --- |
| `utils/__tests__/sessionUiState.test.ts` (baru) | Property 1, 2 (wajib), 3 (opsional); contoh `INITIAL_SESSION_UI`; Tes_Sumber kemurnian |
| `navigation/__tests__/sessionUiProvider.test.ts` (baru) | Tes_Sumber `SessionUiState.tsx` (context null, throw, `if (loading) return;`, dependensi efek, `typeof next === 'function'`, tanpa AsyncStorage/SecureStore) dan `MainTabNavigator.tsx` (urutan provider) |
| `screens/__tests__/defectTrackerScreen.test.ts` (diubah) | `useSessionUiState()` untuk `applied` dan `searchTerm`; Baris_Aksi_Defect berisi `<DefectSearchField` lalu `<FilterButton`; `ACTIONS_ROW` baru; `searching=`; pencarian `OPEN_DEFECT_JQL`; `rate={rate}`; `pickIssues={pickIssues}` |
| `screens/__tests__/workspaceTable.test.ts` (diubah) | `useSessionUiState()` untuk `filter`, `page`, `pageSize`; `setFilter(` tetap dua; `update` dan `reset` tetap |
| `utils/__tests__/taskKeySuggest.test.ts` (baru) | Property 4, 5, 6; contoh `needsRemote` dan konstanta |
| `services/__tests__/jiraClient.picker.test.ts` (baru) | Property 7 (wajib), 10 (opsional); contoh URL, galat, `stripHtmlTags` |
| `store/__tests__/scenarioJira.test.ts` (diubah) | Klien palsu ditambah `pickIssues` |
| `components/defect/__tests__/taskKeySuggestions.test.ts` (baru) | Tes_Sumber Daftar_Saran; parity `defect.filter.taskKey.suggest*` |
| `components/defect/__tests__/defectFilterSheet.test.ts` (diubah) | Prop `pickIssues`, `scheduleSuggest`, `SUGGEST_DELAY_MS`, token, `cancelSuggest` di efek unmount, `<TaskKeySuggestions` di bawah input key, `pickSuggestion`; asersi Apply tetap |
| `utils/__tests__/defectRate.test.ts` (baru) | Property 8, 9; tabel `defectRateView`; contoh format |
| `utils/__tests__/defectCharts.test.ts` (diubah) | Property 17 Phase 12 Enhancement (`countByReporter`) dihapus |
| `components/defect/__tests__/defectComponents.test.ts` (diubah) | Tes "Dibuat oleh" diganti Tes_Sumber Kartu_Defect_Rate (urutan Status, Priority, Defect Rate, per hari); tes footer diganti Teks_Rentang di bawah judul dan `<TablePager` |
| `i18n/__tests__/defectKeys.test.ts` (diubah) | `defect.chart.reporter` keluar dari daftar, `defect.rate.*` masuk |
| `components/defect/__tests__/defectSearchField.test.ts` (diubah) | Membaca `DefectSearchField.tsx`; Tabel_Tiket tanpa `searchable`/`onSearch`; `DefectResultPage` tanpa pencarian |
| `components/__tests__/tablePager.test.ts` (diubah) | Kunci `pager.*` dan parity; `ws.pager.*` tidak ada |
| `utils/__tests__/defectTableActions.test.ts` (diubah) | Asersi `defect.table.footer.prev/next/perPage` diganti asersi kunci tidak ada; `footer.showing` tetap |
| `components/coach/__tests__/coachTargets.test.ts` (diubah) | `hist.actions` membungkus `ACTIONS_ROW` berisi `<DefectSearchField` lalu `<FilterButton` |
| `constants/__tests__/coachSteps.test.ts` (diubah) | `coach.history.2.body` menyebut kolom pencarian, tombol Filter, dan tarik untuk refresh; `coach.history.3.body` tanpa "Dibuat oleh"/"Created by" |

Perintah tes satu berkas: `npx jest <pola> --forceExit` dari folder `QAvolution`. Pemeriksaan tipe: `npx tsc --noEmit`.
