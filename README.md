# QAvolution

Aplikasi mobile untuk tim QA BRI: login BRIAM, dashboard produk, scenario testing, publikasi hasil ke Confluence, Preview SC Page, Export PDF, Defect Tracker berbasis Jira, dan alat bantu Jira (Doc Trasher, SQA Generate).

## Isi repo

| Folder | Isi |
|---|---|
| `QAvolution/` | Aplikasi mobile (Expo SDK 58, React Native 0.88, TypeScript). Android utama, iOS terbatas. Lihat `QAvolution/README.md` untuk struktur kode. |
| `backend/` | Backend Express + TypeScript + TypeORM (login BRIAM dan profil). Aplikasi mobile belum memakainya. Lihat `backend/README.md`. |
| `briam-mcp/` | MCP server lokal untuk login BRIAM (ForgeRock OpenAM), dipakai dari Kiro. |
| `scripts/` | Skrip PowerShell untuk setup, menjalankan di HP, dan build APK. |
| `.kiro/specs/` | Spec fase yang masih aktif (Phase 10, 11, dan 12). Spec fase lama ada di riwayat git. |
| `docs/` | Dokumen pendukung, misalnya `release-signing.md`. |
| `dist/` | Hasil build `QAvolution.apk` (tidak di-commit). |

### Skrip di `scripts/`

| Skrip | Fungsi |
|---|---|
| `setup.ps1` | Instal Node.js portable dan dependensi, tanpa admin. Log: `setup.log`. |
| `netcheck.ps1` | Cek koneksi ke npm registry dan BRIAM, serta setting proxy. Log: `netcheck.log`. |
| `adb-setup.ps1` | Pasang Android Platform-Tools (`adb`). |
| `start-android.ps1` | Jalankan aplikasi di HP via USB (Expo Go). |
| `setup-android-build.ps1` | Setup sekali untuk build lokal: JDK 17, Android SDK, NDK. Memanggil `fix-ninja.ps1`. |
| `fix-ninja.ps1` | Ganti ninja di CMake 3.22.1 dengan 1.12.1 agar mendukung path panjang Windows. |
| `build-apk.ps1` | Build APK release lokal. Opsi `-Install`, `-Clean`, dan `-NoBump`. Log: `build-apk.log`, `build-apk-gradle.log`. |
| `build-apk-clean.ps1` | Build APK dari nol (`expo prebuild --clean` lalu `assembleRelease`). Opsi `-Install` dan `-NoBump`. Log: `build-apk-clean.log`. |
| `bump-version-code.ps1` | Menaikkan `android.versionCode` di `app.json`. Dipanggil otomatis oleh kedua skrip build, kecuali dengan `-NoBump`. |
| `briam-probe.ps1` | Cek BRIAM bisa dijangkau tanpa kredensial. Log: `briam-probe.log`. |
| `eas-login.ps1`, `eas-build-apk.ps1`, `eas-install-latest.ps1` | Build APK di cloud lewat EAS. |

## Fitur per fase

