# Implementation Plan: Phase 13 Cleanup

## Overview

Hapus kode mati dulu (110): verifikasi grep dan siapkan tes yang tetap ada, lalu hapus Modul_Mati, Tes_Eksklusif, Locale_Wizard, dan kunci `prof.disc.*`, lalu tes `deadCode`. Sesudahnya impor ikon dan font per keluarga/per bobot (111): tes dulu, ganti impor di semua berkas dan `App.tsx`, ubah baris impor `screens/LoginScreen.tsx` beserta hash Tes_Preservation, lalu checkpoint `tsc` dan jest penuh. Lalu hapus Berkas_Lokal_Sisa (112), dan terakhir README serta verifikasi akhir (113). Penomoran melanjutkan Phase 13 BRIlian ID (task terakhir 109, Requirement terakhir 111). Semua path relatif terhadap `QAvolution/src` kecuali disebut lain. Semua sub-task wajib dan dijalankan berurutan.

## Tasks

- [x] 110. Hapus Modul_Mati, Tes_Eksklusif, dan kunci i18n yang tidak terpakai
  - [x] 110.1 Grep tiap Modul_Mati (`components/defect/DefectWizard.tsx`, `DefectInfoStep.tsx`, `DefectReviewStep.tsx`, `DefectSendStep.tsx`, `DefectDraftList.tsx`, `components/JiraDiscoveryCard.tsx`, `utils/defectReview.ts`, `utils/defectSend.ts`, `utils/jiraFieldFilter.ts`, `services/gateway.ts`, `store/testCaseStatus.ts`, `utils/csvWriter.ts`, `types/index.ts`) di `src`, `App.tsx`, dan `index.ts`; catat pengimpor. Modul dengan pengimpor di Kode_Hidup (selain sesama Modul_Mati dan Tes_Eksklusif) dipertahankan dan dilaporkan. Grep juga tes lain yang mengimpor `utils/defectReview`, `utils/defectSend`, `utils/jiraFieldFilter`, `services/gateway`, `store/testCaseStatus`, `utils/csvWriter`, atau `types` (index) untuk melengkapi daftar Tes_Eksklusif. Siapkan tes yang tetap ada sebelum penghapusan: buat helper `utils/__tests__/csvTestWriter.ts` (salinan `writeCsv` dengan aturan sama, komentar bahwa modul produksinya dihapus) dan ganti impor `writeCsv` di `utils/__tests__/csvParser.roundtrip.test.ts` dan `utils/__tests__/defectImport.test.ts` ke `./csvTestWriter`; buat `i18n/__tests__/jiraMessagesI18n.test.ts` berisi asersi terjemahan `JIRA_CLIENT_MESSAGES` dan `JIRA_EPIC_LINK_MESSAGES` yang dipindah persis dari `i18n/__tests__/jiraDiscoveryI18n.test.ts`, beserta asersi Modul_Hidup lain yang ditemukan di Tes_Eksklusif; ubah loop di `components/defect/__tests__/defectTicketModal.test.ts` menjadi `['DefectTicketModal.tsx']` dan pertahankan pemeriksaan "does not import the old wizard". Jalankan tes yang disentuh dan pastikan lulus.
    - _Requirements: 112.1, 112.7, 112.8, 112.9_
  - [x] 110.2 Hapus Modul_Mati yang lolos grep 110.1, Tes_Eksklusif, dan Locale_Wizard (`i18n/locales/defectWizardInfo.ts`, `defectWizardList.ts`, `defectWizardReview.ts`, `defectWizardSend.ts`, `defectWizardShell.ts`) beserta impor dan entri `MODULES` di `i18n/locales/index.ts`. Grep `prof.disc.` di Kode_Hidup; bila hanya tersisa di locale dan tes, hapus semua kunci `prof.disc.*` di `i18n/locales/profile.ts` (id dan en) dan ganti asersi `prof.disc.epicLabel` di `screens/scenario/__tests__/projectFormPhase10.test.ts` dengan asersi setara bahwa tidak ada kunci `prof.disc.` di `DICT.id` dan `DICT.en`. Ganti asersi lain di tes yang tetap ada yang merujuk berkas atau kunci yang dihapus dengan asersi setara. Perbarui komentar yang menyebut berkas yang dihapus di `services/defectSourceReader.ts`, `utils/defectForm.ts`, `components/defect/DefectGenerateStep.tsx`, `components/defect/DefectTicketModal.tsx`, dan berkas lain hasil grep (hanya teks komentar). Pertahankan `constants/theme.ts`, `utils/defectWizard.ts`, `utils/defectGroup.ts`, `utils/defectForm.ts`, `services/defectSourceReader.ts`, tipe kelompok defect di store, dan `STATE_VERSION` 2. Laporkan modul yang menjadi yatim tanpa menghapusnya.
    - _Requirements: 112.2, 112.3, 112.4, 112.5, 112.6, 112.10, 112.11_
  - [x] 110.3 Buat `__tests__/deadCode.test.ts`: setiap path Modul_Mati yang dihapus dan Locale_Wizard tidak ada di disk; tidak ada berkas `.ts`/`.tsx` di `src` (rekursif, kecuali berkas tes ini) dan `App.tsx` yang mengimpor salah satunya (spesifier relatif di-resolve ke path tanpa ekstensi lalu dibandingkan); `Object.keys(MODULES)` tidak memuat `defectWizardInfo`, `defectWizardList`, `defectWizardReview`, `defectWizardSend`, `defectWizardShell`; tidak ada kunci `DICT.id` atau `DICT.en` yang diawali `defect.wiz.`. Jalankan `npx tsc --noEmit` dan tes ini di `QAvolution`; pastikan lulus.
    - _Requirements: 112.2, 112.3, 112.12_

