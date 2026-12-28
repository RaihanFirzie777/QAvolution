# Requirements Document

## Introduction

Phase 12 Enhancement Filter menyeragamkan cara membuka filter di dua layar QAvolution (Expo SDK 58, React Native 0.88, TypeScript):

1. **Tombol Filter bersama.** Komponen pil putih bergaris tepi tipis dengan ikon corong di kiri, teks "Filter", dan lencana bulat biru berisi jumlah filter aktif di kanan. Warna mengikuti tema aplikasi (terang dan gelap).
2. **Hitungan filter aktif.** Satu per field aktif. Rentang tanggal dihitung 1 walau Dari dan Sampai sama-sama diisi. Lencana disembunyikan saat hitungan 0. Pencarian nama di Workspace tidak dihitung.
3. **Kerangka sheet bersama.** Bottom sheet `DefectFilterSheet` dipecah menjadi kerangka umum (Modal, backdrop, handle, header, back sistem, area aman, batas tinggi) dan isi khusus. Kerangka dipakai Defect Tracker dan Workspace.
4. **Defect Tracker.** Tombol "Tambah Filter" selebar penuh diganti Tombol Filter rata kanan di baris paling atas konten. Baris ikut tergulir bersama konten.
5. **Workspace.** Filter Status dan Tanggal dibuat pindah ke sheet. Pencarian nama tetap di halaman. Tombol Filter sebaris dengan teks "Menampilkan x–y dari n project" di bawah pencarian.
6. **Coachmark.** Teks langkah filter di tur Workspace dan Defect Tracker menyebut tombol Filter di kanan atas tabel.

Penomoran requirement dilanjutkan dari Phase 12 Enhancement (terakhir Requirement 58). Tanpa backend dan tanpa paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

## Glossary

- **Tombol_Filter**: komponen tanpa state `components/FilterButton.tsx` dengan props `count`, `onPress`, dan `disabled`.
- **Lencana**: lingkaran kecil di kanan Tombol_Filter berisi angka Hitungan_Filter.
- **Hitungan_Filter**: jumlah filter aktif yang ditampilkan Lencana. Defect_Tracker memakai `activeFilterCount`, Workspace memakai `workspaceFilterCount`.
- **Tampilan_Tombol**: hasil fungsi murni `filterButtonView(count)` di `utils/filterCount.ts`: tampil atau tidaknya Lencana, teks Lencana, dan kunci label aksesibilitas.
- **Kerangka_Sheet**: komponen `components/FilterSheetFrame.tsx` berisi Modal transparan, backdrop, handle, header (judul dan tombol tutup), BackGuard, SafeAreaProvider, dan ScrollView berbatas tinggi.
- **Rasio_Tinggi_Sheet**: konstanta `SHEET_MAX_RATIO` 0.85, batas tinggi sheet terhadap tinggi jendela.
- **Sheet_Filter_Defect**: `components/defect/DefectFilterSheet.tsx`.
- **Sheet_Filter_Workspace**: komponen baru `components/WorkspaceFilterSheet.tsx`.
- **DefectFilters**: tipe filter Defect_Tracker di `utils/defectFilters.ts` (`dateFrom`, `dateTo`, `priority`, `status`, `demand`, `assignee`, `projectId`, `taskKey`).
- **Filter_Workspace**: state `WorkspaceFilter` (`query`, `status`, `dateFrom`, `dateTo`) di `screens/WorkspaceScreen.tsx`.
- **Draft_Workspace**: tipe `WorkspaceFilterDraft` (`status`, `dateFrom`, `dateTo`) di `utils/workspaceFilterDraft.ts`, yaitu bagian Filter_Workspace yang diubah di Sheet_Filter_Workspace.
- **Draft_Kosong**: `EMPTY_WORKSPACE_FILTER_DRAFT` = `{ status: 'all', dateFrom: null, dateTo: null }`.
- **Rentang_Tanggal_Tidak_Valid**: `isDateRangeInvalid(dateFrom, dateTo)` benar, yaitu Dari dan Sampai terisi dan Dari lebih besar dari Sampai.
- **Workspace**: layar `screens/WorkspaceScreen.tsx`.
- **Baris_Hitungan**: baris di bawah input pencarian Workspace berisi teks `ws.showing` di kiri dan Tombol_Filter di kanan.
- **Defect_Tracker**: layar `screens/DefectTrackerScreen.tsx` (tab `history`).
- **Baris_Aksi_Defect**: isi `<CoachTarget id="hist.actions">` di Defect_Tracker.
- **Berkas_Coach**: `constants/coachSteps.ts`, `utils/coachmark.ts`, `i18n/locales/coachmark.ts`, dan berkas di `components/coach/`.
- **Berkas_Terkunci**: `src/constants/theme.ts`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, `src/screens/LoginScreen.tsx`.
- **Tes_Sumber**: tes Jest yang membaca isi berkas sumber lewat `fs.readFileSync` dan memeriksa string atau pola.

