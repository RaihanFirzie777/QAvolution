# Implementation Plan: Phase 13 Finalized Project Part 2

## Overview

Data aktivitas dan fungsi murni lebih dulu, lalu animasi sheet, komponen sheet dan Detail, wiring Detail, Continue Testing (fokus, read-only, pencarian, filter), coachmark, README dan verifikasi. Tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, Berkas_Terkunci tidak diubah, tanpa `Alert.alert` baru, tanpa hex. Penomoran dilanjutkan dari Phase 13 Part 1 (terakhir 78.2).

## Tasks

- [x] 79. Data aktivitas dan fungsi murni
  - [x] 79.1 `RunTestCaseResult.updatedAt?`/`updatedBy?`, `saveProjectDraft` mempertahankan field, `sanitizeResultActivity` di rantai `deserialize`.
  - [x] 79.2 `utils/recentActivity.ts` dan tes (Property 1, waktu relatif, stempel, kemurnian).
  - [x] 79.3 `utils/tcFilter.ts` dan tes (Property 2, Property 3, kemurnian).
  - _Requirements: 85.1 sampai 85.6, 87.3_

- [x] 80. Animasi Kerangka_Sheet
  - [x] 80.1 FilterSheetFrame: Modal `none`, fade backdrop, slide sheet, unmount setelah animasi, Reduce Motion, `headerRight`, `hideClose`; SyncConflictSheet memakai pola sama. Perbarui `filterSheetFrame.test`.
  - _Requirements: 88.1 sampai 88.5_

- [x] 81. Komponen sheet Detail
  - [x] 81.1 SheetActionRow, JiraTaskSheet, JiraTestSetSheet, CollaboratorsSheet (CollaboratorMembers), ProjectActionsSheet satu baris + Hapus, `projectActionStates.delete`, kunci i18n. Tes sumber dan pembaruan tes.
  - _Requirements: 83.2 sampai 83.4, 84.1 sampai 84.3_

- [x] 82. ProjectChips, RecentActivityList, TestCasesCard
  - [x] 82.1 Komponen dan Tes_Sumber.
  - _Requirements: 83.1, 85.7, 85.8_

- [x] 83. Sambungkan Detail Project
  - [x] 83.1 Header ⋮, tanpa breadcrumb, Tag status, Continue tunggal, chip dan tiga sheet, Aktivitas_Terbaru atau Kartu_Test_Case, Hapus lewat sheet, `onContinue(projectId, step, tcId?)`. Hapus komponen yang tidak terpakai beserta tes dan kunci. Perbarui tes terkait.
  - _Requirements: 82.1 sampai 82.7, 83.5, 83.6, 84.4_

- [x] 84. Fokus TC dan Mode_Baca
  - [x] 84.1 `focusTcId` di flow, navigator, dan layar; `readOnly` di layar dan RunTestCaseDropdown; stempel aktivitas. Tes sumber.
  - _Requirements: 85.9, 86.1 sampai 86.4_

- [x] 85. Pencarian dan filter Continue Testing
  - [x] 85.1 Header baru, chip filter, daftar terfilter, titik status, teks kosong. Tes sumber.
  - _Requirements: 87.1 sampai 87.6_

- [x] 86. Coachmark
  - [x] 86.1 Langkah `projectDetail` dan `run`, versi tur, teks id dan en (hanya `str_replace`). Perbarui tes coach.
  - _Requirements: 89.1 sampai 89.3_

- [x] 87. README dan verifikasi akhir
  - [x] 87.1 README root dan `QAvolution/README.md`.
  - [x] 87.2 `tsc --noEmit`, jest penuh, dan pemeriksaan batasan.
  - _Requirements: 89.4, 89.5_

## Notes

- Tes properti memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-finalized-project-2, Property N: <judul>`.
- Asersi Tes_Sumber lama diganti asersi setara di task yang mengubah kodenya.
- Berkas coach hanya diubah dengan `str_replace`.
- Pelaksanaan: komponen `TcDropdown` dan `EvidenceDeviceRows` ikut dihapus karena hanya dipakai `RunTcList`. Prop chip Jira bernama `taskKey` (bukan `jiraKey`) agar tes Requirement 104.2 tetap berlaku. Tur `run` diurutkan dari atas ke bawah: progres, pencarian dan chip, TC pertama, Kirim Semua.
