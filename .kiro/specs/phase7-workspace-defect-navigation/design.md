# Design Document

## Overview

Phase 7 memindahkan hasil scenario dari tab History ke tab Workspace, menampilkan setiap test case sebagai TC_Dropdown, mengosongkan tab History menjadi placeholder defect "Segera Hadir", menghapus Legacy_Modules dari tampilan, menambah aksi hapus untuk Scenario_Project dan test case, menambah perilaku back Android pada Main_Menu, dan menyesuaikan form terhadap keyboard.

Desain ini mengikuti kode nyata di `QAvolution/src`. Tidak ada tabel, field, atau nilai STATE_VERSION baru. Seluruh aksi hapus memakai model data yang sudah ada (`Project`, `ScenarioTestCase`, `ProjectRun`, `EvidenceItem`).

Prinsip utama:

- Logika hapus, aturan back, dan aturan lock ditulis sebagai fungsi murni agar bisa diuji dengan fast-check dan unit test.
- UI hanya memanggil fungsi murni dan aksi store yang sudah ada, plus satu aksi baru `deleteScenarioProject`.
- Penghapusan file evidence hanya terjadi setelah state baru berhasil disimpan, dan hanya untuk path di dalam folder evidence aplikasi.

## Konteks Kode yang Dibaca

| File | Temuan yang memengaruhi desain |
|---|---|
| `src/navigation/MainTabNavigator.tsx` | Menyimpan `tab` dan `flow` (`ScenarioFlowState \| null`) lokal. Overlay `ScenarioFlow` menggantikan konten tab dan menyembunyikan `MainTabBar`. Tidak ada `BackHandler`. |
| `src/navigation/RootNavigator.tsx` | Fungsi `logout` memanggil `logoutBriam`, lalu `clearSession`, lalu `setSession(null)`. Fungsi ini dikirim ke `MainTabNavigator` sebagai prop `onLogout`. |
| `src/screens/WorkspaceScreen.tsx` | Berisi tiga modul lama (`RequirementAnalyzer`, `TestCaseStudio`, `EvidenceReporting`) dengan drill-down. Ada gerbang "Pilih produk" bila produk aktif kosong. |
| `src/screens/HistoryScreen.tsx` | Berisi `RunCard` (dengan `publishRun`, `retryPublish`, `Linking.openURL`, `EvidenceViewer`), daftar Activity dengan filter Aktif/Arsip, dan tombol arsip. |
| `src/screens/scenario/ScenarioFlow.tsx` | Punya `BackHandler` sendiri (`stepBackRef`, mengembalikan `true`). Step: `new`, `editor`, `review`, `run`, `confirm`. Mengirim `onClose` ke `MainTabNavigator`. |
| `src/screens/scenario/ScenarioEditorScreen.tsx` | Sudah punya tombol Hapus test case khusus status Draft, dengan konfirmasi inline ("Ya, hapus" / "Batal"). Sudah memakai `KeyboardAvoidingView` dan `keyboardShouldPersistTaps="handled"`. |
| `src/screens/scenario/NewProjectScreen.tsx` | Sudah memakai `KeyboardAvoidingView` dan `keyboardShouldPersistTaps="handled"`. |
| `src/screens/scenario/RunConfirmationScreen.tsx` | `TextInput` link folder berada di dalam `ScrollView` tanpa `KeyboardAvoidingView` dan tanpa `keyboardShouldPersistTaps`. |
| `src/screens/scenario/GuidedRunScreen.tsx` | Tidak memiliki `TextInput`. |
| `src/screens/ProfileScreen.tsx` | `ScrollView` tanpa `keyboardShouldPersistTaps`. Memuat `ConfluenceSettingsCard`, yang memiliki `TextInput` PAT dan link folder. Tombol "Keluar" memanggil `onLogout` langsung. |
| `src/components/PatGateModal.tsx` | Memakai `KeyboardAvoidingView` dengan `behavior` `padding` di iOS dan `undefined` di Android. |
| `src/components/EvidenceViewer.tsx` | Memakai `Modal` RN dengan `onRequestClose`. Back Android pada Modal ditangani Modal itu sendiri. |
| `src/screens/DashboardScreen.tsx` | "Scenario Saya" memakai `projectsForResume`, yang hanya memuat status Draft dan Approved. |
| `src/store/scenario.ts` | Sudah ada `deleteScenarioTestCase` (menolak status selain Draft, merapikan `order` ke 1..N), `projectRunsNewestFirst`, `projectsForResume`, `confirmProjectRun` (mengubah status menjadi Completed). |
| `src/store/StoreProvider.tsx` | `commit` menyimpan lewat `saveChainRef` secara berurutan. `saveError` dihapus saat simpan berikutnya berhasil. Belum ada aksi hapus project. |
| `src/store/seed.ts` | Berisi `STATE_VERSION` (2). |
| `src/services/workspaceStorage.ts` | `validateState`, `migrateState` (1 ke 2), `serialize`, `deserialize`. Key `qavolution.phase3.state`. |
| `src/services/evidenceStorage.ts` | `createEvidenceStorage(fs, idFor)` dengan `remove(uri)` yang tidak memeriksa path. `isEvidencePath` sudah ada. |
| `src/services/expoAdapters.ts` | `expoEvidenceFs.delete` memakai `deleteAsync` dengan `idempotent: true`. |
| `src/types/scenario.ts` | `ProjectStatus = 'Draft' \| 'Approved' \| 'Completed'`. `EvidenceItem.uri` berada di `documentDirectory/evidence/`. |
| `src/types/workspace.ts` | `AppState` berisi empat array Phase 3, tiga array Phase 4, dan `lastFolderUrlByProduct`. Tidak ada tipe defect. |
| `package.json` | Memiliki `fast-check` ^4.11.0 dan `jest-expo`. Tidak memiliki library testing UI. `jest` memakai `testMatch` `**/src/**/__tests__/**/*.test.ts`. |
| `app.json` | Tidak mengatur `android.softwareKeyboardLayoutMode`. |

