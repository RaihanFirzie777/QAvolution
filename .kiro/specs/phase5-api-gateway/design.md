# Design: Phase 5 API Gateway + Integration Service

## 1. Arsitektur

```
FE (React Native)
   |  HTTPS, header X-Request-Id
   v
+-------------------- Backend (satu proses Express) --------------------+
|  API GATEWAY                                                          |
|   requestContext -> accessLog -> helmet/cors/json -> rate limit       |
|   -> validate -> requireAuth -> controllers -> services               |
|   errorHandler (menambah requestId ke body galat)                     |
|                                                                       |
|  LOG GATEWAY                  INTEGRATION SERVICE                     |
|   Logger -> LogSink            IntegrationClient (timeout, retry,     |
|   FileLogSink (log-DATE.log)    breaker, log, allowlist host)         |
|   POST /api/logs (log dari FE)    |- BriamAdapter  -> BRIAM (OpenAM)  |
|                                   |- ConfluenceAdapter (nanti)        |
|                                   '- AiAdapter (nanti)                |
+-----------------------------------------------------------------------+
```

Semua dalam satu proses (modular monolith). Folder `gateway/` dan `integration/` hanya bergantung pada `logging/`, sehingga bisa dipisah menjadi layanan sendiri bila perlu.

Alur satu request dan titik tracing:

```
FE   X-Request-Id: abc123  ->  GATEWAY  log {source:GATEWAY, requestId:abc123, POST /api/auth/login, 502, 840ms, BRIAM_UNAVAILABLE}
                                  |-> INTEGRATION log {source:INTEGRATION, requestId:abc123, target:briam, op:startLogin, error:timeout, attempts:1, 800ms}
FE   (galat di layar)       ->  POST /api/logs  log {source:FE, requestId:abc123, event:login_failed, screen:Login}
```
Mencari `abc123` di `log-2025-01-31.log` menampilkan ketiga sisi.

## 2. Struktur folder baru

```
backend/src/
  logging/
    logger.ts          # Logger: info/warn/error -> sink; menerapkan allowlist + sanitasi
    logEntry.ts        # tipe LogEntry + fungsi sanitize()
    fileLogSink.ts     # tulis ke LOG_DIR/log-YYYY-MM-DD.log, rotasi harian, retensi
    memoryLogSink.ts   # untuk tes
  gateway/
    requestContext.ts  # middleware: ambil/buat requestId, simpan di AsyncLocalStorage
    accessLog.ts       # middleware: satu baris log per request saat 'finish'
    logController.ts   # POST /api/logs (log dari FE)
  integration/
    integrationClient.ts   # timeout, retry, circuit breaker, log, allowlist host
    circuitBreaker.ts
    briamAdapter.ts        # implements BriamClient, membungkus HttpBriamClient
backend/tests/
  logging.*.test.ts, gateway.*.test.ts, integration.*.test.ts
QAvolution/src/services/
  gateway.ts          # (tahap 1 FE) buat requestId, kirim log galat
```

## 3. Log Gateway

### 3.1 Format file
- Nama: `log-YYYY-MM-DD.log` di `LOG_DIR` (default `backend/logs`). Contoh: `log-2025-01-31.log`.
- Format: JSON Lines, satu objek per baris, ditulis dengan `fs.appendFile` pada aliran tertutup per tulis (atau `WriteStream` yang diganti saat tanggal berubah).
- Nama file dihitung dari tanggal saat baris ditulis (zona `LOG_TZ`), bukan dari tanggal server start. Karena itu rotasi tidak butuh timer.

### 3.2 Skema `LogEntry` (allowlist)

| Field | Tipe | Keterangan |
|---|---|---|
| `ts` | string ISO | waktu kejadian, dengan offset zona |
| `level` | `info` / `warn` / `error` | 5xx dan galat integrasi = `error`, 4xx = `warn`, selebihnya `info` |
| `source` | `FE` / `GATEWAY` / `INTEGRATION` / `APP` | asal baris |
| `event` | string | mis. `http_request`, `outbound_call`, `login_failed`, `server_start` |
| `requestId` | string | pengikat FE, gateway, dan integrasi |
| `method`, `path` | string | path tanpa query string |
| `status` | number | status HTTP |
| `durationMs` | number | |
| `errorCode` | string | mis. `INVALID_CREDENTIALS`, `BRIAM_UNAVAILABLE` |
| `sessionRef` | string | 8 hex pertama dari SHA-256 ID sesi; kosong bila belum login |
| `target`, `operation`, `attempts` | string/number | khusus `INTEGRATION` |
| `screen`, `appVersion`, `platform` | string | khusus `FE` |
| `message` | string | khusus `FE`/`APP`; dibersihkan dan dipotong 500 karakter |

Field di luar tabel dibuang oleh `Logger` sebelum ditulis. Dengan allowlist, penambahan field sensitif secara tidak sengaja di kode pemanggil tidak sampai ke file.

