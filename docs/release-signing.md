# Tanda tangan APK rilis QAvolution

Build rilis dari template Expo memakai `debug.keystore` publik (sandi `android`). Siapa pun bisa membuat APK berbahaya dengan tanda tangan yang sama. Jika APK itu terpasang sebagai pembaruan, ia mewarisi semua data aplikasi, termasuk PAT di SecureStore. Plugin `QAvolution/plugins/withReleaseSigning.js` memindahkan tanda tangan rilis ke keystore milik tim.

## 1. Buat keystore (sekali)

Jalankan di luar folder repo dan simpan hasilnya di tempat aman (brankas sandi atau penyimpanan tim). **Kehilangan keystore berarti pembaruan aplikasi tidak bisa dipasang di atas versi lama.** Cadangkan dua salinan.

```powershell
keytool -genkeypair -v -storetype PKCS12 `
  -keystore C:\secure\qavolution-release.p12 `
  -alias qavolution -keyalg RSA -keysize 4096 -validity 10000
```

Catat sandi keystore dan sandi kunci. Jangan commit keystore atau sandinya.

## 2. Beri tahu Gradle di mesin build

Pilih salah satu. Keduanya berada di luar repo.

**Properti Gradle** di `%USERPROFILE%\.gradle\gradle.properties`:

```properties
QAV_RELEASE_STORE_FILE=C:/secure/qavolution-release.p12
QAV_RELEASE_STORE_PASSWORD=...
QAV_RELEASE_KEY_ALIAS=qavolution
QAV_RELEASE_KEY_PASSWORD=...
```

**Variabel lingkungan** dengan nama yang sama (mis. di sesi PowerShell sebelum build).

## 3. Build

`scripts/build-apk-clean.ps1` menjalankan `expo prebuild --clean`, sehingga plugin menulis ulang `android/app/build.gradle` setiap build. Tidak ada langkah tambahan.

- Keystore diatur: build rilis ditandatangani dengan keystore tim.
- Keystore belum diatur: build tetap berjalan dengan kunci debug dan Gradle mencetak peringatan `QAVOLUTION: build rilis ditandatangani dengan debug.keystore publik`.
- Untuk APK yang dibagikan (Firebase App Distribution), aktifkan `QAV_REQUIRE_RELEASE_SIGNING=true`. Build rilis akan gagal bila keystore belum diatur, sehingga APK berkunci debug tidak ikut terbagi.

## 4. Verifikasi

```powershell
apksigner verify --print-certs dist\QAvolution.apk
```

Sidik jari sertifikat tidak boleh berisi `Android Debug`.

## 5. Catatan penting

- Perangkat yang sudah memasang APK berkunci debug harus **meng-uninstall** aplikasi sebelum memasang APK berkunci rilis (tanda tangan berbeda). Data lokal perangkat itu hilang. Kirim dulu semua hasil testing ke halaman SC.
- Simpan sidik jari sertifikat rilis di dokumentasi tim agar penerima bisa mencocokkan APK yang mereka terima.
- Untuk Google Play, gunakan App Signing. Keystore ini menjadi kunci unggah.
