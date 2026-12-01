# QAvolution

Aplikasi mobile untuk tim QA BRI: login BRIAM, dashboard produk, scenario testing, publikasi hasil ke Confluence, dan kontrol melayang untuk merekam bukti uji di Android.

## Isi repo

| Folder | Isi |
|---|---|
| `QAvolution/` | Aplikasi mobile (Expo SDK 58, React Native 0.88, TypeScript). Android utama, iOS terbatas. Lihat `QAvolution/README.md` untuk struktur kode. |
| `backend/` | Backend Express + TypeScript + TypeORM (login BRIAM dan profil). Aplikasi mobile belum memakainya. Lihat `backend/README.md`. |
| `briam-mcp/` | MCP server lokal untuk login BRIAM (ForgeRock OpenAM), dipakai dari Kiro. |
| `scripts/` | Skrip PowerShell untuk setup, menjalankan di HP, dan build APK. |
| `.kiro/specs/` | Spec per fase (requirements, design, tasks). |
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
| `build-apk.ps1` | Build APK release lokal. Opsi `-Install` dan `-Clean`. |
| `eas-login.ps1`, `eas-build-apk.ps1`, `eas-install-latest.ps1` | Build APK di cloud lewat EAS. |

## Fitur per fase

| Fase | Isi |
|---|---|
| 1. Login | Login BRIAM dengan Personal Number, password, dan OTP. Password tidak disimpan. Sesi disimpan di SecureStore. Logout juga mengakhiri sesi BRIAM. |
| 2. Dashboard | Menu Produk (BRImo, Qita). Membuka aplikasi produk jika terpasang, atau Play Store jika belum. |
| 3. Menu utama | Dashboard, Workspace, History, Profil. Sprint 14 hari kerja di luar libur kantor. Data disimpan di AsyncStorage. |
| 4. Scenario testing | Project, test case, run terpandu, konfirmasi hasil, dan publikasi ke Confluence sebagai halaman `SC - <judul>`. |
| 5. PAT Confluence | PAT diminta di Profil dan dikunci dengan password + OTP BRIAM. Mengganti PAT cukup memasukkan password login. |
| 6. Overlay uji | Kontrol melayang di atas BRImo: progres test case `x/N`, "Selesai TC" dan "Kembali", screenshot, dan rekam layar. Hanya Android, hanya di APK. |

Catatan per fase:

- **Link folder Confluence.** Diterima bentuk `/pages/viewpage.action?pageId=`, `/spaces/SPACE/pages/ID/Judul`, `/display/SPACE/Judul`, dan link "Share" pendek `https://confluence.bri.co.id/x/<token>`. Host harus berakhiran `.bri.co.id`, karena sesi BRIAM ikut dikirim ke host itu.
- **Akses Confluence.** SSO BRIAM ditolak Confluence BRI pada uji sebelumnya, jadi PAT menjadi jalur utama untuk menulis halaman.
- **Fitur AI.** Tombol "Generate via AI" masih nonaktif sampai ada endpoint LLM, kunci, dan persetujuan kebijakan data.
- **Qita.** Package Android dan URL toko belum dikonfirmasi di `src/constants/config.ts`.

## 1. Setup (sekali)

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

Scan QR dengan **Expo Go 58** dari HP yang terhubung ke jaringan atau VPN BRI. Overlay dan rekam layar tidak tersedia di Expo Go. Aplikasi menampilkan pesan "Fitur overlay dan perekaman hanya tersedia di APK." dan run berjalan seperti biasa.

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

### Mode demo dan login asli

Mode demo diatur di `QAvolution/src/constants/config.ts`:

```ts
export const USE_MOCK_BRIAM = false; // true = login dummy tanpa BRIAM
```

Nilai saat ini `false`, jadi login memakai BRIAM asli. Data dummy untuk mode demo:

| Field | Nilai |
|---|---|
| Personal Number | `12345678` |
| Password | `qavolution123` |
| OTP | `123456` |

## 3. Tes dan type-check

```powershell
cd C:\Project_Hackathon_Kiro\QAvolution
npx.cmd tsc --noEmit         # type-check
npx.cmd jest --watchAll=false # semua tes
```

Task VS Code tersedia: "QAvolution: Jalankan tes", "QAvolution: Type-check", "Backend: tests", "Backend: typecheck".

Empat file Phase 1 dijaga oleh `src/__tests__/preservation.test.ts`: `screens/LoginScreen.tsx`, `services/briam.ts`, `utils/tokenStorage.ts`, dan `constants/theme.ts`. Jika salah satunya sengaja diubah, hash di tes itu harus dihitung ulang.

## 4. Build APK lokal

Overlay dan rekam layar hanya jalan di APK, jadi build ini dipakai untuk menguji Fase 6. Build lokal tidak butuh Android Studio dan tidak butuh admin.

