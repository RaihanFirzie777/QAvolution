# Design Document: Phase 9 Workspace dan Defect Tracker

## Overview

Phase 9 mengubah navigasi dan tampilan tanpa mengubah model data utama. Perubahan:

- Label tab History dan judul AppBar layar itu menjadi "Defect Tracker" (hanya kamus i18n).
- Layar Workspace menjadi ringkasan (Total Project, produk aktif) dan daftar project (nama, jumlah TC). Run dan tombol Hapus pindah ke layar Detail Project yang baru.
- Tombol back AppBar ditambahkan pada layar non-root, termasuk Langkah_OTP di `LoginScreen.tsx` (perubahan sekecil mungkin).
- Kotak OTP login dimasking.
- SnackbarProvider diangkat ke atas `RootNavigator` agar Snackbar_Logout tampil di layar login.
- Dashboard mendapat pengaturan tanggal sprint kustom per produk.
- Angka Sprint summary dihitung dari project dan run scenario, bukan dari koleksi legacy.

Desain ini memakai kode yang ada di `QAvolution/src`. Tidak ada paket baru, `STATE_VERSION` tetap 2, dan tidak ada migrasi. Satu-satunya tambahan data adalah field opsional `sprintRanges` di App_State. Logika baru berupa fungsi murni di berkas `.ts` agar dapat diuji Jest.

Istilah (Produk_Aktif, Detail_Project, Tombol_Back, Rentang_Kustom, dan lainnya) mengikuti Glossary di `requirements.md`. Desain mengikuti bagian "Keputusan Pengguna" (K1 sampai K6) di requirements. Asumsi A9 (aturan Sprint summary dari scenario) masih menunggu konfirmasi.

## Baseline Kode yang Dibaca

