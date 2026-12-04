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

Setelah itu user menambah lima butir (K8, Requirement 9 sampai 13): opsi "Simpan ke Draft", tiga bagian status di Workspace, judul bagian Scenario di Dashboard, sesi habis setelah 10 menit tanpa aksi, dan logout otomatis saat aplikasi di-kill. Kelimanya memakai kode yang ada, tanpa paket baru, tanpa field data baru, dan tanpa menyentuh berkas Phase 1 yang dijaga hash-nya (`tokenStorage.ts`, `briam.ts`, `theme.ts`, `LoginScreen.tsx`). Semua perubahan sesi berada di `RootNavigator.tsx` dan berkas baru (`utils/sessionTimeout.ts`, `utils/operationBusy.ts`, `components/SessionGuard.tsx`). Asumsi A10 sampai A14 sudah dikonfirmasi dan pertanyaan Q5 sampai Q9 sudah dijawab user (K9), termasuk penundaan sesi selama langkah run.
Setelah itu user menambah butir Requirement 14 sampai 17 (K8.6, K9): logo produk di Dashboard, validasi nama SC dan judul Confluence (tolak SC ganda, judul SC tanpa tanggal dan jam, pengiriman evidence per TC ke halaman SC yang sudah ada dengan link tujuan yang dapat diganti), judul detail project berbaris dua dengan judul TC yang dibungkus, serta tautan toko dan deteksi aplikasi untuk Qita dan BRImo dev. Keputusan D25 sampai D28 mencakupnya. Asumsi A15 dan A16 masih menunggu konfirmasi user.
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

