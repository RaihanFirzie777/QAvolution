# Design Document: Phase 13 BRIlian ID

## Overview

Teks "BRIAM" yang terlihat pengguna diganti "BRIlian ID". Label layar ada di Kamus_UI (`i18n/locales/auth.ts`, `profile.ts`, `help.ts`, `coachmark.ts`) dan cukup diubah nilainya. Pesan error `services/briam.ts` tidak bisa diubah di sumber karena berkas itu terkunci hash preservation, jadi diganti saat tampil lewat `tm()`. Pesan Confluence diganti langsung di sumbernya.

## Temuan

- `tm` di `I18nProvider.tsx`: `(m) => (m ? (lang === 'en' ? translateMessage(m) : m) : '')`; nilai bawaan konteks `(m) => m ?? ''`. Mode `id` sekarang mengembalikan teks apa adanya.
- `LoginScreen.tsx` menampilkan `BriamError` lewat `tm(e.message)`, jadi perubahan `tm` mencakup layar Login tanpa menyentuh berkas terkunci.
- Tes `briamVerify*.test.ts` dan `briam.logout.test.ts` memakai teks sumber `briam.ts` yang tidak berubah.
- Tidak ada tes yang memeriksa nilai label BRIAM, "SSO BRIAM", atau "Periksa sesi".

## Arsitektur

```mermaid
flowchart LR
  A[briam.ts melempar teks BRIAM] --> B{tm lang}
  B -- id --> C[localizeId: ID_EXACT] --> D[BRIlian ID]
  B -- en --> E[translateMessage: EXACT] --> D
```

## Komponen

### `i18n/messages.ts`

```ts
// services/briam.ts terkunci (hash preservation), jadi tiga pesannya diganti nama saat tampil.
const ID_EXACT: Record<string, string> = {
  'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.': 'Tidak dapat terhubung ke BRIlian ID. Periksa koneksi/VPN Anda.',
  'Respons BRIAM tidak dikenali.': 'Respons BRIlian ID tidak dikenali.',
  'Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.': 'Sesi BRIlian ID sebelumnya masih aktif. Silakan coba lagi.',
};

export function localizeId(message: string): string {
  return Object.prototype.hasOwnProperty.call(ID_EXACT, message) ? ID_EXACT[message] : message;
}
```

- `EXACT`: kunci tiga Pesan_Briam tetap (sumber tidak berubah), nilai en diganti versi BRIlian ID. Dua kunci SSO Confluence diganti teks sumber baru beserta nilai en baru.

### `i18n/I18nProvider.tsx`

- Provider: `tm: (m) => (m ? (lang === 'en' ? translateMessage(m) : localizeId(m)) : '')`.
- Bawaan konteks: `tm: (m) => (m ? localizeId(m) : '')`.

### Service Confluence

- `services/confluence.ts`: `ssoRejected: 'SSO BRIlian ID tidak diterima Confluence'`.
- `services/confluencePublish.ts`: `ssoRejectedHint: 'SSO BRIlian ID tidak diterima Confluence. Atur token cadangan di menu Profil.'`; detail izin bawaan `'Periksa sesi BRIlian ID, token cadangan, dan izin halaman.'`.

### Kamus_UI

Nilai sesuai Requirement 109.1 dan 109.2. `coachmark.ts` diubah hanya dengan `str_replace` pada teks `coach.screen.help.1.body`.

## Correctness Properties

### Property 1: localizeId identitas untuk teks tanpa BRIAM

*For any* string `s` yang tidak memuat "BRIAM", `localizeId(s) === s`; dan untuk setiap kunci `ID_EXACT`, `localizeId(kunci)` tidak memuat "BRIAM" dan memuat "BRIlian ID".

**Validates: Requirements 110.1, 110.2**

## Error Handling

Teks yang tidak dikenal tetap ditampilkan apa adanya, sama seperti perilaku `translateMessage`.

## Testing Strategy

- `i18n/__tests__/brilianId.labels.test.ts`: nilai id/en tiap kunci Requirement 109, tidak ada "BRIAM" di Kamus_UI, `gate.password` en = "Password", `{purpose}` di kedua bahasa, set kunci id/en identik.
- `i18n/__tests__/messages.brilianId.test.ts`: `localizeId`, `translateMessage`, pesan Confluence, tidak ada "BRIAM" di hasil `KNOWN_MESSAGES.map(translateMessage)`, sumber `I18nProvider.tsx` memakai `localizeId(`, sumber `services/briam.ts` masih memuat tiga Pesan_Briam, dan Property 1 (fast-check, `numRuns` ≥ 100, tag `Feature: phase13-brilian-id, Property 1: localizeId identitas untuk teks tanpa BRIAM`).
- Checkpoint `tsc --noEmit` dan jest penuh.
