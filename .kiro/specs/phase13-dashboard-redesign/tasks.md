# Implementation Plan: Phase 13 Dashboard Redesign

## Overview

Helper tampilan murni dulu (101). Sesudahnya baris Project Scenario (102) berjalan paralel dengan kartu Pilih Produk dan header Sprint (103), lalu Progres Eksekusi Sprint (104) dan Riwayat Terakhir (105) berurutan karena 103, 104, dan 105 sama-sama menyentuh `screens/DashboardScreen.tsx` dan `i18n/locales/dashboard.ts`. Checkpoint `tsc` dan jest penuh ada di akhir 105. README dan verifikasi akhir di 106. Penomoran melanjutkan Phase 13 Defect Rate (task terakhir 100, Requirement terakhir 102). Semua path relatif terhadap `QAvolution/src` kecuali README.

Semua sub-task wajib, termasuk tes, karena proyek ini mewajibkan tes properti dan asersi setara. Jest memakai `jest-expo` tanpa pemeriksaan tipe, jadi `tsc --noEmit` diwajibkan lulus di checkpoint 105.3 dan verifikasi 106.2.

## Tasks

- [x] 101. Helper tampilan murni `utils/dashboardView.ts`
  - [x] 101.1 Buat `utils/dashboardView.ts` (tanpa React, tanpa impor native) dengan tipe `DashLocale`, `SprintExecution`, `DescriptionPart` dan fungsi `sprintExecution(counts: SummaryCounts)` (memakai `runSegments` dari `utils/projectSummary.ts`, `safe` sama aturannya, `executed` dijepit ke total, `percent` 0..100 tanpa pembulatan), `formatPercent1(value, locale)` (satu desimal, koma untuk `id`, titik untuk `en`, tidak hingga → 0), `formatHistoryTime(iso, locale, now)` (tabel bulan manual id/en, jam dan menit lokal dua digit, pemisah `.`/`:`, tahun hanya bila berbeda dari `now`, ISO rusak → teks mentah), dan `historyDescriptionParts(text)` (Pola_Status `/^Scenario "(.+)"(: [^"]*)$/s`, Pola_Tiket `/^(\d+ (?:tiket|tickets?)) · (.+)$/s` dengan pemisah tampil ` • `, selain itu satu bagian `plain` persis). Komentar kepala berkas menjelaskan aturan tiap fungsi.
    - _Requirements: 103.1, 103.2, 103.3, 103.4, 103.5, 103.7, 103.8, 103.9, 103.10, 103.11, 103.12_
  - [x] 101.2 Buat `utils/__tests__/dashboardView.test.ts` berisi tes unit: modul tidak mengimpor `react`/`react-native` (baca sumber); `sprintExecution` 3/1/0 dari 58 → executed 4, total 0 → semua 0, data tidak konsisten dijepit; `formatPercent1` `4/58×100` → `6,9%`/`6.9%`, 0 → `0,0%`/`0.0%`, 100 → `100,0%`/`100.0%`, `NaN` → `0,0%`; `formatHistoryTime` 30 Desember 06:53 tahun sama → `30 Des • 06.53`/`30 Dec • 06:53`, tahun berbeda → `30 Des 2024 • 06.53`, `'bukan tanggal'` dan `''` → apa adanya (tanggal dibangun dari komponen lokal); `historyDescriptionParts` untuk deskripsi `Update status`, `3 tiket · BRIMO-1`, `translateMessage('2 tiket · BRIMO25-41530')`, `1 ticket · X`, dan teks lain (`BRIMO-12 · Tombol tidak berfungsi`, `3 tiket`, `Scenario "": x`, `''`).
    - _Requirements: 103.1, 103.3, 103.4, 103.5, 103.6, 103.7, 103.8, 103.9, 103.10, 103.11, 103.12_
  - [x] 101.3 Tes properti di `utils/__tests__/dashboardView.test.ts` (fast-check, `numRuns` ≥ 100, tag `// Feature: phase13-dashboard-redesign, Property 1: sprintExecution konsisten`): generator pass/fail/blocked/total bulat 0..500 ditambah negatif, pecahan, `NaN`, `Infinity`; cek `0 ≤ executed ≤ total`, `0 ≤ percent ≤ 100`, `segments` sama dengan `runSegments`, jumlah segmen ≤ 100 + 1e-9, total tidak valid → semua 0, dan untuk data konsisten `executed = pass + fail + blocked`, `percent = executed / total × 100`, jumlah segmen ≈ `percent`.
    - **Property 1: sprintExecution konsisten**
    - **Validates: Requirements 103.2, 103.3**
  - [x] 101.4 Tes properti di `utils/__tests__/dashboardView.test.ts` (tag `// Feature: phase13-dashboard-redesign, Property 2: historyDescriptionParts mempertahankan isi teks`): tiga cabang generator (Pola_Status dengan judul acak termasuk tanda kutip dan `": `, Pola_Tiket dengan `n` acak, kata `tiket`/`ticket`/`tickets`, KEY tidak kosong, dan string acak yang tidak diawali `Scenario "` maupun digit); cek bagian persis sesuai design dan gabungan teks bagian sama dengan teks tampil yang diharapkan.
    - **Property 2: historyDescriptionParts mempertahankan isi teks**
    - **Validates: Requirements 103.10, 103.11, 103.12**
  - [x] 101.5 Tes properti di `utils/__tests__/dashboardView.test.ts` (tag `// Feature: phase13-dashboard-redesign, Property 3: formatHistoryTime menampilkan tahun hanya bila berbeda`): `d` dan `now` dibangun dari komponen lokal (tahun 1971..2099, sebagian `now` dipaksa tahun yang sama), locale `id`/`en`; urai hasil dengan pola `^(\d{1,2}) (\S+)(?: (\d{4}))? • (\d{2})([.:])(\d{2})$` dan cek hari, bulan dari tabel locale, jam, menit, pemisah, serta grup tahun ada jika dan hanya jika tahun berbeda.
    - **Property 3: formatHistoryTime menampilkan tahun hanya bila berbeda**
    - **Validates: Requirements 103.7, 103.8**

