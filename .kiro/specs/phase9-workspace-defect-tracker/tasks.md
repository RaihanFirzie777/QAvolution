# Implementation Plan: Phase 9 Workspace dan Defect Tracker

## Overview

Rencana ini menerapkan `requirements.md` dan `design.md` pada kode `QAvolution/src`. Urutan kerja: label menu dan judul, selector dan layar Workspace baru, layar Detail Project, tombol back (termasuk Langkah_OTP), masking OTP, snackbar logout, tanggal sprint kustom, Sprint summary dari data scenario, checkpoint, lalu verifikasi manual di perangkat.

Path file di task ini relatif terhadap `c:\Project_Hackathon_Kiro\QAvolution\src` kecuali ditulis lain. Task tes tidak diberi tanda `*`. Task dengan "(manual)" dikerjakan manusia di perangkat. Semua task daun masuk Task Dependency Graph tepat satu kali. Asumsi A9 (aturan Sprint summary) menunggu konfirmasi, tetapi task 10 sudah boleh dikerjakan dengan aturan itu sebagai nilai bawaan.

Batasan: tidak ada paket baru. Tiga Phase_1_Files (`services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`) tidak diubah. `screens/LoginScreen.tsx` hanya diubah di task 4.6, sekecil mungkin, dan hanya hash `LoginScreen.tsx` di `preservation.test.ts` yang diperbarui. `STATE_VERSION` tetap 2 tanpa migrasi. Logika baru berupa fungsi murni di berkas `.ts` karena hanya tes `.test.ts` yang dijalankan Jest. Setiap task agent menutup dengan perintah: jalankan `node node_modules/typescript/bin/tsc --noEmit` dan `npx jest` untuk berkas terkait di folder `QAvolution`.

Berkas yang disentuh lebih dari satu task diberi urutan lewat `_Depends on:_` dan berada di gelombang berbeda: `i18n/locales/workspace.ts` (2.3, 3.1), `navigation/MainTabNavigator.tsx` (3.3, 4.5, 6.1), `screens/WorkspaceScreen.tsx` (2.3, 4.5), `screens/scenario/ScenarioFlow.tsx` (4.1), `App.tsx` (6.1), `navigation/RootNavigator.tsx` (6.4), `screens/DashboardScreen.tsx` dan `i18n/locales/dashboard.ts` (7.5, 10.3), `i18n/locales/common.ts` (1.1), `i18n/locales/history.ts` (1.2), `i18n/locales/auth.ts` (6.2), `screens/LoginScreen.tsx` dan `src/__tests__/preservation.test.ts` (4.6, setelah 6.4).

Lima butir tambahan (K8, Requirement 9 sampai 13) dikerjakan di task 12 sampai 18, dengan urutan: simpan ke Draft (12), status Workspace (13), judul menu (14), sesi habis (15), logout saat kill (16), checkpoint (17), dan verifikasi manual terpisah (18, tidak digabung ke task 9 karena task 9 memverifikasi Requirement 1 sampai 7 dan sudah menunggu giliran manusia). Asumsi A10 sampai A14 sudah dikonfirmasi dan Q5 sampai Q9 sudah dijawab (K9). Task 12 sampai 16 mengikuti jawaban itu, termasuk penundaan sesi selama langkah run di task 15. Perubahan sesi hanya di `navigation/RootNavigator.tsx` dan berkas baru; `utils/tokenStorage.ts`, `services/briam.ts`, `constants/theme.ts`, dan `screens/LoginScreen.tsx` tidak boleh diubah.

Berkas yang disentuh lebih dari satu task di task 12 sampai 16 diberi urutan lewat `_Depends on:_` dan berada di gelombang berbeda: `screens/scenario/ScenarioFlow.tsx` (12.2, 12.3, 15.4), `screens/scenario/ScenarioImportScreen.tsx` (12.3, 15.4), `navigation/RootNavigator.tsx` (15.5, 16.1). Berkas lain di task ini hanya disentuh satu task: `i18n/locales/scenario.ts` (12.1), `i18n/locales/workspace.ts` dan `screens/WorkspaceScreen.tsx` (13.2), `i18n/locales/dashboard.ts` (14.1), `i18n/locales/auth.ts` (15.5), `screens/ProjectDetailScreen.tsx` dan `navigation/MainTabNavigator.tsx` (12.4).

## Tasks

- [x] 1. Label menu dan judul Defect Tracker
  - Mengganti label tab `history` dan judul AppBar layar itu menjadi "Defect Tracker" untuk id dan en, lewat kamus i18n saja.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - _Design: 1. Label menu dan judul, D1_
  - [x] 1.1 Ubah `tab.history` di i18n/locales/common.ts menjadi "Defect Tracker" untuk id dan en
    - Ganti nilai 'History' pada kunci `tab.history` di blok id (sekitar baris 28) dan blok en (sekitar baris 67). Jangan ubah kunci dan jangan ubah `HistoryScreen.tsx`.
    - Cari tes lama yang mengecek teks 'History' dengan pencarian di src/**/__tests__/ dan perbarui nilainya tanpa melemahkan tes.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
    - _Design: 1. Label menu dan judul, D1_
  - [x] 1.2 Ubah `hist.defect.title` di i18n/locales/history.ts menjadi "Defect Tracker" untuk id dan en
    - Ganti 'Defect' pada kunci `hist.defect.title` di blok id (sekitar baris 33) dan blok en (sekitar baris 74). Jangan ubah kunci lain dan jangan ubah `HistoryScreen.tsx`.
    - Cari tes yang mengacu ke teks lama dengan pencarian 'Defect' di src/**/__tests__/ dan src/i18n/__tests__/. Pencarian saat spec ditulis tidak menemukan tes yang mengacu ke judul 'Defect', jadi bila tetap tidak ada, catat hasilnya. Bila ada, perbarui tanpa melemahkan tes.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 1.3, 1.5_
    - _Design: 1. Label menu dan judul, D1_
  - [x] 1.3 Tes kamus label tab dan judul di QAvolution/src/i18n/__tests__/tabLabel.test.ts
    - `tab.history` dan `hist.defect.title` bernilai "Defect Tracker" untuk id dan en, dan kunci tab lain (`tab.dashboard`, `tab.workspace`, `tab.profil`) tidak berubah.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 1.1, 1.2_
    - _Requirements: 1.1, 1.2, 1.4, 1.5_
    - _Design: Testing Strategy_
- [x] 2. Workspace baru: ringkasan dan daftar project
  - Selector murni untuk Total Project dan baris project, lalu layar Workspace yang ringkas.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9_
  - _Design: 2. Workspace, D2, D5, Property 1, Property 2, Property 3_
  - [x] 2.1 Tulis store/workspaceSummary.ts: fungsi workspaceSummary(state, productId)
    - Kembalikan `{ total, rows }` dengan `rows` berisi `{ id, title, tcCount }`. Filter `projectsNewestFirst(state)` ke `productId`, pertahankan urutan terbaru dulu, dan isi `tcCount` dari `scenarioTestCasesForProject(state, id).length`. `productId` kosong menghasilkan `{ total: 0, rows: [] }`. `total` sama dengan `rows.length`.
    - Pakai ulang selector yang ada. Jangan salin logika urutan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6_
    - _Design: 2. Workspace, D2_
  - [x] 2.2 Tes workspaceSummary di QAvolution/src/store/__tests__/workspaceSummary.test.ts
    - Contoh: tanpa produk aktif, produk tanpa project, beberapa project dengan jumlah TC berbeda, urutan terbaru dulu, project produk lain tidak ikut.
    - Property 1, 2, dan 3 dengan fast-check.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 2.1_
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6_
    - _Design: Property 1, Property 2, Property 3_
  - [x] 2.3 Ubah screens/WorkspaceScreen.tsx dan i18n/locales/workspace.ts untuk halaman ringkas
    - Layar menampilkan AppBar (`ws.title`), kartu ringkasan berisi Total Project dan tipe Produk_Aktif, `SectionLabel ws.projects`, lalu satu baris per project (nama dan "N TC"). Prop baru `onOpenProject(id)` dipanggil saat baris ditekan.
    - `EmptyState` untuk dua keadaan: tanpa Produk_Aktif (ajakan memilih produk di Dashboard, Total Project 0, tanpa daftar) dan Produk_Aktif tanpa project.
    - Hapus `ScenarioResultsSection`, `ScenarioProjectList`, `HapusDialog`, dan `EvidenceViewer` dari layar ini. Jangan hapus berkas komponennya. Hapus impor yang tidak terpakai.
    - Tambah kunci i18n baru untuk id dan en dengan jumlah kunci sama. Layar ini sementara belum memakai `onBack` (task 4.5).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 2.1_
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 2.8, 2.9_
    - _Design: 2. Workspace, D2, D5_

