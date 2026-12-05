# Requirements Document

## Introduction

Fase 5 QAvolution menambahkan pengelolaan Personal Access Token (PAT) Confluence pada halaman Profil. Pengguna diminta memasukkan PAT jika belum ada. Setelah disimpan, PAT dikunci dengan password BRIAM: mengganti atau menghapus PAT hanya bisa setelah pengguna memasukkan password login. PAT dipakai untuk mengakses Confluence saat membuat dokumen SC (Test Scenario & Screen Capture) dari hasil automation testing (Fase 4, Requirement 8 dan 9).

Kondisi aplikasi saat ini yang menjadi dasar spec ini:

- `src/utils/confluenceCredentials.ts` menyimpan PAT di SecureStore dengan key `qavolution.confluence.token.<personalNumber>`, hanya menerima Personal Number berkarakter `A-Z a-z 0-9 . - _`, tidak mencatat log, dan tidak memuat token dalam pesan. Fase 4 R8 menyimpan PAT sebagai cadangan opsional yang hanya dipakai bila SSO BRIAM ditolak Confluence, dan logout tidak menghapusnya.
- `ConfluenceSettingsCard` (dipasang di `ProfileScreen`) saat ini boleh menyimpan, mengganti, dan menghapus PAT tanpa password, dan nilainya tidak pernah dimuat ke input.
- `src/services/briam.ts` melakukan login dua langkah: Personal Number + password, lalu OTP. Password salah menghasilkan HTTP 401 yang dipetakan ke "Personal Number, Password, atau OTP salah." Password benar menghasilkan langkah OTP (`otp_required`).
- Aturan Fase 1 (requirement 3.4): aplikasi tidak pernah menyimpan password BRIAM.
- Pengujian menunjukkan cookie SSO BRIAM ditolak oleh Confluence BRI, sehingga PAT menjadi jalur utama untuk menulis ke Confluence.

Spec ini tidak mengubah `LoginScreen`, `briam.ts`, `tokenStorage.ts`, dan `theme.ts`.

## Requirements

### Requirement 1: Permintaan PAT di halaman Profil

**User Story:** Sebagai tester, saya ingin halaman Profil meminta saya memasukkan PAT jika belum ada, dengan petunjuk singkat cara membuatnya, agar saya bisa menyiapkan akses Confluence tanpa mencari panduan di tempat lain.

#### Acceptance Criteria

1. WHEN halaman Profil dibuka AND tidak ada PAT tersimpan untuk Personal Number sesi saat ini, THE system SHALL menampilkan kartu "Personal Access Token Confluence" dengan kolom input PAT dan tombol "Simpan & Kunci".
2. THE kartu SHALL menampilkan petunjuk singkat berbahasa Indonesia tentang tempat membuat PAT di Confluence (profil pengguna, "Personal Access Tokens", "Create token"), dan teks petunjuk SHALL tidak memuat token apa pun.
3. THE kolom input PAT SHALL bersifat tersembunyi (`secureTextEntry`), SHALL menonaktifkan autocorrect, auto-capitalize, dan saran/autofill (`autoComplete="off"`, `textContentType="none"`), dan SHALL NOT mencatat nilainya ke log.
4. IF pengguna menyimpan input kosong atau hanya spasi, THEN THE system SHALL menolak penyimpanan dan menampilkan "Token Confluence wajib diisi" tanpa menulis ke SecureStore.
5. WHEN PAT sudah tersimpan untuk Personal Number sesi saat ini, THE system SHALL tidak menampilkan kolom input PAT, melainkan status "PAT tersimpan dan terkunci" beserta tombol "Ganti PAT" dan "Hapus PAT".

### Requirement 2: Simpan dan kunci PAT

**User Story:** Sebagai tester, saya ingin PAT yang sudah saya simpan terkunci dan tidak pernah tampil lagi, agar orang lain yang memegang perangkat saya tidak bisa membacanya.

#### Acceptance Criteria