## Baseline Tambahan
Temuan dari pembacaan `QAvolution/src` untuk Requirement 9 sampai 13 (tanggal 2026-12-04). Nomor baris adalah posisi saat dibaca.
### (a) Status project
| Hal | Temuan |
|---|---|
| Tipe | `types/scenario.ts:6`: `ProjectStatus = 'Draft' \| 'Approved' \| 'Completed'`. (`RequirementStatus` di `types/workspace.ts:5` adalah tipe legacy lain dan tidak dipakai.) |
| Pembuatan | `createProject` (`store/scenario.ts:94` sampai 142) selalu menulis `status: 'Draft'` (baris 134). `createProjectFromImport` (`store/scenarioImport.ts`) memanggil `createProject`, jadi juga selalu Draft. Tidak ada jalur lain yang membuat project non-Draft kecuali seed (`store/seed.ts:59,100`, Draft). |
| Transisi | `ALLOWED_TRANSITIONS` (`scenario.ts:144` sampai 148): Draft ke Approved, Approved ke Completed, Completed tidak punya lanjutan. `setProjectStatus` (baris 151) menegakkannya. Kesiapan persetujuan dicek `validateReadyForApproval` (baris 299). Test case hanya dapat diubah saat Draft (baris 212, 239, 270). |
| Completed | `confirmProjectRun` (baris 371) mensyaratkan `Approved` (baris 385) lalu menulis `status: 'Completed'` dan menambah ProjectRun (baris 410 sampai 415). Jadi Completed ditandai saat run dikonfirmasi, BUKAN saat unggah Confluence berhasil. Status unggah ada terpisah di `ProjectRun.confluence` (`setRunConfluence`, baris 424, dan `store/scenarioUpload.ts`). |
| Dampak ke A11 | "Dalam proses" = `Approved` berarti project yang sudah disetujui tetapi run-nya belum dikonfirmasi. Project yang run-nya sudah dikonfirmasi berstatus Selesai walau unggah Confluence gagal atau belum dilakukan. Perlu konfirmasi (Q5). |
| Resume Dashboard | `projectsForResume(state, productId)` (`scenario.ts:479` sampai 483): project produk itu berstatus Draft atau Approved, terbaru dulu. Dipakai `DashboardScreen.tsx:108`. Baris resume (`DashboardScreen.tsx:206` dan seterusnya): subtitle `dash.resumeApproved` atau `dash.resumeDraft` (baris 214), dan `onResumeScenario(project.id, status === 'Approved' ? 'run' : 'editor')` (baris 217). Draft yang disimpan lewat Simpan ke Draft otomatis masuk daftar ini tanpa perubahan. |
### (b) NewProjectScreen, ScenarioImportScreen, dan penutupan flow
| Hal | Temuan |
|---|---|
| `NewProjectScreen.tsx` | `submit` memanggil `createProject` (baris 102). Bila berhasil: `haptic.success()`, `snackbar.show(t('sc.snack.projectSaved'))`, lalu `onCreated(result.value.id)` (baris 110 sampai 114). Bila gagal: `setErrors`. Tombol (baris 207 sampai 217): "Batal" (secondary, hanya bila `onCancel`) dan satu tombol utama berlabel `common.save` (atau `sc.new.saveDraft` bila `AI_GENERATION_ENABLED && mode === 'ai'`), `loading={saving}`, `disabled={saving}`. Ada juga tombol "Generate" `sc.new.generate` yang `disabled` (baris 199). Kunci `sc.new.saveDraft` ("Simpan sebagai Draft") SUDAH ada dan dipakai untuk mode AI, jadi kunci baru harus berbeda. |
| `ScenarioImportScreen.tsx` | Form (judul, produk, folder) lalu tombol file, tautan, dan ambil dari tautan. Setelah ada hasil impor (`pending`), muncul `Card` berisi `ImportStats` dan satu tombol `sc.import.toReview` (baris 314 sampai 326). `handleToReview` memanggil `createProjectFromImport(form, pending.drafts)` di dalam `runOnce(busyRef, ...)` (baris 158 sampai 182), snackbar `sc.snack.projectSaved`, lalu `onImported(saved.value.projectId)`. Status busy: `busyAction` (`'save'` dan lain-lain) dan `busy`. |
| Alur lanjut | `ScenarioFlow.tsx:165`: `onCreated` mengubah langkah ke `editor`. `ScenarioFlow.tsx:176`: `onImported` mengubah langkah ke `review`. Keduanya meneruskan `onCancel={onClose}` (baris 166, 177). |
| Penutupan flow | `ScenarioFlow` menerima `onClose` dari `MainTabNavigator` (prop baris 42). `stepBack` (baris 129 sampai 147): `editor`, `import`, `new` memanggil `onClose`; `review` kembali ke editor bila Draft; `run` lewat `leaveRun` (konfirmasi buang draft run, lalu `closeRun` yang menghentikan overlay dan memanggil `onClose`). `stepBack` diabaikan saat `uploadBusyRef.current` bernilai true (baris 131). |
| Dampak ke A10 | Project hanya dibuat saat tombol utama ditekan, dan saat itu juga sudah Draft. Hari ini keluar dari editor lewat Back sudah meninggalkan Draft tersimpan, tetapi tidak ada cara menyimpan tanpa masuk editor atau review. Simpan ke Draft cukup memanggil logika simpan yang sama lalu `onClose`. |
### (c) Dashboard, bagian Scenario Testing
`DashboardScreen.tsx:193` sampai 204 (komentar `{/* Scenario_Testing */}`): `SectionLabel text={t('dash.scenarioTitle')}`, tombol `dash.newScenario` (ikon `add`, `onPress={handleStartScenario}`, dengan `Notice dash.noProduct` bila belum ada produk), dan tombol `dash.generate` (ikon `document-text-outline`, `variant="secondary"`, `onPress={handleGenerate}`). Kamus `i18n/locales/dashboard.ts`: baris 13 sampai 15 (id) `'Scenario Testing'`, `'Buat Project Manual'`, `'Generate'`; baris 52 sampai 54 (en) `'Scenario Testing'`, `'Create Project Manual'`, `'Generate'`. Label tombol id ("Buat Project Manual") berbeda dari en dan tidak diubah.
### (d) Sesi
| Hal | Temuan |
|---|---|
| `RootNavigator.tsx` | State `session` (`useState<Session \| null>(null)`) dan `ready`. Efek sekali jalan: `loadSession().then(setSession).catch(() => setSession(null)).finally(() => setReady(true))`. `logout`: `logoutBriam(token)` (kesalahan diabaikan), `clearSession()` dengan `finally { setSession(null) }`, lalu `snackbar.show(t('auth.logout.success'))` hanya bila `clearSession` tidak melempar. Render: `!ready` memberi `View` kosong berlatar `c.bg`; selain itu `FadeIn key={session ? 'main' : 'login'}` berisi `MainTabNavigator` atau `LoginScreen onLoggedIn={setSession}`. |
| `utils/tokenStorage.ts` | `SecureStore` key `qavolution.session`. `saveSession`, `loadSession`, `clearSession` (hanya menghapus key itu). Tipe `Session` (`types/session.ts`): `personalNumber`, `tokenId`, `loginAt`. |
| Berkas dijaga hash | `src/__tests__/preservation.test.ts:32` sampai 39: `screens/LoginScreen.tsx` (sudah diperbarui di Phase 9 atas izin K2), `services/briam.ts`, `utils/tokenStorage.ts`, `constants/theme.ts`. Tiga yang terakhir tidak boleh berubah, dan `LoginScreen.tsx` tidak diubah lagi. Rancangan di bawah hanya menyentuh `RootNavigator.tsx` dan berkas baru. |
| `App.tsx` | `SafeAreaProvider > ThemeProvider > I18nProvider > ToastProvider > Shell`. `Shell`: `View` akar, `SnackbarProvider` membungkus `RootNavigator`, dan `AnimatedSplash` (`components/brand/AnimatedSplash`, bukan "AppAnimatedSplash") sebagai overlay selama state `splash` true. Snackbar sudah tersedia di `RootNavigator` (`useSnackbar`), jadi `auth.session.expired` dapat ditampilkan dari sana. Pembersihan sesi saat Cold_Start berjalan di balik splash dan `ready=false`. |
| PAT dan token Confluence | PAT disimpan terpisah dari sesi: SecureStore `qavolution.confluence.token.<personalNumber>` (`utils/confluenceCredentials.ts:30`), metadata di AsyncStorage `qavolution.confluence.meta.<pn>` dan `qavolution.confluence.attempts.<pn>` (`utils/patLock.ts:17,18`). `clearSession` dan `logout` tidak menghapusnya, jadi logout, sesi habis, dan kill semuanya meninggalkan PAT. Pemakaian bergantung pada `session` yang aktif: `StoreProvider.tsx:450` sampai 452 memberi `session.tokenId` ke gateway dan `loadToken` memakai `session.personalNumber`. `PatGateModal` meminta password dan OTP BRIAM untuk mengganti atau menghapus PAT (`PatGatePurpose = 'replace' \| 'delete'`). Setelah login ulang, PAT lama terbaca lagi tanpa input ulang. |
| `AppState` | Satu-satunya pemakai React Native `AppState` adalah `hooks/useRunOverlay.ts:296` (polling saat menjadi `active`, hanya selama overlay run aktif). Tidak ada listener global. (`AppState` di `services/workspaceStorage.ts` dan `store/*` adalah tipe data state, bukan React Native.) |
| Penanda operasi penting yang sudah ada | `ScenarioFlow.tsx:86` `uploadBusyRef` diisi lewat `onBusyChange` dari `ScenarioRunScreen` (baris 222 sampai 224), dan dipakai `stepBack` untuk mengabaikan tombol back saat unggah. `ScenarioImportScreen` punya `busy` dan `busyRef` sendiri. Keduanya lokal dan tidak terlihat dari luar. `ScenarioFlow` juga memegang langkah aktif di `flow.step` (nilai `run` untuk `ScenarioRunScreen`), sehingga penanda langkah run (K9) dapat diturunkan dari state itu tanpa mengubah `ScenarioRunScreen`. |
### (e) Menangkap aktivitas pengguna tanpa paket baru
Pilihan: `View` pembungkus akar dengan `onStartShouldSetResponderCapture={() => { tandaiAktivitas(); return false; }}`, ditambah listener `AppState` `'change'`.
- Mengapa tidak mengganggu: sistem responder React Native menanyakan fase capture dari akar ke daun sebelum fase bubble. Mengembalikan `false` berarti pembungkus tidak mengklaim sentuhan, sehingga `Pressable`, `ScrollView`, `TextInput`, dan gestur lain tetap menjadi responder seperti biasa. Callback hanya menulis `Date.now()` ke `ref`, tanpa `setState`, tanpa render ulang.
- Alternatif `PanResponder.create({ onStartShouldSetPanResponderCapture: () => false })` memakai mekanisme yang sama dengan kode lebih panjang dan objek yang harus dijaga. Ditolak.
- Alternatif `onTouchStart` pada `View` tidak ikut negosiasi responder, tetapi event dapat berhenti di anak yang menghentikan propagasi dan varian capture-nya tidak ada di semua versi tipe. Ditolak, tetapi dapat menjadi cadangan.
- Alternatif pustaka pendeteksi idle atau modul native ditolak (paket baru).
- Batas yang diketahui: (1) `Modal` React Native (PatGateModal, CalendarPicker, EvidenceViewer, dialog) dirender di jendela native terpisah, sehingga sentuhan di dalamnya tidak melewati `View` akar; (2) mengetik di keyboard tanpa menyentuh layar tidak menghasilkan sentuhan; (3) hanya sentuhan awal yang dicatat, bukan setiap gerakan scroll. Ketiganya dapat membuat pengguna yang aktif hanya di modal atau mengetik terus selama 10 menit dianggap idle. Risikonya kecil dan dicakup pemeriksaan manual (task 18). Pencegahan bila terbukti mengganggu: hitung modal terbuka (OverlayStack) sebagai Operasi_Penting.
- `AppState` `'change'`: JS timer dapat berhenti saat aplikasi di latar belakang, jadi saat `active` kembali, Penjaga_Sesi menghitung ulang dari `Date.now()` dan menutup sesi bila perlu (Requirement 12.6).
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