1. **Setup sekali** (unduh JDK 17, Android command-line tools, SDK 37, build-tools 37.0.0, NDK 27.1.12297006; butuh koneksi ke `api.adoptium.net` dan `dl.google.com`). Atau task **"QAvolution: Setup build Android (sekali)"**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\setup-android-build.ps1
```

2. **Build.** Build pertama bisa 20 sampai 40 menit lebih karena Gradle mengunduh dependensi. Atau task **"QAvolution: Build APK"**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\build-apk.ps1
```

   Tambahkan `-Clean` setelah mengubah `app.json` atau plugin native (folder `android/` dibuat ulang), dan `-Install` untuk langsung memasang ke HP.

3. Hasil: `dist\QAvolution.apk`. Log: `build-apk.log` dan `build-apk-gradle.log`.

### Memasang ke HP

- Lewat kabel: `build-apk.ps1 -Install`, atau `adb install -r C:\Project_Hackathon_Kiro\dist\QAvolution.apk`. Di Xiaomi, ketuk konfirmasi "Instal via USB" di layar HP dalam beberapa detik.
- Tanpa kabel: salin APK ke HP, buka, lalu izinkan **Install dari sumber tidak dikenal**.

Catatan:

- APK ditandatangani dengan debug keystore. Cukup untuk instalasi internal, bukan untuk Play Store.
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

## 5. Overlay uji dan rekam layar (Fase 6)

Hanya Android dan hanya di APK atau development build.

**Izin yang dibutuhkan.** Aplikasi meminta izin tampil di atas aplikasi lain saat run pertama. Di Xiaomi/HyperOS periksa juga di **Setelan → Aplikasi → QAvolution → Izin lainnya**:

- Tampilkan di atas aplikasi lain
- Tampilkan jendela pop-up saat berjalan di latar belakang
- Notifikasi (agar perekaman bisa berjalan di latar belakang)

**Cara pakai.** Setelah scenario disetujui, run dimulai dan BRImo terbuka. Pilih perangkat run (Huawei, Fold, atau iOS), lalu gunakan kontrol melayang:

- `x/N`: progres test case. Ketuk untuk membuka panel.
- **Selesai TC**: tandai test case selesai dan ambil satu screenshot. **Kembali**: ke test case sebelumnya.
- **Screenshot**: ambil gambar kapan saja. **Rekam** dan **Stop**: rekam layar dan hentikan. Dialog izin rekam layar dari sistem muncul tiap kali diperlukan.

Hasil lulus atau gagal tetap diisi tester di QAvolution. Overlay tidak menilai hasil.

**Batasan dan keamanan.**

- Rekaman dibatasi 5 menit per file dan berhenti otomatis. Peringatan muncul saat ruang penyimpanan hampir penuh.
- Screenshot dan rekaman hanya diambil atas tindakan pengguna, disimpan di HP, dan tampil di History per test case. Tidak dikirim ke Confluence secara otomatis. Evidence overlay bisa dihapus di layar konfirmasi sebelum publikasi.
- Jika BRImo memblokir tangkapan layar, hasilnya bisa berupa layar hitam.
- **Persetujuan tim keamanan untuk merekam BRImo belum ada.** Gunakan hanya data uji dummy. Data testing disimpan oleh tim tester saja.

## 6. Build APK via EAS (cloud)

Alternatif jika build lokal bermasalah. EAS Build berjalan di server Expo, jadi tidak butuh JDK atau Android SDK lokal.

1. Buat akun gratis di https://expo.dev.
2. Jalankan task **"QAvolution: EAS login (sekali)"**.
3. Jalankan task **"QAvolution: EAS build APK"**. Pada run pertama, jawab **Y** untuk membuat atau menautkan project EAS (menulis `extra.eas.projectId` dan `owner` ke `app.json`) dan **Y** untuk membuat keystore Android. Build memakan waktu sekitar 10 sampai 20 menit.
4. Unduh APK dari link atau QR di akhir proses, atau jalankan task **"QAvolution: Install APK EAS terbaru ke HP"** dengan HP tersambung via USB.

Catatan:

- Kode sumber diunggah ke server Expo. Pastikan ini disetujui kantor sebelum dipakai.
- Free tier memakai antrean, jadi build bisa menunggu lebih lama.
- Profil build ada di `QAvolution/eas.json`: `preview` menghasilkan APK, `production` menghasilkan AAB untuk Play Store.

## 7. MCP server BRIAM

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

## 8. Git

Cabang kerja yang direncanakan adalah `dev`. `.gitignore` mengabaikan `dist/`, `*.log`, `node_modules/`, dan folder `android/` serta `ios/` hasil prebuild. Sebelum commit, pastikan tidak ada file bantu sementara (skrip uji, log, atau catatan) yang ikut masuk.