- [x] 3. Detail project
  - Layar baru yang menampilkan run project sebagai Run_Card, daftar TC, dan tombol Hapus, lalu navigasinya.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11_
  - _Design: 3. Detail project, D3, D4_
  - [x] 3.1 Tulis screens/ProjectDetailScreen.tsx: header, Run_Card per run, daftar TC, dan EvidenceViewer
    - Props: `projectId`, `onBack`, `onDeleted`. AppBar dengan `onBack` dan judul project. Header berisi judul, tag produk, dan status.
    - Run via `projectRunsNewestFirst` atau `runsOfProject`, satu `RunCard` per run tanpa mengubah `RunCard`. Bila belum ada run, `ProjectTestCaseDropdown` per TC.
    - `EvidenceViewer` dengan state dan penangan yang sama seperti `WorkspaceScreen` sebelum task 2.3 (lihat riwayat git bila perlu). Bila project tidak ditemukan, panggil `onBack` lewat efek dan render `null`.
    - Tambah kunci i18n baru di i18n/locales/workspace.ts untuk id dan en.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 2.3_
    - _Requirements: 3.2, 3.3, 3.4, 3.8, 3.10, 3.11, 4.1, 4.4_
    - _Design: 3. Detail project_
  - [x] 3.2 Pindahkan tombol Hapus ke screens/ProjectDetailScreen.tsx dengan HapusDialog
    - Tombol Hapus membuka `HapusDialog` yang sudah ada. Project_Terkunci (`isDeleteLocked`) tidak dapat dihapus, dengan perilaku nonaktif yang sama seperti kartu project sebelumnya.
    - Setelah hapus berhasil: `snackbar.show(t('sc.snack.projectDeleted'))`, lalu `onDeleted()`. Pakai aksi hapus store yang sudah dipakai kartu project sebelumnya, jangan tulis logika hapus baru.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 3.1_
    - _Requirements: 3.5, 3.6, 3.7_
    - _Design: D4_
  - [x] 3.3 Tambah state viewingProjectId dan back hardware di navigation/MainTabNavigator.tsx dan navigation/backAction.ts
    - `MainTabNavigator` menyimpan `viewingProjectId` dan meneruskan `onOpenProject` ke `WorkspaceScreen`. `renderTab` merender `ProjectDetailScreen` bila tab `workspace` dan `viewingProjectId` ada. `onBack` dan `onDeleted` mengosongkan `viewingProjectId`. Pindah tab juga mengosongkan `viewingProjectId`.
    - `resolveBackAction` menerima `viewingProjectId` dan menghasilkan aksi `closeProject` setelah penutupan overlay modal dan sebelum aksi tab. Tidak membuka dialog logout dan tidak berpindah tab saat detail terbuka. Pertahankan perilaku hardware back lain.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 2.3, 3.2_
    - _Requirements: 3.1, 3.9, 3.10, 4.4_
    - _Design: 3. Detail project, D3_
  - [x] 3.4 Perbarui tes backAction di QAvolution/src/navigation/__tests__/ (berkas tes `backAction` yang ada)
    - Tambah kasus: detail terbuka menghasilkan `closeProject`, overlay modal menang atas `closeProject`, tanpa detail perilaku lama tidak berubah, dan Dashboard tetap membuka dialog logout. Tes lama tidak dilemahkan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 3.3_
    - _Requirements: 3.9, 4.3_
    - _Design: Testing Strategy_

- [x] 4. Tombol back di pojok kiri atas
  - Menambah `onBack` pada AppBar layar non-root dan menentukan tujuan back layar tab.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9_
  - _Design: 4. Tombol back, D6, D7, D8, Property 4_
  - [x] 4.1 Tambah onBack pada AppBar Layar_Scenario di screens/scenario/
    - `ScenarioRunScreen.tsx` (termasuk variasi notFound): teruskan `onClose` yang sudah ada ke `AppBar onBack`. `GuidedRunScreen.tsx`: `onBack` ke callback kembali yang ada. `ScenarioReviewScreen.tsx`: `onBack` juga untuk project non-Draft dan variasi notFound. `RunConfirmationScreen.tsx`: `onBack` pada semua fase. `ScenarioFlow.tsx`: `onBack` pada `MissingProject` ke `onClose` flow.
    - Pakai callback yang sudah ada, jangan buat alur baru dan jangan hapus data run di luar perilaku `onClose` yang ada. Jangan ubah `NewProjectScreen`, `ScenarioImportScreen`, `ScenarioEditorScreen`, dan Review Draft.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 4.1, 4.5, 4.7, 4.9_
    - _Design: 4. Tombol back, D7_
  - [x] 4.2 Tambah onBack pada AppBar di components/PatGateModal.tsx
    - `onBack` memanggil penangan yang sama dengan tombol "Batal". Jangan ubah perilaku `secureTextEntry` OTP PAT.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 4.1, 4.6, 5.5_
    - _Design: 4. Tombol back, D7_
  - [x] 4.3 Tulis navigation/tabBack.ts: tipe TabKey dan fungsi tabBackTarget(tab)
    - `tabBackTarget('dashboard')` menghasilkan `null`, tab lain menghasilkan `'dashboard'`. Pakai tipe tab yang sudah ada bila `MainTabNavigator` mengekspornya, bila tidak definisikan `TabKey` di berkas ini.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 4.2, 4.3_
    - _Design: 4. Tombol back, D6, Property 4_
  - [x] 4.4 Tes tabBackTarget di QAvolution/src/navigation/__tests__/tabBack.test.ts
    - Contoh untuk empat tab dan Property 4 dengan fast-check.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 4.3_
    - _Requirements: 4.2, 4.3_
    - _Design: Property 4_
  - [x] 4.5 Hubungkan back layar tab ke Dashboard di WorkspaceScreen.tsx, HistoryScreen.tsx, ProfileScreen.tsx, dan MainTabNavigator.tsx
    - Tiga layar menerima prop `onBack` dan meneruskannya ke `AppBar`. `MainTabNavigator` memberi `onBack` yang memanggil `setTab(tabBackTarget(tab))` bila hasilnya bukan `null`. Dashboard tidak diberi `onBack`.
    - Pada tab Workspace, `onBack` AppBar di daftar menuju Dashboard, sedangkan di Detail_Project `onBack` menuju daftar (task 3.3). Isi `HistoryScreen` tidak berubah.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 2.3, 3.3, 4.3_
    - _Requirements: 4.2, 4.3, 4.9_
    - _Design: 4. Tombol back, D6_
  - [x] 4.6 Tombol back di Langkah_OTP pada screens/LoginScreen.tsx dan pembaruan hash di src/__tests__/preservation.test.ts
    - Tambah `onBack` (AppBar atau tombol back) pada langkah `otp` yang memanggil penangan "Ganti akun" yang sudah ada (`setStep('credentials')` dan pembersihan state yang sama). Perubahan di `LoginScreen.tsx` harus sekecil mungkin: jangan rapikan, ganti nama, atau ubah logika login, BRIAM, dan sesi. Pakai kunci i18n yang sudah ada bila cukup. Bila perlu kunci baru, tambahkan di i18n/locales/auth.ts untuk id dan en (6.2 sudah selesai di gelombang sebelumnya).
    - Perbarui hash di `src/__tests__/preservation.test.ts` untuk `'screens/LoginScreen.tsx'` saja. Hitung SHA-256 byte berkas dengan CRLF dinormalkan ke LF (sama dengan fungsi `sha256` di tes itu), lalu ganti nilai heksadesimal di `PHASE1_FILE_HASHES` dan tambahkan komentar alasan: "Intentional change requested by the user: Phase 9 tombol back Langkah_OTP". Hash `services/briam.ts`, `utils/tokenStorage.ts`, dan `constants/theme.ts` tidak berubah.
    - Periksa `src/services/overlay/__tests__/preservation.expogo.test.ts`: tes itu hanya memeriksa daftar nama keempat berkas, jadi tidak perlu diubah. Jalankan `npx jest` untuk kedua tes preservation.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 6.4_
    - _Requirements: 4.8, 8.2_
    - _Design: D8_