- [x] 102. Baris_Project di Tabel_Terbaru
  - [x] 102.1 `i18n/locales/dashboard.ts` id dan en: tambah `dash.recent.lastLine` ("Terakhir diakses: {date} • {time}" / "Last accessed: {date} • {time}") dan `dash.recent.lastLineDate` ("Terakhir diakses: {date}" / "Last accessed: {date}"); hapus `dash.recent.colTitle`, `dash.recent.colStatus`, `dash.recent.colLast` setelah grep memastikan tidak ada pemakai lain di luar `components/RecentProjectsTable.tsx` dan tes.
    - _Requirements: 104.3, 104.4, 108.1, 108.2_
  - [x] 102.2 `components/RecentProjectsTable.tsx`: hapus `headRow`, `colName`, `colStatus`, `colDate`, `COL_STATUS`, `COL_DATE`; baris = `row` (`flexDirection: 'row'`, `alignItems: 'flex-start'`, `gap: 12`, `paddingHorizontal: 14`, `paddingVertical: RECENT_ROW_PADDING`) berisi `View` `main` (`flex: 1`, `minWidth: 0`, `gap: 4`) dengan `Txt variant="rowTitle" numberOfLines={2}` judul dan `Txt variant="small" numberOfLines={1}` `lastLine` (cabang `last.time !== ''` → `dash.recent.lastLine`, selain itu `dash.recent.lastLineDate`), lalu `Tag` status di kanan. Pertahankan `testID`, `RECENT_PROJECTS_LIMIT`, `RECENT_ROW_PADDING`, `STATUS_TONE`, pesan kosong, `onOpen`, `accessibilityLabel` `dash.recent.rowLabel`, `accessibilityHint`, tanpa `height:` dan tanpa ScrollView. Perbarui komentar kepala berkas dan dokumentasi prop `emptyText`.
    - _Requirements: 104.1, 104.2, 104.3, 104.4, 104.5, 104.6, 104.7_
  - [x] 102.3 `screens/__tests__/recentProjectsDashboard.test.ts`: ganti asersi "tiga kolom Judul, Status, Terakhir diakses" dengan asersi setara (tidak ada `headRow`, `COL_STATUS`, `COL_DATE`, `t('dash.recent.col`; ada `numberOfLines={2}` pada judul, `t('dash.recent.lastLine'` dan `t('dash.recent.lastLineDate'` dengan cabang `last.time !== ''`, `alignItems: 'flex-start'` di `row`, `<Tag` sesudah blok judul; tetap tanpa ScrollView horizontal dan tanpa `height:`). Ganti daftar kunci "teks tabel" dengan `dash.recent.lastLine`, `dash.recent.lastLineDate`, `dash.recent.rowLabel`, `dash.recent.empty`, `dash.recent.noProduct`, `dash.viewAll`; tambah asersi `dash.recent.col*` tidak ada di id dan en serta `lastLine` memuat `{date}` dan `{time}` di kedua bahasa.
    - _Requirements: 104.1, 104.2, 104.3, 104.4, 104.5, 104.6, 104.7, 108.2, 108.6_

