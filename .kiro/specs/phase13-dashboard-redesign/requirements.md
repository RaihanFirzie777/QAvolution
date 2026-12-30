# Requirements Document

## Introduction

Tampilan Dashboard dirombak mengikuti mockup user: kartu Pilih Produk, baris Project Scenario, header kartu Ringkasan Sprint, baris Progres Eksekusi Sprint di kartu statistik kedua, dan entri Riwayat Terakhir. Perubahan hanya pada tampilan. Logika, data tersimpan, dan hitungan (`sprintScenarioSummary`, `recentProjects`, `quickHistory`) tidak berubah. Penomoran Requirement melanjutkan Phase 13 Defect Rate (terakhir 102).

Proyek: `QAvolution` (Expo SDK 58, React Native 0.88, TypeScript). Semua path berkas relatif terhadap `QAvolution/src`.

## Glossary

- **Dashboard**: `screens/DashboardScreen.tsx`, tab Dashboard Main Menu.
- **Kartu_Produk**: isi `<CoachTarget id="dash.product">` di Dashboard (SectionLabel, Row produk aktif, tombol Buka).
- **Tabel_Terbaru**: komponen `components/RecentProjectsTable.tsx` di bagian Project Scenario.
- **Baris_Project**: satu baris Tabel_Terbaru untuk satu project.
- **Kartu_Sprint**: Card pertama di dalam `<CoachTarget id="dash.sprint">` (nama produk, tanggal sprint, hari kerja, form atur tanggal).
- **Kartu_Statistik_TC**: Card `<Stats>` kedua di Ringkasan Sprint (Test Cases, Pass, Fail, Not yet).
- **Progres_Sprint**: blok "Progres Eksekusi Sprint" di Kartu_Statistik_TC (label, teks nilai, bar bertumpuk).
- **Riwayat_Terakhir**: daftar Quick_History Dashboard (SectionLabel `dash.historyTitle`, ScrollView, ListGroup entri `Activity`).
- **Helper_Tampilan**: modul murni `utils/dashboardView.ts` (`sprintExecution`, `formatPercent1`, `formatHistoryTime`, `historyDescriptionParts`).
- **Hitungan_Sprint**: hasil `sprintScenarioSummary(state, productId, sprintWindow)` (`testCases`, `pass`, `fail`, `blocked`, dan lainnya).
- **Executed**: jumlah TC berhasil dinilai = Pass + Fail + Blocked, sama dengan "x% executed" di Detail Project.
- **Segmen_Run**: hasil `runSegments` di `utils/projectSummary.ts` (persen Pass, Fail, Blocked; dipotong berurutan supaya jumlahnya ≤ 100).
- **Bagian_Deskripsi**: elemen `{ kind: 'bold' | 'mono' | 'plain'; text: string }` hasil `historyDescriptionParts`.
- **Pola_Status**: teks deskripsi berbentuk `Scenario "<judul>": <sisa>` dari `store/scenario.ts`.
- **Pola_Tiket**: teks deskripsi (setelah `tm`) berbentuk `<n> tiket · <KEY>`, `<n> ticket · <KEY>`, atau `<n> tickets · <KEY>` dari `store/defectActivity.ts` dan `i18n/messages.ts`.
- **Locale_UI**: `lang` dari `useI18n()` (`'id'` atau `'en'`).
- **Tes_Sumber**: tes jest yang membaca teks berkas sumber dan memeriksa isinya.
- **Berkas_Terkunci**: `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`.

## Requirements

### Requirement 103: Helper_Tampilan murni untuk Dashboard

**User Story:** Sebagai maintainer, saya ingin perhitungan dan format teks Dashboard berada di fungsi murni, agar angka progres, waktu riwayat, dan pemecahan deskripsi bisa dites tanpa merender layar.

#### Acceptance Criteria

