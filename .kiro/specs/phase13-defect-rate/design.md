# Design: Phase 13 Defect Rate

## Overview

Perubahan ini menyentuh tiga lapis:

1. **Cakupan.** Jendela sprint Dashboard dipindah ke fungsi bersama `sprintWindowFor`. Cakupan_Bawaan Defect Tracker memakai jendela itu: project In Progress (`Approved`) berapa pun tanggalnya, ditambah project Done (`Completed`) yang `createdAt`-nya di jendela sprint. Cakupan berlaku untuk grafik, Defect Rate, tabel, dan JQL.
2. **Hitungan.** Pencarian `statusCategory != Done` diganti dua pencarian `maxResults: 1` (`statusCategory = Done` dan `statusCategory = "In Progress"`). Open = total − Done − In Progress, dengan total dari `total` Pencarian_Grafik. Defect Rate = total defect semua status ÷ total scenario × 100.
3. **Tampilan.** `DefectCharts` dirombak sesuai mockup: donat tiga kategori, batang Priority selebar kartu, kartu Defect Rate dengan kotak ringkasan, dan grafik per hari tetap di bawah.

Sumber kode yang dibaca saat merancang: `utils/defectScope.ts`, `utils/defectRate.ts`, `components/defect/DefectCharts.tsx`, `screens/DefectTrackerScreen.tsx` (efek grafik baris ±247–305), `screens/DashboardScreen.tsx` (jendela sprint baris ±490–500), `store/sprintRange.ts`, `utils/sprint.ts`, `i18n/locales/defect.ts`, `i18n/locales/defectTrackerPage.ts`, dan README root (catatan "Cakupan Defect Tracker" dan "Grafik Defect"). Tidak ada riset eksternal yang dibutuhkan: nama kategori status Jira (`To Do`, `In Progress`, `Done`) dan klausa `statusCategory` sudah dipakai di kode lama (`statusCategory != Done`).

Jest proyek memakai preset `jest-expo` (Babel, tanpa pemeriksaan tipe), jadi `tsc --noEmit` dijalankan terpisah di checkpoint.

## Architecture

```mermaid
flowchart TD
  ST[AppState] --> SW["sprintWindowFor(state, productId, now)<br/>store/sprintRange.ts"]
  SW --> DB[DashboardScreen: Sprint Summary]
  SW --> SC["scopeKeysFor(projects, productId, filters, window)<br/>utils/defectScope.ts"]
  SC --> DSP["defaultScopeProjects(projects, productId, window)"]
  DSP --> SP["scopeProjects / scopeScenarioCount<br/>utils/defectRate.ts"]
  SC --> JQL[buildDefectScopeJql]
  JQL --> Q1["Pencarian_Grafik<br/>chartSearchInput(jql), 100 tiket"]
  JQL --> Q2["combineExtraJql(jql, DONE_DEFECT_JQL)<br/>maxResults 1"]
  JQL --> Q3["combineExtraJql(jql, IN_PROGRESS_DEFECT_JQL)<br/>maxResults 1"]
  JQL --> TB[Tabel tiket]
  Q1 --> CV["categoryView(total, done, inProgress)"]
  Q2 --> CV
  Q3 --> CV
  CV --> RV["defectRateView(scenarioScope, categories)"]
  SP --> RV
  Q1 --> DC[DefectCharts]
  CV --> DC
  RV --> DC
  SC --> SL["chartScopeLabel(scope, projectTitle, allLabel)"] --> DC
```

Urutan dalam efek grafik (satu token untuk tiga permintaan):

```mermaid
sequenceDiagram
  participant S as DefectTrackerScreen
  participant J as Jira (client.searchIssues)
  S->>S: mine = tokens.next(); chart.loading; done/inProgress = loading
  par
    S->>J: jql AND (statusCategory = Done), maxResults 1
    S->>J: jql AND (statusCategory = "In Progress"), maxResults 1
    S->>J: chartSearchInput(jql)
  end
  J-->>S: respons (abaikan bila !tokens.isCurrent(mine))
  S->>S: categoryView(chartTotal, done, inProgress) -> defectRateView
```