## Requirements

### Requirement 59: Tombol Filter bersama

**User Story:** Sebagai tester, saya ingin tombol Filter yang sama di Workspace dan Defect Tracker dengan lencana jumlah filter aktif, supaya saya langsung tahu ada filter yang sedang berlaku.

#### Acceptance Criteria

59.1. THE Tombol_Filter SHALL menjadi komponen tanpa state dengan props `count: number`, `onPress: () => void`, dan `disabled?: boolean`.
59.2. THE Tombol_Filter SHALL menampilkan berurutan dari kiri ke kanan: ikon Ionicons `funnel-outline`, teks `t('filter.button')`, dan Lencana.
59.3. THE Tombol_Filter SHALL berbentuk pil dengan latar `c.surface`, garis tepi 1 dengan warna `c.lineStrong`, dan teks serta ikon dengan warna dari `useTheme`.
59.4. THE Tombol_Filter SHALL punya tinggi area sentuh minimal 44.
59.5. WHILE Tampilan_Tombol menyatakan Lencana tampil, THE Tombol_Filter SHALL menampilkan Lencana bulat berlatar `c.brand` berisi angka Hitungan_Filter berwarna `c.onBrand`.
59.6. WHILE Hitungan_Filter bukan bilangan bulat lebih dari 0, THE Tombol_Filter SHALL menyembunyikan Lencana.
59.7. WHILE Lencana tampil, THE Tombol_Filter SHALL memakai label aksesibilitas `t('filter.button.a11y', { n: count })` ("Filter, {n} aktif" dan "Filter, {n} active").
59.8. WHILE Lencana tersembunyi, THE Tombol_Filter SHALL memakai label aksesibilitas `t('filter.button')` ("Filter").
59.9. THE Tombol_Filter SHALL memakai `accessibilityRole="button"` dan `accessibilityState` yang memuat nilai `disabled`.
59.10. WHILE `disabled` benar, THE Tombol_Filter SHALL tampil dengan opacity 0.5 dan tidak memanggil `onPress` saat diketuk.
59.11. WHEN Tombol_Filter yang aktif diketuk, THE Tombol_Filter SHALL memanggil `onPress` satu kali.
59.12. THE kamus i18n SHALL memuat kunci `filter.button` dan `filter.button.a11y` di id dan en pada `i18n/locales/common.ts`.
59.13. FOR ALL nilai `count`, THE `filterButtonView(count)` SHALL menyatakan Lencana tampil tepat bila `count` bilangan bulat lebih dari 0, dengan teks Lencana `String(count)` dan kunci label `filter.button.a11y`, dan selain itu Lencana tersembunyi dengan kunci label `filter.button`.

### Requirement 60: Hitungan filter aktif

**User Story:** Sebagai tester, saya ingin angka di lencana sama dengan jumlah field filter yang saya isi, supaya rentang tanggal tidak terhitung dua kali.

#### Acceptance Criteria