- [x] 103. Kartu_Produk dan header Kartu_Sprint
  - [x] 103.1 `i18n/locales/dashboard.ts` id dan en: `dash.activeProduct` → "Produk aktif • Ketuk untuk ganti" / "Active product • Tap to switch"; `dash.open` → "Buka App ↗" / "Open App ↗"; `dash.sprintDays` → "{n} hari kerja (Sen–Jum, di luar libur)" / "{n} working days (Mon–Fri, excl. holidays)"; tambah `dash.selectedProduct` ("Produk aktif" / "Active product"). `dash.openA11y` dan `dash.sprintSet` tetap.
    - _Requirements: 105.1, 105.2, 105.3, 105.5, 108.1_
  - [x] 103.2 `screens/DashboardScreen.tsx`: di Kartu_Produk hapus `icon="open-outline"` dari Button `dash.open` (prop lain tetap). Di Kartu_Sprint ganti isi atas dengan header baris (`flexDirection: 'row'`, `alignItems: 'flex-start'`, `gap: 12`): kiri `View` (`flex: 1`, `minWidth: 0`, `gap: 2`) berisi `Txt variant="title"` nama produk, `Txt variant="rowTitle"` rentang tanggal, `Txt variant="small"` `dash.sprintDays`; kanan `{!editing && (<Button label={t('dash.sprintSet')} variant="secondary" size="sm" onPress={openForm} />)}`. Ganti cabang `editing ? form : Button` dengan `{editing && form}`; form tidak berubah. `<CoachTarget id="dash.sprint">` tetap membungkus SectionLabel, Kartu_Sprint, dan dua kartu statistik.
    - _Requirements: 105.2, 105.4, 105.6, 105.7, 108.3_
  - [x] 103.3 `screens/SelectProductScreen.tsx`: ganti `t('dash.activeProduct')` dengan `t('dash.selectedProduct')` (satu baris, tanpa perubahan lain).
    - _Requirements: 105.3_
  - [x] 103.4 Tes: `screens/__tests__/selectProduct.test.ts` tambah asersi blok Button `dash.open` tanpa `icon=` dan `select` memakai `t('dash.selectedProduct')` (asersi lama tetap). Buat `screens/__tests__/dashboardRedesign.test.ts` (Tes_Sumber) dengan bagian header Kartu_Sprint: urutan title → tanggal → `dash.sprintDays` → `{!editing && (` → Button `dash.sprintSet` `variant="secondary"` `size="sm"`, tepat satu `t('dash.sprintSet')`, tidak ada `calendar-outline` di Button itu, form (`dash.sprintSave`, `dash.sprintReset`, `dash.sprintCancel`) di dalam `{editing && (`. `i18n/__tests__/dashboard.labels.test.ts`: nilai id/en `dash.activeProduct`, `dash.selectedProduct`, `dash.open`, `dash.sprintDays`; set kunci `dash.*` identik tetap.
    - _Requirements: 105.1, 105.2, 105.3, 105.4, 105.5, 105.6, 105.7, 108.1, 108.6_