## Keputusan Desain

| No | Keputusan | Alasan |
|---|---|---|
| D1 | Tombol Hapus Scenario_Project ditempatkan di daftar "Scenario Project" pada Workspace_Tab, di bawah Hasil Scenario. Daftar memuat semua status dan semua produk. | Requirement 13.1 mengizinkan "daftar project di Workspace_Tab". Status `Completed` tidak muncul di Dashboard, dan `ScenarioEditorScreen` tidak bisa dibuka untuk project Approved. Lihat bagian Keputusan yang Perlu Dikonfirmasi. |
| D2 | Hapus test case tetap di `ScenarioEditorScreen`, hanya untuk status Draft. Konfirmasi inline diganti Hapus_Dialog. | Sudah ada di kode. Requirement 14.1 dan 14.2. |
| D3 | Back_Handler adalah satu listener `hardwareBackPress` di `MainTabNavigator`, didaftarkan hanya bila `flow === null` dan `Platform.OS === 'android'`. Keputusannya dihitung oleh fungsi murni `resolveBackAction`. | Requirement 8, 9, 10.4, 11. |
| D4 | Modal, dialog, dan Evidence_Viewer yang terbuka didaftarkan ke tumpukan `OverlayStack`. Back menutup elemen teratas lebih dulu. | Requirement 8.2 dan 9.4. |
| D5 | Hapus project dan run dihitung oleh fungsi murni di `src/store/deletion.ts`. Aksi store `deleteScenarioProject` memanggil fungsi itu, lalu menghapus file evidence setelah simpan berhasil. | Requirement 13 dan 16. |
| D6 | `createEvidenceStorage.remove` diberi pemeriksaan `isEvidencePath`. | Mencegah penghapusan file di luar folder evidence. |
| D7 | Tidak ada perubahan `STATE_VERSION`, migrasi, atau bentuk data tersimpan. | Requirement 12.3 dan 16.2. |
| D8 | Keyboard memakai `KeyboardAvoidingView` (`padding` di iOS, `height` di Android) dan `keyboardShouldPersistTaps="handled"`, sama seperti layar yang sudah ada. | Requirement 17.6, tanpa library baru. |
| D9 | `LoginScreen.tsx` (Phase_1_File) tidak diubah. Layar itu sudah memakai `KeyboardAvoidingView` dan `keyboardShouldPersistTaps`. | Requirement 12.2 dan 17.4. |
| D10 | Lock hapus (Requirement 15) memakai predikat murni `isDeleteLocked` dengan daftar step terkunci `DELETE_LOCK_STEPS = ['run', 'confirm']`. Usulan ini belum disetujui user; lihat Keputusan yang Perlu Dikonfirmasi. | Menghindari konflik antara 14.1 dan 15.1. |
| D11 | Modul Legacy (`src/screens/workspace/*.tsx`) tidak lagi dirender, tetapi file sumbernya tidak dihapus di fase ini. | Mengurangi risiko merusak tes yang mengimpornya. Keputusan penghapusan file diambil di tasks. |

## Architecture

```mermaid
flowchart TD
    Root[RootNavigator] -->|session, onLogout| MTN[MainTabNavigator]
    MTN --> OS[OverlayStack provider]
    MTN --> BH{{Back listener: android, flow null}}
    BH --> RBA[resolveBackAction pure]
    MTN -->|tab dashboard| DASH[DashboardScreen]
    MTN -->|tab workspace, session| WS[WorkspaceScreen]
    MTN -->|tab history| HIST[HistoryScreen: DefectPlaceholder]
    MTN -->|tab profil, session, onLogout| PROF[ProfileScreen]
    MTN -->|flow open| SF[ScenarioFlow]
    MTN --> LD[LogoutDialog]
    WS --> SRS[ScenarioResultsSection]
    SRS --> RC[RunCard]
    RC --> TCD[TcDropdown]
    TCD --> TCDET[TcDetail + ResultChip + EvidenceThumb]
    WS --> SPL[ScenarioProjectList]
    SPL --> HD[HapusDialog]
    WS --> HD
    SF --> ED[ScenarioEditorScreen]
    ED --> HD
    RC --> EV[EvidenceViewer]
    ST[StoreProvider] --> DEL[store/deletion.ts pure]
    ST --> ESTOR[evidenceStorage.remove guarded]
```