60.1. THE `workspaceFilterCount(filter)` di `utils/filterCount.ts` SHALL menambahkan 1 bila `filter.status` bukan `'all'`.
60.2. THE `workspaceFilterCount(filter)` SHALL menambahkan 1 bila `filter.dateFrom` atau `filter.dateTo` terisi, termasuk saat keduanya terisi.
60.3. THE `workspaceFilterCount` SHALL mengabaikan teks pencarian `query`.
60.4. THE `activeFilterCount(applied)` di `utils/defectFilterPanel.ts` SHALL menambahkan 1 untuk setiap field terisi dari `projectId`, `taskKey`, `priority`, `status`, `demand`, dan `assignee`.
60.5. THE `activeFilterCount(applied)` SHALL menambahkan 1 bila `dateFrom` atau `dateTo` terisi, termasuk saat keduanya terisi.
60.6. THE `activeFilterCount` SHALL menghasilkan nilai 0 sampai 7, dan THE `workspaceFilterCount` SHALL menghasilkan nilai 0 sampai 2.
60.7. FOR ALL DefectFilters, `activeFilterCount(f) === 0` SHALL benar tepat bila `isDefaultFilters(f)` benar.
60.8. IF `filterButtonLabel` tidak lagi dipakai kode produksi di `src`, THEN THE `utils/defectFilterPanel.ts` SHALL menghapus `filterButtonLabel` beserta tesnya.
60.9. THE tes Property 16 Phase 12 Enhancement di `utils/__tests__/defectFilterPanel.test.ts` SHALL diganti asersi hitungan model baru, sedangkan asersi validasi `taskKey` di dalamnya SHALL dipertahankan.

### Requirement 61: Kerangka sheet filter bersama

**User Story:** Sebagai pengembang, saya ingin satu kerangka bottom sheet untuk semua sheet filter, supaya tampilan, penutupan, dan back sistem sama di setiap layar.

#### Acceptance Criteria

61.1. THE Kerangka_Sheet SHALL menerima props `visible: boolean`, `title: string`, `closeA11y: string`, `onClose: () => void`, dan `children: React.ReactNode`.
61.2. THE Kerangka_Sheet SHALL merender `Modal` dengan `transparent`, `animationType="slide"`, `statusBarTranslucent`, `navigationBarTranslucent`, dan `onRequestClose={onClose}`.
61.3. WHILE `visible` benar, THE Kerangka_Sheet SHALL memasang `SafeAreaProvider` beserta isi sheet dan `children`.
61.4. WHILE `visible` salah, THE Kerangka_Sheet SHALL tidak memasang isi sheet, sehingga state di dalam `children` dibuang setiap sheet ditutup.
61.5. THE isi Kerangka_Sheet SHALL memuat backdrop penuh berwarna `rgba(0,0,0,0.4)`, handle, header berisi judul `title` dan tombol tutup ikon `close` berukuran 44 x 44 dengan label aksesibilitas `closeA11y`, lalu `ScrollView` berisi `children` dengan `keyboardShouldPersistTaps="handled"`.
61.6. THE sheet di Kerangka_Sheet SHALL menempel di bawah layar dengan sudut atas membulat `radius.lg`, latar `c.surface`, tinggi maksimal tinggi jendela dikali Rasio_Tinggi_Sheet, dan ruang bawah sebesar `insets.bottom`.
61.7. WHEN backdrop atau tombol tutup diketuk, THE Kerangka_Sheet SHALL memanggil `onClose`.
61.8. WHILE isi Kerangka_Sheet terpasang, THE Kerangka_Sheet SHALL mendaftarkan entri back lewat `BackGuard` (`useBackClosable(true, onBack)`), sehingga back sistem memanggil `onClose`.
61.9. THE Sheet_Filter_Defect SHALL memakai Kerangka_Sheet dengan `title={t('defect.filter.sheetTitle')}` dan `closeA11y={t('defect.filter.close')}`, dan berkas Sheet_Filter_Defect SHALL tidak lagi memuat `Modal`, `SafeAreaProvider`, backdrop, handle, header, maupun `BackGuard` sendiri.
61.10. THE Sheet_Filter_Defect SHALL mempertahankan isi, urutan field, draft (`useState<DefectFilters>(applied)`), validasi, galat field key Jira Task, Apply (`validateFilters` lalu `onApply(normalizeDraft(draft))`), dan Reset (`onApply(defaultFilters())`) seperti sebelumnya.
61.11. THE CalendarPicker Sheet_Filter_Defect SHALL tetap dirender di dalam komponen isi sheet yang memegang draft, dengan `minDate` dan `maxDate` seperti sebelumnya.
61.12. WHILE CalendarPicker terbuka di atas sheet, WHEN back sistem ditekan, THE CalendarPicker SHALL tertutup lebih dulu dan sheet SHALL tetap terbuka.