| Area | File dan temuan | Dampak pada desain |
|---|---|---|
| Navigasi | `navigation/MainTabNavigator.tsx` menyimpan `tab` (dashboard, workspace, history, profil) dan `flow` (overlay ScenarioFlow). Tab dirender di `renderTab`. Provider: `OverlayStackProvider > StoreProvider > SnackbarProvider > MainTabContent`. | Detail_Project ditambahkan sebagai state `viewingProjectId` di sini. SnackbarProvider dipindah keluar. |
| Back hardware | `navigation/backAction.ts` (`resolveBackAction`), listener di `MainTabNavigator`. Overlay modal memakai `useBackClosable` dari OverlayStack. | `resolveBackAction` diberi masukan `viewingProjectId` agar back menutup detail lebih dulu. |
| Label tab | `navigation/MainTabBar.tsx` memakai `t('tab.${key}')`. `i18n/locales/common.ts` memuat `tab.history` ('History', sekitar baris 28 untuk id dan 67 untuk en). | Dua string diganti. |
| Layar History | `screens/HistoryScreen.tsx`: AppBar `hist.defect.title` ("Defect") dan `DefectPlaceholder`. | Isi `DefectPlaceholder` tidak berubah. Judul AppBar `hist.defect.title` di `i18n/locales/history.ts` (id baris sekitar 33, en sekitar 74) berubah dari 'Defect' menjadi 'Defect Tracker' (K5). Menerima prop `onBack`. |
| Workspace | `screens/WorkspaceScreen.tsx`: AppBar (`ws.title`, subtitle `ws.active`), `ScenarioResultsSection`, `SectionLabel ws.projects`, `ScenarioProjectList`, `HapusDialog`, `EvidenceViewer`. | Isi dirombak. `HapusDialog` dan `EvidenceViewer` pindah ke Detail_Project. |
| Selector | `store/scenario.ts`: `scenarioTestCasesForProject`, `projectRunsNewestFirst`, `runsOfProject`. `store/deletion.ts`: `projectsNewestFirst`, `isDeleteLocked`. | Dipakai ulang. Selector ringkasan baru hanya menyusun hasilnya. |
| Run_Card | `components/RunCard.tsx` mandiri: tag produk, waktu, judul, Stats, `ConfluenceBadge`, tombol Open in Confluence atau Send/Resend, lalu `TcDropdown` per TC. | Dipakai ulang tanpa perubahan di Detail_Project. |
| AppBar | `components/ui/index.tsx`: prop `onBack` menampilkan chevron-back. Layar yang belum memakainya tercantum di bagian Tombol back. | Tidak ada komponen baru. |
| Login | `screens/LoginScreen.tsx` (`step`: `'credentials'` atau `'otp'`) adalah Phase_1_Files. `components/ui/OtpInput.tsx`: TextInput transparan di atas enam kotak, digit tampil lewat `value[i]` di `Text`. | `OtpInput.tsx` boleh diubah. `LoginScreen.tsx` boleh diubah minimal untuk back OTP (K2). Tombol "Ganti akun" sudah memanggil `setStep('credentials')`. Hash hanya ada di `src/__tests__/preservation.test.ts`. `services/overlay/__tests__/preservation.expogo.test.ts` hanya memeriksa daftar nama berkas. |
| Logout | `ProfileScreen.tsx` memanggil `onLogout`. `LogoutDialog` dibuka dari hardware back di Dashboard. Keduanya memanggil `RootNavigator.logout` (`logoutBriam`, `clearSession`, `setSession(null)`). | Satu titik untuk menampilkan Snackbar_Logout. |
| Snackbar | `components/SnackbarProvider.tsx` memakai `useTheme`, `useI18n`, `useSafeAreaInsets`, dan `utils/snackbarLayout`. Tidak mengimpor store. `useSnackbar` di luar provider tidak melakukan apa-apa. | Aman dipasang di `App.tsx` di dalam `ThemeProvider` dan `I18nProvider`. |
| App | `App.tsx`: `ThemeProvider > I18nProvider > ToastProvider > RootNavigator`. | SnackbarProvider ditambahkan di dalam `I18nProvider`. |
| Sprint | `DashboardScreen.tsx` (`ActiveProductSections`) memanggil `computeSprintWindow(new Date())` dari `utils/sprint.ts` setiap render, memformat dengan `formatSprintDate` (id-ID), dan memanggil `sprintSummary(state, productId, window)` di `store/selectors.ts`. `SPRINT_WORKING_DAYS` (14) dan `OFFICE_HOLIDAYS` ada di `constants/config.ts`. | Window dipilih dari Rentang_Kustom bila ada. Tidak ada date picker di `package.json`. `sprintSummary` lama masih dipakai `scenario.p18.test.ts` dan `selectors.p4.test.ts`, jadi tidak dihapus. |
| Penyimpanan | `services/workspaceStorage.ts` (`validateState`), `store/seed.ts` (`STATE_VERSION = 2`). | Field opsional baru harus lolos validator, dan data lama tetap termuat. |
| Tes | Jest `testMatch`: `**/src/**/__tests__/**/*.test.ts` (hanya `.ts`). `fast-check` tersedia. `src/__tests__/preservation.test.ts` mengunci hash Phase_1_Files. | Logika baru berupa fungsi murni di `.ts`. |

## Keputusan Desain