Aturan Back, ditampilkan sebagai alur:

```mermaid
flowchart TD
    A[Tombol back Android ditekan] --> B{Scenario_Flow terbuka?}
    B -- ya --> X[Listener tidak terdaftar. ScenarioFlow menangani]
    B -- tidak --> C{Tumpukan OverlayStack tidak kosong?}
    C -- ya --> D[Tutup elemen teratas. Tetap di tab]
    C -- tidak --> E{Tab aktif Dashboard?}
    E -- tidak --> F[Pindah ke Dashboard]
    E -- ya --> G[Buka LogoutDialog, didaftarkan ke tumpukan]
    D --> H[return true]
    F --> H
    G --> H
```

## Components and Interfaces

### Perubahan per layar

**MainTabNavigator** (`src/navigation/MainTabNavigator.tsx`)

- Menambah state `logoutOpen: boolean` dan `logoutBusy: boolean`.
- Membungkus konten dengan `OverlayStackProvider` (lihat bagian Aturan Back_Handler).
- Meneruskan `session` ke `WorkspaceScreen`. `HistoryScreen` tidak menerima session.
- Menambah `LogoutDialog`. Konfirmasi memanggil `onLogout()` satu kali (`logoutBusy` mencegah pemanggilan kedua, Requirement 9.8).
- Menambah satu `useEffect` yang mendaftarkan `hardwareBackPress` bila `Platform.OS === 'android' && flow === null`. Cleanup melepas listener (Requirement 10.4).
- `ScenarioFlow` tidak diubah. Listener-nya sendiri tetap aktif saat flow terbuka.

**RootNavigator** (`src/navigation/RootNavigator.tsx`): tidak diubah. `logout` tetap menjadi satu-satunya Logout_Flow.

**WorkspaceScreen** (`src/screens/WorkspaceScreen.tsx`): ditulis ulang.

- Props: `session: Session | null`, `onOpenDashboard: () => void` (dipertahankan, dipakai bila perlu).
- Tidak ada lagi `MODULES`, `selection`, atau gerbang "Pilih produk". Hasil scenario tidak bergantung produk (Requirement 1.5).
- Urutan konten dalam `ScrollView`: header `Workspace Aktif: <nama>` bila `activeProductId` valid (Requirement 6.1, 6.2), lalu `ScenarioResultsSection`, lalu `ScenarioProjectList`.
- Menyimpan `pendingDelete: { kind: 'project'; projectId: string; title: string; runCount: number } | null` untuk Hapus_Dialog.
- Menyimpan `viewing: EvidenceItem | null` dan memanggil `EvidenceViewer` (Modal) di sini, lalu mendaftarkannya ke `OverlayStack`.

**HistoryScreen** (`src/screens/HistoryScreen.tsx`): ditulis ulang menjadi `DefectPlaceholder`.

- Judul "Defect", teks "Segera Hadir", dan teks penjelas (Requirement 7.1, 7.2).
- Tidak ada `FlatList`, filter, tombol arsip, atau `RunCard` (Requirement 1.6, 7.3, 7.5).
- Label tab History di `MainTabBar` tidak diubah (Requirement 7.7).
- Data `Activity` tetap di store, tidak dihapus (Requirement 7.6).

**ScenarioEditorScreen** (`src/screens/scenario/ScenarioEditorScreen.tsx`)

- Menerima prop baru `deleteLocked: boolean` dari `ScenarioFlow`.
- Tombol Hapus test case hanya dirender bila `isDraft` (sudah begitu, Requirement 14.1, 14.8).
- Konfirmasi inline diganti `HapusDialog` (Requirement 14.2).
- Bila `deleteLocked`, tombol Hapus nonaktif dan pesan "Scenario sedang berjalan. Hapus tidak dapat dilakukan." tampil (Requirement 15.1, 15.2).

**ScenarioFlow** (`src/screens/scenario/ScenarioFlow.tsx`): hanya menambah prop `deleteLocked={isDeleteLocked(flow, projectId)}` ke `ScenarioEditorScreen`. `BackHandler`-nya tidak diubah.

**RunConfirmationScreen** (`src/screens/scenario/RunConfirmationScreen.tsx`)

- Membungkus `ScrollView` dengan `KeyboardAvoidingView` (`behavior` `padding` di iOS, `height` di Android).
- Menambah `keyboardShouldPersistTaps="handled"` pada `ScrollView`.
- Logika validasi dan tombol "Hasil sesuai & kirim ke Confluence" tidak berubah (Requirement 17.3, 17.5).

