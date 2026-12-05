# Requirements: Phase 5 API Gateway + Integration Service

## Latar belakang
Backend (`backend/`) sudah memiliki Express, rute `/api/auth/*` dan `/api/profile`, dan klien BRIAM (`HttpBriamClient`). Saat ini:
- Log hanya `console.log/error` tanpa file, tanpa ID yang menghubungkan satu request FE dengan galat di BE.
- Panggilan keluar ke pihak luar (BRIAM) tersebar di service dan tidak punya pencatatan, retry, atau batas kegagalan yang seragam.
- Aplikasi mobile (`QAvolution/`) memanggil BRIAM dan Confluence langsung, belum lewat backend.

Phase 5 menambahkan dua bagian:
1. **Log Gateway**: mencatat interaksi FE <> BE ke file harian.
2. **Integration Service (middleware)**: satu lapisan untuk interaksi BE <> pihak luar.

## Requirement 1: Log Gateway (FE <> BE)
1.1 Setiap request yang masuk ke `/api` dicatat satu baris saat selesai: waktu, method, path (tanpa query string), status, durasi (ms), `requestId`, dan kode galat bila ada.
1.2 Gateway memakai header `X-Request-Id` dari FE bila formatnya valid (UUID atau 8-64 karakter `[A-Za-z0-9_-]`). Bila tidak ada atau tidak valid, gateway membuat sendiri. Nilai akhir dikembalikan di header respons `X-Request-Id`.
1.3 Setiap respons galat memuat `requestId` di body: `{ "error": { "code", "message", "requestId" } }`. Field baru bersifat tambahan; bentuk lama tidak berubah.
1.4 Log ditulis ke `LOG_DIR` dengan nama `log-YYYY-MM-DD.log`, satu file per hari, format JSON Lines (satu objek JSON per baris). Tanggal memakai zona waktu server (`LOG_TZ`, default `Asia/Jakarta`).
1.5 File log hari baru dibuat otomatis saat baris pertama hari itu ditulis, tanpa restart server.
1.6 File log lebih lama dari `LOG_RETENTION_DAYS` (default 14) dihapus saat server start dan sekali tiap hari. Hanya file berpola `log-YYYY-MM-DD.log` yang boleh dihapus.
1.7 Endpoint `POST /api/logs` menerima galat dari FE (maksimal 20 entri per request, body maksimal 20 kb, rate limit per IP). Entri ditulis dengan `source: "FE"` dan `requestId` yang sama dengan request FE yang gagal, supaya tracing FE dan BE memakai satu ID.
1.8 Kegagalan menulis log (disk penuh, folder tidak bisa ditulis) tidak boleh menggagalkan request. Gateway menulis peringatan ke stderr satu kali per jenis galat.
1.9 `LOG_DIR` dan file log tidak boleh ikut ter-commit (`.gitignore`).

## Requirement 2: Keamanan data di log
2.1 Log memakai **allowlist field**. Hanya field yang didefinisikan di skema log yang ditulis; field lain dibuang.
2.2 Log tidak pernah memuat: Password, OTP, `tokenId` BRIAM, JWT, header `Authorization` / `Cookie` / `iPlanetDirectoryPro`, body request/respons, atau query string.
2.3 Identitas pengguna di log berupa `sessionRef` (hash pendek dari ID sesi), bukan Personal Number dan bukan nama.
2.4 Input dari FE (`message`, `screen`, `appVersion`) dibersihkan: karakter kontrol dibuang, panjang dibatasi (mis. 500 karakter), supaya tidak bisa menyisipkan baris log palsu.
2.5 Pesan galat dari pihak luar tidak dicatat apa adanya. Yang dicatat adalah kode (`BRIAM_UNAVAILABLE`, `status 502`, `timeout`).

## Requirement 3: Integration Service (BE <> pihak luar)
3.1 Semua panggilan keluar melewati satu antarmuka `IntegrationClient` yang menyediakan: timeout, retry terbatas, pencatatan, dan pemetaan galat.
3.2 Setiap pihak luar punya adapter sendiri yang memakai antarmuka tersebut. Adapter pertama: **BRIAM** (membungkus `HttpBriamClient`, tanpa mengubah kontrak `BriamClient`). Adapter berikutnya (Confluence, AI) menyusul tanpa mengubah gateway.
3.3 Setiap panggilan keluar dicatat satu baris dengan `source: "INTEGRATION"`: `target`, `operation`, status atau kode galat, durasi, jumlah percobaan, dan `requestId` dari request yang memicunya.
3.4 `requestId` diteruskan ke pihak luar sebagai header `X-Request-Id` hanya untuk target yang terdaftar sebagai `forwardRequestId: true`.
3.5 Retry hanya untuk operasi idempoten (GET, logout) dan hanya pada galat jaringan, timeout, atau status 502/503/504. Login dan OTP **tidak** di-retry, karena OTP sekali pakai.
3.6 Circuit breaker per target: setelah N kegagalan beruntun (default 5), panggilan ditolak cepat selama T detik (default 30) dengan galat `*_UNAVAILABLE`, lalu satu panggilan percobaan dilepas.
3.7 Daftar host tujuan diambil dari konfigurasi dan diperiksa sebelum request keluar (allowlist host). Request ke host di luar daftar ditolak.
3.8 Galat integrasi dipetakan ke `AppError` yang sudah ada (mis. `BRIAM_UNAVAILABLE` 502) sehingga respons ke FE tidak berubah.

## Requirement 4: Kompatibilitas dan pengujian
4.1 Seluruh tes backend yang ada tetap lulus tanpa melemahkan assertion.
4.2 Setiap perilaku di atas punya tes otomatis. Tes tidak menyentuh jaringan atau disk sungguhan (writer log dan klien HTTP disuntik).
4.3 Middleware log dipasang sebagai factory yang menerima `LogSink`, sehingga `createApp()` di tes dapat memakai sink di memori.

## Di luar cakupan
- Memindahkan seluruh pemanggilan FE (BRIAM, Confluence) ke backend. Itu perubahan besar pada `QAvolution/src/services/briam.ts` yang dilindungi tes preservation. Lihat Open Questions.
- Agregator log (ELK, Loki), dashboard, dan alert.
- Memecah backend menjadi proses atau repo terpisah. Phase 5 menyiapkan batas modulnya saja.

## Open Questions
1. Apakah FE pada Phase 5 mulai memakai gateway untuk login dan profil, atau hanya mengirim log galat ke `POST /api/logs`? Usulan: tahap 1 hanya klien log dan header `X-Request-Id` di FE (file baru `src/services/gateway.ts`), tahap 2 memindahkan login.
2. Untuk Confluence: apakah BE menjadi proxy (token Confluence disimpan di BE) atau FE tetap langsung? Usulan: ditunda; adapter Confluence dibuat setelah keputusan.
3. Lokasi log di produksi: folder lokal server atau volume yang dikumpulkan tool lain? Usulan: `LOG_DIR` default `backend/logs`.
4. Retensi 14 hari dan zona waktu Asia/Jakarta sudah sesuai?
