# Design Document: Phase 12 Enhancement Filter

## Overview

Phase 12 Enhancement Filter mengganti cara membuka filter di Workspace dan Defect Tracker QAvolution (Expo SDK 58, React Native 0.88, TypeScript) dengan satu Tombol_Filter bersama dan satu Kerangka_Sheet bersama. Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

Ringkasan perubahan:

- `components/FilterButton.tsx` (baru): pil bergaris tepi tipis dengan ikon `funnel-outline`, teks "Filter", dan Lencana jumlah filter aktif. Tanpa state.
- `utils/filterCount.ts` (baru, murni): `workspaceFilterCount` dan `filterButtonView`.
- `utils/defectFilterPanel.ts` (diubah): `activeFilterCount` menghitung rentang tanggal sebagai satu field (0 sampai 7). `filterButtonLabel` dihapus setelah Defect_Tracker tidak memakainya.
- `components/FilterSheetFrame.tsx` (baru): kerangka bottom sheet yang diambil dari `DefectFilterSheet`.
- `components/defect/DefectFilterSheet.tsx` (diubah): memakai Kerangka_Sheet, isi dan perilaku tetap.
- `screens/DefectTrackerScreen.tsx` (diubah): Baris_Aksi_Defect berisi Tombol_Filter rata kanan.
- `utils/workspaceFilterDraft.ts` (baru, murni) dan `components/WorkspaceFilterSheet.tsx` (baru): Draft_Workspace dan sheet Status serta Tanggal dibuat.
- `screens/WorkspaceScreen.tsx` (diubah): pencarian tetap, Baris_Hitungan berisi `ws.showing` dan Tombol_Filter, chip status dan tanggal pindah ke sheet.
- `i18n/locales/coachmark.ts` (diubah lewat `str_replace`): teks langkah filter Workspace dan Defect_Tracker.

Tanpa backend dan paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Tidak ada `Alert.alert`.

### Keputusan desain utama

| Keputusan | Alternatif yang ditimbang | Alasan |
| --- | --- | --- |
| Kerangka_Sheet menerima `children` dan memasang isi hanya saat `visible` | Kerangka menerima `renderBody` atau state draft di kerangka | Draft tetap dimiliki tiap sheet (tipe berbeda), dan pola "isi hanya dipasang saat terlihat" yang sudah ada di `DefectFilterSheet` otomatis membuang draft saat sheet ditutup. |
| `CalendarPicker` tetap di dalam komponen isi sheet (bagian `children`) | Prop `overlay` terpisah di Kerangka_Sheet | `CalendarPicker` adalah `Modal` tersendiri (posisi host absolut), jadi letaknya di dalam `ScrollView` tidak memengaruhi tata letak. Isi sheet memegang draft, jadi picker harus berada di komponen yang sama. Props kerangka tetap lima sesuai rencana. |
| Hitungan Workspace dan Tampilan_Tombol di `utils/filterCount.ts` (murni) | Hitungan di dalam komponen | Dapat diuji properti tanpa merender React. Tombol_Filter tetap tanpa state. |
| `activeFilterCount` diubah di tempat | Fungsi baru `defectFilterCount` | Hanya satu pemakai produksi (`DefectTrackerScreen`), dan tes sumber sudah mengunci string `activeFilterCount(applied)`. |
| Kunci `filter.button*` di `i18n/locales/common.ts` | Modul locale baru | Teks dipakai lintas layar. Modul `common` sudah memuat prefiks lintas layar (`common.`, `tab.`, `result.`). Tidak perlu mendaftarkan modul baru di `i18n/locales/index.ts`. |
| `WORKSPACE_STATUS_OPTIONS` dan `WORKSPACE_STATUS_TONE` di `utils/workspaceFilterDraft.ts` | Konstanta tetap di `WorkspaceScreen` dan disalin ke sheet | Tabel (Tag status) dan sheet (chip status) memakai tone yang sama dari satu sumber. Tipe tone berupa literal `'ok' \| 'brand' \| 'neutral'` agar berkas utils tidak mengimpor komponen UI. |
| `update` Workspace memakai `applyWorkspacePatch` | `setFilter((f) => ({ ...f, ...patch }))` tetap inline | Penggabungan yang diuji properti adalah fungsi yang benar-benar dipakai layar. Jumlah `setFilter(` tetap dua (`update` dan `reset`). |
| `onApply={update}` di Workspace | Handler baru `applyDraft` | Rencana user: Terapkan memanggil `update` yang juga `setPage(1)`. `WorkspaceFilterDraft` dapat diberikan ke `Partial<WorkspaceFilter>`. |
| `CalendarPicker` Workspace tanpa `minDate`/`maxDate` | Membatasi pilihan seperti di Sheet_Filter_Defect | Mempertahankan perilaku halaman Workspace sebelumnya. Rentang terbalik ditangani galat dan Terapkan nonaktif. |
| Versi penanda tur tidak dinaikkan | Menaikkan `MENU_TOUR_VERSIONS` | User hanya meminta teks diperbarui. Target dan urutan langkah tidak berubah. |

### Riset dan temuan

Seluruh temuan berasal dari kode di repo. Tidak ada riset web karena tidak ada pustaka baru.