| No | Keputusan | Alasan dan alternatif |
|---|---|---|
| D1 | Label tab dan judul AppBar menjadi "Defect Tracker" (K5), hanya lewat kamus i18n (`tab.history` dan `hist.defect.title`). Kunci i18n dan kunci tab `history` di kode tidak diubah. | Mengganti nama kunci menyentuh banyak tempat tanpa manfaat. |
| D2 | Workspace difilter ke Produk_Aktif (A2). Selector `workspaceSummary(state, productId)` mengembalikan `{ total, rows }`. | Permintaan "tipe produk yang dipilih" paling cocok dengan Produk_Aktif yang sudah ada. Alternatif: filter produk lokal di Workspace. Ditolak karena menambah state baru. |
| D3 | Detail_Project dirender oleh `MainTabNavigator` lewat state `viewingProjectId` dan menggantikan konten tab Workspace selama terbuka. Bukan overlay `flow`. | Detail tetap berada di tab Workspace dan tab bar tetap tampil. Alternatif: overlay di `flow`. Ditolak karena `flow` khusus ScenarioFlow dan akan menutup tab bar. |
| D4 | Tombol Hapus dan Dialog_Hapus pindah ke Detail_Project (A3). Setelah hapus, `viewingProjectId` menjadi `null`. | Halaman utama menjadi ringkas. Aturan `isDeleteLocked` tidak berubah. |
| D5 | Komponen `ScenarioResultsSection` dan `ScenarioProjectList` tidak dihapus bila masih ada pemakai lain. Bila tidak ada pemakai lain, komponen dibiarkan dan tidak dirender. | Perubahan kecil. Menghapus berkas tidak diminta. |
| D6 | Tombol_Back layar tab non-root memanggil callback `onBack` dari `MainTabNavigator` yang mengatur `tab` ke `dashboard`. Tujuan ditentukan oleh fungsi murni `tabBackTarget(tab)` di `navigation/tabBack.ts`. | Fungsi murni dapat diuji. Dashboard menghasilkan `null` (tanpa back). |
| D7 | Back pada Layar_Scenario dan `PatGateModal` memakai callback yang sudah ada (`onClose`, `onCancel`) dan hanya menambah `onBack` ke AppBar. | Tidak ada alur baru dan tidak ada risiko perubahan data. |
| D8 | Back di Langkah_OTP dikerjakan di task 4.6 (K2). Perubahan sekecil mungkin: menambah `onBack` pada langkah `otp` yang memanggil penangan "Ganti akun" yang sudah ada. Hash `LoginScreen.tsx` diperbarui, tiga hash lain tetap. | User mengizinkan. Pembaruan hash dilakukan sadar, dengan komentar alasan di tes. Task 4.6 berada di gelombang setelah 6.4 supaya alur login dan logout diubah berurutan. |
| D9 | Masking: fungsi murni `maskOtpChar(digit)` dan `maskOtp(value)` di `utils/otpMask.ts`. `OtpInput` menampilkan hasilnya di kotak dan memasang `secureTextEntry`. Nilai asli tetap dikirim ke `onChangeText`. | Fungsi murni dapat diuji. `secureTextEntry` menyembunyikan teks di TextInput transparan. |
| D10 | SnackbarProvider dipasang di `App.tsx` di dalam `I18nProvider` dan membungkus `RootNavigator`. Pemasangan di `MainTabNavigator` dihapus. | Provider harus tetap ada saat `MainTabNavigator` dilepas ketika logout. Alternatif: memasang di `RootNavigator`. Ditolak karena `RootNavigator` sendiri perlu memanggil `useSnackbar`, sehingga provider harus berada di atasnya. |
| D11 | `logout` di `RootNavigator` memanggil `snackbar.show(t('auth.logout.success'))` setelah `clearSession` selesai dan `setSession(null)`. Bila `clearSession` melempar kesalahan, snackbar tidak ditampilkan. | Memenuhi Requirement 6.3 dan 6.4 untuk Profile dan `LogoutDialog` sekaligus. |
| D12 | Rentang_Kustom disimpan sebagai `sprintRanges?: Record<string, { start: string; end: string }>` pada App_State, dengan kunci `productId` dan nilai tanggal ISO `YYYY-MM-DD`. Field opsional, tanpa migrasi. | Tanggal kalender tanpa zona waktu menghindari pergeseran hari. Alternatif: simpan `Date` ISO penuh. Ditolak karena rawan geser zona waktu. |
| D13 | Input tanggal berupa dua `TextInput` `DD/MM/YYYY` (A7). Date picker native dicatat sebagai opsi masa depan. Antarmuka ini digantikan D18 (K7). | Tanpa paket baru dan tanpa build native. |
| D14 | Window kustom: `start` = awal hari mulai (00:00:00.000 waktu lokal), `end` = akhir hari akhir (23:59:59.999). | Hari akhir ikut terhitung penuh. |
| D15 | Hari_Kerja_Rentang dihitung dari Senin sampai Jumat, inklusif, tanpa `OFFICE_HOLIDAYS`. | Sesuai A7. Menyebut hari libur kantor di rentang bebas dianggap berlebihan. |
| D16 | Sprint_Summary dihitung dari data scenario lewat `sprintScenarioSummary` (K4, A9). Dashboard berhenti memanggil `sprintSummary` lama, fungsi itu dan tesnya tetap ada. | Setelah data dummy dihapus, angka legacy selalu 0. Alternatif: mengubah isi `sprintSummary`. Ditolak karena tes lama (`scenario.p18`, `selectors.p4`) mengunci perilakunya. |
| D17 | Aturan hitung A9: Project = `project.createdAt` dalam window. Test Case = TC milik project yang `createdAt`-nya dalam window (TC tidak punya waktu sendiri). Pass dan Fail = `results[].result` pada run dengan `finishedAt` dalam window. `null` dan `Blocked` tidak dihitung. Fungsi murni di berkas baru `store/sprintScenarioSummary.ts`. | Berkas baru menghindari bentrok dengan tes `selectors` lama. Memakai `isInSprintWindow` yang sudah ada. |