| D19 | Simpan ke Draft (A10): tombol sekunder di `NewProjectScreen` dan `ScenarioImportScreen`, memakai logika simpan yang sama dengan tombol utama dan berbeda hanya pada langkah sesudahnya. Prop baru opsional `onSavedDraft` di kedua layar, diisi `ScenarioFlow` dengan `onClose`. Snackbar `sc.snack.draftSaved`. Tanpa status atau field baru. | `createProject` sudah selalu Draft (Baseline (a)), jadi tidak ada yang perlu ditambah di data. Alternatif: status atau field `savedAsDraft`. Ditolak karena menyentuh tipe dan `STATE_VERSION`. |
| D20 | Status Workspace (A11): fungsi murni `statusGroup(status)` dan `workspaceGroups(state, productId)` ditambahkan di `store/workspaceSummary.ts`. `workspaceSummary` dan `WorkspaceRow` tidak diubah. Layar menampilkan tiga bagian bertumpuk (Selesai, Dalam proses, Draft), bukan tab. | Menambah field `status` ke `WorkspaceRow` berisiko merusak tes lama yang memakai `toEqual`. Alternatif tab filter: ditolak karena menambah state layar dan menyembunyikan dua dari tiga kelompok, sedangkan user ingin ketiganya terlihat. |
| D21 | Judul menu (A12): hanya mengubah `dash.scenarioTitle` menjadi "Project Scenario" (id) dan "Scenario Projects" (en). Alternatif "Kelola Project" ditolak. | "Kelola" menyiratkan ubah dan hapus, sedangkan bagian ini hanya membuat project. Mengelola project ada di Workspace. Tidak perlu mengubah `DashboardScreen.tsx`. |
| D22 | Sesi habis (A13): `components/SessionGuard.tsx` membungkus `MainTabNavigator` di `RootNavigator` hanya saat ada sesi. Sentuhan ditangkap dengan `onStartShouldSetResponderCapture` yang mengembalikan `false`. Logika waktu berupa fungsi murni di `utils/sessionTimeout.ts`, termasuk keputusan dengan status ditunda dan `endDeferral` (K9). | Lihat Baseline (e). Memasang penjaga hanya saat ada sesi otomatis memenuhi Requirement 12.12 dan 12.13 lewat siklus hidup komponen. |
| D23 | Penanda Penundaan_Sesi (A13, K9): modul `utils/operationBusy.ts` berupa himpunan nama (`setOperationBusy(name, busy)`, `isOperationBusy()`, `subscribeOperationBusy(listener)`), tanpa React dan tanpa konteks. Dua sumber penundaan memakai himpunan yang sama: (a) operasi sedang berjalan, yaitu `ScenarioFlow` mengisi nama `upload` dari `onBusyChange` yang sudah ada dan `ScenarioImportScreen` mengisi nama `import` dari status `busy`; (b) langkah run aktif, yaitu `ScenarioFlow` mengisi nama `run` selama `flow.step === 'run'`. | Konteks React butuh provider baru dan membuat `ScenarioFlow` bergantung pada pohon komponen. Modul tingkat berkas dapat diuji Jest dan tidak mengubah tanda tangan komponen. Himpunan bernama tidak dapat menjadi negatif dan aman dipanggil dua kali. Nama `run` terpisah dari `upload` karena unggah dapat selesai saat pengguna masih di langkah run, dan penundaan baru berakhir bila semua nama lepas. Saat itu `lastActivityAt` diperbarui ke waktu berakhirnya penundaan, jadi jendela 10 menit dimulai ulang. Batas: satu proses JS, cukup untuk satu aplikasi. Alternatif `ref` yang diteruskan lewat props: ditolak karena menyentuh banyak layar. |
| D24 | Logout saat kill (A14): `RootNavigator` memanggil `clearSession()` pada efek awal, bukan `loadSession()`, lalu `setReady(true)`. Sesi di memori tetap `null` sampai login. Tanpa fungsi murni baru. | Efek berjalan sekali per proses JS, sehingga hanya Cold_Start yang membersihkan sesi, dan pemindahan ke latar belakang tidak. Keputusannya satu panggilan tanpa cabang, jadi tidak ada logika yang layak diuji murni. `tokenStorage.ts` tidak disentuh. Token sesi di server BRIAM tidak dicabut (batas yang diketahui, berakhir menurut kebijakan server). |
| D25 | Logo produk (Requirement 14): pemetaan `id produk -> sumber gambar` disimpan di `constants/productLogos.ts` dengan fungsi murni `getProductLogo(productId): ImageSourcePropType | null` (`brimo` dan `qita` memakai `require` statis ke `assets/logo-brimo.png` dan `assets/logo-qita.png`, id lain `null`). `AppCard` menerima prop opsional `logo?: ImageSourcePropType`. Bila ada, `AppCard` menampilkan pembungkus 40x40 (sudut membulat sama dengan Tile, `overflow: 'hidden'`) berisi `Image` `resizeMode="contain"`, bila tidak, Tile inisial. `DashboardScreen` meneruskan `logo={getProductLogo(app.id) ?? undefined}`. | Berkas `.ts` kecil bisa dites sebagai fungsi murni (mock `require` aset di jest-expo), sedangkan komponen tidak dites (hanya `.test.ts`). Alternatif: menambah field `logo` pada `ProductApp` di `constants/config.ts`. Ditolak karena mengubah tipe bersama dan menaruh `require` aset di berkas konfigurasi yang diimpor banyak tes. Alternatif lain: logo dimuat dari URL. Ditolak karena butuh jaringan. |
| D26 | Validasi duplikat dan pengiriman evidence per TC (Requirement 15, K9): (a) fungsi murni di `utils/scTitle.ts`: `buildScTitle(projectTitle)` mengembalikan `SC - <judul>` (judul dirapikan: spasi ganda dan tepi dipangkas) tanpa tanggal dan jam, `normalizeTitle(s)` (huruf kecil, spasi dilipat) dan `isDuplicateTitle(title, existingTitles)` yang membandingkan hasil `normalizeTitle`, serta `matchTcInPage(tc, pageTcs)` yang mencocokkan TC lewat nomor dahulu, lalu judul ternormalisasi, dan mengembalikan `{ found, index }`; (b) pencarian ke Confluence di berkas `services/confluenceSearch.ts` memakai API yang sama dengan `services/confluence.ts` (pencarian judul di ruang dan induk tujuan, dan pembacaan isi halaman SC untuk daftar TC), `fetch` disuntikkan sehingga tes memakai fetch palsu; (c) pembuatan SC memanggil pencarian judul lebih dulu dan berhenti dengan kesalahan `duplicate` bila ada, atau `searchFailed` bila pencarian gagal (tidak membuat halaman); (d) penyimpanan berstatus Dalam proses (transisi Draft ke Approved) memanggil pemeriksaan yang sama (A15), sedangkan Draft tidak diperiksa; (e) layar run mendapat field Link_Confluence_Tujuan (nilai awal dari tautan project, dapat diganti, divalidasi dengan fungsi tautan yang sudah ada `confluenceFolderUrl`), tombol "Kirim" per TC, dan tombol kirim semua; pengiriman satu TC memakai `matchTcInPage` pada halaman tujuan lalu memakai jalur unggah evidence yang sudah ada. | Pemeriksaan di klien sebelum menulis menghindari halaman ganda tanpa perubahan server. Pencocokan nomor lebih dulu karena nomor TC stabil, judul dipakai bila nomor tidak ada atau berubah. Alternatif: mengandalkan penolakan Confluence untuk judul ganda. Ditolak karena Confluence menolak judul ganda hanya dalam satu ruang dengan pesan teknis dan tidak mencakup folder tujuan yang berbeda. Alternatif: menyimpan id halaman SC di state. Ditolak karena menyentuh tipe dan `STATE_VERSION`, padahal link tujuan dapat diganti user. Batas: pencarian judul bergantung pada izin baca PAT pada ruang tujuan. |
| D27 | Judul detail project dan judul TC (Requirement 16): fungsi murni `formatProjectSubtitle(mode, status, tcCount, t)` di `utils/projectHeader.ts` menghasilkan `<Mode> - <Status> - <N> Test Case` memakai kunci i18n untuk mode dan status. `ProjectDetailScreen` merender `Judul_Detail_Project` dua baris: `Text` nama project (maksimum beberapa baris tanpa `numberOfLines` 1) lalu `Text` subtitle. Judul TC di `TcDropdown` dan `ProjectTestCaseDropdown` tidak lagi memakai `numberOfLines={1}` atau `ellipsizeMode`, dengan `flexShrink: 1` pada teks agar membungkus di sebelah chip dan ikon. | Fungsi murni dapat diuji, sedangkan pembungkusan adalah gaya komponen yang diverifikasi manual. Alternatif: tooltip atau modal untuk nama panjang. Ditolak karena user meminta nama lengkap terlihat langsung. |
| D28 | Tautan toko dan deteksi aplikasi (Requirement 17): Qita memakai `androidPackage: 'id.co.bri.brimons'` dan `androidAltPackages` bila perlu, BRImo dev memakai `id.co.bri.brimo` (sama dengan produksi). `openApp` mencoba tiap paket (`Linking.canOpenURL`/intent paket) lalu `market://details?id=<paket>` dan terakhir `https://play.google.com/store/apps/details?id=<paket>`. Urutan kandidat dihitung oleh fungsi murni sehingga dapat diuji. Paket didaftarkan di `app.json` (`android.manifestQueries` atau plugin queries yang sudah dipakai) dan di `android/app/src/main/AndroidManifest.xml` (`<queries>`). | Android 11 ke atas menyembunyikan paket yang tidak ada di `queries`, sehingga deteksi tanpa daftar itu selalu gagal. Batas Expo Go: manifest Expo Go tidak memuat `queries` aplikasi, jadi deteksi hanya berlaku di APK atau dev build yang dibuild ulang. Asumsi A16: paket `id.co.bri.brimons` adalah Qita by BRI produksi. |
| D29 | Tes koneksi Confluence (Requirement 18, K10): URL tes koneksi tetap dari konstanta `CONFLUENCE_CONNECTION_TEST_URL` (`https://confluence.bri.co.id/`) di `constants/config.ts`. `services/patValidator.ts` dan `components/ConfluenceSettingsCard.tsx` memakainya. Host allowlist yang sudah ada tetap berlaku, dan validasi PAT tetap terhadap host yang sama. | Semua user memiliki PAT karena akses ke Confluence perusahaan (K10.1), sehingga satu host tetap cukup dan hasil tes tidak bergantung pada link folder project yang dapat berubah. Alternatif: memakai host dari link folder project. Ditolak karena link dapat diganti user sehingga hasil tes tidak konsisten. |
| D30 | Kirim OTP otomatis (Requirement 19, K10): keputusan lewat fungsi murni `shouldAutoSubmitOtp(value, length, lastSubmitted)` di `utils/otpAutoSubmit.ts`. `OtpInput` memanggilnya di dalam efek dan menyimpan `lastSubmitted` di `ref` sebagai guard agar tidak kirim ganda. `LoginScreen.tsx` dan `handleOtp` tidak diubah, dan tombol Verifikasi tetap ada. | Fungsi murni dapat diuji Jest (hanya tes `.ts` yang dijalankan), sedangkan efeknya tetap tipis. Guard `ref` mencegah kirim dua kali saat render ulang dengan nilai yang sama. Perubahan di `OtpInput` menghindari perubahan `LoginScreen.tsx` yang di-hash oleh `preservation.test.ts`. |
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

