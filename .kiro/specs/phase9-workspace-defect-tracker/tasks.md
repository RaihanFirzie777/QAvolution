# Implementation Plan: Phase 9 Workspace dan Defect Tracker

## Overview

Rencana ini menerapkan `requirements.md` dan `design.md` pada kode `QAvolution/src`. Urutan kerja: label menu dan judul, selector dan layar Workspace baru, layar Detail Project, tombol back (termasuk Langkah_OTP), masking OTP, snackbar logout, tanggal sprint kustom, Sprint summary dari data scenario, checkpoint, lalu verifikasi manual di perangkat.

Path file di task ini relatif terhadap `c:\Project_Hackathon_Kiro\QAvolution\src` kecuali ditulis lain. Task tes tidak diberi tanda `*`. Task dengan "(manual)" dikerjakan manusia di perangkat. Semua task daun masuk Task Dependency Graph tepat satu kali. Asumsi A9 (aturan Sprint summary) menunggu konfirmasi, tetapi task 10 sudah boleh dikerjakan dengan aturan itu sebagai nilai bawaan.

Batasan: tidak ada paket baru. Tiga Phase_1_Files (`services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`) tidak diubah. `screens/LoginScreen.tsx` hanya diubah di task 4.6, sekecil mungkin, dan hanya hash `LoginScreen.tsx` di `preservation.test.ts` yang diperbarui. `STATE_VERSION` tetap 2 tanpa migrasi. Logika baru berupa fungsi murni di berkas `.ts` karena hanya tes `.test.ts` yang dijalankan Jest. Setiap task agent menutup dengan perintah: jalankan `node node_modules/typescript/bin/tsc --noEmit` dan `npx jest` untuk berkas terkait di folder `QAvolution`.

Berkas yang disentuh lebih dari satu task diberi urutan lewat `_Depends on:_` dan berada di gelombang berbeda: `i18n/locales/workspace.ts` (2.3, 3.1), `navigation/MainTabNavigator.tsx` (3.3, 4.5, 6.1), `screens/WorkspaceScreen.tsx` (2.3, 4.5), `screens/scenario/ScenarioFlow.tsx` (4.1), `App.tsx` (6.1), `navigation/RootNavigator.tsx` (6.4), `screens/DashboardScreen.tsx` dan `i18n/locales/dashboard.ts` (7.5, 10.3), `i18n/locales/common.ts` (1.1), `i18n/locales/history.ts` (1.2), `i18n/locales/auth.ts` (6.2), `screens/LoginScreen.tsx` dan `src/__tests__/preservation.test.ts` (4.6, setelah 6.4).

Lima butir tambahan (K8, Requirement 9 sampai 13) dikerjakan di task 12 sampai 18, dengan urutan: simpan ke Draft (12), status Workspace (13), judul menu (14), sesi habis (15), logout saat kill (16), checkpoint (17), dan verifikasi manual terpisah (18, tidak digabung ke task 9 karena task 9 memverifikasi Requirement 1 sampai 7 dan sudah menunggu giliran manusia). Asumsi A10 sampai A14 sudah dikonfirmasi dan Q5 sampai Q9 sudah dijawab (K9). Task 12 sampai 16 mengikuti jawaban itu, termasuk penundaan sesi selama langkah run di task 15. Perubahan sesi hanya di `navigation/RootNavigator.tsx` dan berkas baru; `utils/tokenStorage.ts`, `services/briam.ts`, `constants/theme.ts`, dan `screens/LoginScreen.tsx` tidak boleh diubah.

Berkas yang disentuh lebih dari satu task di task 12 sampai 16 diberi urutan lewat `_Depends on:_` dan berada di gelombang berbeda: `screens/scenario/ScenarioFlow.tsx` (12.2, 12.3, 15.4), `screens/scenario/ScenarioImportScreen.tsx` (12.3, 15.4), `navigation/RootNavigator.tsx` (15.5, 16.1). Berkas lain di task ini hanya disentuh satu task: `i18n/locales/scenario.ts` (12.1), `i18n/locales/workspace.ts` dan `screens/WorkspaceScreen.tsx` (13.2), `i18n/locales/dashboard.ts` (14.1), `i18n/locales/auth.ts` (15.5), `screens/ProjectDetailScreen.tsx` dan `navigation/MainTabNavigator.tsx` (12.4).

Requirement 15 sampai 17 (K9, A15, A16) dikerjakan di task 21 sampai 23. Urutan: fungsi murni judul dan validasi duplikat serta data produk Qita (21.1, 22.1), pencarian Confluence, UI judul, dan queries (21.2, 21.4, 22.2), tombol Kirim dan field link serta checkpoint Qita (21.3, 22.3), checkpoint (21.5), lalu verifikasi manual (23). Berkas yang disentuh lebih dari satu task diberi urutan lewat `_Depends on:_`: komponen baris TC (21.4 sebelum 21.3), `i18n/locales/scenario.ts` hanya 21.3, `i18n/locales/workspace.ts` hanya 21.4, `constants/config.ts` dan `services/openApp.ts` hanya 22.1, `app.json` dan `AndroidManifest.xml` hanya 22.2. Task 19 dan 20 (logo produk) tidak berbagi berkas dengan task 21 sampai 23, jadi urutan gelombang tidak menghalangi keduanya.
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

- [~] 9. Verifikasi manual di perangkat (manual)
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
- [~] 18. Verifikasi manual di perangkat untuk lima butir baru (manual)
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
- [x] 19. Logo produk di Dashboard
  - Tampilkan logo BRImo dan Qita di Product_Picker Dashboard (Requirement 14, D25). Tanpa paket baru, tanpa mengubah berkas gambar, `STATE_VERSION` tetap 2, `PRODUCT_APPS` dan `ProductApp` tidak berubah.
  - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 14.11_
  - _Design: 14. Logo produk di Dashboard, D25_
  - [x] 19.1 Tulis constants/productLogos.ts dan tesnya
    - Ekspor `getProductLogo(productId: string): ImageSourcePropType | null`. `brimo` mengembalikan `require('../../assets/logo-brimo.png')`, `qita` mengembalikan `require('../../assets/logo-qita.png')`, id lain (termasuk string kosong) mengembalikan `null`. Periksa path relatif dari `QAvolution/src/constants` ke `QAvolution/assets` sebelum menulis. Jangan mengubah `constants/config.ts`, `types/product.ts`, dan berkas gambar.
    - Tes di QAvolution/src/constants/__tests__/productLogos.test.ts: aset di-mock lewat `jest.mock` atau `moduleNameMapper` yang sudah ada di jest-expo (periksa konfigurasi Jest dulu, jangan menambah paket). Periksa bahwa `brimo` dan `qita` tidak `null` dan berbeda satu sama lain, serta id tidak dikenal dan string kosong menghasilkan `null`. Periksa juga bahwa setiap id di `PRODUCT_APPS` terdaftar.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 14.1, 14.4, 14.8, 14.9, 14.10_
    - _Design: 14. Logo produk di Dashboard, D25_
  - [x] 19.2 Ubah components/AppCard.tsx dan screens/DashboardScreen.tsx
    - `AppCard`: prop opsional `logo?: ImageSourcePropType`. Bila ada, ganti Tile inisial dengan pembungkus 40x40 (sudut membulat sama dengan Tile, `overflow: 'hidden'`) berisi `Image` penuh ukuran, `resizeMode="contain"`, dan `accessibilityLabel` yang memuat `name`. Bila tidak ada, tampilkan Tile inisial seperti sebelumnya. Sorotan `selected`, `subtitle`, `trailing`, dan `onPress` tidak berubah, dan sorotan tidak menutupi logo. Cek pemakai lain `AppCard` dengan pencarian teks supaya perilaku tanpa `logo` tetap sama.
    - `DashboardScreen`: di Product_Picker (`ListGroup` > `AppCard`) teruskan `logo={getProductLogo(app.id) ?? undefined}`. Jangan mengubah Workspace dan layar lain, dan jangan menambah kunci i18n kecuali label aksesibilitas memang butuh teks baru (bila ya, id dan en dengan jumlah kunci sama).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 19.1_
    - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6, 14.7, 14.8_
    - _Design: 14. Logo produk di Dashboard, D25_
  - [x] 19.3 Checkpoint tsc dan jest penuh
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` tanpa perubahan hash.
    - Periksa dengan `git diff` bahwa `STATE_VERSION` masih 2, `package.json`, `constants/config.ts`, `types/product.ts`, dan berkas di `assets/` tidak berubah. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - _Depends on: 19.2_
    - _Requirements: 14.8, 14.9, 14.11_
    - _Design: Testing Strategy, D25_
- [~] 20. Verifikasi manual logo produk di perangkat (manual)
  - Pemeriksaan oleh manusia di perangkat. Task terpisah dari task 18 supaya lingkup task 18 tidak berubah. Hasil dicatat per butir.
  - _Depends on: 19.3_
  - _Requirements: 14.1, 14.2, 14.3, 14.5, 14.6, 14.7_
  - _Design: 14. Logo produk di Dashboard, D25_
  - Logo tampil: buka Dashboard, bagian "Pilih Produk" menampilkan logo BRImo dan logo Qita di kartu masing-masing, ukuran sama, tidak terpotong dan tidak melar.
  - Latar logo BRImo: periksa bahwa pola kotak-kotak transparan tidak terlihat di logo BRImo (terang dan gelap bila ada tema). Bila terlihat, catat sebagai temuan. Berkas gambar tidak diubah di fase ini.
  - Kartu terpilih: pilih BRImo lalu Qita. Kartu terpilih tetap jelas disorot dan logo tidak tertutup. Kartu tidak terpilih tampil normal.
  - Cadangan dan layar lain: Workspace dan layar lain tidak menampilkan logo dan tidak berubah. Bila ada produk tanpa logo (mis. id uji), kartunya tetap memakai Tile inisial.
- [x] 21. Validasi nama SC dan judul Confluence, judul detail project, dan judul TC
  - Requirement 15 dan 16 (K9, D26, D27): tolak SC ganda, judul SC tanpa tanggal dan jam, pengiriman evidence per TC ke halaman SC yang sudah ada dengan link tujuan yang dapat diganti, header detail project berbaris dua, dan judul TC yang dibungkus. Tanpa paket baru, `STATE_VERSION` tetap 2, dan tanpa mengubah Phase_1_Files. Asumsi A15 menunggu konfirmasi user: Draft boleh disimpan walau judul sudah ada, validasi hanya untuk membuat SC di Confluence dan menyimpan berstatus Dalam proses.
  - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8_
  - _Design: 15. Validasi nama SC dan judul Confluence, 16. Judul detail project dan judul TC, D26, D27, Property 24, Property 25, Property 26, Property 27_
  - [x] 21.1 Tulis fungsi murni judul dan validasi duplikat di utils/scTitle.ts dan utils/projectHeader.ts, beserta tes
    - `utils/scTitle.ts`: `buildScTitle(projectTitle)` mengembalikan `SC - <judul>` tanpa tanggal dan jam, `normalizeTitle(s)` (huruf kecil, spasi dilipat dan dipangkas), `isDuplicateTitle(title, existingTitles)`, dan `matchTcInPage(tc, pageTcs)` yang mencocokkan lewat nomor TC dahulu, lalu judul ternormalisasi, dan mengembalikan `{ found, index }`. Cek `utils/scenarioTcTitle.ts` dan `utils/confluenceBody.ts` dulu dan pakai ulang fungsi yang sudah ada bila cocok. Tanpa impor React atau native.
    - `utils/projectHeader.ts`: `formatProjectSubtitle(mode, status, tcCount, t)` menghasilkan `<Mode> - <Status> - <N> Test Case`, status diterjemahkan lewat kunci i18n.
    - Tes di QAvolution/src/utils/__tests__/scTitle.test.ts dan QAvolution/src/utils/__tests__/projectHeader.test.ts: contoh tetap (judul tanpa tanggal dan jam, duplikat berbeda huruf besar dan spasi, TC cocok lewat nomor, TC cocok lewat judul, TC tidak ditemukan, "Manual Mode - Draft - 5 Test Case") dan Property 24 sampai 27 dengan fast-check (`numRuns` 100).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 15.1, 15.2, 15.4, 15.5, 15.10, 15.11, 16.2, 16.3, 16.4, 16.7_
    - _Design: 15. Validasi nama SC dan judul Confluence, D26, D27, Property 24, Property 25, Property 26, Property 27_
  - [x] 21.2 Tulis pencarian judul SC dan pencarian TC di halaman SC di services/confluenceSearch.ts dengan tes fetch palsu
    - Ekspor `findPageByTitle(fetchFn, target, title)` yang mengembalikan `{ exists, pageId? }` dan `readScTcs(fetchFn, pageUrlOrId)` yang mengembalikan daftar `{ number, title }` TC di halaman SC. `fetchFn` disuntikkan. Pakai pola autentikasi dan penanganan kesalahan yang sama dengan `services/confluence.ts` dan `services/confluencePublish.ts` (baca dulu), tanpa mengubah kedua berkas itu. Kesalahan jaringan dan 401 atau 404 dikembalikan sebagai hasil terketik, bukan melempar.
    - Sambungkan pembuatan SC di jalur publish yang sudah ada: panggil `findPageByTitle` sebelum membuat halaman. Bila `exists`, hentikan dengan kesalahan `duplicate` tanpa membuat halaman. Bila pencarian gagal, hentikan dengan `searchFailed` tanpa membuat halaman. Perubahan di `services/confluencePublish.ts` sekecil mungkin dan tes lama tidak dilemahkan. Pembuatan scenario di aplikasi tidak bergantung pada hasil ini (Requirement 15.6).
    - Tes di QAvolution/src/services/__tests__/confluenceSearch.test.ts dengan fetch palsu: judul ada, judul tidak ada, kesalahan jaringan, 401 dan 404, halaman SC dengan beberapa TC, halaman tanpa TC, dan pembuatan SC berhenti tanpa memanggil endpoint tulis saat duplikat.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 21.1_
    - _Requirements: 15.2, 15.3, 15.6, 15.10, 15.11, 15.13_
    - _Design: 15. Validasi nama SC dan judul Confluence, D26_
  - [x] 21.3 Tambah tombol Kirim per TC, tombol kirim semua, field link Confluence yang bisa diganti di layar run, dan tolak simpan Dalam proses bila judul ada
    - Di screens/scenario/ScenarioRunScreen.tsx: field Link_Confluence_Tujuan (nilai awal dari tautan project, dapat diganti, divalidasi dengan fungsi tautan yang sudah ada di `utils/confluenceFolderUrl.ts`), tombol "Kirim" per TC, dan satu tombol "Kirim semua" di luar daftar TC. Pengiriman satu TC memakai `readScTcs` dan `matchTcInPage` pada halaman tujuan, lalu jalur unggah evidence yang sudah ada. Bila TC tidak ditemukan, tampilkan pesan yang menyebut TC itu dan jangan kirim. "Kirim semua" melaporkan TC yang gagal tanpa menghentikan TC lain. Pakai penanda `upload` di `utils/operationBusy.ts` selama pengiriman dan jangan mengubah penanda `run`.
    - Tombol "Kirim" per TC memakai komponen baris TC yang sudah diubah di 21.4. Jangan memindahkan tombol Open in Confluence dan Send/Resend yang ada di Run_Card.
    - Penyimpanan berstatus Dalam proses (transisi Draft ke Approved di layar atau store persetujuan yang sudah ada, cari dengan pencarian `setProjectStatus` dan `validateReadyForApproval`): panggil `findPageByTitle` dengan `buildScTitle`, tolak dengan pesan duplikat bila ada, dan jangan memeriksa simpan Draft (A15). Bila pencarian gagal, jangan lanjut dan tampilkan kesalahan yang dapat diulang.
    - Tambah kunci i18n di i18n/locales/scenario.ts untuk id dan en dengan jumlah kunci sama: `sc.send.tc` ("Kirim" / "Send"), `sc.send.all` ("Kirim semua" / "Send all"), `sc.confluence.linkLabel`, `sc.err.scDuplicate`, `sc.err.scSearchFailed`, dan `sc.err.tcNotFound`. Tes kamus di QAvolution/src/i18n/__tests__/scConfluenceKeys.test.ts.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 21.2, 21.4_
    - _Requirements: 15.2, 15.3, 15.4, 15.5, 15.7, 15.8, 15.9, 15.10, 15.12_
    - _Design: 15. Validasi nama SC dan judul Confluence, D26_
  - [x] 21.4 UI judul detail project berbaris dua dan judul TC yang dibungkus
    - screens/ProjectDetailScreen.tsx: header dua baris, baris 1 nama project dan baris 2 dari `formatProjectSubtitle` (mode, status diterjemahkan, jumlah TC dari `scenarioTestCasesForProject`). Nama project panjang tidak dipotong ke satu baris.
    - Komponen baris TC (`TcDropdown` di components/ dan `ProjectTestCaseDropdown`, cari dengan pencarian teks): hapus `numberOfLines` dan `ellipsizeMode` pada judul TC, beri `flexShrink: 1` agar judul membungkus ke baris bawah di samping chip dan ikon, nama lengkap tampil. Jangan mengubah perilaku buka dan tutup dan chip hasil.
    - Kunci i18n untuk mode di i18n/locales/workspace.ts (id dan en, jumlah kunci sama) dan pakai kunci status Workspace yang sudah ada (`ws.status.*`) bila cocok. Tes kamus di QAvolution/src/i18n/__tests__/projectHeaderKeys.test.ts.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 21.1_
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.8_
    - _Design: 16. Judul detail project dan judul TC, D27_
  - [x] 21.5 Checkpoint tsc dan jest penuh
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` tanpa perubahan hash.
    - Periksa dengan `git diff` bahwa `STATE_VERSION` masih 2, `package.json`, `utils/tokenStorage.ts`, `services/briam.ts`, `constants/theme.ts`, dan `screens/LoginScreen.tsx` tidak berubah, dan jumlah kunci i18n id dan en sama. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 21.1, 21.2, 21.3, 21.4_
    - _Requirements: 8.1, 8.3, 8.5, 8.6, 8.7, 8.8, 8.9, 15.13_
    - _Design: Testing Strategy, D26, D27_
