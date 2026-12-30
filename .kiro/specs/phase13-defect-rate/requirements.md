# Requirements Document

## Introduction

Kartu "Defect charts" di Defect Tracker dirombak mengikuti mockup user, dan rumus Defect Rate diganti. Sebelumnya Defect Rate = defect terbuka ÷ scenario project In Progress, dan cakupan bawaan hanya Jira Task project In Progress. Sekarang cakupan bawaan juga memasukkan project Done yang dibuat di jendela sprint Dashboard, status dikelompokkan menurut kategori Jira (Open, In Progress, Done), dan Defect Rate = total defect semua status ÷ total scenario × 100. Penomoran Requirement melanjutkan Phase 13 Draft Redesign (terakhir 97).

Proyek: `QAvolution` (Expo SDK 58, React Native 0.88, TypeScript). Semua path berkas relatif terhadap `QAvolution/src`.

## Glossary

- **Defect_Tracker**: `screens/DefectTrackerScreen.tsx`, halaman grafik dan tabel tiket Jira.
- **Kartu_Grafik**: komponen `components/defect/DefectCharts.tsx` berjudul "Defect charts".
- **Produk_Aktif**: produk `state.activeProductId`.
- **Jira_Task_Valid**: `jiraTaskKey` project yang lolos `projectTaskKey` (`parseJiraIssueKey(key) === key`).
- **Jendela_Sprint**: `SprintWindow` Produk_Aktif. Bila `sprintRanges` Produk_Aktif berisi rentang valid, jendela = `windowFromRange(start, end)`; selain itu `computeSprintWindow(now)`. Aturan ini sama dengan Sprint Summary Dashboard.
- **Pemilih_Jendela_Sprint**: fungsi murni `sprintWindowFor(state, productId, now)` di `store/sprintRange.ts` yang menghasilkan Jendela_Sprint.
- **Cakupan_Bawaan**: project Produk_Aktif dengan Jira_Task_Valid yang berstatus `Approved` (In Progress) berapa pun tanggalnya, atau berstatus `Completed` (Done) dengan `isInSprintWindow(p.createdAt, Jendela_Sprint)` benar. Project `Draft` tidak ikut.
- **Pemilih_Cakupan**: fungsi di `utils/defectScope.ts` (`defaultScopeProjects`, `defaultScopeKeys`, `scopeKeysFor`) dan `scopeProjects` di `utils/defectRate.ts`.
- **Cakupan_Aktif**: hasil `scopeKeysFor`. Filter key Jira Task didahulukan, lalu filter Project, lalu Cakupan_Bawaan.
- **Kategori_Status**: kategori status Jira: Open (To Do), In Progress, Done.
- **Hitung_Kategori**: fungsi murni `statusCategoryCounts` dan `categoryView` di `utils/defectRate.ts`.
- **Pencarian_Grafik**: pencarian `chartSearchInput(jql)` (100 tiket terbaru) yang `total`-nya menjadi total defect dalam cakupan.
- **Pencarian_Kategori**: dua pencarian `maxResults: 1` dengan klausa `statusCategory = Done` dan `statusCategory = "In Progress"`.
- **Total_Defect**: `total` respons Pencarian_Grafik (semua status).
- **Jumlah_Scenario**: total TC project dalam cakupan (`scopeScenarioCount`).
- **Defect_Rate**: Total_Defect ÷ Jumlah_Scenario × 100, satu desimal.
- **Tanda_Kosong**: `RATE_EMPTY` (en dash, "–").
- **Label_Cakupan**: subtitle Kartu_Grafik: teks cakupan bawaan, judul project terpilih, atau key Jira Task terpilih.
- **Tes_Sumber**: tes jest yang membaca teks berkas sumber dan memeriksa isinya.

## Requirements

### Requirement 98: Jendela sprint bersama dan Cakupan_Bawaan baru

**User Story:** Sebagai QA lead, saya ingin cakupan bawaan Defect Tracker memuat project In Progress dan project Done di sprint berjalan, agar defect sprint ini tidak hilang setelah project ditandai selesai.

#### Acceptance Criteria

1. THE Pemilih_Jendela_Sprint SHALL mengembalikan `windowFromRange(start, end)` bila `sprintRangeFor(state, productId)` berisi rentang valid, dan `computeSprintWindow(now)` bila tidak ada rentang atau `productId` null.
2. THE Dashboard SHALL memakai Pemilih_Jendela_Sprint untuk Jendela_Sprint, dengan hasil sama seperti perhitungan inline sebelumnya.
3. THE Pemilih_Cakupan SHALL menghasilkan Cakupan_Bawaan sebagai project Produk_Aktif dengan Jira_Task_Valid yang berstatus `Approved`, ditambah project berstatus `Completed` yang `createdAt`-nya ada di Jendela_Sprint menurut `isInSprintWindow`.
4. THE Pemilih_Cakupan SHALL mengeluarkan project `Draft`, project tanpa Jira_Task_Valid, project produk lain, dan project `Completed` di luar Jendela_Sprint dari Cakupan_Bawaan.
5. THE `defaultScopeKeys` SHALL mengembalikan key Jira Task unik Cakupan_Bawaan, urut naik.
6. WHERE filter key Jira Task atau filter Project aktif, THE Pemilih_Cakupan SHALL memakai filter itu menggantikan Cakupan_Bawaan, dengan aturan prioritas yang sama seperti sebelumnya.
7. THE Cakupan_Aktif SHALL berlaku sama untuk Kartu_Grafik, Defect_Rate, tabel tiket, dan JQL; tiket tidak dibatasi tanggal created.
8. THE `scopeProjects` cabang `default` SHALL memakai fungsi Cakupan_Bawaan yang sama dengan `defaultScopeKeys`, sehingga Jumlah_Scenario dan JQL membaca project yang sama.