- `DefectFilterSheet.tsx` saat ini memuat sendiri `Modal` (`transparent`, `animationType="slide"`, `statusBarTranslucent`, `navigationBarTranslucent`, `onRequestClose={rest.onClose}`), `SafeAreaProvider`, `BackGuard` (`useBackClosable(true, onBack)`), backdrop `rgba(0,0,0,0.4)`, handle, header dengan tombol tutup 44 x 44, `SHEET_MAX_RATIO = 0.85`, dan `ScrollView` `keyboardShouldPersistTaps="handled"`. `CalendarPicker` dirender sesudah View sheet di dalam `SheetContent`.
- `CalendarPicker.tsx` adalah `Modal` transparan sendiri dengan `useBackClosable(visible, onClose)` dan `onRequestClose={onClose}`. Saat terbuka di atas sheet, back sistem diterima Modal paling atas (picker), jadi picker tertutup lebih dulu.
- `useBackClosable(open, onClose)` (`navigation/OverlayStack.tsx`) selalu memakai `onClose` terbaru, jadi `BackGuard` boleh menerima fungsi baru setiap render.
- `activeFilterCount` saat ini menghitung `dateFrom` dan `dateTo` terpisah (0 sampai 8). Pemakai produksi hanya `DefectTrackerScreen` (`filterButtonLabel(activeFilterCount(applied), t('defect.filter.add'))`). `filterButtonLabel` hanya dipakai di baris itu.
- `defect.filter.add` dipakai di `DefectTrackerScreen.tsx`, `screens/__tests__/defectTrackerScreen.test.ts`, dan `components/defect/__tests__/defectFilterSheet.test.ts`.
- `Button` di `DefectTrackerScreen.tsx` hanya dipakai di Baris_Aksi_Defect, jadi impornya ikut dihapus.
- `WorkspaceScreen.tsx` memakai `STATUS_TONE` untuk chip filter dan Tag status tabel, `renderDate`, state `picking`, dan `CalendarPicker` di dalam `Screen`. `update(patch)` memanggil `setFilter` lalu `setPage(1)`, dan `reset()` memanggil `setFilter(EMPTY_WORKSPACE_FILTER)` lalu `setPage(1)`.
- `store/workspaceSummary.ts` menyediakan `WorkspaceFilter`, `WorkspaceStatusFilter`, `WorkspaceGroupKey`, `EMPTY_WORKSPACE_FILTER`, `isDateRangeInvalid`, dan `filterWorkspaceRows` (melewati filter tanggal bila rentang terbalik).
- Tema (`theme/palette.ts`) menyediakan `surface`, `surface2`, `line`, `lineStrong`, `ink`, `ink2`, `ink3`, `brand`, dan `onBrand` untuk mode terang dan gelap. `Button` UI memakai opacity 0.5 saat nonaktif.
- Tes i18n (`i18n/__tests__/i18n.test.ts`) memeriksa kunci id dan en identik per modul dan tidak ada kunci ganda antar modul.
- Teks `coach.history.2.title` dikunci "Filter" dan `coach.history.2.body` dikunci memuat "Tarik layar ke bawah" dan "Pull the screen down" (`constants/__tests__/coachSteps.test.ts`).

## Architecture

```mermaid
graph TD
  subgraph Murni
    FC[utils/filterCount.ts<br/>workspaceFilterCount, filterButtonView]
    DFP[utils/defectFilterPanel.ts<br/>activeFilterCount]
    WFD[utils/workspaceFilterDraft.ts<br/>draft, patch, opsi status]
    WS[store/workspaceSummary.ts<br/>WorkspaceFilter, isDateRangeInvalid]
  end
  subgraph Komponen
    FB[components/FilterButton.tsx]
    FSF[components/FilterSheetFrame.tsx]
    DFS[components/defect/DefectFilterSheet.tsx]
    WFS[components/WorkspaceFilterSheet.tsx]
    CP[components/CalendarPicker.tsx]
  end
  subgraph Layar
    DT[screens/DefectTrackerScreen.tsx]
    WSC[screens/WorkspaceScreen.tsx]
  end
  FB --> FC
  FC --> WS
  WFD --> WS
  DFS --> FSF
  DFS --> CP
  WFS --> FSF
  WFS --> CP
  WFS --> WFD
  DT --> FB
  DT --> DFP
  DT --> DFS
  WSC --> FB
  WSC --> FC
  WSC --> WFD
  WSC --> WFS
```

### Alur filter Workspace

```mermaid
sequenceDiagram
  participant U as User
  participant W as WorkspaceScreen
  participant S as WorkspaceFilterSheet
  participant F as FilterSheetFrame
  U->>W: ketuk Tombol_Filter
  W->>W: setFilterOpen(true)
  W->>S: visible, applied = draftOf(filter)
  S->>F: visible benar, isi dipasang
  F-->>S: draft = applied
  U->>S: ubah chip status atau tanggal
  S->>S: setDraft (halaman belum berubah)
  alt Terapkan dan canApplyDraft(draft)
    S->>W: onApply(draft) = update(draft)
    W->>W: setFilter(applyWorkspacePatch) dan setPage(1)
    S->>W: onClose
  else Reset
    S->>W: onApply(EMPTY_WORKSPACE_FILTER_DRAFT)
    S->>W: onClose
  else tutup, backdrop, atau back sistem
    F->>W: onClose (filter tetap)
  end
  W->>W: setFilterOpen(false), isi sheet dilepas, draft dibuang
```

### Tata letak

```mermaid
graph TD
  subgraph Workspace Content
    A[CoachTarget ws.summary: Card Stats]
    subgraph B[CoachTarget ws.projects]
      B1[Input pencarian nama]
      B2[Baris_Hitungan: Txt ws.showing kiri, FilterButton kanan]
      B3[Tabel atau EmptyState ws.noMatch + ws.resetFilters]
      B4[TablePager]
    end
  end
  subgraph Defect Content
    D0[Notice PAT bila noPat]
    D1[CoachTarget hist.actions: View row flex-end berisi FilterButton]
    D2["{data}: ringkasan filter, grafik, tabel"]
  end
```