## Components and Interfaces

### store/sprintRange.ts: `sprintWindowFor`

```ts
import { computeSprintWindow, windowFromRange, type SprintWindow } from '../utils/sprint';

/** Jendela sprint Produk_Aktif: rentang kustom valid bila ada, selain itu jendela otomatis dari `now`. */
export function sprintWindowFor(state: AppState, productId: string | null, now: Date): SprintWindow;
```

- Rentang dibaca lewat `sprintRangeFor`. Tanggal ISO diubah ke tengah malam lokal dengan helper `isoToLocalDate` (dipindah dari `isoToDate` di `DashboardScreen.tsx` dan diekspor dari `store/sprintRange.ts`). Bila salah satu tanggal tidak terbaca, fungsi jatuh ke `computeSprintWindow(now)`, sama dengan Dashboard sekarang.
- `utils/sprint.ts` tidak mengimpor store, jadi impor ini tidak membuat siklus.
- `DashboardScreen` tetap menghitung `customStart`/`customEnd` untuk form dan `workingDayCount`, tetapi `sprintWindow = sprintWindowFor(state, productId, new Date())`. `isoToDate` lokal diganti impor `isoToLocalDate`.

### utils/defectScope.ts

```ts
import { isInSprintWindow, type SprintWindow } from './sprint';

/** Cakupan_Bawaan: Approved berapa pun tanggalnya, atau Completed dengan createdAt di jendela. Draft tidak ikut. */
export function defaultScopeProjects(projects: readonly Project[], productId: string | null, window: SprintWindow): Project[];
export function defaultScopeKeys(projects: readonly Project[], productId: string | null, window: SprintWindow): string[];
export function scopeKeysFor(projects: readonly Project[], productId: string | null, f: ScopeFilter, window: SprintWindow): ScopeResolution;
/** Label_Cakupan untuk subtitle Kartu_Grafik. */
export function chartScopeLabel(scope: ScopeResolution, projectTitle: string | null, allLabel: string): string;
```

- `defaultScopeProjects` mempertahankan urutan `projects`. `defaultScopeKeys` = key unik dari `defaultScopeProjects`, urut naik.
- `scopeKeysFor` hanya memakai `window` di cabang `default`. Prioritas taskKey > projectId > bawaan tidak berubah.
- `chartScopeLabel`: `default` → `allLabel`; `key` → `scope.keys[0]`; `project` → `projectTitle` bila tidak kosong, selain itu `scope.keys[0] ?? ''`.
- `projectTaskOptions` (pilihan filter Project, status apa pun) tidak berubah.

### utils/defectRate.ts

```ts
export const DONE_DEFECT_JQL = 'statusCategory = Done';
export const IN_PROGRESS_DEFECT_JQL = 'statusCategory = "In Progress"';

export type StatusCategoryCounts = { open: number; inProgress: number; done: number; total: number; unresolved: number };
/** Hasil satu pencarian jumlah (Pencarian_Grafik atau Pencarian_Kategori). Menggantikan `OpenCount`. */
export type CountResult = { kind: 'loading' } | { kind: 'ok'; count: number } | { kind: 'error' };
export type CategoryView = { kind: 'loading' } | { kind: 'ok'; counts: StatusCategoryCounts } | { kind: 'error' };

export function statusCategoryCounts(total: number, done: number, inProgress: number): StatusCategoryCounts | null;
export function categoryView(total: CountResult, done: CountResult, inProgress: CountResult): CategoryView;
export function defectRate(total: number, scenarios: number): number | null;
export function defectRateView(scenario: ScenarioScope, categories: CategoryView): DefectRateView;
```

- `statusCategoryCounts` mengembalikan null bila salah satu nilai bukan bilangan bulat, negatif, atau `done + inProgress > total`.
- `categoryView`: salah satu `error` → `error`; selain itu salah satu `loading` → `loading`; semua `ok` → `statusCategoryCounts`, null → `error`.
- `defectRateView`: `unlinked`/`noScenario` diteruskan; `categories.loading` → `loading`; `categories.error` → `error`; `ok` → `defectRate(counts.total, scenario.count)`.
- `scopeProjects` mendapat field `window: SprintWindow` di `ScopeScenarioInput`; cabang `default` = `defaultScopeProjects(projects, productId, window)`. `scopeScenarioCount` tidak berubah selain meneruskan input.
- `OPEN_DEFECT_JQL` dan `OpenCount` dihapus. `RATE_EMPTY`, `RATE_NOTE_KEY`, dan `formatRate` tetap.

