# Design Document: Phase 13 Cleanup

## Overview

Fase ini tidak mengubah perilaku aplikasi. Isinya tiga pembersihan: (1) menghapus Modul_Mati beserta Tes_Eksklusif dan Locale_Wizard, (2) mengganti Impor_Barrel ikon dan font menjadi Impor_Per_Keluarga dan Impor_Per_Bobot agar Metro hanya membundel TTF yang dipakai, dan (3) menghapus Berkas_Lokal_Sisa. Satu-satunya Berkas_Terkunci yang berubah adalah baris impor `screens/LoginScreen.tsx`, dengan hash Tes_Preservation diperbarui. Tidak ada paket baru, perubahan native, atau pengaturan build.

## Temuan

- `dist/QAvolution.apk` 40,8 MB. Di dalamnya ada 47 TTF (9,2 MB mentah): 19 keluarga dari `@expo/vector-icons` dan 28 bobot IBM Plex Sans/Mono.
- Penyebab ikon: barrel `@expo/vector-icons` mengekspor semua keluarga, dan setiap keluarga memanggil `require()` atas TTF-nya. Metro memperlakukan `require` aset sebagai dependensi statis, jadi semua TTF masuk APK walaupun hanya `Ionicons` yang dirender. Subpath `@expo/vector-icons/Ionicons` mengekspor komponen yang sama sebagai ekspor default.
- Penyebab font: barrel `@expo-google-fonts/ibm-plex-sans` dan `ibm-plex-mono` me-`require` semua bobot. Subpath per bobot (misalnya `@expo-google-fonts/ibm-plex-sans/400Regular`) mengekspor konstanta bernama yang sama, misalnya `IBMPlexSans_400Regular`.
- Pemakaian tipe `React.ComponentProps<typeof Ionicons>['name']` (di `components/ui/index.tsx`, `components/ActionFab.tsx`, `navigation/MainTabBar.tsx`, `components/project/SheetActionRow.tsx`, `screens/SqaGenerateScreen.tsx`) tetap valid dengan impor default karena komponennya sama.
- Tidak ada tes yang memanggil `jest.mock('@expo/vector-icons')` atau mengimpor paket font.
- Modul_Mati tidak terjangkau dari `index.ts`/`App.tsx`. Grep awal: pengimpornya hanya sesama Modul_Mati dan Tes_Eksklusif. `utils/defectReview.ts` mengimpor `utils/defectWizard.ts` dan `utils/defectGroup.ts` (keduanya Modul_Hidup, tetap). `components/JiraDiscoveryCard.tsx` satu-satunya pengimpor `utils/jiraFieldFilter.ts` dan satu-satunya pemakai `prof.disc.*` di luar locale dan tes.
- `utils/csvWriter.ts` hanya dipakai tes: `utils/__tests__/csvParser.roundtrip.test.ts` (Property 1 dan 2 round-trip `parseCsv`) dan `utils/__tests__/defectImport.test.ts` (round-trip impor defect).
- `i18n/__tests__/jiraDiscoveryI18n.test.ts` juga memeriksa terjemahan `JIRA_CLIENT_MESSAGES` dan `JIRA_EPIC_LINK_MESSAGES` (Modul_Hidup); asersi ini harus dipindah.
- `screens/scenario/__tests__/projectFormPhase10.test.ts` mengasersi nilai `prof.disc.epicLabel`; asersi ini harus diganti bila kunci dihapus.
- `components/defect/__tests__/defectTicketModal.test.ts` mengulang pemeriksaan Modal layar penuh atas `['DefectTicketModal.tsx', 'DefectWizard.tsx']`.
- Tes_Preservation menghitung hash dari byte yang CRLF-nya dinormalisasi ke LF (`raw.toString('latin1').replace(/\r\n/g, '\n')`).
- `testMatch` jest hanya `**/src/**/__tests__/**/*.test.ts`, jadi helper `utils/__tests__/csvTestWriter.ts` tidak dijalankan sebagai tes.

## Architecture

```mermaid
flowchart LR
  subgraph Sebelum
    A1[sekitar 40 berkas: import Ionicons dari barrel] --> B1["@expo/vector-icons (19 keluarga, 19 TTF)"]
    A2[App.tsx] --> C1["ibm-plex-sans + ibm-plex-mono barrel (28 TTF)"]
  end
  subgraph Sesudah
    D1[berkas yang sama: import Ionicons default] --> E1["@expo/vector-icons/Ionicons (1 TTF)"]
    D2[App.tsx] --> F1["6 subpath bobot (6 TTF)"]
  end
```

```mermaid
flowchart TD
  G[grep pengimpor tiap Modul_Mati] -->|tidak ada pengimpor hidup| H[pindahkan asersi Modul_Hidup dan ganti helper tes]
  G -->|ada pengimpor hidup| K[pertahankan modul dan laporkan]
  H --> I[hapus Modul_Mati, Tes_Eksklusif, Locale_Wizard, kunci prof.disc]
  I --> J[deadCode.test.ts]
```

## Components and Interfaces

### Pola penggantian impor ikon

Sebelum:

```ts
import { Ionicons } from '@expo/vector-icons';
```