### Requirement 62: Tombol Filter di Defect Tracker

**User Story:** Sebagai tester, saya ingin tombol Filter yang ringkas di kanan atas Defect Tracker, supaya grafik dan tabel mendapat ruang lebih dan jumlah filter aktif terlihat.

#### Acceptance Criteria

62.1. THE Baris_Aksi_Defect SHALL berupa satu `View` dengan `flexDirection: 'row'` dan `justifyContent: 'flex-end'` yang berisi tepat satu Tombol_Filter.
62.2. THE Tombol_Filter Defect_Tracker SHALL memakai `count={activeFilterCount(applied)}`, `disabled={!addFilterEnabled}`, dan `onPress={() => setFilterOpen(true)}`.
62.3. THE Defect_Tracker SHALL menghapus tombol Add Filter selebar penuh (`Button` dengan label `filterButtonLabel(...)` dan `style={{ width: '100%' }}`).
62.4. THE Baris_Aksi_Defect SHALL tetap berada di dalam `Content` sebelum `{data}` dan sesudah Notice PAT, sehingga ikut tergulir bersama konten.
62.5. THE Defect_Tracker SHALL membuka Sheet_Filter_Defect hanya dari Tombol_Filter.
62.6. THE Sheet_Filter_Defect, `addFilterEnabled = filterEnabled({ patSaved })`, dan ringkasan filter (`filterSummary`) SHALL tetap seperti sebelumnya.
62.7. IF kunci `defect.filter.add` tidak lagi dipakai di `src` (termasuk tes), THEN THE kamus i18n SHALL menghapus kunci itu dari id dan en.
62.8. THE Tes_Sumber `screens/__tests__/defectTrackerScreen.test.ts` dan `components/coach/__tests__/coachTargets.test.ts` SHALL mengganti asersi tombol Add Filter selebar penuh dengan asersi Tombol_Filter di Baris_Aksi_Defect.

### Requirement 63: Filter Workspace di sheet

**User Story:** Sebagai tester, saya ingin filter Status dan Tanggal dibuat di dalam sheet, supaya tabel project tampil lebih dekat ke atas tanpa kehilangan pencarian nama.

#### Acceptance Criteria

