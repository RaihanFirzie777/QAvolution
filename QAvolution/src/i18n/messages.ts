// Terjemahan Inggris untuk teks yang dibuat oleh service/store/data.
// Teks sumbernya sengaja tetap Bahasa Indonesia (dipakai test & dikirim ke Confluence);
// terjemahan hanya terjadi saat ditampilkan, lewat useI18n().tm().

const EXACT: Record<string, string> = {
  // services/briam.ts
  'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.': 'Cannot reach BRIlian ID. Check your connection/VPN.',
  'Personal Number, Password, atau OTP salah.': 'Personal Number, password, or OTP is incorrect.',
  'Respons BRIAM tidak dikenali.': 'Unrecognised BRIlian ID response.',
  'Personal Number atau Password salah.': 'Personal Number or password is incorrect.',
  'Kode OTP salah.': 'Incorrect OTP code.',
  'Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.': 'A previous BRIlian ID session is still active. Please try again.',
  'OTP tidak valid atau diminta ulang.': 'OTP is invalid or was requested again.',
  // services/briamVerify.ts, utils/verifyAttempts.ts
  'Password salah': 'Incorrect password',
  'Kode OTP salah': 'Incorrect OTP code',
  'Verifikasi gagal, coba lagi': 'Verification failed, try again',
  'Terlalu banyak percobaan, coba lagi nanti': 'Too many attempts, try again later',
  // services/confluence.ts
  'SSO BRIlian ID tidak diterima Confluence': 'Confluence did not accept BRIlian ID SSO',
  'Token Confluence tidak valid atau kedaluwarsa': 'Confluence token is invalid or expired',
  'Tidak punya izin menulis di space Confluence ini': 'No write permission in this Confluence space',
  'Space atau parent page tidak ditemukan': 'Space or parent page not found',
  'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN': 'Cannot reach Confluence. Check your connection/VPN',
  'Judul halaman sudah dipakai di space Confluence ini': 'Page title is already used in this Confluence space',
  'Respons Confluence tidak dikenali': 'Unrecognised Confluence response',
  'Link Confluence harus di domain BRI (*.bri.co.id)': 'Confluence link must be on a BRI domain (*.bri.co.id)',
  'Terhubung ke Confluence': 'Connected to Confluence',
  // services/confluencePublish.ts
  'SSO BRIlian ID tidak diterima Confluence. Atur token cadangan di menu Profil.':
    'Confluence did not accept BRIlian ID SSO. Set a backup token in Profile.',
  'PAT Confluence belum ada. Tambahkan di halaman Profil.': 'No Confluence PAT yet. Add one in Profile.',
  'PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil.': 'Confluence PAT was rejected or expired. Replace it in Profile.',
  'Link folder Confluence belum diisi': 'Confluence folder link is empty',
  'Hasil terkirim ke Confluence': 'Results sent to Confluence',
  'Halaman dibuat, tetapi sebagian evidence gagal diunggah': 'Page created, but some evidence failed to upload',
  'Hasil sudah terkirim ke Confluence': 'Results were already sent to Confluence',
  'Evidence tidak ditemukan': 'Evidence not found',
  // services/evidenceStorage.ts, services/mediaPicker.ts
  'Penyimpanan perangkat tidak tersedia.': 'Device storage is unavailable.',
  'Gagal menyimpan evidence. Coba lagi.': 'Failed to save evidence. Try again.',
  'Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence.':
    'Camera/gallery permission denied. Enable it in Settings to attach evidence.',
  'Gagal membuka kamera/galeri.': 'Could not open camera/gallery.',
  // services/patValidator.ts, utils/confluenceCredentials.ts
  'Token Confluence wajib diisi': 'Confluence token is required',
  'Personal Number tidak valid untuk penyimpanan token': 'Personal Number is not valid for token storage',
  'PAT tidak valid atau ditolak Confluence': 'PAT is invalid or rejected by Confluence',
  'Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda.': 'Cannot reach Confluence. Check your connection/VPN.',
  'Token Confluence gagal disimpan': 'Failed to save Confluence token',
  'Token Confluence tersimpan dan terkunci': 'Confluence token saved and locked',
  'PAT dihapus': 'PAT deleted',
  // utils/confluenceFolderUrl.ts
  'Link folder Confluence wajib diisi': 'Confluence folder link is required',
  'Link Confluence harus diawali https://': 'Confluence link must start with https://',
  'Link folder Confluence tidak dikenali': 'Unrecognised Confluence folder link',
  'Link Confluence tidak boleh berisi username atau password': 'Confluence link must not contain a username or password',
  // store/mutations.ts
  'Pilih requirement terlebih dahulu': 'Select a requirement first',
  'Requirement tidak ditemukan untuk produk ini': 'Requirement not found for this product',
  'Judul wajib diisi': 'Title is required',
  'Isi minimal satu langkah': 'Add at least one step',
  'Hasil yang diharapkan wajib diisi': 'Expected result is required',
  'Test case tidak ditemukan': 'Test case not found',
  'Pilih status hasil': 'Select a result status',
  'Pilih produk di Dashboard terlebih dahulu': 'Select a product on the Dashboard first',
  'Pilih produk terlebih dahulu': 'Select a product first',
  // store/scenario.ts
  'Judul project wajib diisi': 'Project title is required',
  'Produk tidak ditemukan': 'Product not found',
  // utils/scenarioImport.ts (form Tombol_Generate)
  'Produk wajib dipilih': 'Product is required',
  'Tidak ada test case yang dapat diimpor': 'No test case can be imported',
  'Pilih cara membuat scenario': 'Choose how to create the scenario',
  'Dokumen FRD wajib diisi': 'FRD document is required',
  'Function wajib diisi': 'Function is required',
  'Nama test case wajib diisi': 'Test case name is required',
  'Minimal satu test step wajib diisi': 'At least one test step is required',
  'Expected result wajib diisi': 'Expected result is required',
  'Project tidak ditemukan': 'Project not found',
  'Test case tidak dapat diubah setelah project disetujui': 'Test cases cannot be changed after the project is approved',
  'Nama project hanya bisa diubah saat status Draft': 'Project name can only be changed while the project is Draft',
  'Perubahan status tidak diizinkan': 'Status change not allowed',
  'Project belum disetujui': 'Project is not approved yet',
  'Link Jira tidak valid, contoh https://jira.bri.co.id/browse/SQABRIMO26-8934': 'Invalid Jira link, e.g. https://jira.bri.co.id/browse/SQABRIMO26-8934',
  'Tambahkan minimal satu test case sebelum menyetujui': 'Add at least one test case before approving',
  'Project tidak dapat disetujui': 'Project cannot be approved',
  'Hasil tidak dapat disimpan': 'Results could not be saved',
  'Aplikasi produk tidak ditemukan.': 'Product app not found.',
  'Terjadi kesalahan. Coba lagi.': 'Something went wrong. Try again.',
  // services/jiraClient.ts (tes baca Jira, Phase 9 task 119.2)
  'PAT Jira belum tersimpan': 'Jira PAT is not saved yet',
  'PAT Jira tidak valid atau kedaluwarsa': 'Jira PAT is invalid or expired',
  'PAT Jira tidak memiliki akses ke data ini': 'Jira PAT has no access to this data',
  'Data Jira tidak ditemukan': 'Jira data not found',
  'Tidak dapat terhubung ke Jira. Periksa koneksi/VPN': 'Cannot reach Jira. Check your connection/VPN',
  'Respons Jira tidak dikenali': 'Unrecognised Jira response',
  'Kunci issue Jira tidak valid': 'Jira issue key is invalid',
  'Judul epic kosong': 'Epic title is empty',
  'Jira menolak data yang dikirim': 'Jira rejected the data sent',
  // services/jiraClient.ts createEpic (Phase 11 Requirement 26)
  'Project key Jira tidak valid, contoh SQABRIMO26': 'Invalid Jira project key, e.g. SQABRIMO26',
  'Bulan pembuatan (Working Months) kosong': 'Creation month (Working Months) is empty',
  // utils/jiraEpicLink.ts
  'Jira Xray Epic wajib diisi': 'Jira Xray Epic is required',
  'Link Jira harus diawali https://': 'Jira link must start with https://',
  'Link Jira tidak boleh berisi username atau password': 'Jira link must not contain a username or password',
  'Link Jira harus di host jira.bri.co.id tanpa port': 'Jira link must use host jira.bri.co.id without a port',
  'Link Jira harus berbentuk https://jira.bri.co.id/browse/<KEY>': 'Jira link must look like https://jira.bri.co.id/browse/<KEY>',
  'Kunci Jira tidak valid, contoh SQABRIMO26-8976': 'Invalid Jira key, e.g. SQABRIMO26-8976',
  // store/scenario.ts createProject jiraTaskKey (Phase 12 Requirement 48.9)
  'Jira Task tidak valid, contoh SQABRIMO26-9000 atau https://jira.bri.co.id/browse/SQABRIMO26-9000':
    'Invalid Jira Task, e.g. SQABRIMO26-9000 or https://jira.bri.co.id/browse/SQABRIMO26-9000',
  // utils/jiraEpicCheck.ts (Phase 9 task 128.1)
  'Link harus berupa Epic': 'Link must be an Epic',
  'PAT Jira belum diisi. Isi PAT Jira di Profil, lalu simpan ulang project ini.':
    'Jira PAT is not set. Add your Jira PAT in Profile, then save this project again.',

  // Nilai data (types/workspace.ts, seed)
  Draft: 'Draft',
  Aktif: 'Active',
  Selesai: 'Done',
  Tinggi: 'High',
  Sedang: 'Medium',
  Rendah: 'Low',
  Approved: 'Approved',
  Completed: 'Completed',
  'Requirement ditambahkan': 'Requirement added',
  'Test case dibuat': 'Test case created',
  'Evidence dicatat': 'Evidence recorded',
  'Create scenario': 'Create scenario',
  'Update status': 'Update status',
  'Delete project': 'Delete project',
  'Project disetujui': 'Project approved',
  'Evidence dikirim': 'Evidence sent',
  'Project ditandai selesai': 'Project marked done',
  'Create defect ticket': 'Create defect ticket',
  'Update defect ticket': 'Update defect ticket',
  'Delete defect ticket': 'Delete defect ticket',
  // Jenis lama, hanya untuk entri yang sudah tersimpan.
  'Project dibuat': 'Project created',
  'Project disimpan ke Draft': 'Project saved to Draft',
  'Project dihapus': 'Project deleted',
};

