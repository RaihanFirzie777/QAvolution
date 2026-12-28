# Requirements Document

## Introduction

Phase 12 menambah dua fitur. Pertama, Preview SC Page di Detail Project: tester melihat isi SC_Page (sampul, tabel per test case, dan evidence per device) dari data lokal project, dengan pilihan Versi_Confluence bila project sudah punya SC_Page. Kedua, Export_PDF dari item baru di FAB Workspace: tester memilih project atau menempel link SC_Page, aplikasi mencoba mengunduh PDF bawaan Confluence, dan bila gagal membuat PDF_Lokal di HP dengan `expo-print`. Layar hasil menunjukkan sumber PDF dan alasan cadangan, lalu menawarkan tombol Simpan dan Buka. Coachmark mendapat langkah `pd.preview` dan `ws.fabExport`. Penomoran requirement dilanjutkan dari 31.

Tanpa backend atau server baru. Satu paket baru saja: `expo-print`, dipasang dengan `npx expo install expo-print`; build berikutnya wajib `build-apk.ps1 -Clean`. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`. Fokus Android.

## Glossary

- **SC_Page**: halaman Confluence "SC - <judul project>" yang memuat tabel test case dan evidence. Project yang sudah punya SC_Page menyimpan `project.scPage.pageId` dan `project.scPage.pageUrl`.
- **ScDocument**: model data murni isi SC_Page untuk Preview dan PDF: meta sampul, ringkasan hasil, dan daftar test case dengan capture per device.
- **Sampul**: bagian awal ScDocument berisi judul project, produk, status project, PN tester, tanggal export, dan ringkasan Pass, Fail, Blocked, Not yet.
- **Tabel_TC**: satu tabel per test case dengan kolom No. Test Case (dengan key Jira bila ada), Function, Scenario, Input Data, Steps, Expected Result, dan Result, sama seperti di SC_Page.
- **Capture_Device**: kelompok evidence satu test case untuk satu device, setara baris "Screen Capture (<device>)" di SC_Page.
- **Pola_Nama_Evidence**: pola nama berkas lampiran evidence `^(TC\d+_[A-Za-z0-9]+)_(\d+)(?:_[A-Za-z0-9]+)?\.[A-Za-z0-9]+$`, contoh bentuk `TCxx_<Device>_<n>[_<PN>].<ext>`.
- **Layar_Preview**: sub-layar penuh dari Detail Project yang menampilkan ScDocument.
- **Versi_Lokal**: ScDocument yang dibangun dari test case dan hasil tersimpan project di HP.
- **Versi_Confluence**: ScDocument yang dibangun dari body storage SC_Page dan lampiran evidence yang diunduh dari Confluence.
- **Menu_FAB**: daftar aksi kecil yang terbuka dari FAB di kanan bawah tab Workspace (Phase 11 Part 4).
- **EvidenceViewer**: penampil evidence layar penuh yang sudah ada di Detail Project.
- **Layar_Export**: sub-layar Workspace yang dibuka dari item FAB "Export PDF".
- **Mode_Project**: mode Layar_Export dengan sumber project lokal.
- **Mode_Link**: mode Layar_Export dengan sumber link SC_Page yang ditempel user.
- **Endpoint_PDF_Confluence**: `GET {base}/spaces/flyingpdf/pdfpageexport.action?pageId=<id>` dengan header `Authorization: Bearer <PAT>` dan `X-Atlassian-Token: no-check`.
- **PDF_Confluence**: berkas PDF hasil unduhan Endpoint_PDF_Confluence yang lolos pemeriksaan isi PDF.
- **PDF_Lokal**: berkas PDF yang dibuat di HP dari ScDocument dengan `expo-print`.
- **Alasan_Cadangan**: alasan PDF_Lokal dipakai sebagai pengganti PDF_Confluence: `no_sc_page`, `no_pat`, `network`, `http`, `not_pdf`, `timeout`, atau `host_not_allowed`.
- **Host_Diizinkan**: host yang lolos `isAllowedHost` dengan `CONFLUENCE_ALLOWED_HOST_SUFFIXES` (`['.bri.co.id']`).
- **PAT**: Personal Access Token Confluence milik user yang tersimpan lewat `confluenceCredentials`.
- **Cache_Preview**: folder `cache/sc-preview/<pageId>/` untuk gambar evidence Versi_Confluence.
- **Cache_Export**: folder `cache/sc-export/` untuk berkas PDF dan gambar sementara Export_PDF.
- **Export_PDF**: alur pembuatan berkas PDF dari project atau link SC_Page.

## Requirements

### Requirement 31: Model ScDocument dari data lokal

**User Story:** Sebagai tester, saya ingin isi Preview dan PDF disusun sama seperti SC_Page, supaya dokumen yang saya bagikan konsisten dengan Confluence.

#### Acceptance Criteria

31.1. THE ScDocument SHALL memuat Sampul dengan judul project, nama produk, status project (Draft, Approved, atau Completed), PN tester, tanggal export, dan jumlah Pass, Fail, Blocked, dan Not yet.
31.2. WHEN ScDocument dibangun dari project, THE ScDocument SHALL memuat satu Tabel_TC untuk setiap hasil test case project, berurutan sesuai urutan test case.
31.3. THE ringkasan Sampul SHALL menghitung test case tanpa hasil sebagai Not yet, dan jumlah Pass, Fail, Blocked, dan Not yet SHALL sama dengan jumlah Tabel_TC.
31.4. WHEN project punya key Jira Test untuk sebuah test case, THE Tabel_TC test case itu SHALL menampilkan key Jira di kolom No. Test Case.
31.5. THE daftar Capture_Device setiap Tabel_TC SHALL memakai device yang sama dengan `deviceRowLabels` untuk run yang sama.
31.6. THE nama berkas setiap evidence di Capture_Device SHALL sama dengan nama berkas yang dihasilkan `attachmentPlan` untuk run, PN tester, dan nama berkas terkirim yang sama.
31.7. WHEN evidence berupa video, THE ScDocument SHALL menyimpan nama berkas video saja tanpa isi gambar.
31.8. IF hasil merujuk ke test case yang tidak ada di project, THEN THE Tabel_TC SHALL menampilkan teks `(test case tidak ditemukan)` seperti `MISSING_TEST_CASE`.
31.9. THE pembangun ScDocument SHALL berupa fungsi murni yang tidak mengubah masukannya.

### Requirement 32: Preview SC Page dari data lokal

**User Story:** Sebagai tester, saya ingin melihat pratinjau SC Page dari Detail Project, supaya saya bisa memeriksa isi sebelum mengirim atau mengekspor.

#### Acceptance Criteria

32.1. WHILE project punya minimal satu test case, THE Detail Project SHALL menampilkan tombol "Preview SC Page" di atas tombol Share Project.
32.2. WHILE project tidak punya test case, THE Detail Project SHALL menyembunyikan tombol "Preview SC Page".
32.3. WHEN tombol "Preview SC Page" diketuk, THE Layar_Preview SHALL terbuka sebagai sub-layar penuh dengan Versi_Lokal sebagai tampilan awal.
32.4. THE Layar_Preview SHALL menampilkan Sampul, lalu satu Tabel_TC per test case, lalu Capture_Device per test case.
32.5. WHEN baris Capture_Device diketuk, THE Layar_Preview SHALL membuka atau menutup daftar evidence device itu.
32.6. WHEN gambar evidence diketuk, THE Layar_Preview SHALL membuka gambar itu di EvidenceViewer.
32.7. THE Layar_Preview SHALL menampilkan evidence video sebagai nama berkas.
32.8. WHEN tombol back sistem ditekan saat EvidenceViewer terbuka, THE Layar_Preview SHALL menutup EvidenceViewer dan tetap terbuka.
32.9. WHEN tombol back sistem atau tombol kembali ditekan saat EvidenceViewer tertutup, THE Layar_Preview SHALL tertutup dan Detail Project SHALL tampil kembali.
32.10. THE teks Layar_Preview SHALL memakai kunci i18n berawalan `scp.` dengan kunci id dan en yang identik, dan tampilan SHALL mengikuti tema.

### Requirement 33: Versi Confluence di Preview

**User Story:** Sebagai tester, saya ingin melihat isi SC Page sebagaimana tersimpan di Confluence, supaya saya tahu apa yang dilihat reviewer.

#### Acceptance Criteria

33.1. WHERE project punya SC_Page, THE Layar_Preview SHALL menampilkan pilihan "Lokal" dan "Versi Confluence".
33.2. WHERE project tidak punya SC_Page, THE Layar_Preview SHALL menampilkan Versi_Lokal saja tanpa pilihan versi.
33.3. WHEN "Versi Confluence" dipilih, THE Layar_Preview SHALL membaca body storage SC_Page, mengurai test case dan lampiran evidence per test case per device, lalu menampilkan Versi_Confluence.
33.4. WHILE body SC_Page sedang dibaca, THE Layar_Preview SHALL menampilkan indikator memuat.
33.5. WHEN baris Capture_Device Versi_Confluence dibuka, THE Layar_Preview SHALL mengunduh gambar evidence device itu ke Cache_Preview dan menampilkan gambar yang berhasil diunduh.
33.6. THE pengunduh lampiran SHALL meminta `{base}/download/attachments/{pageId}/{filename}` dengan header `Authorization: Bearer <PAT>` dan nama berkas yang di-encode.
33.7. IF nama berkas lampiran tidak cocok Pola_Nama_Evidence, THEN THE pengunduh lampiran SHALL menolak nama itu tanpa request.
33.8. IF host Confluence bukan Host_Diizinkan, THEN THE pengunduh lampiran SHALL menolak unduhan tanpa request.
33.9. IF respons unduhan lampiran berstatus selain 200, THEN THE pengunduh lampiran SHALL menghapus berkas hasil unduhan dan Layar_Preview SHALL menampilkan nama berkas dengan tanda gagal diunduh.
33.10. IF PAT belum tersimpan, THEN THE Layar_Preview SHALL menampilkan pesan yang mengarahkan ke Profile tanpa request ke Confluence.
33.11. IF body SC_Page gagal dibaca atau tidak memuat test case, THEN THE Layar_Preview SHALL menampilkan pesan galat dengan tombol "Coba lagi" dan tombol untuk kembali ke Versi_Lokal.
33.12. FOR ALL ScDocument hasil `buildConfluenceStorageBody`, mengurai body itu SHALL menghasilkan test case, Capture_Device, dan nama berkas evidence yang sama dengan masukannya (round-trip).
33.13. WHEN Layar_Preview ditutup, THE Layar_Preview SHALL menghapus Cache_Preview untuk pageId itu.

### Requirement 34: Item FAB Export PDF dan Layar_Export

**User Story:** Sebagai tester, saya ingin membuka Export PDF dari FAB Workspace, supaya semua aksi dokumen ada di satu tempat.

#### Acceptance Criteria

34.1. WHEN FAB Workspace diketuk, THE Menu_FAB SHALL menampilkan tiga item berurutan: "Doc Trasher", "SQA Generate", dan "Export PDF".
34.2. WHEN item "Export PDF" diketuk, THE Workspace SHALL menutup Menu_FAB dan membuka Layar_Export sebagai sub-layar.
34.3. WHILE Layar_Export terbuka, THE Workspace SHALL menyembunyikan FAB.
34.4. WHEN tombol back sistem ditekan saat Layar_Export terbuka tanpa dialog, THE Layar_Export SHALL tertutup dan Workspace SHALL tampil kembali.
34.5. THE Layar_Export SHALL menyediakan pilihan Mode_Project dan Mode_Link dengan Mode_Project sebagai bawaan.
34.6. WHILE Mode_Project aktif, THE Layar_Export SHALL menampilkan semua project dengan minimal satu test case, dengan tanda untuk project yang punya SC_Page.
34.7. WHILE Mode_Link aktif, THE Layar_Export SHALL menampilkan kolom link SC_Page dengan tombol Tempel.
34.8. IF link di Mode_Link tidak dikenali `parseConfluenceFolderUrl` atau host bukan Host_Diizinkan, THEN THE Layar_Export SHALL menampilkan pesan link tidak valid tanpa request.
34.9. THE teks Layar_Export SHALL memakai kunci i18n berawalan `scx.` dengan kunci id dan en yang identik, dan teks item FAB SHALL memakai kunci `ws.fab.*` dengan kunci id dan en yang identik.

### Requirement 35: PDF Confluence dengan cadangan lokal untuk Mode_Project

**User Story:** Sebagai tester, saya ingin memakai PDF bawaan Confluence bila tersedia, dan tetap mendapat PDF bila Confluence menolak.

#### Acceptance Criteria

35.1. WHEN project dengan SC_Page dipilih di Mode_Project dan PAT tersimpan, THE Export_PDF SHALL meminta Endpoint_PDF_Confluence ke Cache_Export.
35.2. WHEN Endpoint_PDF_Confluence membalas status 200 dan lima byte pertama berkas sama dengan `%PDF-`, THE Export_PDF SHALL memakai berkas itu sebagai PDF_Confluence.
35.3. IF Endpoint_PDF_Confluence membalas status 200 tetapi berkas tidak diawali `%PDF-`, THEN THE Export_PDF SHALL menghapus berkas itu dan membuat PDF_Lokal dengan Alasan_Cadangan `not_pdf`.
35.4. IF Endpoint_PDF_Confluence membalas status selain 200, THEN THE Export_PDF SHALL menghapus berkas itu dan membuat PDF_Lokal dengan Alasan_Cadangan `http` beserta kode status.
35.5. IF unduhan Endpoint_PDF_Confluence tidak selesai dalam 60 detik, THEN THE Export_PDF SHALL membatalkan unduhan, menghapus berkas sebagian, dan membuat PDF_Lokal dengan Alasan_Cadangan `timeout`.
35.6. IF unduhan Endpoint_PDF_Confluence gagal karena jaringan, THEN THE Export_PDF SHALL membuat PDF_Lokal dengan Alasan_Cadangan `network`.
35.7. IF host SC_Page bukan Host_Diizinkan, THEN THE Export_PDF SHALL membuat PDF_Lokal dengan Alasan_Cadangan `host_not_allowed` tanpa request ke host itu.
35.8. IF PAT belum tersimpan, THEN THE Export_PDF SHALL membuat PDF_Lokal dengan Alasan_Cadangan `no_pat` tanpa request ke Confluence.
35.9. WHEN project tanpa SC_Page dipilih di Mode_Project, THE Export_PDF SHALL langsung membuat PDF_Lokal dengan Alasan_Cadangan `no_sc_page`.
35.10. THE pesan galat dan log Export_PDF SHALL tidak memuat PAT.

### Requirement 36: PDF lokal dengan expo-print

**User Story:** Sebagai tester, saya ingin PDF yang dibuat di HP memuat isi yang sama dengan Preview, supaya dokumen tetap lengkap tanpa Confluence.

#### Acceptance Criteria

36.1. THE PDF_Lokal SHALL dibangun dari ScDocument dengan urutan Sampul, Tabel_TC per test case, lalu Capture_Device per test case.
36.2. THE PDF_Lokal SHALL memakai ukuran halaman A4 (595 x 842 point).
36.3. THE pembangun HTML PDF SHALL meng-escape karakter `&`, `<`, `>`, `"`, dan `'` pada setiap teks dari project, test case, hasil, nama berkas, dan halaman Confluence.
36.4. THE pembangun HTML PDF SHALL menyematkan setiap gambar evidence yang terbaca sebagai data URI base64.
36.5. IF gambar evidence tidak dapat dibaca, THEN THE PDF_Lokal SHALL menampilkan nama berkas gambar itu dengan tanda gagal dimuat.
36.6. THE PDF_Lokal SHALL menampilkan evidence video sebagai nama berkas.
36.7. THE blok Tabel_TC di PDF_Lokal SHALL memakai `page-break-inside: avoid`.
36.8. THE nama berkas PDF SHALL berasal dari `pageTitle(judul)` dengan karakter di luar `A-Za-z0-9 ._-` diganti garis bawah dan berakhiran `.pdf`. Judul yang kosong atau hanya spasi menghasilkan `SC.pdf`.
36.9. FOR ALL ScDocument, setiap judul, isi kolom Tabel_TC, dan nama berkas evidence SHALL muncul dalam HTML PDF dalam bentuk ter-escape.
36.10. THE paket `expo-print` SHALL diimpor hanya oleh `services/pdfAdapters.ts`.

