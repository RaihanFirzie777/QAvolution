# Design: Phase 13 Dashboard Redesign

## Overview

Perubahan ini hanya menyentuh lapis tampilan Dashboard:

1. **Helper murni baru** `utils/dashboardView.ts`: `sprintExecution`, `formatPercent1`, `formatHistoryTime`, `historyDescriptionParts`. Semua perhitungan dan format teks baru ada di sini supaya bisa dites tanpa merender layar.
2. **Project Scenario.** `RecentProjectsTable` tidak lagi berupa tabel tiga kolom. Tiap baris berisi judul (maks. 2 baris), baris "Terakhir diakses: …" di bawahnya, dan Tag status di kanan atas.
3. **Pilih Produk dan Ringkasan Sprint.** Teks Kartu_Produk diganti. Tombol "Atur tanggal" pindah ke kanan atas Kartu_Sprint (kecil, tanpa ikon), teks hari kerja dipendekkan.
4. **Progres Eksekusi Sprint** di kartu statistik kedua: label, "x / y (z%)", dan bar bertumpuk Pass/Fail/Blocked.
5. **Riwayat Terakhir.** Tag jenis dan waktu ringkas sebaris, deskripsi dengan judul scenario tebal dan key Jira monospace. `HISTORY_MAX_HEIGHT` dihitung ulang.

Data tersimpan, `AppState`, `STATE_VERSION` (2), dan selector (`sprintScenarioSummary`, `recentProjects`, `quickHistory`) tidak berubah.

Sumber kode yang dibaca saat merancang: `screens/DashboardScreen.tsx`, `components/RecentProjectsTable.tsx`, `components/ui/index.tsx` (`Txt` variant, `Tag`, `Button`, `Card` padding 14, `Stats` flush `marginHorizontal: -14, marginBottom: -14`), `components/project/RunSummaryCard.tsx` (bar bertumpuk yang sudah ada), `utils/projectSummary.ts`, `utils/lastActivityLabel.ts`, `utils/defectRate.ts` (`formatRate`), `store/sprintScenarioSummary.ts`, `store/defectActivity.ts`, `store/scenario.ts` (deskripsi `Update status`), `i18n/messages.ts`, `i18n/I18nProvider.tsx`, `i18n/locales/dashboard.ts`, `i18n/locales/coachmark.ts`, `screens/SelectProductScreen.tsx`, serta Tes_Sumber yang membaca Dashboard dan tabel. Tidak ada riset eksternal yang dibutuhkan: semua pola (bar bertumpuk, format persen satu desimal, Txt bersarang) sudah dipakai di kode.

Jest proyek memakai preset `jest-expo` (Babel, tanpa pemeriksaan tipe), jadi `tsc --noEmit` dijalankan terpisah di checkpoint.

### Keputusan desain

| Keputusan | Pilihan | Alasan |
| --- | --- | --- |
| Format tanggal/jam riwayat | Tabel nama bulan manual (`id`/`en`) dan jam 24 jam dua digit dari `getHours`/`getMinutes` lokal | Hasil sama di Hermes (Android) dan Node (jest), tidak bergantung data ICU. `toLocaleString` di Hermes bisa berbeda untuk `id`. |
| Parameter locale helper | `'id' \| 'en'` (dipanggil dengan `lang` dari `useI18n`) | Sama dengan `formatRate`. `locale` (`id-ID`/`en-GB`) tetap dipakai `formatLastActivity`. |
| Persen nol | `0,0%` / `0.0%` | Konsisten satu desimal untuk semua nilai, termasuk total 0. |
| Pemisah Pola_Tiket | ` · ` diganti ` • ` | Mengikuti mockup ("2 tickets • BRIMO25-41530"); data tersimpan tetap ` · `. |
| Pola_Status | Prefiks `Scenario ` dan tanda kutip tidak ditampilkan; judul tebal, lalu `: <sisa>` | Mengikuti keputusan user (`[bold "Judul", plain ": sisa"]`). |
| Jam kosong di Baris_Project | Kunci kedua `dash.recent.lastLineDate` ("Terakhir diakses: {date}") | Lebih jelas daripada memotong templat di kode; kedua bahasa tetap lewat i18n. |
| Ikon tombol Buka | `icon="open-outline"` dihapus | Label baru sudah berisi "↗"; ikon tambahan menjadi dobel. |
| `dash.activeProduct` di SelectProductScreen | SelectProductScreen pindah ke kunci baru `dash.selectedProduct` ("Produk aktif" / "Active product") | Teks baru "Ketuk untuk ganti" hanya cocok untuk Dashboard; layar Select Product tetap menampilkan teks lama. |
| Posisi Progres_Sprint | Di atas `Stats` di dalam Kartu_Statistik_TC | `Stats` flush harus anak terakhir Card (margin bawah −14). Ruang atas kartu yang sekarang kosong (padding 14 sebelum garis atas `Stats`) terisi. `components/ui` tidak perlu diubah. |
| Komponen Progres_Sprint | Fungsi komponen lokal `SprintProgress` di `DashboardScreen.tsx` | Hanya dipakai satu tempat; tidak menambah berkas komponen. |