### screens/DefectTrackerScreen.tsx

- `const sprintWindow = sprintWindowFor(state, state.activeProductId, new Date())` dihitung per render. Agar memo stabil, dependensi memo memakai `windowKey = \`${sprintWindow.startDate.getTime()}-${sprintWindow.endDate.getTime()}\``.
- `scope = scopeKeysFor(state.projects, state.activeProductId, applied, sprintWindow)`; `scopeScenarioCount({ ..., window: sprintWindow })`.
- State `openCount` diganti `doneCount` dan `inProgressCount` (`CountResult`). Di efek grafik, setelah `const mine = tokens.next();`, keduanya diset `loading`, lalu dua `client.searchIssues({ jql: combineExtraJql(jql, X), startAt: 0, maxResults: 1 })` dijalankan sebelum `client.searchIssues(chartSearchInput(jql))`. Tiap `then` memeriksa `tokens.isCurrent(mine)`; `r.ok` → `{ kind: 'ok', count: r.value.total }`, selain itu atau ditolak → `{ kind: 'error' }`.
- `chartTotal: CountResult` diturunkan dari `chart`: `loading` → loading, `error !== null` → error, selain itu `ok` dengan `chart.total`.
- `categories = categoryView(chartTotal, doneCount, inProgressCount)`, `rate = defectRateView(scenarioScope, categories)`.
- `scopeLabel = chartScopeLabel(scope, projectTitle, t('defect.chart.scope.all'))`.
- `<DefectCharts issues loading total rate categories scopeLabel />`.

### components/defect/DefectCharts.tsx

Props baru:

```ts
type Props = {
  issues: readonly IssueRow[];
  loading: boolean;
  total: number;
  rate: DefectRateView;
  categories: CategoryView;
  scopeLabel: string;
  today?: string;
};
```

Isi kartu (urutan atas ke bawah):

| Bagian | Isi |
| --- | --- |
| Header | `Txt variant="title"` `defect.chart.title` ("Defect charts"), lalu `Txt variant="sub"` `scopeLabel`. |
| BY STATUS (`CategoryDonut`) | Tiga segmen `open`, `inProgress`, `done` dengan warna `c.warn`, `c.brand`, `c.ok` lewat `donutSegments`. Tengah: Total_Defect (`Txt variant="h2"`, tabular) dan `defect.chart.donutTotal`. Legenda: titik warna, label `defect.chart.cat.*`, angka tebal. Total 0 → `defect.chart.empty`. `loading` → Skeleton. `error` → teks `defect.chart.statusFailed`. |
| BY PRIORITY (`PriorityBars`) | Per baris: label kiri dan angka tebal kanan di atas, lalu batang `Svg` selebar kartu (`width`), track `c.neutralTile`, isi `toneFill(priorityTone(label), c)` lewat `distinctColors`. `issues.length === 0` → `defect.chart.empty`. |
| DEFECT RATE (`RateCard`) | Angka besar `formatRate(rate.value, lang)` atau Tanda_Kosong, keterangan `defect.rate.caption` (`{ total, n }`) atau `RATE_NOTE_KEY[kind]`. Kotak ringkasan (`RateSummary`): `backgroundColor: c.surface2`, `borderColor: c.line`, `borderWidth: 1`, isi `defect.rate.unresolved` (`c.danger`, tebal), `defect.rate.breakdown`, "•", `defect.rate.done` (`c.ok`, tebal). |
| Per hari | `PerDayLine` tetap; 0 tiket menghasilkan 14 titik bernilai 0 (garis datar). |
| Catatan | `defect.chart.limit` bila `showChartLimitNote(total)`. |

Aturan cabang:

- `loading` (Pencarian_Grafik): seluruh isi Skeleton seperti sekarang.
- Setelah grafik termuat, kartu selalu menampilkan keempat bagian; `EmptyState` seluruh kartu dihapus.
- Kotak ringkasan: `categories.ok` → hitungan; `loading` → Skeleton; `error` → Tanda_Kosong untuk angka dan ringkasan, keterangan `defect.rate.failed` (dari `rate.kind === 'error'`).
- Untuk `noScenario`/`unlinked`, angka besar Tanda_Kosong dengan keterangan alasan; kotak ringkasan tetap memakai `categories` karena hitungan tidak bergantung pada scenario.
- Label aksesibilitas donat: "Open a, In Progress b, Done c"; kartu rate: judul, angka, keterangan, ringkasan.
- `StatusDonut`, `countByStatus`, dan `statusTone` tidak lagi dipakai di berkas ini. `countByStatus` di `utils/defectCharts.ts` dihapus bila tidak punya pemakai lain (hasil grep saat merancang: hanya `DefectCharts.tsx`). `statusTone` tetap karena dipakai tabel dan modal detail.

### i18n/locales/defect.ts

| Kunci | id | en |
| --- | --- | --- |
| `defect.chart.title` | Defect charts | Defect charts |
| `defect.chart.scope.all` | Semua Project (In Progress & Done) | All Projects (In Progress & Done) |
| `defect.chart.donutTotal` | Total | Total |
| `defect.chart.cat.open` | Open | Open |
| `defect.chart.cat.inProgress` | In Progress | In Progress |
| `defect.chart.cat.done` | Done | Done |
| `defect.chart.statusFailed` | Status gagal dimuat | Could not load status counts |
| `defect.rate.caption` | {total} total defect / {n} scenario | {total} total defects / {n} scenarios |
| `defect.rate.unresolved` | {n} unresolved | {n} unresolved |
| `defect.rate.breakdown` | ({open} Open, {inProgress} In Progress) | ({open} Open, {inProgress} In Progress) |
| `defect.rate.done` | {n} Done | {n} Done |

`defect.chart.scopeTotal` dihapus. Kunci lain yang tidak lagi direferensikan setelah perombakan juga dihapus (diperiksa dengan grep di task 99 dan 100).

### Teks bantuan

`defect.page.noTask` (`i18n/locales/defectTrackerPage.ts`) diubah agar menyebut project In Progress atau Done di sprint ini. Teks bantuan atau coachmark lain yang menyebut "defect terbuka" atau cakupan hanya In Progress diubah dengan `str_replace` (berkas coach), tanpa menaikkan `SCREEN_TOUR_VERSIONS`.

## Data Models

Tidak ada perubahan `AppState`, penyimpanan, atau `STATE_VERSION` (tetap 2). Tipe baru hanya tipe tampilan di memori:

```ts
type StatusCategoryCounts = { open: number; inProgress: number; done: number; total: number; unresolved: number };
type CountResult = { kind: 'loading' } | { kind: 'ok'; count: number } | { kind: 'error' };
type CategoryView = { kind: 'loading' } | { kind: 'ok'; counts: StatusCategoryCounts } | { kind: 'error' };
type DefectRateView =
  | { kind: 'loading' }
  | { kind: 'ok'; total: number; open: number; inProgress: number; done: number; unresolved: number; scenarios: number; value: number }
  | { kind: 'unlinked' }
  | { kind: 'noScenario' }
  | { kind: 'error' };
type ScopeScenarioInput = {
  projects: readonly Project[];
  productId: string | null;
  scope: ScopeResolution;
  projectId: string | null;
  window: SprintWindow;
  tcCountOf: (projectId: string) => number;
};
```

Invarian: untuk `CategoryView.ok`, `open + inProgress + done = total`, `unresolved = open + inProgress`, semua nilai bilangan bulat ≥ 0. Untuk `DefectRateView.ok`, `value = total / scenarios × 100` dan `scenarios > 0`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Refleksi properti: kriteria 98.3, 98.4, 98.5, dan 98.8 digabung ke Property 1 karena model referensi yang sama menentukan project yang masuk, project yang keluar, key, dan project scenario. Kriteria 99.2 dan 99.3 digabung ke Property 2. Kriteria 99.4 dan 99.8 digabung ke Property 3. Kriteria tampilan, wiring layar, dan i18n dites dengan contoh dan Tes_Sumber.

