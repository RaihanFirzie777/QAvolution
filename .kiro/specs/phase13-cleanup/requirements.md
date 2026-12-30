# Requirements Document

## Introduction

APK `dist/QAvolution.apk` berukuran 40,8 MB. Sebanyak 47 berkas TTF (9,2 MB mentah) ikut dibundel karena setiap berkas mengimpor `import { Ionicons } from '@expo/vector-icons'` (barrel memuat 19 keluarga ikon) dan `App.tsx` mengimpor dari barrel `@expo-google-fonts/ibm-plex-sans` dan `@expo-google-fonts/ibm-plex-mono` (memuat 28 bobot). Aplikasi hanya memakai Ionicons dan enam bobot font. Selain itu ada modul produksi yang tidak terjangkau dari `index.ts`/`App.tsx`, beserta tes dan kunci i18n yang hanya melayani modul itu. Fase ini menghapus kode mati, mengganti impor ikon dan font menjadi per keluarga/per bobot, dan membersihkan berkas lokal sisa build. Tidak ada perubahan perilaku, native, atau pengaturan build. Penomoran Requirement melanjutkan Phase 13 BRIlian ID (terakhir 111).

Proyek: `QAvolution` (Expo SDK 58, React Native 0.88, TypeScript), git root `c:\Project_Hackathon_Kiro`. Semua path berkas relatif terhadap `QAvolution/src` kecuali disebut lain.

## Glossary