## Architecture

```mermaid
flowchart TD
  ST[AppState] --> SSS["sprintScenarioSummary(state, productId, sprintWindow)"]
  SSS --> SE["sprintExecution({ pass, fail, blocked, total: testCases })<br/>utils/dashboardView.ts"]
  SE --> RS["runSegments<br/>utils/projectSummary.ts"]
  SE --> FP["formatPercent1(percent, lang)"]
  SE --> SP["SprintProgress (lokal di DashboardScreen)"]
  FP --> SP
  ST --> QH["quickHistory(state, productId)"]
  QH --> HT["formatHistoryTime(createdAt, lang, now)"]
  QH --> TM["tm(a.description)"] --> HD["historyDescriptionParts(text)"]
  HT --> HE[Entri Riwayat_Terakhir]
  HD --> HE
  ST --> RP["recentProjects(state, productId)"] --> RPT["RecentProjectsTable<br/>(judul, lastLine, Tag)"]
  RPT --> FLA["formatLastActivity(iso, locale)"]
```

Susunan Dashboard (atas ke bawah) setelah perubahan:

```mermaid
flowchart TD
  A["AppBar"] --> B["CoachTarget dash.product: SectionLabel + ListGroup<br/>Row (logo, nama, 'Produk aktif • Ketuk untuk ganti') + Button 'Buka App ↗'"]
  B --> C["SectionLabel Project Scenario + CoachTarget dash.newProject"]
  C --> D["CoachTarget dash.recent: RecentProjectsTable (baris baru)"]
  D --> E["CoachTarget dash.viewAll"]
  E --> F["CoachTarget dash.sprint: SectionLabel<br/>Kartu_Sprint (header kiri teks, kanan tombol kecil; form saat editing)<br/>Card Stats project<br/>Card [SprintProgress, Stats TC]"]
  F --> G["Riwayat_Terakhir: SectionLabel + ScrollView maxHeight HISTORY_MAX_HEIGHT<br/>entri: [Tag jenis | waktu] / deskripsi bersarang"]
```

## Components and Interfaces

### utils/dashboardView.ts (baru, murni)

```ts
import type { SummaryCounts } from './projectSummary';
import { runSegments } from './projectSummary';

export type DashLocale = 'id' | 'en';

export type SprintExecution = {
  /** Pass + Fail + Blocked, dijepit ke total. */
  executed: number;
  /** Total TC (0 bila tidak valid). */
  total: number;
  /** executed ÷ total × 100 tanpa pembulatan, 0..100; 0 bila total 0. */
  percent: number;
  /** Persen segmen bar, sama dengan runSegments. */
  segments: { pass: number; fail: number; blocked: number };
};

export function sprintExecution(counts: SummaryCounts): SprintExecution;
export function formatPercent1(value: number, locale: DashLocale): string;
export function formatHistoryTime(iso: string, locale: DashLocale, now: Date): string;

export type DescriptionPart = { kind: 'bold' | 'mono' | 'plain'; text: string };
export function historyDescriptionParts(text: string): DescriptionPart[];
```

**`sprintExecution`**