| Fase | Isi |
|---|---|
| 1. Login | Login BRIAM dengan Personal Number, password, dan OTP. Password tidak disimpan. Sesi disimpan di SecureStore. Logout juga mengakhiri sesi BRIAM. |
| 2. Dashboard | Pilih produk (BRImo, Qita, BRILink Mobile). Membuka aplikasi produk jika terpasang, atau Play Store jika belum. |
| 3. Menu utama | Dashboard, Workspace, Defect Tracker (dulu History), Profil. Sprint 14 hari kerja di luar libur kantor. Data disimpan di AsyncStorage per Personal Number. |
| 4. Scenario testing | Project, test case, run terpandu, konfirmasi hasil, dan publikasi ke Confluence sebagai halaman `SC - <judul>`. |
| 5. PAT | PAT Confluence dan PAT Jira diisi di Profil dan disimpan di SecureStore. Mengganti atau menghapus PAT wajib memasukkan password BRIAM (tanpa OTP). |
| 6. Overlay uji | Sudah dihapus. Izin tampil di atas aplikasi lain dan rekam audio kini diblokir di `app.json`. Evidence diambil lewat kamera atau galeri. |
| 7 sampai 9 | Navigasi Workspace dan Defect, generator scenario, dan Defect Tracker awal. |
| 10 | Defect Tracker berbasis Jira (grafik, tabel, filter, buat dan generate tiket) dan coachmark per menu. |
| 11 | Project bersama (kode bagikan), kolaborasi page SC, tabel project terbaru, onboarding 5 slide, FAB Workspace (Doc Trasher, SQA Generate), dan Pusat Bantuan. |
| 12 | Preview SC Page di Detail Project dengan pilihan Versi Lokal dan Versi Confluence. Export PDF dari FAB Workspace dengan Mode Project atau link SC Page. Aplikasi mencoba PDF dari Confluence dulu. Jika gagal, cadangan PDF dibuat di HP. Hasil bisa disimpan (tombol Simpan, hanya Android) atau dibuka (tombol Buka). Paket baru: `expo-print`. |
| 12 (Enhancement) | Jira Task wajib di + New Project dan Generate Project. Project lama diberi Jira Task lewat Detail Project. Defect Tracker menampilkan tiket di bawah Jira Task project In Progress, dengan filter Project dan key Jira Task. Grafik baru "Dibuat oleh" dan baris total tiket dalam cakupan. FAB Defect dengan item Manual dan Generate. Tarik layar ke bawah untuk refresh, menggantikan tombol Refresh. Tabel Workspace urut akses terakhir dengan pagination 5/10/20/50/100 baris (bawaan 5). Export PDF: state dan cache per tab, Sampul PDF lokal mulai dari judul, dan gambar evidence tanpa nama berkas. Screenshot diizinkan. Coachmark History dan + New Project diperbarui. Tanpa paket baru. |
| 12 (Enhancement Filter) | Tombol Filter bersama di Workspace dan Defect Tracker: pil dengan ikon corong, teks "Filter", dan lencana jumlah filter aktif. Workspace: tombol sebaris teks "Menampilkan x–y dari n project" di bawah pencarian. Filter Status dan Tanggal dibuat pindah ke sheet, pencarian nama tetap di halaman. Defect Tracker: tombol rata kanan di atas grafik, menggantikan tombol Tambah Filter selebar penuh. Kedua sheet memakai kerangka yang sama. Teks coachmark filter Workspace dan Defect Tracker diperbarui. Tanpa paket baru. |
| 12 (Enhancement 2) | State UI sesi: filter dan pencarian Defect Tracker, serta filter, pencarian, halaman, dan ukuran halaman Workspace bertahan saat pindah menu. State hanya di memori dan hilang saat logout atau aplikasi dimatikan. Saran key Jira Task (maksimal 3) di sheet filter Defect, dari Jira Task project Workspace dulu lalu issue picker Jira. Kartu Defect Rate menggantikan grafik "Dibuat oleh". Tabel tiket Defect: pencarian pindah ke kiri tombol Filter di atas grafik, teks "Menampilkan x–y dari n data" di bawah judul tabel, dan footer memakai `TablePager` seperti Workspace. Teks coachmark filter Defect Tracker diperbarui. Tanpa paket baru. |

Catatan per fase:

- **Link folder Confluence.** Diterima bentuk `/pages/viewpage.action?pageId=`, `/spaces/SPACE/pages/ID/Judul`, `/display/SPACE/Judul`, dan link "Share" pendek `https://confluence.bri.co.id/x/<token>`. Host harus berakhiran `.bri.co.id`, karena sesi BRIAM ikut dikirim ke host itu.
- **Akses Confluence.** SSO BRIAM ditolak Confluence BRI pada uji sebelumnya, jadi PAT menjadi jalur utama untuk menulis halaman.
- **Fitur AI.** Tombol "Generate via AI" masih nonaktif sampai ada endpoint LLM, kunci, dan persetujuan kebijakan data.
- **iOS.** URL scheme dan App Store untuk BRImo dan Qita belum dikonfirmasi di `src/constants/config.ts`.
- **SQA Generate.** Kode produk QITA dan BRILINK untuk saran key `SQA<kode><tahun>` masih tebakan. Key tetap bisa diubah di layar.
- **PDF Confluence.** Endpoint `/spaces/flyingpdf/pdfpageexport.action` belum diuji dengan PAT di Confluence BRI. Jika gagal (tanpa SC Page, tanpa PAT, galat HTTP, jaringan, timeout 60 detik, host ditolak, atau isi bukan PDF), aplikasi otomatis membuat PDF lokal dan menampilkan alasannya di layar hasil. Mode link SC Page tetap butuh PAT untuk membaca halaman, jadi tanpa PAT tidak ada cadangan.
- **Screenshot diizinkan.** FLAG_SECURE tidak aktif: `QAvolution/app.json` mendaftarkan `["./plugins/withSecureWindow", { "enabled": false }]`, jadi screenshot dan rekam layar diizinkan di semua build. Risikonya: evidence, daftar project, dan kolom PAT bisa ikut tertangkap di screenshot, rekaman, atau thumbnail Recent Apps. PDF yang disimpan atau dibuka di aplikasi lain juga tidak terlindungi. Untuk mengaktifkan kembali, ganti entri itu menjadi `"./plugins/withSecureWindow"` (hapus opsi `enabled: false`). Build APK berikutnya setelah perubahan ini wajib memakai `build-apk.ps1 -Clean`.
- **Jira Task wajib.** + New Project dan Generate Project memeriksa key Jira Task ke Jira sebelum menyimpan. Tanpa PAT Jira atau jaringan, project tidak bisa dibuat dari dua form itu. Project dari kode bagikan, SQA Generate, dan Restore tidak diperiksa. Jira Task bisa ditambah atau diubah di Detail Project.
- **Cakupan Defect Tracker.** Cakupan bawaan adalah Jira Task semua project In Progress di produk aktif. Filter key Jira Task didahulukan, lalu filter Project. Tiket project lama tidak tampil sampai Jira Task ditambahkan di Detail Project, atau sampai key diisi di filter.
- **Grafik Defect.** Grafik Status, Priority, dan tiket per hari memakai 100 tiket terbaru, sedangkan total tiket dalam cakupan berasal dari `total` respons Jira. Jumlah di grafik bisa lebih kecil dari total. Defect Rate memakai `total` Jira, jadi tidak terkena batas 100 tiket.
- **Coachmark.** Penanda tur History dan + New Project naik versi, jadi tur tampil lagi sekali setelah update.
- **Tombol Filter.** Lencana menghitung satu per field aktif. Rentang tanggal dihitung 1, walau Dari dan Sampai sama-sama diisi. Lencana tersembunyi saat hitungan 0. Pencarian nama di Workspace tidak dihitung. Hitungan Workspace 0 sampai 2 (Status, Tanggal dibuat). Hitungan Defect Tracker 0 sampai 7 (Project, key Jira Task, tanggal Created, Priority, Status, Demand, Assignee). Sebelumnya Defect Tracker menghitung Dari dan Sampai terpisah.
- **Sheet filter.** Perubahan di sheet baru berlaku setelah Terapkan. Menutup sheet lewat tombol tutup, backdrop, atau back membuang perubahan. Rentang tanggal terbalik menampilkan galat dan Terapkan nonaktif. Reset di sheet Workspace mengosongkan Status dan Tanggal dibuat, pencarian nama tetap. Tombol "Reset filter" saat hasil kosong mengosongkan pencarian juga. Di Defect Tracker, tombol Filter nonaktif sampai PAT Jira tersimpan.
- **Coachmark filter.** Teks langkah filter Workspace menyebut tombol Filter di kanan atas tabel. Sejak Phase 12 Enhancement 2, teks langkah filter Defect Tracker menyebut kolom pencarian tiket, tombol Filter di sebelahnya, angka jumlah filter aktif, dan tarik layar ke bawah untuk memuat ulang. Versi penanda tur tidak dinaikkan, jadi pengguna yang sudah melihat tur tidak melihat teks baru secara otomatis.
- **State UI sesi.** `SessionUiProvider` di `MainTabNavigator` menyimpan filter dan pencarian Defect Tracker, serta filter (pencarian nama, Status, Tanggal dibuat), halaman, dan ukuran halaman Workspace. Saat user kembali ke menu itu dalam sesi yang sama, nilai terakhir tampil lagi. State hanya ada di memori, tanpa AsyncStorage atau SecureStore, jadi hilang saat logout atau aplikasi dimatikan, dan login berikutnya mulai dari bawaan. Filter Project Defect dikosongkan bila project itu tidak ada di produk aktif atau tidak punya Jira Task yang valid. Saat produk aktif berganti, Workspace kembali ke halaman 1. Key Jira Task yang diketik di filter tetap. Halaman dan ukuran halaman tabel tiket Defect tidak ikut disimpan, jadi tabel mulai dari halaman 1 setiap menu Defect Tracker dibuka.
- **Saran key Jira Task.** Saran muncul di bawah field key Jira Task di sheet filter Defect bila input (setelah di-trim) berpola kode project, tanda `-`, lalu minimal 3 angka, misalnya pola `BRIMO25-XXX`. Link `/browse/` dan key dengan kurang dari 3 angka tidak memunculkan saran. Saran dari Jira Task project Workspace di produk aktif tampil langsung tanpa jaringan. Bila saran lokal kurang dari 3, aplikasi menunggu 400 ms tanpa ketikan baru, lalu memanggil issue picker Jira (`GET /rest/api/2/issue/picker` dengan `currentJQL` `issuetype = Task`). Hasil digabung tanpa key ganda, saran lokal lebih dulu, maksimal 3. Bila picker gagal, ditolak, atau PAT Jira belum tersimpan, hanya saran lokal yang tampil, tanpa pesan galat. Endpoint picker belum diuji di Jira BRI. Mengetuk saran mengisi key, dan key tetap diperiksa saat Terapkan.
- **Defect Rate.** Defect Rate = jumlah tiket defect yang belum selesai (`statusCategory != Done`) dalam cakupan dan filter ÷ jumlah scenario (TC) project dalam cakupan × 100%, dengan satu angka desimal (`12,5%` di bahasa Indonesia, `12.5%` di bahasa Inggris). Project dalam cakupan: project In Progress dengan Jira Task di produk aktif (bawaan), project terpilih di filter Project, atau project di produk aktif yang Jira Task-nya sama dengan key filter. Kartu menampilkan "–" dengan keterangan alasannya bila key filter tidak cocok dengan project mana pun di Workspace produk aktif, project dalam cakupan belum punya TC, atau request Jira gagal. Nilai ini rasio kasar: pembilang dari Jira, penyebut dari TC lokal di HP. Nilainya bisa lebih dari 100% dan tidak dibatasi. Bila filter Status hanya berisi status Done, nilainya 0%. Pencarian tiket tidak memengaruhi Defect Rate maupun grafik. Setiap pemuatan grafik mengirim satu request tambahan (`maxResults: 1`) untuk jumlah defect terbuka. Kartu Defect Rate menggantikan grafik "Dibuat oleh" di posisi yang sama, sesudah Priority dan sebelum tiket per hari.
- **Tabel tiket Defect.** Kolom pencarian tiket berada di kiri tombol Filter, dalam satu baris di atas grafik (target coachmark `hist.actions`). Pencarian dikirim 600 ms setelah berhenti mengetik atau saat tombol cari di keyboard ditekan, dan nonaktif bersama tombol Filter sampai PAT Jira tersimpan. Teks "Menampilkan x–y dari n data" berada tepat di bawah judul "Jira Defect Tickets". Footer tabel memakai `TablePager` yang sama dengan Workspace: tombol `<` dan `>`, nomor halaman, dan pilihan 10/20/50/100 baris. Teks pager memakai kunci umum `pager.*`, menggantikan kunci `ws.pager.*` dan tombol Sebelumnya dan Berikutnya yang lama. Halaman hasil modal tiket memakai tata letak tabel yang sama, tanpa kolom pencarian.