### Property 1: Cakupan_Bawaan sama dengan model referensi

*For any* daftar project acak (status `Draft`/`Approved`/`Completed`, productId acak, key valid atau tidak, `createdAt` di dalam atau di luar jendela), productId acak (termasuk null), dan `SprintWindow` acak, `defaultScopeProjects(projects, productId, window)` sama dengan `projects.filter(p => productId !== null && p.productId === productId && projectTaskKey(p) !== null && (p.status === 'Approved' || (p.status === 'Completed' && isInSprintWindow(p.createdAt, window))))` dengan urutan dipertahankan; `defaultScopeKeys` sama dengan key unik hasil itu urut naik; `scopeKeysFor` tanpa filter mengembalikan `{ keys: defaultScopeKeys(...), source: 'default' }`; dan `scopeProjects` dengan `scope.source === 'default'` sama dengan `defaultScopeProjects`.

**Validates: Requirements 98.3, 98.4, 98.5, 98.8**

### Property 2: Hitungan kategori konsisten

*For any* bilangan bulat `open`, `inProgress`, `done` ≥ 0 dengan `total = open + inProgress + done`, `statusCategoryCounts(total, done, inProgress)` mengembalikan `{ open, inProgress, done, total, unresolved: open + inProgress }`, sehingga `open + inProgress + done = total`. *For any* masukan dengan salah satu nilai negatif, bukan bilangan bulat, atau `done + inProgress > total`, hasilnya null.

**Validates: Requirements 99.2, 99.3**

### Property 3: Defect_Rate = total ÷ scenario × 100

*For any* `StatusCategoryCounts` valid dan Jumlah_Scenario bulat > 0, `defectRateView({ kind: 'ok', count: scenarios, projects }, { kind: 'ok', counts })` mengembalikan `kind: 'ok'` dengan `value = counts.total / scenarios * 100`, `scenarios`, serta `total`, `open`, `inProgress`, `done`, `unresolved` sama dengan `counts`; dan `defectRate(total, scenarios)` bernilai null untuk `scenarios` ≤ 0 atau bukan bilangan bulat.

**Validates: Requirements 99.4, 99.8**

### Property 4: Jendela sprint bersama sama dengan aturan Dashboard

*For any* state dengan `sprintRanges` acak (rentang valid, rentang rusak, atau tidak ada), productId acak (termasuk null), dan `now` acak, `sprintWindowFor(state, productId, now)` memiliki `startDate` dan `endDate` yang sama (`getTime`) dengan `windowFromRange(isoToLocalDate(start), isoToLocalDate(end))` bila `sprintRangeFor` mengembalikan rentang, dan dengan `computeSprintWindow(now)` bila tidak.

**Validates: Requirements 98.1**

## Error Handling

| Keadaan | Penanganan |
| --- | --- |
| Pencarian_Grafik gagal | Perilaku lama: `chart.error` tampil sebagai pesan `defect.chart.loadFailed`; `chartTotal` `error` membuat `categoryView` `error`. |
| Satu Pencarian_Kategori gagal (`ok: false` atau ditolak) | `CountResult` `error` → `categoryView` `error` → angka rate dan ringkasan Tanda_Kosong dengan `defect.rate.failed`, donat `defect.chart.statusFailed`. Priority, grafik per hari, dan tabel tetap tampil. |
| Hitungan tidak konsisten (mis. done + inProgress > total karena data Jira berubah di antara permintaan) | `statusCategoryCounts` null → `categoryView` `error`, ditangani seperti galat di atas. Tarik untuk refresh memuat ulang ketiganya. |
| Respons usang (cakupan berubah, unmount, refresh) | `tokens.isCurrent(mine)` false → respons diabaikan. |
| `noScenario` / `unlinked` | Angka rate Tanda_Kosong dengan `RATE_NOTE_KEY`; kotak ringkasan tetap memakai `categories`. |
| Cakupan_Aktif kosong / tanpa PAT | Perilaku lama: Jira tidak dipanggil (`defectGroupPageStatus`). |