### 9. Simpan ke Draft (Requirement 9, D19)
`store/draftSave.ts` (berkas baru, murni):
```ts
export function draftContinueStep(project: Pick<Project, 'status'>): 'editor' | null; // Draft -> 'editor', lainnya -> null
```
- `NewProjectScreen`: `submit` diberi satu parameter, misalnya `submit(after: 'continue' | 'draft')`. Validasi dan `createProject` tidak berubah. Pada sukses: `'continue'` memanggil `onCreated(id)` dan snackbar `sc.snack.projectSaved` (seperti sekarang). `'draft'` memanggil `onSavedDraft?.()` dan snackbar `sc.snack.draftSaved`. Prop baru `onSavedDraft?: () => void`. Tombol "Simpan ke Draft" (`variant="secondary"`, `disabled={saving}`) berada di baris tombol yang sama. Tombol "Batal" dan tombol utama tidak diubah. Bila tiga tombol tidak muat di lebar sempit, tombol ditumpuk vertikal (diperiksa di task 18).
- `ScenarioImportScreen`: `handleToReview` diberi parameter yang sama (`after`), memanggil `createProjectFromImport` yang sama di dalam `runOnce(busyRef, ...)`. Tombol "Simpan ke Draft" ditaruh di `Card` hasil impor di samping tombol `sc.import.toReview`, dan `busyAction` baru `'draft'` agar hanya tombol yang ditekan menampilkan loading. Kedua tombol `disabled={busy}`. Bila hasil impor kosong, `pending` tidak ada dan kedua tombol tidak tampil (perilaku sekarang).
- `ScenarioFlow`: `onSavedDraft={onClose}` pada `NewProjectScreen` dan `ScenarioImportScreen`. Project baru berstatus Draft sehingga langsung muncul di `projectsForResume` dan di bagian Draft Workspace.
- `ProjectDetailScreen`: prop baru `onContinue?: (projectId: string, step: 'editor') => void`. Bila `draftContinueStep(project) !== null`, tampil tombol "Lanjutkan" yang memanggil `onContinue(project.id, 'editor')`. `MainTabNavigator` meneruskan penangan yang sudah dipakai Dashboard untuk resume (`onResumeScenario`), sehingga ScenarioFlow terbuka pada langkah `editor`.
- Kunci i18n baru di `i18n/locales/scenario.ts` (id dan en): `sc.draft.save` ("Simpan ke Draft" / "Save to Draft"), `sc.snack.draftSaved` ("Project disimpan ke Draft" / "Project saved to Draft"), `sc.draft.continue` ("Lanjutkan" / "Continue"). Kunci `sc.new.saveDraft` yang sudah ada tidak dipakai ulang karena maknanya "simpan sebagai Draft untuk mode AI".
- Kasus tepi: project manual tanpa test case tetap tersimpan (Jumlah_TC 0, Requirement 9.7). Penekanan ganda dicegah oleh `saving` dan `busyRef`.
### 10. Status di Workspace (Requirement 10, D20)
Tambahan di `store/workspaceSummary.ts` (fungsi lama tidak berubah):
```ts
export type WorkspaceGroupKey = 'done' | 'inProgress' | 'draft';
export interface WorkspaceGroup { key: WorkspaceGroupKey; count: number; rows: WorkspaceRow[] }
export function statusGroup(status: ProjectStatus): WorkspaceGroupKey; // Completed->done, Approved->inProgress, Draft->draft
export function workspaceGroups(state: AppState, productId: string | null): WorkspaceGroup[]; // selalu 3 grup berurutan: done, inProgress, draft
```
- `workspaceGroups` memakai `projectsNewestFirst` yang difilter ke `productId`, lalu membagi menurut `statusGroup`. `productId` kosong menghasilkan tiga grup kosong. `count === rows.length`.
- `WorkspaceScreen`: bila Produk_Aktif ada dan `total > 0`, render tiga bagian dari `workspaceGroups` dengan `SectionLabel` berisi judul dan jumlah (`ws.group.done`, `ws.group.inProgress`, `ws.group.draft`). Baris memakai komponen baris yang sudah ada dan menambah penanda status (chip kecil berteks `ws.status.*`). Bagian dengan `count === 0` menampilkan keterangan singkat (`ws.group.empty`). Dua keadaan kosong lama (tanpa produk, tanpa project) tidak berubah dan tanpa bagian.
- Kunci baru di `i18n/locales/workspace.ts` (id dan en, jumlah sama): `ws.group.done`, `ws.group.inProgress`, `ws.group.draft`, `ws.group.empty`, `ws.status.done`, `ws.status.inProgress`, `ws.status.draft`. Teks id: "Selesai", "Dalam proses", "Draft". Teks en: "Completed", "In progress", "Draft".
### 11. Judul menu Scenario (Requirement 11, D21)
`i18n/locales/dashboard.ts` baris `dash.scenarioTitle`: id "Project Scenario", en "Scenario Projects". Tes kamus baru memeriksa dua nilai itu dan bahwa teks "Scenario Testing" tidak lagi ada pada kunci itu. Pencarian `Scenario Testing` di `src/**/__tests__/` dilakukan saat mengerjakan, dan tes lama diperbarui bila ada.
### 12. Sesi habis (Requirement 12, D22, D23)
`utils/sessionTimeout.ts` (murni, tanpa React dan tanpa native):
```ts
export const SESSION_IDLE_TIMEOUT_MS = 10 * 60 * 1000;
export function isSessionExpired(lastActivityAt: number, now: number, timeoutMs: number = SESSION_IDLE_TIMEOUT_MS, deferred: boolean = false): boolean; // !deferred && now >= last && now - last >= timeoutMs
export function msUntilExpiry(lastActivityAt: number, now: number, timeoutMs: number = SESSION_IDLE_TIMEOUT_MS): number;     // now < last ? timeoutMs : max(0, last + timeoutMs - now)
export function endDeferral(lastActivityAt: number, endedAt: number): number;                                                          // max(lastActivityAt, endedAt): Waktu_Aktivitas_Terakhir baru saat penundaan berakhir
```
`utils/operationBusy.ts` (murni):
```ts
export function setOperationBusy(name: string, busy: boolean): void; // idempoten. Nama: `upload` dan `import` (operasi), `run` (langkah run)
export function isOperationBusy(): boolean;                          // ada nama yang busy
export function subscribeOperationBusy(listener: (busy: boolean) => void): () => void; // dipanggil hanya saat nilai gabungan berubah
export function resetOperationBusy(): void;                          // untuk tes
```
`components/SessionGuard.tsx`:
```tsx
type SessionGuardProps = { onExpire: () => void; children: React.ReactNode };
```
- Isi: `View` `style={{ flex: 1 }}` `collapsable={false}` dengan `onStartShouldSetResponderCapture={() => { lastRef.current = Date.now(); return false; }}`.
- `lastRef` diisi `Date.now()` saat mount. Satu timer (`setTimeout`) dipasang untuk `msUntilExpiry(...)`. Saat timer berbunyi: bila `isOperationBusy()` (operasi berjalan atau langkah run aktif), tidak melakukan apa-apa (menunggu langganan); bila `isSessionExpired(last, now, SESSION_IDLE_TIMEOUT_MS, isOperationBusy())`, panggil `onExpire` sekali (penjaga `firedRef`); selain itu pasang ulang untuk sisa waktu. Timer tidak dipasang ulang pada setiap sentuhan, jadi tidak ada beban per sentuhan.
- `AppState.addEventListener('change')`: saat `active`, jalankan pengecekan yang sama dengan timer (termasuk status ditunda, sehingga tidak ada kedaluwarsa selama langkah run walau aplikasi lama di latar belakang) (menutup sesi segera bila lewat batas, termasuk saat timer JS berhenti di latar belakang).
- `subscribeOperationBusy`: saat berubah ke tidak busy (semua sumber lepas), `lastRef.current = endDeferral(lastRef.current, Date.now())` lalu pasang ulang timer (jendela 10 menit penuh dari saat penundaan berakhir, A13 dan K9). Saat berubah ke busy, timer dibatalkan. Penundaan berlaku juga saat aplikasi di latar belakang.
- Pengecekan jam mundur: bila `Date.now() < lastRef.current`, `lastRef.current = Date.now()` (Requirement 12.5).
- Cleanup efek: batalkan timer, lepas listener `AppState`, lepas langganan. Dengan begitu logout manual yang melepas penjaga membatalkan semuanya (Requirement 12.12).
- `onExpire` dibaca lewat `ref` terbaru agar timer tidak dipasang ulang saat render ulang.
Penandaan Penundaan_Sesi: `ScenarioFlow` memanggil `setOperationBusy('upload', busy)` di dalam `onBusyChange` yang sudah ada (selain mengisi `uploadBusyRef`) dan `setOperationBusy('upload', false)` di cleanup unmount. Untuk langkah run, `ScenarioFlow` punya satu efek atas `flow.step`: bila `flow.step === 'run'` panggil `setOperationBusy('run', true)` dan kembalikan cleanup `setOperationBusy('run', false)`, sehingga masuk, keluar (kembali atau menutup flow), dan unmount ditandai. `ScenarioImportScreen` memanggil `setOperationBusy('import', busy)` dari efek atas `busy` dan `false` di cleanup, sehingga proses yang gagal atau layar yang ditutup tidak menyisakan penanda.
`RootNavigator.tsx`: `expire` (fungsi baru di samping `logout`) memanggil `logoutBriam(token)` dengan kesalahan diabaikan, `clearSession()` dalam `try/catch` dengan `setSession(null)` di `finally`, lalu `snackbar.show(t('auth.session.expired'))` tanpa syarat keberhasilan `clearSession` (Requirement 12.11). `expire` mengabaikan panggilan kedua selama berjalan. Render: `session ? <SessionGuard onExpire={expire}><MainTabNavigator ... /></SessionGuard> : <LoginScreen ... />`. Kunci baru `auth.session.expired` di `i18n/locales/auth.ts`: id "Sesi habis, silakan login kembali", en "Session expired, please log in again".
Dampak: `FadeIn key={session ? 'main' : 'login'}` tidak berubah. Draft run yang belum diunggah hilang karena `ScenarioFlow` ikut dilepas. State workspace (AsyncStorage) dan PAT tidak disentuh.
### 13. Logout saat kill (Requirement 13, D24)
`RootNavigator.tsx` efek awal diganti dari `loadSession()...` menjadi `clearSession().catch(() => undefined).finally(() => setReady(true))`. `session` tetap `null`, sehingga Layar_Login tampil setelah `ready`. `loadSession` tidak lagi diimpor di berkas itu (fungsi tetap ada di `tokenStorage.ts`, tidak diubah). Tidak ada snackbar pada jalur ini. Dampak yang dicatat: login ulang termasuk OTP pada setiap Cold_Start (juga bila OS mematikan proses di latar belakang), PAT Confluence tetap tersimpan, dan token BRIAM di server tidak dicabut.
### 14. Logo produk di Dashboard (Requirement 14, D25)
Berkas baru `constants/productLogos.ts` mengekspor `getProductLogo(productId)`. `components/AppCard.tsx` mendapat prop opsional `logo?: ImageSourcePropType` dan mengganti Tile inisial dengan pembungkus 40x40 berisi `Image` bila `logo` ada. `accessibilityLabel` gambar memuat `name`. Sorotan `selected` tidak diubah, jadi logo tidak tertutup. `screens/DashboardScreen.tsx` hanya menambah satu prop pada `AppCard` di Product_Picker. Tanpa paket baru, tanpa perubahan `STATE_VERSION`, `PRODUCT_APPS`, dan berkas gambar.
**Risiko:** PNG BRImo pada pratinjau tampak berlatar kotak-kotak transparan. Pola itu mungkin tertanam sebagai piksel (bukan transparansi asli), sehingga akan terlihat di kartu. Periksa di perangkat (task 20). Berkas gambar tidak diubah dalam fase ini. Bila pola terlihat, tindak lanjutnya (mengganti berkas aset) diputuskan terpisah.
### 15. Validasi nama SC dan judul Confluence (Requirement 15, D26)
Berkas baru `utils/scTitle.ts` (fungsi murni): `buildScTitle`, `normalizeTitle`, `isDuplicateTitle`, `matchTcInPage`. Berkas baru `services/confluenceSearch.ts`: `findPageByTitle(fetchFn, target, title)` mengembalikan `{ exists, pageId? }` dan `readScTcs(fetchFn, pageUrlOrId)` mengembalikan daftar `{ number, title }` TC pada halaman SC. Keduanya menerima `fetch` sebagai argumen.
Alur: (1) Pembuatan SC memanggil `findPageByTitle`; bila `exists` pengguna melihat pesan duplikat dan tidak ada halaman dibuat, bila pencarian gagal pengguna melihat kesalahan yang dapat diulang. (2) Persetujuan project (Draft ke Approved) memakai pemeriksaan yang sama dan ditolak bila judul ada, sedangkan simpan Draft (termasuk Simpan ke Draft) tidak diperiksa (A15). (3) Scenario hasil generate tetap dibuat di aplikasi walau SC sudah ada (Requirement 15.6), karena pemeriksaan hanya terjadi saat membuat SC di Confluence. (4) Di layar run, Link_Confluence_Tujuan dapat diganti. Setiap TC punya tombol "Kirim": `readScTcs` pada halaman tujuan, `matchTcInPage` mencari TC, bila ditemukan evidence TC itu dikirim lewat jalur unggah yang sudah ada, bila tidak ditemukan pengguna melihat pesan yang menyebut TC itu. Tombol "Kirim semua" mengulang langkah itu per TC dan melaporkan TC yang gagal. Penanda `upload` di `operationBusy` tetap dipakai selama pengiriman.
### 16. Judul detail project dan judul TC (Requirement 16, D27)
`utils/projectHeader.ts` mengekspor `formatProjectSubtitle`. `ProjectDetailScreen` menampilkan nama project di baris 1 dan subtitle di baris 2. `TcDropdown` dan `ProjectTestCaseDropdown` membungkus judul TC ke baris bawah tanpa pemotongan. Kunci i18n untuk mode dan status memakai kunci status Workspace yang sudah ada bila cocok (`ws.status.*`), dan kunci baru hanya untuk mode.
### 17. Tautan toko Qita dan deteksi aplikasi (Requirement 17, D28)
`constants/config.ts` (data `PRODUCT_APPS`) dan `services/openApp.ts` menyimpan paket dan urutan kandidat buka aplikasi. `app.json` dan `AndroidManifest.xml` menambah paket di `queries`. Perubahan ini tidak menyentuh `STATE_VERSION` maupun tipe state.
### 18. Tes koneksi Confluence (Requirement 18, D29)
`constants/config.ts` menambah `CONFLUENCE_CONNECTION_TEST_URL = 'https://confluence.bri.co.id/'`. `services/patValidator.ts` (`testConnection`) dan `components/ConfluenceSettingsCard.tsx` memakai konstanta itu, bukan host dari link folder project. Hasil sukses menampilkan `connectedAs`. Hasil gagal dipetakan ke pesan token tidak valid, jaringan atau VPN, dan host, memakai kunci i18n yang sudah ada bila cocok. Allowlist host yang sudah ada tidak diubah.
### 19. Kirim OTP otomatis (Requirement 19, D30)
`utils/otpAutoSubmit.ts` mengekspor fungsi murni `shouldAutoSubmitOtp(value, length, lastSubmitted)` yang bernilai `true` hanya bila `value.length === length` dan `value !== lastSubmitted`. `components/ui/OtpInput.tsx` menyimpan `lastSubmitted` di `ref`. Di dalam efek yang bergantung pada nilai, komponen memanggil `onSubmit` satu kali bila fungsi itu bernilai `true`, lalu mencatat nilai itu. `lastSubmitted` direset saat nilai kurang dari enam digit agar kode baru dapat dikirim. `LoginScreen.tsx` dan `handleOtp` tidak berubah.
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