### Requirement 37: Export dari link SC Page

**User Story:** Sebagai tester, saya ingin mengekspor SC Page milik orang lain cukup dengan link-nya, supaya saya tidak perlu mengimpor project dulu.

#### Acceptance Criteria

37.1. WHEN link SC_Page yang valid dikirim di Mode_Link, THE Export_PDF SHALL menyelesaikan link (termasuk short link `/x/<token>`, `/display/KEY/Title`, `/spaces/KEY/pages/ID`, dan `viewpage.action?pageId=`) menjadi pageId dengan `readScPageByLink`.
37.2. WHEN pageId sudah diketahui, THE Export_PDF SHALL mencoba Endpoint_PDF_Confluence lebih dulu dengan aturan Requirement 35.2 sampai 35.7.
37.3. IF PDF_Confluence tidak didapat, THEN THE Export_PDF SHALL membaca halaman dan body storage SC_Page, mengurai test case dan evidence, mengunduh gambar evidence ke Cache_Export, lalu membuat PDF_Lokal.
37.4. IF body SC_Page tidak memuat test case, THEN THE Export_PDF SHALL menghentikan alur dengan pesan "bukan SC Page" tanpa membuat PDF.
37.5. IF PAT belum tersimpan, THEN THE Layar_Export SHALL menampilkan pesan yang mengarahkan ke Profile tanpa request ke Confluence.
37.6. IF link tidak dapat diselesaikan atau halaman tidak terbaca, THEN THE Layar_Export SHALL menampilkan pesan galat dengan tombol "Coba lagi".
37.7. IF sebagian gambar evidence gagal diunduh, THEN THE PDF_Lokal SHALL tetap dibuat dan menampilkan nama berkas gambar yang gagal dengan tanda gagal dimuat.
37.8. THE Sampul PDF_Lokal dari Mode_Link SHALL memakai judul SC_Page tanpa awalan "SC - " dan menampilkan tanda strip untuk produk, status, dan PN tester yang tidak tersedia di halaman.