### Requirement 99: Hitungan Kategori_Status dan rumus Defect_Rate

**User Story:** Sebagai QA lead, saya ingin Defect Rate menghitung semua defect dibagi semua scenario, dan melihat pembagian Open, In Progress, Done, agar angka mengikuti rumus tim.

#### Acceptance Criteria

1. THE `utils/defectRate.ts` SHALL menyediakan `DONE_DEFECT_JQL = 'statusCategory = Done'` dan `IN_PROGRESS_DEFECT_JQL = 'statusCategory = "In Progress"'` menggantikan `OPEN_DEFECT_JQL`.
2. WHEN total, done, dan inProgress berupa bilangan bulat ≥ 0 dengan done + inProgress ≤ total, THE Hitung_Kategori SHALL mengembalikan `{ open: total − done − inProgress, inProgress, done, total, unresolved: open + inProgress }`.
3. IF salah satu masukan Hitung_Kategori bukan bilangan bulat, negatif, atau done + inProgress lebih dari total, THEN THE Hitung_Kategori SHALL mengembalikan null.
4. THE `defectRate(total, scenarios)` SHALL mengembalikan total ÷ scenarios × 100 bila scenarios bulat > 0 dan total bulat ≥ 0, selain itu null.
5. THE `formatRate` SHALL menampilkan satu desimal dengan koma untuk `id` (`5,0%`) dan titik untuk `en` (`5.0%`).
6. WHEN cakupan berisi Project A dengan 3 defect dan 51 scenario serta Project B dengan 2 defect dan 49 scenario, THE `defectRateView` SHALL menghasilkan nilai 5 (tampil `5,0%`).
7. WHEN Total_Defect 0 dan Jumlah_Scenario lebih dari 0, THE `defectRateView` SHALL menghasilkan `kind: 'ok'` dengan nilai 0.
8. THE `defectRateView` kind `ok` SHALL memuat `total`, `open`, `inProgress`, `done`, `unresolved`, `scenarios`, dan `value`.
9. IF Jumlah_Scenario `noScenario` atau `unlinked`, THEN THE `defectRateView` SHALL mengembalikan kind yang sama tanpa melihat hitungan kategori.
10. IF Pencarian_Grafik atau salah satu Pencarian_Kategori gagal, atau Hitung_Kategori mengembalikan null, THEN THE `categoryView` SHALL mengembalikan `kind: 'error'` dan `defectRateView` SHALL mengembalikan `kind: 'error'`.

### Requirement 100: Pencarian Jira di Defect_Tracker

**User Story:** Sebagai tester, saya ingin hitungan kategori dimuat bersama grafik, agar angka Status dan Defect Rate selalu dari cakupan yang sama.

#### Acceptance Criteria

1. WHEN efek grafik berjalan dengan JQL cakupan, THE Defect_Tracker SHALL menjalankan Pencarian_Grafik dan dua Pencarian_Kategori (`combineExtraJql(jql, DONE_DEFECT_JQL)` dan `combineExtraJql(jql, IN_PROGRESS_DEFECT_JQL)`, `startAt: 0`, `maxResults: 1`), total tiga permintaan per muat.
2. THE Defect_Tracker SHALL menghapus pencarian `statusCategory != Done` lama.
3. THE Pencarian_Kategori SHALL memakai token permintaan yang sama dengan Pencarian_Grafik; WHEN respons datang dengan token usang, THE Defect_Tracker SHALL mengabaikannya.
4. IF Pencarian_Kategori mengembalikan `ok: false` atau ditolak, THEN THE Defect_Tracker SHALL menyimpan kategori itu sebagai `error`, dan tabel tiket SHALL tetap dimuat.
5. THE Defect_Tracker SHALL menghitung Defect_Rate dari Total_Defect, dua hitungan Pencarian_Kategori, dan Jumlah_Scenario lewat `categoryView` dan `defectRateView`.
6. THE Defect_Tracker SHALL meneruskan `categories` dan `scopeLabel` ke Kartu_Grafik.
7. THE Label_Cakupan SHALL berisi `defect.chart.scope.all` untuk Cakupan_Bawaan, judul project untuk filter Project, dan key untuk filter key Jira Task.
8. THE Pencarian_Kategori SHALL tidak mengubah `loadedKey`; status tarik untuk refresh tetap mengikuti Pencarian_Grafik.