const PATTERNS: [RegExp, (...g: string[]) => string][] = [
  [/^Terhubung sebagai (.+)$/, (n) => `Connected as ${n}`],
  [/^Tautan toko untuk (.+) belum tersedia\.$/, (n) => `Store link for ${n} is not available yet.`],
  [/^Tidak dapat membuka (.+)\.$/, (n) => `Could not open ${n}.`],
  [/^(Pass|Fail|Blocked) untuk (.+)$/, (s, rest) => `${s} for ${rest}`],
  [/^File evidence kosong: (.+)$/, (n) => `Evidence file is empty: ${n}`],
  [/^HTTP (\d+): (.+)$/, (status, rest) => `HTTP ${status}: ${translateMessage(rest)}`],
  [/^Agile API: (.+); edit issue: (.+)$/, (a, b) => `Agile API: ${translateMessage(a)}; edit issue: ${translateMessage(b)}`],
  [/^Jira mengembalikan HTTP (\d+)$/, (status) => `Jira returned HTTP ${status}`],
  [/^Jira menolak field: (.+)$/, (fields) => `Jira rejected field: ${fields}`],
  [/^Project Jira ([A-Z][A-Z0-9_]*) tidak ditemukan$/, (key) => `Jira project ${key} not found`],
  [/^Tipe issue Epic tidak tersedia di project ([A-Z][A-Z0-9_]*)$/, (key) => `Epic issue type is not available in project ${key}`],
  [/^Field wajib Epic tidak bisa diisi aplikasi: (.+)$/, (fields) => `Required Epic fields the app cannot fill: ${fields}`],
  // Deskripsi entri Create defect ticket massal: `<n> tiket · <KEY Jira Task>` (Requirement 44.1).
  [/^(\d+) tiket(?: · (.+))?$/, (n, key) => `${n} ${n === '1' ? 'ticket' : 'tickets'}${key ? ` · ${key}` : ''}`],
];