- [x] 22. Tautan toko Qita dan deteksi aplikasi terpasang
  - Requirement 17 (D28, A16): Qita by BRI memakai paket `id.co.bri.brimons` dan tautan Play Store, BRImo dev memakai paket produksi `id.co.bri.brimo`, tiap produk mencoba paket terpasang lalu market, dan paket didaftarkan di `queries`. Asumsi A16 menunggu konfirmasi user. Tanpa paket baru dan tanpa mengubah `STATE_VERSION`.
  - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8_
  - _Design: 17. Tautan toko Qita dan deteksi aplikasi, D28_
  - [x] 22.1 Ubah productApps dan openApp (androidAltPackages, Qita) dengan tes
    - Baca `constants/config.ts` (`PRODUCT_APPS`), `types/product.ts`, dan `services/openApp.ts` dulu. Qita: `androidPackage` `id.co.bri.brimons` (dan `androidAltPackages` bila perlu), tautan toko `https://play.google.com/store/apps/details?id=id.co.bri.brimons`. BRImo dev: paket sama dengan produksi, `id.co.bri.brimo`. Tambah `androidAltPackages?: string[]` di tipe produk bila belum ada, sebagai field opsional.
    - Pisahkan urutan kandidat buka aplikasi (paket utama, paket alternatif, lalu `market://details?id=<paket>`, lalu tautan https Play Store) menjadi fungsi murni di berkas `.ts` agar dapat diuji. `openApp` memakai fungsi itu. Perilaku produk lain tidak berubah, dan tes lama yang mengacu ke paket produk diperbarui tanpa dilemahkan.
    - Tes di QAvolution/src/services/__tests__/openApp.test.ts (atau berkas tes `openApp` yang sudah ada): urutan kandidat Qita, tautan Play Store Qita, BRImo dev sama dengan produksi, dan produk tanpa paket alternatif.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.6, 17.8_
    - _Design: 17. Tautan toko Qita dan deteksi aplikasi, D28_
  - [x] 22.2 Daftarkan paket di app.json dan AndroidManifest queries
    - Tambah `id.co.bri.brimons` ke `manifestQueries` di `QAvolution/app.json` bersama `id.co.bri.brimo` yang sudah ada, dan ke `<queries>` di `QAvolution/android/app/src/main/AndroidManifest.xml` bila folder `android` ada. Bila folder `android` tidak ada (dibuat saat prebuild), catat di hasil task. Jangan mengubah bagian lain dan jangan menambah paket npm.
    - Validasi JSON `app.json` dengan `node -e "JSON.parse(require('fs').readFileSync('app.json','utf8'))"`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 17.5, 17.7, 17.8_
    - _Design: 17. Tautan toko Qita dan deteksi aplikasi, D28_
  - [x] 22.3 Checkpoint tsc dan jest penuh
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` tanpa perubahan hash.
    - Periksa dengan `git diff` bahwa `STATE_VERSION` dan `package.json` tidak berubah. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 22.1, 22.2_
    - _Requirements: 8.1, 8.3, 8.6, 8.7, 17.8_
    - _Design: Testing Strategy, D28_
- [~] 23. Verifikasi manual di perangkat untuk validasi SC, judul, dan Qita (manual)
  - Pemeriksaan oleh manusia di perangkat Android. Task terpisah dari task 18 dan 20 supaya lingkup keduanya tidak berubah. Hasil dicatat per butir. Deteksi aplikasi terpasang hanya dapat diuji di APK atau dev build yang dibuild ulang (bukan Expo Go).
  - _Depends on: 21.5, 22.3_
  - _Requirements: 15.2, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 16.1, 16.2, 16.5, 16.6, 17.4, 17.5, 17.7_
  - _Design: Testing Strategy, D26, D27, D28_
  - SC ganda: buat SC dengan judul yang sudah ada di folder tujuan. Pembuatan ditolak dengan pesan duplikat dan tidak ada halaman baru di Confluence. Dengan judul baru, SC dibuat dengan judul `SC - <judul project>` tanpa tanggal dan jam.
  - Simpan Dalam proses: setujui project (Dalam proses) dengan judul yang sudah ada, penyimpanan ditolak. Simpan ke Draft dengan judul yang sama tetap berhasil (A15). Scenario hasil Generate tetap muncul di aplikasi walau SC sudah ada di Confluence.
  - Kirim per TC: di layar run, tekan "Kirim" pada satu TC, evidence TC itu masuk ke TC yang benar di halaman SC yang sudah ada. Tekan "Kirim semua", semua TC terkirim, TC yang tidak ditemukan dilaporkan.
  - Ganti link: ganti Link_Confluence_Tujuan ke halaman SC lain, lalu kirim. Evidence masuk ke halaman yang baru, dan TC dicocokkan lewat nomor atau judul. Link yang tidak valid menampilkan kesalahan.
  - Judul detail project: baris 1 nama project, baris 2 "Manual Mode - Draft - N Test Case" (status mengikuti project, bahasa id dan en). Judul TC panjang di dropdown membungkus ke baris bawah dan tidak terpotong.
  - Qita dan BRImo: pada APK atau dev build yang dibuild ulang, tombol buka Qita membuka aplikasi bila terpasang (`id.co.bri.brimons`) dan membuka Play Store bila belum. BRImo dev membuka paket `id.co.bri.brimo`. Di Expo Go, catat bahwa deteksi tidak berlaku dan tautan toko dipakai.
- [x] 24. Tes koneksi ke confluence.bri.co.id
  - Requirement 18 (K10.2, D29): tes koneksi PAT memakai URL tetap `https://confluence.bri.co.id/` dari konstanta, bukan dari link folder project. Tanpa paket baru, `STATE_VERSION` tetap 2, dan allowlist host tidak diubah.
  - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9_
  - _Design: 18. Tes koneksi Confluence, D29, Property 29_
  - [x] 24.1 Ubah pemanggilan tes koneksi di patValidator.ts dan ConfluenceSettingsCard.tsx memakai CONFLUENCE_CONNECTION_TEST_URL
    - Tambah `export const CONFLUENCE_CONNECTION_TEST_URL = 'https://confluence.bri.co.id/'` di `constants/config.ts`. Baca dulu `services/patValidator.ts` dan `components/ConfluenceSettingsCard.tsx`, lalu ubah pemanggilan tes koneksi (`testConnection`) agar memakai konstanta itu, bukan host dari link folder project. Sukses menampilkan `connectedAs`. Gagal menampilkan pesan token tidak valid, jaringan atau VPN, atau host. Validasi PAT dan allowlist host tidak diubah. Pakai kunci i18n yang sudah ada bila cocok, dan bila menambah kunci, id dan en berjumlah sama.
    - Tes di QAvolution/src/services/__tests__/ (mis. `patValidator.test.ts` atau berkas tes yang sudah ada) dengan fetch palsu: panggilan memakai `CONFLUENCE_CONNECTION_TEST_URL` apa pun link folder yang diberikan (Property 29), sukses dengan `connectedAs`, 401, kesalahan jaringan, dan host.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8_
    - _Design: 18. Tes koneksi Confluence, D29, Property 29_
  - [x] 24.2 Checkpoint tsc dan jest penuh
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` tanpa perubahan hash.
    - Periksa dengan `git diff` bahwa `STATE_VERSION` dan `package.json` tidak berubah. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 24.1_
    - _Requirements: 18.7, 18.8, 18.9_
    - _Design: Testing Strategy, D29_
- [x] 25. Kirim OTP otomatis
  - Requirement 19 (K10.3, D30): verifikasi OTP terkirim sendiri saat enam digit terisi. Perubahan terbatas pada `components/ui/OtpInput.tsx` dan fungsi murni baru. `screens/LoginScreen.tsx` dan `handleOtp` tidak diubah, sehingga hash di `preservation.test.ts` tetap.
  - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_
  - _Design: 19. Kirim OTP otomatis, D30, Property 28_
  - [x] 25.1 Tulis utils/otpAutoSubmit.ts dan tesnya
    - Ekspor `shouldAutoSubmitOtp(value: string, length: number, lastSubmitted: string | null): boolean` yang bernilai `true` hanya bila `value.length === length` dan `value !== lastSubmitted`. Fungsi murni tanpa impor React atau native.
    - Tes di QAvolution/src/utils/__tests__/otpAutoSubmit.test.ts: contoh (kurang dari enam digit, enam digit, nilai sama dikirim lagi, nilai berubah) dan Property 28 dengan fast-check (`numRuns` 100).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 19.1, 19.2, 19.3, 19.5_
    - _Design: 19. Kirim OTP otomatis, D30, Property 28_
  - [x] 25.2 Ubah components/ui/OtpInput.tsx memanggil onSubmit tepat sekali saat nilai lengkap
    - Baca dulu `components/ui/OtpInput.tsx` dan cara `LoginScreen.tsx` memakainya. Tambah efek yang memanggil `shouldAutoSubmitOtp(value, 6, lastSubmittedRef.current)`. Bila hasilnya `true`, catat nilai di `ref` lalu panggil `onSubmit` satu kali. Reset `ref` saat nilai kurang dari enam digit. Jangan mengubah `screens/LoginScreen.tsx` dan jangan mengubah `handleOtp`. Bila `onSubmit` tidak dapat tersambung ke `handleOtp` tanpa mengubah `LoginScreen.tsx`, berhenti dan laporkan sebagai pertanyaan. Tombol Verifikasi tetap berfungsi.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 25.1_
    - _Requirements: 19.1, 19.2, 19.3, 19.4, 19.6_
    - _Design: 19. Kirim OTP otomatis, D30_
  - [x] 25.3 Checkpoint tsc dan jest penuh
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` di `QAvolution`. Hasil hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - Jalankan `npx jest` di `QAvolution`. Seluruh suite harus lulus, termasuk `preservation.test.ts` tanpa perubahan hash.
    - Periksa dengan `git diff` bahwa `STATE_VERSION`, `package.json`, dan `screens/LoginScreen.tsx` tidak berubah. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 25.2_
    - _Requirements: 19.6, 19.7_
    - _Design: Testing Strategy, D30_
- [~] 26. Verifikasi tes koneksi dan auto-submit OTP di perangkat (manual)
  - Pemeriksaan oleh manusia di perangkat Android. Hasil dicatat per butir.
  - _Depends on: 24.2, 25.3_
  - _Requirements: 18.2, 18.3, 18.4, 18.5, 19.1, 19.4_
  - _Design: Testing Strategy, D29, D30_
  - Tes koneksi sukses: dengan PAT valid dan VPN aktif, tekan tombol tes koneksi di pengaturan PAT. Tampil "Terhubung sebagai <nama>".
  - PAT salah: masukkan PAT yang salah, lalu tekan tes koneksi. Tampil pesan token tidak valid.
  - Jaringan: matikan VPN, lalu tekan tes koneksi. Tampil pesan jaringan.
  - OTP otomatis: di layar login, isi enam digit OTP. Verifikasi terkirim sendiri satu kali tanpa menekan tombol Verifikasi. Kurang dari enam digit tidak terkirim, dan tombol Verifikasi tetap berfungsi.
- [x] 27. Judul header editor dan review
  - Judul halaman edit (ScenarioEditorScreen) dan review (ScenarioReviewScreen) setelah Generate atau simpan project harus sama dengan Detail_Project: baris 1 nama project, baris 2 "<Mode> - <Status> - N Test Case".
  - _Requirements: 16.1_
  - _Design: 16 (formatProjectHeaderLines, utils/projectHeader.ts)_
  - [x] 27.1 Terapkan formatProjectHeaderLines di QAvolution/src/screens/scenario/ScenarioEditorScreen.tsx dan QAvolution/src/screens/scenario/ScenarioReviewScreen.tsx. Ikuti pola ProjectDetailScreen. Jalankan tsc dan jest untuk berkas terkait.
- [x] 28. Qita tidak muncul di Dashboard dan Workspace
  - Project Qita yang disimpan ke Draft saat produk aktif Qita tidak tampil di Dashboard Qita dan Workspace Qita.
  - [x] 28.1 Selidiki penyebabnya (product id dari form, produk aktif, atau filter daftar) dan perbaiki. Tambah tes regresi. Jalankan tsc dan jest untuk berkas terkait.