Jalankan di PowerShell biasa (bukan admin):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\setup.ps1
```

Jika `npm install` macet, kemungkinan karena proxy kantor. Jalankan `scripts\netcheck.ps1`, lalu set proxy npm:

```powershell
npm config set proxy http://<proxy-host>:<port>
npm config set https-proxy http://<proxy-host>:<port>
```

Node.js portable ada di `%USERPROFILE%\nodejs\node-v22.23.4-win-x64`. Di PowerShell pakai `npm.cmd` dan `npx.cmd`.

## 2. Jalankan aplikasi

### Lewat Expo Go

```powershell
cd C:\Project_Hackathon_Kiro\QAvolution
npx expo start
```

Scan QR dengan **Expo Go 58** dari HP yang terhubung ke jaringan atau VPN BRI. Penyesuaian native dari `plugins/` (tanda tangan rilis, dan FLAG_SECURE bila diaktifkan kembali) hanya berlaku di APK. Saat ini FLAG_SECURE dimatikan, jadi screenshot dan rekam layar diizinkan di Expo Go maupun APK.

### Lewat kabel USB (Android)

1. Aktifkan **Developer options → USB debugging**. Di Xiaomi aktifkan juga **Install via USB**.
2. Sambungkan HP dan izinkan "Allow USB debugging" di HP.
3. Jalankan:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\start-android.ps1
```

