# Implementation Plan: Phase 13 Defect Rate

## Overview

Jendela sprint bersama dan Cakupan_Bawaan baru dulu (96), paralel dengan fungsi murni hitungan kategori dan rumus Defect Rate (97). Lalu pencarian Jira di Defect Tracker (98), tampilan kartu sesuai mockup (99), dan teks bantuan, README, serta verifikasi (100). Penomoran melanjutkan Phase 13 Draft Redesign (task terakhir 95, Requirement terakhir 97). Semua path relatif terhadap `QAvolution/src` kecuali README.

Jest memakai `jest-expo` tanpa pemeriksaan tipe, jadi `tsc --noEmit` hanya diwajibkan lulus mulai checkpoint 98.6. Di antara 97.1 dan 98.2, pemanggil `defectRateView` di layar boleh belum cocok tipenya.

## Tasks

- [x] 96. Jendela sprint bersama dan Cakupan_Bawaan baru
  - [x] 96.1 Tambah `isoToLocalDate(iso)` dan `sprintWindowFor(state, productId, now)` di `store/sprintRange.ts` (impor `computeSprintWindow`, `windowFromRange`, `SprintWindow` dari `utils/sprint`). `DashboardScreen.tsx`: `sprintWindow = sprintWindowFor(state, productId, new Date())`, `isoToDate` lokal diganti impor `isoToLocalDate`; `customStart`, `customEnd`, dan `workingDayCount` tetap.
    - _Requirements: 98.1, 98.2_
  - [ ]* 96.2 Tes properti `sprintWindowFor` di `store/__tests__/sprintRange.test.ts` (rentang valid, rentang rusak, tanpa rentang, productId null, `now` acak; bandingkan `getTime`) ditambah contoh unit.
    - **Property 4: Jendela sprint bersama sama dengan aturan Dashboard**
    - **Validates: Requirements 98.1**
  - [ ]* 96.3 Tes sumber baru `screens/__tests__/dashboardSprintWindow.test.ts`: Dashboard memanggil `sprintWindowFor(state, productId, new Date())` dan tidak lagi memuat `windowFromRange(customStart, customEnd) : computeSprintWindow(new Date())`.
    - _Requirements: 98.2_
  - [x] 96.4 `utils/defectScope.ts`: tambah `defaultScopeProjects(projects, productId, window)` (Approved berapa pun tanggalnya, atau Completed dengan `isInSprintWindow(p.createdAt, window)`, key valid, Produk_Aktif, urutan dipertahankan). `defaultScopeKeys(projects, productId, window)` = key unik hasilnya urut naik. `scopeKeysFor(projects, productId, f, window)` memakai `window` hanya di cabang `default`. Perbarui komentar kepala berkas.
    - _Requirements: 98.3, 98.4, 98.5, 98.6_
  - [x] 96.5 `utils/defectRate.ts`: tambah `window: SprintWindow` di `ScopeScenarioInput`; cabang `default` `scopeProjects` = `defaultScopeProjects(projects, productId, window)`; hapus konstanta `IN_PROGRESS` lokal yang tidak terpakai.
    - _Requirements: 98.8_
  - [x] 96.6 `screens/DefectTrackerScreen.tsx`: hitung `sprintWindow` dan `windowKey`, teruskan ke `scopeKeysFor(state.projects, state.activeProductId, applied, sprintWindow)` dan `scopeScenarioCount({ ..., window: sprintWindow })` dengan dependensi memo `windowKey`. Grep pemanggil lain (mis. `SessionUiState`, `sanitizeForProduct`, `DefectFilterSheet`) dan sesuaikan bila ada. Ganti asersi `scopeKeysFor(...)` dan memo `scopeScenarioCount` di `screens/__tests__/defectTrackerScreen.test.ts` dengan asersi setara.
    - _Requirements: 98.7, 102.4_
  - [x] 96.7 Sesuaikan pemanggilan `defaultScopeKeys`, `scopeKeysFor`, `scopeProjects`, dan `scopeScenarioCount` di `utils/__tests__/defectScope.test.ts` dan `utils/__tests__/defectRate.test.ts` ke tanda tangan baru; asersi yang hanya berlaku untuk cakupan lama (hanya Approved) diganti asersi setara.
    - _Requirements: 98.3, 98.8, 102.4_
  - [ ]* 96.8 Tes unit dan tes properti cakupan di `utils/__tests__/defectScope.test.ts`: In Progress di luar sprint ikut, Completed di sprint ikut (termasuk tepat di batas), Completed di luar tidak, Draft tidak, tanpa key tidak, cabang key/project tidak dipengaruhi `window`; properti model referensi vs `defaultScopeProjects`, `defaultScopeKeys`, `scopeKeysFor` tanpa filter, dan `scopeProjects` default.
    - **Property 1: Cakupan_Bawaan sama dengan model referensi**
    - **Validates: Requirements 98.3, 98.4, 98.5, 98.8**

