// Teks untuk Export PDF (screens/ScExportScreen.tsx), dibuka dari item FAB Workspace "Export PDF".
// Prefix key: "scx."
// Isi id dan en dengan key yang sama persis.
export default {
  id: {
    'scx.title': 'Export PDF',
    'scx.intro': 'Buat PDF SC Page dari project di HP atau dari link SC Page di Confluence.',

    // Pilihan mode
    'scx.mode.a11y': 'Pilih sumber export',
    'scx.mode.project': 'Project',
    'scx.mode.link': 'Link SC Page',

    // Mode_Project
    'scx.project.label': 'Pilih project',
    'scx.project.hint': 'Hanya project dengan minimal satu test case yang tampil.',
    'scx.project.empty': 'Belum ada project dengan test case',
    'scx.project.emptyBody': 'Tambahkan test case ke project lebih dulu, lalu kembali ke sini.',
    'scx.project.tcCount': '{n} TC',
    'scx.project.scPage': 'SC Page',
    'scx.project.row.a11y': '{title}, {n} test case',
    'scx.project.row.scPage.a11y': '{title}, {n} test case, sudah punya SC Page',

    // Mode_Link
    'scx.link.label': 'Link SC Page',
    'scx.link.placeholder': 'https://confluence.bri.co.id/...',
    'scx.link.hint': 'Tempel link halaman SC dari Confluence.',
    'scx.link.blank': 'Link SC Page wajib diisi.',
    'scx.link.notHttps': 'Link Confluence harus diawali https://.',
    'scx.link.credentials': 'Link Confluence tidak boleh berisi username atau password.',
    'scx.link.hostNotAllowed': 'Link Confluence harus di domain BRI (*.bri.co.id).',
    'scx.link.invalid': 'Link SC Page tidak valid. Periksa link lalu coba lagi.',
    'scx.paste': 'Tempel',
    'scx.paste.a11y': 'Tempel link SC Page dari clipboard',
    'scx.paste.empty': 'Clipboard kosong',

    // Tombol Export
    'scx.export': 'Export',
    'scx.export.a11y': 'Buat PDF SC Page',
    'scx.export.pickProject': 'Pilih project lebih dulu.',

    // Alasan_Cadangan (utils/scExportState.ts reasonMessageKey)
    'scx.reason.no_sc_page': 'Project belum punya SC Page.',
    'scx.reason.no_pat': 'PAT Confluence belum disimpan.',
    'scx.reason.network': 'Tidak terhubung ke Confluence.',
    'scx.reason.http': 'Confluence menolak permintaan PDF (status {status}).',
    'scx.reason.not_pdf': 'Confluence tidak mengirim berkas PDF.',
    'scx.reason.timeout': 'Confluence terlalu lama membuat PDF.',
    'scx.reason.host_not_allowed': 'Host Confluence tidak diizinkan.',

    // Galat PDF_Lokal (services/scPdfExport.ts buildLocalPdf)
    'scx.error.pdfUnavailable': 'Pembuat PDF belum tersedia di versi aplikasi ini. Pasang build aplikasi terbaru.',
    'scx.error.build': 'PDF gagal dibuat. Coba lagi.',
    'scx.error.noProject': 'Project tidak ditemukan atau belum punya test case.',

    // Galat Mode_Link (services/scPdfExport.ts exportFromLink)
    'scx.error.pat': 'PAT Confluence belum disimpan atau ditolak. Simpan PAT yang valid di menu Profile, lalu export lagi.',
    'scx.error.read': 'SC Page tidak dapat dibaca. Periksa link dan koneksi, lalu coba lagi.',
    'scx.error.notSc': 'Halaman ini bukan SC Page karena tidak memuat test case. PDF tidak dibuat.',
    'scx.pat.title': 'PAT Confluence diperlukan',
    'scx.retry': 'Coba lagi',

    // Langkah export (onStep)
    'scx.step.resolving': 'Membaca link SC Page...',
    'scx.step.confluence': 'Mengunduh PDF dari Confluence...',
    'scx.step.building': 'Membuat PDF di HP...',

    // Hasil export
    'scx.result.title': 'PDF siap',
    'scx.result.fileName': 'Nama berkas',
    'scx.result.source': 'Sumber',
    'scx.result.reason': 'Alasan',
    'scx.source.confluence': 'Confluence',
    'scx.source.local': 'Dibuat di HP',
    'scx.save': 'Simpan',
    'scx.save.a11y': 'Simpan PDF ke folder pilihan',
    'scx.save.done': 'PDF disimpan.',
    'scx.save.failed': 'PDF gagal disimpan. Coba lagi atau pilih folder lain.',
    'scx.open': 'Buka',
    'scx.open.a11y': 'Buka PDF dengan aplikasi lain',
    'scx.open.failed': 'PDF tidak dapat dibuka. Pastikan ada aplikasi pembaca PDF.',

    // Label PDF_Lokal (ScPdfLabels)
    'scx.pdf.product': 'Produk',
    'scx.pdf.status': 'Status',
    'scx.pdf.tester': 'PN Tester',
    'scx.pdf.exportedAt': 'Dibuat',
    'scx.pdf.summary': 'Ringkasan',
    'scx.pdf.pass': 'Pass',
    'scx.pdf.fail': 'Fail',
    'scx.pdf.blocked': 'Blocked',
    'scx.pdf.notYet': 'Not yet',
    'scx.pdf.total': 'Total',
    'scx.pdf.no': 'No. Test Case',
    'scx.pdf.functionName': 'Function',
    'scx.pdf.scenario': 'Scenario',
    'scx.pdf.testData': 'Input Data',
    'scx.pdf.steps': 'Steps',
    'scx.pdf.expectedResult': 'Expected Result',
    'scx.pdf.result': 'Result',
    'scx.pdf.screenCapture': 'Screen Capture',
    'scx.pdf.imageFailed': 'gagal dimuat',
  },
  en: {
    'scx.title': 'Export PDF',
    'scx.intro': 'Create an SC Page PDF from a project on this phone or from an SC Page link in Confluence.',

    // Mode choice
    'scx.mode.a11y': 'Choose the export source',
    'scx.mode.project': 'Project',
    'scx.mode.link': 'SC Page link',

    // Project mode
    'scx.project.label': 'Choose a project',
    'scx.project.hint': 'Only projects with at least one test case are shown.',
    'scx.project.empty': 'No projects with test cases yet',
    'scx.project.emptyBody': 'Add test cases to a project first, then come back here.',
    'scx.project.tcCount': '{n} TC',
    'scx.project.scPage': 'SC Page',
    'scx.project.row.a11y': '{title}, {n} test cases',
    'scx.project.row.scPage.a11y': '{title}, {n} test cases, has an SC Page',

    // Link mode
    'scx.link.label': 'SC Page link',
    'scx.link.placeholder': 'https://confluence.bri.co.id/...',
    'scx.link.hint': 'Paste the link of an SC page from Confluence.',
    'scx.link.blank': 'The SC Page link is required.',
    'scx.link.notHttps': 'The Confluence link must start with https://.',
    'scx.link.credentials': 'The Confluence link must not contain a username or password.',
    'scx.link.hostNotAllowed': 'The Confluence link must be on the BRI domain (*.bri.co.id).',
    'scx.link.invalid': 'The SC Page link is not valid. Check the link and try again.',
    'scx.paste': 'Paste',
    'scx.paste.a11y': 'Paste the SC Page link from the clipboard',
    'scx.paste.empty': 'The clipboard is empty',

    // Export button
    'scx.export': 'Export',
    'scx.export.a11y': 'Create the SC Page PDF',
    'scx.export.pickProject': 'Choose a project first.',

    // Fallback reasons (utils/scExportState.ts reasonMessageKey)
    'scx.reason.no_sc_page': 'The project has no SC Page yet.',
    'scx.reason.no_pat': 'The Confluence PAT is not saved yet.',
    'scx.reason.network': 'Could not connect to Confluence.',
    'scx.reason.http': 'Confluence rejected the PDF request (status {status}).',
    'scx.reason.not_pdf': 'Confluence did not send a PDF file.',
    'scx.reason.timeout': 'Confluence took too long to create the PDF.',
    'scx.reason.host_not_allowed': 'The Confluence host is not allowed.',

    // Local PDF errors (services/scPdfExport.ts buildLocalPdf)
    'scx.error.pdfUnavailable': 'The PDF maker is not available in this app version. Install the latest app build.',
    'scx.error.build': 'The PDF could not be created. Try again.',
    'scx.error.noProject': 'The project was not found or has no test cases yet.',

    // Link mode errors (services/scPdfExport.ts exportFromLink)
    'scx.error.pat': 'The Confluence PAT is not saved or was rejected. Save a valid PAT in Profile, then export again.',
    'scx.error.read': 'The SC Page could not be read. Check the link and your connection, then try again.',
    'scx.error.notSc': 'This page is not an SC Page because it has no test cases. No PDF was created.',
    'scx.pat.title': 'Confluence PAT required',
    'scx.retry': 'Try again',

    // Export steps (onStep)
    'scx.step.resolving': 'Reading the SC Page link...',
    'scx.step.confluence': 'Downloading the PDF from Confluence...',
    'scx.step.building': 'Creating the PDF on this phone...',

    // Export result
    'scx.result.title': 'PDF ready',
    'scx.result.fileName': 'File name',
    'scx.result.source': 'Source',
    'scx.result.reason': 'Reason',
    'scx.source.confluence': 'Confluence',
    'scx.source.local': 'Created on this phone',
    'scx.save': 'Save',
    'scx.save.a11y': 'Save the PDF to a folder you choose',
    'scx.save.done': 'PDF saved.',
    'scx.save.failed': 'The PDF could not be saved. Try again or choose another folder.',
    'scx.open': 'Open',
    'scx.open.a11y': 'Open the PDF in another app',
    'scx.open.failed': 'The PDF could not be opened. Make sure a PDF reader app is installed.',

    // Local PDF labels (ScPdfLabels)
    'scx.pdf.product': 'Product',
    'scx.pdf.status': 'Status',
    'scx.pdf.tester': 'Tester PN',
    'scx.pdf.exportedAt': 'Created',
    'scx.pdf.summary': 'Summary',
    'scx.pdf.pass': 'Pass',
    'scx.pdf.fail': 'Fail',
    'scx.pdf.blocked': 'Blocked',
    'scx.pdf.notYet': 'Not yet',
    'scx.pdf.total': 'Total',
    'scx.pdf.no': 'No. Test Case',
    'scx.pdf.functionName': 'Function',
    'scx.pdf.scenario': 'Scenario',
    'scx.pdf.testData': 'Input Data',
    'scx.pdf.steps': 'Steps',
    'scx.pdf.expectedResult': 'Expected Result',
    'scx.pdf.result': 'Result',
    'scx.pdf.screenCapture': 'Screen Capture',
    'scx.pdf.imageFailed': 'failed to load',
  },
} satisfies { id: Record<string, string>; en: Record<string, string> };