## Components and Interfaces

### Tombol_Filter (Requirement 59)

#### utils/filterCount.ts (baru, murni)

```ts
import type { WorkspaceFilter } from '../store/workspaceSummary';

/** Bagian Filter_Workspace yang dihitung Lencana. Draft_Workspace juga memenuhi tipe ini. */
export type WorkspaceCountInput = Pick<WorkspaceFilter, 'status' | 'dateFrom' | 'dateTo'>;

/** Status bukan 'all' = 1; dateFrom atau dateTo terisi = 1. Pencarian tidak dihitung. Nilai 0 sampai 2. */
export function workspaceFilterCount(filter: WorkspaceCountInput): number;

export type FilterButtonView = {
  showBadge: boolean;
  /** String(count) saat showBadge, selain itu ''. */
  badgeText: string;
  a11yKey: 'filter.button' | 'filter.button.a11y';
};

/** Lencana tampil tepat bila count bilangan bulat > 0 (NaN, pecahan, negatif, dan 0 disembunyikan). */
export function filterButtonView(count: number): FilterButtonView;
```

#### components/FilterButton.tsx (baru)

```ts
export type FilterButtonProps = {
  /** Hitungan_Filter dari activeFilterCount atau workspaceFilterCount. */
  count: number;
  onPress: () => void;
  disabled?: boolean;
};
export default function FilterButton(props: FilterButtonProps): JSX.Element;
```

- Tanpa `useState`. Memakai `useI18n`, `useTheme`, dan `makeStyles`.
- `Pressable` dengan `onPress={onPress}`, `disabled={disabled}`, `accessibilityRole="button"`, `accessibilityLabel` dari `filterButtonView(count).a11yKey` (`t('filter.button.a11y', { n: count })` atau `t('filter.button')`), `accessibilityState={{ disabled }}`, dan `hitSlop={4}`.
- Gaya pil: `flexDirection: 'row'`, `alignItems: 'center'`, `gap: 6`, `minHeight: 44`, `paddingHorizontal: 14`, `borderRadius: 22` (setengah tinggi), `borderWidth: 1`, `borderColor: c.lineStrong`, `backgroundColor: c.surface`. Saat ditekan dan aktif latar `c.surface2`. Saat nonaktif `opacity: 0.5`.
- Isi berurutan: `<Ionicons name="funnel-outline" size={18} color={c.ink2} />`, `<Txt variant="label" color={c.ink}>{t('filter.button')}</Txt>`, lalu Lencana bila `showBadge`.
- Lencana: `View` `minWidth: 20`, `height: 20`, `borderRadius: 10`, `paddingHorizontal: 6`, latar `c.brand`, berisi `Txt` ukuran 12 tebal berwarna `c.onBrand` dengan `badgeText`. Lencana diberi `importantForAccessibility="no-hide-descendants"` karena angka sudah dibacakan lewat label tombol.
- Tanpa warna hex tetap, sehingga mode gelap memakai warna tema gelap (latar `surface` navy, Lencana `mentariBlue` dengan teks navy).
- Tombol tidak melebar sendiri. Lebar mengikuti isi, dan posisi rata kanan diatur baris induk.

#### i18n/locales/common.ts (diubah)

| Kunci | id | en |
| --- | --- | --- |
| `filter.button` | Filter | Filter |
| `filter.button.a11y` | Filter, {n} aktif | Filter, {n} active |

Komentar kepala berkas ditambah prefiks `filter.`.

### Hitungan filter (Requirement 60)

#### utils/defectFilterPanel.ts (diubah)

```ts
/**
 * Jumlah filter aktif Defect_Tracker, satu per field: Project, key Jira Task, rentang Created
 * (dateFrom atau dateTo terisi dihitung 1), Priority, Status, Demand, Assignee. Nilai 0 sampai 7.
 */
export function activeFilterCount(applied: DefectFilters): number;
```

- `filterButtonLabel` dihapus di task 61 bersama tesnya, setelah pencarian `filterButtonLabel` di `src` hanya menyisakan tes.
- Tes `utils/__tests__/defectFilterPanel.test.ts` yang terdampak: contoh `toBe(8)` menjadi `toBe(7)`, tes "count never exceeds 8" diganti model baru, tes label `filterButtonLabel` dihapus, dan bagian hitungan di Property 16 Phase 12 Enhancement diganti Property 3 fase ini. Asersi validasi `taskKey` di Property 16 tetap.

### Kerangka_Sheet (Requirement 61)

#### components/FilterSheetFrame.tsx (baru)

```ts
export type FilterSheetFrameProps = {
  visible: boolean;
  title: string;
  /** Label aksesibilitas backdrop dan tombol tutup. */
  closeA11y: string;
  onClose: () => void;
  children: React.ReactNode;
};
export const SHEET_MAX_RATIO = 0.85;
export default function FilterSheetFrame(props: FilterSheetFrameProps): JSX.Element;
```

Struktur, dipindah dari `DefectFilterSheet.tsx` tanpa mengubah nilai gaya:

```tsx
function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

function FrameBody({ title, closeA11y, onClose, children }: Omit<FilterSheetFrameProps, 'visible'>) {
  // useSafeAreaInsets, useWindowDimensions, useTheme, useStyles
  return (
    <View style={s.root}>
      <BackGuard onBack={onClose} />
      <Pressable style={s.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeA11y} />
      <View style={[s.sheet, { maxHeight: windowHeight * SHEET_MAX_RATIO, paddingBottom: insets.bottom }]}>
        <View style={s.handle} />
        <View style={s.header}>
          <Txt variant="title">{title}</Txt>
          <Pressable onPress={onClose} hitSlop={4} accessibilityRole="button" accessibilityLabel={closeA11y} style={s.closeBtn}>
            <Ionicons name="close" size={22} color={c.ink2} />
          </Pressable>
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={[s.body, { paddingBottom: 16 }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

export default function FilterSheetFrame({ visible, ...rest }: FilterSheetFrameProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={rest.onClose}>
      {visible ? (
        <SafeAreaProvider>
          <FrameBody {...rest} />
        </SafeAreaProvider>
      ) : null}
    </Modal>
  );
}
```

Gaya `root`, `backdrop`, `sheet`, `handle`, `header`, `closeBtn`, dan `body` (`paddingHorizontal: 16`, `paddingTop: 4`, `gap: 10`) pindah ke berkas ini dengan nilai yang sama.

#### components/defect/DefectFilterSheet.tsx (diubah)

- `DefectFilterSheet({ visible, ...rest })` mengembalikan `<FilterSheetFrame visible={visible} title={t('defect.filter.sheetTitle')} closeA11y={t('defect.filter.close')} onClose={rest.onClose}><SheetContent {...rest} /></FilterSheetFrame>`. `useI18n` dipanggil di fungsi ini untuk judul.
- `SheetContent` mengembalikan fragmen berisi field yang sama dengan urutan yang sama (Project, key Jira Task, Created From/To, Priority dan Status, Demand, Assignee, galat, tombol Apply dan Reset), lalu `<CalendarPicker ... />` di akhir fragmen dengan `minDate`, `maxDate`, `title`, `onSelect`, dan `onClose` yang sama.
- Dihapus dari berkas: impor `Modal`, `ScrollView`, `useWindowDimensions`, `SafeAreaProvider`, `useSafeAreaInsets`, `useBackClosable`; fungsi `BackGuard`; konstanta `SHEET_MAX_RATIO`; gaya `root`, `backdrop`, `sheet`, `handle`, `header`, `closeBtn`, `body`. Gaya field (`row`, `wrapRow`, `cell`, `dateWrap`, `dateBtn`, `clearBtn`, `flex`) tetap.
- Draft `useState<DefectFilters>(applied)`, `taskKeyError`, `applyAndClose`, `resetAndClose`, `validationMessageKey`, `canApply`, dan teks kunci tidak berubah. Komentar kepala diperbarui (kerangka di `FilterSheetFrame`).

### Defect_Tracker (Requirement 62)

#### screens/DefectTrackerScreen.tsx (diubah)

```tsx
<CoachTarget id="hist.actions">
  <View style={ACTIONS_ROW}>
    <FilterButton
      count={activeFilterCount(applied)}
      disabled={!addFilterEnabled}
      onPress={() => setFilterOpen(true)}
    />
  </View>
</CoachTarget>
```

- `const ACTIONS_ROW = { flexDirection: 'row', justifyContent: 'flex-end' } as const;` di tingkat modul, di samping `FAB_SPACE`.
- Impor: `FilterButton` dari `../components/FilterButton` (`View` sudah diimpor dari `react-native`); `filterButtonLabel` dan `Button` dihapus dari impor.
- Posisi tetap: sesudah Notice `noPat`, sebelum `{data}`, di dalam `Content` (ikut tergulir).
- `filterOpen`, `addFilterEnabled = filterEnabled({ patSaved })`, `DefectFilterSheet`, `filterSummary`, dan `RefreshControl` tidak berubah. `setFilterOpen(true)` tetap muncul satu kali.
- Komentar kepala yang menyebut "Add Filter selebar penuh" diganti "Tombol Filter rata kanan (FilterButton)".
- Kunci `defect.filter.add` dihapus dari id dan en di `i18n/locales/defectFilterPanel.ts` setelah pencarian `defect.filter.add` di `src` hanya menyisakan asersi tes yang diganti di task yang sama.

### Workspace (Requirement 63)

#### utils/workspaceFilterDraft.ts (baru, murni)

```ts
import { isDateRangeInvalid, type WorkspaceFilter, type WorkspaceGroupKey, type WorkspaceStatusFilter } from '../store/workspaceSummary';

export type WorkspaceFilterDraft = Pick<WorkspaceFilter, 'status' | 'dateFrom' | 'dateTo'>;

export const EMPTY_WORKSPACE_FILTER_DRAFT: WorkspaceFilterDraft = { status: 'all', dateFrom: null, dateTo: null };

/** Urutan chip status di sheet. */
export const WORKSPACE_STATUS_OPTIONS: readonly WorkspaceStatusFilter[] = ['all', 'done', 'inProgress', 'draft'];

/** Tone status untuk chip sheet dan Tag tabel. Literal agar cocok dengan Tone tanpa mengimpor komponen UI. */
export const WORKSPACE_STATUS_TONE: Record<WorkspaceGroupKey, 'ok' | 'brand' | 'neutral'> = {
  done: 'ok',
  inProgress: 'brand',
  draft: 'neutral',
};

/** Draft awal sheet dari filter yang diterapkan (salinan baru). */
export function draftOf(filter: WorkspaceFilter): WorkspaceFilterDraft;

/** Filter baru hasil penggabungan patch (pencarian atau draft). Masukan tidak diubah. */
export function applyWorkspacePatch(filter: WorkspaceFilter, patch: Partial<WorkspaceFilter>): WorkspaceFilter;

/** Terapkan boleh tepat bila rentang tanggal draft tidak terbalik. */
export function canApplyDraft(draft: WorkspaceFilterDraft): boolean; // !isDateRangeInvalid(draft.dateFrom, draft.dateTo)
```