**ProfileScreen** (`src/screens/ProfileScreen.tsx`): membungkus `ScrollView` dengan `KeyboardAvoidingView` dan menambah `keyboardShouldPersistTaps="handled"`. Input PAT dan link folder di `ConfluenceSettingsCard` ikut tercakup (Requirement 17.4).

**PatGateModal** (`src/components/PatGateModal.tsx`): `behavior` Android diubah dari `undefined` menjadi `'height'`, sama seperti layar lain. Ini diuji manual, karena pada `Modal` perilaku Android bergantung pada `windowSoftInputMode`.

**NewProjectScreen, GuidedRunScreen, DashboardScreen**: tidak diubah. NewProjectScreen sudah memenuhi Requirement 17. GuidedRunScreen tidak punya `TextInput`. DashboardScreen tidak memuat aksi hapus.

**LoginScreen** (`src/screens/LoginScreen.tsx`): Phase_1_File, tidak diubah.

**Modul Legacy** (`src/screens/workspace/RequirementAnalyzer.tsx`, `TestCaseStudio.tsx`, `EvidenceReporting.tsx`): tidak lagi dirender. Tidak dihapus di fase ini (D11).

### Komponen baru

| Komponen | Lokasi | Props utama | Keterangan |
|---|---|---|---|
| `ScenarioResultsSection` | `src/components/ScenarioResultsSection.tsx` | `runs: ProjectRun[]`, `testCaseById: Map<string, ScenarioTestCase>`, `session: Session \| null`, `onOpenEvidence(item)` | Judul "Hasil Scenario", teks "Belum ada hasil scenario" bila kosong, daftar `RunCard` dari `projectRunsNewestFirst`. |
| `RunCard` | `src/components/RunCard.tsx` | `run`, `session`, `testCaseById`, `onOpenEvidence` | Dipindah dari `HistoryScreen`. Header, hitungan, `ConfluenceBadge`, tombol Confluence (Requirement 3, tetap sama), lalu daftar `TcDropdown`. Tombol "Lihat detail" dihapus. |
| `TcDropdown` | `src/components/TcDropdown.tsx` | `index: number`, `testCase: ScenarioTestCase \| undefined`, `result: RunResult \| null`, `evidence: EvidenceItem[]`, `expanded`, `onToggle`, `onOpenEvidence` | Baris tertutup: label "TC NN - <nama>", `ResultChip` readOnly, ikon chevron. Isi terbuka: TcDetail. `accessibilityRole="button"` dan `accessibilityState={{ expanded }}`. |
| `HapusDialog` | `src/components/HapusDialog.tsx` | `visible`, `title`, `message`, `busy`, `onConfirm`, `onCancel` | Modal RN. Teks tetap "Tindakan ini tidak dapat dibatalkan.", tombol "Hapus" dan "Batal" (Requirement 13.2). |
| `LogoutDialog` | `src/components/LogoutDialog.tsx` | `visible`, `busy`, `onConfirm`, `onCancel` | Modal RN. Judul "Keluar dari QAvolution?", pesan "Anda akan keluar dari akun BRIAM.", tombol "Logout" dan "Batal" (Requirement 9.2). |
| `ScenarioProjectList` | `src/components/ScenarioProjectList.tsx` | `projects: Project[]`, `runCountOf(projectId)`, `isLocked(projectId)`, `onDelete(projectId)` | Semua project, urut `createdAt` terbaru dulu, badge produk dan status. Tombol "Hapus" per baris. Pesan lock bila `isLocked`. |
| `DefectPlaceholder` | `src/components/DefectPlaceholder.tsx` | tidak ada | Teks "Segera Hadir" dan penjelas. Tanpa `Pressable`. |

**TcDetail** (di dalam `TcDropdown`):

- Function: `testCase?.functionName ?? '-'`.
- Scenario: `testCase?.name ?? '-'`.
- Data test: `testCase?.testData` atau "-" bila kosong.
- Test step: setiap langkah dalam daftar bernomor, atau "-" bila kosong.
- Expected result: `testCase?.expectedResult` atau "-".
- Hasil: `ResultChip readOnly result={result}`.
- Evidence: `groupEvidence(evidence)`. Kelompok "Screenshot" dan "Video" memakai `EvidenceThumb exists={evidenceExists}`. Kosong menampilkan "Tidak ada evidence" (Requirement 5.1 sampai 5.5, 5.7).

Label dropdown memakai nomor `index + 1` dalam `run.results`, dua digit (`01`, `02`, ..., `10`), dan `testCase?.name ?? '-'`.

### Aksi store

Tambahan pada `StoreContextValue` (`src/store/StoreProvider.tsx`):

```ts
deleteScenarioProject: (projectId: string) => Validated<{ evidenceUris: string[] }>;
```

`deleteScenarioTestCase` sudah ada dan dipakai apa adanya.

Di `StoreProvider`:

- `persist` diubah agar mengembalikan `Promise<boolean>` (true bila simpan berhasil). Perilaku `saveError` tidak berubah.
- `deleteScenarioProject` memanggil `deleteScenarioProjectCommand(stateRef.current, projectId, documentDirectory)`. Bila berhasil, `commit` dipanggil dan menunggu `Promise<boolean>`. Setelah `true`, setiap uri di `evidenceUris` dihapus lewat `removeEvidence` (prop opsional `StoreProvider({ removeEvidence })`, default `evidenceStorage.remove`).
- Bila simpan gagal, file tidak dihapus, sehingga data tersimpan tidak menunjuk ke file yang sudah hilang.

## Aturan Back_Handler

### Fungsi murni

`src/navigation/backAction.ts`:

```ts
export type BackAction = 'none' | 'closeTopOverlay' | 'goDashboard' | 'openLogout';

export type BackInput = {
  flowOpen: boolean;       // flow !== null
  openOverlays: number;    // jumlah elemen di OverlayStack
  tab: MainTab;            // 'dashboard' | 'workspace' | 'history' | 'profil'
};

export function resolveBackAction(input: BackInput): BackAction {
  if (input.flowOpen) return 'none';
  if (input.openOverlays > 0) return 'closeTopOverlay';
  if (input.tab !== 'dashboard') return 'goDashboard';
  return 'openLogout';
}
```

Tidak ada nilai yang menghasilkan "keluar aplikasi" (Requirement 9.7).

### Tumpukan overlay

`src/navigation/OverlayStack.tsx`:

```ts
type Overlay = { id: number; close: () => void };
// Context menyediakan: register(close) => unregister(), count(), closeTop()
export function useBackClosable(open: boolean, onClose: () => void): void;
```

- `useBackClosable` mendaftarkan `onClose` saat `open` menjadi true dan melepasnya saat false atau saat unmount.
- Pendaftaran memakai `useRef` untuk `onClose` terbaru, agar callback tidak basi.
- `closeTop()` memanggil `close` dari elemen terakhir.
- Modal RN (`EvidenceViewer`, `HapusDialog`, `LogoutDialog`, `PatGateModal`) juga memanggil `onClose` yang sama dari `onRequestClose`. Pemanggilan ganda aman karena setter state bersifat idempoten.

### Listener

Di `MainTabContent`:

```ts
const tabRef = useRef(tab);       tabRef.current = tab;
const stackRef = useOverlayStackRef(); // count() dan closeTop()

useEffect(() => {
  if (Platform.OS !== 'android' || flow !== null) return;
  const sub = BackHandler.addEventListener('hardwareBackPress', () => {
    const action = resolveBackAction({
      flowOpen: false,
      openOverlays: stackRef.count(),
      tab: tabRef.current,
    });
    if (action === 'closeTopOverlay') stackRef.closeTop();
    else if (action === 'goDashboard') setTab('dashboard');
    else if (action === 'openLogout') setLogoutOpen(true);
    return true;
  });
  return () => sub.remove();
}, [flow]);
```

- Listener hanya ada saat `flow === null`, sehingga tidak ada dua penanganan untuk satu penekanan (Requirement 10.4).
- Setelah ScenarioFlow menutup (`onClose` mengeset `tab` ke dashboard), `flow` menjadi null, listener didaftarkan lagi, dan back memperlakukan Dashboard sebagai tab aktif (Requirement 10.3).
- `LogoutDialog` didaftarkan lewat `useBackClosable(logoutOpen, () => setLogoutOpen(false))`, sehingga back saat dialog terbuka menutupnya (Requirement 9.4).

### Ringkasan perilaku

| Kondisi | Back |
|---|---|
| Scenario_Flow terbuka | Ditangani `ScenarioFlow` (tidak berubah) |
| Dashboard, tanpa overlay | Buka LogoutDialog |
| Dashboard, LogoutDialog terbuka | Tutup LogoutDialog |
| Workspace, History, atau Profil, tanpa overlay | Pindah ke Dashboard |
| Workspace dengan EvidenceViewer atau HapusDialog terbuka | Tutup elemen, tetap di tab |
| iOS | Listener tidak didaftarkan (Requirement 11.2) |

## Logika Hapus (fungsi murni)

`src/store/deletion.ts`. Tidak mengimpor React atau expo.

