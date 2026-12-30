# Requirements: Phase 13 Draft Redesign

## Introduction

Halaman Draft (editor test case, `ScenarioEditorScreen`) dirombak mengikuti mockup user. Header berisi judul, tag Draft, "<mode> • N Test Case", dan ⋮. Ada daftar kartu TC, tombol "+ Add test case" bergaris putus-putus, dan tombol "Approve & Continue" yang menempel di bawah. Approve memakai pop-up konfirmasi di tengah layar dan overlay loading. Layar Review dihapus. Penomoran Requirement melanjutkan Phase 13 Part 2 (terakhir 89).

## Glossary

- **Editor_Draft**: `ScenarioEditorScreen`.
- **Sheet_Opsi_Draft**: bottom sheet dari ⋮ berisi Edit Nama & Info Draft dan Delete Draft.
- **Form_Info_Draft**: layar form penuh untuk nama, link folder Confluence, Jira Xray Epic, dan Jira Task.
- **Popup_Approve**: dialog tengah "Approve Draft & Mulai Testing?".
- **Overlay_Loading**: lapisan penuh yang menahan sentuhan dan back, hanya berisi spinner.

### Requirement 90: Perintah store updateDraftInfo

90.1. THE store SHALL menyediakan `updateDraftInfo(projectId, { title, confluenceFolderUrl, jiraEpicKey, jiraTaskKey, jiraTaskTitle })` yang hanya berlaku untuk project Draft.
90.2. THE perintah SHALL menolak judul kosong, folder kosong atau tidak lolos `parseConfluenceFolderUrl`, key Epic yang tidak sesuai `JIRA_EPIC_KEY_PATTERN`, dan key Task yang tidak lolos `parseJiraIssueKey`, tanpa mengubah state.
90.3. WHEN tidak ada nilai yang berubah, THE perintah SHALL mengembalikan state yang sama.
90.4. THE perintah SHALL hanya mengubah field info; field project lain, test case, dan run tetap.

### Requirement 91: Header Editor_Draft dan Sheet_Opsi_Draft

91.1. THE AppBar SHALL menampilkan judul, tag status (Draft bernada warn), subtitle "<mode> • N Test Case", dan IconButton ⋮ (`ed.more`).
91.2. THE ⋮ SHALL membuka Sheet_Opsi_Draft dengan "Edit Nama & Info Draft" dan "Delete Draft" (merah).
91.3. WHILE project dipakai alur testing, THE Delete Draft SHALL nonaktif dengan alasan `hist.project.locked`.
91.4. WHEN aksi sheet dipilih, THE sheet SHALL tertutup dahulu; Delete Draft membuka HapusDialog lalu `deleteScenarioProject`.
91.5. THE tombol Hapus project dan Tinjau lama SHALL dihapus dari isi layar.

### Requirement 92: Form_Info_Draft

92.1. THE form SHALL menampilkan Product (read-only), Nama, Link folder Confluence, Jira Xray Epic (prefill `https://jira.bri.co.id/browse/<key>`), dan Jira Task, dengan tombol Simpan di bawah.
92.2. THE form SHALL mewajibkan semua field kecuali Product dan memeriksa format lokal sebelum request.
92.3. THE Epic SHALL diperiksa dengan `checkJiraEpicLink` hanya bila key berubah; `invalid` menghentikan simpan, `warning` tetap menyimpan dan menampilkan snackbar.
92.4. THE Jira Task SHALL diperiksa dengan `checkJiraTask` hanya bila key berubah; gagal menghentikan simpan dengan galat di field.
92.5. THE back sistem SHALL menutup form kecuali selama menyimpan.

### Requirement 93: Daftar TC dan tombol tambah

93.1. THE kartu TC SHALL tetap dropdown dengan caret kecil; Ubah dan Hapus tetap di dalam kartu yang terbuka.
93.2. THE tombol "+ Add test case" SHALL bergaris putus-putus; form tambah menggantikannya selama terbuka.

### Requirement 94: Approve dari Editor_Draft

94.1. THE tombol "Approve & Continue" SHALL menempel di bawah layar, tersembunyi selama form TC terbuka, dan nonaktif bila `validateReadyForApproval` gagal (Notice warn alasan).
94.2. WHEN ditekan, THE Popup_Approve SHALL tampil di tengah layar dengan Project, Product, Total, teks penjelasan dengan "In Progress" tebal, serta tombol Batal dan Approve & Start.
94.3. WHEN Approve & Start ditekan, THE popup SHALL tertutup dan Overlay_Loading SHALL tampil (spinner saja, label aksesibilitas `sc.approve.loadingA11y`), menahan sentuhan dan back, dan menandai sesi sibuk.
94.4. WHEN halaman SC berbeda dengan TC lokal, THE overlay SHALL hilang dan dialog selisih SHALL tampil; pilihan menjalankan approve ulang dengan overlay.
94.5. WHEN approve gagal, THE overlay SHALL hilang, lalu Notice danger di atas tombol dan snackbar SHALL menampilkan pesan yang sama.
94.6. WHEN approve berhasil, THE alur SHALL pindah ke Continue Testing seperti sebelumnya (pilihan SC, snackbar, buka produk, peringatan Jira).
94.7. THE logika approve SHALL berada di hook `useApproveDraft`.

### Requirement 95: Layar Review dihapus

95.1. THE step `review`, `ScenarioReviewScreen`, `Breadcrumb`, `reviewBreadcrumbSteps`, dan kunci yang hanya dipakai layar itu SHALL dihapus.
95.2. WHEN Generate Project selesai mengimpor, THE alur SHALL membuka Editor_Draft.

### Requirement 96: Coachmark, bantuan, dan dokumentasi

96.1. THE tur `editor` SHALL berisi `ed.list`, `ed.add` (scroll), `ed.more`, `ed.approve`; tur `review` dihapus; `SCREEN_TOUR_VERSIONS` mendapat `editor: 2`.
96.2. THE teks bantuan dan coachmark SHALL menyebut "Approve & Continue" di Editor_Draft.
96.3. THE perubahan SHALL tanpa paket baru, tanpa perubahan native, `STATE_VERSION` tetap 2, tanpa `Alert.alert` baru, tanpa hex selain backdrop, kunci i18n id dan en identik, README diperbarui, dan tsc serta jest penuh lulus.

### Requirement 97: Font metadata header

**User Story:** Sebagai tester, saya ingin baris metadata di header (mis. "Generate File • 6 Test Case") memakai font sans-serif yang rapi, bukan font monospace.

97.1. THE subtitle AppBar SHALL memakai IBM Plex Sans (`font.medium`, ukuran 13, tinggi baris 18, warna `c.ink3`), bukan `font.mono` dari varian `meta`.
97.2. THE perubahan SHALL berlaku sama untuk subtitle dengan dan tanpa `badge`, sehingga semua header ber-subtitle (editor Draft, Preview SC Page, wizard Defect) konsisten.
97.3. THE varian `meta` SHALL tidak berubah, karena dipakai juga untuk angka, counter, dan teks tabel di luar header.
97.4. THE `constants/theme.ts` SHALL tidak diubah; font diambil dari `font` di `theme/palette.ts`.
