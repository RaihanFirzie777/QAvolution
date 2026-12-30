// Teks untuk screens/HelpCenterScreen.tsx, baris Pusat Bantuan di screens/ProfileScreen.tsx, dan constants/help.ts.
// Prefix key: "help."
// Isi id dan en dengan key yang sama persis.
export default {
  id: {
    'help.title': 'Pusat Bantuan',
    'help.menu.subtitle': 'Panduan pemakaian QAvolution dan template spreadsheet',
    'help.menu.a11y': 'Buka Pusat Bantuan',
    'help.section.a11y': 'Bagian {title}',
    'help.intro': 'Ketuk satu bagian untuk membaca panduannya. Hanya satu bagian terbuka dalam satu waktu.',

    'help.start.title': 'Memulai',
    'help.start.1.h': 'Login BRIlian ID',
    'help.start.1.b': 'Masuk dengan Personal Number (PN) dan kata sandi BRIlian ID. Sesi login dipakai untuk semua fitur di aplikasi.',
    'help.start.2.h': 'Simpan PAT Jira dan Confluence',
    'help.start.2.b':
      'Buka Profile, isi Personal Access Token Jira dan Confluence, lalu tekan Simpan. Token diuji dulu ke server sebelum disimpan, supaya token yang salah atau kedaluwarsa tidak tersimpan dan membuat pengiriman gagal nanti.',
    'help.start.3.h': 'Login biometrik',
    'help.start.3.b':
      'Di Profile, aktifkan login biometrik (sidik jari atau wajah) bila perangkat mendukung. Pengaktifan hanya disimpan setelah verifikasi biometrik berhasil.',

    'help.project.title': 'Membuat project',
    'help.project.1.h': '+ New Project > Manual',
    'help.project.1.b':
      'Isi judul project, link Jira Xray Epic, dan link folder Confluence tujuan. Setelah itu tambahkan test case satu per satu di editor.',
    'help.project.2.h': '+ New Project > Generate',
    'help.project.2.b':
      'Buat project sekaligus dari berkas CSV atau dari link spreadsheet yang mengikuti template. Lihat bagian Template spreadsheet untuk kolom yang wajib ada.',
    'help.project.3.h': 'Simpan ke Draft',
    'help.project.3.b':
      'Simpan ke Draft menyimpan project di HP tanpa mengirim apa pun ke Jira atau Confluence. Draft dapat dilanjutkan dan diubah kapan saja dari Workspace.',
    'help.project.4.h': 'Approve & Continue',
    'help.project.4.b':
      'Approve & Continue di halaman Draft membuka konfirmasi. Approve & Start mengunci test case, lalu membuat SC Page di Confluence dan Test di Jira. Setelah disetujui, test case tidak dapat diubah lagi.',

    'help.template.title': 'Template spreadsheet',
    'help.template.1.h': 'Pakai template ini',
    'help.template.1.b':
      'Salin template ke Google Sheets milik Anda, isi baris test case, lalu pakai di + New Project > Generate. Nama kolom harus sama dengan template.',
    'help.template.2.h': 'Bagikan sheet',
    'help.template.2.b':
      'Agar link spreadsheet dapat dibaca aplikasi, bagikan sheet dengan akses "Siapa saja yang memiliki link" (Anyone with the link) sebagai Pembaca.',
    'help.template.3.h': 'Link atau berkas',
    'help.template.3.b':
      'Untuk link spreadsheet, tempel link sheet (bukan link folder). Untuk berkas, ekspor sheet sebagai CSV, lalu pilih berkas itu.',
    'help.template.linkLabel': 'Link template',
    'help.template.open': 'Buka template',
    'help.template.openA11y': 'Buka template spreadsheet di browser',
    'help.template.copy': 'Salin link',
    'help.template.copyA11y': 'Salin link template spreadsheet',
    'help.template.copied': 'Link disalin',
    'help.template.copyFailed': 'Gagal menyalin link',
    'help.template.openFailed': 'Tidak dapat membuka link. Salin link lalu buka di browser.',
    'help.template.columns': 'Kolom wajib',
    'help.template.optionalColumn': 'Kolom opsional: {name}',

    'help.collab.title': 'Kolaborasi',
    'help.collab.1.h': 'Bagikan project',
    'help.collab.1.b':
      'Pembuat project dapat membagikan link berkode. Hanya yang punya link dan kodenya yang bisa mengimpor project ke aplikasinya.',
    'help.collab.2.h': 'Collab - Join Project',
    'help.collab.2.b':
      'Di Dashboard, tekan + New Project, pilih Collab - Join Project, tempel link yang dibagikan, dan masukkan kode bila diminta. Project tertaut akan muncul di Workspace Anda.',
    'help.collab.3.h': 'Collaborator',
    'help.collab.3.b': 'Detail project menampilkan daftar orang yang berkolaborasi pada project itu.',
    'help.collab.4.h': 'Sinkronisasi dan bentrok hasil',
    'help.collab.4.b':
      'Perubahan dari anggota lain dibaca otomatis tiap 30 detik saat aplikasi aktif. Bila hasil sebuah test case berbeda antar anggota, aplikasi memberi tahu agar Anda memilih hasil yang dipakai.',

    'help.defect.title': 'Defect Tracker',
    'help.defect.1.h': 'Create Defect Ticket',
    'help.defect.1.b':
      'Buat satu tiket temuan di Jira langsung dari aplikasi. Isi data wajib, tambahkan lampiran bila perlu, lalu kirim.',
    'help.defect.2.h': 'Generate Defect Ticket',
    'help.defect.2.b':
      'Susun beberapa tiket temuan sekaligus sebagai draft, periksa satu per satu, lalu kirim bersama.',
    'help.defect.3.h': 'Filter, pencarian, dan menu',
    'help.defect.3.b':
      'Tanpa filter, grafik dan daftar tiket memuat project In Progress dan project Done yang dibuat di sprint Dashboard, yang punya Jira Task. Filter Project atau Jira Task menggantikan cakupan itu. Defect Rate = semua defect (semua status) ÷ jumlah scenario project dalam cakupan × 100. Gunakan filter dan kolom pencarian untuk menyempitkan daftar tiket. Menu ⋮ di tiap baris berisi aksi untuk tiket itu.',

    'help.evidence.title': 'Evidence dan pengiriman',
    'help.evidence.1.h': 'Menambah evidence',
    'help.evidence.1.b':
      'Di halaman testing, pilih hasil tiap test case lalu tambahkan evidence berupa gambar atau berkas dari perangkat.',
    'help.evidence.2.h': 'Kirim per TC atau semua',
    'help.evidence.2.b':
      'Kirim evidence per test case, atau tekan Update dan Kirim Semua. Update dan Kirim Semua hanya mengirim test case yang berubah sejak pengiriman terakhir.',
    'help.evidence.3.h': 'Menghapus evidence',
    'help.evidence.3.b': 'Evidence yang dihapus di aplikasi ikut dihapus dari halaman Confluence pada pengiriman berikutnya.',

    'help.trasher.title': 'Doc Trasher',
    'help.trasher.1.h': 'Fungsi',
    'help.trasher.1.b':
      'Doc Trasher menghapus banyak Test sekaligus di dalam Test Set. Buka lewat tombol melayang (FAB) di kanan bawah Workspace, pilih Doc Trasher, masukkan link Jira Xray Epic, lalu pilih Test Set yang dituju.',
    'help.trasher.2.h': 'Pilihan hapus',
    'help.trasher.2.b':
      'Pilih Hapus Test saja, atau Hapus Test dan Test Set. Test Set hanya dihapus setelah semua Test di dalamnya berhasil dihapus.',
    'help.trasher.3.h': 'Konfirmasi',
    'help.trasher.3.b':
      'Sebelum menghapus, aplikasi menampilkan ringkasan dan meminta Anda mengetik HAPUS. Penghapusan tidak dapat dibatalkan.',

    'help.sqa.title': 'SQA Generate',
    'help.sqa.1.h': 'Fungsi',
    'help.sqa.1.b':
      'SQA Generate membuat Epic Xray, Test Set, dan satu Test per test case di Jira dari halaman SC yang sudah ada. Buka lewat FAB di kanan bawah Workspace, pilih SQA Generate, tempel link SC Page, lalu periksa project key (contoh SQABRIMO26, bisa diubah) dan tekan Generate. Key Jira ditulis kembali ke halaman SC.',
    'help.sqa.2.h': 'Syarat halaman',
    'help.sqa.2.b':
      'Halaman SC harus memuat minimal satu test case dan belum punya Jira. Halaman yang sudah terhubung ke Jira ditolak. Anda butuh PAT Jira dan akses edit halaman Confluence itu.',
    'help.sqa.3.h': 'Setelah Generate',
    'help.sqa.3.b':
      'Pilih Buat project di Workspace untuk melanjutkan testing di aplikasi dengan key Jira yang baru, atau Selesai (Jira saja) bila Anda hanya butuh tiket di Jira.',

    'help.delete.title': 'Hapus project dan persetujuan',
    'help.delete.1.h': 'Hapus di workspace atau hapus semua',
    'help.delete.1.b':
      'Hapus di workspace saya saja hanya menghapus salinan di HP ini. Hapus semua juga menghapus Test, Test Set, dan SC Page di Jira dan Confluence.',
    'help.delete.2.h': 'Persetujuan collaborator',
    'help.delete.2.b':
      'Project In Progress yang punya collaborator lain hanya dapat dihapus semuanya bila semua collaborator setuju.',

    'help.faq.title': 'Tanya jawab singkat',
    'help.faq.1.h': 'PAT ditolak saat disimpan',
    'help.faq.1.b':
      'Pastikan token disalin utuh tanpa spasi, belum kedaluwarsa, dan dibuat untuk Jira atau Confluence yang benar. Buat token baru bila perlu.',
    'help.faq.2.h': 'Link folder Confluence tidak diterima',
    'help.faq.2.b':
      'Buka folder tujuan di Confluence lewat browser, lalu salin link dari bilah alamat. Pastikan Anda punya izin menulis di folder itu.',
    'help.faq.3.h': 'Evidence tidak terkirim',
    'help.faq.3.b':
      'Periksa koneksi dan PAT Confluence di Profile, lalu coba kirim ulang. Project harus sudah disetujui agar SC Page tersedia.',
    'help.faq.4.h': 'Sinkronisasi tidak berubah',
    'help.faq.4.b':
      'Sinkronisasi hanya berjalan saat aplikasi terbuka dan butuh koneksi. Tunggu hingga 30 detik atau buka ulang halaman project.',
  },
  en: {
    'help.title': 'Help Center',
    'help.menu.subtitle': 'QAvolution usage guide and the spreadsheet template',
    'help.menu.a11y': 'Open Help Center',
    'help.section.a11y': 'Section {title}',
    'help.intro': 'Tap a section to read its guide. Only one section is open at a time.',

    'help.start.title': 'Getting started',
    'help.start.1.h': 'BRIlian ID login',
    'help.start.1.b': 'Sign in with your Personal Number (PN) and password. The login session is used by every feature in the app.',
    'help.start.2.h': 'Save Jira and Confluence PATs',
    'help.start.2.b':
      'Open Profile, enter your Jira and Confluence Personal Access Tokens, then tap Save. Each token is tested against the server before it is saved, so a wrong or expired token is never stored and does not make sending fail later.',
    'help.start.3.h': 'Biometric login',
    'help.start.3.b':
      'In Profile, turn on biometric login (fingerprint or face) if your device supports it. The setting is only saved after biometric verification succeeds.',

    'help.project.title': 'Creating a project',
    'help.project.1.h': '+ New Project > Manual',
    'help.project.1.b':
      'Enter the project title, the Jira Xray Epic link, and the target Confluence folder link. Then add test cases one by one in the editor.',
    'help.project.2.h': '+ New Project > Generate',
    'help.project.2.b':
      'Create a project in one go from a CSV file or from a spreadsheet link that follows the template. See the Spreadsheet template section for the required columns.',
    'help.project.3.h': 'Save to Draft',
    'help.project.3.b':
      'Save to Draft keeps the project on this phone without sending anything to Jira or Confluence. You can continue and edit a draft any time from Workspace.',
    'help.project.4.h': 'Approve & Continue',
    'help.project.4.b':
      'Approve & Continue on the Draft page opens a confirmation. Approve & Start locks the test cases, then creates the SC Page in Confluence and the Tests in Jira. After approval, test cases can no longer be edited.',

    'help.template.title': 'Spreadsheet template',
    'help.template.1.h': 'Use this template',
    'help.template.1.b':
      'Copy the template to your own Google Sheets, fill in the test case rows, then use it in + New Project > Generate. Column names must match the template.',
    'help.template.2.h': 'Share the sheet',
    'help.template.2.b':
      'For the app to read a spreadsheet link, share the sheet with access "Anyone with the link" (Siapa saja yang memiliki link) as Viewer.',
    'help.template.3.h': 'Link or file',
    'help.template.3.b':
      'For a spreadsheet link, paste the sheet link (not a folder link). For a file, export the sheet as CSV and pick that file.',
    'help.template.linkLabel': 'Template link',
    'help.template.open': 'Open template',
    'help.template.openA11y': 'Open the spreadsheet template in the browser',
    'help.template.copy': 'Copy link',
    'help.template.copyA11y': 'Copy the spreadsheet template link',
    'help.template.copied': 'Link copied',
    'help.template.copyFailed': 'Could not copy the link',
    'help.template.openFailed': 'Cannot open the link. Copy the link and open it in a browser.',
    'help.template.columns': 'Required columns',
    'help.template.optionalColumn': 'Optional column: {name}',

    'help.collab.title': 'Collaboration',
    'help.collab.1.h': 'Share a project',
    'help.collab.1.b':
      'The project creator can share a link with a code. Only people who have both the link and the code can import the project into their app.',
    'help.collab.2.h': 'Collab - Join Project',
    'help.collab.2.b':
      'On Dashboard, tap + New Project, choose Collab - Join Project, paste the shared link, and enter the code if asked. The linked project then appears in your Workspace.',
    'help.collab.3.h': 'Collaborators',
    'help.collab.3.b': 'Project details show the list of people who collaborate on that project.',
    'help.collab.4.h': 'Sync and result conflicts',
    'help.collab.4.b':
      'Changes from other members are read automatically every 30 seconds while the app is active. If the result of a test case differs between members, the app tells you so you can pick the result to keep.',

    'help.defect.title': 'Defect Tracker',
    'help.defect.1.h': 'Create Defect Ticket',
    'help.defect.1.b':
      'Create one defect ticket in Jira straight from the app. Fill in the required fields, add attachments if needed, then send.',
    'help.defect.2.h': 'Generate Defect Ticket',
    'help.defect.2.b': 'Prepare several defect tickets at once as drafts, review them one by one, then send them together.',
    'help.defect.3.h': 'Filter, search, and menu',
    'help.defect.3.b':
      'Without a filter, the charts and the ticket list cover In Progress projects and Done projects created in the Dashboard sprint that have a Jira Task. A Project or Jira Task filter replaces that scope. Defect Rate = all defects (any status) ÷ scenarios of the projects in scope × 100. Use the filter and the search box to narrow the ticket list. The ⋮ menu on each row holds the actions for that ticket.',

    'help.evidence.title': 'Evidence and sending',
    'help.evidence.1.h': 'Adding evidence',
    'help.evidence.1.b':
      'On the testing page, choose the result of each test case, then add evidence as an image or a file from your device.',
    'help.evidence.2.h': 'Send per TC or all',
    'help.evidence.2.b':
      'Send evidence per test case, or tap Update and Send All. Update and Send All only sends the test cases that changed since the last send.',
    'help.evidence.3.h': 'Deleting evidence',
    'help.evidence.3.b': 'Evidence deleted in the app is also removed from the Confluence page on the next send.',

    'help.trasher.title': 'Doc Trasher',
    'help.trasher.1.h': 'What it does',
    'help.trasher.1.b':
      'Doc Trasher deletes many Tests inside a Test Set at once. Open it from the floating button (FAB) at the bottom right of Workspace, choose Doc Trasher, enter the Jira Xray Epic link, then pick the target Test Sets.',
    'help.trasher.2.h': 'Delete options',
    'help.trasher.2.b':
      'Choose Delete Tests only, or Delete Tests and Test Sets. A Test Set is only deleted after all Tests inside it have been deleted.',
    'help.trasher.3.h': 'Confirmation',
    'help.trasher.3.b':
      'Before deleting, the app shows a summary and asks you to type HAPUS. Deletion cannot be undone.',

    'help.sqa.title': 'SQA Generate',
    'help.sqa.1.h': 'What it does',
    'help.sqa.1.b':
      'SQA Generate creates an Xray Epic, a Test Set, and one Test per test case in Jira from an existing SC page. Open it from the FAB at the bottom right of Workspace, choose SQA Generate, paste the SC Page link, check the project key (for example SQABRIMO26, you can change it), and tap Generate. The Jira keys are written back to the SC page.',
    'help.sqa.2.h': 'Page requirements',
    'help.sqa.2.b':
      'The SC page must contain at least one test case and must not have Jira yet. A page that is already linked to Jira is rejected. You need a Jira PAT and edit access to that Confluence page.',
    'help.sqa.3.h': 'After Generate',
    'help.sqa.3.b':
      'Choose Create project in Workspace to continue testing in the app with the new Jira keys, or Done (Jira only) if you only need the tickets in Jira.',

    'help.delete.title': 'Deleting projects and approval',
    'help.delete.1.h': 'Delete in workspace or delete all',
    'help.delete.1.b':
      'Delete in my workspace only removes the copy on this phone. Delete all also removes the Tests, Test Sets, and SC Page in Jira and Confluence.',
    'help.delete.2.h': 'Collaborator approval',
    'help.delete.2.b':
      'An In Progress project that has other collaborators can only be fully deleted when all collaborators approve.',

    'help.faq.title': 'Quick Q&A',
    'help.faq.1.h': 'PAT rejected when saving',
    'help.faq.1.b':
      'Make sure the token is copied in full without spaces, is not expired, and was created for the right Jira or Confluence. Create a new token if needed.',
    'help.faq.2.h': 'Confluence folder link not accepted',
    'help.faq.2.b':
      'Open the target folder in Confluence in a browser and copy the link from the address bar. Make sure you have write permission in that folder.',
    'help.faq.3.h': 'Evidence was not sent',
    'help.faq.3.b':
      'Check your connection and the Confluence PAT in Profile, then try again. The project must be approved so the SC Page exists.',
    'help.faq.4.h': 'Sync shows no change',
    'help.faq.4.b':
      'Sync only runs while the app is open and needs a connection. Wait up to 30 seconds or reopen the project page.',
  },
};