#### components/WorkspaceFilterSheet.tsx (baru)

```ts
export type WorkspaceFilterSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Draft_Workspace dari filter yang diterapkan (draftOf(filter)). */
  applied: WorkspaceFilterDraft;
  onApply: (draft: WorkspaceFilterDraft) => void;
};
export default function WorkspaceFilterSheet(props: WorkspaceFilterSheetProps): JSX.Element;
```

- `WorkspaceFilterSheet({ visible, ...rest })` mengembalikan `<FilterSheetFrame visible={visible} title={t('ws.filter.sheetTitle')} closeA11y={t('ws.filter.close')} onClose={rest.onClose}><SheetBody {...rest} /></FilterSheetFrame>`.
- `SheetBody`:
  - `const [draft, setDraft] = useState<WorkspaceFilterDraft>(applied);` dan `const [picking, setPicking] = useState<DateField | null>(null);` dengan `type DateField = 'dateFrom' | 'dateTo'`.
  - `const update = (patch: Partial<WorkspaceFilterDraft>) => setDraft((d) => ({ ...d, ...patch }));`
  - Chip status: `<View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={t('ws.filter.status')}>` berisi `WORKSPACE_STATUS_OPTIONS.map` ke `<Chip label={key === 'all' ? t('ws.filter.all') : t(`ws.status.${key}`)} selected={draft.status === key} tone={key === 'all' ? 'brand' : WORKSPACE_STATUS_TONE[key]} onPress={() => update({ status: key })} />`, dengan label grup `<Txt variant="small">{t('ws.filter.status')}</Txt>` di atasnya.
  - Tanggal: label `ws.filter.created`, lalu `renderDate('dateFrom', t('ws.filter.from'))` dan `renderDate('dateTo', t('ws.filter.to'))` yang dipindah dari `WorkspaceScreen` (teks `ws.filter.pickDate`, tombol hapus `ws.filter.clearDate`), mengubah `draft` lewat `update`.
  - `const valid = canApplyDraft(draft);` lalu `{!valid ? <ErrorText text={t('ws.filter.dateInvalid')} /> : null}`.
  - Tombol: `<Button label={t('ws.filter.apply')} onPress={applyAndClose} disabled={!valid} style={s.flex} />` dan `<Button label={t('ws.filter.reset')} variant="secondary" onPress={resetAndClose} style={s.flex} />` dalam satu baris.
  - `applyAndClose`: `if (!canApplyDraft(draft)) return; onApply(draft); onClose();`. `resetAndClose`: `onApply(EMPTY_WORKSPACE_FILTER_DRAFT); onClose();`.
  - `<CalendarPicker visible={picking !== null} value={...} title={...} onSelect={(d) => { if (picking !== null) update({ [picking]: toIsoDate(d) }); setPicking(null); }} onClose={() => setPicking(null)} />` di akhir fragmen, tanpa `minDate`/`maxDate`.
  - Gaya `chips`, `dateRow`, `dateCell`, `dateWrap`, `dateBtn`, `clearBtn`, dan `flex` dipindah dari `WorkspaceScreen` dengan nilai yang sama.

#### screens/WorkspaceScreen.tsx (diubah)

```tsx
const [filter, setFilter] = useState<WorkspaceFilter>(EMPTY_WORKSPACE_FILTER);
// Sheet filter Status dan Tanggal dibuat. Dideklarasikan sebelum return bersyarat. Back sistem ditangani
// FilterSheetFrame (BackGuard) dan Modal onRequestClose.
const [filterOpen, setFilterOpen] = useState<boolean>(false);

const update = (patch: Partial<WorkspaceFilter>) => {
  setFilter((f) => applyWorkspacePatch(f, patch));
  setPage(1);
};
```

Blok filter di cabang `summary.total > 0`:

```tsx
<View style={s.filters}>
  <Input value={filter.query} onChangeText={(query) => update({ query })} ... />
  <View style={s.showingRow}>
    <Txt variant="sub" style={s.flex} accessibilityLiveRegion="polite">
      {t('ws.showing', { from: range.from, to: range.to, n: shown.length })}
    </Txt>
    <FilterButton count={workspaceFilterCount(filter)} onPress={() => setFilterOpen(true)} />
  </View>
</View>
```

- `showingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }`.
- `<WorkspaceFilterSheet visible={filterOpen} onClose={() => setFilterOpen(false)} applied={draftOf(filter)} onApply={update} />` menggantikan `<CalendarPicker ... />` di dalam `Screen`.
- Dihapus dari layar: chip status, `renderDate`, state `picking`, `pickerValue`, `dateInvalid`, `<ErrorText>`, `<CalendarPicker>`, `STATUS_OPTIONS`, `STATUS_TONE`, tipe `DateField`, fungsi `displayDate`, gaya tanggal dan chip, serta impor yang tidak terpakai (`CalendarPicker`, `Chip`, `ErrorText`, `Ionicons`, `isDateRangeInvalid`, `fromIsoDate`, `toIsoDate`, `WorkspaceGroupKey`, `WorkspaceStatusFilter`, `Tone`).
- Tag status tabel memakai `WORKSPACE_STATUS_TONE[row.status]`.
- `reset()` tetap `setFilter(EMPTY_WORKSPACE_FILTER); setPage(1);` dan dipakai tombol `ws.resetFilters` di keadaan tanpa hasil, sehingga pencarian ikut dikosongkan.
- `TablePager`, paging, `CoachTarget ws.summary` dan `ws.projects`, FAB, dan sub-layar tidak berubah.