1. THE Helper_Tampilan SHALL berupa modul `utils/dashboardView.ts` tanpa React, tanpa impor native, dan tanpa akses jaringan.
2. WHEN `sprintExecution({ pass, fail, blocked, total })` dipanggil, THE Helper_Tampilan SHALL mengembalikan `{ executed, total, percent, segments }` dengan `total` bilangan hingga ≥ 0, `executed = min(total, pass + fail + blocked)` (nilai negatif atau tidak hingga dihitung 0), `percent = executed ÷ total × 100` bila total > 0, dan `segments = runSegments({ pass, fail, blocked, total })`.
3. IF total pada `sprintExecution` bernilai 0, negatif, atau bukan bilangan hingga, THEN THE Helper_Tampilan SHALL mengembalikan `executed` 0, `total` 0, `percent` 0, dan segmen Pass, Fail, Blocked bernilai 0.
4. THE `formatPercent1(value, locale)` SHALL menghasilkan satu angka desimal diikuti `%`, dengan koma desimal untuk `id` dan titik desimal untuk `en`.
5. IF nilai `formatPercent1` bukan bilangan hingga, THEN THE Helper_Tampilan SHALL memformat nilai 0 (`0,0%` untuk `id`, `0.0%` untuk `en`).
6. WHEN `sprintExecution` menerima pass 3, fail 1, blocked 0, total 58, THE Helper_Tampilan SHALL menghasilkan executed 4, dan `formatPercent1` atas percent-nya SHALL menghasilkan `6,9%` untuk `id` dan `6.9%` untuk `en`.
7. WHEN `formatHistoryTime(iso, locale, now)` menerima ISO valid, THE Helper_Tampilan SHALL menghasilkan `<tanggal> <bulan singkat> • <HH><pemisah><mm>` menurut waktu lokal, dengan pemisah jam `.` dan nama bulan Indonesia untuk `id` (mis. `30 Des • 06.53`) serta pemisah `:` dan nama bulan Inggris untuk `en` (mis. `30 Dec • 06:53`).
8. WHEN tahun lokal ISO berbeda dari tahun lokal `now`, THE `formatHistoryTime` SHALL menyisipkan tahun empat digit sesudah nama bulan (mis. `30 Des 2024 • 06.53`); WHEN tahunnya sama, THE `formatHistoryTime` SHALL menghilangkan tahun.
9. IF ISO tidak dapat dibaca sebagai tanggal, THEN THE `formatHistoryTime` SHALL mengembalikan teks masukan apa adanya.
10. WHEN teks cocok Pola_Status, THE `historyDescriptionParts(text)` SHALL mengembalikan `[{ kind: 'bold', text: <judul> }, { kind: 'plain', text: ': <sisa>' }]`.
11. WHEN teks cocok Pola_Tiket, THE `historyDescriptionParts(text)` SHALL mengembalikan `[{ kind: 'plain', text: '<n> <tiket|ticket|tickets>' }, { kind: 'plain', text: ' • ' }, { kind: 'mono', text: '<KEY>' }]`.
12. WHEN teks tidak cocok Pola_Status maupun Pola_Tiket, THE `historyDescriptionParts(text)` SHALL mengembalikan tepat satu bagian `{ kind: 'plain', text }` dengan `text` persis sama dengan masukan.

### Requirement 104: Baris_Project di Tabel_Terbaru

**User Story:** Sebagai tester, saya ingin tiap project terbaru tampil sebagai satu baris ringkas berisi judul, waktu akses terakhir, dan status, agar judul panjang tetap terbaca tanpa kolom sempit.

#### Acceptance Criteria

1. THE Tabel_Terbaru SHALL menampilkan Baris_Project tanpa baris judul kolom dan tanpa kolom berlebar tetap.
2. THE Baris_Project SHALL menampilkan judul project dengan `Txt variant="rowTitle"` maksimal dua baris (`numberOfLines={2}`), terpotong dengan "…" bila lebih panjang.
3. WHEN `formatLastActivity` menghasilkan jam tidak kosong, THE Baris_Project SHALL menampilkan teks `dash.recent.lastLine` ("Terakhir diakses: {date} • {time}" untuk `id`, "Last accessed: {date} • {time}" untuk `en`) di bawah judul.
4. WHEN `formatLastActivity` menghasilkan jam kosong, THE Baris_Project SHALL menampilkan teks `dash.recent.lastLineDate` ("Terakhir diakses: {date}" untuk `id`, "Last accessed: {date}" untuk `en`) di bawah judul.
5. THE Baris_Project SHALL menampilkan Tag status (`STATUS_TONE`, label `ws.status.<group>`) di kanan, rata atas sejajar baris pertama judul.
6. THE Tabel_Terbaru SHALL mempertahankan `testID="recent-projects-table"`, batas `RECENT_PROJECTS_LIMIT` (3), `RECENT_ROW_PADDING` sebagai padding vertikal baris, pesan kosong `emptyText`, ketukan baris `onOpen(project)`, `accessibilityLabel` `dash.recent.rowLabel`, dan `accessibilityHint` dari `hintFor`.
7. THE Tabel_Terbaru SHALL tanpa tinggi tetap (`height:`) dan tanpa ScrollView horizontal.