// Nama produk login sekarang "BRIlian ID". services/briam.ts terkunci (hash di tes preservation),
// jadi tiga pesannya tetap menyebut BRIAM di sumber dan diganti nama saat tampil dalam Bahasa Indonesia.
const ID_EXACT: Record<string, string> = {
  'Tidak dapat terhubung ke BRIAM. Periksa koneksi/VPN Anda.': 'Tidak dapat terhubung ke BRIlian ID. Periksa koneksi/VPN Anda.',
  'Respons BRIAM tidak dikenali.': 'Respons BRIlian ID tidak dikenali.',
  'Sesi BRIAM sebelumnya masih aktif. Silakan coba lagi.': 'Sesi BRIlian ID sebelumnya masih aktif. Silakan coba lagi.',
};

/** Teks tampil Bahasa Indonesia untuk pesan service. Teks yang tidak dikenal dikembalikan persis. */
export function localizeId(message: string): string {
  return Object.prototype.hasOwnProperty.call(ID_EXACT, message) ? ID_EXACT[message] : message;
}

export function translateMessage(message: string): string {
  if (message in EXACT) return EXACT[message];
  // "Test case 2: Function wajib diisi"
  const prefixed = message.match(/^Test case (\d+): (.+)$/);
  if (prefixed) return `Test case ${prefixed[1]}: ${translateMessage(prefixed[2])}`;
  for (const [re, fn] of PATTERNS) {
    const m = message.match(re);
    if (m) return fn(...m.slice(1));
  }
  return message;
}

/** Hanya untuk test: semua pesan yang diketahui. */
export const KNOWN_MESSAGES = Object.keys(EXACT);