63.1. THE Workspace SHALL tetap menampilkan input pencarian nama di halaman, dan perubahan teks SHALL memanggil `update({ query })`.
63.2. THE Workspace SHALL menampilkan Baris_Hitungan tepat di bawah input pencarian, dengan teks `t('ws.showing', { from: range.from, to: range.to, n: shown.length })` di kiri dan Tombol_Filter di kanan.
63.3. THE Tombol_Filter Workspace SHALL memakai `count={workspaceFilterCount(filter)}` dan `onPress` yang membuka Sheet_Filter_Workspace.
63.4. THE Workspace SHALL tidak lagi menampilkan chip status, field tanggal Dari dan Sampai, `CalendarPicker`, maupun galat `ws.filter.dateInvalid` di halaman.
63.5. THE Sheet_Filter_Workspace SHALL memakai Kerangka_Sheet dengan `title={t('ws.filter.sheetTitle')}` dan `closeA11y={t('ws.filter.close')}`.
63.6. WHEN Sheet_Filter_Workspace dibuka, THE Sheet_Filter_Workspace SHALL memulai Draft_Workspace dari `status`, `dateFrom`, dan `dateTo` Filter_Workspace yang sedang diterapkan.
63.7. THE Sheet_Filter_Workspace SHALL menampilkan chip status dari `WORKSPACE_STATUS_OPTIONS` (`all`, `done`, `inProgress`, `draft`) dengan label `ws.filter.all` atau `ws.status.*` dan tone yang sama dengan tabel, di dalam `radiogroup` berlabel `ws.filter.status`.
63.8. THE Sheet_Filter_Workspace SHALL menampilkan field Dari dan Sampai di bawah label `ws.filter.created` yang membuka `CalendarPicker` dan tombol hapus tanggal berlabel `ws.filter.clearDate`, dan setiap perubahan SHALL hanya mengubah Draft_Workspace.
63.9. IF Draft_Workspace memiliki Rentang_Tanggal_Tidak_Valid, THEN THE Sheet_Filter_Workspace SHALL menampilkan `ErrorText` `ws.filter.dateInvalid` dan menonaktifkan tombol Terapkan.
63.10. WHEN tombol Terapkan (`ws.filter.apply`) diketuk dengan Draft_Workspace yang valid, THE Sheet_Filter_Workspace SHALL memanggil `onApply(draft)` lalu `onClose`.
63.11. WHEN tombol Reset (`ws.filter.reset`) diketuk, THE Sheet_Filter_Workspace SHALL memanggil `onApply` dengan Draft_Kosong lalu `onClose`.
63.12. WHEN `onApply` dipanggil, THE Workspace SHALL menerapkan Draft_Workspace lewat `update`, mempertahankan `query`, dan kembali ke halaman 1.
63.13. WHEN Sheet_Filter_Workspace ditutup lewat tombol tutup, backdrop, atau back sistem, THE Workspace SHALL mempertahankan Filter_Workspace tanpa perubahan.
63.14. WHILE hasil filter kosong, WHEN tombol `ws.resetFilters` diketuk, THE Workspace SHALL mengosongkan `query`, `status`, `dateFrom`, dan `dateTo` lalu kembali ke halaman 1.
63.15. THE Workspace SHALL mendeklarasikan state `filterOpen` sebelum setiap return bersyarat.
63.16. WHILE Sheet_Filter_Workspace terbuka, WHEN back sistem ditekan, THE Sheet_Filter_Workspace SHALL tertutup lebih dulu dan Workspace SHALL tetap tampil.
63.17. THE kamus i18n SHALL memuat kunci baru `ws.filter.sheetTitle`, `ws.filter.apply`, `ws.filter.reset`, dan `ws.filter.close` di id dan en, memakai ulang `ws.filter.status`, `ws.filter.created`, `ws.filter.from`, `ws.filter.to`, `ws.filter.all`, `ws.filter.pickDate`, `ws.filter.clearDate`, `ws.filter.dateInvalid`, dan `ws.status.*`, dan menghapus kunci `ws.*` yang tidak lagi dipakai di `src`.
63.18. FOR ALL Filter_Workspace `f` dan Draft_Workspace `d`, `applyWorkspacePatch(f, d)` SHALL mempertahankan `f.query` dan memuat `status`, `dateFrom`, serta `dateTo` dari `d`, dan `draftOf(applyWorkspacePatch(f, d))` SHALL sama dengan `d` (round-trip).
63.19. FOR ALL Filter_Workspace `f`, `applyWorkspacePatch(f, Draft_Kosong)` SHALL memiliki `workspaceFilterCount` 0 dan `query` yang sama dengan `f.query`.

### Requirement 64: Coachmark tombol Filter

**User Story:** Sebagai pengguna baru, saya ingin tur menunjukkan letak tombol Filter yang baru, supaya saya tahu di mana filter berada.

#### Acceptance Criteria

64.1. THE target coachmark `ws.projects` di Workspace SHALL tetap membungkus input pencarian, Baris_Hitungan, dan tabel project.
64.2. THE target coachmark `hist.actions` di Defect_Tracker SHALL tetap membungkus Baris_Aksi_Defect.
64.3. THE teks `coach.workspace.2.body` id dan en SHALL menyebut tombol Filter di kanan atas tabel untuk menyaring status dan tanggal dibuat.
64.4. THE teks `coach.history.2.body` id dan en SHALL menyebut tombol Filter di kanan atas tabel dan tetap menyebut tarik layar ke bawah untuk memuat ulang.
64.5. THE id langkah, `targetId`, urutan langkah, dan versi penanda tur Workspace dan Defect_Tracker SHALL tetap sama.
64.6. THE Berkas_Coach SHALL hanya diubah dengan penggantian string (`str_replace`).