| D18 | Tanggal sprint dipilih lewat kalender JS buatan sendiri: fungsi murni `utils/calendarGrid.ts` dan komponen `components/CalendarPicker.tsx` (K7). Menggantikan antarmuka D13, sedangkan penyimpanan D12 dan validasi tidak berubah. | Tanpa build native, jalan di Expo Go, dan tidak menambah paket (Requirement 8.3). Alternatif: `@react-native-community/datetimepicker`. Ditolak karena butuh build native dan paket baru. |

## Architecture

```mermaid
flowchart TD
  App[App.tsx: Theme > I18n > Toast > SnackbarProvider] --> Root[RootNavigator]
  Root -->|tanpa sesi| Login[LoginScreen + OtpInput masking]
  Root -->|logout berhasil| Snack[Snackbar_Logout]
  Root -->|dengan sesi| Main[MainTabNavigator: OverlayStack > Store > MainTabContent]
  Main --> Dash[Dashboard: root, tanpa back]
  Main --> WS[Workspace: ringkasan + daftar]
  Main --> Def[Defect Tracker]
  Main --> Prof[Profile]
  WS -->|viewingProjectId| Detail[ProjectDetailScreen]
  Main --> Flow[ScenarioFlow overlay]
```

Alur data Workspace:

1. `WorkspaceScreen` membaca `state.activeProductId` dan memanggil `workspaceSummary(state, activeProductId)`.
2. Selector memfilter `projectsNewestFirst(state)` ke produk itu dan memetakan setiap project ke `{ id, title, tcCount }`.
3. Menekan baris memanggil `onOpenProject(id)`. `MainTabNavigator` mengisi `viewingProjectId`.
4. `renderTab` merender `ProjectDetailScreen` bila `tab === 'workspace'` dan `viewingProjectId` ada.

## Components and Interfaces

### 1. Label menu dan judul (`i18n/locales/common.ts`, `i18n/locales/history.ts`)
`tab.history` menjadi "Defect Tracker" untuk id dan en. `hist.defect.title` juga menjadi "Defect Tracker" untuk id dan en. Tidak ada perubahan lain. Pencarian di `src/**/__tests__` tidak menemukan tes yang mengacu ke teks lama 'Defect' sebagai judul, jadi tes baru cukup memeriksa nilai baru.

### 2. Workspace

`store/workspaceSummary.ts` (berkas baru, murni):

```ts
export interface WorkspaceRow { id: string; title: string; tcCount: number }
export interface WorkspaceSummary { total: number; rows: WorkspaceRow[] }
export function workspaceSummary(state: AppState, productId: string | null): WorkspaceSummary;
```

- `productId` kosong menghasilkan `{ total: 0, rows: [] }`.
- `rows` terurut sama dengan `projectsNewestFirst`, hanya project dengan `productId` sama. `total === rows.length`.
- `tcCount` = `scenarioTestCasesForProject(state, project.id).length`.

`WorkspaceScreen` menerima prop `onOpenProject(id)` dan `onBack`. Layout: `AppBar` (title `ws.title`, `onBack`), kartu ringkasan (Total_Project dan tipe Produk_Aktif), `SectionLabel ws.projects`, daftar `Baris_Project` (nama dan "N TC"). `EmptyState` untuk dua keadaan kosong: tanpa Produk_Aktif (ajakan ke Dashboard) dan tanpa project.

### 3. Detail project

`ProjectDetailScreen` (berkas baru di `screens/`), props: `projectId`, `onBack`, `onDeleted`.

- Bila project tidak ditemukan, memanggil `onBack` lewat efek dan merender `null`.
- Header: judul, tag produk, status. AppBar dengan `onBack`.
- Isi: `projectRunsNewestFirst`/`runsOfProject` menjadi `RunCard` per run. Bila kosong, `ProjectTestCaseDropdown` per TC.
- `EvidenceViewer` dipasang di layar ini, dengan state dan penangan yang sama seperti di Layar_Workspace sebelumnya.
- Tombol Hapus membuka `HapusDialog`. Bila `isDeleteLocked`, tombol nonaktif seperti perilaku saat ini. Setelah hapus berhasil: `snackbar.show(t('sc.snack.projectDeleted'))`, lalu `onDeleted()`.