- [x] 5. Masking OTP
  - Kotak OTP menampilkan "•" dan memakai `secureTextEntry`.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
  - _Design: 5. Masking OTP, D9, Property 5_
  - [x] 5.1 Tulis utils/otpMask.ts: OTP_MASK_CHAR, maskOtpChar, dan maskOtp
    - `maskOtpChar(undefined)` dan `maskOtpChar('')` menghasilkan `''`, selain itu `'•'`. `maskOtp(value)` mengganti setiap karakter dengan `'•'`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 5.1_
    - _Design: 5. Masking OTP, D9_
  - [x] 5.2 Tes otpMask di QAvolution/src/utils/__tests__/otpMask.test.ts
    - Contoh: string kosong, satu digit, enam digit. Property 5 dengan fast-check: panjang sama dan tanpa digit di hasil.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 5.1_
    - _Requirements: 5.1_
    - _Design: Property 5_
  - [x] 5.3 Terapkan masking di components/ui/OtpInput.tsx
    - Teks kotak memakai `maskOtpChar(value[i])`. TextInput memakai `secureTextEntry`. `keyboardType`, `maxLength`, penanda kotak aktif, dan `onChangeText` (nilai asli) tidak berubah. Jangan sentuh `screens/LoginScreen.tsx`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 5.1_
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
    - _Design: 5. Masking OTP, D9_

- [x] 6. Snackbar berhasil logout
  - SnackbarProvider naik ke `App.tsx`, lalu logout menampilkan pesan di layar login.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
  - _Design: 6. Snackbar logout, D10, D11_
  - [x] 6.1 Angkat SnackbarProvider ke App.tsx dan hapus dari navigation/MainTabNavigator.tsx
    - Pasang `SnackbarProvider` di `App.tsx` di dalam `I18nProvider` dan membungkus `RootNavigator`. Hapus pemasangan dan impor di `MainTabNavigator.tsx`. Provider tidak membutuhkan `StoreProvider` (hanya `useTheme`, `useI18n`, dan safe area), dan harus diperiksa ulang saat mengerjakan.
    - Periksa semua pemakai `useSnackbar` (cari dengan pencarian teks) tetap berada di bawah provider.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 4.5_
    - _Requirements: 6.1, 6.2_
    - _Design: 6. Snackbar logout, D10_
  - [x] 6.2 Tambah kunci auth.logout.success di i18n/locales/auth.ts
    - id: "Berhasil logout". en: "Logged out successfully". Jumlah kunci id dan en tetap sama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 6.6_
    - _Design: 6. Snackbar logout_
  - [x] 6.3 Tes kamus logout di QAvolution/src/i18n/__tests__/logoutMessage.test.ts
    - Kunci `auth.logout.success` ada, tidak kosong, dan berbeda untuk id dan en.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 6.2_
    - _Requirements: 6.6_
    - _Design: Testing Strategy_
  - [x] 6.4 Tampilkan Snackbar_Logout di fungsi logout RootNavigator
    - Berkas `navigation/RootNavigator.tsx`. Setelah `clearSession` selesai dan `setSession(null)`, panggil `snackbar.show(t('auth.logout.success'))`. Bila `clearSession` melempar kesalahan, jangan tampilkan snackbar dan pertahankan penanganan kesalahan yang ada.
    - Tampilkan hanya di jalur `logout`, bukan saat aplikasi dibuka tanpa sesi. Jalur Profile dan `LogoutDialog` sama-sama memanggil `logout`, jadi tidak perlu perubahan di `ProfileScreen.tsx` atau `LogoutDialog.tsx`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 6.1, 6.2_
    - _Requirements: 6.3, 6.4, 6.5, 6.7_
    - _Design: 6. Snackbar logout, D11_

- [x] 7. Tanggal sprint kustom di Dashboard
  - Fungsi murni untuk tanggal, penyimpanan opsional per produk, lalu UI di Sprint summary.
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13, 7.14_
  - _Design: 7. Tanggal sprint, D12, D13, D14, D15, Property 6, Property 7, Property 8, Property 9, Property 10, Property 11_
  - [x] 7.1 Tambah fungsi tanggal sprint di utils/sprint.ts
    - `parseSprintDate(text)` (ketat `DD/MM/YYYY`, tanggal kalender valid, tahun 2000 sampai 2100), `formatSprintInput(date)`, `validateSprintRange({ start, end })` (hasil `ok` atau `errors` dengan `required`, `invalid`, `end_before_start`), `windowFromRange(start, end)` (awal hari mulai sampai akhir hari akhir, bentuk sama dengan hasil `computeSprintWindow`), dan `countWorkingDays(start, end)` (Senin sampai Jumat, inklusif, tanpa `OFFICE_HOLIDAYS`).
    - Jangan ubah `computeSprintWindow`, `formatSprintDate`, `SPRINT_WORKING_DAYS`, dan `OFFICE_HOLIDAYS`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 7.3, 7.4, 7.6, 7.8_
    - _Design: 7. Tanggal sprint, D14, D15_
  - [x] 7.2 Tes fungsi tanggal sprint di QAvolution/src/utils/__tests__/sprintRange.test.ts
    - Contoh: 31/02, 29/02 tahun kabisat dan bukan kabisat, format salah (`1/1/2025`, `2025-01-01`), kosong, akhir sebelum mulai, mulai sama dengan akhir, rentang yang melintasi akhir pekan.
    - Property 6, 7, 8, dan 9 dengan fast-check.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 7.1_
    - _Requirements: 7.3, 7.4, 7.6, 7.8_
    - _Design: Property 6, Property 7, Property 8, Property 9_
  - [x] 7.3 Tambah penyimpanan opsional sprintRanges per produk
    - Tipe App_State mendapat `sprintRanges?: Record<string, { start: string; end: string }>` (ISO `YYYY-MM-DD`). Cari berkas definisi tipe App_State di `types/` atau `store/`.
    - Tulis mutasi murni `setSprintRange`, `clearSprintRange`, dan `sprintRangeFor` (mengembalikan rentang valid atau `null`) di berkas baru `store/sprintRange.ts`, dan aksi pembungkusnya di `store/StoreProvider.tsx`.
    - `services/workspaceStorage.ts`: `validateState` menerima state tanpa `sprintRanges`, dan entri tidak valid disaring tanpa menolak state. Jangan ubah `STATE_VERSION` dan jangan tambah migrasi.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 7.1_
    - _Requirements: 7.5, 7.9, 7.11, 7.12, 7.13_
    - _Design: 7. Tanggal sprint, D12_
  - [x] 7.4 Tes penyimpanan sprintRanges di QAvolution/src/store/__tests__/sprintRange.test.ts
    - Property 10: simpan lalu muat menghasilkan rentang sama, `clearSprintRange` hanya menghapus produk yang dituju. Property 11: state lama tanpa `sprintRanges` lolos validasi dan `sprintRangeFor` mengembalikan `null`, entri rusak diabaikan tanpa menolak state.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 7.3_
    - _Requirements: 7.5, 7.11, 7.12, 7.13_
    - _Design: Property 10, Property 11_
  - [x] 7.5 UI tanggal sprint di screens/DashboardScreen.tsx (ActiveProductSections) dan i18n/locales/dashboard.ts
    - Window = rentang kustom Produk_Aktif bila ada (`windowFromRange`), jika tidak `computeSprintWindow(new Date())`. `sprintSummary(state, productId, window)` tidak diubah di task ini (task 10.3 mengganti pemanggilnya). Teks hari kerja memakai `countWorkingDays` untuk rentang kustom dan `SPRINT_WORKING_DAYS` untuk otomatis.
    - Tombol "Atur tanggal" membuka panel dengan dua TextInput `DD/MM/YYYY`, pesan error per kolom lewat `validateSprintRange`, tombol Simpan, dan tombol "Atur ulang ke otomatis". Simpan dan atur ulang yang berhasil menampilkan snackbar sukses.
    - Semua teks baru lewat i18n id dan en dengan jumlah kunci sama. Date picker native tidak dikerjakan. Dashboard tidak diberi tombol back.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 7.1, 7.3_
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.14_
    - _Design: 7. Tanggal sprint, D13_

