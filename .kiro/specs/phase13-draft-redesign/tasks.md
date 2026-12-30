# Implementation Plan: Phase 13 Draft Redesign

## Overview

Perintah store dulu, lalu header dan sheet editor, hook approve, approve dari editor, hapus layar Review, coachmark, README dan verifikasi. Penomoran dilanjutkan dari Phase 13 Part 2 (terakhir 87).

## Tasks

- [x] 88. Perintah store `updateDraftInfo`
  - [x] 88.1 Fungsi murni, aksi StoreProvider, tes unit dan Property 1.
  - _Requirements: 90.1 sampai 90.4_

- [x] 89. Header editor, Sheet_Opsi_Draft, Form_Info_Draft, tampilan daftar
  - [x] 89.1 AppBar `badge`, subtitle, ⋮, DraftOptionsSheet, DraftInfoDialog, tombol tambah bergaris putus-putus, caret kecil. Tes sumber.
  - _Requirements: 91.1 sampai 91.5, 92.1 sampai 92.5, 93.1, 93.2_

- [x] 90. Hook `useApproveDraft`
  - [x] 90.1 Pindahkan logika approve dari Review ke hook. Tes sumber.
  - _Requirements: 94.7_

- [x] 91. Approve dari editor
  - [x] 91.1 Footer, ApproveDraftDialog, BlockingOverlay, dialog selisih, galat, wiring ScenarioFlow. Tes sumber.
  - _Requirements: 94.1 sampai 94.6_

- [x] 92. Hapus layar Review
  - [x] 92.1 Step `review`, berkas, kunci, dan tes terkait.
  - _Requirements: 95.1, 95.2_

- [x] 93. Coachmark dan teks bantuan
  - [x] 93.1 Tur editor, hapus tur review, versi tur, teks (hanya `str_replace`).
  - _Requirements: 96.1, 96.2_

- [x] 94. README dan verifikasi
  - [x] 94.1 README root dan `QAvolution/README.md`.
  - [x] 94.2 tsc, jest penuh, pemeriksaan batasan.
  - _Requirements: 96.3_

- [x] 95. Font sans-serif untuk metadata header
  - [x] 95.1 Tambah varian `subtitle` di `txtStyle` dan `TxtVariant` (`components/ui/index.tsx`): `font.medium`, 13, lineHeight 18, `c.ink3`. Jangan ubah varian `meta` dan `constants/theme.ts`.
  - [x] 95.2 Ganti `variant="meta"` menjadi `variant="subtitle"` di kedua cabang subtitle `AppBar` (dengan `badge` dan tanpa `badge`).
  - [x] 95.3 Tes sumber di `screens/scenario/__tests__/draftRedesign.test.ts`: varian `subtitle` memakai `font.medium` (bukan `font.mono`), subtitle AppBar tidak lagi memakai `variant="meta"`, varian `meta` tetap `font.mono`. Sesuaikan asersi badge yang ada.
  - [x] 95.4 Jalankan tsc dan jest penuh; perbarui baris `AppBar`/editor di `QAvolution/README.md` bila menyebut gaya subtitle.
  - _Requirements: 97.1 sampai 97.4_

## Task Dependency Graph

```mermaid
flowchart TD
  T88[88 updateDraftInfo] --> T89[89 Header, sheet, form]
  T89 --> T90[90 useApproveDraft]
  T90 --> T91[91 Approve dari editor]
  T91 --> T92[92 Hapus Review]
  T92 --> T93[93 Coachmark]
  T93 --> T94[94 README dan verifikasi]
  T89 --> T95[95 Font metadata header]
  T94 --> T95
```

```json
{
  "waves": [
    { "id": 0, "tasks": ["88.1"] },
    { "id": 1, "tasks": ["89.1"] },
    { "id": 2, "tasks": ["90.1"] },
    { "id": 3, "tasks": ["91.1"] },
    { "id": 4, "tasks": ["92.1"] },
    { "id": 5, "tasks": ["93.1"] },
    { "id": 6, "tasks": ["94.1", "94.2"] },
    { "id": 7, "tasks": ["95.1"] },
    { "id": 8, "tasks": ["95.2"] },
    { "id": 9, "tasks": ["95.3"] },
    { "id": 10, "tasks": ["95.4"] }
  ]
}
```

## Notes

- Tes properti memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-draft-redesign, Property N: <judul>`.
- Asersi Tes_Sumber lama diganti asersi setara.
- Berkas coach hanya diubah dengan `str_replace`.
- Pelaksanaan: layar Review tidak sempat dialihkan ke hook karena langsung dihapus di task 92 (perilaku approve dipindah utuh ke `useApproveDraft`). Backdrop pop-up dan overlay memakai warna tema `c.overlay` (sama dengan dialog lain), jadi tidak ada literal `rgba` baru. `formatProjectHeaderLines` diganti `formatDraftSubtitle`. Kunci `hist.project.delete.a11y` ikut dihapus karena tombol Hapus di editor hilang.