```ts
export type Out<T> = { state: AppState; result: Validated<T> }; // dari scenario.ts

export function runsOfProject(state: AppState, projectId: string): ProjectRun[];

/** Uri evidence dari daftar run, di dalam folder evidence, tanpa duplikat, urutan kemunculan. */
export function evidenceUrisOfRuns(runs: ProjectRun[], documentDirectory: string | null): string[];

/** Hapus Scenario_Project beserta test case dan run-nya. Mengembalikan uri file evidence yang harus dihapus. */
export function deleteScenarioProject(
  state: AppState,
  projectId: string,
  documentDirectory: string | null,
): Out<{ evidenceUris: string[] }>;

/** Draft-only (Requirement 14.1, 14.8). Mengembalikan true bila test case boleh dihapus. */
export function canDeleteTestCase(state: AppState, testCaseId: string): boolean;

export const DELETE_LOCK_STEPS: readonly ScenarioStep[] = ['run', 'confirm'];

/** Requirement 15: lock bila flow terbuka pada project ini dan step termasuk DELETE_LOCK_STEPS. */
export function isDeleteLocked(
  flow: ScenarioFlowState | null,
  projectId: string,
  lockedSteps: readonly ScenarioStep[] = DELETE_LOCK_STEPS,
): boolean;

/** Urutan tampilan daftar project: createdAt terbaru dulu, id menurun sebagai pengikat. */
export function projectsNewestFirst(state: AppState): Project[];
```

Aturan `deleteScenarioProject`:

1. Project tidak ditemukan: state dikembalikan apa adanya, `result.ok = false`, pesan `projectNotFound`.
2. Hitung `runs = runsOfProject(state, projectId)`. Hitung `evidenceUris = evidenceUrisOfRuns(runs, documentDirectory)`.
3. Hasil: `projects` tanpa project tersebut, `scenarioTestCases` tanpa milik project tersebut, `projectRuns` tanpa milik project tersebut. `activities`, `requirements`, `testCases`, `evidence`, `lastFolderUrlByProduct`, `activeProductId`, dan `version` tetap referensi yang sama.
4. Tidak ada Activity baru dan tidak ada panggilan jaringan (Requirement 13.8).

Aturan `deleteScenarioTestCase` (sudah ada di `scenario.ts`):

- Menolak bila status project bukan Draft (sudah sesuai 14.1).
- Menghapus satu test case, lalu merapikan `order` sisanya ke 1..N. Isi test case lain tidak berubah. Hanya field `order` yang bisa berubah, karena invarian tipe `order` (1..N per project) harus dijaga.
- `projectRuns` tidak disentuh (Requirement 14.4). Dalam praktik project Draft tidak memiliki run, karena `confirmProjectRun` hanya menerima status Approved, sehingga jalur ini bersifat defensif.

Penerapan di UI:

- `canDeleteTestCase` dan `deleteLocked` dicek sebelum menampilkan tombol Hapus test case.
- Run_Card untuk test case yang sudah tidak ada menampilkan "TC NN - -" (Requirement 4.3, 14.6). Ini terjadi bila store kehilangan test case, dan lookup `testCaseById.get()` mengembalikan `undefined`.

## Penanganan Keyboard

- Layar form memakai `KeyboardAvoidingView` dengan `behavior={Platform.OS === 'ios' ? 'padding' : 'height'}` dan `keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}` (pola yang sudah ada di NewProjectScreen dan ScenarioEditorScreen).
- `ScrollView` di dalamnya memakai `keyboardShouldPersistTaps="handled"`, sehingga tombol aksi tetap bisa ditekan saat keyboard tampil (Requirement 17.2, 17.3).
- Tombol aksi utama berada di bawah field, dan `ScrollView` memastikan tombol itu bisa digulir ke layar.
- Tidak ada library baru. `KeyboardAvoidingView`, `ScrollView`, dan `Platform` berasal dari react-native (Requirement 17.6).
- `app.json` tidak mengatur `softwareKeyboardLayoutMode`. Perilaku Android perlu diuji di perangkat, karena bergantung pada `windowSoftInputMode` default build.

## Data Models

Tidak ada perubahan tipe, bentuk data tersimpan, atau `STATE_VERSION` (D7).

- `AppState` tetap seperti di `src/types/workspace.ts`.
- `Project`, `ScenarioTestCase`, `ProjectRun`, `RunTestCaseResult`, `EvidenceItem` tetap seperti di `src/types/scenario.ts`.
- `validateState` dan `deserialize` tidak diubah. State hasil hapus harus lolos `validateState`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Generator: `AppState` acak yang valid, dengan `version: 2`, `activeProductId` dari PRODUCT_APPS atau null, project dengan status Draft, Approved, atau Completed, test case dengan `order` 1..N per project, dan run dengan `finishedAt` ISO valid. Uri evidence dibuat dari gabungan prefix `documentDirectory/evidence/` dan prefix di luar folder itu. Gunakan `fc.string`, `fc.constantFrom`, `fc.array`, dan `fc.date({ noInvalidDate: true })`. Jangan memakai `fc.stringOf`.

### Property 1: Hapus hanya mengubah entitas target

*For any* valid AppState `s` dan project `p` di `s`, `deleteScenarioProject(s, p)` menghasilkan state yang berisi tepat tanpa project `p`, test case milik `p`, dan run milik `p`. Semua entitas lain (project lain, test case lain, run lain, requirements, testCases, evidence, activities, lastFolderUrlByProduct, activeProductId, version) sama dengan `s`.

