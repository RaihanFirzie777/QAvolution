# Design: Phase 13 Draft Redesign

## Overview

```mermaid
flowchart TD
  IMP[Generate Project] --> ED
  NEW[+ New Project] --> ED[ScenarioEditorScreen]
  ED -->|⋮| OPT[DraftOptionsSheet]
  OPT --> INFO[DraftInfoDialog] --> UDI[store.updateDraftInfo]
  OPT --> DEL[HapusDialog → deleteScenarioProject]
  ED -->|Approve & Continue| AD[ApproveDraftDialog]
  AD -->|Approve & Start| OV[BlockingOverlay + useApproveDraft]
  OV -->|needsReview| CH[ChoiceDialog selisih] --> OV
  OV -->|gagal| ERR[Notice + snackbar di editor]
  OV -->|ok| RUN[Continue Testing, scChoice]
```

## Components and Interfaces

### store/scenario.ts: `updateDraftInfo`

```ts
export type DraftInfoInput = { title: string; confluenceFolderUrl: string; jiraEpicKey: string; jiraTaskKey: string; jiraTaskTitle: string | null };
export function updateDraftInfo(state: AppState, projectId: string, input: DraftInfoInput): Out<Project>;
```
Galat per field (`title`, `confluenceFolderUrl`, `jiraEpicKey`, `jiraTaskKey`, `status`, `projectId`). Judul Task kosong dibuang dari project.

### hooks/useApproveDraft.ts

`{ busy, error, review, run(decision?), decide(decision), dismissReview, clearError }`. Menerima `{ projectId, session, onApproved, onBusyChange?, beforeApprove? }`. Memanggil `approveProjectWithSc`, memetakan alasan penolakan ke teks (`approvalErrorText`), membuka produk bila bukan SC baru atau tertaut, dan menampilkan peringatan Jira setelah `onApproved`. Penanda `setOperationBusy('upload', ...)` dan `onBusyChange` aktif selama proses.

### Komponen baru

- `components/scenario/DraftOptionsSheet.tsx`: `FilterSheetFrame` + dua `SheetActionRow`.
- `components/scenario/DraftInfoDialog.tsx`: `ModalFrame` dengan AppBar, form, dan tombol Simpan.
- `components/scenario/ApproveDraftDialog.tsx`: Modal fade, kartu tengah.
- `components/BlockingOverlay.tsx`: Modal transparan tanpa tutup, spinner.

### ScenarioEditorScreen

Props baru `session`, `onApproved`, `onBusyChange`. `onReview` dihapus. Footer tetap di luar `Content`.

### ScenarioFlow

Step `review` dihapus; `import` membuka `editor`. Editor menerima handler `onApproved` yang sama dengan Review lama dan `onBusyChange` yang mengisi `uploadBusyRef`.

## Correctness Properties

### Property 1: updateDraftInfo hanya mengubah field info

*For any* project Draft dan input valid acak, project hasil sama dengan project awal kecuali `title`, `confluenceFolderUrl`, `jiraEpicKey`, `jiraTaskKey`, `jiraTaskTitle`; test case, run, dan project lain tetap objek yang sama.

**Validates: Requirements 90.3, 90.4**

## Error Handling

Galat approve tampil sebagai Notice danger dan snackbar. Galat form tampil di field. Semua dialog memakai komponen aplikasi, tanpa `Alert.alert`.

## Testing Strategy

Tes unit dan properti untuk `updateDraftInfo`; tes sumber untuk komponen, hook, editor, flow, coachmark, dan i18n.

## Font metadata header (Requirement 97)

Subtitle `AppBar` (`components/ui/index.tsx`) saat ini dirender dengan `<Txt variant="meta">`, yang memakai `font.mono` (IBM Plex Mono). Penggantinya adalah varian `Txt` baru `subtitle`:

```ts
case 'subtitle':
  return { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: c.ink3 };
```

- `TxtVariant` mendapat `'subtitle'`. Kedua cabang render subtitle di `AppBar` (dengan dan tanpa `badge`) memakai `variant="subtitle"`; `numberOfLines` dan `flexShrink` tetap.
- Varian `meta` tidak disentuh (dipakai counter run, footer tabel Defect, catatan grafik, dan lainnya).
- Pemakai subtitle AppBar saat ini: `ScenarioEditorScreen` (metadata Draft), `ScPreviewScreen` (judul SC), `DefectWizard` (judul kelompok). Ketiganya ikut berubah ke sans, sesuai Requirement 97.2.