- `safe(v) = Number.isFinite(v) && v > 0 ? v : 0` (aturan sama dengan `projectSummary.ts`).
- `total = safe(counts.total)`. Bila `total === 0` → `{ executed: 0, total: 0, percent: 0, segments: { pass: 0, fail: 0, blocked: 0 } }`.
- `executed = Math.min(total, safe(pass) + safe(fail) + safe(blocked))`.
- `percent = Math.min(100, Math.max(0, (executed / total) * 100))`.
- `segments = runSegments(counts)`. Untuk data konsisten (`pass + fail + blocked ≤ total`), jumlah segmen sama dengan `percent` (selisih floating point ≤ 1e-9).
- Berbeda dengan `executedPercent` (dibulatkan ke bilangan bulat), `percent` tidak dibulatkan; pembulatan ke satu desimal terjadi di `formatPercent1`.

**`formatPercent1`**

- Nilai tidak hingga → 0. `fixed = value.toFixed(1)`; `id` → `fixed.replace('.', ',')`; hasil `${fixed}%`.
- Contoh: `6.8965…` → `6,9%` / `6.9%`; `0` → `0,0%` / `0.0%`; `100` → `100,0%` / `100.0%`.
- Format sama dengan `formatRate` di `utils/defectRate.ts`, tetapi tanpa Tanda_Kosong karena Progres_Sprint selalu punya angka.

**`formatHistoryTime`**

- `d = new Date(iso)`; `Number.isNaN(d.getTime())` (termasuk masukan bukan string) → kembalikan `iso` apa adanya (`String(iso)` bila bukan string).
- Bulan singkat:
  - `id`: `Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des`
  - `en`: `Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec`
- `day = d.getDate()` tanpa nol di depan; `HH = pad2(d.getHours())`, `mm = pad2(d.getMinutes())`; pemisah jam `.` (`id`) atau `:` (`en`).
- `yearPart = d.getFullYear() !== now.getFullYear() ? \` ${d.getFullYear()}\` : ''`.
- Hasil: `${day} ${month}${yearPart} • ${HH}${sep}${mm}`, mis. `30 Des • 06.53`, `30 Dec 2024 • 06:53`.
- Semua komponen memakai waktu lokal perangkat, sama dengan `formatTimestamp` lama (`toLocaleString`).

**`historyDescriptionParts`**

Dicoba berurutan:

1. Pola_Status: `/^Scenario "(.+)"(: [^"]*)$/s`. Grup 1 (judul, serakah sampai tanda kutip terakhir yang diikuti `: `) → `bold`; grup 2 (`: <sisa>`, tanpa tanda kutip) → `plain`. Contoh: `Scenario "Transfer BI-FAST": 1 Pass, 1 Fail, 1 Blocked dari 3 test case` → `[bold "Transfer BI-FAST", plain ": 1 Pass, 1 Fail, 1 Blocked dari 3 test case"]`.
2. Pola_Tiket: `/^(\d+ (?:tiket|tickets?)) · (.+)$/s`. Grup 1 → `plain`, lalu `plain " • "`, grup 2 → `mono`. Contoh: `2 tickets · BRIMO25-41530` → `[plain "2 tickets", plain " • ", mono "BRIMO25-41530"]`; `3 tiket · BRIMO-1` (id) → `[plain "3 tiket", plain " • ", mono "BRIMO-1"]`.
3. Selain itu → `[{ kind: 'plain', text }]` dengan `text` persis masukan (termasuk string kosong, `<KEY> · <judul>` satu tiket, `3 tiket` tanpa KEY, dan `Scenario "": x`).

Gabungan `parts.map(p => p.text).join('')` sama dengan teks tampil yang diharapkan:

- Pola_Status → `judul + ': <sisa>'`.
- Pola_Tiket → teks masukan dengan ` · ` pertama diganti ` • `.
- Lainnya → teks masukan.

### components/RecentProjectsTable.tsx

Struktur baris baru:

```tsx
<Pressable /* onPress, accessibilityRole, accessibilityLabel dash.recent.rowLabel, accessibilityHint tetap */
  style={({ pressed }) => [s.row, i > 0 && s.rowBorder, pressed && { opacity: 0.7 }]}>
  <View style={s.main}>
    <Txt variant="rowTitle" numberOfLines={2}>{project.title}</Txt>
    <Txt variant="small" numberOfLines={1}>{lastLine}</Txt>
  </View>
  <Tag label={statusLabel} tone={STATUS_TONE[group]} />
</Pressable>
```

- `lastLine = last.time !== '' ? t('dash.recent.lastLine', { date: last.date, time: last.time }) : t('dash.recent.lastLineDate', { date: last.date })`.
- Gaya: `row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: RECENT_ROW_PADDING }`, `main: { flex: 1, minWidth: 0, gap: 4 }`. `alignItems: 'flex-start'` membuat Tag (tinggi ±20) sejajar baris pertama judul (lineHeight 21).
- Dihapus: `headRow`, `colName`, `colStatus`, `colDate`, `COL_STATUS`, `COL_DATE`, dan tiga `t('dash.recent.col*')`.
- Tetap: `table`, `rowBorder`, `empty`, `RECENT_ROW_PADDING` (16), `STATUS_TONE`, `testID`, `rows.slice(0, RECENT_PROJECTS_LIMIT)`, `project.lastActivityAt ?? project.createdAt`, tanpa `height:` dan tanpa ScrollView.
- Komentar kepala berkas dan dokumentasi prop `emptyText` ("di bawah judul kolom") diperbarui.

### screens/DashboardScreen.tsx

**Kartu_Produk** (di dalam `<CoachTarget id="dash.product">`, struktur tetap)

- Row tetap memakai `subtitle={t('dash.activeProduct')}` (teks baru dari kamus).
- `<Button label={t('dash.open')} accessibilityLabel={t('dash.openA11y', { name })} variant="secondary" size="sm" disabled={openingId !== null} onPress={() => handleOpen(activeProduct)} />`, tanpa `icon`.

**Kartu_Sprint**

```tsx
<Card>
  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Txt variant="title">{productName}</Txt>
      <Txt variant="rowTitle">{formatSprintDate(start)} – {formatSprintDate(end)}</Txt>
      <Txt variant="small">{t('dash.sprintDays', { n: workingDayCount })}</Txt>
    </View>
    {!editing && (
      <Button label={t('dash.sprintSet')} variant="secondary" size="sm" onPress={openForm} />
    )}
  </View>
  {editing && (<View style={{ gap: 12 }}>{/* form lama tanpa perubahan */}</View>)}
</Card>
```

- `rowTitle` = `font.semibold` 15, yaitu tanggal tebal.
- Cabang `editing ? form : Button` lama diganti `{editing && form}`; tombol bawah lama (dengan `icon="calendar-outline"`) dihapus.

**Kartu_Statistik_TC**

```tsx
const execution = sprintExecution({ pass: counts.pass, fail: counts.fail, blocked: counts.blocked, total: counts.testCases });
...
<Card>
  <SprintProgress execution={execution} />
  <Stats items={[/* empat item lama */]} />
</Card>
```

`SprintProgress` (fungsi komponen lokal):

```tsx
function SprintProgress({ execution }: { execution: SprintExecution }) {
  const { c } = useTheme();
  const { t, lang } = useI18n();
  const vars = { done: execution.executed, total: execution.total, pct: formatPercent1(execution.percent, lang) };
  const seg = execution.segments;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Txt variant="sub" style={{ flexShrink: 1 }}>{t('dash.sprintProgress')}</Txt>
        <Txt variant="sub" style={{ fontFamily: font.semibold, color: c.ink }}>{t('dash.sprintProgressValue', vars)}</Txt>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('dash.sprintProgressA11y', vars)}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(execution.percent) }}
        style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.neutralTile }}
      >
        <View style={{ width: `${seg.pass}%`, backgroundColor: c.ok }} />
        <View style={{ width: `${seg.fail}%`, backgroundColor: c.danger }} />
        <View style={{ width: `${seg.blocked}%`, backgroundColor: c.warn }} />
      </View>
    </View>
  );
}
```