- [x] 29. PAT tanpa link folder
  - Simpan PAT harus bisa dilakukan tanpa link folder yang valid. Tes koneksi memakai host dari link yang diisi (format link yang sudah dipakai: /x/ atau /spaces/...), dan untuk https://confluence.bri.co.id/ harus berhasil saat PAT valid.
  - [x] 29.1 Ubah QAvolution/src/components/ConfluenceSettingsCard.tsx dan QAvolution/src/services/patValidator.ts: simpan PAT tidak lagi mewajibkan link folder valid; base URL tes koneksi diambil dari host link yang valid bila ada, jika tidak memakai CONFLUENCE_CONNECTION_TEST_URL. Perbarui tes patValidator. Jalankan tsc dan jest untuk berkas terkait.
- [x] 30. Istilah manual testing
  - Semua kalimat automation diganti manual testing. Contoh: "Approved - Continue to run" menjadi "Approve - Continue to testing".
  - [x] 30.1 Cari (grep) kata automation, otomatis, run, dan Continue to run di QAvolution/src/i18n/locales/*.ts dan teks UI; ganti dengan istilah manual testing di id dan en; perbarui tes kamus yang terdampak. Jalankan tsc dan jest untuk berkas terkait.
- [x] 31. Section per TC di halaman Confluence
  - Tiap TC berada di section sendiri. Blok TC: heading "TEST SCENARIO DETAIL & SCREEN CAPTURE", paragraf "--copy begin--", tabel TC, lalu paragraf "--copy end--" sebelum section TC berikutnya.
  - [x] 31.1 Ubah QAvolution/src/utils/confluenceBody.ts (buildConfluenceStorageBody) sesuai format di atas. Perbarui tes confluenceBody.* yang mengharapkan format lama, dengan alasan jelas. Jalankan tsc dan jest untuk berkas terkait.
- [x] 32. Halaman SC dibuat saat persetujuan, evidence dikirim per TC
  - Saat Setuju dan Lanjutkan, halaman SC dibuat jika judul belum dipakai, dengan semua TC berstatus NOT RUN. Pada tahap testing, user mengirim evidence dan status per TC (tombol Kirim di tiap TC) atau semua TC sekaligus (tombol di luar daftar TC). Status Pass, Fail, atau Blocked diperbarui di halaman itu.
  - [x] 32.1 Saat persetujuan di ScenarioReviewScreen.tsx dan store/publish: buat halaman skeleton (judul dari buildScPageTitle, cek checkScTitleFree, TC dengan NOT RUN). Tolak bila judul sudah dipakai. Jalankan tsc dan jest untuk berkas terkait.
  - [x] 32.2 Pada layar run (ScenarioRunScreen.tsx) hubungkan Kirim per TC dan Kirim semua ke sendTcEvidence agar memperbarui section TC di halaman (evidence dan kolom Result). Jalankan tsc dan jest untuk berkas terkait.
  - [x] 32.3 Tes alur dengan fetch palsu (services/__tests__). Jalankan tsc dan jest untuk berkas terkait.
- [x] 33. Lanjutkan testing dari Workspace
  - Project Dalam proses (Approved) bisa dibuka dari Workspace dan langsung melanjutkan testing, tanpa ke Dashboard.
  - [x] 33.1 ProjectDetailScreen.tsx menampilkan tombol Lanjutkan testing untuk Approved (dan Draft tetap Lanjutkan); membuka langkah run. Jalankan tsc dan jest untuk berkas terkait.
- [x] 34. Checkpoint tsc dan jest penuh (bug fixing)
  - [x] 34.1 Jalankan tsc (hanya 2 error lama di EvidenceAnnotator.tsx boleh tersisa) dan jest penuh. Perbaiki kegagalan dari task 27 sampai 33.
- [~] 35. Verifikasi manual bug fixing Phase 9 (manual)
  - Butir: judul edit dan review; Qita muncul di Dashboard dan Workspace; PAT tersimpan dan tes koneksi; istilah manual; section per TC dengan pemisah; SC dibuat saat Approve; Kirim per TC dan semua memperbarui Confluence; Lanjutkan testing dari Workspace.
- [x] 36. Progres testing tersimpan dan tampil di Workspace
  - Saat user keluar di tengah testing, status progres tersimpan: jumlah TC Pass, Fail, Blocked, dan evidence yang sudah terisi. Progres tampil di daftar Workspace dan di detail project (contoh "Dalam proses: 1/27 Pass"). Project tidak otomatis menjadi Completed. Status Completed hanya diubah user lewat tombol "Tandai selesai" saat semua TC sudah dicatat (Pass maupun Fail).
  - _Requirements: 10.1, 20.5_
  - [x] 36.1 Simpan hasil TC per project (draft run yang tersimpan, progres Pass/Fail/Blocked dan evidence) setiap kali TC diubah atau evidence dikirim; hitung progres dari data tersimpan; tambahkan tombol "Tandai selesai" di detail project (status Approved -> Completed, hanya bila user menekan); hapus auto-complete di confirmRun untuk project yang belum ditandai user. Tes store: progres tersimpan dan terhitung ulang setelah serialize dan deserialize; Completed tidak berubah otomatis. Jalankan tsc dan jest untuk berkas terkait.
- [x] 37. Section per TC di halaman Confluence memakai layout section
  - Tiap TC dibungkus section Confluence (layout single column, seperti tombol "Add section" di editor). Blok TC: "TEST SCENARIO DETAIL & SCREEN CAPTURE", "--copy begin--", tabel TC, lalu "--copy end--" di luar tabel sebelum section berikutnya. Halaman yang dibuat saat approve harus memuat section ini untuk tiap TC.
  - _Requirements: 20.7_
  - [x] 37.1 Ubah buildConfluenceStorageBody (QAvolution/src/utils/confluenceBody.ts) agar setiap blok TC berada di dalam <ac:layout><ac:layout-section ac:type="single"><ac:layout-cell> ... </ac:layout-cell></ac:layout-section></ac:layout>. Pastikan applyTcUpdates (QAvolution/src/utils/confluenceTcUpdate.ts) tetap menemukan sel Result di dalam layout. Perbarui tes confluenceBody.* dan confluenceTcUpdate. Jalankan tsc dan jest untuk berkas terkait.
- [x] 38. Kirim evidence per TC menyimpan progres dan memperbarui Result
  - Saat TC dikirim (per TC atau semua), status TC di apps tersimpan dan progres di daftar project bertambah. Halaman Confluence menampilkan Result TC itu (Pass/Fail/Blocked).
  - [x] 38.1 Hubungkan sendTcEvidence (QAvolution/src/store/StoreProvider.tsx dan ScenarioRunScreen.tsx) ke penyimpanan progres 36.1: setelah berhasil, status TC dicatat di project. Jika halaman belum punya section untuk TC itu, tampilkan pesan jelas. Jalankan tsc dan jest untuk berkas terkait.
- [~] 39. Verifikasi manual bug fixing Phase 9 part 2 (manual)
  - Progres tersimpan saat keluar testing dan tampil di Workspace; Tandai selesai hanya oleh user; halaman Confluence punya section per TC dengan --copy end/begin di luar tabel; kirim evidence memperbarui Result.
  - _Depends on: 36.1, 37.1, 38.1_

- [x] 40. Koneksi Jira dengan PAT
  - Tes koneksi Jira memakai PAT di base URL `https://jira.bri.co.id` (Requirement 21).
  - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6_
  - _Design: 21. Koneksi Jira dengan PAT_
  - [x] 40.1 Tulis services/jira.ts: fungsi `testJiraConnection(fetchFn, pat)`
    - Panggil `GET https://jira.bri.co.id/rest/api/2/myself` dengan `Authorization: Bearer <pat>`. Kembalikan `{ ok: true }` atau `{ ok: false, reason: 'unauthorized' | 'network' | 'unknown' }`. `fetchFn` disuntikkan. Jangan melempar kesalahan ke pemanggil.
    - Tes di QAvolution/src/services/__tests__/jira.test.ts dengan fetch palsu: 200 sukses, 401 dan 403 unauthorized, kesalahan jaringan, dan status lain unknown. Pastikan header Bearer dikirim.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 21.2, 21.3, 21.4, 21.5_
    - _Design: 21. Koneksi Jira dengan PAT_
  - [x] 40.2 Tambah field PAT Jira dan tombol "Tes koneksi Jira" di komponen pengaturan
    - Simpan PAT Jira memakai penyimpanan PAT yang sudah ada dengan kunci terpisah dari PAT Confluence. Tombol memanggil `testJiraConnection` dan menampilkan snackbar sukses atau pesan kesalahan sesuai alasan.
    - Teks baru lewat i18n id dan en dengan jumlah kunci sama. Jangan mengubah `services/briam.ts`, `utils/tokenStorage.ts`, dan `constants/theme.ts`.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 40.1_
    - _Requirements: 21.1, 21.3, 21.4, 21.5, 21.6_
    - _Design: 21. Koneksi Jira dengan PAT_
  - [x] 40.3 Checkpoint tes dan typecheck Jira
    - Jalankan `node node_modules/typescript/bin/tsc --noEmit` dan `npx jest` di `QAvolution`. Hasil tsc hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`.
    - _Depends on: 40.2_
    - _Requirements: 21.6_
    - _Design: Testing Strategy_

- [x] 41. Kirim ulang tanpa halaman SC ganda
  - Send dan Resend memperbarui halaman SC yang sudah ada (Requirement 22).
  - _Requirements: 22.1, 22.2, 22.3_
  - _Design: 22. Kirim ulang tanpa duplikat_
  - [x] 41.1 Ubah jalur `publishRun` untuk RunCard di services/confluencePublish.ts dan pemakai RunCard
    - Bila run sudah memiliki `scPageId`, panggil jalur update halaman. Bila belum, buat halaman satu kali. Tombol dinonaktifkan selama pengiriman. Perubahan di `RunCard` hanya pada tombol dan pemanggilan, tidak pada tampilannya.
    - Tes dengan fetch palsu: halaman ada (update), halaman belum ada (buat sekali), dan pengiriman kedua tidak membuat halaman.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 22.1, 22.2, 22.3_
    - _Design: 22. Kirim ulang tanpa duplikat_

- [x] 42. Pesan hijau evidence terkirim
  - Pesan sukses kirim evidence berwarna hijau (Requirement 23).
  - _Requirements: 23.1, 23.2_
  - _Design: 23. Pesan hijau_
  - [x] 42.1 Ubah pesan sukses kirim evidence dan tambah kunci i18n
    - Pesan sukses memakai warna dari tema yang sudah ada untuk status sukses. Kunci baru `confluence.evidence.sent` (id: "Evidence terkirim ke SC Page", en: "Evidence sent to the SC Page"). Pesan gagal tidak berwarna hijau.
    - Tes kamus dan tes komponen sederhana bila sudah ada pola tesnya.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 23.1, 23.2_
    - _Design: 23. Pesan hijau_

- [x] 43. Pilihan setelah halaman SC dibuat
  - Dua pilihan setelah SC berhasil dibuat (Requirement 24).
  - _Requirements: 24.1, 24.2, 24.3, 24.4_
  - _Design: 24. Pilihan setelah SC dibuat_
  - [x] 43.1 Tampilkan pilihan "Tetap di update status TC" dan "Buka produk" setelah pembuatan SC
    - Pilihan muncul sekali setelah `createScSkeleton` atau jalur pembuatan SC berhasil. "Buka produk" memakai `openApp` yang sudah ada. "Tetap" hanya menutup pilihan. Teks lewat i18n id dan en.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 42.1_
    - _Requirements: 24.1, 24.2, 24.3, 24.4_
    - _Design: 24. Pilihan setelah SC dibuat_

- [x] 44. Sprint summary status TC dan project
  - Hitungan Not yet, status project Done, In progress, dan Draft (Requirement 25).
  - _Requirements: 25.1, 25.2, 25.3, 25.4_
  - _Design: 25. Sprint summary status_
  - [x] 44.1 Perluas store/sprintScenarioSummary.ts dengan notYet dan jumlah status project, beserta tes
    - Tambah field `notYet` (TC dengan hasil NOT RUN atau belum ada run), `doneProjects`, `inProgressProjects`, dan `draftProjects`. Hitung dari `Project.status` (Completed, Approved, Draft) dan TC dari project yang ada di Sprint_Window, termasuk yang Dalam proses. Jangan ubah `sprintSummary` di `store/selectors.ts`.
    - Tes di QAvolution/src/store/__tests__/sprintScenarioSummary.test.ts: contoh tiap status, TC tanpa run, Blocked tidak dihitung, dan properti fast-check bahwa Pass + Fail + Not yet sama dengan jumlah TC terhitung untuk run tanpa Blocked.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 25.1, 25.2, 25.3, 25.4_
    - _Design: 25. Sprint summary status_
  - [x] 44.2 Tampilkan Not yet dan jumlah project di screens/DashboardScreen.tsx dan i18n/locales/dashboard.ts
    - Tambah tile atau baris untuk Not yet dan tiga jumlah project (Done, In progress, Draft). Teks lewat i18n id dan en dengan jumlah kunci sama. Window tetap dari task 7.5.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 44.1_
    - _Requirements: 25.1, 25.2_
    - _Design: 25. Sprint summary status_

- [x] 45. Recent History mencatat aktivitas user
  - Pencatatan aksi user ke Recent History (Requirement 26).
  - _Requirements: 26.1, 26.2, 26.3_
  - _Design: 26. Recent History_
  - [x] 45.1 Catat aksi user lewat store yang sudah ada dan tes
    - Cari mekanisme Recent History di store yang sudah ada (`quickHistory` atau entri Activity). Tambahkan pencatatan untuk aksi create, simpan ke Draft, approve, kirim evidence, tandai selesai, dan hapus project. Entri berisi waktu, jenis aksi, dan nama project.
    - Tes di QAvolution/src/store/__tests__/activityHistory.test.ts: tiap aksi menambah satu entri, urutan terbaru di atas, dan entri memuat tiga field.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 26.1, 26.2, 26.3_
    - _Design: 26. Recent History_

- [x] 46. Heading TC sekali di halaman SC
  - Heading "TEST SCENARIO DETAIL & SCREEN CAPTURE" hanya di atas TC 01 (Requirement 27). Menggantikan bagian heading per TC pada task 37.1.
  - _Requirements: 27.1, 27.2, 27.3_
  - _Design: 27. Heading TC sekali_
  - [x] 46.1 Ubah `buildConfluenceStorageBody` di utils/confluenceBody.ts dan tesnya
    - Heading ditulis satu kali sebelum blok TC pertama. Setiap blok TC tetap dibungkus `--copy begin--` dan `--copy end--`. Heading per TC dihapus.
    - Perbarui tes body yang memeriksa heading per TC. Jangan melemahkan tes lain.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 27.1, 27.2, 27.3_
    - _Design: 27. Heading TC sekali_

- [x] 47. Checkpoint tes dan typecheck permintaan baru
  - Pastikan Requirement 21 sampai 27 lolos tes dan typecheck.
  - _Depends on: 40.3, 41.1, 42.1, 43.1, 44.2, 45.1, 46.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - _Design: Testing Strategy_
  - Jalankan `node node_modules/typescript/bin/tsc --noEmit` dan `npx jest` di `QAvolution`. Hasil tsc hanya boleh menyisakan dua kesalahan lama di `EvidenceAnnotator.tsx`. `STATE_VERSION` tetap 2 dan `package.json` tidak berubah. Bila ada yang gagal, tanyakan ke user sebelum melanjutkan.

- [x] 48. Ringkasan Sprint dipisah menjadi Project dan Test Case
  - Kartu Project dan kartu Test Case terpisah (Requirement 28).
  - _Requirements: 28.1, 28.2, 28.3, 28.4_
  - _Design: 28. Ringkasan Sprint dipisah_
  - [x] 48.1 Tambah fungsi murni pemisah hitungan di store/sprintScenarioSummary.ts dan tesnya
    - Pastikan Total Test Case = Pass + Fail + Blocked + Not yet untuk TC di Sprint_Window. Not yet = TC tanpa hasil atau belum dikerjakan. Pertahankan field lama.
    - Tes di QAvolution/src/store/__tests__/sprintScenarioSummary.test.ts: tambah contoh, jangan melemahkan tes lama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 28.2, 28.3, 28.4_
    - _Design: 28. Ringkasan Sprint dipisah_
  - [x] 48.2 Tampilkan dua kartu di screens/DashboardScreen.tsx dan i18n/locales/dashboard.ts
    - Kartu Project: Total Project, Done, In progress, Draft. Kartu Test Case: Total Test Case, Pass, Fail, Not yet. Gabungkan baris status dan tile lama ke dua kartu ini tanpa duplikasi.
    - Teks baru lewat i18n id dan en dengan jumlah kunci sama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 48.1_
    - _Requirements: 28.1, 28.2, 28.3_
    - _Design: 28. Ringkasan Sprint dipisah_

- [x] 49. Recent History mencatat aksi jelas
  - Satu entri per aksi dengan label Create scenario, Update status, dan Delete project (Requirement 29).
  - _Requirements: 29.1, 29.2, 29.3, 29.4_
  - _Design: 29. Recent History_
  - [x] 49.1 Ubah pencatatan aktivitas di store/scenario.ts dan StoreProvider.tsx agar satu aksi satu entri
    - Create scenario (satu entri saat project dibuat), Update status (satu entri saat hasil TC disimpan, berisi ringkasan Pass, Fail, Blocked), Delete project (satu entri). Hapus entri ganda seperti "Project created" dan "Evidence recorded" yang mencatat aksi sama. Sesuaikan jenis aktivitas di types/workspace.ts dan i18n/messages.ts.
    - Tes di QAvolution/src/store/__tests__/activityHistory.test.ts: satu aksi satu entri, label sesuai aksi, dan tidak ada entri ganda.
    - Jalankan tsc dan jest untuk berkas terkait. STATE_VERSION tetap 2.
    - _Requirements: 29.1, 29.2, 29.3, 29.4_
    - _Design: 29. Recent History_

- [x] 50. PAT Jira tersimpan tampil masked
  - Tampilan PAT Jira tersimpan mengikuti pola PAT Confluence (Requirement 30).
  - _Requirements: 30.1, 30.2, 30.3, 30.4_
  - _Design: 30. PAT Jira masked_
  - [x] 50.1 Ubah components/JiraSettingsCard.tsx: tampilan tersimpan dengan masking, Replace PAT, dan Delete PAT
    - Bila PAT tersimpan, tampilkan "Jira PAT saved on this device", ikon kunci, nilai masked seperti `•••••••• + 4 karakter terakhir`, tombol Replace PAT dan Delete PAT. Tombol Delete memanggil penghapusan di utils/jiraCredentials.ts (tambahkan fungsi delete bila belum ada). Field input hanya tampil saat tidak ada PAT atau saat Replace ditekan.
    - Ambil empat karakter terakhir dari penyimpanan lewat fungsi murni yang diuji. Tes di QAvolution/src/utils/__tests__/jiraCredentials.test.ts untuk masking dan delete.
    - Teks baru lewat i18n id dan en dengan jumlah kunci sama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 30.1, 30.2, 30.3, 30.4_
    - _Design: 30. PAT Jira masked_

- [x] 51. Tes koneksi Confluence tanpa folder link
  - Hapus field folder link dan sisakan tombol Test connection (Requirement 31).
  - _Requirements: 31.1, 31.2, 31.3_
  - _Design: 31. Tes koneksi Confluence_
  - [x] 51.1 Ubah components/ConfluenceSettingsCard.tsx: hapus field "Confluence folder link", tombol Test connection memakai CONFLUENCE_CONNECTION_TEST_URL
    - Pastikan tes koneksi tidak membaca link folder. Perbarui tes di services/__tests__/patValidator.test.ts bila mengharapkan link folder. Jangan melemahkan tes.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 31.1, 31.2, 31.3_
    - _Design: 31. Tes koneksi Confluence_

- [x] 52. Evidence per device statis dan berurutan dalam satu baris
  - Device dipilih saat menambah evidence, capture satu device berurutan ke kanan, dan tiga device tetap (Requirement 32, 33, 34).
  - _Requirements: 32.1, 32.2, 32.3, 33.1, 33.2, 33.3, 33.4, 34.1, 34.2_
  - _Design: 32. Evidence per device_
  - [x] 52.1 Tulis fungsi murni model evidence per device di utils/evidenceDevices.ts dan tesnya
    - Konstanta `EVIDENCE_DEVICES = ['android', 'ios', 'huawei']`. Fungsi `appendEvidence(rows, device, item)` menambah item ke baris device itu di ujung kanan (membuat baris bila belum ada), dan tidak pernah membuat dua baris untuk device sama. Fungsi `evidenceRowsOf(list)` mengelompokkan per device sesuai urutan.
    - Tes di QAvolution/src/utils/__tests__/evidenceDevices.test.ts: contoh tiga capture Android berurutan, device berbeda membuat baris terpisah, dan properti fast-check bahwa setiap device paling banyak satu baris.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 32.3, 33.2, 33.3, 34.1, 34.2_
    - _Design: 32. Evidence per device_
  - [x] 52.2 Ubah editor evidence di screens/scenario/ScenarioRunScreen.tsx dan komponen evidence terkait
    - Saat menambah evidence, device dipilih di aksi tambah (tiga tombol tetap). Hapus pilihan device terpisah di bawah evidence. Setiap device tampil sebagai satu baris horizontal; capture baru ditambahkan di ujung kanan baris device itu.
    - Pakai fungsi dari 52.1. Jangan mengubah pengiriman evidence (sendTcEvidence).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 52.1_
    - _Requirements: 32.1, 32.2, 33.1, 33.2, 33.3, 34.1_
    - _Design: 32. Evidence per device_

- [x] 53. Detail project tanpa label Not sent dan dengan evidence read-only
  - Hapus label "Confluence · Not sent" pada project Dalam proses dan tampilkan evidence di dropdown TC (Requirement 35, 36).
  - _Requirements: 35.1, 35.2, 36.1, 36.2, 36.3_
  - _Design: 35. dan 36. Detail project_
  - [x] 53.1 Ubah screens/ProjectDetailScreen.tsx dan components/RunCard.tsx
    - Hapus label "Confluence · Not sent" untuk project Approved. Dropdown TC menampilkan evidence tersimpan secara read-only memakai komponen tampilan dari 52.2, tanpa tombol edit atau hapus. TC tanpa evidence menampilkan "No Evidence".
    - Tombol kirim ke Confluence tetap ada.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 52.2_
    - _Requirements: 35.1, 35.2, 36.1, 36.2, 36.3_
    - _Design: 35. dan 36. Detail project_

- [x] 54. Continue testing: evidence terkirim, tombol Send, status TC, label, dan judul
  - Aturan Remove, tombol Send, status TC inline, label "Update and Send All", dan judul penuh di halaman Continue testing (Requirement 37, 38, 39, 40, 41).
  - _Requirements: 37.1, 37.2, 37.3, 38.1, 38.2, 39.1, 39.2, 40.1, 40.2, 41.1, 41.2_
  - _Design: 37. sampai 41. Continue testing_
  - [x] 54.1 Ubah screens/scenario/ScenarioRunScreen.tsx dan komponen terkait di Continue testing
    - Evidence yang sudah terkirim tidak menampilkan Remove. Remove hanya untuk evidence yang belum terkirim. Tambah evidence baru pada device yang sama tetap bisa.
    - Tombol Send nonaktif bila tidak ada evidence baru yang belum terkirim. Aktif bila ada.
    - Tampilkan status Pass, Fail, Blocked, atau No result yet pada baris TC tanpa membuka dropdown, dan perbarui setelah hasil berubah.
    - Ganti label tombol "Send All" menjadi "Update and Send All" di id dan en. "Update and Send All" memperbarui status TC walau tidak ada evidence baru.
    - Judul project di header tampil penuh dan membungkus, subtitle tetap di bawah. Hapus numberOfLines dan ellipsizeMode pada header.
    - Teks baru lewat i18n id dan en dengan jumlah kunci sama. Perbarui tes kamus yang terdampak.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 52.2, 53.1_
    - _Requirements: 37.1, 37.2, 37.3, 38.1, 38.2, 39.1, 39.2, 40.1, 40.2, 41.1, 41.2_
    - _Design: 37. sampai 41. Continue testing_

- [x] 55. Checkpoint tes dan typecheck temuan UI
  - Pastikan Requirement 28 sampai 41 lolos tes dan typecheck.
  - _Depends on: 48.2, 49.1, 50.1, 51.1, 52.2, 53.1, 54.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - _Design: Testing Strategy_
  - Jalankan `node node_modules/typescript/bin/tsc --noEmit` dan jest penuh di `QAvolution`. Hasil tsc hanya boleh menyisakan dua error lama di `EvidenceAnnotator.tsx`. STATE_VERSION tetap 2, package.json tidak berubah.

- [x] 56. Logo QAvolution di halaman OTP bersih
  - Hapus garis di atas ikon logo pada halaman OTP (Requirement 42).
  - _Requirements: 42.1, 42.2_
  - _Design: 42. Logo OTP_
  - [x] 56.1 Perbaiki logo QAvolution di halaman OTP
    - Cari komponen atau aset logo yang dipakai LoginScreen di langkah OTP (cari lewat pencarian teks "logo" dan nama aset di assets/). Hapus garis tambahan di atas ikon. Jangan ubah alur login, `LoginScreen.tsx` hanya boleh berubah bila logo ada di sana, dan tetap sekecil mungkin. Bila perubahan menyentuh LoginScreen.tsx, hash di preservation.test.ts harus diperbarui dengan alasan tertulis.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 42.1, 42.2_
    - _Design: 42. Logo OTP_

- [~] 57. Perbaikan Dashboard
  - Label Total Test Case penuh dan Recent History lima entri dengan scroll (Requirement 43.1, 43.2).
  - _Requirements: 43.1, 43.2_
  - _Design: 43. Dashboard_
  - [x] 57.1 Tampilkan label Total Test Case penuh di screens/DashboardScreen.tsx
    - Hapus numberOfLines atau ellipsis pada label tile Total Test Case. Izinkan membungkus.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 43.1_
    - _Design: 43. Dashboard_
  - [x] 57.2 Batasi Recent History ke lima entri dengan scroll di screens/DashboardScreen.tsx
    - Tampilkan lima entri terbaru. Bila lebih, daftar dapat di-scroll di dalam kartu (ScrollView bertinggi tetap atau FlatList di dalam kartu). Urutan terbaru di atas tetap.
    - Pakai fungsi yang sudah ada untuk urutan (quickHistory). Tambah tes murni bila ada pemotongan di luar komponen.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 43.2_
    - _Design: 43. Dashboard_

- [x] 58. Folder link Confluence wajib di form Create Project Manual dan Generate
  - Field link folder tidak lagi opsional (Requirement 43.3).
  - _Requirements: 43.3_
  - _Design: 43. Form wajib_
  - [x] 58.1 Ubah screens/scenario/NewProjectScreen.tsx dan screens/scenario/ScenarioImportScreen.tsx
    - Hapus label "(optional)" dan jadikan field wajib. Validasi: tombol simpan atau lanjut nonaktif atau menampilkan pesan bila kosong. Pakai pola validasi form yang sudah ada.
    - Tes validasi murni bila ada helper form. Tambah kunci i18n bila perlu (id dan en sama jumlahnya).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 43.3_
    - _Design: 43. Form wajib_

- [~] 59. Continue testing: notifikasi, SC Page, dan tautan
  - Notifikasi hasil update dan upload, notifikasi SC Page dibuat, tautan tujuan diganti ke SC Page, dan tombol Buka SC Page (Requirement 44.1 sampai 44.3, 49).
  - _Requirements: 44.1, 44.2, 44.3, 49.1, 49.2_
  - _Design: 44. dan 49. Continue testing_
  - [x] 59.1 Notifikasi hasil "Update and Send All" di screens/scenario/ScenarioRunScreen.tsx
    - Setelah update dan upload selesai, tampilkan snackbar sukses bila semua berhasil, atau pesan gagal yang menyebut TC atau bagian yang gagal. Pakai hasil yang sudah dikembalikan sendTcEvidence atau fungsi update yang ada.
    - Teks baru lewat i18n id dan en dengan jumlah kunci sama.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 44.1_
    - _Design: 44. Continue testing_
  - [x] 59.2 Setelah SC Page dibuat: notifikasi, field tujuan berisi tautan SC Page, field read-only, dan tombol Buka SC Page
    - Setelah pembuatan SC berhasil, tampilkan "SC Page berhasil dibuat" dan ganti nilai field "Target Confluence link" dengan tautan SC Page. Field itu read-only bila SC Page sudah ada. Tambahkan tombol "Buka SC Page" yang membuka tautan (Linking.openURL). Simpan tautan SC Page di project bila belum ada (cek field scPage yang sudah ada).
    - Teks baru lewat i18n id dan en.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 59.1_
    - _Requirements: 44.2, 44.3, 49.1, 49.2_
    - _Design: 44. dan 49. Continue testing_

- [x] 60. Detail project: tombol Lihat SC Page dan Delete dengan konfirmasi
  - Tombol Lihat page SC di Confluence menggantikan Send to Confluence bila SC Page sudah ada. Tombol Delete lebih besar dan membuka pop-up Cancel dan Delete (Requirement 45).
  - _Requirements: 45.1, 45.2, 45.3, 45.4, 45.5_
  - _Design: 45. Detail project_
  - [x] 60.1 Ubah screens/ProjectDetailScreen.tsx dan components/RunCard.tsx
    - Bila project punya SC Page, tampilkan "Lihat page SC di Confluence" (Linking.openURL) dan sembunyikan "Send to Confluence" untuk project itu. Tombol Delete diperbesar, lalu membuka dialog konfirmasi dengan "Cancel" dan "Delete". Pakai komponen dialog yang sudah ada (HapusDialog). Tombol Delete di dialog memanggil aksi hapus yang sudah ada.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 59.2_
    - _Requirements: 45.1, 45.2, 45.3, 45.4, 45.5_
    - _Design: 45. Detail project_

- [x] 61. Hasil test koneksi Jira seragam dengan Confluence
  - Hasil tes koneksi Jira tampil sebagai teks di bawah tombol, bukan snackbar (Requirement 46).
  - _Requirements: 46.1, 46.2_
  - _Design: 46. Respons test koneksi_
  - [x] 61.1 Ubah components/JiraSettingsCard.tsx
    - Ganti snackbar hasil tes dengan teks status di bawah tombol, memakai gaya dan pola yang sama dengan hasil tes Confluence di ConfluenceSettingsCard.tsx. Pesan sukses dan gagal memakai kunci i18n yang sudah ada bila cocok.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 46.1, 46.2_
    - _Design: 46. Respons test koneksi_

- [x] 62. Header hasil generate menjadi "Generate File"
  - Subtitle project hasil spreadsheet atau CSV menampilkan "Generate File" (Requirement 47).
  - _Requirements: 47.1, 47.2_
  - _Design: 47. Header generate_
  - [x] 62.1 Ubah pembentuk subtitle project di utils/projectHeader.ts dan pemakainya
    - Mode untuk project yang dibuat dari impor file (project.mode atau sumber impor yang sudah ada) menjadi "Generate File". Project manual tetap "Manual Mode". Jika mode tersimpan belum membedakan sumber, pakai field sumber yang sudah ada; jangan menambah field tersimpan tanpa migrasi (STATE_VERSION tetap 2).
    - Perbarui tes projectHeader.test.ts. Tambah kunci i18n untuk "Generate File" (id dan en).
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Depends on: 60.1_
    - _Requirements: 47.1, 47.2_
    - _Design: 47. Header generate_

- [x] 63. Heading TEST SCENARIO DETAIL & SCREEN CAPTURE di SC Page manual
  - Pastikan jalur pembuatan SC dari project manual juga memakai heading (Requirement 48).
  - _Requirements: 48.1, 48.2_
  - _Design: 48. Heading SC manual_
  - [x] 63.1 Telusuri semua pembuat body SC page di services/ dan utils/ dan samakan heading
    - Cari pemanggil buildConfluenceStorageBody dan pembuat body lain (cari lewat pencarian teks "copy begin" dan "createScSkeleton"). Pastikan jalur manual juga memakai SCREEN_CAPTURE_HEADING satu kali di atas TC 01. Jangan ubah format TC lainnya.
    - Tambah tes untuk jalur manual.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 48.1, 48.2_
    - _Design: 48. Heading SC manual_

- [x] 64. Checkpoint tes dan typecheck temuan build terbaru
  - Pastikan Requirement 42 sampai 49 lolos tes dan typecheck.
  - _Depends on: 56.1, 57.2, 58.1, 59.2, 60.1, 61.1, 62.1, 63.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - _Design: Testing Strategy_
  - Jalankan `node node_modules/typescript/bin/tsc --noEmit` dan jest penuh di `QAvolution`. Hasil tsc hanya boleh menyisakan dua error lama di `EvidenceAnnotator.tsx`. STATE_VERSION tetap 2 dan package.json tidak berubah.

- [x] 65. Tombol back Continue testing kembali ke Detail project
  - Tombol back di halaman Continue testing kembali ke Detail_Project project itu (Requirement 44.4).
  - _Requirements: 44.4_
  - _Design: 44.4 Back Continue testing_
  - [x] 65.1 Ubah back di screens/scenario/ScenarioRunScreen.tsx dan ScenarioFlow.tsx
    - Tombol back AppBar pada Continue testing memanggil aksi yang membuka Detail_Project project itu di tab Workspace. Pakai mekanisme navigasi yang sudah ada (viewingProjectId di MainTabNavigator, atau callback yang sudah dipakai ScenarioFlow). Pastikan progres yang baru disimpan tampil di Detail project.
    - Jalankan tsc dan jest untuk berkas terkait.
    - _Requirements: 44.4_
    - _Design: 44.4 Back Continue testing_

- [x] 66. Hapus tombol back pada halaman OTP
  - Requirement 50.
  - _Requirements: 50.1_
  - [x] 66.1 Hapus tombol back di langkah OTP pada screens/LoginScreen.tsx
    - Hapus tombol back yang ditambahkan di task 56.1 pada langkah OTP. Tombol "Ganti akun" tetap. Update hash LoginScreen.tsx di src/__tests__/preservation.test.ts dengan alasan tertulis. Jalankan tsc dan jest.
    - _Requirements: 50.1_

- [x] 67. Evidence tersusun menyamping
  - Requirement 51.
  - _Requirements: 51.1, 51.2_
  - [x] 67.1 Ubah tampilan baris evidence per device di screens/scenario/ScenarioRunScreen.tsx dan components/EvidenceDeviceRows.tsx
    - Susun evidence satu device dalam satu baris horizontal (flexDirection row, dengan ScrollView horizontal bila melebihi lebar). Jangan mengubah data.
    - Jalankan tsc dan jest.
    - _Requirements: 51.1, 51.2_

- [x] 68. Pilih banyak evidence sekaligus
  - Requirement 52.
  - _Requirements: 52.1, 52.2, 52.3_
  - [x] 68.1 Galeri memungkinkan multi-select di ScenarioRunScreen.tsx (expo-image-picker allowsMultipleSelection)
    - Hasil pilihan semua masuk ke device yang dipilih, belum dikirim. Pakai appendEvidence dari utils/evidenceDevices.ts. Jangan batasi jumlah. Kamera tetap satu per aksi.
    - Jalankan tsc dan jest.
    - _Depends on: 67.1_
    - _Requirements: 52.1, 52.2, 52.3_

- [x] 69. Kirim ulang evidence yang sudah ada tanpa error
  - Requirement 53.
  - _Requirements: 53.1, 53.2_
  - [x] 69.1 Tangani error ATTACH_SERVER untuk file yang sudah ada di services/confluence*.ts (cari "ATTACH_SERVER" dan fungsi upload attachment)
    - Bila server menolak karena nama file sudah ada (cek respons dan daftar attachment halaman), anggap berhasil atau ganti attachment itu. Kegagalan sebenarnya tetap dilaporkan dengan nama file. Tes dengan fetch palsu untuk kedua kasus.
    - Jalankan tsc dan jest.
    - _Requirements: 53.1, 53.2_

- [x] 70. Nomor TC pada SC Page
  - Requirement 54.
  - _Requirements: 54.1_
  - [x] 70.1 Ubah kolom No. Test Case di utils/confluenceBody.ts agar hanya `TCxx - `
    - Perbarui tes body yang mengharapkan judul di sel itu. Pastikan applyTcUpdates tetap menemukan baris TC (cari lewat nomor TC).
    - Jalankan tsc dan jest.
    - _Requirements: 54.1_

- [x] 71. Status TC di Detail project mengikuti progres
  - Requirement 55.
  - _Requirements: 55.1, 55.2_
  - [x] 71.1 Ubah sumber status di screens/ProjectDetailScreen.tsx dan components/RunCard.tsx
    - Pakai hasil draft (savedResultOf, projectProgress) untuk status TC dan angka Pass/Fail/Blocked, sama dengan Continue testing dan header.
    - Tes murni untuk penentuan angka bila ada helper; jalankan tsc dan jest.
    - _Requirements: 55.1, 55.2_

- [x] 72. Pesan PAT dan tes koneksi seragam
  - Requirement 56.
  - _Requirements: 56.1, 56.2_
  - [x] 72.1 Samakan teks di components/ConfluenceSettingsCard.tsx dan components/JiraSettingsCard.tsx
    - Pesan tersimpan "PAT saved and locked" untuk keduanya (kunci i18n yang sama). Hasil tes sukses "Connected as <nama>" untuk keduanya. Jira memakai displayName dari /rest/api/2/myself.
    - Jalankan tsc dan jest.
    - _Requirements: 56.1, 56.2_

- [x] 73. Mode di draft mengikuti header
  - Requirement 57.
  - _Requirements: 57.1_
  - [x] 73.1 Ubah field MODE di screens/scenario/ScenarioEditorScreen.tsx (dan layar draft lain bila ada) memakai projectModeKey dari utils/projectHeader.ts
    - Jalankan tsc dan jest.
    - _Requirements: 57.1_

- [x] 74. Checkpoint tes dan typecheck temuan build terbaru 2
  - _Requirements: 8.1, 8.6, 8.7_
  - _Depends on: 66.1, 67.1, 68.1, 69.1, 70.1, 71.1, 72.1, 73.1_
  - Jalankan tsc (hanya 2 error lama di EvidenceAnnotator.tsx) dan jest penuh. STATE_VERSION tetap 2.

- [x] 75. Format TC dan Expected Result pada SC Page
  - Requirement 58 dan 59.
  - _Requirements: 58.1, 59.1_
  - [x] 75.1 Ubah src/utils/confluenceBody.ts: format No. Test Case `TCxx : ` dan Expected Result sebagai bullet seperti Input Data
    - Kolom No. Test Case: `TC01 : ` (dengan spasi setelah titik dua). Kolom Expected Result: gunakan struktur list yang sama dengan Input Data (ul/li). Jaga applyTcUpdates tetap menemukan baris dengan nomor TC.
    - Perbarui tes confluenceBody.* yang mengharapkan format lama, beri alasan tertulis. Jangan melemahkan tes lain.
    - Jalankan tsc dan jest.
    - _Requirements: 58.1, 59.1_

- [x] 76. Splash tanpa layar putih
  - Requirement 60.1.
  - _Requirements: 60.1_
  - [x] 76.1 Perbaiki layar putih sebelum splash di App.tsx, app.json (splash, backgroundColor), dan index.ts
    - Cari penyebab: layar putih biasanya muncul sebelum splash native siap atau sebelum JS memanggil SplashScreen.preventAutoHideAsync. Samakan backgroundColor splash dengan tema (#0857C3 sudah ada di app.json, cek juga userInterfaceStyle), dan pastikan splash tidak disembunyikan sebelum UI siap. Perbarui config plugin expo-splash-screen bila diperlukan.
    - Laporkan penyebab yang terbukti dari kode. Verifikasi di perangkat belum bisa dari workspace ini.
    - Jalankan tsc dan jest.
    - _Requirements: 60.1_

- [x] 77. PN tersimpan setelah login
  - Requirement 61.
  - _Requirements: 61.1, 61.2, 61.3, 61.4_
  - [x] 77.1 Simpan PN setelah login berhasil dan isi otomatis di screens/LoginScreen.tsx
    - Simpan hanya PN (bukan password) di penyimpanan lokal non-rahasia (AsyncStorage atau cara yang sudah dipakai proyek untuk data non-rahasia). Saat layar login dibuka, field PN terisi. Password tetap kosong dan diminta; OTP tetap.
    - LoginScreen.tsx termasuk Phase_1_Files. Perubahan kecil saja. Perbarui hash di src/__tests__/preservation.test.ts dengan alasan tertulis "Requirement 61: simpan PN setelah login". Jangan ubah services/briam.ts, utils/tokenStorage.ts, constants/theme.ts.
    - Jangan menyimpan password. Tambah tes murni untuk helper penyimpanan PN bila dibuat.
    - Jalankan tsc dan jest.
    - _Requirements: 61.1, 61.2, 61.3, 61.4_

- [x] 78. Hasil PAT dan tes koneksi sebagai notifikasi
  - Requirement 62.
  - _Requirements: 62.1, 62.2, 62.3_
  - [x] 78.1 Hapus teks hasil simpan dan tes koneksi di components/ConfluenceSettingsCard.tsx dan components/JiraSettingsCard.tsx; tampilkan sebagai snackbar
    - Hasil "PAT saved and locked", "Connected as <nama>", dan pesan gagal jadi snackbar. Teks status "PAT saved and locked" sebagai baris di kartu tetap ada (Requirement 62.3). Hapus state note/testNote yang hanya dipakai untuk teks hijau.
    - Jalankan tsc dan jest.
    - _Requirements: 62.1, 62.2, 62.3_

- [x] 79. Checkpoint tes dan typecheck penyesuaian terakhir
  - _Depends on: 75.1, 76.1, 77.1, 78.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - Jalankan tsc (hanya 2 error lama di EvidenceAnnotator.tsx) dan jest penuh. STATE_VERSION tetap 2.

- [x] 80. Splash tanpa grid
  - Requirement 63.
  - _Requirements: 63.1_
  - [x] 80.1 Cari sumber grid yang masih tampil sebelum splash
    - Grid tampil sebelum splash. Cari di android/app/src/main/res (styles.xml windowSplashScreenAnimatedIcon atau background, drawable selain splashscreen_logo.png, mipmap/ic_launcher_background, values-v31) dan app.json. Perbaiki sekecil mungkin dengan mengganti aset yang sama dengan logo biru seperti task 76.1 (backup di C:\Users\90187245\splash-backup\). Jangan regenerasi folder android/.
    - Laporkan penyebab yang terbukti dan verifikasi tsc dan jest.
    - _Requirements: 63.1_

- [x] 81. Label Generate Project
  - Requirement 64.
  - _Requirements: 64.1, 64.2_
  - [x] 81.1 Ubah label tombol Generate di i18n/locales/dashboard.ts (id dan en)
    - Ubah dash.generate menjadi "Generate Project" (id dan en). Pastikan kamus id punya terjemahan Indonesia yang tidak kosong. Perbarui tes kamus dashboard.labels.test.ts.
    - _Requirements: 64.1, 64.2_

- [x] 82. Info navigasi halaman
  - Requirement 65.
  - _Requirements: 65.1, 65.2_
  - [x] 82.1 Buat komponen info navigasi (components/Breadcrumb.tsx) dan pasang di halaman dengan jalur (Workspace > In Progress > Detail Project; Halaman Review > Draft)
    - Komponen menerima daftar langkah (teks dan aksi opsional). Pasang di Detail project (Workspace > [status] > [nama project]), dan di halaman Review (Halaman Review > Draft). Bagian yang bisa ditekan memanggil aksi kembali ke halaman itu. Teks lewat i18n id dan en.
    - Tes murni untuk penyusunan langkah bila ada helper.
    - _Requirements: 65.1, 65.2_

- [x] 83. Ringkasan TC di Detail project
  - Requirement 66.
  - _Requirements: 66.1_
  - [x] 83.1 Ganti baris "In progress - N/27 Pass..." dengan tabel Total TC, Pass, Fail, Blocked, Not yet di screens/ProjectDetailScreen.tsx
    - Pakai desain tabel yang sama dengan Sprint summary Dashboard (komponen Stats). Angka dari progres yang sama dengan Continue testing (projectProgress). Not yet = TC tanpa hasil.
    - _Depends on: 82.1_
    - _Requirements: 66.1_

- [x] 84. Kembali ke Dashboard setelah generate
  - Requirement 67.
  - _Requirements: 67.1_
  - [x] 84.1 Perbaiki back setelah generate berhasil di screens/scenario/ScenarioFlow.tsx dan MainTabNavigator.tsx
    - Saat ini back pertama tetap di halaman yang sama. Cari penyebab (state flow atau halaman terakhir masih aktif setelah generate) dan buat back pertama kembali ke Dashboard.
    - _Requirements: 67.1_

- [x] 85. Header dan Mode halaman Review
  - Requirement 68.
  - _Requirements: 68.1, 68.2_
  - [x] 85.1 Ubah screens/scenario/ScenarioReviewScreen.tsx: judul nama project, jalur "Halaman Review > Draft", dan Mode "Generate File - XX Test Case"
    - Mode memakai projectModeKey (utils/projectHeader.ts) ditambah jumlah TC. Tambah kunci i18n bila perlu (id dan en).
    - _Depends on: 82.1_
    - _Requirements: 68.1, 68.2_

- [x] 86. Nama project dapat diedit di Draft
  - Requirement 69.
  - _Requirements: 69.1, 69.2_
  - [x] 86.1 Buat field Nama Project dapat diedit di layar Draft dan simpan perubahan
    - Gunakan aksi store yang sudah ada untuk mengubah judul project (cari updateProjectTitle atau aksi serupa di store/scenario.ts). Bila belum ada, tambahkan aksi murni kecil dengan tes.
    - _Requirements: 69.1, 69.2_

- [x] 87. Draft dari Dashboard sama dengan Workspace
  - Requirement 70.
  - _Requirements: 70.1_
  - [x] 87.1 Samakan layar Draft yang dibuka dari Dashboard (resume) dengan layar Draft dari Workspace
    - Cari dua jalur (Dashboard resume dan Workspace > Draft > Lanjutkan) dan arahkan keduanya ke komponen Draft yang sama (ProjectDetailScreen atau ScenarioEditorScreen, sesuai desain Workspace).
    - _Depends on: 86.1_
    - _Requirements: 70.1_

- [x] 88. Password untuk hapus dan ganti PAT
  - Requirement 71.
  - _Requirements: 71.1, 71.2, 71.3, 71.4_
  - [x] 88.1 Ubah components/ConfluenceSettingsCard.tsx dan components/JiraSettingsCard.tsx: Replace dan Delete hanya minta password (tanpa OTP, tanpa konfirmasi kedua), dan Delete Jira minta password
    - Gunakan gerbang password yang sudah ada (components/PatGateModal.tsx) tanpa langkah OTP untuk aksi ganti dan hapus. Jaga keyboard tidak menutup field password (KeyboardAvoidingView atau scroll ke field).
    - Jangan ubah alur simpan PAT untuk sesi pertama.
    - _Requirements: 71.1, 71.2, 71.3, 71.4_

- [x] 89. Info PAT dan status terkunci di Profile
  - Requirement 72.
  - _Requirements: 72.1, 72.2_
  - [x] 89.1 Ubah components/ConfluenceSettingsCard.tsx (dan ProfileScreen.tsx bila perlu): pertahankan info cara membuat PAT dan ganti "Belum ada PAT Confluence" menjadi "PAT tersimpan & terkunci"
    - Pesan itu sama dengan status Jira (kunci conf.status.locked).
    - _Requirements: 72.1, 72.2_

- [x] 90. Bahasa seluruh tombol berubah
  - Requirement 73.
  - _Requirements: 73.1_
  - [x] 90.1 Samakan semua teks di bagian PAT Jira dan lainnya dengan bahasa yang dipilih
    - Cari teks hardcode bahasa Inggris di JiraSettingsCard.tsx dan ProfileScreen.tsx (misalnya "Replace PAT", "Delete PAT", "Save Jira PAT", "Test Jira connection") dan pindahkan ke i18n id dan en.
    - _Requirements: 73.1_

- [x] 91. PN di login sebagai field abu-abu dengan Ganti PN
  - Requirement 74.
  - _Requirements: 74.1, 74.2, 74.3_
  - [x] 91.1 Ubah screens/LoginScreen.tsx: field PN abu-abu dan tombol "Ganti PN" di kanan bila PN tersimpan terisi otomatis
    - Perbarui hash LoginScreen.tsx di src/__tests__/preservation.test.ts dengan alasan tertulis.
    - _Requirements: 74.1, 74.2, 74.3_

- [x] 92. OTP salah tidak menghapus password dan PN
  - Requirement 75.
  - _Requirements: 75.1, 75.2_
  - [x] 92.1 Telusuri alur OTP di screens/LoginScreen.tsx dan perbaiki agar PN dan password tetap saat OTP salah
    - Penyebab kemungkinan: setelah OTP salah, state password atau PN dikosongkan atau login diulang dari awal dengan nilai kosong. Perbaiki sekecil mungkin; perbarui hash LoginScreen.tsx di preservation.test.ts dengan alasan tertulis.
    - _Depends on: 91.1_
    - _Requirements: 75.1, 75.2_

- [x] 93. Checkpoint tes dan typecheck temuan terbaru 3
  - _Depends on: 80.1, 81.1, 82.1, 83.1, 84.1, 85.1, 86.1, 87.1, 88.1, 89.1, 90.1, 91.1, 92.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - Jalankan tsc (hanya 2 error lama di EvidenceAnnotator.tsx) dan jest penuh. STATE_VERSION tetap 2.


- [x] 94. Tidak ada grid sebelum splash (penyelidikan menyeluruh)
  - Requirement 76.
  - _Requirements: 76.1, 76.2_
  - [x] 94.1 Cari semua referensi dan file gambar grid di android/ dan verifikasi di build
    - Cari dengan konten, bukan nama: bandingkan setiap PNG di android/app/src/main/res (dan folder lain di android/) dengan backup di C:\Users\90187245\splash-backup\ (hash), dan cari referensi ke @drawable/splashscreen_logo, splashscreen_logo, windowSplashScreen*, windowBackground, dan layer-list di seluruh android/. Periksa juga android/app/build/ hasil merge res (intermediates) dan apakah APK terakhir dibangun sebelum perubahan (cek tanggal APK di dist/ dibanding tanggal edit file res).
    - Bila ditemukan file lain yang masih grid, ganti dengan logo biru seperti task 76.1 (backup dulu). Bila semua sudah benar, laporkan bahwa penyebab kemungkinan build lama, dan bukti hash.
    - Jangan regenerasi android/ dan jangan prebuild.
    - Verifikasi: tsc (2 error lama saja) dan jest src/__tests__.
    - _Requirements: 76.1, 76.2_

- [x] 95. Snackbar bila PAT Confluence belum disimpan
  - Requirement 77.
  - _Requirements: 77.1, 77.2_
  - [x] 95.1 Tambah pengecekan PAT Confluence sebelum update dan kirim evidence di ScenarioRunScreen.tsx dan RunCard/store yang relevan
    - Bila PAT tidak tersimpan, tampilkan snackbar error ("Simpan PAT Confluence di Profile dahulu") dan hentikan aksi. Pakai pemeriksaan yang sudah ada (credentials atau status PAT) dan kunci i18n id dan en.
    - Jangan ubah pengiriman bila PAT ada.
    - _Requirements: 77.1, 77.2_

- [x] 96. Header AppBar Detail project
  - Requirement 78.
  - _Requirements: 78.1_
  - [x] 96.1 Hapus subjudul dari AppBar di screens/ProjectDetailScreen.tsx
    - Teks "Generate File - Approved - N Test Case" di AppBar dihapus; tetap judul saja. Breadcrumb tidak berubah.
    - _Requirements: 78.1_

- [x] 97. Status PAT Confluence dan info cara membuat PAT
  - Requirement 79.
  - _Requirements: 79.1, 79.2, 79.3_
  - [x] 97.1 Ubah components/ConfluenceSettingsCard.tsx
    - Sembunyikan info cara membuat PAT (conf.howTo) saat PAT tersimpan dan terkunci. Status setelah tes berhasil atau simpan: "PAT tersimpan & terkunci" (conf.status.locked). Hasil tes tetap snackbar.
    - _Requirements: 79.1, 79.2, 79.3_

- [x] 98. Label tombol PAT
  - Requirement 80.
  - _Requirements: 80.1, 80.2_
  - [x] 98.1 Ubah label di components/ConfluenceSettingsCard.tsx dan components/JiraSettingsCard.tsx dan kamus profile.ts
    - Simpan: "Save & Lock" (en) dan "Simpan & Kunci" (id). Tes koneksi: "Test connection" (en) dan "Tes koneksi" (id), untuk Confluence dan Jira.
    - _Requirements: 80.1, 80.2_

- [x] 99. Checkpoint tes dan typecheck temuan build terbaru 4
  - _Depends on: 94.1, 95.1, 96.1, 97.1, 98.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - Jalankan tsc (hanya 2 error lama) dan jest penuh. STATE_VERSION tetap 2.


- [x] 100. PN tersimpan tampil utuh dan terkunci
  - Requirement 81.
  - _Requirements: 81.1, 81.2, 81.3_
  - [x] 100.1 Ubah screens/LoginScreen.tsx: tampilkan PN utuh di field yang terkunci
    - Saat PN tersimpan terkunci, tampilkan seluruh digit PN (jangan dipotong atau disamarkan). Field tidak bisa diedit sampai "Ganti PN" ditekan. Pertahankan tombol "Ganti PN" dan perilaku clearLastPn dari task 91.1.
    - Perbarui hash LoginScreen.tsx di src/__tests__/preservation.test.ts dengan alasan tertulis "Requirement 81: PN tersimpan tampil utuh". Hitung hash sesuai fungsi sha256 di tes itu (CRLF dinormalkan ke LF).
    - Jangan ubah alur login, BRIAM, sesi, atau OTP. Jangan ubah services/briam.ts, utils/tokenStorage.ts, constants/theme.ts. STATE_VERSION tetap 2. Jangan menambah paket.
    - Verifikasi: tulis skrip ke C:\Users\90187245\ yang menjalankan typecheck dan unit test proyek (lihat package.json untuk perintah test non-watch), lalu baca log sampai selesai. Jika log tidak terbentuk, laporkan verifikasi belum berhasil.
    - Jangan mengubah status task di tasks.md.
    - _Requirements: 81.1, 81.2, 81.3_

- [x] 101. Splash dari konfigurasi plugin expo-splash-screen
  - Requirement 82.
  - _Requirements: 82.1, 82.2, 82.3_
  - [x] 101.1 Konfigurasi plugin expo-splash-screen di app.json dan buktikan lewat prebuild
    - Penyebab terbukti: plugin ditulis string polos tanpa props, dan withSplashScreen.js (node_modules/expo-splash-screen/plugin/build) hanya bekerja bila props ada. Template bawaan Expo membawa splashscreen_logo.png berupa grid dan latar putih. scripts/build-apk.ps1 menjalankan prebuild di setiap build sehingga edit manual di android/ selalu tertimpa.
    - Ubah entri plugin menjadi ["expo-splash-screen", { "image": "./assets/icon.png", "imageWidth": 200, "backgroundColor": "#0857C3", "resizeMode": "contain" }]. Pakai opsi lain yang valid di getAndroidSplashConfig.js bila perlu. Pertahankan blok splash di root app.json agar Expo Go tidak berubah.
    - Buktikan hasilnya: jalankan prebuild android tanpa --clean dan tanpa install paket, lalu baca file hasil (colors.xml, styles.xml, AndroidManifest.xml, hash PNG).
    - Jangan ubah Phase_1_Files. STATE_VERSION tetap 2. Jangan menambah paket.
    - _Requirements: 82.1, 82.2, 82.3_

- [x] 102. Verifikasi login PN dan password via Jira
  - Requirement 83.
  - _Requirements: 83.1, 83.2, 83.3, 83.4_
  - [x] 102.1 Tulis services/loginVerify.ts: verifyCredentials(fetchFn, pn, password)
    - Basic auth ke GET https://jira.bri.co.id/rest/api/2/myself. 200 berarti sukses. 401 dan 403 berarti kredensial salah. Lainnya atau jaringan gagal dikembalikan sebagai hasil terketik, bukan melempar. Tes dengan fetch palsu di src/services/__tests__/loginVerify.test.ts.
    - Asumsi A19: Jira BRI menerima Basic auth. Tes manual curl belum dikonfirmasi; laporkan hasil tes pertama di perangkat.
    - _Requirements: 83.2, 83.3, 83.4_

- [x] 103. Layar login tanpa OTP dengan validasi dan PN tersamarkan
  - Requirements 83.1, 84, 85.
  - _Requirements: 83.1, 84.1, 84.2, 85.1, 85.2_
  - [x] 103.1 Ubah screens/LoginScreen.tsx: hapus langkah OTP dan BRIAM, pakai verifyCredentials, placeholder "Personal Number", validasi PN 8 digit, dan tampil `90******` untuk PN tersimpan
    - Perbarui hash LoginScreen.tsx di src/__tests__/preservation.test.ts dengan alasan "Requirement 83-85: login PN dan password". Jangan ubah services/briam.ts, utils/tokenStorage.ts, constants/theme.ts (berkas Phase 1). Teks baru lewat i18n id dan en.
    - _Depends on: 102.1_
    - _Requirements: 83.1, 84.1, 84.2, 85.1, 85.2_

- [ ] 104. Login biometrik dan toggle Profile
  - Requirement 86 dan 87.
  - _Requirements: 86.1, 86.2, 86.3, 87.1, 87.2_
  - [x] 104.1 Pasang expo-local-authentication dan tulis utils/biometric.ts
    - Paket baru disetujui user. Jalankan npx expo install expo-local-authentication dari QAvolution (tanpa paket lain). Tulis fungsi murni untuk status dukungan dan pengaturan toggle (disimpan di AsyncStorage non-rahasia), dengan tes.
    - _Requirements: 86.1, 87.2_
  - [x] 104.2 Tambah toggle biometrik di screens/ProfileScreen.tsx
    - Toggle geser: OFF di kiri abu-abu, ON di kanan hijau. Saat diaktifkan, minta verifikasi biometrik dulu.
    - _Depends on: 104.1_
    - _Requirements: 87.1, 87.2_
  - [ ] 104.3 Tombol login biometrik di screens/LoginScreen.tsx
    - Tampil bila biometrik aktif dan didukung. Membuka sesi tersimpan (PN dan PAT di SecureStore) setelah verifikasi biometrik. Jika gagal, tampilkan form biasa.
    - _Depends on: 103.1, 104.1_
    - _Requirements: 86.1, 86.2, 86.3_

- [x] 105. Link Jira di Create Project Manual dan SC Page
  - Requirement 88.
  - _Requirements: 88.1, 88.2_
  - [x] 105.1 Ubah field Jira key di form manual dan penulisan kolom No. Test Case di utils/confluenceBody.ts
    - Field menerima link Jira. Kolom No. Test Case berisi `TCxx : [link]` bila link ada, dan `TCxx : ` bila kosong. Perbarui tes confluenceBody.* dengan alasan tertulis.
    - _Requirements: 88.1, 88.2_

- [ ] 106. Checkpoint Phase 10 bagian 1
  - _Depends on: 102.1, 103.1, 104.2, 104.3, 105.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - Jalankan typecheck (hanya 2 error lama di EvidenceAnnotator.tsx) dan unit test. STATE_VERSION tetap 2.

- [x] 107. Kembalikan login BRIAM dengan OTP pada login pertama
  - Requirement 83.1, 83.4 (revisi keputusan opsi 1).
  - _Requirements: 83.1, 83.4_
  - [x] 107.1 Ubah screens/LoginScreen.tsx: kembalikan alur BRIAM dan OTP (submitCredentials, submitOtp, OtpInput), pertahankan validasi PN 8 digit, placeholder, dan masking PN dari task 103.1
    - Hapus pemakaian verifyCredentials untuk login. Pulihkan langkah OTP dan finish dengan tokenId BRIAM. Perbarui hash LoginScreen.tsx di src/__tests__/preservation.test.ts dengan alasan "Requirement 83: login BRIAM dengan OTP". Jangan ubah services/briam.ts, utils/tokenStorage.ts, constants/theme.ts.
    - _Requirements: 83.1, 83.4_

- [x] 108. Sesi disimpan saat biometrik aktif
  - Revisi aturan A14 dan Requirement 13, sesuai keputusan opsi 1.
  - _Requirements: 83.2, 86.2_
  - [x] 108.1 Ubah navigation/RootNavigator.tsx: pada cold start, jangan hapus sesi bila biometrik aktif (loadBiometricEnabled true); bila tidak, perilaku lama (clearSession) tetap
    - Perbarui catatan A14 di requirements.md dengan revisi tertulis.
    - _Depends on: 107.1_
    - _Requirements: 83.2, 86.2_

- [x] 109. Tombol login biometrik berfungsi end-to-end
  - Requirement 86 (tombol dari task 104.3 harus tetap ada setelah 107.1).
  - _Requirements: 86.1, 86.2, 86.3_
  - [x] 109.1 Verifikasi dan pertahankan tombol biometrik di screens/LoginScreen.tsx setelah 107.1, lalu uji alurnya dengan tes sesi
    - Tombol tampil bila sesi ada, biometrik aktif, dan perangkat mendukung. Gagal biometrik menampilkan form biasa.
    - _Depends on: 107.1, 108.1_
    - _Requirements: 86.1, 86.2, 86.3_

- [x] 110. Kunci Jira lama ditampilkan sebagai link
  - Keputusan user: kunci Jira lama diubah menjadi link https://jira.bri.co.id/browse/<kunci>.
  - _Requirements: 88.2_
  - [x] 110.1 Ubah penulisan kolom No. Test Case di utils/confluenceBody.ts dan pemakai jiraLink
    - Kunci lama (SQABRIMO26-7385) menjadi TCxx : https://jira.bri.co.id/browse/SQABRIMO26-7385. Perbarui tes dengan alasan tertulis.
    - _Requirements: 88.2_

- [x] 111. Checkpoint Phase 10 bagian 1 (revisi)
  - _Depends on: 107.1, 108.1, 109.1, 110.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - Jalankan typecheck (hanya 2 error lama di EvidenceAnnotator.tsx) dan unit test. STATE_VERSION tetap 2.

- [x] 112. Login biometrik tanpa fallback PIN perangkat
  - _Requirements: 86.4_
  - [x] 112.1 Set disableDeviceFallback true pada authenticateAsync di utils/biometric.ts (dipakai login dan toggle Profile) dan tes murni bila ada.
    - _Requirements: 86.4_

- [x] 113. Tombol biometrik selalu tampil dan ikon di samping Continue
  - _Requirements: 86.1, 86.2, 86.5, 86.6_
  - [x] 113.1 Ubah visibilitas dan aksi tombol biometrik di utils/biometric.ts dan screens/LoginScreen.tsx: tampil bila support, tekan tanpa sesi atau tanpa flag menampilkan pesan validasi (i18n id dan en).
    - _Requirements: 86.1, 86.2, 86.6_

  - [x] 113.2 Pindahkan tombol biometrik ke sebelah kanan Continue sebagai ikon sidik jari atau wajah pada baris yang sama di screens/LoginScreen.tsx.
    - _Depends on: 113.1_
    - _Requirements: 86.5_

- [x] 114. Jira macro di kolom No. Test Case SC Page
  - _Requirements: 88.2_
  - [x] 114.1 Ubah sel No. Test Case di utils/confluenceBody.ts menjadi macro Jira (key), ganti tes yang sekarang mewajibkan link biasa dan tes yang melarang macro Jira, dan perbarui jiraCellValue sesuai kebutuhan.
    - _Requirements: 88.2_

- [x] 115. Ringkasan Detail project: hapus baris atas dan tambah Not yet di kartu run
  - _Requirements: 89.1, 89.2, 89.3_
  - [x] 115.1 Hapus baris ringkasan atas di screens/ProjectDetailScreen.tsx dan tampilkan Not yet di ringkasan bawah Run_Card (kunci dash.statNotYet), lalu perbarui tes terkait.
    - _Requirements: 89.1, 89.2, 89.3_

- [x] 116. Urutan Not yet dan status Confluence di Run_Card Detail project
  - _Requirements: 89.2, 89.4_
  - [x] 116.1 Di components/RunCard.tsx, saat dipakai di Detail project: pindahkan Not yet ke sebelum Total, dan sembunyikan baris status Confluence. Perbarui tes runCardNotYet.test.ts.
    - _Requirements: 89.2, 89.4_

- [x] 117. Link folder Confluence dengan token bertanda hubung
  - _Requirements: 90.1, 90.2_
  - [x] 117.1 Ubah regex token `/x/<token>` di utils/confluenceFolderUrl.ts agar menerima huruf, angka, tanda hubung, dan garis bawah, lalu perbarui tes parser.
    - _Requirements: 90.1, 90.2_

- [x] 118. Tandai selesai menyimpan snapshot run
  - _Requirements: 91.1, 91.2, 91.3, 91.4_
  - [x] 118.1 Ubah markProjectCompleted di store/scenario.ts agar membuat ProjectRun dari draftResults bila belum ada (memakai buildProjectRun), lalu sambungkan dari ProjectDetailScreen.tsx dengan tester dan waktu saat ini. Tambah tes murni.
    - _Requirements: 91.1, 91.2, 91.3, 91.4_

- [x] 119. Tes koneksi Jira dan penemuan field (baca saja)
  - _Requirements: 92.3_
  - [x] 119.1 Tambah services/jiraClient.ts dengan fungsi baca saja (myself, issue epic, field, issuetype) memakai PAT Jira. Tidak ada request tulis.
    - _Requirements: 92.3_
  - [x] 119.2 Tampilkan hasil tes koneksi dan daftar ID field yang dibutuhkan agar user dapat mengirim ID-nya.
    - _Requirements: 92.3_

- [x] 120. Parser link epic Jira
  - _Requirements: 92.1, 92.2_
  - [x] 120.1 Tambah utils/jiraEpicLink.ts: parser murni untuk link browse Jira, mengembalikan KEY atau pesan kesalahan, dengan tes murni.
    - _Requirements: 92.1, 92.2_

- [x] 121. Pembuatan Test Set dan link epic
  - _Depends on: 119.1, 120.1_
  - _Requirements: 93.1, 93.5, 93.6_
  - [x] 121.1 Tambah createTestSet di services/jiraClient.ts. Judul TS - judul epic. Idempotent bila key Test Set sudah tersimpan.
    - _Requirements: 93.1, 93.5_

- [x] 122. Pembuatan issue Test per TC
  - _Depends on: 121.1_
  - _Requirements: 93.2, 93.3, 93.4, 93.5_
  - [x] 122.1 Tambah createTestIssue di services/jiraClient.ts (Summary, Expected Result, Working Months, Test Type Cucumber, Cucumber Scenario, hubungan ke Test Set). Simpan key per TC dan lewati TC yang sudah punya key.
    - _Requirements: 93.2, 93.3, 93.4, 93.5_

- [x] 123. Penyimpanan key dan pembuatan otomatis
  - _Depends on: 122.1_
  - _Requirements: 93.6, 93.7, 95.1, 95.2_
  - [x] 123.1 Tambah field opsional jiraTestSetKey dan jiraTestKeys pada project (tanpa menaikkan STATE_VERSION) dan jalankan pembuatan Test Set dan Test otomatis saat SC Page dibuat, sekali per project.
    - _Requirements: 93.6, 93.7, 95.1, 95.2_

- [x] 124. Link Test di SC Page
  - _Depends on: 123.1_
  - _Requirements: 94.1, 94.2_
  - [x] 124.1 Di utils/confluenceBody.ts, kolom No. Test Case memakai macro Jira dengan key Test bila ada, dan hanya TCxx saja bila belum. Perbarui tes.
    - _Requirements: 94.1, 94.2_

- [x] 125. Checkpoint Phase 10 bagian 2
  - _Depends on: 124.1_
  - _Requirements: 8.1, 8.6, 8.7_
  - Jalankan typecheck dan jest penuh lewat skrip cmd. Penulisan ke Jira diuji manual oleh user di HP.

- [x] 126. Tampilkan key Jira di Detail project
  - _Depends on: 123.1_
  - _Requirements: 96.1, 96.2_
  - [x] 126.1 Tampilkan key Jira Test di Detail project bila ada. Digantikan oleh Requirement 103 dan 104.
    - _Requirements: 96.1, 96.2_

- [x] 127. Sembunyikan kartu tes koneksi Jira di Profil sementara
  - _Requirements: 92.3_
  - [x] 127.1 Hapus render JiraDiscoveryCard di screens/ProfileScreen.tsx. Komponen dan tesnya tetap ada.
    - _Requirements: 92.3_

- [x] 128. Field link epic Jira di Generate Test Cases
  - _Requirements: 92.1, 92.2, 92.3, 92.4_
  - [x] 128.1 Tambah field link epic di NewProjectScreen dan ScenarioImportScreen. Validasi dengan parseJiraEpicLink, tolak bila bukan Epic, simpan jiraEpicKey di project.
    - _Requirements: 92.1, 92.2, 92.3, 92.4_

- [x] 129. Link Test Set di layar Continue testing
  - _Requirements: 97.2_
  - [x] 129.1 Tampilkan link Test Set di bawah field link SC Page pada layar Continue testing, hanya bila key ada. Tes murni untuk fungsi tautan.
    - _Requirements: 97.2_

- [x] 130. Hasil sinkronisasi Jira terlihat dan dapat diulang
  - _Requirements: 99.1, 99.2, 99.3, 99.4, 99.5, 99.6_
  - [x] 130.1 Kembalikan hasil sinkronisasi Jira dan tampilkan pesan gagal. Selalu tampilkan baris Jira Test Set di Continue testing dengan tombol Buat Test Set dan Test untuk mengulang.
    - _Requirements: 99.1, 99.2, 99.3, 99.4, 99.5, 99.6_

- [x] 131. Tautkan Test Set ke epic lewat API Jira Software
  - _Requirements: 98.1, 98.4_
  - [x] 131.1 Hapus customfield_10100 dari createTestSet, tambah linkIssueToEpic, dan simpan penanda jiraTestSetLinked agar kegagalan penautan dicoba ulang tanpa Test Set baru.
    - _Requirements: 98.1, 98.4_

- [x] 132. Perbaiki bentuk field Test dan fallback penautan epic
  - _Requirements: 98.5, 98.6, 98.7_
  - [x] 132.1 Kirim Working Months dan Test Type sebagai objek value, tambah fallback penautan epic lewat edit issue, dan sertakan nama langkah serta status HTTP di pesan gagal.
    - _Requirements: 98.5, 98.6, 98.7_

- [x] 133. Cucumber Scenario berbentuk Gherkin valid
  - _Requirements: 98.8, 98.9, 98.10_
  - [x] 133.1 Tambah toGherkin di utils/gherkin.ts dan pakai di createTestIssue. Kata kunci per bahasa di satu konstanta. Tes murni.
    - _Requirements: 98.8, 98.9, 98.10_

- [x] 134. Perbarui SC Page yang sudah ada dengan macro Test
  - _Requirements: 100.1, 100.2, 100.3, 100.4, 100.5_
  - [x] 134.1 Tambah fungsi murni yang menyisipkan macro Jira ke sel No. Test Case SC Page yang sudah ada (idempotent), fungsi layanan Confluence untuk memperbarui halaman, dan panggil setelah sinkronisasi Jira.
    - _Requirements: 100.1, 100.2, 100.3, 100.4, 100.5_

- [x] 135. Ekspor desain untuk Figma
  - Folder design-export sudah dihapus atas permintaan user. Catatan ini hanya riwayat.
  - _Requirements: 101.1, 101.2, 101.3, 101.4, 101.5_
  - [x] 135.1 Buat tokens.json (Tokens Studio) dan README ekspor Figma.
    - _Requirements: 101.1, 101.4, 101.5_
  - [x] 135.2 Buat SVG layar Login, Dashboard, dan Profile mode terang.
    - _Requirements: 101.2, 101.3, 101.4, 101.5_
  - [x] 135.3 Buat SVG layar Workspace, Detail project, dan Defect Tracker mode terang.
    - _Requirements: 101.2, 101.3, 101.4, 101.5_

- [x] 136. Ekspor SVG layar yang tersisa untuk Figma
  - Folder design-export sudah dihapus atas permintaan user. Catatan ini hanya riwayat.
  - _Requirements: 101.6, 101.3, 101.4, 101.5_
  - [x] 136.1 Buat SVG login-otp, scenario-create-manual, dan scenario-generate.
    - _Requirements: 101.6, 101.3, 101.5_
  - [x] 136.2 Buat SVG scenario-editor, scenario-review, dan scenario-continue-testing.
    - _Requirements: 101.6, 101.3, 101.5_
  - [x] 136.3 Buat SVG scenario-guided-run, scenario-run-confirmation, dashboard-scroll, dan profile-scroll.
    - _Requirements: 101.6, 101.3, 101.5_

- [x] 137. Berkas variabel DTCG untuk impor bawaan Figma
  - Folder design-export sudah dihapus atas permintaan user. Catatan ini hanya riwayat.
  - _Requirements: 101.7, 101.4, 101.5_
  - [x] 137.1 Buat figma-variables/light.json dan dark.json (format DTCG) dan perbarui README.
    - _Requirements: 101.7, 101.4, 101.5_

- [x] 138. Penyempurnaan layar Continue testing
  - _Requirements: 102.1, 102.2, 102.3, 102.4, 102.5, 102.6, 102.7, 102.8_
  - [x] 138.1 Pasang expo-clipboard dan tulis utils/clipboard.ts berisi copyText yang tidak melempar, dengan tes.
    - _Requirements: 102.7, 102.8_
  - [x] 138.2 Ubah ScenarioRunScreen: label Confluence SC Page, field Jira Test Set, tombol Open Test Set, Open app dan Done di header progres, ikon salin, teks i18n.
    - _Depends on: 138.1_
    - _Requirements: 102.1, 102.2, 102.3, 102.4, 102.5, 102.6, 102.7_

- [x] 139. Sembunyikan header Run_Card di Detail project
  - _Requirements: 89.5_
  - [x] 139.1 Tambah prop showHeader di RunCard dan set false hanya dari ProjectDetailScreen. Perbarui tes.
    - _Requirements: 89.5_

- [x] 140. Link Jira Test pada detail Test Case
  - _Requirements: 103.1, 103.2, 103.3, 103.4, 103.5_
  - [x] 140.1 Tambah baris Jira Test di atas Function pada detail TC. Diubah menjadi informasi biasa oleh task 145.2.
    - _Requirements: 103.1, 103.2, 103.3, 103.4, 103.5_

- [x] 141. Label Open App dan hapus key Jira dari header TC di Detail project
  - _Requirements: 104.1, 104.2, 104.3_
  - [x] 141.1 Ubah teks sc.run.reopen menjadi Open App dan hapus key Jira Test dari header baris TC, pertahankan baris Jira Test di detail.
    - _Requirements: 104.1, 104.2, 104.3_

- [x] 142. Konfirmasi saat keluar Continue testing dengan status TC yang belum dikirim
  - _Requirements: 105.1, 105.2, 105.3, 105.4, 105.5, 105.6, 105.7, 105.8, 105.9, 105.10_
  - [x] 142.1 Tambah fungsi murni utils/runLeaveGuard.ts (hasUnsentStatusChanges, revertStatuses, snapshotStatuses) dengan tes.
    - _Requirements: 105.1, 105.2, 105.3, 105.8_
  - [x] 142.2 Sambungkan penjaga keluar di ScenarioRunScreen dan ScenarioFlow untuk tombol back, swipe back, dan back sistem, dengan pop-up dua pilihan.
    - _Depends on: 142.1_
    - _Requirements: 105.2, 105.4, 105.5, 105.6, 105.7, 105.9, 105.10_

- [x] 143. Tampilan penampil evidence
  - _Requirements: 106.1, 106.2, 106.3, 106.4, 106.5, 106.6, 106.7_
  - [x] 143.1 Ubah EvidenceViewer: gambar di tengah, ikon X di pojok kanan atas, hapus tombol Close di bawah.
    - _Requirements: 106.1, 106.2, 106.3, 106.4, 106.5, 106.6, 106.7_

- [x] 144. Evidence hanya gambar statis
  - _Requirements: 107.1, 107.2, 107.3, 107.4, 107.5, 107.6, 107.7_
  - [x] 144.1 Sederhanakan EvidenceViewer dan batasi pemilih evidence ke gambar statis dengan penolakan video dan GIF.
    - _Requirements: 107.1, 107.2, 107.3, 107.4, 107.5, 107.6, 107.7_

- [x] 145. Perbaikan penampil evidence dan baris Jira Test sebagai informasi
  - _Requirements: 106.7, 106.8, 106.9, 103.1, 103.2, 103.4_
  - [x] 145.1 Perbaiki EvidenceViewer: latar menutupi seluruh layar, gambar tepat di tengah, ikon X di ujung kanan atas.
    - _Requirements: 106.7, 106.8, 106.9_
  - [x] 145.2 Ubah baris Jira Test menjadi informasi biasa dan tampilkan di semua halaman project yang menampilkan detail TC.
    - _Requirements: 103.1, 103.2, 103.4_

- [x] 146. Konfirmasi sebelum Update and Send All
  - _Requirements: 108.1, 108.2, 108.3, 108.4, 108.5, 108.6, 108.7, 108.9, 108.10, 108.11_
  - [x] 146.1 Tambah fungsi murni klasifikasi perubahan per TC (sudah dihapus oleh task 147.1).
    - _Requirements: 108.2, 108.3_
  - [x] 146.2 Tampilkan pop-up konfirmasi di tengah layar pada tombol Update and Send All.
    - _Depends on: 146.1_
    - _Requirements: 108.1, 108.3, 108.4, 108.5, 108.6, 108.9, 108.10, 108.11_

- [x] 147. Sederhanakan pop-up konfirmasi Update and Send All
  - _Requirements: 108.2, 108.3, 108.4, 108.7, 108.11_
  - [x] 147.1 Ubah SendAllConfirmDialog menjadi pertanyaan dan dua tombol saja, hapus sendAllPreview dan kunci i18n ringkasan.
    - _Requirements: 108.2, 108.3, 108.4, 108.7, 108.11_

- [x] 148. Generate Project: judul dan produk aktif
  - _Requirements: 109.1, 109.2, 109.3, 109.4, 109.5_
  - [x] 148.1 Ubah judul menjadi Generate Project dan pakai produk aktif Dashboard di ScenarioImportScreen.
    - _Requirements: 109.1, 109.2, 109.3, 109.4, 109.5_

- [x] 149. Project Draft hanya dua halaman
  - _Requirements: 110.1, 110.2, 110.3, 110.4, 110.5, 110.6, 110.10_
  - [x] 149.1 Buka editor langsung saat Draft dipilih dari Workspace, tambah tombol hapus project Draft di editor, dan hapus tombol Back di bawah Review.
    - _Depends on: 148.1_
    - _Requirements: 110.1, 110.2, 110.3, 110.4, 110.5, 110.6, 110.10_

- [x] 150. Draft dari Dashboard langsung ke editor
  - _Requirements: 110.7, 110.8, 110.9_
  - [x] 150.1 Ubah onResumeScenario agar Draft dari My scenarios langsung membuka editor dan hapus resumeOpensDetail.
    - _Requirements: 110.7, 110.8, 110.9_

- [x] 151. Run card pratinjau di Detail project
  - _Requirements: 111.1, 111.2, 111.3, 111.4, 111.5, 111.6, 111.7_
  - [x] 151.1 Buat run pratinjau di memori untuk project tanpa run dan tampilkan lewat RunCard dengan prop isPreview.
    - _Requirements: 111.1, 111.2, 111.3, 111.4, 111.5, 111.6, 111.7_

- [x] 152. Batas Recent History menjadi 10 entri
  - _Requirements: 112.1, 112.2, 112.3, 112.4_
  - [x] 152.1 Ubah QUICK_HISTORY_LIMIT menjadi 10 dan sesuaikan tinggi area scroll di Dashboard.
    - _Requirements: 112.1, 112.2, 112.3, 112.4_

- [x] 153. Project In progress selalu terhitung di Sprint Summary
  - Dibatalkan oleh task 154. Aturan akhir ada di Requirement 113 yang direvisi.
  - _Requirements: 113.1_
  - [x] 153.1 Ubah sprintScenarioSummary agar project Approved selalu terhitung.
    - _Requirements: 113.1_

- [x] 154. Kembalikan Sprint Summary ke aturan rentang tanggal
  - _Requirements: 113.1, 113.2, 113.3, 113.4, 113.5_
  - [x] 154.1 Kembalikan sprintScenarioSummary ke aturan hanya project dengan createdAt di dalam rentang sprint dan perbarui tes.
    - _Requirements: 113.1, 113.2, 113.3, 113.4, 113.5_

- [x] 155. Pembersihan fitur yang tidak jadi dikembangkan
  - _Requirements: 114.1, 114.2, 114.3, 114.4, 114.5, 114.6, 114.7_
  - [x] 155.1 Hapus fitur overlay: modul native, plugin, hook, services/overlay, konstanta, sambungan di ScenarioFlow, dan teks i18n.
    - _Requirements: 114.1, 114.3, 114.4, 114.5, 114.6_
  - [x] 155.2 Hapus kode mati tanpa pemakai beserta tes dan teks i18n yang hanya dipakai berkas itu.
    - _Depends on: 155.1_
    - _Requirements: 114.2, 114.4, 114.5, 114.6, 114.7_

- [x] 156. Back kembali ke halaman sebelumnya
  - _Requirements: 115.1, 115.2, 115.3, 115.4, 115.5, 115.6, 115.7_
  - [x] 156.1 Tambah fungsi murni riwayat tab (navigation/tabHistory.ts) dan perbarui resolveBackAction di navigation/backAction.ts agar kembali ke tab sebelumnya, dengan tes murni dan properti.
    - _Requirements: 115.1, 115.2, 115.3, 115.4, 115.5_
  - [x] 156.2 Sambungkan riwayat tab ke navigation/MainTabNavigator.tsx (tab bar, tombol back AppBar, back sistem, penutupan alur scenario) dan perbarui tes terkait.
    - _Depends on: 156.1_
    - _Requirements: 115.1, 115.2, 115.3, 115.4, 115.5, 115.6, 115.7_

- [x] 157. Back dari Continue testing mengikuti halaman asal
  - _Requirements: 116.1, 116.2, 116.3, 116.4, 116.5_
  - [x] 157.1 Tambah asal 'dashboard' pada alur run: perluas ScenarioFlowState.from di screens/scenario/ScenarioFlow.tsx, perbarui runBackTarget di navigation/scenarioBack.ts (asal Dashboard dan fromGenerate menutup alur, asal lain ke Detail project), isi from 'dashboard' pada onResumeScenario untuk step run di navigation/MainTabNavigator.tsx, dan perbarui tes (scenarioBack.test.ts, tes properti).
    - _Depends on: 156.2_
    - _Requirements: 116.1, 116.2, 116.3, 116.4, 116.5_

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
    { "id": 24, "tasks": ["20"] },
    { "id": 25, "tasks": ["21.1", "22.1"] },
    { "id": 26, "tasks": ["21.2", "21.4", "22.2"] },
    { "id": 27, "tasks": ["21.3", "22.3"] },
    { "id": 28, "tasks": ["21.5"] },
    { "id": 29, "tasks": ["23"] },
    { "id": 30, "tasks": ["24.1", "25.1"] },
    { "id": 31, "tasks": ["24.2"] },
    { "id": 32, "tasks": ["25.2"] },
    { "id": 33, "tasks": ["25.3"] },
    { "id": 34, "tasks": ["26"] },
    { "id": 35, "tasks": ["27.1"] },
    { "id": 36, "tasks": ["28.1"] },
    { "id": 37, "tasks": ["29.1"] },
    { "id": 38, "tasks": ["30.1"] },
    { "id": 39, "tasks": ["31.1"] },
    { "id": 40, "tasks": ["32.1"] },
    { "id": 41, "tasks": ["32.2"] },
    { "id": 42, "tasks": ["32.3"] },
    { "id": 43, "tasks": ["33.1"] },
    { "id": 44, "tasks": ["34.1"] },
    { "id": 45, "tasks": ["35"] },
    { "id": 46, "tasks": ["36.1"] },
    { "id": 47, "tasks": ["37.1"] },
    { "id": 48, "tasks": ["38.1"] },
    { "id": 49, "tasks": ["39"] },
    { "id": 50, "tasks": ["40.1", "41.1", "44.1", "45.1", "46.1"] },
    { "id": 51, "tasks": ["40.2", "42.1", "44.2"] },
    { "id": 52, "tasks": ["40.3", "43.1"] },
    { "id": 53, "tasks": ["47"] },
    { "id": 54, "tasks": ["48.1", "49.1", "50.1", "51.1", "52.1"] },
    { "id": 55, "tasks": ["48.2", "52.2"] },
    { "id": 56, "tasks": ["53.1"] },
    { "id": 57, "tasks": ["54.1"] },
    { "id": 58, "tasks": ["55"] },
    { "id": 59, "tasks": ["56.1", "57.1", "57.2", "58.1", "61.1", "63.1"] },
    { "id": 60, "tasks": ["59.1"] },
    { "id": 61, "tasks": ["59.2"] },
    { "id": 62, "tasks": ["60.1"] },
    { "id": 63, "tasks": ["62.1"] },
    { "id": 64, "tasks": ["64"] },
    { "id": 65, "tasks": ["65.1"] },
    { "id": 66, "tasks": ["66.1", "67.1", "70.1", "72.1", "73.1"] },
    { "id": 67, "tasks": ["68.1", "69.1"] },
    { "id": 68, "tasks": ["71.1"] },
    { "id": 69, "tasks": ["74"] },
    { "id": 70, "tasks": ["75.1", "76.1", "77.1", "78.1"] },
    { "id": 71, "tasks": ["79"] },
    { "id": 72, "tasks": ["80.1", "81.1", "82.1", "88.1", "89.1"] },
    { "id": 73, "tasks": ["83.1", "84.1", "85.1", "90.1"] },
    { "id": 74, "tasks": ["86.1", "91.1"] },
    { "id": 75, "tasks": ["87.1", "92.1"] },
    { "id": 76, "tasks": ["93"] },
    { "id": 77, "tasks": ["94.1", "95.1", "96.1", "97.1"] },
    { "id": 78, "tasks": ["98.1"] },
    { "id": 79, "tasks": ["99"] },
    { "id": 80, "tasks": ["100.1"] },
    { "id": 81, "tasks": ["101.1"] },
    { "id": 82, "tasks": ["102.1", "104.1", "105.1"] },
    { "id": 83, "tasks": ["103.1", "104.2"] },
    { "id": 84, "tasks": ["104.3"] },
    { "id": 85, "tasks": ["106"] },
    { "id": 86, "tasks": ["107.1", "110.1"] },
    { "id": 87, "tasks": ["108.1"] },
    { "id": 88, "tasks": ["109.1"] },
    { "id": 89, "tasks": ["111"] },
    { "id": 90, "tasks": ["112.1"] },
    { "id": 91, "tasks": ["113.1"] },
    { "id": 92, "tasks": ["113.2"] },
    { "id": 93, "tasks": ["114.1"] },
    { "id": 94, "tasks": ["115.1"] },
    { "id": 95, "tasks": ["116.1"] },
    { "id": 96, "tasks": ["117.1"] },
    { "id": 97, "tasks": ["118.1"] },
    { "id": 98, "tasks": ["119.1", "120.1"] },
    { "id": 99, "tasks": ["119.2"] },
    { "id": 100, "tasks": ["121.1"] },
    { "id": 101, "tasks": ["122.1"] },
    { "id": 102, "tasks": ["123.1"] },
    { "id": 103, "tasks": ["124.1"] },
    { "id": 104, "tasks": ["125"] },
    { "id": 105, "tasks": ["126.1"] },
    { "id": 106, "tasks": ["127.1"] },
    { "id": 107, "tasks": ["128.1"] },
    { "id": 108, "tasks": ["129.1"] },
    { "id": 109, "tasks": ["130.1"] },
    { "id": 110, "tasks": ["131.1"] },
    { "id": 111, "tasks": ["132.1"] },
    { "id": 112, "tasks": ["133.1"] },
    { "id": 113, "tasks": ["134.1"] },
    { "id": 114, "tasks": ["135.1", "135.2", "135.3"] },
    { "id": 115, "tasks": ["136.1", "136.2", "136.3"] },
    { "id": 116, "tasks": ["137.1"] },
    { "id": 117, "tasks": ["138.1"] },
    { "id": 118, "tasks": ["138.2"] },
    { "id": 119, "tasks": ["139.1"] },
    { "id": 120, "tasks": ["140.1"] },
    { "id": 121, "tasks": ["141.1"] },
    { "id": 122, "tasks": ["142.1"] },
    { "id": 123, "tasks": ["142.2"] },
    { "id": 124, "tasks": ["143.1"] },
    { "id": 125, "tasks": ["144.1"] },
    { "id": 126, "tasks": ["145.1", "145.2"] },
    { "id": 127, "tasks": ["146.1"] },
    { "id": 128, "tasks": ["146.2"] },
    { "id": 129, "tasks": ["147.1"] },
    { "id": 130, "tasks": ["148.1"] },
    { "id": 131, "tasks": ["149.1"] },
    { "id": 132, "tasks": ["150.1"] },
    { "id": 133, "tasks": ["151.1"] },
    { "id": 134, "tasks": ["152.1"] },
    { "id": 135, "tasks": ["153.1"] },
    { "id": 136, "tasks": ["154.1"] },
    { "id": 137, "tasks": ["155.1"] },
    { "id": 138, "tasks": ["155.2"] },
    { "id": 139, "tasks": ["156.1"] },
    { "id": 140, "tasks": ["156.2"] },
    { "id": 141, "tasks": ["157.1"] }
  ]
}
```