- [x] 104. Progres_Sprint di Kartu_Statistik_TC
  - [x] 104.1 `i18n/locales/dashboard.ts` id dan en: tambah `dash.sprintProgress` ("Progres Eksekusi Sprint" / "Sprint Execution Progress"), `dash.sprintProgressValue` ("{done} / {total} ({pct})" di kedua bahasa), dan `dash.sprintProgressA11y` ("Progres eksekusi sprint: {done} dari {total} test case dieksekusi ({pct})" / "Sprint execution progress: {done} of {total} test cases executed ({pct})").
    - _Requirements: 106.2, 106.7, 108.1_
  - [x] 104.2 `screens/DashboardScreen.tsx`: impor `sprintExecution`, `formatPercent1`, `type SprintExecution` dari `../utils/dashboardView`; di `ActiveProductSections` hitung `execution = sprintExecution({ pass: counts.pass, fail: counts.fail, blocked: counts.blocked, total: counts.testCases })`; tambah fungsi komponen lokal `SprintProgress({ execution })` sesuai design (label `dash.sprintProgress` kiri, `dash.sprintProgressValue` kanan dengan `pct = formatPercent1(execution.percent, lang)`, bar View `flexDirection: 'row'`, `height: 8`, `borderRadius: 4`, `overflow: 'hidden'`, track `c.neutralTile`, segmen `c.ok`/`c.danger`/`c.warn` selebar `execution.segments`, `accessibilityRole="progressbar"`, `accessibilityLabel` `dash.sprintProgressA11y`, `accessibilityValue` `{ min: 0, max: 100, now: Math.round(execution.percent) }`); render `<SprintProgress execution={execution} />` sebelum `<Stats` di Card kedua. Kartu `Stats` pertama dan item `Stats` kedua tidak berubah. Warna hanya dari `useTheme`.
    - _Requirements: 106.1, 106.2, 106.3, 106.5, 106.6, 106.7, 106.8_
  - [x] 104.3 Tes: `screens/__tests__/dashboardRedesign.test.ts` tambah bagian Progres_Sprint (tepat dua `<Stats`, `<SprintProgress` sebelum `<Stats` kedua, `sprintExecution({` dengan `total: counts.testCases`, `formatPercent1(execution.percent, lang)`, urutan label → nilai → bar → segmen Pass/Fail/Blocked, `c.ok`, `c.danger`, `c.warn`, `c.neutralTile`, `borderRadius`, `accessibilityRole="progressbar"`, `dash.sprintProgressA11y`) dan contoh teks lewat `DICT` + helper: 3/1/0 dari 58 → "4 / 58 (6,9%)" (id) dan "4 / 58 (6.9%)" (en), total 0 → "0 / 0 (0,0%)" dan "0 / 0 (0.0%)". `i18n/__tests__/dashboard.labels.test.ts`: nilai id/en tiga kunci baru dan placeholder `{done}`, `{total}`, `{pct}` ada di kedua bahasa.
    - _Requirements: 106.1, 106.2, 106.3, 106.4, 106.5, 106.6, 106.7, 106.8, 108.1, 108.6_

- [x] 105. Riwayat_Terakhir
  - [x] 105.1 `screens/DashboardScreen.tsx`: impor `formatHistoryTime` dan `historyDescriptionParts`; di `ActiveProductSections` ambil `lang` dari `useI18n()` dan `c` dari `useTheme()`, `const now = new Date()`; tiap entri: baris pertama `View` (`flexDirection: 'row'`, `alignItems: 'center'`, `justifyContent: 'space-between'`, `gap: 8`) berisi `<Tag label={tm(a.type)} tone="brand" />` dan `<Txt variant="meta" numberOfLines={1}>{formatHistoryTime(a.createdAt, lang, now)}</Txt>`; baris kedua `<Txt variant="sub">` berisi bagian `historyDescriptionParts(tm(a.description))` (bold → `Txt variant="sub"` `fontFamily: font.semibold`, `color: c.ink`; mono → `Txt variant="sub"` `fontFamily: font.mono`; plain → teks). Ganti `HISTORY_MAX_HEIGHT` menjadi 376 dengan komentar perhitungan dari design (entri 73 = 28 + 20 + 6 + 19; 5 × 73 + 4 + 2 = 371 → 376). Hapus `formatTimestamp` dan `locale` dari destrukturisasi bila tidak dipakai lagi. `EmptyState` `dash.historyEmpty`, `nestedScrollEnabled`, dan `quickHistory` tetap. Perbarui komentar kepala berkas bila perlu.
    - _Requirements: 107.1, 107.2, 107.3, 107.4, 107.5, 107.6_
  - [x] 105.2 Tes: `screens/__tests__/dashboardRedesign.test.ts` tambah bagian Riwayat_Terakhir (`formatHistoryTime(a.createdAt, lang, now)`, Tag `tone="brand"` sebelum waktu di satu baris, `historyDescriptionParts(tm(a.description))`, `font.semibold`, `font.mono`, `HISTORY_MAX_HEIGHT = 376`, tidak ada `formatTimestamp`, `nestedScrollEnabled`, `dash.historyEmpty`) dan bagian umum: tanpa literal hex (`#[0-9a-fA-F]{3,8}\b`) dan `rgba(` di `screens/DashboardScreen.tsx` dan `components/RecentProjectsTable.tsx`, tanpa `Alert.alert`, lima `CoachTarget` Dashboard (`dash.product`, `dash.newProject`, `dash.recent`, `dash.viewAll`, `dash.sprint`) masih ada.
    - _Requirements: 106.8, 107.1, 107.2, 107.4, 107.5, 107.6, 108.3, 108.5, 108.6_
  - [x] 105.3 Checkpoint: jalankan `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`; pastikan lulus, tanyakan user bila ada pertanyaan.
    - _Requirements: 108.8_