- Urutan sumber: label → nilai → bar → segmen Pass, Fail, Blocked; `SprintProgress` sebelum `<Stats` di Card kedua.
- Kartu `Stats` pertama tidak berubah.

**Riwayat_Terakhir**

```tsx
const { t, tm, lang } = useI18n();
const now = new Date();
...
<View key={a.id} style={{ padding: 14, gap: 6 }}>
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
    <Tag label={tm(a.type)} tone="brand" />
    <Txt variant="meta" numberOfLines={1}>{formatHistoryTime(a.createdAt, lang, now)}</Txt>
  </View>
  <Txt variant="sub">
    {historyDescriptionParts(tm(a.description)).map((p, i) =>
      p.kind === 'bold' ? <Txt key={i} variant="sub" style={{ fontFamily: font.semibold, color: c.ink }}>{p.text}</Txt>
      : p.kind === 'mono' ? <Txt key={i} variant="sub" style={{ fontFamily: font.mono }}>{p.text}</Txt>
      : p.text)}
  </Txt>
</View>
```

- `c` didapat dari `useTheme()` di `ActiveProductSections`.
- `formatTimestamp` dihapus (tidak ada pemakai lain di berkas). `locale` di `ActiveProductSections` dilepas dari destrukturisasi bila tidak dipakai lagi.

**Perhitungan `HISTORY_MAX_HEIGHT`**

| Unsur entri | Tinggi (dp) |
| --- | --- |
| Padding atas + bawah | 14 × 2 = 28 |
| Baris 1: max(Tag ±20, meta lineHeight 17) | 20 |
| Gap | 6 |
| Baris 2: deskripsi `sub` satu baris (lineHeight 19) | 19 |
| **Satu entri** | **73** |

Lima entri + 4 garis pemisah (1) + border ListGroup (2) = 5 × 73 + 4 + 2 = 371. Dibulatkan ke **376**: garis pemisah entri keenam dan ±4 dp isinya terlihat sebagai tanda masih bisa di-scroll, sama dengan pembulatan 486 → 490 sebelumnya. Komentar konstanta diganti dengan perhitungan ini. Nilai lama 490 kini akan memperlihatkan ±6,5 entri karena baris meta hilang.

### screens/SelectProductScreen.tsx

Satu baris: `t('dash.activeProduct')` → `t('dash.selectedProduct')`. Tidak ada perubahan lain.

### i18n/locales/dashboard.ts

| Kunci | id | en | Status |
| --- | --- | --- | --- |
| `dash.activeProduct` | Produk aktif • Ketuk untuk ganti | Active product • Tap to switch | diubah |
| `dash.selectedProduct` | Produk aktif | Active product | baru |
| `dash.open` | Buka App ↗ | Open App ↗ | diubah |
| `dash.sprintDays` | {n} hari kerja (Sen–Jum, di luar libur) | {n} working days (Mon–Fri, excl. holidays) | diubah |
| `dash.recent.lastLine` | Terakhir diakses: {date} • {time} | Last accessed: {date} • {time} | baru |
| `dash.recent.lastLineDate` | Terakhir diakses: {date} | Last accessed: {date} | baru |
| `dash.sprintProgress` | Progres Eksekusi Sprint | Sprint Execution Progress | baru |
| `dash.sprintProgressValue` | {done} / {total} ({pct}) | {done} / {total} ({pct}) | baru |
| `dash.sprintProgressA11y` | Progres eksekusi sprint: {done} dari {total} test case dieksekusi ({pct}) | Sprint execution progress: {done} of {total} test cases executed ({pct}) | baru |
| `dash.recent.colTitle`, `dash.recent.colStatus`, `dash.recent.colLast` | – | – | dihapus |

`dash.openA11y`, `dash.sprintSet`, dan `dash.recent.rowLabel` tetap. Kunci lain yang yatim setelah perubahan dicari dengan grep di task 106.

### Coachmark

Sasaran (`dash.product`, `dash.newProject`, `dash.recent`, `dash.viewAll`, `dash.sprint`) dan `SCREEN_TOUR_VERSIONS` tidak berubah. Teks `coach.dashboard.1.body` ("Tombol Open") dan `coach.dashboard.5.body` ("tombol Atur tanggal", "Kartu di bawahnya…") masih benar untuk tampilan baru, jadi berkas coach tidak diubah.