*For any* valid AppState `s`, test case `t` milik project Draft, `deleteScenarioTestCase(s, t)` menghasilkan state yang tanpa `t`. Test case lain tetap sama, kecuali field `order` yang dirapikan ke 1..N. Project, run, dan entitas lain sama dengan `s`.

**Validates: Requirements 13.3, 14.3, 14.4, 14.5, 16.1, 16.3, 6.5, 7.6**

### Property 2: Hapus test case hanya untuk project Draft

*For any* valid AppState `s` dan test case `t` di `s`, `deleteScenarioTestCase(s, t)` mengubah state (`result.ok` true) jika dan hanya jika status project milik `t` adalah Draft. Untuk status Approved atau Completed, state yang dikembalikan adalah objek yang sama dengan `s` dan `result.ok` false.

**Validates: Requirements 14.1, 14.8**

### Property 3: Run ikut terhapus bersama project dan file evidence sesuai

*For any* valid AppState `s` dan project `p` di `s`, hasil `deleteScenarioProject(s, p, documentDirectory)` memenuhi:

- Tidak ada run dengan `projectId` sama dengan `p` yang tersisa.
- `evidenceUris` sama sebagai himpunan dengan uri evidence dari run milik `p` yang berada di dalam `documentDirectory/evidence/`.
- Tidak ada uri di `evidenceUris` yang berada di luar folder evidence, dan tidak ada uri ganda.

**Validates: Requirements 13.4, 13.5, 13.6**

### Property 4: STATE_VERSION tetap 2 dan hasil hapus lolos round trip

*For any* valid AppState `s` (version 2) dan urutan operasi hapus `ops` yang diterapkan berurutan, state akhir `r` memenuhi `r.version === 2`, `validateState(r)` bernilai true, dan `deserialize(serialize(r))` sama dengan `r` secara deep equality.

**Validates: Requirements 12.3, 16.2**

### Property 5: Urutan run terbaru dulu

*For any* daftar ProjectRun dengan `finishedAt` ISO valid, `projectRunsNewestFirst` menghasilkan permutasi dari daftar input, sehingga untuk setiap pasangan berurutan `a`, `b` berlaku `Date.parse(a.finishedAt) >= Date.parse(b.finishedAt)`. Menerapkan fungsi dua kali menghasilkan urutan yang sama.

**Validates: Requirements 1.4, 12.4**

## Error Handling

| Kondisi | Perilaku |
|---|---|
| Project atau test case tidak ditemukan | State tidak berubah, pesan dari `SCENARIO_MESSAGES`. Dialog ditutup. |
| Hapus test case pada project non-Draft | Tombol tidak dirender. Bila tetap dipanggil, `result.ok` false, state tidak berubah. |
| Simpan gagal setelah hapus | `saveError` ditampilkan (banner yang sudah ada). File evidence tidak dihapus. |
| Hapus file evidence gagal | `remove` tidak melempar. Berkas yatim tertinggal di perangkat, tanpa pesan ke tester. State tetap konsisten. |
| Uri evidence di luar folder evidence | Dilewati, tidak dihapus (D6). |
| Logout ditekan dua kali | `logoutBusy` menonaktifkan tombol Logout. |
| Publish ditekan dua kali | Guard `publishingRef` yang sudah ada. |
| Back saat overlay terbuka di Dashboard | Menutup overlay, bukan membuka LogoutDialog kedua. |
| Keyboard menutupi field | `KeyboardAvoidingView` dan `ScrollView` yang bisa digulir. |

## Testing Strategy

Strategi ini memakai dua jenis tes, sesuai `package.json` yang sudah ada: `jest-expo` dan `fast-check`. Tidak ada library testing UI di dependensi, dan desain ini tidak menambahkannya.

**Property tests** (fast-check, minimum 100 iterasi per properti, `numRuns: 100`):

- `src/store/__tests__/deletion.p1.test.ts`: Property 1.
- `src/store/__tests__/deletion.p2.test.ts`: Property 2.
- `src/store/__tests__/deletion.p3.test.ts`: Property 3.
- `src/store/__tests__/deletion.p4.test.ts`: Property 4.
- `src/store/__tests__/deletion.p5.test.ts`: Property 5 (fungsi `projectRunsNewestFirst`, yang sudah ada di `scenario.ts`).

Setiap tes diberi komentar tag:

`// Feature: phase7-workspace-defect-navigation, Property {N}: {judul}`

**Unit tests** (example-based, dengan enumerasi bila ruang input kecil):

- `resolveBackAction`: semua kombinasi `flowOpen` (2) x `openOverlays` (0, 1, 2) x `tab` (4). Hasil yang diharapkan sesuai tabel Ringkasan perilaku.
- `isDeleteLocked`: tabel step (`new`, `editor`, `review`, `run`, `confirm`) x project cocok atau tidak. Requirement 15.1 dan 15.3.
- `evidenceUrisOfRuns` dan `deleteScenarioProject` untuk contoh tetap: run tanpa evidence, uri di luar folder, uri ganda.
- `createEvidenceStorage.remove` menolak uri di luar folder (D6). Dengan fake `EvidenceFs`, `delete` tidak dipanggil.
- Contoh migrasi: fixture JSON version 2 yang sudah ada tetap lolos `deserialize` dan run-nya tetap ada (Requirement 12.4).