Property 15: Batas idle. Untuk bilangan bulat `last`, `now`, dan `timeout > 0` apa pun, `isSessionExpired(last, now, timeout)` bernilai `true` jika dan hanya jika `now >= last` dan `now - last >= timeout`. Contoh tetap: selisih 599.999 ms false, 600.000 ms true.
Property 16: Monotonik terhadap aktivitas. Untuk `last1 <= last2 <= now`, bila sesi sudah habis terhadap `last2` maka habis juga terhadap `last1`.
Property 17: Jam mundur. Bila `now < last`, `isSessionExpired` bernilai `false` dan `msUntilExpiry` sama dengan `timeout`.
Property 18: Sisa waktu. Untuk `now >= last`, `msUntilExpiry(last, now, timeout)` ada di rentang 0 sampai `timeout`, bernilai 0 jika dan hanya jika sesi habis, dan `isSessionExpired(last, now + msUntilExpiry(...), timeout)` bernilai `true`.
Property 19: Penanda operasi. Untuk urutan acak panggilan `setOperationBusy(name, busy)` dengan nama dari `upload`, `import`, dan `run`, `isOperationBusy()` bernilai `true` jika dan hanya jika ada nama yang panggilan terakhirnya `busy = true`. Memanggil `setOperationBusy(name, false)` dua kali sama dengan satu kali. Pendengar dipanggil hanya saat nilai gabungan berubah. Contoh: `upload` selesai saat `run` masih aktif tetap busy.
Property 20: Partisi grup status. Untuk state dan `productId` apa pun, `workspaceGroups` selalu mengembalikan tiga grup berurutan `done`, `inProgress`, `draft`. Setiap `count` sama dengan `rows.length`. Gabungan id ketiga grup sama dengan id `workspaceSummary(...).rows` tanpa duplikat, dan jumlah `count` sama dengan `total`. Setiap baris berada di grup sesuai `statusGroup(status)` project-nya, dan urutan di dalam grup mengikuti urutan `workspaceSummary`. `productId` kosong menghasilkan tiga grup kosong.
Property 21: Lanjutkan Draft. `draftContinueStep` mengembalikan `'editor'` untuk status `Draft` dan `null` untuk `Approved` dan `Completed`.
Property 22: Tidak kedaluwarsa selama ditunda. Untuk bilangan bulat `last`, `now`, dan `timeout > 0` apa pun, `isSessionExpired(last, now, timeout, true)` bernilai `false`, berapa pun selisih `now - last`.
Property 23: Kedaluwarsa tepat setelah penundaan berakhir. Untuk `last` dan `endedAt` apa pun dan `last2 = endDeferral(last, endedAt)`: `last2 >= last`, `last2 >= endedAt`, `isSessionExpired(last2, endedAt + timeout - 1, timeout)` bernilai `false`, dan `isSessionExpired(last2, endedAt + timeout, timeout)` bernilai `true` bila `last <= endedAt`. Contoh tetap dengan `timeout` 600.000 ms.
Property 24: Judul SC. Untuk judul project apa pun, `buildScTitle(t)` diawali `SC - `, tidak memuat pola tanggal (`\d{4}-\d{2}-\d{2}`, `\d{2}/\d{2}/\d{4}`) atau jam (`\d{1,2}[:.]\d{2}`) yang tidak ada di `t`, dan `buildScTitle` idempoten terhadap spasi ganda di tepi.
Property 25: Duplikat. `isDuplicateTitle(t, list)` bernilai `true` jika dan hanya jika ada elemen `list` yang sama dengan `t` setelah `normalizeTitle`. Perbedaan huruf besar dan spasi ganda tidak mengubah hasil, dan daftar kosong selalu `false`.
Property 26: Pencocokan TC. Bila nomor TC ada di halaman, `matchTcInPage` menemukan TC dengan nomor itu walau judulnya berbeda. Bila nomor tidak ada tetapi judul ternormalisasi sama, TC ditemukan. TC yang tidak cocok nomor dan judul menghasilkan `found: false`, dan `index` selalu menunjuk elemen yang cocok.
Property 27: Subtitle. `formatProjectSubtitle(mode, status, n, t)` selalu memuat tepat dua pemisah ` - `, memuat `n` sebagai angka, dan berbeda untuk status berbeda.
Property 28: Auto-submit tepat sekali per nilai lengkap. Untuk string digit `v` dan `lastSubmitted` apa pun, `shouldAutoSubmitOtp(v, 6, last)` bernilai `true` jika dan hanya jika `v.length === 6` dan `v !== last`. Nilai kurang dari enam digit tidak pernah memicu kirim, dan nilai lengkap yang sama tidak memicu kirim kedua.
Property 29: Tes koneksi selalu memakai konstanta URL. Untuk link folder project apa pun, panggilan tes koneksi memakai `CONFLUENCE_CONNECTION_TEST_URL` (`https://confluence.bri.co.id/`) sebagai URL permintaan.
## Error Handling