## Data Models

Tidak ada perubahan `AppState`, `Activity`, `Project`, penyimpanan, atau `STATE_VERSION` (tetap 2). Tipe baru hanya tipe tampilan di memori:

```ts
type DashLocale = 'id' | 'en';
type SprintExecution = {
  executed: number;
  total: number;
  percent: number;
  segments: { pass: number; fail: number; blocked: number };
};
type DescriptionPart = { kind: 'bold' | 'mono' | 'plain'; text: string };
```

Invarian:

- `SprintExecution`: `0 ≤ executed ≤ total`, `0 ≤ percent ≤ 100`, `segments` = `runSegments(counts)`, `segments.pass + segments.fail + segments.blocked ≤ 100`; `total = 0` → semua 0.
- `DescriptionPart[]`: untuk Pola_Status dan Pola_Tiket semua bagian `text` tidak kosong; untuk teks lain tepat satu bagian `plain` berisi teks asli.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Refleksi properti: kriteria 103.2 dan 103.3 digabung ke Property 1 karena generator total mencakup nilai tidak valid. Kriteria 103.10, 103.11, dan 103.12 digabung ke Property 2 (tiga cabang generator, satu aturan gabungan teks). Kriteria 103.7 dan 103.8 digabung ke Property 3 karena format dan aturan tahun dicek dengan mengurai hasil yang sama. `formatPercent1` (103.4 sampai 103.6) dites dengan contoh unit karena model referensinya (`toFixed(1)` + ganti pemisah) sama dengan implementasinya. Kriteria tampilan, wiring layar, dan i18n dites dengan contoh dan Tes_Sumber.

### Property 1: sprintExecution konsisten

*For any* `pass`, `fail`, `blocked`, dan `total` acak (bilangan bulat 0..500, ditambah nilai negatif, pecahan, `NaN`, dan `Infinity`), `sprintExecution({ pass, fail, blocked, total })` menghasilkan `0 ≤ executed ≤ total`, `0 ≤ percent ≤ 100`, `segments` sama persis dengan `runSegments({ pass, fail, blocked, total })`, dan `segments.pass + segments.fail + segments.blocked ≤ 100 + 1e-9`. Bila total tidak valid atau 0, semua nilai 0. Bila data konsisten (bilangan bulat ≥ 0 dengan `pass + fail + blocked ≤ total`, total > 0), `executed = pass + fail + blocked`, `percent = executed / total × 100`, dan jumlah segmen sama dengan `percent` (selisih ≤ 1e-9).

**Validates: Requirements 103.2, 103.3**

### Property 2: historyDescriptionParts mempertahankan isi teks

*For any* judul tidak kosong (karakter apa pun, termasuk tanda kutip dan `": `) dan sisa tanpa tanda kutip, `historyDescriptionParts(\`Scenario "${judul}": ${sisa}\`)` sama dengan `[{ kind: 'bold', text: judul }, { kind: 'plain', text: \`: ${sisa}\` }]`. *For any* bilangan `n` ≥ 0, kata `w` ∈ {`tiket`, `ticket`, `tickets`}, dan KEY tidak kosong, `historyDescriptionParts(\`${n} ${w} · ${KEY}\`)` sama dengan `[{ kind: 'plain', text: \`${n} ${w}\` }, { kind: 'plain', text: ' • ' }, { kind: 'mono', text: KEY }]`. *For any* string yang tidak diawali `Scenario "` dan tidak diawali digit, hasilnya tepat `[{ kind: 'plain', text }]` dengan `text` persis masukan. Pada ketiga cabang, gabungan `parts.map(p => p.text).join('')` sama dengan teks tampil yang diharapkan (`judul + ': ' + sisa`, masukan dengan ` · ` pertama diganti ` • `, atau masukan apa adanya).

**Validates: Requirements 103.10, 103.11, 103.12**

### Property 3: formatHistoryTime menampilkan tahun hanya bila berbeda

