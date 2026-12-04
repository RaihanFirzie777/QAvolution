# Implementation Plan: Phase 9 Workspace dan Defect Tracker

## Overview

Rencana ini menerapkan `requirements.md` dan `design.md` pada kode `QAvolution/src`. Urutan kerja: label menu dan judul, selector dan layar Workspace baru, layar Detail Project, tombol back (termasuk Langkah_OTP), masking OTP, snackbar logout, tanggal sprint kustom, Sprint summary dari data scenario, checkpoint, lalu verifikasi manual di perangkat.

Path file di task ini relatif terhadap `c:\Project_Hackathon_Kiro\QAvolution\src` kecuali ditulis lain. Task tes tidak diberi tanda `*`. Task dengan "(manual)" dikerjakan manusia di perangkat. Semua task daun masuk Task Dependency Graph tepat satu kali. Asumsi A9 (aturan Sprint summary) menunggu konfirmasi, tetapi task 10 sudah boleh dikerjakan dengan aturan itu sebagai nilai bawaan.

Batasan: tidak ada paket baru. Tiga Phase_1_Files (`services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`) tidak diubah. `screens/LoginScreen.tsx` hanya diubah di task 4.6, sekecil mungkin, dan hanya hash `LoginScreen.tsx` di `preservation.test.ts` yang diperbarui. `STATE_VERSION` tetap 2 tanpa migrasi. Logika baru berupa fungsi murni di berkas `.ts` karena hanya tes `.test.ts` yang dijalankan Jest. Setiap task agent menutup dengan perintah: jalankan `node node_modules/typescript/bin/tsc --noEmit` dan `npx jest` untuk berkas terkait di folder `QAvolution`.

Berkas yang disentuh lebih dari satu task diberi urutan lewat `_Depends on:_` dan berada di gelombang berbeda: `i18n/locales/workspace.ts` (2.3, 3.1), `navigation/MainTabNavigator.tsx` (3.3, 4.5, 6.1), `screens/WorkspaceScreen.tsx` (2.3, 4.5), `screens/scenario/ScenarioFlow.tsx` (4.1), `App.tsx` (6.1), `navigation/RootNavigator.tsx` (6.4), `screens/DashboardScreen.tsx` dan `i18n/locales/dashboard.ts` (7.5, 10.3), `i18n/locales/common.ts` (1.1), `i18n/locales/history.ts` (1.2), `i18n/locales/auth.ts` (6.2), `screens/LoginScreen.tsx` dan `src/__tests__/preservation.test.ts` (4.6, setelah 6.4).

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
    { "id": 14, "tasks": ["11.4"] }
  ]
}
```