| Keadaan | Penanganan |
|---|---|
| Project di Detail_Project tidak ditemukan | Kembali ke daftar tanpa layar kosong. |
| Tanpa Produk_Aktif | EmptyState ajakan memilih produk, Total_Project 0. |
| Tanggal sprint kosong, tidak valid, atau akhir sebelum mulai | Pesan kesalahan i18n di bawah kolom, tidak menyimpan. |
| Rentang tersimpan rusak | Diabaikan, memakai Window_Otomatis. |
| `clearSession` gagal saat logout | Tidak ada Snackbar_Logout, penanganan kesalahan logout yang ada tidak berubah. |
| Hardware back saat Detail_Project atau modal terbuka | Modal ditutup lebih dulu, lalu Detail_Project, lalu perilaku tab. |

| Simpan ke Draft: validasi gagal | Kesalahan tampil seperti tombol utama, tidak menyimpan, flow tetap terbuka. |
| Simpan ke Draft: hasil impor kosong | Kedua tombol tidak tampil, pesan `emptyImport` yang ada tetap. |
| Sesi habis saat unggah atau impor berlangsung | Kadaluarsa ditunda, dicek ulang saat selesai dengan jendela 10 menit baru. |
| Sesi habis saat `clearSession` gagal | Sesi memori tetap menjadi `null`, layar login tampil, snackbar `auth.session.expired` tampil. |
| Sesi habis dan logout manual hampir bersamaan | `expire` dan `logout` sama-sama menjadikan sesi `null`. Penjaga dilepas saat sesi `null`, dan `expire` mengabaikan panggilan kedua. Snackbar logout dan snackbar sesi habis tidak tampil bersamaan karena hanya satu jalur yang menang. |
| Jam perangkat diundur | Dianggap belum habis dan waktu aktivitas diatur ulang. |
| Aplikasi di latar belakang lebih dari 10 menit | Saat `active`, sesi langsung berakhir. Draft run yang belum diunggah hilang. |
| `clearSession` gagal saat Cold_Start | Layar login tetap tampil (sesi memori `null`), kesalahan diabaikan. Sesi tersimpan mungkin masih ada di SecureStore, tetapi tidak dipulihkan di Cold_Start berikutnya karena efek yang sama mencoba menghapusnya lagi. |
| SC dengan judul yang sama sudah ada di Confluence | Pembuatan SC dibatalkan, pesan duplikat tampil, tidak ada halaman dibuat. |
| Pencarian judul gagal | Tidak membuat SC, kesalahan yang dapat diulang tampil. |
| Simpan Dalam proses dengan judul yang sudah ada | Penyimpanan ditolak dengan pesan duplikat. Simpan Draft tidak diperiksa (A15). |
| TC tidak ditemukan di halaman SC tujuan | Evidence TC itu tidak dikirim, pesan menyebut TC. Pengiriman semua melaporkan TC yang gagal tanpa menghentikan TC lain. |
| Paket aplikasi produk tidak terpasang | `openApp` membuka tautan toko. Di Expo Go deteksi selalu gagal dan tautan toko dipakai. |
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