`MainTabNavigator` menambah `viewingProjectId: string | null`. `resolveBackAction` (di `navigation/backAction.ts`) mendapat masukan `viewingProjectId` dan menghasilkan aksi `closeProject` sebelum aksi tab lain, tetapi setelah penutupan overlay modal. Tes `backAction` diperbarui.

### 4. Tombol back

| Layar | Berkas | Perubahan |
|---|---|---|
| Detail_Project | `ProjectDetailScreen.tsx` | `onBack` menutup detail. |
| `ScenarioRunScreen` dan notFound | `screens/scenario/ScenarioRunScreen.tsx` | Teruskan `onClose` (sudah ada di props) ke `AppBar onBack`, termasuk variasi notFound. |
| `GuidedRunScreen` | `screens/scenario/GuidedRunScreen.tsx` | `AppBar onBack` ke callback kembali yang ada. |
| Review non-Draft dan notFound | `screens/scenario/ScenarioReviewScreen.tsx` | `onBack` untuk semua variasi, bukan hanya Draft. |
| RunConfirmation semua fase | `screens/scenario/RunConfirmationScreen.tsx` | `onBack` pada fase selain review. |
| MissingProject | `screens/scenario/ScenarioFlow.tsx` | `onBack` ke `onClose` flow. |
| `PatGateModal` | `components/PatGateModal.tsx` | `onBack` memanggil penangan "Batal". |
| Tab non-root | `WorkspaceScreen`, `HistoryScreen`, `ProfileScreen` | Prop `onBack` baru dari `MainTabNavigator` memanggil `setTab('dashboard')`. |
| Langkah_OTP | `screens/LoginScreen.tsx` | `onBack` pada langkah `otp` memanggil penangan "Ganti akun" yang sudah ada (task 4.6, D8). Perubahan sekecil mungkin. |

`navigation/tabBack.ts` (murni):

```ts
export type TabKey = 'dashboard' | 'workspace' | 'history' | 'profil';
export function tabBackTarget(tab: TabKey): TabKey | null; // dashboard -> null, lainnya -> 'dashboard'
```

Dashboard tidak mendapat `onBack`. Hardware back di Dashboard tetap membuka `LogoutDialog` lewat `resolveBackAction`.

### 5. Masking OTP

`utils/otpMask.ts` (murni):

```ts
export const OTP_MASK_CHAR = '•';
export function maskOtpChar(ch: string | undefined): string; // undefined/'' -> '', selain itu OTP_MASK_CHAR
export function maskOtp(value: string): string;              // setiap karakter -> OTP_MASK_CHAR
```

`OtpInput.tsx` mengganti `value[i]` dengan `maskOtpChar(value[i])` di `Text` kotak, dan menambah `secureTextEntry` pada TextInput. `keyboardType`, `maxLength`, dan `onChangeText` tidak berubah.

### 6. Snackbar logout

- `App.tsx`: `<I18nProvider><ToastProvider><SnackbarProvider><RootNavigator/></SnackbarProvider></ToastProvider></I18nProvider>`. Urutan tepat mengikuti susunan yang ada, SnackbarProvider langsung membungkus `RootNavigator`.
- `MainTabNavigator.tsx`: hapus `SnackbarProvider` dari susunan provider dan impornya bila tidak dipakai lagi. Pemakai `useSnackbar` di bawahnya tetap berfungsi, karena provider kini ada di atas.
- `i18n/locales/auth.ts`: kunci baru `auth.logout.success`.
- `RootNavigator.logout`: setelah `clearSession` selesai dan `setSession(null)`, panggil `snackbar.show(t('auth.logout.success'))`. Dibungkus try/catch yang sudah ada: bila gagal, tidak ada snackbar.

### 7. Tanggal sprint

Fungsi murni di `utils/sprint.ts`:

```ts
export interface SprintRangeInput { start: string; end: string }          // teks DD/MM/YYYY
export type SprintRangeError = { start?: 'required' | 'invalid'; end?: 'required' | 'invalid'; order?: 'end_before_start' };
export function parseSprintDate(text: string): Date | null;                // DD/MM/YYYY ketat, tanggal kalender valid
export function formatSprintInput(d: Date): string;                         // Date -> DD/MM/YYYY
export function validateSprintRange(input: SprintRangeInput): { ok: true; start: Date; end: Date } | { ok: false; errors: SprintRangeError };
export function windowFromRange(start: Date, end: Date): SprintWindow;      // awal hari start, akhir hari end; bentuk sama dengan computeSprintWindow
export function countWorkingDays(start: Date, end: Date): number;           // Senin sampai Jumat, inklusif
```

- `parseSprintDate` menolak teks yang bukan tepat `DD/MM/YYYY`, tanggal tidak ada di kalender (misalnya 31/02/2025), dan tahun di luar 2000 sampai 2100.
- `validateSprintRange`: kosong menghasilkan `required`, tidak valid menghasilkan `invalid`, dan akhir sebelum mulai menghasilkan `order: 'end_before_start'`. Mulai sama dengan akhir valid.

Penyimpanan:

- Tipe App_State mendapat `sprintRanges?: Record<string, { start: string; end: string }>` (ISO `YYYY-MM-DD`).
- Mutasi murni di `store/` (misalnya `store/sprintRange.ts`): `setSprintRange(state, productId, start, end)`, `clearSprintRange(state, productId)`, dan `sprintRangeFor(state, productId)` yang mengembalikan rentang valid atau `null`. `StoreProvider` menyediakan aksi pembungkusnya.
- `workspaceStorage.validateState` menerima App_State tanpa `sprintRanges`. Entri yang tidak valid diabaikan oleh `sprintRangeFor` dan disaring saat dimuat, tanpa menolak seluruh state.

UI di `DashboardScreen.ActiveProductSections`:

- Window = `sprintRangeFor` ada ? `windowFromRange(...)` : `computeSprintWindow(new Date())`. Di task 7.5 `sprintSummary(state, productId, window)` tidak berubah. Task 10.3 lalu mengganti pemanggilnya (Komponen 8).
- Teks tanggal dan jumlah hari kerja: untuk Rentang_Kustom, `countWorkingDays`. Untuk Window_Otomatis, `SPRINT_WORKING_DAYS`.
- Tombol "Atur tanggal" membuka panel dengan dua `TextInput` (placeholder `DD/MM/YYYY`), pesan error per kolom, tombol Simpan dan "Atur ulang ke otomatis". Simpan dan atur ulang yang berhasil menampilkan snackbar.

#### Pemilih tanggal kalender (D18, task 11)
Fungsi murni di `utils/calendarGrid.ts` (waktu lokal, tanpa React):
```ts
export interface CalendarCell { date: Date; inMonth: boolean; isWeekend: boolean }
export function buildMonthGrid(year: number, month: number, weekStartsOn = 1): CalendarCell[][]; // 6 baris x 7 sel
export function addMonths(year: number, month: number, delta: number): { year: number; month: number };
export function monthLabel(year: number, month: number, locale: string): string;
export function isSameDay(a: Date, b: Date): boolean;
export function clampToRange(d: Date, min?: Date | null, max?: Date | null): Date;
export function toIsoDate(d: Date): string;           // Date -> YYYY-MM-DD, kompatibel dengan dateToIso
export function fromIsoDate(iso: string): Date | null; // YYYY-MM-DD -> Date lokal, kompatibel dengan isoToDate
```
- `month` berbasis 0 (seperti `Date`). Grid selalu 42 sel berurutan tanpa celah, dan baris pertama memuat tanggal 1 bulan itu.
- `CalendarPicker` (props `visible`, `value`, `minDate?`, `maxDate?`, `title`, `onSelect`, `onClose`) memakai `Modal`, `useBackClosable`, `makeStyles`, dan `useTheme`. Sel di luar `minDate`/`maxDate` dinonaktifkan. Pilihan baru berlaku setelah tombol Pilih ditekan, Batal menutup tanpa mengubah.
- Di `ActiveProductSections`, dua tombol field membuka picker. Picker tanggal akhir memakai `minDate` = tanggal mulai bila ada. Perilaku penyesuaian: memilih tanggal mulai yang setelah tanggal akhir **mengosongkan tanggal akhir** (pengguna memilih ulang), sehingga `validateSprintRange` mengembalikan `required` untuk kolom akhir sampai diisi. Nilai tidak diubah diam-diam menjadi tanggal lain.
- Teks DD/MM/YYYY dan `parseSprintDate`/`formatSprintInput` tetap ada di `utils/sprint.ts` untuk tes, tidak dipanggil UI.
- Tes: contoh dan properti fast-check (`numRuns` 100) di `utils/__tests__/calendarGrid.test.ts`, serta tes kamus id dan en. Tidak ada tes komponen React (hanya `.ts`), tampilan diverifikasi manual.