*For any* tanggal valid `d` (tahun 1971..2099) dan `now` acak (sebagian dipaksa satu tahun lokal dengan `d`), serta locale ∈ {`id`, `en`}, `formatHistoryTime(d.toISOString(), locale, now)` cocok dengan pola `^(\d{1,2}) (\S+)(?: (\d{4}))? • (\d{2})([.:])(\d{2})$` dengan: hari = `d.getDate()`, bulan = tabel bulan locale indeks `d.getMonth()`, jam dan menit = `d.getHours()` dan `d.getMinutes()` (dua digit), pemisah `.` untuk `id` dan `:` untuk `en`, dan grup tahun ada jika dan hanya jika `d.getFullYear() !== now.getFullYear()`, dengan nilai sama dengan `d.getFullYear()`.

**Validates: Requirements 103.7, 103.8**

## Error Handling

| Keadaan | Penanganan |
| --- | --- |
| `testCases` 0 (sprint tanpa TC) | `sprintExecution` mengembalikan semua 0; Progres_Sprint "0 / 0 (0,0%)" dengan bar hanya track `c.neutralTile`. |
| Hitungan tidak konsisten (Pass + Fail + Blocked > total) | `executed` dijepit ke total, `percent` ≤ 100, `runSegments` memotong berurutan Pass, Fail, Blocked. Tidak terjadi untuk `sprintScenarioSummary` (selalu `testCases = pass + fail + blocked + notYet`), tetapi helper tetap aman. |
| `createdAt` aktivitas rusak | `formatHistoryTime` mengembalikan teks mentah, sama dengan `formatTimestamp` lama. |
| Deskripsi tidak mengikuti pola | Satu bagian `plain` berisi teks asli; tidak ada teks yang hilang. |
| Judul scenario berisi tanda kutip atau `": ` | Regex serakah memilih tanda kutip terakhir yang diikuti `: ` tanpa tanda kutip sesudahnya; judul tetap utuh. |
| `lastActivityAt` rusak di Baris_Project | `formatLastActivity` mengembalikan teks mentah dengan jam kosong → `dash.recent.lastLineDate`. |
| Gagal membuka aplikasi produk | Perilaku lama: `Notice` dengan `tm(message.text)`. |

Tidak ada `Alert.alert` baru; semua keadaan tampil di dalam kartu.

## Testing Strategy

Pendekatan ganda: tes properti untuk logika murni `utils/dashboardView.ts` dan tes unit atau Tes_Sumber untuk contoh, cabang batas, tampilan, dan i18n. Tampilan kartu dan baris tidak memakai PBT karena keluarannya rendering; proyek tidak memakai react-native-testing-library, jadi tampilan diperiksa lewat Tes_Sumber seperti tes lain.

**Tes properti**

- Library: `fast-check` (sudah ada di devDependencies, tanpa paket baru).
- Minimal 100 iterasi per properti (`{ numRuns: 100 }` atau lebih).
- Satu tes properti per Correctness Property, dengan komentar tag: `// Feature: phase13-dashboard-redesign, Property N: <judul>`.
- Lokasi: `utils/__tests__/dashboardView.test.ts` (Property 1, 2, 3).
- Generator Property 3 membangun `Date` dari komponen lokal (`new Date(y, m, d, h, min)`) supaya tidak bergantung zona waktu mesin CI.

**Tes unit (`utils/__tests__/dashboardView.test.ts`)**

