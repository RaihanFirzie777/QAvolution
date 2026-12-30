# Design Document: Phase 13 Creator Sync

## Overview

Fase ini memperluas sinkronisasi hasil dari halaman SC ke Pembuat, menambah tarik-turun di Detail Project, dan menghapus tombol "Cek sinkronisasi". Tidak ada paket baru, perubahan native, atau field persisten baru: `STATE_VERSION` tetap 2 dan `scSync` dipakai ulang. Semua path relatif terhadap `QAvolution/src`.

## Temuan

- `store/sharedSyncEngine.ts` `syncSharedProject(projectId, deps)` membaca halaman SC dan menjalankan `planSync` (`utils/sharedSync.ts`) atas hasil lokal, hasil halaman, dan basis `scSync.baseResults`. Ia mensyaratkan `scShared === true`, `scPage.pageId`, dan status bukan Completed (diperiksa sebelum dan sesudah pembacaan).
- Hasil lokal dibaca hanya dari `project.draftResults`. TC tanpa entri basis diperlakukan basis = hasil lokal saat ini, sehingga hasil halaman langsung diterapkan pada sinkronisasi pertama. Untuk Pembuat ini tidak aman: hasil yang belum terkirim bisa tertimpa.
- Mesin juga menerapkan patch isi (`applyRemoteContent`) untuk proyek Approved dan menyegarkan Kolaborator tiap putaran sukses (`refreshProjectCollaborators` lewat `deps.setCollaborators`).
- `hooks/useSharedSync.ts`: `eligible` mensyaratkan `scShared === true`, `scPage.pageId`, bukan Completed. Memakai `createSyncScheduler` (`utils/syncScheduler.ts`: 30 dtk, mundur 60/120/300 dtk, AppState, satu permintaan sekali waktu). `checkNow(): Promise<void>` tanpa hasil.
- `utils/sharedSyncView.ts`: `showSyncBar(project)` = `scShared === true && status !== 'Completed'`; `syncBarView` mengembalikan `{textKey, textParams?, tone, detailKey?, checkDisabled}`.
- `components/SharedSyncBar.tsx` memuat status, tombol `sc.sync.check`, dan banner konflik yang membuka `SyncConflictSheet`. Dipakai di `ProjectDetailScreen` dan `ScenarioRunScreen` (`syncLinked = showSyncBar(project)`).
- `hooks/useCollaboratorRefresh.ts` membaca Kolaborator sekali saat dibuka (`shouldRefreshCollaboratorsOnOpen` di `utils/collaborators.ts`). `components/__tests__/collaboratorList.test.ts` menegaskan hook tanpa timer.
- `store/projectProgress.ts` `savedResultsOf(state, projectId)` mengembalikan `draftResults` bila terdefinisi, jika tidak hasil run terbaru. `store/scenario.ts` `applyRemoteResults` menulis ke `draftResults`; harus dicek perilakunya saat `draftResults` belum terdefinisi.
- `ProjectDetailScreen` memakai `<Content {...coachScroll}>` (ScrollView yang meneruskan props, sehingga `refreshControl` bekerja). `useCollabInboxApi().refresh()` tidak pernah menolak. `store.refreshCollaborators` mengembalikan `CollabRefreshOutcome` (`{ok:true,...}` atau `{ok:false, reason, message}`); `SyncOutcome` serupa dan `reason` bisa `'skipped'`.

## Architecture

```mermaid
flowchart TD
  P[project] --> R{syncRole}
  R -->|linked| L[Mesin: hasil + patch isi]
  R -->|creator| C[Mesin: hanya hasil, tanpa applyRemoteContent]
  R -->|null| N[tidak ada sinkronisasi]
  L --> M[planSync tiga arah]
  C --> M
  M --> A[applyRemoteResults / conflicts]
  C --> K[setCollaborators tiap putaran]
```

```mermaid
sequenceDiagram
  participant U as Pengguna
  participant D as ProjectDetailScreen
  participant S as useSharedSync
  participant K as useCollaboratorRefresh
  participant I as useCollabInboxApi
  U->>D: tarik ke bawah
  D->>D: cek guard ref
  par Promise.all
    D->>S: refreshNow()
    D->>K: refreshNow()
    D->>I: refresh()
  end
  D->>D: pullRefreshResult(outcomes)
  D-->>U: snackbar refreshDone / refreshFailed
```

## Components and Interfaces

### `syncRole` (`utils/sharedSyncView.ts`, fungsi murni)

```ts
export type SyncRole = 'linked' | 'creator';
export function syncRole(project: Project): SyncRole | null;
```

Aturan: tanpa `scPage.pageId` atau Completed ⇒ `null`; `scShared === true` ⇒ `'linked'`; selain itu `shareCode !== undefined || collaborators !== undefined` ⇒ `'creator'`; selain itu `null`. `showSyncBar(project)` = `syncRole(project) !== null`. `useSharedSync` memakai `syncRole(project) !== null` sebagai `eligible`.

### Mesin_Sinkronisasi (`store/sharedSyncEngine.ts`)

- Mengambil `role = syncRole(project)`; `null` ⇒ hasil `skipped` seperti sebelumnya. Pemeriksaan sebelum dan sesudah pembacaan memakai `syncRole` sehingga Completed membatalkan penerapan.
- Hasil lokal dibaca lewat `savedResultsOf(state, projectId)` untuk kedua peran (untuk linked yang `draftResults`-nya terdefinisi hasilnya identik).
- Untuk `'creator'`: TC tanpa entri basis dan hasil lokal ≠ hasil halaman masuk `conflicts` (hasil lokal tidak diubah); hasil sama dicatat sebagai basis; TC dengan basis memakai `planSync` normal. `applyRemoteContent` dilewati dan `contentDiffs` kosong.
- Untuk `'linked'`: perilaku tidak berubah.
- Tiap putaran sukses tetap memanggil `deps.setCollaborators`.