**Manual test di perangkat** (UI dan perilaku platform, tidak diuji otomatis):

- Hasil scenario tampil di Workspace; TcDropdown tertutup saat tab dibuka; beberapa dropdown bisa terbuka bersamaan; tutup Evidence_Viewer mempertahankan dropdown terbuka (Requirement 4, 5, 6).
- Back Android: Dashboard membuka LogoutDialog, "Batal" dan back menutupnya, "Logout" menjalankan Logout_Flow dan menampilkan layar login (Requirement 9). Back di Workspace, History, dan Profil pindah ke Dashboard (Requirement 8). Back dengan Scenario_Flow terbuka mengikuti perilaku Phase 4 (Requirement 10).
- iOS: tidak ada LogoutDialog dari back, logout tetap bisa dari Profil (Requirement 11).
- Keyboard di NewProjectScreen, ScenarioEditorScreen, RunConfirmationScreen, dan input PAT di Profil. Field yang difokus tidak tertutup, dan tombol aksi bisa dijangkau. Diuji di Android dan iOS (Requirement 17).
- Hapus scenario dan test case: dialog, batal tidak mengubah data, hapus menghilangkan Run_Card (Requirement 13, 14).

**Preservasi**: `src/__tests__/preservation.test.ts` harus tetap lulus. Empat Phase_1_Files tidak boleh berubah (Requirement 12.2). Seluruh suite `npm test` harus lulus.

## Keputusan yang Perlu Dikonfirmasi

1. **Konflik Requirement 15.1 dengan 14.1 (perlu keputusan user).** Persetujuan user di Requirement 15 berbunyi "hapus diblokir saat ScenarioFlow terbuka". Tombol Hapus test case berada di `ScenarioEditorScreen`, dan layar itu selalu dirender di dalam `ScenarioFlow`. Dengan aturan literal, tombol Hapus test case tidak pernah bisa dipakai. Desain ini mengusulkan lock hanya untuk step `run` dan `confirm` (`DELETE_LOCK_STEPS`). Di step itu tidak ada tombol Hapus, sehingga lock lebih berfungsi sebagai pengaman kode daripada aturan yang terlihat. Bila user ingin aturan literal, ubah `DELETE_LOCK_STEPS` menjadi semua step, dan Requirement 14.1 perlu direvisi.

2. **Lokasi Hapus Scenario_Project (D1).** Requirement 13.1 menyebut "daftar project di Workspace_Tab atau pada ScenarioEditorScreen". Desain memakai daftar di Workspace_Tab karena daftar Dashboard hanya memuat Draft dan Approved, dan project `Completed` (setiap project yang sudah dikirim ke run) tidak muncul di sana. Alternatifnya adalah menambah tombol Hapus di Dashboard "Scenario Saya" dan menerima bahwa project Completed tidak bisa dihapus dari UI. Keputusan ini perlu persetujuan user.

3. **Urutan `order` setelah hapus test case (Requirement 14.5).** Requirement meminta test case lain "tidak diubah". Tipe `ScenarioTestCase.order` mengharuskan 1..N per project, sehingga field `order` dirapikan. Isi test case lain tidak berubah. Ini ditulis eksplisit di Property 1.

4. **Jalur run dan test case terhapus tidak tercapai di Draft (Requirement 14.4, 14.6).** Project Draft tidak pernah punya run, karena `confirmProjectRun` menerima status Approved saja. Requirement 14.6 ("TC NN - -") hanya bisa terjadi bila data diubah di luar aplikasi. Desain tetap menanganinya secara defensif.

5. **Requirement 17.4 menyebut GuidedRunScreen dan form Workspace.** GuidedRunScreen tidak punya `TextInput`. Form Workspace tidak lagi dirender (Legacy_Modules dilepas dari tampilan). Dua item ini tidak membutuhkan perubahan. LoginScreen sudah memenuhi Requirement 17, dan file itu Phase_1_File.

6. **Keyboard Android (Requirement 17.1).** Perilaku ini bergantung pada `windowSoftInputMode` build, dan `app.json` tidak mengatur `softwareKeyboardLayoutMode`. Diuji manual. Bila field tertutup, tambahkan konfigurasi di `app.json` pada tahap tasks. Konfigurasi itu bukan Phase_1_File.

## Phase_1_Files (dilarang diubah)

Empat file berikut di-hash oleh `src/__tests__/preservation.test.ts` dan tidak boleh diubah di fase ini:

- `QAvolution/src/screens/LoginScreen.tsx`
- `QAvolution/src/services/briam.ts`
- `QAvolution/src/utils/tokenStorage.ts`
- `QAvolution/src/constants/theme.ts`

`src/utils/confluenceBody.ts` juga tidak diubah.