- `sprintExecution`: 3/1/0 dari 58 → executed 4; total 0 → semua 0; data tidak konsisten dijepit.
- `formatPercent1`: `4/58×100` → `6,9%` (id) dan `6.9%` (en); 0 → `0,0%`/`0.0%`; 100 → `100,0%`/`100.0%`; `NaN` → `0,0%`.
- `formatHistoryTime`: 30 Desember 06:53 tahun sama → `30 Des • 06.53` dan `30 Dec • 06:53`; tahun berbeda → `30 Des 2024 • 06.53`; ISO rusak (`'bukan tanggal'`, `''`) → apa adanya.
- `historyDescriptionParts`: deskripsi `Update status` dari `store/scenario.ts`; `3 tiket · BRIMO-1` (id) dan `translateMessage('2 tiket · BRIMO25-41530')` → `2 tickets • BRIMO25-41530` (en); `1 ticket · X`; teks lain (`BRIMO-12 · Tombol tidak berfungsi`, `3 tiket`, `Scenario "": x`, `''`) → satu bagian plain.
- Contoh teks Progres_Sprint lewat kamus: `DICT[lang]['dash.sprintProgressValue']` dengan `{done}`, `{total}`, `{pct}` diganti hasil helper (atau `translate` dari `i18n/I18nProvider` bila impornya aman di jest) → `4 / 58 (6,9%)`, `4 / 58 (6.9%)`, `0 / 0 (0,0%)`, `0 / 0 (0.0%)`.
- Tes sumber modul: `utils/dashboardView.ts` tidak mengimpor `react` atau `react-native`.

**Tes_Sumber (asersi lama diganti asersi setara)**

- `screens/__tests__/recentProjectsDashboard.test.ts`: asersi "tiga kolom Judul, Status, Terakhir diakses" diganti: tidak ada `headRow`, `COL_STATUS`, `COL_DATE`, atau `t('dash.recent.col`; ada `numberOfLines={2}` pada judul, `t('dash.recent.lastLine'` dan `t('dash.recent.lastLineDate'` dengan cabang `last.time !== ''`, `alignItems: 'flex-start'` pada baris, Tag sesudah blok judul; tetap tanpa ScrollView horizontal dan tanpa `height:`. Daftar kunci di "teks tabel" diganti `dash.recent.lastLine`, `dash.recent.lastLineDate`, `dash.recent.rowLabel`, `dash.recent.empty`, `dash.recent.noProduct`, `dash.viewAll`; ditambah `dash.recent.col*` tidak ada di id dan en.
- `screens/__tests__/selectProduct.test.ts`: asersi `<Button label={t('dash.open')}` tetap berlaku (tombol tetap satu); ditambah blok tombol tanpa `icon=`, dan `select` memakai `t('dash.selectedProduct')`.
- Tes sumber Dashboard baru `screens/__tests__/dashboardRedesign.test.ts`: header Kartu_Sprint (urutan title → tanggal → `dash.sprintDays` → `{!editing && (` → `Button` `dash.sprintSet` `variant="secondary"` `size="sm"` tanpa `calendar-outline`), satu `t('dash.sprintSet')`; `sprintExecution({` dengan `total: counts.testCases`; `<SprintProgress` sebelum `<Stats` kedua dan dua `<Stats`; warna `c.ok`, `c.danger`, `c.warn`, `c.neutralTile`; `accessibilityRole="progressbar"` dan `dash.sprintProgressA11y`; Riwayat: `formatHistoryTime(a.createdAt, lang, now)`, `historyDescriptionParts(tm(a.description))`, `font.semibold`, `font.mono`, `HISTORY_MAX_HEIGHT = 376`, tidak ada `formatTimestamp`, `nestedScrollEnabled`, `dash.historyEmpty`; tanpa literal hex/rgba di DashboardScreen dan RecentProjectsTable; tanpa `Alert.alert`.
- `i18n/__tests__/dashboard.labels.test.ts`: nilai teks baru dan diubah id/en sesuai tabel i18n; set kunci `dash.*` id dan en identik (asersi lama tetap).
- `components/coach/__tests__/coachTargets.test.ts`, `utils/__tests__/newProjectMenu.test.ts`, dan `screens/scenario/__tests__/shareImportScreen.test.ts` tidak perlu diubah; dijalankan untuk memastikan sasaran coachmark dan menu tetap.

**Verifikasi akhir**: `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`; `git diff --stat` kosong untuk Berkas_Terkunci dan `package*.json`; `app.json` hanya berbeda di `versionCode` (sudah berbeda dari HEAD sebelum spec ini); `STATE_VERSION` tetap 2; grep hex/rgba dan `Alert.alert` di berkas yang diubah; grep salah ketik `wieth|eashboare|voie|targetIe`; grep kunci i18n yatim; hapus berkas TEMP.
