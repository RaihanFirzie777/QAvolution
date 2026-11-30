# Bugfix Requirements Document

## Introduction

Setelah login berhasil (Phase 1), QAvolution hanya menampilkan `HomeScreen` placeholder ("Login Berhasil" dan tombol Keluar). Pengguna tidak punya dashboard, tidak ada menu utama, dan tidak bisa berpindah ke aplikasi yang diuji. Phase 2 mengganti placeholder dengan dashboard yang memuat menu Akun, Produk, Scenario, dan Log Automation. Menu Produk (sebelumnya bernama "Produk Testing") untuk sementara hanya berfungsi sebagai pintasan: membuka aplikasi jika sudah terpasang, atau membuka halaman Play Store aplikasi tersebut jika belum.

Asumsi:
- Daftar aplikasi, package id, URL scheme, dan URL store berada di file konfigurasi sehingga mudah diubah. Package id BRImo adalah `id.co.bri.brimo`. Package id Qita by BRI belum dikonfirmasi dan harus dapat dikonfigurasi.
- Aplikasi harus berjalan di Expo Go SDK 58 tanpa native module kustom.
- Di Expo Go, `Linking.canOpenURL` tidak dapat diandalkan untuk memeriksa aplikasi lain. Deklarasi `queries` (package visibility) Android di `app.json` dan `LSApplicationQueriesSchemes` iOS hanya berlaku pada development build atau standalone build. Karena itu pembukaan aplikasi harus berupa percobaan `Linking.openURL` dengan fallback saat gagal, bukan pemeriksaan `canOpenURL` terlebih dahulu.
- Seluruh teks antarmuka berbahasa Indonesia.
- Perilaku Phase 1 tidak boleh berubah: alur login (Personal Number, Password, OTP), mode demo (`USE_MOCK_BRIAM`), penyimpanan sesi di `expo-secure-store`, logout, dan gaya visual gradient dari `src/theme.ts`.

Di luar cakupan Phase 2 (ditunda ke fase berikutnya):
- Badge atau record hasil automation di samping setiap aplikasi.
- Data dummy automation (scenario, run, hasil) beserta penyimpanan lokalnya.
- Isi menu Scenario (daftar test scenario) dan isi menu Log Automation (riwayat run). Pada Phase 2 kedua menu hanya menampilkan placeholder "Segera hadir".
- Eksekusi automation sungguhan (misalnya Appium atau UIAutomator dari mesin host).

Bug condition:

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type AppState (X.session, X.action)
  OUTPUT: boolean

  RETURN X.session IS NOT NULL
     AND X.action IN { ViewMainMenu, ViewAccount, OpenProduct,
                       ViewScenario, ViewAutomationLog }
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← QAvolution'(X)
  ASSERT no_crash(result)
  IF X.action = ViewMainMenu THEN
    ASSERT result.screen IS Dashboard
       AND result.menus = { Akun, Produk, Scenario, Log Automation }
  IF X.action = ViewAccount THEN
    ASSERT result.shows = { personalNumber, loginTime, Keluar }
  IF X.action = OpenProduct THEN
    ASSERT result.apps INCLUDES { BRImo, Qita by BRI }
       AND ( (X.app opens) OR result.openedPlayStore
             OR result.iosAppStoreOpened OR result.shownIndonesianMessage )
  IF X.action IN { ViewScenario, ViewAutomationLog } THEN
    ASSERT result.shows = "Segera hadir"
END FOR
```

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT QAvolution(X) = QAvolution'(X)
END FOR
```

Counterexample: pengguna login dengan data demo (12345678 / qavolution123 / OTP 123456), lalu hanya melihat teks "Login Berhasil" tanpa menu dan tanpa cara berpindah ke BRImo atau Qita by BRI.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN pengguna berhasil login atau membuka aplikasi dengan sesi tersimpan THEN the system menampilkan `HomeScreen` placeholder ("Login Berhasil") tanpa dashboard dan tanpa menu navigasi utama
1.2 WHEN pengguna ingin melihat akun, produk, scenario, atau log automation THEN the system tidak menyediakan menu Akun, Produk, Scenario, maupun Log Automation
1.3 WHEN pengguna ingin memilih aplikasi (BRImo atau Qita by BRI) THEN the system tidak menampilkan daftar aplikasi yang dapat dipilih
1.4 WHEN pengguna ingin berpindah ke aplikasi lain atau ke halaman Play Store aplikasi tersebut THEN the system tidak menyediakan mekanisme untuk membuka aplikasi atau halaman store