- [x] 8. Checkpoint tes dan typecheck
  - Pastikan seluruh perubahan lolos tes dan pemeriksaan tipe sebelum verifikasi manual.
  - _Depends on: 1.3, 2.2, 3.4, 4.1, 4.2, 4.4, 4.5, 4.6, 5.2, 5.3, 6.3, 6.4, 7.2, 7.4, 7.5, 10.2, 10.3_
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
  - _Design: Testing Strategy, Dampak pada Tes dan Kode yang Ada_
  - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
  - Jalankan `npx jest` di `QAvolution`. Semua tes harus lulus, termasuk `preservation.test.ts` dengan hash `LoginScreen.tsx` baru dan tiga hash lain tidak berubah, serta `sprintSummary` lama dan tesnya.
  - Periksa bahwa `STATE_VERSION` masih 2, `package.json` tidak berubah, dan jumlah kunci i18n id dan en sama. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.

- [ ] 9. Verifikasi manual di perangkat (manual)
  - Pemeriksaan oleh manusia di perangkat Android. Hasilnya dicatat per butir.
  - _Depends on: 8_
  - _Requirements: 1.1, 1.5, 2.1, 2.5, 2.6, 2.8, 3.1, 3.3, 3.7, 3.9, 4.1, 4.2, 4.3, 4.4, 4.8, 5.1, 6.3, 7.1, 7.6, 7.9, 7.15, 7.16, 7.17, 7.18_
  - _Design: Testing Strategy_
  - Label menu dan judul: tab keempat bertuliskan "Defect Tracker" di id dan en, judul AppBar layarnya juga "Defect Tracker", isinya tetap "Segera Hadir".
  - Workspace: hanya Total Project, produk aktif, dan daftar project (nama dan jumlah TC). Tanpa produk aktif tampil ajakan pilih produk. Daftar tanpa bagian Scenario results dan tanpa tombol Hapus.
  - Detail project: tekan project, lihat tag produk, tanggal, judul, Pass/Fail/Blocked/Total, status Confluence, Open in Confluence, dan dropdown TC dengan chip. Hapus project (dan project terkunci tidak bisa dihapus), snackbar muncul, kembali ke daftar. Hardware back menutup detail dulu.
  - Tombol back: ada di pojok kiri atas Detail Project, Run, Guided, Review non-Draft, Run Confirmation, dan PatGateModal. Tab Workspace, Defect Tracker, dan Profile kembali ke Dashboard. Dashboard tanpa back, hardware back membuka dialog logout.
  - OTP login: digit tampil "•", keyboard numerik, login tetap berhasil dengan OTP benar. Tombol back di langkah OTP kembali ke langkah kredensial seperti "Ganti akun".
  - Logout: dari Profile dan dari dialog logout hardware back, snackbar "Berhasil logout" muncul di layar login. Tidak muncul saat membuka aplikasi tanpa sesi.
  - Angka Sprint summary: tile pertama berlabel "Project" (id) dan "Projects" (en). Buat project dan jalankan run dengan hasil Pass dan Fail di dalam rentang sprint, lalu cocokkan jumlah Project, Test Case, Pass, dan Fail dengan data. Project atau run di luar rentang dan hasil Blocked tidak ikut dihitung. Ubah rentang tanggal dan lihat angka berubah.
  - Tanggal sprint: isi tanggal valid, angka dan teks hari kerja berubah. Tanggal salah (31/02, akhir sebelum mulai, salah satu kosong) menampilkan pesan per kolom. Atur ulang kembali ke otomatis. Tutup dan buka lagi aplikasi, rentang tetap tersimpan.

- [x] 10. Hitung Sprint summary dari data scenario
  - Angka Sprint summary dihitung dari project dan run scenario dengan aturan A9 (K4). Fungsi murni baru, tes, lalu UI Dashboard.
  - _Requirements: 7.15, 7.16, 7.17, 7.18, 7.19, 7.20, 7.21_
  - _Design: 8. Sprint summary dari data scenario, D16, D17, Property 12, Property 13, Property 14_
  - [x] 10.1 Tulis store/sprintScenarioSummary.ts: fungsi sprintScenarioSummary(state, productId, window)
    - Kembalikan `{ projects, testCases, pass, fail }`. `projects`: `state.projects` dengan `productId` sama dan `isInSprintWindow(createdAt, window)`. `testCases`: `state.scenarioTestCases` milik project terhitung itu (`ScenarioTestCase` tidak punya `createdAt`, jadi pakai `createdAt` project induk). `pass` dan `fail`: hitung `results[].result` bernilai 'Pass' dan 'Fail' pada `state.projectRuns` dengan `productId` sama dan `isInSprintWindow(finishedAt, window)`. `null` dan 'Blocked' tidak dihitung.
    - Pakai ulang `isInSprintWindow` dari `utils/sprint.ts`. Jangan ubah `sprintSummary` di `store/selectors.ts` dan jangan hapus tesnya (dipakai `scenario.p18.test.ts` dan `selectors.p4.test.ts`). Jangan ubah state.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 7.15, 7.16, 7.17, 7.18, 7.19, 7.20, 7.21_
    - _Design: 8. Sprint summary dari data scenario, D17_
  - [x] 10.2 Tes sprintScenarioSummary di QAvolution/src/store/__tests__/sprintScenarioSummary.test.ts
    - Contoh: state kosong, project di dalam dan di luar window, batas tepat di `start` dan `end`, project produk lain, TC milik project di luar window, run dengan hasil Pass, Fail, Blocked, dan null, tanggal tidak terbaca.
    - Property 12, 13, dan 14 dengan fast-check.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 10.1_
    - _Requirements: 7.15, 7.16, 7.17, 7.18, 7.19_
    - _Design: Property 12, Property 13, Property 14_
  - [x] 10.3 Ganti angka Sprint summary di screens/DashboardScreen.tsx dan i18n/locales/dashboard.ts
    - `counts = sprintScenarioSummary(state, productId, sprintWindow)`. Tile pertama berlabel `t('dash.statProject')` dengan `counts.projects`, tile Test Case `counts.testCases`, tile Pass `counts.pass`, tile Fail `counts.fail`. Window tetap dari task 7.5.
    - Tambah kunci `dash.statProject` (id: "Project", en: "Projects") di i18n/locales/dashboard.ts. Biarkan `dash.statRequirement` agar jumlah kunci id dan en sama. Perluas `src/i18n/__tests__/dashboard.labels.test.ts` dengan pemeriksaan `dash.statProject` untuk id dan en. Hapus impor `sprintSummary` dari Dashboard bila tidak terpakai lagi, tetapi jangan hapus fungsinya.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 7.5, 10.1_
    - _Requirements: 7.15, 7.16, 7.17, 7.18, 7.20, 7.21_
    - _Design: 8. Sprint summary dari data scenario, D16_