#### i18n/locales/workspace.ts (diubah)

| Kunci | id | en |
| --- | --- | --- |
| `ws.filter.sheetTitle` | Filter project | Filter projects |
| `ws.filter.apply` | Terapkan | Apply |
| `ws.filter.reset` | Reset | Reset |
| `ws.filter.close` | Tutup | Close |

Kunci lama `ws.filter.status`, `ws.filter.all`, `ws.filter.created`, `ws.filter.from`, `ws.filter.to`, `ws.filter.pickDate`, `ws.filter.clearDate`, `ws.filter.dateInvalid`, dan `ws.status.*` dipakai ulang di sheet. Setelah layar diubah, setiap kunci `ws.*` dicari di `src`. Kunci tanpa pemakai dihapus dari id dan en.

### Coachmark (Requirement 64)

Hanya `i18n/locales/coachmark.ts` yang diubah, lewat `str_replace`:

| Kunci | id | en |
| --- | --- | --- |
| `coach.workspace.2.body` | Cari project dengan nama, lalu ketuk tombol Filter di kanan atas tabel untuk menyaring status dan tanggal dibuat. Ketuk project untuk melihat detail, progres, dan hasil run. | Search projects by name, then tap the Filter button at the top right of the table to filter by status and created date. Tap a project to see its details, progress, and run results. |
| `coach.history.2.body` | Ketuk tombol Filter di kanan atas tabel untuk menyaring tiket berdasarkan project, Jira Task, tanggal, priority, status, demand, dan assignee. Angka di tombol menunjukkan jumlah filter aktif. Tarik layar ke bawah untuk memuat ulang data. | Tap the Filter button at the top right of the table to filter tickets by project, Jira Task, date, priority, status, demand, and assignee. The number on the button shows how many filters are active. Pull the screen down to reload the data. |

`coach.history.2.title` tetap "Filter". `constants/coachSteps.ts` dan `utils/coachmark.ts` tidak diubah, jadi id langkah, `targetId`, urutan, dan versi penanda tetap.

### i18n (ringkasan)

| Berkas | Kunci baru | Kunci dihapus |
| --- | --- | --- |
| `i18n/locales/common.ts` | `filter.button`, `filter.button.a11y` | - |
| `i18n/locales/defectFilterPanel.ts` | - | `defect.filter.add` (bila tidak dipakai lagi) |
| `i18n/locales/workspace.ts` | `ws.filter.sheetTitle`, `ws.filter.apply`, `ws.filter.reset`, `ws.filter.close` | kunci `ws.*` tanpa pemakai setelah pencarian |
| `i18n/locales/coachmark.ts` | - (teks `coach.workspace.2.body` dan `coach.history.2.body` diubah) | - |

## Data Models

### WorkspaceFilter dan Draft_Workspace

```ts
// store/workspaceSummary.ts (tidak berubah)
interface WorkspaceFilter {
  query: string;
  status: WorkspaceStatusFilter; // 'all' | 'done' | 'inProgress' | 'draft'
  dateFrom: string | null;       // YYYY-MM-DD lokal
  dateTo: string | null;
}

// utils/workspaceFilterDraft.ts (baru)
type WorkspaceFilterDraft = Pick<WorkspaceFilter, 'status' | 'dateFrom' | 'dateTo'>;
```

Invarian: `applyWorkspacePatch(f, d).query === f.query` untuk setiap Draft_Workspace `d`. Filter_Workspace yang diterapkan dari sheet tidak memiliki Rentang_Tanggal_Tidak_Valid karena Terapkan nonaktif.

### Hitungan_Filter

| Layar | Fungsi | Field yang dihitung | Rentang |
| --- | --- | --- | --- |
| Workspace | `workspaceFilterCount(filter)` | `status !== 'all'`; `dateFrom !== null \|\| dateTo !== null` | 0 sampai 2 |
| Defect_Tracker | `activeFilterCount(applied)` | `projectId`, `taskKey`, `dateFrom \|\| dateTo`, `priority`, `status`, `demand`, `assignee` (masing-masing `!== null`) | 0 sampai 7 |

### Tampilan_Tombol

| `count` | `showBadge` | `badgeText` | `a11yKey` |
| --- | --- | --- | --- |
| bilangan bulat > 0 | true | `String(count)` | `filter.button.a11y` |
| 0, negatif, pecahan, `NaN`, `Infinity` | false | `''` | `filter.button` |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Properti di bawah berasal dari prework kriteria penerimaan. Kriteria yang tumpang tindih digabung: Tampilan_Tombol (59.5 sampai 59.8, 59.13), hitungan Workspace (60.1 sampai 60.3, 60.6), hitungan Defect (60.4 sampai 60.7), penerapan draft (63.6, 63.12, 63.18), Reset (63.11, 63.19), dan validitas draft (63.9). Kriteria tata letak, wiring, kunci i18n, coachmark, dan dokumentasi diuji dengan Tes_Sumber, contoh, atau smoke (lihat Testing Strategy).

### Property 1: Tampilan Tombol_Filter mengikuti hitungan

*For any* nilai `count` acak (bilangan bulat negatif, 0, positif, pecahan, `NaN`, `Infinity`), `filterButtonView(count).showBadge` benar tepat bila `Number.isInteger(count) && count > 0`; bila benar, `badgeText === String(count)` dan `a11yKey === 'filter.button.a11y'`; bila salah, `badgeText === ''` dan `a11yKey === 'filter.button'`.

**Validates: Requirements 59.5, 59.6, 59.7, 59.8, 59.13**

### Property 2: Hitungan filter Workspace