### Requirement 38: Hasil Export, Simpan, dan Buka

**User Story:** Sebagai tester, saya ingin tahu sumber PDF dan bisa menyimpan atau membukanya, supaya saya bisa langsung membagikan dokumen.

#### Acceptance Criteria

38.1. WHILE Export_PDF berjalan, THE Layar_Export SHALL menampilkan langkah yang sedang dikerjakan (menyelesaikan link, mengunduh dari Confluence, atau membuat PDF di HP) dan menonaktifkan tombol Export.
38.2. WHEN PDF selesai dibuat, THE Layar_Export SHALL menampilkan nama berkas, sumber ("Confluence" atau "Dibuat di HP"), dan Alasan_Cadangan dalam teks yang dapat dibaca bila sumbernya PDF_Lokal.
38.3. WHERE platform adalah Android, THE Layar_Export SHALL menampilkan tombol "Simpan" yang membuka pemilih folder Storage Access Framework lalu menulis PDF ke folder pilihan.
38.4. WHERE platform adalah iOS, THE Layar_Export SHALL menyembunyikan tombol "Simpan".
38.5. WHEN tombol "Buka" diketuk, THE Layar_Export SHALL membuka PDF dengan intent VIEW bertipe `application/pdf` dan izin baca URI.
38.6. IF user membatalkan pemilih folder, THEN THE Layar_Export SHALL tetap menampilkan hasil tanpa pesan galat.
38.7. IF penyimpanan atau pembukaan PDF gagal, THEN THE Layar_Export SHALL menampilkan snackbar galat dan tetap menampilkan hasil.
38.8. WHEN PDF berhasil disimpan, THE Layar_Export SHALL menampilkan snackbar sukses dan memberi umpan balik haptic.
38.9. THE Layar_Export dan Layar_Preview SHALL memakai ConfirmDialog, snackbar, atau Notice untuk pesan, tanpa `Alert.alert` baru.

