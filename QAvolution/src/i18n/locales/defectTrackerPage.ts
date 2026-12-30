// Phase 10 Part 3 (revisi, task 12.1): teks halaman Defect Tracker (screens/DefectTrackerScreen.tsx).
// Requirement 1.1, 2.2, 13.3. Phase 12 (task 54.1): keadaan kosong Cakupan_Aktif (Requirement 51.7, 51.8).
// Phase 12 Part 2 (task 55.3): tombol Buat Tiket Temuan dan Generate Tiket Defect diganti FAB Defect
// (components/defect/DefectFab.tsx, kunci defect.fab.*, Requirement 54.8).
// Phase 13 (task 100.1): noTask menyebut Cakupan_Bawaan baru, project In Progress atau Done di sprint ini
// (Requirement 102.1).

export default {
  id: {
    'defect.page.noTask':
      'Belum ada project In Progress atau project Done yang dibuat di sprint ini dengan Jira Task. Tambahkan Jira Task di Detail Project.',
    'defect.page.noScope': 'Project yang dipilih belum punya Jira Task. Ubah filter.',
    'defect.fab.a11y': 'Menu buat tiket defect',
    'defect.fab.close': 'Tutup menu buat tiket',
    'defect.fab.manual': 'Manual',
    'defect.fab.manual.subtitle': 'Buat satu tiket temuan lewat form',
    'defect.fab.manual.a11y': 'Buat tiket temuan manual',
    'defect.fab.generate': 'Generate',
    'defect.fab.generate.subtitle': 'Buat tiket dari CSV atau spreadsheet',
    'defect.fab.generate.a11y': 'Generate tiket defect',
  },
  en: {
    'defect.page.noTask':
      'No In Progress project or Done project created this sprint has a Jira Task yet. Add a Jira Task in Project Detail.',
    'defect.page.noScope': 'The selected project has no Jira Task yet. Change the filter.',
    'defect.fab.a11y': 'Create defect ticket menu',
    'defect.fab.close': 'Close ticket menu',
    'defect.fab.manual': 'Manual',
    'defect.fab.manual.subtitle': 'Create one defect ticket with a form',
    'defect.fab.manual.a11y': 'Create a defect ticket manually',
    'defect.fab.generate': 'Generate',
    'defect.fab.generate.subtitle': 'Create tickets from a CSV or spreadsheet',
    'defect.fab.generate.a11y': 'Generate defect tickets',
  },
};