*For any* Filter_Workspace acak (`query` acak, `status` dari empat nilai, `dateFrom` dan `dateTo` acak atau null), `workspaceFilterCount(f)` sama dengan `(f.status !== 'all' ? 1 : 0) + (f.dateFrom !== null || f.dateTo !== null ? 1 : 0)`, berada di antara 0 dan 2, dan tidak berubah bila `query` diganti teks acak lain.

**Validates: Requirements 60.1, 60.2, 60.3, 60.6**

### Property 3: Hitungan filter Defect_Tracker

*For any* DefectFilters acak, `activeFilterCount(f)` sama dengan jumlah kondisi benar dari `projectId !== null`, `taskKey !== null`, `dateFrom !== null || dateTo !== null`, `priority !== null`, `status !== null`, `demand !== null`, dan `assignee !== null`; berada di antara 0 dan 7; tidak berubah bila hanya `dateFrom`, hanya `dateTo`, atau keduanya diisi (selama sisi lain tetap); dan `activeFilterCount(f) === 0` tepat bila `isDefaultFilters(f)`.

**Validates: Requirements 60.4, 60.5, 60.6, 60.7**

### Property 4: Penerapan Draft_Workspace (round-trip)

*For any* Filter_Workspace `f` dan Draft_Workspace `d` acak, `r = applyWorkspacePatch(f, d)` memenuhi `r.query === f.query`, `draftOf(r)` sama dengan `d`, `applyWorkspacePatch(f, draftOf(f))` sama dengan `f`, dan `f` serta `d` tidak berubah (tidak dimutasi).

**Validates: Requirements 63.6, 63.12, 63.18**

### Property 5: Reset Draft_Workspace

*For any* Filter_Workspace `f` acak, `r = applyWorkspacePatch(f, EMPTY_WORKSPACE_FILTER_DRAFT)` memenuhi `r.query === f.query`, `workspaceFilterCount(r) === 0`, dan `applyWorkspacePatch(r, EMPTY_WORKSPACE_FILTER_DRAFT)` sama dengan `r` (idempoten).

**Validates: Requirements 63.11, 63.19**

### Property 6: Validitas Draft_Workspace

*For any* Draft_Workspace acak (tanggal acak YYYY-MM-DD atau null pada tiap sisi, termasuk Dari sama dengan Sampai), `canApplyDraft(d)` sama dengan `!isDateRangeInvalid(d.dateFrom, d.dateTo)`, sehingga bernilai salah tepat bila kedua tanggal terisi dan `dateFrom > dateTo`.

**Validates: Requirements 63.9**

### Property 7: Filter sheet hanya mempersempit hasil

*For any* daftar baris Workspace acak, Filter_Workspace `f`, dan Draft_Workspace `d`, id baris `filterWorkspaceRows(rows, applyWorkspacePatch(f, d))` adalah subbarisan (urutan sama) dari id baris `filterWorkspaceRows(rows, applyWorkspacePatch(f, EMPTY_WORKSPACE_FILTER_DRAFT))`.

**Validates: Requirements 63.12, 63.19**

## Error Handling

| Situasi | Lapisan | Perilaku |
| --- | --- | --- |
| Rentang tanggal terbalik di Draft_Workspace | `canApplyDraft`, Sheet_Filter_Workspace | `ErrorText` `ws.filter.dateInvalid`, Terapkan nonaktif, sheet tetap terbuka, filter halaman tidak berubah. |
| Key Jira Task tidak valid saat Apply | Sheet_Filter_Defect (tidak berubah) | Galat di field, sheet tetap terbuka. |
| Field Defect lain tidak valid | Sheet_Filter_Defect (tidak berubah) | Pesan `validationMessageKey`, Apply nonaktif. |
| Sheet ditutup tanpa Terapkan (X, backdrop, back) | Kerangka_Sheet | `onClose` saja. Isi dilepas sehingga draft dibuang. Filter yang diterapkan tetap. |
| Back sistem saat CalendarPicker terbuka di atas sheet | `CalendarPicker` (Modal teratas) | Picker tertutup lebih dulu. Back berikutnya menutup sheet. |
| PAT Jira belum tersimpan | Defect_Tracker | Tombol_Filter nonaktif (`!addFilterEnabled`), opacity 0.5, `onPress` tidak dipanggil. |
| `count` bukan bilangan bulat positif | `filterButtonView` | Lencana disembunyikan, label "Filter". |
| Hasil Workspace kosong | Workspace | EmptyState `ws.noMatch` dengan `ws.resetFilters` yang mengosongkan pencarian, status, dan tanggal. Baris_Hitungan tetap tampil sehingga sheet dapat dibuka. |

Semua pesan memakai `ErrorText`, Notice, atau keadaan nonaktif. Tidak ada `Alert.alert`.

### Risiko

- **Tes_Sumber yang mengunci string lama.** `defectTrackerScreen.test.ts`, `coachTargets.test.ts`, `defectFilterSheet.test.ts`, `workspaceTable.test.ts`, `defectFilterPanel.test.ts`, dan `coachSteps.test.ts` mengunci string atau angka yang berubah. Asersi diganti di task yang sama dengan perubahan kodenya, bukan dihapus tanpa pengganti.
- **Perubahan hitungan Defect.** Pengguna yang mengisi Dari dan Sampai sekarang melihat angka 1, bukan 2. Ini sesuai keputusan user 3=b.
- **Teks tur tidak tampil ulang.** Versi penanda tur tidak dinaikkan, jadi pengguna lama tidak melihat teks tur baru secara otomatis.
- **Sorotan tur `hist.actions` selebar baris.** `CoachTarget` membungkus baris, jadi sorotan mencakup ruang kosong di kiri tombol.
- **Kerusakan berkas coach.** Berkas_Coach pernah rusak saat ditulis lewat PowerShell. Perubahan hanya lewat `str_replace` lalu dibaca ulang.