### Requirement 39: Coachmark Preview dan Export

**User Story:** Sebagai pengguna, saya ingin tur menjelaskan tombol Preview dan item Export PDF.

#### Acceptance Criteria

39.1. THE tur layar `projectDetail` SHALL memuat empat langkah berurutan: `pd.preview`, `pd.share`, `pd.collab`, dan `pd.delete`.
39.2. WHEN pengguna yang sudah pernah melihat tur `projectDetail` versi sebelumnya membuka Detail Project, THE tur `projectDetail` SHALL berjalan sekali lagi dengan penanda versi baru.
39.3. THE tur mini Menu_FAB SHALL memuat empat langkah berurutan: `ws.fab`, `ws.fabTrasher`, `ws.fabSqa`, dan `ws.fabExport`, dengan aksi `closeMenu` sesudah langkah terakhir.
39.4. THE teks langkah baru SHALL dua bahasa dengan kunci id dan en yang identik.
39.5. WHILE dialog, overlay, atau banner persetujuan terbuka, THE tur Preview dan Export SHALL tidak dimulai.

### Requirement 40: Cache, keamanan, dan dokumentasi

**User Story:** Sebagai pemilik aplikasi, saya ingin berkas sementara Preview dan Export dibersihkan dan batasan proyek tetap terjaga.