### Requirement 105: Kartu_Produk dan header Kartu_Sprint

**User Story:** Sebagai tester, saya ingin kartu produk dan kartu sprint lebih ringkas, agar cara mengganti produk dan mengatur tanggal sprint langsung terlihat.

#### Acceptance Criteria

1. THE Kartu_Produk SHALL menampilkan subtitle `dash.activeProduct` dengan teks "Produk aktif • Ketuk untuk ganti" (`id`) dan "Active product • Tap to switch" (`en`).
2. THE tombol buka aplikasi di Kartu_Produk SHALL berlabel `dash.open` dengan teks "Buka App ↗" (`id`) dan "Open App ↗" (`en`), tanpa ikon tambahan, dengan `accessibilityLabel` `dash.openA11y` yang tetap.
3. THE `screens/SelectProductScreen.tsx` SHALL menampilkan penanda produk terpilih dengan teks "Produk aktif" (`id`) dan "Active product" (`en`) seperti sebelumnya.
4. THE header Kartu_Sprint SHALL menampilkan di kiri nama produk (`Txt variant="title"`), rentang tanggal sprint dengan huruf tebal, dan teks `dash.sprintDays`; dan di kanan tombol `dash.sprintSet` dengan `size="sm"`, `variant="secondary"`, tanpa ikon.
5. THE `dash.sprintDays` SHALL bernilai "{n} hari kerja (Sen–Jum, di luar libur)" (`id`) dan "{n} working days (Mon–Fri, excl. holidays)" (`en`).
6. WHILE form atur tanggal terbuka, THE Kartu_Sprint SHALL menyembunyikan tombol `dash.sprintSet`.
7. THE form atur tanggal (field mulai dan akhir, CalendarPicker, Simpan, Atur ulang, Batal) SHALL tetap sama perilakunya, dan sasaran coachmark `dash.sprint` SHALL tetap membungkus SectionLabel, Kartu_Sprint, dan dua kartu statistik.

### Requirement 106: Progres_Sprint di Kartu_Statistik_TC

**User Story:** Sebagai QA lead, saya ingin melihat progres eksekusi test case sprint dalam satu bar, agar porsi Pass, Fail, dan Blocked terlihat sekilas.

#### Acceptance Criteria

1. THE Ringkasan Sprint SHALL tetap menampilkan dua kartu `Stats` dengan item yang sama seperti sebelumnya.
2. THE Kartu_Statistik_TC SHALL menampilkan Progres_Sprint berisi label `dash.sprintProgress` ("Progres Eksekusi Sprint" untuk `id`, "Sprint Execution Progress" untuk `en`) di kiri dan teks `dash.sprintProgressValue` ("{done} / {total} ({pct})") di kanan.
3. THE Progres_Sprint SHALL mengambil `done`, `total`, dan `pct` dari `sprintExecution({ pass, fail, blocked, total: testCases })` atas Hitungan_Sprint, dengan `pct = formatPercent1(percent, Locale_UI)`.
4. WHEN Hitungan_Sprint berisi `testCases` 58 dan Executed 4, THE Progres_Sprint SHALL menampilkan "4 / 58 (6,9%)" untuk `id` dan "4 / 58 (6.9%)" untuk `en`.
5. WHEN `testCases` bernilai 0, THE Progres_Sprint SHALL menampilkan "0 / 0 (0,0%)" untuk `id` dan "0 / 0 (0.0%)" untuk `en`, dengan bar kosong.
6. THE bar Progres_Sprint SHALL berupa View bertumpuk dengan sudut membulat: segmen Pass `c.ok`, Fail `c.danger`, Blocked `c.warn` selebar Segmen_Run, dan sisa track `c.neutralTile`.
7. THE bar Progres_Sprint SHALL punya `accessibilityRole="progressbar"`, `accessibilityLabel` dari kunci `dash.sprintProgressA11y`, dan `accessibilityValue` `{ min: 0, max: 100, now: <percent dibulatkan> }`.
8. THE Progres_Sprint SHALL mengambil semua warna dari `useTheme`, tanpa literal hex atau rgba.