### `applyRemoteResults` (`store/scenario.ts`)

Bila `draftResults` belum terdefinisi, bangun daftar lengkap dari `savedResultsOf` lebih dulu, lalu terapkan hasil jarak jauh. Penerapan idempoten.

### `resolveSyncConflict`

Dipakai ulang tanpa perubahan kontrak; pilihan `'local'` dan `'remote'` untuk Pembuat dicakup tes, termasuk `sendLocalTcIds`.

### `SharedSyncBar` dan `syncBarView`

Tombol dan `checkDisabled` dihapus, kunci `sc.sync.check` dihapus dari id dan en. Status dan banner konflik tetap. `syncBarView` mengembalikan `{textKey, textParams?, tone, detailKey?}`.

### Hook

```ts
// hooks/useSharedSync.ts
refreshNow(): Promise<SyncOutcome | null>; // await checkNow(); kembalikan outcome terakhir dari ref; null bila tidak eligible
// hooks/useCollaboratorRefresh.ts
refreshNow(): Promise<CollabRefreshOutcome | null>; // null bila tidak eligible; tetap tanpa timer
```

`shouldRefreshCollaboratorsOnOpen`: Pembuat true hanya bila Completed dengan `shareCode`/`collaborators`; linked hanya bila Completed.

### `utils/detailRefresh.ts`

```ts
export type PullOutcome = { ok: true } | { ok: false; reason?: string; message: string } | null;
export function pullRefreshResult(outcomes: PullOutcome[]): { ok: true } | { ok: false; message: string };
```

`null` dan `reason === 'skipped'` diabaikan; kegagalan pertama menentukan `message`.

### `ProjectDetailScreen`

`RefreshControl` pada `<Content>` dengan `colors={[c.brand]}`, `tintColor={c.brand}`, `progressBackgroundColor` dari tema. Handler memakai ref guard, `Promise.all([sync.refreshNow(), collab.refreshNow(), inbox.refresh()])`, lalu snackbar `ws.detail.refreshDone` atau `ws.detail.refreshFailed` (pesan lewat `tm()`) bila `mountedRef.current`. Semua hook dipanggil sebelum `if (previewOpen)` dan `if (!project)`. Kunci baru `ws.detail.refreshDone` dan `ws.detail.refreshFailed` di `i18n/locales/workspace.ts` (di samping kunci `ws.detail.*` lain; `projectDetail.ts` hanya untuk kunci `pd.`), identik id/en.

## Data Models

Tidak ada field persisten baru. `scSync.baseResults` dipakai ulang. Tipe baru hanya `SyncRole` dan `PullOutcome` (tidak dipersistenkan).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: syncRole eksklusif

*For any* project, `syncRole` bernilai `null` bila project Completed atau tanpa `scPage.pageId`; bernilai `'linked'` hanya bila `scShared === true`; dan bernilai `'creator'` hanya bila `scShared` bukan `true` dan `shareCode` atau `collaborators` terdefinisi.

**Validates: Requirements 116.1, 116.2, 116.3**

### Property 2: sinkronisasi pertama Pembuat tidak menimpa

*For any* hasil lokal dan hasil halaman acak dengan basis kosong, sesudah sinkronisasi Pembuat, hasil lokal yang berbeda dari halaman tetap tidak berubah dan tercantum di `conflicts`, dan hasil yang sama dengan halaman tercatat sebagai basis.

**Validates: Requirements 117.4, 117.5, 117.12**

### Property 3: pullRefreshResult

*For any* daftar outcome, `ok === false` jika dan hanya jika ada paling sedikit satu outcome gagal dengan `reason` bukan `'skipped'`, dan `message` sama dengan pesan kegagalan pertama itu.

**Validates: Requirements 119.7**

## Error Handling

- Pembacaan halaman gagal: outcome gagal dengan pesan; tidak ada hasil diubah. Hasil lokal Pembuat tidak pernah ditimpa tanpa pilihan pengguna.
- Project berubah menjadi Completed di tengah pembacaan: penerapan dibatalkan.
- Salah satu dari tiga refresh gagal: snackbar gagal dengan pesan pertama; spinner tetap berhenti (`finally`).
- Layar ditutup saat refresh: tidak ada snackbar (`mountedRef`).
- Tarik berulang saat sedang berjalan: diabaikan oleh ref guard.

## Testing Strategy

- PBT (fast-check, `numRuns` ≥ 100, tag `// Feature: phase13-creator-sync, Property N: ...`) untuk Property 1 (generator project acak), Property 2 (mesin dengan klien Confluence palsu atau `planSync` murni), dan Property 3 (daftar outcome acak). Satu tes properti per properti.
- Tes contoh: tabel `syncRole`; mesin Pembuat dengan klien palsu (hasil dari halaman setelah basis diterapkan, sinkronisasi pertama berbeda jadi konflik, isi TC tidak berubah, hasil hanya di run terbaca benar, linked tidak berubah); `applyRemoteResults` dengan `draftResults` belum terdefinisi dan idempotensi; `resolveSyncConflict` `'local'`/`'remote'` termasuk `sendLocalTcIds`; `shouldRefreshCollaboratorsOnOpen`; `collaboratorList.test.ts` tetap tanpa timer.
- Tes sumber UI (tanpa PBT, karena render UI): Bilah_Sinkronisasi tanpa tombol dan `checkNow`; Detail Project memuat `refreshControl` pada `Content`, warna tema, `Promise.all` tiga refresh, ref guard, snackbar dua kunci, `mountedRef`, tanpa hex/rgba dan `Alert.alert`; kunci i18n id/en identik tanpa kunci yatim.
- Checkpoint: `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`.