- [x] 11. Pemilih tanggal kalender untuk Sprint summary
  - Tanggal mulai dan tanggal akhir sprint dipilih lewat kalender buatan sendiri (JS murni, tanpa paket native), menggantikan dua kolom teks DD/MM/YYYY di UI (K7, D18). Penyimpanan ISO dan validasi tidak berubah.
  - _Requirements: 7.22, 7.23, 7.24, 7.25, 7.26, 7.27, 7.28, 7.29_
  - _Design: 7. Tanggal sprint, D18_
  - [x] 11.1 Tulis utils/calendarGrid.ts dan tesnya
    - Fungsi murni tanpa React, waktu lokal: `buildMonthGrid(year, month, weekStartsOn = 1)` mengembalikan 6 baris x 7 sel (tanggal, apakah bulan ini, apakah akhir pekan), `addMonths(year, month, delta)`, `monthLabel(year, month, locale)`, `isSameDay(a, b)`, `clampToRange(date, min?, max?)`, serta helper konversi Date ke dan dari string ISO `YYYY-MM-DD` yang kompatibel dengan `isoToDate`/`dateToIso` di `DashboardScreen.tsx` dan `sprintRange.ts`.
    - Tes di `QAvolution/src/utils/__tests__/calendarGrid.test.ts`: contoh dan properti fast-check dengan `numRuns` 100 (tanpa `fc.stringOf`). Selalu 42 sel, tanggal berurutan tanpa celah, jumlah sel bulan ini sama dengan jumlah hari bulan itu (termasuk Februari kabisat), baris pertama mengandung tanggal 1, `addMonths` melewati batas tahun.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 7.22, 7.25, 7.26, 7.29_
    - _Design: 7. Tanggal sprint, D18, Pemilih tanggal kalender_
  - [x] 11.2 Tulis components/CalendarPicker.tsx dan teks i18n-nya
    - Modal kalender (`Modal` bawaan React Native atau pola modal proyek, `useBackClosable` untuk hardware back). Isi: header bulan dan tahun, tombol bulan sebelumnya dan berikutnya, nama hari, grid tanggal, tanggal terpilih disorot, hari ini ditandai, tombol Batal dan Pilih, serta batas `minDate`/`maxDate` opsional (tanggal akhir tidak boleh sebelum tanggal mulai).
    - Props: `visible`, `value` (`Date | null`), `minDate?`, `maxDate?`, `title`, `onSelect(Date)`, `onClose`. Setiap sel punya `accessibilityLabel`.
    - Teks (nama hari, tombol) lewat i18n id dan en dengan jumlah kunci sama, disertai tes kamus. Gaya memakai `makeStyles` dan `useTheme`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 11.1_
    - _Requirements: 7.22, 7.23, 7.24, 7.27, 7.28_
    - _Design: 7. Tanggal sprint, D18, Pemilih tanggal kalender_
  - [x] 11.3 Pasang CalendarPicker di screens/DashboardScreen.tsx (ActiveProductSections) dan i18n/locales/dashboard.ts
    - Ganti dua kolom teks DD/MM/YYYY pada form tanggal sprint dengan dua tombol berbentuk field ("Tanggal mulai" dan "Tanggal akhir") yang membuka `CalendarPicker`. Tombol menampilkan tanggal terpilih lewat `formatSprintDate`, atau teks "Pilih tanggal" bila kosong.
    - Memilih tanggal mulai yang jatuh setelah tanggal akhir menyesuaikan tanggal akhir sesuai aturan di design (Pemilih tanggal kalender). Validasi tetap lewat `validateSprintRange` (kode `required` untuk kolom kosong dan `end_before_start`). Tombol Simpan, "Atur ulang ke otomatis", Batal, dan snackbar tetap.
    - `parseSprintDate` dan `formatSprintInput` di `utils/sprint.ts` tidak dihapus (dipakai tes), hanya tidak dipakai lagi oleh UI. Hapus kunci i18n yang tidak terpakai hanya bila tidak ada tes yang memakainya, dan jaga jumlah kunci id dan en sama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 11.2_
    - _Requirements: 7.22, 7.23, 7.24, 7.25, 7.26, 7.27, 7.28, 7.29_
    - _Design: 7. Tanggal sprint, D18, Pemilih tanggal kalender_
  - [x] 11.4 Checkpoint tes dan typecheck
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - _Depends on: 11.3_
    - _Requirements: 8.1, 8.3, 8.5, 8.6, 8.7_
    - _Design: Testing Strategy_

- [x] 12. Simpan ke Draft
  - Tombol sekunder "Simpan ke Draft" di `NewProjectScreen` dan `ScenarioImportScreen`, tombol Lanjutkan untuk project Draft di Detail_Project, dan kunci i18n-nya (K8.1, A10). `createProject` tidak diubah karena sudah selalu menghasilkan Draft.
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 9.13_
  - _Design: 9. Simpan ke Draft, D19, Property 21_
  - [x] 12.1 Tulis store/draftSave.ts dan kunci i18n Simpan ke Draft
    - `draftContinueStep(project)` mengembalikan `'editor'` untuk status `Draft` dan `null` untuk `Approved` dan `Completed`. Pakai tipe `Project` yang ada. Jangan ubah `createProject`, `projectsForResume`, dan `sc.new.saveDraft`.
    - Tambah di i18n/locales/scenario.ts untuk id dan en: `sc.draft.save` ("Simpan ke Draft" / "Save to Draft"), `sc.snack.draftSaved` ("Project disimpan ke Draft" / "Project saved to Draft"), dan `sc.draft.continue` ("Lanjutkan" / "Continue"). Jumlah kunci id dan en tetap sama.
    - Tes di QAvolution/src/store/__tests__/draftSave.test.ts: Property 21 dengan fast-check, `createProject` yang berhasil selalu berstatus Draft, dan project itu muncul di `projectsForResume`. Tes kamus di QAvolution/src/i18n/__tests__/draftKeys.test.ts: tiga kunci ada, tidak kosong, berbeda untuk id dan en, dan `sc.new.saveDraft` tidak berubah.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 9.10, 9.11, 9.12, 9.13_
    - _Design: 9. Simpan ke Draft, Property 21_
  - [x] 12.2 Tambah tombol Simpan ke Draft di screens/scenario/NewProjectScreen.tsx dan wiring di ScenarioFlow.tsx
    - Beri `submit` satu parameter (`'continue'` atau `'draft'`). Validasi dan `createProject` tidak berubah. `'draft'` memanggil prop baru `onSavedDraft?.()` dan snackbar `sc.snack.draftSaved`, tanpa `onCreated` dan tanpa `sc.snack.projectSaved`. Tombol baru `variant="secondary"` memakai `sc.draft.save` dan `disabled={saving}`. Tombol "Batal" dan tombol utama tidak berubah.
    - Di screens/scenario/ScenarioFlow.tsx teruskan `onSavedDraft={onClose}` ke `NewProjectScreen`. Jangan ubah bagian lain berkas itu.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 12.1_
    - _Requirements: 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9, 9.12_
    - _Design: 9. Simpan ke Draft, D19_
  - [x] 12.3 Tambah tombol Simpan ke Draft di screens/scenario/ScenarioImportScreen.tsx dan wiring di ScenarioFlow.tsx
    - Beri `handleToReview` parameter yang sama (`'continue'` atau `'draft'`), tetap memanggil `createProjectFromImport` di dalam `runOnce(busyRef, ...)`. Tombol "Simpan ke Draft" (`sc.draft.save`, secondary) berada di Card hasil impor di samping `sc.import.toReview`, dengan `busyAction` `'draft'` untuk loading, dan keduanya `disabled={busy}`. Prop baru `onSavedDraft?.()` dan snackbar `sc.snack.draftSaved`.
    - Hasil impor kosong tetap tidak menampilkan kedua tombol. Di screens/scenario/ScenarioFlow.tsx teruskan `onSavedDraft={onClose}` ke `ScenarioImportScreen`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 12.1, 12.2_
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.8, 9.9_
    - _Design: 9. Simpan ke Draft, D19_
  - [x] 12.4 Tombol Lanjutkan di screens/ProjectDetailScreen.tsx dan navigation/MainTabNavigator.tsx
    - Prop baru `onContinue?: (projectId: string, step: 'editor') => void`. Bila `draftContinueStep(project) !== null`, tampilkan tombol `sc.draft.continue` yang memanggil `onContinue(project.id, 'editor')`. Tidak tampil untuk `Approved` dan `Completed`.
    - Di `MainTabNavigator` teruskan penangan resume yang sama dengan yang dipakai Dashboard (`onResumeScenario`) sehingga ScenarioFlow terbuka di langkah `editor`. Pastikan bagian resume Dashboard tetap menampilkan Draft baru (tanpa mengubah `DashboardScreen.tsx`).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 12.1_
    - _Requirements: 9.10, 9.11_
    - _Design: 9. Simpan ke Draft, D19_