- Simpan ke Draft: `store/__tests__/draftSave.test.ts` (Property 21, dan `createProject` baru selalu berstatus Draft serta muncul di `projectsForResume`). Tes kamus `sc.draft.save`, `sc.snack.draftSaved`, `sc.draft.continue`: ada, tidak kosong, jumlah kunci id dan en sama, dan `sc.new.saveDraft` tidak berubah.
- Grup status: perluas `store/__tests__/workspaceSummary.test.ts` (Property 20 dan contoh: tanpa produk, produk tanpa project, satu project per status, urutan di dalam grup). Tes lama dibiarkan.
- Judul menu: tes kamus `dash.scenarioTitle` id "Project Scenario" dan en "Scenario Projects", tombol `dash.newScenario` dan `dash.generate` tidak berubah, jumlah kunci sama (perluas `i18n/__tests__/dashboard.labels.test.ts`).
- Sesi habis: `utils/__tests__/sessionTimeout.test.ts` (Property 15 sampai 18, Property 22 dan 23, dan contoh batas 599.999 dan 600.000 ms, termasuk 600.000 ms setelah penundaan berakhir) serta `utils/__tests__/operationBusy.test.ts` (Property 19, termasuk `upload` selesai saat `run` aktif). Tes kamus `auth.session.expired` berbeda dari `auth.logout.success`.
- Tidak ada tes komponen React (hanya `.ts`). `SessionGuard`, tombol Simpan ke Draft, tampilan tiga bagian, dan Cold_Start diverifikasi manual (task 18). Tes `preservation.test.ts` harus tetap lulus tanpa perubahan hash.
- Judul SC dan duplikat: `utils/__tests__/scTitle.test.ts` (Property 24 sampai 26 dengan fast-check, contoh judul tanpa tanggal, duplikat berbeda huruf besar, TC cocok lewat nomor atau judul, TC tidak ditemukan).
- Pencarian Confluence: `services/__tests__/confluenceSearch.test.ts` dengan fetch palsu (judul ada, tidak ada, kesalahan jaringan, kesalahan 401 dan 404, halaman SC tanpa TC).
- Judul detail project: `utils/__tests__/projectHeader.test.ts` (Property 27, contoh "Manual Mode - Draft - 5 Test Case" dan padanan en). Tampilan dua baris, pembungkusan judul TC, tombol Kirim, dan field link diverifikasi manual (task 23).
- Qita dan BRImo: tes `productApps` dan `openApp` untuk urutan paket kandidat, tautan Play Store Qita, dan paket BRImo dev sama dengan produksi.
- Tes koneksi: `services/__tests__/patValidator.test.ts` dengan fetch palsu memverifikasi bahwa panggilan memakai `CONFLUENCE_CONNECTION_TEST_URL` apa pun link folder project (Property 29), serta contoh sukses (`connectedAs`), token tidak valid, jaringan, dan host.
- Auto-submit OTP: `utils/__tests__/otpAutoSubmit.test.ts` (Property 28 dengan fast-check dan contoh: kurang dari enam digit, enam digit, nilai sama dikirim lagi, nilai berubah). Efek di `OtpInput` dan tombol Verifikasi diverifikasi manual (task 26).
## Dampak pada Tes dan Kode yang Ada