### Requirement 101: Tampilan Kartu_Grafik sesuai mockup

**User Story:** Sebagai tester, saya ingin kartu Defect charts sama dengan mockup, agar Status, Priority, dan Defect Rate mudah dibaca dalam satu kartu.

#### Acceptance Criteria

1. THE Kartu_Grafik SHALL menampilkan judul "Defect charts" dan Label_Cakupan sebagai subtitle, menggantikan baris `defect.chart.scopeTotal`.
2. THE bagian BY STATUS SHALL menampilkan donat tiga Kategori_Status dengan warna `c.warn` (Open), `c.brand` (In Progress), dan `c.ok` (Done), angka Total_Defect besar serta teks "Total" di tengah, dan legenda berupa titik warna, label, dan angka tebal.
3. THE bagian BY PRIORITY SHALL menampilkan label dan angka di atas batang selebar kartu, dengan track `c.neutralTile` dan warna isi dari `priorityTone`.
4. THE bagian DEFECT RATE SHALL menampilkan angka Defect_Rate besar dan teks "N total defects / M scenarios" (`defect.rate.caption`).
5. THE bagian DEFECT RATE SHALL menampilkan kotak ringkasan berlatar `c.surface2` dengan garis `c.line` berisi "X unresolved" (`c.danger`, tebal), "(a Open, b In Progress)", pemisah "•", dan "c Done" (`c.ok`, tebal).
6. THE grafik "Dibuat per hari (14 hari terakhir)" SHALL tetap tampil di bawah DEFECT RATE, dan catatan batas 100 tiket SHALL tetap tampil bila Total_Defect lebih dari 100.
7. WHEN Total_Defect 0, THE bagian BY STATUS dan BY PRIORITY SHALL menampilkan teks "Belum ada defect" (`defect.chart.empty`), DEFECT RATE SHALL menampilkan `0,0%` dengan "0 total defects / M scenarios" dan ringkasan "0 unresolved (0 Open, 0 In Progress) • 0 Done", dan grafik per hari SHALL berupa garis datar.
8. IF Defect_Rate `noScenario` atau `unlinked`, THEN THE bagian DEFECT RATE SHALL menampilkan Tanda_Kosong dengan keterangan `defect.rate.noScenario` atau `defect.rate.unlinked`.
9. IF hitungan kategori `error`, THEN THE bagian DEFECT RATE SHALL menampilkan Tanda_Kosong untuk angka dan ringkasan dengan keterangan `defect.rate.failed`, dan donat SHALL menampilkan keadaan gagal (`defect.chart.statusFailed`).
10. WHILE hitungan kategori `loading`, THE donat dan kotak ringkasan SHALL menampilkan Skeleton.
11. THE Kartu_Grafik SHALL mengambil semua warna dari tema (`c.*`), tanpa literal hex.
12. THE kunci i18n baru (`defect.chart.scope.all`, `defect.chart.donutTotal`, `defect.chart.cat.open`, `defect.chart.cat.inProgress`, `defect.chart.cat.done`, `defect.chart.statusFailed`, `defect.rate.unresolved`, `defect.rate.breakdown`, `defect.rate.done`) dan teks baru `defect.rate.caption` ("{total} total defect / {n} scenario" untuk id, "{total} total defects / {n} scenarios" untuk en) SHALL ada di id dan en dengan set kunci identik.
13. THE kunci yang tidak dipakai lagi (termasuk `defect.chart.scopeTotal`) SHALL dihapus dari id dan en.

### Requirement 102: Teks bantuan, dokumentasi, dan batasan

**User Story:** Sebagai maintainer, saya ingin teks bantuan dan README menjelaskan rumus dan cakupan baru, dan perubahan tetap dalam batasan proyek.

#### Acceptance Criteria

1. THE teks bantuan, coachmark, dan `defect.page.noTask` yang menyebut "defect terbuka" atau cakupan hanya In Progress SHALL diperbarui ke cakupan dan rumus baru; berkas coach (`constants/coachSteps.ts`, `utils/coachmark.ts`, `i18n/locales/coachmark.ts`, `components/coach/*`) hanya diubah dengan `str_replace` dan versi tur tidak naik.
2. THE README root SHALL memuat baris tabel "13 (Defect Rate)" dan catatan rumus, Cakupan_Bawaan, serta jumlah permintaan Jira per muat (tiga), dan `QAvolution/README.md` SHALL diperbarui untuk modul yang berubah.
3. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, tanpa `Alert.alert` baru, dan tanpa perubahan `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, `package*.json`, atau `versionCode` di `app.json`.
4. THE asersi Tes_Sumber lama yang tidak berlaku lagi SHALL diganti asersi setara untuk perilaku baru.
5. THE tes properti SHALL memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-defect-rate, Property N: <judul>`.
6. THE `tsc --noEmit` dan jest penuh SHALL lulus di akhir pekerjaan.
