// Teks Detail Project Phase 13 (components/project/*, screens/ProjectDetailScreen.tsx): kartu ringkasan, menu ⋮ dan
// Sheet_Aksi_Proyek, chip dan sheet Jira Task, Jira Test Set, Collaborators, Recent Activity, dan kartu Test Cases.
// Prefix key: "pd."
// Isi id dan en dengan key yang sama persis.
export default {
  id: {
    // Kartu ringkasan run
    'pd.summary.executed': '{n}% dieksekusi',
    'pd.summary.viewConfluence': 'Lihat di Confluence ↗',
    'pd.summary.a11y': 'Progres hasil pengujian',

    // Header dan status
    'pd.more': 'Aksi proyek',
    'pd.status.completed': '✓ Selesai',

    // Sheet Aksi Proyek
    'pd.actions.title': 'Aksi Proyek',
    'pd.actions.close': 'Tutup',
    'pd.actions.done.disabled': 'Hanya untuk project In Progress',
    'pd.actions.preview.disabled': 'Belum ada test case',
    'pd.actions.share.title': 'Share Project & Code',
    'pd.actions.delete.locked': 'Project sedang dipakai di alur testing',

    // Chip
    'pd.chip.jira': 'Jira',
    'pd.chip.set': 'Set',
    'pd.chip.jira.a11y': 'Jira Task {key}',
    'pd.chip.set.a11y': 'Jira Test Set {key}',
    'pd.chip.collab.a11y': 'Collaborator, {n} orang',
    'pd.chip.empty': '–',

    // Sheet Jira Task
    'pd.jira.sheetTitle': 'Jira Task',
    'pd.jira.openTask': 'Buka di Jira',
    'pd.jira.editTask': 'Ubah Jira Task',
    'pd.jira.addTask': 'Tambah Jira Task',
    'pd.jira.copyKey': 'Salin Key Jira',
    'pd.jira.taskEmpty': 'Belum ada Jira Task',
    'pd.jira.keyCopied': 'Key disalin',

    // Sheet Jira Test Set
    'pd.testSet.title': 'Jira Test Set',
    'pd.testSet.desc': 'Kumpulan skenario pengujian untuk {title}.',
    'pd.testSet.open': 'Buka Test Set di Jira',
    'pd.testSet.copyKey': 'Salin Key Test Set',

    // Sheet Collaborators
    'pd.collab.code': 'Kode Share Saat Ini',
    'pd.collab.copy': 'Salin',
    'pd.collab.new': 'Baru',
    'pd.collab.members': 'Daftar Anggota',

    // Recent Activity (In Progress)
    'pd.activity.title': 'Aktivitas Terbaru (3 Terakhir)',
    'pd.activity.empty': 'Belum ada aktivitas',
    'pd.activity.by': '{time} • {name}',
    'pd.time.now': 'baru saja',
    'pd.time.min': '{n} menit lalu',
    'pd.time.hour': '{n} jam lalu',
    'pd.time.day': '{n} hari lalu',

    // Kartu Test Cases (Completed)
    'pd.tests.title': 'Test Case ({done}/{total})',
    'pd.tests.viewAll': 'Lihat semua hasil test →',
    'pd.tests.toggleA11y': 'Daftar test case',
  },
  en: {
    // Kartu ringkasan run
    'pd.summary.executed': '{n}% executed',
    'pd.summary.viewConfluence': 'View in Confluence ↗',
    'pd.summary.a11y': 'Test result progress',

    // Header dan status
    'pd.more': 'Project actions',
    'pd.status.completed': '✓ Completed',

    // Sheet Aksi Proyek
    'pd.actions.title': 'Project Actions',
    'pd.actions.close': 'Close',
    'pd.actions.done.disabled': 'Only for In Progress projects',
    'pd.actions.preview.disabled': 'No test cases yet',
    'pd.actions.share.title': 'Share Project & Code',
    'pd.actions.delete.locked': 'Project is in use in the testing flow',

    // Chip
    'pd.chip.jira': 'Jira',
    'pd.chip.set': 'Set',
    'pd.chip.jira.a11y': 'Jira Task {key}',
    'pd.chip.set.a11y': 'Jira Test Set {key}',
    'pd.chip.collab.a11y': 'Collaborators, {n} people',
    'pd.chip.empty': '–',

    // Sheet Jira Task
    'pd.jira.sheetTitle': 'Jira Task',
    'pd.jira.openTask': 'Open in Jira',
    'pd.jira.editTask': 'Edit Jira Task',
    'pd.jira.addTask': 'Add Jira Task',
    'pd.jira.copyKey': 'Copy Jira Key',
    'pd.jira.taskEmpty': 'No Jira Task yet',
    'pd.jira.keyCopied': 'Key copied',

    // Sheet Jira Test Set
    'pd.testSet.title': 'Jira Test Set',
    'pd.testSet.desc': 'Test scenario collection for {title}.',
    'pd.testSet.open': 'Open Test Set in Jira',
    'pd.testSet.copyKey': 'Copy Test Set Key',

    // Sheet Collaborators
    'pd.collab.code': 'Current Share Code',
    'pd.collab.copy': 'Copy',
    'pd.collab.new': 'New',
    'pd.collab.members': 'Member List',

    // Recent Activity (In Progress)
    'pd.activity.title': 'Recent Activity (Last 3 Updated)',
    'pd.activity.empty': 'No activity yet',
    'pd.activity.by': '{time} • {name}',
    'pd.time.now': 'just now',
    'pd.time.min': '{n} min ago',
    'pd.time.hour': '{n} h ago',
    'pd.time.day': '{n} d ago',

    // Kartu Test Cases (Completed)
    'pd.tests.title': 'Test Cases ({done}/{total})',
    'pd.tests.viewAll': 'View all test results →',
    'pd.tests.toggleA11y': 'Test case list',
  },
};