- [x] 111. Impor ikon dan font per keluarga dan per bobot
  - [x] 111.1 Buat `__tests__/bundleImports.test.ts` (tes dulu, boleh gagal sampai 111.3): kumpulkan semua `.ts`/`.tsx` di `src` (produksi dan tes, rekursif) ditambah `App.tsx`, kecuali berkas tes ini; pola dibangun dari potongan string agar tidak cocok dengan dirinya sendiri. Tes contoh: daftar berkas tidak kosong dan memuat `screens/LoginScreen.tsx` serta `App.tsx`; tidak ada berkas yang memuat `from '@expo/vector-icons'` persis, `from '@expo-google-fonts/ibm-plex-sans'`, atau `from '@expo-google-fonts/ibm-plex-mono'` tanpa subpath; setiap impor `@expo/vector-icons/<Keluarga>` memakai `Ionicons`; `App.tsx` memuat tepat enam impor subpath bobot (`IBMPlexSans_400Regular` dari `@expo-google-fonts/ibm-plex-sans/400Regular`, `IBMPlexSans_500Medium` dari `/500Medium`, `IBMPlexSans_600SemiBold` dari `/600SemiBold`, `IBMPlexSans_700Bold` dari `/700Bold`, `IBMPlexMono_400Regular` dari `@expo-google-fonts/ibm-plex-mono/400Regular`, `IBMPlexMono_500Medium` dari `/500Medium`) dan keenam nama ada di objek `useFonts({`. Tes properti fast-check (`numRuns` ≥ 100, `fc.constantFrom(...files)`, tag `// Feature: phase13-cleanup, Property 1: tidak ada impor barrel ikon atau font`): untuk berkas acak, pola Impor_Barrel tidak cocok dan semua impor keluarga `@expo/vector-icons/<Keluarga>` adalah `Ionicons`.
    - **Property 1: tidak ada impor barrel ikon atau font**
    - **Validates: Requirements 113.1, 113.2, 113.3, 113.5**
  - [x] 111.2 Ganti `import { Ionicons } from '@expo/vector-icons';` dengan `import Ionicons from '@expo/vector-icons/Ionicons';` di semua berkas `src` (sekitar 40 berkas) kecuali `screens/LoginScreen.tsx`; hanya baris impor yang berubah, berkas coach lewat `str_replace` satu baris. Di `App.tsx` ganti dua impor barrel font dengan enam Impor_Per_Bobot sesuai design; objek `useFonts` tetap. Tidak ada perubahan nama ikon, nama font, atau logika.
    - _Requirements: 113.1, 113.2, 113.3, 113.6, 115.4_
  - [x] 111.3 `screens/LoginScreen.tsx`: ganti hanya baris `import { Ionicons } from '@expo/vector-icons';` dengan `import Ionicons from '@expo/vector-icons/Ionicons';` lewat `str_replace`. Hitung SHA-256 baru dengan aturan `sha256` di `__tests__/preservation.test.ts` (byte latin1, CRLF → LF) dan ganti nilai `'screens/LoginScreen.tsx'`; tambah komentar di atasnya: `// Intentional change requested by the user: impor Ionicons per keluarga untuk memperkecil APK; logika login tidak berubah.` Komentar lama tetap. Pastikan `git diff` `src/screens/LoginScreen.tsx` hanya satu baris impor, lalu jalankan Tes_Preservation dan `__tests__/bundleImports.test.ts`.
    - _Requirements: 113.4, 113.1, 113.2_
  - [x] 111.4 Checkpoint: jalankan `npx tsc --noEmit` dan `npx jest --watchAll=false` di `QAvolution`; pastikan lulus, tanyakan user bila ada pertanyaan.
    - _Requirements: 113.6, 115.5_