1. WHEN pengguna menyimpan PAT yang lolos validasi (Requirement 9), THE system SHALL menyimpan PAT melalui `src/utils/confluenceCredentials.ts` dan SHALL menganggap PAT tersimpan tersebut berstatus terkunci.
2. THE system SHALL NOT menampilkan PAT dalam teks biasa setelah disimpan. IF petunjuk ditampilkan, THEN THE system SHALL menampilkan paling banyak 4 karakter terakhir dengan karakter lainnya disamarkan (contoh "••••••••a1b2").
3. THE system SHALL NOT menulis nilai PAT ke log, pesan kesalahan, state aplikasi (store/AsyncStorage), parameter navigasi, atau penyimpanan lain selain SecureStore.
4. WHEN penyimpanan berhasil, THE system SHALL mengosongkan kolom input dan menampilkan "Token Confluence tersimpan dan terkunci".
5. IF penulisan ke SecureStore gagal, THEN THE system SHALL menampilkan "Token Confluence gagal disimpan" dan SHALL tidak menandai PAT sebagai terkunci.

### Requirement 3: Ganti PAT dengan password BRIAM

**User Story:** Sebagai tester, saya ingin mengganti PAT hanya dengan memasukkan password login saya, agar PAT tetap aman tetapi mudah diperbarui.

#### Acceptance Criteria

1. WHEN pengguna memilih "Ganti PAT" pada PAT terkunci, THE system SHALL meminta password BRIAM melalui kolom input tersembunyi sebelum kolom PAT baru ditampilkan.
2. WHEN password diverifikasi benar (Requirement 4), THE system SHALL menampilkan kolom input PAT baru, dan PAT baru SHALL melewati validasi Requirement 9 sebelum menggantikan PAT lama.
3. IF verifikasi password gagal, THEN THE system SHALL menampilkan pesan berbahasa Indonesia dari Requirement 4 dan SHALL mempertahankan PAT lama tanpa perubahan.
4. THE pesan kegagalan SHALL NOT mengungkap apakah Personal Number terdaftar atau apakah PAT tersimpan.
5. IF pengguna menutup atau membatalkan dialog sebelum verifikasi berhasil, THEN THE system SHALL mempertahankan PAT lama dan SHALL mengosongkan input password dari memori.
6. WHILE PAT baru belum berhasil disimpan, THE system SHALL mempertahankan PAT lama sehingga publish tetap bisa berjalan dengan PAT lama.

### Requirement 4: Aturan verifikasi password

**User Story:** Sebagai pemilik akun, saya ingin password saya hanya dipakai untuk memverifikasi lalu dibuang, agar tidak ada jejak password di perangkat.

#### Acceptance Criteria

1. THE system SHALL memverifikasi password dengan langkah pertama login BRIAM (Personal Number sesi saat ini + password yang dimasukkan) melalui `src/services/briam.ts` atau pembungkus yang memakai endpoint yang sama, tanpa mengubah perilaku `briam.ts`.
2. THE system SHALL mengirim password hanya ke endpoint BRIAM melalui HTTPS (atau ke mock bila `USE_MOCK_BRIAM` aktif), dan SHALL NOT mengirimnya ke Confluence atau layanan lain.
3. THE system SHALL NOT menyimpan password di SecureStore, AsyncStorage, state aplikasi, parameter navigasi, atau log, dan SHALL mengosongkan variabel/state input password segera setelah pemanggilan selesai, baik berhasil maupun gagal.
4. WHEN BRIAM menjawab langkah OTP (password benar), THE system SHALL memperlakukan verifikasi sebagai berhasil sesuai keputusan Open Question 1, dan SHALL membuang tantangan OTP tanpa menyimpan `authId` atau token apa pun.
5. WHEN BRIAM menjawab HTTP 401, THE system SHALL menampilkan "Password salah".
6. IF terjadi kegagalan jaringan, timeout, atau respons tidak dikenali, THEN THE system SHALL menampilkan "Verifikasi gagal, coba lagi" tanpa detail teknis dan tanpa menghitungnya sebagai password salah.
7. THE system SHALL membatasi percobaan: IF verifikasi gagal dengan "Password salah" sebanyak N kali berturut-turut (nilai N dan masa tunggu di Open Question 2), THEN THE system SHALL memblokir percobaan berikutnya selama masa tunggu dan menampilkan "Terlalu banyak percobaan, coba lagi nanti".
8. WHILE masa tunggu berlaku, THE system SHALL tidak mengirim permintaan ke BRIAM. THE hitungan gagal dan waktu berakhir masa tunggu SHALL disimpan per Personal Number tanpa memuat password, dan SHALL direset setelah verifikasi berhasil.
9. THE system SHALL tidak menampilkan atau membedakan alasan 401 selain "Password salah", dan SHALL NOT memakai pesan "Personal Number, Password, atau OTP salah." dari `briam.ts` pada layar ini.