### 3.3 `requestContext`
- Membaca `X-Request-Id`. Valid bila cocok `/^[A-Za-z0-9_-]{8,64}$/`. Selain itu dibuat `crypto.randomUUID()`.
- Menyimpan `{ requestId, startedAt }` di `AsyncLocalStorage` agar `IntegrationClient` dan service dapat mencatat tanpa menerima `requestId` sebagai parameter.
- Mengisi `res.setHeader('X-Request-Id', id)`.
- Dipasang paling awal, sebelum `helmet`, supaya request yang ditolak CORS, rate limit, atau parser JSON tetap punya `requestId`.
- CORS: `X-Request-Id` ditambahkan ke `exposedHeaders` bila `CORS_ORIGINS` diisi.

### 3.4 `accessLog`
- Mendaftarkan `res.on('finish')` dan menulis satu baris. Path memakai `req.originalUrl` yang dipotong sebelum `?`, dan dinormalisasi ke pola rute (`req.route?.path`) bila ada, supaya ID dinamis tidak menyebar di log.
- `sessionRef` diambil dari `res.locals.sessionId` yang diisi `requireAuth` (perubahan kecil: satu baris di `middlewares/auth.ts`).
- `errorCode` diambil dari `res.locals.errorCode`, diisi `errorHandler`.

### 3.5 `errorHandler`
- Menambahkan `requestId` ke body galat dan mengisi `res.locals.errorCode`.
- Galat 500 tidak lagi hanya `console.error`: dicatat dengan `errorCode: INTERNAL_ERROR` dan `err.name`. Stack trace dan `err.message` tidak ditulis (bisa memuat data sensitif), konsisten dengan perilaku sekarang.

### 3.6 `POST /api/logs`
- Tanpa `requireAuth`, karena galat login juga perlu dilaporkan. Dibatasi `rateLimit` (mis. 30/menit/IP), body 20 kb, maksimal 20 entri.
- Skema zod: `entries[]` berisi `event`, `level`, `message?`, `screen?`, `requestId?`, `appVersion?`, `platform?`, `ts?`. Field lain ditolak (`.strict()`).
- `source` selalu dipaksa `FE` oleh server. `sessionRef` diisi bila header `Authorization` valid, tanpa menolak request bila tidak valid.
- Respons `204`.

### 3.7 `FileLogSink`
- `write(entry)`: serialisasi, hitung nama file dari `entry.ts`, `appendFile`. Penulisan diantrekan (satu antrean) agar baris tidak saling menyela.
- Gagal menulis: tangkap, `console.error` sekali per jenis `err.code`, lanjut.
- `cleanup()`: baca `LOG_DIR`, hapus file yang cocok `^log-\d{4}-\d{2}-\d{2}\.log$` dan lebih tua dari retensi. Dipanggil saat start dan lewat `setInterval` 24 jam dengan `unref()`.
- Folder dibuat dengan `mkdir -p` saat start.

### 3.8 Konfigurasi baru (`env.ts`, `.env.example`)

| Variabel | Default | Keterangan |
|---|---|---|
| `LOG_DIR` | `./logs` | folder file log |
| `LOG_RETENTION_DAYS` | `14` | 1-365 |
| `LOG_TZ` | `Asia/Jakarta` | zona untuk nama file |
| `LOG_TO_CONSOLE` | `true` di development | salin baris ke stdout |
| `LOG_ENABLED` | `true`; `false` pada `NODE_ENV=test` | tes tidak menulis file |

## 4. Integration Service

### 4.1 Kontrak

```ts
interface IntegrationTarget {
  name: string;                 // 'briam'
  allowedHosts: string[];       // ['am.bri.co.id']
  timeoutMs: number;
  forwardRequestId: boolean;
  breaker: { failureThreshold: number; openMs: number };
}

interface CallOptions {
  operation: string;            // 'startLogin'
  idempotent: boolean;          // izinkan retry
  maxAttempts?: number;         // default 1; 3 bila idempotent
}

class IntegrationClient {
  constructor(target, deps: { fetch, logger, now, sleep });
  request(url: string, init: RequestInit, opts: CallOptions): Promise<Response>;
}
```

`request()`:
1. Cek host `url` terhadap `allowedHosts`. Gagal: lempar `IntegrationBlockedError`.
2. Cek circuit breaker. Terbuka: lempar `IntegrationUnavailableError('circuit_open')` tanpa memanggil jaringan.
3. Tambah `X-Request-Id` bila `forwardRequestId`, pasang `AbortSignal.timeout`.
4. Panggil `fetch`. Retry hanya bila `idempotent` dan hasilnya galat jaringan, timeout, atau 502/503/504, dengan jeda 200 ms x percobaan.
5. Catat satu baris `outbound_call` (status atau `errorCode`, `attempts`, `durationMs`). URL tidak dicatat penuh; hanya `target` dan `operation`.
6. Perbarui breaker. Status 4xx dari pihak luar **bukan** kegagalan breaker (kredensial salah tidak boleh membuka breaker).