Sesudah:

```ts
import Ionicons from '@expo/vector-icons/Ionicons';
```

Hanya baris impor yang berubah; JSX `<Ionicons name=... />` dan tipe `React.ComponentProps<typeof Ionicons>['name']` tetap. Berlaku untuk semua berkas di `src` (sekitar 40 berkas), termasuk `screens/LoginScreen.tsx` dan berkas coach (lewat `str_replace` satu baris).

### Pola penggantian impor font di `App.tsx`

Sebelum:

```ts
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from '@expo-google-fonts/ibm-plex-sans';
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
```

Sesudah:

```ts
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { IBMPlexSans_700Bold } from '@expo-google-fonts/ibm-plex-sans/700Bold';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
```

Objek `useFonts({ ... })` tidak berubah: tetap enam kunci yang sama.

### `screens/LoginScreen.tsx` dan Tes_Preservation

- Diff `LoginScreen.tsx` hanya baris 4: `import { Ionicons } from '@expo/vector-icons';` → `import Ionicons from '@expo/vector-icons/Ionicons';`.
- Hash baru dihitung dengan cara yang sama dengan fungsi `sha256` di Tes_Preservation (byte latin1, CRLF → LF, SHA-256 hex). Entri `'screens/LoginScreen.tsx'` diganti dan di atasnya ditambah komentar: `// Intentional change requested by the user: impor Ionicons per keluarga untuk memperkecil APK; logika login tidak berubah.` Komentar lama tetap.

### Berkas yang dihapus dan Tes_Eksklusif-nya

| Modul_Mati | Tes_Eksklusif |
| --- | --- |
| `components/defect/DefectWizard.tsx` | `components/defect/__tests__/defectWizard.test.ts` |
| `components/defect/DefectInfoStep.tsx` | `components/defect/__tests__/defectInfoStep.test.ts` |
| `components/defect/DefectReviewStep.tsx` | `components/defect/__tests__/defectReviewStep.test.ts` |
| `components/defect/DefectSendStep.tsx` | `components/defect/__tests__/defectSendStep.test.ts` |
| `components/defect/DefectDraftList.tsx` | `components/defect/__tests__/defectDraftList.test.ts` |
| `components/JiraDiscoveryCard.tsx` | `i18n/__tests__/jiraDiscoveryI18n.test.ts` (asersi pesan Jira dipindah) |
| `utils/defectReview.ts` | `utils/__tests__/defectReview.test.ts` |
| `utils/defectSend.ts` | `utils/__tests__/defectSend.test.ts` |
| `utils/jiraFieldFilter.ts` | `utils/__tests__/jiraFieldFilter.test.ts` |
| `services/gateway.ts` | `services/__tests__/gateway.test.ts` |
| `store/testCaseStatus.ts` | `store/__tests__/testCaseStatus.test.ts` |
| `utils/csvWriter.ts` | tidak ada; dua pemakai tes beralih ke `utils/__tests__/csvTestWriter.ts` |
| `types/index.ts` | tidak ada |
| Locale_Wizard (`i18n/locales/defectWizardInfo.ts`, `defectWizardList.ts`, `defectWizardReview.ts`, `defectWizardSend.ts`, `defectWizardShell.ts`) | dicakup Tes_Eksklusif komponen wizard di atas |

Tes lain yang ditemukan grep hanya mengimpor Modul_Mati juga dihapus. Tes yang mengimpor Modul_Mati sekaligus Modul_Hidup dipertahankan dan disesuaikan.

### Penyesuaian tes yang tetap ada

- `utils/__tests__/csvTestWriter.ts` (helper, bukan tes): salinan `writeCsv` dari `utils/csvWriter.ts` dengan aturan kutip, CRLF, dan BOM yang sama, plus komentar bahwa helper ini menggantikan modul produksi yang dihapus. `csvParser.roundtrip.test.ts` dan `defectImport.test.ts` mengimpor `writeCsv` dari `./csvTestWriter`.
- `i18n/__tests__/jiraMessagesI18n.test.ts` (baru): asersi terjemahan `JIRA_CLIENT_MESSAGES` dan `JIRA_EPIC_LINK_MESSAGES` dipindah persis dari `jiraDiscoveryI18n.test.ts`.
- `components/defect/__tests__/defectTicketModal.test.ts`: daftar loop menjadi `['DefectTicketModal.tsx']`; asersi "does not import the old wizard" tetap.
- `screens/scenario/__tests__/projectFormPhase10.test.ts`: asersi nilai `prof.disc.epicLabel` diganti asersi bahwa tidak ada kunci `prof.disc.` di `DICT.id` dan `DICT.en` (bila kunci dihapus).
- `screens/__tests__/defectTrackerScreen.test.ts`: `not.toContain('DefectWizard')` tetap valid, tidak diubah.

### Komentar yang diperbarui

`services/defectSourceReader.ts` (menyebut `DefectInfoStep`), `utils/defectForm.ts` (menyebut `utils/defectSend` dan `DefectSendStep`), `components/defect/DefectGenerateStep.tsx` (menyebut `DefectInfoStep`), `components/defect/DefectTicketModal.tsx` (menyebut "pola DefectWizard"), dan komentar lain yang ditemukan grep. Hanya teks komentar yang berubah.