### Requirement 107: Entri Riwayat_Terakhir

**User Story:** Sebagai tester, saya ingin entri riwayat menampilkan jenis dan waktu dalam satu baris serta deskripsi dengan bagian penting yang ditonjolkan, agar riwayat mudah dipindai.

#### Acceptance Criteria

1. THE entri Riwayat_Terakhir SHALL menampilkan di baris pertama Tag jenis `tm(a.type)` (tone `brand`) di kiri dan `formatHistoryTime(a.createdAt, Locale_UI, now)` di kanan.
2. THE entri Riwayat_Terakhir SHALL menampilkan di baris kedua deskripsi dari `historyDescriptionParts(tm(a.description))` sebagai `Txt` bersarang: bagian `bold` dengan `font.semibold`, bagian `mono` dengan `font.mono`, dan bagian `plain` tanpa gaya tambahan.
3. THE Riwayat_Terakhir SHALL membiarkan `Activity` tersimpan (`type`, `description`, `createdAt`) tanpa perubahan.
4. THE `HISTORY_MAX_HEIGHT` SHALL dihitung ulang untuk tata letak entri baru sehingga kira-kira lima entri terlihat dan sisanya di-scroll, dengan perhitungan dicatat di komentar konstanta.
5. THE fungsi `formatTimestamp` lokal di Dashboard SHALL dihapus bila tidak lagi dipakai.
6. THE Riwayat_Terakhir SHALL mempertahankan `EmptyState` `dash.historyEmpty` saat riwayat kosong, `nestedScrollEnabled`, dan batas jumlah entri `quickHistory`.

### Requirement 108: i18n, dokumentasi, dan batasan

**User Story:** Sebagai maintainer, saya ingin semua label baru lewat i18n dan perubahan tetap dalam batasan proyek, agar dua bahasa konsisten dan tidak ada efek samping di luar Dashboard.

#### Acceptance Criteria

1. THE kunci baru dan teks yang diubah (`dash.activeProduct`, `dash.selectedProduct`, `dash.open`, `dash.sprintDays`, `dash.recent.lastLine`, `dash.recent.lastLineDate`, `dash.sprintProgress`, `dash.sprintProgressValue`, `dash.sprintProgressA11y`) SHALL ada di `i18n/locales/dashboard.ts` untuk `id` dan `en`, dengan set kunci `dash.*` id dan en identik.
2. THE kunci yang tidak lagi direferensikan (`dash.recent.colTitle`, `dash.recent.colStatus`, `dash.recent.colLast`, dan kunci lain hasil grep) SHALL dihapus dari `id` dan `en`.
3. THE sasaran coachmark Dashboard (`dash.product`, `dash.newProject`, `dash.recent`, `dash.viewAll`, `dash.sprint`) dan versi tur SHALL tidak berubah; berkas coach hanya diubah dengan `str_replace` bila diperlukan.
4. THE README root SHALL memuat baris tabel "13 (Dashboard Redesign)", dan `QAvolution/README.md` SHALL memperbarui baris `DashboardScreen`, `RecentProjectsTable`, dan menambah baris `dashboardView`.
5. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, tanpa `Alert.alert` baru, tanpa literal hex atau rgba baru, dan tanpa perubahan Berkas_Terkunci, `package*.json`, atau `versionCode` di `app.json`.
6. THE asersi Tes_Sumber lama yang tidak berlaku lagi SHALL diganti asersi setara untuk tampilan baru.
7. THE tes properti SHALL memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-dashboard-redesign, Property N: <judul>`.
8. THE `tsc --noEmit` dan jest penuh SHALL lulus di akhir pekerjaan.
