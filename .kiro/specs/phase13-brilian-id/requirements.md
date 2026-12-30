# Requirements Document

## Introduction

Teks yang terlihat pengguna masih menyebut "BRIAM" di Login, Profil, pop-up verifikasi PAT, Bantuan, coachmark, dan pesan error. Nama produk sekarang "BRIlian ID". Hanya teks tampilan dan baris README "Login BRIAM" yang berubah. Nama kode (`BRIAM_BASE_URL`, `USE_MOCK_BRIAM`, `BriamError`, nama berkas `services/briam.ts`), konstanta, komentar, dan nama tes tetap. Penomoran Requirement melanjutkan Phase 13 Dashboard Redesign (terakhir 108).

Proyek: `QAvolution` (Expo SDK 58, React Native 0.88, TypeScript). Semua path berkas relatif terhadap `QAvolution/src` kecuali README.

## Glossary

- **Nama_Baru**: teks persis `BRIlian ID`.
- **Kamus_UI**: `DICT` dari `i18n/locales` (semua namespace, bahasa `id` dan `en`).
- **Pesan_Briam**: tiga teks sumber `BriamError` di `services/briam.ts` yang memuat "BRIAM": `Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.`, `Respons BRIAM tidak dikenali.`, `Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.`
- **Penerjemah_Pesan**: `i18n/messages.ts` (`EXACT`, `PATTERNS`, `translateMessage`, `KNOWN_MESSAGES`).
- **Fungsi_tm**: `tm` dari `useI18n()` di `i18n/I18nProvider.tsx`, dipakai untuk menampilkan teks dari service/store.
- **Pelokal_Id**: fungsi baru `localizeId` di `i18n/messages.ts` beserta peta `ID_EXACT`.
- **Berkas_Terkunci**: `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, dan `package*.json`.

## Requirements

### Requirement 109: Label Kamus_UI memakai Nama_Baru

**User Story:** Sebagai pengguna, saya ingin layar Login, Profil, verifikasi PAT, Bantuan, dan coachmark menyebut BRIlian ID, agar nama akun sesuai nama produk yang saya kenal.

#### Acceptance Criteria

1. THE Kamus_UI SHALL memuat nilai berikut:
   - `auth.subtitle`: id "Masuk dengan BRIlian ID Anda.", en "Sign in with your BRIlian ID."
   - `auth.demo.title`: id "Mode demo (tanpa BRIlian ID)", en "Demo mode (no BRIlian ID)"
   - `prof.defaultName`: id "Pengguna BRIlian ID", en "BRIlian ID user"
   - `prof.sessionActive`: id "Aktif (BRIlian ID)", en "Active (BRIlian ID)"
   - `logout.message`: id "Anda akan keluar dari BRIlian ID.", en "You will be signed out of your BRIlian ID."
   - `gate.title`: id "Verifikasi BRIlian ID", en "BRIlian ID verification"
   - `gate.askPassword`: id "Masukkan password BRIlian ID {purpose}.", en "Enter your password {purpose}."
   - `gate.password`: id "Password BRIlian ID", en "Password"
   - `help.start.1.h`: id "Login BRIlian ID", en "BRIlian ID login"
   - `help.start.1.b`: id "Masuk dengan Personal Number (PN) dan kata sandi BRIlian ID. Sesi login dipakai untuk semua fitur di aplikasi.", en "Sign in with your Personal Number (PN) and password. The login session is used by every feature in the app."
2. THE Kamus_UI SHALL memuat `coach.screen.help.1.body` dengan "login BRIlian ID" (id) dan "BRIlian ID login" (en) menggantikan "login BRIAM" dan "BRIAM login"; sisa teks tetap.
3. THE Kamus_UI SHALL tidak memuat teks "BRIAM" pada nilai mana pun, baik id maupun en.
4. THE Kamus_UI SHALL mempertahankan set kunci id dan en yang identik dan placeholder `{purpose}` pada `gate.askPassword`.
5. THE berkas coachmark SHALL tidak mengubah target coachmark maupun versi tur.

### Requirement 110: Pesan error service memakai Nama_Baru saat tampil

**User Story:** Sebagai pengguna, saya ingin pesan error login dan Confluence menyebut BRIlian ID di kedua bahasa, tanpa mengubah logika login yang terkunci.

#### Acceptance Criteria

1. THE Pelokal_Id SHALL memetakan tiap Pesan_Briam ke versi Nama_Baru: "Tidak dapat terhubung ke BRIlian ID. Periksa koneksi/VPN Anda.", "Respons BRIlian ID tidak dikenali.", "Sesi BRIlian ID sebelumnya masih aktif. Silakan coba lagi."
2. WHEN `localizeId(teks)` dipanggil dengan teks yang bukan kunci `ID_EXACT`, THE Pelokal_Id SHALL mengembalikan teks itu persis.
3. WHEN `translateMessage` dipanggil dengan Pesan_Briam, THE Penerjemah_Pesan SHALL mengembalikan "Cannot reach BRIlian ID. Check your connection/VPN.", "Unrecognised BRIlian ID response.", dan "A previous BRIlian ID session is still active. Please try again."
4. WHILE bahasa `id`, THE Fungsi_tm SHALL mengembalikan `localizeId(teks)`; WHILE bahasa `en`, THE Fungsi_tm SHALL mengembalikan `translateMessage(teks)`; teks kosong atau null tetap menjadi `''`. Nilai bawaan konteks juga memakai `localizeId`.
5. THE `services/confluence.ts` SHALL memakai `CONFLUENCE_MESSAGES.ssoRejected` = "SSO BRIlian ID tidak diterima Confluence", dan `services/confluencePublish.ts` SHALL memakai `PUBLISH_MESSAGES.ssoRejectedHint` = "SSO BRIlian ID tidak diterima Confluence. Atur token cadangan di menu Profil." serta detail izin bawaan "Periksa sesi BRIlian ID, token cadangan, dan izin halaman."
6. THE Penerjemah_Pesan SHALL menerjemahkan dua pesan SSO baru ke "Confluence did not accept BRIlian ID SSO" dan "Confluence did not accept BRIlian ID SSO. Set a backup token in Profile.", dan tidak ada hasil `translateMessage` atas `KNOWN_MESSAGES` yang memuat "BRIAM".
7. THE `services/briam.ts` dan `screens/LoginScreen.tsx` SHALL tidak berubah; hash tes preservation tetap.

### Requirement 111: Dokumentasi dan batasan

**User Story:** Sebagai maintainer, saya ingin README mencerminkan nama baru dan perubahan tidak merusak bagian lain.

#### Acceptance Criteria

1. THE `QAvolution/README.md` SHALL menulis baris `src/screens/LoginScreen.tsx` sebagai "Login BRIlian ID (Personal Number, password, OTP).", dan README root SHALL memuat baris "13 (BRIlian ID)" sesudah "13 (Dashboard Redesign)".
2. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, Berkas_Terkunci tidak berubah, dan `app.json` tidak disentuh.
3. THE perubahan SHALL lulus `tsc --noEmit` dan jest penuh; asersi lama yang usang diganti asersi setara, tidak dihapus tanpa pengganti.
