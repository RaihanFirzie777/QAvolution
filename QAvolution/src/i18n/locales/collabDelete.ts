// Teks hapus project bersama dengan persetujuan collaborator (Phase 11 Part 2 task 23.2, Requirement 15).
// Dipakai ProjectDetailScreen, components/DeleteRequestBanner, DeleteRequestCard, dan DeleteFlowDialogs.
// Prefix key: "cdel."
// Isi id dan en dengan key yang sama persis.
export default {
  id: {
    // Pilihan hapus (Requirement 15.1)
    'cdel.choice.title': 'Hapus project',
    'cdel.choice.message':
      'Project "{title}" punya SC Page. "Hapus di workspace saya saja" hanya menghapus salinan di HP ini dan tidak menyentuh Jira atau Confluence. "Hapus semua" menghapus Test, Test Set, dan SC Page.',
    'cdel.choice.local': 'Hapus di workspace saya saja',
    'cdel.choice.all': 'Hapus semua (Test, Test Set, SC Page)',

    // Persiapan dan konfirmasi (Requirement 15.7)
    'cdel.preparing.title': 'Menyiapkan penghapusan',
    'cdel.preparing': 'Memeriksa collaborator dan data project...',
    'cdel.confirm.title': 'Hapus semua?',
    'cdel.confirm.message':
      'Akan dihapus permanen dari Jira dan Confluence: {tests} Test, {testSets} Test Set, dan SC Page. Salinan di workspace ini ikut dihapus. Tindakan ini tidak dapat dibatalkan.',
    'cdel.confirm.skipped': '{n} TC tidak punya key Test dan akan dilewati.',
    'cdel.confirm.action': 'Hapus semua',

    // Progres dan hasil (Requirement 15.4, 15.5)
    'cdel.run.title': 'Menghapus project',
    'cdel.run.start': 'Memulai...',
    'cdel.run.tests': 'Menghapus Test {done}/{total}',
    'cdel.run.testSet': 'Menghapus Test Set',
    'cdel.run.page': 'Menghapus SC Page',
    'cdel.fail.title': 'Penghapusan terhenti',
    'cdel.fail.stage.tests': 'Berhenti saat menghapus Test.',
    'cdel.fail.stage.testSet': 'Berhenti saat menghapus Test Set.',
    'cdel.fail.stage.page': 'Berhenti saat menghapus SC Page.',
    'cdel.fail.retryHint': 'Yang sudah terhapus tidak diulang. Tekan Ulangi untuk melanjutkan; aman diulang.',
    'cdel.report.tests': 'Test: {deleted} dihapus, {gone} sudah tidak ada, {failed} gagal, {left} belum dicoba',
    'cdel.report.testSet.deleted': 'Test Set: dihapus',
    'cdel.report.testSet.notFound': 'Test Set: sudah tidak ada',
    'cdel.report.testSet.skipped': 'Test Set: belum dihapus',
    'cdel.report.testSet.failed': 'Test Set: gagal dihapus',
    'cdel.report.testSet.none': 'Test Set: tidak ada',
    'cdel.report.page.deleted': 'SC Page: dihapus',
    'cdel.report.page.notFound': 'SC Page: sudah tidak ada',
    'cdel.report.page.skipped': 'SC Page: belum dihapus',
    'cdel.report.page.failed': 'SC Page: gagal dihapus',
    'cdel.report.skippedTc': '{n} TC tanpa key Test dilewati',
    'cdel.retry': 'Ulangi',
    'cdel.close': 'Tutup',

    // Galat
    'cdel.err.collab': 'Gagal membaca collaborator: {message}. Penghapusan dibatalkan.',
    'cdel.err.meta': 'Gagal membaca data Test dari SC Page: {message}. Penghapusan dibatalkan.',
    'cdel.err.request': 'Gagal membuat permintaan hapus: {message}',
    'cdel.err.cancel': 'Gagal membatalkan permintaan: {message}',
    'cdel.err.decision': 'Gagal menyimpan keputusan: {message}',
    'cdel.err.local': 'Salinan lokal gagal dihapus. Coba lagi dari Detail project.',

    // Status permintaan di Detail project (Requirement 15.2)
    'cdel.card.title': 'Permintaan hapus project',
    'cdel.card.pending': 'Menunggu persetujuan ({n} dari {m})',
    'cdel.card.by': 'Diajukan oleh {name}',
    'cdel.card.approved': 'Semua setuju',
    'cdel.card.approvedWait': 'Semua setuju. Menunggu {name} menjalankan penghapusan.',
    'cdel.card.rejected': '{name} menolak penghapusan.',
    'cdel.card.expired': 'Permintaan kedaluwarsa.',
    'cdel.card.cancel': 'Batalkan permintaan',
    'cdel.card.executeNow': 'Hapus sekarang',
    'cdel.snack.requested': 'Permintaan hapus dikirim ke collaborator',
    'cdel.snack.existing': 'Sudah ada permintaan hapus aktif untuk project ini',
    'cdel.snack.cancelled': 'Permintaan hapus dibatalkan',
    'cdel.snack.approved': 'Persetujuan disimpan',
    'cdel.snack.rejected': 'Penolakan disimpan',

    // Banner notifikasi (Requirement 15.3, 15.4, 15.6)
    'cdel.banner.approval': '{name} mengajukan hapus project {title}',
    'cdel.banner.approve': 'Setujui',
    'cdel.banner.reject': 'Tolak',
    'cdel.banner.ready': 'Semua setuju menghapus project {title}',
    'cdel.banner.readyAction': 'Hapus sekarang',
    'cdel.banner.rejected': '{name} menolak penghapusan project {title}',
    'cdel.banner.expired': 'Permintaan hapus project {title} kedaluwarsa',
    'cdel.banner.deleted': 'Project {title} dihapus oleh {name}',
    'cdel.banner.deletedUnknown': 'Project {title} sudah dihapus dari Confluence',
    'cdel.banner.deleteLocal': 'Hapus salinan lokal',
    'cdel.banner.later': 'Nanti',
    'cdel.banner.ok': 'OK',
    'cdel.banner.more': '+{n} lainnya',
    'cdel.ready.title': 'Semua setuju, hapus sekarang?',
    'cdel.ready.message':
      'Semua collaborator menyetujui penghapusan project "{title}". Test, Test Set, dan SC Page akan dihapus permanen, lalu salinan di workspace ini.',
    'cdel.ready.action': 'Hapus sekarang',
    'cdel.local.title': 'Hapus salinan lokal?',
    'cdel.local.message':
      'Project "{title}" dihapus dari workspace ini beserta run dan evidence lokalnya. SC Page di Confluence sudah tidak ada.',
    'cdel.local.action': 'Hapus salinan lokal',
  },
  en: {
    // Delete choice (Requirement 15.1)
    'cdel.choice.title': 'Delete project',
    'cdel.choice.message':
      'Project "{title}" has an SC Page. "Delete in my workspace only" removes the copy on this phone and does not touch Jira or Confluence. "Delete everything" removes the Tests, Test Set, and SC Page.',
    'cdel.choice.local': 'Delete in my workspace only',
    'cdel.choice.all': 'Delete everything (Tests, Test Set, SC Page)',

    // Preparation and confirmation (Requirement 15.7)
    'cdel.preparing.title': 'Preparing deletion',
    'cdel.preparing': 'Checking collaborators and project data...',
    'cdel.confirm.title': 'Delete everything?',
    'cdel.confirm.message':
      'This permanently deletes from Jira and Confluence: {tests} Tests, {testSets} Test Sets, and the SC Page. The copy in this workspace is deleted too. This cannot be undone.',
    'cdel.confirm.skipped': '{n} TCs have no Test key and will be skipped.',
    'cdel.confirm.action': 'Delete everything',

    // Progress and result (Requirement 15.4, 15.5)
    'cdel.run.title': 'Deleting project',
    'cdel.run.start': 'Starting...',
    'cdel.run.tests': 'Deleting Test {done}/{total}',
    'cdel.run.testSet': 'Deleting Test Set',
    'cdel.run.page': 'Deleting SC Page',
    'cdel.fail.title': 'Deletion stopped',
    'cdel.fail.stage.tests': 'Stopped while deleting Tests.',
    'cdel.fail.stage.testSet': 'Stopped while deleting the Test Set.',
    'cdel.fail.stage.page': 'Stopped while deleting the SC Page.',
    'cdel.fail.retryHint': 'What was already deleted is not repeated. Press Retry to continue; it is safe to repeat.',
    'cdel.report.tests': 'Tests: {deleted} deleted, {gone} already gone, {failed} failed, {left} not attempted',
    'cdel.report.testSet.deleted': 'Test Set: deleted',
    'cdel.report.testSet.notFound': 'Test Set: already gone',
    'cdel.report.testSet.skipped': 'Test Set: not deleted yet',
    'cdel.report.testSet.failed': 'Test Set: could not be deleted',
    'cdel.report.testSet.none': 'Test Set: none',
    'cdel.report.page.deleted': 'SC Page: deleted',
    'cdel.report.page.notFound': 'SC Page: already gone',
    'cdel.report.page.skipped': 'SC Page: not deleted yet',
    'cdel.report.page.failed': 'SC Page: could not be deleted',
    'cdel.report.skippedTc': '{n} TCs without a Test key were skipped',
    'cdel.retry': 'Retry',
    'cdel.close': 'Close',

    // Errors
    'cdel.err.collab': 'Could not read collaborators: {message}. Deletion cancelled.',
    'cdel.err.meta': 'Could not read Test data from the SC Page: {message}. Deletion cancelled.',
    'cdel.err.request': 'Could not create the delete request: {message}',
    'cdel.err.cancel': 'Could not cancel the request: {message}',
    'cdel.err.decision': 'Could not save the decision: {message}',
    'cdel.err.local': 'The local copy could not be deleted. Try again from the project detail.',

    // Request status in project detail (Requirement 15.2)
    'cdel.card.title': 'Project delete request',
    'cdel.card.pending': 'Waiting for approval ({n} of {m})',
    'cdel.card.by': 'Requested by {name}',
    'cdel.card.approved': 'Everyone approved',
    'cdel.card.approvedWait': 'Everyone approved. Waiting for {name} to run the deletion.',
    'cdel.card.rejected': '{name} rejected the deletion.',
    'cdel.card.expired': 'The request expired.',
    'cdel.card.cancel': 'Cancel request',
    'cdel.card.executeNow': 'Delete now',
    'cdel.snack.requested': 'Delete request sent to collaborators',
    'cdel.snack.existing': 'This project already has an active delete request',
    'cdel.snack.cancelled': 'Delete request cancelled',
    'cdel.snack.approved': 'Approval saved',
    'cdel.snack.rejected': 'Rejection saved',

    // Notification banner (Requirement 15.3, 15.4, 15.6)
    'cdel.banner.approval': '{name} requested to delete project {title}',
    'cdel.banner.approve': 'Approve',
    'cdel.banner.reject': 'Reject',
    'cdel.banner.ready': 'Everyone approved deleting project {title}',
    'cdel.banner.readyAction': 'Delete now',
    'cdel.banner.rejected': '{name} rejected deleting project {title}',
    'cdel.banner.expired': 'The delete request for project {title} expired',
    'cdel.banner.deleted': 'Project {title} was deleted by {name}',
    'cdel.banner.deletedUnknown': 'Project {title} was deleted from Confluence',
    'cdel.banner.deleteLocal': 'Delete local copy',
    'cdel.banner.later': 'Later',
    'cdel.banner.ok': 'OK',
    'cdel.banner.more': '+{n} more',
    'cdel.ready.title': 'Everyone approved, delete now?',
    'cdel.ready.message':
      'All collaborators approved deleting project "{title}". The Tests, Test Set, and SC Page will be permanently deleted, then the copy in this workspace.',
    'cdel.ready.action': 'Delete now',
    'cdel.local.title': 'Delete local copy?',
    'cdel.local.message':
      'Project "{title}" will be removed from this workspace with its local runs and evidence. The SC Page in Confluence no longer exists.',
    'cdel.local.action': 'Delete local copy',
  },
};