### Requirement 5: Publish memakai PAT tanpa password

**User Story:** Sebagai tester, saya ingin publish dokumen SC berjalan langsung dengan PAT tersimpan, agar saya tidak perlu mengetik password setiap kali publish.

#### Acceptance Criteria

1. WHEN publish SC dimulai AND PAT tersimpan untuk Personal Number sesi saat ini, THE system SHALL memakai PAT itu dengan `Authorization: Bearer <token>` tanpa meminta password.
2. THE system SHALL tidak mengirim PAT dan cookie SSO dalam satu request yang sama (Fase 4 R8.8 tetap berlaku).
3. IF tidak ada PAT tersimpan, THEN THE system SHALL memblokir publish dan menampilkan "PAT Confluence belum ada. Tambahkan di halaman Profil." beserta tombol menuju Profil, tanpa mengirim request ke Confluence.
4. IF Confluence menolak PAT (HTTP 401 atau 403), THEN THE system SHALL menampilkan "PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil." dan SHALL NOT menghapus PAT secara otomatis.
5. THE system SHALL tetap membaca PAT hanya untuk key Personal Number sesi saat ini.

### Requirement 6: PAT sebagai autentikasi utama menggantikan SSO

**User Story:** Sebagai tester, saya ingin PAT menjadi cara utama menulis ke Confluence, karena cookie SSO BRIAM ditolak Confluence BRI.

#### Acceptance Criteria

1. THE system SHALL memakai PAT sebagai autentikasi utama untuk semua operasi tulis Confluence (membuat halaman, mengunggah lampiran) dan untuk "Tes koneksi".
2. THE urutan autentikasi SHALL berubah dari "SSO dulu, PAT cadangan" (Fase 4 R8.2 dan R8.8) menjadi "PAT dulu". Penanganan SSO untuk tulis mengikuti keputusan Open Question 4.
3. THE status pada `ConfluenceSettingsCard` SHALL mengikuti jalur PAT: "Belum ada PAT", "PAT tersimpan dan terkunci", atau "Terhubung sebagai <displayName>".
4. THE system SHALL tetap memakai `redirect: 'manual'`, header `X-Atlassian-Token: no-check` pada setiap tulis, dan pemeriksaan host yang diizinkan seperti pada Fase 4.

### Requirement 7: Persistensi status kunci

**User Story:** Sebagai tester, saya ingin status terkunci tetap ada setelah aplikasi ditutup atau saya logout, agar PAT tidak terbuka tanpa sengaja.

#### Acceptance Criteria

1. THE status terkunci SHALL bertahan setelah aplikasi dimulai ulang, karena setiap PAT yang tersimpan selalu dianggap terkunci.
2. THE system SHALL menyimpan PAT dan status per Personal Number, sehingga pengguna lain di perangkat yang sama tidak melihat atau memakai PAT pengguna lain.
3. WHEN pengguna logout, THE system SHALL mempertahankan PAT yang tersimpan (konsisten dengan Fase 4 R8.11) dan SHALL menghapus keadaan sementara seperti input password dan dialog verifikasi yang terbuka.
4. WHEN pengguna login kembali dengan Personal Number yang sama, THE system SHALL menampilkan PAT tetap terkunci tanpa meminta password.
5. WHEN PAT tersimpan dari Fase 4 (sebelum fitur kunci) ditemukan, THE system SHALL memperlakukannya sebagai terkunci sehingga mengganti atau menghapusnya memerlukan password.
6. IF Personal Number berisi karakter di luar `A-Z a-z 0-9 . - _`, THEN THE system SHALL menolak menyimpan atau memuat PAT dan SHALL tidak menulis key SecureStore apa pun (aturan `confluenceCredentials.ts` tetap).

### Requirement 8: Hapus PAT dengan password

**User Story:** Sebagai tester, saya ingin penghapusan PAT juga dilindungi password, agar PAT tidak bisa dihapus oleh orang lain.

#### Acceptance Criteria