- **Modul_Mati**: modul produksi yang tidak terjangkau dari `index.ts`/`App.tsx`: `components/defect/DefectWizard.tsx`, `components/defect/DefectInfoStep.tsx`, `components/defect/DefectReviewStep.tsx`, `components/defect/DefectSendStep.tsx`, `components/defect/DefectDraftList.tsx`, `components/JiraDiscoveryCard.tsx`, `utils/defectReview.ts`, `utils/defectSend.ts`, `utils/jiraFieldFilter.ts`, `services/gateway.ts`, `store/testCaseStatus.ts`, `utils/csvWriter.ts`, `types/index.ts`.
- **Modul_Hidup**: modul yang terjangkau dari `index.ts`/`App.tsx`, termasuk `constants/theme.ts`, `utils/defectWizard.ts`, `utils/defectGroup.ts`, `utils/defectForm.ts`, `services/defectSourceReader.ts`, dan `components/defect/DefectGenerateStep.tsx`.
- **Kode_Hidup**: semua berkas `.ts`/`.tsx` di `src` (produksi dan tes) ditambah `App.tsx` dan `index.ts`, sesudah Modul_Mati dan Tes_Eksklusif dihapus.
- **Tes_Eksklusif**: tes yang hanya menguji Modul_Mati: `components/defect/__tests__/defectInfoStep.test.ts`, `defectReviewStep.test.ts`, `defectSendStep.test.ts`, `defectDraftList.test.ts`, `defectWizard.test.ts`, `i18n/__tests__/jiraDiscoveryI18n.test.ts`, `services/__tests__/gateway.test.ts`, `store/__tests__/testCaseStatus.test.ts`, `utils/__tests__/defectReview.test.ts`, `utils/__tests__/defectSend.test.ts`, `utils/__tests__/jiraFieldFilter.test.ts`, dan tes lain yang ditemukan grep hanya mengimpor Modul_Mati.
- **Locale_Wizard**: `i18n/locales/defectWizardInfo.ts`, `defectWizardList.ts`, `defectWizardReview.ts`, `defectWizardSend.ts`, `defectWizardShell.ts` (prefiks kunci `defect.wiz.`).
- **Kamus_UI**: `DICT` dan `MODULES` dari `i18n/locales/index.ts`.
- **Impor_Barrel**: impor dengan sumber persis `'@expo/vector-icons'`, `'@expo-google-fonts/ibm-plex-sans'`, atau `'@expo-google-fonts/ibm-plex-mono'` (tanpa subpath).
- **Impor_Per_Keluarga**: `import Ionicons from '@expo/vector-icons/Ionicons';` (ekspor default, komponen yang sama).
- **Impor_Per_Bobot**: impor bernama dari subpath bobot, misalnya `import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';`.
- **Enam_Bobot**: `IBMPlexSans_400Regular`, `IBMPlexSans_500Medium`, `IBMPlexSans_600SemiBold`, `IBMPlexSans_700Bold`, `IBMPlexMono_400Regular`, `IBMPlexMono_500Medium`.
- **Tes_Preservation**: `__tests__/preservation.test.ts`, berisi hash SHA-256 (dihitung dari byte yang dinormalisasi ke LF) untuk Berkas_Terkunci.
- **Berkas_Terkunci**: `constants/theme.ts`, `services/briam.ts`, `utils/tokenStorage.ts`, `screens/LoginScreen.tsx`, dan `package*.json`.
- **Berkas_Lokal_Sisa**: berkas yang tidak dilacak git dan berada di luar `src`: `c:\Project_Hackathon_Kiro\build-apk.log`, `build-apk-clean.log`, `build-apk-gradle.log`; di `C:\Users\90187245\AppData\Local\Temp\`: `k954wait.txt`, `k954wait2.txt`, `w986.txt`, `ls986.txt`, `j692.err`, `j692.out`, `tsc692.txt`, `t371dir.txt`, `t371g.txt`; dan `C:\Users\90187245\k_grep2.txt`.

## Requirements

### Requirement 112: Penghapusan Modul_Mati, Tes_Eksklusif, dan kunci i18n yang tidak terpakai

**User Story:** Sebagai maintainer, saya ingin modul yang tidak pernah dijalankan beserta tes dan teksnya dihapus, agar kode lebih ringkas dan teks yang tidak dipakai tidak ikut dibundel.

#### Acceptance Criteria

1. WHEN sebuah Modul_Mati akan dihapus, THE proses penghapusan SHALL lebih dulu memastikan lewat grep bahwa tidak ada berkas di Kode_Hidup yang mengimpor modul itu; IF ada pengimpor hidup, THEN THE proses penghapusan SHALL mempertahankan modul itu dan melaporkannya.
2. THE repositori SHALL tidak memuat berkas Modul_Mati, Tes_Eksklusif, dan Locale_Wizard sesudah fase ini.
3. THE Kamus_UI SHALL tidak memuat Locale_Wizard di `MODULES` maupun impornya di `i18n/locales/index.ts`, dan tidak ada kunci `DICT` (id dan en) yang diawali `defect.wiz.`.
4. WHERE grep menunjukkan tidak ada pemakai kunci `prof.disc.*` di Kode_Hidup selain berkas locale dan tes, THE `i18n/locales/profile.ts` SHALL tidak memuat kunci `prof.disc.*` di id dan en.
5. THE Modul_Hidup SHALL tetap ada, termasuk `constants/theme.ts`, `utils/defectWizard.ts`, `utils/defectGroup.ts`, `utils/defectForm.ts`, dan `services/defectSourceReader.ts`; tipe data kelompok defect di store tetap dan `STATE_VERSION` tetap 2.
6. WHEN modul lain menjadi yatim karena penghapusan ini, THE proses penghapusan SHALL mempertahankan modul itu dan melaporkannya.
7. WHEN sebuah Tes_Eksklusif memuat asersi tentang Modul_Hidup (misalnya `JIRA_CLIENT_MESSAGES` dan `JIRA_EPIC_LINK_MESSAGES` di `i18n/__tests__/jiraDiscoveryI18n.test.ts`), THE suite tes SHALL memindahkan asersi itu ke tes yang tetap ada sebelum Tes_Eksklusif dihapus.
8. THE `utils/__tests__/csvParser.roundtrip.test.ts` dan `utils/__tests__/defectImport.test.ts` SHALL memakai `writeCsv` dari helper tes lokal `utils/__tests__/csvTestWriter.ts` dengan perilaku sama dengan `utils/csvWriter.ts`, sehingga Property 1 dan 2 round-trip `parseCsv` dan tes round-trip impor defect tetap berjalan.
9. THE `components/defect/__tests__/defectTicketModal.test.ts` SHALL memeriksa Modal layar penuh hanya pada `DefectTicketModal.tsx` dan mempertahankan pemeriksaan bahwa `DefectTicketModal.tsx` tidak mengimpor wizard lama.
10. WHEN sebuah asersi di tes yang tetap ada merujuk kunci atau berkas yang dihapus (misalnya nilai `prof.disc.epicLabel` di `screens/scenario/__tests__/projectFormPhase10.test.ts`), THE suite tes SHALL mengganti asersi itu dengan asersi setara yang sesuai dengan keadaan baru.
11. THE komentar di Modul_Hidup yang menyebut berkas yang dihapus (antara lain `services/defectSourceReader.ts`, `utils/defectForm.ts`, `components/defect/DefectGenerateStep.tsx`, `components/defect/DefectTicketModal.tsx`) SHALL diperbarui agar tidak lagi merujuk berkas yang tidak ada.
12. THE tes `__tests__/deadCode.test.ts` SHALL memeriksa bahwa setiap path Modul_Mati dan Locale_Wizard tidak ada, tidak ada berkas di `src` atau `App.tsx` yang mengimpor salah satunya, Locale_Wizard tidak ada di `MODULES`, dan tidak ada kunci `DICT` yang diawali `defect.wiz.`.

### Requirement 113: Impor ikon dan font per keluarga dan per bobot

**User Story:** Sebagai pengguna, saya ingin APK lebih kecil, agar unduh dan instal lebih cepat, tanpa perubahan tampilan.

#### Acceptance Criteria

1. THE Kode_Hidup SHALL tidak memuat Impor_Barrel.
2. THE setiap impor dengan sumber `@expo/vector-icons/<Keluarga>` di Kode_Hidup SHALL memakai keluarga `Ionicons` sebagai Impor_Per_Keluarga.
3. THE `App.tsx` SHALL mengimpor tepat Enam_Bobot masing-masing dari subpath bobotnya (`@expo-google-fonts/ibm-plex-sans/400Regular`, `/500Medium`, `/600SemiBold`, `/700Bold`, `@expo-google-fonts/ibm-plex-mono/400Regular`, `/500Medium`) dan meneruskan keenamnya ke `useFonts`.
4. WHEN `screens/LoginScreen.tsx` diubah, THE diff berkas itu SHALL hanya berupa baris impor Ionicons, dan THE Tes_Preservation SHALL memuat hash SHA-256 baru (byte LF) untuk `screens/LoginScreen.tsx` dengan komentar "Intentional change requested by the user: impor Ionicons per keluarga untuk memperkecil APK; logika login tidak berubah."
5. THE tes `__tests__/bundleImports.test.ts` SHALL memeriksa kriteria 1 sampai 3 dan memuat tes properti fast-check atas daftar berkas sumber.
6. THE perubahan impor SHALL tidak mengubah nama ikon, nama font, atau perilaku komponen mana pun.

### Requirement 114: Pembersihan Berkas_Lokal_Sisa

**User Story:** Sebagai maintainer, saya ingin log build lokal dan sisa berkas sementara dihapus, agar folder kerja bersih.

#### Acceptance Criteria

1. THE proses pembersihan SHALL menghapus setiap Berkas_Lokal_Sisa yang ada, dan melewati berkas yang sudah tidak ada tanpa galat.
2. THE proses pembersihan SHALL mempertahankan `dist/QAvolution.apk`, `QAvolution/android/`, `QAvolution/.expo/`, `backend/data`, dan semua berkas lain di luar daftar Berkas_Lokal_Sisa.
3. WHEN sebuah Berkas_Lokal_Sisa ternyata dilacak git, THE proses pembersihan SHALL mempertahankan berkas itu dan melaporkannya.

### Requirement 115: Dokumentasi, batasan, dan verifikasi akhir

**User Story:** Sebagai maintainer, saya ingin README mencerminkan pembersihan ini dan aturan impor baru, serta yakin tidak ada bagian lain yang rusak.

#### Acceptance Criteria

1. THE README root (`c:\Project_Hackathon_Kiro\README.md`) SHALL memuat baris "13 (Cleanup)" sesudah baris "13 (BRIlian ID)".
2. THE `QAvolution/README.md` SHALL tidak memuat baris untuk berkas yang dihapus, dan SHALL memuat catatan aturan impor: Ionicons lewat `@expo/vector-icons/Ionicons`, font lewat subpath per bobot, serta bahwa fase ini tanpa perubahan native sehingga build tidak memerlukan `-Clean`.
3. THE perubahan SHALL tanpa paket baru, tanpa perubahan native atau pengaturan build, `STATE_VERSION` tetap 2, `app.json` tidak disentuh (hanya beda `versionCode` yang sudah ada sebelumnya), dan Berkas_Terkunci selain `screens/LoginScreen.tsx` tidak berubah.
4. THE perubahan SHALL tanpa literal hex/rgba baru, tanpa `Alert.alert` baru, dengan kunci i18n id dan en identik dan tanpa kunci i18n yatim baru; berkas coach hanya diubah pada baris impor lewat `str_replace`.
5. THE perubahan SHALL lulus `npx tsc --noEmit` dan `npx jest --watchAll=false`; asersi usang diganti asersi setara, dan asersi tentang Modul_Hidup tidak dihapus tanpa pengganti.
6. THE verifikasi akhir SHALL memastikan tidak ada impor yang menunjuk berkas yang dihapus dan grep salah ketik `wieth|eashboare|voie|targetIe` di berkas yang diubah kosong.
