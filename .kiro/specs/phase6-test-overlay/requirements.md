# Requirements Document

## Introduction

Phase 6 QAvolution menambahkan kontrol melayang (floating overlay) dan perekaman layar agar tester dapat menandai progres test case dan mengumpulkan evidence saat menguji BRImo di perangkat yang sama.

Batasan fase ini:

- Hanya Android. iOS tidak dapat menggambar kontrol di atas aplikasi lain dan tidak dapat merekam layar aplikasi lain.
- Fitur membutuhkan kode native Android (jendela overlay, foreground service, tangkapan layar MediaProjection, MediaRecorder/ImageReader). Fitur ini TIDAK berjalan di Expo Go; hanya berjalan di APK atau development build. Build APK adalah target pengujian.
- Kontrol melayang dipakai pada ponsel yang sama saat menguji BRImo, dengan persetujuan eksplisit dari pengguna.
- Pelacakan bersifat manual: tester mengetuk kontrol untuk menandai langkah selesai. Aplikasi tidak dapat membaca UI BRImo dan tidak dapat menentukan apakah suatu langkah lulus.

Fase ini bertumpu pada Phase 4 (open app, guided run dan evidence, riwayat) dan memakai `openProductApp` (meluncurkan BRImo lewat package di Android), `EvidenceItem`, `RunTestCaseResult`, `ProjectRun`, `DEVICE_LABELS` dan `evidenceStorage`.

## Requirements

### Requirement 1: Kontrol melayang (overlay)

**User Story:** Sebagai tester, saya ingin kontrol kecil melayang di atas BRImo setelah saya memulai run, agar saya dapat menandai progres tanpa berpindah aplikasi.

#### Acceptance Criteria

1. WHEN tester memulai test run dari GuidedRunScreen dan aplikasi membuka BRImo di Android, THE system SHALL menampilkan kontrol melayang kecil di atas aplikasi lain.
2. IF izin overlay Android belum diberikan, THEN THE system SHALL meminta izin tersebut dengan penjelasan dalam bahasa Indonesia ("QAvolution memerlukan izin tampil di atas aplikasi lain untuk menampilkan kontrol pengujian.") sebelum menampilkan kontrol.
3. WHEN tester menyeret kontrol, THE system SHALL memungkinkannya berpindah ke tepi layar mana pun dan SHALL menjaga kontrol tetap berada di dalam layar.
4. WHEN test run selesai atau dibatalkan, THE system SHALL menyembunyikan kontrol melayang.

### Requirement 2: Izin overlay ditolak

**User Story:** Sebagai tester, saya ingin run tetap dapat berjalan walau saya menolak izin overlay, agar pengujian tidak terhenti.

#### Acceptance Criteria

1. IF izin overlay ditolak, THEN THE system SHALL melanjutkan run tanpa kontrol melayang dan SHALL menampilkan pesan "Izin overlay ditolak. Run dilanjutkan tanpa kontrol melayang."
2. THE system SHALL menjalankan run dan pencatatan hasil tanpa bergantung pada overlay.

### Requirement 3: Tampilan progres

**User Story:** Sebagai tester, saya ingin melihat progres test case pada kontrol, agar saya tahu posisi saya tanpa membuka QAvolution.

#### Acceptance Criteria

1. THE system SHALL menampilkan progres "x/N" pada kontrol, dengan x = jumlah test case yang sudah selesai dan N = total test case proyek (contoh "1/25").
2. WHEN kontrol diperluas, THE system SHALL menampilkan nama test case saat ini.
3. WHEN x berubah, THE system SHALL memperbarui tampilan progres pada kontrol.

### Requirement 4: Pelacakan langkah

**User Story:** Sebagai tester, saya ingin menandai test case selesai dan pindah ke berikutnya dari kontrol, agar pelacakan tidak mengganggu pengujian.

#### Acceptance Criteria

1. WHEN tester mengetuk "Selesai TC" pada kontrol, THE system SHALL menandai test case saat ini selesai dan berpindah ke test case berikutnya.
2. WHEN tester mengetuk "Kembali" pada kontrol, THE system SHALL berpindah ke test case sebelumnya.
3. THE system SHALL menyimpan progres pada draft run sehingga progres bertahan ketika tester meninggalkan lalu kembali ke aplikasi selama run.
4. THE system SHALL NOT menentukan lulus atau gagal secara otomatis; hasil lulus/gagal tetap diisi tester.

### Requirement 5: Mulai dan hentikan perekaman layar

**User Story:** Sebagai tester, saya ingin memulai dan menghentikan perekaman layar dari kontrol, agar proses pengujian terdokumentasi sebagai video.

#### Acceptance Criteria

1. THE system SHALL menyediakan aksi "Rekam" dan "Stop" pada kontrol.
2. WHEN tester memulai perekaman, THE system SHALL meminta persetujuan MediaProjection Android (dialog sistem) setiap kali diperlukan.
3. WHILE perekaman berjalan, THE system SHALL menghormati indikator perekaman milik sistem dan SHALL menampilkan status "Merekam" pada kontrol.
4. WHEN tester menghentikan perekaman, THE system SHALL menyelesaikan file video dan menyimpannya di direktori dokumen aplikasi melalui `evidenceStorage`.

### Requirement 6: Screenshot per langkah

**User Story:** Sebagai tester, saya ingin screenshot diambil setiap kali saya menyelesaikan test case, agar evidence per langkah terkumpul.

#### Acceptance Criteria