### Dari Kiro IDE

- **Ctrl+Shift+B** atau **Terminal → Run Task → "QAvolution: Run di Android (USB)"**.
- **F5** atau **Ctrl+F5** dengan konfigurasi **QAvolution: Run di Android (USB)**. Ctrl+F5 mulai lebih cepat karena tanpa debugger.
- Selama Expo berjalan, tekan `r` di terminal untuk reload. Berhenti dengan **Ctrl+C** atau **Shift+F5**.

### Login

Login memakai BRIAM asli dengan akun BRI masing-masing (`USE_MOCK_BRIAM = false` di `QAvolution/src/constants/config.ts`). Jangan menulis Personal Number, password, OTP, atau PAT di README, kode, maupun commit.

## 3. Tes dan type-check

```powershell
cd C:\Project_Hackathon_Kiro\QAvolution
npx.cmd tsc --noEmit         # type-check
npx.cmd jest --watchAll=false # semua tes
```

Task VS Code tersedia: "QAvolution: Jalankan tes", "QAvolution: Type-check", "Backend: tests", "Backend: typecheck".

Empat file Phase 1 dijaga oleh `src/__tests__/preservation.test.ts`: `screens/LoginScreen.tsx`, `services/briam.ts`, `utils/tokenStorage.ts`, dan `constants/theme.ts`. Jika salah satunya sengaja diubah, hash di tes itu harus dihitung ulang.

## 4. Build APK lokal

Build lokal tidak butuh Android Studio dan tidak butuh admin. APK hanya berisi ABI `armeabi-v7a` dan `arm64-v8a` (plugin `withBuildArchs`), jadi tidak bisa dipasang di emulator x86.

1. **Setup sekali** (unduh JDK 17, Android command-line tools, SDK 37, build-tools 37.0.0, NDK 27.1.12297006; butuh koneksi ke `api.adoptium.net` dan `dl.google.com`). Atau task **"QAvolution: Setup build Android (sekali)"**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\setup-android-build.ps1
```

2. **Build.** Build pertama bisa 20 sampai 40 menit lebih karena Gradle mengunduh dependensi. Atau task **"QAvolution: Build APK"**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\build-apk.ps1
```

   Tambahkan `-Clean` setelah mengubah `app.json`, `package.json`, atau plugin native (folder `android/` dibuat ulang), dan `-Install` untuk langsung memasang ke HP. Setiap build menaikkan `versionCode` satu angka; pakai `-NoBump` untuk build ulang tanpa menaikkannya.

   Phase 12 menambah paket native `expo-print`, jadi build berikutnya wajib memakai `-Clean`. APK yang dibangun tanpa `-Clean` tidak memuat modul cetak, sehingga PDF lokal tidak bisa dibuat dan layar Export menampilkan "Pembuat PDF belum tersedia di versi aplikasi ini".

   Phase 12 Enhancement Filter dan Phase 12 Enhancement 2 hanya mengubah kode TypeScript, tanpa paket baru dan tanpa perubahan `app.json` atau plugin native. Build berikutnya untuk perubahan ini tidak memerlukan `-Clean`. Namun, bila APK belum dibangun ulang sejak Phase 12 Enhancement, `-Clean` tetap wajib, karena perubahan FLAG_SECURE (`withSecureWindow`) dan paket native `expo-print` hanya masuk lewat build bersih.

3. Hasil: `dist\QAvolution.apk`. Log: `build-apk.log` dan `build-apk-gradle.log` di root repo.

### Memasang ke HP

- Lewat kabel: `build-apk.ps1 -Install`, atau `adb install -r C:\Project_Hackathon_Kiro\dist\QAvolution.apk`. Di Xiaomi, ketuk konfirmasi "Instal via USB" di layar HP dalam beberapa detik.
- Tanpa kabel: salin APK ke HP, buka, lalu izinkan **Install dari sumber tidak dikenal**.

