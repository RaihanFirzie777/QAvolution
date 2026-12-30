# Design Document: Phase 13 Finalized Project Part 2

## Overview

Detail Project diringkas (⋮ di header, tombol Continue tunggal, chip dengan bottom sheet, Recent Activity atau Kartu Test Case). Continue Testing mendapat pencarian, filter status, fokus TC, dan Mode_Baca. Kerangka_Sheet memakai animasi fade untuk backdrop dan slide untuk sheet. Semua jalur relatif terhadap `QAvolution/src`.

### Keputusan desain utama

| Keputusan | Alasan |
|---|---|
| Waktu aktivitas disimpan sebagai field opsional di `RunTestCaseResult` | Tidak perlu `STATE_VERSION` baru; validator lama sudah mengabaikan field lain; field rusak dibuang per entri. |
| Data lama memakai `capturedAt` evidence terbaru | Memberi isi awal Recent Activity tanpa migrasi. |
| Hasil dari halaman SC tidak diberi stempel | Bukan aksi user di HP ini. |
| Kerangka_Sheet mengelola `mounted` sendiri | Animasi tutup harus selesai sebelum Modal dilepas. |
| Mode_Baca diturunkan dari status `Completed` | Tidak perlu prop baru di flow; tombol Done sudah dijaga status. |
| Pencarian dan filter tidak disimpan per sesi | Layar dibuka dengan konteks TC tertentu; mulai dari bawaan lebih jelas. |

## Architecture

```mermaid
flowchart TD
  PD[ProjectDetailScreen] -->|⋮| AS[ProjectActionsSheet + Hapus]
  PD --> SUM[RunSummaryCard]
  PD --> CT[Continue testing]
  PD --> CH[ProjectChips]
  CH --> JS[JiraTaskSheet]
  CH --> TS[JiraTestSetSheet]
  CH --> CS[CollaboratorsSheet]
  PD -->|Approved| RA[RecentActivityList] -->|tap TC| RUN
  PD -->|Completed| TC[TestCasesCard] -->|tap / View all| RUN
  CT --> RUN[ScenarioRunScreen focusTcId, readOnly=Completed]
  RUN --> F[utils/tcFilter]
  RA --> R[utils/recentActivity]
  AS & JS & TS & CS --> FS[FilterSheetFrame: fade + slide]
```

## Components and Interfaces

### utils/recentActivity.ts (murni)

```ts
export type ActivityBy = { pn: string; name: string | null };
export function activityTimeOf(entry: RunTestCaseResult | undefined): string | null;
export type RecentActivityItem = { tcId: string; no: number; name: string; result: RunResult | null; at: string; by: ActivityBy | null };
export function recentActivity(testCases: readonly ScenarioTestCase[], results: readonly RunTestCaseResult[], limit?: number): RecentActivityItem[];
export type RelativeTime = { kind: 'now' } | { kind: 'min' | 'hour' | 'day'; n: number } | { kind: 'date' };
export function relativeTimeParts(iso: string, now: Date): RelativeTime | null;
export function stampEntry(entry: RunTestCaseResult, by: ActivityBy, now: Date): RunTestCaseResult;
export function sanitizeResultActivity<T extends RunTestCaseResult>(entry: T): T;
```

### utils/tcFilter.ts (murni)

```ts
export type TcStatusFilter = 'all' | 'notYet' | 'pass' | 'fail' | 'blocked';
export const TC_STATUS_FILTERS: readonly TcStatusFilter[];
export function matchesTcQuery(tc: ScenarioTestCase, no: number, query: string): boolean;
export function tcStatusCounts(results: readonly (RunResult | null)[]): Record<TcStatusFilter, number>;
export type TcFilterItem = { id: string; no: number; tc: ScenarioTestCase; result: RunResult | null };
export function filterTestCaseIds(items: readonly TcFilterItem[], filter: TcStatusFilter, query: string): string[];
```

### components/FilterSheetFrame.tsx (diubah)