### Tes baru

- `__tests__/deadCode.test.ts`: daftar path yang dihapus (Modul_Mati dan Locale_Wizard) tidak ada di disk; tidak ada berkas `.ts`/`.tsx` di `src` (kecuali berkas tes ini) atau `App.tsx` yang memuat impor ke path itu (spesifier relatif di-resolve ke path tanpa ekstensi lalu dibandingkan); kunci `MODULES` tidak memuat `defectWizardInfo`, `defectWizardList`, `defectWizardReview`, `defectWizardSend`, `defectWizardShell`; tidak ada kunci `DICT.id`/`DICT.en` yang diawali `defect.wiz.`.
- `__tests__/bundleImports.test.ts`: lihat Testing Strategy dan Property 1. Pola regex dibangun dari potongan string, dan berkas tes ini dikecualikan dari daftar yang dipindai agar tidak cocok dengan dirinya sendiri.

## Data Models

Tidak ada model data baru atau yang berubah. Tipe kelompok defect di store tetap, `STATE_VERSION` tetap 2. Data uji untuk Property 1 adalah daftar path berkas sumber:

```ts
// Semua .ts/.tsx di src (rekursif, produksi dan tes) + App.tsx, kecuali __tests__/bundleImports.test.ts.
type SourceFile = string; // path absolut
const BARREL_PATTERNS: RegExp[] = [
  /from\s+['"]@expo\/vector-icons['"]/,
  /from\s+['"]@expo-google-fonts\/ibm-plex-sans['"]/,
  /from\s+['"]@expo-google-fonts\/ibm-plex-mono['"]/,
];
const FAMILY_IMPORT = /from\s+['"]@expo\/vector-icons\/([A-Za-z0-9_]+)['"]/g; // grup 1 harus 'Ionicons'
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: tidak ada impor barrel ikon atau font

*For any* berkas sumber `f` di Kode_Hidup (semua `.ts`/`.tsx` di `src` ditambah `App.tsx`), isi `f` tidak cocok dengan pola Impor_Barrel mana pun, dan setiap impor `@expo/vector-icons/<Keluarga>` di `f` memakai keluarga `Ionicons`.

**Validates: Requirements 113.1, 113.2**

## Error Handling

- Bila grep menemukan pengimpor hidup untuk sebuah Modul_Mati, modul itu dipertahankan, dikeluarkan dari daftar `deadCode.test.ts`, dan dilaporkan.
- Bila penghapusan membuat modul lain yatim (misalnya `utils/jiraEpicLink.ts` atau sebagian fungsi `utils/defectWizard.ts`), modul itu dipertahankan dan dilaporkan.
- Bila subpath ikon atau font tidak ter-resolve (`tsc` atau jest gagal), berhenti di checkpoint dan laporkan; jangan kembali ke barrel diam-diam.
- Berkas_Lokal_Sisa yang tidak ada dilewati; berkas yang ternyata dilacak git tidak dihapus dan dilaporkan.

## Testing Strategy

- PBT dipakai hanya untuk Property 1 karena input (daftar berkas sumber) bervariasi dan aturannya universal. Pustaka: fast-check (sudah ada di devDependencies), `numRuns` ≥ 100, generator `fc.constantFrom(...files)`, tag `// Feature: phase13-cleanup, Property 1: tidak ada impor barrel ikon atau font`. Satu tes properti untuk Property 1.
- `__tests__/bundleImports.test.ts` juga memuat tes contoh: pemindaian penuh tanpa Impor_Barrel; semua impor keluarga hanya `Ionicons`; `App.tsx` memuat tepat enam impor subpath bobot (nama dan subpath cocok) dan keenam nama muncul di objek `useFonts`; daftar berkas tidak kosong dan memuat `screens/LoginScreen.tsx` serta `App.tsx`.
- `__tests__/deadCode.test.ts`: tes contoh sesuai bagian Tes baru.
- Tes yang disesuaikan memakai asersi setara (lihat Penyesuaian tes). Tes_Preservation harus lulus dengan hash LoginScreen baru.
- Penghapusan kode mati, pembersihan berkas lokal, dan README tidak cocok untuk PBT (operasi sekali jalan atau dokumentasi); diverifikasi dengan tes contoh, grep, dan `git diff --stat`.
- Checkpoint: `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`.

## Hasil yang Diharapkan

- Font mentah turun sekitar 7,7 MB (dari 9,2 MB menjadi sekitar 1,5 MB: Ionicons ditambah enam bobot IBM Plex). APK terkompresi diperkirakan turun 3–4 MB.
- Penghapusan kode mati hampir tidak memengaruhi ukuran APK karena Metro hanya membundel modul yang terjangkau. Pengecualiannya teks Locale_Wizard dan `prof.disc.*`, yang selama ini ikut terbundel lewat `i18n/locales/index.ts`; penghematannya kecil (orde kilobyte).
- Build berikutnya tidak memerlukan `-Clean` karena tidak ada perubahan native.
