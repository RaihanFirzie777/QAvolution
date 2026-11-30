# QAvolution

- `QAvolution/` : aplikasi mobile (Expo / React Native, Android & iOS)
- `briam-mcp/`  : MCP server lokal untuk login BRIAM (ForgeRock OpenAM)
- `scripts/setup.ps1` : instal Node.js portable + semua dependensi (tanpa admin). Hasil di `setup.log`
- `scripts/netcheck.ps1` : cek koneksi ke npm registry & BRIAM, serta setting proxy. Hasil di `netcheck.log`

## 1. Setup (sekali)

Jalankan di PowerShell biasa (bukan admin):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\setup.ps1
```

Jika `npm install` macet, kemungkinan karena proxy kantor. Jalankan `scripts\netcheck.ps1`,
lalu set proxy npm, misalnya:

```powershell
npm config set proxy http://<proxy-host>:<port>
npm config set https-proxy http://<proxy-host>:<port>
```

## 2. Jalankan aplikasi

```powershell
cd C:\Project_Hackathon_Kiro\QAvolution
npx expo start
```

Scan QR dengan aplikasi **Expo Go** (Android/iOS) dari HP yang terhubung ke jaringan/VPN BRI.

### Jalankan di HP Android via kabel USB

1. Aktifkan **Developer options → USB debugging** (Xiaomi: juga **Install via USB**).
2. Sambungkan HP, izinkan "Allow USB debugging" di HP.
3. Jalankan:

```powershell
powershell -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\start-android.ps1
```

`adb` (Android Platform-Tools) terpasang di `%LOCALAPPDATA%\Android\Sdk\platform-tools` via `scripts\adb-setup.ps1`.

### Mode demo (tanpa BRIAM)

`QAvolution/src/config.ts` → `USE_MOCK_BRIAM = true` (default saat ini). Data dummy:

| Field | Nilai |
|---|---|
| Personal Number | `12345678` |
| Password | `qavolution123` |
| OTP | `123456` |

Ubah ke `false` untuk login ke BRIAM asli.

## 3. MCP server BRIAM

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
| `briam_check_connection` | Cek BRIAM bisa dijangkau & jenis input login (tanpa kredensial) |
| `briam_login_start` | Kirim Personal Number + Password dari env var |
| `briam_submit_otp` | Kirim OTP 6 digit dari authenticator |
| `briam_session_status` | Validasi token sesi |
| `briam_logout` | Akhiri sesi |

Token sesi hanya disimpan di memori proses MCP dan ditampilkan dalam bentuk tersamar.

## 4. Menjalankan dari Kiro IDE

- Tekan **Ctrl+Shift+B**, atau **Terminal → Run Task → "QAvolution: Run di Android (USB)"**.
- Alternatif: panel **NPM Scripts** → `android:device`.
- Pastikan HP tersambung via USB, **USB debugging** aktif, dan layar HP tidak terkunci.
- Selama Expo berjalan, tekan `r` di terminal tersebut untuk reload aplikasi.
- Untuk berhenti: **Ctrl+C**, atau klik ikon tempat sampah (kill terminal) di panel terminal.

- Alternatif: tekan **F5** (atau tombol hijau ▶ di panel Run and Debug) dengan konfigurasi **QAvolution: Run di Android (USB)**. Bisa dari file apa pun yang sedang terbuka.
- **Ctrl+F5** (Run Without Debugging) mulai lebih cepat karena debugger tidak ikut terpasang.
- Berhenti dengan **Shift+F5** atau tombol stop.

## 5. Build APK lokal (tanpa Expo Go)

> **Saat ini terblokir** oleh batas path 260 karakter Windows (ninja gagal saat build native). Jalan hanya jika admin mengaktifkan `LongPathsEnabled`. Gunakan bagian 6 sebagai gantinya.

APK dibangun lokal di laptop, tanpa Android Studio dan tanpa admin.

1. **Setup sekali** (unduh JDK 17, Android command-line tools, SDK 37, build-tools 37.0.0, NDK 27.1.12297006; butuh koneksi ke api.adoptium.net dan dl.google.com). Atau Run Task **"QAvolution: Setup build Android (sekali)"**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\setup-android-build.ps1
```

2. **Build** (build pertama bisa 20-40+ menit karena Gradle mengunduh dependensi). Atau task **"QAvolution: Build APK"**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Project_Hackathon_Kiro\scripts\build-apk.ps1
```

3. Hasil: `dist\QAvolution.apk`. Log: `build-apk.log`.

Pasang ke HP:
- Lewat kabel: `build-apk.ps1 -Install` (task **"QAvolution: Build APK + install ke HP"**), atau `adb install -r dist\QAvolution.apk`.
- Tanpa kabel: salin file APK ke HP, buka, lalu izinkan **Install dari sumber tidak dikenal**.

Catatan:
- APK ditandatangani dengan debug keystore: cukup untuk instalasi internal, **bukan untuk Play Store**.
- Selama `USE_MOCK_BRIAM = true` di `src/config.ts`, aplikasi masih mode demo.
- Build ulang setelah ada perubahan kode. Tambahkan `-Clean` bila folder `android/` bermasalah.
- Folder `android/` dibuat otomatis oleh `expo prebuild` dan tidak di-commit.

## 6. Build APK via EAS (cloud)

Build lokal (bagian 5) gagal karena batas path 260 karakter di Windows. EAS Build menjalankan build di server Expo, jadi tidak terkena batas itu dan tidak butuh JDK/Android SDK lokal.

1. Buat akun gratis di https://expo.dev.
2. Jalankan task **"QAvolution: EAS login (sekali)"** dan login dengan akun tadi.
3. Jalankan task **"QAvolution: EAS build APK"**. Pada run pertama, jawab **Y** untuk membuat/menautkan project EAS (menulis `extra.eas.projectId` dan `owner` ke `app.json`) dan **Y** untuk membuat Android keystore (disimpan oleh Expo). Build memakan waktu sekitar 10-20 menit.
4. Unduh APK dari link/QR yang tampil di akhir (atau dari expo.dev), lalu buka di HP. Atau sambungkan HP via USB dan jalankan task **"QAvolution: Install APK EAS terbaru ke HP"**.

Catatan:
- Kode sumber diunggah ke server Expo. Pastikan ini disetujui kantor sebelum dipakai.
- Free tier memakai antrean, jadi build bisa menunggu lebih lama.
- Selama `USE_MOCK_BRIAM = true` di `src/config.ts`, APK tetap mode demo.
- Build ulang setelah ada perubahan kode.
- Profil build ada di `QAvolution/eas.json` (`preview` = APK, `production` = AAB untuk Play Store).