- [x] 97. Hitungan Kategori_Status dan rumus Defect Rate (murni, `utils/defectRate.ts`)
  - [x] 97.1 Tambah `DONE_DEFECT_JQL`, `IN_PROGRESS_DEFECT_JQL`, tipe `StatusCategoryCounts`, `CountResult`, `CategoryView`, fungsi `statusCategoryCounts(total, done, inProgress)` dan `categoryView(total, done, inProgress)`. Ubah `defectRate(total, scenarios)` (total semua status) dan `defectRateView(scenario, categories)` dengan kind `ok` memuat `total`, `open`, `inProgress`, `done`, `unresolved`, `scenarios`, `value`. `OPEN_DEFECT_JQL` dan `OpenCount` dibiarkan sampai 98.3. Perbarui komentar kepala berkas (rumus baru).
    - _Requirements: 99.1, 99.2, 99.3, 99.4, 99.6, 99.7, 99.8, 99.9, 99.10_
  - [x] 97.2 Ganti asersi `defectRate`/`defectRateView` lama di `utils/__tests__/defectRate.test.ts` (open ÷ scenario, `OpenCount`) dengan asersi setara untuk tanda tangan baru.
    - _Requirements: 99.4, 99.8, 102.4_
  - [ ]* 97.3 Tes properti `statusCategoryCounts` di `utils/__tests__/defectRate.test.ts`: masukan valid memenuhi `open + inProgress + done = total` dan `unresolved = open + inProgress`; negatif, pecahan, NaN, atau `done + inProgress > total` → null.
    - **Property 2: Hitungan kategori konsisten**
    - **Validates: Requirements 99.2, 99.3**
  - [ ]* 97.4 Tes properti `defectRateView` dan `defectRate` di `utils/__tests__/defectRate.test.ts`: `value = total / scenarios × 100` dengan field hitungan sama dengan `counts`; `scenarios` ≤ 0 atau bukan bulat → null.
    - **Property 3: Defect_Rate = total ÷ scenario × 100**
    - **Validates: Requirements 99.4, 99.8**
  - [ ]* 97.5 Tes unit di `utils/__tests__/defectRate.test.ts`: nilai konstanta JQL; A 3/51 + B 2/49 → `5,0%` (id) dan `5.0%` (en); 0 tiket → `0,0%`; `categoryView` untuk kombinasi loading/error/ok dan hitungan tidak konsisten; `noScenario`/`unlinked` diteruskan.
    - _Requirements: 99.1, 99.5, 99.6, 99.7, 99.9, 99.10_
  - [x] 97.6 Checkpoint 96–97: jalankan `npx jest --watchAll=false` untuk tes `defectScope`, `defectRate`, `sprintRange`, dan `defectTrackerScreen`; pastikan lulus, tanyakan user bila ada pertanyaan.
    - _Requirements: 102.6_

