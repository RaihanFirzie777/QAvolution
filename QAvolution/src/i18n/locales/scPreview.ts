// Teks untuk Preview SC Page (screens/ScPreviewScreen.tsx, components/ScDocumentView.tsx, tombol di Detail Project).
// Prefix key: "scp."
// Isi id dan en dengan key yang sama persis.
export default {
  id: {
    'scp.title': 'Preview SC Page',
    'scp.open': 'Preview SC Page',
    'scp.open.a11y': 'Buka pratinjau SC Page project ini',
    'scp.back': 'Kembali',
    'scp.back.a11y': 'Tutup pratinjau SC Page',

    // Pilihan versi
    'scp.mode.local': 'Lokal',
    'scp.mode.confluence': 'Versi Confluence',
    'scp.mode.a11y': 'Pilih versi pratinjau',

    // Sampul dan ringkasan
    'scp.cover.title': 'Sampul',
    'scp.cover.project': 'Project',
    'scp.cover.product': 'Produk',
    'scp.cover.status': 'Status',
    'scp.cover.tester': 'PN Tester',
    'scp.cover.exportedAt': 'Dibuat',
    'scp.summary.title': 'Ringkasan',
    'scp.summary.pass': 'Pass',
    'scp.summary.fail': 'Fail',
    'scp.summary.blocked': 'Blocked',
    'scp.summary.notYet': 'Not yet',
    'scp.summary.total': 'Total',

    // Kolom Tabel_TC
    'scp.col.no': 'No',
    'scp.col.jira': 'Jira',
    'scp.col.function': 'Function',
    'scp.col.scenario': 'Scenario',
    'scp.col.testData': 'Input Data',
    'scp.col.steps': 'Steps',
    'scp.col.expected': 'Expected Result',
    'scp.col.result': 'Result',
    'scp.result.notYet': 'Not yet',
    'scp.tc.title': 'Test case {no}',

    // Capture_Device
    'scp.capture.title': 'Screen Capture ({device})',
    'scp.capture.count': '{n} evidence',
    'scp.capture.empty': 'Belum ada evidence',
    'scp.capture.expand.a11y': 'Buka evidence {device}',
    'scp.capture.collapse.a11y': 'Tutup evidence {device}',
    'scp.image.open.a11y': 'Buka gambar {name}',
    'scp.video': 'Video',
    'scp.video.label': 'Video: {name}',
    'scp.failed': 'Gagal dimuat',
    'scp.failed.label': '{name} (gagal dimuat)',

    // Versi Confluence
    'scp.loading': 'Memuat SC Page dari Confluence...',
    'scp.loadingImage': 'Memuat gambar...',
    'scp.error.title': 'SC Page tidak dapat dimuat',
    'scp.error.read': 'SC Page gagal dibaca dari Confluence. Periksa koneksi atau VPN, lalu coba lagi.',
    'scp.error.notSc': 'Halaman ini tidak memuat test case, jadi bukan SC Page.',
    'scp.error.pat': 'PAT Confluence belum tersimpan atau ditolak. Simpan PAT di Profile, lalu coba lagi.',
    'scp.noPat.title': 'PAT Confluence belum tersimpan',
    'scp.noPat.body': 'Buka tab Profile untuk menyimpan PAT Confluence, lalu kembali ke sini.',
    'scp.pat.title': 'PAT Confluence ditolak',
    'scp.retry': 'Coba lagi',
    'scp.backToLocal': 'Kembali ke Lokal',
  },
  en: {
    'scp.title': 'Preview SC Page',
    'scp.open': 'Preview SC Page',
    'scp.open.a11y': 'Open the SC Page preview of this project',
    'scp.back': 'Back',
    'scp.back.a11y': 'Close the SC Page preview',

    // Version choice
    'scp.mode.local': 'Local',
    'scp.mode.confluence': 'Confluence version',
    'scp.mode.a11y': 'Choose the preview version',

    // Cover and summary
    'scp.cover.title': 'Cover',
    'scp.cover.project': 'Project',
    'scp.cover.product': 'Product',
    'scp.cover.status': 'Status',
    'scp.cover.tester': 'Tester PN',
    'scp.cover.exportedAt': 'Created',
    'scp.summary.title': 'Summary',
    'scp.summary.pass': 'Pass',
    'scp.summary.fail': 'Fail',
    'scp.summary.blocked': 'Blocked',
    'scp.summary.notYet': 'Not yet',
    'scp.summary.total': 'Total',

    // TC table columns
    'scp.col.no': 'No',
    'scp.col.jira': 'Jira',
    'scp.col.function': 'Function',
    'scp.col.scenario': 'Scenario',
    'scp.col.testData': 'Input Data',
    'scp.col.steps': 'Steps',
    'scp.col.expected': 'Expected Result',
    'scp.col.result': 'Result',
    'scp.result.notYet': 'Not yet',
    'scp.tc.title': 'Test case {no}',

    // Capture per device
    'scp.capture.title': 'Screen Capture ({device})',
    'scp.capture.count': '{n} evidence',
    'scp.capture.empty': 'No evidence yet',
    'scp.capture.expand.a11y': 'Open {device} evidence',
    'scp.capture.collapse.a11y': 'Close {device} evidence',
    'scp.image.open.a11y': 'Open image {name}',
    'scp.video': 'Video',
    'scp.video.label': 'Video: {name}',
    'scp.failed': 'Failed to load',
    'scp.failed.label': '{name} (failed to load)',

    // Confluence version
    'scp.loading': 'Loading the SC Page from Confluence...',
    'scp.loadingImage': 'Loading image...',
    'scp.error.title': 'The SC Page could not be loaded',
    'scp.error.read': 'The SC Page could not be read from Confluence. Check your connection or VPN, then try again.',
    'scp.error.notSc': 'This page has no test cases, so it is not an SC Page.',
    'scp.error.pat': 'The Confluence PAT is not saved or was rejected. Save the PAT in Profile, then try again.',
    'scp.noPat.title': 'Confluence PAT not saved',
    'scp.noPat.body': 'Open the Profile tab to save the Confluence PAT, then come back here.',
    'scp.pat.title': 'Confluence PAT rejected',
    'scp.retry': 'Try again',
    'scp.backToLocal': 'Back to Local',
  },
};