Catatan:

- Tanpa keystore rilis, APK ditandatangani dengan debug keystore (cukup untuk instalasi internal). Cara memakai keystore rilis ada di `docs/release-signing.md`.
- Folder `android/` dibuat oleh `expo prebuild` dan tidak di-commit.
- Build ulang setiap ada perubahan kode.

### Masalah umum

| Pesan | Penyebab dan solusi |
|---|---|
| `INSTALL_FAILED_USER_RESTRICTED` | Di HP Xiaomi, aktifkan **Install via USB** dan konfirmasi di layar HP. |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Tanda tangan berbeda dari versi terpasang. Jalankan `adb uninstall id.co.bri.qavolution`. Ini menghapus sesi, data workspace, dan PAT lokal. |
| `adb devices` menampilkan `unauthorized` | Ulangi izin USB debugging di HP. |
| `ninja: Filename longer than 260 characters` | Aktifkan `LongPathsEnabled` (perlu admin, sekali) dan jalankan `setup-android-build.ps1` agar ninja diganti 1.12.1. |
| `Cannot read properties of undefined (reading 'transformFile')` | `node_modules` tercampur versi lama. Hapus `QAvolution\node_modules` lalu `npm install`. |

## 5. Build APK via EAS (cloud)

Alternatif jika build lokal bermasalah. EAS Build berjalan di server Expo, jadi tidak butuh JDK atau Android SDK lokal.

1. Buat akun gratis di https://expo.dev.
2. Jalankan task **"QAvolution: EAS login (sekali)"**.
3. Jalankan task **"QAvolution: EAS build APK"**. Pada run pertama, jawab **Y** untuk membuat atau menautkan project EAS (menulis `extra.eas.projectId` dan `owner` ke `app.json`) dan **Y** untuk membuat keystore Android. Build memakan waktu sekitar 10 sampai 20 menit.
4. Unduh APK dari link atau QR di akhir proses, atau jalankan task **"QAvolution: Install APK EAS terbaru ke HP"** dengan HP tersambung via USB.

Catatan:

- Kode sumber diunggah ke server Expo. Pastikan ini disetujui kantor sebelum dipakai.
- Free tier memakai antrean, jadi build bisa menunggu lebih lama.
- Profil build ada di `QAvolution/eas.json`: `preview` menghasilkan APK, `production` menghasilkan AAB untuk Play Store.

## 6. MCP server BRIAM

Salin template konfigurasi ke workspace Kiro (jika file sudah ada, gabungkan bagian `briam` saja):

```powershell
New-Item -ItemType Directory -Force C:\Project_Hackathon_Kiro\.kiro\settings | Out-Null
Copy-Item C:\Project_Hackathon_Kiro\briam-mcp\mcp.json.example C:\Project_Hackathon_Kiro\.kiro\settings\mcp.json
```

Kredensial dibaca dari environment variable Windows, tidak disimpan di file dan tidak dikirim lewat chat:

```powershell
[Environment]::SetEnvironmentVariable('BRIAM_PERSONAL_NUMBER', '<personal number>', 'User')
[Environment]::SetEnvironmentVariable('BRIAM_PASSWORD', (Read-Host 'Password BRIAM' -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }), 'User')
```

Restart Kiro, lalu minta Kiro di chat:

| Tool | Fungsi |
|---|---|
| `briam_check_connection` | Cek BRIAM bisa dijangkau dan jenis input login (tanpa kredensial) |
| `briam_login_start` | Kirim Personal Number dan Password dari env var |
| `briam_submit_otp` | Kirim OTP 6 digit dari authenticator |
| `briam_session_status` | Validasi token sesi |
| `briam_logout` | Akhiri sesi |

Token sesi hanya disimpan di memori proses MCP dan ditampilkan dalam bentuk tersamar.

## 7. Git

Cabang kerja yang direncanakan adalah `dev`. `.gitignore` mengabaikan `dist/`, `*.log`, `node_modules/`, dan folder `android/` serta `ios/` hasil prebuild. Sebelum commit, pastikan tidak ada file bantu sementara (skrip uji, log, atau catatan) yang ikut masuk.