- [x] 98. Pencarian Jira di Defect Tracker
  - [x] 98.1 Tambah `chartScopeLabel(scope, projectTitle, allLabel)` di `utils/defectScope.ts` (`default` → `allLabel`, `key` → key, `project` → judul project atau key).
    - _Requirements: 100.7_
  - [x] 98.2 `screens/DefectTrackerScreen.tsx`: ganti state `openCount` dengan `doneCount` dan `inProgressCount` (`CountResult`); di efek grafik setelah `const mine = tokens.next();` jalankan `combineExtraJql(jql, DONE_DEFECT_JQL)` dan `combineExtraJql(jql, IN_PROGRESS_DEFECT_JQL)` (`startAt: 0`, `maxResults: 1`) sebelum `chartSearchInput(jql)`, tiap respons diperiksa `tokens.isCurrent(mine)`, galat → `error`, `loadedKey` hanya dari Pencarian_Grafik. Turunkan `chartTotal` dari `chart`, `categories = categoryView(...)`, `rate = defectRateView(scenarioScope, categories)`, `scopeLabel = chartScopeLabel(scope, projectTitle, t('defect.chart.scope.all'))`. Tambah prop `categories` dan `scopeLabel` di `Props` `components/defect/DefectCharts.tsx` dan tampilkan `scopeLabel` menggantikan baris `defect.chart.scopeTotal` (perombakan penuh di 99.2). Tambah kunci `defect.chart.scope.all` id dan en di `i18n/locales/defect.ts` bila belum ada.
    - _Requirements: 100.1, 100.2, 100.3, 100.4, 100.5, 100.6, 100.8, 101.1_
  - [x] 98.3 Hapus `OPEN_DEFECT_JQL` dan `OpenCount` dari `utils/defectRate.ts` dan asersinya di `utils/__tests__/defectRate.test.ts` (diganti asersi konstanta baru bila belum ada).
    - _Requirements: 99.1, 100.2, 102.4_
  - [x] 98.4 Ganti asersi Defect_Rate di `screens/__tests__/defectTrackerScreen.test.ts` dengan asersi setara: impor baru, dua pencarian `maxResults: 1` berurutan sesudah `tokens.next()` dan sebelum `chartSearchInput(jql)`, `tokens.isCurrent(mine)` di tiap respons, tanpa `OPEN_DEFECT_JQL` dan `statusCategory != Done`, `categoryView`/`defectRateView`, props `categories` dan `scopeLabel`.
    - _Requirements: 100.1, 100.2, 100.3, 100.4, 100.5, 100.6, 102.4_
  - [ ]* 98.5 Tes unit `chartScopeLabel` di `utils/__tests__/defectScope.test.ts` (tiga cabang, project tanpa judul).
    - _Requirements: 100.7_
  - [x] 98.6 Checkpoint: `npx tsc --noEmit` dan `npx jest --watchAll=false` lulus; tanyakan user bila ada pertanyaan.
    - _Requirements: 102.6_

- [x] 99. Tampilan Kartu_Grafik sesuai mockup
  - [x] 99.1 `i18n/locales/defect.ts` id dan en: `defect.chart.title` "Defect charts", `defect.chart.donutTotal`, `defect.chart.cat.open`, `defect.chart.cat.inProgress`, `defect.chart.cat.done`, `defect.chart.statusFailed`, `defect.rate.caption` baru ("{total} total defect / {n} scenario" dan "{total} total defects / {n} scenarios"), `defect.rate.unresolved`, `defect.rate.breakdown`, `defect.rate.done`; hapus `defect.chart.scopeTotal`. Set kunci id dan en identik.
    - _Requirements: 101.12, 101.13_
  - [x] 99.2 Rombak `components/defect/DefectCharts.tsx` sesuai tabel di design: header dengan `scopeLabel`, `CategoryDonut` (warna `c.warn`/`c.brand`/`c.ok`, total dan "Total" di tengah, legenda titik + label + angka tebal, cabang kosong/loading/gagal), `PriorityBars` (label dan angka di atas batang selebar kartu, track `c.neutralTile`, warna `priorityTone`), `RateCard` dengan caption `{ total, n }` dan `RateSummary` (`c.surface2`, garis `c.line`, `c.danger` dan `c.ok` tebal, Tanda_Kosong saat gagal, Skeleton saat loading), `PerDayLine` tetap di bawah, catatan batas 100 tiket tetap. Hapus `EmptyState` seluruh kartu, `StatusDonut`, dan impor `countByStatus`/`statusTone` yang tidak terpakai. Tanpa hex. Perbarui komentar kepala berkas.
    - _Requirements: 101.1, 101.2, 101.3, 101.4, 101.5, 101.6, 101.7, 101.8, 101.9, 101.10, 101.11_
  - [x] 99.3 `utils/defectCharts.ts`: hapus `countByStatus` bila grep tidak menemukan pemakai lain, beserta tesnya di `utils/__tests__/defectCharts.test.ts`; tambah contoh `countPerDay` 0 tiket menghasilkan 14 hari bernilai 0.
    - _Requirements: 101.7, 102.4_
  - [x] 99.4 Ganti asersi lama di `components/defect/__tests__/defectComponents.test.ts` (impor, `defect.chart.scopeTotal`, donat per nama status, label Priority di kiri) dan `i18n/__tests__/defectKeys.test.ts` dengan asersi setara: warna tema per bagian, `scopeLabel`, cabang `defect.chart.empty` dan `defect.chart.statusFailed`, kunci baru ada di id dan en, `defect.chart.scopeTotal` tidak ada, tanpa hex.
    - _Requirements: 101.1, 101.2, 101.3, 101.5, 101.9, 101.11, 101.12, 101.13, 102.4_
  - [x] 99.5 Checkpoint: `npx tsc --noEmit` dan `npx jest --watchAll=false` lulus; tanyakan user bila ada pertanyaan.
    - _Requirements: 102.6_