1. WHEN tester menandai test case selesai atau mengetuk "Screenshot", THE system SHALL mengambil satu gambar diam layar saat ini melalui sesi tangkapan layar yang sama.
2. THE system SHALL menyimpan gambar sebagai `EvidenceItem` bertipe `image` yang terhubung ke test case tersebut, dengan `device` berupa salah satu label `DEVICE_LABELS` atau perangkat run saat ini.
3. THE system SHALL NOT mengambil tangkapan apa pun tanpa tindakan pengguna.

### Requirement 7: Siklus hidup perekaman

**User Story:** Sebagai tester, saya ingin perekaman tetap aman saat aplikasi berpindah ke latar belakang, agar video tidak hilang.

#### Acceptance Criteria

1. WHILE aplikasi berada di latar belakang dan perekaman berjalan, THE system SHALL menjalankan perekaman hanya di dalam foreground service dengan notifikasi yang terlihat.
2. IF service dihentikan sistem saat perekaman, THEN THE system SHALL mempertahankan file parsial, menandainya sebagai parsial, dan menampilkan pesan "Perekaman terhenti. Video tersimpan sebagian."

### Requirement 8: Batas penyimpanan

**User Story:** Sebagai tester, saya ingin ada batas durasi dan peringatan ruang, agar perangkat tidak kehabisan penyimpanan.

#### Acceptance Criteria

1. THE system SHALL menyediakan batas durasi rekaman maksimum per file dengan nilai bawaan 5 menit dan nilai tersebut berada di konfigurasi.
2. WHEN durasi rekaman mencapai batas, THE system SHALL menghentikan perekaman secara otomatis dan menyimpan file.
3. IF ruang penyimpanan kosong rendah, THEN THE system SHALL menampilkan peringatan "Ruang penyimpanan hampir penuh."

### Requirement 9: Riwayat

**User Story:** Sebagai tester, saya ingin melihat rekaman dan screenshot per test case di riwayat, agar hasil run dapat ditinjau kembali.

#### Acceptance Criteria

1. WHEN run diselesaikan, THE system SHALL menyimpan rekaman dan screenshot per langkah sebagai evidence pada test case terkait.
2. WHEN tester membuka detail "Hasil Scenario" di Riwayat, THE system SHALL menampilkan evidence per test case, dipisah per langkah (satu screenshot per langkah test case), dengan video sebagai item tersendiri.
3. THE system SHALL mempertahankan perilaku Phase 4 untuk evidence yang sudah ada (perluasan, bukan perubahan).

### Requirement 10: Konten sensitif

**User Story:** Sebagai tester, saya ingin diingatkan tentang data sensitif, agar rekaman layar perbankan tidak membocorkan informasi.

#### Acceptance Criteria

1. WHEN tester akan memulai perekaman pertama dalam satu run, THE system SHALL menampilkan peringatan satu kali "Pastikan tidak ada data sensitif yang terekam".
2. THE system SHALL NOT mengirim rekaman ke Confluence secara otomatis.
3. WHEN run dipublikasikan ke Confluence, THE system SHALL hanya melampirkan evidence yang sudah dilampirkan tester sendiri, sesuai perilaku publish Phase 4.

### Requirement 11: Izin dan penanganan kegagalan

**User Story:** Sebagai tester, saya ingin kegagalan perekaman tidak merusak run, agar saya dapat terus menguji.

#### Acceptance Criteria

1. IF persetujuan perekaman ditolak, THEN THE system SHALL menampilkan pesan "Izin perekaman layar ditolak." dan SHALL menjaga run tetap dapat digunakan.
2. IF MediaProjection gagal, THEN THE system SHALL menampilkan pesan "Perekaman layar gagal dimulai." tanpa crash.
3. IF pengambilan screenshot gagal, THEN THE system SHALL menampilkan pesan "Screenshot gagal diambil." dan SHALL tetap menandai test case selesai.

### Requirement 12: Preservasi

**User Story:** Sebagai pengelola, saya ingin fitur lama tetap berfungsi, agar Phase 6 tidak menimbulkan regresi.

#### Acceptance Criteria

1. THE system SHALL mempertahankan fungsi login Phase 1, open-app Phase 2 (BRImo lewat package), workspace Phase 3, scenario dan publish Confluence Phase 4, serta PAT lock Phase 5.
2. WHEN aplikasi berjalan di Expo Go, THE system SHALL melewati overlay dan perekaman dengan pesan "Fitur overlay dan perekaman hanya tersedia di APK." dan jalur run Expo Go SHALL tidak berubah.
3. THE system SHALL menjaga empat file Phase 1 yang di-hash tetap identik byte demi byte.

## Open Questions

1. Apakah sudah ada persetujuan tertulis dari tim keamanan untuk merekam layar BRImo dan memakai overlay saat pengujian? (Wajib sebelum digunakan.)
2. Apakah area sensitif perlu disamarkan (blur) atau cukup diberi peringatan? Penyamaran membutuhkan pemrosesan gambar dan tidak masuk versi pertama.
3. Berapa durasi rekaman dan ukuran file maksimum per test case? Usulan bawaan: 5 menit.
4. Apakah rekaman hanya disimpan di perangkat atau juga dilampirkan ke Confluence? (Bawaan: tidak dilampirkan.)
5. Model perangkat apa yang dipakai untuk pengujian? (Xiaomi/HyperOS memiliki pembatasan tambahan untuk overlay dan tangkapan layar.)
6. Apakah rekaman run yang sudah selesai harus dapat dihapus oleh tester (privasi)?