- Tes yang mengecek label tab "History" harus diperbarui. Cari dengan pencarian teks `'History'` di `src/**/__tests__/`.
- Tes `backAction` ada yang perlu ditambah, tes lama tidak dilemahkan.
- `preservation.test.ts`: hanya nilai hash `screens/LoginScreen.tsx` yang diperbarui di task 4.6, disertai komentar alasan. Tiga hash lain tidak berubah. Cara hitung hash: SHA-256 byte berkas dengan CRLF dinormalkan ke LF, sama dengan fungsi `sha256` di tes itu.
- `sprintSummary` lama dan tesnya (`scenario.p18.test.ts`, `selectors.p4.test.ts`) tetap ada dan tidak diubah.
- `ScenarioResultsSection` dan `ScenarioProjectList` tetap ada di kode, tidak lagi dirender di Layar_Workspace.

- Requirement 9 sampai 13: `preservation.test.ts` dan `preservation.expogo.test.ts` tidak diubah. Hash `LoginScreen.tsx` tetap nilai setelah task 4.6.
- Tes lama yang mengacu ke 'Scenario Testing' (cari di `src/**/__tests__/`) diperbarui tanpa dilemahkan.
- `workspaceSummary`, `WorkspaceRow`, dan tesnya tidak berubah. `projectsForResume` dan `createProject` tidak berubah.
- `RootNavigator.tsx` berubah di dua task berurutan (15.5 lalu 16.1). Tidak ada tes untuk komponen ini (hanya `.ts`).
- Perilaku "tetap login setelah aplikasi dibuka ulang" hilang (A14). Tidak ada tes yang bergantung padanya karena `RootNavigator` tidak diuji.
- Requirement 14: pemetaan logo di `constants/productLogos.ts` dengan tes Jest. Tampilan `AppCard` dan `DashboardScreen` diverifikasi manual (task 20) karena tidak ada tes komponen React.
- Requirement 15 sampai 17: tidak ada perubahan `STATE_VERSION`, paket, dan berkas Phase 1. `services/confluence.ts` dan `services/confluencePublish.ts` yang ada dipakai ulang dan tesnya tidak dilemahkan. Pencarian Confluence baru diuji dengan fetch palsu. Perubahan `PRODUCT_APPS` dan `services/openApp.ts` memerlukan pembaruan tes yang mengacu ke paket produk, tanpa melemahkannya.
- Requirement 17: deteksi aplikasi terpasang tidak berlaku di Expo Go. Pemeriksaan di perangkat memerlukan APK atau dev build yang dibuild ulang (task 23).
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
| 8 (tambahan 8.8, 8.9) | Overview, Baseline Tambahan (d), Dampak pada Tes dan Kode yang Ada |
| 9 | Komponen 9, D19, Baseline (a) dan (b), Property 21 |
| 10 | Komponen 10, D20, Property 20 |
| 11 | Komponen 11, D21, Baseline (c) |
| 12 | Komponen 12, D22, D23, Baseline (d) dan (e), Property 15 sampai 19, Property 22 dan 23 |
| 13 | Komponen 13, D24, Baseline (d) |
| 14 | Komponen 14, D25 |
| 15 | Komponen 15, D26, Property 24 sampai 26 |
| 16 | Komponen 16, D27, Property 27 |
| 17 | Komponen 17, D28 |
| 18 | Komponen 18, D29, Property 29 |
| 19 | Komponen 19, D30, Property 28 |