1. WHEN pengguna memilih "Hapus PAT" pada PAT terkunci, THE system SHALL meminta password BRIAM dengan gerbang dan aturan yang sama seperti Requirement 3 dan 4.
2. WHEN password diverifikasi benar, THE system SHALL meminta konfirmasi "Hapus PAT Confluence?" lalu menghapus key PAT melalui `confluenceCredentials.clear` dan menampilkan "PAT dihapus".
3. IF verifikasi gagal atau pengguna membatalkan, THEN THE system SHALL mempertahankan PAT.
4. WHEN PAT sudah dihapus, THE system SHALL kembali menampilkan permintaan PAT dari Requirement 1.

### Requirement 9: Validasi PAT ke Confluence

**User Story:** Sebagai tester, saya ingin PAT diperiksa dulu sebelum dikunci, agar saya tidak mengunci token yang salah.

#### Acceptance Criteria

1. WHEN pengguna menyimpan PAT baru (pertama kali atau pengganti), THE system SHALL mengirim `GET {base}/rest/api/user/current` dengan `Authorization: Bearer <token>` sebelum menulis ke SecureStore. `{base}` diambil dari link folder Confluence terakhir (Fase 4 Requirement 13) atau, bila belum ada, dari host Confluence yang diizinkan di konfigurasi.
2. IF respons HTTP 200 dengan pengguna non-anonim, THEN THE system SHALL menyimpan dan mengunci PAT, lalu menampilkan "Terhubung sebagai <displayName>" ("Terhubung ke Confluence" bila tanpa nama).
3. IF respons HTTP 401, 403, pengguna anonim, redirect, atau HTML, THEN THE system SHALL menampilkan "PAT tidak valid atau ditolak Confluence", SHALL tidak menyimpan atau mengunci PAT, dan SHALL mempertahankan PAT lama bila ada.
4. IF terjadi kegagalan jaringan atau timeout, THEN THE system SHALL menampilkan "Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda." dan SHALL tidak menyimpan PAT.
5. THE system SHALL tidak menyertakan nilai PAT dalam pesan hasil validasi.

### Requirement 10: Pelestarian perilaku yang ada

**User Story:** Sebagai tester, saya ingin login dan alur skenario tetap berjalan seperti sebelumnya, agar fitur PAT tidak merusak fitur lain.

#### Acceptance Criteria

1. THE system SHALL NOT mengubah perilaku atau hash berkas Fase 1: `LoginScreen`, `src/services/briam.ts`, `src/utils/tokenStorage.ts`, dan `src/constants/theme.ts`.
2. THE alur skenario dan publish Fase 4 SHALL tetap berfungsi, dengan satu perubahan: sumber autentikasi Confluence mengikuti Requirement 5 dan 6.
3. THE `confluenceCredentials.ts` SHALL mempertahankan aturan yang ada (key per Personal Number, validasi karakter Personal Number, tanpa log, tanpa token dalam pesan).
4. THE tes yang ada SHALL tetap lulus, kecuali tes yang secara eksplisit menguji urutan "SSO dulu, PAT cadangan", yang diperbarui sesuai Requirement 6.

## Open Questions

1. **Metode verifikasi password.** Berhenti di langkah password (cepat, tetapi menunjukkan kepada server BRIAM bahwa password benar, dan setiap verifikasi adalah percobaan login yang mungkin dihitung ke lockout BRIAM) atau wajib OTP juga (lebih aman, lebih lambat)? Requirement 4.4 menunggu keputusan ini.
2. **Nilai cool-down dan lockout** untuk password salah: berapa kali gagal (usulan N = 3) dan berapa lama masa tunggu (usulan 5 menit)? Perlu diselaraskan dengan kebijakan lockout BRIAM.
3. **Auto-unlock.** Setelah verifikasi password berhasil, apakah PAT terbuka otomatis selama periode tertentu (misalnya 15 menit), atau password diminta setiap kali mengganti/menghapus?
4. **SSO untuk tulis Confluence.** Dihapus sepenuhnya, atau dipertahankan sebagai cadangan bila PAT tidak ada?
5. **Enkripsi tambahan.** Apakah PAT perlu dienkripsi dengan kunci perangkat selain SecureStore (yang sudah memakai keystore OS)?
6. **PAT kedaluwarsa.** Bila Confluence menolak PAT yang tersimpan, apakah pengguna diarahkan membuat PAT baru melalui gerbang password (sesuai Requirement 5.4), atau PAT lama otomatis dibuka untuk diganti tanpa password?