- Props: `visible`, `title`, `closeA11y`, `onClose`, `children`, `headerRight?`, `hideClose?`.
- State `mounted` dan `Animated.Value progress`. `visible` true: `mounted` true lalu `progress` ke 1. `visible` false: `progress` ke 0 lalu `mounted` false.
- Backdrop `Animated.View` `opacity: progress`, sheet `translateY: progress.interpolate([0,1] → [SHEET_OFFSET, 0])`.
- Durasi 220 ms, 0 bila Reduce Motion. `useNativeDriver: true`.
- `Modal visible={mounted} animationType="none"`.

### components/project/SheetActionRow.tsx (baru)

Props `icon`, `label`, `onPress`, `tone?: 'default' | 'primary' | 'danger'`, `disabled?`, `reason?`, `loading?`. Baris kartu bergaris tepi `c.line` (primary: latar `c.brandTint`, garis `c.brandTintLine`, teks `c.brand`; danger: teks `c.danger`), minHeight 52.

### components/project/JiraTaskSheet.tsx, JiraTestSetSheet.tsx, CollaboratorsSheet.tsx (baru)

Berbasis Kerangka_Sheet dengan `hideClose` dan `headerRight` chip key. Isi sesuai Requirement 83. CollaboratorsSheet merender `CollaboratorMembers` (isi CollaboratorList lama tanpa header lipat).

### components/project/ProjectChips.tsx, RecentActivityList.tsx, TestCasesCard.tsx (baru)

Sesuai Requirement 83.1, 85.7, 85.8.

### screens/scenario/ScenarioRunScreen.tsx (diubah)

- Prop `focusTcId?`. `openId` awal `focusTcId ?? null`. Posisi baris dicatat lewat `onLayout`; gulir sekali ke TC fokus.
- `readOnly = project.status === 'Completed'`.
- State `searchOpen`, `query`, `statusFilter`. Header: `CoachTarget run.search` (Input pencarian bila terbuka, chip filter), `CoachTarget run.progress` (bar, x/y, Open App, Done).
- Stempel di `onSetResult`, `addEvidence`, `removeEvidence` (bukan Mode_Baca).

### components/RunTestCaseDropdown.tsx (diubah)

Prop `readOnly?` (menyembunyikan pilihan status, tambah dan hapus evidence, Kirim) dan titik status di header.

### i18n

Kunci baru `pd.*` di `projectDetail.ts`, `sc.run.readOnly`, `sc.run.search.*`, `sc.run.filter.*` di `scenario.ts`. Kunci yang tidak terpakai (`pd.continue.view`, `pd.continue.more`, `pd.actions.*.sub`, `pd.jira.task`, `pd.jira.testSet`, `pd.jira.edit.a11y`, `pd.jira.copy.a11y`, `collab.toggleA11y`, `collab.code.*`, dan lainnya) dihapus setelah dicari.

## Correctness Properties

### Property 1: Urutan Aktivitas_Terbaru

*For any* daftar TC dan hasil acak (dengan `updatedAt` acak, kosong, atau rusak, dan evidence acak), `recentActivity(tcs, results, limit)` panjangnya `≤ limit` dan `≤` jumlah TC ber-waktu, setiap entri punya waktu, waktu tidak naik sepanjang daftar, dan entri dengan waktu sama urut nomor menaik.

**Validates: Requirements 85.4, 85.5**

### Property 2: Filter status konsisten dengan jumlah chip

*For any* daftar item acak dan filter acak, `filterTestCaseIds(items, filter, '')` adalah subset berurutan dari id item, panjangnya sama dengan `tcStatusCounts(results)[filter]`, dan `all = notYet + pass + fail + blocked`.

**Validates: Requirements 87.2, 87.4**

### Property 3: Pencarian nomor TC

*For any* nomor `n` (1..200) dan format `TC 0n`, `TCn`, `tc n`, `n`, `0n`, `matchesTcQuery(tc, m, q)` benar untuk `m = n` dan salah untuk `m ≠ n` bila judul TC tidak memuat angka.

**Validates: Requirements 87.3**

## Testing Strategy

Tes properti fast-check (≥ 100 iterasi, tag `Feature: phase13-finalized-project-2, Property N`) untuk Property 1 sampai 3, tes contoh waktu relatif dan stempel, tes muat simpan state, Tes_Sumber komponen dan wiring layar, parity i18n, coachmark. Akhir: `tsc --noEmit` dan jest penuh.