Tidak ada `Alert.alert` baru; semua keadaan tampil di dalam kartu.

## Testing Strategy

Pendekatan ganda: tes properti untuk logika murni (`sprintWindowFor`, `defaultScopeProjects`/`defaultScopeKeys`/`scopeProjects`, `statusCategoryCounts`, `defectRate`/`defectRateView`) dan tes unit atau Tes_Sumber untuk contoh, cabang galat, wiring layar, tampilan, dan i18n. Tampilan kartu dan wiring jaringan tidak memakai PBT karena keluarannya rendering dan pemanggilan klien.

**Tes properti**

- Library: `fast-check` (sudah ada di devDependencies, tanpa paket baru).
- Minimal 100 iterasi per properti (`{ numRuns: 100 }` atau konstanta `RUNS` yang sudah dipakai tes lain bila ≥ 100).
- Satu tes properti per Correctness Property, dengan komentar tag: `// Feature: phase13-defect-rate, Property N: <judul>`.
- Generator `createdAt` mencakup tepat batas awal dan akhir jendela (inklusif) serta satu milidetik di luar.
- Lokasi: Property 1 di `utils/__tests__/defectScope.test.ts` (bagian `scopeProjects` di `utils/__tests__/defectRate.test.ts` bila lebih cocok), Property 2 dan 3 di `utils/__tests__/defectRate.test.ts`, Property 4 di `store/__tests__/sprintRange.test.ts`.

**Tes unit**

- `defectScope`: In Progress di luar sprint ikut; Completed di sprint ikut; Completed di luar sprint tidak; Draft tidak; tanpa key tidak; cabang key/project tidak dipengaruhi `window`; `chartScopeLabel` tiga cabang.
- `defectRate`: konstanta JQL; contoh A (3/51) + B (2/49) = 5/100 → `5,0%` (id) dan `5.0%` (en); 0 tiket → `0,0%`; `categoryView` untuk kombinasi loading/error/ok; `noScenario`/`unlinked` diteruskan.
- `defectCharts`: `countPerDay` 0 tiket menghasilkan 14 hari bernilai 0; tes `countByStatus` dihapus bersama fungsinya.

**Tes_Sumber (asersi lama diganti asersi setara)**

- `screens/__tests__/defectTrackerScreen.test.ts`: impor `DONE_DEFECT_JQL`, `IN_PROGRESS_DEFECT_JQL`, `categoryView`, `defectRateView`, `scopeScenarioCount`, `type CountResult`; `scopeKeysFor(..., applied, sprintWindow)`; dua pencarian `maxResults: 1` sesudah `const mine = tokens.next();` dan sebelum `chartSearchInput(jql)`; `tokens.isCurrent(mine)` di tiap respons; tidak ada `OPEN_DEFECT_JQL`; props `categories` dan `scopeLabel`.
- Tes sumber Dashboard (berkas baru `screens/__tests__/dashboardSprintWindow.test.ts`, karena saat merancang belum ada tes yang memeriksa baris jendela sprint): `sprintWindowFor(state, productId, new Date())` dan tidak ada lagi `windowFromRange(customStart, customEnd) : computeSprintWindow(new Date())` inline.
- `components/defect/__tests__/defectComponents.test.ts`: warna `c.warn`/`c.brand`/`c.ok` donat, `c.neutralTile` track, `c.surface2`/`c.line` kotak ringkasan, `c.danger`/`c.ok` teks tebal, `scopeLabel`, cabang `defect.chart.empty`, `defect.chart.statusFailed`, tanpa `defect.chart.scopeTotal`, tanpa hex.
- `i18n/__tests__/defectKeys.test.ts`: kunci baru ada di id dan en, set kunci identik, `defect.chart.scopeTotal` tidak ada.

**Verifikasi akhir**: `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`, `git diff --stat` kosong untuk berkas terkunci dan `package*.json`, grep hex di berkas yang diubah, grep `Alert.alert` baru, grep kunci yatim, dan hapus berkas TEMP.