### Expected Behavior (Correct)

2.1 WHEN pengguna berhasil login atau membuka aplikasi dengan sesi tersimpan THEN the system SHALL menampilkan layar Dashboard menggantikan `HomeScreen` placeholder, dengan gaya gradient yang sama dengan `src/theme.ts`
2.2 WHEN Dashboard ditampilkan THEN the system SHALL menyediakan empat menu utama berbahasa Indonesia: Akun, Produk, Scenario, dan Log Automation, dan membuka bagian yang sesuai saat menu diketuk
2.3 WHEN pengguna membuka menu Akun THEN the system SHALL menampilkan Personal Number dan waktu login dari sesi, serta tombol Keluar yang menghapus sesi dan kembali ke layar login
2.4 WHEN pengguna membuka menu Produk THEN the system SHALL menampilkan daftar aplikasi yang dibaca dari file konfigurasi (nama, package id, URL scheme, URL store), minimal BRImo (`id.co.bri.brimo`) dan Qita by BRI
2.5 WHEN pengguna mengetuk aplikasi di daftar Produk di Android dan aplikasi tersebut terpasang THEN the system SHALL membuka aplikasi itu melalui `Linking` atau Android intent
2.6 WHEN pengguna mengetuk aplikasi di daftar Produk di Android dan aplikasi tersebut tidak terpasang atau gagal dibuka THEN the system SHALL membuka halaman Play Store aplikasi itu, tanpa crash
2.7 WHEN pengguna mengetuk aplikasi di daftar Produk di iOS THEN the system SHALL mencoba membuka URL scheme aplikasi, lalu membuka link App Store jika dikonfigurasi dan aplikasi tidak dapat dibuka
2.8 WHEN aplikasi tidak dapat dibuka dan tidak ada link store yang dikonfigurasi (termasuk package id Qita by BRI yang belum dikonfirmasi) THEN the system SHALL menampilkan pesan berbahasa Indonesia yang jelas, tanpa crash
2.9 WHEN pengguna membuka menu Scenario atau Log Automation THEN the system SHALL menampilkan placeholder berbahasa Indonesia "Segera hadir" tanpa data dummy
2.10 WHEN fitur membuka aplikasi lain dipakai THEN the system SHALL tidak mengandalkan `Linking.canOpenURL` di Expo Go, dan SHALL menyertakan deklarasi `queries` di `app.json` untuk Android serta `LSApplicationQueriesSchemes` untuk iOS yang hanya berlaku pada development atau standalone build
2.11 WHEN aplikasi dijalankan THEN the system SHALL berjalan di Expo Go SDK 58 tanpa native module kustom dan tanpa koneksi jaringan untuk menampilkan Dashboard

### Unchanged Behavior (Regression Prevention)

3.1 WHEN pengguna belum punya sesi tersimpan THEN the system SHALL CONTINUE TO menampilkan `LoginScreen` dengan alur Personal Number, Password, lalu OTP
3.2 WHEN `USE_MOCK_BRIAM` bernilai true THEN the system SHALL CONTINUE TO menerima kredensial demo (12345678 / qavolution123 / OTP 123456) tanpa koneksi ke BRIAM, dan menampilkan kotak Mode Demo di layar login
3.3 WHEN kredensial atau OTP salah, atau input kosong THEN the system SHALL CONTINUE TO menampilkan pesan error berbahasa Indonesia di layar login
3.4 WHEN login berhasil THEN the system SHALL CONTINUE TO menyimpan sesi (Personal Number, tokenId, waktu login) di `expo-secure-store` tanpa menyimpan password
3.5 WHEN pengguna menutup dan membuka kembali aplikasi dengan sesi tersimpan THEN the system SHALL CONTINUE TO melewati layar login dan langsung masuk ke area setelah login
3.6 WHEN pengguna menekan Keluar THEN the system SHALL CONTINUE TO menghapus sesi tersimpan dan kembali ke `LoginScreen`
3.7 WHEN layar apa pun ditampilkan THEN the system SHALL CONTINUE TO memakai palet warna dan gradient dari `src/theme.ts` dan tampilan dark mode portrait yang ada