- [x] 112. Pembersihan Berkas_Lokal_Sisa
  - [x] 112.1 Pastikan lewat `git ls-files` bahwa `build-apk.log`, `build-apk-clean.log`, `build-apk-gradle.log` di `c:\Project_Hackathon_Kiro` tidak dilacak git (bila dilacak, pertahankan dan laporkan), lalu hapus ketiganya. Hapus di `C:\Users\90187245\AppData\Local\Temp\`: `k954wait.txt`, `k954wait2.txt`, `w986.txt`, `ls986.txt`, `j692.err`, `j692.out`, `tsc692.txt`, `t371dir.txt`, `t371g.txt`; dan `C:\Users\90187245\k_grep2.txt`. Lewati berkas yang tidak ada. Jangan menyentuh berkas lain, termasuk `dist/QAvolution.apk`, `QAvolution/android/`, `QAvolution/.expo/`, dan `backend/data`. Laporkan berkas yang dihapus dan yang dilewati.
    - _Requirements: 114.1, 114.2, 114.3_

- [x] 113. README dan verifikasi akhir
  - [x] 113.1 README root (`c:\Project_Hackathon_Kiro\README.md`): tambah baris "13 (Cleanup)" sesudah "13 (BRIlian ID)" (kode mati dan tesnya dihapus; impor Ionicons per keluarga dan font per bobot sehingga TTF yang dibundel tinggal yang dipakai, font mentah turun sekitar 7,7 MB; tanpa paket baru dan tanpa perubahan native). `QAvolution/README.md`: hapus baris untuk berkas yang dihapus, dan tambah catatan aturan impor (Ionicons lewat `import Ionicons from '@expo/vector-icons/Ionicons'`, font lewat subpath per bobot seperti `@expo-google-fonts/ibm-plex-sans/400Regular`; barrel dilarang dan dijaga `__tests__/bundleImports.test.ts`) serta bahwa fase ini tanpa perubahan native sehingga build tidak memerlukan `-Clean`.
    - _Requirements: 115.1, 115.2_
  - [x] 113.2 Verifikasi akhir di `QAvolution`: `npx tsc --noEmit`; `npx jest --watchAll=false`; `git diff --stat` kosong untuk `src/services/briam.ts`, `src/constants/theme.ts`, `src/utils/tokenStorage.ts`, dan `package*.json`; `app.json` hanya berbeda di `versionCode` yang sudah ada sebelumnya; diff `src/screens/LoginScreen.tsx` hanya baris impor; Tes_Preservation lulus; `STATE_VERSION` tetap 2; grep tidak ada impor yang menunjuk berkas yang dihapus; grep kunci i18n yatim baru (tidak ada kunci baru, kunci id dan en identik); grep hex/rgba dan `Alert.alert` baru di berkas yang diubah; berkas coach hanya berubah di baris impor; grep salah ketik `wieth|eashboare|voie|targetIe` di berkas yang diubah; hapus berkas TEMP yang dibuat run ini.
    - _Requirements: 112.5, 113.4, 115.3, 115.4, 115.5, 115.6_

## Task Dependency Graph

```mermaid
flowchart TD
  T110[110 Hapus kode mati + tes deadCode] --> T111[111 Impor per keluarga dan per bobot + checkpoint]
  T111 --> T112[112 Hapus Berkas_Lokal_Sisa]
  T112 --> T113[113 README dan verifikasi akhir]
```

```json
{
  "waves": [
    { "id": 0, "tasks": ["110.1"] },
    { "id": 1, "tasks": ["110.2"] },
    { "id": 2, "tasks": ["110.3"] },
    { "id": 3, "tasks": ["111.1"] },
    { "id": 4, "tasks": ["111.2"] },
    { "id": 5, "tasks": ["111.3"] },
    { "id": 6, "tasks": ["111.4"] },
    { "id": 7, "tasks": ["112.1"] },
    { "id": 8, "tasks": ["113.1"] },
    { "id": 9, "tasks": ["113.2"] }
  ]
}
```

## Notes

- Semua sub-task wajib (tanpa `*`) dan dijalankan berurutan, satu sub-task per wave.
- Tes properti memakai fast-check minimal 100 iterasi dengan tag `Feature: phase13-cleanup, Property 1: tidak ada impor barrel ikon atau font`.
- Tanpa paket baru, tanpa perubahan native atau pengaturan build, `STATE_VERSION` tetap 2, tanpa hex/rgba baru, tanpa `Alert.alert` baru. Kunci i18n id dan en tetap identik.
- Asersi usang diganti asersi setara. Asersi tentang Modul_Hidup tidak boleh dihapus tanpa pengganti; pindahkan ke tes yang tetap ada.
- Berkas coach tidak disentuh kecuali baris impor Ionicons, dan hanya lewat `str_replace`.
- `app.json` jangan disentuh, termasuk `versionCode`.
- `screens/LoginScreen.tsx` hanya boleh berubah di baris impor Ionicons; hash Tes_Preservation diperbarui dengan komentar yang ditentukan.
- Modul yang menjadi yatim karena penghapusan (misalnya `utils/jiraEpicLink.ts` atau sebagian fungsi `utils/defectWizard.ts`) dipertahankan dan hanya dilaporkan.