- [x] 100. Teks bantuan, README, dan verifikasi
  - [x] 100.1 Grep "defect terbuka", "open defect", dan cakupan "project In Progress" di `i18n/locales/*.ts`, `constants/coachSteps.ts`, dan `components/coach/*`; perbarui teks yang menyangkut Defect Tracker ke cakupan dan rumus baru, termasuk `defect.page.noTask` di `i18n/locales/defectTrackerPage.ts`. Berkas coach hanya dengan `str_replace`, `SCREEN_TOUR_VERSIONS` tidak naik. Sesuaikan asersi teks terkait dengan asersi setara.
    - _Requirements: 102.1, 102.4_
  - [x] 100.2 README root (`c:\Project_Hackathon_Kiro\README.md`): baris tabel "13 (Defect Rate)", catatan "Cakupan Defect Tracker" (In Progress + Done di jendela sprint Dashboard) dan "Grafik Defect" (Status dari hitungan kategori Jira, rumus total ÷ scenario × 100, tiga permintaan Jira per muat). `QAvolution/README.md`: baris modul `defectScope`, `defectRate`, `sprintRange`, dan `DefectCharts`.
    - _Requirements: 102.2_
  - [x] 100.3 Verifikasi akhir di `QAvolution`: `npx tsc --noEmit`, `npx jest --watchAll=false`, `git diff --stat` kosong untuk `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, `package*.json`, dan `versionCode` di `app.json`; `STATE_VERSION` tetap 2; grep hex dan `Alert.alert` baru di berkas yang diubah; grep kunci i18n yatim; hapus berkas TEMP.
    - _Requirements: 102.3, 102.5, 102.6_

## Task Dependency Graph

```mermaid
flowchart TD
  T96[96 Jendela sprint dan Cakupan_Bawaan] --> T98[98 Pencarian Jira]
  T97[97 Hitungan kategori dan rumus] --> T98
  T98 --> T99[99 Tampilan Kartu_Grafik]
  T99 --> T100[100 Teks bantuan, README, verifikasi]
```

```json
{
  "waves": [
    { "id": 0, "tasks": ["96.1", "97.1"] },
    { "id": 1, "tasks": ["96.2", "96.3", "96.4", "97.2"] },
    { "id": 2, "tasks": ["96.5", "97.3"] },
    { "id": 3, "tasks": ["96.6", "96.7"] },
    { "id": 4, "tasks": ["96.8", "97.4"] },
    { "id": 5, "tasks": ["97.5"] },
    { "id": 6, "tasks": ["97.6"] },
    { "id": 7, "tasks": ["98.1"] },
    { "id": 8, "tasks": ["98.2"] },
    { "id": 9, "tasks": ["98.3", "98.4", "98.5"] },
    { "id": 10, "tasks": ["98.6"] },
    { "id": 11, "tasks": ["99.1"] },
    { "id": 12, "tasks": ["99.2"] },
    { "id": 13, "tasks": ["99.3", "99.4"] },
    { "id": 14, "tasks": ["99.5"] },
    { "id": 15, "tasks": ["100.1", "100.2"] },
    { "id": 16, "tasks": ["100.3"] }
  ]
}
```

## Notes

- Sub-task bertanda `*` adalah tes baru dan boleh dilewati untuk MVP; penggantian asersi tes lama tidak opsional karena jest penuh harus lulus.
- Tes properti memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-defect-rate, Property N: <judul>`.
- Sub-task dalam satu wave tidak menulis berkas yang sama. `utils/defectRate.ts` disentuh 97.1, 96.5, dan 98.3; `utils/__tests__/defectRate.test.ts` disentuh 97.2, 97.3, 96.7, 97.4, 97.5, dan 98.3; masing-masing di wave berbeda.
- Tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, tanpa hex, tanpa `Alert.alert` baru. Berkas coach hanya diubah dengan `str_replace`.