#### Acceptance Criteria

40.1. WHEN Layar_Export ditutup atau Export_PDF baru dimulai, THE Layar_Export SHALL menghapus isi Cache_Export.
40.2. THE fungsi pembersih Cache_Preview dan Cache_Export SHALL hanya menghapus jalur di dalam `cacheDirectory` aplikasi.
40.3. THE Export_PDF dan Layar_Preview SHALL mengirim PAT hanya ke Host_Diizinkan.
40.4. THE aplikasi SHALL mempertahankan `STATE_VERSION` 2 dan berkas terkunci (`constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`) tanpa perubahan.
40.5. THE `package.json` SHALL menambah satu dependensi baru saja, yaitu `expo-print`.
40.6. THE README root dan `QAvolution/README.md` SHALL menjelaskan Phase 12, paket `expo-print`, dan kewajiban `build-apk.ps1 -Clean`, tanpa data dummy dan tanpa kredensial.

## Asumsi dan Pertanyaan Terbuka

- **A22.** Endpoint_PDF_Confluence belum diuji user. Di browser URL ini membawa `atl_token` (XSRF sesi browser), jadi server mungkin menolak PAT atau user tanpa izin export. Alur dibangun dengan anggapan endpoint ada, dengan cadangan otomatis ke PDF_Lokal.
- **A23.** Pemeriksaan isi PDF memakai lima byte pertama `%PDF-` (awalan base64 `JVBERi0`). Awalan `JVBERg` dari catatan rencana hanya cocok untuk teks persis `%PDF` tanpa byte sesudahnya, sehingga tidak dipakai.
- **A24.** PN tester di Sampul Mode_Project memakai PN pada data run project; bila kosong, PN user yang sedang masuk.
- **A25.** Timeout unduhan Endpoint_PDF_Confluence 60 detik, karena Confluence membuat PDF di server sebelum mengirimnya.
- **A26.** PDF yang dibuka di aplikasi lain atau disimpan lewat Storage Access Framework berada di luar perlindungan `FLAG_SECURE` aplikasi.
