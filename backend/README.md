# QAvolution Backend

Backend Node.js (Express + TypeScript + TypeORM) untuk aplikasi QAvolution. Berisi kerangka berlapis dan satu alur contoh yang berfungsi: login BRIAM (Personal Number + Password + OTP) dan profil.

> Aplikasi mobile (`../QAvolution`) **belum memakai backend ini**.

## Struktur folder

```
backend/
├── src/
│   ├── config/        # DB connection, JWT secret, environment
│   ├── models/        # entity/table definitions and types
│   ├── dtos/          # request validation + response JSON shapes for React Native
│   ├── repositories/  # CRUD queries using the models
│   ├── services/      # business logic
│   ├── controllers/   # receive API requests, send JSON responses
│   ├── routes/        # URL list (e.g. /api/login, /api/profile)
│   ├── middlewares/   # JWT check & access validation
│   └── app.ts         # main server entry
├── tests/             # Jest + supertest
├── scripts/           # skrip bantu (install, check, smoke test)
└── package.json
```

`app.ts` mengekspor `createApp()` (dipakai tes) dan hanya menjalankan `listen` bila dieksekusi langsung. Tidak ada `server.ts`.

## Alur request

```
HTTP -> routes -> middlewares (rate limit, validate DTO, JWT) -> controllers -> services -> repositories -> models (DB)
```

- **routes**: memetakan URL ke controller dan middleware.
- **controllers**: hanya urusan HTTP (baca input, panggil service, kirim JSON).
- **services**: logika bisnis (alur BRIAM, challenge, sesi, JWT).
- **repositories**: satu-satunya lapisan yang menyentuh database.
- Galat dilempar sebagai `AppError` dan diubah oleh `middlewares/errorHandler.ts` menjadi `{ "error": { "code", "message" } }` (pesan berbahasa Indonesia, tanpa stack trace). `AppError` ada di `config/errors.ts`.

## Setup

Gunakan Node 20+ (di laptop ini: `C:\Users\90187245\nodejs\node-v22.23.4-win-x64`; di PowerShell pakai `npm.cmd`).

```
cd backend
npm.cmd install
copy .env.example .env
```

Edit `.env`:

1. Isi `JWT_SECRET` (wajib, minimal 32 karakter). Server menolak start tanpa itu. Contoh membuat:
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
2. Pilih `DB_TYPE`: `sqlite` (default), `postgres`, atau `mysql`.
   - `sqlite` memakai `sql.js` (JS murni, tanpa modul native), file di `./data/qavolution.sqlite`.
   - `postgres`/`mysql`: isi `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
3. Untuk mencoba tanpa BRIAM asli: `BRIAM_MOCK=true`. Kredensial mode ini didefinisikan di `src/services/mockBriamClient.ts`, tidak ditulis di README.

Variabel lain: `PORT` (3000), `CORS_ORIGINS` (daftar dipisah koma; kosong = CORS mati), `JWT_EXPIRES_IN` (8h), `TRUST_PROXY` (false), `BRIAM_BASE_URL` (https://am.bri.co.id/openam), `BRIAM_REALM` (root), `DB_SYNC`.

> **Catatan migrasi:** `synchronize` hanya aktif bila `DB_SYNC=true` (default `true` untuk sqlite saat development, selain itu `false`). `synchronize` hanya cocok untuk development; **gantilah dengan migrasi TypeORM** sebelum dipakai di produksi.

## Skrip

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server dev dengan `tsx watch` |
| `npm run build` | Kompilasi `tsc` ke `dist/` |
| `npm start` | Jalankan `dist/app.js` |
| `npm test` | Jest + supertest (BRIAM dipalsukan, DB sql.js di memori) |
| `npm run typecheck` | `tsc --noEmit` |
| `node scripts/smoke.js` | Smoke test: jalankan server dengan `.env` sementara (mock), uji alur lengkap, lalu hapus `.env` |

Task VS Code: "Backend: dev server", "Backend: tests", "Backend: typecheck".

## Endpoint

Semua di bawah prefix `/api`. Endpoint `/api/auth/*` dibatasi 10 request/menit per IP. Body JSON maksimal 100 kb.

| Method | Path | Auth | Keterangan |
|---|---|---|---|
| GET | `/api/health` | - | `{ "status": "ok" }` |
| POST | `/api/auth/login` | - | Personal Number + Password, mengembalikan `challengeId` |
| POST | `/api/auth/otp` | - | Selesaikan BRIAM dengan OTP, mengembalikan JWT |
| GET | `/api/profile` | Bearer | Profil pengguna |
| POST | `/api/auth/logout` | Bearer | Logout BRIAM (best effort), cabut sesi, 204 |

### POST /api/auth/login

```json
{ "personalNumber": "<personal number>", "password": "<password>" }
```
Respons 200 (challenge berlaku 5 menit dan hanya sekali pakai; `authId` OpenAM tidak dikirim ke klien):
```json
{ "challengeId": "3b241101-e2bb-4255-8caf-4136c566a962", "next": "otp" }
```

### POST /api/auth/otp

```json
{ "challengeId": "<challengeId dari /api/auth/login>", "otp": "<otp 6 digit>" }
```
Respons 200:
```json
{
  "accessToken": "<JWT HS256, sub=userId, sid=sessionId>",
  "expiresIn": 28800,
  "user": { "id": "<uuid>", "personalNumber": "<personal number>", "displayName": "<nama>" }
}
```

### GET /api/profile

Header `Authorization: Bearer <accessToken>`. Respons 200:
```json
{ "id": "<uuid>", "personalNumber": "<personal number>", "displayName": "<nama>", "lastLoginAt": "<waktu ISO 8601>" }
```

### POST /api/auth/logout

Header `Authorization: Bearer <accessToken>`. Respons 204 tanpa body. Token yang sama langsung tidak berlaku lagi.

### Format galat

```json
{ "error": { "code": "INVALID_CREDENTIALS", "message": "Personal Number, Password, atau OTP salah." } }
```

| Status | code | Kapan |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body tidak sesuai DTO / JSON rusak |
| 401 | `INVALID_CREDENTIALS` | Personal Number, Password, atau OTP salah |
| 401 | `CHALLENGE_INVALID` | `challengeId` kedaluwarsa, sudah dipakai, atau tidak dikenal |
| 401 | `SESSION_INVALID` | Token hilang/salah/kedaluwarsa, atau sesi sudah di-logout |
| 429 | `TOO_MANY_REQUESTS` | Melebihi batas rate limit |
| 502 | `BRIAM_UNAVAILABLE` | BRIAM tidak terjangkau / respons tidak dikenali |

## Catatan

- **Token BRIAM hanya disimpan di server** (tabel `sessions`, kolom `briamToken`). Klien hanya menerima JWT milik backend; token BRIAM dan password tidak pernah dikirim balik atau dicatat di log.
- Challenge login disimpan di memori proses (satu instans). Untuk beberapa instans, pindahkan ke Redis/DB.
- Agar HP bisa menjangkau backend: pakai IP LAN laptop (mis. `http://192.168.x.x:3000`, pastikan firewall mengizinkan port 3000), atau lewat USB: `adb reverse tcp:3000 tcp:3000` lalu akses `http://localhost:3000` dari HP.
- Postgres dan MySQL belum diuji terhadap server sungguhan; hanya sqlite (sql.js) yang diuji.