### Requirement 65: Batasan, dokumentasi, dan verifikasi

**User Story:** Sebagai pemilik aplikasi, saya ingin batasan proyek tetap terjaga dan dokumentasi menjelaskan tombol Filter yang baru.

#### Acceptance Criteria

65.1. THE aplikasi SHALL mempertahankan `STATE_VERSION` 2 dan Berkas_Terkunci tanpa perubahan.
65.2. THE `package.json` dan `package-lock.json` SHALL tidak menambah dependensi baru.
65.3. THE berkas yang dibuat atau diubah di fase ini SHALL tidak memuat pemanggilan `Alert.alert`.
65.4. THE kamus i18n SHALL memuat kunci id dan en yang identik di setiap modul, dan kunci yang tidak lagi dipakai SHALL dihapus setelah dicari di seluruh `src` termasuk tes.
65.5. THE README root dan `QAvolution/README.md` SHALL menjelaskan Tombol_Filter di Workspace dan Defect_Tracker, aturan Hitungan_Filter, dan pindahnya filter Status dan Tanggal dibuat Workspace ke sheet, tanpa data dummy dan tanpa kredensial.
65.6. THE repo SHALL tidak memuat berkas sementara dan identifier rusak (`wieth`, `eashboare`, `voie`, `targetIe`).
65.7. WHEN setiap task selesai, THE proyek SHALL lulus `tsc --noEmit` tanpa galat dan jest suite yang terkait task itu SHALL lulus.

## Asumsi dan Pertanyaan Terbuka

- **A37.** Keputusan user 1=a: filter Status dan Tanggal dibuat Workspace pindah ke sheet, pencarian nama tetap di halaman dan tidak dihitung di Lencana.
- **A38.** Keputusan user 2=b: Tombol_Filter Defect_Tracker ada di baris paling atas konten, rata kanan, dan ikut tergulir. Tombol_Filter Workspace sebaris dengan teks `ws.showing` di bawah pencarian.
- **A39.** Keputusan user 3=b: satu hitungan per field aktif, rentang tanggal dihitung 1, Lencana disembunyikan saat 0.
- **A40.** Kunci `filter.button` dan `filter.button.a11y` berada di `i18n/locales/common.ts` karena dipakai lintas layar. Kunci `defect.filter.sheetTitle` dan `defect.filter.close` tetap dipakai Sheet_Filter_Defect.
- **A41.** `CalendarPicker` Workspace di dalam sheet tidak memakai `minDate` dan `maxDate`, sama seperti di halaman Workspace sebelumnya. Rentang terbalik ditangani galat dan tombol Terapkan nonaktif (63.9). Karena filter hanya diterapkan dari sheet, Filter_Workspace yang diterapkan tidak pernah berisi Rentang_Tanggal_Tidak_Valid lewat UI. `filterWorkspaceRows` tetap melewati filter tanggal bila rentang terbalik.
- **A42.** Versi penanda tur Workspace dan Defect_Tracker tidak dinaikkan (user tidak meminta tur tampil ulang). Pengguna yang sudah melihat tur tidak melihat teks baru sampai penanda tur dihapus (mis. data aplikasi dibersihkan). Bila tur perlu tampil ulang, versi penanda dinaikkan di fase lain.
- **A43.** Baris_Aksi_Defect dibungkus `CoachTarget` selebar baris, sehingga sorotan tur `hist.actions` mencakup seluruh baris, bukan hanya tombol.
- **A44.** Workspace tidak menonaktifkan Tombol_Filter. Baris_Hitungan hanya tampil bila produk aktif punya minimal satu project, sama seperti blok filter sebelumnya.