- [x] 13. Status project di Workspace
  - Pengelompokan Selesai, Dalam proses, dan Draft di Layar_Workspace (K8.2, A11). Fungsi `workspaceSummary` dan tesnya tidak berubah.
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10_
  - _Design: 10. Status di Workspace, D20, Property 20_
  - [x] 13.1 Perluas store/workspaceSummary.ts dengan statusGroup dan workspaceGroups, beserta tes
    - Tambah `WorkspaceGroupKey`, `WorkspaceGroup`, `statusGroup(status)` (Completed ke `done`, Approved ke `inProgress`, Draft ke `draft`), dan `workspaceGroups(state, productId)` yang selalu mengembalikan tiga grup berurutan `done`, `inProgress`, `draft`. Pakai `workspaceSummary` yang ada sebagai sumber baris dan urutan. Jangan ubah `workspaceSummary`, `WorkspaceRow`, dan `WorkspaceSummary`.
    - Perluas QAvolution/src/store/__tests__/workspaceSummary.test.ts tanpa mengubah tes lama: contoh (tanpa produk, produk tanpa project, satu project per status, urutan di dalam grup, produk lain tidak ikut) dan Property 20 dengan fast-check.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.6, 10.8_
    - _Design: 10. Status di Workspace, D20, Property 20_
  - [x] 13.2 Tampilkan tiga bagian di screens/WorkspaceScreen.tsx dan kunci i18n di i18n/locales/workspace.ts
    - Bila Produk_Aktif ada dan Total_Project lebih dari 0, render tiga bagian dari `workspaceGroups` dengan `SectionLabel` berisi judul dan jumlah, baris nama dan jumlah TC, dan chip status. Bagian kosong menampilkan jumlah 0 dan `ws.group.empty`. Keadaan tanpa produk dan tanpa project tetap seperti sebelumnya, tanpa bagian. Menekan baris tetap memanggil `onOpenProject`.
    - Tambah kunci `ws.group.done`, `ws.group.inProgress`, `ws.group.draft`, `ws.group.empty`, `ws.status.done`, `ws.status.inProgress`, `ws.status.draft` untuk id dan en dengan jumlah kunci sama. Tes kamus di QAvolution/src/i18n/__tests__/workspaceGroups.test.ts.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 13.1_
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.9, 10.10_
    - _Design: 10. Status di Workspace, D20_
- [x] 14. Judul menu Scenario
  - Judul bagian Dashboard menjadi "Project Scenario" / "Scenario Projects" (K8.3, A12). Alternatif "Kelola Project" ditolak (D21).
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
  - _Design: 11. Judul menu Scenario, D21_
  - [x] 14.1 Ubah `dash.scenarioTitle` di i18n/locales/dashboard.ts dan perluas tes kamus
    - id: "Project Scenario". en: "Scenario Projects". Jangan ubah `dash.newScenario`, `dash.generate`, dan `DashboardScreen.tsx`.
    - Perluas QAvolution/src/i18n/__tests__/dashboard.labels.test.ts: dua nilai baru, dua tombol tidak berubah, jumlah kunci id dan en sama. Cari 'Scenario Testing' di src/**/__tests__/ dan perbarui tes lama tanpa melemahkan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_
    - _Design: 11. Judul menu Scenario, D21_
- [x] 15. Sesi habis karena tidak aktif
  - Fungsi waktu murni (dengan status ditunda), penanda penundaan dari dua sumber (operasi berjalan dan langkah run aktif), Penjaga_Sesi, penandaan di unggah, impor, dan langkah run, lalu sambungan di `RootNavigator` (K8.4, K9, A13). Tanpa mengubah `tokenStorage.ts`, `briam.ts`, `theme.ts`, dan `LoginScreen.tsx`.
  - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14, 12.15, 12.16, 12.17, 12.18_
  - _Design: 12. Sesi habis, D22, D23, Property 15, Property 16, Property 17, Property 18, Property 19, Property 22, Property 23_
  - [x] 15.1 Tulis utils/sessionTimeout.ts dan tesnya
    - Ekspor `SESSION_IDLE_TIMEOUT_MS = 10 * 60 * 1000`, `isSessionExpired(lastActivityAt, now, timeoutMs = SESSION_IDLE_TIMEOUT_MS, deferred = false)`, `msUntilExpiry(lastActivityAt, now, timeoutMs = SESSION_IDLE_TIMEOUT_MS)`, dan `endDeferral(lastActivityAt, endedAt)` yang mengembalikan `Math.max(lastActivityAt, endedAt)`. `now < lastActivityAt` bukan habis dan sisa waktunya `timeoutMs`. Bila `deferred` bernilai `true`, `isSessionExpired` selalu `false`. Saat penundaan berakhir, pemanggil memperbarui `lastActivityAt` ke `endDeferral(lastActivityAt, endedAt)`. Tanpa impor React atau native.
    - Tes di QAvolution/src/utils/__tests__/sessionTimeout.test.ts: contoh batas 599.999 ms false dan 600.000 ms true, jam mundur, dan Property 15 sampai 18 dengan fast-check (`numRuns` 100). Tambah properti penundaan: (Property 22) tidak pernah kedaluwarsa selama ditunda, berapa pun selisih waktunya; (Property 23) setelah penundaan berakhir di `endedAt` tanpa aktivitas, `isSessionExpired` bernilai `false` pada `endedAt + timeout - 1` dan `true` tepat pada `endedAt + timeout`. Tambah contoh tetap: ditunda 30 menit, penundaan berakhir, 599.999 ms kemudian belum habis, 600.000 ms kemudian habis.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 12.1, 12.4, 12.5, 12.14, 12.16_
    - _Design: 12. Sesi habis, Property 15, Property 16, Property 17, Property 18, Property 22, Property 23_
  - [x] 15.2 Tulis utils/operationBusy.ts dan tesnya
    - Ekspor `setOperationBusy(name, busy)`, `isOperationBusy()`, `subscribeOperationBusy(listener)` (mengembalikan fungsi berhenti langganan, listener dipanggil hanya saat nilai gabungan berubah), dan `resetOperationBusy()` untuk tes. Himpunan nama, tanpa React. Himpunan mendukung dua sumber penundaan: (a) operasi sedang berjalan (nama `upload` dan `import`) dan (b) langkah run aktif (nama `run`). Nilai gabungan `true` selama ada satu nama busy.
    - Tes di QAvolution/src/utils/__tests__/operationBusy.test.ts: contoh dua nama bersamaan, panggilan ganda, berhenti langganan, contoh `upload` selesai saat `run` masih aktif (tetap busy, listener belum dipanggil), dan Property 19 dengan fast-check memakai nama `upload`, `import`, dan `run`. Panggil `resetOperationBusy()` di `beforeEach`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 12.7, 12.8, 12.14, 12.18_
    - _Design: 12. Sesi habis, D23, Property 19_
  - [x] 15.3 Tulis components/SessionGuard.tsx
    - Props `onExpire` dan `children`. `View` `flex: 1`, `collapsable={false}`, `onStartShouldSetResponderCapture` yang menulis `Date.now()` ke `ref` lalu mengembalikan `false` (tidak mengonsumsi sentuhan, tanpa `setState`).
    - Satu timer untuk `msUntilExpiry`, dipasang ulang untuk sisa waktu bila belum habis. Keputusan memakai `isSessionExpired(last, now, SESSION_IDLE_TIMEOUT_MS, isOperationBusy())`: selama ditunda (operasi berjalan atau langkah run aktif) timer tidak memicu `onExpire`, juga saat aplikasi di latar belakang. `AppState` `'change'` ke `active` menjalankan pengecekan yang sama. `subscribeOperationBusy`: saat tidak busy lagi, `ref` diatur ke `endDeferral(ref, Date.now())` dan timer dipasang ulang (jendela penuh dari berakhirnya penundaan); saat busy, timer dibatalkan. Jam mundur mengatur ulang `ref`. `onExpire` dipanggil sekali (penjaga `ref`), dibaca lewat `ref` terbaru. Cleanup membatalkan timer, listener `AppState`, dan langganan.
    - Jangan impor dari `tokenStorage.ts` dan jangan ubah berkas Phase 1.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 15.1, 15.2_
    - _Requirements: 12.2, 12.3, 12.5, 12.6, 12.7, 12.12, 12.13, 12.16, 12.17_
    - _Design: 12. Sesi habis, D22, Baseline Tambahan (e)_
  - [x] 15.4 Tandai Operasi_Penting dan Langkah_Run di screens/scenario/ScenarioFlow.tsx dan screens/scenario/ScenarioImportScreen.tsx
    - `ScenarioFlow`: di `onBusyChange` yang sudah ada panggil juga `setOperationBusy('upload', busy)`, dan `setOperationBusy('upload', false)` di cleanup unmount. `uploadBusyRef` tidak diubah.
    - `ScenarioFlow` (langkah run, K9): tambah satu efek atas `flow.step`. Bila `flow.step === 'run'`, panggil `setOperationBusy('run', true)` dan kembalikan cleanup `setOperationBusy('run', false)`. Penanda harus menyala sejak langkah run mulai dan padam saat langkah itu berakhir (kembali ke langkah lain, menutup flow, atau unmount), terpisah dari `uploadBusyRef` dan penanda `upload`. Unggah yang selesai saat pengguna masih di langkah run tidak boleh memadamkan penanda `run`.
    - `ScenarioImportScreen`: efek atas `busy` memanggil `setOperationBusy('import', busy)` dan `false` di cleanup. Jangan mengubah tombol, simpan, dan impor.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 12.3, 15.2_
    - _Requirements: 12.7, 12.9, 12.17, 12.18_
    - _Design: 12. Sesi habis, D23_
  - [x] 15.5 Sambungkan Penjaga_Sesi di navigation/RootNavigator.tsx dan kunci i18n auth.session.expired
    - Tambah fungsi `expire`: `logoutBriam(token)` (kesalahan diabaikan), `clearSession()` dalam `try/catch` dengan `setSession(null)` di `finally`, lalu `snackbar.show(t('auth.session.expired'))` tanpa syarat keberhasilan `clearSession`. Abaikan panggilan kedua selama berjalan. Render: `session ? <SessionGuard onExpire={expire}><MainTabNavigator ... /></SessionGuard> : <LoginScreen ... />`. Jangan ubah `logout` dan efek pemuatan sesi (itu task 16.1).
    - Tambah `auth.session.expired` di i18n/locales/auth.ts: id "Sesi habis, silakan login kembali", en "Session expired, please log in again". Tes kamus di QAvolution/src/i18n/__tests__/sessionExpiredMessage.test.ts: ada, tidak kosong, berbeda dari `auth.logout.success`, dan jumlah kunci id dan en sama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 15.3_
    - _Requirements: 12.3, 12.10, 12.11, 12.12, 12.13, 12.15_
    - _Design: 12. Sesi habis, D22_