### 4.2 `BriamAdapter`
- `HttpBriamClient` saat ini memanggil `fetchImpl` lewat `this.request`. Adapter memberi `IntegrationClient` sebagai `fetchImpl` lewat konstruktor yang sudah ada (`fetchImpl: FetchLike`), jadi **`HttpBriamClient` tidak perlu diubah**: `new HttpBriamClient(baseUrl, realm, (url, init) => integration.request(url, init, opts))`.
- `opts` ditentukan per operasi. Karena `FetchLike` hanya membawa `(url, init)`, adapter menurunkan `operation` dan `idempotent` dari URL: `/authenticate` = `startLogin`/`completeOtp`, tidak idempoten; `sessions?_action=logout` = `logout`, idempoten; `users?_action=idFromSession` dan `GET users/{id}` = `fetchDisplayName`, idempoten.
- `MockBriamClient` tidak melewati integrasi.

### 4.3 Pemetaan galat
`IntegrationUnavailableError` dan `IntegrationBlockedError` dipetakan oleh `HttpBriamClient` yang ada: blok `catch` di `request()` sudah mengubah semua galat fetch menjadi `BriamUnavailableError('network')`, dan `authService` menjadikannya `Errors.briamUnavailable()` (502). Perilaku ke FE tidak berubah.

### 4.4 Menambah pihak luar baru
1. Daftarkan `IntegrationTarget` (host, timeout) di konfigurasi.
2. Buat adapter yang memanggil `integration.request(...)`.
3. Tidak ada perubahan di gateway, logger, atau rute.

## 5. Perubahan di `app.ts`
```ts
const logger = opts.logger ?? createLogger(env);          // sink dapat disuntik oleh tes
app.use(requestContext());
app.use(accessLog(logger));
app.use(helmet()); ... express.json(...)
app.use('/api', buildRoutes({ ..., logController, logRateLimit }));
app.use(notFoundHandler); app.use(errorHandler(logger));
```
`AppOptions` mendapat `logger?: Logger`. `main()` membuat `FileLogSink`, menjalankan `cleanup()`, dan mencatat `server_start` dan `server_stop`.

## 6. Sisi FE (tahap 1)
- `QAvolution/src/services/gateway.ts` (file baru, tidak menyentuh file yang dilindungi tes preservation):
  - `newRequestId()`: 16 byte acak, base64url.
  - `reportError(event, message, { screen, requestId })`: antre di memori, kirim ke `POST /api/logs`, gagal diam-diam. Berhenti bila antrean > 50.
  - Pesan dibersihkan sebelum kirim: tanpa password, OTP, token.
- Ketika FE nanti memanggil API gateway, ia memasang `X-Request-Id` dan menampilkan `requestId` dari body galat ("Kode referensi: abc123") agar pengguna bisa melaporkannya.
- `BACKEND_URL` perlu ditambahkan ke `constants/config.ts` (hanya menambah export; konstanta yang ada tidak diubah).

## 7. Correctness properties (untuk tes)
1. **Nama file**: untuk setiap `Date` dan zona, nama file cocok `^log-\d{4}-\d{2}-\d{2}\.log$` dan tanggalnya sama dengan tanggal lokal di zona tersebut. Contoh batas: 23:59:59 dan 00:00:00 Asia/Jakarta berada di file berbeda.
2. **Tidak ada rahasia**: untuk request ke `/api/auth/login` dan `/api/auth/otp` dengan password, OTP, dan token acak, tidak ada baris log (dari ketiga sumber) yang memuat nilai-nilai itu.
3. **Allowlist**: `Logger.write` dengan field acak di luar skema menghasilkan baris yang hanya berisi field skema.
4. **Satu baris JSON per entri**: `message` berisi `\n`, `\r`, atau karakter kontrol tidak pernah menghasilkan lebih dari satu baris.
5. **requestId**: header valid dipakai apa adanya; tidak valid diganti; respons selalu memuat `X-Request-Id` yang sama dengan `error.requestId` dan baris log.
6. **Retensi**: `cleanup` hanya menghapus file berpola log yang lebih tua dari batas; file lain (`.env`, `notes.txt`, `log-x.log`) tidak tersentuh.
7. **Login tidak di-retry**: fetch palsu yang selalu timeout dipanggil tepat 1 kali untuk `startLogin`, dan 3 kali untuk `logout`.
8. **Breaker**: setelah N kegagalan beruntun, panggilan berikutnya tidak memanggil fetch; setelah `openMs`, satu panggilan lewat; 401 dari BRIAM tidak menambah hitungan kegagalan.
9. **Tahan gagal tulis**: sink yang melempar tidak mengubah status atau body respons.
10. **Host**: URL ke host di luar `allowedHosts` tidak memanggil fetch.

## 8. Risiko
- `AsyncLocalStorage` dengan Express 5 bekerja, tetapi bila ada middleware yang memutus konteks async, `requestId` hilang di log integrasi. Dicakup tes Property 5.
- Log berisi `path`; pastikan tidak ada rute yang menaruh data sensitif di path.
- Log file lokal tidak aman bila server dipakai bersama. Izin folder `LOG_DIR` perlu dibatasi di server produksi.
