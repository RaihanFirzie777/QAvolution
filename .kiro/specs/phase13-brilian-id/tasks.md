# Implementation Plan: Phase 13 BRIlian ID

## Overview

Label Kamus_UI dulu (107), lalu pesan error service lewat `localizeId` dan pesan Confluence (108) dengan checkpoint, lalu README dan verifikasi akhir (109). Penomoran melanjutkan Phase 13 Dashboard Redesign (task terakhir 106, Requirement terakhir 108). Semua path relatif terhadap `QAvolution/src` kecuali README. Semua sub-task wajib.

## Tasks

- [x] 107. Label Kamus_UI BRIlian ID
  - [x] 107.1 Buat `i18n/__tests__/brilianId.labels.test.ts`: nilai id/en persis untuk `auth.subtitle`, `auth.demo.title`, `prof.defaultName`, `prof.sessionActive`, `logout.message`, `gate.title`, `gate.askPassword`, `gate.password`, `help.start.1.h`, `help.start.1.b` sesuai Requirement 109.1; `coach.screen.help.1.body` id memuat "login BRIlian ID" dan en memuat "BRIlian ID login"; tidak ada nilai `DICT` (semua namespace, id dan en) yang memuat "BRIAM"; `gate.password` en sama dengan "Password"; `{purpose}` ada di `gate.askPassword` kedua bahasa; set kunci id dan en identik untuk prefiks `auth.`, `prof.`, `logout.`, `gate.`, `help.`, `coach.`.
    - _Requirements: 109.1, 109.2, 109.3, 109.4_
  - [x] 107.2 Ubah nilai di `i18n/locales/auth.ts`, `i18n/locales/profile.ts`, `i18n/locales/help.ts` sesuai Requirement 109.1, dan `i18n/locales/coachmark.ts` hanya dengan `str_replace` pada teks `coach.screen.help.1.body` (target dan versi tur tetap). Jalankan tes 107.1 dan tes i18n, help, coach yang ada; ganti asersi lama yang usang dengan asersi setara.
    - _Requirements: 109.1, 109.2, 109.3, 109.4, 109.5_

- [x] 108. Pesan error service BRIlian ID
  - [x] 108.1 Buat `i18n/__tests__/messages.brilianId.test.ts`: `localizeId` memetakan tiga Pesan_Briam ke versi BRIlian ID; `translateMessage` tiga Pesan_Briam menghasilkan teks en baru; `CONFLUENCE_MESSAGES.ssoRejected` dan `PUBLISH_MESSAGES.ssoRejectedHint` memuat "BRIlian ID" dan tidak memuat "BRIAM", dan `translateMessage` keduanya menghasilkan teks en baru; tidak ada hasil `KNOWN_MESSAGES.map(translateMessage)` yang memuat "BRIAM"; sumber `i18n/I18nProvider.tsx` memuat `localizeId(` di provider dan nilai bawaan; sumber `services/briam.ts` masih memuat tiga Pesan_Briam. Tes properti fast-check `numRuns` ≥ 100 dengan tag `// Feature: phase13-brilian-id, Property 1: localizeId identitas untuk teks tanpa BRIAM`: string acak tanpa "BRIAM" → `localizeId(s) === s`; tiap kunci `ID_EXACT` (lewat tiga Pesan_Briam) → hasil tanpa "BRIAM" dan memuat "BRIlian ID".
    - **Property 1: localizeId identitas untuk teks tanpa BRIAM**
    - **Validates: Requirements 110.1, 110.2, 110.3, 110.4, 110.5, 110.6, 110.7**
  - [x] 108.2 Tambah `ID_EXACT` dan `export function localizeId` di `i18n/messages.ts` (komentar: `services/briam.ts` terkunci); ganti nilai en `EXACT` untuk tiga Pesan_Briam; ganti kunci dan nilai en dua pesan SSO Confluence ke teks sumber baru; ubah `tm` di `i18n/I18nProvider.tsx` (provider dan nilai bawaan konteks) memakai `localizeId`; ubah `services/confluence.ts` `ssoRejected` dan `services/confluencePublish.ts` `ssoRejectedHint` serta detail izin bawaan sesuai Requirement 110.5. Ganti tes lama yang mengharapkan teks lama atau `tm` id apa adanya dengan asersi setara.
    - _Requirements: 110.1, 110.2, 110.3, 110.4, 110.5, 110.6, 110.7_
  - [x] 108.3 Checkpoint: jalankan `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`; pastikan lulus, tanyakan user bila ada pertanyaan.
    - _Requirements: 111.3_

- [x] 109. README dan verifikasi akhir
  - [x] 109.1 `QAvolution/README.md`: baris `src/screens/LoginScreen.tsx` menjadi "Login BRIlian ID (Personal Number, password, OTP).". README root (`c:\Project_Hackathon_Kiro\README.md`): tambah baris "13 (BRIlian ID)" sesudah "13 (Dashboard Redesign)" (teks BRIAM yang terlihat pengguna diganti BRIlian ID; pesan `briam.ts` diganti saat tampil lewat `tm`/`localizeId`; nama kode tetap; tanpa paket baru).
    - _Requirements: 111.1_
  - [x] 109.2 Verifikasi akhir di `QAvolution`: `npx tsc --noEmit`; `npx jest --watchAll=false`; `git diff --stat` kosong untuk `src/services/briam.ts`, `src/screens/LoginScreen.tsx`, `src/constants/theme.ts`, `src/utils/tokenStorage.ts`, dan `package*.json`; `app.json` hanya berbeda di `versionCode`; tes preservation lulus; `STATE_VERSION` tetap 2; grep "BRIAM" di `src/i18n/locales` kosong; target coach dan versi tur tidak berubah; grep salah ketik `wieth|eashboare|voie|targetIe` di berkas yang diubah; hapus berkas TEMP.
    - _Requirements: 109.3, 109.5, 110.7, 111.2, 111.3_

## Notes

- `i18n/messages.ts`, `i18n/I18nProvider.tsx`, `services/confluence.ts`, `services/confluencePublish.ts` hanya disentuh 108.2. Berkas locale hanya disentuh 107.2. Task dijalankan berurutan.
- Tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, tanpa hex/rgba baru, tanpa `Alert.alert` baru. `versionCode` di `app.json` jangan disentuh.