- [x] 16. Logout otomatis saat aplikasi di-kill
  - Sesi tersimpan tidak dipulihkan saat Cold_Start (K8.5, A14), tanpa mengubah `tokenStorage.ts`.
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8_
  - _Design: 13. Logout saat kill, D24_
  - [x] 16.1 Bersihkan sesi saat Cold_Start di navigation/RootNavigator.tsx
    - Ganti efek awal `loadSession()...` dengan `clearSession().catch(() => undefined).finally(() => setReady(true))`. `session` tetap `null`. Hapus impor `loadSession` bila tidak terpakai lagi. Jangan tampilkan snackbar di jalur ini dan jangan ubah `logout`, `expire`, dan `SessionGuard`.
    - Tidak ada cabang keputusan, jadi tidak ada fungsi murni baru (Requirement 13.8). Bila saat mengerjakan ternyata ada cabang, pisahkan sebagai fungsi murni di berkas `.ts` baru dengan tes. Pastikan `preservation.test.ts` tetap lulus tanpa perubahan hash.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 15.5_
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.7, 13.8_
    - _Design: 13. Logout saat kill, D24_
- [x] 17. Checkpoint tes dan typecheck
  - Pastikan Requirement 9 sampai 13 lolos tes dan pemeriksaan tipe sebelum verifikasi manual.
  - _Depends on: 12.1, 12.2, 12.3, 12.4, 13.1, 13.2, 14.1, 15.1, 15.2, 15.3, 15.4, 15.5, 16.1_
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_
  - _Design: Testing Strategy, Dampak pada Tes dan Kode yang Ada_
  - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
  - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` (empat hash tidak berubah dari nilai setelah task 4.6) dan tes `workspaceSummary` lama.
  - Periksa bahwa `STATE_VERSION` masih 2, `package.json` tidak berubah, `utils/tokenStorage.ts`, `services/briam.ts`, `constants/theme.ts`, dan `screens/LoginScreen.tsx` tidak berubah (`git diff`), dan jumlah kunci i18n id dan en sama. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
- [ ] 18. Verifikasi manual di perangkat untuk lima butir baru (manual)
  - Task terpisah dari task 9. Task 9 memverifikasi Requirement 1 sampai 7 dan sedang menunggu giliran manusia, sehingga memperluasnya mengubah lingkup task yang sudah berjalan. Butir baru juga membutuhkan perangkat fisik untuk skenario waktu dan kill. Task 18 melengkapi task 9 dan tidak menggantikan pemeriksaannya.
  - Pemeriksaan oleh manusia di perangkat Android. Hasilnya dicatat per butir.
  - _Depends on: 17_
  - _Requirements: 9.1, 9.2, 9.4, 9.5, 9.6, 9.7, 9.9, 9.10, 9.11, 10.2, 10.3, 10.5, 10.6, 10.7, 11.1, 12.2, 12.3, 12.6, 12.7, 12.10, 12.16, 12.17, 12.18, 13.1, 13.2, 13.5, 13.6_
  - _Design: Testing Strategy, Baseline Tambahan (e)_
  - Simpan ke Draft (manual): isi form valid di `NewProjectScreen`, tekan "Simpan ke Draft". Flow menutup ke Dashboard, snackbar "Project disimpan ke Draft", project muncul di resume Dashboard dan bagian Draft Workspace. Form kosong atau tidak valid menampilkan kesalahan seperti tombol "Simpan" dan tidak menyimpan. Tekan dua kali cepat: hanya satu project. Tombol utama masih membuka editor. Periksa tiga tombol muat di layar sempit.
  - Simpan ke Draft (Generate): impor file atau tautan, lalu "Simpan ke Draft". Project dan test case tersimpan sebagai Draft, flow menutup, snackbar tampil. Impor tanpa test case tidak menampilkan kedua tombol. Tombol "Lanjut ke review" masih membuka review.
  - Lanjutkan: dari Workspace buka project Draft, tekan "Lanjutkan", editor terbuka. Project Approved dan Completed tidak punya tombol itu.
  - Workspace status: tiga bagian Selesai, Dalam proses, Draft dengan jumlah benar dan jumlahnya sama dengan Total Project. Project baru berstatus Draft, setelah disetujui pindah ke Dalam proses, setelah run dikonfirmasi pindah ke Selesai. Bagian kosong menampilkan keterangan. Produk tanpa project dan tanpa produk aktif tidak menampilkan bagian. Tekan baris membuka detail.
  - Judul menu: bagian Dashboard berjudul "Project Scenario" (id) dan "Scenario Projects" (en), tombol "Buat Project Manual" atau "Create Project Manual" dan "Generate" tidak berubah.
  - Sesi habis: biarkan aplikasi terbuka di layar biasa (bukan langkah run) tanpa menyentuh selama 10 menit, layar login tampil dengan snackbar "Sesi habis, silakan login kembali" (bukan "Berhasil logout"). Pada 9 menit, sentuh layar, lalu tunggu 10 menit lagi sebelum sesi berakhir. Scroll dan ketik tetap lancar, tombol tetap bekerja.
  - Langkah run menunda sesi (K9): buka project Approved sampai layar run (`ScenarioRunScreen`) tampil, lalu biarkan terbuka lebih dari 10 menit tanpa sentuhan (ulangi dengan QAvolution di latar belakang selama menjalankan test case di aplikasi lain). Pastikan sesi TIDAK habis, draft run masih ada, dan unggah masih bisa dijalankan. Mulai unggah di layar run dan pastikan tidak terputus.
  - Setelah meninggalkan langkah run (K9): tutup langkah run (kembali atau tutup flow, atau selesai unggah lalu keluar), lalu biarkan 10 menit tanpa sentuhan. Pastikan sesi habis tepat sekitar 10 menit setelah meninggalkan langkah run (bukan 10 menit sejak sentuhan terakhir di layar run) dan snackbar "Sesi habis, silakan login kembali" tampil. Pastikan PAT Confluence yang tersimpan masih ada setelah login ulang.
  - Latar belakang: di luar langkah run, pindah ke aplikasi lain lebih dari 10 menit, kembali, sesi langsung berakhir. Pindah kurang dari 10 menit, sesi tetap.
  - Operasi penting: di luar langkah run, mulai impor yang lama (atau jaringan dibuat lambat) menjelang 10 menit, sesi tidak berakhir selama proses, lalu berjalan normal setelah selesai dan jendela 10 menit dimulai ulang dari saat selesai.
  - Batas yang diketahui: aktif hanya di dalam modal (kalender, PatGateModal, EvidenceViewer) atau mengetik terus selama 10 menit. Catat apakah sesi berakhir, sebagai masukan untuk penanda modal (Q9 sudah dijawab lewat penundaan langkah run, K9).
  - Kill: login, lalu matikan paksa dari daftar aplikasi terbaru dan buka lagi. Layar login tampil tanpa snackbar, login ulang termasuk OTP. Data project, state Workspace, dan PAT Confluence masih ada setelah login ulang. Aplikasi yang hanya dipindah ke latar belakang (tanpa kill) tidak logout bila kurang dari 10 menit.
- [ ] 19. Logo produk di Dashboard
  - Tampilkan logo BRImo dan Qita di Product_Picker Dashboard (Requirement 14, D25). Tanpa paket baru, tanpa mengubah berkas gambar, `STATE_VERSION` tetap 2, `PRODUCT_APPS` dan `ProductApp` tidak berubah.
  - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 14.11_
  - _Design: 14. Logo produk di Dashboard, D25_
  - [ ] 19.1 Tulis constants/productLogos.ts dan tesnya
    - Ekspor `getProductLogo(productId: string): ImageSourcePropType | null`. `brimo` mengembalikan `require('../../assets/logo-brimo.png')`, `qita` mengembalikan `require('../../assets/logo-qita.png')`, id lain (termasuk string kosong) mengembalikan `null`. Periksa path relatif dari `QAvolution/src/constants` ke `QAvolution/assets` sebelum menulis. Jangan mengubah `constants/config.ts`, `types/product.ts`, dan berkas gambar.
    - Tes di QAvolution/src/constants/__tests__/productLogos.test.ts: aset di-mock lewat `jest.mock` atau `moduleNameMapper` yang sudah ada di jest-expo (periksa konfigurasi Jest dulu, jangan menambah paket). Periksa bahwa `brimo` dan `qita` tidak `null` dan berbeda satu sama lain, serta id tidak dikenal dan string kosong menghasilkan `null`. Periksa juga bahwa setiap id di `PRODUCT_APPS` terdaftar.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 14.1, 14.4, 14.8, 14.9, 14.10_
    - _Design: 14. Logo produk di Dashboard, D25_
  - [ ] 19.2 Ubah components/AppCard.tsx dan screens/DashboardScreen.tsx
    - `AppCard`: prop opsional `logo?: ImageSourcePropType`. Bila ada, ganti Tile inisial dengan pembungkus 40x40 (sudut membulat sama dengan Tile, `overflow: 'hidden'`) berisi `Image` penuh ukuran, `resizeMode="contain"`, dan `accessibilityLabel` yang memuat `name`. Bila tidak ada, tampilkan Tile inisial seperti sebelumnya. Sorotan `selected`, `subtitle`, `trailing`, dan `onPress` tidak berubah, dan sorotan tidak menutupi logo. Cek pemakai lain `AppCard` dengan pencarian teks supaya perilaku tanpa `logo` tetap sama.
    - `DashboardScreen`: di Product_Picker (`ListGroup` > `AppCard`) teruskan `logo={getProductLogo(app.id) ?? undefined}`. Jangan mengubah Workspace dan layar lain, dan jangan menambah kunci i18n kecuali label aksesibilitas memang butuh teks baru (bila ya, id dan en dengan jumlah kunci sama).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 19.1_
    - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6, 14.7, 14.8_
    - _Design: 14. Logo produk di Dashboard, D25_
  - [ ] 19.3 Checkpoint tsc dan jest penuh
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` tanpa perubahan hash.
    - Periksa dengan `git diff` bahwa `STATE_VERSION` masih 2, `package.json`, `constants/config.ts`, `types/product.ts`, dan berkas di `assets/` tidak berubah. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - _Depends on: 19.2_
    - _Requirements: 14.8, 14.9, 14.11_
    - _Design: Testing Strategy, D25_