### 8. Sprint summary dari data scenario

Berkas baru `store/sprintScenarioSummary.ts` (murni):

```ts
export type SprintScenarioCounts = { projects: number; testCases: number; pass: number; fail: number };
export function sprintScenarioSummary(state: AppState, productId: string, w: SprintWindow): SprintScenarioCounts;
```

- `projects` = jumlah `state.projects` dengan `productId` sama dan `isInSprintWindow(createdAt, w)`.
- `testCases` = jumlah `state.scenarioTestCases` yang `projectId`-nya milik project terhitung di atas.
- `pass` dan `fail` = jumlah `results[].result === 'Pass'` dan `'Fail'` pada `state.projectRuns` dengan `productId` sama dan `isInSprintWindow(finishedAt, w)`. `null` dan `Blocked` tidak dihitung.
- Tanggal yang tidak terbaca tidak dihitung (perilaku `isInSprintWindow`, diperiksa di tes). State tidak diubah.

UI di `DashboardScreen.ActiveProductSections` (task 10.3): `counts = sprintScenarioSummary(...)`. Tile pertama berlabel `t('dash.statProject')` dengan nilai `counts.projects`, tile lain memakai `counts.testCases`, `counts.pass`, `counts.fail`. Kamus `dash.statProject`: id "Project", en "Projects". Kunci `dash.statRequirement` dibiarkan agar jumlah kunci id dan en tetap sama. Tes `i18n/__tests__/dashboard.labels.test.ts` diperluas: `dash.statProject` ada, tidak kosong, nilainya benar untuk id dan en.

## Data Models

```ts
// tambahan di App_State, opsional
sprintRanges?: Record<string /* productId */, { start: string; end: string }>; // ISO YYYY-MM-DD
```

Tidak ada perubahan tipe lain. `STATE_VERSION` tetap 2. Data lama tanpa `sprintRanges` termuat apa adanya.

## Correctness Properties

Property 1: Total sama dengan jumlah baris. Untuk state dan `productId` apa pun, `workspaceSummary(...).total === rows.length`.

Property 2: Filter dan urutan. Semua baris milik `productId`, dan urutannya sama dengan `projectsNewestFirst` setelah difilter. `tcCount` sama dengan `scenarioTestCasesForProject(...).length`.

Property 3: Tanpa produk aktif. `workspaceSummary(state, null)` menghasilkan `{ total: 0, rows: [] }`.

Property 4: Tujuan back tab. `tabBackTarget('dashboard') === null` dan untuk tab lain hasilnya `'dashboard'`.

Property 5: Masking. Untuk string digit apa pun, `maskOtp(v).length === v.length` dan setiap karakter sama dengan `OTP_MASK_CHAR`. `maskOtp(v)` tidak memuat digit.

Property 6: Timbal balik tanggal. Untuk tanggal valid `d`, `parseSprintDate(formatSprintInput(d))` menghasilkan tanggal kalender yang sama.

Property 7: Validasi rentang. `validateSprintRange` mengembalikan `ok` jika dan hanya jika kedua teks valid dan `end >= start`.

Property 8: Hari kerja. `countWorkingDays(a, b)` tidak negatif, tidak lebih dari jumlah hari kalender di rentang, dan sama dengan penghitungan hari satu per satu untuk `a <= b`. Untuk rentang satu hari, hasilnya 1 pada hari kerja dan 0 pada akhir pekan.

Property 9: Window kustom. `windowFromRange(s, e)` memuat `s` pada awal hari dan `e` pada akhir hari, dan `start <= end`.

Property 10: Timbal balik penyimpanan. Menyimpan lalu memuat state dengan `sprintRanges` menghasilkan rentang yang sama. `clearSprintRange` menghapus hanya produk yang dituju, dan rentang produk lain tidak berubah.