## Testing Strategy

### Pendekatan

- **Tes properti** (fast-check, sudah terpasang) untuk fungsi murni: `filterButtonView`, `workspaceFilterCount`, `activeFilterCount`, `draftOf`, `applyWorkspacePatch`, `canApplyDraft`, dan `filterWorkspaceRows` gabungan draft. Setiap properti diimplementasikan dengan satu tes properti, minimal 100 iterasi (`fc.assert(..., { numRuns: 100 })`). Property 1 sampai 6 wajib. Property 7 tambahan dan opsional.
- **Tes contoh** untuk konstanta dan kasus khusus: `EMPTY_WORKSPACE_FILTER_DRAFT`, `WORKSPACE_STATUS_OPTIONS` (urutan `all`, `done`, `inProgress`, `draft`), `WORKSPACE_STATUS_TONE`, `activeFilterCount` semua field terisi bernilai 7, Dari dan Sampai terisi bernilai 1, dan `workspaceFilterCount` bernilai 2 untuk status dan tanggal terisi.
- **Tes_Sumber** (pola proyek, karena layar dan komponen tidak dirender di Jest) untuk Tombol_Filter, Kerangka_Sheet, kedua sheet, Defect_Tracker, dan Workspace: string JSX, urutan elemen, props, warna tema, dan ketiadaan `Alert.alert`.
- **Tes parity i18n** untuk kunci baru (`filter.button*`, `ws.filter.sheetTitle`, `ws.filter.apply`, `ws.filter.reset`, `ws.filter.close`), pemeriksaan bahwa kunci yang dihapus tidak ada di id dan en, dan teks coach baru.
- **Smoke** di task verifikasi akhir: `tsc --noEmit`, jest penuh, `STATE_VERSION` 2, Berkas_Terkunci utuh, `package.json` tanpa dependensi baru, tanpa berkas sementara, tanpa identifier rusak.

### Tag tes properti

Setiap tes properti diberi komentar dengan format:

```ts
// Feature: phase12-enhancement-filter, Property 2: Hitungan filter Workspace
```

### Berkas tes

| Berkas | Isi |
| --- | --- |
| `utils/__tests__/filterCount.test.ts` (baru) | Property 1, Property 2; contoh hitungan Workspace dan Tampilan_Tombol |
| `utils/__tests__/defectFilterPanel.test.ts` (diubah) | Property 3 (menggantikan tes "count never exceeds 8" dan bagian hitungan Property 16 Phase 12 Enhancement); contoh 7; asersi validasi `taskKey` Property 16 tetap; tes `filterButtonLabel` dihapus di task 61 |
| `components/__tests__/filterButton.test.ts` (baru) | Tes_Sumber `FilterButton.tsx` (ikon, teks, `filterButtonView`, `minHeight: 44`, warna tema, `accessibilityRole`, `accessibilityState`, opacity 0.5, tanpa `useState`, tanpa hex, tanpa `Alert.alert`); parity dan nilai `filter.button*` |
| `components/__tests__/filterSheetFrame.test.ts` (baru) | Tes_Sumber `FilterSheetFrame.tsx` (Modal, `{visible ? (`, `SafeAreaProvider`, BackGuard, backdrop, header, `SHEET_MAX_RATIO = 0.85`, `insets.bottom`, `keyboardShouldPersistTaps`); kedua sheet memakai `<FilterSheetFrame` |
| `components/defect/__tests__/defectFilterSheet.test.ts` (diubah) | Asersi kerangka dipindah ke `filterSheetFrame.test.ts`; sheet memakai `<FilterSheetFrame` dengan judul dan label tutup, tanpa `<Modal`, `CalendarPicker` di `SheetContent`; daftar kunci tanpa `defect.filter.add` (task 61) |
| `screens/__tests__/defectTrackerScreen.test.ts` (diubah) | Baris_Aksi_Defect berisi satu `<FilterButton` dalam View `flexDirection: 'row'` dan `justifyContent: 'flex-end'`; props `count`, `disabled`, `onPress`; tanpa `filterButtonLabel`, `defect.filter.add`, dan `width: '100%'`; urutan dengan `{data}` |
| `components/coach/__tests__/coachTargets.test.ts` (diubah) | `hist.actions` membungkus View baris berisi `<FilterButton` |
| `utils/__tests__/workspaceFilterDraft.test.ts` (baru) | Property 4, 5, 6 (wajib) dan Property 7 (opsional); contoh konstanta |
| `components/__tests__/workspaceFilterSheet.test.ts` (baru) | Tes_Sumber sheet Workspace (FilterSheetFrame, draft dari `applied`, chip, CalendarPicker, galat, Terapkan, Reset); parity `ws.filter.*` baru |
| `screens/__tests__/workspaceTable.test.ts` (diubah) | Asersi CalendarPicker dan chip dipindah ke sheet; Baris_Hitungan; `filterOpen` sebelum return bersyarat; `onApply={update}`; `setFilter(` tetap dua |
| `constants/__tests__/coachSteps.test.ts` (diubah) | Teks `coach.workspace.2.body` dan `coach.history.2.body` menyebut tombol Filter di kanan atas tabel; tarik untuk refresh tetap |

Perintah tes satu berkas: `npx jest <pola> --forceExit` dari folder `QAvolution`. Pemeriksaan tipe: `npx tsc --noEmit`.