- [ ] 20. Verifikasi manual logo produk di perangkat (manual)
  - Pemeriksaan oleh manusia di perangkat. Task terpisah dari task 18 supaya lingkup task 18 tidak berubah. Hasil dicatat per butir.
  - _Depends on: 19.3_
  - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6, 14.7_
  - _Design: 14. Logo produk di Dashboard, D25_
  - Logo tampil: buka Dashboard, bagian "Pilih Produk" menampilkan logo BRImo dan logo Qita di kartu masing-masing, ukuran sama, tidak terpotong dan tidak melar.
  - Latar logo BRImo: periksa bahwa pola kotak-kotak transparan tidak terlihat di logo BRImo (terang dan gelap bila ada tema). Bila terlihat, catat sebagai temuan. Berkas gambar tidak diubah di fase ini.
  - Kartu terpilih: pilih BRImo lalu Qita. Kartu terpilih tetap jelas disorot dan logo tidak tertutup. Kartu tidak terpilih tampil normal.
  - Cadangan dan layar lain: Workspace dan layar lain tidak menampilkan logo dan tidak berubah. Bila ada produk tanpa logo (mis. id uji), kartunya tetap memakai Tile inisial.
## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "2.1", "4.1", "4.2", "4.3", "5.1", "6.2", "7.1", "10.1"] },
    { "id": 1, "tasks": ["1.3", "2.2", "2.3", "4.4", "5.2", "5.3", "6.3", "7.2", "7.3", "10.2"] },
    { "id": 2, "tasks": ["3.1", "7.4", "7.5"] },
    { "id": 3, "tasks": ["3.2", "10.3"] },
    { "id": 4, "tasks": ["3.3"] },
    { "id": 5, "tasks": ["3.4", "4.5"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["6.4"] },
    { "id": 8, "tasks": ["4.6"] },
    { "id": 9, "tasks": ["8"] },
    { "id": 10, "tasks": ["9"] },
    { "id": 11, "tasks": ["11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["11.3"] },
    { "id": 14, "tasks": ["11.4"] },
    { "id": 15, "tasks": ["12.1", "13.1", "14.1", "15.1", "15.2"] },
    { "id": 16, "tasks": ["12.2", "13.2", "15.3"] },
    { "id": 17, "tasks": ["12.3", "12.4", "15.5"] },
    { "id": 18, "tasks": ["15.4", "16.1"] },
    { "id": 19, "tasks": ["17"] },
    { "id": 20, "tasks": ["18"] },
    { "id": 21, "tasks": ["19.1"] },
    { "id": 22, "tasks": ["19.2"] },
    { "id": 23, "tasks": ["19.3"] },
    { "id": 24, "tasks": ["20"] }
  ]
}
```
