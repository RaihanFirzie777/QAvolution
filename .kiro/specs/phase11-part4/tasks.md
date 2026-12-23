# Implementation Plan: Phase 11 Part 4, FAB Workspace, SQA Generate, dan coachmark Pusat Bantuan

## Overview

Menambah FAB di tab Workspace (Doc Trasher dan SQA Generate), memindahkan Doc Trasher dari Profile, membangun SQA Generate (Epic, Test Set, dan Test Jira dari halaman SC, ditulis balik ke halaman, lalu pilihan membuat project), dan melengkapi coachmark Pusat Bantuan. Logika murni dan klien dikerjakan dan diuji lebih dulu. Semua kode di `QAvolution/src`. Tanpa paket baru. `STATE_VERSION` tetap 2. Jangan ubah `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, dan `package.json`. Setiap task selesai dengan `tsc --noEmit` bersih dan jest suite terkait lulus; jest penuh hanya di task 38.1.

## Tasks

- [x] 34. FAB Workspace dan pemindahan Doc Trasher
  - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 29.3_
  - [x] 34.1 Buat `components/WorkspaceFab.tsx`: tombol bulat di kanan bawah (`position: absolute` di dalam area Workspace, di atas tab bar), Menu_FAB inline (bukan Modal) berisi item "Doc Trasher" dan "SQA Generate" dengan `CoachTarget` `ws.fab`, `ws.fabTrasher`, dan `ws.fabSqa`, penutup transparan, back sistem lewat `useBackClosable`, dan zIndex di bawah overlay coachmark (9999). Logika buka dan tutup menu murni di util kecil. Ubah `screens/WorkspaceScreen.tsx`: state `trasherOpen` dan `sqaOpen` dengan `useBackClosable` (sebelum return bersyarat), render `DocTrasherScreen` sebagai sub-layar seperti pola Profile, sembunyikan FAB saat sub-layar atau Detail project terbuka; untuk `sqaOpen` siapkan state dan prop saja (layar dibuat di task 36.3). Hapus `DocTrasherMenuCard`, `trasherOpen`, dan `CoachTarget prof.trasher` dari `screens/ProfileScreen.tsx`; hapus `prof.trasher` dari tur lengkap dan "Fitur baru" Profile di `constants/coachSteps.ts` (tur "Fitur baru" tetap 3 langkah, mis. Pusat Bantuan, PAT Confluence, PAT Jira; tur lengkap 3 sampai 4 langkah) dan sesuaikan kunci `coach.profil.*`. Sesuaikan teks `help.trasher.*`, `coach.*`, dan teks lain yang menyebut Doc Trasher di Profile. Locale id dan en kunci identik (tambahkan kunci ke berkas locale yang sudah ada; jangan membuat berkas locale baru dan jangan mengubah `i18n/messages.ts` di task ini). Tes sumber dan murni: FAB ada di Workspace, buka dan tutup menu, back, dua handler, Profile tanpa Doc Trasher, tur Profile tanpa `prof.trasher`, parity kunci.
    - _Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 29.3_

- [x] 35. Pembuatan Epic Jira
  - _Requirements: 26.1, 26.2, 26.3, 26.4_
  - [x] 35.1 Tambahkan `createEpic({ projectKey, summary, workingMonths })` di `services/jiraClient.ts` (antarmuka `JiraClient` dan implementasi): validasi project key (`^[A-Z][A-Z0-9_]{1,29}$`, tidak valid ditolak tanpa request), cari id issue type Epic (`listIssueTypes` atau createmeta), baca field wajib dari createmeta (`/rest/api/2/issue/createmeta/{projectKey}/issuetypes/{issueTypeId}`, cadangan `/rest/api/2/issue/createmeta?projectKeys=...&issuetypeNames=Epic&expand=projects.issuetypes.fields`), isi summary, Epic Name (id field dari createmeta atau `listFields` dengan nama "Epic Name"), dan Working Months (`JIRA_WORKING_MONTHS_FIELD`, bentuk `{ value }`) bila wajib, lalu `POST /rest/api/2/issue`. Field wajib lain yang tidak bisa diisi membuat createEpic gagal tanpa request tulis dengan pesan yang menyebut nama field. Project tidak ditemukan dan tipe Epic tidak tersedia menghasilkan pesan jelas. Pakai ulang pola `getJson`, `postJson`, `fail`, dan `JIRA_CLIENT_MESSAGES`; pesan tidak memuat PAT. Task ini boleh menambah terjemahan pesan baru ke `i18n/messages.ts`. Tes dengan fetch palsu: sukses, field wajib tambahan, endpoint createmeta baru gagal lalu cadangan, 400, 401/403, 404 project, respons rusak, dan project key tidak valid tanpa request.
    - _Requirements: 26.1, 26.2, 26.3, 26.4_

- [x] 36. SQA Generate
  - _Requirements: 27.1, 27.2, 27.3, 27.4, 27.5, 27.6, 27.7, 28.1, 28.2, 28.3, 28.4_
  - [x] 36.1 Buat logika murni `utils/sqaGenerate.ts`: `suggestProjectKey(productId, now)` dari konstanta kode produk baru di `constants/config.ts` (`SQA_PROJECT_CODE_BY_PRODUCT`: brimo `BRIMO`, qita `QITA`, brilinkmobile `BRILINK`; produk tanpa kode menghasilkan string kosong), validasi Project_Key_SQA dan link SC_Page, judul Epic dari judul halaman tanpa awalan "SC - ", deteksi Halaman_Ber_SQA (minimal satu TC punya `jiraKey` atau `qav.meta` berisi key Test Set), penolakan halaman tanpa TC, dan pemetaan TC halaman (`ParsedScTc`) ke input Test (`JiraTestCaseInput`, dengan Working Months dari `workingMonthsLabel`). Pesan memakai kunci i18n di berkas locale baru `i18n/locales/sqa.ts` (prefix `sqa.`, id dan en identik) yang didaftarkan di `i18n/locales/index.ts`; jangan mengubah `i18n/messages.ts` dan berkas locale lain di task ini. Tes properti fast-check (validasi, saran key, pemetaan) dan contoh (BRImo 2026 menjadi `SQABRIMO26`, halaman ber-SQA ditolak, halaman tanpa TC ditolak).
    - _Requirements: 27.1, 27.2, 27.3_
  - [x] 36.2 Buat orkestrator `services/sqaGenerate.ts` dan aksi store `generateSqaFromScPage` di `store/StoreProvider.tsx` (deps dari `makePublishDeps(session, ...)` dan klien Jira dengan PAT tersimpan): baca halaman dengan `readScPageByLink` dan `qav.meta`, terapkan aturan task 36.1, lalu createEpic, createTestSet (`TS - <judul>`), linkIssueToEpic, createTestIssue per TC (callback per Test), tulis Jira macro per TC ke SC_Page dengan `patchJiraMacrosInScBody` memakai mekanisme versi dan percobaan ulang yang ada, lalu tulis key Epic, Test Set, dan Test ke `qav.meta`. Hasil berstruktur: langkah selesai, key yang sudah dibuat, langkah gagal dan pesannya. Masukan `resume` memakai key yang sudah dibuat agar "Coba lagi" tidak menggandakan Epic, Test Set, atau Test. PAT Jira kosong ditolak tanpa request. Tes dengan klien Jira dan Confluence palsu: jalur sukses, gagal di tiap langkah, coba lagi tanpa duplikasi, halaman ber-SQA ditolak tanpa tulis, tanpa PAT, dan isi TC selain sel Jira tidak berubah.
    - _Depends on: 35.1, 36.1_
    - _Requirements: 27.2, 27.3, 27.4, 27.5, 27.6, 27.7_
  - [x] 36.3 Buat `screens/SqaGenerateScreen.tsx` dan sambungkan ke FAB lewat state `sqaOpen` di `WorkspaceScreen`: kolom link SC_Page dengan tombol Tempel, kolom Project_Key_SQA (terisi otomatis, dapat diubah), pilihan produk (bawaan produk aktif), tombol Generate, progres per langkah, pesan galat per kasus (PAT Jira atau Confluence belum diisi, halaman ber-SQA, gagal di langkah tertentu dengan tombol "Coba lagi"), dan ringkasan hasil (key Epic, key Test Set, jumlah Test, tautan Jira) dengan tombol "Buat project di Workspace" dan "Selesai (Jira saja)". Perluas `createProjectFromSharedPage` di `store/scenarioSharedImport.ts` (dan wrapper StoreProvider) agar mode pembuat menerima `jiraEpicKey`, `jiraTestSetKey`, `jiraTestKeys` (dari key Jira per TC), `jiraTestSetLinked` true, dan `jiraScPagePatched` true; project dengan `scPage.pageId` sama dibuka dan tidak digandakan. Back sistem kembali ke Workspace. Locale di `i18n/locales/sqa.ts` id dan en identik. Tanpa `Alert.alert` (pakai ConfirmDialog/useConfirmDialog bila perlu). Tes sumber dan murni: kolom dan tombol, state progres dan coba lagi, dua tombol hasil, store tanpa duplikasi dan dengan key Jira.
    - _Depends on: 34.1, 36.2_
    - _Requirements: 27.1, 27.5, 27.6, 28.1, 28.2, 28.3, 28.4_

- [x] 37. Coachmark FAB, SQA Generate, dan Pusat Bantuan
  - _Requirements: 29.1, 29.2, 29.4, 29.5, 30.1, 30.2, 30.3_
  - [x] 37.1 Coachmark FAB dan SQA Generate di `constants/coachSteps.ts`, `utils/coachmark.ts`, dan `i18n/locales/coachmark.ts`: tur lengkap Workspace memuat `ws.fab` (3 sampai 4 langkah, tanpa membuka menu); tur mini Menu_FAB dengan lingkup `workspace.fab` (penanda `qavolution.coach.workspace.fab.v1`, pola sama dengan tur menu "+ New Project": `registerCoachActions` openMenu/closeMenu di lingkup itu, mulai sekali saat menu terbuka karena ketukan user, menyorot `ws.fabTrasher` dan `ws.fabSqa`, FAB dan item tidak merespons ketukan selama tur, menu tertutup saat selesai, dilewati, atau back); tur mini layar `sqaGenerate` (3 langkah: link SC_Page, Project_Key_SQA, tombol Generate) lewat `useScreenTour` di `SqaGenerateScreen` (id baru di `SCREEN_TOUR_IDS`). Teks langkah id dan en identik. Perbarui tes `coachSteps`, `coachTargets`, `coachWhatsNew`, `coachActions` (penanda tidak bentrok, target terpasang, aturan jumlah langkah).
    - _Depends on: 36.3_
    - _Requirements: 29.1, 29.2, 29.4, 29.5_
  - [x] 37.2 Pusat Bantuan: tambah bagian `sqa` di `constants/help.ts` dan `i18n/locales/help.ts` (fungsi, syarat halaman, dua pilihan hasil; id dan en identik). Pasang sasaran coachmark untuk setiap bagian di `screens/HelpCenterScreen.tsx` (`COACH_ID_OF_SECTION`). Dua tur mini berurutan: `help` (lima bagian pertama) dan `helpMore` (bagian sisanya), id baru `helpMore` di `SCREEN_TOUR_IDS` dengan penanda sendiri; `helpMore` mulai setelah tur `help` selesai atau dilewati pada pembukaan yang sama, atau saat layar dibuka bila `help` sudah pernah dilihat; tur tetap tidak mulai saat dialog, overlay, atau banner terbuka. Ubah aturan jumlah langkah: maksimum 5 untuk tur `help` dan `helpMore`, tur lain tetap 3 sampai 4 (maksimum 6 untuk tur lengkap Dashboard tetap). Teks langkah id dan en identik. Perbarui tes `coachSteps`, `coachTargets`, `coachWhatsNew`, dan `helpCenter`.
    - _Depends on: 37.1_
    - _Requirements: 30.1, 30.2, 30.3_

- [x] 38. Verifikasi akhir Part 4
  - _Requirements: 25.4, 28.2_
  - [x] 38.1 Jalankan `tsc --noEmit` dan jest penuh, pastikan `preservation.test.ts` lulus, `STATE_VERSION` tetap 2, berkas terkunci (`constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`) dan `package.json` tidak diubah oleh Part 4 (tanpa paket baru), tanpa `Alert.alert` di berkas baru, tidak ada berkas sementara di repo, dan tidak ada identifier rusak (mis. `wieth`, `eashboare`, `voie`, `targetIe`). Perbaiki kegagalan seminimal mungkin.
    - _Depends on: 37.2_
    - _Requirements: 25.4, 28.2_

## Notes

- Tidak ada backend. Halaman SC Confluence dan properti halamannya tetap satu-satunya sumber data bersama.
- Tulis dan ubah berkas hanya lewat alat edit berkas, bukan PowerShell (pernah merusak teks). Setelah menulis, baca ulang bagian yang diubah.
- Terminal sering tanpa output: jalankan node lewat path lengkap `C:\Users\90187245\nodejs\node-v22.23.4-win-x64\node.exe`, arahkan keluaran ke `$env:TEMP`, baca dengan alat baca berkas, lalu hapus. Jest pakai `--forceExit`, satu proses sekali jalan. Jangan pakai kata `help` sebagai pola jest (dianggap perintah bantuan); pakai pola seperti `helpCenter`.
- Git root ada di `C:\Project_Hackathon_Kiro` (`git -C C:\Project_Hackathon_Kiro`).
- Pembuatan Epic belum diuji terhadap Jira sungguhan. Build APK dan uji perangkat dikerjakan user.

## Task Dependency Graph
```json
{
  "waves": [
    { "id": 0, "tasks": ["34.1", "35.1", "36.1"] },
    { "id": 1, "tasks": ["36.2"] },
    { "id": 2, "tasks": ["36.3"] },
    { "id": 3, "tasks": ["37.1"] },
    { "id": 4, "tasks": ["37.2"] },
    { "id": 5, "tasks": ["38.1"] }
  ]
}
```