- [x] 106. README dan verifikasi akhir
  - [x] 106.1 README root (`c:\Project_Hackathon_Kiro\README.md`): tambah baris tabel "13 (Dashboard Redesign)" sesudah "13 (Defect Rate)" (Pilih Produk dengan "Buka App ↗", baris Project Scenario tanpa kolom, header Sprint dengan tombol kecil, Progres Eksekusi Sprint = Pass + Fail + Blocked ÷ Total TC satu desimal, Riwayat Terakhir dengan waktu ringkas dan deskripsi tebal/monospace; hanya tampilan). `QAvolution/README.md`: perbarui baris `src/screens/DashboardScreen.tsx`, tambah atau perbarui baris `src/components/RecentProjectsTable.tsx`, dan tambah baris `src/utils/dashboardView.ts`.
    - _Requirements: 108.4_
  - [x] 106.2 Verifikasi akhir di `QAvolution`: `npx tsc --noEmit`; `npx jest --watchAll=false`; `git diff --stat` kosong untuk `src/constants/theme.ts`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, `src/screens/LoginScreen.tsx`, dan `package*.json`; `app.json` hanya berbeda di `versionCode`; `STATE_VERSION` tetap 2; grep hex/rgba dan `Alert.alert` baru di berkas yang diubah; grep salah ketik `wieth|eashboare|voie|targetIe` di berkas yang diubah; grep kunci `dash.*` yatim (setiap kunci di `i18n/locales/dashboard.ts` dipakai di `src` selain tes, kecuali yang dipakai lewat kunci dinamis); berkas coach tidak berubah; hapus berkas TEMP.
    - _Requirements: 108.2, 108.3, 108.5, 108.8_

## Task Dependency Graph

```mermaid
flowchart TD
  T101[101 Helper dashboardView] --> T102[102 Baris Project Scenario]
  T101 --> T103[103 Kartu Produk dan header Sprint]
  T103 --> T104[104 Progres Eksekusi Sprint]
  T104 --> T105[105 Riwayat Terakhir + checkpoint]
  T102 --> T105
  T105 --> T106[106 README dan verifikasi]
```

```json
{
  "waves": [
    { "id": 0, "tasks": ["101.1"] },
    { "id": 1, "tasks": ["101.2"] },
    { "id": 2, "tasks": ["101.3"] },
    { "id": 3, "tasks": ["101.4"] },
    { "id": 4, "tasks": ["101.5"] },
    { "id": 5, "tasks": ["102.1", "102.2", "103.2"] },
    { "id": 6, "tasks": ["102.3", "103.1"] },
    { "id": 7, "tasks": ["103.3"] },
    { "id": 8, "tasks": ["103.4"] },
    { "id": 9, "tasks": ["104.1", "104.2"] },
    { "id": 10, "tasks": ["104.3"] },
    { "id": 11, "tasks": ["105.1"] },
    { "id": 12, "tasks": ["105.2"] },
    { "id": 13, "tasks": ["105.3"] },
    { "id": 14, "tasks": ["106.1"] },
    { "id": 15, "tasks": ["106.2"] }
  ]
}
```

## Notes

- Semua sub-task wajib (tanpa `*`): tes unit, tes properti, dan penggantian asersi lama harus selesai karena jest penuh harus lulus.
- Tes properti memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-dashboard-redesign, Property N: <judul>`.
- Sub-task dalam satu wave tidak menulis berkas yang sama. `i18n/locales/dashboard.ts` disentuh 102.1 (wave 5), 103.1 (wave 6), dan 104.1 (wave 9). `screens/DashboardScreen.tsx` disentuh 103.2 (wave 5), 104.2 (wave 9), dan 105.1 (wave 11). `utils/__tests__/dashboardView.test.ts` disentuh 101.2 sampai 101.5 (wave 1 sampai 4). `screens/__tests__/dashboardRedesign.test.ts` disentuh 103.4, 104.3, dan 105.2; `i18n/__tests__/dashboard.labels.test.ts` disentuh 103.4 dan 104.3; masing-masing di wave berbeda.
- Tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, tanpa hex/rgba baru, tanpa `Alert.alert`. Berkas coach tidak perlu diubah; bila ternyata perlu, hanya dengan `str_replace` dan tanpa menaikkan versi tur. `versionCode` di `app.json` jangan disentuh.