Property 11: Kompatibilitas data lama. State tanpa `sprintRanges` lolos `validateState` dan `sprintRangeFor` mengembalikan `null`. Entri tidak valid diabaikan tanpa menolak state.

Property 12: Penyaringan produk. `sprintScenarioSummary` untuk `productId` tidak berubah bila project dan run produk lain ditambah atau dihapus.

Property 13: Batas window. Project atau run tepat di `start` dan `end` terhitung, satu milidetik di luar tidak terhitung. Jumlah `pass + fail` tidak melebihi jumlah hasil bukan-`null` pada run dalam window.

Property 14: Hasil `null` dan `Blocked` tidak mengubah `pass` dan `fail`.

## Error Handling

| Keadaan | Penanganan |
|---|---|
| Project di Detail_Project tidak ditemukan | Kembali ke daftar tanpa layar kosong. |
| Tanpa Produk_Aktif | EmptyState ajakan memilih produk, Total_Project 0. |
| Tanggal sprint kosong, tidak valid, atau akhir sebelum mulai | Pesan kesalahan i18n di bawah kolom, tidak menyimpan. |
| Rentang tersimpan rusak | Diabaikan, memakai Window_Otomatis. |
| `clearSession` gagal saat logout | Tidak ada Snackbar_Logout, penanganan kesalahan logout yang ada tidak berubah. |
| Hardware back saat Detail_Project atau modal terbuka | Modal ditutup lebih dulu, lalu Detail_Project, lalu perilaku tab. |

## Testing Strategy

Hanya tes `.test.ts` yang dijalankan. Tes baru berada di `src/**/__tests__/`.

- Label tab dan judul: tes kamus id dan en untuk `tab.history` dan `hist.defect.title` bernilai "Defect Tracker", dan paritas kunci id dan en.
- `sprintScenarioSummary`: tes contoh (tanpa data, batas window, project produk lain, run dengan hasil null dan Blocked, TC milik project di luar window) dan Property 12 sampai 14 dengan fast-check. Tes kamus `dash.statProject`.
- `workspaceSummary`: tes contoh (tanpa produk, produk tanpa project, banyak project, urutan) dan properti 1 sampai 3 dengan fast-check.
- `tabBackTarget`: tes contoh dan Property 4. `resolveBackAction`: tes untuk `viewingProjectId`.
- `otpMask`: tes contoh dan Property 5.
- Kamus `auth.logout.success`: tes kunci ada dan tidak kosong untuk id dan en.
- `utils/sprint.ts`: tes contoh (31/02, 29/02 tahun kabisat, format salah, akhir sebelum mulai, mulai sama dengan akhir, akhir pekan) dan Property 6 sampai 9.
- Penyimpanan: Property 10 dan 11, termasuk state lama dan entri rusak.
- Tidak ada tes komponen React (hanya `.ts`). Tampilan diverifikasi manual (task 9).

## Dampak pada Tes dan Kode yang Ada

- Tes yang mengecek label tab "History" harus diperbarui. Cari dengan pencarian teks `'History'` di `src/**/__tests__/`.
- Tes `backAction` ada yang perlu ditambah, tes lama tidak dilemahkan.
- `preservation.test.ts`: hanya nilai hash `screens/LoginScreen.tsx` yang diperbarui di task 4.6, disertai komentar alasan. Tiga hash lain tidak berubah. Cara hitung hash: SHA-256 byte berkas dengan CRLF dinormalkan ke LF, sama dengan fungsi `sha256` di tes itu.
- `sprintSummary` lama dan tesnya (`scenario.p18.test.ts`, `selectors.p4.test.ts`) tetap ada dan tidak diubah.
- `ScenarioResultsSection` dan `ScenarioProjectList` tetap ada di kode, tidak lagi dirender di Layar_Workspace.

## Requirement Traceability (ringkas)

| Requirement | Bagian desain |
|---|---|
| 1 | Komponen 1, D1, tes kamus |
| 2 | Komponen 2, D2, D5, Property 1 sampai 3 |
| 3 | Komponen 3, D3, D4 |
| 4 | Komponen 4, D6, D7, D8, Property 4 |
| 5 | Komponen 5, D9, Property 5 |
| 6 | Komponen 6, D10, D11 |
| 7 | Komponen 7 dan 8, D12 sampai D18, Property 6 sampai 14 |
| 8 | Overview, Dampak pada Tes dan Kode yang Ada |
